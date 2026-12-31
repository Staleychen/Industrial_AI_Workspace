// 数字孪生厂区 3D 场景建模：基于 SVG 等距/透视投影的轻量 3D 图元（无外部 3D 依赖）
// 每个建筑按照真实工业形态建模：坡屋顶/锯齿厂房/高炉/回转窑/煤气柜/冷却塔/储罐/变电架构/现代办公楼等

export type V3 = [number, number, number]
export type Face = {
  pts: V3[]
  color: string
  opacity?: number
  stroke?: string
  strokeWidth?: number
  bias?: number
  layer?: 'building' | 'detail'
}

export type Camera = { yaw: number; pitch: number }
export const DEFAULT_CAMERA: Camera = { yaw: 42, pitch: 36 }
export const CAMERA_PITCH_MIN = 16
export const CAMERA_PITCH_MAX = 80

const SCALE = 8.25
const CX = 560
const CY = 382
const DEG = Math.PI / 180

export function clampCamera(cam: Camera): Camera {
  let yaw = ((cam.yaw % 360) + 360) % 360
  const pitch = Math.max(CAMERA_PITCH_MIN, Math.min(CAMERA_PITCH_MAX, cam.pitch))
  return { yaw, pitch }
}

export function project3(p: V3, cam: Camera) {
  const yaw = cam.yaw * DEG
  const pitch = cam.pitch * DEG
  const dx = p[0] - 50
  const dy = p[1] - 32
  const rx = dx * Math.cos(yaw) - dy * Math.sin(yaw)
  const ry = dx * Math.sin(yaw) + dy * Math.cos(yaw)
  const x = CX + rx * SCALE
  const y = CY + ry * SCALE * Math.sin(pitch) - p[2] * SCALE * Math.cos(pitch) * 1.12
  const depth = ry * Math.cos(pitch) + p[2] * Math.sin(pitch) * 0.85
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, depth }
}

function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const LIGHT = norm([-0.48, -0.58, 0.66])

function clamp255(n: number) {
  return Math.max(0, Math.min(255, Math.round(n)))
}
function hexToRgb(hex: string): [number, number, number] {
  const h = String(hex || '#8899aa').replace('#', '')
  const s = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6)
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}
function rgbToHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map((x) => clamp255(x).toString(16).padStart(2, '0')).join('')
}
function tint(hex: string, factor: number) {
  const [r, g, b] = hexToRgb(hex)
  if (factor >= 1) {
    const t = Math.min(0.55, (factor - 1) * 0.9)
    return rgbToHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t)
  }
  return rgbToHex(r * factor, g * factor, b * factor)
}

function push(faces: Face[], pts: V3[], baseColor: string, normal?: V3, opts: Partial<Face> & { light?: boolean } = {}) {
  if (pts.length < 3) return
  let n = normal
  if (!n) {
    const a: V3 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]]
    const b: V3 = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]]
    n = norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])
  } else {
    n = norm(n)
  }
  const d = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
  const factor = opts.light ? 1 : 0.68 + 0.44 * d
  faces.push({
    pts,
    color: opts.light ? baseColor : tint(baseColor, factor),
    opacity: opts.opacity,
    stroke: opts.stroke ?? 'rgba(8,24,42,0.32)',
    strokeWidth: opts.strokeWidth ?? 0.55,
    bias: opts.bias,
    layer: opts.layer
  })
}

function box(
  faces: Face[],
  x: number,
  y: number,
  w: number,
  d: number,
  z0: number,
  h: number,
  color: string,
  opts: { topColor?: string; strokeWidth?: number } = {}
) {
  const z1 = z0 + h
  const x1 = x + w
  const y1 = y + d
  push(faces, [[x, y1, z0], [x1, y1, z0], [x1, y1, z1], [x, y1, z1]], color, [0, 1, 0], { strokeWidth: opts.strokeWidth })
  push(faces, [[x1, y, z0], [x1, y1, z0], [x1, y1, z1], [x1, y, z1]], color, [1, 0, 0], { strokeWidth: opts.strokeWidth })
  push(faces, [[x, y, z0], [x, y, z1], [x1, y, z1], [x1, y, z0]], color, [0, -1, 0], { strokeWidth: opts.strokeWidth })
  push(faces, [[x, y1, z0], [x, y1, z1], [x, y, z1], [x, y, z0]], color, [-1, 0, 0], { strokeWidth: opts.strokeWidth })
  push(faces, [[x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1]], opts.topColor || tint(color, 1.08), [0, 0, 1], { strokeWidth: opts.strokeWidth })
}

function addWindows(
  faces: Face[],
  x: number,
  y: number,
  w: number,
  d: number,
  z0: number,
  h: number,
  opts: { rows?: number; maxCols?: number; color?: string; glow?: string; glass?: boolean; sides?: ('n' | 's' | 'e' | 'w')[]; bias?: number } = {}
) {
  const off = 0.055
  const rows = opts.rows ?? Math.max(1, Math.min(3, Math.floor(h / 1.35)))
  const colors = [opts.color || '#ffe3a0', opts.glow || '#ffd27a', '#9ed6ff']
  const sides = opts.sides || ['n', 's', 'e', 'w']
  const rowH = Math.max(0.2, (h - (opts.glass ? 0.12 : 0.3)) / rows)
  const winH = Math.max(0.08, Math.min(opts.glass ? 0.7 : 0.55, rowH * (opts.glass ? 0.82 : 0.44)))
  const baseOff = opts.glass ? 0.06 : 0.55
  const addSide = (len: number, fn: (a: number, b: number, z: number, ww: number, hh: number, i: number, j: number) => void) => {
    const cols = Math.max(0, Math.min(opts.maxCols ?? 5, Math.floor(len / 2.1)))
    if (!cols) return
    const cell = len / cols
    const ww = cell * (opts.glass ? 0.7 : 0.48)
    for (let r = 0; r < rows; r++) {
      const z = z0 + baseOff + r * rowH
      for (let c = 0; c < cols; c++) {
        const a = c * cell + (cell - ww) / 2
        fn(a, len, z, ww, winH, c, r)
      }
    }
  }
  for (const s of sides) {
    if (s === 's' || s === 'n') {
      const len = w
      const yy = s === 's' ? y + d + off : y - off
      const nrm: V3 = s === 's' ? [0, 1, 0] : [0, -1, 0]
      addSide(len, (a, _len, z, ww, wh, c, r) => {
        const xa = x + a
        const xb = xa + ww
        const pts: V3[] = s === 's' ? [[xa, yy, z], [xb, yy, z], [xb, yy, z + wh], [xa, yy, z + wh]] : [[xb, yy, z], [xa, yy, z], [xa, yy, z + wh], [xb, yy, z + wh]]
        const shade = (c + r) % 4 === 0 ? colors[0] : (c + r) % 3 === 0 ? '#c7e6ff' : colors[2]
        push(faces, pts, opts.glass ? '#8fc6f5' : shade, nrm, { light: true, opacity: opts.glass ? 0.82 : 0.9, stroke: 'rgba(16,40,66,0.5)', strokeWidth: 0.35, bias: 0.11 })
      })
    } else {
      const len = d
      const xx = s === 'e' ? x + w + off : x - off
      const nrm: V3 = s === 'e' ? [1, 0, 0] : [-1, 0, 0]
      addSide(len, (a, _len, z, ww, wh, c, r) => {
        const ya = y + a
        const yb = ya + ww
        const pts: V3[] = s === 'e' ? [[xx, yb, z], [xx, ya, z], [xx, ya, z + wh], [xx, yb, z + wh]] : [[xx, ya, z], [xx, yb, z], [xx, yb, z + wh], [xx, ya, z + wh]]
        const shade = (c + r) % 4 === 0 ? colors[0] : (c + r) % 3 === 0 ? '#c7e6ff' : colors[2]
        push(faces, pts, opts.glass ? '#8fc6f5' : shade, nrm, { light: true, opacity: opts.glass ? 0.82 : 0.9, stroke: 'rgba(16,40,66,0.5)', strokeWidth: 0.35, bias: 0.11 })
      })
    }
  }
}

