import fixture from '../../docs/greengrid/reference_results.json'
import { expect, it } from 'vitest'
import { createPrologue } from '../../src/content/dialogues/prologue'
import { createSite } from '../../src/content/devices/site'
import { loadLevel01 } from '../../src/content/levels/level01'
import { evaluateDay, lineEconomics, projectedOverage, referenceFor } from '../../src/game/missions/levelResults'
import { buildBaselineForecast } from '../../src/game/missions/forecast'
import { defaultProgress, loadProgress, saveKey, saveProgress } from '../../src/game/save/progress'
import { createTariff } from '../../src/simulation/economics'
import { createSimulation } from '../../src/simulation/simulation'

const level = loadLevel01()

it('composes all cinematic steps and restores the same scene when replayed', () => {
  const ids = Object.keys(createSite(level).devices)
  const sequence = createPrologue(level, ids)
  const shots = Object.fromEntries(sequence.map(({ id, finalStatePatch }) => [id, finalStatePatch]))
  expect(sequence.map(({ id }) => id)).toEqual(level.tutorial.steps)
  expect(shots.S01.models.has('grid')).toBe(false)
  expect(shots.S02.chart).toBe('load-center')
  expect(shots.S03.chart).toBe('load-dock')
  expect(shots.S03.highlight).toEqual(['cold'])
  expect(shots.S03B.focus).toMatchObject({ device: 'base' })
  expect(shots.S03C.highlight).toEqual(['A', 'B'])
  expect(shots.S03D.highlight).toEqual(['C'])
  expect(shots.S05.showWire).toBe(true)
  expect(shots.S06.markers.has('boundary')).toBe(true)
  expect(shots.S08.split).toBe('meter')
  expect(shots.S09.markers.has('pcc')).toBe(true)
  expect(sequence.find(({ id }) => id === 'S10')?.visual).toBe('tariff')
  expect(shots.S11.chart).toBe('contract')
  expect(sequence.at(-1)?.finalStatePatch).toMatchObject({
    models: new Set(ids), markers: new Set(['boundary', 'pcc']), focus: null, showWire: true,
  })
  expect(createPrologue(level, ids)).toEqual(sequence)
})

it('gates the score by production, tariff version and reference calibration', () => {
  expect(referenceFor(level, { ...fixture, tariffVersion: 'outdated' })).toBeNull()
  expect(referenceFor(level, { ...fixture, reference: { ...fixture.reference, profit: fixture.baseline.profit } })).toBeNull()
  const empty = createSimulation(level).read()
  expect(evaluateDay(level, empty)).toMatchObject({ passed: false, score: null, missedTotal: true, stars: 0 })
  const finished = {
    ...empty,
    production: { ...empty.production, totalUnits: 2500, produced: { A: 1000, B: 1000, C: 500 } },
    billing: { ...empty.billing, estimatedDailyNetNTD: fixture.reference.profit },
  }
  expect(evaluateDay(level, finished)).toMatchObject({ passed: true, score: 100, stars: 3, grade: 'S' })
  expect(evaluateDay({ ...level, levelConfigVersion: 'other' }, finished)).toMatchObject({ passed: true, score: null })
})

it('builds separate forecasts and projects only the additional fee', () => {
  const forecast = buildBaselineForecast(level)
  expect(forecast.load).toHaveLength(1440)
  expect(forecast.demand).toHaveLength(96)
  const forecastMaximum = Math.max(...forecast.demand.map(({ gridKW }) => gridKW))
  expect(forecastMaximum).toBeCloseTo(175)
  const hour = createSimulation(level)
  while (hour.simSec < 11 * 3600) hour.step()
  const state = hour.read()
  expect(state.projectedDemandKW).toBeCloseTo(175)
  expect(projectedOverage(createTariff(level), state)).toBeGreaterThan(0)
  expect(lineEconomics(level, state, 'A', 0.5)).toMatchObject({ powerKW: 20, contribution: 275 })
})

it('keeps settings with a version change and recovers from malformed or blocked storage', () => {
  const saved = { ...defaultProgress(level), introSeen: true, unlocked: true, best: { score: 100, profit: 1438.41 } }
  let value = ''
  expect(saveProgress(saved, { setItem(key, next) { expect(key).toBe(saveKey); value = next } })).toBe(true)
  expect(loadProgress(level, { getItem: () => value })).toEqual({ progress: saved, recovery: false })
  expect(loadProgress({ ...level, levelConfigVersion: 'later' }, { getItem: () => value })).toMatchObject({
    progress: { settings: saved.settings, introSeen: false, best: null, unlocked: false }, recovery: true,
  })
  expect(loadProgress(level, { getItem: () => '{broken' }).recovery).toBe(true)
  expect(saveProgress(saved, { setItem() { throw new Error('blocked') } })).toBe(false)
})
