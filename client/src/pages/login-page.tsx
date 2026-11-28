import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { PageLoader } from '../components/ui/spinner'
import { googleSignInUrl } from '../lib/api'
import { errorMessage } from '../lib/api-error'
import { cn } from '../lib/cn'
import { SPACING } from '../lib/motion'

const AUTH_ERRORS: Record<string, string> = {
  missing_code: 'Google didn’t return a sign-in code. Start the sign-in again.',
  oauth_failed: 'Google sign-in didn’t complete. Try again in a moment.',
  state: 'That sign-in link expired. Start the sign-in again.',
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.28a12 12 0 0 0 0 10.76l4.01-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.98 11.98 0 0 0 12 0 12 12 0 0 0 1.28 6.62l4.01 3.09C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  )
}

export function LoginPage() {
  const { user, status, mockMode, demoLoginEnabled, loginWithDev, sessionError } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  usePageTitle('Sign in')
  const [signingIn, setSigningIn] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  const params = new URLSearchParams(location.search)
  const queryError = params.get('error')
  const redirectTo =
    (location.state as { from?: string } | null)?.from?.startsWith('/')
      ? (location.state as { from?: string }).from
      : '/dashboard'

  if (status === 'loading') return <PageLoader label="Checking your session…" />
  if (user) return <Navigate to={redirectTo ?? '/dashboard'} replace />

  async function handleDemoLogin() {
    setSigningIn(true)
    setLoginError(null)
    try {
      await loginWithDev()
      navigate(redirectTo ?? '/dashboard', { replace: true })
    } catch (error) {
      setLoginError(
        errorMessage(error, 'The demo sign-in didn’t work. Reload the page and try again.'),
      )
    } finally {
      setSigningIn(false)
    }
  }

  const errorText =
    loginError ??
    (queryError ? (AUTH_ERRORS[queryError] ?? 'Sign-in didn’t complete. Try again.') : null)

  return (
    <div className={cn(SPACING.page, 'flex justify-center pb-16 pt-10 sm:pt-16')}>
      <div className="w-full max-w-[380px]">
        <div className="panel p-5 sm:p-6">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.03em] text-ink">
            Sign in
          </h1>
          <p className="mt-2 text-[12.5px] leading-5 text-muted">
            Your LaTeX files, tailored drafts, and scores stay tied to the account you sign in
            with.
          </p>

          {errorText ? (
            <Alert tone="error" className="mt-4">
              {errorText}
            </Alert>
          ) : null}

          {sessionError && !errorText ? (
            <Alert tone="info" className="mt-4">
              {sessionError}
            </Alert>
          ) : null}

          <div className="mt-5">
            {mockMode || demoLoginEnabled ? (
              <>
                <Button
                  size="lg"
                  className="w-full"
                  loading={signingIn}
                  onClick={handleDemoLogin}
                >
                  {!signingIn ? <UserRound className="size-3.5" aria-hidden="true" /> : null}
                  Continue with the demo account
                </Button>
                <p className="mt-2.5 text-[11.5px] leading-5 text-muted">
                  {mockMode
                    ? 'Demo mode is on. This skips Google and keeps sample data in this browser.'
                    : 'Demo mode is on. This signs in to the local server’s demo account. Google credentials are not required.'}
                </p>
              </>
            ) : (
              <>
                <a href={googleSignInUrl} className={buttonStyles('primary', 'lg', 'w-full')}>
                  <GoogleMark />
                  Continue with Google
                </a>
                <p className="mt-2.5 text-[11.5px] leading-5 text-muted">
                  You’ll come back here after Google confirms your account. No password to
                  remember.
                </p>
              </>
            )}
          </div>

          <div className="mt-5 border-t border-line pt-3.5">
            <p className="text-[11.5px] leading-5 text-muted">
              Free plan: 3 tailors a month, no card required. Need more?{' '}
              <Link
                to="/pricing"
                className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-accent"
              >
                Compare plans
              </Link>
              .
            </p>
          </div>
        </div>

        <p className="mt-4 text-center text-[12px] text-muted">
          <Link to="/" className="transition-colors hover:text-ink">
            Back to the home page
          </Link>
        </p>
      </div>
    </div>
  )
}
