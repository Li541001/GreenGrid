import {
  BufferGeometry, EdgesGeometry, Group, MathUtils,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PCFSoftShadowMap, PlaneGeometry,
  Raycaster, Scene, sRGBEncoding, Vector2, Vector3, WebGLRenderer,
} from 'three'
import type { Site, SiteDevice } from '../../content/devices/site'
import type { LevelConfig } from '../../content/levels/schema'
import type { PrologueFrame } from '../../content/dialogues/prologue'
import type { EventSignal } from '../../game/events/eventPresentation'
import { createEventBeacons } from '../animation/eventBeacons'
import { createEnergyNetwork } from '../animation/energyNetwork'
import { SiteCamera } from '../camera/SiteCamera'
import { bindSitePointer } from '../interaction/sitePointer'
import { disposeModels, ModelRegistry } from '../models/ModelRegistry'
import { createPrimitives } from '../models/primitives'
import { addElectricalIndicators, createDeviceModel, createTerrain, getDeviceAnimation, positions, sceneLabels } from '../models/siteModels'
import { createSiteLighting } from './siteLighting'

interface SceneReadings {
  readonly simSec: number
  readonly devices: Readonly<Record<string, { readonly actualRatio: number }>>
  readonly flows: readonly { readonly edgeId: string; readonly signedKW: number }[]
  readonly speed: number
}

interface SceneCallbacks {
  select(id: string | null): void
  project(id: string, x: number, y: number, visible: boolean): void
  contextLost(): void
}

const hitSizes: Record<SiteDevice['kind'], [number, number, number]> = {
  grid: [3.45, 5.35, 2.85], switch: [1.95, 1.45, 2.2], boundary: [1.15, 0.4, 5.4],
  meter: [2, 2.18, 2.3], transformer: [2.65, 2.1, 2.25], pcc: [1.15, 0.4, 5.4],
  factory: [21.35, 5.2, 15.4], fixedLoad: [5.15, 3.02, 2.95], flexLoad: [3.55, 2.48, 6.6],
}

