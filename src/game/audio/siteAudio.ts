type Cue = 'click' | 'warning' | 'complete' | 'event'

const tones: Record<Cue, readonly number[]> = {
  click: [520, 680],
  warning: [488, 370, 488],
  event: [230, 340, 230, 460],
  complete: [523, 659, 784, 1047],
}

export function createSiteAudio() {
  let audio: AudioContext | undefined
  let enabled = true

  function play(cue: Cue, volume: number) {
    if (!enabled || volume <= 0 || !window.AudioContext) return
    try {
      audio ??= new AudioContext()
      const context = audio
      const render = () => {
        if (!enabled || context.state !== 'running') return
        const now = context.currentTime + 0.015
        const duration = cue === 'click' ? 0.085 : 0.16
        tones[cue].forEach((frequency, index) => {
          const start = now + index * (duration * 0.66)
          const oscillator = context.createOscillator()
          const envelope = context.createGain()
          oscillator.type = cue === 'warning' || cue === 'event' ? 'triangle' : 'sine'
          oscillator.frequency.value = frequency
          envelope.gain.setValueAtTime(0, start)
          envelope.gain.linearRampToValueAtTime(0.075 * volume, start + 0.016)
          envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
          oscillator.connect(envelope)
          envelope.connect(context.destination)
          oscillator.start(start)
          oscillator.stop(start + duration)
          oscillator.onended = () => {
            oscillator.disconnect()
            envelope.disconnect()
          }
        })
      }
      if (context.state === 'suspended') void context.resume().then(render).catch(() => undefined)
      else render()
    } catch {
      enabled = false
    }
  }

  function dispose() {
    enabled = false
    if (audio && audio.state !== 'closed') void audio.close().catch(() => undefined)
  }

  return { play, dispose }
}
