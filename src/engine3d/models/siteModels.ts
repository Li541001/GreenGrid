import { BoxGeometry, Group, MathUtils, Mesh, MeshBasicMaterial } from 'three'
import type { BufferGeometry, Material } from 'three'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { SiteDevice } from '../../content/devices/site'
import { paint } from './primitives'
import type { Primitives } from './primitives'

export const siteSize = { width: 59, depth: 34 }
export const siteBus = [4.2, -1.9] as const

export const positions: Record<string, readonly [x: number, z: number]> = {
  grid: [-24.4, -1.9], switch: [-18.5, -1.9], boundary: [-15.1, -1.9],
  meter: [-11.9, -1.9], transformer: [-6.6, -1.9], pcc: [-2.6, -1.9], factory: [14.1, -0.7],
  cold: [20.6, -4.15], base: [8.1, -4.45], A: [7.4, 2.8], B: [14.1, 2.8], C: [20.8, 2.8],
}

export const sceneMarkers: Record<string, string> = {
  grid: '台電配電', boundary: '責任分界', meter: '計費電表', pcc: '預定 PCC',
  factory: '工廠總覽', base: '基礎維生', cold: '冷凍冷藏', A: 'A', B: 'B', C: 'C',
}

export const sceneLabels: Record<string, [number, number, number]> = {
  grid: [0, 5.9, 0], boundary: [0, 0.3, 0.95], meter: [0, 2.35, 0], pcc: [0, 0.3, 0.95],
  factory: [0, 5.7, -6.5], base: [0, 2.4, 0],
  cold: [0, 3.2, 0], A: [0, 0.78, 3.55], B: [0, 0.78, 3.55], C: [0, 0.78, 3.55],
}

type DeviceAnimation = (elapsedSeconds: number, actualRatio: number) => void
const deviceAnimations = new WeakMap<Group, DeviceAnimation>()

export function getDeviceAnimation(root: Group) {
  return deviceAnimations.get(root)
}

