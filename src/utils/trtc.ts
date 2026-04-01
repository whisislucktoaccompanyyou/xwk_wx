/**
 * TRTC 工具模块 — WeApp 平台存根
 *
 * 微信小程序不支持 Web TUICallKit，所有方法为 no-op。
 * H5 构建会被 trtc.h5.ts 覆盖此文件。
 */

import { create } from 'zustand'

interface TrtcReadyState { ready: boolean }

const useTrtcReadyStore = create<TrtcReadyState>(() => ({ ready: false }))

export function useTrtcReady(): boolean {
  return useTrtcReadyStore(s => s.ready)
}

export function useCallActive(): boolean {
  return false
}

export function getStatusChangedCallback(): undefined {
  return undefined
}

export async function initTrtc(_patientId?: number | null): Promise<void> {
  console.warn('[TRTC] 小程序端暂不支持 TUICallKit')
}

export async function destroyTrtc(): Promise<void> {}

export function isTrtcReady(): boolean {
  return false
}
