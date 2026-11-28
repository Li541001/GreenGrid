import { z } from 'zod'

export const periodSchema = z.enum(['peak', 'semi', 'satSemi', 'off'])
const minute = z.int().min(0).max(1440)
const positive = z.number().positive()
const nonnegative = z.number().nonnegative()
const id = z.string().min(1)
const ratio = z.number().min(0).max(1)
const monthDaySchema = z.string().refine((value) => z.iso.date().safeParse('2000-' + value).success)
const percent = z.number().min(0).max(100)
const dateSchema = z.iso.date()
const periodSlot = z.tuple([minute, minute, periodSchema])
const numericSlot = z.tuple([minute, minute, nonnegative])
const contractValues = z.object({
  regular: nonnegative, semi: nonnegative, satSemi: nonnegative, off: nonnegative,
})

function coversDay(slots: ReadonlyArray<readonly [number, number, unknown]>) {
  let end = 0
  for (const [start, next] of slots) {
    if (start !== end || next <= start) return false
    end = next
  }
  return end === 1440
}

const periodDay = z.array(periodSlot).refine(coversDay, 'Tariff periods must cover the day without gaps')
const dailyRates = z.object({ peak: positive.nullable(), semi: positive, satSemi: positive, off: positive })
const tariffSchema = z.object({
  id,
  effectiveFrom: dateSchema,
  historicalSnapshotEndExclusive: dateSchema,
  voltageKV: positive,
  industryCode: id,
  industryName: id,
  industryAdjustmentFactor: positive,
  industryEligibility: id,
  taxIncluded: z.literal(true),
  powerFactor: ratio,
  meterSide: z.literal('high-voltage'),
  summerStart: monthDaySchema,
  summerEndInclusive: monthDaySchema,
  dayKind: z.enum(['weekday', 'saturday', 'offDay']),
  holidayOverride: z.boolean(),
  ratesNTDPerKWh: z.object({ summer: dailyRates, nonSummer: dailyRates }),
  periods: z.object({
    summerWeekday: periodDay, summerSaturday: periodDay,
    nonSummerWeekday: periodDay, nonSummerSaturday: periodDay, offDay: periodDay,
  }),
  basicMonthlyNTDPerKW: z.object({ summer: contractValues, nonSummer: contractValues }),
  contractKW: contractValues,
  demandWindowSeconds: z.literal(900),
  overageOrder: z.tuple([z.literal('peak'), z.literal('semi'), z.literal('satSemi'), z.literal('off')]),
  overageThresholdRatio: ratio,
  overageMultipliers: z.tuple([positive, positive]),
  allocationDays: z.int().positive(),
  allocationMode: z.literal('representative-day-assumed-monthly-peaks'),
  allowExport: z.literal(false),
})

const lineFields = {
  id,
  name: id,
  ratedKW: positive,
  unitsPerHour: positive,
  marginPerUnit: nonnegative,
  marginOverrides: z.array(numericSlot).optional(),
  startMinute: minute,
  endMinute: minute,
  initialRatio: ratio,
}

const lineSchema = z.discriminatedUnion('mode', [
  z.object({ ...lineFields, mode: z.literal('instant') }),
  z.object({ ...lineFields, mode: z.literal('backlog'), orderUnits: positive }),
]).refine((line) => line.startMinute < line.endMinute && (line.marginOverrides ?? [])
  .every(([start, end], index, slots) => start >= line.startMinute && end <= line.endMinute &&
    start < end && (index === 0 || slots[index - 1][1] <= start)),
'Production and margin windows must be ordered and inside the shift')

