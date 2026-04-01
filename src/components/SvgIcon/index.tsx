import { FC, useMemo } from 'react'
import { Image } from '@tarojs/components'
import Taro from '@tarojs/taro'

interface SvgIconProps {
  name: keyof typeof SVG_MAP
  size?: number
  color?: string
  className?: string
  style?: React.CSSProperties
}

const SVG_MAP = {
  search: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="8" stroke="${color}" stroke-width="2"/><path d="M21 21l-4.35-4.35" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  close: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" fill="${color}" opacity="0.18"/><path d="M15 9l-6 6M9 9l6 6" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  photo: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="2" stroke="${color}" stroke-width="2"/><circle cx="8.5" cy="8.5" r="1.5" fill="${color}"/><path d="M21 15l-5-5L5 21" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  article: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" stroke="${color}" stroke-width="2"/><polyline points="14 2 14 8 20 8" stroke="${color}" stroke-width="2"/><line x1="8" y1="13" x2="16" y2="13" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="17" x2="12" y2="17" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  heart: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  bell: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,

  clock: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 8V12L14.5 14.5" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="9" stroke="${color}" stroke-width="2"/><path d="M12 3V5M12 19V21M3 12H5M19 12H21" stroke="${color}" stroke-width="1.5" stroke-linecap="round" opacity=".5"/></svg>`,

  capsule: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="8" width="18" height="8" rx="4" stroke="${color}" stroke-width="2"/><line x1="12" y1="8" x2="12" y2="16" stroke="${color}" stroke-width="2"/></svg>`,

  warning: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 9v4" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16" r="1" fill="${color}"/><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke="${color}" stroke-width="1.8" fill="none"/></svg>`,

  video: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="2" y="4" width="20" height="14" rx="3" stroke="${color}" stroke-width="1.8"/><polygon points="10,8 16,11 10,14" fill="${color}"/><line x1="8" y1="21" x2="16" y2="21" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/></svg>`,

  success: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><polyline points="20 6 9 17 4 12" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  clockCircle: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Z" stroke="${color}" stroke-width="2"/><path d="M12 6v6l4 2" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  play: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><polygon points="5,3 19,12 5,21" fill="${color}"/></svg>`,

  phone: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  star: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></svg>`,

  user: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="7" r="4" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  doctor: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" stroke="${color}" stroke-width="2"/><circle cx="12" cy="7" r="4" stroke="${color}" stroke-width="2"/><path d="M12 11v3M10.5 12.5h3" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  calendar: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="18" rx="2" stroke="${color}" stroke-width="2"/><line x1="16" y1="2" x2="16" y2="6" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="2" x2="8" y2="6" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="3" y1="10" x2="21" y2="10" stroke="${color}" stroke-width="2"/></svg>`,

  lock: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="${color}" stroke-width="2"/><path d="M7 11V7a5 5 0 0110 0v4" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  hotel: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M3 21V7a2 2 0 012-2h14a2 2 0 012 2v14" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 21h18" stroke="${color}" stroke-width="2" stroke-linecap="round"/><rect x="7" y="9" width="4" height="4" rx="0.5" stroke="${color}" stroke-width="1.5"/><rect x="13" y="9" width="4" height="4" rx="0.5" stroke="${color}" stroke-width="1.5"/><path d="M10 21v-4a2 2 0 012-2v0a2 2 0 012 2v4" stroke="${color}" stroke-width="1.5"/></svg>`,

  info: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="${color}" stroke-width="2"/><path d="M12 16v-4" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="8" r="1" fill="${color}"/></svg>`,

  arrow: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M9 18l6-6-6-6" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  arrowUp: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M18 15l-6-6-6 6" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  arrowDown: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  medal: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="14" r="6" stroke="${color}" stroke-width="2"/><path d="M8.21 13.89L7 4h10l-1.21 9.89" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 8v4M10 10h4" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  location: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" stroke="${color}" stroke-width="2"/><circle cx="12" cy="10" r="3" stroke="${color}" stroke-width="2"/></svg>`,

  coupon: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M2 9V5a2 2 0 012-2h16a2 2 0 012 2v4" stroke="${color}" stroke-width="2"/><path d="M2 15v4a2 2 0 002 2h16a2 2 0 002-2v-4" stroke="${color}" stroke-width="2"/><path d="M22 9a3 3 0 010 6" stroke="${color}" stroke-width="2"/><path d="M2 9a3 3 0 000 6" stroke="${color}" stroke-width="2"/><line x1="9" y1="3" x2="9" y2="21" stroke="${color}" stroke-width="1.5" stroke-dasharray="2 2"/></svg>`,

  music: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M9 18V5l12-2v13" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" stroke="${color}" stroke-width="2"/><circle cx="18" cy="16" r="3" stroke="${color}" stroke-width="2"/></svg>`,

  playCircle: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="${color}" stroke-width="2"/><polygon points="10,8 16,12 10,16" fill="${color}"/></svg>`,

  check: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="${color}" stroke-width="2" fill="${color}" opacity="0.15"/><polyline points="8 12 11 15 16 9" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,

  eye: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="${color}" stroke-width="2"/><circle cx="12" cy="12" r="3" stroke="${color}" stroke-width="2"/></svg>`,

  phoneCircle: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="${color}" stroke-width="2"/><path d="M15.05 16.5a1 1 0 01-1.13.22 12.06 12.06 0 01-6.64-6.64 1 1 0 01.22-1.13l1.15-1.15a.5.5 0 00.05-.64L7.3 5.15a.5.5 0 00-.68-.12l-1.47.98A1.5 1.5 0 004.5 7.5c0 5.8 4.7 10.5 10.5 10.5a1.5 1.5 0 001.49-.65l.98-1.47a.5.5 0 00-.12-.68l-2.01-1.4a.5.5 0 00-.64.05l-1.15 1.15z" fill="${color}"/></svg>`,

  todoList: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="2" stroke="${color}" stroke-width="2"/><path d="M7 8h10M7 12h10M7 16h6" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  upload: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline points="17 8 12 3 7 8" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="3" x2="12" y2="15" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  records: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline points="14 2 14 8 20 8" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="16" y1="13" x2="8" y2="13" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="16" y1="17" x2="8" y2="17" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  bulb: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M9 21h6M12 3a6 6 0 00-4 10.5V17h8v-3.5A6 6 0 0012 3z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  heart: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  shield: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  diamond: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M6 3h12l4 6-10 13L2 9z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 9h20" stroke="${color}" stroke-width="2"/><path d="M10 3l-4 6 6 13 6-13-4-6" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  trash: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><polyline points="3 6 5 6 21 6" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  plus: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><line x1="12" y1="5" x2="12" y2="19" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="5" y1="12" x2="19" y2="12" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  headset: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M3 18v-6a9 9 0 0118 0v6" stroke="${color}" stroke-width="2"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3v5zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3v5z" stroke="${color}" stroke-width="2"/></svg>`,

  notepad: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" stroke="${color}" stroke-width="2"/><rect x="8" y="2" width="8" height="4" rx="1" stroke="${color}" stroke-width="2"/><line x1="8" y1="10" x2="16" y2="10" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="14" x2="16" y2="14" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="8" y1="18" x2="12" y2="18" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`,

  chatBot: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 18H9L5 21V18C3.9 18 3 17.1 3 16V9C3 7.9 3.9 7 5 7H19C20.1 7 21 7.9 21 9V16C21 17.1 20.1 18 19 18H17Z"/><path d="M9 12V12.01" stroke-width="2.5"/><path d="M15 12V12.01" stroke-width="2.5"/><path d="M12 7V4"/><circle cx="12" cy="3" r="1"/><path d="M3 10.5C1.9 10.5 1 11.4 1 12.5S1.9 14.5 3 14.5"/><path d="M21 10.5C22.1 10.5 23 11.4 23 12.5S22.1 14.5 21 14.5"/></svg>`,

  questionCircle: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="${color}" stroke-width="2"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="17" r="1" fill="${color}"/></svg>`,

  send: (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M22 2L11 13" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 2l-7 20-4-9-9-4 20-7z" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
}

function toBase64DataUri(svgString: string): string {
  if (typeof btoa === 'function') {
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`
  }
  const utf8Str = unescape(encodeURIComponent(svgString))
  const buffer = new Uint8Array(utf8Str.length)
  for (let i = 0; i < utf8Str.length; i++) {
    buffer[i] = utf8Str.charCodeAt(i)
  }
  return `data:image/svg+xml;base64,${Taro.arrayBufferToBase64(buffer.buffer)}`
}

const SvgIcon: FC<SvgIconProps> = ({ name, size = 20, color = '#2F4F4F', className, style }) => {
  const src = useMemo(() => {
    const generator = SVG_MAP[name]
    if (!generator) return ''
    return toBase64DataUri(generator(color))
  }, [name, color])

  if (!src) return null

  return (
    <Image
      src={src}
      className={className}
      mode="aspectFit"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        ...style,
      }}
    />
  )
}

export default SvgIcon
export { SVG_MAP, toBase64DataUri }
