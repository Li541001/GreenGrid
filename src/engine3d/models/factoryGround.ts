import { ExtrudeGeometry, Mesh, Shape } from 'three'
import { paint } from './primitives'
import type { Group } from 'three'
import type { Primitives } from './primitives'

export const siteBounds = { width: 59, depth: 34, centerZ: 0 }

export function buildFactoryGround(ground: Group, p: Primitives) {
  for (const [inset, surface, height, tint] of [
    [0, -1.25, 0.26, paint.dark],
    [0.18, -0.37, 0.88, paint.soil],
    [0.18, 0.027, 0.397, paint.grass],
  ]) {
    const x = siteBounds.width / 2 - inset
    const z = siteBounds.depth / 2 - inset
    const corner = 0.78
    const outline = new Shape()
    outline.moveTo(-x + corner, -z)
    outline.lineTo(x - corner, -z)
    outline.lineTo(x, -z + corner)
    outline.lineTo(x, z - corner)
    outline.lineTo(x - corner, z)
    outline.lineTo(-x + corner, z)
    outline.lineTo(-x, z - corner)
    outline.lineTo(-x, -z + corner)
    outline.closePath()
    const geometry = new ExtrudeGeometry(outline, { depth: height, bevelEnabled: false })
    geometry.rotateX(-Math.PI / 2).translate(0, surface - height, 0)
    const shelf = new Mesh(geometry, p.material(tint))
    shelf.castShadow = shelf.receiveShadow = true
    ground.add(shelf)
  }
}
