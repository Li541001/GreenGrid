<script setup lang="ts">
import { loadLevel01 } from '../content/levels/level01'
import type { LevelConfig } from '../content/levels/schema'
import SiteView from '../views/SiteView.vue'

let level: LevelConfig | undefined
try {
  level = loadLevel01()
} catch (error) {
  console.error('Invalid GreenGrid level configuration', error)
}

function reload() {
  window.location.reload()
}
</script>

<template>
  <SiteView v-if="level" :level="level" />
  <main v-else class="startup-error">
    <h1>無法讀取關卡</h1>
    <p>請檢查關卡設定，再重新載入。</p>
    <button class="quiet-button" type="button" @click="reload">重新載入</button>
  </main>
</template>
