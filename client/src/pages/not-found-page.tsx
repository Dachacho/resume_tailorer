import { Link } from 'react-router-dom'
import { usePageTitle } from '../hooks/use-page-title'
import { buttonStyles } from '../components/ui/button-styles'
import { cn } from '../lib/cn'
import { SPACING } from '../lib/motion'

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <div className={cn(SPACING.page, 'flex flex-col items-center py-24 text-center')}>
      <p className="font-serif text-[0.9375rem] italic text-muted">Page not found</p>
      <h1 className="mt-4 max-w-[16ch] font-serif text-[clamp(2.25rem,6vw,3.75rem)] leading-[0.98] tracking-[-0.03em] text-ink">
        This page isn’t on the desk.
      </h1>
      <p className="mt-4 max-w-[44ch] text-[0.9375rem] leading-7 text-muted">
        The link may be old or mistyped. Head back home, or go straight to your dashboard if you’re
        signed in.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link to="/" className={buttonStyles('primary', 'md')}>
          Go to the home page
        </Link>
        <Link to="/dashboard" className={buttonStyles('secondary', 'md')}>
          Open dashboard
        </Link>
      </div>
    </div>
  )
}
