<script setup lang="ts">
import textCatalog from '../content/text/zh-TW/level-01.json'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { formatGameTime, formatPower, formatUnits } from '../app/format'
import OperationsChart from '../components/charts/OperationsChart.vue'
import OperationsGuide from '../components/dialogue/OperationsGuide.vue'
import PrologueDialogue from '../components/dialogue/PrologueDialogue.vue'
import { DevStepJump } from '../components/dialogue/developmentTools'
import DispatchPractice from '../components/dialogue/DispatchPractice.vue'
import EventNotice from '../components/hud/EventNotice.vue'
import DeviceReadout from '../components/hud/DeviceReadout.vue'
import EventsFeed from '../components/hud/EventsFeed.vue'
import LevelInterlude from '../components/hud/LevelInterlude.vue'
import DaySummary from '../components/panels/DaySummary.vue'
import DeviceDetail from '../components/panels/DeviceDetail.vue'
import MainMenu from '../components/panels/MainMenu.vue'
import LevelHeader from '../components/hud/LevelHeader.vue'
import OperationsHud from '../components/hud/OperationsHud.vue'
import PhaseObjectives from '../components/hud/PhaseObjectives.vue'
import { createSite } from '../content/devices/site'
import { createPrologue } from '../content/dialogues/prologue'
import type { LevelConfig } from '../content/levels/schema'
import { createGameController } from '../game/controller/gameController'
import type { GameSnapshot } from '../game/controller/gameController'
import { buildBaselineForecast } from '../game/missions/forecast'
import { referenceEventTargets, reviewDispatch } from '../game/missions/dispatchReview'
import type { DispatchReview } from '../game/missions/dispatchReview'
import { isChallengeNotice, scoreEventChallenges } from '../game/missions/eventChallenges'
import { dispatchObjectives } from '../game/missions/dispatchObjectives'
import type { ProductionAtEvents } from '../game/missions/dispatchObjectives'
import type { ChallengeId, EventChallengeResult } from '../game/missions/eventChallenges'
import { evaluateDay, missionProgress } from '../game/missions/levelResults'
import { defaultProgress, loadProgress, saveProgress } from '../game/save/progress'
import type { Progress } from '../game/save/progress'
import { eventSignalFor } from '../game/events/eventPresentation'
import type { EventSignal } from '../game/events/eventPresentation'
import { createSiteAudio } from '../game/audio/siteAudio'
import { createTariff } from '../simulation/economics'
import { useInspectionStore } from '../stores/inspection'
import { useOperationsGuide } from './useOperationsGuide'
import { useSiteScene } from './useSiteScene'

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
const practiceOpen = ref(false)
const tariff = createTariff(level)
const eventTargets = computed(() => referenceEventTargets(level, tariff))
const forecast = computed(() => buildBaselineForecast(level))
const compactLayout = window.matchMedia('(max-width: 720px), (max-width: 1024px) and (orientation: portrait)')
const chartCollapsed = ref(false)
const interlude = ref<'entry' | 'results' | null>(null)
const shiftNotice = shallowRef<{ id: ChallengeId; minute: number; signal: EventSignal } | null>(null)
const activeEventSignal = computed(() => shiftNotice.value?.signal ?? null)
const tariffSignal = computed(() => activeEventSignal.value?.tone === 'peak' || activeEventSignal.value?.tone === 'semi')
const eventResults = shallowRef<EventChallengeResult[]>([])
const uncollectedReward = ref(0)
const dispatchReview = shallowRef<DispatchReview | null>(null)
const missionsCollapsed = ref(false)
const missionTab = ref<'phase' | 'day'>('day')
const missionTabs = [
  { id: 'day', label: copy.dayMissionTab },
  { id: 'phase', label: copy.phaseMissionTab },
] as const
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
const devTools = import.meta.env.DEV
const controller = createGameController(level, { devTools })
const snapshot = shallowRef(controller.getSnapshot())
const mission = computed(() => missionProgress(level, snapshot.value))
const loadHistory = shallowRef(controller.getLoadHistory())
const demandHistory = shallowRef(controller.getDemandHistory())
const productionAtEvents = shallowRef<ProductionAtEvents>({ semiStart: 0, peakStart: 0 })
const objectives = computed(() => screen.value === 'play' && snapshot.value.phase !== 'result'
  ? dispatchObjectives(level, tariff, snapshot.value, demandHistory.value, productionAtEvents.value, eventTargets.value)
  : null)
