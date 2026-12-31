#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import readline from 'node:readline'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')
const LAUNCHER_DIR = path.join(ROOT, '.launcher')
const STATE_FILE = path.join(LAUNCHER_DIR, 'state.json')
const LOG_FILE = path.join(LAUNCHER_DIR, 'server.log')
const WEB_LOG_FILE = path.join(LAUNCHER_DIR, 'web.log')
const SERVER_ENTRY = path.join(ROOT, 'server', 'src', 'index.js')
const WEB_DIR = path.join(ROOT, 'web')
const DIST_INDEX = path.join(WEB_DIR, 'dist', 'index.html')
const SH_WRAPPER = path.join(__dirname, 'workbench-launcher.sh')
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm'

const rawArgs = process.argv.slice(2)
const VALUE_OPTS = new Set(['-p', '--port', '--web-port', '-n', '--lines'])
let command = ''
for (let i = 0; i < rawArgs.length; i++) {
  const a = rawArgs[i]
  if (VALUE_OPTS.has(a)) {
    i++
    continue
  }
  if (a.startsWith('-')) continue
  command = a
  break
}
if (!command) command = 'help'

function flag(...names) {
  return names.some((n) => rawArgs.includes(n))
}
function option(names, fallback) {
  for (const n of names) {
    const i = rawArgs.indexOf(n)
    if (i >= 0 && rawArgs[i + 1] !== undefined) return rawArgs[i + 1]
    const hit = rawArgs.find((a) => a.startsWith(`${n}=`))
    if (hit) return hit.slice(n.length + 1)
  }
  return fallback
}

