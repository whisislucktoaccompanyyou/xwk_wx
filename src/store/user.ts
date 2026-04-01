import { create } from 'zustand'
import Taro from '@tarojs/taro'
import type { UserInfo } from '@/types'
import { loginByPhone, createUser, getMe } from '@/api/auth'
import {
  getProfileByPatientId, initPatientProfile, getCurrentStageByPatientId,
  createStageByPatientId, stageTypeToIndex, stageIndexToType,
  stageIndexToBackendTitle, normalizeDiagnosisStageType,
  getMyEntitlements, purchaseEntitlement,
  GENDER_MAP, GENDER_REVERSE, RELATION_MAP, RELATION_REVERSE,
} from '@/api/patient'
import { ENTITLEMENT_TIER_KEYS } from '@/constants/entitlementsCompare'
import { setEntitlementAfterProfileDone } from '@/utils/entitlements'
import type { EntitlementPackage } from '@/types'
import { persistAuthTokens, clearUserLocalState, logoutRemote } from '@/api/request'
import { getDefaultNodeForStage } from '@/data/courseStages'

interface UserState {
  userInfo: UserInfo | null
  isLoggedIn: boolean
  login: (phone: string, code: string) => Promise<{ success: boolean; hasProfile: boolean }>
  register: (phone: string, code: string) => Promise<{ success: boolean; hasProfile: boolean }>
  logout: () => Promise<void>
  validateSession: () => Promise<boolean>
  updateProfile: (data: Partial<UserInfo>) => void
  submitProfile: (formData: any) => Promise<any>
  fetchProfile: () => Promise<any>
  fetchCurrentStage: () => Promise<any>
  syncStage: (stageIdx: number) => Promise<any>
  ensurePreDiagnosisStage: () => Promise<any>
  applyEntitlementPackage: (pkg: EntitlementPackage) => void
  fetchEntitlements: () => Promise<EntitlementPackage | null>
  purchaseEntitlementTier: (tier: string, months?: number) => Promise<EntitlementPackage>
}

function loadUserInfo(): UserInfo | null {
  try {
    const raw = Taro.getStorageSync('userInfo')
    return raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null
  } catch { return null }
}

function saveUserInfo(info: UserInfo) {
  Taro.setStorageSync('userInfo', JSON.stringify(info))
}

function cacheStageId(stageType: string, stageId: number) {
  try {
    const cache = JSON.parse(Taro.getStorageSync('xkw_stageIdByType') || '{}')
    cache[stageType] = stageId
    Taro.setStorageSync('xkw_stageIdByType', JSON.stringify(cache))
  } catch {}
}

export function getStageIdCache(): Record<string, number> {
  try {
    return JSON.parse(Taro.getStorageSync('xkw_stageIdByType') || '{}')
  } catch { return {} }
}

