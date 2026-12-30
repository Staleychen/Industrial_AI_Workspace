// 工业 AI 工作台 · 1080P 演示视频配音版生成脚本
// 流程：定位章节时间窗 → edge-tts(神经网络中文解说)逐句合成 → 对齐装配 → 合成原创轻配乐 → 混音母带 → 与视频合成 MP4 + 生成配音字幕 SRT
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WORKSPACE = path.resolve(__dirname, '../..')
const DEMO_DIR = path.resolve(__dirname, '../../demo')
const VIDEO = process.env.DEMO_VIDEO || path.join(DEMO_DIR, '工业AI工作台-功能演示-1080P.mp4')
const OUT_VIDEO = process.env.DEMO_VOICE_OUT || path.join(DEMO_DIR, '工业AI工作台-功能演示-1080P-配音版.mp4')
const OUT_SRT = path.join(DEMO_DIR, '工业AI工作台-功能演示-配音字幕.srt')
const NARRATION_FILE = path.join(__dirname, 'demo-narration.json')
const WORK = process.env.DEMO_VOICE_WORK || '/tmp/zhanlu/demo-voice'
const RAW_DIR = path.join(WORK, 'raw')
const EDGE_TTS = process.env.EDGE_TTS || '/tmp/zhanlu/ttsenv/bin/edge-tts'
const FFMPEG = 'ffmpeg'
const FFPROBE = 'ffprobe'
const SR = 48000
const CH = 2
const BYTES_PER_FRAME = CH * 2

fs.mkdirSync(WORK, { recursive: true })
fs.mkdirSync(RAW_DIR, { recursive: true })
if (!fs.existsSync(VIDEO)) {
  console.error(`找不到视频文件：${VIDEO}`)
  process.exit(1)
}
if (!fs.existsSync(EDGE_TTS)) {
  console.error(`找不到 edge-tts：${EDGE_TTS}（请先安装 edge-tts，或用 EDGE_TTS 环境变量指定路径）`)
  process.exit(1)
}
const narr = JSON.parse(fs.readFileSync(NARRATION_FILE, 'utf8'))

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: opts.binary ? 'buffer' : 'utf8', maxBuffer: 512 * 1024 * 1024, ...opts })
  if (r.error) throw new Error(`执行失败：${cmd} ${r.error.message}`)
  if (opts.allowFail) return r
  if (r.status !== 0) throw new Error(`${cmd} 退出码 ${r.status}：${String(r.stderr || '').slice(-1500)}`)
  return r
}
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function probeDuration(file) {
  const r = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file])
  return Number(String(r.stdout).trim())
}

function detectWindows() {
  const statsFile = path.join(WORK, 'yavg.txt')
  run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', VIDEO, '-vf', `fps=5,scale=160:90,signalstats,metadata=print:file=${statsFile}`, '-an', '-f', 'null', '-'], { stdio: 'ignore' })
  const text = fs.readFileSync(statsFile, 'utf8')
  const samples = []
  let curT = null
  for (const ln of text.split('\n')) {
    const tm = ln.match(/pts_time:([0-9.]+)/)
    if (tm) {
      curT = Number(tm[1])
      continue
    }
    const ym = ln.match(/YAVG=([0-9.]+)/)
    if (ym && curT !== null) {
      samples.push({ t: curT, y: Number(ym[1]) })
      curT = null
    }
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
  const intervals = merged.filter((r) => r[1] - r[0] >= 0.5).map((r) => ({ start: Number(r[0].toFixed(2)), end: Number((r[1] + 0.2).toFixed(2)) }))
  return intervals
}

const duration = probeDuration(VIDEO)
const intervals = detectWindows()
console.log(`视频时长：${duration.toFixed(2)}s；检测到标题/章节/结尾暗场卡片 ${intervals.length} 段：`)
intervals.forEach((v, i) => console.log(`  #${i}  ${v.start.toFixed(2)}s - ${v.end.toFixed(2)}s  (${(v.end - v.start).toFixed(2)}s)`))
if (intervals.length !== 9) {
  throw new Error(`期望检测到 9 段标题/章节/结尾卡片（1 标题 + 7 章节卡 + 1 结尾卡），实际 ${intervals.length} 段，请检查视频或阈值`)
}
const keys = ['title', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'end']
const windows = {
  title: { start: 0, end: intervals[0].end },
  ch1: { start: intervals[0].end, end: intervals[1].start }
}
for (let i = 1; i <= 7; i++) {
  windows[keys[i + 1]] = { start: intervals[i].start, end: intervals[i + 1].start }
}
windows.end = { start: intervals[8].start, end: duration }
console.log('章节时间窗：')
for (const k of keys) console.log(`  ${k.padEnd(6)} ${windows[k].start.toFixed(2).padStart(7)}s → ${windows[k].end.toFixed(2).padStart(7)}s  (${(windows[k].end - windows[k].start).toFixed(2)}s)`)

function clipFile(text) {
  const hash = crypto.createHash('sha1').update(`${narr.voice}|${narr.rate}|${text}`).digest('hex').slice(0, 14)
  return path.join(RAW_DIR, `${hash}.mp3`)
}

const allSentences = []
for (const k of keys) {
  for (const text of narr.windows[k].sentences) allSentences.push({ window: k, text, file: clipFile(text) })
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
      console.log(`  TTS ok [${generated}] ${item.window}: ${item.text.slice(0, 22)}…`)
    } else {
      lastErr = String(res.stderr || res.stdout || res.error || '').slice(-300)
      sleepSync(1500)
    }
  }
  if (!ok) throw new Error(`TTS 合成失败：${item.text.slice(0, 30)}…\n${lastErr}`)
}
console.log(`TTS 完成：新增 ${generated} 条，共 ${allSentences.length} 条（缓存目录 ${RAW_DIR}）`)

