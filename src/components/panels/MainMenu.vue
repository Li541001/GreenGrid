<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import levelText from '../../content/text/zh-TW/level-01.json'
import { ref } from 'vue'
import { formatMoney, formatUnits } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Progress } from '../../game/save/progress'

const copy = textCatalog.menu

defineProps<{ level: LevelConfig; progress: Progress; recovery: boolean }>()
defineEmits<{
  begin: []
  prologue: []
  clearSave: []
  settings: [patch: Partial<Progress['settings']>]
}>()

const tab = ref<'home' | 'levels' | 'settings'>('home')
const brandMarkUrl = import.meta.env.BASE_URL + 'favicon.svg'
</script>

<template>
  <div class="menu-shade">
    <section class="main-menu card" aria-labelledby="menu-title">
      <div class="menu-heading">
        <img class="menu-icon" :src="brandMarkUrl" alt="" />
        <div>
          <p class="eyebrow">GREENGRID</p>
          <h1 id="menu-title">{{ textCatalog.shared.gameTitle }}</h1>
        </div>
      </div>
      <nav class="menu-tabs" :aria-label="copy.navigation">
        <button type="button" :aria-pressed="tab === 'home'" @click="tab = 'home'">{{ copy.home }}</button>
        <button type="button" :aria-pressed="tab === 'levels'" @click="tab = 'levels'">{{ copy.levelSelection }}</button>
        <button type="button" :aria-pressed="tab === 'settings'" @click="tab = 'settings'">{{ copy.settings }}</button>
      </nav>
      <div v-if="tab === 'home'" class="menu-body">
        <p class="menu-location">{{ level.location }} {{ levelText.menu.factoryLabel }}</p>
        <p class="menu-description">{{ levelText.menu.introduction }}</p>
        <button class="primary-button menu-start" type="button" @click="$emit('begin')">
          {{ progress.introSeen ? textCatalog.shared.enterFirstLevel : copy.startGame }} <span aria-hidden="true">→</span>
        </button>
        <button v-if="progress.introSeen" class="quiet-button" type="button" @click="$emit('prologue')">{{ copy.replayPrologue }}</button>
      </div>
      <div v-else-if="tab === 'levels'" class="menu-body">
        <button class="level-choice" type="button" @click="$emit('begin')">
          <span>{{ textCatalog.shared.firstLevel }}</span><strong>{{ level.title }}</strong>
          <small v-if="progress.best">{{ copy.bestScore }} {{ formatUnits(progress.best.score) }} {{ copy.pointsAndCurrency }} {{ formatMoney(progress.best.profit) }}</small>
          <small v-else>{{ copy.playable }}</small>
        </button>
        <div class="level-choice future-level">
          <span>{{ copy.secondLevel }}</span><strong>{{ copy.nextLevelTitle }}</strong>
          <small>{{ progress.unlocked ? copy.inDevelopment : copy.locked }}</small>
        </div>
      </div>
      <div v-else class="menu-body menu-settings">
        <label>
          <span>{{ copy.volume }} <output>{{ Math.round(progress.settings.volume * 100) }}%</output></span>
          <input type="range" min="0" max="1" step=".05" :value="progress.settings.volume" :aria-label="copy.volume"
            @change="$emit('settings', { volume: ($event.target as HTMLInputElement).valueAsNumber })" />
        </label>
        <label class="motion-setting">
          <input type="checkbox" :checked="progress.settings.reducedMotion" @change="$emit('settings', { reducedMotion: ($event.target as HTMLInputElement).checked })" />
          {{ copy.reducedMotion }}
        </label>
      </div>
      <p v-if="recovery" class="save-recovery" role="status">
        {{ copy.saveRecovery }}
        <button type="button" class="text-button" @click="$emit('clearSave')">{{ copy.resetSave }}</button>
      </p>
    </section>
  </div>
</template>
