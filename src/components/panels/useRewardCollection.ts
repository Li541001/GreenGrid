import { onBeforeUnmount, onMounted } from 'vue'

interface Point { x: number; y: number }

function center(element: HTMLElement, bounds?: DOMRect): Point {
  const rect = element.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  return bounds
    ? { x: Math.min(bounds.right - 12, Math.max(bounds.left + 12, x)),
      y: Math.min(bounds.bottom - 12, Math.max(bounds.top + 12, y)) }
    : { x, y }
}

export function useRewardCollection(summary: () => HTMLElement | null, reducedMotion: () => boolean, done: () => void) {
  const flying = new Set<{ node: HTMLElement; motion: Animation }>()
  let pulse: Animation | undefined
  let active = true

  async function fly(from: Point, to: Point, text: string, delay: number, duration: number) {
    const node = document.createElement('span')
    node.className = 'reward-flight'
    node.setAttribute('aria-hidden', 'true')
    node.textContent = text
    node.style.left = from.x + 'px'
    node.style.top = from.y + 'px'
    document.body.append(node)
    const dx = to.x - from.x
    const dy = to.y - from.y
    const motion = node.animate([
      { translate: '0 0', scale: '0.8', opacity: 0 },
      { translate: dx * 0.55 + 'px ' + (dy * 0.55 - 26) + 'px', scale: '1.1', opacity: 1, offset: 0.55 },
      { translate: dx + 'px ' + dy + 'px', scale: '0.55', opacity: 0 },
    ], { delay, duration, easing: 'cubic-bezier(.25,.65,.3,1)', fill: 'both' })
    const entry = { node, motion }
    flying.add(entry)
    try {
      await motion.finished
    } finally {
      flying.delete(entry)
      node.remove()
    }
  }

  onMounted(async () => {
    try {
      const panel = summary()
      const header = document.getElementById('level-reward-points')
      const total = panel?.querySelector<HTMLElement>('.reward-collector')
      const badges = panel ? Array.from(panel.querySelectorAll<HTMLElement>('.earned-points')) : []
      if (!panel || !header || !total || !badges.length || reducedMotion() ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches || !panel.animate) return

      await Promise.allSettled(panel.getAnimations().map((animation) => animation.finished))
      if (!active) return
      const bounds = panel.getBoundingClientRect()
      await Promise.all(badges.map((badge, index) =>
        fly(center(badge, bounds), center(total, bounds), badge.textContent ?? '', index * 80, 410)))
      if (!active) return
      await fly(center(total, panel.getBoundingClientRect()), center(header), total.dataset.rewardTotal ?? '', 0, 620)
      if (!active) return
      pulse = header.animate([
        { transform: 'scale(1)' },
        { transform: 'scale(1.15)', boxShadow: '0 0 16px #dfb764' },
        { transform: 'scale(1)' },
      ], { duration: 390, easing: 'ease-out' })
    } catch {
      // The persisted reward is committed by the page even if animation is cancelled.
    } finally {
      if (active) done()
    }
  })

  onBeforeUnmount(() => {
    active = false
    pulse?.cancel()
    for (const { node, motion } of flying) {
      motion.cancel()
      node.remove()
    }
  })
}
