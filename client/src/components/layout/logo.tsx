import { cn } from '../../lib/cn'

export function Logo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 24 24" className="size-7 shrink-0" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="var(--accent)" />
        <path
          d="M6.2 8h11.6M6.2 12h8.2M6.2 16h5.2"
          stroke="var(--accent-contrast)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="17.4" cy="16" r="1.6" fill="var(--accent-contrast)" />
      </svg>
      {showWordmark ? (
        <span className="font-serif text-[1.0625rem] font-semibold leading-none tracking-[-0.01em] text-ink">
          Resume Tailorer
        </span>
      ) : null}
    </span>
  )
}
