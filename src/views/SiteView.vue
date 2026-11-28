<script setup lang="ts">
import textCatalog from '../content/text/zh-TW/level-01.json'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { formatGameTime, formatPower, formatRate, formatUnits, periodNames } from '../app/format'
import OperationsChart from '../components/charts/OperationsChart.vue'
import OperationsGuide from '../components/dialogue/OperationsGuide.vue'
import PrologueDialogue from '../components/dialogue/PrologueDialogue.vue'
import EventsFeed from '../components/hud/EventsFeed.vue'
import LevelInterlude from '../components/hud/LevelInterlude.vue'
import DaySummary from '../components/panels/DaySummary.vue'
import DeviceDetail from '../components/panels/DeviceDetail.vue'
import MainMenu from '../components/panels/MainMenu.vue'
import LevelHeader from '../components/hud/LevelHeader.vue'
import { createSite } from '../content/devices/site'
import { createPrologue } from '../content/dialogues/prologue'
import type { LevelConfig } from '../content/levels/schema'
import { createSiteScene } from '../engine3d/scene/createSiteScene'
import { createGameController } from '../game/controller/gameController'
import { buildBaselineForecast } from '../game/missions/forecast'
import { reviewDispatch } from '../game/missions/dispatchReview'
import type { DispatchReview } from '../game/missions/dispatchReview'
import { evaluateDay, missionProgress } from '../game/missions/levelResults'
import { defaultProgress, loadProgress, saveProgress } from '../game/save/progress'
import type { Progress } from '../game/save/progress'
import { createSiteAudio } from '../game/audio/siteAudio'
import { createTariff } from '../simulation/economics'
import { useInspectionStore } from '../stores/inspection'

const copy = textCatalog.scene

declare global {
  interface Window {
    __greenGridTestClock?: (realSeconds: number) => void
  }
}

const { level } = defineProps<{ level: LevelConfig }>()
const site = createSite(level)
const prologue = createPrologue(level, Object.keys(site.devices))
const screen = ref<'menu' | 'intro' | 'play'>('menu')
const stepIndex = ref(0)
const step = computed(() => prologue[stepIndex.value])
const dialogueReady = ref(false)
const tariff = createTariff(level)
const forecast = computed(() => buildBaselineForecast(level))
const compactLayout = window.matchMedia('(max-width: 720px), (max-width: 1024px) and (orientation: portrait)')
const chartCollapsed = ref(false)
const interlude = ref<'entry' | 'results' | null>(null)
const guide = ref<'tasks' | 'select' | 'adjust' | 'demand' | 'tariff' | 'start' | null>(null)
const practiceAdjusted = ref(false)
let practiceRatio: number | undefined
const shiftNotice = shallowRef<{ id: 'opening' | 'closing'; minute: number } | null>(null)
const dispatchReview = shallowRef<DispatchReview | null>(null)
const missionsCollapsed = ref(false)
const markersForScreen = computed(() => Object.fromEntries(Object.entries(textCatalog.markers).filter(([id]) =>
  site.devices[id] && (screen.value === 'intro' || (id !== 'boundary' && id !== 'pcc')),
)))
const storage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
}
const loaded = loadProgress(level, storage)
const progress = ref(loaded.progress)
const recovery = ref(loaded.recovery)
const audio = createSiteAudio()
const controller = createGameController(level)
const snapshot = shallowRef(controller.getSnapshot())
const mission = computed(() => missionProgress(level, snapshot.value))
const loadHistory = shallowRef(controller.getLoadHistory())
const demandHistory = shallowRef(controller.getDemandHistory())
const testClock = import.meta.env.DEV && import.meta.env.MODE === 'test'
const inspection = useInspectionStore()
const active = computed(() => inspection.selectedId ? site.devices[inspection.selectedId] : null)
const canvas = ref<HTMLCanvasElement | null>(null)
const canvasKey = ref(0)
const sceneError = ref(false)
const markers = new Map<string, HTMLElement>()
let engine: ReturnType<typeof createSiteScene> | undefined
let clockFrame = 0
let lastTick: number | undefined
let chartUpdatedAt = -Infinity
let interludeTimer: ReturnType<typeof setTimeout> | undefined
let shiftTimer: ReturnType<typeof setTimeout> | undefined

