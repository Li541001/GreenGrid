export function createFixedStepClock(stepSeconds: number) {
  let accumulatedSeconds = 0
  const tolerance = stepSeconds * 1e-9

  return {
    clear() {
      accumulatedSeconds = 0
    },
    advance(elapsedSeconds: number, tick: () => boolean) {
      accumulatedSeconds += elapsedSeconds
      const steps = Math.floor((accumulatedSeconds + tolerance) / stepSeconds)
      accumulatedSeconds = Math.max(0, accumulatedSeconds - steps * stepSeconds)
      for (let index = 0; index < steps; index++) {
        if (!tick()) {
          accumulatedSeconds = 0
          break
        }
      }
    },
  }
}