watch(() => objectives.value?.stage, (stage) => {
  missionTab.value = stage ? 'phase' : 'day'
  if (stage) missionsCollapsed.value = false
})
const testClock = import.meta.env.DEV && import.meta.env.MODE === 'test'
const inspection = useInspectionStore()
const active = computed(() => inspection.selectedId ? site.devices[inspection.selectedId] : null)
const showDaySummary = computed(() => screen.value === 'play' && snapshot.value.phase === 'result' && interlude.value !== 'results')
const { guide, practiceAdjusted, showGuide, acceptDevice, recordAdjustment,
  leavePractice, advanceGuide, previousGuide, jumpGuide, finishGuide, skipGuide } = useOperationsGuide({
  currentRatio: () => snapshot.value.devices.C.commandRatio,
  restoreRatio: (ratio) => { controller.dispatch({ type: 'SET_LINE_RATIO', id: 'C', ratio }) },
  clearSelection: () => inspection.select(null),
  selectPracticeDevice: () => chooseDevice('C'),
  expandMissions: (tab) => {
    missionTab.value = tab
    missionsCollapsed.value = false
  },
})
const { canvas, framing, canvasKey, sceneError, engine, bindMarker, mountScene, retryScene, disposeScene } = useSiteScene(level, site, {
  selectDevice: chooseDevice,
  selectedId: () => inspection.selectedId,
  reducedMotion: () => progress.value.settings.reducedMotion,
  operating: () => screen.value === 'play',
  snapshot: () => snapshot.value,
  eventSignal: () => activeEventSignal.value,
  prologueFrame: () => screen.value === 'intro' ? step.value.finalStatePatch : null,
  onPrologueReady: () => { dialogueReady.value = true },
  onContextLost() {
    if (screen.value === 'intro') dialogueReady.value = true
    controller.dispatch({ type: 'PAUSE' })
  },
})
let clockFrame = 0
let lastTick: number | undefined
let chartUpdatedAt = -Infinity
let interludeTimer: ReturnType<typeof setTimeout> | undefined

function clearInterlude() {
  clearTimeout(interludeTimer)
  interlude.value = null
}

function clearShiftNotice() {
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
  engine.value?.setReducedMotion(progress.value.settings.reducedMotion)
  persist()
  audio.play('click', progress.value.settings.volume)
}

function clearSave() {
  progress.value = defaultProgress(level)
  engine.value?.setReducedMotion(progress.value.settings.reducedMotion)
  persist()
}

function playCue(cue: 'click' | 'warning' | 'complete' | 'event') {
  audio.play(cue, progress.value.settings.volume)
}

function chooseDevice(id: string | null) {
  if (screen.value !== 'play' || snapshot.value.phase === 'result') return
  if (!acceptDevice(id)) return
  const selected = id === 'boundary' || id === 'pcc' ? null : id
  inspection.select(selected)
  if (selected) playCue('click')
}

function command(action: Parameters<typeof controller.dispatch>[0]) {
  if (screen.value !== 'play') return
  if (action.type === 'RESUME') {
    if (interlude.value || (guide.value && guide.value !== 'start')) return
    if (guide.value === 'start') finishGuide()
  }
  if (controller.dispatch(action)) {
    if (action.type === 'RESUME') clearShiftNotice()
    playCue('click')
  }
}

function showStep(index: number) {
  stepIndex.value = index
  dialogueReady.value = false
  nextTick(() => {
    if (screen.value !== 'intro' || index !== stepIndex.value) return
    if (engine.value && !sceneError.value) {
      engine.value.present(step.value.finalStatePatch, () => {
        if (screen.value === 'intro' && index === stepIndex.value) dialogueReady.value = true
      })
    } else dialogueReady.value = true
    document.getElementById('prologue-title')?.focus({ preventScroll: true })
  })
}

