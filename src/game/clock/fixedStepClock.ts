export function createFixedStepClock(stepSeconds: number) {
  let accumulatedSeconds = 0
  const tolerance = stepSeconds * 1e-9

  return {
    clear() {
      accumulatedSeconds = 0
    },
    advance(gameSeconds: number, tick: () => boolean) {
      accumulatedSeconds += gameSeconds
      while (accumulatedSeconds + tolerance >= stepSeconds) {
        accumulatedSeconds = Math.max(0, accumulatedSeconds - stepSeconds)
        if (!tick()) {
          accumulatedSeconds = 0
          break
        }
      }
    },
  }
}
