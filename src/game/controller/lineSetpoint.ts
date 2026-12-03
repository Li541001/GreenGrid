export const productionPercentStep = 2.5

export function snapProductionPercent(value: number) {
  return Math.round(value / productionPercentStep) * productionPercentStep
}
