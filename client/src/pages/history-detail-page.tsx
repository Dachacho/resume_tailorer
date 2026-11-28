import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Copy, Download, FileWarning, History, RotateCcw } from 'lucide-react'
import { usePageTitle } from '../hooks/use-page-title'
import { MarkdownDocument } from '../components/markdown-document'
import { ScoreLedger } from '../components/score-ledger'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { EmptyState } from '../components/ui/empty-state'
import { PageHeader } from '../components/ui/page-header'
import { PageLoader } from '../components/ui/spinner'
import { getHistory } from '../lib/api'
import { errorMessage } from '../lib/api-error'
import { cn } from '../lib/cn'
import { copyText, downloadMarkdown, markdownFilename } from '../lib/files'
import { formatDateTime } from '../lib/format'
import { SPACING } from '../lib/motion'
import type { HistoryItem } from '../lib/types'

export function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>()
  usePageTitle('Past pass')
  const [entry, setEntry] = useState<{ id: string; item: HistoryItem | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle')
  const [actionError, setActionError] = useState<string | null>(null)
  const copyTimer = useRef<number | null>(null)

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
        setError(errorMessage(loadError, 'Couldn’t load that pass. Try again in a moment.'))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [id, reloadKey])

  const loading = !error && entry?.id !== id
  const item = entry && entry.id === id ? entry.item : null
  const notFound = !loading && !error && !item

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    }
  }, [])

  async function handleCopy() {
    if (!item?.resultMarkdown) return
    setActionError(null)
    try {
      await copyText(item.resultMarkdown)
      setCopyState('copied')
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopyState('idle'), 2200)
    } catch {
      setActionError('Copy didn’t work in this browser. Select the draft and copy it manually.')
    }
  }

  function handleDownload() {
    if (!item?.resultMarkdown) return
    setActionError(null)
    try {
      downloadMarkdown(item.resultMarkdown, markdownFilename(item.originalFilename))
    } catch {
      setActionError('The download couldn’t start. Try again, or copy the markdown instead.')
    }
  }

  return (
    <div className={cn(SPACING.page, 'pb-8 pt-10 sm:pt-14')}>
      <Link
        to="/history"
        className="inline-flex items-center gap-1.5 rounded-md text-[0.8125rem] text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        All history
      </Link>

      {loading ? (
        <PageLoader label="Loading this pass…" />
      ) : error ? (
        <div className="mt-8 max-w-xl">
          <Alert tone="error" title="That pass didn’t load">
            {error}
          </Alert>
          <Button variant="secondary" className="mt-3" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : notFound || !item ? (
        <EmptyState
          className="mt-8 max-w-3xl"
          icon={<History className="size-5" aria-hidden="true" />}
          title="That pass isn’t here"
          description="It may have been removed, or the link is wrong. Your other runs are still in history."
          action={
            <Link to="/history" className={buttonStyles('primary', 'md')}>
              Back to history
            </Link>
          }
        />
      ) : (
        <div className="mt-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <PageHeader
              title={item.originalFilename ?? 'Tailored resume'}
              description={`Tailored ${formatDateTime(item.createdAt)}`}
            />
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={handleCopy}
                disabled={!item.resultMarkdown}
              >
                {copyState === 'copied' ? (
                  <Check className="size-4 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copyState === 'copied' ? 'Copied' : 'Copy markdown'}
              </Button>
              <Button
                variant="secondary"
                onClick={handleDownload}
                disabled={!item.resultMarkdown}
              >
                <Download className="size-4" aria-hidden="true" />
                Download .md
              </Button>
              <Link to="/dashboard" className={buttonStyles('primary', 'md')}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Tailor another
              </Link>
            </div>
          </div>

          <span role="status" className="sr-only">
            {copyState === 'copied' ? 'Tailored resume copied to clipboard.' : ''}
          </span>

          {actionError ? (
            <Alert tone="error" className="mt-5">
              {actionError}
            </Alert>
          ) : null}

          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <aside className="order-first grid content-start gap-5 lg:order-last">
              <div className="sheet p-5">
                <ScoreLedger before={item.scoreBefore} after={item.scoreAfter} />
              </div>

              {item.suggestions && item.suggestions.length > 0 ? (
                <div className="sheet p-5">
                  <h2 className="text-[0.9375rem] font-medium text-ink">What changed</h2>
                  <ul className="mt-3 grid gap-2.5">
                    {item.suggestions.map((suggestion) => (
                      <li
                        key={suggestion}
                        className="flex items-start gap-2 text-[0.8125rem] leading-6 text-muted"
                      >
                        <Check className="mt-1 size-3.5 shrink-0 text-success" aria-hidden="true" />
                        <span>{suggestion}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <details className="sheet p-5">
                <summary className="cursor-pointer text-[0.9375rem] font-medium text-ink marker:text-accent">
                  Job description used
                </summary>
                <p className="mt-3 max-h-64 overflow-y-auto whitespace-pre-line pr-1 text-[0.8125rem] leading-6 text-muted">
                  {item.jobDescription}
                </p>
              </details>
            </aside>

            <div className="sheet min-w-0 p-5 sm:p-8">
              <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                <h2 className="text-[0.9375rem] font-medium text-ink">Tailored resume</h2>
                <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[0.6875rem] text-muted">
                  Markdown
                </span>
              </div>
              {item.resultMarkdown ? (
                <MarkdownDocument markdown={item.resultMarkdown} className="mt-6" />
              ) : (
                <div className="mt-5">
                  <Alert tone="info" title="No draft saved">
                    The scores were recorded, but the tailored text wasn’t kept for this run.
                  </Alert>
                </div>
              )}
            </div>
          </div>

          {!item.resultMarkdown ? (
            <p className="mt-4 flex items-center gap-2 text-[0.75rem] text-muted">
              <FileWarning className="size-3.5" aria-hidden="true" />
              Run the posting again from the dashboard to get a fresh draft.
            </p>
          ) : null}
        </div>
      )}
    </div>
  )
}
