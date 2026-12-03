<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { computed } from 'vue'
import { formatCopy, formatGameTime, formatMoney, formatPower, formatRate, formatUnits, periodNames } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'

const copy = textCatalog.illustrations

const { visual, level, tariff } = defineProps<{ visual: string; level: LevelConfig; tariff: Tariff }>()
const responseProfiles = [
  { label: copy.beforeReduction, power: 165 },
  { label: copy.afterReduction, power: 135 },
].map(({ label, power }) => ({ label, power, average: (power * 5 + 105 * 10) / 15 }))
const responseY = (power: number) => 64 * (1 - power / 180)
const load = computed(() => level.fixedLoads.find(({ id }) => id === visual))
const activePeriods = computed(() => [...new Set(tariff.schedule.map(({ period }) => period))])
const contractPlotY = Math.max(0, 62 - tariff.contractKW * 0.38)
const lineC = level.lines.find(({ id }) => id === 'C')
const shiftExample = computed(() => {
  if (visual !== 'load-shift' || !lineC) return []
  const slots = tariff.schedule.map(({ startSec, endSec, period }) => ({
    start: Math.max(startSec, lineC.startMinute * 60),
    end: Math.min(endSec, lineC.endMinute * 60),
    period,
    rate: tariff.effectiveRate(period),
  })).filter(({ start, end }) => end - start >= 3600).sort((a, b) => a.rate - b.rate)
  const first = slots.at(0)
  const last = slots.at(-1)
  if (!first || !last || first.rate === last.rate) return []
  return [last, first].map(({ start, period, rate }) => ({
    period,
    time: formatGameTime(start) + '–' + formatGameTime(start + 3600),
    cost: lineC.ratedKW * rate,
  }))
})
const backlogUnits = computed(() => {
  return lineC?.mode === 'backlog' ? lineC.orderUnits : 0
})
const laneLabels: Record<string, { caption: string; nodes: { label: string; detail: string }[] }> = {
  supply: { caption: copy.supplyRoute, nodes: [
    { label: copy.gridSupply, detail: copy.gridDetail }, { label: copy.billingPoint, detail: copy.billingDetail },
    { label: copy.distribution, detail: copy.distributionDetail },
  ] },
  boundary: { caption: copy.boundaryHeading, nodes: [
    { label: copy.utilitySide, detail: copy.utilityEquipment }, { label: copy.ownershipBoundary, detail: copy.ownershipDetail },
    { label: copy.customerSide, detail: copy.customerEquipment },
  ] },
  'meter-sides': { caption: copy.meterSides, nodes: [
    { label: copy.upstream, detail: copy.upstreamDetail }, { label: copy.meter, detail: copy.meterDetail },
    { label: copy.downstream, detail: copy.downstreamDetail },
  ] },
  pcc: { caption: copy.connectionHeading, nodes: [
    { label: copy.meter, detail: copy.meterPurpose }, { label: copy.pccTitle, detail: copy.pccDetail },
    { label: copy.futureMicrogrid, detail: copy.microgridDetail },
  ] },
}
const lane = computed(() => laneLabels[visual])
const metrics = computed(() => {
  switch (visual) {
    case 'instant': {
      const line = level.lines.find(({ mode }) => mode === 'instant')
      if (!line) return []
      return [1, 0.5].map((ratio) => ({
        value: ratio * 100 + '% · ' + formatPower(line.ratedKW * ratio) + ' kW',
        label: formatCopy(ratio === 1 ? copy.fullRate : copy.halfRate, {
          units: formatUnits(line.unitsPerHour * ratio),
        }),
      }))
    }
    case 'backlog':
      return [
        { value: formatUnits(backlogUnits.value) + copy.units, label: copy.orderSize },
        { value: formatUnits(level.objectives.minUnitsByLine.C) + copy.units, label: copy.orderTarget },
      ]
    case 'meter':
      return [
        { value: copy.energy, label: copy.energyExplanation },
        { value: copy.averageDemand, label: copy.demandExplanation },
      ]
    case 'mission':
      return [
        { value: formatUnits(level.objectives.minTotalUnits) + copy.units, label: copy.totalTarget },
        { value: formatUnits(level.objectives.minUnitsByLine.C) + copy.units, label: copy.orderMinimum },
      ]
    default:
      return []
  }
})
</script>

