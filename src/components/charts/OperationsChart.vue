<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { computed, ref } from 'vue'
import { formatGameTime, formatPower, formatRate, periodNames } from '../../app/format'
import type { Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { LoadSample } from '../../simulation/types'

const copy = textCatalog.chart

const props = withDefaults(defineProps<{
  tariff: Tariff
  forecast: readonly LoadSample[]
  load: readonly LoadSample[]
  demand?: readonly DemandWindow[]
  time: number
  currentKw?: number
  showContract?: boolean
  highlightContract?: boolean
}>(), { showContract: true })
const inspected = ref<number | null>(null)
const second = computed(() => inspected.value ?? props.time)
const x0 = 33
const y0 = 12
const width = 286
const height = 92
const base = y0 + height
const x = (time: number) => x0 + time / props.tariff.durationSec * width
const scale = computed(() => Math.ceil(Math.max(props.tariff.contractKW,
  ...props.forecast.map((sample) => sample.gridKW), ...props.load.map((sample) => sample.gridKW),
  ...(props.demand?.map((window) => window.gridKW) ?? [])) / 40) * 40)
const y = (value: number) => base - value / scale.value * height
const contractY = computed(() => y(props.tariff.contractKW))

function stepPath(samples: readonly LoadSample[], until: number) {
  if (!samples.length) return ''
  let path = 'M' + x(samples[0].simSec) + ',' + y(samples[0].gridKW)
  let previous = samples[0].gridKW
  for (const sample of samples) {
    if (sample.gridKW === previous) continue
    path += 'H' + x(sample.simSec) + 'V' + y(sample.gridKW)
    previous = sample.gridKW
  }
  return path + 'H' + x(until)
}

const forecastPath = computed(() => stepPath(props.forecast, props.tariff.durationSec))
const actualPath = computed(() => stepPath(props.load, props.time))
const demandPath = computed(() => props.demand?.length
  ? stepPath(props.demand, props.demand[props.demand.length - 1].simSec + props.tariff.demandWindowSeconds) : '')
const sampleSecond = computed(() => Math.min(second.value, props.tariff.durationSec - 1))
const sampleIndex = computed(() => Math.floor(sampleSecond.value / 60))
const estimate = computed(() => props.forecast[sampleIndex.value]?.gridKW)
const demandAverage = computed(() => props.demand?.[Math.floor(sampleSecond.value / props.tariff.demandWindowSeconds)]?.gridKW)
const measured = computed(() => {
  if (second.value > props.time) return undefined
  if (props.currentKw !== undefined && (inspected.value === null ||
    sampleIndex.value === Math.floor(props.time / 60))) return props.currentKw
  return props.load[sampleIndex.value]?.gridKW
})
const bands = computed(() => [...new Set(props.tariff.schedule.map(({ period }) => period))])

function inspectPointer(event: PointerEvent) {
  if (!(event.currentTarget instanceof SVGSVGElement)) return
  const matrix = event.currentTarget.getScreenCTM()
  if (!matrix) return
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  const t = Math.min(1, Math.max(0, (point.x - x0) / width))
  inspected.value = Math.round(t * props.tariff.durationSec / 60) * 60
}

function inspectKeyboard(event: KeyboardEvent) {
  const change = event.key === 'ArrowRight' ? 900 : event.key === 'ArrowLeft' ? -900 : 0
  if (!change) return
  event.preventDefault()
  inspected.value = Math.min(props.tariff.durationSec, Math.max(0, second.value + change))
}
</script>

<template>
  <div class="operations-chart">
    <div class="chart-heading">
      <span v-if="!demand">{{ copy.title }}</span>
      <div class="chart-reading" :class="{ 'is-inspecting': inspected !== null }">
        <time>{{ formatGameTime(second) }}</time>
        <span>{{ copy.actual }} <strong data-testid="readout-actual">{{ measured === undefined ? '—' : formatPower(measured) + ' kW' }}</strong></span>
        <span v-if="demand">{{ copy.demand }} <strong>{{ demandAverage === undefined ? '—' : formatPower(demandAverage) + ' kW' }}</strong></span>
        <span v-else>{{ copy.forecast }} <strong>{{ estimate === undefined ? '—' : formatPower(estimate) + ' kW' }}</strong></span>
      </div>
    </div>
    <svg
      viewBox="0 0 340 124" role="img" tabindex="0"
      :aria-label="demand ? copy.accessibleDemandChart : copy.accessibleChart"
      @pointermove="inspectPointer" @pointerleave="inspected = null"
      @keydown="inspectKeyboard" @blur="inspected = null"
    >
      <title>{{ copy.powerAxis }}</title>
      <rect :x="x0" :y="y0" :width="width" :height="height" class="chart-plot" />
      <rect v-for="slot in tariff.schedule" :key="slot.startSec" :x="x(slot.startSec)" :y="y0"
        :width="x(slot.endSec) - x(slot.startSec)" :height="height" class="chart-rate-band"
        :class="'chart-band-' + slot.period">
        <title>{{ periodNames[slot.period] }} · {{ formatRate(tariff.effectiveRate(slot.period)) }} NT$/kWh</title>
      </rect>
      <transition name="plot-highlight">
        <rect v-if="highlightContract" class="chart-over-contract"
          :x="x0" :y="y0" :width="width" :height="contractY - y0" />
      </transition>
      <g v-for="value in [0, scale / 2, scale]" :key="value">
        <path :d="'M'+x0+','+y(value)+'h'+width" class="chart-grid" />
        <text :x="x0 - 4" :y="y(value) + 3" text-anchor="end">{{ value }}</text>
      </g>
      <text :x="x0" y="8">kW</text>
      <text v-for="hour in [0, 6, 12, 18, 24]" :key="hour"
        :x="x(hour * 3600)" y="119" text-anchor="middle"
      >{{ String(hour).padStart(2, '0') }}:00</text>
      <path :d="forecastPath" class="chart-forecast" />
      <path :d="actualPath" class="chart-actual" />
      <path v-if="demandPath" :d="demandPath" class="chart-demand" />
      <path v-if="!demand" :d="'M'+x(time)+','+y0+'v'+height" class="chart-now" />
      <g v-if="showContract !== false">
        <path :d="'M'+x0+','+contractY+'h'+width" class="chart-contract" :class="{ 'contract-reveal': highlightContract }" />
      </g>
      <g v-if="highlightContract" class="chart-contract-tag" :transform="'translate('+(x0 + width - 3)+','+(contractY - 4)+')'">
        <g>
          <rect x="-96" y="-16" width="96" height="16" rx="4" />
          <text x="-48" y="-5" text-anchor="middle">{{ copy.contract }} {{ tariff.contractKW }} kW</text>
        </g>
      </g>
      <path v-if="inspected !== null" :d="'M'+x(inspected)+','+y0+'v'+height" class="chart-cursor" />
    </svg>
    <div class="chart-legend" :aria-label="copy.legend">
      <span><i class="legend-forecast"></i>{{ copy.baseline }}</span>
      <span><i class="legend-actual"></i>{{ copy.actualImport }}</span>
      <span v-if="demand"><i class="legend-demand"></i>{{ copy.demand }}</span>
      <span v-if="showContract !== false"><i class="legend-contract"></i>{{ copy.contract }} {{ tariff.contractKW }} kW</span>
      <span v-if="!demand"><i class="legend-now"></i>{{ copy.currentTime }}</span>
    </div>
    <div class="chart-legend chart-rates" :aria-label="copy.tariffLegend">
      <span v-for="period in bands" :key="period">
        <i :class="'chart-band-' + period"></i>{{ periodNames[period] }}
        <strong>{{ formatRate(tariff.effectiveRate(period)) }}</strong>
      </span>
      <small>NT$/kWh</small>
    </div>
  </div>
</template>
