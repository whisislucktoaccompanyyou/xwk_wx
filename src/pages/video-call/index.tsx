/**
 * 视频通话准备页
 *
 * 严格参照原项目 D:\program\xwk\frontend\src\views\appointment\video-call.vue
 *
 * H5：初始化 TRTC → 创建/获取视频会话 → 等待医生来电（TUICallKit 弹出接听界面）
 * WeApp：WebView 降级方案
 */

import { FC, useState, useEffect, useMemo } from 'react'
import { View, Text, WebView } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { Button } from '@nutui/nutui-react-taro'
import { useUserStore } from '@/store/user'
import { getOrCreateVideoSession } from '@/api/patient'
import { initTrtc, isTrtcReady } from '@/utils/trtc'
import styles from './index.module.scss'

const isH5 = process.env.TARO_ENV === 'h5'

const VideoCallPage: FC = () => {
  const { params } = useRouter()
  const userInfo = useUserStore(s => s.userInfo)
  const [loading, setLoading] = useState(true)
  const [initError, setInitError] = useState('')

  const webviewSrc = useMemo(() => {
    if (isH5) return ''
    const raw = params.url || params.src
    if (!raw) return ''
    try { return decodeURIComponent(raw) } catch { return raw }
  }, [params.url, params.src])

  useEffect(() => {
    if (!isH5) {
      setLoading(false)
      return
    }

    const prepare = async () => {
      const appointmentId = Number(params.appointmentId || params.id)
      const patientId = userInfo?.patientProfileId

      try {
        if (Number.isFinite(appointmentId) && appointmentId > 0) {
          const session = await getOrCreateVideoSession(appointmentId)
          console.log('[VideoCall] 视频会话:', JSON.stringify(session))
        }

        if (!isTrtcReady()) {
          await initTrtc(patientId)
          if (!isTrtcReady()) throw new Error('视频服务初始化失败')
        }

        setLoading(false)
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : '视频会话准备失败'
        console.error('[VideoCall] 准备失败:', e)
        setLoading(false)
        setInitError(msg)
        Taro.showToast({ title: msg, icon: 'none' })
      }
    }

    prepare()
  }, [])

  if (!isH5) {
    if (!webviewSrc) {
      return (
        <View className={styles.page}>
          <View className={styles.stateScreen}>
            <Text className={styles.errorText}>
              小程序端暂不支持实时视频通话，请使用 H5 版本
            </Text>
            <Button size="small" onClick={() => Taro.navigateBack()}>返回</Button>
          </View>
        </View>
      )
    }
    return (
      <View className={styles.page}>
        <WebView src={webviewSrc} />
      </View>
    )
  }

  if (loading) {
    return (
      <View className={styles.page}>
        <View className={styles.stateScreen}>
          <View className={styles.spinner} />
          <Text className={styles.loadingText}>正在准备视频会话...</Text>
        </View>
      </View>
    )
  }

  if (initError) {
    return (
      <View className={styles.page}>
        <View className={styles.stateScreen}>
          <View className={styles.errorIcon}>
            <Text className={styles.errorIconText}>!</Text>
          </View>
          <Text className={styles.errorText}>{initError}</Text>
          <Button type="primary" size="small" onClick={() => Taro.navigateBack()}>
            返回
          </Button>
        </View>
      </View>
    )
  }

  return (
    <View className={styles.page}>
      <View className={styles.stateScreen}>
        <View className={styles.readyIcon}>
          <Text className={styles.readyIconText}>📞</Text>
        </View>
        <Text className={styles.infoText}>视频会话已就绪</Text>
        <Text className={styles.subText}>
          等待医生发起通话，或医生来电时将自动弹出接听界面
        </Text>
        <Button size="small" fill="outline" onClick={() => Taro.navigateBack()}>
          返回（不影响接听）
        </Button>
      </View>
    </View>
  )
}

export default VideoCallPage
