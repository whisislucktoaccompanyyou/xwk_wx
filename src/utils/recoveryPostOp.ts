/** 术后时间轴：以出院日/阶段开始日为第 1 天推算（与旧版 Vue 一致） */

export function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function getDischargeDateFromUser(backendStageStartDate: string | null | undefined): Date {
  if (backendStageStartDate) {
    return new Date(`${backendStageStartDate}T12:00:00`)
  }
  return new Date()
}

export function computeCurrentPostOpDay(dischargeDate: Date): number {
  const discharge = startOfLocalDay(dischargeDate)
  const today = startOfLocalDay(new Date())
  const diffDays = Math.round((today.getTime() - discharge.getTime()) / 86400000)
  return Math.max(1, diffDays + 1)
}

export function formatMonthDayCn(d: Date): string {
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function dischargeDayToCalendarDate(dischargeBase: Date, day: number): string {
  const base = startOfLocalDay(dischargeBase)
  const out = new Date(base)
  out.setDate(out.getDate() + day - 1)
  return formatMonthDayCn(out)
}

export interface RecoveryTimelineBaseNode {
  day: number
  label: string
  type: string
  route: string
  reviewKey?: string
}

export const recoveryTimelineAllBase: RecoveryTimelineBaseNode[] = [
  { day: 3, label: '术后换药', type: 'bandage', route: '' },
  { day: 6, label: '术后换药', type: 'bandage', route: '' },
  { day: 9, label: '术后换药', type: 'bandage', route: '' },
  { day: 14, label: '拆线', type: 'stitch', route: '' },
  { day: 31, label: '1个月线下复查', type: 'review', route: '' },
  { day: 92, label: '3个月随访', type: 'review', route: '', reviewKey: 'follow-up-3m' },
  { day: 184, label: '6个月随访', type: 'review', route: '', reviewKey: 'follow-up-6m' },
]

export interface RecoveryTimelineNode extends RecoveryTimelineBaseNode {
  fixedDate?: string
  done: boolean
}

/** 术后康复阶段：过滤带 reviewKey 的节点（与 Vue isRecoveryLike 分支一致） */
export function buildRecoveryTimeline(discharge: Date, filterReviewKeys: boolean): RecoveryTimelineNode[] {
  const cur = computeCurrentPostOpDay(discharge)
  const withDates = recoveryTimelineAllBase.map(n => ({
    ...n,
    fixedDate: n.type === 'review' ? dischargeDayToCalendarDate(discharge, n.day) : undefined,
    done: cur >= n.day,
  }))
  if (filterReviewKeys) {
    return withDates.filter(n => !n.reviewKey)
  }
  return withDates
}
