import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, MathUtils, Mesh, Shape, ShapeGeometry, Vector2 } from 'three'
import type { Group } from 'three'
import type { Primitives } from './primitives'

type Coast = readonly (readonly [x: number, z: number])[]
export const seaLevel = -1.54
export const mapBounds = { width: 124, depth: 104, centerZ: -7 }

const southShore: Coast = [
  [-30, -18], [-12, -19], [9, -19.5], [27, -19.8], [37, -16.6], [43, -9],
  [53, -1], [49, 6], [46, 10], [47, 16], [45, 27], [38, 34], [27, 37], [15, 35],
  [3, 39], [-9, 37], [-20, 40], [-34, 34], [-44, 27], [-47, 21], [-38.5, 16.8], [-34, 13], [-30, 8],
  [-29.5, 2], [-29.5, -9],
]
const northShore: Coast = [
  [-47, -13], [-55, -24], [-53, -36], [-43, -47], [-29, -52], [-15, -51],
  [-3, -54], [11, -51], [24, -55], [39, -52], [51, -45], [55, -35], [51, -28],
  [43, -24], [38, -25.5], [24, -27.3], [10, -27], [-1, -27], [-13, -26.3],
  [-22, -26.8], [-29, -27], [-34, -25.2], [-38, -19], [-38, -11], [-38, -4],
  [-40, 3], [-43, -3],
]

function surface(outline: Coast, y: number) {
  return new ShapeGeometry(new Shape(outline.map(([x, z]) => new Vector2(x, -z))))
    .rotateX(-Math.PI / 2).translate(0, y, 0)
}

function shelf(g: Group, p: Primitives, outline: Coast, bottom: number, top: number, cap: number, rock: number, flare = 0.06) {
  const lid = new Mesh(surface(outline, top), p.material(cap))
  lid.receiveShadow = true
  g.add(lid)
  const centerX = outline.reduce((sum, [x]) => sum + x, 0) / outline.length
  const centerZ = outline.reduce((sum, [, z]) => sum + z, 0) / outline.length
  const foot = outline.map(([x, z], i) => {
    const slope = flare * (1 + (i % 3) * 0.35)
    return [x + (x - centerX) * slope, bottom, z + (z - centerZ) * slope]
  })
  const vertices: number[] = [], uvs: number[] = []
  outline.forEach(([x, z], i) => {
    const next = (i + 1) % outline.length
    const [nextX, nextZ] = outline[next]
    const upper = [x, top, z], upperNext = [nextX, top, nextZ]
    const lower = foot[i], lowerNext = foot[next]
    vertices.push(...upper, ...upperNext, ...lower, ...upperNext, ...lowerNext, ...lower)
    uvs.push(0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0)
  })
  const walls = new BufferGeometry()
  walls.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  walls.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  walls.computeVertexNormals()
  const cliff = new Mesh(walls, p.material(rock))
  cliff.castShadow = cliff.receiveShadow = true
  g.add(cliff)
}

function shoal(g: Group, p: Primitives, outline: Coast, center: readonly [number, number]) {
  const [cx, cz] = center
  const { width, depth, centerZ } = mapBounds
  for (const [scale, y, color] of [[1.09, seaLevel + 0.022, 0x3f9b9d], [1.05, seaLevel + 0.04, 0x64b8ac]]) {
    const rim: Coast = outline.map(([x, z]) => [
      MathUtils.clamp(cx + (x - cx) * scale, -width / 2, width / 2),
      MathUtils.clamp(cz + (z - cz) * scale, centerZ - depth / 2, centerZ + depth / 2),
    ])
    g.add(new Mesh(surface(rim, y), p.material(color)))
  }
}

function field(g: Group, p: Primitives, x: number, z: number, w: number, d: number, crop: number, y = -0.77) {
  p.box(g, w, 0.16, d, x, y + 0.08, z, 0xc5ac67)
  p.box(g, w - 0.38, 0.12, d - 0.4, x, y + 0.18, z, 0x8c754f)
  for (let row = -d / 2 + 0.64; row < d / 2 - 0.27; row += 0.72) {
    p.box(g, w - 0.73, 0.14, 0.39, x, y + 0.28, z + row, crop)
  }
}

