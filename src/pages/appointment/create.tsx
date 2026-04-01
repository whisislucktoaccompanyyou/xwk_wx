import { useState, useCallback, useMemo } from 'react'
import { View, Text, Picker, Textarea } from '@tarojs/components'
import Taro, { useRouter, useLoad } from '@tarojs/taro'
import { createAppointment, createAdmissionAppointment } from '@/api/appointment'
import { doctors } from '@/data/mock'
import { useUserStore } from '@/store/user'
import { navigateBack } from '@/utils/navigate'
import styles from './create.module.scss'

const TYPES = [
  { key: 'online_video', label: '线上视频' },
  { key: 'offline_visit', label: '线下门诊' },
  { key: 'recovery_video', label: '康复视频' },
  { key: 'admission', label: '入院' },
]

export default function CreateAppointmentPage() {
  const { userInfo } = useUserStore()
  const router = useRouter()
  const [typeIdx, setTypeIdx] = useState(0)
  const [doctorIdx, setDoctorIdx] = useState(0)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)

  useLoad(() => {
    const did = router.params.doctorId
    if (did) {
      const i = doctors.findIndex(d => String(d.id) === did)
      if (i >= 0) setDoctorIdx(i)
    }
    const typeParam = router.params.type
    if (typeParam) {
      const idx = TYPES.findIndex(t => t.key === typeParam)
      if (idx >= 0) setTypeIdx(idx)
    }
  })

  const typeKey = TYPES[typeIdx]?.key || 'online_video'
  const doctor = doctors[doctorIdx]

  const doctorLabel = useMemo(() => (doctor ? `${doctor.name} · ${doctor.title}` : '选择医生'), [doctor])

  const submit = useCallback(async () => {
    const pid = userInfo?.patientProfileId
    if (!pid) {
      Taro.showToast({ title: '请先完善档案', icon: 'none' })
      return
    }
    if (!date) {
      Taro.showToast({ title: '请选择日期', icon: 'none' })
      return
    }
    const scheduledAt = `${date}T${time}:00`
    setLoading(true)
    try {
      const base = {
        patient_id: pid,
        type: typeKey,
        doctor_id: doctor?.id,
        doctor_name: doctor?.name,
        scheduled_at: scheduledAt,
        notes: notes.trim() || undefined,
      }
      if (typeKey === 'admission') {
        await createAdmissionAppointment(base)
      } else {
        await createAppointment(base)
      }
      Taro.showToast({ title: '提交成功', icon: 'success' })
      setTimeout(() => navigateBack(), 500)
    } catch (e: any) {
      Taro.showToast({ title: e?.message || '提交失败', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }, [userInfo?.patientProfileId, date, time, typeKey, doctor, notes])

  return (
    <View className={styles.page}>
      <View className={styles.field}>
        <Text className={styles.label}>预约类型</Text>
        <Picker mode="selector" range={TYPES} rangeKey="label" value={typeIdx} onChange={e => setTypeIdx(Number(e.detail.value))}>
          <View className={styles.picker}>{TYPES[typeIdx].label}</View>
        </Picker>
      </View>
      <View className={styles.field}>
        <Text className={styles.label}>医生</Text>
        <Picker mode="selector" range={doctors} rangeKey="name" value={doctorIdx} onChange={e => setDoctorIdx(Number(e.detail.value))}>
          <View className={styles.picker}>{doctorLabel}</View>
        </Picker>
      </View>
      <View className={styles.field}>
        <Text className={styles.label}>日期</Text>
        <Picker mode="date" onChange={e => setDate(e.detail.value)}>
          <View className={styles.picker}>{date || '选择日期'}</View>
        </Picker>
      </View>
      <View className={styles.field}>
        <Text className={styles.label}>时间</Text>
        <Picker mode="time" onChange={e => setTime(e.detail.value)}>
          <View className={styles.picker}>{time}</View>
        </Picker>
      </View>
      <View className={styles.field}>
        <Text className={styles.label}>备注</Text>
        <Textarea className={styles.textarea} placeholder="选填" value={notes} onInput={e => setNotes(e.detail.value)} />
      </View>
      <Text className={styles.hint}>提交后请留意消息通知，医护人员可能与您确认时间。</Text>
      <View className={styles.btn} onClick={loading ? undefined : submit}>
        <Text>{loading ? '提交中…' : '提交预约'}</Text>
      </View>
    </View>
  )
}
