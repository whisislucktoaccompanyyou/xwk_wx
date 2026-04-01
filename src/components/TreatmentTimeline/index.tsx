import { View, Text } from '@tarojs/components'
import SvgIcon from '@/components/SvgIcon'
import type { CourseNode } from '@/types'
import type { ReactNode } from 'react'

interface Props {
  nodes: CourseNode[]
  currentStage: number
  expandedStage: number | null
  onToggleExpand: (stageIndex: number) => void
  renderExpanded: (stageIndex: number) => ReactNode
}

function stageStatusText(stageIndex: number, currentStage: number) {
  if (stageIndex < currentStage) return '已完成'
  if (stageIndex === currentStage) return '进行中'
  return '未开始'
}

/** 与旧版 frontend home .timeline-section / .tl-* 类名一致 */
export default function TreatmentTimeline({
  nodes,
  currentStage,
  expandedStage,
  onToggleExpand,
  renderExpanded,
}: Props) {
  return (
    <View className="timeline-section">
      <View className="timeline-steps">
        {nodes.map((node, nIdx) => {
          const done = node.stageIndex < currentStage
          const active = node.stageIndex === currentStage
          const expanded = expandedStage === node.stageIndex
          const stepMod = done ? 'tl-step--done' : active ? 'tl-step--active' : 'tl-step--future'
          const pillMod = done ? 'tl-status-pill--done' : active ? 'tl-status-pill--active' : 'tl-status-pill--future'

          return (
            <View key={node.key} className={`tl-step ${stepMod}`}>
              <View className="tl-rail">
                <View className="tl-dot">
                  {done ? <SvgIcon name="success" size={14} color="#fff" /> : <View className="tl-dot-inner" />}
                </View>
                {nIdx < nodes.length - 1 && <View className="tl-spine" />}
              </View>
              <View className="tl-body">
                <View className="tl-head" onClick={() => onToggleExpand(node.stageIndex)}>
                  <Text className="tl-name">{node.label}</Text>
                  <View className={`tl-status-pill ${pillMod}`}>
                    <Text>{stageStatusText(node.stageIndex, currentStage)}</Text>
                  </View>
                  <Text className="tl-chevron">{expanded ? '▲' : '▼'}</Text>
                </View>
                {!expanded && <Text className="tl-summary">{node.summary}</Text>}
                {expanded && <View className="tl-content">{renderExpanded(node.stageIndex)}</View>}
              </View>
            </View>
          )
        })}
      </View>
    </View>
  )
}