export function createTerrain(p: Primitives) {
  const ground = new Group()
  const { width, depth } = siteSize
  p.slab(ground, width, depth, 0.29, -1.27, paint.frame)
  p.slab(ground, width - 0.35, depth - 0.35, 0.97, -0.31, paint.soil)
  p.slab(ground, width - 0.35, depth - 0.35, 0.34, 0.01, paint.frame)
  p.slab(ground, width - 1.55, depth - 1.55, 0.21, 0.025, paint.grass)

  p.box(ground, 55.8, 0.08, 4.85, 0, 0.055, 12.35, paint.asphalt)
  p.box(ground, 5.05, 0.08, 8.8, -22.3, 0.056, 6.22, paint.asphalt)
  p.box(ground, 18.8, 0.085, 5.2, 14.5, 0.057, 8.9, paint.concrete)
  p.box(ground, 55.6, 0.05, 0.15, 0, 0.11, 14.53, paint.ivory)
  p.box(ground, 46.4, 0.05, 0.15, 4.7, 0.11, 10.01, paint.ivory)
  for (let x = -25.8; x < 27; x += 3.5) p.box(ground, 1.65, 0.05, 0.115, x, 0.112, 12.38, paint.ivory)
  for (let x = 7; x < 24; x += 3.15) p.box(ground, 0.12, 0.026, 2.85, x, 0.116, 8.75, paint.ivory)
  for (let z = 8.35; z < 10; z += 0.37) {
    p.box(ground, 3.8, 0.018, 0.17, -22.3, 0.108, z, paint.ivory)
  }
  // An uninterrupted service strip keeps the separate devices and power route legible.
  p.box(ground, 34.8, 0.07, 5.4, -13.65, 0.045, -1.9, paint.gravel)
  for (const z of [-4.52, 0.72]) {
    p.box(ground, 34.8, 0.065, 0.13, -13.65, 0.059, z, paint.concrete)
  }
  p.box(ground, 21.4, 0.05, 5.2, 14.3, 0.029, -11.25, paint.grassLight)
  for (let x = -26.6; x <= 26.6; x += 2.8) {
    p.box(ground, 0.16, 1.09, 0.16, x, 0.56, -15.18, paint.ivory)
    if (x < 25) fenceRails(ground, p, x + 1.4, -15.18, 2.72, false)
  }
  for (const x of [-27.85, 27.85]) {
    for (let z = -14; z <= 8.4; z += 2.8) {
      p.box(ground, 0.16, 1.07, 0.16, x, 0.56, z, paint.ivory)
      if (z < 7) fenceRails(ground, p, x, z + 1.4, 2.72, true)
    }
  }
  for (const x of [-23.8, -11.8, 2.2, 13.6, 24]) {
    p.box(ground, 3.45, 0.21, 0.17, x, 0.17, 15.38, paint.concrete)
  }

  const trees = [
    [-24.85, -11.85, 4.3], [-21.7, -12.55, 3.8], [-18.65, -11.5, 4.3], [-13.15, -12, 3.55],
    [-9.55, -13.1, 2.8], [-6.1, -10.5, 3.55], [-2.7, -12.2, 4.5], [1, -12.55, 3.2],
    [5.4, -12.95, 2.9], [15.2, -13.1, 3.0], [21.9, -12.7, 3.8], [25.8, -11.65, 4.5],
    [26.4, -7.5, 2.9], [-26.45, 2.8, 3.3], [-25.8, 6.55, 2.5],
    [-13.4, 6.2, 3.25], [-9.8, 7.3, 2.45], [-4.6, 6.4, 3.05], [26.75, 6.6, 2.9],
  ]
  trees.forEach(([x, z, height], i) => p.tree(ground, x, z, height, i % 2 ? paint.pine : paint.leaf))
  for (const x of [-25.5, -17.85, -4.9, 1.25, 25.5]) {
    p.cylinder(ground, 0.08, 0.12, 3.15, x, 1.58, 9.65, paint.charcoal)
    p.box(ground, 0.22, 0.13, 0.67, x, 3.14, 9.86, paint.ivory)
    p.box(ground, 0.35, 0.13, 0.35, x, 0.1, 9.65, paint.concrete)
  }
  const truck = new Group()
  p.box(truck, 3.75, 0.2, 1.45, 0, 0.53, 0, paint.charcoal)
  p.box(truck, 2.45, 1.36, 1.52, -0.55, 1.35, 0, paint.ivory)
  p.box(truck, 2.46, 0.24, 1.54, -0.55, 1.09, 0, paint.sage)
  p.box(truck, 1.1, 1.22, 1.46, 1.25, 1.15, 0, paint.ochre)
  p.box(truck, 0.09, 0.4, 1.23, 1.82, 1.49, 0, paint.glass)
  p.box(truck, 0.62, 0.37, 1.48, 1.45, 1.47, 0, paint.glass)
  for (const z of [-0.48, 0.48]) {
    p.box(truck, 0.115, 0.15, 0.22, 1.824, 0.82, z, paint.ivory)
    p.box(truck, 0.1, 0.16, 0.18, -1.8, 0.83, z, paint.red)
  }
  p.box(truck, 0.08, 0.12, 0.65, 1.87, 0.69, 0, paint.charcoal)
  for (const x of [-1.28, 1.18]) for (const z of [-0.74, 0.74]) {
    p.cylinder(truck, 0.34, 0.34, 0.24, x, 0.36, z, paint.charcoal).rotation.x = Math.PI / 2
    p.cylinder(truck, 0.14, 0.14, 0.245, x, 0.36, z, paint.concrete).rotation.x = Math.PI / 2
  }
  truck.name = 'anim_delivery_truck'
  const terrain = batchStaticGeometry(ground, true)
  terrain.add(batchStaticGeometry(truck, true))
  const straight = 45
  const radius = 1.18
  const turn = Math.PI * radius
  const cycle = 2 * (straight + turn)
  const drive: DeviceAnimation = (seconds) => {
    const distance = (35.1 + seconds * 3.2) % cycle
    const half = straight + turn
    const direction = distance < half ? 1 : -1
    const leg = distance % half
    if (leg < straight) {
      truck.position.set(direction * (leg - straight / 2), 0.09, 12.35 - direction * radius)
      truck.rotation.y = direction > 0 ? 0 : Math.PI
    } else {
      const angle = (leg - straight) / radius
      truck.position.set(direction * (straight / 2 + Math.sin(angle) * radius), 0.09, 12.35 - direction * Math.cos(angle) * radius)
      truck.rotation.y = (direction > 0 ? 0 : Math.PI) - angle
    }
  }
  drive(0, 1)
  deviceAnimations.set(terrain, drive)
  return terrain
}

