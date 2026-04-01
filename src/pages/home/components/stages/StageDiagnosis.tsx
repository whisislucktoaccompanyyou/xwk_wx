import { useState, useEffect, useCallback, useMemo } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { Button, Calendar, Popup } from '@nutui/nutui-react-taro'
import SvgIcon from '@/components/SvgIcon'
import { createAppointment, listMyAppointments, confirmAppointment, getAppointment } from '@/api/appointment'
import { getOrCreateVideoSession, listPatientVideoSessions } from '@/api/patient'
import {
  canBookInPersonConsult,
  canBookVideoConsult,
  canBookPreDiagnosisVideoConsult,
  canBookPreDiagnosisInPersonConsult,
  getPreDiagnosisMonthlyInPersonLimitByTier,
  getPreDiagnosisMonthlyVideoLimitByTier,
  isPreDiagnosisAppointmentQuotaExhausted,
  getEntitlementAction,
  ACTION_IN_PERSON,
  ACTION_VIDEO,
  countPreDiagnosisAppointmentsThisMonth,
} from '@/utils/entitlements'
import { doctors } from '@/data/mock'
import type { UserInfo, StageRecord } from '@/types'
import { formatDisplayDate, formatDateTimeISO, parseConsultScheduleParts, formatDate, extractCalendarDate } from '@/utils/format'
import { getMainStageNodes } from '@/data/courseStages'
import { blockIfStageLocked, guardedNavigate } from './stageLocked'

interface Props {
  locked: boolean
  hasCTReport: boolean
  stageRecords: StageRecord[]
  userInfo: UserInfo | null
  onOpenEntitlementPopup?: () => void
}

/** 与旧版 consultBookingState 一致 */
type ConsultBookingState = 'apply_pending' | 'notice_pending_confirm' | 'session_ready'

/** 面诊预约三态（与原版 offlineRevisitBookingState 一致） */
type OfflineBookingState = 'request_form' | 'pending_confirm' | 'confirmed'

const FINISHED = new Set(['completed', 'cancelled', 'no_show'])
const POST_OP_OFFLINE_REVIEW_NOTE = '术后复查'

const TIME_SLOTS = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00',
]

interface ConsultBooking {
  requestDate: string
  startTime: string
  endTime: string
  selectedDoctorId: number | null
  appointmentId: number | null
  scheduledAt: string
  assignedDoctorId: number | null
  status: string
}

interface OfflineBooking {
  appointmentId: number | null
  stageId: number | null
  status: string
  scheduledAt: string
  assignedDoctorId: number | null
  requestDate: string
  notes: string
}

interface RawAppointment {
  id?: number
  appointment_type?: string
  status?: string
  scheduled_at?: string
  scheduled_time?: string
  preferred_time?: string
  assigned_doctor_id?: number | null
  conclusion?: { summary?: string; suggestion?: string }
}

interface VideoConsultGroup {
  appointmentId: number
  appointmentStatus: string
  scheduledTime: string | null
  sessions: Record<string, unknown>[]
  callCount: number
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function selectedDoctorInfo(id: number | null) {
  if (!id) return null
  return doctors.find(d => d.id === id) || null
}

function videoAppointmentStatusLabel(status: string): string {
  const s = String(status || '').toLowerCase()
  const map: Record<string, string> = {
    completed: '已完成',
    cancelled: '已取消',
    no_show: '未到诊',
    confirmed: '已确认',
    scheduled: '已排期',
    accepted: '已受理',
    pending: '待审核',
  }
  return map[s] || (status ? String(status) : '—')
}

function videoSessionStatusLabel(status: unknown): string {
  const s = String(status || '').toLowerCase().trim()
  if (s === 'in_progress') return '进行中'
  return '—'
}

export default function StageDiagnosis({ locked, hasCTReport, stageRecords, userInfo, onOpenEntitlementPopup }: Props) {
  const currentStageName = useMemo(() => {
    const cs = userInfo?.currentStage ?? 0
    if (cs === 0) return '诊断前'
    const node = getMainStageNodes().find(n => n.stageIndex === cs)
    return node?.label ?? '当前阶段'
  }, [userInfo?.currentStage])

  const lastConclusion = userInfo?.lastVideoConsultConclusion

  const [consultState, setConsultState] = useState<ConsultBookingState>('apply_pending')
  const [consultBooking, setConsultBooking] = useState<ConsultBooking>({
    requestDate: '',
    startTime: '',
    endTime: '',
    selectedDoctorId: null,
    appointmentId: null,
    scheduledAt: '',
    assignedDoctorId: null,
    status: '',
  })
  const [consultLoading, setConsultLoading] = useState(false)
  const [videoSessionId, setVideoSessionId] = useState<number | null>(null)

  const [showDoctorPicker, setShowDoctorPicker] = useState(false)
  const [showConsultDate, setShowConsultDate] = useState(false)
  const [showTimePicker, setShowTimePicker] = useState(false)

  const [completedGroups, setCompletedGroups] = useState<VideoConsultGroup[]>([])
  const [recordsExpanded, setRecordsExpanded] = useState(false)
  const [detailGroup, setDetailGroup] = useState<VideoConsultGroup | null>(null)
  const [detailAppt, setDetailAppt] = useState<RawAppointment | null>(null)
  const [showDetail, setShowDetail] = useState(false)

  const [offlineBookingState, setOfflineBookingState] = useState<OfflineBookingState>('request_form')
  const [offlineBooking, setOfflineBooking] = useState<OfflineBooking>({
    appointmentId: null,
    stageId: null,
    status: '',
    scheduledAt: '',
    assignedDoctorId: null,
    requestDate: '',
    notes: '',
  })
  const [showOfflineDate, setShowOfflineDate] = useState(false)
  const [offlineLoading, setOfflineLoading] = useState(false)

  const [homeAppointments, setHomeAppointments] = useState<{ appointment_type?: string; stage_type?: string; status?: string; created_at?: string }[]>([])

  useEffect(() => {
    const patientId = userInfo?.patientProfileId
    if (!patientId) return
    listMyAppointments(patientId)
      .then((raw: unknown) => {
        if (Array.isArray(raw)) setHomeAppointments(raw)
      })
      .catch(() => {})
  }, [userInfo?.patientProfileId])

  const preDiagnosisInPersonStaticBlocked = useMemo(
    () => getPreDiagnosisMonthlyInPersonLimitByTier(userInfo) <= 0,
    [userInfo],
  )
  const inPersonConsultTierOk = useMemo(() => canBookInPersonConsult(userInfo), [userInfo])
  const preDiagnosisInPersonQuotaBlocked = useMemo(
    () => isPreDiagnosisAppointmentQuotaExhausted(userInfo, homeAppointments, 'in_person', { userOnPreDiagnosisHomeStage: true }),
    [userInfo, homeAppointments],
  )

  const preDiagnosisVideoStaticBlocked = useMemo(
    () => getPreDiagnosisMonthlyVideoLimitByTier(userInfo) <= 0,
    [userInfo],
  )
  const videoConsultTierOk = useMemo(() => canBookVideoConsult(userInfo), [userInfo])
  const preDiagnosisVideoQuotaBlocked = useMemo(
    () => isPreDiagnosisAppointmentQuotaExhausted(userInfo, homeAppointments, 'video_call', { userOnPreDiagnosisHomeStage: true }),
    [userInfo, homeAppointments],
  )

  const preDiagnosisInPersonRemaining = useMemo(() => {
    const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON)
    if (act?.is_unlimited) return -1
    // 优先用后端返回的 remaining_quota
    if (act?.remaining_quota != null) return act.remaining_quota
    // 降级到本地统计
    const limit = getPreDiagnosisMonthlyInPersonLimitByTier(userInfo)
    const used = countPreDiagnosisAppointmentsThisMonth(homeAppointments, 'in_person')
    return Math.max(0, limit - used)
  }, [userInfo, homeAppointments])

