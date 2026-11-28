<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'

const copy = textCatalog.dialogue
defineProps<{ title: string; titleId: string; label: string }>()
</script>

<template>
  <section class="dialogue-card card" :aria-labelledby="titleId">
    <svg class="engineer-portrait" viewBox="0 0 90 94" aria-hidden="true">
      <rect x="1" y="1" width="88" height="92" rx="15" fill="#e3ecdb" />
      <path d="M12 92c1-21 15-29 29-30l13 1c16 2 24 10 25 29" fill="#477665" />
      <path d="M37 64h17l-1 10-8 7-8-7z" fill="#eab18a" />
      <path d="m37 70-9 5 5 17m20-22 9 5-4 17" fill="none" stroke="#dbbb69" stroke-width="4" />
      <path d="M22 44c-1-17 11-29 24-28 14 0 25 9 24 28l-4 12-42 1z" fill="#34483d" />
      <ellipse cx="45" cy="48" rx="21" ry="22" fill="#f0c4a0" />
      <path d="M23 43c-1-16 8-27 22-27s24 10 23 27" fill="#dba94d" />
      <path d="M43 16h6l3 14H39z" fill="#f5ca71" />
      <path d="M18 41c6-5 48-6 55 0v5H18z" fill="#f5ca71" />
      <path d="M28 49h13v8H28zm21 0h13v8H49zm-8 2h8" fill="none" stroke="#405348" stroke-width="2" stroke-linejoin="round" />
      <path d="M41 62c3 2 6 2 9 0" fill="none" stroke="#9d5847" stroke-width="1.8" stroke-linecap="round" />
      <path d="m40 80 5 3 6-3v12H40z" fill="#f6ecd7" />
    </svg>
    <div class="dialogue-content">
      <div class="dialogue-kicker"><strong>{{ copy.speaker }}</strong><span>{{ label }}</span></div>
      <h2 :id="titleId" tabindex="-1">{{ title }}</h2>
      <slot />
      <div class="dialogue-actions"><slot name="actions" /></div>
    </div>
  </section>
</template>
