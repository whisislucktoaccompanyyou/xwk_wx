import { create } from 'zustand'
import Taro from '@tarojs/taro'
import { batchAnalyzeRecords, getStageRecords } from '@/api/record'

const POLL_MS = 3000
const TIMEOUT_MS = 120000

interface RecordBatchState {
  active: boolean
  totalCount: number
  doneCount: number
  stageId: number | null
  progress: () => number
  startBatch: (stageId: number, ids: number[]) => void
  abort: () => void
}

export const useRecordBatchStore = create<RecordBatchState>((set, get) => {
  let pollTimer: ReturnType<typeof setInterval> | null = null

  function clearPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
  }

  function reset() {
    clearPoll()
    set({ active: false, totalCount: 0, doneCount: 0, stageId: null })
  }

  return {
    active: false,
    totalCount: 0,
    doneCount: 0,
    stageId: null,

    progress: () => {
      const { totalCount, doneCount } = get()
      return totalCount <= 0 ? 0 : Math.round((doneCount / totalCount) * 100)
    },

    async startBatch(sid, ids) {
      if (!sid || !ids.length || get().active) return
      clearPoll()
      set({ active: true, stageId: sid, totalCount: ids.length, doneCount: 0 })

      try {
        await batchAnalyzeRecords(ids)
      } catch {
        Taro.showToast({ title: '批量分析请求失败', icon: 'none' })
        reset()
        return
      }

      const idSet = new Set(ids)
      const startTime = Date.now()

      const tick = async () => {
        if (Date.now() - startTime > TIMEOUT_MS) {
          reset()
          Taro.showToast({ title: '部分报告分析超时', icon: 'none' })
          return
        }
        try {
          const list = await getStageRecords(sid)
          let done = 0
          for (const item of list) {
            if (!idSet.has(item.id)) continue
            const st = item.ai_analysis?.status
            if (st === 'completed' || st === 'failed') done++
          }
          set({ doneCount: done })
          if (done >= ids.length) {
            reset()
            Taro.showToast({ title: '全部分析完成', icon: 'success' })
          }
        } catch {
          reset()
          Taro.showToast({ title: '查询分析进度失败', icon: 'none' })
        }
      }

      pollTimer = setInterval(tick, POLL_MS)
      tick()
    },

    abort: reset,
  }
})
