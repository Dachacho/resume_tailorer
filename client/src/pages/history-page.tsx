import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, History, Plus } from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { ScorePair } from '../components/score-ledger'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { EmptyState } from '../components/ui/empty-state'
import { PageHeader } from '../components/ui/page-header'
import { getHistory } from '../lib/api'
import { errorMessage } from '../lib/api-error'
import { cn } from '../lib/cn'
import { excerpt, formatDate } from '../lib/format'
import { SPACING } from '../lib/motion'
import type { HistoryItem } from '../lib/types'

function HistorySkeleton() {
  return (
    <div className="mt-8 border-y border-line" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="grid animate-pulse gap-3 border-b border-line py-6 last:border-b-0 sm:grid-cols-[7rem_minmax(0,1fr)_7rem] sm:items-center"
        >
          <div className="h-3.5 w-20 rounded bg-line/80" />
          <div className="grid gap-2">
            <div className="h-3.5 w-40 rounded bg-line/80" />
            <div className="h-3 w-full max-w-md rounded bg-line/60" />
          </div>
          <div className="h-5 w-16 justify-self-start rounded bg-line/70 sm:justify-self-end" />
        </div>
      ))}
    </div>
  )
}

export function HistoryPage() {
  const { user } = useAuth()
  usePageTitle('History')
  const [history, setHistory] = useState<HistoryItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  const retry = useCallback(() => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getHistory(50, controller.signal)
      .then((items) => {
        if (!active) return
        setHistory(items)
        setError(null)
      })
      .catch((loadError: unknown) => {
        if (!active) return
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(errorMessage(loadError, 'Couldn’t load your history. Try again in a moment.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [reloadKey])

  return (
    <div className={cn(SPACING.page, 'pb-8 pt-10 sm:pt-14')}>
      <PageHeader
        title="History"
        description="Every tailored pass, with the scores it started and ended on. Open one to read the draft again."
        actions={
          history && history.length > 0 ? (
            <Link to="/dashboard" className={buttonStyles('primary', 'md')}>
              <Plus className="size-4" aria-hidden="true" />
              Tailor a resume
            </Link>
          ) : undefined
        }
      />

      {user ? (
        <p className="mt-4 text-[0.75rem] text-muted">
          {user.plan === 'pro'
            ? 'Pro plan · unlimited passes'
            : `${Math.max(user.tailorLimit - user.tailorsUsedThisMonth, 0)} of ${user.tailorLimit} free tailors left this month`}
        </p>
      ) : null}

      {loading ? (
        <div role="status">
          <span className="sr-only">Loading your history</span>
          <HistorySkeleton />
        </div>
      ) : error ? (
        <div className="mt-8 max-w-xl">
          <Alert tone="error" title="History didn’t load">
            {error}
          </Alert>
          <Button variant="secondary" className="mt-3" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !history || history.length === 0 ? (
        <EmptyState
          className="mt-8 max-w-3xl"
          icon={<History className="size-5" aria-hidden="true" />}
          title="No tailored resumes yet"
          description="Your first pass will show up here with its before and after scores. It takes about a minute."
          action={
            <Link to="/dashboard" className={buttonStyles('primary', 'md')}>
              Tailor my first resume
            </Link>
          }
        />
      ) : (
        <>
          <p className="mt-6 text-[0.75rem] text-muted">
            {history.length} {history.length === 1 ? 'pass' : 'passes'}, newest first
          </p>
          <ul className="mt-2 border-y border-line">
            {history.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/history/${item.id}`}
                  className="group grid gap-2 border-b border-line py-5 transition-colors last:border-b-0 hover:bg-surface-2/50 focus-visible:bg-surface-2/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:grid-cols-[7rem_minmax(0,1fr)_7rem] sm:items-center sm:gap-6"
                >
                  <span className="text-[0.75rem] tabular-nums text-muted">
                    {formatDate(item.createdAt)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-medium text-ink">
                      {item.originalFilename ?? 'Resume upload'}
                    </span>
                    <span className="mt-0.5 block text-[0.8125rem] leading-5 text-muted">
                      {excerpt(item.jobDescription, 130)}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 sm:justify-end">
                    <ScorePair before={item.scoreBefore} after={item.scoreAfter} />
                    <ChevronRight
                      className="size-4 text-muted transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
