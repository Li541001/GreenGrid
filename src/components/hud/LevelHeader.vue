<script setup lang="ts">
import { computed } from 'vue'
import { formatGameTime, formatMoney, formatPower, formatRate, periodNames } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Command, GameSnapshot } from '../../game/controller/gameController'

const props = defineProps<{
  level: LevelConfig; snapshot: GameSnapshot; screen: 'menu' | 'intro' | 'play'; starting?: boolean; guideStart?: boolean
}>()
const emit = defineEmits<{ command: [command: Command]; menu: [] }>()
const interactive = computed(() => props.screen === 'play')
const speeds = computed(() => props.level.clock.speeds.filter((speed) => speed > 0))
const toggleLabel = computed(() => props.snapshot.phase === 'running' ? '暫停'
  : props.snapshot.simSec === 0 ? '開始營運' : '繼續營運')

function selectSpeed(event: Event) {
  if (event.target instanceof HTMLSelectElement) {
    emit('command', { type: 'SET_SPEED', ratio: Number(event.target.value) })
  }
}
</script>

<template>
  <header class="level-header" :class="{ 'level-header-playing': interactive }">
    <div class="brand">
      <svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill="currentColor" />
        <path d="M23 7 11 23h9l-3 10 12-16h-9z" fill="#f3da94" />
      </svg>
      <div><strong>GreenGrid</strong><span>微電網指揮官</span></div>
    </div>
    <div v-if="screen !== 'menu'" class="chapter">
      <span class="chapter-number">{{ interactive ? '第一關' : '序章' }}</span>
      <span v-if="interactive" class="chapter-title">{{ level.title }}</span>
    </div>
    <dl v-if="interactive" class="header-readings">
      <div>
        <dt>瞬時購電 / 契約</dt>
        <dd data-testid="grid-power" :title="snapshot.gridKW > level.tariff.contractKW.regular ? '瞬時功率已超過契約容量' : undefined">
          <span :class="{ 'over-contract': snapshot.gridKW > level.tariff.contractKW.regular }">{{ formatPower(snapshot.gridKW) }}</span>
          / {{ level.tariff.contractKW.regular }} <small>kW</small>
        </dd>
      </div>
      <div>
        <dt>今日估算淨收益</dt>
        <dd data-testid="net-profit"><small>NT$</small> {{ formatMoney(snapshot.billing.estimatedDailyNetNTD) }}</dd>
      </div>
    </dl>
    <div v-if="screen !== 'menu'" class="level-controls">
      <div class="level-time">
        <time :datetime="level.date" :title="level.timezone">{{ level.date.replaceAll('-', '/') }}</time>
        <strong class="clock" data-testid="game-clock">{{ formatGameTime(snapshot.simSec, true) }}</strong>
      </div>
      <label v-if="interactive" class="speed-control">
        <span class="visually-hidden">模擬倍速</span>
        <select :value="snapshot.selectedSpeed" :disabled="snapshot.phase === 'result'" aria-label="模擬倍速" @change="selectSpeed">
          <option v-for="speed in speeds" :key="speed" :value="speed">
            {{ speed }}×{{ speed === speeds.at(-1) ? ' 極速' : '' }}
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
      <span v-else-if="interactive" class="operation-complete">已結算</span>
      <button v-if="interactive" type="button" class="quiet-button header-menu" aria-label="返回主選單" title="返回主選單" @click="emit('menu')">
        <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
          <path d="M3 4.5h12M3 9h12M3 13.5h12" />
        </svg>
      </button>
    </div>
  </header>
  <div v-if="interactive && snapshot.tariff.period && snapshot.tariff.effectiveRateNTDPerKWh !== null" class="tariff-chip card" title="適用行業係數後的流動電價">
    <span :class="'period-' + snapshot.tariff.period">{{ periodNames[snapshot.tariff.period] }}</span>
    <span>NT$ {{ formatRate(snapshot.tariff.effectiveRateNTDPerKWh) }} / kWh</span>
  </div>
</template>
