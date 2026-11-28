import { ApiError } from './api-error'
import type {
  AuthResponse,
  CheckoutResponse,
  HealthResponse,
  HistoryResponse,
  PortalResponse,
  TailorResult,
} from './types'

const configuredBase = import.meta.env.VITE_API_URL as string | undefined

export const API_BASE = (configuredBase ?? 'http://localhost:3001').replace(/\/+$/, '')

/**
 * Dev-only fixture transport. `import.meta.env.DEV` is statically replaced with
 * `false` in production builds, so the dynamic import below is eliminated and
 * the mock module never ships. To integrate against the real backend, set
 * `VITE_MOCK_API=false` (or remove the `.env` flag) and run the server.
 */
export const isMockMode = Boolean(import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true')

/**
 * Shows the demo-account button while talking to the real backend. The server
 * only exposes `POST /api/auth/dev` when MOCK_EXTERNALS=true and the
 * environment is not production. Dev-only so the button never ships.
 */
export const isDemoLoginEnabled = Boolean(
  import.meta.env.DEV && import.meta.env.VITE_DEMO_LOGIN === 'true',
)

export const googleSignInUrl = `${API_BASE}/api/auth/google`

let unauthorizedHandler: (() => void) | null = null

/** Registered by the auth provider so any 401 clears the session once. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: BodyInit
  query?: Record<string, string | number | undefined>
  signal?: AbortSignal
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'

  // The literal guard (not the `isMockMode` constant) is what lets the bundler
  // drop the fixture module from production builds.
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
    const { mockRequest } = await import('./mock-api')
    return mockRequest<T>(path, { method, body: options.body, query: options.query })
  }

  const url = new URL(`${API_BASE}${path}`)
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (typeof options.body === 'string') headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: options.body,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, "Couldn't reach the server. Check your connection and try again.")
  }

  if (response.status === 401) {
    unauthorizedHandler?.()
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}).`
    try {
      const payload: unknown = await response.json()
      if (payload && typeof payload === 'object' && 'error' in payload) {
        const apiMessage = (payload as { error?: unknown }).error
        if (typeof apiMessage === 'string' && apiMessage.trim()) message = apiMessage
      }
    } catch {
      // Keep the status-based fallback when the body is not JSON.
    }
    throw new ApiError(response.status, message)
  }

  if (response.status === 204) return undefined as T

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) return (await response.json()) as T

  return (await response.text()) as T
}

export async function getMe() {
  const data = await request<AuthResponse>('/api/auth/me')
  return data.user
}

export async function getHealth() {
  return request<HealthResponse>('/api/health')
}

export async function devLogin(email?: string) {
  const data = await request<AuthResponse>('/api/auth/dev', {
    method: 'POST',
    body: JSON.stringify(email ? { email } : {}),
  })
  return data.user
}

export async function logout() {
  await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
}

export async function tailorResume(file: File, jobDescription: string) {
  const form = new FormData()
  form.append('resume', file)
  form.append('jobDescription', jobDescription)
  return request<TailorResult>('/api/resume/tailor', { method: 'POST', body: form })
}

export async function compileLatex(latex: string): Promise<Blob> {
  const response = await fetch(`${API_BASE}/api/resume/compile`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'application/pdf' },
    body: JSON.stringify({ latex }),
  })

  if (!response.ok) {
    let message = `PDF compilation failed (${response.status}).`
    try {
      const payload: unknown = await response.json()
      if (payload && typeof payload === 'object' && 'error' in payload) {
        const apiMessage = (payload as { error?: unknown }).error
        if (typeof apiMessage === 'string' && apiMessage.trim()) message = apiMessage
      }
    } catch {
      // Keep the status-based fallback.
    }
    throw new ApiError(response.status, message)
  }

  return response.blob()
}

export async function getHistory(limit = 50, signal?: AbortSignal) {
  const data = await request<HistoryResponse>('/api/resume/history', {
    query: { limit },
    signal,
  })
  return data.history
}

export async function createCheckout() {
  return request<CheckoutResponse>('/api/payments/create-checkout', { method: 'POST' })
}

export async function openPortal() {
  return request<PortalResponse>('/api/payments/portal', { method: 'POST' })
}
