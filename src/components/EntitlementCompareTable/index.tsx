import { FC } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import {
  ENTITLEMENT_COMPARE_ROWS,
  ENTITLEMENT_TIER_OPTIONS,
  ENTITLEMENT_TIER_LABELS,
} from '@/constants/entitlementsCompare'
import styles from './index.module.scss'

interface Props {
  highlightTier?: string
}

const columns = ENTITLEMENT_TIER_OPTIONS.map(o => ({
  key: o.key,
  label: ENTITLEMENT_TIER_LABELS[o.key] || o.label,
}))

const EntitlementCompareTable: FC<Props> = ({ highlightTier = '' }) => {
  return (
    <View className={styles.compare}>
      <ScrollView scrollX className={styles.scroll} enhanced showScrollbar={false}>
        <View className={styles.table}>
          {/* Header */}
          <View className={styles.headerRow}>
            <View className={`${styles.cell} ${styles.featCell} ${styles.headerCell}`}>
              <Text className={styles.headerText}>服务项目</Text>
            </View>
            {columns.map(col => (
              <View
                key={col.key}
                className={`${styles.cell} ${styles.headerCell} ${highlightTier === col.key ? styles.headerHi : ''}`}
              >
                <Text className={styles.headerText}>{col.label}</Text>
              </View>
            ))}
          </View>

          {/* Body */}
          {ENTITLEMENT_COMPARE_ROWS.map(row => (
            <View key={row.key} className={styles.bodyRow}>
              <View className={`${styles.cell} ${styles.featCell}`}>
                <Text className={styles.featText}>{row.label}</Text>
              </View>
              {columns.map(col => {
                const val = row.cells[col.key]
                const isHi = highlightTier === col.key
                return (
                  <View key={col.key} className={`${styles.cell} ${isHi ? styles.cellHi : ''}`}>
                    {val === '—' && <Text className={styles.cellDash}>✕</Text>}
                    {val === '✓' && <Text className={styles.cellOk}>✓</Text>}
                    {val === '无限' && <Text className={styles.cellUnlim}>无限</Text>}
                    {val !== '—' && val !== '✓' && val !== '无限' && (
                      <Text className={styles.cellText}>{val}</Text>
                    )}
                  </View>
                )
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}

export default EntitlementCompareTable
