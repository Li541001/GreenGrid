import type { LevelConfig } from '../../content/levels/schema'
import { createSimulation } from '../../simulation/simulation'
import type { SimulationSnapshot } from '../../simulation/types'
import { createFixedStepClock } from '../clock/fixedStepClock'
import { createEventSchedule } from '../events/eventSchedule'
import type { GameEvent } from '../events/eventSchedule'

export type Command =
  | { type: 'SET_LINE_RATIO'; id: string; ratio: number }
  | { type: 'SET_SPEED'; ratio: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'RETRY' }

export type Phase = 'paused' | 'running' | 'result'
export type PauseReason = 'manual' | 'opening' | 'hidden'

export interface GameSnapshot extends SimulationSnapshot {
  readonly schemaVersion: number
  readonly levelId: string
  readonly phase: Phase
  readonly speed: number
  readonly selectedSpeed: number
  readonly pauseReason: PauseReason | null
  readonly events: readonly GameEvent[]
  readonly processedEventIds: readonly string[]
}

export interface ReplayCommand {
  readonly simSec: number
  readonly sequence: number
  readonly payload: Readonly<Exclude<Command, { type: 'RETRY' }>>
}

type Listener = (snapshot: GameSnapshot) => void

const snapshotIntervalSeconds = 1 / 6

export function createGameController(level: LevelConfig, { pauseAtOpening = true } = {}) {
  let simulation = createSimulation(level)
  let schedule = createEventSchedule(level.events)
  const clock = createFixedStepClock(level.clock.tickGameSeconds)
  const speeds = new Set<number>(level.clock.speeds)
  const listeners = new Set<Listener>()
  const replay: ReplayCommand[] = []

  let phase: Phase = 'paused'
  let selectedSpeed: number = level.clock.defaultSpeed
  let pauseReason: PauseReason | null = null
  let firstPlay = pauseAtOpening
  let events: readonly GameEvent[] = Object.freeze([])
  let processedEventIds: readonly string[] = Object.freeze([])
  let sincePublish = 0

  function getSnapshot(): GameSnapshot {
    return Object.freeze({
      ...simulation.read(),
      schemaVersion: level.schemaVersion,
      levelId: level.id,
      phase,
      speed: phase === 'running' ? selectedSpeed : 0,
      selectedSpeed,
      pauseReason,
      events,
      processedEventIds,
    })
  }

  function publish() {
    sincePublish = 0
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
    } else if (firstPlay && due.some(({ pauseOnFirstPlay }) => pauseOnFirstPlay)) {
      firstPlay = false
      pause('opening')
    }
    return due.length > 0 || phase !== 'running'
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
      case 'SET_LINE_RATIO':
        if (!simulation.setLineRatio(command.id, command.ratio)) return false
        break
      case 'SET_SPEED':
        if (!speeds.has(command.ratio)) return false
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
    sincePublish += realSeconds
    const gameSeconds = realSeconds * level.clock.baseGameSecondsPerRealSecond * selectedSpeed
    clock.advance(gameSeconds, () => {
      simulation.step()
      if (applyBoundary()) publish()
      return phase === 'running'
    })
    if (phase === 'running' && sincePublish >= snapshotIntervalSeconds) publish()
  }

  function pauseForHidden() {
    if (!level.clock.pauseWhenHidden || phase !== 'running') return
    pause('hidden')
    publish()
  }

  return {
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