export function createSiteScene(canvas: HTMLCanvasElement, framing: HTMLElement, level: LevelConfig, site: Site, callbacks: SceneCallbacks) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  const context = renderer.getContext()
  const debugInfo = context.getExtension('WEBGL_debug_renderer_info')
  const rendererName = debugInfo ? String(context.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : ''
  const softwareRendering = /swiftshader|llvmpipe|software|basic render driver/i.test(rendererName)
  renderer.outputEncoding = sRGBEncoding
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  const scene = new Scene()
  const camera = new SiteCamera(level.camera)
  const lighting = createSiteLighting(scene, level.camera.azimuthDeg, softwareRendering ? 768 : 2048)
  const primitives = createPrimitives(softwareRendering)
  const terrain = createTerrain(primitives)
  const network = createEnergyNetwork(site, level.tariff.contractKW.regular)
  const beacons = createEventBeacons()
  const groundShadow = new Group()
  primitives.shadow(groundShadow, 76, 49, -0.6, -1.54, -0.5)
  scene.add(groundShadow, terrain, network.root, beacons.root)

  let width = 0
  let height = 0
  let frame = 0
  let frozen = false
  let previousFrame: number | undefined
  let lastShadowFrame = -Infinity
  let lastShadowTime: number | undefined
  let trafficTime = 0
  let operating = false
  let readings: SceneReadings | undefined
  let reducedMotion = false
  let presentation: PrologueFrame | null = null
  let transition: ((time: number) => boolean) | undefined
  let wireProgress = 1
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const animations = new Map<string, { update: (elapsedSeconds: number, ratio: number) => void; elapsed: number }>()
  const animateTraffic = getDeviceAnimation(terrain)
  const markers = new Vector3()
  const registry = new ModelRegistry(() => {
    renderer.shadowMap.needsUpdate = true
    invalidate()
  })
  for (const [id, device] of Object.entries(site.devices)) {
    if (!positions[id]) continue
    const [x, z] = positions[id]
    const visual = registry.register({
      id, position: [x, 0, z],
      hitSize: id === 'base' ? [2.15, 2.15, 2.45] : hitSizes[device.kind],
      label: sceneLabels[id],
      glbUrl: id === 'meter' ? import.meta.env.BASE_URL + 'assets/models/meter.glb' : undefined,
      createFallback: () => createDeviceModel(id, device, primitives),
    })
    const wrapper = registry.models.get(id)
    if (wrapper && device.kind !== 'pcc' && device.kind !== 'boundary') {
      const [w,,d] = id === 'base' ? [2.15, 2.15, 2.45] : hitSizes[device.kind]
      const floor = device.kind === 'flexLoad' || device.kind === 'fixedLoad' ? 0.419 : 0.091
      primitives.shadow(wrapper, w * 1.48, d * 1.24, w * 0.095, floor, -d * 0.04)
    }
    const update = wrapper && (id === 'grid' || id === 'meter' || id === 'switch' || id === 'transformer')
      ? addElectricalIndicators(wrapper, id) : getDeviceAnimation(visual)
    if (update) animations.set(id, { update, elapsed: 0 })
  }
  scene.add(registry.root)
  const highlight = new LineSegments(
    new BufferGeometry(),
    new LineBasicMaterial({ color: 0x517b66, transparent: true, opacity: 0.9 }),
  )
  highlight.visible = false
  scene.add(highlight)
  const tutorialCues = new Group()
  scene.add(tutorialCues)
  const toneWest = new MeshBasicMaterial({ color: 0x86afc4, opacity: 0.29, transparent: true, depthWrite: false })
  const toneEast = new MeshBasicMaterial({ color: 0xdbb167, opacity: 0.38, transparent: true, depthWrite: false })
  const cuePlane = new PlaneGeometry(1, 5.2)
  const bands = [toneWest, toneEast].map((material) => {
    const band = new Mesh(cuePlane, material)
    band.rotation.x = -Math.PI / 2
    band.position.y = 0.125
    band.position.z = -1.9
    band.visible = false
    tutorialCues.add(band)
    return band
  })
  const cueMaterial = new LineBasicMaterial({ color: 0xf9ab37 })
  const cueLight = new MeshBasicMaterial({ color: 0xffca69, transparent: true, opacity: 0.27, depthWrite: false })
  const cues = new Map<string, Group>()
  for (const [id, device] of Object.entries(site.devices)) {
    if (!positions[id]) continue
    const [x, z] = positions[id]
    const [w, d] = id === 'base' ? [2.15, 2.45] : [hitSizes[device.kind][0], hitSizes[device.kind][2]]
    const y = device.kind === 'flexLoad' || device.kind === 'fixedLoad' ? 0.54 : 0.19
    const points = [
      new Vector3(x-w/2, y, z-d/2), new Vector3(x+w/2, y, z-d/2),
      new Vector3(x+w/2, y, z+d/2), new Vector3(x-w/2, y, z+d/2),
    ]
    const cue = new Group()
    cue.add(new LineSegments(new BufferGeometry().setFromPoints(points).setIndex([0, 1, 1, 2, 2, 3, 3, 0]), cueMaterial))
    const panel = new Mesh(new PlaneGeometry(w, d), cueLight)
    panel.rotation.x = -Math.PI / 2
    panel.position.set(x, y + 0.015, z)
    cue.add(panel)
    cue.visible = false
    tutorialCues.add(cue)
    cues.set(id, cue)
  }

  function draw() {
    const view = camera.camera
    renderer.render(scene, view)
    for (const id of Object.keys(sceneLabels)) {
      const anchor = registry.anchors.get(id)
      if (!anchor) continue
      anchor.getWorldPosition(markers).project(view)
      const shown = presentation === null || (id === 'boundary' || id === 'pcc'
        ? presentation.markers.has(id) : presentation.models.has(id))
      callbacks.project(id, (markers.x + 1) * width / 2, (1 - markers.y) * height / 2,
        shown && Math.abs(markers.x) < 0.96 && Math.abs(markers.y) < 0.94 && Math.abs(markers.z) < 1)
    }
  }

  function invalidate() {
    if (frame || frozen || document.hidden || width === 0 || height === 0) return
    frame = requestAnimationFrame((time) => {
      frame = 0
      const visualSpeed = presentation ? 0.85 : (readings?.speed ?? 0)
      const still = motion.matches || reducedMotion
      const speed = still ? 0 : Math.min(visualSpeed, 2)
      const ambientSpeed = still || (operating && !speed) ? 0 : 1
      if (!transition && ambientSpeed && (softwareRendering || !operating) &&
        previousFrame !== undefined && time - previousFrame < 32) {
        invalidate()
        return
      }
      const seconds = previousFrame === undefined ? 0 : Math.min(0.1, (time - previousFrame) / 1000)
      previousFrame = speed || ambientSpeed ? time : undefined
      if (transition && !transition(time)) transition = undefined
      const markers = presentation?.markers ?? allLandmarks
      network.setPresentation(wireProgress, markers)
      network.advance(seconds, speed, camera.camera.quaternion)
      trafficTime += seconds * ambientSpeed
      const solarTime = operating ? (readings?.simSec ?? 0) : 34800
      const daylight = lighting.update(solarTime)
      animateTraffic?.(trafficTime, daylight, lighting.sunlight.position)
      const gridFlow = readings?.flows[0]?.signedKW ?? 0
      for (const [id, animation] of animations) {
        const electrical = id === 'grid' || id === 'meter' || id === 'switch' || id === 'transformer'
        const ratio = electrical ? Math.min(1.6, Math.abs(gridFlow) / Math.max(1, level.tariff.contractKW.regular))
          : readings?.devices[id === 'factory' ? 'base' : id]?.actualRatio ?? 0
        animation.elapsed += (electrical && ratio > 0 ? 0.65 + ratio : ratio) * seconds * speed
        animation.update(animation.elapsed, ratio)
      }
      const signaling = beacons.update(time, reducedMotion || motion.matches)
      if (renderer.shadowMap.enabled && lighting.sunlight.intensity > 0 &&
        (ambientSpeed > 0 || lastShadowTime !== solarTime) &&
        (time - lastShadowFrame >= (softwareRendering ? 200 : 115) || Math.abs(solarTime - (lastShadowTime ?? 0)) >= 900)) {
        renderer.shadowMap.needsUpdate = true
        lastShadowFrame = time
        lastShadowTime = solarTime
      }
      draw()
      if (speed || ambientSpeed || transition || signaling) invalidate()
    })
  }

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    const pixelBudget = softwareRendering ? Math.sqrt(1_350_000 / (width * height)) : 1.5
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelBudget))
    renderer.setSize(width, height, false)
    const canvasRect = canvas.getBoundingClientRect()
    const framingRect = framing.getBoundingClientRect()
    if (framingRect.width > 0 && framingRect.height > 0) {
      camera.resize(width, height, {
        x: framingRect.left - canvasRect.left, y: framingRect.top - canvasRect.top,
        width: framingRect.width, height: framingRect.height,
      })
    } else camera.resize(width, height)
    invalidate()
  }

  const ray = new Raycaster()
  ray.layers.set(1)
  const point = new Vector2()
  const unbindPointer = bindSitePointer(canvas, level.camera.dragThresholdPx, {
    pan(dx, dy) {
      if (presentation) return
      camera.pan(dx, dy)
      invalidate()
    },
    zoom(x, y, delta) {
      if (presentation) return
      camera.zoomAt(x, y, delta)
      invalidate()
    },
    pinch(x, y, scale) {
      if (presentation) return
      camera.zoomByAt(x, y, scale)
      invalidate()
    },
    pick(x, y) {
      if (!width || !height || presentation) return
      point.set(x / width * 2 - 1, 1 - y / height * 2)
      ray.setFromCamera(point, camera.camera)
      const hits = ray.intersectObjects(registry.pickables, false)
      const hit = hits.find(({ object }) => object.userData.deviceId !== 'factory') ?? hits[0]
      callbacks.select(hit ? (hit.object.userData.deviceId as string) : null)
    },
  })

  function onLoss(event: Event) {
    event.preventDefault()
    frozen = true
    cancelAnimationFrame(frame)
    frame = 0
    callbacks.contextLost()
  }
  canvas.addEventListener('webglcontextlost', onLoss)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(framing)
  motion.addEventListener('change', invalidate)
  document.addEventListener('visibilitychange', invalidate)
  resize()
  const allLandmarks = new Set(['boundary', 'pcc'])

  function present(next: PrologueFrame | null, onReady?: () => void, instant = false) {
    const current = presentation
    presentation = next
    transition = undefined
    const cameraStart = camera.pose()
    const view = next?.focus
    const home = camera.homePose()
    const target = next ? new Vector3() : home.target
    if (view) {
      const [x, z] = positions[view.device]
      target.set(x, -0.45, z + (next.chart && next.chart !== 'load-center' ? 4.5 : 1.25))
    }
    const zoom = view?.zoom ?? (next ? 1 : home.zoom)
    const wireStart = wireProgress
    const wireEnd = !next || next.showWire ? 1 : 0
    const focusIds = next?.highlight.length ? next.highlight : view ? [view.device] : []
    const raised = new Set(focusIds)
    if (raised.has('factory')) {
      for (const { id } of [...level.fixedLoads, ...level.lines]) raised.add(id)
    }
    const movements: { model: Group; fromY: number; toY: number; fromScale: number }[] = []
    for (const [id, model] of registry.models) {
      model.visible = !next || next.models.has(id)
      const spawning = model.visible && next && !current?.models.has(id)
      const toY = model.visible && raised.has(id) ? 0.52 : 0
      const fromY = spawning ? -2.8 : model.position.y
      const fromScale = spawning ? 0.67 : model.scale.x
      if (fromY !== toY || fromScale !== 1) movements.push({ model, fromY, toY, fromScale })
    }
    const splitX = next?.split ? positions[next.split][0] : null
    const ranges = splitX === null ? [] : [[-28, splitX], [splitX, 3.6]]
    for (const [index, band] of bands.entries()) {
      const range = ranges[index]
      band.visible = Boolean(range)
      if (!range) continue
      band.position.x = (range[0] + range[1]) / 2
      band.scale.x = range[1] - range[0]
    }
    cues.forEach((cue, id) => { cue.visible = next !== null && focusIds.includes(id) })

    const seconds = instant || motion.matches || reducedMotion || frozen ? 0 : movements.some(({ fromY }) => fromY < 0) ? 0.92 : 0.64
    let start: number | undefined
    const position = new Vector3()
    const tween = (time: number) => {
      start ??= time
      const amount = seconds ? Math.min(1, (time - start) / (seconds * 1000)) : 1
      const t = 1 - (1 - amount) ** 3
      camera.setPose(position.lerpVectors(cameraStart.target, target, t), MathUtils.lerp(cameraStart.zoom, zoom, t))
      wireProgress = MathUtils.lerp(wireStart, wireEnd, t)
      for (const { model, fromY, toY, fromScale } of movements) {
        model.position.y = MathUtils.lerp(fromY, toY, t)
        model.scale.setScalar(MathUtils.lerp(fromScale, 1, t))
      }
      renderer.shadowMap.needsUpdate = true
      if (amount === 1) onReady?.()
      return amount < 1
    }
    if (seconds) transition = tween
    else tween(0)
    invalidate()
  }

  return {
    present,
    setOperating(value: boolean) {
      operating = value
      previousFrame = undefined
      invalidate()
    },
    setReducedMotion(value: boolean) {
      reducedMotion = value
      invalidate()
    },
    setEventSignal(signal: EventSignal | null) {
      beacons.set(signal, (id) => {
        const point = positions[id]
        const size = site.devices[id] && hitSizes[site.devices[id].kind]
        if (!point || !size) return
        const [x, z] = point
        return { x, z, radius: Math.hypot(size[0], size[2]) / 2 + 0.25 }
      })
      invalidate()
    },
    setReadings(next: SceneReadings) {
      readings = next
      network.setFlows(next.flows)
      if (next.speed === 0) previousFrame = undefined
      invalidate()
    },
    select(id: string | null) {
      const target = registry.pickables.find((object) => object.userData.deviceId === id)
      highlight.visible = Boolean(target)
      if (target && id) {
        const { width: w, depth: d } = target.geometry.parameters
        const origin = target.getWorldPosition(new Vector3())
        const kind = site.devices[id].kind
        const y = kind === 'factory' ? 0.425 : kind === 'flexLoad' || kind === 'fixedLoad' ? 0.55 : 0.17
        const point = (x: number, z: number) => new Vector3(origin.x + x * (w / 2 + 0.2), y, origin.z + z * (d / 2 + 0.2))
        const rectangle = new BufferGeometry().setFromPoints([
          point(-1, -1), point(1, -1), point(1, 1), point(-1, 1),
        ])
        rectangle.setIndex([0, 1, 3, 1, 2, 3])
        highlight.geometry.dispose()
        highlight.geometry = new EdgesGeometry(rectangle)
        rectangle.dispose()
      }
      invalidate()
    },
    reset() {
      camera.reset()
      invalidate()
    },
    dispose() {
      frozen = true
      transition = undefined
      cancelAnimationFrame(frame)
      observer.disconnect()
      unbindPointer()
      motion.removeEventListener('change', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      canvas.removeEventListener('webglcontextlost', onLoss)
      registry.close()
      disposeModels(scene)
      lighting.sunlight.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