function door(faces: Face[], x: number, y: number, z0: number, w: number, h: number, facing: 's' | 'n' | 'e' | 'w', color = '#22384f') {
  const off = 0.06
  if (facing === 's') push(faces, [[x, y + off, z0], [x + w, y + off, z0], [x + w, y + off, z0 + h], [x, y + off, z0 + h]], color, [0, 1, 0], { light: true, opacity: 0.92, stroke: 'rgba(210,230,255,.35)', strokeWidth: 0.5, bias: 0.12 })
  if (facing === 'n') push(faces, [[x + w, y - off, z0], [x, y - off, z0], [x, y - off, z0 + h], [x + w, y - off, z0 + h]], color, [0, -1, 0], { light: true, opacity: 0.92, stroke: 'rgba(210,230,255,.35)', strokeWidth: 0.5, bias: 0.12 })
  if (facing === 'e') push(faces, [[x + off, y + w, z0], [x + off, y, z0], [x + off, y, z0 + h], [x + off, y + w, z0 + h]], color, [1, 0, 0], { light: true, opacity: 0.92, stroke: 'rgba(210,230,255,.35)', strokeWidth: 0.5, bias: 0.12 })
  if (facing === 'w') push(faces, [[x - off, y, z0], [x - off, y + w, z0], [x - off, y + w, z0 + h], [x - off, y, z0 + h]], color, [-1, 0, 0], { light: true, opacity: 0.92, stroke: 'rgba(210,230,255,.35)', strokeWidth: 0.5, bias: 0.12 })
}

function gableRoof(
  faces: Face[],
  x: number,
  y: number,
  w: number,
  d: number,
  zEave: number,
  ridgeH: number,
  color: string,
  along: 'x' | 'y' = 'x',
  opts: { overhang?: number; gableColor?: string; ribColor?: string } = {}
) {
  const ov = opts.overhang ?? 0.35
  const zr = zEave + ridgeH
  const gColor = opts.gableColor || tint(color, 0.86)
  if (along === 'x') {
    const ridgeY = y + d / 2
    const y0 = y - ov
    const y1 = y + d + ov
    const x0 = x - ov
    const x1 = x + w + ov
    push(faces, [[x0, y1, zEave], [x1, y1, zEave], [x1, ridgeY, zr], [x0, ridgeY, zr]], color, [0, ridgeH, d / 2], { strokeWidth: 0.75 })
    push(faces, [[x0, ridgeY, zr], [x1, ridgeY, zr], [x1, y0, zEave], [x0, y0, zEave]], color, [0, -ridgeH, d / 2], { strokeWidth: 0.75 })
    push(faces, [[x, y, zEave - 0.02], [x, y + d, zEave - 0.02], [x, ridgeY, zr - 0.02]], gColor, [-1, 0, 0], { strokeWidth: 0.55 })
    push(faces, [[x + w, y + d, zEave - 0.02], [x + w, y, zEave - 0.02], [x + w, ridgeY, zr - 0.02]], gColor, [1, 0, 0], { strokeWidth: 0.55 })
    // 屋脊与顺坡檩条
    push(faces, [[x0, ridgeY - 0.1, zr + 0.05], [x1, ridgeY - 0.1, zr + 0.05], [x1, ridgeY + 0.1, zr + 0.05], [x0, ridgeY + 0.1, zr + 0.05]], tint(color, 1.24), [0, 0, 1], { bias: 0.06, strokeWidth: 0.4 })
    if (opts.ribColor) {
      const ribs = Math.max(3, Math.floor(w / 1.8))
      for (let i = 1; i < ribs; i++) {
        const rx = x0 + ((x1 - x0) * i) / ribs
        push(
          faces,
          [[rx - 0.07, y1 - 0.02, zEave + 0.02], [rx + 0.07, y1 - 0.02, zEave + 0.02], [rx + 0.07, ridgeY, zr + 0.02], [rx - 0.07, ridgeY, zr + 0.02]],
          opts.ribColor,
          [0, ridgeH, d / 2],
          { light: true, opacity: 0.42, stroke: 'rgba(0,0,0,0)', strokeWidth: 0, bias: 0.08 }
        )
      }
    }
  } else {
    const ridgeX = x + w / 2
    const x0 = x - ov
    const x1 = x + w + ov
    const y0 = y - ov
    const y1 = y + d + ov
    // 东/西坡屋面
    push(faces, [[x1, y0, zEave], [x1, y1, zEave], [ridgeX, y1, zr], [ridgeX, y0, zr]], color, [ridgeH, 0, w / 2], { strokeWidth: 0.75 })
    push(faces, [[x0, y1, zEave], [x0, y0, zEave], [ridgeX, y0, zr], [ridgeX, y1, zr]], color, [-ridgeH, 0, w / 2], { strokeWidth: 0.75 })
    push(faces, [[x1 - 0.02, y1, zEave - 0.02], [x0 + 0.02, y1, zEave - 0.02], [ridgeX, y1, zr - 0.02]], gColor, [0, 1, 0], { strokeWidth: 0.55 })
    push(faces, [[x0 + 0.02, y0, zEave - 0.02], [x1 - 0.02, y0, zEave - 0.02], [ridgeX, y0, zr - 0.02]], gColor, [0, -1, 0], { strokeWidth: 0.55 })
    push(faces, [[ridgeX - 0.1, y0, zr + 0.05], [ridgeX + 0.1, y0, zr + 0.05], [ridgeX + 0.1, y1, zr + 0.05], [ridgeX - 0.1, y1, zr + 0.05]], tint(color, 1.24), [0, 0, 1], { bias: 0.06, strokeWidth: 0.4 })
  }
}

function sawtoothRoof(faces: Face[], x: number, y: number, w: number, d: number, z0: number, toothH: number, count: number, color: string, glassColor = '#9fd7ff') {
  const tw = w / count
  for (let i = 0; i < count; i++) {
    const x0 = x + i * tw
    const x1 = x0 + tw
    push(faces, [[x0, y, z0 + toothH], [x1, y, z0], [x1, y + d, z0], [x0, y + d, z0 + toothH]], color, [toothH, 0, tw], { strokeWidth: 0.7 })
    push(faces, [[x0, y, z0], [x0, y + d, z0], [x0, y + d, z0 + toothH], [x0, y, z0 + toothH]], glassColor, [-1, 0, 0], { light: true, opacity: 0.82, stroke: 'rgba(16,40,66,0.45)', strokeWidth: 0.4, bias: 0.08 })
    push(faces, [[x0, y, z0], [x1, y, z0], [x0, y, z0 + toothH]], tint(color, 0.86), [0, -1, 0], { strokeWidth: 0.45 })
    push(faces, [[x1, y + d, z0], [x0, y + d, z0], [x0, y + d, z0 + toothH]], tint(color, 0.86), [0, 1, 0], { strokeWidth: 0.45 })
  }
}

