import fixture from '../../../docs/greengrid/reference_results.json'
import type { LevelConfig } from '../../content/levels/schema'
import { parseReferenceResults } from '../../content/levels/schema'
import { rawOverageMonthlyNTD } from '../../simulation/economics'
import type { Tariff } from '../../simulation/economics'
import { isShiftOpen } from '../../simulation/production/production'
import type { SimulationSnapshot } from '../../simulation/types'

export function referenceFor(level: LevelConfig, source: unknown = fixture) {
  try {
    const reference = parseReferenceResults(source, level)
    return reference.reference.profit > reference.baseline.profit ? reference : null
  } catch {
    return null
  }
}

export function missionProgress(level: LevelConfig, snapshot: SimulationSnapshot) {
  const totalGap = Math.max(0, level.objectives.minTotalUnits - snapshot.production.totalUnits)
  const targets = Object.entries(level.objectives.minUnitsByLine).map(([id, target]) => {
    const line = level.lines.find((item) => item.id === id)
    const actual = snapshot.production.produced[id] ?? 0
    const hoursLeft = line ? Math.max(0, line.endMinute * 60 - Math.max(snapshot.simSec, line.startMinute * 60)) / 3600 : 0
    const available = Math.min((line?.unitsPerHour ?? 0) * hoursLeft, snapshot.production.remainingOrder[id] ?? Infinity)
    return { id, target, actual, gap: Math.max(0, target - actual), available }
  })
  return { totalGap, targets, remainingSeconds: level.durationGameSeconds - snapshot.simSec }
}

export function evaluateDay(level: LevelConfig, snapshot: SimulationSnapshot, allEventsCompleted = true) {
  const progress = missionProgress(level, snapshot)
  const tolerance = level.scoring.tolerance
  const missedTotal = progress.totalGap > tolerance
  const missedLines = progress.targets.filter(({ gap }) => gap > tolerance)
  const interrupted = level.objectives.criticalSupplyRequired && !snapshot.production.criticalSupplyOK
  const passed = !missedTotal && !missedLines.length && !interrupted
  const fixture = referenceFor(level)
  const baseline = fixture?.baseline.profit
  const best = fixture?.reference.profit
  const scoreCap = allEventsCompleted ? 100 : 99.99
  const score = passed && baseline !== undefined && best !== undefined
    ? Math.min(scoreCap, Math.floor(Math.max(0, (snapshot.billing.estimatedDailyNetNTD - baseline) / (best - baseline) * 100 +
      level.scoring.tolerance) * 100) / 100)
    : null
  const grade = score === null ? null : Object.entries(level.scoring.grades)
    .sort(([, a], [, b]) => b - a).find(([, minimum]) => score >= minimum)?.[0] ?? null
  const stars = score === null ? 0 : score >= level.scoring.stars[3] ? 3 : score >= level.scoring.stars[2] ? 2 : 1
  return { passed, missedTotal, missedLines, interrupted, baseline, best, score, grade, stars, progress }
}

export function lineEconomics(level: LevelConfig, snapshot: SimulationSnapshot, id: string, ratio: number) {
  const line = level.lines.find((item) => item.id === id)
  if (!line || snapshot.tariff.effectiveRateNTDPerKWh === null) return null
  const minute = snapshot.simSec / 60
  const margin = line.marginOverrides?.find(([start, end]) => minute >= start && minute < end)?.[2] ?? line.marginPerUnit
  const open = isShiftOpen(line, minute) && (snapshot.production.remainingOrder[id] ?? Infinity) > 0
  const powerKW = open ? ratio * line.ratedKW : 0
  const contribution = open ? ratio * line.unitsPerHour * margin : 0
  const energyCost = powerKW * snapshot.tariff.effectiveRateNTDPerKWh
  return { powerKW, contribution, energyCost, net: contribution - energyCost }
}

export function projectedOverage(tariff: Tariff, snapshot: SimulationSnapshot) {
  const { period } = snapshot.tariff
  if (!period) return 0
  const confirmed = snapshot.demand.periodMaxKW
  const estimates = { ...confirmed, [period]: Math.max(confirmed[period], snapshot.projectedDemandKW) }
  return (rawOverageMonthlyNTD(tariff, estimates) - rawOverageMonthlyNTD(tariff, confirmed)) *
    tariff.adjustmentFactor / tariff.allocationDays
}
