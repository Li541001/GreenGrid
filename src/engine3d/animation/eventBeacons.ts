import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import type { EventSignal } from '../../game/events/eventPresentation'

const colors = { opening: 0x62db9e, cold: 0x55d6ff, semi: 0xf1c76c, peak: 0xffa33e, closing: 0xf3ab66 }

export function createEventBeacons() {
  const root = new Group()
  const geometry = new RingGeometry(0.88, 1, 40)
  const marks = Array.from({ length: 3 }, () => {
    const halo = new Mesh(geometry, new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }))
    const wave = new Mesh(geometry, new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }))
    for (const ring of [halo, wave]) {
      ring.rotation.x = -Math.PI / 2
      root.add(ring)
    }
    return { halo, wave, radius: 1 }
  })
  root.visible = false
  let signal: EventSignal | null = null
  let start: number | undefined

  function set(next: EventSignal | null, locate: (id: string) => { x: number; z: number; radius: number } | undefined) {
    signal = next
    start = undefined
    root.visible = next !== null
    marks.forEach(({ halo, wave }, index) => {
      const anchor = next && next.devices[index] ? locate(next.devices[index]) : undefined
      halo.visible = wave.visible = Boolean(anchor)
      if (!anchor || !next) return
      marks[index].radius = anchor.radius
      halo.position.set(anchor.x, 0.64, anchor.z)
      wave.position.set(anchor.x, 0.66, anchor.z)
      halo.material.color.setHex(colors[next.tone])
      wave.material.color.copy(halo.material.color)
    })
  }

  function update(now: number, reducedMotion: boolean) {
    if (!signal) return false
    start ??= now
    const age = now - start
    const playing = !reducedMotion && age < 1500
    const pulse = playing ? (age % 750) / 750 : 1
    for (const { halo, wave, radius } of marks) {
      if (!halo.visible) continue
      halo.scale.setScalar(radius)
      halo.material.opacity = 0.87
      wave.visible = playing
      wave.scale.setScalar(radius * (0.9 + pulse * 0.75))
      wave.material.opacity = (1 - pulse) * 0.7
    }
    return playing
  }

  return { root, set, update }
}
