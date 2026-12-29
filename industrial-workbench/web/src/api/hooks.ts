import { useCallback, useEffect, useState } from 'react'
import { api } from './client'

export function useWorkspace(key: string) {
  const [ws, setWs] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get(`/apps/${key}/workspace`)
      .then((res) => setWs(res))
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }, [key])
  useEffect(() => {
    reload()
  }, [reload])
  return { ws, loading, error, reload }
}

export function useLoader<T = any>(path: string, params?: Record<string, any>) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const key = JSON.stringify(params || {})
  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<T>(path, params)
      .then((res) => setData(res))
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key])
  useEffect(() => {
    load()
  }, [load])
  return { data, loading, error, reload: load, setData }
}
