// 数智江海·工业工作台 · 演示视频 v2 封面与章节速览生成
// 读取 e2e/demo-voice-v2-report.json 的章节时间窗，从成片抽帧并拼版（PIL）
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEMO_DIR = path.resolve(__dirname, '../../demo')
const WORK = process.env.DEMO_V2_WORK || '/tmp/zhanlu/demo-v2'
const REPORT = path.join(__dirname, 'demo-voice-v2-report.json')
const VIDEO = process.env.DEMO_FINAL_OUT || path.join(DEMO_DIR, '数智江海·工业工作台-功能演示-1080P.mp4')
const COVER = process.env.DEMO_FINAL_COVER || path.join(DEMO_DIR, '数智江海·工业工作台-功能演示-封面.png')
const SHEET = process.env.DEMO_FINAL_SHEET || path.join(DEMO_DIR, '数智江海·工业工作台-功能演示-章节速览.png')
const FRAMES_DIR = path.join(WORK, 'sheet-frames')

if (!fs.existsSync(REPORT)) throw new Error(`缺少配音报告：${REPORT}（请先运行 demo-voice-v2.mjs）`)
if (!fs.existsSync(VIDEO)) throw new Error(`缺少成片：${VIDEO}`)
const report = JSON.parse(fs.readFileSync(REPORT, 'utf8'))
const windows = report.windows || []
const byKey = Object.fromEntries(windows.map((w) => [w.window, w]))
fs.mkdirSync(FRAMES_DIR, { recursive: true })

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(String(r.stderr || '').slice(-800))
}

function extract(t, out) {
  ffmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-ss', Number(t).toFixed(2), '-i', VIDEO, '-frames:v', '1', '-q:v', '1', out])
}

// 封面：片头标题卡中段（避开旁白字幕起点）
const title = byKey.title || { start: 0, end: 8 }
const coverT = Math.min(title.start + 1.15, Math.max(title.start + 0.6, title.end - 2.2))
extract(coverT, COVER)
console.log(`✔ 封面：${COVER}（t=${coverT.toFixed(2)}s）`)

const LABELS = {
  title: '片头 · 数智江海·工业工作台 V1.0',
  ch1: '第 1 章 · 统一入口与角色工作台',
  ch2: '第 2 章 · 超级管理员与账号管理',
  ch3: '第 3 章 · AI 对话 · 跨系统数据问答',
  ch4: '第 4 章 · 智能体中心 · 去使用与对话创建',
  ch5: '第 5 章 · 技能中心 · 创建、导入与上架',
  ch6: '第 6 章 · 企业系统集群',
  ch7: '第 7 章 · 连接与模型 · 综合调度',
  ch8: '第 8 章 · AI 对话 · Codex 闭环',
  ch9: '第 9 章 · 任务与受控审批闭环',
  ch10: '第 10 章 · 能力全景 · 从应用到治理',
  end: '片尾 · 全功能演示结束'
}
const keys = ['title', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9', 'ch10', 'end']
const frameFiles = []
for (const k of keys) {
  const w = byKey[k] || { start: 0, end: 5 }
  const t = Math.min(w.start + 1.05, Math.max(w.start + 0.4, w.end - 0.8))
  const f = path.join(FRAMES_DIR, `${k}.png`)
  extract(t, f)
  frameFiles.push({ key: k, file: f, label: LABELS[k] || k, t })
}
console.log(`✔ 章节抽帧：${frameFiles.length} 张（${FRAMES_DIR}）`)

const fontFile = String(spawnSync('fc-match', ['-f', '%{file}', 'Source Han Sans SC Medium'], { encoding: 'utf8' }).stdout || '').trim()
const py = `
from PIL import Image, ImageDraw, ImageFont
import os, json
frames = json.loads(r'''${JSON.stringify(frameFiles)}''')
font_file = r'''${fontFile}'''
W, H = 1920, 1088
bg = (6, 16, 34)
img = Image.new('RGB', (W, H), bg)
d = ImageDraw.Draw(img)
# 顶部标题栏
try:
    f_title = ImageFont.truetype(font_file, 38)
    f_sub = ImageFont.truetype(font_file, 20)
    f_cap = ImageFont.truetype(font_file, 21)
except Exception:
    f_title = f_sub = f_cap = ImageFont.load_default()
d.text((34, 24), '数智江海·工业工作台 V1.0 全功能演示 · 章节速览', font=f_title, fill=(240, 247, 255))
sub_text = '11 套企业系统 · 6 大调度场景 · 智能体与技能工坊'
try:
    sub_w = d.textsize(sub_text, font=f_sub)[0]
except Exception:
    sub_w = 420
d.text((W - 34 - sub_w, 38), sub_text, font=f_sub, fill=(140, 190, 255))
# 4 x 3 网格
cols, rows = 4, 3
margin_x, top, gap_x, gap_y = 30, 92, 20, 18
tw = (W - margin_x * 2 - gap_x * (cols - 1)) // cols
th = tw * 9 // 16
cap_h = 36
for i, fr in enumerate(frames):
    r, c = divmod(i, cols)
    x = margin_x + c * (tw + gap_x)
    y = top + r * (th + cap_h + gap_y)
    im = Image.open(fr['file']).convert('RGB').resize((tw, th), Image.LANCZOS)
    img.paste(im, (x, y))
    d.rectangle([x - 1, y - 1, x + tw, y + th], outline=(38, 80, 140), width=1)
    d.text((x + 4, y + th + 6), fr['label'], font=f_cap, fill=(214, 232, 255))
os.makedirs(os.path.dirname(r'''${SHEET}'''), exist_ok=True)
img.save(r'''${SHEET}''', optimize=True)
print('sheet ok', img.size)
`
const r = spawnSync('python3', ['-c', py], { encoding: 'utf8' })
if (r.status !== 0) throw new Error(`章节速览生成失败：${r.stderr || r.stdout}`)
console.log(`✔ 章节速览：${SHEET}（${r.stdout.trim()}）`)
const summary = {
  time: new Date().toISOString(),
  cover: COVER, coverTime: Number(coverT.toFixed(2)),
  sheet: SHEET, sheetFrames: frameFiles.map((f) => ({ key: f.key, label: f.label, time: Number(f.t.toFixed(2)) }))
}
fs.writeFileSync(path.join(__dirname, 'demo-assets-v2-report.json'), JSON.stringify(summary, null, 2))
console.log('✔ 报告：e2e/demo-assets-v2-report.json')
