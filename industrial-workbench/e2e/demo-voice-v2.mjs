// 数智江海·工业工作台 · 1080P 演示视频 v2 配音 / 专业字幕 / 配乐 / 母带 / 成片流水线
// 用法：
//   node e2e/demo-voice-v2.mjs --plan      预生成 TTS 并输出各章节旁白时长计划（录制脚本据此控制章节时长）
//   node e2e/demo-voice-v2.mjs             读取录屏原片 → 检测 12 段标题/章节/结尾卡 → 装配旁白 → SRT/ASS → 配乐 → 母带 → 烧录字幕成片
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEMO_DIR = path.resolve(__dirname, '../../demo')
const WORK = process.env.DEMO_V2_WORK || '/tmp/zhanlu/demo-v2'
const RAW_DIR = path.join(WORK, 'raw')
const RAW_VIDEO = process.env.DEMO_RAW_VIDEO || path.join(WORK, 'raw.webm')
const OUT_VIDEO = process.env.DEMO_FINAL_OUT || path.join(DEMO_DIR, '数智江海·工业工作台-功能演示-1080P.mp4')
const OUT_SRT = process.env.DEMO_FINAL_SRT || path.join(DEMO_DIR, '数智江海·工业工作台-功能演示-字幕.srt')
const PLAN_FILE = path.join(WORK, 'voice-plan.json')
const NARRATION_FILE = path.join(__dirname, 'demo-narration-v2.json')
const EDGE_TTS = process.env.EDGE_TTS || '/tmp/zhanlu/ttsenv/bin/edge-tts'
const PLAN_ONLY = process.argv.includes('--plan')
const SR = 48000
const CH = 2
const BYTES_PER_FRAME = CH * 2
const KEYS = ['title', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9', 'ch10', 'end']

fs.mkdirSync(WORK, { recursive: true })
fs.mkdirSync(RAW_DIR, { recursive: true })
fs.mkdirSync(DEMO_DIR, { recursive: true })
const narr = JSON.parse(fs.readFileSync(NARRATION_FILE, 'utf8'))

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: opts.binary ? 'buffer' : 'utf8', maxBuffer: 512 * 1024 * 1024, ...opts })
  if (r.error) throw new Error(`执行失败：${cmd} ${r.error.message}`)
  if (opts.allowFail) return r
  if (r.status !== 0) throw new Error(`${cmd} 退出码 ${r.status}：${String(r.stderr || '').slice(-1600)}`)
  return r
}
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}
function probeDuration(file) {
  const r = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file])
  return Number(String(r.stdout).trim())
}
function captionOf(text) {
  return String(text || '').replace(/[。]+$/g, '').trim()
}
function clipFile(text) {
  const hash = crypto.createHash('sha1').update(`${narr.voice}|${narr.rate}|${text}`).digest('hex').slice(0, 14)
  return path.join(RAW_DIR, `${hash}.mp3`)
}
function decodePcm(mp3, tempo = 1) {
  const args = ['-v', 'error', '-i', mp3]
  if (tempo > 1.001) args.push('-af', `atempo=${tempo.toFixed(4)}`)
  args.push('-f', 's16le', '-ac', String(CH), '-ar', String(SR), '-')
  return run('ffmpeg', args, { binary: true }).stdout
}
function pcmFrames(buf) {
  return buf.length / BYTES_PER_FRAME
}
function writeWav(file, pcmBuffer) {
  const header = Buffer.alloc(44)
  const dataSize = pcmBuffer.length
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + dataSize, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(CH, 22)
  header.writeUInt32LE(SR, 24)
  header.writeUInt32LE(SR * CH * 2, 28)
  header.writeUInt16LE(CH * 2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(dataSize, 40)
  fs.writeFileSync(file, Buffer.concat([header, pcmBuffer]))
}
function srtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const r = ms % 1000
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`
}
function assTime(t) {
  const cs = Math.max(0, Math.round(t * 100))
  const h = Math.floor(cs / 360000)
  const m = Math.floor((cs % 360000) / 6000)
  const s = Math.floor((cs % 6000) / 100)
  const c = cs % 100
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`
}
function weightOf(text) {
  let w = 0
  for (const ch of String(text)) w += ch.charCodeAt(0) > 255 ? 1 : ch === ' ' ? 0.3 : 0.56
  return w
}
function wrapAssText(text, maxWeight = 35) {
  const t = captionOf(text).replace(/\\/g, '＼').replace(/\{/g, '（').replace(/\}/g, '）')
  if (weightOf(t) <= maxWeight) return t
  // 在中部标点处断成两行
  const chars = [...t]
  const mid = Math.floor(chars.length / 2)
  let best = -1
  let bestDist = 1e9
  for (let i = 4; i < chars.length - 4; i++) {
    if ('，、；：,;:'.includes(chars[i])) {
      const d = Math.abs(i - mid)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
  }
  if (best > 0) {
    const line1 = chars.slice(0, best + 1).join('').replace(/[，、；：,;:]$/, '')
    const line2 = chars.slice(best + 1).join('')
    return `${line1}\\N${line2}`
  }
  return t
}

// ---------- 1. TTS 预生成与时长规划 ----------
if (!fs.existsSync(EDGE_TTS)) {
  console.error(`找不到 edge-tts：${EDGE_TTS}（请先安装 edge-tts，或用 EDGE_TTS 环境变量指定路径）`)
  process.exit(1)
}
const allSentences = []
for (const k of KEYS) {
  const cfg = narr.windows[k]
  for (const text of cfg.sentences) {
    allSentences.push({ window: k, text, file: clipFile(text), caption: captionOf(text) })
  }
}
let generated = 0
for (const item of allSentences) {
  if (fs.existsSync(item.file) && fs.statSync(item.file).size > 500) continue
  let ok = false
  let lastErr = ''
  for (let attempt = 0; attempt < 3 && !ok; attempt++) {
    const res = spawnSync(EDGE_TTS, ['--voice', narr.voice, `--rate=${narr.rate}`, '--text', item.text, '--write-media', item.file], { encoding: 'utf8', timeout: 120000 })
    if (res.status === 0 && fs.existsSync(item.file) && fs.statSync(item.file).size > 500) {
      ok = true
      generated++
      console.log(`  TTS ok [${generated}] ${item.window}: ${item.text.slice(0, 24)}…`)
    } else {
      lastErr = String(res.stderr || res.stdout || res.error || '').slice(-300)
      sleepSync(1500)
    }
  }
  if (!ok) throw new Error(`TTS 合成失败：${item.text.slice(0, 30)}…\n${lastErr}`)
}
console.log(`TTS 完成：新增 ${generated} 条，共 ${allSentences.length} 条（缓存 ${RAW_DIR}）`)
const maxW = Math.max(...allSentences.map((s) => weightOf(s.caption)))
console.log(`字幕最长行宽（全角≈${maxW.toFixed(1)}）：${allSentences.reduce((a, b) => (weightOf(b.caption) > weightOf(a.caption) ? b : a)).caption}`)

const plan = { generatedAt: new Date().toISOString(), voice: narr.voice, rate: narr.rate, windows: {}, totalSpeech: 0, totalNeeded: 0 }
for (const k of KEYS) {
  const cfg = narr.windows[k]
  const files = cfg.sentences.map((text) => clipFile(text))
  const buffers = files.map((f) => decodePcm(f, 1))
  const speechFrames = buffers.reduce((s, b) => s + pcmFrames(b), 0)
  const lead = cfg.lead ?? 0.8
  const gap = cfg.gap ?? 0.45
  const tail = cfg.tail ?? 1.0
  const needed = lead + speechFrames / SR + gap * (buffers.length - 1) + tail
  plan.windows[k] = {
    lead, gap, tail, sentences: buffers.length,
    speech: Number((speechFrames / SR).toFixed(2)),
    needed: Number(needed.toFixed(2)),
    sentencesDetail: cfg.sentences.map((text, i) => ({ text, caption: captionOf(text), duration: Number((pcmFrames(buffers[i]) / SR).toFixed(2)) }))
  }
  plan.totalSpeech += speechFrames / SR
  plan.totalNeeded += needed
}
plan.totalSpeech = Number(plan.totalSpeech.toFixed(1))
plan.totalNeeded = Number(plan.totalNeeded.toFixed(1))
fs.writeFileSync(PLAN_FILE, JSON.stringify(plan, null, 2))
console.log('旁白时长计划：')
for (const k of KEYS) console.log(`  ${k.padEnd(6)} ${plan.windows[k].sentences} 句 · 语音 ${plan.windows[k].speech}s · 含留白 ${plan.windows[k].needed}s`)
console.log(`合计语音 ${plan.totalSpeech}s，含留白 ${plan.totalNeeded}s（计划已写入 ${PLAN_FILE}）`)
if (PLAN_ONLY) process.exit(0)

// ---------- 2. 暗场卡片检测与窗口映射 ----------
if (!fs.existsSync(RAW_VIDEO)) {
  console.error(`找不到录屏原片：${RAW_VIDEO}`)
  process.exit(1)
}
function detectWindows() {
  const statsFile = path.join(WORK, 'yavg.txt')
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', RAW_VIDEO, '-vf', `fps=5,scale=160:90,signalstats,metadata=print:file=${statsFile}`, '-an', '-f', 'null', '-'], { stdio: 'ignore' })
  const text = fs.readFileSync(statsFile, 'utf8')
  const samples = []
  let curT = null
  for (const ln of text.split('\n')) {
    const tm = ln.match(/pts_time:([0-9.]+)/)
    if (tm) { curT = Number(tm[1]); continue }
    const ym = ln.match(/YAVG=([0-9.]+)/)
    if (ym && curT !== null) { samples.push({ t: curT, y: Number(ym[1]) }); curT = null }
  }
  const rawRuns = []
  let runStart = null
  let runEnd = null
  for (const s of samples) {
    if (s.y < 100) {
      if (runStart === null) runStart = s.t
      runEnd = s.t
    } else if (runStart !== null) {
      rawRuns.push([runStart, runEnd])
      runStart = null
      runEnd = null
    }
  }
  if (runStart !== null) rawRuns.push([runStart, runEnd])
  const merged = []
  for (const r of rawRuns) {
    if (merged.length && r[0] - merged[merged.length - 1][1] <= 0.35) merged[merged.length - 1][1] = r[1]
    else merged.push([...r])
  }
  return merged.filter((r) => r[1] - r[0] >= 0.5).map((r) => ({ start: Number(r[0].toFixed(2)), end: Number((r[1] + 0.2).toFixed(2)) }))
}
const duration = probeDuration(RAW_VIDEO)
const intervals = detectWindows()
console.log(`\n录屏原片时长：${duration.toFixed(2)}s；检测到标题/章节/结尾暗场卡片 ${intervals.length} 段：`)
intervals.forEach((v, i) => console.log(`  #${i}  ${v.start.toFixed(2)}s - ${v.end.toFixed(2)}s  (${(v.end - v.start).toFixed(2)}s)`))
if (intervals.length !== 12) {
  throw new Error(`期望检测到 12 段暗场卡片（1 标题 + 10 章节卡 + 1 结尾卡），实际 ${intervals.length} 段，请检查原片或阈值`)
}
const windows = { title: { start: Number(intervals[0].start.toFixed(2)), end: intervals[0].end } }
for (let i = 1; i <= 10; i++) windows[`ch${i}`] = { start: intervals[i].start, end: intervals[i + 1].start }
windows.end = { start: intervals[11].start, end: duration }
console.log('章节时间窗：')
for (const k of KEYS) console.log(`  ${k.padEnd(6)} ${windows[k].start.toFixed(2).padStart(7)}s → ${windows[k].end.toFixed(2).padStart(7)}s  (${(windows[k].end - windows[k].start).toFixed(2)}s)`)

// ---------- 3. 旁白装配 ----------
const totalFrames = Math.round(duration * SR)
const fullVoice = Buffer.alloc(totalFrames * BYTES_PER_FRAME)
const timings = []
const windowStats = []
const sceneDir = path.join(WORK, 'scenes')
fs.mkdirSync(sceneDir, { recursive: true })
for (const key of KEYS) {
  const cfg = narr.windows[key]
  const win = windows[key]
  const startFrame = Math.round(win.start * SR)
  const endFrame = Math.round(win.end * SR)
  const winFrames = endFrame - startFrame
  const files = cfg.sentences.map((text) => clipFile(text))
  let buffers = files.map((f) => decodePcm(f, 1))
  let speechFrames = buffers.reduce((s, b) => s + pcmFrames(b), 0)
  let leadFrames = Math.round((cfg.lead ?? 0.8) * SR)
  let gapFrames = Math.round((cfg.gap ?? 0.45) * SR)
  let tailFrames = Math.round((cfg.tail ?? 1.0) * SR)
  const n = buffers.length
  let available = winFrames - leadFrames - tailFrames - gapFrames * (n - 1)
  let tempo = 1
  if (speechFrames > available) {
    gapFrames = Math.min(gapFrames, Math.round(0.35 * SR))
    tailFrames = Math.min(tailFrames, Math.round(0.9 * SR))
    available = winFrames - leadFrames - tailFrames - gapFrames * (n - 1)
  }
  if (speechFrames > available) {
    tempo = Math.min(1.25, Math.max(1.02, speechFrames / Math.max(1, available)))
    buffers = files.map((f) => decodePcm(f, tempo))
    speechFrames = buffers.reduce((s, b) => s + pcmFrames(b), 0)
    if (speechFrames > winFrames - leadFrames - Math.round(0.5 * SR) - Math.round(0.25 * SR) * (n - 1)) {
      gapFrames = Math.round(0.25 * SR)
      tailFrames = Math.round(0.5 * SR)
    }
  }
  const needed = leadFrames + speechFrames + gapFrames * (n - 1) + tailFrames
  if (needed > winFrames) {
    throw new Error(`窗口 ${key} 旁白超长：需要 ${(needed / SR).toFixed(2)}s，窗口仅 ${(winFrames / SR).toFixed(2)}s（tempo=${tempo.toFixed(3)}），请精简文案或延长画面`)
  }
  const winBuf = Buffer.alloc(winFrames * BYTES_PER_FRAME)
  let cursor = leadFrames
  for (let i = 0; i < n; i++) {
    const frames = pcmFrames(buffers[i])
    buffers[i].copy(winBuf, cursor * BYTES_PER_FRAME)
    const absStart = startFrame / SR + cursor / SR
    const absEnd = absStart + frames / SR
    timings.push({
      window: key, index: i, text: cfg.sentences[i], caption: captionOf(cfg.sentences[i]),
      start: Number(absStart.toFixed(3)), end: Number(absEnd.toFixed(3)), tempo: Number(tempo.toFixed(3))
    })
    cursor += frames + gapFrames
  }
  const speechEndInWindow = (cursor - gapFrames) / SR
  windowStats.push({
    window: key, start: win.start, end: win.end, duration: Number((winFrames / SR).toFixed(2)), sentences: n,
    tempo: Number(tempo.toFixed(3)), speechEnd: Number(speechEndInWindow.toFixed(2)),
    tailSilence: Number(((winFrames / SR) - speechEndInWindow).toFixed(2))
  })
  winBuf.copy(fullVoice, startFrame * BYTES_PER_FRAME)
  writeWav(path.join(sceneDir, `${key}.wav`), winBuf)
  console.log(`  ${key.padEnd(6)} 窗口 ${(winFrames / SR).toFixed(1)}s · ${n} 句 · tempo ${tempo.toFixed(2)} · 旁白结束于 +${speechEndInWindow.toFixed(1)}s`)
}
const voiceWav = path.join(WORK, 'voice.wav')
writeWav(voiceWav, fullVoice)
console.log(`✔ 旁白装配完成：${voiceWav}（${(fullVoice.length / BYTES_PER_FRAME / SR).toFixed(2)}s）`)

// ---------- 4. 字幕：SRT + ASS（烧录） + 底部渐变遮罩 ----------
const sorted = timings.slice().sort((a, b) => a.start - b.start)
const srt = sorted.map((t, i) => {
  const end = Math.min(t.end + 0.18, (sorted[i + 1]?.start ?? duration) - 0.04)
  return `${i + 1}\n${srtTime(t.start + 0.04)} --> ${srtTime(Math.max(t.start + 0.5, end))}\n${t.caption}\n`
}).join('\n')
fs.writeFileSync(OUT_SRT, srt, 'utf8')
console.log(`✔ 外挂字幕（SRT）：${OUT_SRT}（${sorted.length} 句）`)

const assHeader = `[Script Info]
Title: 数智江海·工业工作台 功能演示
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.601

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Source Han Sans SC Medium,44,&H00FFFFFF,&H000000FF,&H00101828,&H96000000,0,0,0,0,100,100,0.6,0,1,2.4,1.2,2,110,110,50,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
const assEvents = sorted.map((t, i) => {
  const end = Math.min(t.end + 0.22, (sorted[i + 1]?.start ?? duration) - 0.04)
  const start = t.start + 0.04
  return `Dialogue: 0,${assTime(start)},${assTime(Math.max(start + 0.5, end))},Caption,,0,0,0,,{\\fad(140,120)}${wrapAssText(t.caption)}`
}).join('\n')
const assPath = path.join(WORK, 'subtitles.ass')
fs.writeFileSync(assPath, `${assHeader}${assEvents}\n`, 'utf8')
console.log(`✔ 烧录字幕（ASS）：${assPath}（${sorted.length} 条）`)

const gradientPath = path.join(WORK, 'bottom-gradient.png')
const py = `from PIL import Image\nW,H=1920,200\nimg=Image.new('RGBA',(W,H),(0,0,0,0))\npx=img.load()\nfor y in range(H):\n    t=y/(H-1)\n    a=int(210*(t**1.7))\n    for x in range(W):\n        px[x,y]=(3,10,24,a)\nimg.save(r'''${gradientPath}''')\n`
const grad = spawnSync('python3', ['-c', py], { encoding: 'utf8' })
if (grad.status !== 0 || !fs.existsSync(gradientPath)) console.warn('（跳过渐变遮罩：PIL 不可用）')

// ---------- 5. 原创轻配乐 ----------
function synthesizeMusic(durSec) {
  const frames = Math.ceil(durSec * SR)
  const L = new Float32Array(frames)
  const R = new Float32Array(frames)
  const BPM = 72
  const beat = 60 / BPM
  const chordDur = beat * 4
  const fadeIn = 1.0
  const fadeOut = 1.25
  const overlap = 0.9
  const chords = [
    { bass: 73.42, pad: [146.83, 220.0, 293.66, 369.99], arp: [587.33, 739.99, 880.0, 1174.66] },
    { bass: 61.74, pad: [123.47, 185.0, 246.94, 293.66], arp: [493.88, 587.33, 739.99, 987.77] },
    { bass: 98.0, pad: [196.0, 246.94, 293.66, 392.0], arp: [783.99, 987.77, 1174.66, 1567.98] },
    { bass: 110.0, pad: [164.81, 220.0, 277.18, 329.63], arp: [659.25, 880.0, 1108.73, 1318.51] }
  ]
  const arpPattern = [0, 2, 1, 3, 2, 1, 3, 2]
  const chordCount = Math.ceil((durSec + overlap) / chordDur)
  for (let c = 0; c < chordCount; c++) {
    const chord = chords[c % chords.length]
    const segStart = c * chordDur
    const segLen = chordDur + overlap
    const startSample = Math.round(segStart * SR)
    const segSamples = Math.round(segLen * SR)
    for (let i = 0; i < segSamples; i++) {
      const gf = startSample + i
      if (gf >= frames) break
      const t = i / SR
      const envIn = t < fadeIn ? Math.pow(Math.sin((Math.PI / 2) * (t / fadeIn)), 2) : 1
      const envOut = segLen - t < fadeOut ? Math.pow(Math.sin((Math.PI / 2) * Math.max(0, (segLen - t) / fadeOut)), 2) : 1
      const env = envIn * envOut
      if (env <= 0.0001) continue
      let l = 0
      let r = 0
      for (let v = 0; v < chord.pad.length; v++) {
        const f = chord.pad[v]
        const vibrato = 1 + 0.0018 * Math.sin(2 * Math.PI * 0.13 * t + v)
        const s = (Math.sin(2 * Math.PI * f * t * vibrato) + 0.22 * Math.sin(2 * Math.PI * f * 2 * t)) * 0.052
        const pan = 0.5 + (v % 2 === 0 ? -0.16 : 0.16)
        l += s * Math.cos((pan * Math.PI) / 2)
        r += s * Math.sin((pan * Math.PI) / 2)
      }
      const bass = Math.sin(2 * Math.PI * chord.bass * t) * 0.085
      l += bass * 0.72
      r += bass * 0.72
      L[gf] += l * env
      R[gf] += r * env
    }
    for (let k = 0; k < 8; k++) {
      const t0 = segStart + (k * beat) / 2
      const absSample = Math.round(t0 * SR)
      if (absSample >= frames) break
      const note = chord.arp[arpPattern[k % arpPattern.length]]
      const noteLen = 0.62
      const noteSamples = Math.min(frames - absSample, Math.round(noteLen * SR))
      const pan = k % 2 === 0 ? 0.4 : 0.6
      const gl = Math.cos((pan * Math.PI) / 2)
      const gr = Math.sin((pan * Math.PI) / 2)
      for (let j = 0; j < noteSamples; j++) {
        const t = j / SR
        const env = Math.min(1, t / 0.012) * Math.exp(-t / 0.17)
        const s = (Math.sin(2 * Math.PI * note * t) + 0.25 * Math.sin(2 * Math.PI * note * 2 * t)) * env * 0.05
        L[absSample + j] += s * gl
        R[absSample + j] += s * gr
      }
    }
  }
  let peak = 0
  for (let i = 0; i < frames; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]))
    if (a > peak) peak = a
  }
  const globalFade = 2.5 * SR
  const endFade = 4.0 * SR
  const pcm = Buffer.alloc(frames * BYTES_PER_FRAME)
  const scale = peak > 0.0001 ? 0.62 / peak : 1
  for (let i = 0; i < frames; i++) {
    let g = scale
    if (i < globalFade) g *= i / globalFade
    if (frames - i < endFade) g *= (frames - i) / endFade
    const l = Math.max(-1, Math.min(1, L[i] * g))
    const r = Math.max(-1, Math.min(1, R[i] * g))
    pcm.writeInt16LE(Math.round(l * 32767), i * 4)
    pcm.writeInt16LE(Math.round(r * 32767), i * 4 + 2)
  }
  return pcm
}
const musicWav = path.join(WORK, 'music.wav')
const musicPcm = synthesizeMusic(duration)
writeWav(musicWav, musicPcm)
console.log(`✔ 原创轻配乐合成完成：${musicWav}（${(musicPcm.length / BYTES_PER_FRAME / SR).toFixed(2)}s）`)

// ---------- 6. 响度归一化与混音母带 ----------
function measureVolume(file) {
  const r = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { allowFail: true })
  const s = String(r.stderr || '')
  return { mean: parseFloat((s.match(/mean_volume: (-?[0-9.]+) dB/) || [])[1]), max: parseFloat((s.match(/max_volume: (-?[0-9.]+) dB/) || [])[1]) }
}
function measureLoudness(file) {
  const r = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { allowFail: true })
  const s = String(r.stderr || '')
  const get = (key) => parseFloat((s.match(new RegExp(`"${key}"\\s*:\\s*"(-?[0-9.]+)"`)) || [])[1])
  return { i: get('input_i'), tp: get('input_tp'), lra: get('input_lra') }
}
const rawVoiceLoudness = measureLoudness(voiceWav)
const musicLoudness = measureLoudness(musicWav)
console.log(`原始响度：旁白 ${rawVoiceLoudness.i} LUFS / TP ${rawVoiceLoudness.tp} dBTP / LRA ${rawVoiceLoudness.lra} LU；配乐 ${musicLoudness.i} LUFS / TP ${musicLoudness.tp} dBTP`)
const voiceNormWav = path.join(WORK, 'voice_norm.wav')
run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', voiceWav, '-af', 'loudnorm=I=-16.5:TP=-1.3:LRA=7', '-ar', String(SR), '-ac', String(CH), '-c:a', 'pcm_s16le', voiceNormWav])
const voiceNormLoudness = measureLoudness(voiceNormWav)
console.log(`旁白响度归一化：${voiceNormLoudness.i} LUFS / TP ${voiceNormLoudness.tp} dBTP / LRA ${voiceNormLoudness.lra} LU`)
const targetMasterI = -16.0
const targetMusicI = -33.0
let voiceTrimDb = Math.max(-4, Math.min(4, targetMasterI - voiceNormLoudness.i))
let musicTrimDb = targetMusicI - musicLoudness.i
console.log(`混音增益：旁白 ${voiceTrimDb.toFixed(2)} dB；配乐 ${musicTrimDb.toFixed(2)} dB（约 ${(musicLoudness.i + musicTrimDb).toFixed(1)} LUFS，低于人声约 ${((voiceNormLoudness.i + voiceTrimDb) - (musicLoudness.i + musicTrimDb)).toFixed(1)} dB）`)
function mixMaster(outFile, vTrim, mTrim) {
  run('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error', '-i', voiceNormWav, '-i', musicWav,
    '-filter_complex',
    `[0:a]volume=${vTrim.toFixed(2)}dB[v];[1:a]volume=${mTrim.toFixed(2)}dB[m];[v][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.89:level=disabled,atrim=0:${duration.toFixed(3)}[mix]`,
    '-map', '[mix]', '-ar', String(SR), '-ac', String(CH), '-c:a', 'pcm_s16le', outFile
  ])
}
let masterWav = path.join(WORK, 'master_mix.wav')
mixMaster(masterWav, voiceTrimDb, musicTrimDb)
let masterLoudness = measureLoudness(masterWav)
console.log(`母带响度（首轮）：${masterLoudness.i} LUFS / TP ${masterLoudness.tp} dBTP / LRA ${masterLoudness.lra} LU`)
if (Number.isFinite(masterLoudness.i) && Math.abs(masterLoudness.i - targetMasterI) > 0.4) {
  const adj = Math.max(-2, Math.min(2, targetMasterI - masterLoudness.i))
  const master2 = path.join(WORK, 'master_mix2.wav')
  mixMaster(master2, voiceTrimDb + adj, musicTrimDb + adj)
  const l2 = measureLoudness(master2)
  console.log(`母带微调 ${adj.toFixed(2)} dB → ${l2.i} LUFS / TP ${l2.tp} dBTP / LRA ${l2.lra} LU`)
  voiceTrimDb += adj
  musicTrimDb += adj
  masterWav = master2
  masterLoudness = l2
}
const mixVol = measureVolume(masterWav)
console.log(`母带 volumedetect：mean ${mixVol.mean} dB / max ${mixVol.max} dB`)

// ---------- 7. 烧录字幕 + 封装成片（1080p H.264 30fps + AAC） ----------
// 重要：Playwright recordVideo 生成的 webm 为可变帧率（静态标题卡/片尾卡期间几乎无新帧）。
// 若直接烧录 ASS，静态段落没有人被 libass 处理的新帧，字幕会丢失。因此先归一化为恒定 25fps 中间片，再烧录字幕/遮罩与混音。
const normalized = path.join(WORK, 'normalized-cfr.mp4')
console.log('归一化录屏为恒定 25fps（确保静态标题卡/片尾卡也能烧录字幕）…')
const normArgs = ['-y', '-hide_banner', '-loglevel', 'error', '-i', RAW_VIDEO, '-t', duration.toFixed(3), '-vf', 'fps=25', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', '-r', '25', '-g', '50', normalized]
const tNorm = Date.now()
run('ffmpeg', normArgs, { cwd: WORK, stdio: ['ignore', 'inherit', 'inherit'] })
console.log(`✔ 恒定帧率中间片：${normalized}（${((Date.now() - tNorm) / 1000).toFixed(0)}s）`)

const vf = [
  fs.existsSync(gradientPath)
    ? `[0:v]setsar=1[base];[1:v]format=rgba[grad];[base][grad]overlay=0:880:format=auto[withgrad];[withgrad]ass=subtitles.ass[v]`
    : `[0:v]setsar=1,ass=subtitles.ass[v]`
]
const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', normalized]
if (fs.existsSync(gradientPath)) args.push('-loop', '1', '-i', 'bottom-gradient.png')
args.push('-i', masterWav, '-filter_complex', vf.join(';'), '-map', '[v]', '-map', `${fs.existsSync(gradientPath) ? 2 : 1}:a:0`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-profile:v', 'high', '-level', '4.0', '-pix_fmt', 'yuv420p', '-r', '25', '-g', '50', '-c:a', 'aac', '-b:a', '192k', '-ar', String(SR), '-ac', String(CH), '-t', duration.toFixed(3), '-movflags', '+faststart', '-metadata', 'title=数智江海·工业工作台 V1.0 功能演示（1080P 配音字幕版）', '-metadata:s:a:0', 'language=zho', '-metadata:s:v:0', 'language=zho', OUT_VIDEO)
console.log('正在烧录专业字幕并封装 H.264 成片（1080p / 25fps / CRF18）…')
const tEnc = Date.now()
run('ffmpeg', args, { cwd: WORK, stdio: ['ignore', 'inherit', 'inherit'] })
console.log(`✔ 烧录与封装完成（${((Date.now() - tEnc) / 1000).toFixed(0)}s）`)
const outInfo = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,profile,level,sample_rate,channels,bit_rate', '-of', 'json', OUT_VIDEO]).stdout)
console.log(`✔ 成片输出：${OUT_VIDEO}（${(fs.statSync(OUT_VIDEO).size / 1048576).toFixed(2)} MB）`)
console.log(`  规格：${JSON.stringify(outInfo.streams)}，时长 ${Number(outInfo.format.duration).toFixed(2)}s`)

const report = {
  time: new Date().toISOString(),
  sourceVideo: RAW_VIDEO,
  outputVideo: OUT_VIDEO,
  subtitleSrt: OUT_SRT,
  subtitleAss: assPath,
  voice: narr.voice,
  rate: narr.rate,
  duration: Number(Number(outInfo.format.duration).toFixed(3)),
  fileSizeMB: Number((fs.statSync(OUT_VIDEO).size / 1048576).toFixed(2)),
  content: '数智江海·工业工作台 V1.0 全功能演示（配音 + 烧录专业字幕 + 轻配乐）',
  subtitleStyle: { font: 'Source Han Sans SC Medium', size: 44, render: 'libass burn-in', bottomBand: fs.existsSync(gradientPath), srtLines: sorted.length },
  windows: windowStats,
  sentences: timings,
  volume: {
    rawVoice: rawVoiceLoudness,
    voiceNormalized: voiceNormLoudness,
    music: musicLoudness,
    gainsDb: { voice: Number(voiceTrimDb.toFixed(2)), music: Number(musicTrimDb.toFixed(2)) },
    masterLoudness,
    masterVolumedetect: mixVol
  },
  mediaInfo: outInfo
}
fs.writeFileSync(path.join(__dirname, 'demo-voice-v2-report.json'), JSON.stringify(report, null, 2))
console.log('✔ 报告：e2e/demo-voice-v2-report.json')
