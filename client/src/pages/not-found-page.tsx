import { Link } from 'react-router-dom'
import { usePageTitle } from '../hooks/use-page-title'
import { buttonStyles } from '../components/ui/button-styles'
import { cn } from '../lib/cn'
import { SPACING } from '../lib/motion'

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <div className={cn(SPACING.page, 'flex min-h-[62svh] flex-col items-start justify-center py-16')}>
      <p className="font-mono text-[12px] text-muted">404</p>
      <h1 className="mt-3 max-w-[18ch] text-[clamp(2rem,5vw,3rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-ink">
        This page doesn’t exist.
      </h1>
      <p className="mt-3 max-w-[48ch] text-[13px] leading-6 text-muted">
        The link may be old or mistyped. Head back home, or go straight to your dashboard if you’re
        signed in.
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5">
        <Link to="/" className={buttonStyles('primary', 'md')}>
          Go home
        </Link>
        <Link to="/dashboard" className={buttonStyles('secondary', 'md')}>
          Open dashboard
        </Link>
      </div>
    </div>
  )
}
