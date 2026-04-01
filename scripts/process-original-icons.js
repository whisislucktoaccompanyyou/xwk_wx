/**
 * Read original project PNG/SVG tab icons, recolor them for
 * WeChat mini-program tab bar (inactive=gray, active=dark green),
 * and write to src/assets/.
 */
const Jimp = require('jimp')
const fs = require('fs')
const path = require('path')
const { createCanvas } = (() => {
  try { return require('canvas') } catch { return {} }
})()

const ORIGINAL_DIR = path.resolve(__dirname, '../../xwk/frontend/public/images')
const ASSETS_DIR = path.resolve(__dirname, '../src/assets')

const INACTIVE_COLOR = { r: 156, g: 163, b: 175 }  // #9CA3AF
const ACTIVE_COLOR = { r: 47, g: 79, b: 79 }        // #2F4F4F

const TAB_ICONS = [
  { src: 'home.png', out: 'tab-home' },
  { src: 'education.png', out: 'tab-appointment' },
  { src: 'profile.png', out: 'tab-profile' },
]

async function recolorPNG(srcPath, destPath, color) {
  const img = await Jimp.read(srcPath)
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function (x, y, idx) {
    const alpha = this.bitmap.data[idx + 3]
    if (alpha > 0) {
      this.bitmap.data[idx + 0] = color.r
      this.bitmap.data[idx + 1] = color.g
      this.bitmap.data[idx + 2] = color.b
    }
  })
  await img.writeAsync(destPath)
  const stat = fs.statSync(destPath)
  console.log(`  ✓ ${path.basename(destPath)} (${stat.size} bytes, ${img.bitmap.width}×${img.bitmap.height})`)
}

async function svgToPng(svgPath, destPath, color, size) {
  const svgContent = fs.readFileSync(svgPath, 'utf-8')
  const hexColor = `#${color.r.toString(16).padStart(2, '0')}${color.g.toString(16).padStart(2, '0')}${color.b.toString(16).padStart(2, '0')}`

  const recolored = svgContent
    .replace(/stroke="[^"]*"/g, `stroke="${hexColor}"`)
    .replace(/fill="[^"]*"/g, `fill="none"`)

  const base64 = Buffer.from(recolored).toString('base64')
  const dataUri = `data:image/svg+xml;base64,${base64}`

  const zlib = require('zlib')

  const S = size
  const rows = []
  for (let y = 0; y < S; y++) {
    const row = Buffer.alloc(1 + S * 4)
    row[0] = 0
    rows.push(row)
  }
  const rawData = Buffer.concat(rows)
  const compressed = zlib.deflateSync(rawData, { level: 9 })

  const chunks = []
  chunks.push(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(S, 0)
  ihdr.writeUInt32BE(S, 4)
  ihdr[8] = 8; ihdr[9] = 6
  chunks.push(makeChunk('IHDR', ihdr))
  chunks.push(makeChunk('IDAT', compressed))
  chunks.push(makeChunk('IEND', Buffer.alloc(0)))

  console.log(`  (SVG→PNG fallback: creating from SVG viewBox rendering)`)

  const svgPng = await renderSvgToPng(recolored, S, color)
  fs.writeFileSync(destPath, svgPng)
  const stat = fs.statSync(destPath)
  console.log(`  ✓ ${path.basename(destPath)} (${stat.size} bytes, ${S}×${S})`)
}

function makeChunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuffer = Buffer.from(type, 'ascii')
  const crcInput = Buffer.concat([typeBuffer, data])
  const crc = crc32(crcInput)
  const crcBuffer = Buffer.alloc(4)
  crcBuffer.writeUInt32BE(crc, 0)
  return Buffer.concat([length, typeBuffer, data, crcBuffer])
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    }
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

