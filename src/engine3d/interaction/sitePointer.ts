interface PointerActions {
  pan(dx: number, dy: number): void
  pick(x: number, y: number): void
  zoom(x: number, y: number, delta: number): void
}

export function bindSitePointer(canvas: HTMLCanvasElement, threshold: number, actions: PointerActions) {
  const listeners = new AbortController()
  const { signal } = listeners
  let pointer: { id: number; x: number; y: number; dragging: boolean } | null = null

  function clear() {
    const id = pointer?.id
    pointer = null
    canvas.classList.remove('is-dragging')
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer) return
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false }
    canvas.setPointerCapture(event.pointerId)
  }, { signal })

  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (!pointer.dragging && Math.hypot(dx, dy) <= threshold) return
    pointer = { id: pointer.id, x: event.clientX, y: event.clientY, dragging: true }
    canvas.classList.add('is-dragging')
    actions.pan(dx, dy)
  }, { signal })

  canvas.addEventListener('pointerup', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return
    if (!pointer.dragging && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= threshold) {
      const rect = canvas.getBoundingClientRect()
      actions.pick(event.clientX - rect.left, event.clientY - rect.top)
    }
    clear()
  }, { signal })

  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return
    event.preventDefault()
    const rect = canvas.getBoundingClientRect()
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? rect.height : 1
    actions.zoom(event.clientX - rect.left, event.clientY - rect.top, event.deltaY * multiplier)
  }, { passive: false, signal })

  canvas.addEventListener('pointercancel', clear, { signal })
  canvas.addEventListener('lostpointercapture', clear, { signal })
  window.addEventListener('blur', clear, { signal })
  return () => {
    listeners.abort()
    clear()
  }
}