function pyramidRoof(faces: Face[], cx: number, cy: number, w: number, d: number, z0: number, h: number, color: string) {
  const x0 = cx - w / 2
  const x1 = cx + w / 2
  const y0 = cy - d / 2
  const y1 = cy + d / 2
  const apex: V3 = [cx, cy, z0 + h]
  push(faces, [[x0, y1, z0], [x1, y1, z0], apex], color, [0, h, d / 2], { strokeWidth: 0.65 })
  push(faces, [[x1, y0, z0], [x0, y0, z0], apex], color, [0, -h, d / 2], { strokeWidth: 0.65 })
  push(faces, [[x1, y1, z0], [x1, y0, z0], apex], color, [h, 0, w / 2], { strokeWidth: 0.65 })
  push(faces, [[x0, y0, z0], [x0, y1, z0], apex], color, [-h, 0, w / 2], { strokeWidth: 0.65 })
}

function cylinder(
  faces: Face[],
  cx: number,
  cy: number,
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  segments: number,
  color: string,
  opts: { cap?: boolean; capColor?: string; bandEvery?: number; bandColor?: string; bias?: number } = {}
) {
  const ring = (r: number, z: number): V3[] => Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]
  })
  const lo = ring(r0, z0)
  const hi = ring(r1, z1)
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments
    const mid = ((i + 0.5) / segments) * Math.PI * 2
    const n: V3 = [Math.cos(mid), Math.sin(mid), (r0 - r1) * 0.2]
    const isBand = opts.bandEvery && i % opts.bandEvery === 0
    push(faces, [lo[i], lo[j], hi[j], hi[i]], isBand ? opts.bandColor || tint(color, 0.72) : color, n, { strokeWidth: 0.45, bias: opts.bias })
  }
  if (opts.cap !== false) {
    const capPts = [...hi].reverse()
    push(faces, capPts, opts.capColor || tint(color, 1.12), [0, 0, 1], { strokeWidth: 0.55, bias: opts.bias })
  }
}

function dome(faces: Face[], cx: number, cy: number, z0: number, r: number, height: number, segments: number, color: string, rings = 3) {
  const ringsPts: V3[][] = []
  for (let j = 0; j <= rings; j++) {
    const phi = (j / rings) * (Math.PI / 2)
    const rr = Math.max(0.02, r * Math.cos(phi))
    const zz = z0 + height * Math.sin(phi)
    ringsPts.push(Array.from({ length: segments }, (_, i) => {
      const a = (i / segments) * Math.PI * 2
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, zz]
    }))
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segments; i++) {
      const k = (i + 1) % segments
      const mid = ((i + 0.5) / segments) * Math.PI * 2
      const n: V3 = [Math.cos(mid) * 0.8, Math.sin(mid) * 0.8, 0.4 + j * 0.15]
      push(faces, [ringsPts[j][i], ringsPts[j][k], ringsPts[j + 1][k], ringsPts[j + 1][i]], color, n, { strokeWidth: 0.35 })
    }
  }
  push(faces, ringsPts[rings], tint(color, 1.16), [0, 0, 1], { strokeWidth: 0.4 })
}

function cylinderBetween(faces: Face[], a: V3, b: V3, r0: number, r1: number, segments: number, color: string, opts: { cap?: boolean; capColor?: string } = {}) {
  const axis: V3 = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
  const ref: V3 = Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]
  const u = norm([axis[1] * ref[2] - axis[2] * ref[1], axis[2] * ref[0] - axis[0] * ref[2], axis[0] * ref[1] - axis[1] * ref[0]])
  const v = norm([axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]])
  const ring = (c: V3, r: number): V3[] => Array.from({ length: segments }, (_, i) => {
    const ang = (i / segments) * Math.PI * 2
    const cs = Math.cos(ang) * r
    const sn = Math.sin(ang) * r
    return [c[0] + u[0] * cs + v[0] * sn, c[1] + u[1] * cs + v[1] * sn, c[2] + u[2] * cs + v[2] * sn]
  })
  const ra = ring(a, r0)
  const rb = ring(b, r1)
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments
    const ang = ((i + 0.5) / segments) * Math.PI * 2
    const cs = Math.cos(ang)
    const sn = Math.sin(ang)
    const n: V3 = [u[0] * cs + v[0] * sn, u[1] * cs + v[1] * sn, u[2] * cs + v[2] * sn]
    push(faces, [ra[i], ra[j], rb[j], rb[i]], color, n, { strokeWidth: 0.4 })
  }
  if (opts.cap !== false) {
    push(faces, [...rb], opts.capColor || tint(color, 1.12), axis, { strokeWidth: 0.45 })
    push(faces, [...ra].reverse(), opts.capColor || tint(color, 0.8), [-axis[0], -axis[1], -axis[2]], { strokeWidth: 0.45 })
  }
}

function tree(faces: Face[], x: number, y: number, s = 1) {
  cylinder(faces, x, y, 0, 0.9 * s, 0.12 * s, 0.09 * s, 5, '#6e5540', { cap: false })
  cylinder(faces, x, y, 0.8 * s, 1.8 * s, 0.58 * s, 0.42 * s, 7, '#2f8f68', { cap: false })
  cylinder(faces, x, y, 1.8 * s, 2.75 * s, 0.42 * s, 0.06 * s, 7, '#3aa87c', { cap: false })
}

function truck(faces: Face[], x: number, y: number, color = '#4f8ad6', along: 'x' | 'y' = 'x') {
  const L = 2.3
  const W = 1.05
  const w = along === 'x' ? L : W
  const d = along === 'x' ? W : L
  box(faces, x, y, w, d, 0.38, 0.85, color)
  if (along === 'x') {
    box(faces, x + w - 0.01, y + 0.05, 0.65, d - 0.1, 0.38, 0.66, '#e8eef5')
    box(faces, x + w - 0.25, y + 0.12, 0.35, d - 0.24, 1.05, 0.34, '#a9d4f5')
  } else {
    box(faces, x + 0.05, y + d - 0.01, w - 0.1, 0.65, 0.38, 0.66, '#e8eef5')
    box(faces, x + 0.12, y + d - 0.25, w - 0.24, 0.35, 1.05, 0.34, '#a9d4f5')
  }
  // 车轮（简化深色短圆柱）
  cylinderBetween(faces, [x + 0.35, y - 0.04, 0.34], [x + 0.35, y + 0.04, 0.34], 0.3, 0.3, 6, '#1c2634')
  cylinderBetween(faces, [x + w - 0.4, y - 0.04, 0.34], [x + w - 0.4, y + 0.04, 0.34], 0.3, 0.3, 6, '#1c2634')
}

function hazardStripes(faces: Face[], x: number, y: number, w: number, z0: number, z1: number, stripes = 4) {
  const sw = w / (stripes * 2)
  for (let i = 0; i < stripes * 2; i++) {
    if (i % 2) continue
    push(faces, [[x + i * sw, y + 0.06, z0], [x + (i + 1) * sw, y + 0.06, z0], [x + (i + 1) * sw, y + 0.06, z1], [x + i * sw, y + 0.06, z1]], '#f2c14e', [0, 1, 0], { light: true, opacity: 0.95, stroke: 'rgba(30,40,50,.35)', strokeWidth: 0.3, bias: 0.13 })
  }
}

