import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  devLogin,
  getMe,
  isDemoLoginEnabled,
  isMockMode,
  logout as apiLogout,
  setUnauthorizedHandler,
} from '../lib/api'
import { isApiError } from '../lib/api-error'
import type { User } from '../lib/types'
import { AuthContext } from '../context/auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'anonymous'>('loading')
  const [sessionError, setSessionError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    setUnauthorizedHandler(() => {
      if (!active) return
      setUser(null)
      setStatus('anonymous')
    })

    getMe()
      .then((nextUser) => {
        if (!active) return
        setUser(nextUser)
        setStatus('authenticated')
        setSessionError(null)
      })
      .catch((error: unknown) => {
        if (!active) return
        setUser(null)
        setStatus('anonymous')
        if (!isApiError(error) || error.status !== 401) {
          setSessionError("We couldn't check your session. You can still sign in again below.")
        }
      })

    return () => {
      active = false
      setUnauthorizedHandler(null)
    }
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const nextUser = await getMe()
      setUser(nextUser)
      setStatus('authenticated')
      setSessionError(null)
      return nextUser
    } catch (error) {
      if (isApiError(error) && error.status === 401) {
        setUser(null)
        setStatus('anonymous')
      }
      throw error
    }
  }, [])

  const loginWithDev = useCallback(async () => {
    const nextUser = await devLogin()
    setUser(nextUser)
    setStatus('authenticated')
    setSessionError(null)
    return nextUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await apiLogout()
    } finally {
      setUser(null)
      setStatus('anonymous')
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      status,
      sessionError,
      mockMode: isMockMode,
      demoLoginEnabled: isDemoLoginEnabled,
      loginWithDev,
      logout,
      refreshUser,
    }),
    [user, status, sessionError, loginWithDev, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
