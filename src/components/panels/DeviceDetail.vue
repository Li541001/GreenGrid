<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatGameTime, formatMoney, formatPower, formatUnits, periodNames } from '../../app/format'
import type { SiteDevice } from '../../content/devices/site'
import type { LevelConfig } from '../../content/levels/schema'
import type { GameSnapshot } from '../../game/controller/gameController'
import { lineEconomics, projectedOverage } from '../../game/missions/levelResults'
import type { Tariff } from '../../simulation/economics'
import LineControl from './LineControl.vue'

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
      ['額定功率', formatPower(line.ratedKW), 'kW'],
      ['生產時段', formatGameTime(line.startMinute * 60) + '–' + formatGameTime(line.endMinute * 60)],
      ['滿載產能', formatUnits(line.unitsPerHour), '單位／小時'],
      ['累計產量', formatUnits(props.snapshot.production.produced[line.id] ?? 0), '單位'],
      ...(line.mode === 'backlog' ? [
        ['訂單總量', formatUnits(line.orderUnits), '單位'],
        ['待完成', formatUnits(props.snapshot.production.remainingOrder[line.id] ?? 0), '單位'],
      ] : []),
    ]
  }
  if (device.kind === 'fixedLoad') {
    return [
      ['額定功率', formatPower(device.load.ratedKW), 'kW'],
      ['瞬時負載', formatPower(state.value?.actualKW ?? 0), 'kW'],
      ['供電時段', '全天'],
      ['調度設定', '固定，不可調'],
      ['全天預估用電', formatUnits(device.load.profile.reduce((total, [start, end, power]) => total + (end - start) * power / 60, 0)), 'kWh'],
    ]
  }
  if (device.kind === 'meter' || device.kind === 'grid') {
    return [
      ['供電電壓', formatPower(props.level.tariff.voltageKV), 'kV'],
      ['經常契約', formatPower(props.level.tariff.contractKW.regular), 'kW'],
      ['瞬時購電', formatPower(props.snapshot.gridKW), 'kW'],
    ]
  }
  return []
})
</script>

<template>
  <aside class="device-detail card" aria-labelledby="device-title">
    <div class="detail-heading">
      <span class="eyebrow">設備詳情</span>
      <button type="button" class="close-button" aria-label="關閉設備詳情" @click="$emit('close')">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </div>
    <p class="device-role">{{ device.role }}</p>
    <h2 id="device-title">{{ device.name }}</h2>
    <p class="device-description">{{ device.description }}</p>
    <LineControl
      v-if="device.kind === 'flexLoad' && state" :state="state" title="設定運轉比例"
      :disabled="snapshot.phase === 'result'" @adjust="adjust"
    />
    <template v-if="device.kind === 'factory'">
      <LineControl
        v-for="line in level.lines" :key="line.id" :state="snapshot.devices[line.id]"
        :title="'產線 ' + line.id" :disabled="snapshot.phase === 'result'"
        @adjust="adjust"
      />
    </template>
    <dl v-if="facts.length" class="device-facts">
      <div v-for="[label, value, unit] in facts" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ value }} <span v-if="unit">{{ unit }}</span></dd>
      </div>
    </dl>
    <section v-if="device.kind === 'fixedLoad'" class="fixed-profile" aria-label="用電班表">
      <h3>用電班表</h3>
      <div v-for="[start, end, power] in device.load.profile" :key="start">
        <span>{{ formatGameTime(start * 60) }}–{{ formatGameTime(end * 60) }}</span>
        <strong>{{ power }} <span>kW</span></strong>
      </div>
    </section>
    <section v-if="currentEconomics || device.kind === 'factory'" class="fixed-profile" aria-label="調度影響">
      <h3>調度影響估算</h3>
      <template v-if="currentEconomics">
        <div><span>生產貢獻／小時</span><strong>NT$ {{ formatMoney(currentEconomics.contribution) }}</strong></div>
        <div><span>流動電費／小時</span><strong>NT$ {{ formatMoney(currentEconomics.energyCost) }}</strong></div>
        <div><span>淨營運貢獻／小時</span><strong>NT$ {{ formatMoney(currentEconomics.net) }}</strong></div>
        <div v-if="netDelta !== null"><span>本次調整差額／小時</span><strong>{{ netDelta >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(netDelta)) }}</strong></div>
      </template>
      <div><span>本窗預估 15 分鐘需量</span><strong>{{ formatPower(snapshot.projectedDemandKW) }} <span>kW</span></strong></div>
      <div><span>若結窗，超約日均費變動</span><strong>{{ upcomingOverage >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(upcomingOverage)) }}</strong></div>
      <p class="billing-note">以目前負載維持至本窗結束估算。每小時貢獻依當前電價與訂單單價計算。</p>
    </section>
    <template v-if="device.kind === 'meter'">
      <section class="fixed-profile" aria-label="電量及需量">
        <h3>電量及需量</h3>
        <div><span>累計購電</span><strong>{{ formatUnits(snapshot.billing.totalKWh) }} <span>kWh</span></strong></div>
        <div v-if="snapshot.phase !== 'result'">
          <span>本窗累積平均</span>
          <strong v-if="snapshot.demand.currentAverageKW !== null">{{ formatPower(snapshot.demand.currentAverageKW) }} <span>kW</span></strong>
          <strong v-else>—</strong>
        </div>
        <div v-if="snapshot.phase !== 'result'">
          <span>本窗預估 15 分鐘需量</span>
          <strong>{{ formatPower(snapshot.projectedDemandKW) }} <span>kW</span></strong>
        </div>
        <template v-for="period in demandPeriods" :key="period">
          <div v-if="period !== 'satSemi' || snapshot.demand.periodMaxKW.satSemi > 0">
            <span>{{ periodNames[period] }}最高 15 分鐘需量</span>
            <strong>{{ formatPower(snapshot.demand.periodMaxKW[period]) }} <span>kW</span></strong>
          </div>
        </template>
      </section>
      <section class="fixed-profile" aria-label="電費估算">
        <h3>電費估算 · NT$</h3>
        <div><span>累計流動電費</span><strong>{{ formatMoney(snapshot.billing.adjustedEnergyNTD) }}</strong></div>
        <div><span>基本電費（日均分攤）</span><strong>{{ formatMoney(snapshot.billing.basicDailyNTD) }}</strong></div>
        <div><span>超約費（日均分攤）</span><strong>{{ formatMoney(snapshot.billing.overageDailyNTD) }}</strong></div>
      </section>
    </template>
  </aside>
</template>
