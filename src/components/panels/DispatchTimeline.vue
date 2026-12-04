<script setup lang="ts">
import { computed, ref } from 'vue'
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { formatCopy, formatGameTime, formatMoney, formatPower, formatUnits, periodNames } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { DispatchReview } from '../../game/missions/dispatchReview'
import { eventSecond } from '../../game/missions/eventChallenges'
import type { Period, Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'

type Reduction = DispatchReview['reductions'][number]
interface DemandMoment { time: number; window?: DemandWindow; reduction?: Reduction }
interface PriceMoment { time: number; period: Period; cheaperPeriod: Period; gap: number; adjusted: boolean }
interface Moment { time: number; demand?: DemandMoment; price?: PriceMoment }

const props = defineProps<{
  level: LevelConfig; tariff: Tariff; demand: readonly DemandWindow[]; review: DispatchReview
}>()
const copy = textCatalog.results
const text = copy.timeline
const coldStart = eventSecond(props.level, 'coldUp')
const coldEnd = eventSecond(props.level, 'coldDown')
const contract = computed(() => props.tariff.contractKW)
const tolerance = props.level.scoring.tolerance
const demandMoments = computed<DemandMoment[]>(() => {
  const reductions = props.review.reductions.filter(({ beforeKW, afterKW }) =>
    beforeKW > contract.value + tolerance && afterKW < beforeKW - tolerance)
  if (reductions.length) {
    return reductions.map((reduction) => ({
      time: reduction.time, reduction,
      window: props.demand[Math.floor(reduction.time / props.tariff.demandWindowSeconds)],
    }))
  }
  const highest = props.demand.reduce<DemandWindow | undefined>((peak, entry) =>
    !peak || entry.gridKW > peak.gridKW ? entry : peak, undefined)
  return highest ? [{ time: highest.simSec, window: highest }] : []
})

const priceMoments = computed<PriceMoment[]>(() => {
  const order = props.level.lines.find(({ id }) => id === 'C')
  if (!order) return []
  const periods = [...new Set(props.tariff.schedule
    .filter(({ startSec, endSec }) => endSec > order.startMinute * 60 && startSec < order.endMinute * 60)
    .map(({ period }) => period))]
    .sort((a, b) => props.tariff.effectiveRate(a) - props.tariff.effectiveRate(b))
  const cheapestWithOutput = periods.find((period) => props.review.orderByPeriod[period] > tolerance)
  const cheaperPeriod = cheapestWithOutput ?? periods[0]
  if (!cheaperPeriod) return []
  const cheaperRate = props.tariff.effectiveRate(cheaperPeriod)
  const relatedCuts = props.review.reductions.filter(({ period, ids }) =>
    ids.includes('C') && props.tariff.effectiveRate(period) > cheaperRate + tolerance)
  if (relatedCuts.length) return relatedCuts.map(({ time, period }) => ({
    time, period, cheaperPeriod, gap: props.tariff.effectiveRate(period) - cheaperRate, adjusted: true,
  }))

  const time = eventSecond(props.level, 'peakStart')
  const period = props.tariff.periodAt(time)
  const lowestPeriod = periods[0]
  if (!period || !lowestPeriod) return []
  const gap = props.tariff.effectiveRate(period) - props.tariff.effectiveRate(lowestPeriod)
  return gap > tolerance ? [{ time, period, cheaperPeriod: lowestPeriod, gap, adjusted: false }] : []
})

const moments = computed(() => {
  const byTime = new Map<number, Moment>()
  for (const demand of demandMoments.value) byTime.set(demand.time, { time: demand.time, demand })
  for (const price of priceMoments.value) byTime.set(price.time, { ...byTime.get(price.time), time: price.time, price })
  return [...byTime.values()].sort((a, b) => a.time - b.time)
})
const hovered = ref<number | null>(null)
const focused = ref<number | null>(null)
const selected = ref<number | null>(null)
const active = computed(() => moments.value.find(({ time }) => time === (hovered.value ?? focused.value ?? selected.value)))

function dismiss() {
  hovered.value = null
  focused.value = null
  selected.value = null
}

function demandReason({ time, window, reduction }: DemandMoment) {
  if (!reduction && window && window.gridKW <= contract.value + tolerance) return text.contractMet
  return time >= coldStart && time < coldEnd ? text.coldReason : text.demandReason
}
</script>

<template>
  <section v-if="moments.length" class="strategy-review" :aria-label="copy.analysisLabel"
    @pointerleave="hovered = null" @keydown.esc.stop="dismiss">
    <h3 @pointerenter="hovered = null">{{ copy.analysisHeading }}</h3>
    <ol class="dispatch-timeline">
      <li v-for="moment in moments" :key="moment.time">
        <button type="button" class="timeline-trigger" :aria-expanded="active?.time === moment.time"
          aria-controls="dispatch-moment-detail"
          @pointerenter="$event.pointerType === 'mouse' && (hovered = moment.time)"
          @focus="($event.currentTarget as HTMLElement).matches(':focus-visible') && (focused = moment.time)"
          @blur="focused = null"
          @click="selected = selected === moment.time ? null : moment.time">
          <time>{{ formatGameTime(moment.time, moment.time % 60 !== 0) }}</time>
          <span class="timeline-dot" aria-hidden="true"></span>
          <span class="timeline-tags">
            <span v-if="moment.demand">{{ text.demandResponse }}</span>
            <span v-if="moment.price" class="price-tag">{{ text.tariffShifting }}</span>
          </span>
        </button>
      </li>
    </ol>
    <div v-show="active" id="dispatch-moment-detail" class="timeline-notes">
      <article v-if="active?.demand" class="timeline-note">
        <h4>{{ text.demandResponse }}</h4>
        <p>{{ demandReason(active.demand) }}</p>
        <dl class="timeline-metrics">
          <div v-if="active.demand.reduction">
            <dt>{{ formatCopy(text.reduction, { lines: active.demand.reduction.ids.join('、') }) }}</dt>
            <dd>{{ formatPower(active.demand.reduction.beforeKW) }} → {{ formatPower(active.demand.reduction.afterKW) }} kW</dd>
          </div>
          <div v-if="active.demand.window">
            <dt>{{ text.actualWindow }}</dt>
            <dd :class="{ 'timeline-over': active.demand.window.gridKW > contract + tolerance }">
              {{ formatPower(active.demand.window.gridKW) }} kW
            </dd>
          </div>
          <div v-if="!active.demand.reduction">
            <dt>{{ text.contract }}</dt><dd>{{ formatPower(contract) }} kW</dd>
          </div>
        </dl>
      </article>
      <article v-if="active?.price" class="timeline-note timeline-price">
        <h4>{{ text.tariffShifting }}</h4>
        <p>{{ formatCopy(active.price.adjusted ? text.tariffAction : text.tariffOpportunity, {
          from: periodNames[active.price.period], to: periodNames[active.price.cheaperPeriod],
        }) }}</p>
        <dl class="timeline-metrics">
          <div><dt>{{ text.priceGap }}</dt><dd>NT$ {{ formatMoney(active.price.gap) }}</dd></div>
          <div v-for="period in [active.price.cheaperPeriod, active.price.period]" :key="period">
            <dt>{{ formatCopy(text.orderOutput, { period: periodNames[period] }) }}</dt>
            <dd>{{ formatUnits(review.orderByPeriod[period]) }} {{ copy.units }}</dd>
          </div>
        </dl>
      </article>
    </div>
  </section>
</template>

<style scoped>
.dispatch-timeline {
  display: grid; grid-auto-flow: column; grid-auto-columns: minmax(106px, 1fr);
  list-style: none; margin: 0; padding: 4px 4px 7px; overflow-x: auto;
}
.dispatch-timeline > li { position: relative; min-width: 0; }
.dispatch-timeline > li:not(:last-child)::before {
  content: ""; position: absolute; top: 25px; left: 50%; right: -50%; border-top: 1px solid #b6c8af;
}
.timeline-trigger {
  position: relative; display: grid; justify-items: center; gap: 4px; width: 100%; min-height: 54px;
  padding: 0 2px 4px; border: 0; border-radius: 6px; background: transparent;
}
.timeline-trigger time { font-size: 12px; font-weight: 800; line-height: 16px; }
.timeline-dot { width: 11px; height: 11px; border: 2px solid var(--paper); border-radius: 50%; background: #558267; }
.timeline-trigger[aria-expanded="true"] .timeline-dot { box-shadow: 0 0 0 2px #689174; }
.timeline-tags { display: flex; justify-content: center; flex-wrap: wrap; gap: 3px; }
.timeline-tags span { padding: 2px 5px; border-radius: 4px; font-size: 10px; background: #e4eee0; }
.timeline-tags .price-tag { background: #f3e7cb; color: #74501e; }
.timeline-trigger[aria-expanded="true"] time { color: #246541; }
.timeline-notes { display: grid; gap: 6px; padding-top: 3px; }
.timeline-note {
  --topic-accent: #2e644d;
  padding: 9px 12px;
  border: 1px solid #dae4d7;
  border-radius: 8px;
  background: #edf3e9;
}
.timeline-price { --topic-accent: #875422; border-color: #eadcc2; background: #fbf1dd; }
.timeline-note h4 { margin: 0; color: var(--topic-accent); font-size: 12px; }
.timeline-note p { margin: 3px 0 7px; font-size: 12px; line-height: 1.5; }
.timeline-metrics { display: flex; flex-wrap: wrap; gap: 5px 16px; margin: 0; font-size: 11px; }
.timeline-metrics > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 6px; }
.timeline-metrics dt { color: var(--muted); }
.timeline-metrics dd { margin: 0; color: var(--topic-accent); font-weight: 800; white-space: nowrap; }
.timeline-metrics .timeline-over { color: #a03c30; }
</style>