const port = Number(option(['-p', '--port'], process.env.WB_PORT || process.env.PORT || '8787'))
const webPort = Number(option(['--web-port'], process.env.WB_WEB_PORT || '5173'))
const modeDev = flag('--dev')
const noBrowser = flag('--no-browser', '--no-open') || process.env.WB_NO_BROWSER === '1'
const noBuild = flag('--no-build')
const forceBuild = flag('--force-build')
const assumeYes = flag('-y', '--yes')
const followLogs = flag('-f', '--follow')
const logLines = Number(option(['-n', '--lines'], '80'))

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
function assertPort(value, label) {
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${label}无效：${value}（应为 1-65535 的整数）`)
  }
}
function ensureLauncherDir() {
  fs.mkdirSync(LAUNCHER_DIR, { recursive: true })
}
function checkNode() {
  const [major, minor] = process.versions.node.split('.').map((x) => Number(x))
  if (major < 22 || (major === 22 && minor < 13)) {
    throw new Error(`需要 Node.js 22.13 或更高版本（当前 ${process.versions.node}），后端依赖免实验标志的 node:sqlite`)
  }
}
function isAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}
function isExpectedProcess(pid, kind = 'server', webPort = null) {
  if (!pid || !isAlive(pid)) return false
  if (process.platform !== 'linux') return true
  try {
    const raw = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8')
    const cmd = raw.replace(/\0/g, ' ')
    if (kind === 'web') {
      const looksWeb = cmd.includes('vite') || (cmd.includes('npm') && cmd.includes('run dev')) || cmd.includes('/web/')
      const portOk = !webPort || cmd.includes(String(webPort)) || cmd.includes(`--port ${webPort}`) || cmd.includes('vite')
      return /vite|npm|node/.test(cmd) && looksWeb && portOk
    }
    return cmd.includes('server/src/index.js') || cmd.includes('workbench-launcher')
  } catch {
    return false
  }
}
function rotateLogIfNeeded(file, maxBytes = 5 * 1024 * 1024) {
  try {
    if (!fs.existsSync(file)) return
    const size = fs.statSync(file).size
    if (size <= maxBytes) return
    const backup = `${file}.1`
    try {
      fs.rmSync(backup, { force: true })
    } catch {
      // ignore
    }
    fs.renameSync(file, backup)
  } catch {
    // ignore
  }
}
function spawnEnv(extra = {}) {
  const env = { ...process.env, ...extra }
  if (!env.WB_DB && process.env.WB_DB) env.WB_DB = process.env.WB_DB
  return env
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return null
  }
}
function writeState(state) {
  ensureLauncherDir()
  fs.writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`)
}
function clearState() {
  try {
    fs.rmSync(STATE_FILE, { force: true })
  } catch {
    // ignore
  }
}
function tailLines(file, n = 60) {
  if (!file || !fs.existsSync(file)) return '（暂无日志文件）'
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
  if (lines.length && lines[lines.length - 1] === '') lines.pop()
  const count = Number.isFinite(n) && n > 0 ? n : 60
  return lines.slice(Math.max(0, lines.length - count)).join('\n') || '（日志为空）'
}
function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds))
  if (s < 60) return `${s} 秒`
  if (s < 3600) return `${Math.floor(s / 60)} 分 ${s % 60} 秒`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${h} 小时 ${m} 分`
}
async function fetchHealth(p, timeout = 1500) {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeout)
    const res = await fetch(`http://127.0.0.1:${p}/api/health`, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = await res.json()
    return data && data.service === 'industrial-workbench-server' ? data : null
  } catch {
    return null
  }
}
async function fetchHttpStatus(url, timeout = 1500) {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeout)
    const res = await fetch(url, { signal: ctrl.signal })
    clearTimeout(timer)
    return res.status
  } catch {
    return 0
  }
}
function portInUse(p) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', (e) => resolve(e.code === 'EADDRINUSE'))
    server.once('listening', () => server.close(() => resolve(false)))
    server.listen(p, '0.0.0.0')
  })
}
function commandExists(cmd) {
  const probe = process.platform === 'win32' ? 'where' : 'which'
  const res = spawnSync(probe, [cmd], { stdio: 'ignore' })
  return res.status === 0
}
function browserLaunchEnv() {
  const env = { ...process.env }
  if (process.platform === 'linux') {
    // 部分 Linux 桌面（如统信 UOS）中，浏览器若由开机门户脚本等最小环境启动，会缺少 fcitx 输入法环境变量，
    // 导致搜狗等中文输入法在该浏览器进程内全部失效。启动器主动补齐，已存在的用户环境变量优先。
    const fcitx = commandExists('fcitx-remote') || commandExists('fcitx5-remote') || commandExists('fcitx')
    if (fcitx) {
      env.GTK_IM_MODULE = env.GTK_IM_MODULE || 'fcitx'
      env.QT_IM_MODULE = env.QT_IM_MODULE || 'fcitx'
      env.XMODIFIERS = env.XMODIFIERS || '@im=fcitx'
      env.INPUT_METHOD = env.INPUT_METHOD || 'fcitx'
      env.CLUTTER_IM_MODULE = env.CLUTTER_IM_MODULE || 'fcitx'
      env.SDL_IM_MODULE = env.SDL_IM_MODULE || 'fcitx'
    }
  }
  return env
}
function openBrowser(url) {
  try {
    if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref()
      return true
    }
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
      return true
    }
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false
    const env = browserLaunchEnv()
    const direct = [
      process.env.WB_BROWSER_BIN,
      '/usr/share/browser/browser',
      '/opt/apps/org.deepin.browser/files/org.deepin.browser',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser'
    ].filter((p) => p && fs.existsSync(p))
    for (const bin of direct) {
      try {
        const args = bin.includes('/usr/share/browser/browser') ? ['--use-angle=gl', '--enable-gpu-compositing', '--new-window', url] : ['--new-window', url]
        const child = spawn(bin, args, { detached: true, stdio: 'ignore', env })
        child.on('error', () => {})
        child.unref()
        return true
      } catch {
        // try next
      }
    }
    for (const [cmd, args] of [
      ['xdg-open', [url]],
      ['gio', ['open', url]]
    ]) {
      if (!commandExists(cmd)) continue
      const child = spawn(cmd, args, { detached: true, stdio: 'ignore', env })
      child.on('error', () => {})
      child.unref()
      return true
    }
    return false
  } catch {
    return false
  }
}
function runNpm(cwd, npmArgs, capture = false) {
  const res = spawnSync(NPM, npmArgs, {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    shell: process.platform === 'win32'
  })
  if (res.error) throw new Error(`无法执行 npm：${res.error.message}`)
  return res
}
function ensureWebDependencies() {
  if (fs.existsSync(path.join(WEB_DIR, 'node_modules'))) return
  console.log(`… 未检测到前端依赖，正在执行 npm install（首次需要网络）...`)
  const res = runNpm(WEB_DIR, ['install', '--no-audit', '--no-fund'])
  if (res.status !== 0) throw new Error(`前端依赖安装失败，请进入 ${WEB_DIR} 手动执行 npm install 后重试`)
}
function ensureServerDependencies() {
  const serverDir = path.join(ROOT, 'server')
  if (fs.existsSync(path.join(serverDir, 'node_modules'))) return
  console.log(`… 未检测到后端依赖，正在执行 npm install（首次需要网络）...`)
  const res = runNpm(serverDir, ['install', '--no-audit', '--no-fund'])
  if (res.status !== 0) throw new Error(`后端依赖安装失败，请进入 ${serverDir} 手动执行 npm install 后重试`)
}
function newestMtime(target) {
  let stat
  try {
    stat = fs.statSync(target)
  } catch {
    return 0
  }
  if (stat.isFile()) return stat.mtimeMs
  let max = 0
  for (const ent of fs.readdirSync(target, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name.startsWith('.')) continue
    max = Math.max(max, newestMtime(path.join(target, ent.name)))
  }
  return max
}
function buildReason() {
  if (!fs.existsSync(DIST_INDEX)) return 'web/dist 不存在'
  const distTime = fs.statSync(DIST_INDEX).mtimeMs
  let srcTime = newestMtime(path.join(WEB_DIR, 'src'))
  const publicDir = path.join(WEB_DIR, 'public')
  if (fs.existsSync(publicDir)) srcTime = Math.max(srcTime, newestMtime(publicDir))
  for (const f of ['index.html', 'package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json']) {
    const p = path.join(WEB_DIR, f)
    if (fs.existsSync(p)) srcTime = Math.max(srcTime, fs.statSync(p).mtimeMs)
  }
  if (srcTime > distTime) return '前端源码/资源有更新'
  return ''
}
function buildWeb() {
  if (noBuild) {
    if (!fs.existsSync(DIST_INDEX)) {
      throw new Error('指定了 --no-build，但 web/dist 不存在；请先执行 npm --prefix web run build')
    }
    console.log('• 使用已有 web/dist（--no-build）')
    return
  }
  const reason = forceBuild ? '强制构建' : buildReason()
  if (!reason) return
  ensureWebDependencies()
  console.log(`… 正在构建前端（${reason}）...`)
  const res = runNpm(WEB_DIR, ['run', 'build'], true)
  if (res.status !== 0) {
    const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim().split(/\r?\n/)
    console.error(out.slice(-25).join('\n'))
    throw new Error('前端构建失败，请先修复构建错误（可进入 web 目录执行 npm run build 查看完整输出）')
  }
  console.log('✔ 前端构建完成（web/dist）')
}
function spawnDetachedNode(args, { cwd = ROOT, env = process.env, logFile = LOG_FILE, banner = '' } = {}) {
  ensureLauncherDir()
  rotateLogIfNeeded(logFile)
  const fd = fs.openSync(logFile, 'a')
  if (banner) fs.writeSync(fd, `\n[launcher] ${new Date().toISOString()} ${banner}\n`)
  const child = spawn(process.execPath, args, {
    cwd,
    env,
    detached: true,
    stdio: ['ignore', fd, fd]
  })
  child.unref()
  fs.closeSync(fd)
  return child
}
function spawnDetachedCommand(cmd, args, { cwd = ROOT, env = process.env, logFile = WEB_LOG_FILE, banner = '' } = {}) {
  ensureLauncherDir()
  rotateLogIfNeeded(logFile)
  const fd = fs.openSync(logFile, 'a')
  if (banner) fs.writeSync(fd, `\n[launcher] ${new Date().toISOString()} ${banner}\n`)
  const child = spawn(cmd, args, {
    cwd,
    env,
    detached: true,
    stdio: ['ignore', fd, fd],
    shell: process.platform === 'win32'
  })
  child.unref()
  fs.closeSync(fd)
  return child
}
async function waitHealthy(p, pid, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (pid && !isAlive(pid)) return false
    const health = await fetchHealth(p, 1200)
    if (health) return true
    await sleep(300)
  }
  return false
}
async function waitHttp(url, pid, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (pid && !isAlive(pid)) return false
    const status = await fetchHttpStatus(url, 1200)
    if (status >= 200 && status < 500) return true
    await sleep(300)
  }
  return false
}

