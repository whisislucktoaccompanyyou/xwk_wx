import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { doctors } from '@/data/mock'
import type { Doctor } from '@/types'
import styles from './doctors.module.scss'

export default function DoctorsPage() {
  const open = (d: Doctor) => {
    Taro.navigateTo({ url: `/pages/appointment/doctor?id=${d.id}` })
  }

  return (
    <View className={styles.page}>
      <ScrollView scrollY style={{ maxHeight: '100%' }}>
        {doctors.map(d => (
          <View key={d.id} className={styles.card} onClick={() => open(d)}>
            {d.avatar ? (
              <Image className={styles.avatar} src={d.avatar} mode="aspectFill" />
            ) : (
              <View className={styles.avatar} />
            )}
            <View className={styles.body}>
              <Text className={styles.name}>{d.name}</Text>
              <Text className={styles.meta}>{d.title} · {d.hospital}</Text>
              <View className={styles.tags}>
                {d.tags.slice(0, 3).map(t => (
                  <Text key={t} className={styles.tag}>{t}</Text>
                ))}
              </View>
              <Text className={styles.rating}>★ {d.rating} · {d.patients} 位患者</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}
