import { createContext, useContext } from 'react'
import type { User } from '../lib/types'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

export interface AuthContextValue {
  user: User | null
  status: AuthStatus
  sessionError: string | null
  mockMode: boolean
  demoLoginEnabled: boolean
  loginWithDev: () => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<User>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
