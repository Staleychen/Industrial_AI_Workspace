export class ApiError extends Error {
  status: number
  detail?: any
  constructor(status: number, message: string, detail?: any) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

interface RequestOptions {
  method?: string
  body?: any
  headers?: Record<string, string>
}

function notifyUnauthorized(path: string) {
  if (/^\/auth\/(login|session)/.test(path)) return
  try {
    window.dispatchEvent(new Event('wb-auth-expired'))
  } catch {
    // ignore
  }
}

export async function request<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'X-Requested-With': 'zhanlu-web',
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
    if (res.status === 401) notifyUnauthorized(path)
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
