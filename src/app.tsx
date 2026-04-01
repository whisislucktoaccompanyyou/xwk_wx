import { PropsWithChildren, useEffect, useRef } from 'react'
import Taro from '@tarojs/taro'
import '@nutui/nutui-react-taro/dist/style.css'
import './app.scss'
import { useUserStore } from '@/store/user'
import { registerAuthFailureHandler } from '@/api/request'
import { initTrtc, destroyTrtc } from '@/utils/trtc'
import GlobalCallKit from '@/components/GlobalCallKit'
import ToastNotification from '@/components/ToastNotification'
import { listMyNotifications, normalizeNotificationPage, senderStaffTypeLabel } from '@/api/notification'
import { showToast } from '@/store/toast'

registerAuthFailureHandler(() => {
  useUserStore.setState({ userInfo: null, isLoggedIn: false })
})

const PUBLIC_PAGES = ['pages/login/index', 'pages/register/index']

const POLL_INTERVAL_MS = 15000

function App({ children }: PropsWithChildren) {
  const isLoggedIn = useUserStore(s => s.isLoggedIn)
  const hasProfile = useUserStore(s => !!s.userInfo?.hasProfile)
  const patientProfileId = useUserStore(s => s.userInfo?.patientProfileId)
  const trtcTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const seenIdsRef = useRef<Set<number>>(new Set())
  const isFirstPollRef = useRef(true)

  useEffect(() => {
    if (isLoggedIn) return
    if (typeof window === 'undefined') return
    const hash = window.location?.hash || ''
    if (!hash || PUBLIC_PAGES.some(p => hash.includes(p))) return
    const timer = setTimeout(() => {
      Taro.reLaunch({ url: '/pages/login/index' })
    }, 200)
    return () => clearTimeout(timer)
  }, [isLoggedIn])

  useEffect(() => {
    if (trtcTimerRef.current) {
      clearTimeout(trtcTimerRef.current)
      trtcTimerRef.current = null
    }

    if (isLoggedIn && hasProfile && patientProfileId) {
      trtcTimerRef.current = setTimeout(() => {
        initTrtc(patientProfileId)
      }, 1500)
    } else if (!isLoggedIn) {
      destroyTrtc()
    }

    return () => {
      if (trtcTimerRef.current) {
        clearTimeout(trtcTimerRef.current)
        trtcTimerRef.current = null
      }
    }
  }, [isLoggedIn, hasProfile, patientProfileId])

  // 全局轮询：有新通知时弹出 toast
  useEffect(() => {
    if (!isLoggedIn) {
      seenIdsRef.current.clear()
      isFirstPollRef.current = true
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
      return
    }

    const poll = async () => {
      try {
        const raw = await listMyNotifications({ page: 1, page_size: 10 })
        const { items } = normalizeNotificationPage(raw)

        if (isFirstPollRef.current) {
          // 首次拉取：只记录已有消息 id，不弹窗
          isFirstPollRef.current = false
          items.forEach(n => seenIdsRef.current.add(n.id))
          return
        }

        const fresh = items.filter(n => !seenIdsRef.current.has(n.id))
        fresh.forEach(n => seenIdsRef.current.add(n.id))
        // 只弹最新一条
        if (fresh.length > 0) {
          const latest = fresh[0]
          showToast({
            title: latest.title,
            message: latest.content ?? undefined,
            senderLabel: senderStaffTypeLabel(latest.sender_staff_type) !== '无'
              ? senderStaffTypeLabel(latest.sender_staff_type)
              : '系统',
            duration: 5000,
          })
        }
      } catch { /* 静默失败 */ }
    }

    poll()
    pollTimerRef.current = setInterval(poll, POLL_INTERVAL_MS)
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [isLoggedIn])

  return (
    <>
      {children}
      <GlobalCallKit />
      <ToastNotification />
    </>
  )
}

export default App
