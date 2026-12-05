import {
  BoxGeometry, Color, DynamicDrawUsage, Group, IcosahedronGeometry,
  InstancedMesh, MathUtils, MeshBasicMaterial, Object3D, PlaneGeometry, PointLight,
} from 'three'
import type { Vector3 } from 'three'
import { paint } from './primitives'
import type { Primitives } from './primitives'

type Tree = readonly [x: number, z: number, height: number]
const siteTrees: Tree[] = [
  [-24.9, -11.9, 4.3], [-21.7, -12.6, 3.7], [-18.7, -11.5, 4.2], [-13.2, -12, 3.5],
  [-9.6, -13.1, 2.8], [-6.1, -10.5, 3.6], [-2.7, -12.2, 4.4], [1, -12.6, 3.2], [5.4, -13, 2.8],
  [15.2, -13.1, 3], [21.9, -12.7, 3.7], [25.8, -11.7, 4.4], [26.4, -7.5, 2.9], [-26.5, 2.8, 3.3],
  [-25.8, 6.6, 2.5], [-13.4, 6.2, 3.2], [-9.8, 7.3, 2.5], [-4.6, 6.4, 3.1], [26.7, 6.6, 2.9],
]
function surfaceDetails(g: Group, p: Primitives) {
  for (const x of [-18, -7, 4, 18]) {
    p.box(g, 1.13, 0.024, 0.45, x, 0.118, 10.23, paint.charcoal)
    for (let j = -2; j <= 2; j++) p.box(g, 0.07, 0.021, 0.4, x + j * 0.2, 0.135, 10.23, paint.metal)
  }
  for (const x of [-21.3, -16.6, -9.2, -4.3, 0.5]) {
    for (const z of [-3.2, -0.54]) p.box(g, 0.045, 0.018, 2.5, x, 0.088, z, 0xaba68e)
  }
  for (const x of [3.8, 24.6]) {
    p.cylinder(g, 0.14, 0.18, 0.8, x, 0.49, 8.6, paint.ochre)
    p.cylinder(g, 0.155, 0.162, 0.18, x, 0.6, 8.6, paint.charcoal)
  }
  for (const [x, z] of [[-8.8, 11.55], [3.4, 13.45]]) {
    p.cylinder(g, 0.51, 0.51, 0.02, x, 0.107, z, paint.charcoal)
    p.cylinder(g, 0.44, 0.44, 0.02, x, 0.121, z, paint.metal)
    for (const dx of [-0.2, 0, 0.2]) p.box(g, 0.035, 0.015, 0.47, x + dx, 0.138, z, paint.charcoal)
  }
}

