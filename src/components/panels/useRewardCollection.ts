import { onBeforeUnmount, onMounted } from 'vue'

interface Point { x: number; y: number }

function center(element: Element, bounds?: DOMRect): Point {
  const rect = element.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  return bounds
    ? { x: Math.min(bounds.right - 12, Math.max(bounds.left + 12, x)),
      y: Math.min(bounds.bottom - 12, Math.max(bounds.top + 12, y)) }
    : { x, y }
}

export function useRewardCollection(summary: () => HTMLElement | null, reducedMotion: () => boolean,
  arrive: (points: number) => void, done: () => void) {
  const moving = new Set<Animation>()
  let active = true

  async function animate(node: HTMLElement, frames: Keyframe[], timing: KeyframeAnimationOptions, temporary = false) {
    try {
      const motion = node.animate(frames, timing)
      moving.add(motion)
      try {
        await motion.finished
      } finally {
        moving.delete(motion)
      }
    } finally {
      if (temporary) node.remove()
    }
  }

  function sprite(at: Point, className: string) {
    const node = document.createElement('span')
    node.className = className
    node.setAttribute('aria-hidden', 'true')
    node.style.left = at.x + 'px'
    node.style.top = at.y + 'px'
    document.body.append(node)
    return node
  }

  function burst(at: Point, radius: number) {
    const sparks = Array.from({ length: 7 }, (_, index) => {
      const angle = (index / 7) * Math.PI * 2
      const spark = sprite(at, 'reward-spark')
      return animate(spark, [
        { translate: '0 0', opacity: 1, scale: '1' },
        { translate: Math.cos(angle) * radius + 'px ' + Math.sin(angle) * radius + 'px', opacity: 0, scale: '.25' },
      ], { duration: 280 + (index % 3) * 45, easing: 'ease-out' }, true)
    })
    return Promise.allSettled(sparks)
  }

  async function fly(from: Point, to: Point, icon: SVGSVGElement, delay: number) {
    const node = sprite(from, 'reward-flight')
    node.append(icon.cloneNode(true))
    const dx = to.x - from.x
    const dy = to.y - from.y
    const arc = Math.min(90, Math.max(30, Math.abs(dx) * 0.2))
    const frames = Array.from({ length: 13 }, (_, index) => {
      const t = index / 12
      const scale = t < 0.16 ? 0.62 + t * 3.2 : 1.13 - (t - 0.16) * 0.77
      return {
        translate: dx * t + 'px ' + (dy * t - Math.sin(t * Math.PI) * arc) + 'px',
        scale: String(scale),
        rotate: t * 90 + 'deg',
        opacity: index === 0 ? 0 : 1,
      }
    })
    await animate(node, frames, {
      delay, duration: 670, easing: 'cubic-bezier(.22,.58,.38,1)', fill: 'both',
    }, true)
  }

  onMounted(async () => {
    try {
      const panel = summary()
      const header = document.getElementById('level-reward-points')
      const icon = header?.querySelector<SVGSVGElement>('[data-reward-icon]')
      const counter = header?.querySelector<HTMLElement>('strong')
      const badges = panel ? Array.from(panel.querySelectorAll<HTMLElement>('[data-event-points]')) : []
      if (!panel || !icon || !counter || !badges.length || reducedMotion() ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches || !panel.animate || document.hidden) return

      await Promise.allSettled(panel.getAnimations().map((animation) => animation.finished))
      if (!active) return
      await Promise.allSettled(badges.map(async (badge, index) => {
        await fly(center(badge, panel.getBoundingClientRect()), center(icon), icon, index * 175)
        if (!active) return
        arrive(Number(badge.dataset.eventPoints))
        void burst(center(icon), 22)
        void animate(counter, [
          { transform: 'translateY(0) scale(1)' },
          { transform: 'translateY(-4px) scale(1.3)', offset: 0.33 },
          { transform: 'translateY(0) scale(1)' },
        ], { duration: 365, easing: 'ease-out' }).catch(() => undefined)
      }))
    } catch {
      // The settlement still shows the persisted reward if motion is interrupted.
    } finally {
      if (active) done()
    }
  })

  onBeforeUnmount(() => {
    active = false
    for (const motion of moving) motion.cancel()
  })
}
