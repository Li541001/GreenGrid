import { describe, expect, it } from 'vitest'
import referenceSource from '../../docs/greengrid/reference_results.json'
import { loadLevel01 } from '../../src/content/levels/level01'
import { parseReferenceResults, periodSchema } from '../../src/content/levels/schema'
import { meetsProductionObjectives } from '../../src/simulation/production/production'
import { createSimulation } from '../../src/simulation/simulation'
import type { SimulationSnapshot } from '../../src/simulation/types'

type Simulation = ReturnType<typeof createSimulation>
type ReplayTotals = ReturnType<typeof parseReferenceResults>['reference']

function advanceTo(simulation: Simulation, targetSec: number) {
  while (simulation.simSec < targetSec) simulation.step()
}

function expectTotals(snapshot: SimulationSnapshot, expected: ReplayTotals, lineIds: string[]) {
  const { billing, demand, production } = snapshot
  const monetaryPairs = [
    [billing.estimatedDailyNetNTD, expected.profit],
    [billing.adjustedEnergyNTD, expected.energyCost],
    [billing.basicDailyNTD, expected.basicCost],
    [billing.overageMonthlyNTD, expected.overageMonthly],
    [billing.overageDailyNTD, expected.overageDaily],
    [production.contributionNTD, expected.revenue],
  ]
  for (const [actual, target] of monetaryPairs) expect(Math.abs(actual - target)).toBeLessThanOrEqual(0.01)
  expect(Math.abs(billing.totalKWh - expected.kWh)).toBeLessThanOrEqual(1e-5)
  for (const period of periodSchema.options) {
    expect(Math.abs(demand.periodMaxKW[period] - (expected.demand[period] ?? 0))).toBeLessThanOrEqual(1e-5)
  }
  for (const [index, lineId] of lineIds.entries()) {
    expect(Math.abs(production.produced[lineId] - expected.production[index])).toBeLessThanOrEqual(1e-5)
  }
}

describe('load dispatch and production', () => {
  it('accepts continuous line setpoints but preserves fixed loads and shift boundaries', () => {
    const simulation = createSimulation(loadLevel01())
    const initial = simulation.read()
    expect(initial.gridKW).toBe(40)
    expect(initial.devices.cold).toMatchObject({ actualKW: 30, actualRatio: 1, status: 'locked' })
    expect(initial.devices.A).toMatchObject({ actualKW: 0, commandRatio: 1, status: 'off' })
    for (const ratio of [NaN, Infinity, -0.001, 1.001]) {
      expect(simulation.setLineRatio('A', ratio)).toBe(false)
    }
    expect(simulation.setLineRatio('cold', 0)).toBe(false)
    expect(simulation.setLineRatio('base', 0)).toBe(false)
    expect(simulation.setLineRatio('unknown', 0)).toBe(false)
    expect(simulation.setLineRatio('A', 0.12345)).toBe(true)
    expect(simulation.read().devices.A).toMatchObject({ actualKW: 0, commandRatio: 0.12345 })
    expect(initial.devices.A.commandRatio).toBe(1)

    advanceTo(simulation, 480 * 60 - 1)
    expect(simulation.read().devices.A.actualKW).toBe(0)
    simulation.step()
    const opened = simulation.read()
    expect(opened.devices.A.actualKW).toBeCloseTo(4.938, 10)
    expect(opened.devices.A.status).toBe('running')
    expect(opened.production.produced.A).toBe(0)
    expect(opened.flows.find(({ edgeId }) => edgeId === 'factory-A')?.signedKW).toBeCloseTo(4.938, 10)
    expect(opened.flows.find(({ edgeId }) => edgeId === 'grid-switch')?.signedKW).toBe(opened.gridKW)
    expect(opened.flows.find(({ edgeId }) => edgeId === 'pcc-factory')?.signedKW).toBe(opened.gridKW)
    simulation.step()
    expect(simulation.read().production.produced.A).toBeCloseTo(100 * 0.12345 / 3600, 10)
    expect(opened.production.produced.A).toBe(0)

    advanceTo(simulation, 660 * 60)
    expect(simulation.read().devices.cold).toMatchObject({ actualKW: 45, actualRatio: 1.5, status: 'locked' })
    expect(simulation.read().flows.find(({ edgeId }) => edgeId === 'factory-cold')?.signedKW).toBe(45)
    advanceTo(simulation, 720 * 60)
    expect(simulation.read().devices.cold.actualKW).toBe(30)
    advanceTo(simulation, 840 * 60)
    expect(simulation.read().devices.C.actualKW).toBe(0)
    expect(simulation.read().production.produced.C).toBe(600)
    advanceTo(simulation, 1080 * 60)
    expect(simulation.read().devices.A).toMatchObject({ actualKW: 0, commandRatio: 0.12345, status: 'off' })
    expect(simulation.read().gridKW).toBe(40)
  })

  it('prorates the last partial work second for a completed order', () => {
    const level = loadLevel01()
    const orderUnits = 0.0125
    level.lines = level.lines.map((line) => line.mode === 'backlog' ? { ...line, orderUnits } : line)
    const simulation = createSimulation(level)
    simulation.setLineRatio('A', 0)
    simulation.setLineRatio('B', 0)
    advanceTo(simulation, 480 * 60)
    const opening = simulation.read()
    expect(opening.gridKW).toBe(80)
    expect(opening.production.remainingOrder.C).toBe(orderUnits)

    simulation.step()
    const finished = simulation.read()
    const orderEnergy = 40 * orderUnits / 100
    expect(finished.billing.totalKWh - opening.billing.totalKWh).toBeCloseTo(40 / 3600 + orderEnergy, 10)
    expect(finished.demand.currentWindowKWh).toBeCloseTo(40 / 3600 + orderEnergy, 10)
    expect(finished.production.remainingOrder.C).toBe(0)
    expect(finished.production.produced.C).toBe(orderUnits)
    expect(finished.production.contributionNTD).toBe(orderUnits * 2)
    expect(finished.devices.C).toMatchObject({ actualKW: 0, actualRatio: 0, status: 'off' })
    expect(finished.flows.find(({ edgeId }) => edgeId === 'factory-C')?.signedKW).toBe(0)

    simulation.step()
    expect(simulation.read().billing.totalKWh - finished.billing.totalKWh).toBeCloseTo(40 / 3600, 10)
    expect(simulation.read().production.produced.C).toBe(orderUnits)
  })

  it('uses the margin override only within its configured interval', () => {
    const simulation = createSimulation(loadLevel01())
    simulation.setLineRatio('B', 0)
    simulation.setLineRatio('C', 0)
    const samples = [[780 * 60 - 1, 5.5], [780 * 60, 6.7], [900 * 60 - 1, 6.7], [900 * 60, 5.5]]
    for (const [second, margin] of samples) {
      advanceTo(simulation, second)
      const before = simulation.read().production.contributionNTD
      simulation.step()
      expect(simulation.read().production.contributionNTD - before).toBeCloseTo(100 * margin / 3600, 10)
    }
  })
})

