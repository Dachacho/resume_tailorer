import { TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '../lib/cn'
import { clampScore } from '../lib/format'

function ScoreRow({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'before' | 'after'
}) {
  return (
    <div
      className={cn(
        'rounded-md border bg-canvas p-2.5',
        tone === 'after' ? 'border-accent/25' : 'border-line',
      )}
    >
      <p className="text-[11px] text-muted">{label}</p>
      <p
        className={cn(
          'mt-0.5 text-[26px] font-semibold leading-none tabular-nums tracking-[-0.03em]',
          tone === 'after' ? 'text-accent-text' : 'text-ink',
        )}
      >
        {value}
      </p>
      <div
        className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2"
        role="img"
        aria-label={`${label} match score: ${value} out of 100`}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-200',
            tone === 'after' ? 'bg-accent' : 'bg-muted/60',
          )}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  )
}

interface ScorePanelProps {
  before: number | null | undefined
  after: number | null | undefined
  className?: string
}

export function ScorePanel({ before, after, className }: ScorePanelProps) {
  const safeBefore = clampScore(before)
  const safeAfter = clampScore(after)

  if (safeBefore === null || safeAfter === null) {
    return (
      <p className={cn('text-[12.5px] text-muted', className)}>
        Scores were not recorded for this run.
      </p>
    )
  }

  const delta = safeAfter - safeBefore
  const deltaLabel = `${delta > 0 ? '+' : ''}${delta}`
  const DeltaIcon = delta < 0 ? TrendingDown : TrendingUp
  const deltaTone =
    delta > 0
      ? 'border-accent/20 bg-accent-soft text-accent-text'
      : delta < 0
        ? 'border-danger/30 bg-danger-soft text-danger'
        : 'border-line bg-surface-2 text-muted'

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[12px] font-medium text-ink">Match score</h3>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
            deltaTone,
          )}
          aria-label={`Score change: ${deltaLabel} points`}
        >
          <DeltaIcon className="size-3" aria-hidden="true" />
          {deltaLabel}
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <ScoreRow label="Before" value={safeBefore} tone="before" />
        <ScoreRow label="After" value={safeAfter} tone="after" />
      </div>
      <p className="mt-2.5 text-[11px] leading-4 text-muted">
        Estimated against this posting. A hiring manager may weigh things differently.
      </p>
    </div>
  )
}

export function ScorePair({
  before,
  after,
  className,
}: {
  before: number | null | undefined
  after: number | null | undefined
  className?: string
}) {
  const safeBefore = clampScore(before)
  const safeAfter = clampScore(after)

  if (safeBefore === null || safeAfter === null) {
    return <span className={cn('text-[12px] text-muted', className)}>No scores</span>
  }

  return (
    <span
      className={cn('inline-flex items-baseline gap-1 text-[12px] tabular-nums', className)}
      aria-label={`Match score ${safeBefore} before, ${safeAfter} after`}
    >
      <span className="text-muted">{safeBefore}</span>
      <span className="text-[10px] text-muted" aria-hidden="true">
        →
      </span>
      <span className="font-medium text-ink">{safeAfter}</span>
    </span>
  )
}
