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
        'flex flex-col items-center rounded-[10px] border border-dashed border-line-strong px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex size-8 items-center justify-center rounded-md border border-line bg-surface text-muted">
        {icon}
      </span>
      <h2 className="mt-3 text-[14px] font-medium text-ink">{title}</h2>
      <p className="mt-1 max-w-[44ch] text-[12.5px] leading-5 text-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
