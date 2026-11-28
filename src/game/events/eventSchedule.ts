import type { LevelConfig } from '../../content/levels/schema'

export type GameEvent = Readonly<LevelConfig['events'][number]>

const noEvents: readonly GameEvent[] = Object.freeze([])

export function createEventSchedule(events: readonly GameEvent[]) {
  const schedule = events.map((event) => Object.freeze({ ...event }))
  let cursor = 0

  return {
    takeThrough(simSec: number): readonly GameEvent[] {
      const start = cursor
      while (cursor < schedule.length && schedule[cursor].minute * 60 <= simSec) cursor++
      return cursor === start ? noEvents : schedule.slice(start, cursor)
    },
  }
}
