<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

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

  const particles = Array.from({ length: 680 }, () => ({
    angle: Math.random() * 2 * Math.PI,
    radius: 0.19 + Math.sqrt(Math.random()) * 0.91,
    depth: Math.random(),
    phase: Math.random() * 2 * Math.PI,
    spark: Math.random() > 0.87,
  }))
  const start = performance.now()
  const entering = props.kind === 'entry'
  const compact = width <= 720
  const centerX = width * (compact ? 0.53 : 0.69)
  const centerY = height * (compact ? 0.37 : 0.49)
  const spread = Math.min(width * (compact ? 0.32 : 0.24), height * 0.36)
  const lights = [{ angle: 0.19, radius: 0.78, strength: 1 },
    { angle: 1.05, radius: 0.9, strength: 0.86 }, { angle: 2.67, radius: 0.63, strength: 0.34 }]

  function draw(now: number, ctx: CanvasRenderingContext2D) {
    const seconds = (now - start) / 1000
    const rotation = seconds * (entering ? 0.26 : -0.20)
    const expansion = entering ? 1 + 0.43 * Math.exp(-3 * seconds) : 1 + 0.11 * seconds ** 2
    ctx.clearRect(0, 0, width, height)
    const sources = lights.map(({ angle, radius, strength }) => ({
      x: centerX + Math.cos(angle + rotation) * spread * radius * expansion,
      y: centerY + Math.sin(angle + rotation) * spread * radius * expansion * 0.86,
      strength,
    }))
    for (const { angle, radius, depth, phase, spark } of particles) {
      const a = angle + rotation * (1.18 - depth * 0.48)
      const shape = 0.86 + 0.11 * Math.sin(5 * angle) + 0.08 * Math.cos(9 * angle)
      const drift = Math.sin(seconds * (1.3 + depth) + phase) * (3 + depth * 8)
      const r = radius * spread * shape * expansion + drift
      const x = centerX + Math.cos(a) * r
      const y = centerY + Math.sin(a) * r * 0.86
      const illumination = sources.reduce((closest, source) =>
        Math.max(closest, source.strength * (1 - Math.hypot(x - source.x, y - source.y) / (spread * 0.47))), 0)
      ctx.globalAlpha = spark ? 0.25 + illumination * 0.71 : 0.10 + depth * 0.42
      ctx.fillStyle = spark ? (illumination > 0.17 ? '#fff3cb' : '#81735a') : '#23342d'
      const size = 0.8 + depth * (spark ? 2 : 3.3) * Math.min(1.1, spread / 160)
      ctx.beginPath()
      ctx.ellipse(x, y, size, size * (0.43 + depth * 0.57), a, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'screen'
    for (const { x, y, strength } of sources) {
      const radius = spread * (0.24 + strength * 0.19)
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
      glow.addColorStop(0, 'rgba(255,246,212,' + (0.9 * strength) + ')')
      glow.addColorStop(0.18, 'rgba(250,203,119,' + (0.68 * strength) + ')')
      glow.addColorStop(0.55, 'rgba(232,166,73,' + (0.2 * strength) + ')')
      glow.addColorStop(1, 'rgba(232,166,73,0)')
      ctx.fillStyle = glow
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    ctx.globalCompositeOperation = 'source-over'
    animation = requestAnimationFrame((time) => draw(time, ctx))
  }
  animation = requestAnimationFrame((time) => draw(time, context))
})

onUnmounted(() => cancelAnimationFrame(animation))
</script>

<template>
  <section class="level-interlude" :class="'interlude-' + kind" role="status">
    <div class="interlude-light" aria-hidden="true"></div>
    <canvas ref="field" class="interlude-particles" aria-hidden="true"></canvas>
    <div class="interlude-title">
      <span>{{ kind === 'entry' ? '第一關' : '24:00 營運結束' }}</span>
      <h2>{{ kind === 'entry' ? title : '結算分析' }}</h2>
    </div>
  </section>
</template>
