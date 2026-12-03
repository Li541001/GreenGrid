import { z } from 'zod'
import type { LevelConfig } from '../../content/levels/schema'

const saveSchema = z.object({
  schemaVersion: z.literal(1),
  levelConfigVersion: z.string(),
  tariffVersion: z.string(),
  introSeen: z.boolean(),
  settings: z.object({ volume: z.number().min(0).max(1), reducedMotion: z.boolean() }),
  best: z.object({ score: z.number().min(0).max(100), profit: z.number() }).nullable(),
  unlocked: z.boolean(),
  rewardPoints: z.int().nonnegative().default(0),
})

export type Progress = z.infer<typeof saveSchema>
export const saveKey = 'greengrid-progress'

export function defaultProgress(level: LevelConfig): Progress {
  return {
    schemaVersion: 1, levelConfigVersion: level.levelConfigVersion, tariffVersion: level.tariff.id,
    settings: { volume: 0.45, reducedMotion: false }, introSeen: false, best: null, unlocked: false, rewardPoints: 0,
  }
}

export function loadProgress(level: LevelConfig, storage: Pick<Storage, 'getItem'>) {
  const defaults = defaultProgress(level)
  try {
    const text = storage.getItem(saveKey)
    if (text === null) return { progress: defaults, recovery: false }
    const saved = saveSchema.parse(JSON.parse(text))
    if (saved.levelConfigVersion !== defaults.levelConfigVersion || saved.tariffVersion !== defaults.tariffVersion) {
      return { progress: { ...defaults, settings: saved.settings, rewardPoints: saved.rewardPoints }, recovery: true }
    }
    return { progress: saved, recovery: false }
  } catch {
    return { progress: defaults, recovery: true }
  }
}

export function saveProgress(progress: Progress, storage: Pick<Storage, 'setItem'>) {
  try {
    storage.setItem(saveKey, JSON.stringify(progress))
    return true
  } catch {
    return false
  }
}
