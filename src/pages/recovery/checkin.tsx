import { useState, useMemo, useCallback } from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useCheckinStore, fmt } from '@/store/checkin'
import { recoveryPlan } from '@/data/mock'
import SvgIcon from '@/components/SvgIcon'
import styles from './checkin.module.scss'

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六']

function getMonthDays(year: number, month: number): Date[] {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const days: Date[] = []
  const startPad = first.getDay()
  for (let i = 0; i < startPad; i++) days.push(null as unknown as Date)
  for (let d = 1; d <= last.getDate(); d++) days.push(new Date(year, month, d))
  return days
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export default function RecoveryCheckinPage() {
  const checkinStore = useCheckinStore()
  const records = checkinStore.records
  const [selectedDate, setSelectedDate] = useState(new Date())

  const todayStr = useMemo(() => fmt(selectedDate), [selectedDate])
  const selectedDateStr = useMemo(
    () => `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日`,
    [selectedDate]
  )

  const today = useMemo(() => new Date(), [])
  const calDays = useMemo(
    () => getMonthDays(selectedDate.getFullYear(), selectedDate.getMonth()),
    [selectedDate]
  )
  const monthLabel = useMemo(
    () => `${selectedDate.getFullYear()}年${selectedDate.getMonth() + 1}月`,
    [selectedDate]
  )

  const prevMonth = useCallback(() => {
    setSelectedDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))
  }, [])
  const nextMonth = useCallback(() => {
    setSelectedDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))
  }, [])

  const onSelectDate = useCallback((date: Date) => {
    if (date) setSelectedDate(date)
  }, [])

  const isChecked = useCallback((id: string) => checkinStore.isChecked(todayStr, id), [checkinStore, todayStr])
  const toggleCheckin = useCallback((id: string) => {
    const added = checkinStore.toggle(todayStr, id)
    if (added) Taro.showToast({ title: '打卡成功', icon: 'success' })
    else Taro.showToast({ title: '已取消', icon: 'none' })
  }, [checkinStore, todayStr])

  const totalDays = checkinStore.totalDays()
  const consecutiveDays = checkinStore.consecutiveDays()
  const completionRate = checkinStore.completionRate(recoveryPlan.items.length)

  const getDayInfo = useCallback((date: Date | null): string => {
    if (!date) return ''
    const key = fmt(date)
    const items = records[key]
    if (items && items.length > 0) {
      return items.length >= recoveryPlan.items.length ? '全勤' : `${items.length}/${recoveryPlan.items.length}`
    }
    return ''
  }, [records])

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
        <Text className={styles.navBarTitle}>预康复打卡</Text>
        <View className={styles.navBarPlaceholder} />
      </View>
      <View className={styles.checkinContent}>
        {/* Calendar Card */}
        <View className={styles.sectionCard}>
          <View className={styles.sectionTitle}>
            <View className={styles.sectionTitleBar} />
            <Text className={styles.sectionTitleText}>打卡日历</Text>
          </View>
          <View className={styles.calendarHeader}>
            <View className={styles.calNavBtn} onClick={prevMonth}>
              <Text className={styles.calNavBtnText}>{'<'}</Text>
            </View>
            <Text className={styles.calMonthLabel}>{monthLabel}</Text>
            <View className={styles.calNavBtn} onClick={nextMonth}>
              <Text className={styles.calNavBtnText}>{'>'}</Text>
            </View>
          </View>
          <View className={styles.calWeekRow}>
            {WEEK_LABELS.map(w => (
              <View key={w} className={styles.calWeekCell}>
                <Text className={styles.calWeekText}>{w}</Text>
              </View>
            ))}
          </View>
          <View className={styles.calGrid}>
            {calDays.map((d, i) => {
              if (!d) return <View key={`pad-${i}`} className={styles.calCell} />
              const isSelected = isSameDay(d, selectedDate)
              const isToday = isSameDay(d, today)
              const info = getDayInfo(d)
              return (
                <View
                  key={fmt(d)}
                  className={`${styles.calCell} ${isSelected ? styles.calCellSelected : ''} ${isToday ? styles.calCellToday : ''}`}
                  onClick={() => onSelectDate(d)}
                >
                  <Text className={`${styles.calDayNum} ${isSelected ? styles.calDayNumSelected : ''}`}>
                    {d.getDate()}
                  </Text>
                  {info ? (
                    <Text className={`${styles.calDayInfo} ${info === '全勤' ? styles.calDayInfoFull : ''}`}>
                      {info}
                    </Text>
                  ) : null}
                </View>
              )
            })}
          </View>
        </View>

        {/* Tasks Card */}
        <View className={styles.sectionCard}>
          <View className={styles.sectionTitle}>
            <View className={styles.sectionTitleBar} />
            <Text className={styles.sectionTitleText}>{selectedDateStr} 打卡任务</Text>
          </View>
          <View className={styles.checkinGrid}>
            {recoveryPlan.items.map(item => {
              const done = isChecked(item.id)
              return (
                <View
                  key={item.id}
                  className={`${styles.ciItem} ${done ? styles.ciItemDone : ''}`}
                  onClick={() => toggleCheckin(item.id)}
                >
                  <View
                    className={styles.ciIcon}
                    style={{ background: done ? item.color : '#E5E6EB' }}
                  >
                    <Text className={styles.ciIconText} style={{ color: done ? '#fff' : '#86909C' }}>
                      {done ? '✓' : '○'}
                    </Text>
                  </View>
                  <Text className={styles.ciName}>{item.name}</Text>
                  <Text className={`${styles.ciStatus} ${done ? styles.ciStatusDone : ''}`}>
                    {done ? '已打卡' : '未完成'}
                  </Text>
                </View>
              )
            })}
          </View>
        </View>

        {/* Stats Card */}
        <View className={styles.sectionCard}>
          <View className={styles.sectionTitle}>
            <View className={styles.sectionTitleBar} />
            <Text className={styles.sectionTitleText}>打卡统计</Text>
          </View>
          <View className={styles.statsRow}>
            <View className={styles.statBox}>
              <Text className={styles.statNum}>{totalDays}</Text>
              <Text className={styles.statLabel}>累计(天)</Text>
            </View>
            <View className={styles.statDivider} />
            <View className={styles.statBox}>
              <Text className={styles.statNum}>{consecutiveDays}</Text>
              <Text className={styles.statLabel}>连续(天)</Text>
            </View>
            <View className={styles.statDivider} />
            <View className={styles.statBox}>
              <Text className={styles.statNum}>{completionRate}%</Text>
              <Text className={styles.statLabel}>完成率</Text>
            </View>
          </View>
        </View>

        {/* Action Button */}
        <View className={styles.actionWrap}>
          <View
            className={styles.actionBtn}
            onClick={() => Taro.navigateTo({ url: '/pages/recovery/plan' })}
          >
            <Text className={styles.actionBtnText}>查看完整康复计划</Text>
          </View>
        </View>
      </View>
    </View>
  )
}
