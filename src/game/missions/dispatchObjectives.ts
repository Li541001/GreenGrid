import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { SimulationSnapshot } from '../../simulation/types'
import type { ReferenceEventTargets } from './dispatchReview'
import { coldDemandWindows, eventSecond } from './eventChallenges'

export interface ProductionAtEvents {
  semiStart: number
  peakStart: number
}

type ObjectiveStatus = 'pending' | 'met' | 'failed'

export function dispatchPeriod(level: LevelConfig, simSec: number) {
  const periods = [
    { stage: 'beforeOpening', from: 0 },
    { stage: 'opening', from: eventSecond(level, 'opening') },
    { stage: 'semiStart', from: eventSecond(level, 'semiStart') },
    { stage: 'coldUp', from: eventSecond(level, 'coldUp') },
    { stage: 'preparePeak', from: eventSecond(level, 'coldDown') },
    { stage: 'peakStart', from: eventSecond(level, 'peakStart') },
    { stage: 'closing', from: eventSecond(level, 'closing') },
  ] as const
  const next = periods.findIndex(({ from }) => from > simSec)
  return next < 0 ? { ...periods[periods.length - 1], until: level.durationGameSeconds }
    : { ...periods[next - 1], until: periods[next].from }
}

export function dispatchObjectives(level: LevelConfig, tariff: Tariff, snapshot: SimulationSnapshot,
  demand: readonly DemandWindow[], startUnits: ProductionAtEvents, goals: ReferenceEventTargets | null) {
  const { simSec, production, gridKW } = snapshot
  const { stage, from, until } = dispatchPeriod(level, simSec)
  if (!goals || stage === 'beforeOpening' || simSec >= level.durationGameSeconds) return null

  const tolerance = level.scoring.tolerance
  function remainingUnits(line: LevelConfig['lines'][number]) {
    const seconds = Math.max(0, Math.min(until, line.endMinute * 60) - Math.max(simSec, line.startMinute * 60))
    return Math.min(line.unitsPerHour * seconds / 3600, production.remainingOrder[line.id] ?? Infinity)
  }
  function minimum(actual: number, target: number, available: number) {
    const status: ObjectiveStatus = actual + tolerance >= target ? 'met'
      : actual + available + tolerance < target ? 'failed' : 'pending'
    return { actual, target, status }
  }
  const order = production.produced.C ?? 0
  const orderLine = level.lines.find(({ id }) => id === 'C')
  const remainingOrder = orderLine ? remainingUnits(orderLine) : 0
  const remainingTotal = () => level.lines.reduce((sum, line) => sum + remainingUnits(line), 0)
  const windowSeconds = tariff.demandWindowSeconds
  const remainingSeconds = windowSeconds - snapshot.demand.currentElapsedSec
  const remainingKWh = tariff.contractKW * windowSeconds / 3600 - snapshot.demand.currentWindowKWh
  const maxGridKW = Math.max(0, remainingKWh * 3600 / remainingSeconds)
  const fixedKW = level.fixedLoads.reduce((sum, load) => sum + (snapshot.devices[load.id]?.actualKW ?? 0), 0)
  const canMeetContract = remainingKWh >= -tolerance && fixedKW <= maxGridKW + tolerance
  const demandAction = {
    remainingSeconds,
    cutKW: Math.max(0, gridKW - maxGridKW),
    canMeetContract,
  }
  const common = { demandAction, from, until }

  if (stage === 'opening') return {
    ...common, stage,
    totalProgress: minimum(production.totalUnits, goals.opening.units, remainingTotal()),
  }
  if (stage === 'semiStart') return {
    ...common, stage,
    semiProgress: minimum(Math.max(0, order - startUnits.semiStart), goals.semiStart.units, remainingOrder),
  }
  if (stage === 'coldUp') return {
    ...common, stage,
    demandTargetKW: goals.coldUp.maxKW,
    allowedOverages: goals.coldUp.allowedOverages,
    overageCount: coldDemandWindows(level, demand)
      .filter(({ gridKW: kw }) => kw > tariff.contractKW + tolerance).length,
  }
  if (stage === 'preparePeak') return {
    ...common, stage,
    prePeakProgress: minimum(order, goals.peakStart.prePeakUnits, remainingOrder),
  }
  if (stage === 'peakStart') {
    const peakOrder = Math.max(0, order - startUnits.peakStart)
    const maxPeakOrder = goals.peakStart.maxPeakUnits
    const peakStatus: ObjectiveStatus = peakOrder > maxPeakOrder + tolerance ? 'failed'
      : peakOrder + remainingOrder <= maxPeakOrder + tolerance ? 'met' : 'pending'
    return {
      ...common, stage, prePeakProgress: minimum(startUnits.peakStart, goals.peakStart.prePeakUnits, 0),
      peakOrder, maxPeakOrder, peakStatus,
    }
  }
  return {
    ...common, stage: 'closing' as const,
    totalProgress: minimum(production.totalUnits, goals.closing.units, remainingTotal()),
    orderProgress: minimum(order, goals.closing.orderUnits, remainingOrder),
    profitTarget: goals.closing.profit,
  }
}

export type DispatchObjectives = NonNullable<ReturnType<typeof dispatchObjectives>>
