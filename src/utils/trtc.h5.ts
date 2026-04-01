/**
 * TRTC 工具模块 — H5 平台实现
 *
 * @trtc/calls-uikit-react 在 import 时会注入大量全局 CSS，导致 Taro H5 白屏。
 * 因此本模块**不在顶层 import** 该包，而是在 initTrtc() 中通过 dynamic import 延迟加载。
 */

import { create } from 'zustand'
import { getSelfCredentials, sendVideoEvent } from '@/api/patient'

// ---------------------------------------------------------------------------
// 延迟加载的 SDK 引用（initTrtc 后才可用）
// ---------------------------------------------------------------------------

let _api: Record<string, unknown> | null = null
let _STATUS: Record<string, string> | null = null
let _TUIStore: Record<string, unknown> | null = null
let _StoreName: Record<string, string> | null = null
let _NAME: Record<string, string> | null = null
let _trtcStyleEl: HTMLStyleElement | null = null

// ---------------------------------------------------------------------------
// Zustand store：供组件订阅 TRTC 初始化状态
// ---------------------------------------------------------------------------

interface TrtcReadyState {
  ready: boolean
  callActive: boolean
}

const useTrtcReadyStore = create<TrtcReadyState>(() => ({ ready: false, callActive: false }))

export function useTrtcReady(): boolean {
  return useTrtcReadyStore(s => s.ready)
}

export function useCallActive(): boolean {
  return useTrtcReadyStore(s => s.callActive)
}

// ---------------------------------------------------------------------------
// CSS 隔离：SDK 注入的全局 CSS 会破坏 Taro H5 布局，
// 加载后立即禁用，仅在来电/通话时启用
// ---------------------------------------------------------------------------

function captureSdkStyle(): HTMLStyleElement | null {
  const styles = document.querySelectorAll('style')
  for (let i = styles.length - 1; i >= 0; i--) {
    const el = styles[i]
    if (el.textContent && el.textContent.includes('tuicallkit-container')) {
      return el
    }
  }
  return null
}

function setSdkStyleEnabled(enabled: boolean) {
  if (!_trtcStyleEl) return
  _trtcStyleEl.media = enabled ? '' : 'not all'
  const html = document.documentElement
  if (enabled) {
    html.dataset.uikitTheme = 'light'
  } else {
    delete html.dataset.uikitTheme
  }
}

// ---------------------------------------------------------------------------
// 模块级状态
// ---------------------------------------------------------------------------

let initialized = false
let initializing = false

const reporter = {
  enabled: false,
  patientId: null as number | null,
  sessionIdFromUserData: null as number | null,
  accepted: false,
  acceptReported: false,
  statusChangedBound: false,
}

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

