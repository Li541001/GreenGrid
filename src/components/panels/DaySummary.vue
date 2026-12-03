<script setup lang="ts">
import commonText from '../../content/text/zh-TW/common.json'
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { computed, ref } from 'vue'
import { formatCopy, formatGameTime, formatMoney, formatPower, formatRate, formatUnits, periodNames } from '../../app/format'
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
import { useRewardCollection } from './useRewardCollection'

const copy = textCatalog.results
const events = textCatalog.eventChallenges
const eventTitle = {
  opening: textCatalog.scene.opening, closing: textCatalog.scene.closing,
  semiStart: events.alerts.semiStart.title,
  coldUp: events.alerts.coldUp.title, peakStart: events.alerts.peakStart.title,
}

const props = defineProps<{
  level: LevelConfig; snapshot: GameSnapshot; tariff: Tariff; forecast: Forecast;
  load: readonly LoadSample[]; demand: readonly DemandWindow[]
  review: DispatchReview
  eventResults: readonly EventChallengeResult[]
  reducedMotion: boolean
}>()
const emit = defineEmits<{ retry: []; menu: []; pointsCollected: [] }>()
const summaryPanel = ref<HTMLElement | null>(null)
const earned = computed(() => props.eventResults.reduce((sum, event) => sum + event.points, 0))
useRewardCollection(() => summaryPanel.value, () => props.reducedMotion, () => emit('pointsCollected'))
const allEventsCompleted = computed(() => props.eventResults.every(({ completion }) => completion === 100))
const result = computed(() => evaluateDay(props.level, props.snapshot, allEventsCompleted.value))
const overagePeak = computed(() => props.demand.reduce<DemandWindow | undefined>((peak, window) => {
  if (window.gridKW <= props.tariff.contractKW + props.level.scoring.tolerance) return peak
  return !peak || peak.gridKW < window.gridKW ? window : peak
}, undefined))
const displayedPeriods = computed(() => [...new Set(props.tariff.schedule.map(({ period }) => period))])
const difference = computed(() => result.value.baseline === undefined ? null
  : Math.round((props.snapshot.billing.estimatedDailyNetNTD - result.value.baseline) * 100) / 100)
const comparison = computed(() => referenceFor(props.level))
const demandActions = computed(() => props.review.reductions
  .filter((row) => row.beforeKW > props.tariff.contractKW && row.afterKW < row.beforeKW)
  .map((row) => {
    const index = Math.floor(row.time / props.tariff.demandWindowSeconds)
    return { ...row, actualWindowKW: props.demand[index]?.gridKW, baselineWindowKW: props.forecast.demand[index]?.gridKW }
  }))
const orderBreakdown = computed(() => displayedPeriods.value.map((period) => ({
  period, units: props.review.orderByPeriod[period], rate: props.tariff.effectiveRate(period),
})))
const cheapOrder = computed(() => orderBreakdown.value.filter(({ units }) => units > 1e-6).sort((a, b) => a.rate - b.rate)[0])
const priceActions = computed(() => {
  const cheap = cheapOrder.value
  if (!cheap) return []
  return props.review.reductions.filter((row) => row.ids.includes('C') &&
    props.tariff.effectiveRate(row.period) > cheap.rate + 1e-6)
})
const bestSchedule = computed(() => {
  const ref = comparison.value?.referenceSchedule ?? []
  const start = Math.min(...props.level.lines.map((line) => line.startMinute))
  const finish = Math.max(...props.level.lines.map((line) => line.endMinute))
  return ref.flatMap((slot, index) => {
    const from = Math.max(start, slot.minute)
    const to = Math.min(finish, ref[index + 1]?.minute ?? finish)
    return from < to ? [{ from, to, settings: slot.u }] : []
  })
})
</script>