function printHelp() {
  console.log(`数智江海·工业工作台 · 启动器

用法: workbench-launcher <命令> [选项]

命令:
  start               启动工作台（默认生产模式：需要时自动构建前端 + 启动单口服务，并打开浏览器）
  stop                停止由启动器启动的工作台
  restart             重启
  status              查看运行状态（PID / 端口 / 健康检查 / 日志位置）
  open                在浏览器打开工作台
  logs                查看后端日志（-f 持续跟踪，-n 指定行数）
  reset               重置演示数据（默认需确认，--yes 跳过）
  install-desktop     安装 Linux 桌面/应用菜单启动入口（双击即可启动）
  uninstall-desktop   移除桌面启动入口
  help                显示本帮助

选项:
  -p, --port <端口>      后端端口（默认 8787；可用环境变量 WB_PORT）
  --web-port <端口>      开发模式 Vite 端口（默认 5173）
  --dev                  开发模式：同时启动 Vite 热更新前端 + 后端
  --no-browser           启动后不自动打开浏览器
  --no-build             跳过前端构建（要求 web/dist 已存在）
  --force-build          强制重新构建前端
  -n, --lines <行数>     logs 显示多少行（默认 80）
  -f, --follow           logs 持续跟踪（Ctrl+C 退出）
  -y, --yes              reset 跳过确认
  -h, --help             显示帮助

示例:
  ./launcher/workbench-launcher.sh start
  ./launcher/workbench-launcher.sh start --dev
  ./launcher/workbench-launcher.sh start --port 8899 --no-browser
  ./launcher/workbench-launcher.sh status
  ./launcher/workbench-launcher.sh logs -f
  ./launcher/workbench-launcher.sh stop
  ./launcher/workbench-launcher.sh install-desktop
`)
}

