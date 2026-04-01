import Taro from '@tarojs/taro'
import { ENTITLEMENT_TIER_KEYS } from '@/constants/entitlementsCompare'
import { normalizeDiagnosisStageType, stageIndexToType } from '@/api/patient'
import type { UserInfo, EntitlementAction, EntitlementTier } from '@/types'

const ENTITLEMENT_AFTER_PROFILE_KEY = 'xwk_entitlement_after_profile'

export function isEntitlementAfterProfileDone(patientId: number | null | undefined): boolean {
  if (patientId == null) return false
  try {
    const raw = Taro.getStorageSync(ENTITLEMENT_AFTER_PROFILE_KEY)
    const o = raw ? JSON.parse(raw) : null
    return !!(o && Number(o.patientId) === Number(patientId) && o.done)
  } catch {
    return false
  }
}

export function setEntitlementAfterProfileDone(patientId: number | null | undefined): void {
  if (patientId == null) return
  try {
    Taro.setStorageSync(
      ENTITLEMENT_AFTER_PROFILE_KEY,
      JSON.stringify({ patientId: Number(patientId), done: true }),
    )
  } catch { /* ignore */ }
}

export function migrateEntitlementAfterProfileDoneForLegacyUser(userInfo: UserInfo | null): void {
  const u = userInfo
  if (!u?.hasProfile || !u?.patientProfileId) return
  const tier = resolveEffectiveTier(u)
  if (!tier) return
  if (isEntitlementAfterProfileDone(u.patientProfileId)) return
  setEntitlementAfterProfileDone(u.patientProfileId)
}

export const ACTION_VIDEO = 'appointment_video'
export const ACTION_IN_PERSON = 'appointment_in_person'

const STATIC_VIDEO_MONTHLY: Record<string, number> = {
  starter: 0,
  care: 1,
  comfort: 3,
  premium: 5,
}

const STATIC_IN_PERSON_MONTHLY: Record<string, number> = {
  starter: 0,
  care: 0,
  comfort: 3,
  premium: 5,
}

const APPOINTMENT_QUOTA_EXCLUDE_STATUS = new Set(['cancelled'])

function staticInPersonAllowed(tier: string | null): boolean {
  const n = tier != null ? STATIC_IN_PERSON_MONTHLY[tier] : 0
  return (n ?? 0) > 0
}

export function resolveEffectiveTier(userInfo: UserInfo | null): EntitlementTier | null {
  if (!userInfo) return null
  const t = userInfo.entitlementTier
  if (t && (ENTITLEMENT_TIER_KEYS as readonly string[]).includes(t)) return t as EntitlementTier
  if (userInfo.carePackage === 'premium') return 'premium'
  if (userInfo.carePackage === 'standard') return 'care'
  return null
}

export function getEntitlementAction(
  actions: EntitlementAction[] | undefined,
  actionType: string,
): EntitlementAction | null {
  if (!Array.isArray(actions)) return null
  return actions.find(a => a.action_type === actionType) || null
}

export function canBookVideoConsult(userInfo: UserInfo | null): boolean {
  const tier = resolveEffectiveTier(userInfo)
  const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO)
  if (act) {
    if (act.is_unlimited) return true
    if (act.status && act.status !== 'active') return false
    if (act.remaining_quota != null) return act.remaining_quota > 0
    const total = act.total_quota
    if (total != null && total <= 0 && !act.is_unlimited) return false
    if (total != null && act.consumed_quota != null) return total > act.consumed_quota
    if (total != null) return total > 0
  }
  const monthly = tier != null ? STATIC_VIDEO_MONTHLY[tier] : undefined
  return (monthly ?? 0) > 0
}

export function canBookInPersonConsult(userInfo: UserInfo | null): boolean {
  const tier = resolveEffectiveTier(userInfo)
  const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON)
  if (act) {
    if (act.is_unlimited) return true
    if (act.status && act.status !== 'active') return false
    if (act.remaining_quota != null) return act.remaining_quota > 0
    const total = act.total_quota
    if (total != null && total <= 0 && !act.is_unlimited) return false
    if (total != null && act.consumed_quota != null) return total > act.consumed_quota
    if (total != null) return total > 0
  }
  return tier ? staticInPersonAllowed(tier) : false
}

function yyyymmInTimeZone(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).format(d)
}

function isInCurrentMonthShanghai(iso: string): boolean {
  if (!iso) return false
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return false
  const cur = yyyymmInTimeZone(new Date(), 'Asia/Shanghai')
  const row = yyyymmInTimeZone(new Date(t), 'Asia/Shanghai')
  return cur === row
}

interface AppointmentLike {
  appointment_type?: string
  stage_type?: string
  status?: string
  created_at?: string
}