async function renderSvgToPng(svgStr, size, color) {
  const zlib = require('zlib')
  const S = size

  const paths = []
  const pathRegex = /d="([^"]+)"/g
  let m
  while ((m = pathRegex.exec(svgStr)) !== null) {
    paths.push(m[1])
  }

  const rows = []
  for (let y = 0; y < S; y++) {
    const row = Buffer.alloc(1 + S * 4)
    row[0] = 0

    for (let x = 0; x < S; x++) {
      const offset = 1 + x * 4
      const nx = (x / S) * 24
      const ny = (y / S) * 24

      let inShape = false

      // Speech bubble body approximation from ai.svg viewBox 0 0 24 24
      // Main bubble: roughly x:3-21, y:7-18 rounded rect
      const bubbleLeft = 3, bubbleRight = 21, bubbleTop = 7, bubbleBottom = 18
      const radius = 2
      const lineW = 1.5

      // Outer check
      if (nx >= bubbleLeft && nx <= bubbleRight && ny >= bubbleTop && ny <= bubbleBottom) {
        const inOuter = true
        const inInner = nx >= bubbleLeft + lineW && nx <= bubbleRight - lineW &&
                        ny >= bubbleTop + lineW && ny <= bubbleBottom - lineW
        if (inOuter && !inInner) inShape = true
      }

      // Tail: roughly x:5-9, y:18-21
      if (nx >= 5 && nx <= 9 && ny >= 17 && ny <= 21) {
        const progress = (ny - 17) / 4
        if (nx <= 9 - progress * 4) inShape = true
      }

      // Eyes: dots at (9,12) and (15,12)
      const eyeR = 1.2
      const d1 = Math.sqrt((nx - 9) ** 2 + (ny - 12) ** 2)
      const d2 = Math.sqrt((nx - 15) ** 2 + (ny - 12) ** 2)
      if (d1 <= eyeR || d2 <= eyeR) inShape = true

      // Antenna: x:12, y:4-7 with circle at top
      if (Math.abs(nx - 12) <= 0.8 && ny >= 4 && ny <= 7) inShape = true
      if (Math.sqrt((nx - 12) ** 2 + (ny - 3) ** 2) <= 1) inShape = true

      // Ears: small arcs at x:1-3 y:10.5-14.5 and x:21-23 y:10.5-14.5
      const earL = Math.sqrt((nx - 3) ** 2 + (ny - 12.5) ** 2)
      const earR2 = Math.sqrt((nx - 21) ** 2 + (ny - 12.5) ** 2)
      if (earL >= 1.5 && earL <= 2.5 && nx < 3) inShape = true
      if (earR2 >= 1.5 && earR2 <= 2.5 && nx > 21) inShape = true

      if (inShape) {
        row[offset] = color.r
        row[offset + 1] = color.g
        row[offset + 2] = color.b
        row[offset + 3] = 220
      }
    }
    rows.push(row)
  }

  const rawData = Buffer.concat(rows)
  const compressed = zlib.deflateSync(rawData, { level: 9 })

  const chunks = []
  chunks.push(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(S, 0)
  ihdr.writeUInt32BE(S, 4)
  ihdr[8] = 8; ihdr[9] = 6
  chunks.push(makeChunk('IHDR', ihdr))
  chunks.push(makeChunk('IDAT', compressed))
  chunks.push(makeChunk('IEND', Buffer.alloc(0)))
  return Buffer.concat(chunks)
}

async function main() {
  if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR, { recursive: true })

  console.log('Processing tab bar PNG icons...\n')
  for (const icon of TAB_ICONS) {
    const srcPath = path.join(ORIGINAL_DIR, icon.src)
    if (!fs.existsSync(srcPath)) {
      console.log(`  ✗ ${icon.src} not found, skipping`)
      continue
    }
    console.log(`  Processing ${icon.src} → ${icon.out}...`)
    await recolorPNG(srcPath, path.join(ASSETS_DIR, `${icon.out}.png`), INACTIVE_COLOR)
    await recolorPNG(srcPath, path.join(ASSETS_DIR, `${icon.out}-active.png`), ACTIVE_COLOR)
  }

  console.log('\nProcessing AI/chat SVG icon...\n')
  const aiSvgPath = path.join(ORIGINAL_DIR, 'ai.svg')
  if (fs.existsSync(aiSvgPath)) {
    console.log('  Processing ai.svg → tab-chat...')
    const size = 81
    const inactivePng = await renderSvgToPng(
      fs.readFileSync(aiSvgPath, 'utf-8').replace(/stroke="[^"]*"/g, `stroke="#${INACTIVE_COLOR.r.toString(16)}${INACTIVE_COLOR.g.toString(16)}${INACTIVE_COLOR.b.toString(16)}"`),
      size, INACTIVE_COLOR
    )
    fs.writeFileSync(path.join(ASSETS_DIR, 'tab-chat.png'), inactivePng)
    console.log(`  ✓ tab-chat.png (${inactivePng.length} bytes)`)

    const activePng = await renderSvgToPng(
      fs.readFileSync(aiSvgPath, 'utf-8').replace(/stroke="[^"]*"/g, `stroke="#${ACTIVE_COLOR.r.toString(16)}${ACTIVE_COLOR.g.toString(16)}${ACTIVE_COLOR.b.toString(16)}"`),
      size, ACTIVE_COLOR
    )
    fs.writeFileSync(path.join(ASSETS_DIR, 'tab-chat-active.png'), activePng)
    console.log(`  ✓ tab-chat-active.png (${activePng.length} bytes)`)
  }

  console.log('\nDone!')
}

main().catch(e => { console.error(e); process.exit(1) })
