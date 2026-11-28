<script setup lang="ts">
import { computed } from 'vue'
import type { LevelConfig } from '../../content/levels/schema'
import type { Tariff } from '../../simulation/economics'
import DialogueCard from './DialogueCard.vue'
import LessonGraphic from './LessonGraphic.vue'

const lessons = {
  tasks: { title: '先確認今日任務', text: '營運時鐘目前暫停。先看左上角的任務欄，記住最低總產量和產線 C 的訂單門檻。達標後，淨收益越高，分數也越高。' },
  select: { title: '找出可以調度的產線', text: '點選場景中亮起的產線 C，查看功率設定。' },
  adjust: { title: '試著調整產線 C', text: '拖動滑桿，或點百分比欄、輸入一個與目前不同的數值，再按 Enter。練習結束後會恢復原本的設定。' },
  demand: { title: '需量反應｜降低用電尖峰', text: '預測購電會超過契約容量時，可暫時降低可調產線的功率。電表以每 15 分鐘的平均功率記錄需量，及早降載可以壓低該時窗的平均值。' },
  tariff: { title: '時間電價套利｜把訂單移到低價時段', text: '產線 C 的訂單可以提前排在更便宜的時段。比較同樣一小時的用電成本，再決定尖峰要留多少功率給它。也要確認當日工時內能完成訂單。' },
  start: { title: '輪到你指揮了', text: '按亮起的「開始營運」啟動時鐘。工廠第一次在 08:00 開工時，遊戲會暫停，讓你有時間安排產線。' },
}
type GuideStep = keyof typeof lessons

const props = defineProps<{ step: GuideStep; returning: boolean; adjusted: boolean; level: LevelConfig; tariff: Tariff }>()
defineEmits<{ next: []; select: []; skip: [] }>()
const lesson = computed(() => lessons[props.step])
const text = computed(() => props.returning && props.step === 'start'
  ? '按亮起的「開始營運」啟動時鐘。營運中也可以按「暫停」再調整產線。'
  : lesson.value.text)
const stepNumber = computed(() => Object.keys(lessons).indexOf(props.step) + 1)
</script>

<template>
  <DialogueCard class="operations-guide" :title="lesson.title" title-id="operations-guide-title"
    :label="returning ? '營運提示' : '操作教學 ' + stepNumber + ' / ' + Object.keys(lessons).length">
    <div class="dialogue-lesson">
      <div class="dialogue-paragraphs"><p>{{ text }}</p></div>
      <LessonGraphic v-if="step === 'demand' || step === 'tariff'"
        :visual="step === 'demand' ? 'demand' : 'load-shift'" :level="level" :tariff="tariff" />
      <p v-if="step === 'adjust' && adjusted" class="dialogue-takeaway" role="status">已完成調整。</p>
    </div>
    <template #actions>
      <button v-if="!returning" type="button" class="text-button" @click="$emit('skip')">略過操作教學</button>
      <button v-if="step === 'select'" type="button" class="primary-button" @click="$emit('select')">開啟產線 C</button>
      <button v-else-if="step !== 'start'" type="button" class="primary-button"
        :disabled="step === 'adjust' && !adjusted" @click="$emit('next')">繼續 <span aria-hidden="true">→</span></button>
    </template>
  </DialogueCard>
</template>
