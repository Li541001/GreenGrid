import {
  CustomBlending, DataTexture, LinearFilter, MathUtils, Mesh, MeshBasicMaterial,
  OneMinusSrcAlphaFactor, PlaneGeometry, ZeroFactor,
} from 'three'

export function createSceneEdgeFade(siteWidth: number, siteDepth: number) {
  const east = siteWidth / 2
  const front = siteDepth / 2
  // Ground-plan silhouette, following the front road, both river mouths and the far ridge.
  const outline = [
    [-east, front], [east, front], [east, -front], [28.5, -18.4],
    [34.8, -18.4], [35, -26.5], [31, -32.8], [19, -35.4],
    [-7, -36.5], [-20, -35.3], [-29, -31.4], [-37.7, -24], [-41.8, -16],
    [-41.8, 7.6], [-34.5, 8.8], [-east, 8.8],
  ]
  const edges = outline.map(([x, z], index) => {
    const [endX, endZ] = outline[(index + 1) % outline.length]
    const dx = endX - x, dz = endZ - z
    return { x, z, dx, dz, endZ, lengthSq: dx * dx + dz * dz }
  })
  const sizeX = 96, sizeZ = 72, centerZ = -10
  const width = 256, height = 192
  const pixels = new Uint8Array(width * height * 4)
  for (let row = 0; row < height; row++) {
    const z = centerZ + (0.5 - (row + 0.5) / height) * sizeZ
    for (let col = 0; col < width; col++) {
      const x = ((col + 0.5) / width - 0.5) * sizeX
      let inside = false, distanceSq = Infinity
      for (const edge of edges) {
        const px = x - edge.x, pz = z - edge.z
        const t = MathUtils.clamp((px * edge.dx + pz * edge.dz) / edge.lengthSq, 0, 1)
        distanceSq = Math.min(distanceSq, (px - t * edge.dx) ** 2 + (pz - t * edge.dz) ** 2)
        if ((edge.z > z) !== (edge.endZ > z) && px < pz * edge.dx / edge.dz) inside = !inside
      }
      const coverage = inside ? MathUtils.smoothstep(Math.sqrt(distanceSq), 0, 5.5) : 0
      pixels[(row * width + col) * 4 + 3] = Math.round(255 * (1 - coverage))
    }
  }
  const map = new DataTexture(pixels, width, height)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true

  // Attenuate the composited canvas, including shadows, so the actual page shows through.
  const mask = new Mesh(new PlaneGeometry(sizeX, sizeZ), new MeshBasicMaterial({
    map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
    blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneMinusSrcAlphaFactor,
  }))
  mask.rotation.x = -Math.PI / 2
  mask.position.z = centerZ
  mask.renderOrder = Infinity
  return mask
}
