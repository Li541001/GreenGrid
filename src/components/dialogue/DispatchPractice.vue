<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import copy from '../../content/text/zh-TW/dispatch-practice.json'
import { formatGameTime } from '../../app/format'
import { checkPractice, practiceDeadline, practiceEnd, practiceEvents, practiceLoads, practiceSlots, practiceStart } from '../../game/missions/dispatchPractice'
import type { PracticeEvent, PracticeSchedule } from '../../game/missions/dispatchPractice'

const props = defineProps<{ capacity: number }>()
const emit = defineEmits<{ previous: []; next: [] }>()
const dialog = ref<HTMLDialogElement>()
const plot = ref<HTMLElement>()
const schedule = ref<PracticeSchedule>({})
const selected = ref<PracticeEvent['id']>('A')
const drag = ref<{ id: PracticeEvent['id']; pointer: number; offset: number; hour?: number }>()
const duration = practiceEnd - practiceStart
const scale = Math.max(props.capacity + 20,
  Math.ceil((Math.max(...practiceLoads) + practiceEvents.reduce((sum, event) => sum + event.power, 0)) / 20) * 20)
const ticks = Array.from({ length: duration / 2 + 1 }, (_, index) => practiceStart + index * 2)
const x = (hour: number) => (hour - practiceStart) * 100 / duration
const y = (power: number) => power * 100 / scale
const time = (hour: number) => formatGameTime(hour * 3600)
const slotLabel = (id: PracticeEvent['id'], hours: number) => {
  const start = schedule.value[id]
  return start === undefined ? copy.unset : time(start) + '–' + time(start + hours)
}
const visibleSchedule = computed(() => {
  const pointer = drag.value
  return pointer?.hour === undefined ? schedule.value : { ...schedule.value, [pointer.id]: pointer.hour }
})
const slots = computed(() => practiceSlots(visibleSchedule.value))
const status = computed(() => checkPractice(schedule.value, props.capacity))
const preview = computed(() => checkPractice(visibleSchedule.value, props.capacity))
const periods = Array.from({ length: duration }, (_, index) => practiceStart + index)
const selectedTask = computed(() => practiceEvents.find(({ id }) => id === selected.value) ?? practiceEvents[0])
const placedSlots = computed(() => practiceSlots(schedule.value))
const blockSegments = computed(() => practiceEvents.flatMap(({ id, hours }) => {
  const segments: { id: typeof id; left: number; right: number; bottom: number; power: number; eventStart: number; hours: number }[] = []
  for (const { hour, blocks } of placedSlots.value) {
    const block = blocks.find((entry) => entry.id === id)
    if (!block) continue
    const last = segments.at(-1)
    if (last?.right === hour && last.bottom === block.bottom) last.right++
    else segments.push({ id, left: hour, right: hour + 1, bottom: block.bottom, power: block.power, eventStart: block.start, hours })
  }
  return segments
}))
const curve = (key: 'base' | 'total') => slots.value.map((slot, index) =>
  (index === 0 ? 'M0 ' : 'V') + (100 - y(slot[key])) + 'H' + x(slot.hour + 1),
).join(' ')

onMounted(() => dialog.value?.showModal())

function hourAt(clientX: number) {
  const rect = plot.value?.getBoundingClientRect()
  if (!rect?.width) return practiceStart
  return practiceStart + Math.floor((clientX - rect.left) / rect.width * duration)
}

function place(id: PracticeEvent['id'], hour: number) {
  const event = practiceEvents.find((entry) => entry.id === id)
  if (!event || !Number.isInteger(hour)) return
  const start = Math.max(practiceStart, Math.min(practiceEnd - event.hours, hour))
  schedule.value = { ...schedule.value, [id]: start }
}

function onPlotClick(event: MouseEvent) {
  place(selected.value, hourAt(event.clientX))
}

function chooseTime(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value !== '') place(selected.value, Number(value))
}

function startDrag(event: PointerEvent, id: PracticeEvent['id'], eventStart?: number) {
  if (event.button !== 0 || drag.value) return
  selected.value = id
  const offset = eventStart === undefined ? 0 : Math.max(0, hourAt(event.clientX) - eventStart)
  drag.value = { id, pointer: event.pointerId, offset }
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
}

function moveDrag(event: PointerEvent) {
  const active = drag.value
  if (!active || event.pointerId !== active.pointer) return
  const rect = plot.value?.getBoundingClientRect()
  if (!rect || event.clientX < rect.left || event.clientX >= rect.right ||
      event.clientY < rect.top || event.clientY >= rect.bottom) {
    active.hour = undefined
    return
  }
  const task = practiceEvents.find(({ id }) => id === active.id)
  if (!task) return
  active.hour = Math.max(practiceStart, Math.min(practiceEnd - task.hours, hourAt(event.clientX) - active.offset))
}

function endDrag(event: PointerEvent) {
  const active = drag.value
  if (!active || event.pointerId !== active.pointer) return
  moveDrag(event)
  if (active.hour !== undefined) place(active.id, active.hour)
  drag.value = undefined
}

function cancelDrag(event: PointerEvent) {
  if (drag.value?.pointer === event.pointerId) drag.value = undefined
}
</script>

