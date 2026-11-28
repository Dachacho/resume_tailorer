export type Plan = 'free' | 'pro'

export interface User {
  id: string
  email: string
  name: string | null
  avatarUrl: string | null
  plan: Plan
  tailorsUsedThisMonth: number
  tailorLimit: number
  createdAt?: string
}

export interface TailorResult {
  id: string
  scoreBefore: number
  scoreAfter: number
  tailoredLatex: string
  suggestions: string[]
  createdAt: string
}

export interface HistoryItem {
  id: string
  originalFilename: string | null
  jobDescription: string
  scoreBefore: number | null
  scoreAfter: number | null
  sourceLatex: string | null
  tailoredLatex: string | null
  suggestions: string[] | null
  createdAt: string
}

export interface AuthResponse {
  user: User
}

export interface HistoryResponse {
  history: HistoryItem[]
}

export interface CheckoutResponse {
  url: string
}

export interface PortalResponse {
  url: string
}

export interface HealthResponse {
  status: 'ok'
  timestamp: string
  mockMode: boolean
  aiProvider: 'mock' | 'openai' | 'opencode-go' | 'gemini'
  aiModel: string
}
