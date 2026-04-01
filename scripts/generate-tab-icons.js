const zlib = require('zlib')
const fs = require('fs')
const path = require('path')

const SIZE = 81
const PADDING = 14
const NORMAL_COLOR = [156, 163, 175]   // #9CA3AF
const ACTIVE_COLOR = [47, 79, 79]      // #2F4F4F

function dist(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2)
}

function roundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false
  if (x < rx + radius && y < ry + radius && dist(x, y, rx + radius, ry + radius) > radius) return false
  if (x > rx + rw - radius && y < ry + radius && dist(x, y, rx + rw - radius, ry + radius) > radius) return false
  if (x < rx + radius && y > ry + rh - radius && dist(x, y, rx + radius, ry + rh - radius) > radius) return false
  if (x > rx + rw - radius && y > ry + rh - radius && dist(x, y, rx + rw - radius, ry + rh - radius) > radius) return false
  return true
}

function homeShape(px, py) {
  const cx = SIZE / 2
  const p = PADDING + 2
  const lineW = 4.5

  const roofPeak = p
  const roofBase = SIZE * 0.47
  const bodyBottom = SIZE - p
  const bodyLeft = p + 6
  const bodyRight = SIZE - p - 6

  // Filled roof triangle
  if (py >= roofPeak && py <= roofBase) {
    const progress = (py - roofPeak) / (roofBase - roofPeak)
    const halfW = progress * (cx - bodyLeft + 4)
    if (px >= cx - halfW && px <= cx + halfW) return true
  }

  // Body rectangle (filled)
  if (py >= roofBase - 2 && py <= bodyBottom && px >= bodyLeft && px <= bodyRight) {
    // Cutout for door
    const doorW = 14
    const doorH = 20
    const doorL = cx - doorW / 2
    const doorR = cx + doorW / 2
    const doorT = bodyBottom - doorH

    if (px >= doorL + lineW / 2 && px <= doorR - lineW / 2 && py >= doorT + lineW / 2 && py <= bodyBottom) {
      return false
    }
    return true
  }

  return false
}

function chatShape(px, py) {
  const cx = SIZE / 2
  const cy = SIZE / 2 - 5
  const p = PADDING + 2
  const bw = (SIZE - 2 * p) / 2
  const bh = (SIZE - 2 * p) * 0.36
  const lineW = 4.2
  const radius = 14

  const left = cx - bw
  const right = cx + bw
  const top = cy - bh
  const bottom = cy + bh

  const inOuter = roundedRect(px, py, left, top, right - left, bottom - top, radius)
  const inInner = roundedRect(px, py, left + lineW, top + lineW, right - left - lineW * 2, bottom - top - lineW * 2, Math.max(radius - lineW, 2))

  if (inOuter && !inInner) return true

  // Tail triangle (bottom-left)
  const tailX = left + 12
  const tailY = bottom - lineW
  const tailH = 13
  if (py >= tailY && py <= tailY + tailH) {
    const progress = (py - tailY) / tailH
    const tw = 14 * (1 - progress)
    if (px >= tailX && px <= tailX + tw + lineW) return true
  }

  // Chat lines inside
  const lineY1 = cy - 4
  const lineY2 = cy + 6
  const lineLeft2 = left + lineW + 8
  const lineR1 = right - lineW - 10
  const lineR2 = cx + 4

  if (py >= lineY1 - 1.5 && py <= lineY1 + 1.5 && px >= lineLeft2 && px <= lineR1) return true
  if (py >= lineY2 - 1.5 && py <= lineY2 + 1.5 && px >= lineLeft2 && px <= lineR2) return true

  return false
}

function educationShape(px, py) {
  const cx = SIZE / 2
  const p = PADDING + 2
  const lineW = 4

  // Graduation cap / book icon
  const bookTop = p + 4
  const bookBottom = SIZE - p - 4
  const bookLeft = p + 2
  const bookRight = SIZE - p - 2

  // Spine
  if (px >= cx - lineW / 2 && px <= cx + lineW / 2 && py >= bookTop && py <= bookBottom) return true

  // Left page outline
  if (py >= bookTop && py <= bookBottom && px >= bookLeft && px < cx - lineW / 2) {
    if (py <= bookTop + lineW) return true
    if (py >= bookBottom - lineW) return true
    if (px <= bookLeft + lineW) return true
  }

  // Right page outline
  if (py >= bookTop && py <= bookBottom && px > cx + lineW / 2 && px <= bookRight) {
    if (py <= bookTop + lineW) return true
    if (py >= bookBottom - lineW) return true
    if (px >= bookRight - lineW) return true
  }

  // Left page text lines
  const lL = bookLeft + lineW + 6
  const lR = cx - lineW / 2 - 5
  for (let i = 0; i < 4; i++) {
    const ly = bookTop + lineW + 8 + i * 10
    const trimR = i === 3 ? 6 : 0
    if (py >= ly - 1.5 && py <= ly + 1.5 && px >= lL && px <= lR - trimR) return true
  }

  // Right page text lines
  const rL = cx + lineW / 2 + 5
  const rR = bookRight - lineW - 5
  for (let i = 0; i < 4; i++) {
    const ly = bookTop + lineW + 8 + i * 10
    const trimR = i === 3 ? 6 : 0
    if (py >= ly - 1.5 && py <= ly + 1.5 && px >= rL && px <= rR - trimR) return true
  }

  return false
}

