import type { CourseNode } from '@/types'

export const COURSE_NODES: CourseNode[] = [
  { key: 'online-consultation', label: '诊断前', date: '', stageName: '诊断前', summary: '上传检查资料并完成线上视频咨询，获取初步诊断意见。', progress: 15, keyTaskCount: 3, riskLevel: 'low', goal: '完成资料上传与视频咨询', stageIndex: 0 },
  { key: 'preoperative-prep', label: '术前准备', date: '', stageName: '术前准备', summary: '申请入院时间、完成预康复训练与打卡、观看宣教视频。', progress: 42, keyTaskCount: 4, riskLevel: 'medium', goal: '按计划完成术前准备', stageIndex: 2 },
  { key: 'surgery', label: '入院手术', date: '', stageName: '入院手术', summary: '查看手术时间安排，观看入院宣教视频，等待手术。', progress: 55, keyTaskCount: 2, riskLevel: 'medium', goal: '顺利完成入院手术', stageIndex: 3 },
  { key: 'postoperative-recovery', label: '术后康复', date: '', stageName: '术后康复', summary: '康复视频预约、术后不适症状反馈、每日康复记录。', progress: 68, keyTaskCount: 3, riskLevel: 'medium', goal: '连续打卡并维持康复节奏', stageIndex: 4 },
  { key: 'chemoradiotherapy', label: '放化疗', date: '', stageName: '放化疗', summary: '按医嘱进行放化疗治疗，定期复查评估效果。', progress: 50, keyTaskCount: 2, riskLevel: 'high', goal: '按疗程完成放化疗', stageIndex: 5 },
  { key: 'follow-up', label: '康复随访', date: '', stageName: '康复随访', summary: '定期复查影像与实验室指标，评估恢复趋势。', progress: 80, keyTaskCount: 2, riskLevel: 'low', goal: '按时完成复查并制定长期随访计划', stageIndex: 6 },
  { key: 'follow-up-1m', label: '1个月线下复查', date: '', stageName: '1个月线下复查', summary: '复查影像与实验室指标，评估恢复趋势和后续计划。', progress: 82, keyTaskCount: 2, riskLevel: 'low', goal: '按时完成首次复查并复盘恢复效果', stageIndex: 6, parentKey: 'follow-up' },
  { key: 'follow-up-3m', label: '3个月随访', date: '', stageName: '3个月随访', summary: '评估长期恢复质量，确认复查间隔和生活方式计划。', progress: 90, keyTaskCount: 2, riskLevel: 'low', goal: '巩固恢复效果并优化长期管理', stageIndex: 6, parentKey: 'follow-up' },
  { key: 'follow-up-6m', label: '6个月随访', date: '', stageName: '6个月随访', summary: '完成关键节点复查，评估是否进入稳定随访周期。', progress: 95, keyTaskCount: 1, riskLevel: 'low', goal: '完成半年评估并制定长期随访计划', stageIndex: 6, parentKey: 'follow-up' },
  { key: 'follow-up-12m', label: '12个月随访', date: '', stageName: '12个月随访', summary: '完成年度全面复查，确认长期康复状态。', progress: 100, keyTaskCount: 1, riskLevel: 'low', goal: '完成年度评估', stageIndex: 6, parentKey: 'follow-up' },
]

export function getDefaultNodeForStage(stageIndex = 0): string {
  if (stageIndex === 6) return 'follow-up-1m'
  const mapped = COURSE_NODES.find(n => n.stageIndex === stageIndex && !n.parentKey)
  return mapped ? mapped.key : 'online-consultation'
}

export function getMainStageNodes(): CourseNode[] {
  return COURSE_NODES.filter(n => !n.parentKey)
}

export function getFollowUpSubNodes(): CourseNode[] {
  return COURSE_NODES.filter(n => n.parentKey === 'follow-up')
}

export function getStageSnapshot(nodeKey: string, fallbackStageIndex = 0): CourseNode {
  const effectiveKey = nodeKey === 'follow-up' && fallbackStageIndex === 6 ? 'follow-up-1m' : nodeKey
  return COURSE_NODES.find(n => n.key === effectiveKey)
    || COURSE_NODES.find(n => n.stageIndex === fallbackStageIndex)
    || COURSE_NODES[0]
}
