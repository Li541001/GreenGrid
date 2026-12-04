<script setup lang="ts">
import commonText from '../../content/text/zh-TW/common.json'
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { computed, ref } from 'vue'
import { formatCopy, formatGameTime, formatMoney, formatPower, formatUnits } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Forecast } from '../../game/missions/forecast'
import type { GameSnapshot } from '../../game/controller/gameController'
import { evaluateDay, referenceFor } from '../../game/missions/levelResults'
import type { EventChallengeResult } from '../../game/missions/eventChallenges'
import type { DispatchReview } from '../../game/missions/dispatchReview'
import type { Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { LoadSample } from '../../simulation/types'
import OperationsChart from '../charts/OperationsChart.vue'
import DispatchTimeline from './DispatchTimeline.vue'
import SummaryLedger from './SummaryLedger.vue'
import { useRewardCollection } from './useRewardCollection'

const copy = textCatalog.results
const events = textCatalog.eventChallenges

const props = defineProps<{
  level: LevelConfig; snapshot: GameSnapshot; tariff: Tariff; forecast: Forecast;
  load: readonly LoadSample[]; demand: readonly DemandWindow[]
  review: DispatchReview
  eventResults: readonly EventChallengeResult[]
  reducedMotion: boolean
}>()
const emit = defineEmits<{ retry: []; menu: []; pointsArrived: [points: number]; pointsCollected: [] }>()
const summaryPanel = ref<HTMLElement | null>(null)
useRewardCollection(
  () => summaryPanel.value,
  () => props.reducedMotion,
  (points) => emit('pointsArrived', points),
  () => emit('pointsCollected'),
)
const allEventsCompleted = computed(() => props.eventResults.every(({ completion }) => completion === 100))
const result = computed(() => evaluateDay(props.level, props.snapshot, allEventsCompleted.value))
const displayedScore = computed(() => {
  const { score } = result.value
  return score === null || score === 100 ? score : Math.min(99, Math.round(score))
})
const difference = computed(() => result.value.baseline === undefined ? null
  : Math.round((props.snapshot.billing.estimatedDailyNetNTD - result.value.baseline) * 100) / 100)
const comparison = computed(() => referenceFor(props.level))
const planReasons: Record<string, string> = copy.planReasons
const bestSchedule = computed(() => {
  const ref = comparison.value?.referenceSchedule ?? []
  const start = Math.min(...props.level.lines.map((line) => line.startMinute))
  const finish = Math.max(...props.level.lines.map((line) => line.endMinute))
  return ref.flatMap((slot, index) => {
    const from = Math.max(start, slot.minute)
    const to = Math.min(finish, ref[index + 1]?.minute ?? finish)
    return from < to ? [{ from, to, settings: slot.u, reason: planReasons[slot.minute] }] : []
  })
})

function metricValue({ id, actual, target }: EventChallengeResult['metrics'][number]) {
  if (id === 'profit') return '(NT$ ' + formatMoney(actual) + '/' + formatMoney(target) + ')'
  return '(' + formatUnits(actual) + '/' + formatUnits(target) + ')'
}
</script>

<template>
  <section ref="summaryPanel" class="day-summary card" aria-labelledby="summary-title" tabindex="-1">
    <header class="summary-heading">
      <div>
        <p class="eyebrow">{{ copy.heading }}</p>
        <h2 id="summary-title">{{ copy.title }}</h2>
        <p class="summary-message">{{ result.passed ? copy.passed : copy.failed }}</p>
      </div>
      <div class="result-rating">
        <span class="result-stars" role="img" :aria-label="formatCopy(copy.starRating, { stars: result.stars })">
          <span v-for="star in 3" :key="star" :class="{ 'is-earned': star <= result.stars }" aria-hidden="true">
            {{ star <= result.stars ? '★' : '☆' }}
          </span>
        </span>
        <div v-if="displayedScore !== null" class="result-score" data-testid="result-score">
          <strong>{{ displayedScore }}</strong> {{ copy.pointsSuffix }}
        </div>
        <strong v-else>{{ result.passed ? copy.scorePending : copy.notCleared }}</strong>
      </div>
    </header>
    <div class="profit-summary">
      <div><span>{{ copy.dailyProfit }}</span><strong data-testid="final-profit">NT$ {{ formatMoney(snapshot.billing.estimatedDailyNetNTD) }}</strong></div>
      <div v-if="result.baseline !== undefined"><span>{{ copy.baseline }}</span><strong>NT$ {{ formatMoney(result.baseline) }}</strong></div>
      <div v-if="difference !== null"><span>{{ copy.difference }}</span><strong>{{ difference >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(difference)) }}</strong></div>
      <div v-if="comparison"><span>{{ copy.bestStrategyProfit }}</span><strong data-testid="best-strategy-profit">NT$ {{ formatMoney(comparison.reference.profit) }}</strong></div>
    </div>
    <section v-if="eventResults.length" class="event-results" aria-labelledby="event-results-title">
      <h3 id="event-results-title">{{ events.heading }}</h3>
      <ul>
        <li v-for="event in eventResults" :key="event.id">
          <div><strong>{{ events.alerts[event.id].title }}</strong><small>{{ events.difficulty[event.difficulty] }} · {{ event.completion }}%</small></div>
          <div class="event-metrics">
            <span v-for="metric in event.metrics" :key="metric.id" class="event-metric">
              {{ metric.limitKW === undefined ? events.metrics[metric.id]
                : formatCopy(events.metrics[metric.id], { limit: formatPower(metric.limitKW) }) }}
              <strong :class="metric.met ? 'event-metric-met' : 'event-metric-missed'">
                {{ metricValue(metric) }}<span class="visually-hidden"> {{ metric.met ? events.goalMet : events.goalMissed }}</span>
              </strong>
            </span>
          </div>
          <b v-if="event.points" class="earned-points" :data-event-points="event.points">{{ formatCopy(events.reward, { points: event.points }) }}</b>
          <span v-else class="missed-points"><span aria-hidden="true">—</span><span class="visually-hidden">{{ events.missed }}</span></span>
        </li>
      </ul>
    </section>
    <div class="summary-columns">
      <SummaryLedger :production="snapshot.production" :billing="snapshot.billing"
        :target="level.objectives.minTotalUnits" :allocation-days="level.tariff.allocationDays" />
      <section class="summary-panel summary-chart" aria-labelledby="summary-chart-title">
        <h3 id="summary-chart-title">{{ copy.demandChart }}</h3>
        <OperationsChart :tariff="tariff" :forecast="forecast.load" :load="load" :demand="demand" :time="snapshot.simSec" />
      </section>
    </div>
    <DispatchTimeline :level="level" :tariff="tariff" :demand="demand" :review="review" />
    <section v-if="comparison" class="optimal-plan" aria-labelledby="optimal-title">
      <header>
        <h3 id="optimal-title">{{ copy.optimalPlan }}</h3>
        <strong>{{ copy.netProfit }} {{ formatMoney(comparison.reference.profit) }}</strong>
      </header>
      <table>
        <thead><tr><th scope="col">{{ copy.timeSlot }}</th><th v-for="line in level.lines" :key="line.id" scope="col">{{ copy.line }} {{ line.id }}</th></tr></thead>
        <tbody>
          <tr v-for="slot in bestSchedule" :key="slot.from">
            <th scope="row">{{ formatGameTime(slot.from * 60) }}–{{ formatGameTime(slot.to * 60) }}</th>
            <td v-for="(value, index) in slot.settings" :key="index">{{ formatUnits(value * 100) }}%</td>
          </tr>
        </tbody>
      </table>
      <details class="strategy-reasons">
        <summary>{{ copy.planReasonsLabel }}</summary>
        <ul>
          <li v-for="slot in bestSchedule.filter(({ reason }) => reason)" :key="slot.from">
            <strong>{{ formatGameTime(slot.from * 60) }}</strong> {{ slot.reason }}
          </li>
        </ul>
        <p>{{ copy.planGain }} <strong>{{ formatMoney(comparison.reference.profit - comparison.baseline.profit) }}</strong>
          {{ copy.planSavings }} <strong>{{ formatMoney(comparison.baseline.overageDaily - comparison.reference.overageDaily) }}</strong>。</p>
      </details>
    </section>
    <div class="summary-actions">
      <button class="quiet-button" type="button" @click="$emit('menu')">{{ commonText.shared.mainMenu }}</button>
      <button class="primary-button" type="button" @click="$emit('retry')">{{ copy.retry }}</button>
    </div>
  </section>
</template>
