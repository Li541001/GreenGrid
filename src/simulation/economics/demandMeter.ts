import { emptyPeriods, SECONDS_PER_HOUR } from './tariff'
import type { Period, Tariff } from './tariff'

export interface DemandState {
  periodMaxKW: Record<Period, number>
  currentWindowStartSec: number
  currentWindowKWh: number
  currentElapsedSec: number
  currentAverageKW: number | null
  allTimePeakKW: number
  /** Start of the window that first recorded the overall maximum. */
  peakTimestampSec: number
  completedWindows: number
}

export interface DemandWindow {
  readonly simSec: number
  readonly gridKW: number
  readonly period: Period
}

export function createDemandMeter(tariff: Tariff) {
  const windowSeconds = tariff.demandWindowSeconds
  const windowHours = windowSeconds / SECONDS_PER_HOUR
  const periodMaxKW = emptyPeriods()
  let elapsedSec = 0
  let currentWindowKWh = 0
  let energyCorrectionKWh = 0
  let allTimePeakKW = 0
  let peakTimestampSec = 0
  const windows: DemandWindow[] = []

  function addSecond(simSec: number, gridKWh: number) {
    if (simSec !== elapsedSec || simSec >= tariff.durationSec) {
      throw new RangeError('Demand samples must be recorded once per game second in order')
    }
    if (!Number.isFinite(gridKWh) || gridKWh < 0) {
      throw new RangeError('Demand samples must contain finite, nonnegative grid energy')
    }
    elapsedSec += 1
    // Compensate summation error across 900 samples at the contract boundary.
    const correctedSample = gridKWh - energyCorrectionKWh
    const nextWindowKWh = currentWindowKWh + correctedSample
    energyCorrectionKWh = (nextWindowKWh - currentWindowKWh) - correctedSample
    currentWindowKWh = nextWindowKWh
    if (elapsedSec % windowSeconds !== 0) return

    const windowStartSec = elapsedSec - windowSeconds
    const period = tariff.periodAt(windowStartSec)
    if (period === null) throw new Error('Demand window has no tariff period')
    const averageKW = currentWindowKWh / windowHours
    windows.push({ simSec: windowStartSec, gridKW: averageKW, period })
    periodMaxKW[period] = Math.max(periodMaxKW[period], averageKW)
    if (averageKW > allTimePeakKW) {
      allTimePeakKW = averageKW
      peakTimestampSec = windowStartSec
    }
    currentWindowKWh = 0
    energyCorrectionKWh = 0
  }

  function projectedAverageKW(gridKW: number): number | null {
    if (elapsedSec >= tariff.durationSec) return null
    if (!Number.isFinite(gridKW) || gridKW < 0) {
      throw new RangeError('Projected grid power must be finite and nonnegative')
    }
    const remainingHours = (windowSeconds - elapsedSec % windowSeconds) / SECONDS_PER_HOUR
    return (currentWindowKWh + gridKW * remainingHours) / windowHours
  }

  function snapshot(): DemandState {
    const currentElapsedSec = elapsedSec % windowSeconds
    return {
      periodMaxKW: { ...periodMaxKW },
      currentWindowStartSec: elapsedSec - currentElapsedSec,
      currentWindowKWh,
      currentElapsedSec,
      currentAverageKW: currentElapsedSec > 0 ? currentWindowKWh * SECONDS_PER_HOUR / currentElapsedSec : null,
      allTimePeakKW,
      peakTimestampSec,
      completedWindows: Math.floor(elapsedSec / windowSeconds),
    }
  }

  return { addSecond, projectedAverageKW, snapshot, history: () => windows.map((window) => ({ ...window })) }
}
