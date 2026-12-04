import { expect, it } from 'vitest'
import { loadLevel01 } from '../../src/content/levels/level01'
import { dispatchObjectives } from '../../src/game/missions/dispatchObjectives'
import { referenceEventTargets } from '../../src/game/missions/dispatchReview'
import { createTariff } from '../../src/simulation/economics'
import { createSimulation } from '../../src/simulation/simulation'

const level = loadLevel01()
const tariff = createTariff(level)
const goals = referenceEventTargets(level, tariff)
const start = createSimulation(level).read()
const anchors = { semiStart: 80, peakStart: 400 }

it('calculates the instantaneous limit from the remaining 15-minute energy budget', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 11 * 3600 + 300,
    gridKW: 135,
    projectedDemandKW: 135,
    demand: { ...start.demand, currentElapsedSec: 300, currentWindowKWh: 11.25 },
  }, [], anchors, goals)
  expect(result).toMatchObject({
    stage: 'coldUp', overageCount: 0, allowedOverages: 0, demandTargetKW: 120,
    demandAction: { remainingSeconds: 600, canMeetContract: true },
  })
  expect(result?.demandAction.cutKW).toBeCloseTo(22.5)
})

it('tracks order production before peak and the separate production limit during peak', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 16 * 3600 + 1800,
    production: { ...start.production, produced: { C: 430 } },
  }, [], anchors, goals)
  expect(result).toMatchObject({
    stage: 'peakStart', peakOrder: 30, maxPeakOrder: 0, peakStatus: 'failed',
    prePeakProgress: { actual: 400, status: 'failed' },
  })
  expect(result?.stage === 'peakStart' && result.prePeakProgress.target).toBeCloseTo(500)
})

it('keeps semi-peak production scoped to the 09:00–11:00 checkpoint', () => {
  const result = dispatchObjectives(level, tariff, {
    ...start,
    simSec: 10 * 3600,
    production: { ...start.production, produced: { C: 150 } },
  }, [], anchors, goals)
  expect(result).toMatchObject({ stage: 'semiStart', semiProgress: { actual: 70 } })
  expect(result?.stage === 'semiStart' && result.semiProgress.target).toBeCloseTo(130)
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
  ], anchors, goals)
  expect(result).toMatchObject({
    stage: 'coldUp', overageCount: 1, allowedOverages: 0,
    demandAction: { remainingSeconds: 300, canMeetContract: false },
  })
})

it('distinguishes attainable, missed and reached production goals', () => {
  const late = { ...start, simSec: 16 * 3600 - 1800 }
  function status(order: number) {
    const result = dispatchObjectives(level, tariff, {
      ...late,
      production: { ...late.production, produced: { C: order } },
    }, [], anchors, goals)
    return result?.stage === 'preparePeak' ? result.prePeakProgress.status : null
  }
  expect(status(450)).toBe('pending')
  expect(status(440)).toBe('failed')
  expect(status(500)).toBe('met')
})

it('waits to mark a peak cap as met while there is still production capacity', () => {
  const snapshot = { ...start, simSec: 16 * 3600 }
  const peakStart = { ...anchors, peakStart: 500 }
  function status(remaining: number) {
    const result = dispatchObjectives(level, tariff, {
      ...snapshot, production: { ...snapshot.production, produced: { C: 500 }, remainingOrder: { C: remaining } },
    }, [], peakStart, goals)
    return result?.stage === 'peakStart' ? result.peakStatus : null
  }
  expect(status(100)).toBe('pending')
  expect(status(0)).toBe('met')
})
