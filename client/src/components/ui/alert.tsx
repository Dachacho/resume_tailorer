import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { cn } from '../../lib/cn'

type AlertTone = 'error' | 'info' | 'success'

const tones: Record<AlertTone, { wrap: string; icon: ReactNode }> = {
  error: {
    wrap: 'border-danger/30 bg-danger-soft',
    icon: <CircleAlert className="size-3.5 shrink-0 text-danger" aria-hidden="true" />,
  },
  info: {
    wrap: 'border-line bg-surface',
    icon: <Info className="size-3.5 shrink-0 text-muted" aria-hidden="true" />,
  },
  success: {
    wrap: 'border-success/30 bg-success-soft',
    icon: <CircleCheck className="size-3.5 shrink-0 text-success" aria-hidden="true" />,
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
      className={cn('flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[12.5px]', wrap, className)}
    >
      <span className="mt-px">{icon}</span>
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium text-ink">{title}</p> : null}
        <div className={cn('leading-5 text-muted', title && 'mt-0.5')}>{children}</div>
        {action ? <div className="mt-2.5">{action}</div> : null}
      </div>
    </div>
  )
}
