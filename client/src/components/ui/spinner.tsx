import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/cn'

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Loader2 className={cn('size-4 animate-spin', className)} aria-hidden="true" />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  )
}

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[52svh] flex-col items-center justify-center gap-3" role="status">
      <Loader2 className="size-5 animate-spin text-muted" aria-hidden="true" />
      <p className="text-[12.5px] text-muted">{label}</p>
    </div>
  )
}
