import { describe, expect, it } from 'vitest'
import { checkPractice, practiceSlots } from '../../src/game/missions/dispatchPractice'

describe('prologue dispatch practice', () => {
  it('requires all three events and accepts a schedule within capacity', () => {
    expect(checkPractice({ A: 8, B: 13 }, 120).complete).toBe(false)
    expect(checkPractice({ A: 8, B: 13, C: 15 }, 120)).toMatchObject({
      complete: true, placed: 3, peak: 115,
    })
  })

  it('counts overlapping loads and ignores the order in which events were placed', () => {
    const schedule = { C: 15, B: 8, A: 8 }
    expect(practiceSlots(schedule)[0]).toMatchObject({ total: 140, blocks: [
      { id: 'A', bottom: 45 },
      { id: 'B', bottom: 90 },
    ] })
    expect(checkPractice(schedule, 120)).toMatchObject({ complete: false, overloaded: true })
  })

  it('allows a task to finish at the deadline and rejects one that finishes after it', () => {
    expect(checkPractice({ A: 8, B: 13, C: 15 }, 120).late).toBe(false)
    expect(checkPractice({ A: 8, B: 13, C: 16 }, 120)).toMatchObject({ complete: false, late: true })
  })
})
