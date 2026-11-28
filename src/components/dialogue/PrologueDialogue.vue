<script setup lang="ts">
import type { PrologueStep } from '../../content/dialogues/prologue'
import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import DialogueCard from './DialogueCard.vue'
import LessonGraphic from './LessonGraphic.vue'

defineProps<{ step: PrologueStep; index: number; total: number; ready: boolean; level: LevelConfig; tariff: Tariff }>()
defineEmits<{ previous: []; next: []; skip: [] }>()
</script>

<template>
  <DialogueCard :title="step.title" title-id="prologue-title" :label="'序章 ' + (index + 1) + ' / ' + total">
      <div v-if="ready" :key="step.id" class="dialogue-lesson">
        <div class="dialogue-paragraphs">
          <p v-for="paragraph in step.dialogue.paragraphs" :key="paragraph">{{ paragraph }}</p>
        </div>
        <LessonGraphic v-if="step.visual" :visual="step.visual" :level="level" :tariff="tariff" />
        <aside class="dialogue-takeaway">
          <strong>{{ step.dialogue.takeaway[0] }}</strong><span>{{ step.dialogue.takeaway[1] }}</span>
        </aside>
      </div>
      <p v-else class="dialogue-transition" role="status">運鏡中…</p>
      <template #actions>
        <button type="button" class="text-button" @click="$emit('skip')">略過序章</button>
        <button v-if="index > 0" type="button" class="quiet-button" @click="$emit('previous')">上一步</button>
        <button type="button" class="primary-button" :disabled="!ready" @click="$emit('next')">
          {{ index + 1 === total ? '進入第一關' : '繼續' }} <span aria-hidden="true">→</span>
        </button>
      </template>
  </DialogueCard>
</template>
