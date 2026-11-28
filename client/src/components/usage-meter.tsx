import { cn } from '../lib/cn'
import type { User } from '../lib/types'

export function UsageMeter({ user, className }: { user: User; className?: string }) {
  const isPro = user.plan === 'pro'
  const limit = Math.max(user.tailorLimit, 1)
  const used = Math.min(user.tailorsUsedThisMonth, limit)
  const remaining = Math.max(limit - used, 0)
  const atLimit = !isPro && remaining === 0

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-4">
        <p className="text-[12px] font-medium text-ink">{isPro ? 'Pro plan' : 'Free plan'}</p>
        <p className="text-[11.5px] tabular-nums text-muted">
          {isPro ? 'Unlimited' : `${used} / ${limit} used`}
        </p>
      </div>

      {isPro ? (
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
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
                'h-1 flex-1 rounded-full transition-colors duration-150',
                index < used ? 'bg-ink' : 'bg-line-strong',
              )}
            />
          ))}
        </div>
      )}

      <p className="mt-2 text-[11.5px] leading-5 text-muted">
        {isPro
          ? 'No monthly cap.'
          : atLimit
            ? 'All free tailors used. They reset on the 1st.'
            : `${remaining} ${remaining === 1 ? 'tailor' : 'tailors'} left. Resets on the 1st.`}
      </p>
    </div>
  )
}