function clearInterlude() {
  clearTimeout(interludeTimer)
  interlude.value = null
}

function clearShiftNotice() {
  clearTimeout(shiftTimer)
  shiftNotice.value = null
}

function playInterlude(kind: 'entry' | 'results') {
  clearInterlude()
  interlude.value = kind
  const reduced = progress.value.settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  interludeTimer = setTimeout(() => {
    interlude.value = null
    if (kind === 'entry') showGuide('tasks')
    if (kind === 'results') nextTick(() => document.querySelector<HTMLElement>('.day-summary')?.focus({ preventScroll: true }))
  }, reduced ? 180 : kind === 'entry' ? 2000 : 1750)
}

function persist() {
  recovery.value = !saveProgress(progress.value, storage)
}

function updateSettings(patch: Partial<Progress['settings']>) {
  progress.value.settings = { ...progress.value.settings, ...patch }
  engine?.setReducedMotion(progress.value.settings.reducedMotion)
  persist()
  audio.play('click', progress.value.settings.volume)
}

function clearSave() {
  progress.value = defaultProgress(level)
  engine?.setReducedMotion(progress.value.settings.reducedMotion)
  persist()
}

function playCue(cue: 'click' | 'warning' | 'complete') {
  audio.play(cue, progress.value.settings.volume)
}

function chooseDevice(id: string | null) {
  if (screen.value !== 'play' || snapshot.value.phase === 'result') return
  if (guide.value) {
    if (guide.value !== 'select' || id !== 'C') return
    practiceRatio = snapshot.value.devices.C.commandRatio
    practiceAdjusted.value = false
    showGuide('adjust')
  }
  const selected = id === 'boundary' || id === 'pcc' ? null : id
  inspection.select(selected)
  if (selected) playCue('click')
}

function command(action: Parameters<typeof controller.dispatch>[0]) {
  if (screen.value !== 'play') return
  if (action.type === 'RESUME') {
    if (interlude.value || (guide.value && guide.value !== 'start')) return
    if (guide.value === 'start') finishGuide()
    clearShiftNotice()
  }
  if (controller.dispatch(action)) playCue('click')
}

function showGuide(step: NonNullable<typeof guide.value>) {
  if (step === 'tasks') missionsCollapsed.value = false
  guide.value = step
  nextTick(() => {
    const target = step === 'start' ? '.play-button'
      : step === 'adjust' ? '.device-detail .percent-field input' : '#operations-guide-title'
    document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
  })
}

function leavePractice() {
  if (practiceRatio !== undefined && snapshot.value.devices.C.commandRatio !== practiceRatio) {
    adjust('C', practiceRatio)
  }
  practiceRatio = undefined
  practiceAdjusted.value = false
  inspection.select(null)
}

function advanceGuide() {
  if (guide.value === 'tasks') {
    showGuide('select')
  } else if (guide.value === 'adjust' && practiceAdjusted.value) {
    leavePractice()
    showGuide('demand')
  } else if (guide.value === 'demand') {
    showGuide('tariff')
  } else if (guide.value === 'tariff') {
    showGuide('start')
  }
}

function finishGuide() {
  leavePractice()
  guide.value = null
}

function skipGuide() {
  finishGuide()
  nextTick(() => document.querySelector<HTMLElement>('.play-button')?.focus({ preventScroll: true }))
}

function showStep(index: number) {
  stepIndex.value = index
  dialogueReady.value = false
  nextTick(() => {
    if (screen.value !== 'intro' || index !== stepIndex.value) return
    if (engine && !sceneError.value) {
      engine.present(step.value.finalStatePatch, () => {
        if (screen.value === 'intro' && index === stepIndex.value) dialogueReady.value = true
      })
    } else dialogueReady.value = true
    document.getElementById('prologue-title')?.focus({ preventScroll: true })
  })
}