function printStarted(state, opened) {
  const url = state.url
  console.log('')
  console.log('数智江海·工业工作台已启动')
  console.log(`  地址          ${url}`)
  console.log(`  模式          ${state.mode === 'dev' ? '开发模式（Vite 热更新 + 后端）' : '生产模式（单口静态托管 web/dist）'}`)
  console.log(`  PID           ${state.pid}${state.pidWeb ? `（后端 ${state.pid} / 前端 ${state.pidWeb}）` : ''}`)
  console.log(`  日志          ${state.log}${state.webLog ? `\n  前端日志      ${state.webLog}` : ''}`)
  console.log('  登录方式      选择账号并输入密码；首次生产启动若未设置 INITIAL_PASSWORD，初始密码见 server/data/initial-admin-password.txt（0600）')
  console.log('')
  console.log(`  查看状态: launcher/workbench-launcher.sh status`)
  console.log(`  停止服务: launcher/workbench-launcher.sh stop`)
  console.log('')
  if (noBrowser) {
    console.log('（--no-browser 已指定，未自动打开浏览器；请手动复制上面的地址）')
  } else if (opened) {
    console.log('已尝试在浏览器中打开工作台')
  } else {
    console.log('未检测到图形桌面环境或无法调用浏览器，请手动复制上面的地址到浏览器打开')
  }
}