export const useUserStore = create<UserState>((set, get) => ({
  userInfo: loadUserInfo(),
  isLoggedIn: !!Taro.getStorageSync('token'),

  async login(phone, code) {
    const loginResp = await loginByPhone(phone, code)
    return afterLogin(loginResp, phone, set, get)
  },

  async register(phone, code) {
    await createUser(phone, 'patient')
    const loginResp = await loginByPhone(phone, code)
    return afterLogin(loginResp, phone, set, get)
  },

  async logout() {
    await logoutRemote()
    clearUserLocalState()
    set({ userInfo: null, isLoggedIn: false })
  },

  async validateSession() {
    const token = Taro.getStorageSync('token')
    if (!token) return false
    try {
      const meData = await getMe(true)
      const pid = meData.business_id || meData.patient_id
      if (pid && get().userInfo) {
        get().updateProfile({ patientProfileId: pid })
      }
      return true
    } catch (e: any) {
      return e?.statusCode !== 401 && !!e?.statusCode
    }
  },

  updateProfile(data) {
    const base = get().userInfo
    if (!base) return
    const merged = { ...base, ...data }
    if (!merged.currentCourseNode) {
      merged.currentCourseNode = getDefaultNodeForStage(merged.currentStage ?? 0)
    }
    if (merged.currentStage === 6 && merged.currentCourseNode === 'follow-up') {
      merged.currentCourseNode = 'follow-up-1m'
    }
    saveUserInfo(merged)
    set({ userInfo: merged })
  },

  async submitProfile(formData) {
    const { userInfo, updateProfile } = get()
    if (!userInfo?.id) throw new Error('未登录')

    const payload = {
      patient_id: userInfo.patientProfileId ? Number(userInfo.patientProfileId) : Number(userInfo.id),
      name: formData.name.trim(),
      gender: GENDER_MAP[formData.gender] ?? 0,
      birthday: formData.birthday?.trim() || null,
      relation_with_patient: RELATION_MAP[formData.relationship] || 'self',
      height_cm: formData.heightCm ? Number(formData.heightCm) : null,
      weight_kg: formData.weightKg ? Number(formData.weightKg) : null,
      medical_history: formData.basicHistory?.trim() || null,
      family_history: formData.familyHistory?.trim() || null,
      medication_dosage: formData.dailyMedication?.trim() || null,
    }

    const profile = await initPatientProfile(payload)
    let backendStage: any = null
    try { backendStage = await getCurrentStageByPatientId(profile.id) } catch {}
    if (backendStage?.stage_type) cacheStageId(backendStage.stage_type, backendStage.id)

    updateProfile({
      patientProfileId: profile.id,
      name: profile.name,
      gender: GENDER_REVERSE[profile.gender] || null,
      birthday: profile.birthday || '',
      hasProfile: true,
      profileStatus: 'filled',
      currentStage: 0,
      currentCourseNode: getDefaultNodeForStage(0),
      backendStageId: backendStage?.id ?? null,
      backendStageType: backendStage?.stage_type ?? null,
      backendStageStatus: backendStage?.status ?? null,
      backendStageStartDate: backendStage?.start_date ?? null,
      backendStageEndDate: backendStage?.end_date ?? null,
    })
    return profile
  },

  async fetchProfile() {
    let pid = get().userInfo?.patientProfileId
    if (!pid) {
      try {
        const meData = await getMe(true)
        pid = meData.business_id || meData.patient_id
        if (pid) get().updateProfile({ patientProfileId: pid })
      } catch {}
    }
    if (!pid) return null
    try {
      const profile = await getProfileByPatientId(pid, true)
      get().updateProfile({
        patientProfileId: profile.id,
        name: profile.name,
        gender: GENDER_REVERSE[profile.gender] || null,
        birthday: profile.birthday || '',
        relationship: RELATION_REVERSE[profile.relation_with_patient] || '本人',
        medicalHistory: profile.medical_history || '',
        familyHistory: profile.family_history || '',
        profileStatus: profile.status || 'unfilled',
        hasProfile: profile.status === 'filled',
      })
      return profile
    } catch { return null }
  },

  async fetchCurrentStage() {
    const pid = get().userInfo?.patientProfileId
    if (!pid) return null
    try {
      const stage = await getCurrentStageByPatientId(pid, true)
      if (!stage?.stage_type) return null

      const currentNode = get().userInfo?.currentCourseNode || ''
      let serverMappedIdx = stageTypeToIndex(stage.stage_type)

      if (stage.stage_type === 'follow_up' && currentNode.startsWith('follow-up-')) {
        serverMappedIdx = 6
      } else {
        const prevIdx = get().userInfo?.currentStage
        if (
          prevIdx !== undefined && prevIdx !== null &&
          normalizeDiagnosisStageType(stageIndexToType(prevIdx)) ===
            normalizeDiagnosisStageType(stage.stage_type)
        ) {
          serverMappedIdx = prevIdx
        }
      }

      const preserveNode = typeof currentNode === 'string' &&
        (currentNode.startsWith('review-') || currentNode.startsWith('follow-up-'))

      cacheStageId(stage.stage_type, stage.id)
      get().updateProfile({
        backendStageId: stage.id,
        backendStageType: stage.stage_type,
        backendStageStatus: stage.status,
        backendStageStartDate: stage.start_date || null,
        backendStageEndDate: stage.end_date || null,
        currentStage: serverMappedIdx,
        currentCourseNode: preserveNode ? currentNode : getDefaultNodeForStage(serverMappedIdx),
      })
      return stage
    } catch { return null }
  },

  async syncStage(stageIdx) {
    const pid = get().userInfo?.patientProfileId
    if (!pid) return { success: false }
    const targetType = stageIndexToType(stageIdx)
    try {
      const stage = await createStageByPatientId(pid, {
        patient_id: pid,
        stage_type: targetType,
        title: stageIndexToBackendTitle(stageIdx),
      })
      cacheStageId(targetType, stage.id)
      get().updateProfile({
        currentStage: stageIdx,
        currentCourseNode: getDefaultNodeForStage(stageIdx),
        backendStageId: stage.id,
        backendStageType: stage.stage_type,
        backendStageStatus: stage.status,
        backendStageStartDate: stage.start_date || null,
        backendStageEndDate: stage.end_date || null,
      })
      return { success: true, stage }
    } catch (e) {
      return { success: false, error: e }
    }
  },

  async ensurePreDiagnosisStage() {
    const { userInfo, fetchCurrentStage, syncStage } = get()
    if (!userInfo?.patientProfileId || !userInfo.hasProfile) return { success: true, skipped: true }
    const currentType = stageIndexToType(userInfo.currentStage ?? 0)
    if (normalizeDiagnosisStageType(currentType) !== 'pre_diagnosis') return { success: true, skipped: true }

    try {
      const existing = await getCurrentStageByPatientId(userInfo.patientProfileId, true)
      if (existing?.stage_type) {
        await fetchCurrentStage()
        return { success: true, reused: true }
      }
    } catch (e: any) {
      if (e.statusCode !== 404) return { success: false, error: e }
    }
    return syncStage(userInfo.currentStage ?? 0)
  },

  applyEntitlementPackage(pkg) {
    if (!pkg || typeof pkg !== 'object') return
    const base = get().userInfo
    if (!base) return
    const merged: UserInfo = {
      ...base,
      entitlementTier: pkg.tier,
      entitlementActions: Array.isArray(pkg.actions) ? pkg.actions : [],
      entitlementIsDefaultFree: !!pkg.is_default_free,
      entitlementExpiresAt: pkg.expires_at ?? null,
      carePackage: pkg.tier === 'premium' ? 'premium' : 'standard',
      isPremium: pkg.tier === 'premium' || pkg.tier === 'comfort',
    }
    saveUserInfo(merged)
    set({ userInfo: merged })
  },

  async fetchEntitlements() {
    const ui = get().userInfo
    if (!ui?.patientProfileId) return null
    try {
      const pkg = await getMyEntitlements() as EntitlementPackage
      get().applyEntitlementPackage(pkg)
      const pid = ui.patientProfileId
      const tier = pkg?.tier
      if (ui.hasProfile && pid && tier && (ENTITLEMENT_TIER_KEYS as readonly string[]).includes(tier)) {
        setEntitlementAfterProfileDone(pid)
      }
      return pkg
    } catch (e: any) {
      console.warn('[fetchEntitlements]', e?.message || e)
      return null
    }
  },

  async purchaseEntitlementTier(tier, months = 1) {
    const pkg = await purchaseEntitlement({ tier, months }) as EntitlementPackage
    get().applyEntitlementPackage(pkg)
    return pkg
  },
}))

