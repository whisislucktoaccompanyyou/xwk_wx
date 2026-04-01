import Taro from '@tarojs/taro'

/** Convert design-width px to responsive unit (rem for H5, rpx for mini program) */
export const px = (n: number): string => Taro.pxTransform(n)

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${formatDate(d)} ${h}:${min}`
}

/** 与旧版 formatDateTimeISO 一致，用于展示预约/咨询时间 */
export function formatDateTimeISO(date: Date | string): string {
  return formatDateTime(date)
}

/** 与旧版 formatDisplayDate 一致：如「3月26日 周四」 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return ''
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`
}

export function parseConsultScheduleParts(iso: string): { time: string; date: string; weekday: string } | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return {
    time: `${h}:${min}`,
    date: `${d.getMonth() + 1}月${d.getDate()}日`,
    weekday: weekdays[d.getDay()],
  }
}

/** NutUI Calendar onConfirm 返回的是数组 [year, month, day, ...], 此函数提取为 YYYY-MM-DD */
export function extractCalendarDate(v: unknown): string {
  if (Array.isArray(v) && v.length >= 3) return `${v[0]}-${v[1]}-${v[2]}`
  if (typeof v === 'string' && v) return v
  return ''
}

export function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 11) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export function getTodayKey(): string {
  return formatDate(new Date())
}