<template>
  <dialog ref="dialog" class="dispatch-practice" aria-labelledby="practice-title" @cancel.prevent="emit('previous')"
    @pointermove="moveDrag" @pointerup="endDrag" @pointercancel="cancelDrag" @lostpointercapture="cancelDrag">
    <h2 id="practice-title" tabindex="-1" autofocus>{{ copy.title }}</h2>
    <p>{{ copy.instructions }}</p>
    <p class="practice-goal">{{ copy.goal }}</p>

    <div class="practice-events">
      <button v-for="task in practiceEvents" :key="task.id" type="button" class="practice-event"
        :data-event="task.id" :aria-pressed="selected === task.id" @click="selected = task.id"
        @pointerdown="startDrag($event, task.id)">
        <strong>{{ task.id }} · {{ copy.events[task.id] }}</strong>
        <span>{{ task.hours }} {{ copy.unitHour }} · {{ task.power }} kW</span>
        <small>{{ slotLabel(task.id, task.hours) }}</small>
      </button>
    </div>

    <div class="practice-legend">
      <span><i class="practice-base-key"></i>{{ copy.base }}</span>
      <span><i class="practice-total-key"></i>{{ copy.total }}</span>
      <span><i class="practice-cap-key"></i>{{ copy.capacity }} {{ capacity }} kW</span>
      <span><i class="practice-end-key"></i>{{ copy.deadline }} {{ time(practiceDeadline) }}</span>
    </div>
    <div class="practice-chart">
      <div class="practice-y" aria-hidden="true">
        <span class="practice-y-top">{{ scale }} kW</span>
        <span class="practice-y-limit" :style="{ bottom: y(capacity) + '%' }">{{ capacity }}</span>
        <span class="practice-y-zero">0</span>
      </div>
      <div ref="plot" class="practice-plot" @click="onPlotClick">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <rect v-for="slot in slots.filter(({ total }) => total > capacity)" :key="slot.hour"
            :x="x(slot.hour)" y="0" :width="100 / duration" height="100" class="practice-over" />
          <path :d="curve('base') + 'V100H0Z'" class="practice-base-area" />
          <path :d="curve('base')" class="practice-base-curve" />
        </svg>
        <button v-for="block in blockSegments" :key="block.id + '-' + block.left" type="button" class="practice-block"
          :data-event="block.id" :class="{ 'is-moving': drag?.hour !== undefined && drag.id === block.id }" :aria-label="copy.events[block.id] + ' ' + slotLabel(block.id, block.hours)"
          :style="{ left: x(block.left) + '%', width: (x(block.right) - x(block.left)) + '%',
            bottom: y(block.bottom) + '%', height: y(block.power) + '%' }"
          @pointerdown.stop="startDrag($event, block.id, block.eventStart)" @click.stop="selected = block.id">
          {{ block.id }}
        </button>
        <svg class="practice-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <template v-if="drag?.hour !== undefined">
            <template v-for="slot in slots" :key="slot.hour">
              <rect v-for="block in slot.blocks.filter(({ id }) => id === drag?.id)" :key="block.id"
                :x="x(slot.hour)" :width="100 / duration" :y="100 - y(block.bottom + block.power)" :height="y(block.power)"
                :data-event="block.id" class="practice-preview-block" />
            </template>
          </template>
          <path :d="curve('total')" class="practice-total-curve" />
          <line x1="0" x2="100" :y1="100 - y(capacity)" :y2="100 - y(capacity)" class="practice-cap-line" />
          <line :x1="x(practiceDeadline)" :x2="x(practiceDeadline)" y1="0" y2="100" class="practice-end-line" />
        </svg>
      </div>
      <div class="practice-x" aria-hidden="true">
        <time v-for="hour in ticks" :key="hour" :style="{ left: x(hour) + '%' }">{{ time(hour) }}</time>
      </div>
    </div>

    <div class="practice-controls">
      <label>
        <span>{{ selected }} · {{ copy.placeTime }}</span>
        <select :key="selected" :value="schedule[selected] ?? ''" @change="chooseTime">
          <option value="" disabled>{{ copy.chooseTime }}</option>
          <option v-for="hour in periods.filter(hour => hour + selectedTask.hours <= practiceEnd)"
            :key="hour" :value="hour">{{ time(hour) }}</option>
        </select>
      </label>
      <button type="button" class="quiet-button" :disabled="schedule[selected] === undefined"
        @click="schedule[selected] = undefined">{{ copy.unplace }}</button>
    </div>

    <p class="practice-status" role="status" :class="{ 'is-warning': status.late || status.overloaded }">
      <strong>{{ status.placed }} / {{ practiceEvents.length }} · {{ copy.peak }} {{ status.peak }} kW</strong>
      <span v-if="status.late">{{ copy.late }}</span>
      <span v-if="status.overloaded">{{ copy.overloaded }}</span>
      <span v-if="!status.late && !status.overloaded">{{ status.complete ? copy.success : copy.pending }}</span>
    </p>
    <p v-if="drag?.hour !== undefined" class="practice-drag-feedback" aria-hidden="true">
      {{ drag.id }} · {{ time(drag.hour) }} · {{ copy.peak }} {{ preview.peak }} kW
    </p>
    <slot name="tools" />
    <div class="practice-actions">
      <button type="button" class="quiet-button" @click="emit('previous')">{{ copy.back }}</button>
      <button type="button" class="primary-button" :disabled="!status.complete" @click="emit('next')">{{ copy.next }} →</button>
    </div>
  </dialog>
