import { FC, useCallback } from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { recoveryPlan } from '@/data/mock'
import type { RecoveryPlanItem } from '@/data/mock'
import SvgIcon from '@/components/SvgIcon'
import styles from './plan.module.scss'

const ICON_MAP: Record<string, string> = {
  'fire-o': '🚭',
  'like-o': '🏃',
  'coupon-o': '🥗',
  'music-o': '🎵',
}

const ItemDetail: FC<{ item: RecoveryPlanItem }> = ({ item }) => {
  if (item.phases) {
    return (
      <View className={styles.itemDetail}>
        {item.phases.map(phase => (
          <View key={phase.week} className={styles.phaseBlock}>
            <Text className={styles.phaseWeekLabel}>{phase.week}</Text>
            <View className={styles.taskList}>
              {phase.tasks.map(t => (
                <View key={t} className={styles.taskItem}>
                  <Text className={styles.taskDot}>•</Text>
                  <Text className={styles.taskText}>{t}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    )
  }

  if (item.dailyDiet) {
    return (
      <View className={styles.itemDetail}>
        <Text className={styles.phaseWeekLabel}>日常饮食</Text>
        <View className={styles.taskList}>
          {item.dailyDiet.map(d => (
            <View key={d} className={styles.taskItem}>
              <Text className={styles.taskDot}>•</Text>
              <Text className={styles.taskText}>{d}</Text>
            </View>
          ))}
        </View>
        {item.supplements && (
          <>
            <Text className={`${styles.phaseWeekLabel} ${styles.phaseWeekLabelGap}`}>额外补充</Text>
            <View className={styles.taskList}>
              {item.supplements.map(s => (
                <View key={s} className={styles.taskItem}>
                  <Text className={styles.taskDot}>•</Text>
                  <Text className={styles.taskText}>{s}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    )
  }

  if (item.methods) {
    return (
      <View className={styles.itemDetail}>
        <View className={styles.taskList}>
          {item.methods.map(m => (
            <View key={m} className={styles.taskItem}>
              <Text className={styles.taskDot}>•</Text>
              <Text className={styles.taskText}>{m}</Text>
            </View>
          ))}
        </View>
      </View>
    )
  }

  if (item.id === 'smoking' && item.detail) {
    return (
      <View className={styles.itemDetail}>
        <Text className={styles.detailText}>{item.detail}</Text>
      </View>
    )
  }

  return null
}

const RecoveryPlanPage: FC = () => {
  const goBack = useCallback(() => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) Taro.navigateBack()
    else Taro.switchTab({ url: '/pages/home/index' })
  }, [])

  const goCheckin = useCallback(() => {
    Taro.navigateTo({ url: '/pages/recovery/checkin' })
  }, [])

  return (
    <View className={styles.page}>
      <View className={styles.navBar}>
        <View className={styles.navBarBack} onClick={goBack}>
          <SvgIcon name='arrow' size={18} color='#2f4f4f' style={{ transform: 'rotate(180deg)' }} />
        </View>
        <Text className={styles.navBarTitle}>康复计划</Text>
        <View className={styles.navBarPlaceholder} />
      </View>

      <View className={styles.planContent}>
        {/* 阶段横幅 */}
        <View className={styles.phaseBanner}>
          <View className={styles.decoCircle} />
          <View className={styles.phaseInner}>
            <View className={styles.phaseTag}>
              <Text className={styles.phaseTagText}>{recoveryPlan.phaseName}</Text>
            </View>
            <Text className={styles.phaseDate}>
              {recoveryPlan.startDate} ~ {recoveryPlan.endDate}
            </Text>
          </View>
          <View className={styles.checkinBtn} onClick={goCheckin}>
            <Text className={styles.checkinBtnText}>去打卡</Text>
          </View>
        </View>

        {/* 各项内容卡片 */}
        {recoveryPlan.items.map(item => (
          <View key={item.id} className={styles.sectionCard}>
            <View className={styles.itemHeader}>
              <View className={styles.itemIcon} style={{ background: `${item.color}18` }}>
                <Text className={styles.itemIconEmoji}>{ICON_MAP[item.icon] || '📋'}</Text>
              </View>
              <View className={styles.itemMeta}>
                <Text className={styles.itemName}>{item.name}</Text>
                <Text className={styles.itemDesc}>{item.desc}</Text>
              </View>
            </View>
            <ItemDetail item={item} />
          </View>
        ))}
      </View>
    </View>
  )
}

export default RecoveryPlanPage