function profileShape(px, py) {
  const cx = SIZE / 2
  const p = PADDING + 2

  // Head circle (filled)
  const headCy = p + 15
  const headR = 12
  if (dist(px, py, cx, headCy) <= headR) return true

  // Body (filled arc/shoulders)
  const bodyTop = headCy + headR + 5
  const bodyBottom = SIZE - p
  const bodyCy = bodyTop - 10
  const bodyRx = (SIZE - 2 * p) / 2
  const bodyRy = bodyBottom - bodyCy

  if (py >= bodyTop && py <= bodyBottom) {
    const normalY = (py - bodyCy) / bodyRy
    if (normalY >= 0 && normalY <= 1) {
      const halfW = bodyRx * Math.sqrt(1 - (1 - normalY) * (1 - normalY))
      if (px >= cx - halfW && px <= cx + halfW) return true
    }
  }

  return false
}

function createPNG(shapeFunc, color) {
  const [r, g, b] = color
  const rows = []

  for (let y = 0; y < SIZE; y++) {
    const row = Buffer.alloc(1 + SIZE * 4) // filter byte + RGBA pixels
    row[0] = 0 // No filter
    for (let x = 0; x < SIZE; x++) {
      const offset = 1 + x * 4
      const inShape = shapeFunc(x + 0.5, y + 0.5)

      // Anti-aliasing: sample 4 sub-pixels
      let coverage = 0
      const subPixels = [
        [x + 0.25, y + 0.25], [x + 0.75, y + 0.25],
        [x + 0.25, y + 0.75], [x + 0.75, y + 0.75],
      ]
      for (const [sx, sy] of subPixels) {
        if (shapeFunc(sx, sy)) coverage++
      }

      if (coverage > 0) {
        const alpha = Math.round((coverage / 4) * 255)
        row[offset] = r
        row[offset + 1] = g
        row[offset + 2] = b
        row[offset + 3] = alpha
      } else {
        row[offset] = 0
        row[offset + 1] = 0
        row[offset + 2] = 0
        row[offset + 3] = 0
      }
    }
    rows.push(row)
  }

  const rawData = Buffer.concat(rows)
  const compressed = zlib.deflateSync(rawData, { level: 9 })

  const chunks = []

  // PNG Signature
  chunks.push(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))

  // IHDR
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(SIZE, 0)   // width
  ihdr.writeUInt32BE(SIZE, 4)   // height
  ihdr[8] = 8                    // bit depth
  ihdr[9] = 6                    // color type: RGBA
  ihdr[10] = 0                   // compression
  ihdr[11] = 0                   // filter
  ihdr[12] = 0                   // interlace
  chunks.push(makeChunk('IHDR', ihdr))

  // IDAT
  chunks.push(makeChunk('IDAT', compressed))

  // IEND
  chunks.push(makeChunk('IEND', Buffer.alloc(0)))

  return Buffer.concat(chunks)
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

// CRC32 for PNG chunks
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

// ===== Logo shape (176x88) =====
const LOGO_W = 176
const LOGO_H = 88

