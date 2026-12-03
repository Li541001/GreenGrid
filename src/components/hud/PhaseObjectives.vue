<script setup lang="ts">
import copy from '../../content/text/zh-TW/level-01.json'
import { formatCopy, formatGameTime, formatPower, formatUnits } from '../../app/format'
import type { DispatchObjectives } from '../../game/missions/dispatchObjectives'

defineProps<{ objectives: DispatchObjectives }>()
const text = copy.dispatchObjectives

function progress({ actual, target }: { actual: number; target: number }) {
  return formatUnits(actual) + ' / ' + formatUnits(target) + ' ' + text.units
}
</script>

<template>
  <section class="phase-objectives" :aria-label="text.stages[objectives.stage]">
    <header>
      <h3>{{ text.stages[objectives.stage] }}</h3>
      <span>{{ formatGameTime(objectives.from) }}–{{ formatGameTime(objectives.until) }}</span>
    </header>
    <dl>
      <div v-if="'totalProgress' in objectives">
        <dt>{{ objectives.stage === 'opening' ? text.openingProduction : text.totalProduction }}</dt>
        <dd>{{ progress(objectives.totalProgress) }}</dd>
      </div>
      <div v-if="'semiProgress' in objectives">
        <dt>{{ text.stageC }}</dt><dd>{{ progress(objectives.semiProgress) }}</dd>
      </div>
      <div v-if="'prePeakProgress' in objectives">
        <dt>{{ text.prePeakC }}</dt><dd>{{ progress(objectives.prePeakProgress) }}</dd>
      </div>
      <div v-if="objectives.stage === 'peakStart' || objectives.stage === 'closing'">
        <dt>{{ text.dailyC }}</dt><dd>{{ progress(objectives.orderProgress) }}</dd>
      </div>
      <div v-if="'peakOrder' in objectives">
        <dt>{{ text.peakC }}</dt><dd>{{ formatUnits(objectives.peakOrder) }} / {{ formatUnits(objectives.maxPeakOrder) }} {{ text.units }}</dd>
      </div>
      <template v-if="'demandTargetKW' in objectives">
        <div>
          <dt>{{ text.demandTarget }}</dt><dd>≤ {{ formatPower(objectives.demandTargetKW) }} kW</dd>
        </div>
        <div>
          <dt>{{ text.overageCount }}</dt>
          <dd :class="{ 'over-contract': objectives.overageCount > objectives.allowedOverages }">
            {{ formatCopy(text.countAgainstGoal, { count: objectives.overageCount, goal: objectives.allowedOverages }) }}
          </dd>
        </div>
      </template>
    </dl>
    <footer v-if="objectives.stage !== 'closing'" class="objective-action">
      <span>{{ text.reduction }} <small>{{ formatCopy(text.remainingTime, {
        time: formatGameTime(objectives.demandAction.remainingSeconds, true).slice(3),
      }) }}</small></span>
      <strong v-if="objectives.demandAction.canMeetContract">{{ formatPower(objectives.demandAction.cutKW) }} kW</strong>
      <strong v-else class="over-contract">{{ text.exceeded }}</strong>
    </footer>
  </section>
</template>