function startPrologue() {
  playCue('click')
  inspection.select(null)
  practiceOpen.value = false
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
  if (step.value.id === 'S11') {
    practiceOpen.value = true
    return
  }
  if (stepIndex.value + 1 === prologue.length) finishPrologue()
  else showStep(stepIndex.value + 1)
}

function closePractice(continuePrologue = false) {
  practiceOpen.value = false
  playCue('click')
  if (continuePrologue) showStep(stepIndex.value + 1)
  else nextTick(() => document.getElementById('prologue-title')?.focus({ preventScroll: true }))
}

function jumpPrologue(page: number) {
  if (!devTools || screen.value !== 'intro' || !Number.isInteger(page) || page < 1 || page > prologue.length) return
  if (page === stepIndex.value + 1 && !practiceOpen.value) return
  practiceOpen.value = false
  showStep(page - 1)
}

function previousStep() {
  playCue('click')
  showStep(Math.max(0, stepIndex.value - 1))
}

function showMenu() {
  playCue('click')
  controller.dispatch({ type: 'PAUSE' })
  finishGuide()
  screen.value = 'menu'
  uncollectedReward.value = 0
  clearInterlude()
  clearShiftNotice()
  engine.value?.present(null, undefined, true)
}

function startClock() {
  if (!clockFrame && !testClock && snapshot.value.phase === 'running') {
    lastTick ??= performance.now()
    clockFrame = requestAnimationFrame(tickClock)
  }
}

function tickClock(time: number) {
  clockFrame = 0
  const elapsed = lastTick === undefined ? 0 : Math.max(0, (time - lastTick) / 1000)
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
  if (changed) recordAdjustment(id, ratio)
}

function selectMissionTab(tab: typeof missionTab.value) {
  missionTab.value = tab
  missionsCollapsed.value = false
}

function onMissionTabsKeydown(event: KeyboardEvent) {
  let tab: typeof missionTab.value
  if (event.key === 'Home') tab = 'day'
  else if (event.key === 'End') tab = 'phase'
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    tab = event.target === document.getElementById('mission-tab-phase') ? 'day' : 'phase'
  } else return
  event.preventDefault()
  selectMissionTab(tab)
  document.getElementById('mission-tab-' + tab)?.focus()
}

