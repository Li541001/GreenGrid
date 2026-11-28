import { createSite } from '../content/devices/site'
import type { LevelConfig } from '../content/levels/schema'
import { resolveLoadDispatch } from './dispatch/loadDispatch'
import { createBilling, createDemandMeter, createTariff, SECONDS_PER_HOUR } from './economics'
import { createProductionLedger, produceForSecond } from './production/production'
import { mapLoadFlows } from './topology/loadFlows'
import type { LoadSample, SimulationSnapshot } from './types'

export function createSimulation(level: LevelConfig) {
  const commands = new Map(level.lines.map((line) => [line.id, line.initialRatio]))
  const tariff = createTariff(level)
  const meter = createDemandMeter(tariff)
  const billing = createBilling(tariff)
  const production = createProductionLedger(level)
  const loads = [...level.fixedLoads, ...level.lines].map(({ id }) => id)
  const loadFlows = mapLoadFlows(createSite(level), loads)
  const history: LoadSample[] = []
  let simSec = 0

  function setLineRatio(id: string, ratio: number) {
    if (simSec >= level.durationGameSeconds || !commands.has(id) ||
      !Number.isFinite(ratio) || ratio < 0 || ratio > 1) return false
    commands.set(id, ratio)
    return true
  }

  function step() {
    if (simSec >= level.durationGameSeconds) return
    const period = tariff.periodAt(simSec)
    if (!period) throw new Error('Missing tariff for game second ' + simSec)

    const dispatch = resolveLoadDispatch(level, simSec, commands, production.remaining)
    let gridKWh = dispatch.fixedLoadKW / SECONDS_PER_HOUR
    for (const line of level.lines) {
      const ratio = dispatch.devices[line.id].actualRatio
      if (ratio === 0) continue
      const output = produceForSecond(line, ratio, production.remaining(line.id), simSec)
      gridKWh += output.kWh
      production.record(line.id, output.units, output.contributionNTD)
    }

    if (simSec % 60 === 0) history.push({ simSec, gridKW: dispatch.gridKW })
    meter.addSecond(simSec, gridKWh)
    billing.addEnergy(period, gridKWh)
    simSec++
  }

  function read(): SimulationSnapshot {
    const dispatchSec = Math.min(simSec, level.durationGameSeconds - 1)
    const { gridKW, devices } = resolveLoadDispatch(level, dispatchSec, commands, production.remaining)
    const productionState = production.read()
    const demand = meter.snapshot()
    const period = tariff.periodAt(simSec)
    return {
      simSec,
      gridKW,
      devices,
      flows: loadFlows(devices),
      production: productionState,
      demand,
      billing: billing.snapshot(productionState.contributionNTD, demand.periodMaxKW),
      projectedDemandKW: meter.projectedAverageKW(gridKW) ?? 0,
      tariff: { period, effectiveRateNTDPerKWh: period ? tariff.effectiveRate(period) : null },
    }
  }

  return {
    get simSec() { return simSec },
    step,
    read,
    setLineRatio,
    getLoadHistory: (): readonly LoadSample[] => history.map((sample) => ({ ...sample })),
    getDemandHistory: meter.history,
  }
}
