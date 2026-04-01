import Taro from '@tarojs/taro'
import { getApiBaseUrl } from '@/config/apiBase'
import request from './request'

const isH5 = process.env.TARO_ENV === 'h5'
const UPLOAD_BASE = getApiBaseUrl()

function guessExtFromMime(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'application/pdf': '.pdf',
  }
  return map[mime] || '.jpg'
}

async function uploadH5(url: string, params: UploadParams, token: string) {
  const blob = await fetch(params.filePath).then(r => r.blob())
  const ext = guessExtFromMime(blob.type)
  const file = new File([blob], `upload${ext}`, { type: blob.type || 'image/jpeg' })

  const form = new FormData()
  form.append('file', file)
  form.append('stage_id', String(params.stageId))
  form.append('patient_id', String(params.patientId))
  form.append('record_type', params.recordType)
  if (params.description) form.append('description', params.description)

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail || `Upload failed: ${res.status}`)
  }
  return res.json()
}

interface UploadParams {
  stageId: number
  patientId: number
  recordType: string
  description?: string
  filePath: string
}

export function uploadMedicalRecord(params: UploadParams) {
  const token = Taro.getStorageSync('token') || ''
  const url = `${UPLOAD_BASE}/patient/records/upload`

  if (isH5) return uploadH5(url, params, token)

  return new Promise((resolve, reject) => {
    Taro.uploadFile({
      url,
      filePath: params.filePath,
      name: 'file',
      formData: {
        stage_id: String(params.stageId),
        patient_id: String(params.patientId),
        record_type: params.recordType,
        ...(params.description ? { description: params.description } : {}),
      },
      header: { Authorization: `Bearer ${token}` },
      success: (res) => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          resolve(JSON.parse(res.data))
        } else {
          reject(new Error(`Upload failed: ${res.statusCode}`))
        }
      },
      fail: reject,
    })
  })
}

export function getStageRecords(stageId: number) {
  return request({ url: `/patient/records/stage/${stageId}` })
}

export function getRecord(recordId: number) {
  return request({ url: `/patient/records/${recordId}` })
}

export function deleteRecord(recordId: number) {
  return request({ url: `/patient/records/${recordId}`, method: 'DELETE' })
}

export function analyzeRecord(recordId: number, force = false) {
  return request({ url: `/patient/records/${recordId}/analyze`, method: 'POST', data: { force } })
}

export function batchAnalyzeRecords(recordIds: number[], force = false) {
  return request({ url: '/patient/records/batch-analyze', method: 'POST', data: { record_ids: recordIds, force } })
}

export function getRecordAnalysis(recordId: number) {
  return request({ url: `/patient/records/${recordId}/analysis` })
}

export async function fetchRecordImage(recordId: number, type = 'thumbnail'): Promise<string> {
  try {
    const data = await request({ url: `/patient/records/${recordId}/${type}`, silent: true })
    if (!data) return ''
    if (typeof data === 'string') return data
    return data.access_url || data.url || data.thumbnail_url || data.signed_url || ''
  } catch {
    return ''
  }
}
