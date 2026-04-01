import { useState, useCallback, useEffect } from 'react'
import { View, Text } from '@tarojs/components'
import { useRouter } from '@tarojs/taro'
import { getVideoSession } from '@/api/appointment'
import { statusMap } from '@/data/mock'
import { formatDateTime } from '@/utils/format'
import { navigateBack } from '@/utils/navigate'
import styles from './detail.module.scss'

const STATUS_EXTRA: Record<string, { text: string; color: string }> = {
  scheduled: { text: '已安排', color: '#f08c00' },
  waiting: { text: '等待中', color: '#faad14' },
  ongoing: { text: '通话中', color: '#2e7d68' },
  ended: { text: '已结束', color: '#999' },
}

const STAGE_TYPE_LABELS: Record<string, string> = {
  pre_diagnosis: '诊断前',
  pre_surgery: '术前准备',
  surgery: '入院手术',
  post_surgery: '术后康复',
  chemo: '放化疗',
  follow_up: '康复随访',
}

function resolveStatusLabel(status: string): { text: string; color: string } {
  return statusMap[status] || STATUS_EXTRA[status] || { text: status, color: '#f08c00' }
}

export default function VideoSessionDetailPage() {
  const { params } = useRouter()
  const sessionId = params.id || ''
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!sessionId) { setLoading(false); return }
    try {
      const raw: any = await getVideoSession(sessionId)
      setSession(raw?.data ?? raw)
    } catch {
      setSession(null)
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => { load() }, [load])

  if (loading) {
    return (
      <View className={styles.page}>
        <View className={styles.navBar}>
          <View className={styles.backBtn} onClick={navigateBack}>
            <Text className={styles.backText}>‹ 返回</Text>
          </View>
          <Text className={styles.navTitle}>视频通话详情</Text>
          <View className={styles.navRight} />
        </View>
        <Text className={styles.empty}>加载中…</Text>
      </View>
    )
  }

  if (!session) {
    return (
      <View className={styles.page}>
        <View className={styles.navBar}>
          <View className={styles.backBtn} onClick={navigateBack}>
            <Text className={styles.backText}>‹ 返回</Text>
          </View>
          <Text className={styles.navTitle}>视频通话详情</Text>
          <View className={styles.navRight} />
        </View>
        <Text className={styles.empty}>未找到视频通话信息</Text>
      </View>
    )
  }

  const { text: statusText, color: statusColor } = resolveStatusLabel(session.status || '')
  const scheduledTime = session.scheduled_time || ''
  const stageLabel = STAGE_TYPE_LABELS[session.stage_type || ''] || session.stage_type || ''

  return (
    <View className={styles.page}>
      <View className={styles.navBar}>
        <View className={styles.backBtn} onClick={navigateBack}>
          <Text className={styles.backText}>‹ 返回</Text>
        </View>
        <Text className={styles.navTitle}>视频通话详情</Text>
        <View className={styles.navRight} />
      </View>
      <View className={styles.card}>
        <Text className={styles.title}>视频通话</Text>
        <View className={styles.row}>
          <Text className={styles.label}>状态</Text>
          <Text className={styles.value} style={{ color: statusColor }}>{statusText}</Text>
        </View>
        {scheduledTime ? (
          <View className={styles.row}>
            <Text className={styles.label}>时间</Text>
            <Text className={styles.value}>{formatDateTime(scheduledTime)}</Text>
          </View>
        ) : null}
        {session.patient_name ? (
          <View className={styles.row}>
            <Text className={styles.label}>患者</Text>
            <Text className={styles.value}>{session.patient_name}</Text>
          </View>
        ) : null}
        {stageLabel ? (
          <View className={styles.row}>
            <Text className={styles.label}>阶段</Text>
            <Text className={styles.value}>{stageLabel}</Text>
          </View>
        ) : null}
        {session.notes ? (
          <View className={styles.row}>
            <Text className={styles.label}>备注</Text>
            <Text className={styles.value}>{session.notes}</Text>
          </View>
        ) : null}
        {session.conclusion ? (
          <View className={styles.row}>
            <Text className={styles.label}>结论</Text>
            <Text className={styles.value}>{session.conclusion}</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}
