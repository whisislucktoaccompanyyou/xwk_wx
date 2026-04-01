/** 入院日（本地日历）+ 3 天，当天 18:00 起开放出院选择（与旧版 Vue 一致） */
export function computeDischargePromptAtMs(admissionIso: string): number | null {
  const d = new Date(admissionIso)
  if (Number.isNaN(d.getTime())) return null
  const t = new Date(d)
  t.setDate(t.getDate() + 3)
  t.setHours(18, 0, 0, 0)
  return t.getTime()
}

export function formatDischargePromptLabel(ms: number): string {
  const d = new Date(ms)
  const m = d.getMonth() + 1
  const day = d.getDate()
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${m}月${day}日 ${h}:${min}`
}
