import request from './request'
import type { Notification, NotificationPageResult } from '@/types'

type ApiResponse = Record<string, unknown>

const SENDER_STAFF_LABEL: Record<string, string> = {
  system: '系统',
  doctor: '医生',
  physician: '医生',
  nurse: '护士',
  customer_service: '客服',
  customer_support: '客服',
  cs: '客服',
  support: '客服',
}

export function senderStaffTypeLabel(value: string | null | undefined): string {
  if (value == null || value === '') return '无'
  const s = value.trim()
  if (['医生', '护士', '客服'].includes(s)) return s
  const key = s.toLowerCase().replace(/-/g, '_')
  return SENDER_STAFF_LABEL[key] ?? s
}

function pickSenderStaffType(raw: Record<string, unknown>): string | null {
  const candidates = [
    raw.sender_staff_type,
    raw.senderStaffType,
    raw.sender_type,
    raw.senderType,
    raw.sender_role,
    raw.senderRole,
    raw.staff_type,
    raw.staffType,
  ]
  for (const c of candidates) {
    if (c != null && c !== '') return String(c)
  }
  return null
}

export function normalizeNotification(raw: unknown): Notification | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const id = Number(obj.id)
  if (!Number.isFinite(id) || id < 1) return null

  return {
    id,
    title: String(obj.title || ''),
    content: obj.content != null ? String(obj.content) : null,
    is_read: Boolean(obj.is_read),
    display_time: String(obj.send_time || obj.scheduled_send_time || obj.created_at || ''),
    created_at: obj.created_at ? String(obj.created_at) : undefined,
    updated_at: obj.updated_at ? String(obj.updated_at) : undefined,
    user_id: obj.user_id != null ? Number(obj.user_id) : undefined,
    role: obj.role ? String(obj.role) : undefined,
    sender_id: obj.sender_id != null ? Number(obj.sender_id) : null,
    sender_staff_type: pickSenderStaffType(obj),
    send_channel: obj.send_channel ? String(obj.send_channel) : null,
    send_time: obj.send_time ? String(obj.send_time) : null,
    scheduled_send_time: obj.scheduled_send_time ? String(obj.scheduled_send_time) : null,
    read_at: obj.read_at ? String(obj.read_at) : null,
    related_type: obj.related_type ? String(obj.related_type) : null,
    related_id: obj.related_id != null ? Number(obj.related_id) : null,
  }
}

export function normalizeNotificationPage(raw: unknown): NotificationPageResult {
  if (!raw || typeof raw !== 'object') {
    return { items: [], total: 0, page: 1, page_size: 20 }
  }
  const data = raw as Record<string, unknown>
  const itemsRaw = data.items
  if (!Array.isArray(itemsRaw)) {
    return {
      items: [],
      total: Number(data.total) || 0,
      page: Number(data.page) || 1,
      page_size: Number(data.page_size) || 20,
    }
  }
  return {
    items: itemsRaw.map(normalizeNotification).filter(Boolean) as Notification[],
    total: Number(data.total) || 0,
    page: Number(data.page) || 1,
    page_size: Number(data.page_size) || 20,
  }
}

export function parseUnreadCount(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0
  const data = raw as Record<string, unknown>
  if (!('unread_count' in data)) return 0
  const v = Number(data.unread_count)
  return Number.isFinite(v) && v >= 0 ? v : 0
}

export function parseMarkAllReadOut(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  if (!('marked_count' in data)) return null
  const v = Number(data.marked_count)
  return Number.isFinite(v) ? v : null
}

interface ListNotificationsParams {
  page?: number
  page_size?: number
  is_read?: boolean
}

export function listMyNotifications(params: ListNotificationsParams = {}): Promise<ApiResponse> {
  return request<ApiResponse>({ url: '/patient/notifications', data: params })
}

export function getUnreadNotificationCount(): Promise<ApiResponse> {
  return request<ApiResponse>({ url: '/patient/notifications/unread-count', silent: true })
}

export function markNotificationRead(notificationId: number | string): Promise<ApiResponse> {
  return request<ApiResponse>({
    url: `/patient/notifications/${encodeURIComponent(String(notificationId))}/read`,
    method: 'POST',
  })
}

export function markAllNotificationsRead(): Promise<ApiResponse> {
  return request<ApiResponse>({ url: '/patient/notifications/read-all', method: 'POST' })
}
