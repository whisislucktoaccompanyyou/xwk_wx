declare namespace NodeJS {
  interface ProcessEnv {
    /** 完整 API 根路径（含 /api/v1），由 .env.* 中 TARO_APP_API_BASE 注入 */
    TARO_APP_API_BASE?: string
  }
}

declare module '*.png' {
  const src: string
  export default src
}

declare module '*.jpg' {
  const src: string
  export default src
}

declare module '*.svg' {
  const src: string
  export default src
}

declare module '*.gif' {
  const src: string
  export default src
}

declare module '*.mp4' {
  const src: string
  export default src
}
