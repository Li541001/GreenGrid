<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { computed, ref } from 'vue'
import { formatGameTime, formatMoney, formatPower, formatRate, formatUnits, periodNames } from '../../app/format'
import type { SiteDevice } from '../../content/devices/site'
import type { LevelConfig } from '../../content/levels/schema'
import type { GameSnapshot } from '../../game/controller/gameController'
import { lineEconomics, projectedOverage } from '../../game/missions/levelResults'
import type { Tariff } from '../../simulation/economics'
import LineControl from './LineControl.vue'

const copy = textCatalog.equipment

const props = defineProps<{ id: string; device: SiteDevice; level: LevelConfig; snapshot: GameSnapshot; tariff: Tariff }>()
const emit = defineEmits<{ close: []; adjust: [id: string, ratio: number] }>()
const state = computed(() => props.snapshot.devices[props.id])
const demandPeriods = ['off', 'semi', 'peak', 'satSemi'] as const
const previousRatio = ref<number | null>(null)
const currentEconomics = computed(() => props.device.kind === 'flexLoad' && state.value
  ? lineEconomics(props.level, props.snapshot, props.id, state.value.commandRatio) : null)
const netDelta = computed(() => {
  if (!currentEconomics.value || previousRatio.value === null) return null
  const before = lineEconomics(props.level, props.snapshot, props.id, previousRatio.value)
  return before ? currentEconomics.value.net - before.net : null
})
const upcomingOverage = computed(() => projectedOverage(props.tariff, props.snapshot))
function adjust(id: string, ratio: number) {
  previousRatio.value = props.snapshot.devices[id].commandRatio
  emit('adjust', id, ratio)
}

const facts = computed(() => {
  const device = props.device
  if (device.kind === 'flexLoad') {
    const line = device.line
    return [
      [copy.ratedPower, formatPower(line.ratedKW), 'kW'],
      [copy.shiftPeriod, formatGameTime(line.startMinute * 60) + '–' + formatGameTime(line.endMinute * 60)],
      [copy.fullCapacity, formatUnits(line.unitsPerHour), copy.unitsPerHour],
      [copy.cumulativeProduction, formatUnits(props.snapshot.production.produced[line.id] ?? 0), copy.units],
      ...(line.mode === 'backlog' ? [
        [copy.orderSize, formatUnits(line.orderUnits), copy.units],
        [copy.remainingOrder, formatUnits(props.snapshot.production.remainingOrder[line.id] ?? 0), copy.units],
        [copy.cTargetGap, formatUnits(Math.max(0,
          (props.level.objectives.minUnitsByLine[line.id] ?? 0) - (props.snapshot.production.produced[line.id] ?? 0))), copy.units],
      ] : []),
    ]
  }
  if (device.kind === 'fixedLoad') {
    return [
      [copy.ratedPower, formatPower(device.load.ratedKW), 'kW'],
      [copy.currentPower, formatPower(state.value?.actualKW ?? 0), 'kW'],
      [copy.supplyPeriod, copy.allDay],
      [copy.dispatchSetting, copy.fixedLoad],
      [copy.dailyEnergy, formatUnits(device.load.profile.reduce((total, [start, end, power]) => total + (end - start) * power / 60, 0)), 'kWh'],
    ]
  }
  if (device.kind === 'meter' || device.kind === 'grid') {
    return [
      [copy.supplyVoltage, formatPower(props.level.tariff.voltageKV), 'kV'],
      [copy.regularContract, formatPower(props.level.tariff.contractKW.regular), 'kW'],
      [copy.currentImport, formatPower(props.snapshot.gridKW), 'kW'],
    ]
  }
  return []
})
</script>

