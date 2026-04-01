/** 与旧版 reviewReminders + activeReviewReminders 一致 */

export interface ReviewReminderDef {
  targetDay: number
  label: string
  tags: string[]
  advanceDays: number[]
  stages: string[]
}

export const reviewReminders: ReviewReminderDef[] = [
  {
    targetDay: 31,
    label: '1个月线下复查',
    tags: ['胸部CT', '血常规', '肿瘤标志物'],
    advanceDays: [7, 3, 1],
    stages: ['postoperative-recovery'],
  },
  {
    targetDay: 92,
    label: '3个月随访',
    tags: ['胸部CT', '肺功能检查'],
    advanceDays: [7, 3, 1],
    stages: ['follow-up-3m'],
  },
  {
    targetDay: 184,
    label: '6个月随访',
    tags: ['胸部CT', '血常规', '肿瘤标志物', '肝肾功能'],
    advanceDays: [7, 3, 1],
    stages: ['follow-up-6m'],
  },
]

export interface ActiveReviewReminder {
  title: string
  desc: string
  tags: string[]
  daysLeft: number
  urgency: 'urgent' | 'soon' | 'normal'
}

interface Params {
  currentPostOpDay: number
  currentCourseNode: string
  isRecoveryLikeStage: boolean
}

export function computeActiveReviewReminders(p: Params): ActiveReviewReminder[] {
  const day = p.currentPostOpDay
  const node = p.currentCourseNode
  const results: ActiveReviewReminder[] = []

  const stageKey = p.isRecoveryLikeStage
    ? node === 'follow-up-1m'
      ? 'follow-up-1m'
      : 'postoperative-recovery'
    : node

  for (const r of reviewReminders) {
    if (!r.stages.includes(stageKey)) continue
    const daysLeft = r.targetDay - day
    if (daysLeft < 0 || daysLeft > 7) continue

    let urgency: ActiveReviewReminder['urgency'] = 'normal'
    let title = ''
    let desc = ''

    if (daysLeft === 0) {
      urgency = 'urgent'
      title = `今天是${r.label}日`
      desc = '请携带以下检查资料前往医院复查'
    } else if (daysLeft === 1) {
      urgency = 'urgent'
      title = `明天进行${r.label}`
      desc = '请提前准备好相关证件和既往检查资料'
    } else if (daysLeft <= 3) {
      urgency = 'soon'
      title = `${r.label}即将到来`
      desc = `还有${daysLeft}天，请提前预约挂号并准备复查资料`
    } else {
      urgency = 'normal'
      title = `${r.label}提醒`
      desc = `距离复查还有${daysLeft}天，请留意时间安排`
    }

    results.push({ title, desc, tags: r.tags, daysLeft, urgency })
  }
  return results
}
