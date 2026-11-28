import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full border border-line bg-surface-2 text-muted">
        {icon}
      </span>
      <h2 className="mt-4 font-serif text-[1.375rem] leading-tight tracking-[-0.01em] text-ink">
        {title}
      </h2>
      <p className="mt-2 max-w-[42ch] text-[0.875rem] leading-6 text-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}
