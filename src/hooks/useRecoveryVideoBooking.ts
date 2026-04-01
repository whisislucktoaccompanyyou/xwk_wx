import { useCallback, useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { createAppointment, listMyAppointments, getAppointment, confirmAppointment } from '@/api/appointment'

const RECOVERY_VIDEO_BOOKING_KEY = 'xkw_recovery_video_booking_state'
const RECOVERY_VIDEO_NOTE = '康复视频咨询预约'

export type RecoveryVideoBookingState = 'booking_open' | 'notice_pending_confirm' | 'session_ready'

export interface RecoveryVideoBooking {
  appointmentId: number | null
  requestDate: string
  scheduledAt: string
  doctorName: string
  doctorTitle: string
  confirmedAt: string
  status: string
}

interface RawAppointment {
  id: number
  appointment_type?: string
  status?: string
  scheduled_time?: string
  preferred_time?: string
  assigned_doctor_id?: number | null
  assigned_doctor_name?: string
  notes?: string
}

const defaultBooking = (): RecoveryVideoBooking => ({
  appointmentId: null,
  requestDate: '',
  scheduledAt: '',
  doctorName: '李护士长',
  doctorTitle: '康复护理团队',
  confirmedAt: '',
  status: '',
})

function mapAppointmentToState(appt: RawAppointment): {
  state: RecoveryVideoBookingState
  booking: RecoveryVideoBooking
} {
  const booking: RecoveryVideoBooking = {
    appointmentId: appt.id,
    requestDate: appt.preferred_time ? appt.preferred_time.slice(0, 10) : '',
    scheduledAt: String(appt.scheduled_time || ''),
    doctorName: appt.assigned_doctor_name || '李护士长',
    doctorTitle: '康复护理团队',
    confirmedAt: '',
    status: String(appt.status || ''),
  }

  const s = booking.status.toLowerCase()
  let state: RecoveryVideoBookingState = 'notice_pending_confirm'

  if (s === 'cancelled' || s === 'no_show') {
    state = 'booking_open'
  } else if (s === 'confirmed' || s === 'completed') {
    state = 'session_ready'
    booking.confirmedAt = new Date().toISOString()
  } else if (s === 'scheduled' && booking.scheduledAt) {
    state = 'notice_pending_confirm'
  } else {
    state = 'notice_pending_confirm'
  }

  return { state, booking }
}

function loadLocalCache(): { state: RecoveryVideoBookingState; booking: RecoveryVideoBooking } | null {
  try {
    const raw = Taro.getStorageSync(RECOVERY_VIDEO_BOOKING_KEY)
    if (!raw || typeof raw !== 'string') return null
    const parsed = JSON.parse(raw) as { state?: string; booking?: Partial<RecoveryVideoBooking> }
    let rawState = (parsed.state || 'booking_open') as string
    if (rawState === 'pending_confirm') rawState = 'notice_pending_confirm'
    const st: RecoveryVideoBookingState =
      rawState === 'booking_open' || rawState === 'notice_pending_confirm' || rawState === 'session_ready'
        ? rawState
        : 'booking_open'
    return { state: st, booking: { ...defaultBooking(), ...parsed.booking } }
  } catch {
    return null
  }
}

function persistLocal(state: RecoveryVideoBookingState, booking: RecoveryVideoBooking) {
  try {
    Taro.setStorageSync(RECOVERY_VIDEO_BOOKING_KEY, JSON.stringify({ state, booking: { ...booking } }))
  } catch { /* ignore */ }
}

export function minRecoveryBookingDateStr(): string {
  const d = new Date()
  d.setDate(d.getDate() + 3)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

interface SubmitOptions {
  isDoctorReview: boolean
}

export function useRecoveryVideoBooking(patientId?: number, backendStageId?: number | null) {
  const [videoState, setVideoState] = useState<RecoveryVideoBookingState>('booking_open')
  const [booking, setBooking] = useState<RecoveryVideoBooking>(defaultBooking)
  const bookingRef = useRef(booking)

  useEffect(() => {
    bookingRef.current = booking
  }, [booking])

  const refresh = useCallback(async () => {
    if (!patientId) {
      const cached = loadLocalCache()
      if (cached) {
        setVideoState(cached.state)
        setBooking(cached.booking)
        bookingRef.current = cached.booking
      }
      return
    }
    try {
      const listRaw = await listMyAppointments(patientId)
      const list: RawAppointment[] = Array.isArray(listRaw) ? listRaw : []

      const recoveryAppts = list.filter(
        a => String(a.appointment_type || '').toLowerCase() === 'recovery_video' &&
          String(a.notes || '').includes(RECOVERY_VIDEO_NOTE)
      )

      if (recoveryAppts.length > 0) {
        const finishedSet = new Set(['completed', 'cancelled', 'no_show'])
        const active = recoveryAppts.find(a => !finishedSet.has(String(a.status || '').toLowerCase()))
        const pick = active || recoveryAppts[recoveryAppts.length - 1]

        let detail: RawAppointment = pick
        try {
          const fresh = await getAppointment(pick.id, true)
          if (fresh && typeof fresh === 'object') detail = fresh as RawAppointment
        } catch { /* use list data */ }

        const { state, booking: b } = mapAppointmentToState(detail)
        setVideoState(state)
        setBooking(b)
        bookingRef.current = b
        persistLocal(state, b)
      } else {
        setVideoState('booking_open')
        setBooking(defaultBooking())
        persistLocal('booking_open', defaultBooking())
      }
    } catch (e) {
      console.warn('[useRecoveryVideoBooking] refresh failed:', e)
      const cached = loadLocalCache()
      if (cached) {
        setVideoState(cached.state)
        setBooking(cached.booking)
        bookingRef.current = cached.booking
      }
    }
  }, [patientId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const submit = useCallback(async (opts: SubmitOptions) => {
    const b = bookingRef.current
    if (!b.requestDate) {
      Taro.showToast({ title: '请先选择预约日期', icon: 'none' })
      return
    }
    if (b.requestDate < minRecoveryBookingDateStr()) {
      Taro.showToast({ title: '预约日期必须在3天之后', icon: 'none' })
      return
    }

    if (patientId && backendStageId) {
      try {
        const preferredTime = `${b.requestDate}T09:00:00+08:00`
        const resp = await createAppointment({
          patient_id: patientId,
          stage_id: backendStageId,
          appointment_type: 'recovery_video',
          preferred_time: preferredTime,
          notes: RECOVERY_VIDEO_NOTE,
        }) as RawAppointment

        if (resp?.id) {
          const { state, booking: newB } = mapAppointmentToState(resp)
          const merged = { ...newB, requestDate: newB.requestDate || b.requestDate }
          setVideoState(state)
          setBooking(merged)
          bookingRef.current = merged
          persistLocal(state, merged)
        }
      } catch (e: unknown) {
        const err = e as { message?: string }
        Taro.showToast({ title: `预约失败：${err.message || '请重试'}`, icon: 'none' })
        return
      }
    } else {
      const next: RecoveryVideoBooking = { ...b, scheduledAt: '', confirmedAt: '', appointmentId: null, status: 'pending' }
      setBooking(next)
      bookingRef.current = next
      setVideoState('notice_pending_confirm')
      persistLocal('notice_pending_confirm', next)
    }

    void Taro.showModal({
      title: '预约已提交',
      content: opts.isDoctorReview
        ? '三日内预约主治医生复诊视频响应待确定'
        : '三日内预约护理团队康复视频响应待确定',
      showCancel: false,
      confirmText: '我知道了',
    })
  }, [patientId, backendStageId])

  const confirmNotice = useCallback(async () => {
    const b = bookingRef.current
    if (!b.scheduledAt) {
      Taro.showToast({ title: '咨询时间尚未确定，请稍候', icon: 'none' })
      return
    }

    if (b.appointmentId && patientId) {
      try {
        await confirmAppointment(b.appointmentId, { patient_id: patientId })
      } catch (e) {
        console.warn('[useRecoveryVideoBooking] confirmNotice API failed:', e)
      }
    }

    const u: RecoveryVideoBooking = { ...b, confirmedAt: new Date().toISOString() }
    setBooking(u)
    bookingRef.current = u
    setVideoState('session_ready')
    persistLocal('session_ready', u)
    Taro.showToast({ title: '已确认参加', icon: 'success' })
  }, [patientId])

  const setRequestDate = useCallback((date: string) => {
    setBooking(b => {
      const u = { ...b, requestDate: date }
      bookingRef.current = u
      return u
    })
  }, [])

  return {
    videoState,
    booking,
    setRequestDate,
    setBooking,
    submit,
    confirmNotice,
    refresh,
  }
}
