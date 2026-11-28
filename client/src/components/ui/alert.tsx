import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { cn } from '../../lib/cn'

type AlertTone = 'error' | 'info' | 'success'

const tones: Record<AlertTone, { wrap: string; icon: ReactNode }> = {
  error: {
    wrap: 'border-danger/35 bg-danger-soft text-ink',
    icon: <CircleAlert className="size-4 shrink-0 text-danger" aria-hidden="true" />,
  },
  info: {
    wrap: 'border-line bg-surface-2 text-ink',
    icon: <Info className="size-4 shrink-0 text-muted" aria-hidden="true" />,
  },
  success: {
    wrap: 'border-success/35 bg-success-soft text-ink',
    icon: <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />,
  },
}

interface AlertProps {
  tone?: AlertTone
  title?: string
  children: ReactNode
  className?: string
  action?: ReactNode
}

export function Alert({ tone = 'info', title, children, className, action }: AlertProps) {
  const { wrap, icon } = tones[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', wrap, className)}
    >
      <span className="mt-0.5">{icon}</span>
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium">{title}</p> : null}
        <div className={cn('leading-6', title && 'mt-0.5 text-muted')}>{children}</div>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  )
}
