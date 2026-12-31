import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './client'

export function useWorkspace(key: string) {
  const [ws, setWs] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const seqRef = useRef(0)
  const reload = useCallback(() => {
    const seq = ++seqRef.current
    setLoading(true)
    setError('')
    api
      .get(`/apps/${key}/workspace`)
      .then((res) => {
        if (seq === seqRef.current) setWs(res)
      })
      .catch((e) => {
        if (seq === seqRef.current) setError(e.message || '加载失败')
      })
      .finally(() => {
        if (seq === seqRef.current) setLoading(false)
      })
  }, [key])
  useEffect(() => {
    setWs(null)
    setError('')
    reload()
    return () => {
      seqRef.current += 1
    }
  }, [reload])
  return { ws, loading, error, reload }
}

export function useLoader<T = any>(path: string, params?: Record<string, any>) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const key = JSON.stringify(params || {})
  const seqRef = useRef(0)
  const load = useCallback(() => {
    const seq = ++seqRef.current
    setLoading(true)
    setError('')
    api
      .get<T>(path, params)
      .then((res) => {
        if (seq === seqRef.current) setData(res)
      })
      .catch((e) => {
        if (seq === seqRef.current) setError(e.message || '加载失败')
      })
      .finally(() => {
        if (seq === seqRef.current) setLoading(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key])
  useEffect(() => {
    load()
    return () => {
      seqRef.current += 1
    }
  }, [load])
  return { data, loading, error, reload: load, setData }
}
