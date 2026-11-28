import {
  BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh,
  MeshLambertMaterial, MeshStandardMaterial, Shape,
} from 'three'

export const paint = {
  soil: 0xb49a72, gravel: 0xcbba96, grass: 0x9cad77, grassLight: 0xb4c28c, frame: 0x6a7867,
  pine: 0x658969, olive: 0x94a85f, leaf: 0x789566, bark: 0x85684f,
  cream: 0xf0e1c2, wall: 0xe1cfac, ivory: 0xf4eddb, concrete: 0xc7c3b1,
  sage: 0x8daa82, dark: 0x304c42, charcoal: 0x4c5b54, asphalt: 0xa0a29a,
  blue: 0x7695a5, teal: 0x6ca39a, glass: 0x6c8d8e, ochre: 0xd7ab5b, red: 0xc76e56,
  metal: 0x9caaa4, copper: 0xa87956,
}

export function createPrimitives(lightweight = false) {
  const materials = new Map<number, MeshStandardMaterial | MeshLambertMaterial>()
  const cubes = new Map<string, BoxGeometry>()
  const foliage = new IcosahedronGeometry(1, 1)
  const round = new Map<string, CylinderGeometry>()

  function material(color: number) {
    let entry = materials.get(color)
    if (!entry) {
      const tint = new Color(color)
      entry = lightweight ? new MeshLambertMaterial({ color: tint })
        : new MeshStandardMaterial({ color: tint, roughness: 0.9 })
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

  function tree(parent: Group, x: number, z: number, height: number, color: number) {
    cylinder(parent, 0.13, 0.20, height * 0.63, x, height * 0.315, z, paint.bark)
    const crown = put(parent, new Mesh(foliage, material(color)), x, height * 0.76, z)
    crown.scale.set(height * 0.32, height * 0.44, height * 0.32)
    crown.rotation.y = x * 0.8
    const side = put(parent, new Mesh(foliage, material(paint.olive)), x + height * 0.19, height * 0.65, z + 0.24)
    side.scale.setScalar(height * 0.21)
  }

  return { box, cylinder, slab, tree, material }
}

export type Primitives = ReturnType<typeof createPrimitives>
