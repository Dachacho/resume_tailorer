import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { Alert } from '../components/ui/alert'
import { buttonStyles } from '../components/ui/button-styles'
import { Spinner } from '../components/ui/spinner'
import { cn } from '../lib/cn'
import { SPACING } from '../lib/motion'

export function AuthCallbackPage() {
  const { refreshUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  usePageTitle('Signing in')
  const [failed, setFailed] = useState(false)
  const queryError = new URLSearchParams(location.search).get('error')
  const showError = failed || Boolean(queryError)

  useEffect(() => {
    if (queryError) return

    let cancelled = false
    refreshUser()
      .then(() => {
        if (!cancelled) navigate('/dashboard', { replace: true })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [navigate, queryError, refreshUser])

  return (
    <div className={cn(SPACING.page, 'flex justify-center pb-16 pt-12')}>
      <div className="panel w-full max-w-[380px] p-5 sm:p-6">
        {showError ? (
          <>
            <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-ink">
              Sign-in didn’t complete
            </h1>
            <p className="mt-2 text-[12.5px] leading-5 text-muted">
              The session wasn’t created. This usually means the sign-in expired or the request was
              blocked. Start again from the login page.
            </p>
            <Alert tone="error" className="mt-4">
              {queryError === 'state'
                ? 'The security check on that sign-in link failed. Start a new sign-in.'
                : 'No active session was created. Nothing was saved.'}
            </Alert>
            <Link to="/login" className={buttonStyles('primary', 'md', 'mt-4 w-full')}>
              Back to sign in
            </Link>
          </>
        ) : (
          <div className="flex flex-col items-center py-4 text-center" role="status">
            <Spinner className="size-4 text-muted" label="Completing sign-in" />
            <h1 className="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-ink">
              Signing you in…
            </h1>
            <p className="mt-1.5 max-w-[34ch] text-[12.5px] leading-5 text-muted">
              Confirming the session and opening your dashboard.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
