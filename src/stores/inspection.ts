import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useInspectionStore = defineStore('inspection', () => {
  const selectedId = ref<string | null>(null)

  function select(id: string | null) {
    selectedId.value = id
  }

  return { selectedId, select }
})
