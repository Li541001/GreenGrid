import type { LevelConfig } from '../../content/levels/schema'

export const SECONDS_PER_HOUR = 3600

export type Period = keyof LevelConfig['tariff']['ratesNTDPerKWh']['summer']

export function emptyPeriods(): Record<Period, number> {
  return { peak: 0, semi: 0, satSemi: 0, off: 0 }
}

export function createTariff(level: LevelConfig) {
  const definition = level.tariff
  const { regular, semi, satSemi, off } = definition.contractKW
  if (semi !== 0 || satSemi !== 0 || off !== 0 || definition.powerFactor !== 0.8) {
    throw new Error('Level 01 billing requires a single regular contract and 80% power factor')
  }

  // The supplied date and day kind describe one civil day in Asia/Taipei.
  const monthDay = level.date.slice(5)
  const isSummer = monthDay >= definition.summerStart && monthDay <= definition.summerEndInclusive
  const season = isSummer ? 'summer' : 'nonSummer'
  const dayKind = definition.holidayOverride ? 'offDay' : definition.dayKind
  const calendarKey = dayKind === 'offDay' ? 'offDay'
    : dayKind === 'saturday' ? (isSummer ? 'summerSaturday' : 'nonSummerSaturday')
      : (isSummer ? 'summerWeekday' : 'nonSummerWeekday')
  const rateNTDPerKWh = { ...definition.ratesNTDPerKWh[season] }
  const basicRates = definition.basicMonthlyNTDPerKW[season]
  const demandRateNTDPerKW: Record<Period, number> = {
    peak: basicRates.regular,
    semi: basicRates.semi,
    satSemi: basicRates.satSemi,
    off: basicRates.off,
  }
  const schedule = definition.periods[calendarKey].map(([start, end, period]) => ({
    startSec: start * 60,
    endSec: end * 60,
    period,
  }))
  const { demandWindowSeconds } = definition
  for (const { startSec, endSec, period } of schedule) {
    if (startSec % demandWindowSeconds !== 0 || endSec % demandWindowSeconds !== 0 ||
      rateNTDPerKWh[period] === null) {
      throw new Error('Each tariff period must have a rate and cover whole demand windows')
    }
  }

  function periodAt(simSec: number): Period | null {
    return schedule.find(({ startSec, endSec }) => startSec <= simSec && simSec < endSec)?.period ?? null
  }

  function rawRate(period: Period): number {
    const rate = rateNTDPerKWh[period]
    if (rate === null) throw new RangeError('No rate for this period in the configured season')
    return rate
  }

  function effectiveRate(period: Period): number {
    return rawRate(period) * definition.industryAdjustmentFactor
  }

  return {
    season,
    dayKind,
    schedule,
    periodAt,
    rawRate,
    effectiveRate,
    demandRateNTDPerKW,
    contractKW: regular,
    demandWindowSeconds,
    durationSec: level.durationGameSeconds,
    allocationDays: definition.allocationDays,
    adjustmentFactor: definition.industryAdjustmentFactor,
    rawBasicMonthlyNTD: basicRates.regular * regular,
    overageOrder: definition.overageOrder,
    overageThresholdKW: regular * definition.overageThresholdRatio,
    overageMultipliers: definition.overageMultipliers,
  }
}

export type Tariff = ReturnType<typeof createTariff>