  const preDiagnosisVideoRemaining = useMemo(() => {
    const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO)
    if (act?.is_unlimited) return -1
    // 优先用后端返回的 remaining_quota
    if (act?.remaining_quota != null) return act.remaining_quota
    // 降级到本地统计
    const limit = getPreDiagnosisMonthlyVideoLimitByTier(userInfo)
    const used = countPreDiagnosisAppointmentsThisMonth(homeAppointments, 'video_call')
    return Math.max(0, limit - used)
  }, [userInfo, homeAppointments])

  const openUpgradeCarePackage = useCallback(() => {
    onOpenEntitlementPopup?.()
  }, [onOpenEntitlementPopup])

  const preDiagnosisVideoQuotaUnlimited = useMemo(
    () => !!getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO)?.is_unlimited,
    [userInfo],
  )
  const preDiagnosisVideoUsedThisMonth = useMemo(() => {
    const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO)
    // 优先用后端 consumed_quota，否则本地统计
    if (act?.consumed_quota != null) return act.consumed_quota
    return countPreDiagnosisAppointmentsThisMonth(homeAppointments, 'video_call')
  }, [userInfo, homeAppointments])
  const preDiagnosisVideoMonthlyLimit = useMemo(() => {
    const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_VIDEO)
    if (act?.is_unlimited) return 0
    if (act?.total_quota != null) return act.total_quota
    return getPreDiagnosisMonthlyVideoLimitByTier(userInfo)
  }, [userInfo])
  const canBookVideoConsultComputed = useMemo(
    () => canBookPreDiagnosisVideoConsult(userInfo, homeAppointments, { userOnPreDiagnosisHomeStage: true }),
    [userInfo, homeAppointments],
  )

  const preDiagnosisInPersonQuotaUnlimited = useMemo(
    () => !!getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON)?.is_unlimited,
    [userInfo],
  )
  const preDiagnosisInPersonUsedThisMonth = useMemo(() => {
    const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON)
    if (act?.consumed_quota != null) return act.consumed_quota
    return countPreDiagnosisAppointmentsThisMonth(homeAppointments, 'in_person')
  }, [userInfo, homeAppointments])
  const preDiagnosisInPersonMonthlyLimit = useMemo(() => {
    const act = getEntitlementAction(userInfo?.entitlementActions, ACTION_IN_PERSON)
    if (act?.is_unlimited) return 0
    if (act?.total_quota != null) return act.total_quota
    return getPreDiagnosisMonthlyInPersonLimitByTier(userInfo)
  }, [userInfo])
  const canBookInPersonConsultComputed = useMemo(
    () => canBookPreDiagnosisInPersonConsult(userInfo, homeAppointments, { userOnPreDiagnosisHomeStage: true }),
    [userInfo, homeAppointments],
  )

  const uploadedRecordCount = useMemo(
    () => stageRecords.filter(r => r.record_type === 'ct_scan' || r.record_type === 'blood_test').length,
    [stageRecords],
  )

  const consultPickerMin = useMemo(() => formatDate(addDays(new Date(), 7)), [])
  const pickerMax = useMemo(() => formatDate(addDays(new Date(), 365)), [])
  const pickerMinToday = useMemo(() => formatDate(new Date()), [])

  const formatTimeRange = useCallback(() => {
    if (!consultBooking.startTime || !consultBooking.endTime) return ''
    return `${consultBooking.startTime} - ${consultBooking.endTime}`
  }, [consultBooking.startTime, consultBooking.endTime])

  const mapAppointmentToState = useCallback((appt: RawAppointment | null) => {
    if (!appt?.id) return
    const id = Number(appt.id)
    setConsultBooking(prev => ({
      ...prev,
      appointmentId: id,
      status: String(appt.status || ''),
      scheduledAt: String(appt.scheduled_at || appt.scheduled_time || ''),
      requestDate: appt.preferred_time ? String(appt.preferred_time).split('T')[0] : prev.requestDate,
      assignedDoctorId: appt.assigned_doctor_id ?? null,
    }))
    const s = String(appt.status || '').toLowerCase()
    if (s === 'pending' || s === 'accepted') {
      setConsultState('notice_pending_confirm')
    } else if (s === 'scheduled') {
      setConsultState('notice_pending_confirm')
    } else if (s === 'confirmed') {
      setConsultState('session_ready')
    } else if (FINISHED.has(s)) {
      setConsultState('apply_pending')
    } else {
      setConsultState('notice_pending_confirm')
    }
  }, [])

  const mapOfflineAppointmentToState = useCallback((appt: RawAppointment | null) => {
    if (!appt) return
    setOfflineBooking(prev => ({
      ...prev,
      appointmentId: appt.id ?? null,
      stageId: null,
      status: String(appt.status || ''),
      scheduledAt: String(appt.scheduled_at || appt.scheduled_time || ''),
      assignedDoctorId: appt.assigned_doctor_id ?? null,
      requestDate: appt.preferred_time ? String(appt.preferred_time).split('T')[0] : prev.requestDate,
      notes: '',
    }))
    const s = String(appt.status || '').toLowerCase()
    if (s === 'pending' || s === 'accepted') {
      setOfflineBookingState('pending_confirm')
    } else if (s === 'scheduled' || s === 'confirmed' || s === 'completed') {
      setOfflineBookingState('confirmed')
    } else if (s === 'cancelled' || s === 'no_show') {
      setOfflineBookingState('request_form')
    } else {
      setOfflineBookingState('pending_confirm')
    }
  }, [])

  const initOfflineBookingState = useCallback(async () => {
    const patientId = userInfo?.patientProfileId
    if (!patientId) return
    try {
      const listRaw = await listMyAppointments(patientId)
      const list: RawAppointment[] = Array.isArray(listRaw) ? listRaw : []
      if (Array.isArray(listRaw)) setHomeAppointments(listRaw)
      const offlineAppts = list.filter(
        a =>
          String(a.appointment_type || '').toLowerCase() === 'in_person' &&
          !(String((a as Record<string, unknown>).notes || '')).includes(POST_OP_OFFLINE_REVIEW_NOTE),
      )
      if (offlineAppts.length > 0) {
        const active = offlineAppts.find(a => !FINISHED.has(String(a.status || '').toLowerCase()))
        mapOfflineAppointmentToState(active || offlineAppts[offlineAppts.length - 1])
      } else {
        setOfflineBooking({
          appointmentId: null, stageId: null, status: '', scheduledAt: '',
          assignedDoctorId: null, requestDate: '', notes: '',
        })
        setOfflineBookingState('request_form')
      }
    } catch {
      /* ignore */
    }
  }, [userInfo?.patientProfileId, mapOfflineAppointmentToState])

  const loadVideoConsultGroups = useCallback(async () => {
    const patientId = userInfo?.patientProfileId
    if (!patientId) return
    try {
      const rows = await listPatientVideoSessions(patientId, { limit: 100 })
      const list = Array.isArray(rows) ? rows : []
      const videoRows = list.filter(r => String(r.appointment_type || '').toLowerCase() === 'video_call')
      const map = new Map<number, VideoConsultGroup>()
      for (const row of videoRows) {
        const aid = Number(row.appointment_id)
        if (!Number.isFinite(aid)) continue
        if (!map.has(aid)) {
          map.set(aid, {
            appointmentId: aid,
            appointmentStatus: String(row.appointment_status || ''),
            scheduledTime: row.scheduled_time || null,
            sessions: [],
            callCount: 0,
          })
        }
        const g = map.get(aid)!
        g.sessions.push(row as Record<string, unknown>)
      }
      for (const g of map.values()) {
        g.callCount = g.sessions.length
      }
      const completed = [...map.values()].filter(
        x => String(x.appointmentStatus || '').toLowerCase() === 'completed',
      )
      completed.sort((a, b) => {
        const ta = new Date(a.scheduledTime || 0).getTime()
        const tb = new Date(b.scheduledTime || 0).getTime()
        return tb - ta
      })
      setCompletedGroups(completed)
    } catch {
      setCompletedGroups([])
    }
  }, [userInfo?.patientProfileId])

  const initConsultBookingState = useCallback(async () => {
    const patientId = userInfo?.patientProfileId
    if (!patientId) return
    try {
      const listRaw = await listMyAppointments(patientId)
      const list: RawAppointment[] = Array.isArray(listRaw) ? listRaw : []
      const videoAppts = list.filter(a => String(a.appointment_type || '').toLowerCase() === 'video_call')
      if (videoAppts.length > 0) {
        const active = videoAppts.find(a => !FINISHED.has(String(a.status || '').toLowerCase()))
        const appt = active || videoAppts[videoAppts.length - 1]
        mapAppointmentToState(appt)
        if (appt.id) {
          try {
            const fresh = await getAppointment(appt.id)
            mapAppointmentToState(fresh as RawAppointment)
          } catch {}
        }
        if (String(appt.status || '').toLowerCase() === 'confirmed') {
          try {
            const ses = await getOrCreateVideoSession(Number(appt.id))
            const sid = Number((ses as { id?: number; session_id?: number })?.id ?? (ses as { session_id?: number })?.session_id)
            if (Number.isFinite(sid) && sid > 0) setVideoSessionId(sid)
          } catch {}
        }
      } else {
        setConsultState('apply_pending')
      }
    } catch {}
    await loadVideoConsultGroups()
  }, [userInfo?.patientProfileId, mapAppointmentToState, loadVideoConsultGroups])

  useEffect(() => {
    void initConsultBookingState()
    void initOfflineBookingState()
  }, [userInfo?.patientProfileId])

  useDidShow(() => {
    void initConsultBookingState()
    void initOfflineBookingState()
  })

  const submitConsultBooking = useCallback(async () => {
    if (blockIfStageLocked(locked)) return
    if (!consultBooking.requestDate) {
      Taro.showToast({ title: '请先选择预约日期', icon: 'none' })
      return
    }
    if (!hasCTReport) {
      Taro.showToast({ title: '请先上传CT报告', icon: 'none' })
      return
    }
    const patientId = userInfo?.patientProfileId
    const stageId = userInfo?.backendStageId
    if (!patientId || !stageId) {
      Taro.showToast({ title: '用户信息不完整', icon: 'none' })
      return
    }
    setConsultLoading(true)
    try {
      let freshList = homeAppointments
      try {
        const raw = await listMyAppointments(patientId)
        if (Array.isArray(raw)) { freshList = raw; setHomeAppointments(raw) }
      } catch { /* use local */ }
      if (!canBookPreDiagnosisVideoConsult(userInfo, freshList, { userOnPreDiagnosisHomeStage: true })) {
        if (getPreDiagnosisMonthlyVideoLimitByTier(userInfo) <= 0) {
          Taro.showToast({ title: '当前档位在诊断前不包含视频问诊，请升级权益', icon: 'none' })
        } else if (!canBookVideoConsult(userInfo)) {
          Taro.showToast({ title: '当前版本不包含视频问诊，请升级权益', icon: 'none' })
        } else {
          Taro.showToast({ title: '本月诊断前视频问诊预约次数已达权益包上限', icon: 'none' })
        }
        setConsultLoading(false)
        return
      }
      const preferredTime = `${consultBooking.requestDate}T00:00:00+08:00`
      const resp = await createAppointment({
        patient_id: patientId,
        stage_id: stageId,
        appointment_type: 'video_call',
        preferred_time: preferredTime,
      })
      mapAppointmentToState(resp as RawAppointment)
      await loadVideoConsultGroups()
      Taro.showModal({ title: '预约已提交', content: '一周内预约专家待确定', showCancel: false })
    } catch (e: unknown) {
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '预约申请失败'
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setConsultLoading(false)
    }
  }, [locked, consultBooking, hasCTReport, userInfo, mapAppointmentToState, loadVideoConsultGroups, formatTimeRange])

  const confirmConsultNotice = useCallback(async () => {
    if (blockIfStageLocked(locked)) return
    const aid = consultBooking.appointmentId
    const patientId = userInfo?.patientProfileId
    if (!aid || !patientId) return
    try {
      const appt = await confirmAppointment(aid, { patient_id: patientId })
      mapAppointmentToState(appt as RawAppointment)
      await loadVideoConsultGroups()
      Taro.showToast({ title: '已确认参加', icon: 'success' })
    } catch (e: unknown) {
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '确认失败'
      Taro.showToast({ title: msg, icon: 'none' })
    }
  }, [locked, consultBooking.appointmentId, userInfo?.patientProfileId, mapAppointmentToState, loadVideoConsultGroups])

  const openDetail = useCallback(async (g: VideoConsultGroup) => {
    setDetailGroup(g)
    setDetailAppt(null)
    setShowDetail(true)
    try {
      const appt = await getAppointment(g.appointmentId, true)
      setDetailAppt(appt as RawAppointment)
    } catch {
      setDetailAppt(null)
    }
  }, [])

  const consultScheduleParts = useMemo(
    () => (consultBooking.scheduledAt ? parseConsultScheduleParts(consultBooking.scheduledAt) : null),
    [consultBooking.scheduledAt],
  )

  const multiList = useMemo(() => {
    if (completedGroups.length <= 1) return completedGroups
    return recordsExpanded ? completedGroups : completedGroups.slice(0, 1)
  }, [completedGroups, recordsExpanded])

  const submitOffline = useCallback(async () => {
    if (blockIfStageLocked(locked)) return
    if (!offlineBooking.requestDate) {
      Taro.showToast({ title: '请先选择复诊时间', icon: 'none' })
      return
    }
    const patientId = userInfo?.patientProfileId
    const stageId = userInfo?.backendStageId
    if (!patientId || !stageId) {
      Taro.showToast({ title: '用户信息不完整', icon: 'none' })
      return
    }
    setOfflineLoading(true)
    try {
      let freshList = homeAppointments
      try {
        const raw = await listMyAppointments(patientId)
        if (Array.isArray(raw)) { freshList = raw; setHomeAppointments(raw) }
      } catch { /* use local */ }
      if (!canBookPreDiagnosisInPersonConsult(userInfo, freshList, { userOnPreDiagnosisHomeStage: true })) {
        if (getPreDiagnosisMonthlyInPersonLimitByTier(userInfo) <= 0) {
          Taro.showToast({ title: '当前档位在诊断前不包含面诊预约，请升级权益', icon: 'none' })
        } else if (!canBookInPersonConsult(userInfo)) {
          Taro.showToast({ title: '当前版本不包含面诊预约，请升级权益', icon: 'none' })
        } else {
          Taro.showToast({ title: '本月诊断前面诊预约次数已达权益包上限', icon: 'none' })
        }
        setOfflineLoading(false)
        return
      }
      const preferredTime = `${offlineBooking.requestDate}T09:00:00+08:00`
      const resp = await createAppointment({
        patient_id: patientId,
        stage_id: stageId,
        appointment_type: 'in_person',
        preferred_time: preferredTime,
        notes: '线下面诊预约',
      })
      mapOfflineAppointmentToState(resp as RawAppointment)
      try {
        const syncList = await listMyAppointments(patientId)
        if (Array.isArray(syncList)) setHomeAppointments(syncList)
      } catch { /* ignore */ }
      Taro.showModal({ title: '预约已提交', content: '一周内预约专家线下号待确定', showCancel: false })
    } catch (e: unknown) {
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '提交失败'
      Taro.showToast({ title: msg, icon: 'none' })
    } finally {
      setOfflineLoading(false)
    }
  }, [locked, offlineBooking.requestDate, userInfo, homeAppointments, mapOfflineAppointmentToState])

  useEffect(() => {
    if (offlineBookingState !== 'pending_confirm' || !offlineBooking.appointmentId) return
    const timer = setInterval(async () => {
      try {
        const appt = await getAppointment(offlineBooking.appointmentId!)
        mapOfflineAppointmentToState(appt as RawAppointment)
      } catch { /* ignore */ }
    }, 30_000)
    return () => clearInterval(timer)
  }, [offlineBookingState, offlineBooking.appointmentId, mapOfflineAppointmentToState])

  const showConclusionBlock = Boolean(lastConclusion?.summary || lastConclusion?.suggestion)

  return (
    <View>
      <View className="stage-card-wrapper">
        <View
          className="upload-report-card"
          onClick={() => guardedNavigate(locked, '/pages/material/upload')}
        >
          <View className="upload-report-top">
            <View className={`upload-report-check ${hasCTReport ? 'checked' : ''}`}>
              {hasCTReport ? <SvgIcon name="success" size={14} color="#fff" /> : null}
            </View>
            <View className="upload-report-body">
              <Text className="upload-report-title">上传检查报告</Text>
              <Text className="upload-report-desc">
                {uploadedRecordCount > 0 ? `已上传 ${uploadedRecordCount} 份资料` : 'CT、验血等资料'}
              </Text>
            </View>
          </View>
          <View className="upload-report-bottom">
            <View className="upload-report-tag">
              <Text>就诊前</Text>
            </View>
            <View
              className="upload-report-btn"
              onClick={e => {
                e.stopPropagation()
                guardedNavigate(locked, '/pages/material/upload')
              }}
            >
              <Text className="upload-report-btn-inner">去完成</Text>
            </View>
          </View>
        </View>
        {locked ? (
          <View className="stage-card-mask">
            <Text className="stage-card-mask-text">
              请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
            </Text>
          </View>
        ) : null}
      </View>

      {consultState === 'apply_pending' && (
        <View className="stage-card-wrapper">
          <View className="rv-consult-remaining-pill pre-diagnosis-quota-pill">
            {preDiagnosisVideoQuotaUnlimited ? (
              <Text className="rv-consult-badge">诊断前视频 · 不限次数</Text>
            ) : (
              <Text className="rv-consult-badge">剩余 {preDiagnosisVideoRemaining} 次</Text>
            )}
          </View>
          <View className="video-apply-card">
            <View className="video-apply-head">
              <Text className="video-apply-title">线上视频预约申请</Text>
              <Text className="video-apply-status">待申请</Text>
            </View>
            <Text className="video-apply-desc">请选择医生和希望预约的时间段并提交申请。</Text>
            {!hasCTReport && (
              <View className="ct-hint">
                <SvgIcon name="info" size={14} />
                <Text>只有上传CT报告，方可进行预约申请</Text>
              </View>
            )}
            <View className="video-apply-form">
              <View className="date-picker-trigger" onClick={() => !locked && setShowDoctorPicker(true)}>
                <View className="date-picker-trigger-left">
                  <View className="date-picker-icon-wrap date-picker-icon-wrap--doctor">
                    <SvgIcon name="doctor" size={14} color="#fff" />
                  </View>
                  <View className="date-picker-trigger-text">
                    <Text className="date-picker-label">选择医生</Text>
                    <Text className={`date-picker-value ${!consultBooking.selectedDoctorId ? 'placeholder' : ''}`}>
                      {selectedDoctorInfo(consultBooking.selectedDoctorId)
                        ? `${selectedDoctorInfo(consultBooking.selectedDoctorId)!.name} · ${selectedDoctorInfo(consultBooking.selectedDoctorId)!.title}`
                        : '点击选择医生'}
                    </Text>
                  </View>
                </View>
                <SvgIcon name="arrow" size={14} color="#D0D5DD" className="date-picker-arrow" />
              </View>
              <View className="date-picker-trigger" onClick={() => !locked && setShowConsultDate(true)}>
                <View className="date-picker-trigger-left">
                  <View className="date-picker-icon-wrap">
                    <SvgIcon name="calendar" size={14} color="#fff" />
                  </View>
                  <View className="date-picker-trigger-text">
                    <Text className="date-picker-label">预约日期</Text>
                    <Text className={`date-picker-value ${!consultBooking.requestDate ? 'placeholder' : ''}`}>
                      {consultBooking.requestDate ? formatDisplayDate(consultBooking.requestDate) : '点击选择日期'}
                    </Text>
                  </View>
                </View>
                <SvgIcon name="arrow" size={14} color="#D0D5DD" className="date-picker-arrow" />
              </View>
              <View className="date-picker-trigger" onClick={() => !locked && setShowTimePicker(true)}>
                <View className="date-picker-trigger-left">
                  <View className="date-picker-icon-wrap date-picker-icon-wrap--time">
                    <SvgIcon name="clockCircle" size={14} color="#fff" />
                  </View>
                  <View className="date-picker-trigger-text">
                    <Text className="date-picker-label">预约时间段</Text>
                    <Text className={`date-picker-value ${!consultBooking.startTime ? 'placeholder' : ''}`}>
                      {formatTimeRange() || '点击选择时间段'}
                    </Text>
                  </View>
                </View>
                <SvgIcon name="arrow" size={14} color="#D0D5DD" className="date-picker-arrow" />
              </View>
              <Button
                type="primary"
                className="medical-cta-btn"
                loading={consultLoading}
                disabled={!hasCTReport || !canBookVideoConsultComputed}
                onClick={() => void submitConsultBooking()}
              >
                申请预约
              </Button>
              {hasCTReport && !canBookVideoConsultComputed && (
                <View className="ct-hint">
                  <SvgIcon name="info" size={14} />
                  <Text>
                    {preDiagnosisVideoStaticBlocked
                      ? '体验版等档位在诊断前为 0 次/月视频问诊，请升级权益后预约'
                      : !videoConsultTierOk
                        ? '当前权益暂无视频问诊预约次数，请升级版本'
                        : '本月诊断前视频问诊预约次数已达权益包上限，下月恢复或升级权益'}
                  </Text>
                </View>
              )}
              {!preDiagnosisVideoQuotaUnlimited && (
                <View className="fu-remaining-inline pre-diagnosis-quota-inline">
                  <SvgIcon name="coupon" size={13} color="#7C3AED" />
                  <Text>
                    本月已用 <Text style={{ color: '#7C3AED', fontWeight: 700 }}>{preDiagnosisVideoUsedThisMonth}</Text> 次 / 限额{' '}
                    <Text style={{ color: '#7C3AED', fontWeight: 700 }}>{preDiagnosisVideoMonthlyLimit}</Text> 次
                  </Text>
                </View>
              )}
            </View>
          </View>
          {preDiagnosisVideoStaticBlocked ? (
            <View className="stage-card-mask stage-card-mask--upgrade" onClick={openUpgradeCarePackage}>
              <SvgIcon name="lock" size={14} color="#9CA3B8" />
              <Text className="stage-card-mask-text">当前档位不含视频问诊，请升级权益包</Text>
            </View>
          ) : !videoConsultTierOk ? (
            <View className="stage-card-mask stage-card-mask--upgrade" onClick={openUpgradeCarePackage}>
              <SvgIcon name="lock" size={14} color="#9CA3B8" />
              <Text className="stage-card-mask-text">请升级权益包</Text>
            </View>
          ) : preDiagnosisVideoQuotaBlocked ? (
            <View className="stage-card-mask">
              <SvgIcon name="lock" size={14} color="#9CA3B8" />
              <Text className="stage-card-mask-text">本月视频问诊次数已达上限</Text>
            </View>
          ) : locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {consultState === 'notice_pending_confirm' && !consultBooking.scheduledAt && (
        <View className="stage-card-wrapper">
          <View className="bp-card bp-card--video">
            <View className="bp-header">
              <View className="bp-icon-wrap bp-icon--video">
                <SvgIcon name="play" size={14} color="#fff" />
              </View>
              <View className="bp-title-wrap">
                <Text className="bp-title">线上视频预约</Text>
                <Text className="bp-subtitle">在线远程视频咨询</Text>
              </View>
              <View className="bp-badge">
                <View className="bp-badge-dot" />
                <Text>已提交</Text>
              </View>
            </View>
            <View className="bp-progress">
              <View className="bp-step bp-step--done">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">提交申请</Text>
              </View>
              <View className="bp-step-line bp-step-line--done" />
              <View className="bp-step bp-step--active">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">专家确认</Text>
              </View>
              <View className="bp-step-line" />
              <View className="bp-step">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">开始咨询</Text>
              </View>
            </View>
            <View className="bp-info">
              <View className="bp-info-row">
                <Text className="bp-info-label">预约医生</Text>
                <Text className="bp-info-value">{selectedDoctorInfo(consultBooking.selectedDoctorId)?.name || '—'}</Text>
              </View>
              <View className="bp-info-row">
                <Text className="bp-info-label">预约日期</Text>
                <Text className="bp-info-value">{consultBooking.requestDate || '—'}</Text>
              </View>
              {!!consultBooking.startTime && (
                <View className="bp-info-row">
                  <Text className="bp-info-label">预约时段</Text>
                  <Text className="bp-info-value">{formatTimeRange()}</Text>
                </View>
              )}
            </View>
            <View className="bp-tip">
              <Text>申请已提交，等待医生确认时间</Text>
            </View>
          </View>
          {locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {consultState === 'notice_pending_confirm' && !!consultBooking.scheduledAt && (
        <View className="stage-card-wrapper">
          <View className="video-notice-card">
            <View className="video-notice-header">
              <View className="video-notice-icon">
                <SvgIcon name="bell" size={18} color="#fff" />
              </View>
              <View className="video-notice-title-wrap">
                <Text className="video-notice-title">线上咨询时间通知</Text>
                <Text className="video-notice-badge">待确认</Text>
              </View>
            </View>
            <View className="video-notice-info-list">
              <View className="video-notice-info-row">
                <Text className="video-notice-label">咨询时间</Text>
                <Text className="video-notice-value">{formatDateTimeISO(consultBooking.scheduledAt)}</Text>
              </View>
              {consultBooking.assignedDoctorId ? (
                <View className="video-notice-info-row">
                  <Text className="video-notice-label">负责医生</Text>
                  <Text className="video-notice-value">已分配</Text>
                </View>
              ) : null}
            </View>
            <Text className="video-notice-tip">请确认收到通知，并准时参加线上视频咨询</Text>
            <Button type="primary" className="medical-cta-btn" onClick={() => void confirmConsultNotice()}>
              确认并准时参加
            </Button>
          </View>
          {locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {consultState === 'session_ready' && (
        <View className="stage-card-wrapper">
          <View className="video-session-card">
            <View className="vs-header">
              <View className="vs-icon-wrap">
                <SvgIcon name="phone" size={14} color="#fff" />
              </View>
              <View className="vs-title-wrap">
                <Text className="vs-title">线上咨询会话</Text>
              </View>
            </View>
            {consultScheduleParts ? (
              <View className="vs-time-showcase">
                <Text className="vs-time-lead">您的线上咨询时间</Text>
                <View className="vs-time-core">
                  <Text className="vs-time-clock">{consultScheduleParts.time}</Text>
                  <View className="vs-time-divider" />
                  <View className="vs-time-meta">
                    <Text className="vs-time-date">{consultScheduleParts.date}</Text>
                    <Text className="vs-time-weekday">{consultScheduleParts.weekday}</Text>
                  </View>
                </View>
              </View>
            ) : (
              <View className="vs-time-showcase vs-time-showcase--empty">
                <Text className="vs-time-lead">您的线上咨询时间</Text>
                <Text className="vs-time-clock" style={{ fontSize: 28, color: '#a8a29e' }}>
                  等待排期
                </Text>
              </View>
            )}
            <View className="vs-tip vs-tip--remind">
              <Text>请提前 10 分钟打开此页面，保持网络畅通，准备接听</Text>
            </View>
          </View>
          {locked ? (
            <View className="stage-card-mask">
              <Text className="stage-card-mask-text">
                请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {completedGroups.length > 0 && (
        <View className="video-consult-records-wrap video-consult-records-wrap--under-appt">
          {completedGroups.length === 1 ? (
            <View className="video-consult-record-card video-consult-record-card--single" onClick={() => void openDetail(completedGroups[0])}>
              <View className="vcr-single-head">
                <View className="vcr-single-icon-wrap">
                  <SvgIcon name="play" size={14} color="#fff" />
                </View>
                <View className="vcr-single-head-text">
                  <Text className="vcr-single-title">视频咨询已完成</Text>
                  <Text className="vcr-single-time">{formatDateTimeISO(completedGroups[0].scheduledTime || '') || '—'}</Text>
                </View>
                <Text className="vcr-tag-done">已完成</Text>
              </View>
              <Text className="vcr-single-sub">
                本次预约共 {completedGroups[0].callCount} 次视频通话 · 点击查看详情
              </Text>
              <SvgIcon name="arrow" size={14} color="#999" className="vcr-card-arrow" />
            </View>
          ) : (
            <View className="vcr-multi-card">
              <View className="vcr-multi-header" onClick={() => setRecordsExpanded(!recordsExpanded)}>
                <View className="vcr-multi-header-left">
                  <View className="vcr-multi-icon-wrap">
                    <SvgIcon name="play" size={13} color="#fff" />
                  </View>
                  <Text className="vcr-multi-summary">
                    已完成 {completedGroups.length} 次视频咨询预约
                  </Text>
                </View>
                <SvgIcon name={recordsExpanded ? 'arrowUp' : 'arrowDown'} size={14} color="#999" />
              </View>
              <View className="video-consult-records-list video-consult-records-list--flat">
                {multiList.map((g, idx) => (
                  <View key={g.appointmentId} className={`vcr-item-row ${idx < multiList.length - 1 ? 'vcr-item-row--bordered' : ''}`} onClick={() => void openDetail(g)}>
                    <View className="vcr-item-text">
                      <Text className="vcr-item-title">{formatDateTimeISO(g.scheduledTime || '') || `预约 #${g.appointmentId}`}</Text>
                      <Text className="vcr-item-meta">共 {g.callCount} 次通话 · 查看详情</Text>
                    </View>
                    <SvgIcon name="arrow" size={14} color="#C0C8D4" className="vcr-item-arrow" />
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {showConclusionBlock && (
        <View className="video-conclusion-card video-conclusion-card--section">
          <View className="video-conclusion-head">
            <View className="video-conclusion-icon-wrap">
              <SvgIcon name="medal" size={14} color="#fff" />
            </View>
            <Text className="video-conclusion-title">医生咨询结论</Text>
          </View>
          {lastConclusion?.summary ? <Text className="video-conclusion-text">{lastConclusion.summary}</Text> : null}
          {lastConclusion?.suggestion ? (
            <Text className="video-conclusion-text video-conclusion-muted">{lastConclusion.suggestion}</Text>
          ) : null}
        </View>
      )}

      <View className="stage-card-wrapper offline-booking-wrapper">
        {offlineBookingState === 'request_form' && (
          <View className="rv-consult-remaining-pill pre-diagnosis-quota-pill">
            {preDiagnosisInPersonQuotaUnlimited ? (
              <Text className="rv-consult-badge">诊断前面诊 · 不限次数</Text>
            ) : (
              <Text className="rv-consult-badge">剩余 {preDiagnosisInPersonRemaining} 次</Text>
            )}
          </View>
        )}
        {offlineBookingState === 'request_form' && (
          <View className="video-apply-card">
            <View className="video-apply-head">
              <Text className="video-apply-title">面诊预约申请</Text>
              <Text className="video-apply-status">待申请</Text>
            </View>
            <Text className="video-apply-desc">请选择期望复诊日期并提交申请，医院将在一周内确认具体面诊时间。</Text>
            <View className="video-apply-form">
              <View className="date-picker-trigger" onClick={() => !locked && setShowOfflineDate(true)}>
                <View className="date-picker-trigger-left">
                  <View className="date-picker-icon-wrap">
                    <SvgIcon name="calendar" size={14} color="#fff" />
                  </View>
                  <View className="date-picker-trigger-text">
                    <Text className="date-picker-label">期望时间</Text>
                    <Text className={`date-picker-value ${!offlineBooking.requestDate ? 'placeholder' : ''}`}>
                      {offlineBooking.requestDate ? formatDisplayDate(offlineBooking.requestDate) : '点击选择复诊时间'}
                    </Text>
                  </View>
                </View>
                <SvgIcon name="arrow" size={14} color="#D0D5DD" className="date-picker-arrow" />
              </View>
              <Button
                type="primary"
                className="medical-cta-btn"
                loading={offlineLoading}
                disabled={!canBookInPersonConsultComputed}
                onClick={() => void submitOffline()}
              >
                提交预约申请
              </Button>
              {inPersonConsultTierOk && preDiagnosisInPersonQuotaBlocked && (
                <View className="ct-hint">
                  <SvgIcon name="info" size={14} />
                  <Text>本月诊断前面诊预约次数已达权益包上限，下月恢复或升级权益</Text>
                </View>
              )}
              {inPersonConsultTierOk && !preDiagnosisInPersonQuotaUnlimited && (
                <View className="fu-remaining-inline pre-diagnosis-quota-inline">
                  <SvgIcon name="coupon" size={13} color="#7C3AED" />
                  <Text>
                    本月已用 <Text style={{ color: '#7C3AED', fontWeight: 700 }}>{preDiagnosisInPersonUsedThisMonth}</Text> 次 / 限额{' '}
                    <Text style={{ color: '#7C3AED', fontWeight: 700 }}>{preDiagnosisInPersonMonthlyLimit}</Text> 次
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}
        {offlineBookingState === 'pending_confirm' && (
          <View className="bp-card bp-card--video">
            <View className="bp-header">
              <View className="bp-icon-wrap bp-icon--video">
                <SvgIcon name="location" size={14} color="#fff" />
              </View>
              <View className="bp-title-wrap">
                <Text className="bp-title">面诊预约</Text>
                <Text className="bp-subtitle">医院到院面诊</Text>
              </View>
              <View className="bp-badge">
                <View className="bp-badge-dot" />
                <Text>待确认</Text>
              </View>
            </View>
            <View className="bp-progress">
              <View className="bp-step bp-step--done">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">提交申请</Text>
              </View>
              <View className="bp-step-line bp-step-line--done" />
              <View className="bp-step bp-step--active">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">医院确认</Text>
              </View>
              <View className="bp-step-line" />
              <View className="bp-step">
                <View className="bp-step-dot" />
                <Text className="bp-step-label">到院就诊</Text>
              </View>
            </View>
            <View className="bp-info">
              <View className="bp-info-row">
                <SvgIcon name="calendar" size={15} />
                <Text className="bp-info-label">期望时间</Text>
                <Text className="bp-info-value">{offlineBooking.requestDate ? formatDisplayDate(offlineBooking.requestDate) : '—'}</Text>
              </View>
              <View className="bp-info-row">
                <SvgIcon name="doctor" size={15} />
                <Text className="bp-info-label">预约医生</Text>
                <Text className="bp-info-value bp-info-value--muted">待医院分配</Text>
              </View>
            </View>
            <View className="bp-tip">
              <SvgIcon name="info" size={13} />
              <Text>预约申请已提交，医院将尽快确认并安排时间</Text>
            </View>
          </View>
        )}
        {offlineBookingState === 'confirmed' && (
          <View className="video-notice-card">
            <View className="video-notice-header">
              <View className="video-notice-icon">
                <SvgIcon name="location" size={18} color="#fff" />
              </View>
              <View className="video-notice-title-wrap">
                <Text className="video-notice-title">面诊时间通知</Text>
                <Text className={`video-notice-badge ${offlineBooking.status === 'completed' ? 'video-notice-badge--success' : ''}`}>
                  {offlineBooking.status === 'completed' ? '已完成' : '已确认'}
                </Text>
              </View>
            </View>
            <View className="video-notice-info-list">
              <View className="video-notice-info-row">
                <SvgIcon name="clockCircle" size={15} color="#f08c00" />
                <Text className="video-notice-label">复诊时间</Text>
                <Text className="video-notice-value">
                  {offlineBooking.scheduledAt
                    ? formatDateTimeISO(offlineBooking.scheduledAt)
                    : offlineBooking.requestDate
                      ? formatDisplayDate(offlineBooking.requestDate)
                      : '—'}
                </Text>
              </View>
              <View className="video-notice-info-row">
                <SvgIcon name="doctor" size={15} color="#10b981" />
                <Text className="video-notice-label">预约医生</Text>
                <Text className="video-notice-value">{offlineBooking.assignedDoctorId ? '已分配主治医生' : '已分配'}</Text>
              </View>
            </View>
            <Text className="video-notice-tip">请按预约时间到院参加面诊，如有变动请联系医院</Text>
          </View>
        )}
        {preDiagnosisInPersonStaticBlocked ? (
          <View className="stage-card-mask stage-card-mask--upgrade" onClick={openUpgradeCarePackage}>
            <SvgIcon name="lock" size={18} color="#9CA3B8" />
            <Text className="stage-card-mask-text">当前档位不含诊断前面诊，请升级权益包</Text>
          </View>
        ) : !inPersonConsultTierOk ? (
          <View className="stage-card-mask stage-card-mask--upgrade" onClick={openUpgradeCarePackage}>
            <SvgIcon name="lock" size={18} color="#9CA3B8" />
            <Text className="stage-card-mask-text">请升级权益包</Text>
          </View>
        ) : preDiagnosisInPersonQuotaBlocked ? (
          <View className="stage-card-mask">
            <SvgIcon name="lock" size={18} color="#9CA3B8" />
            <Text className="stage-card-mask-text">本月诊断前面诊次数已达上限</Text>
          </View>
        ) : locked ? (
          <View className="stage-card-mask">
            <Text className="stage-card-mask-text">
              请先完成<Text className="stage-card-mask-em">{currentStageName}</Text>阶段
            </Text>
          </View>
        ) : null}
      </View>

      <Popup visible={showDoctorPicker} position="bottom" round onClose={() => setShowDoctorPicker(false)}>
        <View className="doctor-picker-sheet">
          <View className="doctor-picker-header">
            <Text className="doctor-picker-title">选择咨询医生</Text>
            <Text className="doctor-picker-close" onClick={() => setShowDoctorPicker(false)}>✕</Text>
          </View>
          <ScrollView scrollY style={{ maxHeight: '55vh' }} className="doctor-picker-list">
            {doctors.map(doc => (
              <View
                key={doc.id}
                className={`doctor-picker-item ${consultBooking.selectedDoctorId === doc.id ? 'doctor-picker-item--active' : ''}`}
                onClick={() => {
                  setConsultBooking(prev => ({ ...prev, selectedDoctorId: doc.id }))
                  setShowDoctorPicker(false)
                }}
              >
                <View className="doctor-picker-avatar">
                  <SvgIcon name="user" size={14} color="#2F4F4F" />
                </View>
                <View className="doctor-picker-info">
                  <View className="doctor-picker-name-row">
                    <Text className="doctor-picker-name">{doc.name}</Text>
                    <Text className="doctor-picker-title-tag">{doc.title}</Text>
                  </View>
                  <Text className="doctor-picker-desc">{doc.desc}</Text>
                  <View className="doctor-picker-tags">
                    {doc.tags.map(tag => (
                      <Text key={tag} className="doctor-picker-tag">{tag}</Text>
                    ))}
                  </View>
                </View>
                {consultBooking.selectedDoctorId === doc.id ? <SvgIcon name="success" size={14} color="#f08c00" className="doctor-picker-check" /> : null}
              </View>
            ))}
          </ScrollView>
        </View>
      </Popup>

      <Calendar
        popup
        visible={showConsultDate}
        viewMode="day"
        firstDayOfWeek={0}
        disableDate={() => false}
        startDate={consultPickerMin}
        endDate={pickerMax}
        defaultValue={consultBooking.requestDate}
        onClose={() => setShowConsultDate(false)}
        onConfirm={v => {
          setConsultBooking(prev => ({ ...prev, requestDate: extractCalendarDate(v) }))
          setShowConsultDate(false)
        }}
        title="选择预约日期"
        confirmText="确认选择"
      />

      <Calendar
        popup
        visible={showOfflineDate}
        viewMode="day"
        firstDayOfWeek={0}
        disableDate={() => false}
        startDate={pickerMinToday}
        endDate={pickerMax}
        defaultValue={offlineBooking.requestDate}
        onClose={() => setShowOfflineDate(false)}
        onConfirm={v => {
          setOfflineBooking(prev => ({ ...prev, requestDate: extractCalendarDate(v) }))
          setShowOfflineDate(false)
        }}
        title="选择复诊时间"
        confirmText="确认选择"
      />

      <Popup visible={showTimePicker} position="bottom" round onClose={() => setShowTimePicker(false)}>
        <View className="time-range-sheet">
          <View className="doctor-picker-header">
            <Text className="doctor-picker-title">选择预约时间段</Text>
            <Text className="doctor-picker-close" onClick={() => setShowTimePicker(false)}>✕</Text>
          </View>
          <View className="time-range-body">
            <View className="time-range-col">
              <Text className="time-range-label">开始时间</Text>
              <View className="time-range-options">
                {TIME_SLOTS.map(t => (
                  <View
                    key={`s-${t}`}
                    className={`time-slot-btn ${consultBooking.startTime === t ? 'time-slot-btn--active' : ''} ${
                      consultBooking.endTime && t >= consultBooking.endTime ? 'time-slot-btn--disabled' : ''
                    }`}
                    onClick={() => {
                      if (consultBooking.endTime && t >= consultBooking.endTime) return
                      setConsultBooking(prev => ({ ...prev, startTime: t }))
                    }}
                  >
                    <Text>{t}</Text>
                  </View>
                ))}
              </View>
            </View>
            <View className="time-range-col">
              <Text className="time-range-label">结束时间</Text>
              <View className="time-range-options">
                {TIME_SLOTS.map(t => (
                  <View
                    key={`e-${t}`}
                    className={`time-slot-btn ${consultBooking.endTime === t ? 'time-slot-btn--active' : ''} ${
                      consultBooking.startTime && t <= consultBooking.startTime ? 'time-slot-btn--disabled' : ''
                    }`}
                    onClick={() => {
                      if (consultBooking.startTime && t <= consultBooking.startTime) return
                      setConsultBooking(prev => ({ ...prev, endTime: t }))
                    }}
                  >
                    <Text>{t}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
          <View className="time-range-footer">
            <Button
              type="primary"
              className="medical-cta-btn"
              disabled={!consultBooking.startTime || !consultBooking.endTime}
              onClick={() => setShowTimePicker(false)}
            >
              确认时间段
            </Button>
          </View>
        </View>
      </Popup>

      <Popup visible={showDetail} position="bottom" round onClose={() => setShowDetail(false)}>
        {detailGroup ? (
          <ScrollView scrollY className="video-consult-detail-sheet">
            <View className="vcds-handle" />
            <View className="vcds-header">
              <Text className="vcds-title">预约通话详情</Text>
              <Text className="vcds-subtitle">本次预约共 {detailGroup.callCount} 次视频通话</Text>
            </View>
            <View className="vcds-block">
              <View className="vcds-row">
                <Text className="vcds-k">预约编号</Text>
                <Text className="vcds-v vcds-v--id">{detailGroup.appointmentId}</Text>
              </View>
              <View className="vcds-row">
                <Text className="vcds-k">预约状态</Text>
                <Text className="vcds-v">{videoAppointmentStatusLabel(detailGroup.appointmentStatus)}</Text>
              </View>
              <View className="vcds-row">
                <Text className="vcds-k">咨询时间</Text>
                <Text className="vcds-v">{formatDateTimeISO(detailGroup.scheduledTime || '') || '—'}</Text>
              </View>
            </View>
            {detailAppt?.conclusion ? (
              <View className="vcds-conclusion-block">
                <Text className="vcds-conclusion-heading">医生咨询结论</Text>
                {detailAppt.conclusion.summary ? (
                  <Text className="vcds-conclusion-summary">{detailAppt.conclusion.summary}</Text>
                ) : null}
                {detailAppt.conclusion.suggestion ? (
                  <Text className="vcds-conclusion-suggestion">{String(detailAppt.conclusion.suggestion)}</Text>
                ) : null}
              </View>
            ) : null}
            <View className="vcds-sessions-header">
              <Text className="vcds-sessions-title">通话记录</Text>
              <View className="vcds-sessions-badge"><Text>{detailGroup.callCount} 次</Text></View>
            </View>
            <View className="vcds-session-list">
              {detailGroup.sessions.map((s, idx) => (
                <View key={idx} className="vcds-session-li">
                  <View className="vcds-session-head">
                    <View className="vcds-session-index"><Text>第 {idx + 1} 次</Text></View>
                    {videoSessionStatusLabel(s.session_status) !== '—' && (
                      <Text className="vcds-session-tag">{videoSessionStatusLabel(s.session_status)}</Text>
                    )}
                  </View>
                  {s.planned_start_time ? (
                    <Text className="vcds-session-meta">计划开始：{formatDateTimeISO(String(s.planned_start_time))}</Text>
                  ) : null}
                </View>
              ))}
            </View>
            <Button type="primary" className="medical-cta-btn vcds-close" block onClick={() => setShowDetail(false)}>
              关闭
            </Button>
          </ScrollView>
        ) : null}
      </Popup>

    </View>
  )
}
