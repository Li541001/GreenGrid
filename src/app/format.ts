const units = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 1 })
const power = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 3 })
const rate = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 5 })
const money = new Intl.NumberFormat('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const formatUnits = (value: number) => units.format(value)
export const formatPower = (value: number) => power.format(value)
export const formatRate = (value: number) => rate.format(value)
export const formatMoney = (value: number) => money.format(value)

export function formatGameTime(second: number, showSeconds = false) {
  const hours = Math.floor(second / 3600)
  const minutes = Math.floor(second / 60) % 60
  const parts = showSeconds ? [hours, minutes, Math.floor(second) % 60] : [hours, minutes]
  return parts.map((part) => String(part).padStart(2, '0')).join(':')
}

export const periodNames = { peak: '尖峰', semi: '半尖峰', satSemi: '週六半尖峰', off: '離峰' }
