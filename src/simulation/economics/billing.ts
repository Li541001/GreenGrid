import { emptyPeriods } from './tariff'
import type { Period, Tariff } from './tariff'

export interface BillingState {
  kWhByPeriod: Record<Period, number>
  totalKWh: number
  baseEnergyNTD: number
  adjustedEnergyNTD: number
  rawBasicMonthlyNTD: number
  basicMonthlyNTD: number
  basicDailyNTD: number
  rawOverageMonthlyNTD: number
  overageMonthlyNTD: number
  overageDailyNTD: number
  totalDailyCostNTD: number
  estimatedDailyNetNTD: number
}

export function rawOverageMonthlyNTD(tariff: Tariff, periodMaxKW: Readonly<Record<Period, number>>) {
  const { overageThresholdKW, overageMultipliers: [lowerMultiplier, upperMultiplier] } = tariff
  let cumulativeExcessKW = 0
  let previousWeightedKW = 0
  let rawNTD = 0
  for (const period of tariff.overageOrder) {
    cumulativeExcessKW = Math.max(cumulativeExcessKW, periodMaxKW[period] - tariff.contractKW)
    const lowerKW = Math.min(cumulativeExcessKW, overageThresholdKW)
    const weightedKW = lowerKW * lowerMultiplier + (cumulativeExcessKW - lowerKW) * upperMultiplier
    rawNTD += tariff.demandRateNTDPerKW[period] * (weightedKW - previousWeightedKW)
    previousWeightedKW = weightedKW
  }
  return rawNTD
}

export function createBilling(tariff: Tariff) {
  const kWhByPeriod = emptyPeriods()
  const adjustment = tariff.adjustmentFactor
  const basicMonthlyNTD = tariff.rawBasicMonthlyNTD * adjustment
  const basicDailyNTD = basicMonthlyNTD / tariff.allocationDays

  function addEnergy(period: Period, gridKWh: number) {
    if (!Number.isFinite(gridKWh) || gridKWh < 0) {
      throw new RangeError('Billing samples must contain finite, nonnegative grid energy')
    }
    kWhByPeriod[period] += gridKWh
  }

  function snapshot(productionContributionNTD: number, periodMaxKW: Readonly<Record<Period, number>>): BillingState {
    let baseEnergyNTD = 0
    let totalKWh = 0
    for (const period of tariff.overageOrder) {
      const kWh = kWhByPeriod[period]
      totalKWh += kWh
      if (kWh !== 0) baseEnergyNTD += kWh * tariff.rawRate(period)
    }
    const adjustedEnergyNTD = baseEnergyNTD * adjustment
    const rawOverage = rawOverageMonthlyNTD(tariff, periodMaxKW)
    const overageMonthlyNTD = rawOverage * adjustment
    const overageDailyNTD = overageMonthlyNTD / tariff.allocationDays
    const totalDailyCostNTD = adjustedEnergyNTD + basicDailyNTD + overageDailyNTD
    return {
      kWhByPeriod: { ...kWhByPeriod },
      totalKWh,
      baseEnergyNTD,
      adjustedEnergyNTD,
      rawBasicMonthlyNTD: tariff.rawBasicMonthlyNTD,
      basicMonthlyNTD,
      basicDailyNTD,
      rawOverageMonthlyNTD: rawOverage,
      overageMonthlyNTD,
      overageDailyNTD,
      totalDailyCostNTD,
      estimatedDailyNetNTD: productionContributionNTD - totalDailyCostNTD,
    }
  }

  return { addEnergy, snapshot }
}
