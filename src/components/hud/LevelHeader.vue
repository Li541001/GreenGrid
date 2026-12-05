<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { formatGameTime } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'

defineProps<{ level: LevelConfig; simSec: number; prologue: boolean }>()
const brandMarkUrl = import.meta.env.BASE_URL + 'favicon.svg'
</script>

<template>
  <header class="level-header">
    <div class="brand">
      <img class="brand-mark" :src="brandMarkUrl" alt="" />
      <div><strong>GreenGrid</strong><span>{{ textCatalog.shared.gameTitle }}</span></div>
    </div>
    <div v-if="prologue" class="chapter">
      <span class="chapter-number">{{ textCatalog.header.prologue }}</span>
    </div>
    <div v-if="prologue" class="level-time prologue-time">
      <time :datetime="level.date" :title="level.timezone">{{ level.date.replaceAll('-', '/') }}</time>
      <strong class="clock" data-testid="game-clock">{{ formatGameTime(simSec, true) }}</strong>
    </div>
  </header>
</template>
