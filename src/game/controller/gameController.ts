import type { LevelConfig } from '../../content/levels/schema'
import { createSimulation } from '../../simulation/simulation'
import type { SimulationSnapshot } from '../../simulation/types'
import { createFixedStepClock } from '../clock/fixedStepClock'
import { isChallengeNotice } from '../missions/eventChallenges'
import { createEventSchedule } from '../events/eventSchedule'
import type { GameEvent } from '../events/eventSchedule'

export type Command =
  | { type: 'SET_LINE_RATIO'; id: string; ratio: number }
  | { type: 'SET_SPEED'; ratio: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'ADVANCE_IDLE' }
  | { type: 'RETRY' }

export type Phase = 'paused' | 'running' | 'result'
export type PauseReason = 'manual' | 'event' | 'hidden'

export interface GameSnapshot extends SimulationSnapshot {
  readonly schemaVersion: number
  readonly levelId: string
  readonly phase: Phase
  readonly speed: number
  readonly selectedSpeed: number
  readonly gameDecisecond: number
  readonly pauseReason: PauseReason | null
  readonly events: readonly GameEvent[]
  readonly processedEventIds: readonly string[]
  readonly idleUntil: number | null
}

export interface ReplayCommand {
  readonly simSec: number
  readonly sequence: number
  readonly payload: Readonly<Exclude<Command, { type: 'RETRY' }>>
}

type Listener = (snapshot: GameSnapshot) => void

const updatesPerRealSecond = 10

export function createGameController(level: LevelConfig, { pauseAtEvents = true, devTools = false } = {}) {
  let simulation = createSimulation(level)
  let schedule = createEventSchedule(level.events)
  const clock = createFixedStepClock(1 / updatesPerRealSecond)
  const availableSpeeds = Object.freeze(devTools ? [...level.clock.speeds, 1800] : [...level.clock.speeds])
  const listeners = new Set<Listener>()
  const replay: ReplayCommand[] = []
  const firstShift = Math.min(...level.lines.map((line) => line.startMinute * 60))
  const lastShift = Math.max(...level.lines.map((line) => line.endMinute * 60))

  let phase: Phase = 'paused'
  let gameDeciseconds = 0
  let selectedSpeed: number = level.clock.defaultSpeed
  let pauseReason: PauseReason | null = null
  let events: readonly GameEvent[] = Object.freeze([])
  let processedEventIds: readonly string[] = Object.freeze([])

  function idleUntil() {
    if (phase !== 'running' || !level.lines.length) return null
    if (simulation.simSec < firstShift) return firstShift
    return simulation.simSec >= lastShift ? level.durationGameSeconds : null
  }

  function getSnapshot(): GameSnapshot {
    return Object.freeze({
      ...simulation.read(),
      schemaVersion: level.schemaVersion,
      levelId: level.id,
      phase,
      speed: phase === 'running' ? selectedSpeed : 0,
      selectedSpeed,
      gameDecisecond: gameDeciseconds,
      pauseReason,
      events,
      processedEventIds,
      idleUntil: idleUntil(),
    })
  }

  function publish() {
    if (listeners.size === 0) return
    const snapshot = getSnapshot()
    listeners.forEach((listener) => listener(snapshot))
  }

  function pause(reason: PauseReason) {
    phase = 'paused'
    pauseReason = reason
    clock.clear()
  }

  function applyBoundary() {
    const due = schedule.takeThrough(simulation.simSec)
    if (due.length) {
      events = Object.freeze([...events, ...due])
      processedEventIds = Object.freeze([...processedEventIds, ...due.map(({ id }) => id)])
    }
    if (simulation.simSec === level.durationGameSeconds) {
      phase = 'result'
      pauseReason = null
    } else if (pauseAtEvents && due.some(({ id }) => isChallengeNotice(id))) {
      pause('event')
    }
  }

  function record(command: ReplayCommand['payload']) {
    replay.push(Object.freeze({
      simSec: simulation.simSec,
      sequence: replay.length,
      payload: Object.freeze({ ...command }),
    }))
  }

  function reset() {
    simulation = createSimulation(level)
    schedule = createEventSchedule(level.events)
    events = Object.freeze([])
    processedEventIds = Object.freeze([])
    replay.length = 0
    selectedSpeed = level.clock.defaultSpeed
    gameDeciseconds = 0
    phase = 'paused'
    pauseReason = null
    clock.clear()
  }

  function dispatch(command: Command): boolean {
    if (command.type === 'RETRY') {
      reset()
      publish()
      return true
    }
    if (phase === 'result') return false

    switch (command.type) {
      case 'ADVANCE_IDLE': {
        const stop = idleUntil()
        if (stop === null) return false
        record(command)
        clock.clear()
        gameDeciseconds = 0
        while (simulation.simSec < stop && phase === 'running') {
          simulation.step()
          applyBoundary()
        }
        publish()
        return true
      }
      case 'SET_LINE_RATIO':
        if (!simulation.setLineRatio(command.id, command.ratio)) return false
        break
      case 'SET_SPEED':
        if (!availableSpeeds.includes(command.ratio)) return false
        if (command.ratio === 0) pause('manual')
        else selectedSpeed = command.ratio
        break
      case 'PAUSE':
        if (phase !== 'running') return false
        pause('manual')
        break
      case 'RESUME':
        if (phase === 'running') return false
        phase = 'running'
        pauseReason = null
        applyBoundary()
        break
    }
    record(command)
    publish()
    return true
  }

  function advance(realSeconds: number) {
    if (phase !== 'running' || !Number.isFinite(realSeconds) || realSeconds <= 0) return
    clock.advance(realSeconds, () => {
      gameDeciseconds += selectedSpeed
      const tickDeciseconds = level.clock.tickGameSeconds * updatesPerRealSecond
      while (gameDeciseconds >= tickDeciseconds) {
        gameDeciseconds -= tickDeciseconds
        simulation.step()
        applyBoundary()
        if (phase !== 'running') {
          // An event or settlement stops at its exact game-second boundary.
          gameDeciseconds = 0
          break
        }
      }
      publish()
      return phase === 'running'
    })
  }

  function pauseForHidden() {
    if (!level.clock.pauseWhenHidden || phase !== 'running') return
    pause('hidden')
    publish()
  }

  return {
    availableSpeeds,
    getSnapshot,
    subscribe(listener: Listener) {
      listeners.add(listener)
      listener(getSnapshot())
      return () => { listeners.delete(listener) }
    },
    dispatch,
    advance,
    pauseForHidden,
    getReplay: (): readonly ReplayCommand[] => replay.slice(),
    getLoadHistory: () => simulation.getLoadHistory(),
    getDemandHistory: () => simulation.getDemandHistory(),
  }
}