async function cmdStart() {
  assertPort(port, '端口')
  if (modeDev) assertPort(webPort, '前端端口')
  const existing = readState()
  if (existing) {
    const health = await fetchHealth(existing.port)
    const serverOk = isAlive(existing.pid) && isExpectedProcess(existing.pid, 'server')
    const webOk = !existing.pidWeb || (isAlive(existing.pidWeb) && isExpectedProcess(existing.pidWeb, 'web', existing.webPort) && (await fetchHttpStatus(`http://127.0.0.1:${existing.webPort}/`, 1200)) > 0)
    if (serverOk && health && webOk) {
      console.log(`工作台已在运行：${existing.url}（PID ${existing.pid}，${existing.mode === 'dev' ? '开发模式' : '生产模式'}）`)
      if (!noBrowser) {
        const opened = openBrowser(existing.url)
        console.log(opened ? '已在浏览器中打开' : '未检测到图形桌面环境，请手动复制地址打开')
      }
      return
    }
    if (isAlive(existing.pid) && isExpectedProcess(existing.pid, 'server')) {
      throw new Error(`检测到启动器记录的进程（PID ${existing.pid}）仍在，但健康检查未通过；请先执行 stop 或查看 logs`)
    }
    clearState()
  }
  const runningOutside = await fetchHealth(port)
  if (runningOutside) {
    console.log(`端口 ${port} 上已有数智江海·工业工作台在运行（非本启动器启动）：http://127.0.0.1:${port}/`)
    if (!noBrowser) {
      const opened = openBrowser(`http://127.0.0.1:${port}/`)
      console.log(opened ? '已在浏览器中打开' : '未检测到图形桌面环境，请手动复制地址打开')
    }
    return
  }
  if (await portInUse(port)) {
    throw new Error(`端口 ${port} 已被其他程序占用，请用 --port 指定其它端口（例如 --port 8899）`)
  }
  let state
  if (modeDev) {
    state = await startDevMode()
  } else {
    state = await startProdMode()
  }
  const opened = noBrowser ? false : openBrowser(state.url)
  printStarted(state, opened)
}

async function startProdMode() {
  ensureServerDependencies()
  buildWeb()
  const child = spawnDetachedNode([SERVER_ENTRY], {
    env: spawnEnv({ PORT: String(port), NODE_ENV: 'production' }),
    logFile: LOG_FILE,
    banner: `start prod mode port=${port}`
  })
  const state = {
    pid: child.pid,
    pidWeb: null,
    port,
    webPort: null,
    mode: 'prod',
    startedAt: new Date().toISOString(),
    log: LOG_FILE,
    webLog: null,
    url: `http://127.0.0.1:${port}/`
  }
  writeState(state)
  const ok = await waitHealthy(port, child.pid, 40000)
  if (!ok) {
    clearState()
    try {
      terminate(child.pid)
    } catch {
      // ignore
    }
    throw new Error(`服务启动失败或健康检查超时。\n最近日志：\n${tailLines(LOG_FILE, 25)}`)
  }
  return state
}

async function startDevMode() {
  ensureServerDependencies()
  ensureWebDependencies()
  if (await portInUse(webPort)) {
    throw new Error(`前端端口 ${webPort} 已被占用，请用 --web-port 指定其它端口`)
  }
  const serverChild = spawnDetachedNode([SERVER_ENTRY], {
    env: spawnEnv({ PORT: String(port), NODE_ENV: 'development' }),
    logFile: LOG_FILE,
    banner: `start dev mode backend port=${port}`
  })
  const webChild = spawnDetachedCommand(
    NPM,
    ['run', 'dev', '--', '--port', String(webPort), '--host', '127.0.0.1'],
    {
      cwd: WEB_DIR,
      env: spawnEnv({ WB_API_TARGET: `http://127.0.0.1:${port}` }),
      logFile: WEB_LOG_FILE,
      banner: `start dev mode vite port=${webPort} -> api ${port}`
    }
  )
  const state = {
    pid: serverChild.pid,
    pidWeb: webChild.pid,
    port,
    webPort,
    mode: 'dev',
    startedAt: new Date().toISOString(),
    log: LOG_FILE,
    webLog: WEB_LOG_FILE,
    url: `http://127.0.0.1:${webPort}/`
  }
  writeState(state)
  const okServer = await waitHealthy(port, serverChild.pid, 30000)
  const okWeb = okServer && (await waitHttp(`http://127.0.0.1:${webPort}/`, webChild.pid, 45000))
  if (!okServer || !okWeb) {
    clearState()
    terminate(serverChild.pid)
    terminate(webChild.pid)
    throw new Error(`开发模式启动失败（后端${okServer ? '正常' : '失败'} / 前端${okWeb ? '正常' : '失败'}）。\n后端日志：\n${tailLines(LOG_FILE, 15)}\n前端日志：\n${tailLines(WEB_LOG_FILE, 20)}`)
  }
  return state
}