function trail(g: Group, p: Primitives, points: Coast, width = 0.7) {
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1], [nextX, nextZ] = points[i]
    const path = p.box(g, Math.hypot(nextX - x, nextZ - z) + width * 0.45, 0.03, width,
      (x + nextX) / 2, -0.747, (z + nextZ) / 2, 0xd7bd83)
    path.rotation.y = -Math.atan2(nextZ - z, nextX - x)
  }
}

function quay(g: Group, p: Primitives) {
  const beach: Coast = [[35, 5], [40, 3], [44, 6], [44.2, 11], [46.1, 15], [44, 20], [40, 22], [35, 20], [32.4, 15]]
  shelf(g, p, beach, -1.34, -0.71, 0xedcf8a, 0xab9469, 0.025)
  trail(g, p, [[33.5, 12], [38, 13], [43, 14.4]], 1.25)
  p.box(g, 6.3, 0.26, 2.28, 46.5, -0.63, 14.4, 0x8e6047)
  for (let x = 43.6; x < 49.6; x += 0.38) p.box(g, 0.35, 0.09, 2.16, x, -0.45, 14.4, 0xc2925c)
  for (const x of [43.7, 46, 49.3]) for (const z of [13.37, 15.43]) p.cylinder(g, 0.11, 0.16, 1.55, x, -0.94, z, 0x6b5541)
  for (const [x, z, hull] of [[47.6, 11.4, 0xea715a], [47.8, 17.45, 0x416e87]]) {
    const boat: Coast = [[x - 1.7, z - 0.44], [x + 1.15, z - 0.43], [x + 1.85, z], [x + 1.02, z + 0.47], [x - 1.7, z + 0.44]]
    shelf(g, p, boat, -1.51, -1.21, 0xe3c383, hull, 0)
    p.box(g, 0.97, 0.53, 0.73, x - 0.22, -1.03, z, 0xefdfc0)
    p.box(g, 1.04, 0.12, 0.85, x - 0.22, -0.73, z, hull)
    p.box(g, 0.05, 0.22, 0.59, x + 0.278, -0.98, z, 0x3e6e70)
  }
}

