import { View, Text } from '@tarojs/components'
import styles from './index.module.scss'

/** 与旧版 `views/appointment/offline-book.vue` 同路由 */
export default function OfflineBookPage() {
  return (
    <View className={styles.page}>
      <Text className={styles.hint}>线下面诊预约与结果页（与旧版一致，完整功能接续迁移）。</Text>
    </View>
  )
}