function terminate(pid, signal = 'SIGTERM') {
  if (!pid) return
  try {
    if (process.platform !== 'win32') process.kill(-pid, signal)
    else process.kill(pid, signal)
  } catch {
    try {
      process.kill(pid, signal)
    } catch {
      // ignore
    }
  }
}
async function waitDead(pid, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return true
    await sleep(150)
  }
  return !isAlive(pid)
}

async function cmdStop() {
  const state = readState()
  if (!state) {
    const health = await fetchHealth(port)
    if (health) {
      console.log(`端口 ${port} 上有数智江海·工业工作台在运行，但不是由本启动器启动的，无法自动停止。`)
      console.log(`请手动结束对应进程，或直接使用该服务的原有管理方式。`)
    } else {
      console.log('当前没有由启动器启动的工作台实例。')
    }
    return
  }
  const serverPids = state.pid && isAlive(state.pid) && isExpectedProcess(state.pid, 'server') ? [state.pid] : []
  const webPids = state.pidWeb && isAlive(state.pidWeb) && isExpectedProcess(state.pidWeb, 'web', state.webPort) ? [state.pidWeb] : []
  const alive = [...serverPids, ...webPids]
  if (!alive.length) {
    clearState()
    console.log('工作台已停止（清理了过期的状态记录；为保护系统未终止无法确认为工作台的进程）。')
    return
  }
  for (const pid of alive) terminate(pid)
  for (const pid of alive) {
    const dead = await waitDead(pid, 4000)
    if (!dead) {
      terminate(pid, 'SIGKILL')
      await waitDead(pid, 2000)
    }
  }
  clearState()
  console.log(`已停止数智江海·工业工作台（PID ${alive.join(' / ')}）`)
}

async function cmdRestart() {
  await cmdStop()
  await sleep(400)
  const still = await fetchHealth(port)
  if (still) {
    throw new Error(`端口 ${port} 上仍有工作台实例在运行（非启动器托管或未能停止），无法自动重启；请先手动停止后重试`)
  }
  await cmdStart()
}

async function cmdStatus() {
  assertPort(port, '端口')
  const state = readState()
  if (state) {
    const health = await fetchHealth(state.port)
    const alive = isAlive(state.pid) && isExpectedProcess(state.pid, 'server')
    console.log(`模式: ${state.mode === 'dev' ? '开发模式（Vite + 后端）' : '生产模式（单口静态托管）'}`)
    console.log(`地址: ${state.url}`)
    const webAlive = !state.pidWeb || (isAlive(state.pidWeb) && isExpectedProcess(state.pidWeb, 'web', state.webPort) && (await fetchHttpStatus(`http://127.0.0.1:${state.webPort}/`, 1200)) > 0)
    if (alive && health && !webAlive) {
      console.log(`状态: 部分运行中（后端 PID ${state.pid} 健康，但前端 Vite 进程未运行）`)
      console.log(`日志: ${state.log}${state.webLog ? `\n前端日志: ${state.webLog}` : ''}`)
      return
    }
    if (alive && health) {
      const upSeconds = (Date.now() - new Date(state.startedAt).getTime()) / 1000
      console.log(`状态: 运行中（PID ${state.pid}${state.pidWeb ? ` / 前端 ${state.pidWeb}` : ''}，已运行 ${formatDuration(upSeconds)}）`)
      console.log(`健康检查: ok（service=${health.service}，time=${health.time}）`)
      console.log(`日志: ${state.log}${state.webLog ? `\n前端日志: ${state.webLog}` : ''}`)
      return
    }
    if (alive) {
      console.log(`状态: 异常（进程 PID ${state.pid} 存在，但健康检查失败）`)
      console.log(`最近日志:\n${tailLines(state.log, 10)}`)
      return
    }
    console.log('状态: 已停止（清理过期状态记录）')
    clearState()
    return
  }
  const health = await fetchHealth(port)
  if (health) {
    console.log(`状态: 运行中（端口 ${port}，非启动器托管）`)
    console.log(`地址: http://127.0.0.1:${port}/`)
    return
  }
  console.log(`状态: 未运行（端口 ${port} 上没有工作台服务）`)
}