function enterLevel() {
  if (interlude.value) return
  chartCollapsed.value = compactLayout.matches
  finishGuide()
  screen.value = 'play'
  clearShiftNotice()
  dispatchReview.value = null
  eventResults.value = []
  uncollectedReward.value = 0
  productionAtEvents.value = { semiStart: 0, peakStart: 0 }
  engine.value?.present(null, undefined, true)
  controller.dispatch({ type: 'RETRY' })
  playInterlude('entry')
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

function updateChartHistory(next: GameSnapshot, previous: GameSnapshot) {
  const now = performance.now()
  if (next.simSec < previous.simSec || next.phase === 'result' || now - chartUpdatedAt >= 370
      || next.demand.completedWindows !== previous.demand.completedWindows
      || next.events.length !== previous.events.length) {
    chartUpdatedAt = now
    loadHistory.value = controller.getLoadHistory()
    demandHistory.value = controller.getDemandHistory()
  }
}

function notifyEvents(next: GameSnapshot, previous: GameSnapshot) {
  const recent = next.events.slice(previous.events.length)
  const event = recent.slice().reverse().find(({ id }) => isChallengeNotice(id))
  if (!event || !isChallengeNotice(event.id)) {
    if (recent.some(({ id }) => id === 'coldWarn' || id === 'peakWarn' || id === 'closingWarn')) playCue('warning')
    return
  }
  clearShiftNotice()
  if (event.id === 'semiStart' || event.id === 'peakStart') {
    productionAtEvents.value = { ...productionAtEvents.value, [event.id]: next.production.produced.C ?? 0 }
  }
  const signal = eventSignalFor(event.id)
  const devices = event.id === 'opening' || event.id === 'closing'
    ? signal.devices.filter(id => previous.devices[id]?.actualKW !== next.devices[id]?.actualKW)
    : signal.devices
  shiftNotice.value = { id: event.id, minute: event.minute, signal: { ...signal, devices } }
  const major = event.id === 'coldUp' || event.id === 'peakStart' || event.id === 'semiStart'
  playCue(major ? 'event' : event.id === 'opening' ? 'complete' : 'warning')
}

function settleDay(next: GameSnapshot) {
  playCue('complete')
  inspection.select(null)
  clearShiftNotice()
  dispatchReview.value = reviewDispatch(level, tariff, controller.getReplay())
  eventResults.value = scoreEventChallenges(level, tariff, eventTargets.value, next, controller.getDemandHistory(), dispatchReview.value)
  const earned = eventResults.value.reduce((sum, row) => sum + row.points, 0)
  uncollectedReward.value = earned
  progress.value.rewardPoints += earned
  const result = evaluateDay(level, next, eventResults.value.every(({ completion }) => completion === 100))
  if (result.passed) {
    progress.value.unlocked = true
    const { best } = progress.value
    const profit = next.billing.estimatedDailyNetNTD
    if (result.score !== null && (!best || result.score > best.score || (result.score === best.score && profit > best.profit))) {
      progress.value.best = { score: result.score, profit }
    }
  }
  if (result.passed || earned > 0) persist()
  playInterlude('results')
}

function receiveEventPoints(points: number) {
  uncollectedReward.value = Math.max(0, uncollectedReward.value - points)
}

const unsubscribe = controller.subscribe((next) => {
  const previous = snapshot.value
  snapshot.value = next
  engine.value?.setReadings(next)
  updateChartHistory(next, previous)
  notifyEvents(next, previous)
  if (next.phase === 'result' && previous.phase !== 'result') settleDay(next)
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
  disposeScene()
  audio.dispose()
})
</script>

<template>
  <main class="game-shell" :class="{ 'reduce-ui-motion': progress.settings.reducedMotion }">
    <Transition name="header-aperture">
      <LevelHeader v-if="screen !== 'play'" :level="level" :sim-sec="snapshot.simSec" :prologue="screen === 'intro'" />
    </Transition>
    <section class="stage" :aria-label="copy.sceneLabel" :inert="!!interlude"
      :class="{ 'in-prologue': screen === 'intro', 'in-operation': screen === 'play', 'has-device-detail': active,
        'field-overview': screen === 'play' && snapshot.phase !== 'result' && !guide && !active && !sceneError }"
      :data-guide="guide" :data-event-tone="activeEventSignal?.tone">
      <canvas :key="canvasKey" ref="canvas" class="site-canvas" tabindex="-1" :aria-label="copy.canvasLabel" />
      <div ref="framing" class="site-framing" aria-hidden="true"></div>
      <OperationsHud v-if="screen === 'play'" :level="level" :snapshot="snapshot"
        :reward-points="progress.rewardPoints - uncollectedReward" :available-speeds="controller.availableSpeeds"
        :starting="interlude === 'entry' || (guide !== null && guide !== 'start')"
        :guide-start="guide === 'start'" :reduced-motion="progress.settings.reducedMotion" @command="command" @menu="showMenu" />
      <div v-if="activeEventSignal && shiftNotice" :key="shiftNotice.id" class="event-screen-signal" aria-hidden="true"></div>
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
              'telemetry-pin': screen === 'play' && (id === 'grid' || id === 'meter'),
              'guided-control': guide === 'select' && id === 'C',
              'event-device-signal': activeEventSignal?.devices.includes(id),
              'is-tutorial-focus': screen === 'intro' && (step.finalStatePatch.highlight.includes(id) ||
                (!step.finalStatePatch.highlight.length && step.finalStatePatch.focus?.device === id)),
            }"
            :data-marker="id"
            :id="'device-marker-' + id"
            :type="screen === 'play' ? 'button' : undefined"
            :disabled="screen === 'play' && guide === 'select' && id !== 'C' ? true : undefined"
            :aria-label="screen === 'play' ? markerName(id, label) : undefined"
            :aria-describedby="screen === 'play' && (id === 'grid' || id === 'meter') && !sceneError ? id + '-readout' : undefined"
            :aria-pressed="screen === 'play' ? inspection.selectedId === id : undefined"
            @click="chooseDevice(id)"
          >
            <span class="pin-title">{{ label }}</span>
            <DeviceReadout v-if="screen === 'play' && !sceneError && (id === 'grid' || id === 'meter')"
              :id="id + '-readout'" :kind="id" :snapshot="snapshot" :contract-kw="tariff.contractKW" :tariff-signal="tariffSignal" />
            <span v-else-if="markerPower(id) !== undefined" class="pin-power">{{ formatPower(markerPower(id) ?? 0) }} kW</span>
          </component>
        </div>
      </div>

      <section v-if="screen === 'play' && snapshot.phase !== 'result'" class="mission">
        <div class="mission-panel card" :class="{ 'guided-control': guide === 'tasks' || guide === 'events' }">
          <button type="button" class="text-button mission-toggle" :aria-expanded="!missionsCollapsed"
            @click="missionsCollapsed = !missionsCollapsed">{{ copy.missionTitle }} <span aria-hidden="true">{{ missionsCollapsed ? '+' : '−' }}</span></button>
          <div class="mission-tabs" role="tablist" :aria-label="copy.missionTitle" @keydown="onMissionTabsKeydown">
            <button v-for="tab in missionTabs" :id="'mission-tab-' + tab.id" :key="tab.id" type="button" role="tab"
              :aria-controls="'mission-tabpanel-' + tab.id" :aria-selected="missionTab === tab.id"
              :tabindex="missionTab === tab.id ? 0 : -1" @click="selectMissionTab(tab.id)">{{ tab.label }}</button>
          </div>
          <div v-show="!missionsCollapsed && missionTab === 'day'" id="mission-tabpanel-day" role="tabpanel"
            aria-labelledby="mission-tab-day" tabindex="0">
            <dl class="mission-goals">
              <div><dt>{{ copy.minimumProduction }}</dt><dd>{{ formatUnits(snapshot.production.totalUnits) }} <small>/ {{ formatUnits(level.objectives.minTotalUnits) }}</small></dd>
                <progress aria-hidden="true" :value="snapshot.production.totalUnits" :max="level.objectives.minTotalUnits" /></div>
              <div v-for="target in mission.targets" :key="target.id"><dt>{{ target.id }} {{ copy.orderTarget }}</dt>
                <dd>{{ formatUnits(target.actual) }} <small>/ {{ formatUnits(target.target) }}</small></dd>
                <progress aria-hidden="true" :value="target.actual" :max="target.target" />
              </div>
              <div><dt>{{ copy.timeRemaining }}</dt><dd>{{ formatGameTime(mission.remainingSeconds) }}</dd>
                <progress aria-hidden="true" :value="mission.remainingSeconds" :max="level.durationGameSeconds" /></div>
            </dl>
            <p class="mission-note">{{ copy.missionScoring }}</p>
          </div>
          <div v-show="!missionsCollapsed && missionTab === 'phase'" id="mission-tabpanel-phase" role="tabpanel"
            aria-labelledby="mission-tab-phase" tabindex="0">
            <PhaseObjectives v-if="objectives" :key="objectives.stage" :objectives="objectives" />
            <p v-else class="mission-note">{{ copy.noPhaseMission }}</p>
          </div>
          <button v-if="snapshot.idleUntil !== null && !missionsCollapsed && !guide" type="button"
            class="advance-idle" :title="copy.advanceIdleHint" @click="command({ type: 'ADVANCE_IDLE' })">
            <span aria-hidden="true">▸▸</span>
            {{ snapshot.idleUntil === level.durationGameSeconds ? copy.advanceSettlement : copy.advanceOpening }}
            <time>{{ formatGameTime(snapshot.idleUntil) }}</time>
          </button>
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
        <button v-if="screen === 'play' && snapshot.phase !== 'result'" type="button" class="quiet-button"
          @click="chooseDevice('meter')">{{ copy.openMeter }}</button>
      </div>

      <DeviceDetail v-if="screen === 'play' && active && inspection.selectedId && snapshot.phase !== 'result'"
        :key="inspection.selectedId" :id="inspection.selectedId" :device="active"
        :level="level" :snapshot="snapshot" @close="closeDetail" @adjust="adjust"
      />
      <div v-if="showDaySummary" class="summary-backdrop" aria-hidden="true"></div>
      <DaySummary v-if="showDaySummary && dispatchReview"
        :level="level" :snapshot="snapshot" :tariff="tariff" :forecast="forecast" :load="loadHistory" :demand="demandHistory"
        :review="dispatchReview" :event-results="eventResults" :reduced-motion="progress.settings.reducedMotion"
        @retry="enterLevel" @menu="showMenu" @points-arrived="receiveEventPoints" @points-collected="uncollectedReward = 0"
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
          <div v-if="screen === 'play' && sceneError" class="power-strip">
            <DeviceReadout kind="grid" :snapshot="snapshot" :contract-kw="tariff.contractKW" />
            <DeviceReadout kind="meter" :snapshot="snapshot" :contract-kw="tariff.contractKW" :tariff-signal="tariffSignal" />
          </div>
          <OperationsChart v-if="!chartCollapsed || screen === 'intro' || guide === 'demand'"
            :tariff="tariff" :forecast="forecast.load" :load="loadHistory" :time="snapshot.simSec"
            :current-kw="screen === 'play' ? snapshot.gridKW : undefined"
            :show-contract="screen === 'play' || step.id === 'S11' || step.id === 'S12' || step.id === 'S13'"
            :highlight-contract="guide === 'demand' || (screen === 'intro' && step.id === 'S11')"
          />
        </section>
      </Transition>
      <Transition name="shift-banner" :css="!progress.settings.reducedMotion">
        <EventNotice v-if="screen === 'play' && shiftNotice && !interlude" :key="shiftNotice.id"
          :id="shiftNotice.id" :minute="shiftNotice.minute" :paused="snapshot.pauseReason === 'event'"
          :rate="snapshot.tariff.effectiveRateNTDPerKWh" />
      </Transition>
      <div v-if="guide" class="guide-shade" aria-hidden="true"></div>
      <OperationsGuide v-if="guide" :step="guide"
        :adjusted="practiceAdjusted" :level="level" :tariff="tariff"
        @previous="previousGuide" @next="advanceGuide" @select="chooseDevice('C')" @skip="skipGuide" @jump="devTools && jumpGuide($event)" />
      <div class="camera-guide" v-if="!sceneError && screen === 'play' && snapshot.phase !== 'result'">
        <span class="touch-camera-hint">{{ copy.touchCameraHint }}</span>
        <button type="button" class="quiet-button reset-view" @click="engine?.reset()">
          <svg viewBox="0 0 22 22" width="17" height="17" aria-hidden="true">
            <path d="M8 3H3v5m11-5h5v5M3 14v5h5m11-5v5h-5" /><circle cx="11" cy="11" r="2.5" />
          </svg>
          {{ copy.resetCamera }}
        </button>
      </div>
      <DispatchPractice v-if="screen === 'intro' && practiceOpen" :capacity="tariff.contractKW"
        @previous="closePractice()" @next="closePractice(true)">
        <template v-if="DevStepJump" #tools>
          <DevStepJump :current="stepIndex + 1" :total="prologue.length" @jump="jumpPrologue" />
        </template>
      </DispatchPractice>
      <PrologueDialogue v-else-if="screen === 'intro'" :step="step" :index="stepIndex" :total="prologue.length" :ready="dialogueReady"
        :level="level" :tariff="tariff"
        @previous="previousStep" @next="nextStep" @skip="finishPrologue" @jump="jumpPrologue" />
      <MainMenu v-if="screen === 'menu'" :level="level" :progress="progress" :recovery="recovery"
        @begin="openLevel" @prologue="startPrologue" @settings="updateSettings" @clear-save="clearSave" />
      <Transition name="interlude">
        <LevelInterlude v-if="interlude" :key="interlude" :kind="interlude" :title="level.title" :reduced-motion="progress.settings.reducedMotion" />
      </Transition>
    </section>
  </main>
</template>