</template>

<style scoped>
.dispatch-practice {
  width: min(720px, calc(100% - 24px)); max-width: none; max-height: calc(100% - 24px);
  padding: clamp(14px, 3vw, 26px); border: 1px solid #ccd8c7; border-radius: 16px;
  background: rgb(250 250 240 / 94%); color: #29493e; box-shadow: 0 20px 70px #24443945;
  overflow: auto; overscroll-behavior: contain;
}
.dispatch-practice::backdrop { background: #243d3459; }
.dispatch-practice h2 { margin: 0 0 6px; font-size: clamp(19px, 3vw, 26px); }
.dispatch-practice p { margin: 0 0 6px; line-height: 1.5; font-size: 14px; }
.practice-goal { font-weight: 750; }
.practice-events { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-block: 12px; }
[data-event="A"] { --event: #afd5e1; --event-ink: #376679; }
[data-event="B"] { --event: #efc1ac; --event-ink: #8a4b36; }
[data-event="C"] { --event: #d4c7e8; --event-ink: #645383; }
.practice-event, .practice-block { touch-action: none; user-select: none; cursor: grab; color: var(--event-ink); }
.practice-event:active, .practice-block:active { cursor: grabbing; }
.practice-event { display: grid; text-align: left; gap: 2px; padding: 6px 8px; min-width: 0; border-radius: 8px;
  border: 1px solid var(--event-ink); background: color-mix(in srgb, var(--event), #fafaf0 40%); font-size: 12px; }
.practice-event[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--event-ink); }
.practice-event small { font-size: 11px; }
.practice-legend { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-bottom: 6px; font-size: 11px; }
.practice-legend span { display: inline-flex; align-items: center; gap: 4px; }
.practice-legend i { width: 13px; border-top: 2px solid; }
.practice-base-key { color: #8ca98a; }
.practice-total-key { color: #347357; }
.practice-legend .practice-cap-key { color: #ae4944; border-top-style: dashed; }
.practice-legend .practice-end-key { color: #986719; border-top-style: dashed; }
.practice-chart { display: grid; grid-template-columns: 3.35rem minmax(0, 1fr); grid-template-rows: clamp(122px, 24vh, 208px) 20px; }
.practice-y { position: relative; font-size: 10px; color: #4b6258; }
.practice-y span { position: absolute; right: 5px; }
.practice-y-top { top: 0; }
.practice-y-limit { transform: translateY(50%); }
.practice-y-zero { bottom: 0; }
.practice-plot { position: relative; border: 1px solid #91a794; background: repeating-linear-gradient(to right, #a9baaa55 0 1px, transparent 1px calc(100% / 12)); }
.practice-plot svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.practice-plot .practice-lines { z-index: 2; }
.practice-base-area { fill: #c9dbc2a0; }
.practice-base-curve, .practice-total-curve, .practice-cap-line, .practice-end-line { fill: none; vector-effect: non-scaling-stroke; stroke-width: 1.5; }
.practice-base-curve { stroke: #87a686; }
.practice-total-curve { stroke: #347357; }
.practice-cap-line { stroke: #ae4944; }
.practice-end-line { stroke: #986719; }
.practice-cap-line, .practice-end-line { stroke-dasharray: 5 3; }
.practice-over { fill: #d7696634; }
.practice-block { z-index: 1; position: absolute; padding: 0; border: 1px solid var(--event-ink); font-weight: 750;
  background: color-mix(in srgb, var(--event) 85%, transparent); min-width: 0; font-size: 12px; }
.practice-block.is-moving { opacity: .24; }
.practice-preview-block { fill: var(--event); stroke: var(--event-ink); stroke-width: 1; vector-effect: non-scaling-stroke; }
.practice-x { position: relative; grid-column: 2; color: #4b6258; font-size: 10px; }
.practice-x time { position: absolute; transform: translateX(-50%); }
.practice-x time:first-child { transform: none; }
.practice-x time:last-child { transform: translateX(-100%); }
.practice-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; margin: 8px 0; }
.practice-controls label { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.practice-controls select { padding: 5px; border: 1px solid #a5b8a8; border-radius: 5px; background: #fbfbf2; color: inherit; font: inherit; }
.dispatch-practice .practice-status { display: grid; gap: 2px; padding: 6px 9px; border-radius: 6px; background: #e7efe1; }
.dispatch-practice .is-warning { background: #f6e4db; color: #873f38; }
.practice-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 9px; }
.practice-drag-feedback { font-variant-numeric: tabular-nums; }
@media (max-width: 400px) {
  .practice-chart { grid-template-columns: 2.4rem minmax(0, 1fr); }
  .practice-x time:nth-child(even) { display: none; }
  .practice-event { padding-inline: 4px; }
}
</style>