export function addElectricalIndicators(wrapper: Group, id: 'grid' | 'meter'): DeviceAnimation {
  const isMeter = id === 'meter'
  const count = isMeter ? 1 : 3
  const lamps = Array.from({ length: count }, (_, index) => {
    const lamp = new Mesh(
      new BoxGeometry(isMeter ? 0.13 : 0.17, isMeter ? 0.08 : 0.11, 0.055),
      new MeshBasicMaterial({ color: 0x306677 }),
    )
    lamp.name = 'anim_supply_lamp'
    lamp.position.set(isMeter ? -0.105 : (index - 1) * 0.27, isMeter ? 1.44 : 1.14, isMeter ? 1.075 : 1.02)
    wrapper.add(lamp)
    return lamp.material
  })
  const dark = lamps[0].color.clone()
  const bright = dark.clone().setHex(isMeter ? 0x72efac : 0x54defb)
  return (seconds, ratio) => lamps.forEach((material, index) => {
    const intensity = ratio > 0 ? 0.2 + 0.8 * (Math.cos(seconds * 6 - index * 1.25) + 1) / 2 : 0
    material.color.copy(dark).lerp(bright, intensity)
  })
}

function batchStaticGeometry(root: Group, includeNested: boolean) {
  const byMaterial = new Map<Material, Mesh[]>()
  root.updateMatrixWorld(true)
  const inverseRoot = root.matrixWorld.clone().invert()
  const collect = (object: object) => {
    if (!(object instanceof Mesh) || Array.isArray(object.material) || object.name.startsWith('anim_')) return
    const batch = byMaterial.get(object.material) ?? []
    batch.push(object)
    byMaterial.set(object.material, batch)
  }
  if (includeNested) root.traverse(collect)
  else root.children.forEach(collect)

  for (const [material, meshes] of byMaterial) {
    if (meshes.length <= 1) continue
    const geometries: BufferGeometry[] = meshes.map((object) => {
      const geometry = object.geometry.index
        ? object.geometry.toNonIndexed()
        : object.geometry.clone()
      return geometry.applyMatrix4(inverseRoot.clone().multiply(object.matrixWorld))
    })
    const merged = mergeBufferGeometries(geometries)
    for (const geometry of geometries) geometry.dispose()
    if (!merged) continue
    for (const mesh of meshes) mesh.removeFromParent()
    const mesh = new Mesh(merged, material)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  return root
}

function fenceRails(root: Group, p: Primitives, x: number, z: number, length: number, alongZ: boolean) {
  const width = alongZ ? 0.09 : length
  const depth = alongZ ? length : 0.09
  for (const y of [0.41, 0.86]) p.box(root, width, 0.085, depth, x, y, z, paint.ivory)
}

function factory(root: Group, p: Primitives) {
  p.box(root, 21.4, 0.35, 15.3, 0, 0.18, 0, paint.concrete)
  p.box(root, 20.65, 0.06, 14.8, 0, 0.373, 0, paint.ivory)
  p.box(root, 20.9, 4.3, 0.48, 0, 2.43, -7.25, paint.cream)
  const entryZ = siteBus[1] - positions.factory[1]
  const entryLeft = entryZ - 0.92
  const entryRight = entryZ + 0.92
  p.box(root, 0.45, 4.3, entryLeft + 7.4, -10.32, 2.43, (entryLeft - 7.4) / 2, paint.wall)
  p.box(root, 0.45, 4.3, 3 - entryRight, -10.32, 2.43, (entryRight + 3) / 2, paint.wall)
  p.box(root, 0.45, 2.6, 1.84, -10.32, 3.28, entryZ, paint.wall)
  p.box(root, 0.53, 0.16, 2.18, -10.31, 1.89, entryZ, paint.pine)
  for (const z of [entryLeft, entryRight]) p.box(root, 0.54, 1.52, 0.17, -10.31, 1.11, z, paint.pine)
  p.box(root, 0.51, 0.58, 4.9, 10.35, 0.58, 4.7, paint.cream)
  p.box(root, 0.48, 2.25, 6.8, 10.35, 1.43, -3.88, paint.cream)
  const roof = p.box(root, 21.8, 0.27, 4, 0, 4.84, -5.62, paint.sage)
  roof.rotation.x = -0.12
  for (let x = -10; x <= 10.3; x += 1.1) {
    p.box(root, 0.085, 0.085, 3.92, x, 4.995, -5.62, paint.pine).rotation.x = -0.12
  }
  p.box(root, 21.85, 0.34, 0.27, 0, 4.995 + 0.1, -7.65, paint.dark)
  p.box(root, 21.85, 0.25, 0.24, 0, 4.62, -3.63, paint.pine)
  for (const x of [-10.1, -3.6, 3.6, 10.1]) p.box(root, 0.3, 4.1, 0.31, x, 2.38, -3.68, paint.pine)
  for (const x of [-5.3, 5.2]) {
    p.box(root, 0.3, 0.24, 1.08, x, 5.14, -5.73, paint.metal)
    p.box(root, 0.46, 0.13, 1.23, x, 5.29, -5.73, paint.dark)
  }
  p.cylinder(root, 0.085, 0.085, 19.8, 0, 2.21, -6.91, paint.copper).rotation.z = Math.PI / 2
  for (const x of [-9.7, -4.35, 0.13, 5.05, 9.6]) {
    p.box(root, 0.14, 0.22, 0.19, x, 2.2, -6.92, paint.charcoal)
  }
  for (const x of [-8.75, 8.75]) {
    p.cylinder(root, 0.08, 0.08, 1.73, x, 1.34, -6.9, paint.copper)
    p.box(root, 0.38, 0.22, 0.25, x, 2.2, -6.87, paint.copper)
  }
  for (const x of [-7.7, -3.1, 1.5, 6.8]) {
    p.box(root, 2.62, 1.21, 0.12, x, 3.22, -6.96, paint.ivory)
    for (const pane of [-0.84, 0, 0.84]) p.box(root, 0.74, 0.89, 0.125, x + pane, 3.22, -6.88, paint.glass)
  }
  for (const z of [-5.6, -2.67, 0.24]) {
    p.box(root, 0.1, 1.15, 1.68, -10.067, 3.26, z, paint.ivory)
    p.box(root, 0.11, 0.88, 1.41, -10.02, 3.26, z, paint.glass)
  }
  for (const x of [-9.8, -3.34, 3.34, 9.8]) p.box(root, 0.09, 0.01, 9.71, x, 0.408, 1.92, paint.ochre)
  for (const [x, color] of [[-6.7, paint.teal], [0, paint.blue], [6.7, paint.ochre]]) {
    p.box(root, 3.55, 0.014, 0.18, x, 0.412, 6.99, color)
    p.box(root, 1.6, 0.08, 0.37, x, 0.39, 7.78, paint.concrete)
  }
  for (const z of [4.1, 5.05, 6, 6.95]) {
    p.box(root, 0.93, 0.012, 0.13, -9.16, 0.413, z, paint.ivory)
  }
  const dock = p.box(root, 3, 0.3, 1.7, 6.6, 0.19, 7.9, paint.wall)
  dock.castShadow = false
  p.box(root, 21.35, 0.28, 0.14, 0, 0.38, 7.58, paint.pine)
}

function conveyor(root: Group, p: Primitives, tint: number): DeviceAnimation {
  p.box(root, 3.56, 0.13, 6.75, 0, 0.46, 0.04, paint.concrete)
  for (const x of [-0.84, 0.84]) for (const z of [-2.05, 0, 2.05]) {
    p.box(root, 0.21, 0.87, 0.24, x, 0.95, z, paint.dark)
    p.box(root, 0.32, 0.09, 0.37, x, 0.57, z, paint.charcoal)
  }
  p.box(root, 1.98, 0.32, 5.08, 0, 1.43, 0, paint.charcoal)
  const rollers: Group[] = []
  let rollerIndex = 0
  for (let z = -2.37; z < 2.48; z += 0.29) {
    if (rollerIndex++ % 3 === 0) {
      const axle = new Group()
      axle.position.set(0, 1.59, z)
      axle.rotation.z = Math.PI / 2
      root.add(axle)
      const wheel = new Group()
      p.cylinder(wheel, 0.106, 0.106, 1.52, 0, 0, 0, paint.metal)
      p.box(wheel, 0.025, 1.48, 0.02, 0, 0, 0.11, paint.cream)
      axle.add(wheel)
      rollers.push(wheel)
    } else {
      p.cylinder(root, 0.105, 0.105, 1.52, 0, 1.59, z, paint.concrete).rotation.z = Math.PI / 2
    }
  }
  for (const x of [-0.92, 0.92]) p.box(root, 0.22, 0.34, 5.18, x, 1.59, 0, tint)
  p.box(root, 2.48, 1.5, 1.62, 0, 1.26, -2.51, tint)
  p.box(root, 2.53, 0.23, 1.68, 0, 2.08, -2.51, paint.ivory)
  p.box(root, 0.94, 0.36, 0.08, 0.55, 1.77, -1.68, paint.dark)
  p.box(root, 0.48, 0.16, 0.10, 0.55, 1.8, -1.62, paint.glass)
  for (const x of [-0.4, -0.63, -0.86]) {
    p.box(root, 0.11, 0.14, 0.10, x, 1.79, -1.63, paint.charcoal)
  }
  p.cylinder(root, 0.14, 0.17, 0.3, 0.7, 2.33, -2.6, paint.ochre)
  p.cylinder(root, 0.195, 0.195, 0.06, 0.7, 2.19, -2.6, paint.charcoal)
  const statusLamp = p.cylinder(root, 0.135, 0.135, 0.172, 0.7, 2.395, -2.6, paint.sage)
  statusLamp.name = 'anim_status_lamp'
  p.box(root, 0.42, 0.85, 0.45, -1.54, 0.89, 0.84, tint)
  p.box(root, 0.5, 0.21, 0.54, -1.54, 1.42, 0.86, paint.charcoal)
  for (const [x, z] of [[1.34, 2.8], [-1.28, 2.8], [1.35, 1.99]]) {
    p.box(root, 0.8, 0.49, 0.7, x, 0.76, z, tint)
    p.box(root, 0.81, 0.075, 0.71, x, 1.02, z, paint.ivory)
    p.box(root, 0.36, 0.13, 0.03, x, 0.81, z + 0.352, paint.ivory)
  }
  const parcels = Array.from({ length: 3 }, (_, index) => {
    const parcel = new Group()
    parcel.name = 'anim_parcel_' + (index + 1)
    p.box(parcel, 0.62, 0.34, 0.52, 0, 0.17, 0, paint.ochre)
    p.box(parcel, 0.13, 0.025, 0.54, 0, 0.35, 0, paint.cream)
    p.box(parcel, 0.23, 0.11, 0.022, 0.09, 0.18, 0.268, paint.ivory)
    parcel.visible = false
    root.add(parcel)
    return parcel
  })
  statusLamp.visible = false
  return (elapsedSeconds, actualRatio) => {
    const powered = actualRatio > 0
    statusLamp.visible = powered
    for (const roller of rollers) roller.rotation.y = -elapsedSeconds * 10.5
    parcels.forEach((parcel, index) => {
      const progress = (elapsedSeconds * 0.5 + index / parcels.length) % 1
      parcel.visible = powered && progress > 0.04 && progress < 0.96
      parcel.position.set(0, 1.7, MathUtils.lerp(-1.68, 2.48, progress))
    })
  }
}

function industrialUnit(root: Group, p: Primitives, width: number, height: number, color: number) {
  p.box(root, width + 0.53, 0.17, 2.35, 0, 0.1, 0, paint.concrete)
  p.box(root, width, height, 1.77, 0, height / 2 + 0.18, 0, color)
  p.box(root, width * 0.87, height * 0.87, 0.082, 0, height / 2 + 0.18, 0.88, color)
  p.box(root, width + 0.12, 0.18, 1.9, 0, height + 0.2, 0, paint.ivory)
  p.box(root, width * 0.52, 0.27, 0.09, 0, height * 0.79 + 0.18, 0.94, paint.dark)
  p.box(root, width * 0.28, 0.105, 0.1, 0, height * 0.79 + 0.18, 1, paint.ochre)
  p.box(root, 0.095, Math.min(0.29, height * 0.25), 0.085, width * 0.37, 0.19 + height * 0.59, 0.959, paint.charcoal)
  for (let i = 0; i < 4; i++) {
    const y = 0.35 + height * i * 0.058
    p.box(root, width * 0.6, 0.04, 0.07, 0, y, 0.93, paint.charcoal)
    p.box(root, 0.055, 0.037, 0.53, width / 2 + 0.025, y, 0.29, paint.dark)
  }
  p.box(root, 0.07, 0.14, 0.59, width / 2 + 0.006, height * 0.73 + 0.18, 0.28, paint.cream)
}

function coldStorage(root: Group, p: Primitives): DeviceAnimation {
  p.box(root, 5.2, 0.18, 3.2, 0, 0.49, 0, paint.concrete)
  p.box(root, 4.9, 2.27, 2.76, 0, 1.68, 0, paint.blue)
  p.box(root, 5.02, 0.17, 2.86, 0, 2.89, 0, paint.ivory)
  p.box(root, 4.68, 0.15, 0.07, 0, 0.683, 1.41, paint.charcoal)
  for (const x of [-1.21, 0.68]) {
    p.box(root, 1.71, 1.97, 0.09, x, 1.58, 1.384, paint.dark)
    p.box(root, 1.54, 1.81, 0.1, x, 1.58, 1.42, paint.ivory)
    p.box(root, 0.15, 0.43, 0.12, x + 0.55, 1.51, 1.49, paint.dark)
    p.box(root, 0.073, 0.27, 0.076, x + 0.61, 1.51, 1.575, paint.metal)
    for (const y of [1, 2.23]) p.box(root, 0.19, 0.18, 0.11, x - 0.69, y, 1.5, paint.metal)
  }
  p.box(root, 0.12, 0.59, 1.3, 2.49, 2.24, 0.03, paint.metal)
  for (const y of [2.05, 2.17, 2.29, 2.41]) p.box(root, 0.075, 0.045, 1.24, 2.57, y, 0.03, paint.dark)
  p.box(root, 0.84, 0.15, 0.65, 1.66, 3.04, -0.32, paint.metal)

  // The small outlet fan is visible from the open side of the factory.
  const axis = new Group()
  axis.position.set(1.89, 2.24, 1.49)
  root.add(axis)
  p.cylinder(axis, 0.494, 0.494, 0.16, 0, 0, -0.02, paint.metal).rotation.x = Math.PI / 2
  p.cylinder(axis, 0.407, 0.407, 0.179, 0, 0, 0, paint.charcoal).rotation.x = Math.PI / 2
  const rotor = new Group()
  rotor.name = 'anim_cold_fan'
  rotor.position.z = 0.11
  axis.add(rotor)
  for (let blade = 0; blade < 5; blade++) {
    const offset = blade * 2 * Math.PI / 5
    p.box(rotor, 0.11, 0.34, 0.036, -Math.sin(offset) * 0.184, Math.cos(offset) * 0.184, 0, paint.ivory)
      .rotation.z = offset + 0.24
  }
  p.cylinder(rotor, 0.111, 0.111, 0.08, 0, 0, 0, paint.metal).rotation.x = Math.PI / 2
  return (elapsedSeconds) => {
    rotor.rotation.z = -elapsedSeconds * 7
  }
}

export function createDeviceModel(id: string, device: SiteDevice, p: Primitives) {
  const root = new Group()
  switch (device.kind) {
    case 'factory':
      factory(root, p)
      break
    case 'flexLoad':
      deviceAnimations.set(root, conveyor(root, p, id === 'A' ? paint.teal : id === 'B' ? paint.blue : paint.ochre))
      break
    case 'fixedLoad':
      if (id === 'cold') {
        deviceAnimations.set(root, coldStorage(root, p))
      } else {
        root.position.y = 0.4
        industrialUnit(root, p, 1.65, 1.62, paint.sage)
      }
      break
    case 'grid':
      industrialUnit(root, p, 3.02, 1.52, paint.sage)
      for (const z of [-0.62, 0.62]) {
        p.box(root, 0.24, 5.25, 0.24, -0.65, 2.63, z, paint.charcoal)
      }
      p.box(root, 0.27, 0.21, 2.9, -0.65, 4.95, 0, paint.charcoal)
      p.box(root, 0.22, 0.15, 2.63, -0.65, 4.21, 0, paint.charcoal)
      for (const z of [-1.15, 0, 1.15]) {
        p.cylinder(root, 0.14, 0.19, 0.47, -0.65, 5.19, z, paint.ivory)
        for (const y of [5.08, 5.21, 5.34]) p.cylinder(root, 0.2, 0.2, 0.065, -0.65, y, z, paint.ivory)
      }
      p.cylinder(root, 0.037, 0.037, 3.05, -0.52, 3.18, 0.54, paint.copper)
      break
    case 'switch':
      industrialUnit(root, p, 1.5, 1.08, paint.blue)
      break
    case 'boundary':
    case 'pcc':
      break
    case 'meter':
      industrialUnit(root, p, 1.62, 1.74, paint.cream)
      p.box(root, 0.65, 0.53, 0.09, 0, 1.3, 0.955, paint.metal)
      p.box(root, 0.46, 0.23, 0.1, 0, 1.35, 1.008, paint.glass)
      for (const x of [-0.135, 0, 0.135]) p.box(root, 0.062, 0.056, 0.1, x, 1.126, 1.009, paint.charcoal)
      break
    case 'transformer':
      industrialUnit(root, p, 2.16, 1.38, paint.blue)
      for (const x of [-0.68, 0, 0.68]) {
        p.cylinder(root, 0.13, 0.23, 0.45, x, 1.76, 0, paint.ivory)
        for (const y of [1.66, 1.79, 1.92]) p.cylinder(root, 0.215, 0.215, 0.067, x, y, 0, paint.charcoal)
      }
      for (const z of [-0.53, -0.27, 0, 0.27, 0.53]) {
        p.box(root, 0.23, 0.82, 0.11, 1.11, 0.798, z, paint.metal)
      }
      break
  }
  return batchStaticGeometry(root, false)
}
