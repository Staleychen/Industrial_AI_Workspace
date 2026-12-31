import { Router } from 'express'
import { getTwinOverview, getTwinLayout, getTwinDevice, getTwinAlarms, getTwinTrend } from '../services/twinService.js'

export function twinRouter(db) {
  const r = Router()

  r.get('/twin/overview', (req, res) => {
    res.json(getTwinOverview(db))
  })

  r.get('/twin/layout', (req, res) => {
    res.json(getTwinLayout(db))
  })

  r.get('/twin/alarms', (req, res) => {
    const { level, status, zoneId } = req.query
    res.json(getTwinAlarms(db, { level: level ? String(level) : '', status: status ? String(status) : '', zoneId: zoneId ? String(zoneId) : '' }))
  })

  r.get('/twin/devices/:code', (req, res) => {
    const detail = getTwinDevice(db, req.params.code)
    if (!detail) return res.status(404).json({ error: `孪生设备不存在：${req.params.code}` })
    res.json(detail)
  })

  r.get('/twin/trend/:code', (req, res) => {
    const result = getTwinTrend(db, req.params.code, { metric: req.query.metric ? String(req.query.metric) : '', points: req.query.points })
    if (!result) return res.status(404).json({ error: `孪生设备不存在：${req.params.code}` })
    res.json(result)
  })

  return r
}
