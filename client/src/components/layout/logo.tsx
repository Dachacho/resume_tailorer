import { cn } from '../../lib/cn'

export function Logo({
  className,
  showWordmark = true,
}: {
  className?: string
  showWordmark?: boolean
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-ink font-mono text-[11px] font-semibold leading-none text-canvas"
        aria-hidden="true"
      >
        {'\\'}
      </span>
      {showWordmark ? (
        <span className="text-[13.5px] font-semibold leading-none tracking-[-0.015em] text-ink">
          Resume Tailorer
        </span>
      ) : null}
    </span>
  )
}