function decodePcm(mp3, tempo = 1) {
  const args = ['-v', 'error', '-i', mp3]
  if (tempo > 1.001) args.push('-af', `atempo=${tempo.toFixed(4)}`)
  args.push('-f', 's16le', '-ac', String(CH), '-ar', String(SR), '-')
  const r = run(FFMPEG, args, { binary: true })
  return r.stdout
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

const totalFrames = Math.round(duration * SR)
const fullVoice = Buffer.alloc(totalFrames * BYTES_PER_FRAME)
const timings = []
const windowStats = []
const sceneDir = path.join(WORK, 'scenes')
fs.mkdirSync(sceneDir, { recursive: true })

for (const key of keys) {
  const cfg = narr.windows[key]
  const win = windows[key]
  const startFrame = Math.round(win.start * SR)
  const endFrame = Math.round(win.end * SR)
  const winFrames = endFrame - startFrame
  const files = cfg.sentences.map((text) => clipFile(text))
  let buffers = files.map((f) => decodePcm(f, 1))
  let speechFrames = buffers.reduce((s, b) => s + b.length / BYTES_PER_FRAME, 0)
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
    tempo = Math.min(1.38, Math.max(1.02, speechFrames / Math.max(1, available)))
    buffers = files.map((f) => decodePcm(f, tempo))
    speechFrames = buffers.reduce((s, b) => s + b.length / BYTES_PER_FRAME, 0)
    if (speechFrames > winFrames - leadFrames - Math.round(0.5 * SR) - Math.round(0.25 * SR) * (n - 1)) {
      gapFrames = Math.round(0.25 * SR)
      tailFrames = Math.round(0.5 * SR)
    }
  }
  const needed = leadFrames + speechFrames + gapFrames * (n - 1) + tailFrames
  if (needed > winFrames) {
    throw new Error(`窗口 ${key} 旁白超长：需要 ${(needed / SR).toFixed(2)}s，窗口仅 ${(winFrames / SR).toFixed(2)}s（tempo=${tempo.toFixed(3)}），请精简文案`)
  }
  const winBuf = Buffer.alloc(winFrames * BYTES_PER_FRAME)
  let cursor = leadFrames
  for (let i = 0; i < n; i++) {
    const frames = buffers[i].length / BYTES_PER_FRAME
    buffers[i].copy(winBuf, cursor * BYTES_PER_FRAME)
    const absStart = startFrame / SR + cursor / SR
    const absEnd = absStart + frames / SR
    timings.push({ window: key, index: i, text: cfg.sentences[i], start: Number(absStart.toFixed(3)), end: Number(absEnd.toFixed(3)), tempo: Number(tempo.toFixed(3)) })
    cursor += frames + gapFrames
  }
  const speechEndInWindow = (cursor - gapFrames) / SR
  windowStats.push({
    window: key,
    start: win.start,
    end: win.end,
    duration: Number((winFrames / SR).toFixed(2)),
    sentences: n,
    tempo: Number(tempo.toFixed(3)),
    speechEnd: Number(speechEndInWindow.toFixed(2)),
    tailSilence: Number(((winFrames / SR) - speechEndInWindow).toFixed(2))
  })
  winBuf.copy(fullVoice, startFrame * BYTES_PER_FRAME)
  writeWav(path.join(sceneDir, `${key}.wav`), winBuf)
  console.log(`  ${key.padEnd(6)} 窗口 ${(winFrames / SR).toFixed(1)}s · ${n} 句 · tempo ${tempo.toFixed(2)} · 旁白结束于 +${speechEndInWindow.toFixed(1)}s`)
}
const voiceWav = path.join(WORK, 'voice.wav')
writeWav(voiceWav, fullVoice)
console.log(`✔ 旁白装配完成：${voiceWav}（${(fullVoice.length / BYTES_PER_FRAME / SR).toFixed(2)}s）`)

