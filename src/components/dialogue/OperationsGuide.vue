<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { computed } from 'vue'
import levelText from '../../content/text/zh-TW/level-01.json'
import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import { DevStepJump } from './developmentTools'
import DialogueCard from './DialogueCard.vue'
import LessonGraphic from './LessonGraphic.vue'

const copy = textCatalog.tutorial

const lessons = levelText.tutorial
type GuideStep = keyof typeof lessons
const steps = Object.keys(lessons) as GuideStep[]

const props = defineProps<{ step: GuideStep; adjusted: boolean; level: LevelConfig; tariff: Tariff }>()
const emit = defineEmits<{ previous: []; next: []; select: []; skip: []; jump: [step: GuideStep] }>()
const lesson = computed(() => lessons[props.step])
const stepNumber = computed(() => steps.indexOf(props.step) + 1)

function jump(page: number) {
  const step = steps[page - 1]
  if (step) emit('jump', step)
}
</script>

<template>
  <DialogueCard class="operations-guide" :title="lesson.title" title-id="operations-guide-title"
    :label="copy.progressPrefix + stepNumber + ' / ' + steps.length">
    <div class="dialogue-lesson">
      <div class="dialogue-paragraphs"><p>{{ lesson.text }}</p></div>
      <LessonGraphic v-if="step === 'demand' || step === 'tariff'"
        :visual="step === 'demand' ? 'demand-response' : 'load-shift'" :level="level" :tariff="tariff" />
      <p v-if="step === 'adjust' && adjusted" class="dialogue-takeaway" role="status">{{ copy.adjustmentDone }}</p>
    </div>
    <template #actions>
      <DevStepJump v-if="DevStepJump" :current="stepNumber" :total="steps.length" @jump="jump" />
      <button type="button" class="text-button" @click="$emit('skip')">{{ copy.skipTutorial }}</button>
      <button v-if="stepNumber > 1" type="button" class="quiet-button" @click="$emit('previous')">{{ textCatalog.prologue.previous }}</button>
      <button v-if="step === 'select'" type="button" class="primary-button" @click="$emit('select')">{{ copy.openLineC }}</button>
      <button v-else-if="step !== 'start'" type="button" class="primary-button"
        :disabled="step === 'adjust' && !adjusted" @click="$emit('next')">{{ textCatalog.shared.next }} <span aria-hidden="true">→</span></button>
    </template>
  </DialogueCard>
</template>
