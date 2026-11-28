<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/level-01.json'
import { computed } from 'vue'
import { formatGameTime, formatUnits } from '../../app/format'
import type { GameEvent } from '../../game/events/eventSchedule'
import type { missionProgress } from '../../game/missions/levelResults'

const copy = textCatalog.eventFeed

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
      <h2 id="event-title">{{ copy.title }}</h2>
      <span>{{ history.length }} {{ copy.count }}</span>
    </div>
    <ol class="event-log" :class="{ 'has-history': history.length > 3 }" tabindex="0" :aria-label="copy.historyLabel">
      <li v-for="(event, index) in history" :key="event.id" :class="{ 'older-event': index >= 3 }">
        <time>{{ formatGameTime(event.minute * 60) }}</time>
        <span>
          {{ event.message }}
          <template v-if="index === 0 && event.id === 'closingWarn'">
            {{ copy.totalGap }} {{ formatUnits(mission.totalGap) }} {{ copy.units }}<span v-for="target in mission.targets" :key="target.id">，{{ target.id }} {{ copy.available }} {{ formatUnits(target.available) }} {{ copy.units }}</span>。
          </template>
        </span>
      </li>
    </ol>
    <p class="visually-hidden" role="status" aria-live="polite">{{ latest.message }}</p>
  </section>
</template>