async function cmdOpen() {
  const state = readState()
  const activePort = state && (await fetchHealth(state.port)) ? state.port : (await fetchHealth(port)) ? port : null
  if (!activePort) throw new Error('工作台未运行，请先执行 start')
  const url = state?.url && /^https?:\/\//.test(state.url) ? state.url : `http://127.0.0.1:${activePort}/`
  const opened = openBrowser(url)
  console.log(opened ? `已在浏览器打开：${url}` : `无法自动打开浏览器，请手动访问：${url}`)
}

async function cmdLogs() {
  const state = readState()
  const file = state?.log && fs.existsSync(state.log) ? state.log : LOG_FILE
  if (!fs.existsSync(file)) {
    console.log(`暂无日志文件：${file}`)
    return
  }
  console.log(tailLines(file, logLines))
  if (!followLogs) return
  let offset = fs.statSync(file).size
  console.log('\n--- 正在跟踪日志（Ctrl+C 退出）---')
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      try {
        const size = fs.statSync(file).size
        if (size < offset) offset = 0
        if (size === offset) return
        let start = offset
        if (size - offset > 128 * 1024) start = size - 128 * 1024
        const fd = fs.openSync(file, 'r')
        const buf = Buffer.alloc(size - start)
        fs.readSync(fd, buf, 0, buf.length, start)
        fs.closeSync(fd)
        offset = size
        process.stdout.write(buf.toString('utf8'))
      } catch {
        // ignore
      }
    }, 400)
    const stop = () => {
      clearInterval(timer)
      resolve()
    }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  })
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer)
    })
  })
}
async function confirmOrAbort(questionText) {
  if (assumeYes) return true
  if (!process.stdin.isTTY) throw new Error('非交互终端下该操作需要添加 --yes 确认')
  const answer = await ask(`${questionText} (y/N) `)
  return /^y(es)?$/i.test(answer.trim())
}

async function cmdReset() {
  const state = readState()
  const activePort = state?.port || port
  const health = (await fetchHealth(activePort)) || (await fetchHealth(port))
  if (health) {
    throw new Error('服务正在运行：出于生产安全，启动器不会在线清空数据库。请先执行 stop，再执行 reset（离线重建种子库）；测试环境如需在线重置，需以 ENABLE_DEMO_RESET=true 启动实例并以管理员会话调用认证接口。')
  }
  const dbPath = process.env.WB_DB ? path.resolve(process.env.WB_DB) : path.join(ROOT, 'server', 'data', 'workbench.db')
  const ok = await confirmOrAbort(`服务未运行。将删除本地演示数据库 ${dbPath}*，下次启动会自动重建种子数据。确认继续？`)
  if (!ok) {
    console.log('已取消')
    return
  }
  const removed = []
  for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(f)) {
      fs.rmSync(f, { force: true })
      removed.push(path.basename(f))
    }
  }
  console.log(removed.length ? `✔ 已删除：${removed.join(', ')}（下次启动将重建种子数据）` : '没有需要删除的演示数据库文件')
}

