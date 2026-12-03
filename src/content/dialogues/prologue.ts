import lines from '../text/zh-TW/prologue.json'
import type { LevelConfig } from '../levels/schema'
import { formatCopy, formatGameTime, formatPower, formatUnits } from '../../app/format'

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
  actions: Action[]
}

const dialogueByStep: Record<string, { title: string; paragraphs: string[]; takeaway: string[]; visual?: string }> = lines

const steps: Record<keyof typeof lines, Step> = {
  S01: { actions: [
    { type: 'spawn', models: ['factory', 'A', 'B', 'C', 'base', 'cold'] },
    { type: 'focus', device: 'factory', zoom: 1.95 },
  ] },
  S02: { actions: [
    { type: 'wide' }, { type: 'showChart', placement: 'load-center' },
  ] },
  S03: { actions: [
    { type: 'focus', device: 'cold', zoom: 3.1 }, { type: 'highlight', devices: ['cold'] },
    { type: 'showChart', placement: 'load-dock' },
  ] },
  S03B: { actions: [
    { type: 'focus', device: 'base', zoom: 3.18 }, { type: 'highlight', devices: ['base'] },
  ] },
  S03C: { actions: [
    { type: 'focus', device: 'B', zoom: 2.33 }, { type: 'highlight', devices: ['A', 'B'] },
  ] },
  S03D: { actions: [
    { type: 'focus', device: 'C', zoom: 2.85 }, { type: 'highlight', devices: ['C'] },
  ] },
  S04: { actions: [
    { type: 'clearHighlight' }, { type: 'spawn', models: ['grid'] }, { type: 'focus', device: 'grid', zoom: 2.95 },
    { type: 'showChart', placement: null },
  ] },
  S05: { actions: [{ type: 'wide' }, { type: 'extendLine' }] },
  S06: { actions: [
    { type: 'spawn', models: ['switch', 'transformer'] }, { type: 'showMarker', id: 'boundary' },
    { type: 'focus', device: 'boundary', zoom: 2.8 }, { type: 'splitMeter', boundary: 'boundary' },
  ] },
  S07: { actions: [
    { type: 'spawn', models: ['meter'] }, { type: 'focus', device: 'meter', zoom: 3.2 }, { type: 'highlight', devices: ['meter'] },
  ] },
  S08: { actions: [
    { type: 'focus', device: 'meter', zoom: 2.55 }, { type: 'splitMeter', boundary: 'meter' },
  ] },
  S09: { actions: [
    { type: 'clearHighlight' }, { type: 'showMarker', id: 'pcc' }, { type: 'focus', device: 'pcc', zoom: 2.88 },
  ] },
  S10: { actions: [{ type: 'wide' }] },
  S11: { actions: [{ type: 'showChart', placement: 'contract' }] },
  S12: { actions: [{ type: 'wide' }, { type: 'showChart', placement: 'load-dock' }] },
  S13: { actions: [{ type: 'complete' }] },
}

export function createPrologue(level: LevelConfig, deviceIds: readonly string[]) {
  const lineA = level.lines.find(({ id }) => id === 'A')
  const lineC = level.lines.find(({ id }) => id === 'C')
  const cold = level.fixedLoads.find(({ id }) => id === 'cold')
  const base = level.fixedLoads.find(({ id }) => id === 'base')
  const coldPeak = cold?.profile.find(([, , power]) => power > cold.ratedKW)
  const premium = lineA?.marginOverrides?.[0]
  const contract = level.tariff.contractKW.regular
  const overageThreshold = contract * level.tariff.overageThresholdRatio
  const exampleUpper = 8
  const timeAt = (minute?: number) => minute === undefined ? '—' : formatGameTime(minute * 60)
  const values = {
    shiftStart: timeAt(lineA?.startMinute),
    shiftEnd: timeAt(lineA?.endMinute),
    coldStart: timeAt(coldPeak?.[0]),
    coldEnd: timeAt(coldPeak?.[1]),
    coldPower: formatPower(cold?.ratedKW ?? 0),
    coldPeak: formatPower(coldPeak?.[2] ?? 0),
    basePower: formatPower(base?.ratedKW ?? 0),
    nightPower: formatPower((cold?.ratedKW ?? 0) + (base?.ratedKW ?? 0)),
    ratedPower: formatPower(lineA?.ratedKW ?? 0),
    halfPower: formatPower((lineA?.ratedKW ?? 0) / 2),
    fullProduction: formatUnits(lineA?.unitsPerHour ?? 0),
    halfProduction: formatUnits((lineA?.unitsPerHour ?? 0) / 2),
    premiumStart: timeAt(premium?.[0]),
    premiumEnd: timeAt(premium?.[1]),
    orderEnd: timeAt(lineC?.endMinute),
    orderRate: formatUnits(lineC?.unitsPerHour ?? 0),
    orderExampleUnits: formatUnits(2 * (lineC?.unitsPerHour ?? 0)),
    overageExampleDemand: formatPower(contract + overageThreshold + exampleUpper),
    overageExampleExcess: formatPower(overageThreshold + exampleUpper),
    overageThreshold: formatPower(overageThreshold),
    overageExampleUpper: formatPower(exampleUpper),
  }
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
      id, title: dialogue.title, visual: dialogue.visual,
      dialogue: {
        ...dialogue,
        paragraphs: dialogue.paragraphs.map((paragraph) => formatCopy(paragraph, values)),
        takeaway: dialogue.takeaway.map((line) => formatCopy(line, values)),
      },
      finalStatePatch: {
        models: new Set(models), markers: new Set(markers), focus, highlight, showWire: line, split, chart,
      },
    }
  })
}

export type PrologueFrame = ReturnType<typeof createPrologue>[number]['finalStatePatch']
export type PrologueStep = ReturnType<typeof createPrologue>[number]
