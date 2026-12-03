<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { computed, ref, watch } from 'vue'
import { formatPower } from '../../app/format'
import { productionPercentStep, snapProductionPercent } from '../../game/controller/lineSetpoint'
import type { DeviceState } from '../../simulation/types'

const copy = textCatalog.lineControl

const props = defineProps<{ state: DeviceState; disabled: boolean; title: string }>()
const emit = defineEmits<{ adjust: [id: string, ratio: number] }>()
const percent = computed(() => snapProductionPercent(props.state.commandRatio * 100))
const draft = ref(String(percent.value))
const editing = ref(false)

watch(percent, (value) => {
  if (!editing.value) draft.value = String(value)
})

function setPercent(value: number) {
  if (Number.isFinite(value) && value >= 0 && value <= 100) {
    const rounded = snapProductionPercent(value)
    if (rounded !== percent.value) emit('adjust', props.state.id, rounded / 100)
  }
}

function onSlider(event: Event) {
  const value = (event.currentTarget as HTMLInputElement).valueAsNumber
  setPercent(value)
}

function commit(event: FocusEvent) {
  const input = event.currentTarget as HTMLInputElement
  const value = input.valueAsNumber
  const accepted = editing.value && Number.isFinite(value) && value >= 0 && value <= 100
  if (accepted) setPercent(value)
  editing.value = false
  draft.value = String(accepted ? snapProductionPercent(value) : percent.value)
  input.value = draft.value
}

function endEdit(event: KeyboardEvent, cancel = false) {
  if (event.isComposing) return
  if (cancel) editing.value = false
  const input = event.currentTarget as HTMLInputElement
  input.blur()
}
</script>

<template>
  <div class="line-control">
    <div class="line-control-heading">
      <strong>{{ title }}</strong>
      <span :data-testid="'power-' + state.id">{{ formatPower(state.actualKW) }} kW</span>
    </div>
    <div class="line-control-fields">
      <input
        type="range" min="0" max="100" :step="productionPercentStep" :value="percent"
        :disabled="disabled" :aria-label="copy.linePrefix + state.id + copy.sliderSuffix"
        @input="onSlider"
      />
      <button class="line-step-button" type="button" :disabled="disabled || percent === 0"
        :aria-label="title + ' ' + copy.stepDown" @click="setPercent(percent - productionPercentStep)">−</button>
      <label class="percent-field">
        <input
          :value="draft" type="number" inputmode="decimal" min="0" max="100" :step="productionPercentStep"
          :disabled="disabled" :aria-label="copy.linePrefix + state.id + copy.percentSuffix"
          @input="draft = ($event.currentTarget as HTMLInputElement).value" @focus="editing = true" @blur="commit"
          @keydown.enter.prevent="endEdit" @keydown.esc.stop.prevent="endEdit($event, true)"
        />
        <span>%</span>
      </label>
      <button class="line-step-button" type="button" :disabled="disabled || percent === 100"
        :aria-label="title + ' ' + copy.stepUp" @click="setPercent(percent + productionPercentStep)">+</button>
    </div>
    <small v-if="state.status === 'off' && !disabled">{{ copy.inactive }}</small>
  </div>
</template>
