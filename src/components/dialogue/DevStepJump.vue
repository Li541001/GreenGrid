<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ current: number; total: number }>()
const emit = defineEmits<{ jump: [page: number] }>()
const page = ref<number | string>(props.current)

watch(() => props.current, (current) => { page.value = current })

function submit() {
  if (typeof page.value === 'number' && Number.isInteger(page.value) &&
    page.value >= 1 && page.value <= props.total) emit('jump', page.value)
}
</script>

<template>
  <form class="dev-step-jump" @submit.prevent="submit">
    <label>
      <span>開發用跳頁</span>
      <input v-model.number="page" type="number" min="1" :max="total" step="1" required inputmode="numeric" />
      <small>/ {{ total }}</small>
    </label>
    <button type="submit" class="quiet-button">跳轉</button>
  </form>
</template>

<style scoped>
:global(.dialogue-actions:has(.dev-step-jump)) { flex-wrap: wrap; }
.dev-step-jump {
  flex: 1 0 100%; display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 6px; padding: 5px 8px;
  border: 1px dashed #85988a; border-radius: 6px; color: #405e50; background: #eff4e9; font-size: 12px;
}
.dev-step-jump label { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dev-step-jump input {
  width: 4.6em; min-height: 30px; padding-inline: 5px; border: 1px solid #a1b1a6; border-radius: 4px;
  color: inherit; background: #fff; font: inherit;
}
.dev-step-jump button { min-height: 30px; padding: 3px 8px; }
</style>
