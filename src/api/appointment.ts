import request from './request'

export interface CreateAppointmentParams {
  patient_id: number
  stage_id: number
  appointment_type: string
  selected_doctor_id?: number
  preferred_time?: string
  notes?: string
}

export interface CreateAdmissionParams {
  patient_id: number
  stage_id: number
  ward_type: string
  selected_doctor_id?: number
  preferred_time?: string
  admission_purpose?: string
  notes?: string
}

export interface ConfirmAppointmentParams {
  patient_id: number
}

export interface SubmitConclusionParams {
  appointment_id: number
  patient_id: number
  stage_id: number
  summary?: string
  treatment_plan?: string
}

export interface AppointmentOut {
  id: number
  appointment_type?: string
  status?: string
  scheduled_time?: string
  preferred_time?: string
  assigned_doctor_id?: number | null
  assigned_doctor_name?: string
  notes?: string
  patient_id?: number
  stage_id?: number
  created_at?: string
  updated_at?: string
}

export function createAppointment(data: CreateAppointmentParams) {
  return request<AppointmentOut>({ url: '/patient/appointments', method: 'POST', data })
}

export function createAdmissionAppointment(data: CreateAdmissionParams) {
  return request<AppointmentOut>({ url: '/patient/appointments/admission', method: 'POST', data })
}

export function getAppointment(appointmentId: number | string, silent = false) {
  const id = String(appointmentId).trim()
  return request<AppointmentOut>({ url: `/patient/appointments/${encodeURIComponent(id)}`, silent })
}

export function listMyAppointments(patientId: number) {
  return request<AppointmentOut[]>({ url: `/patient/appointments/patient/${patientId}` })
}

export function confirmAppointment(appointmentId: number | string, data: ConfirmAppointmentParams) {
  return request<AppointmentOut>({ url: `/patient/appointments/${appointmentId}/confirm`, method: 'POST', data })
}

export function submitPatientConclusion(data: SubmitConclusionParams) {
  return request({ url: '/patient/conclusions', method: 'POST', data })
}

export interface VideoSessionOut {
  id: number | string
  status?: string
  scheduled_time?: string
  patient_id?: number | string
  patient_name?: string
  assigned_doctor_id?: number | string
  appointment_type?: string
  stage_type?: string
  notes?: string
  conclusion?: string
  created_at?: string
  updated_at?: string
}

export function getVideoSession(sessionId: number | string) {
  const id = String(sessionId).trim()
  return request<VideoSessionOut>({ url: `/patient/video-sessions/${encodeURIComponent(id)}` })
}
