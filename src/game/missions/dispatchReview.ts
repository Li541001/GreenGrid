import type { LevelConfig } from '../../content/levels/schema'
import type { ReplayCommand } from '../controller/gameController'
import type { Period, Tariff } from '../../simulation/economics'
import { createSimulation } from '../../simulation/simulation'

export function reviewDispatch(level: LevelConfig, tariff: Tariff, replay: readonly ReplayCommand[]) {
  const changes = new Map<number, Map<string, number>>()
  for (const { simSec, payload } of replay) {
    if (payload.type !== 'SET_LINE_RATIO') continue
    const settings = changes.get(simSec) ?? new Map<string, number>()
    settings.set(payload.id, payload.ratio)
    changes.set(simSec, settings)
  }
  const boundaries = [...new Set([...changes.keys(), ...tariff.schedule.map((slot) => slot.startSec),
    level.durationGameSeconds])].sort((a, b) => a - b)
  const simulation = createSimulation(level)
  const reductions: { time: number; period: Period; beforeKW: number; afterKW: number; ids: string[] }[] = []
  const orderByPeriod = { off: 0, satSemi: 0, semi: 0, peak: 0 }
  let previousTime = 0
  let previousUnits = 0
  for (const time of boundaries) {
    while (simulation.simSec < time) simulation.step()
    const before = simulation.read()
    const completed = before.production.produced.C ?? 0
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
  return { reductions, orderByPeriod }
}

export type DispatchReview = ReturnType<typeof reviewDispatch>