function startPrologue() {
  playCue('click')
  inspection.select(null)
  screen.value = 'intro'
  showStep(0)
}

function openLevel() {
  playCue('click')
  if (!progress.value.introSeen) {
    startPrologue()
    return
  }
  enterLevel()
}

function finishPrologue() {
  progress.value.introSeen = true
  persist()
  enterLevel()
}

function nextStep() {
  if (!dialogueReady.value) return
  playCue('click')
  if (stepIndex.value + 1 === prologue.length) finishPrologue()
  else showStep(stepIndex.value + 1)
}

function previousStep() {
  playCue('click')
  showStep(Math.max(0, stepIndex.value - 1))
}

function showMenu() {
  playCue('click')
  controller.dispatch({ type: 'PAUSE' })
  leavePractice()
  guide.value = null
  screen.value = 'menu'
  clearInterlude()
  clearShiftNotice()
  engine?.present(null, undefined, true)
}

function startClock() {
  if (!clockFrame && !testClock && snapshot.value.phase === 'running') {
    clockFrame = requestAnimationFrame(tickClock)
  }
}

function tickClock(time: number) {
  clockFrame = 0
  const elapsed = lastTick === undefined ? 0 : Math.min(0.25, (time - lastTick) / 1000)
  lastTick = time
  controller.advance(elapsed)
  startClock()
}

function markerPower(id: string) {
  if (id === 'grid') return snapshot.value.gridKW
  return snapshot.value.devices[id]?.actualKW
}

function markerName(id: string, label: string) {
  return site.devices[id].kind === 'flexLoad' ? copy.linePrefix + id : id === 'base' ? site.devices[id].name : label
}

function adjust(id: string, ratio: number) {
  const changed = controller.dispatch({ type: 'SET_LINE_RATIO', id, ratio })
  if (changed && guide.value === 'adjust' && id === 'C') practiceAdjusted.value = ratio !== practiceRatio
}

function enterLevel() {
  chartCollapsed.value = compactLayout.matches
  leavePractice()
  guide.value = null
  screen.value = 'play'
  clearShiftNotice()
  dispatchReview.value = null
  engine?.present(null, undefined, true)
  controller.dispatch({ type: 'RETRY' })
  playInterlude('entry')
}

function bindMarker(id: string, element: unknown) {
  if (element instanceof HTMLElement) markers.set(id, element)
  else markers.delete(id)
}

function mountScene() {
  if (!canvas.value) return
  try {
    engine = createSiteScene(canvas.value, level, site, {
      select: chooseDevice,
      project(id, x, y, visible) {
        const marker = markers.get(id)
        if (!marker) return
        marker.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
        marker.style.visibility = visible ? 'visible' : 'hidden'
      },
      contextLost() {
        sceneError.value = true
        if (screen.value === 'intro') dialogueReady.value = true
        controller.dispatch({ type: 'PAUSE' })
      },
    })
    engine.select(inspection.selectedId)
    engine.setReducedMotion(progress.value.settings.reducedMotion)
    engine.setReadings(snapshot.value)
    if (screen.value === 'intro') {
      engine.present(step.value.finalStatePatch, () => { dialogueReady.value = true }, true)
    }
    sceneError.value = false
  } catch (error) {
    console.error('Could not initialize the 3D site', error)
    sceneError.value = true
  }
}

function closeDetail() {
  if (guide.value === 'adjust') {
    leavePractice()
    showGuide('select')
    return
  }
  const focused = document.activeElement
  const id = inspection.selectedId
  inspection.select(null)
  if (focused?.closest('.device-detail') && id) {
    const marker = document.getElementById('device-marker-' + id)
    if (marker && marker.getClientRects().length > 0 && getComputedStyle(marker).visibility === 'visible') {
      marker.focus({ preventScroll: true })
    } else canvas.value?.focus({ preventScroll: true })
  }
}

function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (screen.value !== 'play') return
  if (inspection.selectedId) closeDetail()
  else controller.dispatch({ type: 'PAUSE' })
}

