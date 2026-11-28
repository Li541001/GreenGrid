<script setup lang="ts">
import { ref } from 'vue'
import { formatMoney, formatUnits } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Progress } from '../../game/save/progress'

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
          <h1 id="menu-title">微電網指揮官</h1>
        </div>
      </div>
      <nav class="menu-tabs" aria-label="主選單">
        <button type="button" :aria-pressed="tab === 'home'" @click="tab = 'home'">首頁</button>
        <button type="button" :aria-pressed="tab === 'levels'" @click="tab = 'levels'">關卡選擇</button>
        <button type="button" :aria-pressed="tab === 'settings'" @click="tab = 'settings'">設定</button>
      </nav>
      <div v-if="tab === 'home'" class="menu-body">
        <p class="menu-location">{{ level.location }} · 食品加工廠</p>
        <p class="menu-description">掌握電價與訂單，在一天內達成工廠的生產目標，並提高營運收益。</p>
        <button class="primary-button menu-start" type="button" @click="$emit('begin')">
          {{ progress.introSeen ? '進入第一關' : '開始遊戲' }} <span aria-hidden="true">→</span>
        </button>
        <button v-if="progress.introSeen" class="quiet-button" type="button" @click="$emit('prologue')">重看序章</button>
      </div>
      <div v-else-if="tab === 'levels'" class="menu-body">
        <button class="level-choice" type="button" @click="$emit('begin')">
          <span>第一關</span><strong>{{ level.title }}</strong>
          <small v-if="progress.best">最佳 {{ formatUnits(progress.best.score) }} 分 · NT$ {{ formatMoney(progress.best.profit) }}</small>
          <small v-else>可遊玩</small>
        </button>
        <div class="level-choice future-level">
          <span>第二關</span><strong>再生能源與自發自用</strong>
          <small>{{ progress.unlocked ? '開發中' : '未開放' }}</small>
        </div>
      </div>
      <div v-else class="menu-body menu-settings">
        <label>
          <span>音量 <output>{{ Math.round(progress.settings.volume * 100) }}%</output></span>
          <input type="range" min="0" max="1" step=".05" :value="progress.settings.volume" aria-label="音量"
            @change="$emit('settings', { volume: ($event.target as HTMLInputElement).valueAsNumber })" />
        </label>
        <label class="motion-setting">
          <input type="checkbox" :checked="progress.settings.reducedMotion" @change="$emit('settings', { reducedMotion: ($event.target as HTMLInputElement).checked })" />
          減少動態與運鏡
        </label>
      </div>
      <p v-if="recovery" class="save-recovery" role="status">
        本機存檔無法沿用。
        <button type="button" class="text-button" @click="$emit('clearSave')">重建存檔</button>
      </p>
    </section>
  </div>
</template>
