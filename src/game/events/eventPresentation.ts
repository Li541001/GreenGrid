import type { ChallengeId } from '../missions/eventChallenges'

const signals = {
  opening: { devices: ['A', 'B', 'C'], tone: 'opening' },
  semiStart: { devices: ['meter'], tone: 'semi' },
  coldUp: { devices: ['cold', 'meter'], tone: 'cold' },
  peakStart: { devices: ['meter'], tone: 'peak' },
  closing: { devices: ['A', 'B', 'C'], tone: 'closing' },
} as const satisfies Record<ChallengeId, {
  devices: readonly string[]
  tone: string
}>

export type EventSignal = {
  devices: readonly string[]
  tone: typeof signals[ChallengeId]['tone']
}

export function eventSignalFor(id: ChallengeId): EventSignal {
  return signals[id]
}
