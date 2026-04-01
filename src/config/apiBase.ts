const isH5 = process.env.TARO_ENV === 'h5'

const trimmedEnvBase = process.env.TARO_APP_API_BASE?.replace(/\/$/, '')

export function getApiBaseUrl(): string {
  if (trimmedEnvBase) {
    return trimmedEnvBase
  }
  if (isH5) {
    return process.env.NODE_ENV === 'production' ? '/xwk-api/v1' : '/api/v1'
  }
  return 'http://219.147.100.45:20357/api/v1'
}