async function afterLogin(loginResp: any, phone: string, set: any, get: any) {
  const token = loginResp.access_token
  const userId = loginResp.user_id || loginResp.business_id
  const patientId = loginResp.patient_id || loginResp.business_id
  if (!token || !userId) throw new Error('登录返回数据异常')

  persistAuthTokens(loginResp)

  const user: UserInfo = {
    id: userId, role: loginResp.role, phone, name: '', gender: null, birthday: '', avatar: '',
    currentStage: 0, currentCourseNode: getDefaultNodeForStage(0),
    patientProfileId: patientId || null, hasProfile: false,
    backendStageId: null, backendStageType: null, backendStageStatus: null,
    backendStageStartDate: null, backendStageEndDate: null,
    relationship: '本人', medicalHistory: '', familyHistory: '',
    profileStatus: 'unfilled', heightCm: null, weightKg: null,
    lastVideoConsultConclusion: null,
  }

  let mePatientId = patientId
  try {
    const meData = await getMe()
    mePatientId = meData.business_id || meData.patient_id || patientId
  } catch {}

  if (mePatientId) {
    user.patientProfileId = mePatientId
    try {
      const profile = await getProfileByPatientId(mePatientId)
      user.patientProfileId = profile.id
      user.name = profile.name || ''
      user.gender = GENDER_REVERSE[profile.gender] || null
      user.birthday = profile.birthday || ''
      user.relationship = RELATION_REVERSE[profile.relation_with_patient] || '本人'
      user.hasProfile = profile.status === 'filled'
      user.profileStatus = profile.status || 'unfilled'
    } catch {}
  }

  if (user.patientProfileId) {
    try {
      const stageData = await getCurrentStageByPatientId(user.patientProfileId)
      if (stageData?.stage_type) {
        user.backendStageId = stageData.id
        user.backendStageType = stageData.stage_type
        user.backendStageStatus = stageData.status || null
        user.backendStageStartDate = stageData.start_date || null
        user.backendStageEndDate = stageData.end_date || null
        user.currentStage = stageTypeToIndex(stageData.stage_type)
        user.currentCourseNode = getDefaultNodeForStage(user.currentStage)
        cacheStageId(stageData.stage_type, stageData.id)
      }
    } catch {}
  }

  saveUserInfo(user)
  set({ userInfo: user, isLoggedIn: true })

  if (user.patientProfileId && user.hasProfile) {
    try { await get().fetchEntitlements() } catch { /* ignore */ }
  }

  return { success: true, hasProfile: user.hasProfile }
}
