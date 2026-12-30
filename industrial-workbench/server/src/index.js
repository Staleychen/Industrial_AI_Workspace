import express from 'express'
import cors from 'cors'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDb } from './db.js'
import { seedAll } from './seed/index.js'
import { apiRouter } from './routes/api.js'
import { catalogRouter } from './routes/catalog.js'
import { chatRouter } from './routes/chat.js'
import { systemsRouter } from './routes/systems.js'
import { adminRouter } from './routes/admin.js'
import { ensureSystemData } from './services/systemHub.js'
import { PLATFORM_NAME } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)

export function createApp(db) {
  const app = express()
  app.use(cors())
  app.use(express.json({ limit: '4mb' }))
  app.use('/api', apiRouter(db))
  app.use('/api', catalogRouter(db))
  app.use('/api', chatRouter(db))
  app.use('/api', systemsRouter(db))
  app.use('/api', adminRouter(db))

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
    const status = err.status || err.statusCode || 500
    if (status >= 500) console.error('[server error]', err)
    res.status(status).json({ error: err.message || '服务内部错误', detail: err.detail || undefined })
  })
  return app
}

export function bootstrapDb() {
  const db = openDb()
  const seeded = seedAll(db)
  ensureSystemData(db)
  return { db, seeded }
}

// 加载本地模型凭证（.env.local 已在 .gitignore 中忽略，不会进入版本库）；已存在的环境变量优先
export function loadLocalEnv(envPath = path.resolve(__dirname, '../../.env.local')) {
  if (!fs.existsSync(envPath)) return false
  let loaded = false
  try {
    const content = fs.readFileSync(envPath, 'utf8')
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const idx = trimmed.indexOf('=')
      if (idx <= 0) continue
      const key = trimmed.slice(0, idx).trim()
      let val = trimmed.slice(idx + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1)
      if (process.env[key] === undefined) {
        process.env[key] = val
        loaded = true
      }
    }
  } catch {
    return false
  }
  return loaded
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadLocalEnv()
  const { db, seeded } = bootstrapDb()
  const app = createApp(db)
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[industrial-workbench] ${PLATFORM_NAME} server listening on http://127.0.0.1:${PORT}`)
    console.log(`[industrial-workbench] database ready${seeded ? ' (seeded demo data)' : ''}`)
    if (process.env.LLM_BASE_URL && process.env.LLM_MODEL) {
      console.log(`[industrial-workbench] external LLM configured: model=${process.env.LLM_MODEL} base=${process.env.LLM_BASE_URL}`)
    }
  })
}
