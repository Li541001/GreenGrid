import { describe, expect, it } from 'vitest'
import levelSource from '../../docs/greengrid/LEVEL01.json'
import referenceSource from '../../docs/greengrid/reference_results.json'
import { createSite } from '../../src/content/devices/site'
import { loadLevel01 } from '../../src/content/levels/level01'
import { levelSchema, parseReferenceResults } from '../../src/content/levels/schema'

describe('first-level assets', () => {
  it('loads official scenario data and applies player-facing names and messages', () => {
    const level = loadLevel01()
    expect({
      ...level,
      fixedLoads: level.fixedLoads.map((load, index) => ({ ...load, name: levelSource.fixedLoads[index].name })),
      lines: level.lines.map((line, index) => ({ ...line, name: levelSource.lines[index].name })),
      events: level.events.map((event, index) => ({ ...event, message: levelSource.events[index].message })),
    }).toEqual(levelSource)
    expect(level.fixedLoads.find(({ id }) => id === 'cold')?.name).toBe('冰箱')
    expect(level.events.find(({ id }) => id === 'coldWarn')?.message).toContain('冰箱')
    expect(level.camera.elevationDeg).toBe(30)
    expect(level.tariff.ratesNTDPerKWh.summer).toMatchObject({ peak: 8.05, semi: 5.02, off: 2.18 })
    expect(level.tariff.industryAdjustmentFactor).toBe(0.885)
  })

  it('rejects a gap in the tariff periods', () => {
    const source = structuredClone(levelSource)
    source.tariff.periods.summerWeekday[0][1] = 539
    expect(levelSchema.safeParse(source).success).toBe(false)
  })

  it('rejects bad device IDs, dates, order windows and non-finite setpoints', () => {
    const original = loadLevel01()
    const duplicates = structuredClone(original)
    duplicates.lines[0].id = 'cold'
    expect(levelSchema.safeParse(duplicates).success).toBe(false)
    expect(levelSchema.safeParse({ ...original, date: '2024-10-16' }).success).toBe(false)
    const line = original.lines[0]
    for (const patch of [{ initialRatio: Infinity }, { endMinute: 0 }, { ratedKW: -40 }]) {
      expect(levelSchema.safeParse({ ...original, lines: [{ ...line, ...patch }, ...original.lines.slice(1)] }).success).toBe(false)
    }
  })

  it('validates the baseline and LP replay fixtures against the level schema', () => {
    const level = loadLevel01()
    expect(parseReferenceResults(referenceSource, level)).toEqual(referenceSource)
    const source = structuredClone(referenceSource)
    source.referenceSchedule[1].minute = 481
    expect(() => parseReferenceResults(source, level)).toThrow()
  })
})

describe('site topology', () => {
  it('connects the distribution feed to every configured load via the correct distinct landmarks', () => {
    const site = createSite(loadLevel01())
    expect(site.edges.map(({ from, to }) => [from, to])).toEqual([
      ['grid', 'switch'], ['switch', 'boundary'], ['boundary', 'meter'],
      ['meter', 'transformer'], ['transformer', 'pcc'], ['pcc', 'factory'],
      ['factory', 'cold'], ['factory', 'base'], ['factory', 'A'], ['factory', 'B'], ['factory', 'C'],
    ])
    for (const { from, to } of site.edges) {
      expect(site.devices[from]).toBeDefined()
      expect(site.devices[to]).toBeDefined()
    }
  })
})
