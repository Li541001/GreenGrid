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
import { reviewDispatch } from '../../src/game/missions/dispatchReview'
import type { DemandWindow } from '../../src/simulation/economics/demandMeter'

const level = loadLevel01()
const tariff = createTariff(level)
const production = { produced: { C: 550 }, remainingOrder: {}, totalUnits: 2450, contributionNTD: 0, criticalSupplyOK: true }
const windows: DemandWindow[] = Array.from({ length: 4 }, (_, index) => ({
  simSec: 11 * 3600 + index * 900, period: 'semi', gridKW: 120,
}))
const review = { openingUnits: 180, semiUnits: 120, orderByPeriod: { off: 0, semi: 440, satSemi: 0, peak: 110 } }

it('awards the full reward for each completed event including equality at the limit', () => {
  const results = scoreEventChallenges(level, tariff, production, windows, review)
  expect(results.map(({ completion }) => completion)).toEqual([100, 100, 100, 100, 100])
  expect(results.map(({ points }) => points)).toEqual([10, 20, 20, 30, 20])
})

it('shows partial completion and only awards points at 100 percent', () => {
  const demand = [{ ...windows[0], gridKW: 121 }, ...windows.slice(1), { ...windows[0], simSec: 12 * 3600, gridKW: 135 }]
  const results = scoreEventChallenges(level, tariff, { ...production, totalUnits: 2300 }, demand,
    { ...review, openingUnits: 90, semiUnits: 60, orderByPeriod: { ...review.orderByPeriod, peak: 120 } })
  expect(results.map(({ completion }) => completion)).toEqual([50, 50, 75, 50, 50])
  expect(results.map(({ points }) => points)).toEqual([0, 0, 0, 0, 0])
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
  const results = scoreEventChallenges(level, tariff, snapshot.production, simulation.getDemandHistory(), reviewDispatch(level, tariff, replay))
  expect(results.every(({ completion }) => completion === 100)).toBe(true)
  expect(snapshot.billing.estimatedDailyNetNTD).toBeCloseTo(fixture.reference.profit)
  expect(evaluateDay(level, snapshot, true).score).toBe(100)
  expect(evaluateDay(level, snapshot, false).score).toBe(99.99)
})
