<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { formatGameTime, formatMoney, formatPower } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Command, GameSnapshot } from '../../game/controller/gameController'

const copy = textCatalog.header

const props = defineProps<{
  level: LevelConfig; snapshot: GameSnapshot; screen: 'menu' | 'intro' | 'play'; rewardPoints: number; availableSpeeds: readonly number[]; starting?: boolean; guideStart?: boolean
  reducedMotion: boolean
}>()
const emit = defineEmits<{ command: [command: Command]; menu: [] }>()
const interactive = computed(() => props.screen === 'play')
const brandMarkUrl = import.meta.env.BASE_URL + 'favicon.svg'
const speeds = computed(() => props.availableSpeeds.filter((speed) => speed > 0))
const clockLabel = computed(() => formatGameTime(props.snapshot.simSec, true))
const toggleLabel = computed(() => props.snapshot.phase === 'running' ? copy.pause
  : props.snapshot.simSec === 0 ? copy.start : copy.resume)

const shownPoints = ref(props.rewardPoints)
let pointsFrame = 0
watch([() => props.rewardPoints, () => props.reducedMotion, () => props.snapshot.phase, interactive],
  ([target, reducedMotion, phase, playing]) => {
    cancelAnimationFrame(pointsFrame)
    const from = shownPoints.value
    if (!playing || phase !== 'result' || target <= from || reducedMotion || document.hidden ||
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
  <header class="level-header" :class="{ 'level-header-playing': interactive }">
    <div class="brand">
      <img class="brand-mark" :src="brandMarkUrl" alt="" />
      <div><strong>GreenGrid</strong><span>{{ textCatalog.shared.gameTitle }}</span></div>
    </div>
    <div v-if="screen !== 'menu'" class="chapter">
      <span class="chapter-number">{{ interactive ? textCatalog.shared.firstLevel : copy.prologue }}</span>
      <span v-if="interactive" class="chapter-title">{{ level.title }}</span>
    </div>
    <dl v-if="interactive" class="header-readings">
      <div>
        <dt>{{ copy.importAndContract }}</dt>
        <dd data-testid="grid-power" :title="snapshot.gridKW > level.tariff.contractKW.regular ? copy.overContract : undefined">
          <span :class="{ 'over-contract': snapshot.gridKW > level.tariff.contractKW.regular }">{{ formatPower(snapshot.gridKW) }}</span>
          / {{ level.tariff.contractKW.regular }} <small>kW</small>
        </dd>
      </div>
      <div>
        <dt>{{ copy.dailyProfit }}</dt>
        <dd data-testid="net-profit"><small>NT$</small> {{ formatMoney(snapshot.billing.estimatedDailyNetNTD) }}</dd>
      </div>
    </dl>
    <div v-if="screen !== 'menu'" class="level-controls">
      <div class="level-time">
        <time :datetime="level.date" :title="level.timezone">{{ level.date.replaceAll('-', '/') }}</time>
        <strong class="clock" data-testid="game-clock">{{ clockLabel }}</strong>
      </div>
      <label v-if="interactive" class="speed-control">
        <span class="visually-hidden">{{ copy.speed }}</span>
        <select :value="snapshot.selectedSpeed" :disabled="snapshot.phase === 'result'" :aria-label="copy.speed" @change="selectSpeed">
          <option v-for="speed in speeds" :key="speed" :value="speed">
            {{ speed < 60 ? speed + '秒' : speed / 60 + '分鐘' }}
          </option>
        </select>
      </label>
      <button
        v-if="interactive && snapshot.phase !== 'result'" class="primary-button play-button" :class="{ 'guided-control': guideStart }"
        type="button" :disabled="starting"
        @click="emit('command', { type: snapshot.phase === 'running' ? 'PAUSE' : 'RESUME' })"
      >
        <svg v-if="snapshot.phase === 'running'" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
          <path d="M6 4v10m6-10v10" />
        </svg>
        <svg v-else viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
          <path d="m6 4 8 5-8 5z" />
        </svg>
        {{ toggleLabel }}
      </button>
      <span v-else-if="interactive" class="operation-complete">{{ copy.settled }}</span>
      <div v-if="interactive" id="level-reward-points" class="reward-points" data-testid="reward-points" role="status">
        <svg viewBox="0 0 18 18" data-reward-icon aria-hidden="true"><path d="m9 1 2.1 5.9L17 9l-5.9 2.1L9 17l-2.1-5.9L1 9l5.9-2.1L9 1Z" /></svg>
        <span class="visually-hidden">{{ copy.rewardPoints }} {{ rewardPoints }}</span>
        <span aria-hidden="true">{{ copy.rewardPoints }}</span><strong aria-hidden="true">{{ shownPoints }}</strong>
      </div>
      <button v-if="interactive" type="button" class="quiet-button header-menu" :aria-label="textCatalog.shared.mainMenu" :title="textCatalog.shared.mainMenu" @click="emit('menu')">
        <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
          <path d="M7 2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3M7 9h9m-4-4 4 4-4 4" />
        </svg>
      </button>
    </div>
  </header>
</template>
