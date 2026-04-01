import { View, Text } from '@tarojs/components'
import styles from './plan.module.scss'

/** 与旧版 `views/treatment/plan.vue` 同路由 `/treatment` */
export default function TreatmentPlanPage() {
  return (
    <View className={styles.page}>
      <Text className={styles.hint}>治疗方案（与旧版一致，完整内容接续迁移）。</Text>
    </View>
  )
}
