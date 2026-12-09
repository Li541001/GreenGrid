import { Group } from 'three'
import { paint } from './primitives'
import type { Primitives } from './primitives'

export function addRoofFan(root: Group, p: Primitives, x: number, y: number, z: number, r: number) {
  p.cylinder(root, r, r * 1.08, 0.2, x, y, z, paint.metal)
  p.cylinder(root, r * 0.86, r * 0.86, 0.07, x, y + 0.12, z, paint.dark)
  const blades = new Group()
  blades.position.set(x, y + 0.18, z)
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3
    p.box(blades, r * 0.68, 0.055, r * 0.28, Math.cos(angle) * r * 0.38, 0, Math.sin(angle) * r * 0.38, paint.ivory)
      .rotation.y = -angle + 0.23
  }
  root.add(blades)
  p.cylinder(root, r * 0.16, r * 0.19, 0.1, x, y + 0.2, z, paint.metal)
  for (const dx of [-0.56, 0, 0.56]) {
    const length = Math.sqrt(1 - dx * dx) * r * 0.92
    p.beam(root, [x + dx * r, y + 0.25, z - length], [x + dx * r, y + 0.25, z + length], 0.025, paint.charcoal)
  }
  return blades
}

export function addCabinetDetails(root: Group, p: Primitives, w: number, h: number) {
  for (const x of [-0.41, 0.41]) for (const y of [0.2, 0.86]) {
    p.cylinder(root, 0.044, 0.044, 0.04, x * w, h * y + 0.17, 0.941, paint.metal).rotation.x = Math.PI / 2
  }
  for (const y of [0.34, 0.72]) p.box(root, 0.094, 0.21, 0.1, -w * 0.43, h * y + 0.17, 0.925, paint.metal)
  p.beam(root, [-w * 0.42, 0.23, -0.95], [-w * 0.42, 0.64, -0.95], 0.065, paint.copper)
  p.box(root, w * 0.27, 0.16, 0.03, -w * 0.24, 0.18 + h * 0.58, 0.94, paint.cream)
}

export function addFactoryDetails(root: Group, p: Primitives) {
  // Roof fittings and trusses stay behind the cutaway and its selectable equipment.
  for (const x of [-8.2, -2.8, 2.7]) {
    p.housing(root, 2.55, 0.17, 1.32, x, 5.01, -5.34, paint.dark)
    p.housing(root, 2.35, 0.21, 1.15, x, 5.13, -5.34, paint.glass)
    for (const dx of [-0.75, 0, 0.75]) p.box(root, 0.055, 0.15, 1.19, x + dx, 5.2, -5.34, paint.metal)
  }
  for (const x of [-9.95, -3.54, 3.58, 9.96]) {
    p.beam(root, [x, 3.56, -3.68], [x, 4.61, -4.86], 0.085, paint.dark)
    p.beam(root, [x, 4.56, -3.68], [x, 4.56, -6.92], 0.07, paint.dark)
  }
  for (const x of [-9.85, 9.85]) {
    p.beam(root, [x, 4.64, -3.57], [x, 4.31, -3.38], 0.11, paint.metal)
    p.beam(root, [x, 4.31, -3.38], [x, 0.49, -3.38], 0.11, paint.metal)
  }
  for (const x of [7.71, 8.52]) p.beam(root, [x, 0.54, -6.72], [x, 4.73, -6.72], 0.055, paint.ochre)
  for (let y = 0.8; y < 4.72; y += 0.41) p.beam(root, [7.71, y, -6.72], [8.52, y, -6.72], 0.045, paint.ochre)
  for (const x of [-7, -0.3, 6.4]) {
    p.box(root, 2.65, 0.08, 0.24, x, 4.46, -3.9, paint.metal)
    p.box(root, 2.37, 0.07, 0.23, x, 4.4, -3.89, paint.ivory)
  }
  for (const x of [5.6, 6.16, 6.72, 7.28, 7.84]) {
    p.box(root, 0.23, 0.028, 0.72, x, 0.354, 8.29, paint.ochre).rotation.y = -0.48
  }
  const fan = addRoofFan(root, p, 7, 5.12, -5.55, 0.93)
  return (seconds: number) => { fan.rotation.y = seconds * 2.7 }
}

export function addLineTooling(root: Group, p: Primitives, id: string, tint: number) {
  if (id === 'A') {
    // Infeed hopper feeding the processing drum.
    p.cylinder(root, 0.8, 0.39, 0.76, -0.28, 2.55, -2.5, paint.metal)
    p.cylinder(root, 0.77, 0.77, 0.035, -0.28, 2.94, -2.5, paint.dark)
    const paddle = new Group()
    paddle.position.set(-0.28, 2.98, -2.5)
    p.box(paddle, 1.16, 0.055, 0.12, 0, 0, 0, paint.ochre)
    p.cylinder(paddle, 0.09, 0.12, 0.17, 0, 0, 0, paint.metal)
    root.add(paddle)
    return (seconds: number) => { paddle.rotation.y = seconds * 2.7 }
  }
  if (id === 'B') {
    // A raised sealing head leaves a visible gap above the tallest parcel.
    for (const x of [-1.03, 1.03]) p.box(root, 0.17, 1.21, 0.44, x, 2.18, 0, tint)
    p.housing(root, 2.26, 0.31, 0.72, 0, 2.9, 0, paint.ivory)
    const seal = new Group()
    p.box(seal, 1.59, 0.14, 0.47, 0, 0, 0, paint.ochre)
    for (const x of [-0.54, 0.54]) p.cylinder(seal, 0.067, 0.067, 0.28, x, 0.18, 0, paint.metal)
    root.add(seal)
    return (seconds: number) => { seal.position.y = 2.35 + 0.15 * Math.cos(seconds * 3.2) }
  }
  // Order line: side-mounted label reel and a chute into the dispatch crates.
  p.box(root, 0.16, 0.86, 0.46, 0.83, 2.04, -0.74, tint)
  const reel = new Group()
  reel.position.set(0.92, 2.42, -0.74)
  p.cylinder(reel, 0.43, 0.43, 0.36, 0, 0, 0, paint.cream).rotation.z = Math.PI / 2
  for (const angle of [0, Math.PI / 2]) p.box(reel, 0.03, 0.71, 0.065, 0.19, 0, 0, paint.copper).rotation.x = angle
  root.add(reel)
  p.box(root, 1.46, 0.09, 0.81, 0, 1.45, 2.72, paint.metal).rotation.x = 0.35
  return (seconds: number) => { reel.rotation.x = -seconds * 3.1 }
}
