import type { BillingState, DemandState, Period } from './economics'

export interface DeviceState {
  readonly id: string
  readonly commandRatio: number
  readonly actualRatio: number
  readonly actualKW: number
  readonly status: 'running' | 'idle' | 'locked' | 'off' | 'fault'
}

export interface FlowState {
  readonly edgeId: string
  readonly signedKW: number
}

export interface ProductionState {
  readonly produced: Readonly<Record<string, number>>
  readonly remainingOrder: Readonly<Record<string, number>>
  readonly contributionNTD: number
  readonly totalUnits: number
  readonly criticalSupplyOK: boolean
}

export interface LoadSample {
  readonly simSec: number
  readonly gridKW: number
}

export interface SimulationSnapshot {
  readonly simSec: number
  readonly gridKW: number
  readonly devices: Readonly<Record<string, DeviceState>>
  readonly flows: readonly FlowState[]
  readonly production: ProductionState
  readonly demand: DemandState
  readonly billing: BillingState
  readonly projectedDemandKW: number
  readonly tariff: {
    readonly period: Period | null
    readonly effectiveRateNTDPerKWh: number | null
  }
}