<template>
  <figure v-if="visual === 'tariff'" class="lesson-graphic">
    <figcaption>{{ copy.timeTariff }}</figcaption>
    <div class="lesson-timeline">
      <div v-for="slot in tariff.schedule" :key="slot.startSec" :class="'chart-band-' + slot.period"
        :style="{ flexGrow: slot.endSec - slot.startSec }">
        <span>{{ periodNames[slot.period] }}</span>
        <time>{{ formatGameTime(slot.startSec) }}</time>
      </div>
      <time class="timeline-end">24:00</time>
    </div>
    <ul class="lesson-tariff-legend">
      <li v-for="period in activePeriods" :key="period">
        <i :class="'chart-band-' + period" aria-hidden="true"></i>
        {{ periodNames[period] }} <strong>{{ formatRate(tariff.effectiveRate(period)) }}</strong>
      </li>
    </ul>
  </figure>
  <figure v-else-if="visual === 'load-shift' && shiftExample.length && lineC" class="lesson-graphic">
    <figcaption>{{ formatCopy(copy.fullLoadHour, { energy: formatPower(lineC.ratedKW) }) }}</figcaption>
    <ol class="lesson-lane shift-comparison">
      <li v-for="slot in shiftExample" :key="slot.period" :class="'chart-band-' + slot.period">
        <span>{{ slot.time }}・{{ periodNames[slot.period] }}</span>
        <strong>NT$ {{ formatMoney(slot.cost) }}</strong>
      </li>
    </ol>
    <p class="lesson-savings">{{ copy.costSavings }} <strong>NT$ {{ formatMoney(shiftExample[0].cost - shiftExample[1].cost) }}</strong></p>
  </figure>
  <figure v-else-if="visual === 'demand-response'" class="lesson-graphic demand-response-example">
    <figcaption>{{ copy.responseExample }}</figcaption>
    <div class="response-profiles">
      <div v-for="profile in responseProfiles" :key="profile.label" class="response-panel">
        <strong>{{ profile.label }}</strong>
        <svg class="demand-plot" viewBox="0 0 150 64" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" :y="responseY(profile.power)" width="50" :height="64 - responseY(profile.power)" class="response-peak" />
          <rect x="50" :y="responseY(105)" width="100" :height="64 - responseY(105)" class="response-rest" />
          <line x1="0" x2="150" :y1="responseY(tariff.contractKW)" :y2="responseY(tariff.contractKW)" class="response-contract" />
        </svg>
        <div class="response-axis" aria-hidden="true"><span>0</span><span>5</span><span>15</span></div>
        <small>{{ copy.minutesAxis }}<br />{{ profile.power }} kW × 5 min<br />105 kW × 10 min</small>
      </div>
    </div>
    <div class="response-panel response-comparison">
      <strong>{{ copy.demandComparison }}</strong>
      <div class="response-row" v-for="profile in responseProfiles" :key="profile.label">
        <span>{{ profile.label }}</span>
        <div class="response-bar" aria-hidden="true">
          <span :style="{ width: profile.average / 180 * 100 + '%' }"></span>
          <i :style="{ left: tariff.contractKW / 180 * 100 + '%' }"></i>
        </div>
        <b>{{ profile.average }} kW</b>
      </div>
      <small><i class="response-contract-key" aria-hidden="true"></i>{{ tariff.contractKW }} {{ copy.contractCapacity }}</small>
    </div>
  </figure>
  <figure v-else-if="visual === 'demand'" class="lesson-graphic demand-example">
    <figcaption>{{ copy.demandExample }}</figcaption>
    <svg class="demand-plot" viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 62V5H100V62Z" fill="#efbc96" />
      <path d="M100 62V28H300V62Z" fill="#b4cfa4" />
      <line x1="0" x2="300" :y1="contractPlotY" :y2="contractPlotY" stroke="#89501d" stroke-dasharray="5 4" />
      <path d="M0 20H300" stroke="#416253" stroke-width="2" />
    </svg>
    <div class="demand-example-parts">
      <div><span>{{ copy.firstFiveMinutes }}</span><strong>150 kW</strong></div>
      <div><span>{{ copy.nextTenMinutes }}</span><strong>90 kW</strong></div>
    </div>
    <p><strong>{{ copy.averageExample }}</strong> <span>{{ copy.contractLine }} {{ tariff.contractKW }} {{ copy.contractCapacity }}</span></p>
  </figure>
  <figure v-else-if="load || visual === 'shift'" class="lesson-graphic">
    <figcaption>{{ load ? load.name + copy.scheduleSuffix : copy.plantSchedule }}</figcaption>
    <div v-if="load" class="lesson-profile">
      <div v-for="[start, end, power] in load.profile" :key="start" :class="{ 'is-load-rise': power > load.ratedKW }">
        <span>{{ formatGameTime(start * 60) }}–{{ formatGameTime(end * 60) }}</span>
        <strong>{{ formatPower(power) }} kW</strong>
      </div>
    </div>
    <div v-else class="lesson-profile">
      <div><span>{{ copy.fixedSupply }}</span><strong>{{ copy.fixedEquipment }}</strong></div>
      <div><span>08:00–18:00</span><strong>{{ copy.productionLines }}</strong></div>
    </div>
  </figure>
  <figure v-else-if="lane" class="lesson-graphic">
    <figcaption>{{ lane.caption }}</figcaption>
    <ol class="lesson-lane">
      <li v-for="node in lane.nodes" :key="node.label">
        <strong>{{ node.label }}</strong><span>{{ node.detail }}</span>
      </li>
    </ol>
  </figure>
  <dl v-else-if="metrics.length" class="lesson-metrics">
    <div v-for="metric in metrics" :key="metric.label">
      <dt>{{ metric.label }}</dt><dd>{{ metric.value }}</dd>
    </div>
  </dl>
</template>