function onVisibility() {
  if (document.hidden) controller.pauseForHidden()
}

async function retryScene() {
  engine?.dispose()
  engine = undefined
  canvasKey.value++
  await nextTick()
  mountScene()
}

watch(() => inspection.selectedId, (id) => engine?.select(id))
const unsubscribe = controller.subscribe((next) => {
  const previous = snapshot.value
  snapshot.value = next
  engine?.setReadings(next)
  const now = performance.now()
  if (next.simSec < previous.simSec || next.phase === 'result' || now - chartUpdatedAt >= 370
      || next.demand.completedWindows !== previous.demand.completedWindows
      || next.events.length !== previous.events.length) {
    chartUpdatedAt = now
    loadHistory.value = controller.getLoadHistory()
    demandHistory.value = controller.getDemandHistory()
  }
  if (next.events.length > previous.events.length &&
    ['coldWarn', 'peakWarn', 'closingWarn'].includes(next.events.at(-1)?.id ?? '')) playCue('warning')
  const shift = next.events.length > previous.events.length
    ? next.events.slice(previous.events.length).reverse().find(({ id }) => id === 'opening' || id === 'closing')
    : undefined
  if (shift && (shift.id === 'opening' || shift.id === 'closing')) {
    clearShiftNotice()
    shiftNotice.value = { id: shift.id, minute: shift.minute }
    playCue(shift.id === 'opening' ? 'complete' : 'warning')
    if (next.pauseReason !== 'opening') shiftTimer = setTimeout(clearShiftNotice, 3700)
  }
  if (next.phase === 'result' && previous.phase !== 'result') {
    playCue('complete')
    inspection.select(null)
    clearShiftNotice()
    dispatchReview.value = reviewDispatch(level, tariff, controller.getReplay())
    const result = evaluateDay(level, next)
    if (result.passed) {
      progress.value.unlocked = true
      const { best } = progress.value
      const profit = next.billing.estimatedDailyNetNTD
      if (result.score !== null && (!best || result.score > best.score || (result.score === best.score && profit > best.profit))) {
        progress.value.best = { score: result.score, profit }
      }
      persist()
    }
    playInterlude('results')
  }
  if (next.phase === 'running') startClock()
  else {
    cancelAnimationFrame(clockFrame)
    clockFrame = 0
    lastTick = undefined
  }
})
onMounted(() => {
  mountScene()
  if (testClock) window.__greenGridTestClock = controller.advance
  window.addEventListener('keydown', onEscape)
  document.addEventListener('visibilitychange', onVisibility)
})
onUnmounted(() => {
  unsubscribe()
  cancelAnimationFrame(clockFrame)
  clearInterlude()
  clearShiftNotice()
  if (testClock) delete window.__greenGridTestClock
  window.removeEventListener('keydown', onEscape)
  document.removeEventListener('visibilitychange', onVisibility)
  engine?.dispose()
  audio.dispose()
})
</script>

