import { View, Text } from '@tarojs/components'
import styles from './index.module.scss'

/** 与旧版 `views/fitness/checkin.vue` 同路由 `/fitness-checkin` */
export default function FitnessCheckinPage() {
  return (
    <View className={styles.page}>
      <Text className={styles.hint}>体能训练打卡（与旧版一致，完整功能接续迁移）。</Text>
    </View>
  )
}
