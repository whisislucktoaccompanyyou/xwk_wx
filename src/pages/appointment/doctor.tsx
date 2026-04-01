import { useMemo } from 'react'
import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { doctors } from '@/data/mock'
import { px } from '@/utils/format'
import styles from './doctor.module.scss'

export default function DoctorDetailPage() {
  const { params } = useRouter()
  const id = Number(params.id)
  const d = useMemo(() => doctors.find(x => x.id === id), [id])

  if (!d) {
    return (
      <View className={styles.page}>
        <Text className={styles.empty}>未找到该医生</Text>
      </View>
    )
  }

  const book = () => {
    Taro.navigateTo({ url: `/pages/appointment/create?doctorId=${d.id}` })
  }

  return (
    <View className={styles.page}>
      <ScrollView scrollY style={{ maxHeight: '100%' }}>
        <View className={styles.head}>
          {d.avatar ? (
            <Image src={d.avatar} style={{ width: px(144), height: px(144), borderRadius: px(24), background: '#edf5f2' }} mode="aspectFill" />
          ) : (
            <View style={{ width: px(144), height: px(144), borderRadius: px(24), background: '#edf5f2' }} />
          )}
          <Text className={styles.name}>{d.name}</Text>
          <Text className={styles.sub}>{d.title} · {d.department} · {d.hospital}</Text>
          <Text className={styles.desc}>{d.desc}</Text>
        </View>
        <View className={styles.block}>
          <Text className={styles.blockTitle}>出诊时间</Text>
          {d.schedule.map(s => (
            <View key={`${s.week}-${s.time}`} className={styles.scheduleRow}>
              <Text>{s.week} {s.time}</Text>
            </View>
          ))}
        </View>
        <View className={styles.block}>
          <Text className={styles.blockTitle}>地址</Text>
          <Text className={styles.address}>{d.address}</Text>
        </View>
        <View className={styles.btn} onClick={book}>
          <Text>预约该医生</Text>
        </View>
        <View style={{ height: px(24) }} />
      </ScrollView>
    </View>
  )
}
