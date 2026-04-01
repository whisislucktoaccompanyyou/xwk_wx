import { PropsWithChildren, useEffect, useRef } from 'react'
import Taro from '@tarojs/taro'
import '@nutui/nutui-react-taro/dist/style.css'
import './app.scss'
import { useUserStore } from '@/store/user'
import { registerAuthFailureHandler } from '@/api/request'
import { initTrtc, destroyTrtc } from '@/utils/trtc'
import GlobalCallKit from '@/components/GlobalCallKit'

registerAuthFailureHandler(() => {
  useUserStore.setState({ userInfo: null, isLoggedIn: false })
})

const PUBLIC_PAGES = ['pages/login/index', 'pages/register/index']

function App({ children }: PropsWithChildren) {
  const isLoggedIn = useUserStore(s => s.isLoggedIn)
  const hasProfile = useUserStore(s => !!s.userInfo?.hasProfile)
  const patientProfileId = useUserStore(s => s.userInfo?.patientProfileId)
  const trtcTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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

  return (
    <>
      {children}
      <GlobalCallKit />
    </>
  )
}

export default App
