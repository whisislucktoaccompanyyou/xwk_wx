import { View, Text, ScrollView } from '@tarojs/components'
import styles from './guide.module.scss'

export default function ReviewGuidePage() {
  return (
    <View className={styles.page}>
      <ScrollView scrollY style={{ maxHeight: '100%' }}>
        <View className={styles.block}>
          <Text className={styles.h2}>复查前准备</Text>
          <Text className={styles.p}>按医嘱预约检查时间，携带既往影像与报告，便于医生对比病灶变化。</Text>
        </View>
        <View className={styles.block}>
          <Text className={styles.h2}>建议携带</Text>
          <Text className={styles.li}>· 身份证、医保卡及就诊卡</Text>
          <Text className={styles.li}>· 近期胸部 CT 胶片或电子版</Text>
          <Text className={styles.li}>· 病理/基因检测等关键报告</Text>
          <Text className={styles.li}>· 正在服用的药物清单</Text>
        </View>
        <View className={styles.block}>
          <Text className={styles.h2}>检查当天</Text>
          <Text className={styles.p}>部分增强 CT 需空腹或提前饮水，请以检查单与护士说明为准。穿着宽松衣物，避免佩戴金属饰品。</Text>
        </View>
        <View className={styles.block}>
          <Text className={styles.h2}>结果解读</Text>
          <Text className={styles.p}>复查后请通过子安随访上传资料或向主治团队咨询，不要自行对照网络信息过度焦虑。</Text>
        </View>
      </ScrollView>
    </View>
  )
}