describe('deterministic first-level replays', () => {
  const level = loadLevel01()
  const reference = parseReferenceResults(referenceSource, level)
  const lineIds = level.lines.map(({ id }) => id)

  it('matches the baseline through midnight and stops integrating at settlement', () => {
    const simulation = createSimulation(level)
    for (const id of lineIds) expect(simulation.setLineRatio(id, 1)).toBe(true)
    advanceTo(simulation, level.durationGameSeconds)
    const final = simulation.read()
    expectTotals(final, reference.baseline, lineIds)
    expect(meetsProductionObjectives(level, final.production)).toBe(true)
    expect(final.demand.completedWindows).toBe(96)
    expect(final.tariff.period).toBeNull()
    expect(simulation.getLoadHistory()).toHaveLength(1440)
    expect(simulation.getLoadHistory().at(-1)).toEqual({ simSec: 23 * 3600 + 59 * 60, gridKW: 40 })
    expect(simulation.setLineRatio(lineIds[0], 0)).toBe(false)
    simulation.step()
    expect(simulation.read()).toEqual(final)
  })

  it('matches every result field from the supplied LP schedule', () => {
    const simulation = createSimulation(level)
    for (const { minute, u } of reference.referenceSchedule) {
      advanceTo(simulation, minute * 60)
      for (const [index, id] of lineIds.entries()) {
        expect(simulation.setLineRatio(id, u[index])).toBe(true)
      }
    }
    advanceTo(simulation, level.durationGameSeconds)
    const final = simulation.read()
    expectTotals(final, reference.reference, lineIds)
    expect(meetsProductionObjectives(level, final.production)).toBe(true)
    expect(final.production.remainingOrder.C).toBeCloseTo(100, 8)
  })

  it('keeps critical loads supplied but fails production goals with every line off', () => {
    const simulation = createSimulation(level)
    for (const id of lineIds) expect(simulation.setLineRatio(id, 0)).toBe(true)
    advanceTo(simulation, level.durationGameSeconds)
    const final = simulation.read()
    expect(final.production.criticalSupplyOK).toBe(true)
    expect(final.production.totalUnits).toBe(0)
    expect(final.billing.totalKWh).toBeCloseTo(40 * 24 + 15, 8)
    expect(meetsProductionObjectives(level, final.production)).toBe(false)
  })

  it('enforces both output targets and critical supply independently', () => {
    const targetsMet = {
      produced: { A: 1000, B: 900, C: 500 }, remainingOrder: { C: 100 },
      totalUnits: 2400, contributionNTD: 10550, criticalSupplyOK: true,
    }
    expect(meetsProductionObjectives(level, targetsMet)).toBe(true)
    expect(meetsProductionObjectives(level, {
      ...targetsMet, totalUnits: 2499.99, produced: { A: 1000, B: 1000, C: 499.99 },
    })).toBe(false)
    expect(meetsProductionObjectives(level, {
      ...targetsMet, totalUnits: 2399.99, produced: { A: 1000, B: 899.99, C: 500 },
    })).toBe(false)
    expect(meetsProductionObjectives(level, { ...targetsMet, criticalSupplyOK: false })).toBe(false)
  })
})
