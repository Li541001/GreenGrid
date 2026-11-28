import type { Site } from '../../content/devices/site'
import type { DeviceState, FlowState } from '../types'

export function mapLoadFlows(site: Site, loadIds: readonly string[]) {
  const incoming = new Map<string, Site['edges'][number]>()
  const downstream = new Map<string, string[]>()

  if (site.devices.grid?.kind !== 'grid') throw new Error('Invalid grid source')
  for (const edge of site.edges) {
    if (!Object.hasOwn(site.devices, edge.from) || !Object.hasOwn(site.devices, edge.to) ||
      downstream.has(edge.id) || edge.to === 'grid') {
      throw new Error('Invalid supply edge: ' + edge.id)
    }
    downstream.set(edge.id, [])
    if (!edge.enabled) continue
    if (incoming.has(edge.to)) throw new Error('Multiple incoming AC paths at ' + edge.to)
    incoming.set(edge.to, edge)
  }

  for (const load of loadIds) {
    const visited = new Set<string>()
    let node = load
    while (node !== 'grid') {
      const edge = incoming.get(node)
      if (!edge || visited.has(node)) throw new Error('No single AC path from the grid to ' + load)
      visited.add(node)
      downstream.get(edge.id)?.push(load)
      node = edge.from
    }
  }

  return (devices: Readonly<Record<string, DeviceState>>): readonly FlowState[] =>
    Array.from(downstream, ([edgeId, loads]) => ({
      edgeId,
      signedKW: loads.reduce((sum, id) => sum + devices[id].actualKW, 0),
    }))
}
