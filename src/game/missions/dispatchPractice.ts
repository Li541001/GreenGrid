export const practiceStart = 8
export const practiceDeadline = 18
export const practiceLoads = [45, 50, 60, 75, 80, 65, 50, 45, 55, 60, 40, 40]
export const practiceEnd = practiceStart + practiceLoads.length

export const practiceEvents = [
  { id: 'A', hours: 3, power: 45 },
  { id: 'B', hours: 2, power: 50 },
  { id: 'C', hours: 3, power: 30 },
] as const

export type PracticeEvent = typeof practiceEvents[number]
export type PracticeSchedule = Partial<Record<PracticeEvent['id'], number>>

export function practiceSlots(schedule: PracticeSchedule) {
  return practiceLoads.map((base, index) => {
    const hour = practiceStart + index
    let total = base
    const blocks = []
    for (const event of practiceEvents) {
      const start = schedule[event.id]
      if (start === undefined || hour < start || hour >= start + event.hours) continue
      blocks.push({ id: event.id, bottom: total, power: event.power, start, end: start + event.hours })
      total += event.power
    }
    return { hour, base, total, blocks }
  })
}

export function checkPractice(schedule: PracticeSchedule, capacity: number) {
  const slots = practiceSlots(schedule)
  const placed = practiceEvents.filter(({ id }) => schedule[id] !== undefined).length
  const late = practiceEvents.some(({ id, hours }) => {
    const start = schedule[id]
    return start !== undefined && (!Number.isInteger(start) || start < practiceStart || start + hours > practiceDeadline)
  })
  const overloaded = slots.some(({ total }) => total > capacity)
  return { placed, late, overloaded, peak: Math.max(...slots.map(({ total }) => total)),
    complete: placed === practiceEvents.length && !late && !overloaded }
}
