<script setup lang="ts">
import textCatalog from '../../content/text/zh-TW/common.json'
import { onMounted, onUnmounted, ref } from 'vue'

const copy = textCatalog.transitions

const props = defineProps<{ kind: 'entry' | 'results'; title: string; reducedMotion: boolean }>()
const field = ref<HTMLCanvasElement>()
let animation = 0

onMounted(() => {
  if (props.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const canvas = field.value
  const context = canvas?.getContext('2d')
  if (!canvas || !context) return

  const density = Math.min(2, window.devicePixelRatio)
  const { width, height } = canvas.getBoundingClientRect()
  canvas.width = width * density
  canvas.height = height * density
  context.scale(density, density)

  const spread = Math.min(width * 0.52, 690)
  const warm = props.kind === 'results'
  const particles = Array.from({ length: Math.min(220, Math.floor(width / 4)) }, () => ({
    x: width / 2 + (Math.random() - 0.5) * 2 * spread,
    y: height * (0.56 + Math.random() * 0.51),
    delay: Math.random() * 0.53,
    speed: height * (0.14 + Math.random() * 0.51),
    drift: (Math.random() - 0.5) * 80,
    sway: 6 + Math.random() * Math.min(92, width * 0.14),
    frequency: 1.4 + Math.random() * 4.7,
    phase: Math.random() * 2 * Math.PI,
    radius: 0.55 + Math.random() ** 2 * 2.05,
    alpha: 0.25 + Math.random() * 0.59,
    color: warm || Math.random() < 0.28 ? '#ffe8a8' : '#d5f6a2',
  }))
  const start = performance.now()

  function draw(now: number, ctx: CanvasRenderingContext2D) {
    const seconds = (now - start) / 1000
    ctx.clearRect(0, 0, width, height)
    for (const particle of particles) {
      const age = seconds - particle.delay
      if (age <= 0) continue
      const phase = particle.phase + age * particle.frequency
      const x = particle.x + particle.drift * age + particle.sway * Math.sin(phase) * Math.min(1, age * 2)
      const y = particle.y - particle.speed * age - height * 0.047 * age ** 2 + 12 * Math.cos(phase)
      const fade = Math.min(1, age * 7, y / (height * 0.22), (height - y) / (height * 0.09))
      if (fade <= 0) continue
      const opacity = particle.alpha * fade * (0.77 + 0.23 * Math.cos(phase * 2.6))
      ctx.fillStyle = particle.color
      ctx.globalAlpha = opacity * 0.12
      ctx.beginPath()
      ctx.arc(x, y, particle.radius * 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = opacity
      ctx.beginPath()
      ctx.ellipse(x, y, particle.radius * 0.79, particle.radius * 1.28, Math.cos(phase) * 0.7, 0, Math.PI * 2)
      ctx.fill()
    }
    animation = requestAnimationFrame((time) => draw(time, ctx))
  }
  animation = requestAnimationFrame((time) => draw(time, context))
})

onUnmounted(() => cancelAnimationFrame(animation))
</script>

<template>
  <section class="level-interlude" :class="'interlude-' + kind" role="status">
    <div class="interlude-orbit" aria-hidden="true"><i></i><i></i></div>
    <canvas ref="field" class="interlude-particles" aria-hidden="true"></canvas>
    <div class="interlude-title">
      <div class="interlude-icon" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="31" height="31" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
          <path v-if="kind === 'entry'" d="M23 5 10 23h9l-2 12 13-18h-9l2-12Z" />
          <path v-else d="M7 29h26M11 24l7-7 5 3 8-11M26 9h5v5" />
        </svg>
      </div>
      <span>{{ kind === 'entry' ? textCatalog.shared.firstLevel : copy.endOfDay }}</span>
      <h2>{{ kind === 'entry' ? title : copy.summary }}</h2>
    </div>
  </section>
</template>
