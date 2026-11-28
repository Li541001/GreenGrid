import lines from './prologue.zh-TW.json'
import type { LevelConfig } from '../levels/schema'

type ChartPlacement = 'load-center' | 'load-dock' | 'contract' | null
type Action =
  | { type: 'spawn'; models: string[] }
  | { type: 'focus'; device: string; zoom: number }
  | { type: 'wide' }
  | { type: 'extendLine' }
  | { type: 'highlight'; devices: string[] }
  | { type: 'clearHighlight' }
  | { type: 'showMarker'; id: string }
  | { type: 'splitMeter'; boundary: 'boundary' | 'meter' }
  | { type: 'showChart'; placement: ChartPlacement }
  | { type: 'complete' }

interface Step {
  title: string
  actions: Action[]
}

const dialogueByStep: Record<string, { paragraphs: string[]; takeaway: string[]; visual?: string }> = lines

const steps: Record<keyof typeof lines, Step> = {
  S01: { title: '你負責工廠的一天', actions: [
    { type: 'spawn', models: ['factory', 'A', 'B', 'C', 'base', 'cold'] },
    { type: 'focus', device: 'factory', zoom: 1.95 },
  ] },
  S02: { title: '工廠的一日用電', actions: [
    { type: 'wide' }, { type: 'showChart', placement: 'load-center' },
  ] },
  S03: { title: '冷凍冷藏｜全天固定負載', actions: [
    { type: 'focus', device: 'cold', zoom: 3.1 }, { type: 'highlight', devices: ['cold'] },
    { type: 'showChart', placement: 'load-dock' },
  ] },
  S03B: { title: '基礎維生｜夜間也需要供電', actions: [
    { type: 'focus', device: 'base', zoom: 3.18 }, { type: 'highlight', devices: ['base'] },
  ] },
  S03C: { title: '產線 A、B｜即時生產', actions: [
    { type: 'focus', device: 'B', zoom: 2.33 }, { type: 'highlight', devices: ['A', 'B'] },
  ] },
  S03D: { title: '產線 C｜可移轉的訂單', actions: [
    { type: 'focus', device: 'C', zoom: 2.85 }, { type: 'highlight', devices: ['C'] },
  ] },
  S04: { title: '接上台電供電', actions: [
    { type: 'clearHighlight' }, { type: 'spawn', models: ['grid'] }, { type: 'focus', device: 'grid', zoom: 2.95 },
    { type: 'showChart', placement: null },
  ] },
  S05: { title: '追蹤電力流向', actions: [{ type: 'wide' }, { type: 'extendLine' }] },
  S06: { title: '責任分界點', actions: [
    { type: 'spawn', models: ['switch', 'transformer'] }, { type: 'showMarker', id: 'boundary' },
    { type: 'focus', device: 'boundary', zoom: 2.8 }, { type: 'splitMeter', boundary: 'boundary' },
  ] },
  S07: { title: '高壓計費電表', actions: [
    { type: 'spawn', models: ['meter'] }, { type: 'focus', device: 'meter', zoom: 3.2 }, { type: 'highlight', devices: ['meter'] },
  ] },
  S08: { title: '表前與表後', actions: [
    { type: 'focus', device: 'meter', zoom: 2.55 }, { type: 'splitMeter', boundary: 'meter' },
  ] },
  S09: { title: '預定 PCC', actions: [
    { type: 'clearHighlight' }, { type: 'showMarker', id: 'pcc' }, { type: 'focus', device: 'pcc', zoom: 2.88 },
  ] },
  S10: { title: '三段式時間電價', actions: [{ type: 'wide' }] },
  S11: { title: '契約容量與需量', actions: [{ type: 'showChart', placement: 'contract' }] },
  S12: { title: '你的第一份任務', actions: [{ type: 'wide' }, { type: 'showChart', placement: 'load-dock' }] },
  S13: { title: '準備開始營運', actions: [{ type: 'complete' }] },
}

export function createPrologue(level: LevelConfig, deviceIds: readonly string[]) {
  const models = new Set<string>()
  const markers = new Set<string>()
  let focus: { device: string; zoom: number } | null = null
  let highlight: string[] = []
  let chart: ChartPlacement | null = null
  let line = false

  return level.tutorial.steps.map((id) => {
    const key = id as keyof typeof steps
    const data = steps[key]
    const dialogue = dialogueByStep[id]
    if (!data || !dialogue) throw new Error('Missing prologue step: ' + id)
    let split: 'boundary' | 'meter' | null = null
    for (const action of data.actions) {
      switch (action.type) {
        case 'spawn': action.models.forEach((model) => models.add(model)); break
        case 'showMarker': markers.add(action.id); break
        case 'focus': focus = { device: action.device, zoom: action.zoom }; break
        case 'wide': focus = null; break
        case 'extendLine': line = true; break
        case 'highlight': highlight = action.devices; break
        case 'clearHighlight': highlight = []; break
        case 'showChart': chart = action.placement; break
        case 'splitMeter': split = action.boundary; break
        case 'complete':
          deviceIds.forEach((model) => models.add(model))
          markers.add('boundary')
          markers.add('pcc')
          line = true
          focus = null
          chart = 'load-dock'
          break
      }
    }
    return {
      id, title: data.title, dialogue, visual: dialogue.visual,
      finalStatePatch: {
        models: new Set(models), markers: new Set(markers), focus, highlight, showWire: line, split, chart,
      },
    }
  })
}

export type PrologueFrame = ReturnType<typeof createPrologue>[number]['finalStatePatch']
export type PrologueStep = ReturnType<typeof createPrologue>[number]
