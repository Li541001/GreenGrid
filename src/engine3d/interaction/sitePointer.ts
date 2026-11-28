interface PointerActions {
  pan(dx: number, dy: number): void
  pick(x: number, y: number): void
  zoom(x: number, y: number, delta: number): void
  pinch(x: number, y: number, scale: number): void
}

export function bindSitePointer(canvas: HTMLCanvasElement, threshold: number, actions: PointerActions) {
  const listeners = new AbortController()
  const { signal } = listeners
  const pointers = new Map<number, { x: number; y: number; type: string }>()
  let dragging = false
  let pinched = false

  function release(id: number) {
    pointers.delete(id)
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    if (pointers.size) return
    dragging = pinched = false
    canvas.classList.remove('is-dragging')
  }

  function clear() {
    for (const id of pointers.keys()) release(id)
  }

  canvas.addEventListener('pointerdown', (event) => {
    const primary = pointers.values().next().value
    if (event.button !== 0 || (primary && (primary.type !== 'touch' || event.pointerType !== 'touch'))) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType })
    if (pointers.size > 1) pinched = true
    canvas.setPointerCapture(event.pointerId)
  }, { signal })

  canvas.addEventListener('pointermove', (event) => {
    const pointer = pointers.get(event.pointerId)
    if (!pointer) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (pointers.size > 1) {
      const [first, second] = pointers.values()
      const previousDistance = Math.hypot(first.x - second.x, first.y - second.y)
      pointer.x = event.clientX
      pointer.y = event.clientY
      if (pointer !== first && pointer !== second) return
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      if (previousDistance < 2 || distance < 2) return
      const rect = canvas.getBoundingClientRect()
      actions.pinch((first.x + second.x) / 2 - rect.left, (first.y + second.y) / 2 - rect.top, distance / previousDistance)
      return
    }
    if (!dragging && !pinched && Math.hypot(dx, dy) <= threshold) return
    pointer.x = event.clientX
    pointer.y = event.clientY
    dragging = true
    canvas.classList.add('is-dragging')
    actions.pan(dx, dy)
  }, { signal })

  canvas.addEventListener('pointerup', (event) => {
    const pointer = pointers.get(event.pointerId)
    if (!pointer) return
    if (!dragging && !pinched && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= threshold) {
      const rect = canvas.getBoundingClientRect()
      actions.pick(event.clientX - rect.left, event.clientY - rect.top)
    }
    release(event.pointerId)
  }, { signal })

  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return
    event.preventDefault()
    const rect = canvas.getBoundingClientRect()
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? rect.height : 1
    actions.zoom(event.clientX - rect.left, event.clientY - rect.top, event.deltaY * multiplier)
  }, { passive: false, signal })

  canvas.addEventListener('pointercancel', (event) => release(event.pointerId), { signal })
  canvas.addEventListener('lostpointercapture', (event) => release(event.pointerId), { signal })
  window.addEventListener('blur', clear, { signal })
  return () => {
    listeners.abort()
    clear()
  }
}
