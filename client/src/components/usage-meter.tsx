import { cn } from '../lib/cn'
import type { User } from '../lib/types'

export function UsageMeter({ user, className }: { user: User; className?: string }) {
  const isPro = user.plan === 'pro'
  const limit = Math.max(user.tailorLimit, 1)
  const remaining = Math.max(limit - user.tailorsUsedThisMonth, 0)

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-4">
        <p className="text-[0.8125rem] font-medium text-ink">
          {isPro ? 'Pro plan' : 'Free plan'}
        </p>
        <p className="text-[0.75rem] text-muted">
          {isPro ? 'Unlimited' : `${remaining} of ${limit} left`}
        </p>
      </div>

      {isPro ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <span className="block h-full w-full rounded-full bg-accent" />
        </div>
      ) : (
        <div
          className="mt-2 flex gap-1"
          role="img"
          aria-label={`${remaining} of ${limit} free tailors left this month`}
        >
          {Array.from({ length: limit }).map((_, index) => (
            <span
              key={index}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors',
                index < remaining ? 'bg-accent' : 'bg-line-strong/60',
              )}
            />
          ))}
        </div>
      )}

      <p className="mt-2 text-[0.75rem] leading-5 text-muted">
        {isPro
          ? 'No monthly cap.'
          : remaining === 0
            ? 'All free tailors used. They reset on the 1st.'
            : 'Resets on the 1st.'}
      </p>
    </div>
  )
}
