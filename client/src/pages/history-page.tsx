import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, FileCode2, History, Plus } from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { ScorePair } from '../components/score-panel'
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

const ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(0,1.5fr)_96px_minmax(0,1fr)_72px_14px] sm:gap-x-4'

function HistorySkeleton() {
  return (
    <div className="panel mt-3 overflow-hidden" aria-hidden="true">
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className={cn(ROW_GRID, 'animate-pulse border-b border-line px-3.5 py-3.5 last:border-b-0')}
        >
          <div className="h-3.5 w-40 rounded bg-line" />
          <div className="hidden h-3 w-16 rounded bg-line sm:block" />
          <div className="hidden h-3 w-full max-w-sm rounded bg-line/70 sm:block" />
          <div className="h-3.5 w-12 justify-self-end rounded bg-line" />
          <div className="hidden size-3 rounded bg-line sm:block" />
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
    <div className={cn(SPACING.page, 'pb-12 pt-8 sm:pt-10')}>
      <PageHeader
        title="History"
        description="Every tailored .tex, with the posting and the scores it started and ended on. Open a run to read or download the file again."
        actions={
          history && history.length > 0 ? (
            <Link to="/dashboard" className={buttonStyles('primary', 'md')}>
              <Plus className="size-3.5" aria-hidden="true" />
              New tailor
            </Link>
          ) : undefined
        }
      />

      {user ? (
        <p className="mt-3 text-[11.5px] text-muted">
          {user.plan === 'pro'
            ? 'Pro plan. Unlimited tailors.'
            : `${Math.max(user.tailorLimit - user.tailorsUsedThisMonth, 0)} of ${user.tailorLimit} free tailors left this month`}
        </p>
      ) : null}

      {loading ? (
        <div role="status">
          <span className="sr-only">Loading your history</span>
          <HistorySkeleton />
        </div>
      ) : error ? (
        <div className="mt-6 max-w-xl">
          <Alert tone="error" title="History didn’t load">
            {error}
          </Alert>
          <Button variant="secondary" className="mt-2.5" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !history || history.length === 0 ? (
        <EmptyState
          className="mt-6 max-w-2xl"
          icon={<History className="size-3.5" aria-hidden="true" />}
          title="No tailored resumes yet"
          description="Your first pass will show up here with both LaTeX versions and the before and after scores. It takes about a minute."
          action={
            <Link to="/dashboard" className={buttonStyles('primary', 'md')}>
              Tailor a resume
            </Link>
          }
        />
      ) : (
        <>
          <p className="mt-5 text-[11.5px] text-muted">
            {history.length} {history.length === 1 ? 'run' : 'runs'}, newest first
          </p>
          <div className="panel mt-2 overflow-hidden">
            <div
              className={cn(
                ROW_GRID,
                'hidden border-b border-line bg-surface px-3.5 py-2 text-[11px] font-medium text-muted sm:grid',
              )}
            >
              <span>File</span>
              <span>Date</span>
              <span>Posting</span>
              <span className="text-right">Score</span>
              <span className="sr-only">Open</span>
            </div>
            <ul className="divide-y divide-line">
              {history.map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/history/${item.id}`}
                    className={cn(
                      ROW_GRID,
                      'group px-3.5 py-3 transition-colors duration-150 hover:bg-surface-2/70 focus-visible:bg-surface-2/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <FileCode2
                          className="hidden size-3.5 shrink-0 text-muted sm:block"
                          aria-hidden="true"
                        />
                        <span className="truncate text-[13px] font-medium text-ink">
                          {item.originalFilename ?? 'resume.tex'}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted sm:hidden">
                        {formatDate(item.createdAt)} · {excerpt(item.jobDescription, 56)}
                      </span>
                    </span>
                    <span className="hidden text-[11.5px] tabular-nums text-muted sm:block">
                      {formatDate(item.createdAt)}
                    </span>
                    <span className="hidden min-w-0 truncate text-[11.5px] text-muted sm:block">
                      {excerpt(item.jobDescription, 120)}
                    </span>
                    <span className="justify-self-end">
                      <ScorePair before={item.scoreBefore} after={item.scoreAfter} />
                    </span>
                    <ChevronRight
                      className="hidden size-3.5 text-muted transition-transform duration-150 group-hover:translate-x-0.5 sm:block"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  )
}
