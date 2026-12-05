import { mkdir, writeFile } from 'node:fs/promises'
import { BoxGeometry, ColorManagement, Group, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = buffer
      this.onloadend()
    })
  }
}

const meter = new Group()
ColorManagement.legacyMode = false
meter.name = 'GreenGrid_meter'
const materials = new Map()
function box(name, w, h, d, x, y, z, color, metalness = 0) {
  if (!materials.has(color)) {
    materials.set(color, new MeshStandardMaterial({ color, metalness, roughness: 0.78 }))
  }
  const mesh = new Mesh(new BoxGeometry(w, h, d), materials.get(color))
  mesh.position.set(x, y, z)
  mesh.name = name
  meter.add(mesh)
}

box('plinth', 1.96, 0.18, 2.20, 0, 0.09, 0, 0xaaa795)
box('cabinet', 1.49, 1.67, 1.64, 0, 1.01, 0, 0xdbd4bc, 0.1)
box('weather cap', 1.66, 0.14, 1.79, 0, 1.91, 0, 0xf3ead2)
box('front door', 1.33, 1.45, 0.09, 0, 1.01, 0.835, 0xeee4c8)
box('screen bezel', 0.76, 0.43, 0.08, -0.13, 1.425, 0.905, 0x3a544c)
box('display', 0.62, 0.23, 0.015, -0.13, 1.46, 0.952, 0x7caca3)
box('seal', 0.12, 0.16, 0.10, 0.51, 0.91, 0.935, 0xb38a48, 0.25)
box('side ventilation panel', 0.06, 0.74, 0.90, 0.76, 0.8, 0.19, 0xc2c1ad)
box('rain visor', 0.91, 0.075, 0.24, -0.13, 1.69, 0.932, 0x668079, 0.25)
box('service handle', 0.065, 0.24, 0.085, 0.5, 1.115, 0.97, 0x4c665d, 0.28)
box('inspection plate', 0.38, 0.14, 0.035, -0.35, 1.04, 0.902, 0x788e81)
for (const y of [0.62, 1.53]) box('door hinge', 0.09, 0.23, 0.11, -0.63, y, 0.87, 0x929a8c, 0.36)
for (const x of [-0.52, 0.38]) box('cable gland', 0.21, 0.23, 0.24, x, 0.245, -0.79, 0x53655b)
for (const x of [-0.27, 0, 0.27]) box('display graduation', 0.045, 0.083, 0.018, x - 0.13, 1.46, 0.97, 0x374e49)
for (let i = 0; i < 5; i++) {
  box('front vent ' + i, 0.79, 0.035, 0.035, 0, 0.42 + i * 0.078, 0.895, 0x748176)
  box('side vent ' + i, 0.035, 0.03, 0.78, 0.799, 0.48 + i * 0.11, 0.19, 0x748176)
}
for (const x of [-0.37, -0.13, 0.11]) {
  box('control', 0.063, 0.059, 0.023, x, 1.29, 0.951, 0xd3b06d)
}
for (const material of materials.values()) {
  const parts = meter.children.filter((child) => child.material === material)
  if (parts.length < 2) continue
  const shapes = parts.map((part) => {
    part.updateMatrix()
    return part.geometry.applyMatrix4(part.matrix)
  })
  const merged = new Mesh(mergeBufferGeometries(shapes), material)
  merged.name = parts[0].name
  meter.remove(...parts)
  meter.add(merged)
}
for (const [name, x, y, z] of [['label', 0, 2.22, 0], ['focus', 0, 1.1, 0], ['port_grid', -0.85, 0.24, 0], ['port_load', 0.85, 0.24, 0]]) {
  const anchor = new Object3D()
  anchor.name = name
  anchor.position.set(x, y, z)
  meter.add(anchor)
}

const directory = new URL('../public/assets/models/', import.meta.url)
await mkdir(directory, { recursive: true })
const glb = await new GLTFExporter().parseAsync(meter, { binary: true })
await writeFile(new URL('meter.glb', directory), new Uint8Array(glb))
