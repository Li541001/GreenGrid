import { Group, InstancedMesh, Line, LineDashedMaterial, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createSite } from '../../src/content/devices/site'
import { loadLevel01 } from '../../src/content/levels/level01'
import { createEnergyNetwork } from '../../src/engine3d/animation/energyNetwork'
import { createPrimitives } from '../../src/engine3d/models/primitives'
import { addElectricalIndicators, createDeviceModel, createTerrain, getDeviceAnimation } from '../../src/engine3d/models/siteModels'
import { createSimulation } from '../../src/simulation/simulation'

const level = loadLevel01()
const site = createSite(level)

it('renders power dots from the simulation and holds their positions while paused', () => {
  const simulation = createSimulation(level)
  const network = createEnergyNetwork(site, level.tariff.contractKW.regular)
  const particles = network.root.children.find((model): model is InstancedMesh => model instanceof InstancedMesh)
  if (!particles) throw new Error('No energy particles in the network')
  const position = () => {
    const result = new Matrix4()
    particles.getMatrixAt(0, result)
    return new Vector3().setFromMatrixPosition(result)
  }
  network.setFlows(simulation.read().flows)
  network.advance(0, 0)
  expect(particles.count).toBeGreaterThan(0)
  const start = position()
  network.advance(0.2, 1)
  const moved = position()
  expect(moved.x).toBeGreaterThan(start.x)
  network.advance(0.2, 0)
  expect(position().distanceTo(moved)).toBeCloseTo(0)
  network.setFlows([])
  network.advance(0, 0)
  expect(particles.count).toBe(0)
})

it('keeps PCC and the responsibility boundary as dashed site markings', () => {
  const materials = createPrimitives()
  for (const id of ['boundary', 'pcc']) {
    expect(createDeviceModel(id, site.devices[id], materials).children).toHaveLength(0)
  }
  const network = createEnergyNetwork(site, level.tariff.contractKW.regular)
  expect(network.root.children.filter((item) => item instanceof Line && item.material instanceof LineDashedMaterial))
    .toHaveLength(2)
})

it('cycles conveyor parcels only while actual load is present and animates refrigeration', () => {
  const materials = createPrimitives()
  const line = createDeviceModel('A', site.devices.A, materials)
  const parcel = line.getObjectByName('anim_parcel_1')
  const animate = getDeviceAnimation(line)
  if (!parcel || !animate) throw new Error('Missing conveyor animation')
  animate(0, 0)
  expect(parcel.visible).toBe(false)
  animate(0, 1)
  const start = parcel.position.clone()
  animate(0.5, 1)
  expect(parcel.visible).toBe(true)
  expect(parcel.position.distanceTo(start)).toBeGreaterThan(0.1)
  animate(2, 1)
  expect(parcel.position.distanceTo(start)).toBeCloseTo(0)
  animate(2, 0)
  expect(parcel.visible).toBe(false)

  const cold = createDeviceModel('cold', site.devices.cold, materials)
  const fan = cold.getObjectByName('anim_cold_fan')
  const animateCold = getDeviceAnimation(cold)
  if (!fan || !animateCold) throw new Error('Missing refrigeration animation')
  const startingRotation = fan.rotation.z
  animateCold(0.04, 1.5)
  expect(fan.rotation.z).not.toBeCloseTo(startingRotation)
})

it('pulses powered switchgear indicators and loops the delivery truck back to its starting pose', () => {
  for (const id of ['grid', 'meter'] as const) {
    const wrapper = new Group()
    const update = addElectricalIndicators(wrapper, id)
    const lamp = wrapper.getObjectByName('anim_supply_lamp')
    if (!(lamp instanceof Mesh) || !(lamp.material instanceof MeshBasicMaterial)) throw new Error('Missing electrical lamp')
    update(0, 0)
    const dark = lamp.material.color.getHex()
    update(0, 1)
    const powered = lamp.material.color.getHex()
    expect(powered).not.toBe(dark)
    update(Math.PI / 6, 1)
    expect(lamp.material.color.getHex()).not.toBe(powered)
    update(Math.PI / 3, 1)
    expect(lamp.material.color.getHex()).toBe(powered)
  }

  const terrain = createTerrain(createPrimitives())
  const truck = terrain.getObjectByName('anim_delivery_truck')
  const drive = getDeviceAnimation(terrain)
  if (!truck || !drive) throw new Error('Missing delivery truck animation')
  const start = truck.position.clone()
  drive(1, 1)
  expect(truck.position.distanceTo(start)).toBeGreaterThan(1)
  drive(2 * (45 + Math.PI * 1.18) / 3.2, 1)
  expect(truck.position.distanceTo(start)).toBeCloseTo(0)
})

it('moves wind and river details independently of lamp visibility and keeps a paused frame stable', () => {
  const terrain = createTerrain(createPrimitives())
  const update = getDeviceAnimation(terrain)
  if (!update) throw new Error('Missing terrain animation')
  const animated = ['anim_tree_crowns', 'anim_canopy_shadows', 'anim_river_glints'].map(name =>
    terrain.getObjectByName(name) as InstancedMesh)
  const firstInstances = () => animated.map(mesh => {
    const matrix = new Matrix4()
    mesh.getMatrixAt(0, matrix)
    return matrix.toArray()
  })
  update(0, 1)
  const start = firstInstances()
  expect(terrain.getObjectByName('anim_lamp_pools')?.visible).toBe(false)
  update(0.7, 0)
  const night = firstInstances()
  for (let i = 0; i < night.length; i++) expect(night[i]).not.toEqual(start[i])
  expect(terrain.getObjectByName('anim_lamp_pools')?.visible).toBe(true)
  update(0.7, 0)
  expect(firstInstances()).toEqual(night)
})