export function buildLandscape(ground: Group, p: Primitives) {
  surfaceDetails(ground, p)
  const moving = new Group()
  const trees = siteTrees.map(([x, z, height]) => ({ x, z, height, y: 0.04 }))
  const shade = new MeshBasicMaterial({ color: 0x243d38, transparent: true, opacity: 0.28, depthWrite: false, map: p.falloff })
  const shadowPlane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const treeShadows = new InstancedMesh(shadowPlane, shade, trees.length)
  treeShadows.name = 'anim_canopy_shadows'
  treeShadows.instanceMatrix.setUsage(DynamicDrawUsage)
  treeShadows.frustumCulled = false
  treeShadows.renderOrder = -2
  const leafShape = new IcosahedronGeometry(1, 1)
  leafShape.computeVertexNormals()
  const crowns = new InstancedMesh(leafShape, p.material(0xffffff), trees.length * 4)
  crowns.name = 'anim_tree_crowns'
  crowns.instanceMatrix.setUsage(DynamicDrawUsage)
  crowns.castShadow = crowns.receiveShadow = true
  crowns.frustumCulled = false
  const tint = new Color(), pose = new Object3D()
  const greens = [0x6d8e4e, 0x89a451, 0x548558, 0xa9b85d]
  trees.forEach(({ x, z, height: h, y }, i) => {
    p.cylinder(ground, h * 0.037, h * 0.052, h * 0.64, x, y + h * 0.32, z, paint.bark)
    for (const sign of [-1, 1]) p.beam(ground, [x, y + h * 0.43, z], [x + sign * h * 0.16, y + h * 0.69, z + sign * 0.26], h * 0.025, paint.bark)
    for (let j = 0; j < 4; j++) {
      tint.setHex(greens[(i + j) % greens.length]).convertSRGBToLinear()
      crowns.setColorAt(i * 4 + j, tint)
    }
  })
  moving.add(crowns, treeShadows)

  // Planted strips separate the utility walk and access road without hiding their cables.
  const shrubs = new InstancedMesh(leafShape, p.material(0xffffff), 48)
  const beds = [[-18.6, 4.25], [-7.9, 5.35], [-12.2, -8.55], [10, -11.25], [-24.3, -8.7], [21, -11.25]]
  beds.forEach(([x, z], i) => {
    p.housing(ground, 3.8, 0.17, 1.25, x, 0.13, z, 0xa5ac8e, 0.08)
    for (let j = 0; j < 8; j++) {
      const width = 0.36 + (1 + Math.cos(i + j * 2)) * 0.11
      pose.position.set(x - 1.42 + Math.floor(j / 2) * 0.9, 0.36 + width * 0.26, z + (j % 2 - 0.5) * 0.51)
      pose.rotation.set(0, j * 1.8, 0.13)
      pose.scale.set(width * 1.15, width, width)
      pose.updateMatrix()
      shrubs.setMatrixAt(i * 8 + j, pose.matrix)
      shrubs.setColorAt(i * 8 + j, tint.setHex(j % 3 ? 0x80945e : 0xa4ad71).convertSRGBToLinear())
    }
  })
  shrubs.castShadow = shrubs.receiveShadow = true
  moving.add(shrubs)
  pose.rotation.set(0, 0, 0)
  pose.scale.set(1, 1, 1)

  const posts = [-25.5, -17.85, -4.9, 1.25, 25.5]
  const lens = new MeshBasicMaterial({ color: 0xffdc92 })
  const lampHeads = new InstancedMesh(new BoxGeometry(0.41, 0.088, 0.74), lens, posts.length)
  const poolMaterial = new MeshBasicMaterial({ color: 0xffdb8c, transparent: true, depthWrite: false, map: p.falloff })
  const pools = new InstancedMesh(new PlaneGeometry(4.9, 6.3).rotateX(-Math.PI / 2), poolMaterial, posts.length)
  pools.name = 'anim_lamp_pools'
  const streetLights: PointLight[] = []
  posts.forEach((x, i) => {
    const z = 9.52
    p.box(ground, 0.47, 0.23, 0.47, x, 0.16, z, paint.concrete)
    p.cylinder(ground, 0.074, 0.13, 3.3, x, 1.82, z, paint.charcoal)
    p.cylinder(ground, 0.15, 0.15, 0.16, x, 0.49, z, paint.ochre)
    p.beam(ground, [x, 3.31, z], [x, 3.72, z + 0.63], 0.087, paint.dark)
    p.housing(ground, 0.46, 0.16, 0.81, x, 3.7, z + 0.88, paint.dark, 0.05)
    pose.position.set(x, 3.595, z + 0.88)
    pose.updateMatrix()
    lampHeads.setMatrixAt(i, pose.matrix)
    pose.position.set(x, 0.163, z + 1.74)
    pose.updateMatrix()
    pools.setMatrixAt(i, pose.matrix)
    if (i % 2 === 0) {
      const light = new PointLight(0xffbd78, 0, 6.6, 2)
      light.position.set(x, 3.36, z + 0.92)
      streetLights.push(light)
      moving.add(light)
    }
  })
  moving.add(lampHeads, pools)
  const phases = trees.map(({ x, z }) => x * 0.68 + z * 0.23)
  let lastTime = -1
  let lastShadowAngle = 0
  let lastShadowLength = 0
  function update(time: number, daylight: number, sunlight?: Vector3) {
    poolMaterial.opacity = (1 - daylight) * 0.44
    pools.visible = poolMaterial.opacity > 0.01
    for (const light of streetLights) light.intensity = (1 - daylight) * 0.48
    lens.color.setRGB(1, 0.66 + daylight * 0.12, 0.29 + daylight * 0.4)
    const shadowAngle = sunlight ? Math.atan2(sunlight.z, -sunlight.x) : 0.53
    const shadowLength = sunlight ? MathUtils.clamp(Math.hypot(sunlight.x, sunlight.z) / sunlight.y, 0.42, 2.5) : 0.65
    const shadowReach = 0.24 + shadowLength * daylight * 0.45
    if (time === lastTime && shadowAngle === lastShadowAngle && shadowReach === lastShadowLength) return
    lastTime = time
    lastShadowAngle = shadowAngle
    lastShadowLength = shadowReach
    trees.forEach(({ x, z, height: h, y }, i) => {
      const phase = phases[i]
      const wind = Math.sin(time * 0.95 + phase) * 0.041 + Math.sin(time * 1.6 + phase * 2) * 0.014
      const reach = (shadowReach + wind * 0.32) * h * 0.53
      pose.position.set(x + Math.cos(shadowAngle) * reach, y + 0.022, z - Math.sin(shadowAngle) * reach)
      pose.rotation.set(0, shadowAngle, 0)
      pose.scale.set(h * (0.74 + shadowReach), 1, h * 0.68)
      pose.updateMatrix()
      treeShadows.setMatrixAt(i, pose.matrix)
      for (let j = 0; j < 4; j++) {
        const top = j === 0
        const angle = phase + j * 2.09
        const radius = top ? 0 : h * 0.19
        pose.position.set(x + Math.cos(angle) * radius + wind * h * (top ? 0.63 : 0.32), y + h * (top ? 0.84 : 0.68), z + Math.sin(angle) * radius)
        pose.rotation.set(0.14 * Math.sin(angle), angle, wind)
        pose.scale.set(h * (top ? 0.24 : 0.21), h * (top ? 0.32 : 0.24), h * 0.22)
        pose.updateMatrix()
        crowns.setMatrixAt(i * 4 + j, pose.matrix)
      }
    })
    crowns.instanceMatrix.needsUpdate = true
    treeShadows.instanceMatrix.needsUpdate = true
  }
  update(0, 1)
  return { moving, update }
}