function srtTime(t) {
  const ms = Math.round(t * 1000)
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const r = ms % 1000
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`
}
const srt = timings
  .slice()
  .sort((a, b) => a.start - b.start)
  .map((t, i) => `${i + 1}\n${srtTime(t.start)} --> ${srtTime(t.end)}\n${t.text}\n`)
  .join('\n')
fs.writeFileSync(OUT_SRT, srt, 'utf8')
console.log(`✔ 配音字幕：${OUT_SRT}（${timings.length} 句）`)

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

function measureVolume(file) {
  const r = run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { allowFail: true })
  const s = String(r.stderr || '')
  const mean = parseFloat((s.match(/mean_volume: (-?[0-9.]+) dB/) || [])[1])
  const max = parseFloat((s.match(/max_volume: (-?[0-9.]+) dB/) || [])[1])
  return { mean, max }
}
function measureLoudness(file) {
  const r = run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { allowFail: true })
  const s = String(r.stderr || '')
  const get = (key) => parseFloat((s.match(new RegExp(`"${key}"\\s*:\\s*"(-?[0-9.]+)"`)) || [])[1])
  return { i: get('input_i'), tp: get('input_tp'), lra: get('input_lra') }
}
const rawVoiceLoudness = measureLoudness(voiceWav)
const musicLoudness = measureLoudness(musicWav)
console.log(`原始响度：旁白 ${rawVoiceLoudness.i} LUFS / TP ${rawVoiceLoudness.tp} dBTP / LRA ${rawVoiceLoudness.lra} LU；配乐 ${musicLoudness.i} LUFS / TP ${musicLoudness.tp} dBTP`)

const voiceNormWav = path.join(WORK, 'voice_norm.wav')
run(FFMPEG, [
  '-y', '-hide_banner', '-loglevel', 'error',
  '-i', voiceWav, '-af', 'loudnorm=I=-16.5:TP=-1.3:LRA=7',
  '-ar', String(SR), '-ac', String(CH), '-c:a', 'pcm_s16le', voiceNormWav
])
const voiceNormLoudness = measureLoudness(voiceNormWav)
console.log(`旁白响度归一化：${voiceNormLoudness.i} LUFS / TP ${voiceNormLoudness.tp} dBTP / LRA ${voiceNormLoudness.lra} LU`)

const targetMasterI = -16.0
const targetMusicI = -33.0
let voiceTrimDb = Math.max(-4, Math.min(4, targetMasterI - voiceNormLoudness.i))
let musicTrimDb = targetMusicI - musicLoudness.i
console.log(`混音增益：旁白 ${voiceTrimDb.toFixed(2)} dB（约 ${(voiceNormLoudness.i + voiceTrimDb).toFixed(1)} LUFS）；配乐 ${musicTrimDb.toFixed(2)} dB（约 ${(musicLoudness.i + musicTrimDb).toFixed(1)} LUFS，低于人声约 ${((voiceNormLoudness.i + voiceTrimDb) - (musicLoudness.i + musicTrimDb)).toFixed(1)} dB）`)

function mixMaster(outFile, vTrim, mTrim) {
  run(FFMPEG, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', voiceNormWav, '-i', musicWav,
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

fs.mkdirSync(path.dirname(OUT_VIDEO), { recursive: true })
run(FFMPEG, [
  '-y', '-hide_banner', '-loglevel', 'error',
  '-i', VIDEO, '-i', masterWav,
  '-map', '0:v:0', '-map', '1:a:0',
  '-c:v', 'copy',
  '-c:a', 'aac', '-b:a', '192k', '-ar', String(SR), '-ac', String(CH),
  '-shortest', '-movflags', '+faststart',
  '-metadata', 'title=工业 AI 工作台 V1.0 功能演示（1080P 配音版）',
  '-metadata:s:a:0', 'language=zho', '-metadata:s:v:0', 'language=zho',
  OUT_VIDEO
])
const outInfo = JSON.parse(
  run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,sample_rate,channels', '-of', 'json', OUT_VIDEO]).stdout
)
console.log(`✔ 配音版输出：${OUT_VIDEO}（${(fs.statSync(OUT_VIDEO).size / 1048576).toFixed(2)} MB）`)
console.log(`  规格：${JSON.stringify(outInfo.streams)}，时长 ${Number(outInfo.format.duration).toFixed(2)}s`)
const report = {
  time: new Date().toISOString(),
  sourceVideo: VIDEO,
  outputVideo: OUT_VIDEO,
  subtitleSrt: OUT_SRT,
  voice: narr.voice,
  rate: narr.rate,
  duration: Number(Number(outInfo.format.duration).toFixed(3)),
  fileSizeMB: Number((fs.statSync(OUT_VIDEO).size / 1048576).toFixed(2)),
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
fs.writeFileSync(path.join(__dirname, 'demo-voice-report.json'), JSON.stringify(report, null, 2))
console.log('✔ 报告：e2e/demo-voice-report.json')
