<script setup lang="ts">
import { computed } from 'vue'
import { formatGameTime, formatUnits } from '../../app/format'
import type { GameEvent } from '../../game/events/eventSchedule'
import type { missionProgress } from '../../game/missions/levelResults'

const props = defineProps<{
  events: readonly GameEvent[]
  mission: ReturnType<typeof missionProgress>
}>()
const history = computed(() => [...props.events].reverse())
const latest = computed(() => history.value[0])
</script>

<template>
  <section v-if="history.length" class="event-feed card" aria-labelledby="event-title">
    <div class="event-feed-heading">
      <h2 id="event-title">事件紀錄</h2>
      <span>{{ history.length }} 則</span>
    </div>
    <ol class="event-log" :class="{ 'has-history': history.length > 3 }" tabindex="0" aria-label="已發生事件，新到舊">
      <li v-for="(event, index) in history" :key="event.id" :class="{ 'older-event': index >= 3 }">
        <time>{{ formatGameTime(event.minute * 60) }}</time>
        <span>
          {{ event.message }}
          <template v-if="index === 0 && event.id === 'closingWarn'">
            總量尚差 {{ formatUnits(mission.totalGap) }} 單位<span v-for="target in mission.targets" :key="target.id">，{{ target.id }} 尚可生產 {{ formatUnits(target.available) }} 單位</span>。
          </template>
        </span>
      </li>
    </ol>
    <p class="visually-hidden" role="status" aria-live="polite">{{ latest.message }}</p>
  </section>
</template>
