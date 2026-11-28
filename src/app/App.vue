<script setup lang="ts">
import textCatalog from '../content/text/zh-TW/common.json'
import { loadLevel01 } from '../content/levels/level01'
import type { LevelConfig } from '../content/levels/schema'
import SiteView from '../views/SiteView.vue'

const copy = textCatalog.app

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
    <h1>{{ copy.loadFailed }}</h1>
    <p>{{ copy.loadFailedHelp }}</p>
    <button class="quiet-button" type="button" @click="reload">{{ copy.reload }}</button>
  </main>
</template>
