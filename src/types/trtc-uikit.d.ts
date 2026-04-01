declare module '@trtc/calls-uikit-react' {
  import type { FC } from 'react'

  export interface StatusChangedPayload {
    oldStatus?: string
    newStatus?: string
  }

  export const TUICallKit: FC<{
    statusChanged?: (payload: StatusChangedPayload) => void
  }>

  interface TUICallKitAPIInterface {
    init(params: { SDKAppID: number; userID: string; userSig: string }): Promise<void>
    destroyed(): Promise<void>
    accept(...args: unknown[]): Promise<unknown>
    reject(...args: unknown[]): Promise<unknown>
  }

  export const TUICallKitAPI: TUICallKitAPIInterface & Record<string, unknown>

  export const STATUS: {
    readonly IDLE: string
    readonly BE_INVITED: string
    readonly CALLING_C2C_VIDEO: string
    readonly CALLING_C2C_AUDIO: string
    readonly [key: string]: string
  }

  export const TUIStore: {
    update(storeName: string, name: string, value: unknown): void
    watch(storeName: string, handlers: Record<string, (value: unknown) => void>): void
  }

  export const StoreName: { readonly CALL: string; readonly [key: string]: string }

  export const NAME: {
    readonly REMOTE_USER_INFO_EXCLUDE_VOLUMN_LIST: string
    readonly REMOTE_USER_INFO_LIST: string
    readonly CALLER_USER_INFO: string
    readonly [key: string]: string
  }
}