<template>
  <section ref="summaryPanel" class="day-summary card" aria-labelledby="summary-title" tabindex="-1">
    <header class="summary-heading">
      <div>
        <p class="eyebrow">{{ copy.heading }}</p>
        <h2 id="summary-title">{{ copy.title }}</h2>
        <p class="summary-message">{{ result.passed ? copy.passed : copy.failed }}</p>
      </div>
      <div class="result-rating" v-if="result.score !== null">
        <span class="result-stars" :aria-label="result.stars + copy.starSuffix">{{ '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) }}</span>
        <strong data-testid="result-score">{{ result.grade }} {{ copy.gradeSuffix }} {{ result.score }} {{ copy.pointsSuffix }}</strong>
      </div>
      <div v-else class="result-rating"><strong>{{ result.passed ? copy.scorePending : copy.notCleared }}</strong></div>
    </header>
    <div class="profit-summary">
      <div><span>{{ copy.dailyProfit }}</span><strong data-testid="final-profit">NT$ {{ formatMoney(snapshot.billing.estimatedDailyNetNTD) }}</strong></div>
      <div v-if="result.baseline !== undefined"><span>{{ copy.baseline }}</span><strong>NT$ {{ formatMoney(result.baseline) }}</strong></div>
      <div v-if="difference !== null"><span>{{ copy.difference }}</span><strong>{{ difference >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(difference)) }}</strong></div>
      <div v-if="comparison"><span>{{ copy.bestStrategyProfit }}</span><strong data-testid="best-strategy-profit">NT$ {{ formatMoney(comparison.reference.profit) }}</strong></div>
    </div>
    <section class="event-results" aria-labelledby="event-results-title">
      <div class="event-results-heading">
        <h3 id="event-results-title">{{ events.heading }}</h3>
        <strong class="reward-collector" :data-reward-total="formatCopy(events.reward, { points: earned })">
          {{ formatCopy(events.earned, { points: earned }) }}
        </strong>
      </div>
      <p v-if="!allEventsCompleted" class="billing-note">{{ events.perfectRequirement }}</p>
      <ul>
        <li v-for="event in eventResults" :key="event.id">
          <div><strong>{{ eventTitle[event.id] }}</strong><small>{{ events.difficulty[event.difficulty] }} · {{ event.completion }}%</small></div>
          <div>{{ formatCopy(events.results[event.id], Object.fromEntries(Object.entries(event.values).map(([key, value]) => [key, formatUnits(value)]))) }}</div>
          <b :class="{ 'earned-points': event.points > 0 }">{{ event.points ? formatCopy(events.reward, { points: event.points }) : events.missed }}</b>
        </li>
      </ul>
    </section>
    <div class="summary-columns">
      <div>
        <h3>{{ copy.productionAndCost }}</h3>
        <dl class="device-facts summary-facts">
          <div><dt>{{ copy.totalProduction }}</dt><dd>{{ formatUnits(snapshot.production.totalUnits) }} / {{ formatUnits(level.objectives.minTotalUnits) }}</dd></div>
          <div v-for="line in level.lines" :key="line.id"><dt>{{ copy.line }} {{ line.id }}</dt><dd>{{ formatUnits(snapshot.production.produced[line.id]) }} <span>{{ copy.units }}</span></dd></div>
          <div><dt>{{ copy.remainingC }}</dt><dd>{{ formatUnits(snapshot.production.remainingOrder.C) }} <span>{{ copy.units }}</span></dd></div>
          <div><dt>{{ copy.cumulativeImport }}</dt><dd>{{ formatUnits(snapshot.billing.totalKWh) }} <span>kWh</span></dd></div>
          <div><dt>{{ copy.contribution }}</dt><dd>NT$ {{ formatMoney(snapshot.production.contributionNTD) }}</dd></div>
          <div><dt>{{ copy.energyCost }}</dt><dd>NT$ {{ formatMoney(snapshot.billing.adjustedEnergyNTD) }}</dd></div>
          <div><dt>{{ copy.basicCost }}</dt><dd>NT$ {{ formatMoney(snapshot.billing.basicDailyNTD) }}</dd></div>
          <div><dt>{{ copy.overageCost }}</dt><dd>NT$ {{ formatMoney(snapshot.billing.overageDailyNTD) }}</dd></div>
        </dl>
      </div>
      <div>
        <h3>{{ copy.demandChart }}</h3>
        <OperationsChart :tariff="tariff" :forecast="forecast.load" :load="load" :time="snapshot.simSec" />
        <dl class="device-facts summary-facts">
          <div v-for="period in displayedPeriods" :key="period">
            <dt>{{ periodNames[period] }}{{ copy.peakDemand }}</dt><dd>{{ formatPower(snapshot.demand.periodMaxKW[period]) }} <span>kW</span></dd>
          </div>
          <div v-if="overagePeak">
            <dt>{{ copy.largestOverage }}</dt><dd>{{ formatGameTime(overagePeak.simSec) }} · {{ periodNames[overagePeak.period] }}
              <span>{{ formatPower(overagePeak.gridKW - tariff.contractKW) }} {{ copy.overageUnit }}</span>
            </dd>
          </div>
        </dl>
      </div>
    </div>
    <section class="strategy-review" :aria-label="copy.analysisLabel">
      <h3>{{ copy.analysisHeading }}</h3>
      <div class="strategy-block">
        <h4>{{ copy.demandResponse }}</h4>
        <p>{{ copy.demandExplanation }}</p>
        <ul v-if="demandActions.length" class="review-actions" tabindex="0" :aria-label="copy.demandActions">
          <li v-for="row in demandActions" :key="row.time">
            <strong>{{ formatGameTime(row.time, true) }} · {{ row.ids.join('、') }}</strong>
            {{ copy.reducedFrom }} {{ formatPower(row.beforeKW) }} {{ copy.reducedTo }} {{ formatPower(row.afterKW) }} kW。
            <span v-if="row.actualWindowKW !== undefined && row.baselineWindowKW !== undefined">
              {{ copy.actualWindow }} {{ formatPower(row.actualWindowKW) }} {{ copy.baselineWindow }} {{ formatPower(row.baselineWindowKW) }} kW。
            </span>
          </li>
        </ul>
        <p v-else>{{ copy.noDemandAction }}</p>
      </div>
      <div class="strategy-block">
        <h4>{{ copy.tariffShifting }}</h4>
        <p>{{ copy.tariffExplanation }}</p>
        <dl class="review-production">
          <div v-for="row in orderBreakdown" :key="row.period">
            <dt>{{ periodNames[row.period] }} {{ copy.productionC }} {{ formatRate(row.rate) }} {{ copy.rateUnit }}</dt><dd>{{ formatUnits(row.units) }} {{ copy.units }}</dd>
          </div>
        </dl>
        <ul v-if="priceActions.length && cheapOrder" class="review-actions" tabindex="0" :aria-label="copy.tariffActions">
          <li v-for="row in priceActions" :key="row.time">
            <strong>{{ formatGameTime(row.time, true) }} · {{ periodNames[row.period] }}</strong>
            {{ copy.shiftStart }}{{ periodNames[cheapOrder.period] }}{{ copy.shiftDestination }}{{ periodNames[cheapOrder.period] }}{{ copy.shiftSavings }} {{ formatRate(tariff.effectiveRate(row.period) - cheapOrder.rate) }}。
          </li>
        </ul>
        <p v-else>{{ copy.noTariffAction }}</p>
      </div>
    </section>
    <section v-if="comparison" class="optimal-plan" aria-labelledby="optimal-title">
      <header>
        <h3 id="optimal-title">{{ copy.optimalPlan }}</h3>
        <strong>{{ copy.netProfit }} {{ formatMoney(comparison.reference.profit) }}</strong>
      </header>
      <p>{{ copy.planExplanation }}</p>
      <table>
        <thead><tr><th scope="col">{{ copy.timeSlot }}</th><th v-for="line in level.lines" :key="line.id" scope="col">{{ copy.line }} {{ line.id }}</th></tr></thead>
        <tbody>
          <tr v-for="slot in bestSchedule" :key="slot.from">
            <th scope="row">{{ formatGameTime(slot.from * 60) }}–{{ formatGameTime(slot.to * 60) }}</th>
            <td v-for="(value, index) in slot.settings" :key="index">{{ formatUnits(value * 100) }}%</td>
          </tr>
        </tbody>
      </table>
      <p>{{ copy.planGain }} {{ formatMoney(comparison.reference.profit - comparison.baseline.profit) }} {{ copy.planSavings }} {{ formatMoney(comparison.baseline.overageDaily - comparison.reference.overageDaily) }}。</p>
    </section>
    <p class="billing-note">{{ formatCopy(copy.allocationNote, { days: level.tariff.allocationDays }) }}</p>
    <div class="summary-actions">
      <button class="quiet-button" type="button" @click="$emit('menu')">{{ commonText.shared.mainMenu }}</button>
      <button class="primary-button" type="button" @click="$emit('retry')">{{ copy.retry }}</button>
    </div>
  </section>
</template>
