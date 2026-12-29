import express from 'express'
import cors from 'cors'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDb } from './db.js'
import { seedAll } from './seed/index.js'
import { apiRouter } from './routes/api.js'
import { catalogRouter } from './routes/catalog.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)

export function createApp(db) {
  const app = express()
  app.use(cors())
  app.use(express.json({ limit: '4mb' }))
  app.use('/api', apiRouter(db))
  app.use('/api', catalogRouter(db))

  const webDist = path.resolve(__dirname, '../../web/dist')
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist))
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(webDist, 'index.html')))
  }

  app.use((req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: '接口不存在' })
    res.status(404).send('工业 AI 工作台服务已启动；前端开发地址 http://127.0.0.1:5173')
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
  return { db, seeded }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { db, seeded } = bootstrapDb()
  const app = createApp(db)
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[industrial-workbench] server listening on http://127.0.0.1:${PORT}`)
    console.log(`[industrial-workbench] database ready${seeded ? ' (seeded demo data)' : ''}`)
  })
}
