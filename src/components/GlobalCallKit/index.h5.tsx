/**
 * GlobalCallKit — H5 平台实现
 *
 * TUICallKit 组件的 hooks / useLayoutEffect 会干扰 Taro H5 页面导航，
 * 因此**只在有来电或通话时才挂载**（callActive=true），平时完全不渲染。
 * 通话状态通过 TUIStore.watch 独立监听，不依赖组件。
 */

import { FC, useState, useEffect, ComponentType, CSSProperties } from 'react'
import { View } from '@tarojs/components'
import { useTrtcReady, useCallActive, getStatusChangedCallback } from '@/utils/trtc'
import TrtcErrorBoundary from '@/components/TrtcErrorBoundary'
import styles from './index.module.scss'

interface CallKitProps {
  statusChanged?: (payload: { oldStatus?: string; newStatus?: string }) => void
  style?: CSSProperties
}

const callKitStyle: CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  width: '100vw',
  height: '100vh',
  maxWidth: '100vw',
  maxHeight: '100vh',
  overflow: 'hidden',
  boxSizing: 'border-box',
}

const GlobalCallKit: FC = () => {
  const ready = useTrtcReady()
  const callActive = useCallActive()
  const [CallKit, setCallKit] = useState<ComponentType<CallKitProps> | null>(null)

  useEffect(() => {
    if (!ready || !callActive || CallKit) return
    import('@trtc/calls-uikit-react')
      .then(mod => setCallKit(() => mod.TUICallKit as ComponentType<CallKitProps>))
      .catch(e => console.error('[GlobalCallKit] TUICallKit 加载失败:', e))
  }, [ready, callActive])

  if (!ready || !callActive || !CallKit) return null

  const statusChangedCb = getStatusChangedCallback()

  return (
    <TrtcErrorBoundary>
      <View className={styles.globalCallkit}>
        <CallKit statusChanged={statusChangedCb} style={callKitStyle} />
      </View>
    </TrtcErrorBoundary>
  )
}

export default GlobalCallKit