function buildBlastFurnace(faces: Face[]) {
  // 三号高炉：基础-炉缸-炉腹-炉身-炉顶+上升管/下降管/重力除尘/斜桥上料/出铁场平台
  const cx = 59.6
  const cy = 18.8
  cylinder(faces, cx, cy, 0, 0.8, 2.55, 2.55, 18, '#6c7888', { capColor: '#8e9bab' })
  cylinder(faces, cx, cy, 0.8, 2.5, 2.15, 2.15, 18, '#8f4d3c', { bandEvery: 3, bandColor: '#693427', cap: false })
  cylinder(faces, cx, cy, 2.5, 5.0, 2.15, 2.55, 18, '#a85b3c', { cap: false })
  cylinder(faces, cx, cy, 5.0, 7.9, 2.55, 1.65, 18, '#b96a45', { bandEvery: 2, bandColor: '#8e4c33', cap: false })
  cylinder(faces, cx, cy, 7.9, 9.0, 1.65, 1.05, 18, '#8a8f98', { capColor: '#b6bdc7' })
  // 炉顶煤气管与下降管
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    cylinderBetween(faces, [cx + Math.cos(a) * 0.95, cy + Math.sin(a) * 0.95, 8.9], [cx + Math.cos(a) * 0.95, cy + Math.sin(a) * 0.95, 10.1], 0.18, 0.18, 6, '#8b96a4')
  }
  cylinderBetween(faces, [cx, cy, 10.1], [cx, cy, 10.35], 0.95, 0.95, 12, '#77818e')
  cylinderBetween(faces, [cx - 0.3, cy, 10.2], [cx - 3.6, cy + 2.2, 4.8], 0.33, 0.33, 7, '#8b96a4')
  cylinder(faces, cx - 4.3, cy + 2.6, 0, 4.6, 0.85, 0.95, 10, '#95a1af', { capColor: '#b6c1cc' })
  cylinderBetween(faces, [cx - 4.3, cy + 2.6, 4.6], [cx - 5.0, cy + 3.0, 8.6], 0.34, 0.24, 8, '#8a8f98')
  // 出铁场平台与炉前厂房
  box(faces, 55.3, 20.6, 7.2, 2.4, 0, 1.7, '#6d7f92')
  box(faces, 55.3, 20.6, 7.2, 2.4, 1.7, 0.18, '#9aa9ba')
  // 斜桥上料
  cylinderBetween(faces, [65.2, 15.0, 0.5], [cx + 0.8, cy - 0.8, 9.4], 0.42, 0.42, 6, '#9ba7b4')
  box(faces, 64.2, 14.4, 1.4, 1.5, 0, 0.6, '#6c7888')
  cylinder(faces, 64.9, 15.1, 0, 10.0, 0.13, 0.08, 5, '#aab5c2', { cap: false })
  // 热风围管（环炉体一圈）
  const ringR = 2.72
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2
    const a1 = ((i + 1) / 16) * Math.PI * 2
    cylinderBetween(faces, [cx + Math.cos(a0) * ringR, cy + Math.sin(a0) * ringR, 4.6], [cx + Math.cos(a1) * ringR, cy + Math.sin(a1) * ringR, 4.6], 0.22, 0.22, 5, '#c7963e', { cap: false })
  }
  // 炉体轮廓灯带（暖色）
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    push(faces, [[cx + Math.cos(a - 0.06) * 2.35, cy + Math.sin(a - 0.06) * 2.35, 3.2], [cx + Math.cos(a + 0.06) * 2.35, cy + Math.sin(a + 0.06) * 2.35, 3.2], [cx + Math.cos(a + 0.06) * 2.35, cy + Math.sin(a + 0.06) * 2.35, 3.45], [cx + Math.cos(a - 0.06) * 2.35, cy + Math.sin(a - 0.06) * 2.35, 3.45]], '#ffcf7a', [Math.cos(a), Math.sin(a), 0], { light: true, opacity: 0.9, bias: 0.14 })
  }
}