<template>
  <aside class="device-detail card" aria-labelledby="device-title">
    <div class="detail-heading">
      <span class="eyebrow">{{ copy.deviceDetails }}</span>
      <button type="button" class="close-button" :aria-label="copy.closeDetails" @click="$emit('close')">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </div>
    <p class="device-role">{{ device.role }}</p>
    <h2 id="device-title" tabindex="-1">{{ device.name }}</h2>
    <p class="device-description">{{ device.description }}</p>
    <LineControl
      v-if="device.kind === 'flexLoad' && state" :state="state" :title="copy.setRatio"
      :disabled="snapshot.phase === 'result'" @adjust="adjust"
    />
    <template v-if="device.kind === 'factory'">
      <LineControl
        v-for="line in level.lines" :key="line.id" :state="snapshot.devices[line.id]"
        :title="copy.linePrefix + line.id" :disabled="snapshot.phase === 'result'"
        @adjust="adjust"
      />
    </template>
    <slot name="objectives" />
    <dl v-if="facts.length" class="device-facts">
      <div v-for="[label, value, unit] in facts" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ value }} <span v-if="unit">{{ unit }}</span></dd>
      </div>
    </dl>
    <section v-if="device.kind === 'fixedLoad'" class="fixed-profile" :aria-label="copy.powerSchedule">
      <h3>{{ copy.powerSchedule }}</h3>
      <div v-for="[start, end, power] in device.load.profile" :key="start">
        <span>{{ formatGameTime(start * 60) }}–{{ formatGameTime(end * 60) }}</span>
        <strong>{{ power }} <span>kW</span></strong>
      </div>
    </section>
    <section v-if="currentEconomics || device.kind === 'factory'" class="fixed-profile" :aria-label="copy.dispatchImpact">
      <h3>{{ copy.impactEstimate }}</h3>
      <template v-if="currentEconomics">
        <div v-if="device.kind === 'flexLoad' && state">
          <span>{{ copy.productionPerHour }}</span><strong>{{ formatUnits(state.actualRatio * device.line.unitsPerHour) }} {{ copy.units }}</strong>
        </div>
        <div><span>{{ copy.contributionPerHour }}</span><strong>NT$ {{ formatMoney(currentEconomics.contribution) }}</strong></div>
        <div><span>{{ copy.energyCostPerHour }}</span><strong>NT$ {{ formatMoney(currentEconomics.energyCost) }}</strong></div>
        <div><span>{{ copy.netPerHour }}</span><strong>NT$ {{ formatMoney(currentEconomics.net) }}</strong></div>
        <div v-if="netDelta !== null"><span>{{ copy.changePerHour }}</span><strong>{{ netDelta >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(netDelta)) }}</strong></div>
      </template>
      <div><span>{{ copy.estimatedDemand }}</span><strong>{{ formatPower(snapshot.projectedDemandKW) }} <span>kW</span></strong></div>
      <div><span>{{ copy.overageAdjustment }}</span><strong>{{ upcomingOverage >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(upcomingOverage)) }}</strong></div>
      <p class="billing-note">{{ copy.estimateNote }}</p>
    </section>
    <template v-if="device.kind === 'meter'">
      <section class="fixed-profile" :aria-label="copy.meterReadings">
        <h3>{{ copy.meterReadings }}</h3>
        <div><span>{{ copy.cumulativeImport }}</span><strong>{{ formatUnits(snapshot.billing.totalKWh) }} <span>kWh</span></strong></div>
        <div v-if="snapshot.phase !== 'result'">
          <span>{{ copy.windowAverage }}</span>
          <strong v-if="snapshot.demand.currentAverageKW !== null">{{ formatPower(snapshot.demand.currentAverageKW) }} <span>kW</span></strong>
          <strong v-else>—</strong>
        </div>
        <div v-if="snapshot.phase !== 'result'">
          <span>{{ copy.estimatedDemand }}</span>
          <strong>{{ formatPower(snapshot.projectedDemandKW) }} <span>kW</span></strong>
        </div>
        <template v-for="period in demandPeriods" :key="period">
          <div v-if="period !== 'satSemi' || snapshot.demand.periodMaxKW.satSemi > 0">
            <span>{{ periodNames[period] }}{{ copy.peakDemand }}</span>
            <strong>{{ formatPower(snapshot.demand.periodMaxKW[period]) }} <span>kW</span></strong>
          </div>
        </template>
      </section>
      <section class="fixed-profile" :aria-label="copy.costEstimate">
        <h3 id="device-meter-cost" tabindex="-1">{{ copy.costHeading }}</h3>
        <div v-if="snapshot.tariff.effectiveRateNTDPerKWh !== null">
          <span>{{ copy.currentRate }}</span>
          <strong>{{ periodNames[snapshot.tariff.period ?? 'off'] }} · NT$ {{ formatRate(snapshot.tariff.effectiveRateNTDPerKWh) }} / kWh</strong>
        </div>
        <div><span>{{ copy.cumulativeEnergyCost }}</span><strong>{{ formatMoney(snapshot.billing.adjustedEnergyNTD) }}</strong></div>
        <div><span>{{ copy.allocatedBasicCost }}</span><strong>{{ formatMoney(snapshot.billing.basicDailyNTD) }}</strong></div>
        <div><span>{{ copy.allocatedOverageCost }}</span><strong>{{ formatMoney(snapshot.billing.overageDailyNTD) }}</strong></div>
      </section>
    </template>
  </aside>
</template>
