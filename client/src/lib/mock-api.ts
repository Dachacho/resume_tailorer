import { ApiError } from '../lib/api-error'
import type { HistoryItem, Plan, TailorResult, User } from '../lib/types'
import { LATEX_MARKERS, MAX_FILE_BYTES } from '../lib/upload'
import { buildSuggestions, buildTailoredLatex, pickScores } from '../mocks/fixtures'

/**
 * Dev-only mock transport. It mirrors `docs/api-contract.md`, persists a demo
 * session in localStorage, and is loaded exclusively through the guarded
 * dynamic import in `lib/api.ts`. Never imported by production code.
 */

const STORAGE_KEY = 'rt-demo-state-v2'
const FREE_LIMIT = 3
const MAX_HISTORY = 20

interface MockState {
  signedIn: boolean
  email: string
  name: string
  plan: Plan
  used: number
  history: HistoryItem[]
}

interface MockRequestInit {
  method: 'GET' | 'POST'
  body?: BodyInit | null
  query?: Record<string, string | number | undefined>
}

function emptyState(): MockState {
  return {
    signedIn: false,
    email: 'alex@example.com',
    name: 'Alex Rivera',
    plan: 'free',
    used: 0,
    history: [],
  }
}

function readState(): MockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Partial<MockState>
    return {
      ...emptyState(),
      ...parsed,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      used: typeof parsed.used === 'number' ? parsed.used : 0,
    }
  } catch {
    return emptyState()
  }
}

function writeState(state: MockState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Demo persistence is best-effort. If the history is too large for the
    // browser quota, keep the newest run so the flow still works.
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, history: state.history.slice(0, 1) }))
    } catch {
      // In-memory state keeps the current pass working regardless.
    }
  }
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function requireSession(state: MockState) {
  if (!state.signedIn) throw new ApiError(401, 'Sign in to continue.')
}

function toUser(state: MockState): User {
  return {
    id: 'user_demo_1',
    email: state.email,
    name: state.name,
    avatarUrl: null,
    plan: state.plan,
    tailorsUsedThisMonth: state.used,
    tailorLimit: FREE_LIMIT,
    createdAt: '2026-01-12T09:00:00.000Z',
  }
}

function readJobDescription(body: BodyInit | null | undefined) {
  if (!(body instanceof FormData)) {
    throw new ApiError(400, 'Send the resume and job description as multipart form data.')
  }
  const jobDescription = body.get('jobDescription')
  if (typeof jobDescription !== 'string' || jobDescription.trim().length < 20) {
    throw new ApiError(400, 'Add a job description of at least 20 characters.')
  }
  if (jobDescription.length > 20_000) {
    throw new ApiError(400, 'Keep the job description under 20,000 characters.')
  }
  return { form: body, jobDescription }
}

async function readLatexUpload(value: FormDataEntryValue | null) {
  if (!(value instanceof File)) {
    throw new ApiError(400, 'Choose a .tex resume to upload.')
  }
  if (!value.name.toLowerCase().endsWith('.tex')) {
    throw new ApiError(400, 'Upload a .tex file. This app only tailors LaTeX resumes.')
  }
  if (value.size === 0) {
    throw new ApiError(400, 'That file is empty. Choose a LaTeX resume with content in it.')
  }
  if (value.size > MAX_FILE_BYTES) {
    throw new ApiError(413, 'That file is larger than 2 MB. Choose a smaller .tex file.')
  }

  const sourceLatex = await value.text()
  const missingMarker = LATEX_MARKERS.some((marker) => !sourceLatex.includes(marker))
  if (missingMarker) {
    throw new ApiError(
      400,
      'That file doesn’t look like a complete LaTeX document. It needs \\documentclass, \\begin{document}, and \\end{document}.',
    )
  }

  return { filename: value.name, sourceLatex }
}

function commitTailor(
  state: MockState,
  filename: string,
  sourceLatex: string,
  jobDescription: string,
): TailorResult {
  const createdAt = new Date().toISOString()
  const { scoreBefore, scoreAfter } = pickScores(`${jobDescription}${filename}${sourceLatex.length}`)
  const suggestions = buildSuggestions(jobDescription)
  const tailoredLatex = buildTailoredLatex(sourceLatex, jobDescription)
  const id = `run_${Date.now().toString(36)}`

  const result: TailorResult = {
    id,
    scoreBefore,
    scoreAfter,
    tailoredLatex,
    suggestions,
    createdAt,
  }

  const historyItem: HistoryItem = {
    id,
    originalFilename: filename,
    jobDescription,
    scoreBefore,
    scoreAfter,
    sourceLatex,
    tailoredLatex,
    suggestions,
    createdAt,
  }

  state.history = [historyItem, ...state.history].slice(0, MAX_HISTORY)
  state.used += 1
  writeState(state)
  return result
}

export async function mockRequest<T>(path: string, init: MockRequestInit): Promise<T> {
  const state = readState()
  const method = init.method

  if (path === '/api/health' && method === 'GET') {
    await delay(80)
    return { status: 'ok', timestamp: new Date().toISOString(), mockMode: true, aiProvider: 'mock', aiModel: 'mock' } as T
  }

  if (path === '/api/auth/me' && method === 'GET') {
    await delay(180)
    requireSession(state)
    return { user: toUser(state) } as T
  }

  if (path === '/api/auth/dev' && method === 'POST') {
    await delay(420)
    state.signedIn = true
    state.email = 'alex@example.com'
    state.name = 'Alex Rivera'
    writeState(state)
    return { user: toUser(state) } as T
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    await delay(220)
    state.signedIn = false
    writeState(state)
    return { ok: true } as T
  }

  if (path === '/api/resume/history' && method === 'GET') {
    await delay(320)
    requireSession(state)
    const requested = Number(init.query?.limit ?? 50)
    const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 100) : 50
    return { history: state.history.slice(0, limit) } as T
  }

  if (path === '/api/resume/tailor' && method === 'POST') {
    requireSession(state)
    const { form, jobDescription } = readJobDescription(init.body)
    const { filename, sourceLatex } = await readLatexUpload(form.get('resume'))

    if (jobDescription.includes('[simulate-error]')) {
      await delay(700)
      throw new ApiError(
        502,
        'The tailoring service is unavailable right now. Your resume was not changed. Try again in a moment.',
      )
    }
    if (state.plan === 'free' && state.used >= FREE_LIMIT) {
      await delay(200)
      throw new ApiError(
        403,
        'Free plan limit reached (3/month). Upgrade to Pro for unlimited.',
      )
    }

    await delay(1100)
    return commitTailor(state, filename, sourceLatex, jobDescription) as T
  }

  if (path === '/api/payments/create-checkout' && method === 'POST') {
    await delay(700)
    requireSession(state)
    if (localStorage.getItem('rt-demo-payments') === 'off') {
      throw new ApiError(400, 'Payments are not configured for this demo. Nothing was charged.')
    }
    state.plan = 'pro'
    writeState(state)
    return { url: '/pricing?mock_checkout=success' } as T
  }

  if (path === '/api/payments/portal' && method === 'POST') {
    await delay(500)
    requireSession(state)
    if (state.plan !== 'pro') {
      throw new ApiError(400, 'No subscription found for this account.')
    }
    return { url: '/pricing?mock_portal=success' } as T
  }

  await delay(120)
  throw new ApiError(404, 'That endpoint does not exist in the demo API.')
}