function desktopEntry() {
  return `[Desktop Entry]
Type=Application
Version=1.0
Name=数智江海·工业工作台
Name[en]=Shuzhi Jianghai Industrial Workbench
Comment=一键启动数智江海·工业工作台并打开浏览器
Exec="${SH_WRAPPER.replace(/"/g, '\\"')}" start
Icon=${path.join(__dirname, 'icon.svg')}
Terminal=false
Categories=Development;
StartupNotify=true
`
}
function cmdInstallDesktop() {
  if (process.platform !== 'linux') {
    throw new Error('install-desktop 适用于 Linux 桌面环境；Windows 请直接使用 launcher/workbench-launcher.bat')
  }
  try {
    fs.chmodSync(SH_WRAPPER, 0o755)
    fs.chmodSync(path.join(__dirname, 'workbench-launcher.mjs'), 0o755)
  } catch {
    // ignore
  }
  const content = desktopEntry()
  const targets = []
  const appsDir = path.join(os.homedir(), '.local', 'share', 'applications')
  fs.mkdirSync(appsDir, { recursive: true })
  const appFile = path.join(appsDir, 'industrial-ai-workbench.desktop')
  fs.writeFileSync(appFile, content, { mode: 0o755 })
  targets.push(appFile)
  for (const dir of ['Desktop', '桌面']) {
    const desktopDir = path.join(os.homedir(), dir)
    if (fs.existsSync(desktopDir)) {
      const f = path.join(desktopDir, 'industrial-ai-workbench.desktop')
      fs.writeFileSync(f, content, { mode: 0o755 })
      targets.push(f)
    }
  }
  if (commandExists('update-desktop-database')) {
    spawnSync('update-desktop-database', [appsDir], { stdio: 'ignore' })
  }
  if (commandExists('gio')) {
    for (const t of targets) spawnSync('gio', ['set', t, 'metadata::trusted', 'true'], { stdio: 'ignore' })
  }
  console.log('✔ 已安装桌面启动入口：')
  for (const t of targets) console.log(`  - ${t}`)
  console.log('在应用菜单或桌面双击“数智江海·工业工作台”即可启动并打开浏览器')
  console.log('卸载入口：workbench-launcher uninstall-desktop')
}
function cmdUninstallDesktop() {
  const files = [path.join(os.homedir(), '.local', 'share', 'applications', 'industrial-ai-workbench.desktop')]
  for (const dir of ['Desktop', '桌面']) files.push(path.join(os.homedir(), dir, 'industrial-ai-workbench.desktop'))
  let count = 0
  for (const f of files) {
    if (fs.existsSync(f)) {
      fs.rmSync(f, { force: true })
      count++
    }
  }
  if (commandExists('update-desktop-database')) {
    spawnSync('update-desktop-database', [path.join(os.homedir(), '.local', 'share', 'applications')], { stdio: 'ignore' })
  }
  console.log(count ? `✔ 已移除 ${count} 个桌面启动入口` : '未发现已安装的桌面启动入口')
}

const COMMANDS = {
  start: cmdStart,
  stop: cmdStop,
  restart: cmdRestart,
  status: cmdStatus,
  open: cmdOpen,
  logs: cmdLogs,
  reset: cmdReset,
  'install-desktop': cmdInstallDesktop,
  'uninstall-desktop': cmdUninstallDesktop,
  help: async () => printHelp()
}

async function main() {
  if (command === 'help' || command === '-h' || command === '--help' || flag('-h', '--help')) {
    printHelp()
    return
  }
  if (!COMMANDS[command]) {
    console.error(`未知命令：${command}`)
    console.error('使用 workbench-launcher help 查看可用命令')
    process.exitCode = 1
    return
  }
  if (!['install-desktop', 'uninstall-desktop', 'help'].includes(command)) checkNode()
  await COMMANDS[command]()
}

main().catch((e) => {
  console.error(`✖ ${e?.message || e}`)
  process.exitCode = 1
})
