import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, LayoutDashboard, LogOut, Wallet } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { cn } from '../../lib/cn'
import { initials } from '../../lib/format'

const menuItemClass =
  'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[12.5px] text-ink transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none'

export function UserMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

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
        className="inline-flex size-7 items-center justify-center rounded-full border border-line bg-surface-2 text-[11px] font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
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

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account"
          className="animate-pop-in absolute right-0 top-full z-50 mt-2 w-60 rounded-lg border border-line bg-surface p-1 shadow-[var(--shadow-pop)]"
        >
          <div className="px-2 pb-2 pt-1.5">
            <p className="truncate text-[12.5px] font-medium text-ink">{user.name ?? 'Signed in'}</p>
            <p className="truncate text-[11.5px] text-muted">{user.email}</p>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 text-[10.5px] font-medium',
                  isPro ? 'bg-accent-soft text-accent-text' : 'bg-surface-2 text-muted',
                )}
              >
                {isPro ? 'Pro' : 'Free'}
              </span>
              <span className="truncate text-[11px] text-muted">
                {isPro ? 'Unlimited tailors' : `${remaining} of ${user.tailorLimit} left this month`}
              </span>
            </div>
          </div>

          <div className="h-px bg-line" role="separator" />

          <div className="pt-1">
            <Link
              role="menuitem"
              to="/dashboard"
              onClick={() => setOpen(false)}
              className={menuItemClass}
            >
              <LayoutDashboard className="size-3.5 text-muted" aria-hidden="true" />
              Tailor a resume
            </Link>
            <Link role="menuitem" to="/history" onClick={() => setOpen(false)} className={menuItemClass}>
              <History className="size-3.5 text-muted" aria-hidden="true" />
              History
            </Link>
            <Link role="menuitem" to="/pricing" onClick={() => setOpen(false)} className={menuItemClass}>
              <Wallet className="size-3.5 text-muted" aria-hidden="true" />
              {isPro ? 'Manage subscription' : 'Plans and pricing'}
            </Link>
          </div>

          <div className="my-1 h-px bg-line" role="separator" />

          <button
            role="menuitem"
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className={cn(menuItemClass, 'w-full text-left disabled:opacity-60')}
          >
            <LogOut className="size-3.5 text-muted" aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
