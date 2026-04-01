import request from './request'
import type { StageType, TrtcCredentials } from '@/types'

export function initPatientProfile(data: any) {
  return request({ url: '/patient/profiles/init', method: 'POST', data })
}

export function getProfileByPatientId(patientId: number, silent = false) {
  return request({ url: `/patient/profiles/${patientId}`, silent })
}

export function getCurrentStageByPatientId(patientId: number, silent = false) {
  return request({ url: `/patient/stages/current/${patientId}`, silent })
}

export function createStageByPatientId(patientId: number, data: any) {
  return request({ url: `/patient/stages/${patientId}`, method: 'POST', data })
}

export function updateStage(stageId: number, data: any) {
  return request({ url: `/patient/stages/${stageId}`, method: 'PATCH', data })
}

export function getOrCreateVideoSession(appointmentId: number) {
  return request({ url: `/legacy/video-sessions/appointment/${appointmentId}`, method: 'POST' })
}

export function listPatientVideoSessions(patientId: number, params: Record<string, unknown> = {}) {
  return request({ url: `/patient/video-sessions/patient/${patientId}`, data: params })
}

export function createVideoSession(data: Record<string, unknown>) {
  return request({ url: '/legacy/video-sessions', method: 'POST', data })
}

export function getVideoSession(sessionId: number) {
  return request({ url: `/legacy/video-sessions/${sessionId}` })
}

export function getSelfCredentials(params: Record<string, unknown> = {}, silent = false) {
  return request<TrtcCredentials>({ url: '/patient/video-sessions/self/credentials', data: params, silent })
}

export function startVideoSession(sessionId: number) {
  return request({ url: `/legacy/video-sessions/${sessionId}/start`, method: 'POST' })
}

export function endVideoSession(sessionId: number) {
  return request({ url: `/legacy/video-sessions/${sessionId}/end`, method: 'POST' })
}

export function sendVideoEvent(sessionId: number, data: { event_type: string; message?: string }) {
  return request({ url: `/patient/video-sessions/${sessionId}/events`, method: 'POST', data })
}

export function getVideoEvents(sessionId: number, params: Record<string, unknown> = {}) {
  return request({ url: `/patient/video-sessions/${sessionId}/events`, data: params })
}

export function patientAgentChat(data: any) {
  return request({ url: '/patient/qa/chat', method: 'POST', data })
}

export function getPatientAgentHistory(params: any = {}) {
  return request({ url: '/patient/qa/history', data: params })
}

export function resetPatientAgentContext(data: any = {}) {
  return request({ url: '/patient/qa/context/reset', method: 'POST', data })
}

export const STAGE_TYPE_MAP: StageType[] = [
  { index: 0, type: 'pre_diagnosis', title: '诊断前' },
  { index: 2, type: 'preoperative_prep', title: '术前准备' },
  { index: 3, type: 'surgery', title: '入院手术' },
  { index: 4, type: 'postoperative_recovery', title: '术后康复' },
  { index: 5, type: 'chemoradiotherapy', title: '放化疗' },
  { index: 6, type: 'follow_up', title: '康复随访' },
]

const TITLE_MAP: Record<string, string> = {
  pre_diagnosis: '诊断前',
  online_consultation: '诊断前',
  onsite_consultation: '诊断前',
  preoperative_prep: '术前准备',
  surgery: '入院手术',
  postoperative_recovery: '术后康复',
  chemoradiotherapy: '放化疗',
  follow_up: '康复随访',
}

export function stageIndexToType(index: number) {
  return STAGE_TYPE_MAP.find(s => s.index === index)?.type || 'pre_diagnosis'
}

export function stageTypeToIndex(type: string) {
  if (type === 'online_consultation' || type === 'onsite_consultation') return 0
  return STAGE_TYPE_MAP.find(s => s.type === type)?.index ?? 0
}

export function normalizeDiagnosisStageType(type: string) {
  if (type === 'online_consultation' || type === 'onsite_consultation' || type === 'pre_diagnosis') {
    return 'pre_diagnosis'
  }
  return type
}

export function stageTypeToTitle(type: string) {
  return TITLE_MAP[type] || '诊断前'
}

export function stageIndexToBackendTitle(index: number) {
  return stageTypeToTitle(stageIndexToType(index))
}

export function listMyChemoRegimens() {
  return request({ url: '/patient/chemo-regimen/mine', silent: true })
}

export function getChemoRegimenById(regimenId: number) {
  return request({ url: `/patient/chemo-regimen/${regimenId}` })
}

// ====== 患者权益包（EntitlementTier: starter | care | comfort | premium） ======

export function getMyEntitlements() {
  return request({ url: '/patient/entitlements/me' })
}

export function purchaseEntitlement(data: { tier: string; months?: number }) {
  return request({ url: '/patient/entitlements/purchase', method: 'POST', data })
}

export const GENDER_MAP: Record<string, number> = { '男': 1, '女': 2 }
export const GENDER_REVERSE: Record<number, string> = { 0: '未知', 1: '男', 2: '女' }
export const RELATION_MAP: Record<string, string> = { '本人': 'self', '亲属': 'family' }
export const RELATION_REVERSE: Record<string, string> = { self: '本人', family: '亲属' }
