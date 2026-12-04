import { nextTick, ref } from 'vue'

type GuideStep = 'tasks' | 'select' | 'adjust' | 'demand' | 'tariff' | 'events' | 'start'

interface GuideOptions {
  currentRatio(): number
  restoreRatio(ratio: number): void
  clearSelection(): void
  selectPracticeDevice(): void
  expandMissions(tab: 'day' | 'phase'): void
}

export function useOperationsGuide(options: GuideOptions) {
  const guide = ref<GuideStep | null>(null)
  const practiceAdjusted = ref(false)
  let practiceRatio: number | undefined

  function showGuide(step: GuideStep) {
    if (step === 'tasks' || step === 'events') options.expandMissions(step === 'tasks' ? 'day' : 'phase')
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
      showGuide('events')
    } else if (guide.value === 'events') {
      showGuide('start')
    }
  }

  function previousGuide() {
    switch (guide.value) {
      case 'select': showGuide('tasks'); break
      case 'adjust':
        leavePractice()
        showGuide('select')
        break
      case 'demand': jumpGuide('adjust'); break
      case 'tariff': showGuide('demand'); break
      case 'events': showGuide('tariff'); break
      case 'start': showGuide('events'); break
    }
  }

  function jumpGuide(step: GuideStep) {
    if (guide.value === step) return
    leavePractice()
    if (step === 'adjust') {
      showGuide('select')
      options.selectPracticeDevice()
    } else showGuide(step)
  }

  function finishGuide() {
    leavePractice()
    guide.value = null
  }

  function skipGuide() {
    finishGuide()
    nextTick(() => document.querySelector<HTMLElement>('.play-button')?.focus({ preventScroll: true }))
  }

  return { guide, practiceAdjusted, showGuide, acceptDevice, recordAdjustment, leavePractice, advanceGuide, previousGuide, jumpGuide, finishGuide, skipGuide }
}
