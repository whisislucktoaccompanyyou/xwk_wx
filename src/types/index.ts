export interface TrtcCredentials {
  sdk_app_id: number
  user_id: string
  user_sig: string
}

export interface VideoSession {
  id: number
  appointment_id?: number
  patient_id?: number
  doctor_id?: number
  status?: string
  room_id?: number
  created_at?: string
  updated_at?: string
}

/** 与旧版 lastVideoConsultConclusion 一致，来自视频问诊预约结论 */
export interface VideoConsultConclusion {
  appointmentId: number
  conclusionId?: number
  summary: string
  suggestion: string
  diagnosis: string
  treatmentPlan: string
  nextStageType?: string | null
  conclusionType?: string | null
  updatedAt: string
}

export type EntitlementTier = 'starter' | 'care' | 'comfort' | 'premium'

export interface EntitlementAction {
  action_type: string
  is_unlimited?: boolean
  status?: string
  remaining_quota?: number | null
  total_quota?: number | null
  consumed_quota?: number
  expires_at?: string | null
}


export interface EntitlementPackage {
  tier: EntitlementTier
  actions: EntitlementAction[]
  is_default_free: boolean
  expires_at?: string | null
  started_at?: string | null
}

export interface UserInfo {
  id: number
  role: string
  phone: string
  name: string
  gender: string | null
  birthday: string
  avatar: string
  currentStage: number
  currentCourseNode: string
  patientProfileId: number | null
  hasProfile: boolean
  /** 最近一次视频问诊结论缓存（病情页展示） */
  lastVideoConsultConclusion?: VideoConsultConclusion | null
  backendStageId: number | null
  backendStageType: string | null
  backendStageStatus: string | null
  backendStageStartDate: string | null
  backendStageEndDate: string | null
  relationship: string
  medicalHistory: string
  familyHistory: string
  profileStatus: string
  heightCm: number | null
  weightKg: number | null
  isPremium?: boolean
  entitlementTier?: EntitlementTier | null
  entitlementActions?: EntitlementAction[]
  entitlementIsDefaultFree?: boolean
  entitlementExpiresAt?: string | null
  carePackage?: string
}

export interface CourseNode {
  key: string
  label: string
  date: string
  stageName: string
  summary: string
  progress: number
  keyTaskCount: number
  riskLevel: 'low' | 'medium' | 'high'
  goal: string
  stageIndex: number
  parentKey?: string
}

export interface Appointment {
  id: number
  type: string
  typeName: string
  doctorName: string
  doctorTitle: string
  scheduledAt: string
  duration: number
  status: string
  statusText: string
  notes: string
  requirements: string
}

export interface Doctor {
  id: number
  name: string
  title: string
  avatar: string
  hospital: string
  department: string
  level: string
  rating: number
  reviews: number
  patients: number
  tags: string[]
  desc: string
  schedule: { week: string; time: string }[]
  address: string
}

export interface StageRecord {
  id: number
  stage_id: number
  patient_id: number
  record_type: string
  description: string
  file_url: string
  file_name?: string
  file_size?: number
  created_at?: string
  thumbnail_access_url?: string
  thumbnail_url?: string
  file_access_url?: string
  ai_analysis?: {
    status: string
    result?: string
    risk_level?: string
    summary_text?: string
    structured_result_json?: string | Record<string, unknown>
    raw_output_text?: string
  }
}

export interface Notification {
  id: number
  title: string
  content: string | null
  is_read: boolean
  display_time: string
  created_at?: string
  updated_at?: string
  user_id?: number
  role?: string
  sender_id?: number | null
  sender_staff_type?: string | null
  send_channel?: string | null
  send_time?: string | null
  scheduled_send_time?: string | null
  read_at?: string | null
  related_type?: string | null
  related_id?: number | null
}

export interface NotificationPageResult {
  items: Notification[]
  total: number
  page: number
  page_size: number
}

export interface StageType {
  index: number
  type: string
  title: string
}

export interface TokenResponse {
  access_token: string
  refresh_token?: string
  expires_in?: number
  user_id?: number
  business_id?: number
  patient_id?: number
  role?: string
}

/* ====== 放化疗方案 ====== */

export interface ChemoDrug {
  name: string
  dosage?: string
  dose_per_unit?: string
  calculated_dose_mg?: number
  unit?: string
  route?: string
  day_schedule?: string
  day?: number | string
  calculation_basis?: string
}

export interface ChemoSideEffectRaw {
  name: string
  description?: string
  severity?: string
}

export interface ChemoRegimenListItem {
  id: number
  regimen_name: string
  status?: string
}

export interface ChemoRegimenDetail {
  id: number
  regimen_name: string
  intent?: string
  status?: string
  rationale?: string
  dose_adjustment_notes?: string
  published_at?: string
  cycles?: Record<string, unknown> | string
  drugs?: ChemoDrug[]
  premedication?: string[]
  monitoring?: string[]
  warnings?: string[]
  side_effects?: (ChemoSideEffectRaw | string)[]
}

export interface ChemoCyclesParsed {
  totalCycles: number
  currentCycle: number
  displayCurrentCycle: number
  currentCycleDay: number
  cycleDays: number
  nextTreatmentDate: string
}

export interface ChemoDrugRow {
  key: string
  name: string
  dosage: string
  dayLabel: string
  color: string
}

export interface ChemoSideEffect {
  key: string
  name: string
  hint: string
  severity: string
  checked: boolean
}

export interface HealthProfileForm {
  name: string
  gender: string
  birthday: string
  relationship: string
  heightCm: string
  weightKg: string
  basicHistory: string
  familyHistory: string
  dailyMedication: string
}
