import { View, Text } from '@tarojs/components'
import styles from './index.module.scss'

/** 与旧版 `views/offline-appointment/index.vue` 同路由，界面与逻辑按原项目对齐迁移中 */
export default function OfflineAppointmentPage() {
  return (
    <View className={styles.page}>
      <Text className={styles.hint}>
        请选择您期望的就诊时间段，我们将在一周内为您安排专家号源（页面与旧版一致，完整交互将接续迁移）。
      </Text>
    </View>
  )
}
