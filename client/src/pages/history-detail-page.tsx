import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, History, RotateCcw } from 'lucide-react'
import { usePageTitle } from '../hooks/use-page-title'
import { LatexViewer } from '../components/latex-viewer'
import { ScorePanel } from '../components/score-panel'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { EmptyState } from '../components/ui/empty-state'
import { PageHeader } from '../components/ui/page-header'
import { PageLoader } from '../components/ui/spinner'
import { getHistory } from '../lib/api'
import { errorMessage } from '../lib/api-error'
import { cn } from '../lib/cn'
import { formatDateTime, lineCount } from '../lib/format'
import { SPACING } from '../lib/motion'
import type { HistoryItem } from '../lib/types'

export function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>()
  usePageTitle('Past tailor')
  const [entry, setEntry] = useState<{ id: string; item: HistoryItem | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const retry = useCallback(() => {
    setError(null)
    setEntry(null)
    setReloadKey((key) => key + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getHistory(100, controller.signal)
      .then((history) => {
        if (!active) return
        const match = history.find((entryItem) => entryItem.id === id) ?? null
        setEntry({ id: id ?? '', item: match })
        setError(null)
      })
      .catch((loadError: unknown) => {
        if (!active) return
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(errorMessage(loadError, 'Couldn’t load that run. Try again in a moment.'))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [id, reloadKey])

  const loading = !error && entry?.id !== id
  const item = entry && entry.id === id ? entry.item : null
  const notFound = !loading && !error && !item

  return (
    <div className={cn(SPACING.page, 'pb-12 pt-8 sm:pt-10')}>
      <Link
        to="/history"
        className="inline-flex items-center gap-1.5 rounded-md text-[12px] text-muted transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        All history
      </Link>

      {loading ? (
        <PageLoader label="Loading this run…" />
      ) : error ? (
        <div className="mt-6 max-w-xl">
          <Alert tone="error" title="That run didn’t load">
            {error}
          </Alert>
          <Button variant="secondary" className="mt-2.5" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : notFound || !item ? (
        <EmptyState
          className="mt-6 max-w-2xl"
          icon={<History className="size-3.5" aria-hidden="true" />}
          title="That run isn’t here"
          description="It may have been removed, or the link is wrong. Your other runs are still in history."
          action={
            <Link to="/history" className={buttonStyles('primary', 'md')}>
              Back to history
            </Link>
          }
        />
      ) : (
        <div className="mt-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <PageHeader
              title={item.originalFilename ?? 'resume.tex'}
              description={`Tailored ${formatDateTime(item.createdAt)}${
                item.tailoredLatex ? ` · ${lineCount(item.tailoredLatex)} lines` : ''
              }`}
            />
            <Link to="/dashboard" className={buttonStyles('primary', 'md', 'shrink-0 self-start')}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Tailor another
            </Link>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
            <LatexViewer
              sourceLatex={item.sourceLatex}
              tailoredLatex={item.tailoredLatex}
              filename={item.originalFilename}
            />

            <aside className="grid gap-4">
              <div className="panel p-3.5">
                <ScorePanel before={item.scoreBefore} after={item.scoreAfter} />
              </div>

              {item.suggestions && item.suggestions.length > 0 ? (
                <div className="panel p-3.5">
                  <h2 className="text-[12px] font-medium text-ink">What changed</h2>
                  <ul className="mt-2.5 grid gap-2">
                    {item.suggestions.map((suggestion) => (
                      <li
                        key={suggestion}
                        className="flex items-start gap-2 text-[12px] leading-5 text-muted"
                      >
                        <Check className="mt-0.5 size-3 shrink-0 text-success" aria-hidden="true" />
                        <span>{suggestion}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="panel p-3.5">
                <h2 className="text-[12px] font-medium text-ink">Job description used</h2>
                <p className="scroll-thin mt-2 max-h-56 overflow-y-auto whitespace-pre-line pr-1 text-[11.5px] leading-5 text-muted">
                  {item.jobDescription}
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  )
}
