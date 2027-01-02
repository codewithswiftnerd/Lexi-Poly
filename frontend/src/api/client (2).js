// The website and the API share one domain, so requests always use a relative path.
// (In development, Vite proxies /api to Django; see vite.config.js.)
const BASE = '/api'
const TOKEN_KEY = 'lexipoly_token'

let token = null
try { token = localStorage.getItem(TOKEN_KEY) } catch { token = null }

export function getToken() { return token }

export function setToken(value) {
  token = value || null
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { /* storage unavailable */ }
}

export class ApiError extends Error {
  constructor(message, status, errors = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

function buildUrl(path, params) {
  const url = `${BASE}${path.startsWith('/') ? path : `/${path}`}`
  if (!params) return url
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.append(k, v)
  })
  const s = qs.toString()
  return s ? `${url}?${s}` : url
}

/** Flatten DRF field errors into { field: 'first message' } for forms. */
export function fieldErrors(err) {
  const out = {}
  const src = err?.errors || {}
  Object.entries(src).forEach(([k, v]) => {
    if (Array.isArray(v)) out[k] = typeof v[0] === 'string' ? v[0] : JSON.stringify(v[0])
    else if (typeof v === 'string') out[k] = v
    else if (v && typeof v === 'object') out[k] = Object.values(v).flat()[0]
  })
  return out
}

export async function request(path, { method = 'GET', body, params, blob = false, signal } = {}) {
  const headers = { Accept: blob ? '*/*' : 'application/json' }
  if (token) headers.Authorization = `Token ${token}`
  let payload
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(buildUrl(path, params), { method, headers, body: payload, signal })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
  }

  if (res.status === 401 && token) {
    setToken(null)
    window.dispatchEvent(new Event('lexipoly:unauthorized'))
  }

  if (res.ok && blob) return { blob: await res.blob(), filename: filenameFrom(res) }
  if (res.status === 204) return null

  let data = null
  const text = await res.text()
  if (text) {
    try { data = JSON.parse(text) } catch { data = { detail: text.slice(0, 200) } }
  }
  if (!res.ok) {
    const message = data?.detail || `Request failed (${res.status})`
    throw new ApiError(message, res.status, data?.errors || {})
  }
  return data
}

function filenameFrom(res) {
  const cd = res.headers.get('Content-Disposition') || ''
  const m = cd.match(/filename="?([^";]+)"?/)
  return m ? m[1] : 'download'
}

export function downloadBlob({ blob, filename }) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const api = {
  get: (path, params, opts) => request(path, { params, ...opts }),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  del: (path) => request(path, { method: 'DELETE' }),
  download: (path, params) => request(path, { params, blob: true }),
}

export function uploadFile(path, field, file, extra = {}) {
  const fd = new FormData()
  fd.append(field, file)
  Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== null) fd.append(k, v) })
  return request(path, { method: 'POST', body: fd })
}
