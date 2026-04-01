import { FC, useEffect, useRef } from 'react'
import { View, Text } from '@tarojs/components'
import { useToastStore, ToastItem } from '@/store/toast'
import SvgIcon from '@/components/SvgIcon'
import styles from './index.module.scss'

const DEFAULT_DURATION = 5000

function formatNow(): string {
  const d = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

const ToastCard: FC<{ item: ToastItem; onHide: (id: number) => void }> = ({ item, onHide }) => {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const duration = item.duration ?? DEFAULT_DURATION
  const timeStr = useRef(formatNow()).current

  useEffect(() => {
    if (duration <= 0) return
    timerRef.current = setTimeout(() => onHide(item.id), duration)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [item.id, duration, onHide])

  return (
    <View className={styles.card} onClick={() => onHide(item.id)}>
      {/* 顶部进度条 */}
      {duration > 0 && (
        <View className={styles.progressBar}>
          <View
            className={styles.progressFill}
            style={{ animationDuration: `${duration}ms` }}
          />
        </View>
      )}

      <View className={styles.body}>
        {/* 左侧图标 */}
        <View className={styles.iconWrap}>
          <SvgIcon name="bell" size={24} color="#7aae9e" />
          <View className={styles.redDot} />
        </View>

        {/* 中间文字 */}
        <View className={styles.content}>
          <Text className={styles.title}>{item.title}</Text>
          {!!item.message && <Text className={styles.message}>{item.message}</Text>}
        </View>

        {/* 右侧标签+时间 */}
        <View className={styles.meta}>
          <Text className={styles.senderTag}>{item.senderLabel ?? '系统'}</Text>
          <Text className={styles.time}>{timeStr}</Text>
        </View>
      </View>
    </View>
  )
}

const ToastNotification: FC = () => {
  const toasts = useToastStore(s => s.toasts)
  const hide = useToastStore(s => s.hide)

  if (!toasts.length) return null

  return (
    <View className={styles.container}>
      {toasts.map(item => (
        <ToastCard key={item.id} item={item} onHide={hide} />
      ))}
    </View>
  )
}

export default ToastNotification