function toValidId(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function parseJsonSafe(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null
  try { return JSON.parse(raw) } catch { return null }
}

function resetReporterCallState() {
  reporter.accepted = false
  reporter.acceptReported = false
}

// ---------------------------------------------------------------------------
// 拦截引擎来电事件，从 event.userData 提取 session_id
// ---------------------------------------------------------------------------

function bindCallReceivedIntercept() {
  try {
    if (!_api) return
    const api = _api
    const engine = (typeof api.getTUICallEngineInstance === 'function')
      ? (api.getTUICallEngineInstance as () => Record<string, unknown> | null)()
      : null
    const handler = api._engineEventHandler as Record<string, unknown> | undefined

    if (!engine || typeof engine.on !== 'function') {
      console.error('[通话事件] 无法获取引擎实例')
      return
    }
    if (!handler || typeof handler._handleNewInvitationReceived !== 'function') {
      console.warn('[通话事件] 无法访问内部 handler')
      return
    }

    if (!api.__origCallReceived) {
      api.__origCallReceived = handler._handleNewInvitationReceived
    }
    const origFn = api.__origCallReceived as (...a: unknown[]) => unknown

    if (api.__currentCallWrapper) {
      (engine.off as Function)(
        'onCallReceived', api.__currentCallWrapper, handler,
      )
    } else {
      (engine.off as Function)('onCallReceived', origFn, handler)
    }

    const wrappedFn = async function (this: unknown, event: Record<string, unknown>) {
      let sessionId: number | null = null
      try {
        const raw = event?.userData
        console.log('[通话事件] ====== 收到来电 ======')
        console.log('[通话事件] event.userData =', raw)
        const parsed = parseJsonSafe(raw)
        sessionId = toValidId(parsed?.session_id)
      } catch (e) {
        console.error('[通话事件] 解析 userData 异常:', e)
      }

      const result = origFn.call(this, event)

      reporter.sessionIdFromUserData = sessionId
      if (sessionId) {
        console.log('[通话事件] session_id 已保存:', sessionId)
      } else {
        console.warn('[通话事件] userData 中没有 session_id')
      }

      // 来电拦截器触发即代表有来电，直接激活接听界面，不依赖状态字符串匹配
      resetReporterCallState()
      setSdkStyleEnabled(true)
      useTrtcReadyStore.setState({ callActive: true })
      console.log('[通话事件] callActive 已激活，等待患者接听')

      return result
    };

    (engine.on as Function)('onCallReceived', wrappedFn, handler)
    handler._handleNewInvitationReceived = wrappedFn
    api.__currentCallWrapper = wrappedFn

    console.log('[通话事件] 来电拦截器已绑定')
  } catch (e) {
    console.error('[通话事件] 拦截器绑定异常:', e)
  }
}

// ---------------------------------------------------------------------------
// 事件上报
// ---------------------------------------------------------------------------

async function reportAccept() {
  const sid = reporter.sessionIdFromUserData
  console.log('[通话事件] ====== 患者【接听】======')
  console.log('[通话事件] session_id =', sid)
  if (!sid) {
    console.warn('[通话事件] 没有 session_id，无法上报')
    return
  }
  await sendVideoEvent(sid, { event_type: 'accept', message: 'patient accepted' })
  console.log('[通话事件] 接听事件已上报, session_id =', sid)
}

async function reportReject() {
  const sid = reporter.sessionIdFromUserData
  console.log('[通话事件] ====== 患者【拒接】======')
  if (!sid) return
  try {
    await sendVideoEvent(sid, { event_type: 'reject', message: 'patient rejected' })
    console.log('[通话事件] 拒接事件已上报')
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// statusChanged 回调（传给 <TUICallKit statusChanged={...} />）
// ---------------------------------------------------------------------------

function onStatusChanged(payload: { oldStatus?: string; newStatus?: string }) {
  const { oldStatus, newStatus } = payload
  console.log('[通话事件] 状态变更:', oldStatus, '→', newStatus)

  // BE_INVITED 或 calling 均视为来电状态（不同 SDK 版本字符串不同）
  const isBeInvited = (s?: string) =>
    !!s && ((_STATUS && s === _STATUS.BE_INVITED) || s === 'calling')

  if (isBeInvited(newStatus) && !isBeInvited(oldStatus)) {
    console.log('[通话事件] 收到来电，重置通话状态')
    resetReporterCallState()
    setSdkStyleEnabled(true)
    useTrtcReadyStore.setState({ callActive: true })
  }

  if (
    !reporter.accepted &&
    isBeInvited(oldStatus) &&
    newStatus &&
    newStatus !== 'idle' &&
    !isBeInvited(newStatus)
  ) {
    reporter.accepted = true
    setSdkStyleEnabled(true)
    useTrtcReadyStore.setState({ callActive: true })
    console.log('[通话事件] 通话已接通, session_id =', reporter.sessionIdFromUserData)
  }

  const isIdle = (s?: string) =>
    !!s && ((_STATUS && s === _STATUS.IDLE) || s === 'idle')

  if (oldStatus && isIdle(newStatus)) {
    reporter.sessionIdFromUserData = null
    setSdkStyleEnabled(false)
    useTrtcReadyStore.setState({ callActive: false })
    console.log('[通话事件] 通话结束，session_id 已清除')
  }
}

// ---------------------------------------------------------------------------
// SDK accept / reject 拦截
// ---------------------------------------------------------------------------

function wrapSdkActions() {
  if (!_api) return
  const api = _api

  if (!api.__origAccept) {
    api.__origAccept = typeof (api as Record<string, unknown>).accept === 'function'
      ? ((api as Record<string, unknown>).accept as Function).bind(api)
      : undefined
  }
  if (!api.__origReject) {
    api.__origReject = typeof (api as Record<string, unknown>).reject === 'function'
      ? ((api as Record<string, unknown>).reject as Function).bind(api)
      : undefined
  }

  const origAccept = api.__origAccept as ((...a: unknown[]) => Promise<unknown>) | undefined
  const origReject = api.__origReject as ((...a: unknown[]) => Promise<unknown>) | undefined

  if (origAccept) {
    api.accept = async (...args: unknown[]) => {
      const result = await origAccept(...args)
      reporter.accepted = true
      if (!reporter.acceptReported) {
        reporter.acceptReported = true
        try { await reportAccept() } catch { /* ignore */ }
      }
      return result
    }
  }

  if (origReject) {
    api.reject = async (...args: unknown[]) => {
      const result = await origReject(...args)
      try { await reportReject() } catch { /* ignore */ }
      return result
    }
  }
}

// ---------------------------------------------------------------------------
// 全局事件上报开关
// ---------------------------------------------------------------------------

function enableGlobalVideoReporter(patientId: number) {
  reporter.patientId = patientId
  if (reporter.enabled) return
  wrapSdkActions()
  bindCallReceivedIntercept()
  reporter.enabled = true
  console.log('[通话事件] 事件上报已启用, patientId =', patientId)
}

function disableGlobalVideoReporter() {
  if (!reporter.enabled) return
  reporter.enabled = false
  reporter.patientId = null
  reporter.sessionIdFromUserData = null
  resetReporterCallState()
}

// ---------------------------------------------------------------------------
// 将远端来电界面中的原始 userId 替换为"医生"
// ---------------------------------------------------------------------------

let displayNameWatchBound = false
let _patchingDisplayName = false

function isRawUserId(value: unknown): boolean {
  return typeof value === 'string' && value !== '' && value !== '医生'
}

interface RemoteUserInfo { displayUserInfo?: string; [k: string]: unknown }

type StoreUpdateFn = (storeName: string, key: string, value: unknown) => void

function patchRemoteList(list: unknown) {
  if (_patchingDisplayName || !Array.isArray(list) || !_TUIStore || !_StoreName || !_NAME) return
  const items = list as RemoteUserInfo[]
  if (!items.some(u => isRawUserId(u.displayUserInfo))) return
  _patchingDisplayName = true
  ;(_TUIStore.update as StoreUpdateFn)(
    _StoreName.CALL,
    _NAME.REMOTE_USER_INFO_EXCLUDE_VOLUMN_LIST,
    items.map(u => isRawUserId(u.displayUserInfo) ? { ...u, displayUserInfo: '医生' } : u),
  )
  _patchingDisplayName = false
}

function patchRemoteListMain(list: unknown) {
  if (_patchingDisplayName || !Array.isArray(list) || !_TUIStore || !_StoreName || !_NAME) return
  const items = list as RemoteUserInfo[]
  if (!items.some(u => isRawUserId(u.displayUserInfo))) return
  _patchingDisplayName = true
  ;(_TUIStore.update as StoreUpdateFn)(
    _StoreName.CALL,
    _NAME.REMOTE_USER_INFO_LIST,
    items.map(u => isRawUserId(u.displayUserInfo) ? { ...u, displayUserInfo: '医生' } : u),
  )
  _patchingDisplayName = false
}

function patchCallerInfo(info: unknown) {
  if (_patchingDisplayName || !info || !_TUIStore || !_StoreName || !_NAME) return
  const user = info as RemoteUserInfo
  if (!isRawUserId(user.displayUserInfo)) return
  _patchingDisplayName = true
  ;(_TUIStore.update as StoreUpdateFn)(_StoreName.CALL, _NAME.CALLER_USER_INFO, { ...user, displayUserInfo: '医生' })
  _patchingDisplayName = false
}

function bindDisplayNamePatch() {
  if (displayNameWatchBound || !_TUIStore || !_StoreName || !_NAME) return
  displayNameWatchBound = true
  ;(_TUIStore.watch as Function)(_StoreName.CALL, {
    [_NAME.REMOTE_USER_INFO_EXCLUDE_VOLUMN_LIST]: patchRemoteList,
    [_NAME.REMOTE_USER_INFO_LIST]: patchRemoteListMain,
    [_NAME.CALLER_USER_INFO]: patchCallerInfo,
  })
}

// ---------------------------------------------------------------------------
// 通过 TUIStore 独立监听通话状态（不依赖 TUICallKit 组件）
// ---------------------------------------------------------------------------

let _callStatusWatchBound = false
let _prevCallStatus: string | null = null

function bindCallStatusWatch() {
  if (_callStatusWatchBound || !_TUIStore || !_StoreName || !_NAME) return
  _callStatusWatchBound = true

  const handleStatusChange = (newStatus: unknown) => {
    const status = String(newStatus ?? '')
    const oldStatus = _prevCallStatus
    _prevCallStatus = status

    onStatusChanged({ oldStatus: oldStatus ?? undefined, newStatus: status })
  }

  ;(_TUIStore.watch as Function)(_StoreName.CALL, {
    [_NAME.CALL_STATUS]: handleStatusChange,
  })
  console.log('[通话事件] TUIStore 通话状态监听已绑定')
}

// ---------------------------------------------------------------------------
// 公共 API
// ---------------------------------------------------------------------------

export function getStatusChangedCallback() {
  if (reporter.statusChangedBound) return onStatusChanged
  reporter.statusChangedBound = true
  return onStatusChanged
}

export async function initTrtc(patientId: number | null | undefined): Promise<void> {
  reporter.patientId = patientId ?? reporter.patientId
  if (initialized || initializing) {
    if (initialized && patientId) enableGlobalVideoReporter(patientId)
    return
  }
  if (!patientId) {
    console.warn('[TRTC] 缺少 patientId，跳过初始化')
    return
  }

  initializing = true
  try {
    const creds = await getSelfCredentials({ patient_id: patientId }, true)
    console.log('[TRTC] 凭证获取成功, user_id:', creds.user_id)

    if (!creds.sdk_app_id || !creds.user_sig || !creds.user_id) {
      throw new Error('视频凭证信息不完整')
    }

    const sdk = await import('@trtc/calls-uikit-react')

    _trtcStyleEl = captureSdkStyle()
    setSdkStyleEnabled(false)
    console.log('[TRTC] SDK CSS 已禁用，防止布局冲突')

    _api = sdk.TUICallKitAPI as unknown as Record<string, unknown>
    _STATUS = sdk.STATUS as unknown as Record<string, string>
    _TUIStore = sdk.TUIStore as unknown as Record<string, unknown>
    _StoreName = sdk.StoreName as unknown as Record<string, string>
    _NAME = sdk.NAME as unknown as Record<string, string>

    await sdk.TUICallKitAPI.init({
      SDKAppID: creds.sdk_app_id,
      userID: creds.user_id,
      userSig: creds.user_sig,
    })

    initialized = true
    useTrtcReadyStore.setState({ ready: true })
    enableGlobalVideoReporter(patientId)
    bindDisplayNamePatch()
    bindCallStatusWatch()
    console.log('[TRTC] TUICallKit 全局初始化成功')
  } catch (e) {
    console.error('[TRTC] 初始化失败:', e)
  } finally {
    initializing = false
  }
}

export async function destroyTrtc(): Promise<void> {
  if (!initialized || !_api) return
  try {
    disableGlobalVideoReporter()
    await (_api as Record<string, unknown> & { destroyed: () => Promise<void> }).destroyed()
    initialized = false
    useTrtcReadyStore.setState({ ready: false, callActive: false })
    console.log('[TRTC] TUICallKit 已销毁')
  } catch { /* ignore */ }
}

export function isTrtcReady(): boolean {
  return initialized
}
