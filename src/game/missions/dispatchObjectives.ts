import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { SimulationSnapshot } from '../../simulation/types'
import { challengeGoalValues, eventSecond, openingReviewEnd } from './eventChallenges'

export interface ProductionAtEvents {
  semiStart: number
  peakStart: number
}

export function dispatchObjectives(level: LevelConfig, tariff: Tariff, snapshot: SimulationSnapshot,
  demand: readonly DemandWindow[], startUnits: ProductionAtEvents) {
  const { simSec, production, gridKW } = snapshot
  const opening = eventSecond(level, 'opening')
  const semi = eventSecond(level, 'semiStart')
  const cold = eventSecond(level, 'coldUp')
  const coldEnd = eventSecond(level, 'coldDown')
  const peak = eventSecond(level, 'peakStart')
  const close = eventSecond(level, 'closing')
  if (simSec < opening || simSec >= level.durationGameSeconds) return null

  const goals = challengeGoalValues(level, tariff)
  const order = production.produced.C ?? 0
  const peakFraction = goals.peakStart.limit / 100
  const peakOrder = Math.max(0, order - startUnits.peakStart)
  const maxPeakOrder = startUnits.peakStart * peakFraction / (1 - peakFraction)
  const windowSeconds = tariff.demandWindowSeconds
  const remainingSeconds = windowSeconds - snapshot.demand.currentElapsedSec
  const remainingKWh = tariff.contractKW * windowSeconds / 3600 - snapshot.demand.currentWindowKWh
  const maxGridKW = Math.max(0, remainingKWh * 3600 / remainingSeconds)
  const fixedKW = level.fixedLoads.reduce((sum, load) => sum + (snapshot.devices[load.id]?.actualKW ?? 0), 0)
  const canMeetContract = remainingKWh >= -level.scoring.tolerance && fixedKW <= maxGridKW + level.scoring.tolerance
  const demandAction = {
    remainingSeconds,
    cutKW: Math.max(0, gridKW - maxGridKW),
    canMeetContract,
  }
  const orderProgress = { actual: order, target: goals.closing.orderTarget }
  const common = { demandAction, orderProgress }

  if (simSec < semi) return {
    ...common, stage: 'opening' as const, from: opening, until: openingReviewEnd(level),
    totalProgress: { actual: production.totalUnits, target: goals.opening.target },
  }
  if (simSec < cold) return {
    ...common, stage: 'semiStart' as const, from: semi, until: cold,
    semiProgress: { actual: Math.max(0, order - startUnits.semiStart), target: goals.semiStart.target },
  }
  if (simSec < coldEnd) return {
    ...common, stage: 'coldUp' as const, from: cold, until: coldEnd,
    demandTargetKW: goals.coldUp.contract,
    allowedOverages: 0,
    overageCount: demand.filter(({ simSec: start, gridKW: kw }) =>
      start >= cold && start < coldEnd && kw > goals.coldUp.contract + level.scoring.tolerance).length,
  }
  if (simSec < peak) return {
    ...common, stage: 'preparePeak' as const, from: coldEnd, until: peak,
    prePeakProgress: { actual: order, target: goals.closing.orderTarget * (1 - peakFraction) },
  }
  if (simSec < close) return {
    ...common, stage: 'peakStart' as const, from: peak, until: close,
    peakOrder, maxPeakOrder,
  }
  return {
    ...common, stage: 'closing' as const, from: close, until: level.durationGameSeconds,
    totalProgress: { actual: production.totalUnits, target: goals.closing.target },
  }
}

export type DispatchObjectives = NonNullable<ReturnType<typeof dispatchObjectives>>
