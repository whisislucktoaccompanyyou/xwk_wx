import type { UserInfo, StageRecord } from '@/types'
import StageDiagnosis from './stages/StageDiagnosis'
import StagePreSurgery from './stages/StagePreSurgery'
import StageSurgery from './stages/StageSurgery'
import StageRecovery from './stages/StageRecovery'
import StageChemo from './stages/StageChemo'
import StageFollowUp from './stages/StageFollowUp'

interface Props {
  stageIndex: number
  currentStage: number
  userInfo: UserInfo | null
  stageRecords: StageRecord[]
  hasCTReport: boolean
  onOpenEntitlementPopup?: () => void
}

export default function StageContent({ stageIndex, currentStage, userInfo, stageRecords, hasCTReport, onOpenEntitlementPopup }: Props) {
  const isLocked = stageIndex > currentStage

  const stageMap: Record<number, JSX.Element> = {
    0: <StageDiagnosis locked={isLocked} hasCTReport={hasCTReport} stageRecords={stageRecords} userInfo={userInfo} onOpenEntitlementPopup={onOpenEntitlementPopup} />,
    2: <StagePreSurgery userInfo={userInfo} locked={isLocked} />,
    3: <StageSurgery userInfo={userInfo} locked={isLocked} />,
    4: <StageRecovery userInfo={userInfo} locked={isLocked} stageRecords={stageRecords} />,
    5: <StageChemo userInfo={userInfo} locked={isLocked} />,
    6: <StageFollowUp userInfo={userInfo} locked={isLocked} />,
  }

  return stageMap[stageIndex] || null
}
