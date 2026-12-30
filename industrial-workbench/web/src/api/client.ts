export class ApiError extends Error {
  status: number
  detail?: any
  constructor(status: number, message: string, detail?: any) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

const USER_KEY = 'wb_user_id'

export function getStoredUserId(): string {
  try {
    return localStorage.getItem(USER_KEY) || ''
  } catch {
    return ''
  }
}

export function setStoredUserId(id: string) {
  try {
    if (id) localStorage.setItem(USER_KEY, id)
    else localStorage.removeItem(USER_KEY)
  } catch {
    // ignore
  }
}

interface RequestOptions {
  method?: string
  body?: any
  userId?: string
  headers?: Record<string, string>
}

export async function request<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, userId, headers = {} } = options
  const uid = userId || getStoredUserId()
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(uid ? { 'X-User-Id': uid } : {}),
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  let data: any = null
  const text = await res.text()
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `请求失败（${res.status}）`, data?.detail)
  }
  return data as T
}

export const api = {
  get: <T = any>(path: string, params?: Record<string, any>) => {
    if (!params) return request<T>(path)
    const search = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') search.set(k, String(v))
    })
    const qs = search.toString()
    return request<T>(qs ? `${path}?${qs}` : path)
  },
  post: <T = any>(path: string, body?: any) => request<T>(path, { method: 'POST', body: body ?? {} }),
  patch: <T = any>(path: string, body?: any) => request<T>(path, { method: 'PATCH', body: body ?? {} }),
  del: <T = any>(path: string) => request<T>(path, { method: 'DELETE' })
}
