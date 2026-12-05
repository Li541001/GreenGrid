import {
  BoxGeometry, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector2,
} from 'three'
import type { Vector3 } from 'three'
import { paint } from './primitives'
import type { Primitives } from './primitives'
import { buildIsland } from './island'

type Tree = readonly [x: number, z: number, height: number]
const siteTrees: Tree[] = [
  [-24.9, -11.9, 4.3], [-21.7, -12.6, 3.7], [-18.7, -11.5, 4.2], [-13.2, -12, 3.5],
  [-9.6, -13.1, 2.8], [-6.1, -10.5, 3.6], [-2.7, -12.2, 4.4], [1, -12.6, 3.2], [5.4, -13, 2.8],
  [15.2, -13.1, 3], [21.9, -12.7, 3.7], [25.8, -11.7, 4.4], [26.4, -7.5, 2.9], [-26.5, 2.8, 3.3],
  [-25.8, 6.6, 2.5], [-13.4, 6.2, 3.2], [-9.8, 7.3, 2.5], [-4.6, 6.4, 3.1], [26.7, 6.6, 2.9],
]
const bankTrees: Tree[] = [
  [-36, -5, 3.6], [-37.5, -9, 4.3], [-38, -13, 3.3], [-37, -17, 4.6], [-36, -21, 4],
  [-33, -25.5, 4.3], [-30, -27.5, 3.5], [-27, -29, 4], [-23, -29.4, 3.7], [-20, -30.8, 4.2],
  [-8, -31, 3.5], [-4, -31, 4.2], [1, -30.6, 3.8], [4, -31, 3.3],
  [18, -31.4, 4], [21, -31.3, 4.5], [25, -31.2, 3.6], [28, -30, 3.4],
  [-42, -20, 4.2], [-43, -23, 5], [-42, -27, 4.7], [-39, -31, 3.9], [-34, -32.6, 4.1],
  [-8, -38.4, 4.3], [3, -31.2, 3.9], [14, -39, 3.8], [16, -36.5, 4.5], [17, -40, 4.2],
  [39, -29, 3.9], [43, -29, 4.2], [43.7, -33, 3.4], [34.5, -29.4, 3.9],
  [-48, -27, 4.5], [-50, -31, 4.1], [-46, -32, 3.7], [-31, -47, 4.5],
  [-25, -47.4, 4.7], [-19, -47, 4.1], [-13.5, -46.3, 3.4], [-8, -48.7, 4.1], [-3, -49.5, 4.5],
  [5, -48.6, 4.4], [13, -45.5, 4.0], [17, -49, 3.9], [22, -48.5, 4.4], [30, -48.5, 4.6],
]
const coastTrees: Tree[] = [
  [-34, 19, 3.9], [-31, 19.5, 4.4], [-28, 21.5, 4.7], [-27, 25, 3.2], [-15, 26.1, 3.8],
  [2, 22.5, 3.3], [7.4, 23, 4.5], [11.8, 24.8, 4], [14.4, 21.8, 3.4], [29.1, 22, 4],
  [34, 8, 4.4], [36, 5.7, 3.7], [38.7, 3.2, 4.6], [35, -11.4, 4.3], [38, -9, 3.8], [41, -4, 4.45],
  [-40, 24, 4.4], [-36, 29.8, 4.8], [-32, 30.5, 3.6], [-29, 32.8, 4.3], [-26, 35, 4.2],
  [-18, 35.5, 4], [-14, 35.7, 4.45], [-7, 34.3, 3.6], [-2.3, 36.4, 4.3], [4.5, 35.8, 4.4],
  [10, 33.4, 3.7], [17.6, 31.8, 4.6], [21, 34.4, 4.5], [28, 35, 4.1], [35, 30.9, 4.2],
  [48, 2.7, 3.6], [49.6, -0.8, 4.7], [46.7, -4.4, 4.2],
]

// Rows across a curved canal share their vertices at each bend.
const canal = [[-39, 13.5], [-35, 7], [-33.6, 1], [-34, -8], [-33.5, -15], [-30, -20], [-24, -22.1],
  [-17, -22.7], [-8, -23.4], [1, -23.3], [10, -23.7], [20, -24.1], [28, -24], [36, -23], [44,-21.6]] as const

