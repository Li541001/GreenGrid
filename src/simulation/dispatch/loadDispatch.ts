import type { LevelConfig } from '../../content/levels/schema'
import type { DeviceState } from '../types'
import { isShiftOpen } from '../production/production'

export function resolveLoadDispatch(
  level: LevelConfig,
  simSec: number,
  commands: ReadonlyMap<string, number>,
  orderRemaining: (id: string) => number,
) {
  const minute = Math.floor(simSec / 60)
  const devices: Record<string, DeviceState> = Object.create(null)
  let fixedLoadKW = 0

  for (const load of level.fixedLoads) {
    const actualKW = load.profile.find(([start, end]) => minute >= start && minute < end)?.[2] ?? 0
    devices[load.id] = {
      id: load.id,
      commandRatio: 1,
      actualRatio: actualKW / load.ratedKW,
      actualKW,
      status: 'locked',
    }
    fixedLoadKW += actualKW
  }

  let gridKW = fixedLoadKW
  for (const line of level.lines) {
    const commandRatio = commands.get(line.id) ?? line.initialRatio
    const available = isShiftOpen(line, minute) &&
      (line.mode === 'instant' || orderRemaining(line.id) > 0)
    const actualRatio = available ? commandRatio : 0
    const actualKW = actualRatio * line.ratedKW
    devices[line.id] = {
      id: line.id,
      commandRatio,
      actualRatio,
      actualKW,
      status: !available ? 'off' : actualRatio > 0 ? 'running' : 'idle',
    }
    gridKW += actualKW
  }

  return { devices, fixedLoadKW, gridKW }
}
