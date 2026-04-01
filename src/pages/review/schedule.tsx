import { useState, useCallback } from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { reviewSchedules } from '@/data/mock'
import SvgIcon from '@/components/SvgIcon'
import styles from './schedule.module.scss'


export default function ReviewSchedulePage() {
  const [activeCollapse, setActiveCollapse] = useState<number[]>([])

  const toggleCollapse = useCallback((id: number) => {
    setActiveCollapse(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }, [])

  const goBack = useCallback(() => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) Taro.navigateBack()
    else Taro.switchTab({ url: '/pages/home/index' })
  }, [])

  return (
    <View className={styles.page}>
      <View className={styles.navBar}>
        <View className={styles.navBarBack} onClick={goBack}>
          <SvgIcon name='arrow' size={18} color='#2f4f4f' style={{ transform: 'rotate(180deg)' }} />
        </View>
        <Text className={styles.navBarTitle}>复查安排</Text>
        <View className={styles.navBarPlaceholder} />
      </View>
      <View className={styles.reviewContent}>
        {reviewSchedules.map(item => (
          <View key={item.id} className={styles.reviewCard}>
            <View className={styles.reviewHeader}>
              <View className={`${styles.reviewType} ${styles['reviewType_' + item.type]}`}>
                <Text className={`${styles.reviewTypeText} ${styles['reviewTypeText_' + item.type]}`}>
                  {item.typeName}
                </Text>
              </View>
              <View className={`${styles.statusTag} ${styles['statusTag_' + item.status]}`}>
                <Text className={`${styles.statusTagText} ${styles['statusTagText_' + item.status]}`}>
                  {item.statusText}
                </Text>
              </View>
            </View>

            <View className={styles.reviewInfo}>
              <View className={styles.infoRow}>
                <SvgIcon name='clockCircle' size={14} color='var(--text-secondary, #6f8484)' />
                <Text className={styles.infoRowText}>预计时间：{item.scheduledDate}</Text>
              </View>
              <View className={styles.infoRow}>
                <SvgIcon name='records' size={14} color='var(--text-secondary, #6f8484)' />
                <Text className={styles.infoRowText}>检查项目：{item.checkItems.join('、')}</Text>
              </View>
              {item.notes && (
                <View className={styles.infoRow}>
                  <SvgIcon name='info' size={14} color='var(--text-secondary, #6f8484)' />
                  <Text className={styles.infoRowText}>{item.notes}</Text>
                </View>
              )}
            </View>

            <View className={styles.collapseHeader} onClick={() => toggleCollapse(item.id)}>
              <Text className={styles.collapseTitle}>查看复查流程</Text>
              <SvgIcon
                name={activeCollapse.includes(item.id) ? 'arrowUp' : 'arrowDown'}
                size={14}
                color='#6f8484'
              />
            </View>
            {activeCollapse.includes(item.id) && item.flow && (
              <View className={styles.flowSteps}>
                {item.flow.map((step, i) => (
                  <View key={i} className={styles.flowStep}>
                    <View className={styles.stepNum}>
                      <Text className={styles.stepNumText}>{i + 1}</Text>
                    </View>
                    <Text className={styles.stepText}>{step}</Text>
                  </View>
                ))}
              </View>
            )}

            <View
              className={styles.btnGuide}
              onClick={() => Taro.navigateTo({ url: '/pages/review/guide' })}
            >
              <Text className={styles.btnGuideText}>查看就诊指南</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}
