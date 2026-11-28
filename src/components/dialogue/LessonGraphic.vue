<script setup lang="ts">
import { computed } from 'vue'
import { formatGameTime, formatMoney, formatPower, formatRate, formatUnits, periodNames } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'

const { visual, level, tariff } = defineProps<{ visual: string; level: LevelConfig; tariff: Tariff }>()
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
  supply: { caption: '本關購電路徑', nodes: [
    { label: '台電配電', detail: '供給全廠' }, { label: '受電與計費', detail: '電表量測購電' },
    { label: '變壓與配電', detail: '分送各負載' },
  ] },
  boundary: { caption: '設備維護責任示意', nodes: [
    { label: '台電側', detail: '台電開關等供電設備' }, { label: '責任分界', detail: '設備產權及維護責任' },
    { label: '用戶側', detail: '廠內受電、變壓設備' },
  ] },
  'meter-sides': { caption: '以計費電表劃分表前與表後', nodes: [
    { label: '表前', detail: '台電供電側' }, { label: '計費電表', detail: '購電計量位置' },
    { label: '表後', detail: '工廠與負載側' },
  ] },
  pcc: { caption: '本案場的表後連接位置', nodes: [
    { label: '計費電表', detail: '記錄購電' }, { label: '預定 PCC', detail: '兩系統共同連接處' },
    { label: '後續微電網', detail: '廠內負載、發電或儲能' },
  ] },
}
const lane = computed(() => laneLabels[visual])
const metrics = computed(() => {
  switch (visual) {
    case 'instant':
      return [
        { value: '100% · 40 kW', label: '每條線滿載，每小時 100 單位' },
        { value: '50% · 20 kW', label: '每條線半載，每小時 50 單位' },
      ]
    case 'backlog':
      return [
        { value: formatUnits(backlogUnits.value) + ' 單位', label: 'C 訂單總量' },
        { value: formatUnits(level.objectives.minUnitsByLine.C) + ' 單位', label: 'C 訂單最低門檻' },
      ]
    case 'meter':
      return [
        { value: '累計 kWh', label: '一段期間買了多少電' },
        { value: '每窗平均 kW', label: '15 分鐘平均，記錄最高需量' },
      ]
    case 'mission':
      return [
        { value: formatUnits(level.objectives.minTotalUnits) + ' 單位', label: '全廠最低產量' },
        { value: formatUnits(level.objectives.minUnitsByLine.C) + ' 單位', label: 'C 訂單最低產量' },
      ]
    default:
      return []
  }
})
</script>

<template>
  <figure v-if="visual === 'tariff'" class="lesson-graphic">
    <figcaption>今日時段與適用流動電價（NT$/kWh）</figcaption>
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
    <figcaption>產線 C 滿載 1 小時（{{ formatPower(lineC.ratedKW) }} kWh）</figcaption>
    <ol class="lesson-lane shift-comparison">
      <li v-for="slot in shiftExample" :key="slot.period" :class="'chart-band-' + slot.period">
        <span>{{ slot.time }}・{{ periodNames[slot.period] }}</span>
        <strong>NT$ {{ formatMoney(slot.cost) }}</strong>
      </li>
    </ol>
    <p class="lesson-savings">移轉後流動電費少 <strong>NT$ {{ formatMoney(shiftExample[0].cost - shiftExample[1].cost) }}</strong></p>
  </figure>
  <figure v-else-if="visual === 'demand'" class="lesson-graphic demand-example">
    <figcaption>同一個 15 分鐘時窗的用電範例</figcaption>
    <svg class="demand-plot" viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 62V5H100V62Z" fill="#efbc96" />
      <path d="M100 62V28H300V62Z" fill="#b4cfa4" />
      <line x1="0" x2="300" :y1="contractPlotY" :y2="contractPlotY" stroke="#89501d" stroke-dasharray="5 4" />
      <path d="M0 20H300" stroke="#416253" stroke-width="2" />
    </svg>
    <div class="demand-example-parts">
      <div><span>前 5 分鐘</span><strong>150 kW</strong></div>
      <div><span>後 10 分鐘</span><strong>90 kW</strong></div>
    </div>
    <p><strong>全窗平均 110 kW</strong> <span>｜虛線為 {{ tariff.contractKW }} kW 契約容量</span></p>
  </figure>
  <figure v-else-if="load || visual === 'shift'" class="lesson-graphic">
    <figcaption>{{ load ? load.name + '的用電班表' : '工廠的一日班表' }}</figcaption>
    <div v-if="load" class="lesson-profile">
      <div v-for="[start, end, power] in load.profile" :key="start" :class="{ 'is-load-rise': power > load.ratedKW }">
        <span>{{ formatGameTime(start * 60) }}–{{ formatGameTime(end * 60) }}</span>
        <strong>{{ formatPower(power) }} kW</strong>
      </div>
    </div>
    <div v-else class="lesson-profile">
      <div><span>全天固定供電</span><strong>冷藏、基礎維生</strong></div>
      <div><span>08:00–18:00</span><strong>產線 A、B、C</strong></div>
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
