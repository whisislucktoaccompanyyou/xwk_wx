import Taro from '@tarojs/taro'
import { navigateTo } from '@/utils/navigate'

export const STAGE_PREV_LOCK_TOAST = '请先完成前序阶段'

/** 若当前阶段未到达则拦截并提示，返回 true 表示已拦截 */
export function blockIfStageLocked(locked: boolean): boolean {
  if (!locked) return false
  Taro.showToast({ title: STAGE_PREV_LOCK_TOAST, icon: 'none' })
  return true
}

/** 与 `navigateTo` 一致，支持 Tab 页 switchTab */
export function guardedNavigate(locked: boolean, url: string): void {
  if (blockIfStageLocked(locked)) return
  navigateTo(url)
}
