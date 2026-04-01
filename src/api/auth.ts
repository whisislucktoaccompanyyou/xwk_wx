import request from './request'
import type { TokenResponse } from '@/types'

export function loginByPhone(phone: string, code: string) {
  return request<TokenResponse>({ url: '/auth/login', method: 'POST', data: { phone, code }, silent: true })
}

export function createUser(phone: string, role = 'patient') {
  return request({ url: '/users', method: 'POST', data: { phone, role }, silent: true })
}

export function getMe(silent = false) {
  return request<{ business_id?: number; patient_id?: number }>({ url: '/auth/me', silent })
}
