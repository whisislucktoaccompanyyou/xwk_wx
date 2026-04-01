import { useCallback, useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { createAppointment, listMyAppointments, getAppointment } from '@/api/appointment'
import { navigateTo } from '@/utils/navigate'

const CONSULT_REMAINING_KEY = 'xkw_consult_remaining'
const FU_DOCTOR_NOTE = '随访医生视频复诊预约'
const MAX_CONSULT_COUNT = 4

export type FuDoctorBookingState = 'idle' | 'pending' | 'confirmed'

export interface FuDoctorBooking {
  appointmentId: number | null
  requestDate: string
  scheduledAt: string
  doctorName: string
  doctorTitle: string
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

const defaultBooking = (): FuDoctorBooking => ({
  appointmentId: null,
  requestDate: '',
  scheduledAt: '',
  doctorName: '张主任',
  doctorTitle: '胸外科主任医师',
  status: '',
})

function readConsultRemaining(): number {
  try {
    const v = Taro.getStorageSync(CONSULT_REMAINING_KEY)
    if (v === '' || v == null) return MAX_CONSULT_COUNT
    const n = parseInt(String(v), 10)
    return Number.isNaN(n) ? MAX_CONSULT_COUNT : n
  } catch {
    return MAX_CONSULT_COUNT
  }
}

function writeConsultRemaining(n: number) {
  try {
    Taro.setStorageSync(CONSULT_REMAINING_KEY, String(n))
  } catch { /* ignore */ }
}

function mapAppointmentToState(appt: RawAppointment): {
  state: FuDoctorBookingState
  booking: FuDoctorBooking
} {
  const booking: FuDoctorBooking = {
    appointmentId: appt.id,
    requestDate: appt.preferred_time ? appt.preferred_time.slice(0, 10) : '',
    scheduledAt: String(appt.scheduled_time || ''),
    doctorName: appt.assigned_doctor_name || '张主任',
    doctorTitle: '胸外科主任医师',
    status: String(appt.status || ''),
  }

  const s = booking.status.toLowerCase()
  let state: FuDoctorBookingState = 'pending'

  if (s === 'cancelled' || s === 'no_show') {
    state = 'idle'
  } else if (s === 'confirmed' || s === 'completed' || (s === 'scheduled' && booking.scheduledAt)) {
    state = 'confirmed'
  } else {
    state = 'pending'
  }

  return { state, booking }
}

function computeRemainingFromList(appointments: RawAppointment[]): number {
  const validAppts = appointments.filter(a => {
    const s = String(a.status || '').toLowerCase()
    return s !== 'cancelled' && s !== 'no_show'
  })
  return Math.max(0, MAX_CONSULT_COUNT - validAppts.length)
}

export function useFuDoctorBooking(patientId?: number, backendStageId?: number | null) {
  const [state, setState] = useState<FuDoctorBookingState>('idle')
  const [booking, setBooking] = useState<FuDoctorBooking>(defaultBooking)
  const [submitting, setSubmitting] = useState(false)
  const [consultRemaining, setConsultRemaining] = useState(readConsultRemaining)
  const bookingRef = useRef(booking)

  useEffect(() => {
    bookingRef.current = booking
  }, [booking])

  const refresh = useCallback(async () => {
    if (!patientId) return
    try {
      const listRaw = await listMyAppointments(patientId)
      const list: RawAppointment[] = Array.isArray(listRaw) ? listRaw : []

      const fuAppts = list.filter(
        a => String(a.appointment_type || '').toLowerCase() === 'fu_doctor_video' &&
          String(a.notes || '').includes(FU_DOCTOR_NOTE)
      )

      const remaining = computeRemainingFromList(fuAppts)
      setConsultRemaining(remaining)
      writeConsultRemaining(remaining)

      if (fuAppts.length > 0) {
        const finishedSet = new Set(['completed', 'cancelled', 'no_show'])
        const active = fuAppts.find(a => !finishedSet.has(String(a.status || '').toLowerCase()))
        const pick = active || fuAppts[fuAppts.length - 1]

        let detail: RawAppointment = pick
        try {
          const fresh = await getAppointment(pick.id, true)
          if (fresh && typeof fresh === 'object') detail = fresh as RawAppointment
        } catch { /* use list data */ }

        const pickStatus = String(pick.status || '').toLowerCase()
        if (pickStatus === 'completed' || pickStatus === 'cancelled' || pickStatus === 'no_show') {
          if (!active) {
            setState('idle')
            setBooking(defaultBooking())
            return
          }
        }

        const { state: s, booking: b } = mapAppointmentToState(detail)
        setState(s)
        setBooking(b)
        bookingRef.current = b
      } else {
        setState('idle')
        setBooking(defaultBooking())
      }
    } catch (e) {
      console.warn('[useFuDoctorBooking] refresh failed:', e)
    }
  }, [patientId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const setRequestDate = useCallback((date: string) => {
    setBooking(b => {
      const u = { ...b, requestDate: date }
      bookingRef.current = u
      return u
    })
  }, [])

  const submit = useCallback(async () => {
    const b = bookingRef.current
    if (!b.requestDate || consultRemaining <= 0) return

    setSubmitting(true)
    try {
      if (patientId && backendStageId) {
        const preferredTime = `${b.requestDate}T09:00:00+08:00`
        const resp = await createAppointment({
          patient_id: patientId,
          stage_id: backendStageId,
          appointment_type: 'fu_doctor_video',
          preferred_time: preferredTime,
          notes: FU_DOCTOR_NOTE,
        }) as RawAppointment

        if (resp?.id) {
          const { state: s, booking: newB } = mapAppointmentToState(resp)
          const merged = { ...newB, requestDate: newB.requestDate || b.requestDate }
          setState(s)
          setBooking(merged)
          bookingRef.current = merged

          const nextRem = consultRemaining - 1
          setConsultRemaining(nextRem)
          writeConsultRemaining(nextRem)
        }
      } else {
        const nextRem = consultRemaining - 1
        setConsultRemaining(nextRem)
        writeConsultRemaining(nextRem)
        setState('pending')
      }
      Taro.showToast({ title: '预约申请已提交', icon: 'none' })
    } catch (e: unknown) {
      const err = e as { message?: string }
      Taro.showToast({ title: `预约失败：${err.message || '请重试'}`, icon: 'none' })
    } finally {
      setSubmitting(false)
    }
  }, [consultRemaining, patientId, backendStageId])

  const enterCall = useCallback(() => {
    const b = bookingRef.current
    if (b.appointmentId) {
      navigateTo(`/pages/video-call/index?appointmentId=${b.appointmentId}`)
    } else {
      Taro.showToast({ title: '即将进入视频咨询', icon: 'none' })
    }
  }, [])

  return {
    state,
    booking,
    setBooking,
    setRequestDate,
    submitting,
    consultRemaining,
    submit,
    enterCall,
    refresh,
  }
}
