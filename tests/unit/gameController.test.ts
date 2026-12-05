import { describe, expect, it } from 'vitest'
import { loadLevel01 } from '../../src/content/levels/level01'
import { createGameController } from '../../src/game/controller/gameController'
import type { GameSnapshot } from '../../src/game/controller/gameController'

type GameController = ReturnType<typeof createGameController>

function playFrames(game: GameController, realSeconds: number) {
  const frameSeconds = 0.25
  for (let elapsed = 0; elapsed < realSeconds; elapsed += frameSeconds) {
    game.advance(Math.min(frameSeconds, realSeconds - elapsed))
  }
}

describe('game clock, dispatch and events', () => {
  it('advances idle shifts through the same billing, demand and event boundaries as the clock', () => {
    const level = loadLevel01()
    const fast = createGameController(level)
    const clock = createGameController(level)
    expect(fast.dispatch({ type: 'ADVANCE_IDLE' })).toBe(false)
    for (const game of [fast, clock]) {
      game.dispatch({ type: 'SET_SPEED', ratio: 900 })
      game.dispatch({ type: 'RESUME' })
    }
    expect(fast.dispatch({ type: 'ADVANCE_IDLE' })).toBe(true)
    clock.advance(32)
    expect(fast.getSnapshot()).toEqual(clock.getSnapshot())
    expect(fast.getDemandHistory()).toEqual(clock.getDemandHistory())
    expect(fast.getSnapshot().billing.totalKWh).toBeCloseTo(320)
    expect(fast.dispatch({ type: 'ADVANCE_IDLE' })).toBe(false)
    for (const game of [fast, clock]) {
      for (const hours of [1, 2, 5, 2]) {
        game.dispatch({ type: 'RESUME' })
        expect(game.dispatch({ type: 'ADVANCE_IDLE' })).toBe(false)
        game.advance(hours * 4)
      }
      expect(game.getSnapshot()).toMatchObject({ simSec: 18 * 3600, pauseReason: 'event' })
      game.dispatch({ type: 'RESUME' })
    }
    expect(fast.dispatch({ type: 'ADVANCE_IDLE' })).toBe(true)
    clock.advance(24)
    expect(fast.getSnapshot()).toEqual(clock.getSnapshot())
    expect(fast.getLoadHistory()).toEqual(clock.getLoadHistory())
    expect(fast.getDemandHistory()).toEqual(clock.getDemandHistory())
    expect(fast.dispatch({ type: 'ADVANCE_IDLE' })).toBe(false)
  })

  it('pauses exactly at opening, publishes the actual powered state, and clears backlog', () => {
    const level = loadLevel01()
    const game = createGameController(level)
    const seen: GameSnapshot[] = []
    const unsubscribe = game.subscribe((snapshot) => seen.push(snapshot))
    expect(seen[0]).toMatchObject({ simSec: 0, gridKW: 40, phase: 'paused', speed: 0 })

    expect(game.dispatch({ type: 'SET_LINE_RATIO', id: 'A', ratio: 0.12345 })).toBe(true)
    expect(game.dispatch({ type: 'RESUME' })).toBe(true)
    game.advance(1500)
    expect(game.getSnapshot()).toMatchObject({ simSec: 28_800, phase: 'paused', pauseReason: 'event' })
    expect(game.getSnapshot().devices.A.actualRatio).toBe(0.12345)
    expect(game.getSnapshot().devices.A.actualKW).toBeCloseTo(4.938)
    expect(game.getSnapshot().production.produced.A).toBe(0)
    expect(game.getSnapshot().processedEventIds).toEqual(['start', 'openingSoon', 'opening'])
    expect(seen.find((snapshot) => snapshot.processedEventIds.includes('opening'))?.simSec).toBe(28_800)

    expect(game.dispatch({ type: 'RESUME' })).toBe(true)
    game.advance(1)
    expect(game.getSnapshot().simSec).toBe(28_820)
    expect(game.getSnapshot().production.produced.A).toBeCloseTo(100 * 0.12345 * 20 / 3600)
    expect(game.getLoadHistory().at(-1)?.gridKW).toBeCloseTo(124.938)

    const updateCount = seen.length
    unsubscribe()
    game.dispatch({ type: 'PAUSE' })
    expect(seen).toHaveLength(updateCount)
  })

  it('rejects invalid actions, keeps the last command at a second, and stops while paused or hidden', () => {
    const game = createGameController(loadLevel01())
    for (const ratio of [-0.1, 1.1, NaN, Infinity]) {
      expect(game.dispatch({ type: 'SET_LINE_RATIO', id: 'B', ratio })).toBe(false)
    }
    expect(game.dispatch({ type: 'SET_LINE_RATIO', id: 'cold', ratio: 0 })).toBe(false)
    expect(game.dispatch({ type: 'SET_LINE_RATIO', id: 'missing', ratio: 0 })).toBe(false)
    expect(game.dispatch({ type: 'SET_SPEED', ratio: 2 })).toBe(false)
    expect(game.getReplay()).toEqual([])

    game.dispatch({ type: 'SET_LINE_RATIO', id: 'B', ratio: 0.7 })
    game.dispatch({ type: 'SET_LINE_RATIO', id: 'B', ratio: 0.456789 })
    game.dispatch({ type: 'SET_SPEED', ratio: 60 })
    expect(game.getReplay().slice(0, 2)).toEqual([
      { simSec: 0, sequence: 0, payload: { type: 'SET_LINE_RATIO', id: 'B', ratio: 0.7 } },
      { simSec: 0, sequence: 1, payload: { type: 'SET_LINE_RATIO', id: 'B', ratio: 0.456789 } },
    ])
    expect(game.getSnapshot()).toMatchObject({ selectedSpeed: 60, speed: 0, phase: 'paused' })
    expect(game.getSnapshot().devices.B).toMatchObject({ commandRatio: 0.456789, actualKW: 0 })

    game.dispatch({ type: 'RESUME' })
    game.advance(1.005)
    game.pauseForHidden()
    const hidden = game.getSnapshot()
    expect(hidden).toMatchObject({ simSec: 60, phase: 'paused', pauseReason: 'hidden' })
    game.advance(3600)
    expect(game.getSnapshot()).toEqual(hidden)

    game.dispatch({ type: 'RESUME' })
    game.advance(0.5)
    expect(game.getSnapshot().simSec).toBe(90)
    game.advance(0.5)
    expect(game.getSnapshot().simSec).toBe(120)
    game.dispatch({ type: 'SET_SPEED', ratio: 0 })
    const paused = game.getSnapshot()
    game.advance(1)
    expect(game.getSnapshot()).toEqual(paused)
    expect(paused).toMatchObject({ simSec: 120, phase: 'paused', pauseReason: 'manual', selectedSpeed: 60 })
  })

  it('updates every real tenth of a second and preserves fractional game time when changing speed', () => {
    const game = createGameController(loadLevel01())
    const seen: number[] = []
    const unsubscribe = game.subscribe(({ simSec }) => { seen.push(simSec) })
    game.dispatch({ type: 'RESUME' })
    seen.length = 0
    game.advance(0.09)
    expect(seen).toEqual([])
    game.advance(0.01)
    expect(seen).toEqual([2])
    game.advance(0.9)
    expect(seen).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20])

    game.dispatch({ type: 'SET_SPEED', ratio: 1 })
    game.advance(0.3)
    expect(game.getSnapshot()).toMatchObject({ simSec: 20, gameDecisecond: 3 })
    game.dispatch({ type: 'SET_SPEED', ratio: 300 })
    game.advance(0.1)
    expect(game.getSnapshot()).toMatchObject({ simSec: 50, gameDecisecond: 3 })
    game.advance(0.9)
    expect(game.getSnapshot()).toMatchObject({ simSec: 320, gameDecisecond: 3 })
    unsubscribe()
  })

  it('accepts 30min only with development tools enabled', () => {
    const level = loadLevel01()
    const player = createGameController(level)
    const dev = createGameController(level, { devTools: true })
    const speed = { type: 'SET_SPEED', ratio: 1800 } as const
    expect(player.availableSpeeds).not.toContain(1800)
    expect(player.dispatch(speed)).toBe(false)
    expect(dev.availableSpeeds).toContain(1800)
    expect(dev.dispatch(speed)).toBe(true)
    dev.dispatch({ type: 'RESUME' })
    dev.advance(1)
    expect(dev.getSnapshot()).toMatchObject({ simSec: 1800, speed: 1800 })
    dev.advance(30)
    expect(dev.getSnapshot()).toMatchObject({ simSec: 28_800, phase: 'paused', pauseReason: 'event' })
  })

  it('settles 24:00 once with the proper real duration and identical replay metrics at every speed', () => {
    const level = loadLevel01()
    const runs = [[1, 86400], [20, 4320], [60, 1440], [300, 288], [900, 96], [1800, 48]]
    const results = runs.map(([speed, duration]) => {
      const game = createGameController(level, { pauseAtEvents: false, devTools: speed === 1800 })
      game.dispatch({ type: 'SET_SPEED', ratio: speed })
      game.dispatch({ type: 'RESUME' })

      const secondsUntilOpen = duration / 3
      if (speed === 1) game.advance(secondsUntilOpen)
      else playFrames(game, secondsUntilOpen)
      expect(game.getSnapshot().simSec).toBe(28_800)
      expect(game.dispatch({ type: 'SET_LINE_RATIO', id: 'C', ratio: 0.75 })).toBe(true)
      expect(game.getReplay().at(-1)?.simSec).toBe(28_800)

      if (speed === 1) game.advance(duration - secondsUntilOpen - 0.25)
      else playFrames(game, duration - secondsUntilOpen - 0.25)
      expect(game.getSnapshot().phase).toBe('running')
      expect(game.getSnapshot().simSec).toBe(86_400 - Math.ceil(3 * speed / 10))
      game.advance(0.25)
      const result = game.getSnapshot()
      expect(result).toMatchObject({ simSec: 86_400, phase: 'result', speed: 0 })
      expect(result.events).toEqual(level.events)
      expect(result.processedEventIds).toEqual(level.events.map(({ id }) => id))
      expect(result.demand.completedWindows).toBe(96)
      expect(game.getLoadHistory()).toHaveLength(1440)
      expect(game.getLoadHistory().at(-1)?.simSec).toBe(86_340)

      game.advance(3600)
      expect(game.dispatch({ type: 'SET_LINE_RATIO', id: 'C', ratio: 0 })).toBe(false)
      expect(game.getSnapshot()).toEqual(result)
      return { billing: result.billing, production: result.production, demand: result.demand }
    })
    for (const result of results.slice(1)) expect(result).toEqual(results[0])
  })

  it('pauses once per event in each run and resets the event schedule on retry', () => {
    const level = loadLevel01()
    const game = createGameController(level)
    game.dispatch({ type: 'RESUME' })
    game.advance(1500)
    expect(game.getSnapshot().pauseReason).toBe('event')

    expect(game.dispatch({ type: 'RETRY' })).toBe(true)
    expect(game.getSnapshot()).toMatchObject({ phase: 'paused', simSec: 0, pauseReason: null, events: [] })
    expect(game.getReplay()).toEqual([])
    expect(game.getLoadHistory()).toEqual([])

    game.dispatch({ type: 'RESUME' })
    game.advance(1500)
    expect(game.getSnapshot()).toMatchObject({ phase: 'paused', simSec: 28_800, pauseReason: 'event' })
    for (const hour of [9, 11, 16, 18]) {
      const previousEvents = game.getSnapshot().events
      game.advance(3600)
      expect(game.getSnapshot().events).toEqual(previousEvents)
      game.dispatch({ type: 'RESUME' })
      game.advance(3600)
      expect(game.getSnapshot()).toMatchObject({ phase: 'paused', simSec: hour * 3600, pauseReason: 'event' })
    }
    game.dispatch({ type: 'RESUME' })
    game.advance(3600)
    expect(game.getSnapshot()).toMatchObject({ phase: 'result', simSec: 86_400 })
  })
})
