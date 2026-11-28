import copy from '../text/zh-TW/level-01.json'
import type { LevelConfig } from '../levels/schema'

interface DeviceFields {
  name: string
  role: string
  description: string
}

type SiteDevice = DeviceFields & (
  | { kind: 'grid' | 'switch' | 'boundary' | 'meter' | 'transformer' | 'pcc' | 'factory' }
  | { kind: 'fixedLoad'; load: LevelConfig['fixedLoads'][number] }
  | { kind: 'flexLoad'; line: LevelConfig['lines'][number] }
)

export type { SiteDevice }

const infrastructure = {
  grid: { kind: 'grid', ...copy.devices.grid },
  switch: { kind: 'switch', ...copy.devices.switch },
  boundary: { kind: 'boundary', ...copy.devices.boundary },
  meter: { kind: 'meter', ...copy.devices.meter },
  transformer: { kind: 'transformer', ...copy.devices.transformer },
  pcc: { kind: 'pcc', ...copy.devices.pcc },
  factory: { kind: 'factory', ...copy.devices.factory },
} satisfies Record<string, SiteDevice>

const deviceCopy: Record<string, DeviceFields> = copy.devices

const supplyRoute = ['grid', 'switch', 'boundary', 'meter', 'transformer', 'pcc', 'factory'] as const

export function createSite(level: LevelConfig) {
  const devices: Record<string, SiteDevice> = { ...infrastructure }
  const branches = [...level.fixedLoads.map(({ id }) => id), ...level.lines.map(({ id }) => id)]

  for (const load of level.fixedLoads) {
    devices[load.id] = { kind: 'fixedLoad', ...deviceCopy[load.id], name: load.name, load }
  }

  for (const line of level.lines) {
    devices[line.id] = { kind: 'flexLoad', ...deviceCopy[line.id], name: line.name, line }
  }

  return {
    devices,
    edges: [
      ...supplyRoute.slice(1).map((to, index) => ({ from: supplyRoute[index], to })),
      ...branches.map((to) => ({ from: 'factory', to })),
    ].map(({ from, to }) => ({ id: from + '-' + to, from, to, kind: 'ac' as const, enabled: true })),
  }
}

export type Site = ReturnType<typeof createSite>
