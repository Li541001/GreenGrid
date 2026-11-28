import type { LevelConfig } from '../../content/levels/schema'
import { createSimulation } from '../../simulation/simulation'

export function buildBaselineForecast(level: LevelConfig) {
  const simulation = createSimulation(level)
  for (const line of level.lines) simulation.setLineRatio(line.id, 1)
  while (simulation.simSec < level.durationGameSeconds) simulation.step()
  return { load: simulation.getLoadHistory(), demand: simulation.getDemandHistory() }
}

export type Forecast = ReturnType<typeof buildBaselineForecast>
