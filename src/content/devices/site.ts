import type { LevelConfig } from '../levels/schema'

interface DeviceFields {
  name: string
  role: string
  description: string
}

type SiteDevice = DeviceFields & (
  | { kind: 'grid' | 'switch' | 'boundary' | 'meter' | 'transformer' | 'pcc' | 'factory' }
  | { kind: 'fixedLoad'; load: LevelConfig['fixedLoads'][number] }
  | { kind: 'flexLoad'; line: LevelConfig['lines'][number] }
)

export type { SiteDevice }

const infrastructure = {
  grid: {
    kind: 'grid', name: '台電配電饋線', role: '外部供電',
    description: '食品加工廠向台電購電。所有設備接在同一條市電供電路徑上。',
  },
  switch: {
    kind: 'switch', name: '台電側開關', role: '供電端設備',
    description: '位於本案場責任分界的上游。此開關用於說明供電路徑。',
  },
  boundary: {
    kind: 'boundary', name: '責任分界點', role: '產權與維護分界',
    description: '本案場的責任分界設在台電側開關的負荷側。它用來區分台電與工廠的設備產權、施工及維護責任。計費電表及其附屬設備仍屬台電。',
  },
  meter: {
    kind: 'meter', name: '高壓計費電表', role: '計費邊界',
    description: '計量工廠向台電購買的電量，以及各時段的 15 分鐘平均需量。表前和表後以此計費電表區分。',
  },
  transformer: {
    kind: 'transformer', name: '用戶變壓器', role: '工廠受電設備',
    description: '將受電端電壓轉換為工廠設備使用的電壓。',
  },
  pcc: {
    kind: 'pcc', name: '預定 PCC', role: '表後連接介面',
    description: '這是預留給未來表後微電網的共同連接點。它代表電氣介面；相關開關用於執行解聯和併網。',
  },
  factory: {
    kind: 'factory', name: '新店食品加工廠', role: '工廠 AC 匯流排',
    description: '供電由此分配到冷藏、基礎設備以及三條獨立產線。',
  },
} satisfies Record<string, SiteDevice>

const supplyRoute = ['grid', 'switch', 'boundary', 'meter', 'transformer', 'pcc', 'factory'] as const

export function createSite(level: LevelConfig) {
  const devices: Record<string, SiteDevice> = { ...infrastructure }
  const branches = [...level.fixedLoads.map(({ id }) => id), ...level.lines.map(({ id }) => id)]

  for (const load of level.fixedLoads) {
    devices[load.id] = {
      kind: 'fixedLoad', name: load.name, role: '全天固定負載', load,
      description: load.id === 'cold'
        ? '冷凍冷藏設備全天供電，維持食品安全。'
        : '照明與基礎設備維持工廠運作，全天供電。',
    }
  }

  for (const line of level.lines) {
    devices[line.id] = {
      kind: 'flexLoad', name: line.name, role: line.mode === 'instant' ? '即時生產' : '可延後訂單', line,
      description: line.mode === 'instant'
        ? '生產時段內可連續調整功率。調低功率會一併降低當時的產量與生產貢獻。'
        : '可將訂單安排至其他生產時段。完成訂單總量後，產線會自動停機。',
    }
  }

  return {
    devices,
    edges: [
      ...supplyRoute.slice(1).map((to, index) => ({ from: supplyRoute[index], to })),
      ...branches.map((to) => ({ from: 'factory', to })),
    ].map(({ from, to }) => ({ id: from + '-' + to, from, to, kind: 'ac' as const, enabled: true })),
  }
}

export type Site = ReturnType<typeof createSite>
