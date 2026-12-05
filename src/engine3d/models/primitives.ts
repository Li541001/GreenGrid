import {
  BoxGeometry, Color, CylinderGeometry, DataTexture, ExtrudeGeometry, Group, LinearFilter, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, Shape, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const paint = {
  soil: 0xb39170, gravel: 0xd3c4a3, grass: 0xa3b884, grassLight: 0xb7c891, frame: 0x687d72,
  pine: 0x54775d, olive: 0x9eae5a, leaf: 0x789862, bark: 0x80664f,
  cream: 0xf1e3c9, wall: 0xdcc9a9, ivory: 0xf7f0dc, concrete: 0xc0bcaa,
  sage: 0x8da987, dark: 0x2a4943, charcoal: 0x475752, asphalt: 0x838d88,
  blue: 0x72949f, teal: 0x56988c, glass: 0x70a4a7, ochre: 0xd5a04f, red: 0xbf6d52,
  metal: 0x9caeab, copper: 0xad7957,
}

function lightFalloff() {
  const size = 32
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const radius = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1)
    data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - radius * radius) ** 2)], (y * size + x) * 4)
  }
  const texture = new DataTexture(data, size, size)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createPrimitives(lightweight = false) {
  const materials = new Map<number, MeshStandardMaterial | MeshLambertMaterial>()
  const cubes = new Map<string, BoxGeometry>()
  const housings = new Map<string, RoundedBoxGeometry>()
  const round = new Map<string, CylinderGeometry>()
  const up = new Vector3(0, 1, 0)
  const direction = new Vector3()
  const falloff = lightFalloff()
  const shadowSurface = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const shade = new MeshBasicMaterial({ color: 0x293e32, transparent: true, opacity: 0.36, depthWrite: false, map: falloff })

  function material(color: number) {
    let entry = materials.get(color)
    if (!entry) {
      const tint = new Color(color).convertSRGBToLinear()
      const metal = color === paint.metal || color === paint.copper
      entry = lightweight ? new MeshLambertMaterial({ color: tint })
        : new MeshStandardMaterial({ color: tint, metalness: metal ? 0.38 : 0.03,
          roughness: color === paint.glass ? 0.27 : metal ? 0.48 : 0.84 })
      materials.set(color, entry)
    }
    return entry
  }

  function put(parent: Group, mesh: Mesh, x: number, y: number, z: number) {
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function box(parent: Group, w: number, h: number, d: number, x: number, y: number, z: number, color: number) {
    const key = [w, h, d].join(',')
    let geometry = cubes.get(key)
    if (!geometry) {
      geometry = new BoxGeometry(w, h, d)
      cubes.set(key, geometry)
    }
    return put(parent, new Mesh(geometry, material(color)), x, y, z)
  }

  function cylinder(parent: Group, top: number, bottom: number, height: number, x: number, y: number, z: number, color: number) {
    const key = [top, bottom, height].join(',')
    let geometry = round.get(key)
    if (!geometry) {
      geometry = new CylinderGeometry(top, bottom, height, 12)
      round.set(key, geometry)
    }
    return put(parent, new Mesh(geometry, material(color)), x, y, z)
  }

  function slab(parent: Group, width: number, depth: number, height: number, top: number, color: number) {
    const x = width / 2
    const z = depth / 2
    const c = 0.8
    const shape = new Shape()
    shape.moveTo(-x + c, -z)
    shape.lineTo(x - c, -z)
    shape.lineTo(x, -z + c)
    shape.lineTo(x, z - c)
    shape.lineTo(x - c, z)
    shape.lineTo(-x + c, z)
    shape.lineTo(-x, z - c)
    shape.lineTo(-x, -z + c)
    shape.closePath()
    const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
    geometry.rotateX(-Math.PI / 2)
    return put(parent, new Mesh(geometry, material(color)), 0, top - height, 0)
  }

  function housing(parent: Group, w: number, h: number, d: number, x: number, y: number, z: number, color: number, radius = 0.09) {
    const key = [w, h, d, radius].join(',')
    let geometry = housings.get(key)
    if (!geometry) {
      geometry = new RoundedBoxGeometry(w, h, d, 1, radius)
      housings.set(key, geometry)
    }
    return put(parent, new Mesh(geometry, material(color)), x, y, z)
  }

  function beam(parent: Group, a: readonly [number, number, number], b: readonly [number, number, number], radius: number, color: number) {
    direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const rod = cylinder(parent, 1, 1, 1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, color)
    rod.scale.set(radius, direction.length(), radius)
    rod.quaternion.setFromUnitVectors(up, direction.normalize())
    return rod
  }

  function shadow(parent: Group, w: number, d: number, x: number, y: number, z: number) {
    const mesh = new Mesh(shadowSurface, shade)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, 1, d)
    mesh.renderOrder = -2
    parent.add(mesh)
    return mesh
  }

  return { box, cylinder, slab, housing, beam, material, shadow, falloff }
}

export type Primitives = ReturnType<typeof createPrimitives>
