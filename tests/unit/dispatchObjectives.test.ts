import { expect, it } from 'vitest'
import { loadLevel01 } from '../../src/content/levels/level01'
import { dispatchObjectives } from '../../src/game/missions/dispatchObjectives'
import { createTariff } from '../../src/simulation/economics'
import { createSimulation } from '../../src/simulation/simulation'

const level = loadLevel01()
const tariff = createTariff(level)
const start = createSimulation(level).read()
const anchors = { semiStart: 80, peakStart: 400 }

it('calculates the instantaneous limit from the remaining 15-minute energy budget', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 11 * 3600 + 300,
    gridKW: 135,
    projectedDemandKW: 135,
    demand: { ...start.demand, currentElapsedSec: 300, currentWindowKWh: 11.25 },
  }, [], anchors)
  expect(result).toMatchObject({
    stage: 'coldUp', overageCount: 0, allowedOverages: 0, demandTargetKW: 120,
    demandAction: { remainingSeconds: 600, canMeetContract: true },
  })
  expect(result?.demandAction.cutKW).toBeCloseTo(22.5)
})

it('uses production at the tariff transition to calculate C headroom during peak rates', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 16 * 3600 + 1800,
    production: { ...start.production, produced: { C: 430 } },
  }, [], anchors)
  expect(result).toMatchObject({
    stage: 'peakStart', peakOrder: 30, maxPeakOrder: 100, orderProgress: { actual: 430, target: 500 },
  })
})

it('keeps semi-peak production scoped to the 09:00–11:00 checkpoint', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 10 * 3600,
    production: { ...start.production, produced: { C: 150 } },
  }, [], anchors)
  expect(result).toMatchObject({ stage: 'semiStart', semiProgress: { actual: 70, target: 120 } })
})

it('marks a window as unavoidable when the fixed load exhausts the remaining demand budget', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 11 * 3600 + 1800 + 600,
    gridKW: 140,
    demand: { ...start.demand, currentElapsedSec: 600, currentWindowKWh: 27 },
  }, [
    { simSec: 10 * 3600 + 2700, period: 'semi', gridKW: 160 },
    { simSec: 11 * 3600, period: 'semi', gridKW: 120 },
    { simSec: 11 * 3600 + 900, period: 'semi', gridKW: 125 },
  ], anchors)
  expect(result).toMatchObject({
    stage: 'coldUp', overageCount: 1, allowedOverages: 0,
    demandAction: { remainingSeconds: 300, canMeetContract: false },
  })
})
