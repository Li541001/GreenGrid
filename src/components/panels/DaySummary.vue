<script setup lang="ts">
import { computed } from 'vue'
import { formatGameTime, formatMoney, formatPower, formatRate, formatUnits, periodNames } from '../../app/format'
import type { LevelConfig } from '../../content/levels/schema'
import type { Forecast } from '../../game/missions/forecast'
import type { GameSnapshot } from '../../game/controller/gameController'
import { evaluateDay, referenceFor } from '../../game/missions/levelResults'
import type { DispatchReview } from '../../game/missions/dispatchReview'
import type { Tariff } from '../../simulation/economics'
import type { DemandWindow } from '../../simulation/economics/demandMeter'
import type { LoadSample } from '../../simulation/types'
import OperationsChart from '../charts/OperationsChart.vue'

const props = defineProps<{
  level: LevelConfig; snapshot: GameSnapshot; tariff: Tariff; forecast: Forecast;
  load: readonly LoadSample[]; demand: readonly DemandWindow[]
  review: DispatchReview
}>()
defineEmits<{ retry: []; menu: [] }>()
const result = computed(() => evaluateDay(props.level, props.snapshot))
const overagePeak = computed(() => props.demand.reduce<DemandWindow | undefined>((peak, window) => {
  if (window.gridKW <= props.tariff.contractKW + props.level.scoring.tolerance) return peak
  return !peak || peak.gridKW < window.gridKW ? window : peak
}, undefined))
const displayedPeriods = computed(() => [...new Set(props.tariff.schedule.map(({ period }) => period))])
const difference = computed(() => result.value.baseline === undefined ? null
  : Math.round((props.snapshot.billing.estimatedDailyNetNTD - result.value.baseline) * 100) / 100)
const comparison = computed(() => referenceFor(props.level))
const demandActions = computed(() => props.review.reductions
  .filter((row) => row.beforeKW > props.tariff.contractKW && row.afterKW < row.beforeKW)
  .map((row) => {
    const index = Math.floor(row.time / props.tariff.demandWindowSeconds)
    return { ...row, actualWindowKW: props.demand[index]?.gridKW, baselineWindowKW: props.forecast.demand[index]?.gridKW }
  }))
const orderBreakdown = computed(() => displayedPeriods.value.map((period) => ({
  period, units: props.review.orderByPeriod[period], rate: props.tariff.effectiveRate(period),
})))
const cheapOrder = computed(() => orderBreakdown.value.filter(({ units }) => units > 1e-6).sort((a, b) => a.rate - b.rate)[0])
const priceActions = computed(() => {
  const cheap = cheapOrder.value
  if (!cheap) return []
  return props.review.reductions.filter((row) => row.ids.includes('C') &&
    props.tariff.effectiveRate(row.period) > cheap.rate + 1e-6)
})
const bestSchedule = computed(() => {
  const ref = comparison.value?.referenceSchedule ?? []
  const start = Math.min(...props.level.lines.map((line) => line.startMinute))
  const finish = Math.max(...props.level.lines.map((line) => line.endMinute))
  return ref.flatMap((slot, index) => {
    const from = Math.max(start, slot.minute)
    const to = Math.min(finish, ref[index + 1]?.minute ?? finish)
    return from < to ? [{ from, to, settings: slot.u }] : []
  })
})
</script>

