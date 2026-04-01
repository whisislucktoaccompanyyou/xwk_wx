import { View, Text } from '@tarojs/components'
import type { CourseNode } from '@/types'
import styles from './index.module.scss'

interface Props {
  nodes: CourseNode[]
  currentStage: number
  selectedStage: number
  onSelect: (stageIndex: number) => void
}

export default function StageTimeline({ nodes, currentStage, selectedStage, onSelect }: Props) {
  function getStatus(stageIndex: number) {
    if (stageIndex < currentStage) return 'completed'
    if (stageIndex === currentStage) return 'current'
    return 'locked'
  }

  return (
    <View className={styles.timeline}>
      {nodes.map((node, i) => {
        const status = getStatus(node.stageIndex)
        const isSelected = selectedStage === node.stageIndex
        return (
          <View
            key={node.key}
            className={`${styles.step} ${styles[status]} ${isSelected ? styles.selected : ''}`}
            onClick={() => onSelect(node.stageIndex)}
          >
            <View className={styles.indicator}>
              <View className={styles.dot}>
                {status === 'completed' ? (
                  <Text className={styles.check}>✓</Text>
                ) : (
                  <Text className={styles.num}>{i + 1}</Text>
                )}
              </View>
              {i < nodes.length - 1 && <View className={styles.line} />}
            </View>
            <Text className={styles.label}>{node.label}</Text>
          </View>
        )
      })}
    </View>
  )
}
