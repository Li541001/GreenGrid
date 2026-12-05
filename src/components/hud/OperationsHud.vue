<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { formatGameTime, formatMoney } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Command, GameSnapshot } from '../../game/controller/gameController'

const copy = textCatalog.header

const props = defineProps<{
  level: LevelConfig; snapshot: GameSnapshot; rewardPoints: number; availableSpeeds: readonly number[]; starting?: boolean; guideStart?: boolean
  reducedMotion: boolean
}>()
const emit = defineEmits<{ command: [command: Command]; menu: [] }>()
const speeds = computed(() => props.availableSpeeds.filter((speed) => speed > 0))
const clockLabel = computed(() => formatGameTime(props.snapshot.simSec, true))
const toggleLabel = computed(() => props.snapshot.phase === 'running' ? copy.pause
  : props.snapshot.simSec === 0 ? copy.start : copy.resume)
const collapsed = ref(false)
const collapseLabel = computed(() => collapsed.value ? copy.expandControls : copy.collapseControls)
watch([() => props.guideStart, () => props.snapshot.phase], ([guideStart, phase]) => {
  if (guideStart || phase === 'result') collapsed.value = false
})

const shownPoints = ref(props.rewardPoints)
let pointsFrame = 0
watch([() => props.rewardPoints, () => props.reducedMotion, () => props.snapshot.phase],
  ([target, reducedMotion, phase]) => {
    cancelAnimationFrame(pointsFrame)
    const from = shownPoints.value
    if (phase !== 'result' || target <= from || reducedMotion || document.hidden ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shownPoints.value = target
      return
    }
    const start = performance.now()
    function tick(now: number) {
      const progress = Math.min(1, (now - start) / 350)
      const eased = 1 - (1 - progress) ** 2
      shownPoints.value = from + Math.floor((target - from) * eased)
      if (progress < 1) pointsFrame = requestAnimationFrame(tick)
    }
    pointsFrame = requestAnimationFrame(tick)
  })
onBeforeUnmount(() => cancelAnimationFrame(pointsFrame))

function selectSpeed(event: Event) {
  if (event.target instanceof HTMLSelectElement) {
    emit('command', { type: 'SET_SPEED', ratio: Number(event.target.value) })
  }
}
</script>

<template>
  <div class="operations-hud card" :class="{ 'is-running': snapshot.phase === 'running', 'is-collapsed': collapsed }" role="group" :aria-label="level.title">
    <button type="button" class="hud-time hud-toggle" :aria-expanded="!collapsed" aria-controls="operations-controls"
      :aria-label="collapseLabel" aria-describedby="operation-clock" :title="collapseLabel" @click="collapsed = !collapsed">
      <span class="operation-signal" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="level-time">
        <time :datetime="level.date" :title="level.timezone">{{ level.date.replaceAll('-', '/') }}</time>
        <span class="compact-clock-label">{{ copy.gameTime }}</span>
        <strong id="operation-clock" class="clock" data-testid="game-clock">{{ clockLabel }}</strong>
      </span>
      <svg class="hud-chevron" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m4 10 4-4 4 4" /></svg>
    </button>
    <div id="operations-controls" class="hud-controls" :inert="collapsed">
      <div class="hud-profit" :class="{ 'is-negative': snapshot.billing.estimatedDailyNetNTD < 0 }">
        <span>{{ copy.dailyProfit }}</span>
        <strong data-testid="net-profit"><small>NT$</small> {{ formatMoney(snapshot.billing.estimatedDailyNetNTD) }}</strong>
      </div>
      <label class="speed-control">
        <span class="visually-hidden">{{ copy.speed }}</span>
        <select :value="snapshot.selectedSpeed" :disabled="snapshot.phase === 'result'" :aria-label="copy.speed" @change="selectSpeed">
          <option v-for="speed in speeds" :key="speed" :value="speed">
            {{ speed < 60 ? speed + '秒' : speed / 60 + '分鐘' }}
          </option>
        </select>
      </label>
      <button
        v-if="snapshot.phase !== 'result'" class="primary-button play-button" :class="{ 'guided-control': guideStart }"
        type="button" :disabled="starting" :aria-label="toggleLabel" :title="toggleLabel"
        @click="emit('command', { type: snapshot.phase === 'running' ? 'PAUSE' : 'RESUME' })"
      >
        <svg v-if="snapshot.phase === 'running'" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
          <path d="M6 4v10m6-10v10" />
        </svg>
        <svg v-else viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
          <path d="m6 4 8 5-8 5z" />
        </svg>
      </button>
      <span v-else class="operation-complete">{{ copy.settled }}</span>
      <div id="level-reward-points" class="reward-points" data-testid="reward-points" role="status">
        <svg viewBox="0 0 18 18" data-reward-icon aria-hidden="true"><path d="m9 1 2.1 5.9L17 9l-5.9 2.1L9 17l-2.1-5.9L1 9l5.9-2.1L9 1Z" /></svg>
        <span class="visually-hidden">{{ copy.rewardPoints }} {{ rewardPoints }}</span>
        <span aria-hidden="true">{{ copy.rewardPoints }}</span><strong aria-hidden="true">{{ shownPoints }}</strong>
      </div>
      <button type="button" class="hud-exit" :aria-label="textCatalog.shared.mainMenu" :title="textCatalog.shared.mainMenu" @click="emit('menu')">
        <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
          <path d="M7 2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3M7 9h9m-4-4 4 4-4 4" />
        </svg>
      </button>
    </div>
  </div>
</template>

