import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { cn } from '../../lib/cn'
import { SPACING } from '../../lib/motion'
import { buttonStyles } from '../ui/button-styles'
import { Logo } from './logo'
import { ThemeToggle } from '../theme-toggle'
import { UserMenu } from './user-menu'

const authedLinks: Array<{ to: string; label: string; end?: boolean }> = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/history', label: 'History' },
  { to: '/pricing', label: 'Pricing' },
]

const publicLinks: Array<{ to: string; label: string; end?: boolean }> = [
  { to: '/', label: 'Home', end: true },
  { to: '/pricing', label: 'Pricing' },
]

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    'rounded-md px-2.5 py-1.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
    isActive ? 'bg-surface-2 font-medium text-ink' : 'text-muted hover:text-ink',
  )
}

function Footer() {
  const { user, mockMode } = useAuth()
  const year = new Date().getFullYear()

  return (
    <footer className="mt-16 border-t border-line">
      <div
        className={cn(
          SPACING.page,
          'grid gap-8 py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start',
        )}
      >
        <div>
          <Logo />
          <p className="mt-2.5 max-w-[44ch] text-[12.5px] leading-5 text-muted">
            LaTeX resumes, tailored to the posting. Your preamble, employers, and dates stay
            exactly where they are.
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-x-10 gap-y-4 text-[12.5px]">
          <div className="grid gap-1.5">
            <p className="font-medium text-ink">Product</p>
            <Link to={user ? '/dashboard' : '/login'} className="text-muted hover:text-ink">
              {user ? 'Tailor a resume' : 'Sign in'}
            </Link>
            {user ? (
              <Link to="/history" className="text-muted hover:text-ink">
                History
              </Link>
            ) : null}
            <Link to="/pricing" className="text-muted hover:text-ink">
              Pricing
            </Link>
          </div>
          <div className="grid gap-1.5">
            <p className="font-medium text-ink">Details</p>
            <Link to="/#how-it-works" className="text-muted hover:text-ink">
              How it works
            </Link>
            <Link to="/pricing" className="text-muted hover:text-ink">
              Free and Pro
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div
          className={cn(
            SPACING.page,
            'flex flex-col gap-1 py-3 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between',
          )}
        >
          <p>© {year} Resume Tailorer</p>
          <p>
            Scores estimate fit against a posting, not a hiring decision.
            {mockMode ? ' Demo mode: data stays in this browser.' : ''}
          </p>
        </div>
      </div>
    </footer>
  )
}

export function AppShell() {
  const { user, status, mockMode } = useAuth()
  const location = useLocation()
  const links = user ? authedLinks : publicLinks
  const previousPath = useRef(location.pathname)
  const announcerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function announce() {
      if (announcerRef.current) {
        announcerRef.current.textContent = `Navigated to ${document.title}`
      }
    }

    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1))
      if (target) {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
        previousPath.current = location.pathname
        announce()
        return
      }
    }

    if (previousPath.current !== location.pathname) {
      window.scrollTo({ top: 0, behavior: 'auto' })
      previousPath.current = location.pathname
      announce()
    }
  }, [location.pathname, location.hash])

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main-content"
        className="sr-only rounded-md bg-ink px-3 py-2 text-[13px] font-medium text-canvas focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50"
      >
        Skip to content
      </a>

      <header className="chrome sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur-md">
        <div className={cn(SPACING.page, 'flex h-14 items-center gap-4')}>
          <Link
            to={user ? '/dashboard' : '/'}
            aria-label="Resume Tailorer home"
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-canvas"
          >
            <Logo />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            {mockMode ? (
              <span
                className="mr-1 hidden items-center gap-1.5 rounded-md border border-line bg-surface px-1.5 py-0.5 text-[11px] text-muted sm:inline-flex"
                title="The API is mocked in development. Data stays in this browser."
              >
                <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                Demo
              </span>
            ) : null}
            <ThemeToggle />
            {status === 'loading' ? (
              <span className="size-8" aria-hidden="true" />
            ) : user ? (
              <UserMenu />
            ) : location.pathname === '/login' || location.pathname === '/auth/callback' ? null : (
              <Link to="/login" className={buttonStyles('secondary', 'sm')}>
                Sign in
              </Link>
            )}
          </div>
        </div>

        <div className={cn(SPACING.page, 'md:hidden')}>
          <nav
            aria-label="Main"
            className="flex items-center gap-1 overflow-x-auto border-t border-line py-1.5"
          >
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <div ref={announcerRef} aria-live="polite" className="sr-only" />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <Footer />
    </div>
  )
}
