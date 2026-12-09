<script setup lang="ts">
import common from '../../content/text/zh-TW/common.json'
import levelCopy from '../../content/text/zh-TW/level-01.json'
import { computed } from 'vue'
import { formatPower, formatRate, periodNames } from '../../app/format'
import type { GameSnapshot } from '../../game/controller/gameController'

const props = defineProps<{
  kind: 'grid' | 'meter'; snapshot: GameSnapshot; contractKw: number; tariffSignal?: boolean
}>()
const highImport = computed(() => props.snapshot.gridKW > props.contractKw)
</script>

<template>
  <span v-if="kind === 'grid'" class="device-readout" :class="{ 'import-high': highImport }">
    <span class="device-readout-caption">{{ common.header.importAndContract }}</span>
    <strong data-testid="grid-power" :title="highImport ? common.header.overContract : undefined">
      <span :class="{ 'over-contract': highImport }">{{ formatPower(snapshot.gridKW) }}</span>
      / {{ formatPower(contractKw) }} <small>kW</small>
    </strong>
    <span class="capacity-track" aria-hidden="true">
      <span :style="{ width: Math.min(100, snapshot.gridKW / contractKw * 100) + '%' }"></span>
    </span>
  </span>
  <span v-else class="device-readout">
    <span class="tariff-chip" :class="{ 'tariff-event-signal': tariffSignal }">
      <span v-if="snapshot.tariff.period" :class="'period-' + snapshot.tariff.period">{{ periodNames[snapshot.tariff.period] }}</span>
      <strong v-if="snapshot.tariff.effectiveRateNTDPerKWh !== null" data-testid="meter-energy-rate" :title="levelCopy.scene.tariffHint">
        {{ formatRate(snapshot.tariff.effectiveRateNTDPerKWh) }} <small>元/kWh</small>
      </strong>
    </span>
  </span>
</template>
