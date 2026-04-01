import { useState, useEffect } from 'react'

/**
 * 从视频 URL 中提取第一帧作为缩略图（仅 H5 有效）。
 * 小程序环境直接返回 fallback。
 */
export default function useVideoThumbnail(
  videoSrc: string | undefined,
  fallback?: string,
): string {
  const [thumb, setThumb] = useState(fallback ?? '')

  useEffect(() => {
    if (!videoSrc) {
      setThumb(fallback ?? '')
      return
    }

    if (process.env.TARO_ENV !== 'h5') {
      setThumb(fallback ?? '')
      return
    }

    let revoked = false
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'auto'
    video.src = videoSrc

    const handleLoaded = () => {
      video.currentTime = 0.01
    }

    const handleSeeked = () => {
      if (revoked) return
      try {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth || 320
        canvas.height = video.videoHeight || 180
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          setThumb(canvas.toDataURL('image/jpeg', 0.85))
        }
      } catch {
        setThumb(fallback ?? '')
      }
      video.src = ''
    }

    video.addEventListener('loadeddata', handleLoaded)
    video.addEventListener('seeked', handleSeeked)

    return () => {
      revoked = true
      video.removeEventListener('loadeddata', handleLoaded)
      video.removeEventListener('seeked', handleSeeked)
      video.src = ''
    }
  }, [videoSrc, fallback])

  return thumb
}
