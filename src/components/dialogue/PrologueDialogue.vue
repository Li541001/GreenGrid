<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import type { PrologueStep } from '../../content/dialogues/prologue'
import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import { DevStepJump } from './developmentTools'
import DialogueCard from './DialogueCard.vue'
import LessonGraphic from './LessonGraphic.vue'

const copy = textCatalog.prologue

defineProps<{ step: PrologueStep; index: number; total: number; ready: boolean; level: LevelConfig; tariff: Tariff }>()
defineEmits<{ previous: []; next: []; skip: []; jump: [page: number] }>()
</script>

<template>
  <DialogueCard :title="step.title" title-id="prologue-title" :label="copy.progressPrefix + (index + 1) + ' / ' + total">
      <div v-if="ready" :key="step.id" class="dialogue-lesson">
        <div class="dialogue-paragraphs">
          <p v-for="paragraph in step.dialogue.paragraphs" :key="paragraph">{{ paragraph }}</p>
        </div>
        <LessonGraphic v-if="step.visual" :visual="step.visual" :level="level" :tariff="tariff" />
        <aside v-if="step.dialogue.takeaway.length" class="dialogue-takeaway" :class="{ 'is-stacked': step.id === 'S13' }">
          <strong>{{ step.dialogue.takeaway[0] }}</strong><span>{{ step.dialogue.takeaway[1] }}</span>
        </aside>
      </div>
      <p v-else class="dialogue-transition" role="status">{{ copy.movingCamera }}</p>
      <template #actions>
        <DevStepJump v-if="DevStepJump" :current="index + 1" :total="total" @jump="$emit('jump', $event)" />
        <button type="button" class="text-button" @click="$emit('skip')">{{ copy.skipPrologue }}</button>
        <button v-if="index > 0" type="button" class="quiet-button" @click="$emit('previous')">{{ copy.previous }}</button>
        <button type="button" class="primary-button" :disabled="!ready" @click="$emit('next')">
          {{ index + 1 === total ? textCatalog.shared.enterFirstLevel : textCatalog.shared.next }} <span aria-hidden="true">→</span>
        </button>
      </template>
  </DialogueCard>
</template>
