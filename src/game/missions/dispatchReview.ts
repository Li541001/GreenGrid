import type { LevelConfig } from '../../content/levels/schema'
import type { ReplayCommand } from '../controller/gameController'
import type { Period, Tariff } from '../../simulation/economics'
import { createSimulation } from '../../simulation/simulation'
import { coldDemandWindows, eventSecond } from './eventChallenges'
import { referenceFor } from './levelResults'

export function reviewDispatch(level: LevelConfig, tariff: Tariff, replay: readonly ReplayCommand[]) {
  const changes = new Map<number, Map<string, number>>()
  for (const { simSec, payload } of replay) {
    if (payload.type !== 'SET_LINE_RATIO') continue
    const settings = changes.get(simSec) ?? new Map<string, number>()
    settings.set(payload.id, payload.ratio)
    changes.set(simSec, settings)
  }
  const semiStart = eventSecond(level, 'semiStart')
  const semiEnd = eventSecond(level, 'coldUp')
  const peakStart = eventSecond(level, 'peakStart')
  const closing = eventSecond(level, 'closing')
  const boundaries = [...new Set([...changes.keys(), ...tariff.schedule.map((slot) => slot.startSec),
    semiStart, semiEnd, peakStart, closing, level.durationGameSeconds])].sort((a, b) => a - b)
  const simulation = createSimulation(level)
  const reductions: { time: number; period: Period; beforeKW: number; afterKW: number; ids: string[] }[] = []
  const orderByPeriod = { off: 0, satSemi: 0, semi: 0, peak: 0 }
  let openingUnits = 0
  let semiUnits = 0
  let prePeakUnits = 0
  let peakUnits = 0
  let previousTime = 0
  let previousUnits = 0
  for (const time of boundaries) {
    while (simulation.simSec < time) simulation.step()
    const before = simulation.read()
    const completed = before.production.produced.C ?? 0
    if (time === semiStart) {
      openingUnits = before.production.totalUnits
      semiUnits = -completed
    }
    if (time === semiEnd) semiUnits += completed
    if (time === peakStart) prePeakUnits = completed
    if (time === closing) peakUnits = completed - prePeakUnits
    const previousPeriod = tariff.periodAt(previousTime)
    if (previousPeriod) orderByPeriod[previousPeriod] += completed - previousUnits
    previousTime = time
    previousUnits = completed
    const settings = changes.get(time)
    if (!settings || !before.tariff.period) continue
    for (const [id, ratio] of settings) simulation.setLineRatio(id, ratio)
    const after = simulation.read()
    const ids = [...settings.keys()].filter((id) =>
      (after.devices[id]?.actualKW ?? 0) < (before.devices[id]?.actualKW ?? 0) - 1e-6)
    if (ids.length) reductions.push({
      time, period: before.tariff.period, beforeKW: before.gridKW, afterKW: after.gridKW, ids,
    })
  }
  return {
    reductions, orderByPeriod, openingUnits, semiUnits, prePeakUnits, peakUnits,
    final: simulation.read(), demand: simulation.getDemandHistory(),
  }
}

export type DispatchReview = ReturnType<typeof reviewDispatch>

export function referenceEventTargets(level: LevelConfig, tariff: Tariff) {
  const reference = referenceFor(level)
  if (!reference) return null
  const commands: ReplayCommand[] = []
  for (const { minute, u } of reference.referenceSchedule) {
    u.forEach((ratio, index) => commands.push({
      simSec: minute * 60, sequence: commands.length, payload: { type: 'SET_LINE_RATIO', id: level.lines[index].id, ratio },
    }))
  }
  const review = reviewDispatch(level, tariff, commands)
  const coldWindows = coldDemandWindows(level, review.demand)
  const { production, billing } = review.final
  return {
    opening: { units: review.openingUnits },
    semiStart: { units: review.semiUnits },
    coldUp: {
      maxKW: Math.max(0, ...coldWindows.map(({ gridKW }) => gridKW)),
      windows: coldWindows.length,
      allowedOverages: coldWindows.filter(({ gridKW }) => gridKW > tariff.contractKW + level.scoring.tolerance).length,
    },
    peakStart: { prePeakUnits: review.prePeakUnits, maxPeakUnits: review.peakUnits },
    closing: {
      units: production.totalUnits,
      orderUnits: production.produced.C ?? 0,
      profit: Math.max(billing.estimatedDailyNetNTD, reference.reference.profit),
    },
  }
}

export type ReferenceEventTargets = NonNullable<ReturnType<typeof referenceEventTargets>>
