import { expect, it } from 'vitest'
import fixture from '../../docs/greengrid/reference_results.json'
import { snapProductionPercent } from '../../src/game/controller/lineSetpoint'
import { evaluateDay } from '../../src/game/missions/levelResults'
import { createSimulation } from '../../src/simulation/simulation'
import type { ReplayCommand } from '../../src/game/controller/gameController'
import { loadLevel01 } from '../../src/content/levels/level01'
import { createTariff } from '../../src/simulation/economics'
import { scoreEventChallenges } from '../../src/game/missions/eventChallenges'
import { defaultProgress, loadProgress } from '../../src/game/save/progress'
import { referenceEventTargets, reviewDispatch } from '../../src/game/missions/dispatchReview'
import type { DemandWindow } from '../../src/simulation/economics/demandMeter'

const level = loadLevel01()
const tariff = createTariff(level)
const goals = referenceEventTargets(level, tariff)
if (!goals) throw new Error('Missing Level 01 reference event targets')
const initial = createSimulation(level).read()
const snapshot = {
  ...initial,
  production: { ...initial.production, produced: { C: 500 }, totalUnits: 2462.5 },
  billing: { ...initial.billing, estimatedDailyNetNTD: fixture.reference.profit },
}
const windows: DemandWindow[] = Array.from({ length: 4 }, (_, index) => ({
  simSec: 11 * 3600 + index * 900, period: 'semi', gridKW: 120,
}))
const review = { openingUnits: 300, semiUnits: 130, prePeakUnits: 500, peakUnits: 0 }

it('derives stage goals from the reference and awards the full reward at equality', () => {
  expect(goals.opening.units).toBeCloseTo(300)
  expect(goals.semiStart.units).toBeCloseTo(130)
  expect(goals.coldUp).toMatchObject({ windows: 4, allowedOverages: 0 })
  expect(goals.coldUp.maxKW).toBeCloseTo(120)
  expect(goals.peakStart.prePeakUnits).toBeCloseTo(500)
  expect(goals.peakStart.maxPeakUnits).toBeCloseTo(0)
  expect(goals.closing.units).toBeCloseTo(2462.5)
  const results = scoreEventChallenges(level, tariff, goals, snapshot, windows, review)
  expect(results.map(({ completion }) => completion)).toEqual([100, 100, 100, 100, 100])
  expect(results.map(({ points }) => points)).toEqual([10, 20, 20, 30, 20])
  expect(results.every(({ metrics }) => metrics.every(({ met }) => met))).toBe(true)
})

it('uses the event time range and requires the reference profit for the closing reward', () => {
  const demand = [{ ...windows[0], gridKW: 121 }, ...windows.slice(1), { ...windows[0], simSec: 12 * 3600, gridKW: 135 }]
  const results = scoreEventChallenges(level, tariff, goals, {
    ...snapshot,
    billing: { ...snapshot.billing, estimatedDailyNetNTD: fixture.reference.profit - 1 },
  }, demand, { ...review, openingUnits: 150, semiUnits: 65, peakUnits: 120 })
  expect(results.map(({ completion }) => completion)).toEqual([50, 50, 75, 50, 66])
  expect(results.map(({ points }) => points)).toEqual([0, 0, 0, 0, 0])
  expect(results.find(({ id }) => id === 'peakStart')?.metrics.map(({ met }) => met)).toEqual([true, false])
  expect(results.find(({ id }) => id === 'closing')?.metrics.map(({ met }) => met)).toEqual([true, true, false])
})

it('keeps the baseline event rewards tied to the same reference goals', () => {
  const baseline = reviewDispatch(level, tariff, [])
  const results = scoreEventChallenges(level, tariff, goals, baseline.final, baseline.demand, baseline)
  expect(results.map(({ points }) => points)).toEqual([10, 20, 0, 30, 0])
})

it('reads opening production from the first hour of replay', () => {
  const baseline = reviewDispatch(level, tariff, [])
  expect(baseline.openingUnits).toBeCloseTo(300)
  expect(baseline.semiUnits).toBeCloseTo(200)
  const adjusted = reviewDispatch(level, tariff, [{ simSec: 8 * 3600, sequence: 0, payload: { type: 'SET_LINE_RATIO', id: 'C', ratio: 0 } }])
  expect(adjusted.openingUnits).toBeCloseTo(200)
})

it('loads reward points from a save and supplies zero for older saves', () => {
  const { rewardPoints: points, ...oldSave } = defaultProgress(level)
  expect(loadProgress(level, { getItem: () => JSON.stringify(oldSave) }).progress.rewardPoints).toBe(points)
  expect(loadProgress(level, { getItem: () => JSON.stringify({ ...oldSave, rewardPoints: 50 }) }).progress.rewardPoints).toBe(50)
})

it('replays the full-score reference and requires all event indicators for 100 points', () => {
  const simulation = createSimulation(level)
  const replay: ReplayCommand[] = []
  for (const { minute, u } of fixture.referenceSchedule) {
    while (simulation.simSec < minute * 60) simulation.step()
    u.forEach((ratio, index) => {
      expect(snapProductionPercent(ratio * 100) / 100).toBeCloseTo(ratio, 10)
      const id = level.lines[index].id
      expect(simulation.setLineRatio(id, ratio)).toBe(true)
      replay.push({
        simSec: minute * 60, sequence: replay.length, payload: { type: 'SET_LINE_RATIO', id, ratio },
      })
    })
  }
  while (simulation.simSec < level.durationGameSeconds) simulation.step()
  const snapshot = simulation.read()
  const results = scoreEventChallenges(level, tariff, goals, snapshot, simulation.getDemandHistory(), reviewDispatch(level, tariff, replay))
  expect(results.every(({ completion }) => completion === 100)).toBe(true)
  expect(snapshot.billing.estimatedDailyNetNTD).toBeCloseTo(fixture.reference.profit)
  expect(evaluateDay(level, snapshot, results.every(({ completion }) => completion === 100)).score).toBe(100)
  expect(evaluateDay(level, snapshot, false).score).toBe(99.99)
})
