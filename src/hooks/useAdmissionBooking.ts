import { useCallback, useEffect, useState } from 'react'
import { getAppointment, listMyAppointments } from '@/api/appointment'
import type { AppointmentOut } from '@/api/appointment'
import { formatDateTimeISO } from '@/utils/format'

export type AdmissionBookingState = 'select_ward' | 'pending_schedule' | 'pending_confirm' | 'confirmed'

export interface AdmissionBooking {
  appointmentId: number | null
  status: string
  scheduledAt: string
  wardType: '' | 'normal' | 'vip'
  confirmedDate: string
  department: string
}

const ADMISSION_WARD_TAG = /\[ward:(normal|vip)\]/

function parseAdmissionWardFromNotes(notes: string | undefined): '' | 'normal' | 'vip' {
  if (!notes) return ''
  const m = notes.match(ADMISSION_WARD_TAG)
  if (m?.[1] === 'normal' || m?.[1] === 'vip') return m[1]
  return ''
}

function deriveStateFromDetail(detail: AppointmentOut, prev: AdmissionBooking): {
  state: AdmissionBookingState
  booking: AdmissionBooking
} {
  const booking: AdmissionBooking = { ...prev }
  booking.appointmentId = detail.id
  booking.status = String(detail.status || '')
  booking.scheduledAt = String(detail.scheduled_time || '')
  const fromNotes = parseAdmissionWardFromNotes(detail.notes)
  if (fromNotes) booking.wardType = fromNotes

  const s = booking.status.toLowerCase()
  if (s === 'cancelled') {
    return {
      state: 'select_ward',
      booking: {
        ...booking,
        appointmentId: null,
        status: '',
        scheduledAt: '',
      },
    }
  }

  const hasSchedule = Boolean(detail.scheduled_time)
  if (s === 'confirmed' || s === 'completed') {
    return {
      state: 'confirmed',
      booking: {
        ...booking,
        confirmedDate: detail.scheduled_time
          ? formatDateTimeISO(detail.scheduled_time)
          : booking.confirmedDate || '—',
      },
    }
  }
  if (hasSchedule && (s === 'scheduled' || s === 'pending' || s === 'accepted')) {
    return { state: 'pending_confirm', booking }
  }
  return { state: 'pending_schedule', booking }
}

const emptyBookingBase = (): AdmissionBooking => ({
  appointmentId: null,
  status: '',
  scheduledAt: '',
  wardType: '',
  confirmedDate: '',
  department: '胸外科',
})

interface AdmissionSlice {
  bookingState: AdmissionBookingState
  booking: AdmissionBooking
}

export function useAdmissionBooking(patientProfileId: number | undefined) {
  const [slice, setSlice] = useState<AdmissionSlice>({
    bookingState: 'select_ward',
    booking: emptyBookingBase(),
  })
  const [refreshing, setRefreshing] = useState(false)

  const refresh = useCallback(async () => {
    if (!patientProfileId) return
    setRefreshing(true)
    try {
      const listRaw = await listMyAppointments(patientProfileId)
      const list: AppointmentOut[] = Array.isArray(listRaw) ? listRaw : []
      const admissions = list.filter(a => String(a.appointment_type || '').toLowerCase() === 'admission')
      const active = admissions.filter(a => String(a.status || '').toLowerCase() !== 'cancelled')
      const appt = active.length ? [...active].sort((a, b) => b.id - a.id)[0] : null
      if (!appt) {
        setSlice(prev => ({
          bookingState: 'select_ward',
          booking: {
            ...prev.booking,
            appointmentId: null,
            status: '',
            scheduledAt: '',
          },
        }))
        return
      }
      let detail: AppointmentOut = appt
      try {
        const fresh = await getAppointment(appt.id, true)
        if (fresh && typeof fresh === 'object') detail = fresh as AppointmentOut
      } catch {
        /* 列表已够用 */
      }
      setSlice(prev => {
        const { state, booking } = deriveStateFromDetail(detail, prev.booking)
        return { bookingState: state, booking }
      })
    } catch (e) {
      console.warn('[useAdmissionBooking]', e)
    } finally {
      setRefreshing(false)
    }
  }, [patientProfileId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return {
    admissionBookingState: slice.bookingState,
    admissionBooking: slice.booking,
    refresh,
    refreshing,
  }
}
