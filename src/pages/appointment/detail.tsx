import { useState, useCallback, useEffect } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { getAppointment, confirmAppointment } from '@/api/appointment'
import { statusMap } from '@/data/mock'
import type { Appointment } from '@/types'
import { formatDateTime } from '@/utils/format'
import { navigateTo } from '@/utils/navigate'
import styles from './detail.module.scss'

function mapAppt(a: any): Appointment | null {
  if (!a?.id) return null
  return {
    id: Number(a.id),
    type: a.type || '',
    typeName: a.type_name || a.typeName || a.type || '',
    doctorName: a.doctor_name || a.doctorName || '—',
    doctorTitle: a.doctor_title || a.doctorTitle || '',
    scheduledAt: a.scheduled_at || a.scheduledAt || '',
    duration: Number(a.duration) || 0,
    status: a.status || 'pending',
    statusText: a.status_text || a.statusText || '',
    notes: a.notes || '',
    requirements: a.requirements || '',
  }
}

export default function AppointmentDetailPage() {
  const { params } = useRouter()
  const id = Number(params.id)
  const [appt, setAppt] = useState<Appointment | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!Number.isFinite(id) || id < 1) {
      setLoading(false)
      return
    }
    try {
      const raw: any = await getAppointment(id)
      setAppt(mapAppt(raw?.data ?? raw))
    } catch {
      setAppt(null)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const onConfirm = useCallback(async () => {
    if (!appt) return
    try {
      await confirmAppointment(appt.id, {})
      Taro.showToast({ title: '已确认', icon: 'success' })
      load()
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '操作失败', icon: 'none' })
    }
  }, [appt, load])

  const goVideo = useCallback(() => {
    if (!appt) return
    navigateTo(`/pages/video-call/index?appointmentId=${appt.id}`)
  }, [appt])

  if (loading) {
    return <View className={styles.page}><Text className={styles.empty}>加载中…</Text></View>
  }
  if (!appt) {
    return <View className={styles.page}><Text className={styles.empty}>未找到预约</Text></View>
  }

  const st = statusMap[appt.status]
  const canConfirm = appt.status === 'pending' || appt.status === 'notified'
  const canVideo = ['online_video', 'recovery_video'].includes(appt.type) && appt.status === 'confirmed'

  return (
    <View className={styles.page}>
      <View className={styles.card}>
        <Text className={styles.title}>{appt.typeName || '预约'}</Text>
        <View className={styles.row}>
          <Text className={styles.label}>状态</Text>
          <Text className={styles.value} style={{ color: st?.color || '#f08c00' }}>{appt.statusText || st?.text || appt.status}</Text>
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>时间</Text>
          <Text className={styles.value}>{appt.scheduledAt ? formatDateTime(appt.scheduledAt) : '—'}</Text>
        </View>
        <View className={styles.row}>
          <Text className={styles.label}>医生</Text>
          <Text className={styles.value}>{appt.doctorName} {appt.doctorTitle}</Text>
        </View>
        {appt.notes ? (
          <View className={styles.row}>
            <Text className={styles.label}>备注</Text>
            <Text className={styles.value}>{appt.notes}</Text>
          </View>
        ) : null}
        {appt.requirements ? (
          <View className={styles.row}>
            <Text className={styles.label}>要求</Text>
            <Text className={styles.value}>{appt.requirements}</Text>
          </View>
        ) : null}
      </View>
      <View className={styles.actions}>
        {canConfirm ? (
          <View className={styles.btn} onClick={onConfirm}>
            <Text>确认预约</Text>
          </View>
        ) : null}
        {canVideo ? (
          <View className={`${styles.btn} ${styles.btnGhost}`} onClick={goVideo}>
            <Text>进入视频</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}
