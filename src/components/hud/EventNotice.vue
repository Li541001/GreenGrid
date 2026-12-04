<script setup lang="ts">
import { computed } from 'vue'
import { formatCopy, formatGameTime, formatRate } from '../../app/format'
import textCatalog from '../../content/text/zh-TW/level-01.json'
import type { ChallengeId } from '../../game/missions/eventChallenges'

const props = defineProps<{ id: ChallengeId; minute: number; paused: boolean; rate: number | null }>()
const copy = textCatalog.eventChallenges
const alert = computed(() => copy.alerts[props.id])
const detail = computed(() => props.rate === null ? alert.value.detail
  : formatCopy(alert.value.detail, { rate: formatRate(props.rate) }))

const lightning = 'm13.5 2-9 12h6L10 22l9.5-12h-6l.5-8z'
const iconPaths: Record<ChallengeId, string> = {
  opening: 'M3 21V8l6 4V8l6 4V3h4l2 18H3Zm4-4h2m3 0h2m3 0h1',
  semiStart: lightning,
  coldUp: 'M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M3.8 10.5l4.1-1.1L6.8 5.3m10.4 13.4-1.1-4.1 4.1-1.1M3.8 13.5l4.1 1.1-1.1 4.1M17.2 5.3l-1.1 4.1 4.1 1.1',
  peakStart: lightning,
  closing: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
}
</script>

<template>
  <aside class="shift-notice event-notice" :class="'shift-' + id">
    <svg class="event-notice-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path :d="iconPaths[id]" />
    </svg>
    <div class="event-notice-content">
      <div class="event-notice-meta">
        <b>{{ alert.tag }}</b>
        <time>{{ formatGameTime(minute * 60) }}</time>
        <span v-if="paused" class="event-pause-tag">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2h3v8H2zm5 0h3v8H7z" /></svg>{{ copy.paused }}
        </span>
      </div>
      <div role="status">
        <strong>{{ alert.title }}</strong>
        <span>{{ detail }}</span>
      </div>
    </div>
  </aside>
</template>