function createLogoPNG() {
  const W = LOGO_W
  const H = LOGO_H
  const cx = W / 2
  const cy = H / 2
  const rows = []

  for (let y = 0; y < H; y++) {
    const row = Buffer.alloc(1 + W * 4)
    row[0] = 0
    for (let x = 0; x < W; x++) {
      const offset = 1 + x * 4
      let alpha = 0

      // Medical cross + shield shape
      const shieldCx = 28
      const shieldCy = cy
      const shieldR = 26

      // Shield circle
      const d = dist(x, y, shieldCx, shieldCy)
      if (d <= shieldR && d >= shieldR - 3) alpha = 220

      // Cross inside shield
      const crossW = 5
      const crossArm = 10
      if (d < shieldR - 4) {
        const dx = Math.abs(x - shieldCx)
        const dy = Math.abs(y - shieldCy)
        if ((dx <= crossW / 2 && dy <= crossArm) || (dy <= crossW / 2 && dx <= crossArm)) {
          alpha = 220
        }
      }

      // Text area: "子安" characters approximation
      // Using simple geometric block-style characters
      const textLeft = 62
      const textTop = cy - 18
      const charW = 36
      const charGap = 8
      const strokeW = 4

      // Character "子" (zi) - simplified geometric
      const c1x = textLeft
      const c1y = textTop
      // Top horizontal stroke
      if (y >= c1y && y <= c1y + strokeW && x >= c1x + 4 && x <= c1x + charW - 4) alpha = 210
      // Vertical center stroke
      if (x >= c1x + charW / 2 - strokeW / 2 && x <= c1x + charW / 2 + strokeW / 2 && y >= c1y + strokeW && y <= c1y + 36) alpha = 210
      // Middle horizontal
      if (y >= c1y + 14 && y <= c1y + 14 + strokeW && x >= c1x + 2 && x <= c1x + charW - 2) alpha = 210
      // Bottom hook
      if (y >= c1y + 30 && y <= c1y + 36 && x >= c1x + 4 && x <= c1x + charW / 2 - strokeW / 2) alpha = 210

      // Character "安" (an) - simplified geometric
      const c2x = textLeft + charW + charGap
      const c2y = textTop
      // Top dot / roof point
      if (x >= c2x + charW / 2 - strokeW / 2 && x <= c2x + charW / 2 + strokeW / 2 && y >= c2y && y <= c2y + strokeW + 2) alpha = 210
      // Roof (宀) horizontal
      if (y >= c2y + 8 && y <= c2y + 8 + strokeW && x >= c2x && x <= c2x + charW) alpha = 210
      // Roof left vertical
      if (x >= c2x && x <= c2x + strokeW && y >= c2y + 8 && y <= c2y + 16) alpha = 210
      // Roof right vertical
      if (x >= c2x + charW - strokeW && x <= c2x + charW && y >= c2y + 8 && y <= c2y + 16) alpha = 210
      // 女 part - left slash
      const femY = c2y + 16
      if (y >= femY && y <= femY + 18) {
        const progress = (y - femY) / 18
        const slashX = c2x + charW / 2 - progress * 14
        if (x >= slashX - strokeW / 2 && x <= slashX + strokeW / 2) alpha = 210
        const rSlashX = c2x + charW / 2 + progress * 14
        if (x >= rSlashX - strokeW / 2 && x <= rSlashX + strokeW / 2) alpha = 210
      }
      // Bottom horizontal
      if (y >= c2y + 32 && y <= c2y + 32 + strokeW && x >= c2x + 2 && x <= c2x + charW - 2) alpha = 210

      if (alpha > 0) {
        row[offset] = 47     // R
        row[offset + 1] = 79 // G
        row[offset + 2] = 79 // B
        row[offset + 3] = alpha
      }
    }
    rows.push(row)
  }

  const rawData = Buffer.concat(rows)
  const compressed = zlib.deflateSync(rawData, { level: 9 })
  const chunks = []
  chunks.push(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0)
  ihdr.writeUInt32BE(H, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  chunks.push(makeChunk('IHDR', ihdr))
  chunks.push(makeChunk('IDAT', compressed))
  chunks.push(makeChunk('IEND', Buffer.alloc(0)))
  return Buffer.concat(chunks)
}

const assetsDir = path.join(__dirname, '..', 'src', 'assets')
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true })

const icons = [
  { name: 'tab-home', shape: homeShape },
  { name: 'tab-chat', shape: chatShape },
  { name: 'tab-appointment', shape: educationShape },
  { name: 'tab-profile', shape: profileShape },
]

for (const icon of icons) {
  const normalPng = createPNG(icon.shape, NORMAL_COLOR)
  const activePng = createPNG(icon.shape, ACTIVE_COLOR)

  const normalPath = path.join(assetsDir, `${icon.name}.png`)
  const activePath = path.join(assetsDir, `${icon.name}-active.png`)

  fs.writeFileSync(normalPath, normalPng)
  fs.writeFileSync(activePath, activePng)

  console.log(`✓ ${icon.name}.png (${normalPng.length} bytes)`)
  console.log(`✓ ${icon.name}-active.png (${activePng.length} bytes)`)
}

// Generate logo
const logoPng = createLogoPNG()
fs.writeFileSync(path.join(assetsDir, 'logo.png'), logoPng)
console.log(`✓ logo.png (${logoPng.length} bytes)`)

console.log('\nAll icons generated successfully!')
