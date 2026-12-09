import { nextTick, ref, shallowRef, watch } from 'vue'
import type { Site } from '../content/devices/site'
import type { PrologueFrame } from '../content/dialogues/prologue'
import type { LevelConfig } from '../content/levels/schema'
import { createSiteScene } from '../engine3d/scene/createSiteScene'
import type { EventSignal } from '../game/events/eventPresentation'
import type { GameSnapshot } from '../game/controller/gameController'

interface SiteSceneOptions {
  selectDevice(id: string | null): void
  selectedId(): string | null
  reducedMotion(): boolean
  operating(): boolean
  snapshot(): GameSnapshot
  eventSignal(): EventSignal | null
  prologueFrame(): PrologueFrame | null
  onPrologueReady(): void
  onContextLost(): void
}

export function useSiteScene(level: LevelConfig, site: Site, options: SiteSceneOptions) {
  const canvas = ref<HTMLCanvasElement | null>(null)
  const framing = ref<HTMLDivElement | null>(null)
  const canvasKey = ref(0)
  const sceneError = ref(false)
  const engine = shallowRef<ReturnType<typeof createSiteScene>>()
  const markers = new Map<string, HTMLElement>()

  function bindMarker(id: string, element: unknown) {
    if (element instanceof HTMLElement) markers.set(id, element)
    else markers.delete(id)
  }

  function mountScene() {
    if (!canvas.value || !framing.value) return
    try {
      const scene = createSiteScene(canvas.value, framing.value, level, site, {
        select: options.selectDevice,
        project(id, x, y, visible) {
          const marker = markers.get(id)
          if (!marker) return
          marker.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
          marker.style.visibility = visible ? 'visible' : 'hidden'
        },
        contextLost() {
          sceneError.value = true
          options.onContextLost()
        },
      })
      engine.value = scene
      scene.select(options.selectedId())
      scene.setReducedMotion(options.reducedMotion())
      scene.setOperating(options.operating())
      scene.setReadings(options.snapshot())
      scene.setEventSignal(options.eventSignal())
      const frame = options.prologueFrame()
      if (frame) scene.present(frame, options.onPrologueReady, true)
      sceneError.value = false
    } catch (error) {
      console.error('Could not initialize the 3D site', error)
      sceneError.value = true
    }
  }

  function disposeScene() {
    engine.value?.dispose()
    engine.value = undefined
  }

  async function retryScene() {
    disposeScene()
    canvasKey.value++
    await nextTick()
    mountScene()
  }

  watch(options.selectedId, (id) => engine.value?.select(id))
  watch(options.operating, (value) => engine.value?.setOperating(value))
  watch(options.eventSignal, (signal) => engine.value?.setEventSignal(signal))
  return { canvas, framing, canvasKey, sceneError, engine, bindMarker, mountScene, retryScene, disposeScene }
}