<template>
  <main class="game-shell" :class="{ 'reduce-ui-motion': progress.settings.reducedMotion }">
    <LevelHeader :level="level" :snapshot="snapshot" :screen="screen"
      :starting="interlude === 'entry' || (guide !== null && guide !== 'start')"
      :guide-start="guide === 'start'" @command="command" @menu="showMenu" />
    <section class="stage" :aria-label="copy.sceneLabel"
      :class="{ 'in-prologue': screen === 'intro', 'in-operation': screen === 'play', 'has-device-detail': active }" :data-guide="guide">
      <canvas :key="canvasKey" ref="canvas" class="site-canvas" tabindex="-1" :aria-label="copy.canvasLabel" />
      <div v-if="screen === 'play' && snapshot.tariff.period && snapshot.tariff.effectiveRateNTDPerKWh !== null"
        class="tariff-chip card" :title="copy.tariffHint">
        <span :class="'period-' + snapshot.tariff.period">{{ periodNames[snapshot.tariff.period] }}</span>
        <span>NT$ {{ formatRate(snapshot.tariff.effectiveRateNTDPerKWh) }} / kWh</span>
      </div>
      <div v-show="!sceneError && screen !== 'menu' && snapshot.phase !== 'result'" class="marker-layer">
        <div
          v-for="(label, id) in markersForScreen" :key="id"
          :ref="(element) => bindMarker(id, element)"
          class="map-anchor"
        >
          <component :is="screen === 'play' ? 'button' : 'span'"
            class="map-pin" :class="{
              'is-selected': inspection.selectedId === id, 'line-pin': site.devices[id].kind === 'flexLoad',
              'landmark-pin': id === 'boundary' || id === 'pcc',
              'guided-control': guide === 'select' && id === 'C',
              'is-tutorial-focus': screen === 'intro' && (step.finalStatePatch.highlight.includes(id) ||
                (!step.finalStatePatch.highlight.length && step.finalStatePatch.focus?.device === id)),
            }"
            :data-marker="id"
            :id="'device-marker-' + id"
            :type="screen === 'play' ? 'button' : undefined"
            :disabled="screen === 'play' && guide === 'select' && id !== 'C' ? true : undefined"
            :aria-label="screen === 'play' ? markerName(id, label) : undefined"
            :aria-pressed="screen === 'play' ? inspection.selectedId === id : undefined"
            @click="chooseDevice(id)"
          >
            <span class="pin-title">{{ label }}</span>
            <span v-if="markerPower(id) !== undefined" class="pin-power">{{ formatPower(markerPower(id) ?? 0) }} kW</span>
          </component>
        </div>
      </div>

      <section v-if="screen === 'play' && snapshot.phase !== 'result'" class="mission">
        <div class="mission-panel card" :class="{ 'guided-control': guide === 'tasks' }">
          <button type="button" class="text-button mission-toggle" :aria-expanded="!missionsCollapsed"
            @click="missionsCollapsed = !missionsCollapsed">{{ copy.missionTitle }} <span aria-hidden="true">{{ missionsCollapsed ? '+' : '−' }}</span></button>
          <template v-if="!missionsCollapsed">
            <dl class="mission-goals">
              <div><dt>{{ copy.minimumProduction }}</dt><dd>{{ formatUnits(snapshot.production.totalUnits) }} <small>/ {{ formatUnits(level.objectives.minTotalUnits) }}</small></dd></div>
              <div v-for="target in mission.targets" :key="target.id"><dt>{{ target.id }} {{ copy.orderTarget }}</dt>
                <dd>{{ formatUnits(target.actual) }} <small>/ {{ formatUnits(target.target) }}</small></dd>
              </div>
              <div><dt>{{ copy.timeRemaining }}</dt><dd>{{ formatGameTime(mission.remainingSeconds) }}</dd></div>
            </dl>
            <p class="mission-note">{{ copy.missionScoring }}</p>
          </template>
        </div>
        <p class="site-event" v-if="snapshot.pauseReason === 'hidden'" role="status">{{ copy.backgroundPaused }}</p>
        <EventsFeed :events="snapshot.events" :mission="mission" />
      </section>

      <div v-if="sceneError" class="scene-error card" role="status">
        <strong>{{ copy.graphicsUnavailable }}</strong>
        <p>{{ copy.graphicsHelp }}</p>
        <button type="button" class="quiet-button" @click="retryScene">{{ copy.retryGraphics }}</button>
        <button v-if="screen === 'play' && snapshot.phase !== 'result'" type="button" class="quiet-button fallback-dispatch"
          @click="chooseDevice('factory')">{{ copy.openFactory }}</button>
      </div>

      <DeviceDetail v-if="screen === 'play' && active && inspection.selectedId && snapshot.phase !== 'result'"
        :key="inspection.selectedId" :id="inspection.selectedId" :device="active"
        :level="level" :snapshot="snapshot" :tariff="tariff" @close="closeDetail" @adjust="adjust"
      />
      <DaySummary v-if="screen === 'play' && snapshot.phase === 'result' && !interlude && dispatchReview"
        :level="level" :snapshot="snapshot" :tariff="tariff" :forecast="forecast" :load="loadHistory" :demand="demandHistory"
        :review="dispatchReview"
        @retry="enterLevel" @menu="showMenu"
      />

      <Transition name="chart-card" :css="!progress.settings.reducedMotion">
        <section
          v-if="(screen === 'play' && snapshot.phase !== 'result') || (screen === 'intro' && step.finalStatePatch.chart)"
          class="chart-dock card" :class="{
            'is-centered': screen === 'intro' && step.finalStatePatch.chart === 'load-center',
            'is-collapsed': chartCollapsed && !guide,
          }"
          :aria-label="copy.powerChart"
        >
          <button v-if="screen === 'play'" type="button" class="text-button chart-toggle" :aria-expanded="!chartCollapsed || guide === 'demand'"
            :disabled="guide === 'demand'"
            @click="chartCollapsed = !chartCollapsed">{{ copy.powerChart }} <span aria-hidden="true">{{ chartCollapsed ? '+' : '−' }}</span></button>
          <OperationsChart v-if="!chartCollapsed || screen === 'intro' || guide === 'demand'"
            :tariff="tariff" :forecast="forecast.load" :load="loadHistory" :time="snapshot.simSec"
            :current-kw="screen === 'play' ? snapshot.gridKW : undefined"
            :show-contract="screen === 'play' || step.id === 'S11' || step.id === 'S12' || step.id === 'S13'"
            :highlight-contract="guide === 'demand' || (screen === 'intro' && step.id === 'S11')"
          />
        </section>
      </Transition>
      <Transition name="shift-banner">
        <aside v-if="screen === 'play' && shiftNotice && !interlude" class="shift-notice"
          :class="'shift-' + shiftNotice.id" role="status" :key="shiftNotice.id">
          <time>{{ formatGameTime(shiftNotice.minute * 60) }}</time>
          <div>
            <strong>{{ shiftNotice.id === 'opening' ? copy.opening : copy.closing }}</strong>
            <span>{{ shiftNotice.id === 'opening'
              ? snapshot.pauseReason === 'opening' ? copy.openingPaused : copy.openingNormal
              : copy.closingDescription }}</span>
          </div>
        </aside>
      </Transition>
      <div v-if="guide" class="guide-shade" aria-hidden="true"></div>
      <OperationsGuide v-if="guide" :step="guide"
        :adjusted="practiceAdjusted" :level="level" :tariff="tariff"
        @next="advanceGuide" @select="chooseDevice('C')" @skip="skipGuide" />
      <Transition name="interlude">
        <LevelInterlude v-if="screen === 'play' && interlude" :key="interlude" :kind="interlude" :title="level.title"
          :reduced-motion="progress.settings.reducedMotion" />
      </Transition>
      <div class="camera-guide" v-if="!sceneError && screen === 'play' && snapshot.phase !== 'result'">
        <span class="mouse-camera-hint">{{ copy.dragToPan }} <b aria-hidden="true">·</b> <kbd>Ctrl</kbd> {{ copy.wheelHint }}</span>
        <span class="touch-camera-hint">{{ copy.touchCameraHint }}</span>
        <button type="button" class="quiet-button reset-view" @click="engine?.reset()">
          <svg viewBox="0 0 22 22" width="17" height="17" aria-hidden="true">
            <path d="M8 3H3v5m11-5h5v5M3 14v5h5m11-5v5h-5" /><circle cx="11" cy="11" r="2.5" />
          </svg>
          {{ copy.resetCamera }}
        </button>
      </div>
      <PrologueDialogue v-if="screen === 'intro'" :step="step" :index="stepIndex" :total="prologue.length" :ready="dialogueReady"
        :level="level" :tariff="tariff"
        @previous="previousStep" @next="nextStep" @skip="finishPrologue" />
      <MainMenu v-if="screen === 'menu'" :level="level" :progress="progress" :recovery="recovery"
        @begin="openLevel" @prologue="startPrologue" @settings="updateSettings" @clear-save="clearSave" />
    </section>
  </main>
</template>
