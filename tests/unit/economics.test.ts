import { describe, expect, it } from 'vitest'
import { loadLevel01 } from '../../src/content/levels/level01'
import type { LevelConfig } from '../../src/content/levels/schema'
import {
  createBilling,
  createDemandMeter,
  createTariff,
  emptyPeriods,
  rawOverageMonthlyNTD,
  SECONDS_PER_HOUR,
} from '../../src/simulation/economics'

function tariffOn(date: string, dayKind: LevelConfig['tariff']['dayKind'], holidayOverride = false) {
  const level = loadLevel01()
  return createTariff({ ...level, date, tariff: { ...level.tariff, dayKind, holidayOverride } })
}

function addPower(meter: ReturnType<typeof createDemandMeter>, startSec: number, endSec: number, gridKW: number) {
  for (let sec = startSec; sec < endSec; sec++) meter.addSecond(sec, gridKW / SECONDS_PER_HOUR)
}

describe('T01 historical tariff schedule', () => {
  it('uses the fixed Taiwan scenario date and half-open summer weekday boundaries', () => {
    const level = loadLevel01()
    const tariff = createTariff(level)
    expect(level.date).toBe('2024-06-03')
    expect(level.timezone).toBe('Asia/Taipei')
    const boundaries = [
      -1, 0, 9 * 3600 - 1, 9 * 3600, 16 * 3600 - 1, 16 * 3600,
      22 * 3600 - 1, 22 * 3600, 24 * 3600 - 1, 24 * 3600,
    ]
    expect(boundaries.map(tariff.periodAt)).toEqual([
      null, 'off', 'off', 'semi', 'semi', 'peak', 'peak', 'semi', 'semi', null,
    ])
    expect(tariff.effectiveRate('off')).toBeCloseTo(1.9293, 8)
    expect(tariff.effectiveRate('semi')).toBeCloseTo(4.4427, 8)
    expect(tariff.effectiveRate('peak')).toBeCloseTo(7.12425, 8)
  })

  it('uses inclusive summer bounds and the non-summer weekday schedule', () => {
    expect(tariffOn('2024-05-16', 'weekday').season).toBe('summer')
    expect(tariffOn('2024-10-15', 'weekday').season).toBe('summer')
    const tariff = tariffOn('2024-05-15', 'weekday')
    expect(tariff.season).toBe('nonSummer')
    expect([0, 6, 11, 14, 16, 22].map((hour) => tariff.periodAt(hour * 3600)))
      .toEqual(['off', 'semi', 'off', 'semi', 'semi', 'semi'])
    expect(tariff.rawRate('semi')).toBe(4.70)
    expect(tariff.rawRate('off')).toBe(2)
    expect(() => tariff.rawRate('peak')).toThrow(RangeError)
  })

  it('selects the supplied Saturday or off-day classification', () => {
    const summerSaturday = tariffOn('2024-06-08', 'saturday')
    expect(summerSaturday.periodAt(9 * 3600 - 1)).toBe('off')
    expect(summerSaturday.periodAt(9 * 3600)).toBe('satSemi')
    expect(summerSaturday.periodAt(86399)).toBe('satSemi')
    expect(summerSaturday.rawRate('satSemi')).toBe(2.27)

    const nonSummerSaturday = tariffOn('2024-05-11', 'saturday')
    expect([0, 6, 11, 14, 23].map((hour) => nonSummerSaturday.periodAt(hour * 3600)))
      .toEqual(['off', 'satSemi', 'off', 'satSemi', 'satSemi'])
    expect(nonSummerSaturday.rawRate('satSemi')).toBe(2.10)

    for (const offDay of [tariffOn('2024-06-09', 'offDay'), tariffOn('2024-06-03', 'weekday', true)]) {
      expect(offDay.schedule).toEqual([{ startSec: 0, endSec: 86400, period: 'off' }])
    }
  })
})

describe('T02 fixed demand windows and energy integration', () => {
  const tariff = createTariff(loadLevel01())

  it('records 40 kWh in one hour at 40 kW and 100 kW demand for a 25 kWh window', () => {
    const meter = createDemandMeter(tariff)
    const billing = createBilling(tariff)

    for (let sec = 0; sec < 3600; sec++) {
      meter.addSecond(sec, 40 / SECONDS_PER_HOUR)
      billing.addEnergy('off', 40 / SECONDS_PER_HOUR)
    }

    const oneHour = meter.snapshot()
    expect(oneHour.completedWindows).toBe(4)
    expect(oneHour.periodMaxKW.off).toBeCloseTo(40, 10)
    expect(billing.snapshot(0, oneHour.periodMaxKW).totalKWh).toBeCloseTo(40, 10)

    addPower(meter, 3600, 4499, 100)
    expect(meter.snapshot().periodMaxKW.off).toBeCloseTo(40, 10)
    meter.addSecond(4499, 100 / SECONDS_PER_HOUR)
    expect(meter.snapshot()).toMatchObject({
      completedWindows: 5, currentWindowStartSec: 4500,
      currentWindowKWh: 0, currentElapsedSec: 0, currentAverageKW: null, peakTimestampSec: 3600,
    })
    expect(meter.snapshot().periodMaxKW.off).toBeCloseTo(100, 10)
  })

  it('keeps elapsed average, projected average and completed maxima separate', () => {
    const meter = createDemandMeter(tariff)
    expect(meter.projectedAverageKW(120)).toBe(120)
    addPower(meter, 0, 450, 120)
    expect(meter.snapshot().currentWindowKWh).toBeCloseTo(15, 10)
    expect(meter.snapshot().currentAverageKW).toBeCloseTo(120, 10)
    expect(meter.projectedAverageKW(80)).toBeCloseTo(100, 10)
    expect(meter.snapshot().periodMaxKW.off).toBe(0)
    addPower(meter, 450, 900, 80)
    expect(meter.snapshot().periodMaxKW.off).toBeCloseTo(100, 10)

    addPower(meter, 900, 1350, 140)
    addPower(meter, 1350, 1800, 80)
    expect(meter.snapshot().periodMaxKW.off).toBeCloseTo(110, 10)
    expect(rawOverageMonthlyNTD(tariff, meter.snapshot().periodMaxKW)).toBe(0)
  })
})

