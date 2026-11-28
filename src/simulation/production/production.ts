import type { LevelConfig } from '../../content/levels/schema'
import { SECONDS_PER_HOUR } from '../economics'
import type { ProductionState } from '../types'

type Line = LevelConfig['lines'][number]
const ONE_SECOND_HOURS = 1 / SECONDS_PER_HOUR

export function isShiftOpen(line: Line, minute: number) {
  return minute >= line.startMinute && minute < line.endMinute
}

export function produceForSecond(line: Line, ratio: number, remaining: number, simSec: number) {
  const rate = line.unitsPerHour * ratio
  const possibleUnits = rate * ONE_SECOND_HOURS
  const units = Math.min(possibleUnits, remaining)
  // At order completion only charge the part of this second spent running.
  const hours = units < possibleUnits ? units / rate : ONE_SECOND_HOURS
  const minute = Math.floor(simSec / 60)
  const margin = line.marginOverrides?.find(([start, end]) => minute >= start && minute < end)?.[2]
    ?? line.marginPerUnit
  return { units, kWh: line.ratedKW * ratio * hours, contributionNTD: units * margin }
}

export function createProductionLedger(level: LevelConfig) {
  // Compensated summation keeps an exact whole-shift order from spilling into the next tick.
  const totals = new Map(level.lines.map((line) => [line.id, { units: 0, compensation: 0 }]))
  const orders = new Map(level.lines.flatMap((line) => line.mode === 'backlog' ? [[line.id, line.orderUnits] as const] : []))
  let contributionNTD = 0

  function remaining(id: string) {
    const order = orders.get(id)
    return order === undefined ? Infinity : Math.max(0, order - (totals.get(id)?.units ?? 0))
  }

  function record(id: string, units: number, contribution: number) {
    const total = totals.get(id)
    if (!total) throw new Error('Unknown production line: ' + id)
    const increment = units - total.compensation
    const next = total.units + increment
    total.compensation = (next - total.units) - increment
    total.units = Math.min(next, orders.get(id) ?? Infinity)
    contributionNTD += contribution
  }

  function read(): ProductionState {
    const produced = Object.fromEntries(Array.from(totals, ([id, total]) => [id, total.units]))
    return {
      produced,
      remainingOrder: Object.fromEntries(Array.from(orders.keys(), (id) => [id, remaining(id)])),
      contributionNTD,
      totalUnits: Object.values(produced).reduce((sum, quantity) => sum + quantity, 0),
      // Initialization verifies all the fixed loads have a path to the always-on grid.
      criticalSupplyOK: true,
    }
  }

  return { remaining, record, read }
}

export function meetsProductionObjectives(level: LevelConfig, production: ProductionState) {
  const objectives = level.objectives
  const tolerance = level.scoring.tolerance
  return production.totalUnits + tolerance >= objectives.minTotalUnits &&
    Object.entries(objectives.minUnitsByLine).every(([id, target]) =>
      (production.produced[id] ?? 0) + tolerance >= target) &&
    (!objectives.criticalSupplyRequired || production.criticalSupplyOK)
}
