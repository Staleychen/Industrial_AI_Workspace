import './loadEnv.js'
import express from 'express'
import cors from 'cors'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { seedAll, applySeedV2 } from './seed/index.js'
import { apiRouter } from './routes/api.js'
import { catalogRouter } from './routes/catalog.js'
import { chatRouter } from './routes/chat.js'
import { systemsRouter } from './routes/systems.js'
import { adminRouter } from './routes/admin.js'
import { twinRouter } from './routes/twin.js'
import { hubRouter } from './routes/hub.js'
import { authRouter } from './routes/auth.js'
import { ensureSystemData, refreshSystemSeed } from './services/systemHub.js'
import { PLATFORM_NAME, openDb, one } from './db.js'
import { loadLocalEnv } from './loadEnv.js'
import { getSessionToken, verifySessionToken, ensureUserPasswords, rotateDefaultPasswordsInProduction } from './services/authService.js'
import { upgradeAuditChain } from './services/audit.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)
const PUBLIC_API = new Set([
  'GET /api/health',
  'GET /api/bootstrap',
  'GET /api/auth/session',
  'POST /api/auth/login',
  'POST /api/auth/logout'
])

function isAllowedOrigin(origin, req) {
  if (!origin) return true
  const extra = String(process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
  if (extra.includes(origin)) return true
  try {
    const u = new URL(origin)
    if (req?.headers?.host && u.host === req.headers.host) return true
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname)
  } catch {
    return false
  }
}

export function createApp(db) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1)
  app.use((req, res, next) => {
    req.requestId = req.headers['x-request-id'] || crypto.randomBytes(8).toString('hex')
    res.setHeader('X-Request-Id', req.requestId)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
      )
    }
    next()
  })
  app.use(
    cors({
      origin: (origin, cb) => cb(null, Boolean(origin) && isAllowedOrigin(origin))
    })
  )
  app.use(express.json({ limit: '4mb' }))
  app.use((req, res, next) => {
    const origin = req.headers.origin
    if (origin && !isAllowedOrigin(origin, req)) return res.status(403).json({ error: '不允许的跨域来源' })
    next()
  })
  app.use('/api', (req, res, next) => {
    // 每次请求解析服务端会话（Cookie 或 Authorization: Bearer），身份不接受客户端明文 header 指定
    const token = getSessionToken(req)
    if (token) {
      const verified = verifySessionToken(db, token)
      if (verified) {
        req.actor = verified.user
        req.session = verified.session
        req.authToken = token
        req.authVia = /^Bearer\s+/i.test(String(req.headers.authorization || '')) ? 'bearer' : 'cookie'
      }
    }
    const fullPath = `${req.baseUrl || ''}${req.path}`
    if (req.method === 'OPTIONS' || PUBLIC_API.has(`${req.method} ${fullPath}`)) return next()
    if (!req.actor) return res.status(401).json({ error: '请先登录' })
    next()
  })
  app.use('/api', authRouter(db))
  app.use('/api', apiRouter(db))
  app.use('/api', catalogRouter(db))
  app.use('/api', chatRouter(db))
  app.use('/api', systemsRouter(db))
  app.use('/api', adminRouter(db))
  app.use('/api', twinRouter(db))
  app.use('/api', hubRouter(db))

  const webDist = path.resolve(__dirname, '../../web/dist')
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist))
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(webDist, 'index.html')))
  }

  app.use((req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: '接口不存在' })
    res.status(404).send(`${PLATFORM_NAME}服务已启动；前端开发地址 http://127.0.0.1:5173`)
  })

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = Number(err.status || err.statusCode || 500)
    if (status >= 500) console.error(`[server error] requestId=${req.requestId || '-'}`, err)
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: '请求体 JSON 格式错误', requestId: req.requestId })
    if (status >= 500 && process.env.NODE_ENV === 'production') {
      return res.status(500).json({ error: '服务内部错误，请联系管理员并提供请求编号', requestId: req.requestId })
    }
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: status >= 500 ? String(err.message || '服务内部错误') : err.message || '请求失败', detail: err.detail || undefined, requestId: req.requestId })
  })
  return app
}

export function bootstrapDb() {
  const db = openDb()
  upgradeAuditChain(db)
  const seeded = seedAll(db)
  ensureUserPasswords(db)
  rotateDefaultPasswordsInProduction(db)
  const migrationDone = one(db, "SELECT id FROM schema_migrations WHERE id = 'seed_data_v2_consistency'")
  if (!migrationDone) {
    applySeedV2(db)
    ensureSystemData(db)
    refreshSystemSeed(db)
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id, applied_at) VALUES ('seed_data_v2_consistency', ?)").run(new Date().toISOString())
  } else {
    ensureSystemData(db)
  }
  return { db, seeded }
}

export { loadLocalEnv } from './loadEnv.js'

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadLocalEnv()
  const { db, seeded } = bootstrapDb()
  const app = createApp(db)
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[industrial-workbench] ${PLATFORM_NAME} server listening on http://127.0.0.1:${PORT}`)
    console.log(`[industrial-workbench] database ready${seeded ? ' (seeded demo data)' : ''}`)
    if (process.env.LLM_BASE_URL && process.env.LLM_MODEL) {
      let safeBase = ''
      try {
        const u = new URL(process.env.LLM_BASE_URL)
        safeBase = `${u.protocol}//${u.host}${u.pathname}`
      } catch {
        safeBase = '(invalid url)'
      }
      console.log(`[industrial-workbench] external LLM configured: model=${process.env.LLM_MODEL} base=${safeBase}`)
    }
  })
}
