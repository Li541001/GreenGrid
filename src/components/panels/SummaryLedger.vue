<script setup lang="ts">
import { computed, ref } from 'vue'
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { formatCopy, formatMoney, formatUnits } from '../../app/format'
import type { BillingState } from '../../simulation/economics'
import type { ProductionState } from '../../simulation/types'

const props = defineProps<{
  production: ProductionState; billing: BillingState; target: number; allocationDays: number
}>()
const copy = textCatalog.results
const fees = computed(() => [
  { id: 'energyCost', value: props.billing.adjustedEnergyNTD },
  { id: 'basicCost', value: props.billing.basicDailyNTD },
  { id: 'overageCost', value: props.billing.overageDailyNTD },
] as const)
const income = computed(() => ({ id: 'contribution' as const, value: props.production.contributionNTD }))
const moneyScale = computed(() => Math.max(1, props.production.contributionNTD,
  fees.value.reduce((sum, { value }) => sum + value, 0)))
const productionWidth = computed(() => Math.min(100, props.production.totalUnits / Math.max(1, props.target) * 100))
const allocationNote = computed(() => formatCopy(copy.allocationNote, { days: props.allocationDays }))

type Series = typeof fees.value[number]['id'] | 'contribution'
const hovered = ref<Series | null>(null)
const focused = ref<Series | null>(null)
const selected = ref<Series | null>(null)
const active = computed(() => hovered.value ?? focused.value ?? selected.value)

function share(value: number) {
  return value / moneyScale.value * 100 + '%'
}

function markHover(series: Series, event: PointerEvent) {
  if (event.pointerType === 'mouse') hovered.value = series
}

function toggle(series: Series) {
  selected.value = selected.value === series ? null : series
}

function dismiss() {
  hovered.value = null
  focused.value = null
  selected.value = null
}
</script>

<template>
  <section class="summary-panel summary-ledger" aria-labelledby="ledger-title" @pointerleave="hovered = null" @keydown.esc.stop="dismiss">
    <h3 id="ledger-title">{{ copy.productionAndCost }}</h3>
    <dl class="ledger-output">
      <div>
        <dt>{{ copy.totalProduction }}</dt>
        <dd>
          <strong>{{ formatUnits(production.totalUnits) }}</strong> / {{ formatUnits(target) }} {{ copy.units }}
          <span class="ledger-track ledger-progress" aria-hidden="true"><span :style="{ width: productionWidth + '%' }"></span></span>
        </dd>
      </div>
      <div>
        <dt>{{ copy.cumulativeImport }}</dt>
        <dd><strong>{{ formatUnits(billing.totalKWh) }}</strong> kWh</dd>
      </div>
    </dl>
    <div class="ledger-comparison" @pointerleave="hovered = null">
      <div v-for="track in [[income], fees]" :key="track[0].id" class="ledger-track">
        <button v-for="series in track" :key="series.id" type="button" tabindex="-1"
          class="ledger-segment" :class="[series.id, { 'is-active': active === series.id }]"
          :data-series="series.id" :style="{ width: share(series.value) }"
          :aria-label="copy[series.id] + ' NT$ ' + formatMoney(series.value)" :aria-pressed="selected === series.id"
          @pointerenter="markHover(series.id, $event)" @pointerleave="hovered = null" @click="toggle(series.id)"></button>
      </div>
    </div>
    <dl class="ledger-money">
      <div v-for="series in [income, ...fees]" :key="series.id" class="ledger-legend"
        :class="[series.id, { 'is-active': active === series.id }]" :data-series="series.id"
        @pointerenter="markHover(series.id, $event)" @pointerleave="hovered = null">
        <dt>
          <button type="button" :title="series.id === 'basicCost' || series.id === 'overageCost' ? allocationNote : undefined"
            :aria-pressed="selected === series.id" @focus="focused = series.id" @blur="focused = null" @click="toggle(series.id)">
            <i aria-hidden="true"></i>{{ copy[series.id] }}
          </button>
        </dt>
        <dd>NT$ {{ formatMoney(series.value) }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.ledger-output {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 10px;
  margin: 0 0 11px;
}
.ledger-output > div { min-width: 0; padding: 8px 9px; border-radius: 7px; background: var(--wash); }
.ledger-output dt { color: var(--muted); font-size: 11px; }
.ledger-output dd { margin: 3px 0 0; font-size: 10px; line-height: 1.4; }
.ledger-output strong { font-size: clamp(14px, 1.7vw, 20px); }
.ledger-track { display: flex; height: 14px; border-radius: 4px; background: #e8e8dd; }
.ledger-progress { margin-top: 5px; height: 4px; overflow: hidden; }
.ledger-progress span { background: #4f805b; }
.ledger-comparison { display: grid; gap: 7px; margin: 5px 0 7px; padding-top: 3px; }
.ledger-comparison .ledger-track { --bar-inset: 3.5px; position: relative; background: none; }
.ledger-comparison .ledger-track::before {
  content: ""; position: absolute; inset: var(--bar-inset) 0;
  border-radius: inherit; background: #e8e8dd; pointer-events: none;
}
.ledger-segment { position: relative; border: 0; padding: 0; background: transparent; }
.ledger-segment::after {
  content: ""; position: absolute; inset: var(--bar-inset) 0; background: var(--series);
  border-radius: 3px; pointer-events: none; transition: transform 140ms ease, box-shadow 140ms ease;
}
.ledger-segment.is-active::after { z-index: 1; transform: translateY(-2px) scaleY(1.18); box-shadow: 0 3px 7px #304c4240; }
.ledger-money { margin: 0; font-size: 12px; }
.ledger-legend {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  border-radius: 4px; padding: 0 5px; transition: background-color 140ms ease, box-shadow 140ms ease;
}
.ledger-legend + .ledger-legend { border-top: 1px solid var(--line); }
.ledger-legend.is-active { background: color-mix(in srgb, var(--series) 16%, var(--paper)); box-shadow: inset 2px 0 var(--series); }
.ledger-legend button { display: flex; align-items: center; gap: 6px; padding: 4px 0; border: 0; background: transparent; text-align: left; }
.ledger-legend dd { margin: 0; text-align: right; font-weight: 750; white-space: nowrap; }
.ledger-legend i { width: 7px; height: 7px; border-radius: 2px; flex: none; background: var(--series); }
.ledger-legend.is-active i { box-shadow: 0 0 0 2px color-mix(in srgb, var(--series) 28%, transparent); }
.contribution { --series: #4f805b; }
.energyCost { --series: #d09b4d; }
.basicCost { --series: #83938a; }
.overageCost { --series: #ba6b55; }
.reduce-ui-motion .ledger-segment::after, .reduce-ui-motion .ledger-legend { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .ledger-segment::after, .ledger-legend { transition: none; }
}
</style>
