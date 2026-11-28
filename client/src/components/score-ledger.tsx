import { motion, useReducedMotion } from 'motion/react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '../lib/cn'
import { clampScore } from '../lib/format'
import { SPRING_SOFT } from '../lib/motion'

function ScoreRow({
  label,
  value,
  tone,
  delay,
}: {
  label: string
  value: number
  tone: 'before' | 'after'
  delay: number
}) {
  const reducedMotion = useReducedMotion()

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[0.8125rem] font-medium text-muted">{label}</span>
        <span
          className={cn(
            'font-serif text-[2rem] leading-none tabular-nums tracking-[-0.02em]',
            tone === 'after' ? 'text-accent' : 'text-ink',
          )}
        >
          {value}
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full border border-line/70 bg-surface-2"
        role="img"
        aria-label={`${label} match score: ${value} out of 100`}
      >
        <motion.div
          className={cn('h-full rounded-full', tone === 'after' ? 'bg-accent' : 'bg-muted/50')}
          initial={reducedMotion ? false : { width: 0 }}
          animate={{ width: `${value}%` }}
          transition={reducedMotion ? { duration: 0 } : { ...SPRING_SOFT, delay }}
        />
      </div>
    </div>
  )
}

interface ScoreLedgerProps {
  before: number | null | undefined
  after: number | null | undefined
  className?: string
}

export function ScoreLedger({ before, after, className }: ScoreLedgerProps) {
  const safeBefore = clampScore(before)
  const safeAfter = clampScore(after)

  if (safeBefore === null || safeAfter === null) {
    return (
      <p className={cn('text-sm text-muted', className)}>
        Scores were not recorded for this run.
      </p>
    )
  }

  const delta = safeAfter - safeBefore
  const deltaLabel = `${delta > 0 ? '+' : ''}${delta}`
  const DeltaIcon = delta < 0 ? TrendingDown : TrendingUp
  const deltaTone =
    delta > 0
      ? 'border-success/30 bg-success-soft text-success'
      : delta < 0
        ? 'border-danger/30 bg-danger-soft text-danger'
        : 'border-line bg-surface-2 text-muted'

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[0.9375rem] font-medium text-ink">Match score</h3>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.75rem] font-medium',
            deltaTone,
          )}
          aria-label={`Score change: ${deltaLabel} points`}
        >
          <DeltaIcon className="size-3.5" aria-hidden="true" />
          {deltaLabel}
        </span>
      </div>
      <div className="mt-4 grid gap-4">
        <ScoreRow label="Before" value={safeBefore} tone="before" delay={0.05} />
        <ScoreRow label="After" value={safeAfter} tone="after" delay={0.18} />
      </div>
      <p className="mt-3 text-[0.75rem] leading-5 text-muted">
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
    return <span className={cn('text-sm text-muted', className)}>No scores</span>
  }

  return (
    <span
      className={cn('inline-flex items-baseline gap-1.5 font-serif tabular-nums', className)}
      aria-label={`Match score ${safeBefore} before, ${safeAfter} after`}
    >
      <span className="text-[1.0625rem] text-muted">{safeBefore}</span>
      <span className="text-[0.8125rem] text-muted" aria-hidden="true">
        →
      </span>
      <span className="text-[1.25rem] font-medium text-accent">{safeAfter}</span>
    </span>
  )
}
