import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { ProductionState } from '../../simulation/types'
import type { DispatchReview } from './dispatchReview'

const openingTarget = 180
const semiTarget = 120
const peakShareLimit = 0.2
const challenges = [
  { id: 'opening', difficulty: 'easy', reward: 10 },
  { id: 'semiStart', difficulty: 'normal', reward: 20 },
  { id: 'coldUp', difficulty: 'normal', reward: 20 },
  { id: 'peakStart', difficulty: 'hard', reward: 30 },
  { id: 'closing', difficulty: 'normal', reward: 20 },
] as const

export type ChallengeId = typeof challenges[number]['id']
export function isChallengeNotice(id: string): id is ChallengeId {
  return challenges.some((challenge) => challenge.id === id)
}

export function eventSecond(level: LevelConfig, id: string) {
  return (level.events.find((event) => event.id === id)?.minute ?? 0) * 60
}

export function openingReviewEnd(level: LevelConfig) {
  return Math.min(level.durationGameSeconds, eventSecond(level, 'opening') + 3600)
}

export function challengeGoalValues(level: LevelConfig, tariff: Tariff) {
  return {
    opening: { target: openingTarget },
    semiStart: { target: semiTarget },
    coldUp: { contract: tariff.contractKW },
    peakStart: { limit: peakShareLimit * 100 },
    closing: { target: level.objectives.minTotalUnits, orderTarget: level.objectives.minUnitsByLine.C ?? 0 },
  }
}

export function scoreEventChallenges(level: LevelConfig, tariff: Tariff, production: ProductionState,
  demand: readonly DemandWindow[], review: Pick<DispatchReview, 'openingUnits' | 'semiUnits' | 'orderByPeriod'>) {
  const start = eventSecond(level, 'coldUp')
  const end = eventSecond(level, 'coldDown')
  const expectedWindows = Math.max(1, (end - start) / tariff.demandWindowSeconds)
  const tolerance = level.scoring.tolerance
  const safeWindows = demand.filter(({ simSec, gridKW }) => simSec >= start && simSec < end &&
    gridKW <= tariff.contractKW + tolerance).length
  const units = production.totalUnits
  const target = level.objectives.minTotalUnits
  const order = production.produced.C ?? 0
  const orderTarget = level.objectives.minUnitsByLine.C ?? 0
  const totalMet = units + tolerance >= target
  const orderMet = order + tolerance >= orderTarget
  const peakShare = order > tolerance ? review.orderByPeriod.peak / order : 0
  const shifted = peakShare <= peakShareLimit + tolerance

  const outcomes = {
    opening: {
      completion: review.openingUnits + tolerance >= openingTarget ? 1 : review.openingUnits / openingTarget,
      values: { units: review.openingUnits, target: openingTarget },
    },
    semiStart: {
      completion: review.semiUnits + tolerance >= semiTarget ? 1 : review.semiUnits / semiTarget,
      values: { units: review.semiUnits, target: semiTarget },
    },
    coldUp: { completion: safeWindows / expectedWindows, values: { safe: safeWindows, total: expectedWindows } },
    peakStart: {
      completion: (Number(orderMet) + Number(shifted && order > tolerance)) / 2,
      values: { units: order, target: orderTarget, share: peakShare * 100 },
    },
    closing: {
      completion: (Number(totalMet) + Number(orderMet)) / 2,
      values: { units, target, order, orderTarget },
    },
  }
  return challenges.map((challenge) => {
    const { completion, values } = outcomes[challenge.id]
    return {
      ...challenge, values,
      completion: Math.min(100, Math.floor(completion * 100)),
      points: completion >= 1 ? challenge.reward : 0,
    }
  })
}

export type EventChallengeResult = ReturnType<typeof scoreEventChallenges>[number]