function riverStrip(ground: Group, p: Primitives, left: number, right: number, leftY: number, rightY: number, tint: number) {
  const vertices: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  canal.forEach(([x, z], i) => {
    const prev = canal[Math.max(0, i - 1)], next = canal[Math.min(canal.length - 1, i + 1)]
    const normal = new Vector2(prev[1] - next[1], next[0] - prev[0]).normalize()
    // The banks settle into the bay at each mouth instead of ending above the water.
    const atMouth = i === 0 || i === canal.length - 1
    const width = atMouth ? 0.42 : 1
    vertices.push(x + normal.x * left * width, atMouth ? -1.56 : leftY, z + normal.y * left * width,
      x + normal.x * right * width, atMouth ? -1.56 : rightY, z + normal.y * right * width)
    uvs.push(i, 0, i, 1)
    const j = i * 2
    if (i > 0) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const strip = new Mesh(geo, p.material(tint))
  ground.add(strip)
}

function streetHouse(g: Group, p: Primitives, x: number, z: number, h: number, accent: number) {
  const w = 3.3, d = 3.1, floor = -0.85
  p.box(g, w, h, d, x, floor + h / 2, z, 0xcac5aa)
  p.box(g, w + 0.12, 0.28, d + 0.12, x, floor + 0.08, z, 0xb5b39c)
  p.box(g, w + 0.24, 0.19, d + 0.24, x, floor + h, z, h < 3 ? accent : 0xe1dbc6)
  if (h < 3) {
    for (const side of [-1, 1]) {
      p.box(g, w + 0.34, 0.13, d / 2 + 0.24, x, floor + h + 0.32, z + side * 0.78, accent).rotation.x = side * 0.34
    }
  }
  p.box(g, 2.65, 0.81, 0.09, x, floor + h - 0.83, z + d / 2, 0x738e89)
  for (const dx of [-0.85, 0, 0.85]) p.box(g, 0.08, 0.86, 0.14, x + dx, floor + h - 0.82, z + 1.57, 0xe1dbc6)
  p.box(g, w, 0.16, 0.65, x, floor + 1.5, z + 1.74, accent).rotation.x = 0.13
  p.box(g, 1.45, 1.36, 0.1, x - 0.34, floor + 0.68, z + 1.56, 0x919991)
  p.box(g, 1.05, 0.74, 0.1, x + 0.92, floor + 0.82, z + 1.56, 0x778e84)
  p.box(g, 0.08, h - 0.16, 0.1, x + w / 2, floor + h / 2, z + 1.56, 0x95a296)
  if (h > 3) {
    p.box(g, 2.74, 0.16, 0.55, x, floor + h - 1.35, z + 1.77, 0xc5c4b0)
    for (const dx of [-1.22, -0.61, 0, 0.61, 1.22]) p.box(g, 0.055, 0.41, 0.05, x + dx, floor + h - 1.08, z + 1.99, 0x7b9387)
    p.box(g, 2.57, 0.055, 0.06, x, floor + h - 0.88, z + 1.99, 0x7b9387)
  }
  if (h >= 3) {
    p.cylinder(g, 0.41, 0.42, 0.77, x + 0.75, floor + h + 0.47, z - 0.62, 0xa8b4ae)
    for (const y of [0.23, 0.67]) p.cylinder(g, 0.44, 0.44, 0.05, x + 0.75, floor + h + y, z - 0.62, 0x81958e)
  }
}

function riverbank(g: Group, p: Primitives) {
  riverStrip(g, p, -2.1, 2.1, -1.46, -1.46, 0x72c6bb)
  riverStrip(g, p, -1.53, 1.18, -1.455, -1.455, 0x53aeb1)
  for (const side of [-1, 1]) {
    const far = side < 0
    riverStrip(g, p, far ? -3.1 : 2.05, far ? -2.05 : 3.1, far ? -0.92 : -1.47, far ? -1.47 : -0.92, 0xb0b99a)
    riverStrip(g, p, far ? -5.1 : 3.1, far ? -3.1 : 5.1, -0.92, -0.92, far ? 0x96a961 : 0xaab973)
  }
  riverStrip(g, p, -4.7, -3.6, -0.89, -0.89, 0xdfd6bc)
  // Steel pedestrian bridge, with separate timber decking and end abutments.
  const x = -16
  for (const end of [-26.3, -19.2]) p.box(g, 2.25, 0.62, 1.05, x, -0.96, end, paint.concrete)
  for (const dx of [-0.82, 0.82]) {
    p.box(g, 0.14, 0.25, 8.1, x + dx, -0.63, -22.8, paint.dark)
    p.box(g, 0.09, 0.09, 8.1, x + dx, 0.39, -22.8, paint.pine)
    for (let j = 0; j <= 6; j++) {
      const z = -26.84 + 1.35 * j
      p.box(g, 0.09, 1, 0.09, x + dx, -0.05, z, paint.pine)
      if (j < 6) p.beam(g, [x + dx, -0.4, z], [x + dx, 0.35, z + 1.35], 0.045, paint.pine)
    }
  }
  for (let j = 0; j < 25; j++) p.box(g, 1.65, 0.11, 0.3, x, -0.48, -26.7 + j * 0.325, paint.soil)
  streetHouse(g, p, -16, -29.6, 2.85, 0xbe6746)
  streetHouse(g, p, -12.2, -29.4, 3.8, 0x578c78)
  streetHouse(g, p, -7.9, -29.1, 2.65, 0xd5a753)
  streetHouse(g, p, 8.1, -30, 3.2, 0xce8358)
  streetHouse(g, p, 11.8, -30, 2.65, 0x679388)
  streetHouse(g, p, 16, -29.7, 2.9, 0xbf7455)
}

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
  buildIsland(ground, p)
  riverbank(ground, p)
  surfaceDetails(ground, p)
  const moving = new Group()
  const trees = [
    ...siteTrees.map(([x,z,height]) => ({ x, z, height, y: 0.04 })),
    ...bankTrees.map(([x,z,height]) => ({ x, z, height, y: -0.92 })),
    ...coastTrees.map(([x,z,height]) => ({ x, z, height, y: -0.77 })),
  ]
  const shade = new MeshBasicMaterial({ color: 0x2f463b, transparent: true, opacity: 0.36, depthWrite: false, map: p.falloff })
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
      if (i >= siteTrees.length) tint.lerp(p.material(0xb8c7ad).color, 0.34)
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
  const pools = new InstancedMesh(new PlaneGeometry(3.5, 5.2).rotateX(-Math.PI / 2), poolMaterial, posts.length)
  pools.name = 'anim_lamp_pools'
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
  })
  moving.add(lampHeads, pools)
  const glints = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), p.material(0xb5d5c5), 30)
  glints.name = 'anim_river_glints'
  glints.frustumCulled = false
  glints.instanceMatrix.setUsage(DynamicDrawUsage)
  moving.add(glints)
  const phases = trees.map(({ x, z }) => x * 0.68 + z * 0.23)
  const windows = p.material(0x738e89)
  let lastTime = -1
  let lastShadowAngle = 0
  let lastShadowLength = 0
  function update(time: number, daylight: number, sunlight?: Vector3) {
    windows.emissive.setRGB((1 - daylight) * 0.39, (1 - daylight) * 0.20, (1 - daylight) * 0.06)
    poolMaterial.opacity = (1 - daylight) * 0.58
    pools.visible = poolMaterial.opacity > 0.01
    lens.color.setRGB(1, 0.66 + daylight * 0.12, 0.29 + daylight * 0.4)
    const shadowAngle = sunlight ? Math.atan2(sunlight.z, -sunlight.x) : 0.53
    const shadowLength = sunlight ? MathUtils.clamp(Math.hypot(sunlight.x, sunlight.z) / sunlight.y, 0.42, 2) : 0.65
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
    for (let i = 0; i < glints.count; i++) {
      const seg = i % (canal.length - 1), a = canal[seg], b = canal[seg + 1]
      const t = (i * 0.37 + time * 0.054) % 1, angle = Math.atan2(b[1] - a[1], b[0] - a[0])
      const lateral = Math.sin(i * 4.83) * 1.34
      pose.position.set(a[0] + (b[0] - a[0]) * t - Math.sin(angle) * lateral, -1.445, a[1] + (b[1] - a[1]) * t + Math.cos(angle) * lateral)
      pose.rotation.set(0, -angle, 0)
      pose.scale.set(0.48 + Math.sin(t * Math.PI) * 0.75, 1, 0.07)
      pose.updateMatrix()
      glints.setMatrixAt(i, pose.matrix)
    }
    glints.instanceMatrix.needsUpdate = true
  }
  update(0, 1)
  return { moving, update }
}
