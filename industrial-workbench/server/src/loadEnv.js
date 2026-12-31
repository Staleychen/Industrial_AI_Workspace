import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_ENV_PATH = path.resolve(__dirname, '../../.env.local')

export function parseEnvContent(content) {
  const out = {}
  const text = String(content || '').replace(/^\uFEFF/, '')
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    if (line.startsWith('export ')) line = line.slice(7).trim()
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let val = line.slice(idx + 1).trim()
    const quote = val[0]
    if (quote === '"' || quote === "'") {
      let end = -1
      for (let i = 1; i < val.length; i++) {
        if (val[i] === quote && val[i - 1] !== '\\') {
          end = i
          break
        }
      }
      if (end > 0) {
        val = val.slice(1, end)
        if (quote === '"') val = val.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
      } else {
        val = val.slice(1)
      }
    } else {
      const hashIdx = val.indexOf(' #')
      if (hashIdx >= 0) val = val.slice(0, hashIdx).trim()
    }
    out[key] = val
  }
  return out
}

export function loadLocalEnv(envPath = DEFAULT_ENV_PATH) {
  if (!fs.existsSync(envPath)) return false
  let loaded = false
  try {
    const values = parseEnvContent(fs.readFileSync(envPath, 'utf8'))
    for (const [key, val] of Object.entries(values)) {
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

// 单元测试环境不自动加载本地生产/开发凭据（.env.local），避免测试耦合生产密钥
if (process.env.NODE_ENV !== 'unit-test') loadLocalEnv()