describe('T03 demand overage', () => {
  const tariff = createTariff(loadLevel01())

  it('weights the first ten percent twice and deduplicates across periods', () => {
    const empty = emptyPeriods()
    expect(rawOverageMonthlyNTD(tariff, { ...empty, peak: 140 })).toBeCloseTo(10732.8, 8)
    expect(rawOverageMonthlyNTD(tariff, { ...empty, peak: 132 })).toBeCloseTo(223.6 * 24, 8)
    expect(rawOverageMonthlyNTD(tariff, { ...empty, peak: 130, semi: 140, off: 150 }))
      .toBeCloseTo(10486.2, 8)
    expect(rawOverageMonthlyNTD(tariff, { ...empty, peak: 140, semi: 140, satSemi: 140, off: 140 }))
      .toBeCloseTo(10732.8, 8)
    expect(rawOverageMonthlyNTD(tariff, { ...empty, peak: 120, semi: 100, off: 105 })).toBe(0)
  })

  it('keeps an entire window at exactly the regular contract out of overage', () => {
    const meter = createDemandMeter(tariff)
    addPower(meter, 0, 900, tariff.contractKW)
    const demand = meter.snapshot()
    expect(demand.periodMaxKW.off).toBe(tariff.contractKW)
    expect(rawOverageMonthlyNTD(tariff, demand.periodMaxKW)).toBe(0)
  })

  it('settles the window ending at a tariff change in the period it measured, only once', () => {
    const meter = createDemandMeter(tariff)
    addPower(meter, 0, 31500, 40)
    addPower(meter, 31500, 32400, 150)
    expect(meter.snapshot().periodMaxKW.off).toBeCloseTo(150, 8)
    expect(meter.snapshot().periodMaxKW.semi).toBe(0)
    expect(meter.snapshot().completedWindows).toBe(36)
    expect(() => meter.addSecond(32399, 150 / SECONDS_PER_HOUR)).toThrow(RangeError)
    expect(meter.snapshot().completedWindows).toBe(36)

    addPower(meter, 32400, 33300, 160)
    addPower(meter, 33300, 34200, 80)
    expect(meter.snapshot().periodMaxKW.semi).toBeCloseTo(160, 8)
    expect(meter.snapshot().peakTimestampSec).toBe(32400)
  })
})

describe('T04 adjusted game cost and official raw bill fixture', () => {
  it('applies the industry factor once and allocates monthly costs across 30 days', () => {
    const billing = createBilling(createTariff(loadLevel01()))
    const initial = billing.snapshot(0, emptyPeriods())
    expect(initial.rawBasicMonthlyNTD).toBeCloseTo(26832, 8)
    expect(initial.basicDailyNTD).toBeCloseTo(791.544, 8)
    expect(initial.estimatedDailyNetNTD).toBeCloseTo(-791.544, 8)

    billing.addEnergy('off', 40)
    const bill = billing.snapshot(1000, { ...emptyPeriods(), peak: 140 })
    expect(bill.baseEnergyNTD).toBeCloseTo(87.2, 8)
    expect(bill.adjustedEnergyNTD).toBeCloseTo(77.172, 8)
    expect(bill.overageMonthlyNTD).toBeCloseTo(9498.528, 8)
    expect(bill.overageDailyNTD).toBeCloseTo(316.6176, 8)
    expect(bill.estimatedDailyNetNTD).toBeCloseTo(-185.3336, 8)
  })

  it('reconstructs the official Taipower 500 kW fixed-peak example before adjustments', () => {
    const level = loadLevel01()
    level.tariff.contractKW.regular = 500
    const billing = createBilling(createTariff(level))
    billing.addEnergy('peak', 10000)
    billing.addEnergy('semi', 15000)
    billing.addEnergy('satSemi', 5000)
    billing.addEnergy('off', 20000)
    const bill = billing.snapshot(0, { ...emptyPeriods(), peak: 500 })
    expect(bill.rawBasicMonthlyNTD).toBeCloseTo(111800, 8)
    expect(bill.rawOverageMonthlyNTD).toBe(0)
    expect(bill.rawBasicMonthlyNTD + bill.baseEnergyNTD).toBeCloseTo(322550, 8)
  })
})