export const levelSchema = z.object({
  schemaVersion: z.literal(1),
  levelConfigVersion: id,
  id: z.literal('level01'),
  title: id,
  subtitle: id,
  status: z.literal('provisional-playtest'),
  location: id,
  date: dateSchema,
  timezone: z.literal('Asia/Taipei'),
  durationGameSeconds: z.literal(86_400),
  clock: z.object({
    baseGameSecondsPerRealSecond: z.literal(96),
    tickGameSeconds: z.literal(1),
    speeds: z.tuple([z.literal(0), z.literal(0.75), z.literal(1), z.literal(1.5), z.literal(1.875), z.literal(3)]),
    defaultSpeed: z.literal(1),
    pauseWhenHidden: z.literal(true),
  }),
  camera: z.object({
    type: z.literal('orthographic'),
    elevationDeg: positive.max(89),
    azimuthDeg: z.number(),
    panOnDrag: z.literal(true),
    zoomRequiresCtrl: z.literal(true),
    rotateEnabled: z.literal(false),
    dragThresholdPx: positive,
  }),
  tariff: tariffSchema,
  fixedLoads: z.array(z.object({
    id, name: id, ratedKW: positive, controllable: z.literal(false),
    profile: z.array(numericSlot).refine(coversDay, 'Load profile must cover the day without gaps'),
  })).min(1),
  lines: z.array(lineSchema).min(1),
  objectives: z.object({
    minTotalUnits: nonnegative, minUnitsByLine: z.record(id, nonnegative),
    criticalSupplyRequired: z.literal(true), optimize: z.literal('netProfit'),
  }),
  events: z.array(z.object({ id, minute, message: id, pauseOnFirstPlay: z.boolean().optional() })).min(1),
  scoring: z.object({
    mode: z.literal('profit-normalized-if-pass'), baselineStrategy: z.literal('all-on-until-order-cap'),
    referenceFile: z.literal('reference_results.json'),
    grades: z.object({ S: percent, A: percent, B: percent, C: percent, D: percent }),
    stars: z.object({ 3: percent, 2: percent, 1: percent }),
    tolerance: positive,
  }),
  tutorial: z.object({
    script: id, steps: z.array(id).min(1), pauseSimulation: z.literal(true), canSkip: z.literal(true),
  }),
  futureFeatures: z.array(id),
}).superRefine((level, ctx) => {
  const devices = [...level.fixedLoads, ...level.lines].map((device) => device.id)
  if (new Set(devices).size !== devices.length) {
    ctx.addIssue({ code: 'custom', path: ['lines'], message: 'Device IDs must be unique' })
  }
  if (level.date < level.tariff.effectiveFrom || level.date >= level.tariff.historicalSnapshotEndExclusive) {
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Level date is outside the tariff snapshot' })
  }
  if (Object.keys(level.objectives.minUnitsByLine).some((lineId) =>
    !level.lines.some((line) => line.id === lineId))) {
    ctx.addIssue({ code: 'custom', path: ['objectives', 'minUnitsByLine'], message: 'Unknown production line' })
  }
  if (new Set(level.events.map((event) => event.id)).size !== level.events.length ||
    level.events.some((event, index) => index > 0 && event.minute < level.events[index - 1].minute)) {
    ctx.addIssue({ code: 'custom', path: ['events'], message: 'Event IDs must be unique and times ordered' })
  }
})

export type LevelConfig = z.infer<typeof levelSchema>

const referenceTotals = z.object({
  profit: z.number(), revenue: nonnegative, kWh: nonnegative, energyCost: nonnegative,
  basicCost: nonnegative, overageMonthly: nonnegative, overageDaily: nonnegative,
  demand: z.partialRecord(periodSchema, nonnegative), production: z.array(nonnegative),
})

export function parseReferenceResults(source: unknown, level: LevelConfig) {
  const lineCount = level.lines.length
  return z.object({
    levelConfigVersion: z.literal(level.levelConfigVersion),
    tariffVersion: z.literal(level.tariff.id),
    note: id,
    baseline: referenceTotals.refine((row) => row.production.length === lineCount),
    reference: referenceTotals.refine((row) => row.production.length === lineCount),
    referenceSchedule: z.array(z.object({
      minute,
      u: z.array(ratio).length(lineCount),
    })).min(1).refine((schedule) => schedule[0].minute === 0 && schedule.every(({ minute }, index) =>
      minute * 60 < level.durationGameSeconds &&
      (minute * 60) % level.tariff.demandWindowSeconds === 0 &&
      (index === 0 || schedule[index - 1].minute < minute)),
    'Reference schedule must start at midnight and follow demand windows in order'),
  }).parse(source)
}