<template>
  <section class="day-summary card" aria-labelledby="summary-title" tabindex="-1">
    <header class="summary-heading">
      <div>
        <p class="eyebrow">24:00 營運結算</p>
        <h2 id="summary-title">今日營運結束</h2>
        <p class="summary-message">{{ result.passed ? '已達成生產門檻' : '未達生產門檻' }}</p>
      </div>
      <div class="result-rating" v-if="result.score !== null">
        <span class="result-stars" :aria-label="result.stars + ' 星'">{{ '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) }}</span>
        <strong data-testid="result-score">{{ result.grade }} 級 · {{ result.score }} 分</strong>
      </div>
      <div v-else class="result-rating"><strong>{{ result.passed ? '評分待校準' : '未通關' }}</strong></div>
    </header>
    <div class="profit-summary">
      <div><span>今日估算淨收益</span><strong data-testid="final-profit">NT$ {{ formatMoney(snapshot.billing.estimatedDailyNetNTD) }}</strong></div>
      <div v-if="result.baseline !== undefined"><span>基準策略</span><strong>NT$ {{ formatMoney(result.baseline) }}</strong></div>
      <div v-if="difference !== null"><span>較基準</span><strong>{{ difference >= 0 ? '+' : '−' }}NT$ {{ formatMoney(Math.abs(difference)) }}</strong></div>
    </div>
    <div class="summary-columns">
      <div>
        <h3>產量與電費</h3>
        <dl class="device-facts summary-facts">
          <div><dt>總產量</dt><dd>{{ formatUnits(snapshot.production.totalUnits) }} / {{ formatUnits(level.objectives.minTotalUnits) }}</dd></div>
          <div v-for="line in level.lines" :key="line.id"><dt>產線 {{ line.id }}</dt><dd>{{ formatUnits(snapshot.production.produced[line.id]) }} <span>單位</span></dd></div>
          <div><dt>C 訂單未完成量</dt><dd>{{ formatUnits(snapshot.production.remainingOrder.C) }} <span>單位</span></dd></div>
          <div><dt>累計購電</dt><dd>{{ formatUnits(snapshot.billing.totalKWh) }} <span>kWh</span></dd></div>
          <div><dt>生產貢獻</dt><dd>NT$ {{ formatMoney(snapshot.production.contributionNTD) }}</dd></div>
          <div><dt>流動電費</dt><dd>NT$ {{ formatMoney(snapshot.billing.adjustedEnergyNTD) }}</dd></div>
          <div><dt>基本電費（日均）</dt><dd>NT$ {{ formatMoney(snapshot.billing.basicDailyNTD) }}</dd></div>
          <div><dt>超約費（日均）</dt><dd>NT$ {{ formatMoney(snapshot.billing.overageDailyNTD) }}</dd></div>
        </dl>
      </div>
      <div>
        <h3>全天用電與需量</h3>
        <OperationsChart :tariff="tariff" :forecast="forecast.load" :load="load" :time="snapshot.simSec" />
        <dl class="device-facts summary-facts">
          <div v-for="period in displayedPeriods" :key="period">
            <dt>{{ periodNames[period] }}最高需量</dt><dd>{{ formatPower(snapshot.demand.periodMaxKW[period]) }} <span>kW</span></dd>
          </div>
          <div v-if="overagePeak">
            <dt>最大超約時窗</dt><dd>{{ formatGameTime(overagePeak.simSec) }} · {{ periodNames[overagePeak.period] }}
              <span>{{ formatPower(overagePeak.gridKW - tariff.contractKW) }} kW 超約</span>
            </dd>
          </div>
        </dl>
      </div>
    </div>
    <ul class="result-feedback">
      <li v-if="result.missedTotal">總產量尚差 {{ formatUnits(result.progress.totalGap) }} 單位。</li>
      <li v-for="line in result.missedLines" :key="line.id">產線 {{ line.id }} 尚差 {{ formatUnits(line.gap) }} 單位，可以提早安排在離峰或半尖峰生產。</li>
      <li v-if="result.interrupted">冷藏供電未達全天供電條件。</li>
      <li v-if="overagePeak">回看 {{ formatGameTime(overagePeak.simSec) }} 的用電，評估這個時窗有哪些產線可以減載。</li>
    </ul>
    <section class="strategy-review" aria-label="本次調度分析">
      <h3>你的調度怎麼影響用電</h3>
      <div class="strategy-block">
        <h4>需量反應｜高負載時減載</h4>
        <p>在高負載時降低可調產線的功率，能壓低該段 15 分鐘平均需量。能否省下超約費，要看一天內各時段的最高需量。</p>
        <ul v-if="demandActions.length" class="review-actions" tabindex="0" aria-label="實際高負載減載操作">
          <li v-for="row in demandActions" :key="row.time">
            <strong>{{ formatGameTime(row.time, true) }} · {{ row.ids.join('、') }}</strong>
            減載，整廠瞬時購電由 {{ formatPower(row.beforeKW) }} 降至 {{ formatPower(row.afterKW) }} kW。
            <span v-if="row.actualWindowKW !== undefined && row.baselineWindowKW !== undefined">
              這一窗實際 {{ formatPower(row.actualWindowKW) }} kW，基準 {{ formatPower(row.baselineWindowKW) }} kW。
            </span>
          </li>
        </ul>
        <p v-else>這次沒有在瞬時購電超過契約容量時手動減載。可回看基準曲線的高點，提早降低 C 的運轉比例。</p>
      </div>
      <div class="strategy-block">
        <h4>時間電價套利｜把可延後的訂單安排到低價時段</h4>
        <p>完成相同的 C 訂單時，將用電從高價時段移到低價時段，可以節省流動電費。仍需保留足夠工時達到產量門檻。</p>
        <dl class="review-production">
          <div v-for="row in orderBreakdown" :key="row.period">
            <dt>{{ periodNames[row.period] }} C 產量 · {{ formatRate(row.rate) }} 元／度</dt><dd>{{ formatUnits(row.units) }} 單位</dd>
          </div>
        </dl>
        <ul v-if="priceActions.length && cheapOrder" class="review-actions" tabindex="0" aria-label="實際高價時段減載操作">
          <li v-for="row in priceActions" :key="row.time">
            <strong>{{ formatGameTime(row.time, true) }} · {{ periodNames[row.period] }}</strong>
            你在這段降低 C 的功率，並有訂單量在較便宜的{{ periodNames[cheapOrder.period] }}完成。
            同樣一度電若由這段移往{{ periodNames[cheapOrder.period] }}，流動電費可少 NT$ {{ formatRate(tariff.effectiveRate(row.period) - cheapOrder.rate) }}。
          </li>
        </ul>
        <p v-else>本次沒有辨識到「高價時段手動減載 C，低價時段有完成 C」的組合。自動完工停機或班次結束會另外反映在各時段產量。</p>
      </div>
    </section>
    <section v-if="comparison" class="optimal-plan" aria-labelledby="optimal-title">
      <header>
        <h3 id="optimal-title">公布本關最優解</h3>
        <strong>淨收益 NT$ {{ formatMoney(comparison.reference.profit) }}</strong>
      </header>
      <p>以下為本關模型下的一套最優排程。優先保留即時產線 A、B 的生產，調整 C 的比例來兼顧最低產量、需量和分時電價。</p>
      <table>
        <thead><tr><th scope="col">時段</th><th v-for="line in level.lines" :key="line.id" scope="col">產線 {{ line.id }}</th></tr></thead>
        <tbody>
          <tr v-for="slot in bestSchedule" :key="slot.from">
            <th scope="row">{{ formatGameTime(slot.from * 60) }}–{{ formatGameTime(slot.to * 60) }}</th>
            <td v-for="(value, index) in slot.settings" :key="index">{{ formatUnits(value * 100) }}%</td>
          </tr>
        </tbody>
      </table>
      <p>此排程較基準增加 NT$ {{ formatMoney(comparison.reference.profit - comparison.baseline.profit) }} 淨收益，超約日均費少 NT$ {{ formatMoney(comparison.baseline.overageDaily - comparison.reference.overageDaily) }}。</p>
    </section>
    <p class="billing-note">基本電費與超約費以本日作為代表日，按 {{ level.tariff.allocationDays }} 天分攤。</p>
    <div class="summary-actions">
      <button class="quiet-button" type="button" @click="$emit('menu')">返回主選單</button>
      <button class="primary-button" type="button" @click="$emit('retry')">重新開始</button>
    </div>
  </section>
</template>
