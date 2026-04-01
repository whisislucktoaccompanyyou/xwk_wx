/**
 * 权益版本（与后端 EntitlementTier 一致）
 * 对比表为全量展示；业务拦截仅处理 appointment_video / appointment_in_person。
 */

export const ENTITLEMENT_TIER_KEYS = ['starter', 'care', 'comfort', 'premium'] as const

export type EntitlementTierKey = (typeof ENTITLEMENT_TIER_KEYS)[number]

export const ENTITLEMENT_TIER_LABELS: Record<EntitlementTierKey, string> = {
  starter: '体验版',
  care: '关怀版',
  comfort: '安心版',
  premium: '无忧版',
}

export const ENTITLEMENT_TIER_OPTIONS: { key: EntitlementTierKey; label: string; recommend: boolean }[] = [
  { key: 'starter', label: '体验版', recommend: false },
  { key: 'care', label: '关怀版', recommend: false },
  { key: 'comfort', label: '安心版', recommend: true },
  { key: 'premium', label: '无忧版', recommend: false },
]

export const ENTITLEMENT_TIER_HINTS: Record<EntitlementTierKey, { main: string; sub: string }> = {
  starter: { main: '免费', sub: '默认体验，视频问诊预约 0 次/月' },
  care: { main: '关怀版', sub: '含 1 次/月视频问诊等' },
  comfort: { main: '安心版', sub: '含线下面诊与更多权益' },
  premium: { main: '无忧版', sub: '全量权益（含多轮视频等）' },
}

export interface EntitlementCompareRow {
  key: string
  label: string
  cells: Record<EntitlementTierKey, string>
}

export const ENTITLEMENT_COMPARE_ROWS: EntitlementCompareRow[] = [
  {
    key: 'appointment_video',
    label: '视频问诊预约',
    cells: { starter: '0次/月', care: '1次/月', comfort: '3次/月', premium: '5次/月' },
  },
  {
    key: 'appointment_in_person',
    label: '面诊预约',
    cells: { starter: '—', care: '—', comfort: '3次/月', premium: '5次/月' },
  },
  {
    key: 'report_ai_analysis',
    label: 'AI报告解读',
    cells: { starter: '无限', care: '无限', comfort: '无限', premium: '无限' },
  },
  {
    key: 'patient_qa',
    label: 'AI问答',
    cells: { starter: '无限', care: '无限', comfort: '无限', premium: '无限' },
  },
  {
    key: 'chemo_regimen_view',
    label: '化疗方案查看',
    cells: { starter: '—', care: '—', comfort: '✓', premium: '✓' },
  },
  {
    key: 'stage_ai_summary',
    label: '阶段AI总结',
    cells: { starter: '—', care: '—', comfort: '2次/月', premium: '10次/月' },
  },
  {
    key: 'priority_notification',
    label: '专属通知提醒',
    cells: { starter: '—', care: '—', comfort: '✓', premium: '✓' },
  },
  {
    key: 'video_transcription',
    label: '视频转写回放',
    cells: { starter: '—', care: '—', comfort: '—', premium: '✓' },
  },
  {
    key: 'video_multi_round',
    label: '多轮视频问诊',
    cells: { starter: '—', care: '—', comfort: '—', premium: '✓' },
  },
]
