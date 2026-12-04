import type { LevelConfig } from '../../content/levels/schema'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { Tariff } from '../../simulation/economics'
import type { SimulationSnapshot } from '../../simulation/types'
import type { DispatchReview, ReferenceEventTargets } from './dispatchReview'

const challenges = [
  { id: 'opening', difficulty: 'easy', reward: 10 },
  { id: 'semiStart', difficulty: 'normal', reward: 20 },
  { id: 'coldUp', difficulty: 'normal', reward: 20 },
  { id: 'peakStart', difficulty: 'hard', reward: 30 },
  { id: 'closing', difficulty: 'normal', reward: 20 },
] as const

export type ChallengeId = typeof challenges[number]['id']

interface EventMetric {
  id: 'openingProduction' | 'semiProduction' | 'coldDemand' | 'coldContract' | 'prePeak' | 'peak' |
    'totalProduction' | 'order' | 'profit'
  actual: number
  target: number
  met: boolean
  limitKW?: number
}

export function isChallengeNotice(id: string): id is ChallengeId {
  return challenges.some((challenge) => challenge.id === id)
}

export function eventSecond(level: LevelConfig, id: string) {
  return (level.events.find((event) => event.id === id)?.minute ?? 0) * 60
}

export function coldDemandWindows(level: LevelConfig, demand: readonly DemandWindow[]) {
  const start = eventSecond(level, 'coldUp')
  const end = eventSecond(level, 'coldDown')
  return demand.filter(({ simSec }) => simSec >= start && simSec < end)
}

export function scoreEventChallenges(level: LevelConfig, tariff: Tariff, goals: ReferenceEventTargets | null,
  snapshot: SimulationSnapshot, demand: readonly DemandWindow[],
  review: Pick<DispatchReview, 'openingUnits' | 'semiUnits' | 'prePeakUnits' | 'peakUnits'>) {
  if (!goals) return []
  const { production, billing } = snapshot
  const tolerance = level.scoring.tolerance
  const minimum = (id: EventMetric['id'], actual: number, target: number): EventMetric => ({
    id, actual, target, met: actual + tolerance >= target,
  })
  const progress = ({ actual, target, met }: EventMetric) => met ? 1 : actual / target
  const metShare = (metrics: readonly EventMetric[]) => metrics.filter(({ met }) => met).length / metrics.length
  const coldWindows = coldDemandWindows(level, demand)
  const windowsWithinTarget = coldWindows.filter(({ gridKW }) => gridKW <= goals.coldUp.maxKW + tolerance).length
  const opening = minimum('openingProduction', review.openingUnits, goals.opening.units)
  const semi = minimum('semiProduction', review.semiUnits, goals.semiStart.units)
  const cold: EventMetric[] = [{
    ...minimum('coldDemand', windowsWithinTarget, goals.coldUp.windows), limitKW: goals.coldUp.maxKW,
  }]
  if (goals.coldUp.maxKW > tariff.contractKW + tolerance) {
    const windowsWithinContract = coldWindows.filter(({ gridKW }) => gridKW <= tariff.contractKW + tolerance).length
    cold.push(minimum('coldContract', windowsWithinContract, goals.coldUp.windows - goals.coldUp.allowedOverages))
  }
  const peak: EventMetric[] = [
    minimum('prePeak', review.prePeakUnits, goals.peakStart.prePeakUnits),
    {
      id: 'peak', actual: review.peakUnits, target: goals.peakStart.maxPeakUnits,
      met: review.peakUnits <= goals.peakStart.maxPeakUnits + tolerance,
    },
  ]
  const closing = [
    minimum('totalProduction', production.totalUnits, goals.closing.units),
    minimum('order', production.produced.C ?? 0, goals.closing.orderUnits),
    minimum('profit', billing.estimatedDailyNetNTD, goals.closing.profit),
  ]
  const outcomes = {
    opening: { completion: progress(opening), metrics: [opening] },
    semiStart: { completion: progress(semi), metrics: [semi] },
    coldUp: { completion: Math.min(...cold.map(progress)), metrics: cold },
    peakStart: { completion: metShare(peak), metrics: peak },
    closing: { completion: metShare(closing), metrics: closing },
  }
  return challenges.map((challenge) => {
    const { completion, metrics } = outcomes[challenge.id]
    return {
      ...challenge, metrics,
      completion: Math.floor(completion * 100),
      points: completion >= 1 ? challenge.reward : 0,
    }
  })
}

export type EventChallengeResult = ReturnType<typeof scoreEventChallenges>[number]