function appointmentIsPreDiagnosisStage(appt: AppointmentLike): boolean {
  if (!appt) return false
  return normalizeDiagnosisStageType(appt.stage_type || '') === 'pre_diagnosis'
}

export function shouldEnforcePreDiagnosisAppointmentQuota(userInfo: UserInfo | null): boolean {
  if (!userInfo) return false
  const bt = userInfo.backendStageType
  if (bt != null && String(bt).trim() !== '') {
    return normalizeDiagnosisStageType(bt) === 'pre_diagnosis'
  }
  return stageIndexToType(userInfo.currentStage ?? 0) === 'pre_diagnosis'
}

export function countPreDiagnosisAppointmentsThisMonth(
  appointments: AppointmentLike[],
  appointmentType: string,
): number {
  if (!Array.isArray(appointments) || !appointmentType) return 0
  return appointments.filter(
    a =>
      a &&
      a.appointment_type === appointmentType &&
      appointmentIsPreDiagnosisStage(a) &&
      !APPOINTMENT_QUOTA_EXCLUDE_STATUS.has(a.status || '') &&
      isInCurrentMonthShanghai(a.created_at || ''),
  ).length
}

export function getPreDiagnosisMonthlyVideoLimitByTier(userInfo: UserInfo | null): number {
  const tier = resolveEffectiveTier(userInfo)
  return tier != null ? STATIC_VIDEO_MONTHLY[tier] ?? 0 : 0
}

export function getPreDiagnosisMonthlyInPersonLimitByTier(userInfo: UserInfo | null): number {
  const tier = resolveEffectiveTier(userInfo)
  return tier != null ? STATIC_IN_PERSON_MONTHLY[tier] ?? 0 : 0
}

function shouldApplyPreDiagnosisMonthlyQuota(
  userInfo: UserInfo | null,
  userOnPreDiagnosisHomeStage: boolean,
): boolean {
  if (userOnPreDiagnosisHomeStage) return true
  return shouldEnforcePreDiagnosisAppointmentQuota(userInfo)
}

export function isPreDiagnosisAppointmentQuotaExhausted(
  userInfo: UserInfo | null,
  appointments: AppointmentLike[],
  appointmentType: string,
  options: { userOnPreDiagnosisHomeStage?: boolean } = {},
): boolean {
  const { userOnPreDiagnosisHomeStage = false } = options
  if (!shouldApplyPreDiagnosisMonthlyQuota(userInfo, userOnPreDiagnosisHomeStage)) return false
  const actionType = appointmentType === 'video_call' ? ACTION_VIDEO : ACTION_IN_PERSON
  const act = getEntitlementAction(userInfo?.entitlementActions, actionType)
  if (act?.is_unlimited) return false

  const limit =
    appointmentType === 'video_call'
      ? getPreDiagnosisMonthlyVideoLimitByTier(userInfo)
      : appointmentType === 'in_person'
        ? getPreDiagnosisMonthlyInPersonLimitByTier(userInfo)
        : 0
  if (limit <= 0) return false
  const used = countPreDiagnosisAppointmentsThisMonth(appointments, appointmentType)
  return used >= limit
}

export function canBookPreDiagnosisVideoConsult(
  userInfo: UserInfo | null,
  appointments: AppointmentLike[],
  options: { userOnPreDiagnosisHomeStage?: boolean } = {},
): boolean {
  const { userOnPreDiagnosisHomeStage = false } = options
  const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO)
  if (act?.is_unlimited) return canBookVideoConsult(userInfo)

  const staticLimit = getPreDiagnosisMonthlyVideoLimitByTier(userInfo)
  if (staticLimit <= 0) return false
  if (!canBookVideoConsult(userInfo)) return false

  if (!shouldApplyPreDiagnosisMonthlyQuota(userInfo, userOnPreDiagnosisHomeStage)) return true

  const used = countPreDiagnosisAppointmentsThisMonth(appointments, 'video_call')
  return used < staticLimit
}

export function canBookPreDiagnosisInPersonConsult(
  userInfo: UserInfo | null,
  appointments: AppointmentLike[],
  options: { userOnPreDiagnosisHomeStage?: boolean } = {},
): boolean {
  const { userOnPreDiagnosisHomeStage = false } = options
  const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON)
  if (act?.is_unlimited) return canBookInPersonConsult(userInfo)

  const staticLimit = getPreDiagnosisMonthlyInPersonLimitByTier(userInfo)
  if (staticLimit <= 0) return false
  if (!canBookInPersonConsult(userInfo)) return false

  if (!shouldApplyPreDiagnosisMonthlyQuota(userInfo, userOnPreDiagnosisHomeStage)) return true

  const used = countPreDiagnosisAppointmentsThisMonth(appointments, 'in_person')
  return used < staticLimit
}
