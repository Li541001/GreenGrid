import { nextTick, ref } from 'vue'

type GuideStep = 'tasks' | 'select' | 'adjust' | 'demand' | 'tariff' | 'start'

interface GuideOptions {
  currentRatio(): number
  restoreRatio(ratio: number): void
  clearSelection(): void
  expandMissions(): void
}

export function useOperationsGuide(options: GuideOptions) {
  const guide = ref<GuideStep | null>(null)
  const practiceAdjusted = ref(false)
  let practiceRatio: number | undefined

  function showGuide(step: GuideStep) {
    if (step === 'tasks') options.expandMissions()
    guide.value = step
    nextTick(() => {
      const target = step === 'start' ? '.play-button'
        : step === 'adjust' ? '.device-detail .percent-field input' : '#operations-guide-title'
      document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
    })
  }

  function acceptDevice(id: string | null) {
    if (!guide.value) return true
    if (guide.value !== 'select' || id !== 'C') return false
    practiceRatio = options.currentRatio()
    practiceAdjusted.value = false
    showGuide('adjust')
    return true
  }

  function recordAdjustment(id: string, ratio: number) {
    if (guide.value === 'adjust' && id === 'C') practiceAdjusted.value = ratio !== practiceRatio
  }

  function leavePractice() {
    if (practiceRatio !== undefined && options.currentRatio() !== practiceRatio) {
      options.restoreRatio(practiceRatio)
    }
    practiceRatio = undefined
    practiceAdjusted.value = false
    options.clearSelection()
  }

  function advanceGuide() {
    if (guide.value === 'tasks') {
      showGuide('select')
    } else if (guide.value === 'adjust' && practiceAdjusted.value) {
      leavePractice()
      showGuide('demand')
    } else if (guide.value === 'demand') {
      showGuide('tariff')
    } else if (guide.value === 'tariff') {
      showGuide('start')
    }
  }

  function finishGuide() {
    leavePractice()
    guide.value = null
  }

  function skipGuide() {
    finishGuide()
    nextTick(() => document.querySelector<HTMLElement>('.play-button')?.focus({ preventScroll: true }))
  }

  return { guide, practiceAdjusted, showGuide, acceptDevice, recordAdjustment, leavePractice, advanceGuide, finishGuide, skipGuide }
}