export function buildIsland(g: Group, p: Primitives) {
  shoal(g, p, southShore, [1, 4])
  shoal(g, p, northShore, [0, -27])
  shelf(g, p, southShore, -1.58, -0.77, 0xb4bd6f, 0x495d59, 0.025)
  shelf(g, p, northShore, -1.58, -0.96, 0xafb968, 0x465e5b, 0.023)
  shelf(g, p, [[-28,-15.9],[-12,-16.8],[4,-16.1],[18,-17.1],[26.5,-16.2],[29.2,-13.4],
    [29,9.5],[29.8,13.7],[26.8,16.6],[11,16.4],[-6,16.9],[-23,16.1],[-28.5,14.85],[-29.3,6],[-29.2,-9]],
  -0.82, 0.025, 0xa8ba76, 0x778a6e, 0.018)

  shelf(g, p, [[-30, -35], [-24, -40], [-16, -40.5], [-10,-36], [-13,-32.8], [-24,-32.1]],
    -0.93, 1.85, 0xb1bd64, 0x4e6564)
  shelf(g, p, [[-28,-36], [-23,-39.7], [-17,-39], [-14.3,-35.9], [-20,-33.7], [-24.6,-34.1]],
    1.84, 5.2, 0xc6c971, 0x43595a)
  shelf(g, p, [[-7,-36], [1,-41], [10,-40.7], [15,-35.1], [11,-32.5], [3,-34.2], [-4,-32.5]],
    -0.93, 1.66, 0xb2bc66, 0x566e63)
  shelf(g, p, [[18,-38], [23,-43], [31,-41.7], [40,-37.1], [43,-33.1], [37,-30.9], [30,-34.1], [23,-32.7]],
    -0.93, 2.9, 0xaabd60, 0x4e6865)
  shelf(g, p, [[23,-38.6], [27,-42.2], [34,-40.1], [39.3,-36.5], [36.5,-34.6], [31.5,-36], [26,-34.6]],
    2.89, 5.45, 0xbfc76c, 0x40595a)

  // An irrigation lookout and windbreak sit above the village and paddies.
  for (const [x, z, y] of [[-23, -36.4, 5.2], [33, -38, 5.45]]) {
    p.cylinder(g, 0.82, 1.13, 2.9, x, y + 1.45, z, 0xe0d0ad)
    p.cylinder(g, 0.98, 1.07, 0.22, x, y + 2.88, z, 0x547775)
    p.cylinder(g, 0.69, 0.69, 0.52, x, y + 3.21, z, 0x4b8a88)
    p.cylinder(g, 0.08, 1.09, 0.75, x, y + 3.86, z, 0xb75d45)
  }
  field(g, p, -20.2, 21.4, 8.4, 5.9, 0xaec359)
  field(g, p, -10.3, 21.5, 8.1, 5.8, 0x7c9f53)
  field(g, p, -3.1, 23.7, 4.5, 5.1, 0x9caf48)
  field(g, p, 23.4, 20.2, 8.6, 3.3, 0x90ad58)
  field(g, p, 0.5, -37.1, 5.5, 2.4, 0x819f51, 1.66)
  field(g, p, 7, -37.5, 4.8, 3.5, 0xd2bf54, 1.66)
  field(g, p, -20.6, -36, 1.75, 2.05, 0x8da75a, 5.2)
  field(g, p, -22.4, 31.5, 8.2, 5.6, 0x8fa95a)
  field(g, p, -11.5, 31.6, 8.1, 5.7, 0xb1b958)
  field(g, p, 12.5, 29.8, 8.8, 4.4, 0xa1b74e)
  field(g, p, 24.5, 30, 9.4, 4.8, 0x7a9d57)
  trail(g, p, [[-36,16.5],[-24,17.7],[-15,17.6],[-8,17.5],[0,18.7],[8,20.5],[16.8,18.8],[29,18.1],[33.5,12]], 1.1)
  trail(g, p, [[-7,18.2],[-6,23],[-6,26.4],[0,30.7],[3,34.5],[16,34],[29,33]], 0.9)
  trail(g, p, [[-6,26.4],[-14,27.5],[-28,28.1],[-35,26.2],[-39,22]], 0.9)
  shelf(g, p, [[-47, -38], [-44, -45], [-35, -47], [-30, -44], [-34, -40], [-40, -37]],
    -0.97, 0.76, 0xa6b668, 0x516956)
  shelf(g, p, [[32, -49], [40, -49], [48, -44], [50, -39], [44, -38], [36, -43]],
    -0.97, 1.02, 0xa2b262, 0x4b665b)
  shelf(g, p, [[32, 23], [39, 24], [42, 28], [36, 32], [31, 30], [29, 27]],
    -0.78, 0.46, 0x9eaf65, 0x647659)
  quay(g, p)

  const stone = new IcosahedronGeometry(1, 0)
  for (const [i, [x,z,y,size]] of [[-43,7,-1.45,1.6],[-44,13,-1.5,1.5],[-39,23,-1.5,1.4],[-31,25,-0.72,1.2],
    [7,25,-0.73,1.3],[13,26,-1.34,1.6],[36,23,-0.72,1.15],[40,23.8,-0.75,1.08],
    [49,-6,-1.53,1.65],[46,-10,-1.5,1.2],[46,-22,-1.45,1.65],[48,-40,-1.5,1.18],
    [-45,-32,-0.9,1.28],[-37,-38,-0.9,1.22],[5,-42,-0.89,1.1],[-7,-42,-0.87,1.28]].entries()) {
    const rock = new Mesh(stone, p.material(i % 3 === 0 ? 0x849081 : 0x657867))
    rock.scale.set(size, size * 0.79, size * 1.11)
    rock.rotation.y = i * 1.75
    rock.position.set(x, y + size * 0.22, z)
    rock.castShadow = true
    g.add(rock)
  }
}
