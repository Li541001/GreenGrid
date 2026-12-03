import { defineAsyncComponent } from 'vue'

export const DevStepJump = import.meta.env.DEV
  ? defineAsyncComponent(() => import('./DevStepJump.vue'))
  : undefined
