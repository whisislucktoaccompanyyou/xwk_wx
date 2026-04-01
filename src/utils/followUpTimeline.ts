import type { CourseNode } from '@/types'

/** 与旧版 FOLLOW_UP_MONTH_OFFSETS 一致 */
export const FOLLOW_UP_MONTH_OFFSETS: Record<string, number> = {
  'follow-up-1m': 1,
  'follow-up-3m': 3,
  'follow-up-6m': 6,
  'follow-up-12m': 12,
}

export function addMonthsToDate(dateStr: string, months: number): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return ''
  d.setMonth(d.getMonth() + months)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export type FollowUpSubNode = CourseNode & { date: string }

export function buildFollowUpSubNodesWithDates(
  baseNodes: CourseNode[],
  admissionScheduledAt: string | null | undefined
): FollowUpSubNode[] {
  if (!admissionScheduledAt) {
    return baseNodes.map(n => ({ ...n, date: '' }))
  }
  return baseNodes.map(n => {
    const offset = FOLLOW_UP_MONTH_OFFSETS[n.key]
    return {
      ...n,
      date: offset ? addMonthsToDate(admissionScheduledAt.slice(0, 10), offset) : '',
    }
  })
}

const SUB_ORDER = ['follow-up-1m', 'follow-up-3m', 'follow-up-6m', 'follow-up-12m'] as const

/** 与旧版 fuSubStatus 一致 */
export function computeFuSubStatus(
  subNodeKey: string,
  currentCourseNode: string,
  currentMainStage: number
): 'done' | 'active' | 'future' {
  if (currentMainStage < 6) return 'future'
  const order = [...SUB_ORDER]
  const curIdx = order.indexOf(currentCourseNode as (typeof SUB_ORDER)[number])
  const subIdx = order.indexOf(subNodeKey as (typeof SUB_ORDER)[number])
  if (subIdx < 0) return 'future'
  if (curIdx < 0) return subIdx === 0 ? 'active' : 'future'
  if (subIdx < curIdx) return 'done'
  if (subIdx === curIdx) return 'active'
  return 'future'
}