function buildBuildingModels(layout: any): Face[] {
  const faces: Face[] = []
  for (const b of layout.buildings || []) {
    const { x, y, w, d, h } = b
    switch (b.id) {
      case 'bd-raw-yard': {
        box(faces, x, y, w, d, 0, 0.25, '#8d9aa8')
        // 原料堆（锥形）
        cylinder(faces, x + 3.4, y + d / 2, 0.25, 1.7, 2.1, 0.2, 10, '#8f7a58')
        cylinder(faces, x + 7.4, y + d / 2 + 0.9, 0.25, 1.35, 1.6, 0.15, 9, '#9b8662')
        cylinder(faces, x + 10.2, y + d / 2 - 0.7, 0.25, 1.15, 1.25, 0.12, 9, '#857052')
        // 立柱与半高墙
        for (let i = 0; i <= 5; i++) {
          const cx = x + 0.4 + (i * (w - 0.8)) / 5
          box(faces, cx - 0.12, y + 0.3, 0.24, 0.24, 0.25, h - 0.25, '#7b8796')
          box(faces, cx - 0.12, y + d - 0.54, 0.24, 0.24, 0.25, h - 0.25, '#7b8796')
        }
        box(faces, x + 0.2, y + d - 0.36, w - 0.4, 0.22, 0.25, 1.15, '#6f8aa4')
        box(faces, x + 0.2, y + 0.2, w - 0.4, 0.22, 0.25, 1.15, '#6a7f96')
        gableRoof(faces, x, y, w, d, 0.25 + h - 0.3, 1.45, '#6f9bc4', 'x', { overhang: 0.45, ribColor: '#a7c9e8' })
        // 连接配料室的封闭皮带通廊
        cylinderBetween(faces, [x + w - 0.5, y + 3.2, 2.5], [19.2, y + 2.4, 4.2], 0.5, 0.5, 6, '#9db7d0')
        break
      }
      case 'bd-blend': {
        box(faces, x, y, w, d, 0, h, '#6b8fb8', { topColor: '#8fb2d4' })
        box(faces, x - 0.25, y - 0.25, w + 0.5, d + 0.5, h, 0.28, '#4c6076')
        addWindows(faces, x, y, w, d, 0.2, h - 0.2, { rows: 2, maxCols: 3 })
        door(faces, x + 1.2, y + d, 0, 1.3, 1.7, 's')
        // 屋顶除尘/通风小设备
        box(faces, x + 2.5, y + 1.8, 2.4, 2.2, h + 0.28, 0.6, '#94a3b3')
        cylinder(faces, x + 5.8, y + 2.0, h + 0.28, h + 1.5, 0.32, 0.22, 8, '#8e99a5')
        break
      }
      case 'bd-pulverize': {
        box(faces, x, y, w, d, 0, h, '#35699a')
        addWindows(faces, x, y, w, d, 0, h, { rows: 2, maxCols: 5 })
        gableRoof(faces, x, y, w, d, h, 1.7, '#4a7fb2', 'x', { ribColor: '#90bade' })
        door(faces, x + 2.0, y + d, 0, 2.4, 2.4, 's', '#20344a')
        door(faces, x + 9.4, y + d, 0, 2.2, 2.3, 's', '#20344a')
        // 侧边布袋除尘器 + 烟囱 + 风管
        box(faces, x + w - 3.8, y + d - 0.2, 2.9, 2.6, 0, 4.8, '#8d9dab')
        box(faces, x + w - 3.8, y + d - 0.2, 2.9, 2.6, 4.8, 0.25, '#aebbc7')
        cylinder(faces, x + w - 0.7, y + d + 1.2, 0, 7.4, 0.36, 0.24, 9, '#98a4b1')
        cylinderBetween(faces, [x + w - 2.3, y + d - 0.1, 4.4], [x + w - 0.7, y + d + 1.2, 5.8], 0.28, 0.28, 6, '#a6b3c0')
        // 磨机顶部出口管
        cylinderBetween(faces, [x + 4, y + 3.2, h + 1.4], [x + 4, y + 3.2, h + 3.4], 0.42, 0.34, 8, '#8fa0b0')
        break
      }
      case 'bd-sinter': {
        box(faces, x, y, w, d, 0, h, '#a87842')
        addWindows(faces, x, y, w, d, 0, h, { rows: 2, maxCols: 6, color: '#ffd892' })
        gableRoof(faces, x, y, w, d, h, 2.0, '#c2914e', 'x', { ribColor: '#e0b478' })
        door(faces, x + 3, y + d, 0, 2.8, 2.8, 's', '#25352f')
        door(faces, x + 9, y + d, 0, 2.4, 2.6, 's', '#25352f')
        // 烧结机主抽风烟囱×2 + 管道
        cylinder(faces, x + w - 2.8, y + 2.2, 0, 9.4, 0.72, 0.4, 12, '#b6a28a', { bandEvery: 3, bandColor: '#e2d5c4' })
        cylinder(faces, x + 3.2, y + 2.2, h + 1.6, 10.6, 0.55, 0.32, 10, '#a99780', { bandEvery: 3, bandColor: '#e2d5c4' })
        cylinderBetween(faces, [x + 4.2, y + 3.2, h + 0.8], [x + 3.2, y + 2.2, 7.6], 0.35, 0.35, 7, '#948b80')
        // 点火炉/风箱外部平台
        box(faces, x + 4.2, y + d - 0.1, 5.4, 1.1, 2.4, 0.2, '#7d8b98')
        cylinder(faces, x + 1.4, y + 3.4, 0, 5.2, 0.55, 0.42, 8, '#a4adb6')
        break
      }
      case 'bd-kiln': {
        // 回转窑：倾斜筒体+轮带+托轮支座+预热器塔+烟囱+低矮罩棚
        box(faces, x + 0.2, y + 2.2, w - 3.0, d - 4.4, 0, 0.5, '#6c737d')
        cylinderBetween(faces, [x + 1.2, y + 3.7, 2.5], [x + 8.8, y + 3.7, 3.5], 1.12, 1.02, 14, '#c06e47', { capColor: '#8d4b2e' })
        for (const rx of [x + 2.8, x + 5.0, x + 7.2]) {
          const z = 2.5 + ((rx - x - 1.2) / 7.6) * 1.0
          box(faces, rx - 0.32, y + 2.2, 0.64, 3.0, 0, z - 0.55, '#808a95')
          cylinderBetween(faces, [rx, y + 2.2, z], [rx, y + 5.2, z], 1.2, 1.2, 12, '#5c646e', { cap: false })
        }
        // 窑头罩与燃烧器
        box(faces, x + 8.5, y + 2.9, 1.7, 1.9, 1.4, 2.6, '#8a6b52')
        cylinderBetween(faces, [x + 9.9, y + 3.8, 2.6], [x + 10.8, y + 3.8, 2.6], 0.28, 0.2, 7, '#565d67')
        // 预热器塔
        box(faces, x + 9.2, y + 0.7, 2.6, 2.8, 0, 5.8, '#9a8267')
        box(faces, x + 9.5, y + 0.9, 2.0, 2.2, 5.8, 0.4, '#b7a58f')
        cylinder(faces, x + 10.5, y + 1.5, 6.2, 8.4, 0.45, 0.34, 8, '#9aa4ad')
        // 低矮厂房与烟囱
        box(faces, x + 0.5, y + 5.4, 8.4, 1.4, 0, 1.6, '#6d7782')
        gableRoof(faces, x + 0.5, y + 5.4, 8.4, 1.4, 1.6, 0.5, '#8a7b66', 'x', { overhang: 0.25 })
        cylinder(faces, x + 1.2, y + 1.2, 0, 6.8, 0.38, 0.26, 8, '#98a1ab')
        break
      }
      case 'bd-blast': {
        buildBlastFurnace(faces)
        break
      }
      case 'bd-stove': {
        // 热风炉组：三座蓄热式热风炉 + 烟囱 + 热风总管
        for (const ox of [1.7, 4.7, 7.7]) {
          cylinder(faces, x + ox, y + 2.6, 0, 0.4, 1.35, 1.35, 14, '#7c8794')
          cylinder(faces, x + ox, y + 2.6, 0.4, 6.4, 1.2, 1.2, 14, '#b3875c', { bandEvery: 2, bandColor: '#8d6641', cap: false })
          dome(faces, x + ox, y + 2.6, 6.4, 1.2, 1.1, 12, '#c99d6d', 3)
        }
        cylinderBetween(faces, [x + 0.6, y + 2.6, 5.0], [x + 8.8, y + 2.6, 5.0], 0.3, 0.3, 8, '#d0a441')
        cylinder(faces, x + 9.2, y + 4.8, 0, 8.2, 0.42, 0.28, 9, '#a3a8ae', { bandEvery: 3, bandColor: '#d5d9dd' })
        cylinder(faces, x + 9.2, y + 4.8, 8.2, 8.6, 0.3, 0.26, 8, '#9a9fa5')
        break
      }
      case 'bd-machine': {
        box(faces, x, y, w, d, 0, h, '#6d64b8')
        addWindows(faces, x, y, w, d, 0, h, { rows: 2, maxCols: 6 })
        box(faces, x, y, w, 0.45, h, 0.55, '#514a96')
        sawtoothRoof(faces, x, y + 0.45, w, d - 0.45, h + 0.55, 1.15, 4, '#8c86cc', '#9fd7ff')
        door(faces, x + 2.2, y + d, 0, 2.6, 2.5, 's', '#25233f')
        door(faces, x + 10.6, y + d, 0, 2.2, 2.3, 's', '#25233f')
        // 侧边办公附房
        box(faces, x + w + 0.4, y + 1.6, 2.2, 4.2, 0, 2.2, '#7e8ba3')
        addWindows(faces, x + w + 0.4, y + 1.6, 2.2, 4.2, 0, 2.2, { rows: 2, maxCols: 1 })
        cylinder(faces, x + 5, y + 3, h + 1.7, h + 2.5, 0.28, 0.2, 7, '#aab4c0')
        break
      }
      case 'bd-spare': {
        box(faces, x, y, w, d, 0, h, '#7368b0')
        addWindows(faces, x, y, w, d, 0, h, { rows: 1, maxCols: 3 })
        gableRoof(faces, x, y, w, d, h, 0.95, '#4e4787', 'y', { ribColor: '#a49cd8' })
        door(faces, x + 1.5, y + d, 0, 2.2, 1.8, 's', '#24213b')
        // 装卸雨棚
        box(faces, x + 0.5, y + d + 0.2, 5.2, 1.1, 1.9, 0.14, '#8d84c9')
        for (const px of [x + 0.7, x + 5.3]) box(faces, px, y + d + 1.1, 0.15, 0.15, 0, 1.9, '#98a2b0')
        break
      }
      case 'bd-air': {
        box(faces, x, y, w, d, 0, h, '#2f8d90')
        addWindows(faces, x, y, w, d, 0, h, { rows: 1, maxCols: 4 })
        gableRoof(faces, x, y, w, d, h, 1.25, '#3ea6a8', 'x', { ribColor: '#8bd3d5' })
        door(faces, x + 1.2, y + d, 0, 2.0, 2.1, 's', '#173a3e')
        // 储气罐×3 + 管道
        for (const ox of [5.7, 7.5, 9.2]) {
          cylinder(faces, x + ox, y + d + 1.4, 0.25, 2.6, 0.55, 0.55, 12, '#c8d3dd', { bandEvery: 4, bandColor: '#98a7b6' })
          dome(faces, x + ox, y + d + 1.4, 2.6, 0.55, 0.42, 10, '#dce5ed', 2)
          box(faces, x + ox - 0.5, y + d + 0.92, 1.0, 0.95, 0, 0.25, '#7d8995')
        }
        cylinderBetween(faces, [x + 5.7, y + d + 1.4, 2.2], [x + 9.2, y + d + 1.4, 2.2], 0.16, 0.16, 6, '#c6a04a')
        break
      }
      case 'bd-gas': {
        // 煤气柜：大圆柱+浮顶+导向架+调压站
        const gx = x + w / 2 - 0.4
        const gy = y + d / 2 + 0.3
        cylinder(faces, gx, gy, 0, 0.35, 3.55, 3.55, 22, '#73808f', { capColor: '#95a2b0' })
        cylinder(faces, gx, gy, 0.35, 4.7, 3.25, 3.25, 22, '#3d9c9c', { bandEvery: 2, bandColor: '#2d7d7d', cap: false })
        // 浮顶（顶盖+锥顶）
        cylinder(faces, gx, gy, 4.7, 4.86, 3.3, 3.34, 22, '#7fb7b7', { capColor: '#a8d5d5' })
        cylinder(faces, gx, gy, 4.86, 5.55, 3.1, 2.2, 22, '#5fa9a9', { capColor: '#8ccaca' })
        // 外导向架
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2
          const px = gx + Math.cos(a) * 3.72
          const py = gy + Math.sin(a) * 3.72
          box(faces, px - 0.11, py - 0.11, 0.22, 0.22, 0, 5.7, '#9aa7b4')
        }
        // 柜体环向加强圈
        for (const z of [1.5, 2.9, 4.2]) {
          cylinder(faces, gx, gy, z, z + 0.12, 3.31, 3.31, 22, '#7fc2c2', { cap: false })
        }
        // 调压站与进出口管
        box(faces, x + 0.5, y + 0.5, 2.0, 2.0, 0, 2.0, '#4d8f8f')
        box(faces, x + 0.35, y + 0.35, 2.3, 2.3, 2.0, 0.16, '#7fb2b2')
        cylinderBetween(faces, [gx - 3.25, gy, 1.7], [x + 2.5, y + 1.5, 1.7], 0.22, 0.22, 6, '#c6a04a')
        break
      }
      case 'bd-water': {
        box(faces, x, y, w * 0.62, d * 0.7, 0, h, '#2c728a')
        addWindows(faces, x, y, w * 0.62, d * 0.7, 0, h, { rows: 1, maxCols: 2 })
        gableRoof(faces, x, y, w * 0.62, d * 0.7, h, 0.7, '#3f8ea8', 'x', { overhang: 0.2 })
        // 冷却塔（双曲线形：下锥+腰+上锥+风机风筒）
        const cx = x + 7.0
        const cy = y + 3.4
        cylinder(faces, cx, cy, 0, 0.35, 2.05, 2.05, 16, '#6f828d', { capColor: '#93a6b0' })
        cylinder(faces, cx, cy, 0.35, 2.2, 2.0, 1.35, 16, '#9fb3bd', { cap: false })
        cylinder(faces, cx, cy, 2.2, 4.0, 1.35, 1.55, 16, '#b3c6cf', { cap: false })
        cylinder(faces, cx, cy, 4.0, 4.35, 1.55, 1.5, 16, '#8da3ae', { capColor: '#c8d7df' })
        cylinder(faces, cx, cy, 4.35, 4.85, 0.78, 0.78, 12, '#657782', { capColor: '#aabac4' })
        // 冷却塔支柱
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2
          box(faces, cx + Math.cos(a) * 1.75 - 0.09, cy + Math.sin(a) * 1.75 - 0.09, 0.18, 0.18, 0, 0.38, '#77858f')
        }
        cylinderBetween(faces, [cx + 1.95, cy, 0.9], [x + w * 0.62, y + 1.0, 1.4], 0.16, 0.16, 6, '#6a9fb1')
        break
      }
      case 'bd-dust': {
        // 布袋除尘器：箱体+灰斗+风机+烟囱+管道
        box(faces, x + 0.8, y + 1.0, 4.4, 4.2, 2.4, 3.0, '#3d9078')
        // 灰斗
        cylinderBetween(faces, [x + 3.0, y + 3.1, 0.55], [x + 3.0, y + 3.1, 2.4], 1.15, 2.1, 10, '#4c7f70')
        box(faces, x + 0.6, y + 0.8, 4.8, 4.6, 5.4, 0.25, '#6fb59f')
        for (const px of [x + 1.4, x + 2.6, x + 3.8, x + 5.0]) {
          box(faces, px - 0.1, y + 0.9, 0.2, 0.2, 0, 5.4, '#7c8b95')
          box(faces, px - 0.1, y + 5.1, 0.2, 0.2, 0, 5.4, '#7c8b95')
        }
        cylinder(faces, x + 6.0, y + 2.4, 0, 2.1, 0.8, 0.8, 12, '#8fa1ad')
        cylinder(faces, x + 7.4, y + 3.8, 0, 9.0, 0.62, 0.36, 12, '#a8b3bc', { bandEvery: 3, bandColor: '#d8dfe4' })
        cylinderBetween(faces, [x + 4.6, y + 3.0, 4.0], [x + 6.0, y + 2.4, 2.0], 0.26, 0.26, 6, '#a5b2bc')
        cylinderBetween(faces, [x + 6.2, y + 2.6, 1.7], [x + 7.4, y + 3.8, 5.4], 0.24, 0.24, 6, '#a5b2bc')
        break
      }
      case 'bd-power': {
        box(faces, x, y, w * 0.68, d, 0, h, '#8d7f4f')
        addWindows(faces, x, y, w * 0.68, d, 0, h, { rows: 1, maxCols: 2 })
        box(faces, x - 0.2, y - 0.2, w * 0.68 + 0.4, d + 0.4, h, 0.2, '#6a6044')
        // 变压器×2 + 散热片 + 套管
        for (const tx of [x + w * 0.68 + 0.7, x + w * 0.68 + 2.6]) {
          box(faces, tx, y + 1.2, 1.5, 2.0, 0.15, 1.35, '#8f9ca7')
          for (let k = 0; k < 4; k++) box(faces, tx - 0.16, y + 1.4 + k * 0.42, 0.12, 0.3, 0.25, 1.1, '#6e7b87')
          for (const ix of [0.35, 0.85, 1.15]) cylinder(faces, tx + ix, y + 2.1, 1.5, 2.35, 0.09, 0.07, 6, '#dce6ee')
          box(faces, tx + 0.3, y + 1.3, 0.9, 0.9, 2.0, 0.16, '#b46a45')
        }
        // 门型架构与母线
        for (const px of [x + 7.9, x + 8.7]) {
          box(faces, px, y + 1.1, 0.14, 0.14, 0, 4.4, '#8c98a4')
          box(faces, px, y + 3.3, 0.14, 0.14, 0, 4.4, '#8c98a4')
        }
        cylinderBetween(faces, [x + 7.9, y + 1.2, 4.35], [x + 8.7, y + 1.2, 4.35], 0.07, 0.07, 5, '#cfd7de')
        cylinderBetween(faces, [x + 7.9, y + 3.4, 4.35], [x + 8.7, y + 3.4, 4.35], 0.07, 0.07, 5, '#cfd7de')
        break
      }
      case 'bd-raw-store': {
        box(faces, x, y, w, d, 0, h, '#3d9178')
        box(faces, x, y, w, d, 0, 0.55, '#6f8490')
        addWindows(faces, x, y, w, d, 0.6, h - 0.6, { rows: 1, maxCols: 5 })
        gableRoof(faces, x, y, w, d, h, 1.55, '#2f7b65', 'x', { ribColor: '#8bc9b4' })
        // 屋脊通风气楼
        box(faces, x + 1.5, y + d / 2 - 0.45, w - 3, 0.9, h + 1.2, 0.55, '#6fa892')
        // 装卸门与雨棚
        for (const ox of [1.4, 5.0, 8.5]) {
          door(faces, x + ox, y + d, 0, 2.2, 2.4, 's', '#1f3c36')
          box(faces, x + ox - 0.35, y + d + 0.1, 2.9, 1.0, 2.75, 0.12, '#7ca99c')
        }
        // 门口气瓶/托盘堆
        box(faces, x + 10.8, y + d + 0.4, 1.2, 1.2, 0, 0.85, '#a08b67')
        box(faces, x + 10.95, y + d + 0.55, 0.9, 0.9, 0.85, 0.55, '#c09a63')
        break
      }
      case 'bd-fg-store': {
        box(faces, x, y, w, d, 0, h, '#3a9378')
        box(faces, x, y, w, d, 0, 0.55, '#687f8a')
        addWindows(faces, x, y, w, d, 0.6, h - 0.6, { rows: 1, maxCols: 4 })
        gableRoof(faces, x, y, w, d, h, 1.65, '#2c7763', 'y', { ribColor: '#8bcab5' })
        box(faces, x + w / 2 - 0.45, y + 1.5, 0.9, d - 3, h + 1.25, 0.5, '#6ea892')
        for (const ox of [1.2, 4.4, 7.6]) {
          door(faces, x + ox, y + d, 0, 2.2, 2.5, 's', '#1e3a35')
          box(faces, x + ox - 0.4, y + d + 0.1, 3.0, 1.15, 2.85, 0.13, '#7fae9f')
        }
        // 成品发货月台与货车
        box(faces, x + 0.7, y + d + 0.35, w - 1.4, 1.0, 0, 0.45, '#7e8e98')
        truck(faces, x + 2.0, y + d + 1.8, '#3f7fc4', 'x')
        break
      }
      case 'bd-haz-store': {
        box(faces, x, y, w, d, 0, h, '#b07c36')
        box(faces, x, y, w, d, 0, 0.35, '#7d6a4a')
        gableRoof(faces, x, y, w, d, h, 0.7, '#8d622b', 'x', { overhang: 0.25 })
        hazardStripes(faces, x, y + d, w, 2.0, 2.28, 5)
        hazardStripes(faces, x + w, y, d, 2.0, 2.28, 4)
        addWindows(faces, x, y, w, d, 0.4, 1.4, { rows: 1, maxCols: 3 })
        box(faces, x + 3.6, y - 0.2, 1.5, 0.2, 2.6, 0.6, '#9aa5ae')
        // 围堰
        box(faces, x - 0.25, y + d + 0.2, w + 0.5, 0.18, 0, 0.5, '#8f8a78')
        break
      }
      case 'bd-weigh': {
        // 地磅雨棚：地磅台+4立柱+平顶+道闸+值守室
        box(faces, x + 0.6, y + 0.3, w - 1.2, d - 0.6, 0, 0.35, '#7f8c97')
        box(faces, x + 1.0, y + 0.55, w - 2.0, d - 1.1, 0.35, 0.08, '#4e5f6d')
        for (const [px, py] of [[x + 0.7, y + 0.2], [x + w - 0.9, y + 0.2], [x + 0.7, y + d - 0.4], [x + w - 0.9, y + d - 0.4]]) {
          box(faces, px, py, 0.18, 0.18, 0, 3.15, '#a1adb7')
        }
        box(faces, x + 0.2, y - 0.15, w - 0.4, d + 0.5, 3.15, 0.22, '#4e8f7e')
        box(faces, x + 0.2, y - 0.15, w - 0.4, d + 0.5, 3.37, 0.12, '#7db7a7')
        box(faces, x + w - 0.1, y + d - 0.6, 1.0, 1.3, 0, 2.0, '#8fa1ac')
        addWindows(faces, x + w - 0.1, y + d - 0.6, 1.0, 1.3, 0.2, 1.7, { rows: 1, maxCols: 1 })
        cylinderBetween(faces, [x + 1.2, y + 0.1, 1.2], [x + 2.9, y + 0.1, 1.5], 0.06, 0.06, 5, '#e45757')
        break
      }
      case 'bd-control': {
        // 中控楼：基座+玻璃幕墙主楼+屋顶设备+入口雨棚+天线
        box(faces, x, y, w, d, 0, 0.35, '#6a8096')
        box(faces, x + 0.3, y + 0.3, w - 0.6, d - 0.6, 0.35, h - 0.35, '#3f6cae')
        // 玻璃幕墙横带
        for (let f = 0; f < 4; f++) {
          const z = 0.95 + f * 1.0
          addWindows(faces, x + 0.35, y + 0.35, w - 0.7, d - 0.7, z - 0.15, 0.72, { rows: 1, glass: true, maxCols: 7 })
        }
        box(faces, x + 0.5, y + 0.5, w - 1.0, d - 1.0, h, 0.2, '#8fa6bc')
        // 屋顶设备与天线
        box(faces, x + 2.0, y + 1.8, 2.2, 1.8, h + 0.2, 0.7, '#9aa9b8')
        box(faces, x + 7.2, y + 2.0, 1.8, 1.6, h + 0.2, 0.55, '#8b9aa8')
        cylinder(faces, x + 9.5, y + 5.2, h + 0.2, h + 2.5, 0.08, 0.05, 6, '#cbd5df', { cap: false })
        push(faces, [[x + 9.5 - 0.04, y + 5.2, h + 2.5], [x + 9.5 + 0.04, y + 5.2, h + 2.5], [x + 9.5 + 0.04, y + 5.2, h + 2.85], [x + 9.5 - 0.04, y + 5.2, h + 2.85]], '#ffcc66', [0, 1, 0], { light: true, bias: 0.1 })
        // 入口雨棚与玻璃门
        box(faces, x + 3.5, y + d + 0.3, 5.0, 1.3, 2.75, 0.16, '#7e9bb8')
        for (const px of [x + 3.7, x + 8.3]) box(faces, px, y + d + 1.4, 0.16, 0.16, 0, 2.75, '#b4c3d2')
        box(faces, x + 4.6, y + d + 0.02, 2.8, 0.08, 0.35, 2.45, '#88c7f2')
        break
      }
      case 'bd-rd': {
        // 研发中心：阶梯式玻璃办公+屋顶花园
        box(faces, x, y, w, d, 0, 0.3, '#6b7f95')
        box(faces, x + 0.2, y + 0.4, w - 0.4, d - 0.8, 0.3, 2.6, '#3c5f9e')
        addWindows(faces, x + 0.25, y + 0.45, w - 0.5, d - 0.9, 0.5, 2.2, { rows: 2, maxCols: 6, glass: true })
        box(faces, x + 2.2, y + 1.2, w - 1.6, d - 2.0, 2.9, 1.5, '#5682c3')
        addWindows(faces, x + 2.25, y + 1.25, w - 1.7, d - 2.1, 3.1, 1.2, { rows: 1, maxCols: 5, glass: true })
        box(faces, x + 2.0, y + 1.0, w - 1.2, d - 1.6, 4.4, 0.18, '#87a2c4')
        // 屋顶花园
        push(faces, [[x + 2.6, y + 1.5, 4.6], [x + 6.2, y + 1.5, 4.6], [x + 6.2, y + 4.0, 4.6], [x + 2.6, y + 4.0, 4.6]], '#3e9a72', [0, 0, 1], { light: true, opacity: 0.95, bias: 0.08 })
        for (const [tx, ty] of [[x + 3.2, y + 2.2], [x + 4.5, y + 2.9], [x + 5.6, y + 2.1]]) tree(faces, tx, ty, 0.5)
        box(faces, x + 4.5, y + d + 0.2, 3.4, 1.0, 2.4, 0.14, '#6f93bd')
        box(faces, x + 5.1, y + d + 0.02, 2.2, 0.08, 0.3, 2.1, '#8cc8f1')
        break
      }
      case 'bd-energy': {
        box(faces, x, y, w, d, 0, 0.3, '#6b7f8e')
        box(faces, x + 0.2, y + 0.3, w - 0.4, d - 0.6, 0.3, h - 0.3, '#2c758d')
        addWindows(faces, x + 0.25, y + 0.35, w - 0.5, d - 0.7, 0.5, h - 0.7, { rows: 2, maxCols: 4, glass: true })
        box(faces, x + 0.4, y + 0.5, w - 0.8, d - 1.0, h, 0.18, '#88a2b5')
        // 屋顶光伏阵列
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 5; c++) {
            const px = x + 1.0 + c * 1.45
            const py = y + 1.1 + r * 1.9
            push(faces, [[px, py + 0.9, h + 0.55], [px + 1.2, py + 0.9, h + 0.55], [px + 1.2, py, h + 0.95], [px, py, h + 0.95]], '#2f5fa8', [0, 0.3, 1], { light: true, opacity: 0.95, stroke: 'rgba(190,220,255,.5)', strokeWidth: 0.4, bias: 0.08 })
          }
        }
        // 储能柜
        for (const bx of [x + w + 0.5, x + w + 1.7]) {
          box(faces, bx, y + 2.0, 1.1, 2.2, 0, 1.5, '#c8d2db')
          box(faces, bx + 0.05, y + 2.1, 0.18, 2.0, 0.3, 1.0, '#3f8e5d')
        }
        break
      }
      case 'bd-gate': {
        // 主门岗：门卫室+大门雨棚+道闸+标识
        box(faces, x + 1.0, y + 0.9, 3.2, 1.9, 0, 1.9, '#4c7fb8')
        addWindows(faces, x + 1.0, y + 0.9, 3.2, 1.9, 0.3, 1.4, { rows: 1, maxCols: 2, glass: true })
        box(faces, x + 0.8, y + 0.7, 3.6, 2.3, 1.9, 0.18, '#8ea7c0')
        // 大门横梁与立柱
        for (const px of [x - 0.1, x + w - 0.1]) box(faces, px, y + 0.2, 0.28, 0.28, 0, 3.6, '#9eabba')
        box(faces, x - 0.1, y + 0.2, w + 0.2, 0.35, 3.6, 0.38, '#3e6da8')
        push(faces, [[x - 0.1, y + 0.57, 3.6], [x + w - 0.25, y + 0.57, 3.6], [x + w - 0.25, y + 0.57, 3.98], [x - 0.1, y + 0.57, 3.98]], '#e8f2ff', [0, 1, 0], { light: true, opacity: 0.9, bias: 0.1 })
        // 道闸杆
        cylinderBetween(faces, [x + 4.6, y + 2.4, 0.9], [x + 6.6, y + 2.4, 1.05], 0.07, 0.07, 5, '#e45757')
        box(faces, x + 4.3, y + 2.2, 0.35, 0.35, 0, 0.95, '#c3ccd5')
        break
      }
      default: {
        box(faces, x, y, w, d, 0, h, b.color || '#6b93bd')
        addWindows(faces, x, y, w, d, 0, h, { rows: 2, maxCols: 3 })
        gableRoof(faces, x, y, w, d, h, 0.8, tint(b.color || '#6b93bd', 0.9), 'x')
      }
    }
    // 所有建筑统一增加地基阴影/勒脚线由组件绘制
  }
  // 厂区绿化树木（避开建筑主要体量）
  const trees: [number, number, number][] = [
    [4.5, 24.4, 1], [8.5, 24.6, 1.15], [12.5, 24.4, 1], [17.5, 24.8, 1.1], [22, 24.5, 0.95], [26, 24.3, 1.05],
    [35, 24.5, 1], [40, 24.4, 1.15], [46, 24.6, 1], [52, 24.5, 1.05], [58, 24.4, 1.1], [63, 24.6, 0.95],
    [67.5, 24.8, 1.05], [72, 24.5, 1], [78, 24.4, 1.1], [84, 24.6, 1], [90, 24.5, 1.05], [95, 24.7, 0.95],
    [3.8, 29.5, 1], [28.5, 30.2, 1.05], [30, 35, 1], [62.8, 33.2, 1], [64.8, 38, 1], [65, 45, 1.1],
    [33.5, 58.8, 1], [39, 59.2, 1.05], [45, 59, 0.95], [52, 59.2, 1], [58, 59, 1.1], [63.5, 59, 0.95],
    [67.5, 59, 1], [74, 59.1, 1.05], [80, 59, 0.95], [96.5, 36.5, 1], [96, 42, 1.05], [96.5, 48.5, 1],
    [30.2, 8.8, 0.9], [30.4, 15, 0.95], [65, 8.2, 0.95], [65, 14, 1.0], [3.2, 52.2, 1], [29, 55.5, 1.05]
  ]
  for (const [tx, ty, ts] of trees) tree(faces, tx, ty, ts)
  // 厂区物流车辆（主干道与仓储区）
  truck(faces, 37.5, 26.0, '#3d7bc1', 'x')
  truck(faces, 57.0, 26.8, '#c8643e', 'x')
  truck(faces, 72.8, 28.2, '#3f9a7c', 'x')
  truck(faces, 88.8, 57.6, '#4f8ad6', 'y')
  truck(faces, 45.8, 58.8, '#8d6bbd', 'x')
  return faces
}

export function buildScene(layout: any): Face[] {
  return buildBuildingModels(layout)
}
