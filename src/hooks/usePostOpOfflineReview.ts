import { useCallback, useEffect, useState } from 'react'
import Taro from '@tarojs/taro'
import { createAppointment, getAppointment, listMyAppointments } from '@/api/appointment'

export const POST_OP_OFFLINE_REVIEW_NOTE = '1个月术后复查预约'

export type PostOpOfflineReviewUiState = 'request_form' | 'pending_confirm' | 'confirmed'

export interface PostOpOfflineReviewBooking {
  appointmentId: number | null
  stageId: number | null
  requestDate: string
  status: string
  scheduledAt: string
  assignedDoctorId: number | null
  notes: string
}

interface RawAppointment {
  id: number
  appointment_type?: string
  status?: string
  scheduled_time?: string
  preferred_time?: string
  assigned_doctor_id?: number | null
  stage_id?: number | null
  notes?: string
}

const emptyBooking = (): PostOpOfflineReviewBooking => ({
  appointmentId: null,
  stageId: null,
  requestDate: '',
  status: '',
  scheduledAt: '',
  assignedDoctorId: null,
  notes: '',
})

function mapAppointmentToState(appt: RawAppointment): { ui: PostOpOfflineReviewUiState; booking: PostOpOfflineReviewBooking } {
  const booking: PostOpOfflineReviewBooking = {
    appointmentId: appt.id,
    stageId: appt.stage_id ?? null,
    status: String(appt.status || ''),
    scheduledAt: String(appt.scheduled_time || ''),
    assignedDoctorId: appt.assigned_doctor_id ?? null,
    notes: String(appt.notes || ''),
    requestDate: '',
  }
  if (appt.preferred_time) {
    booking.requestDate = appt.preferred_time.slice(0, 10)
  }
  const s = String(appt.status || '').toLowerCase()
  let ui: PostOpOfflineReviewUiState = 'pending_confirm'
  if (s === 'pending' || s === 'accepted') {
    ui = 'pending_confirm'
  } else if (s === 'scheduled' || s === 'confirmed' || s === 'completed') {
    ui = 'confirmed'
  } else if (s === 'cancelled' || s === 'no_show') {
    ui = 'request_form'
  } else {
    ui = 'pending_confirm'
  }
  return { ui, booking }
}

export function usePostOpOfflineReview(
  patientId: number | undefined,
  backendStageId: number | null | undefined
) {
  const [uiState, setUiState] = useState<PostOpOfflineReviewUiState>('request_form')
  const [booking, setBooking] = useState<PostOpOfflineReviewBooking>(emptyBooking)
  const [loading, setLoading] = useState(false)
  const [requestDateDraft, setRequestDateDraft] = useState('')

  const refresh = useCallback(async () => {
    if (!patientId) return
    try {
      const listRaw = await listMyAppointments(patientId)
      const list: RawAppointment[] = Array.isArray(listRaw) ? listRaw : []
      const tag = POST_OP_OFFLINE_REVIEW_NOTE
      const postOpAppts = list.filter(
        a => String(a.appointment_type || '').toLowerCase() === 'in_person' && String(a.notes || '').includes(tag)
      )
      if (postOpAppts.length > 0) {
        const finishedSet = new Set(['completed', 'cancelled', 'no_show'])
        const active = postOpAppts.find(a => !finishedSet.has(String(a.status || '').toLowerCase()))
        const pick = active || postOpAppts[postOpAppts.length - 1]
        let detail = pick
        try {
          const fresh = await getAppointment(pick.id, true)
          if (fresh && typeof fresh === 'object') detail = fresh as RawAppointment
        } catch {
          /* 列表已够用 */
        }
        const { ui, booking: b } = mapAppointmentToState(detail)
        setUiState(ui)
        setBooking(b)
        setRequestDateDraft(b.requestDate)
      } else {
        setUiState('request_form')
        setBooking(emptyBooking())
        setRequestDateDraft('')
      }
    } catch (e) {
      console.warn('[usePostOpOfflineReview]', e)
    }
  }, [patientId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const submit = useCallback(async () => {
    const date = requestDateDraft || booking.requestDate
    if (!date) {
      Taro.showToast({ title: '请先选择复查时间', icon: 'none' })
      return
    }
    if (!patientId || !backendStageId) {
      Taro.showToast({ title: '用户信息不完整，请重新登录', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const preferredTime = `${date}T09:00:00+08:00`
      const resp = await createAppointment({
        patient_id: patientId,
        stage_id: backendStageId,
        appointment_type: 'in_person',
        preferred_time: preferredTime,
        notes: POST_OP_OFFLINE_REVIEW_NOTE,
      })
      const r = resp as RawAppointment
      if (r && r.id) {
        const mapped = mapAppointmentToState(r)
        const b = { ...mapped.booking, requestDate: mapped.booking.requestDate || date }
        setUiState(mapped.ui)
        setBooking(b)
        setRequestDateDraft(b.requestDate)
      }
      await Taro.showModal({
        title: '预约已提交',
        content: '一周内预约专家待确定',
        showCancel: false,
        confirmText: '我知道了',
        confirmColor: '#4F6EF7',
      })
    } catch (e: unknown) {
      const err = e as { message?: string }
      Taro.showToast({ title: `预约申请失败：${err.message || '请重试'}`, icon: 'none' })
    } finally {
      setLoading(false)
    }
  }, [requestDateDraft, booking.requestDate, patientId, backendStageId])

  return {
    uiState,
    booking,
    requestDateDraft,
    setRequestDateDraft,
    loading,
    submit,
    refresh,
  }
}
