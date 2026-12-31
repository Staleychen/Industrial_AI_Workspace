#!/usr/bin/env node
// 在独立临时数据库/端口上启动被测服务并运行端到端脚本，避免污染共享演示库
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import crypto from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const targets = process.argv.slice(2).filter((a) => !a.startsWith('-'))
if (!targets.length) targets.push('acceptance.mjs')

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port
      srv.close(() => resolve(p))
    })
  })
}

async function waitHealth(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`)
      if (r.ok) return true
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

const distIndex = path.join(ROOT, 'web', 'dist', 'index.html')
if (!fs.existsSync(distIndex)) {
  console.log('… 未检测到 web/dist，先执行前端构建')
  const build = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: path.join(ROOT, 'web'), stdio: 'inherit', shell: process.platform === 'win32' })
  if (build.status !== 0) {
    console.error('前端构建失败，无法运行隔离端到端测试')
    process.exit(1)
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'workbench-e2e-'))
const dbPath = path.join(tmpDir, 'workbench.db')
const port = await freePort()
const password = process.env.E2E_PASSWORD || 'Workbench@2026!'
const base = `http://127.0.0.1:${port}`
const serverLog = path.join(tmpDir, 'server.log')
const logFd = fs.openSync(serverLog, 'a')
console.log(`▶ 启动隔离测试实例：${base}（临时库 ${dbPath}）`)
const server = spawn(process.execPath, [path.join(ROOT, 'server', 'src', 'index.js')], {
  cwd: ROOT,
  env: {
    ...process.env,
    PORT: String(port),
    WB_DB: dbPath,
    NODE_ENV: 'test',
    ENABLE_DEMO_RESET: 'true',
    INITIAL_PASSWORD: password,
    AUDIT_HMAC_KEY: `e2e-isolated-${crypto.randomBytes(24).toString('hex')}`
  },
  stdio: ['ignore', logFd, logFd]
})

async function cleanup() {
  try {
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGTERM')
      } catch {
        try { server.kill('SIGTERM') } catch { /* ignore */ }
      }
      await new Promise((r) => setTimeout(r, 600))
      try { server.kill('SIGKILL') } catch { /* ignore */ }
    }
  } finally {
    try { fs.closeSync(logFd) } catch { /* ignore */ }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

let failed = false
try {
  const ok = await waitHealth(port, 25000)
  if (!ok) {
    console.error(`隔离服务启动失败，日志：\n${fs.existsSync(serverLog) ? fs.readFileSync(serverLog, 'utf8').slice(-4000) : '(empty)'}`)
    await cleanup()
    process.exit(1)
  }
  for (const t of targets) {
    const script = path.resolve(__dirname, t)
    if (!fs.existsSync(script)) throw new Error(`测试脚本不存在：${t}`)
    console.log(`\n════ 运行 ${t} ════`)
    const res = spawnSync(process.execPath, [script], {
      cwd: ROOT,
      stdio: 'inherit',
      env: {
        ...process.env,
        E2E_BASE: base,
        E2E_API: base,
        E2E_ALLOW_RESET: 'true',
        E2E_PASSWORD: password,
        E2E_ISOLATED: 'true'
      }
    })
    if (res.status !== 0) {
      failed = true
      console.error(`✖ ${t} 失败（exit=${res.status}）`)
      break
    }
  }
} catch (e) {
  failed = true
  console.error(e?.stack || e)
} finally {
  if (failed) {
    try {
      console.error(`\n隔离服务日志尾部：\n${fs.existsSync(serverLog) ? fs.readFileSync(serverLog, 'utf8').slice(-4000) : '(empty)'}`)
    } catch { /* ignore */ }
  }
  await cleanup()
}
process.exit(failed ? 1 : 0)
