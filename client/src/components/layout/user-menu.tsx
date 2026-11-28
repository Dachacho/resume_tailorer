import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { LayoutDashboard, LogOut, Wallet } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { cn } from '../../lib/cn'
import { initials } from '../../lib/format'
import { SPRING_UI } from '../../lib/motion'

export function UserMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open])

  if (!user) return null

  const remaining = Math.max(user.tailorLimit - user.tailorsUsedThisMonth, 0)
  const isPro = user.plan === 'pro'

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await logout()
      setOpen(false)
    } catch {
      // The auth provider clears local state even if the request fails.
    } finally {
      // Full navigation avoids racing the protected-route redirect.
      window.location.assign('/')
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.name ?? user.email}`}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex size-9 items-center justify-center rounded-full border border-line-strong bg-surface text-[0.8125rem] font-semibold text-ink transition-colors hover:border-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt=""
            className="size-full rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span aria-hidden="true">{initials(user.name, user.email)}</span>
        )}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            ref={menuRef}
            role="menu"
            aria-label="Account"
            initial={reducedMotion ? false : { opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={reducedMotion ? { duration: 0 } : SPRING_UI}
            style={{ transformOrigin: 'top right' }}
            className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-line bg-surface p-1.5"
          >
            <div className="px-2.5 pb-2.5 pt-2">
              <p className="truncate text-sm font-medium text-ink">{user.name ?? 'Signed in'}</p>
              <p className="truncate text-[0.8125rem] text-muted">{user.email}</p>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold tracking-[0.01em]',
                    isPro ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-muted',
                  )}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
                <span className="text-[0.75rem] text-muted">
                  {isPro ? 'Unlimited tailoring' : `${remaining} of ${user.tailorLimit} left this month`}
                </span>
              </div>
            </div>

            <div className="h-px bg-line" role="separator" />

            <Link
              role="menuitem"
              to="/dashboard"
              onClick={() => setOpen(false)}
              className="mt-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[0.8125rem] text-ink hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
            >
              <LayoutDashboard className="size-4 text-muted" aria-hidden="true" />
              Dashboard
            </Link>
            <Link
              role="menuitem"
              to="/pricing"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[0.8125rem] text-ink hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
            >
              <Wallet className="size-4 text-muted" aria-hidden="true" />
              {isPro ? 'Manage subscription' : 'Plans and pricing'}
            </Link>

            <div className="my-1 h-px bg-line" role="separator" />

            <button
              role="menuitem"
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.8125rem] text-ink hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none disabled:opacity-60"
            >
              <LogOut className="size-4 text-muted" aria-hidden="true" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
