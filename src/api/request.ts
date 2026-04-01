import Taro from '@tarojs/taro'
import type { TokenResponse } from '@/types'
import { getApiBaseUrl } from '@/config/apiBase'

const BASE_URL = getApiBaseUrl()

let refreshPromise: Promise<string> | null = null

function getToken(): string {
  return Taro.getStorageSync('token') || ''
}

function getRefreshToken(): string {
  return Taro.getStorageSync('refresh_token') || ''
}

export function persistAuthTokens(data: TokenResponse) {
  if (!data?.access_token) throw new Error('BAD_TOKEN_RESPONSE')
  Taro.setStorageSync('token', data.access_token)
  if (data.refresh_token) {
    Taro.setStorageSync('refresh_token', data.refresh_token)
  }
  if (data.expires_in != null) {
    const sec = Number(data.expires_in)
    if (!Number.isNaN(sec)) {
      Taro.setStorageSync('token_expires_at', String(Date.now() + sec * 1000))
    }
  }
}

export function clearUserLocalState() {
  const keys = ['token', 'refresh_token', 'token_expires_at', 'userInfo', 'med_reminders']
  keys.forEach(k => Taro.removeStorageSync(k))
  try {
    const res = Taro.getStorageInfoSync()
    res.keys.filter(k => k.startsWith('xkw_')).forEach(k => Taro.removeStorageSync(k))
  } catch {}
}

function refreshAccessToken(): Promise<string> {
  const rt = getRefreshToken()
  if (!rt) return Promise.reject(new Error('NO_REFRESH_TOKEN'))
  if (refreshPromise) return refreshPromise

  refreshPromise = new Promise<string>((resolve, reject) => {
    Taro.request({
      url: `${BASE_URL}/auth/refresh`,
      method: 'POST',
      data: { refresh_token: rt },
      header: { 'Content-Type': 'application/json' },
      success(res) {
        if (res.statusCode === 200 && res.data?.access_token) {
          persistAuthTokens(res.data)
          resolve(res.data.access_token)
        } else {
          reject(new Error('REFRESH_FAILED'))
        }
      },
      fail: () => reject(new Error('REFRESH_NETWORK_ERROR')),
    })
  }).finally(() => { refreshPromise = null })

  return refreshPromise
}

let isRedirecting = false
let _onAuthFailure: (() => void) | null = null

export function registerAuthFailureHandler(handler: () => void) {
  _onAuthFailure = handler
}

function handleAuthFailure(msg: string) {
  clearUserLocalState()
  _onAuthFailure?.()
  if (!isRedirecting) {
    isRedirecting = true
    Taro.showToast({ title: msg, icon: 'none', duration: 2000 })
    Taro.reLaunch({ url: '/pages/login/index' })
    setTimeout(() => { isRedirecting = false }, 3000)
  }
}

export async function logoutRemote() {
  const access = getToken()
  const rt = getRefreshToken()
  if (!access) return
  try {
    await request({ url: '/auth/logout', method: 'POST', data: rt ? { refresh_token: rt } : {} })
  } catch {}
}

interface RequestOptions {
  url: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  data?: any
  header?: Record<string, string>
  silent?: boolean
}

export default async function request<T = any>(options: RequestOptions): Promise<T> {
  const { url, method = 'GET', data, header = {}, silent = false } = options
  const token = getToken()

  const res = await Taro.request({
    url: `${BASE_URL}${url}`,
    method,
    data,
    header: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...header,
    },
  })

  if (res.statusCode === 200 || res.statusCode === 201) {
    return res.data as T
  }

  if (res.statusCode === 401) {
    try {
      const newToken = await refreshAccessToken()
      const retryRes = await Taro.request({
        url: `${BASE_URL}${url}`,
        method,
        data,
        header: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${newToken}`,
          ...header,
        },
      })
      if (retryRes.statusCode === 200 || retryRes.statusCode === 201) {
        return retryRes.data as T
      }
    } catch {
      if (!silent) {
        handleAuthFailure('登录已过期，请重新登录')
      }
    }
    const err = new Error(`HTTP 401`) as any
    err.statusCode = 401
    throw err
  }

  if (!silent) {
    const detail = res.data?.detail
    const msg = typeof detail === 'string' ? detail
      : Array.isArray(detail) ? detail.map((d: any) => d.msg).join('；')
      : res.statusCode === 422 ? '参数格式错误'
      : '请求失败'
    Taro.showToast({ title: msg, icon: 'none' })
  }

  const err = new Error(`HTTP ${res.statusCode}`) as any
  err.statusCode = res.statusCode
  err.data = res.data
  throw err
}
