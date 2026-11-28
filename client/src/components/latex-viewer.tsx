import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { Button } from './ui/button'
import { LatexCode } from './latex-code'
import { PdfDiffViewer } from './pdf-diff-viewer'
import { cn } from '../lib/cn'
import { copyText, downloadLatex } from '../lib/files'
import { compareLatex } from '../lib/latex'

type Tab = 'original' | 'tailored' | 'pdf'

interface LatexViewerProps {
  sourceLatex: string | null
  tailoredLatex: string | null
  filename: string | null
  className?: string
}

const tabClass = (active: boolean) =>
  cn(
    'inline-flex h-7 items-center rounded-[5px] px-2.5 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
    active
      ? 'bg-canvas text-ink shadow-[0_1px_2px_rgba(10,10,10,0.07)] dark:shadow-none'
      : 'text-muted hover:text-ink',
  )

export function LatexViewer({ sourceLatex, tailoredLatex, filename, className }: LatexViewerProps) {
  const baseId = useId()
  const [tab, setTab] = useState<Tab>(tailoredLatex ? 'tailored' : 'original')
  const [copied, setCopied] = useState<Tab | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const copyTimer = useRef<number | null>(null)

  const diff = useMemo(
    () => compareLatex(sourceLatex ?? '', tailoredLatex ?? ''),
    [sourceLatex, tailoredLatex],
  )

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    }
  }, [])

  const activeText =
    tab === 'tailored' ? tailoredLatex : tab === 'original' ? sourceLatex : null

  function tabId(next: Tab) {
    return `${baseId}-${next}-tab`
  }

  function panelId(next: Tab) {
    return `${baseId}-${next}-panel`
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return
    }
    event.preventDefault()

    const available: Tab[] = (['original', 'tailored', 'pdf'] as Tab[]).filter((candidate) => {
      if (candidate === 'original') return Boolean(sourceLatex)
      if (candidate === 'tailored') return Boolean(tailoredLatex)
      return Boolean(sourceLatex && tailoredLatex)
    })

    const current = Math.max(0, available.indexOf(tab))
    const next =
      event.key === 'Home'
        ? available[0]
        : event.key === 'End'
          ? available[available.length - 1]
          : event.key === 'ArrowRight'
            ? available[(current + 1) % available.length]
            : available[(current - 1 + available.length) % available.length]

    if (!next) return
    setTab(next)
    requestAnimationFrame(() => document.getElementById(tabId(next))?.focus())
  }

  async function handleCopy() {
    if (!activeText) return
    setActionError(null)
    try {
      await copyText(activeText)
      setCopied(tab)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(null), 2200)
    } catch {
      setActionError('Copy didn’t work in this browser. Select the code and copy it manually.')
    }
  }

  function handleDownload() {
    if (!tailoredLatex) return
    setActionError(null)
    try {
      downloadLatex(tailoredLatex, filename)
    } catch {
      setActionError('The download couldn’t start. Try again, or copy the LaTeX instead.')
    }
  }

  return (
    <div className={cn('panel min-w-0 overflow-hidden', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-2.5 py-2">
        <div
          role="tablist"
          aria-label="Which LaTeX version to show"
          className="inline-flex rounded-md border border-line bg-surface-2 p-0.5"
        >
          <button
            type="button"
            role="tab"
            id={tabId('original')}
            aria-selected={tab === 'original'}
            aria-controls={panelId('original')}
            tabIndex={tab === 'original' ? 0 : -1}
            disabled={!sourceLatex}
            onClick={() => setTab('original')}
            onKeyDown={handleTabKey}
            title={sourceLatex ? undefined : 'The original LaTeX wasn’t saved for this run.'}
            className={cn(tabClass(tab === 'original'), !sourceLatex && 'cursor-not-allowed opacity-40')}
          >
            Original
          </button>
          <button
            type="button"
            role="tab"
            id={tabId('tailored')}
            aria-selected={tab === 'tailored'}
            aria-controls={panelId('tailored')}
            tabIndex={tab === 'tailored' ? 0 : -1}
            disabled={!tailoredLatex}
            onClick={() => setTab('tailored')}
            onKeyDown={handleTabKey}
            className={cn(tabClass(tab === 'tailored'), !tailoredLatex && 'cursor-not-allowed opacity-40')}
          >
            Tailored
          </button>
          <button
            type="button"
            role="tab"
            id={tabId('pdf')}
            aria-selected={tab === 'pdf'}
            aria-controls={panelId('pdf')}
            tabIndex={tab === 'pdf' ? 0 : -1}
            disabled={!sourceLatex || !tailoredLatex}
            onClick={() => setTab('pdf')}
            onKeyDown={handleTabKey}
            title={!sourceLatex || !tailoredLatex ? 'Both LaTeX versions are needed for a PDF diff.' : undefined}
            className={cn(
              tabClass(tab === 'pdf'),
              (!sourceLatex || !tailoredLatex) && 'cursor-not-allowed opacity-40',
            )}
          >
            PDF diff
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {tab !== 'pdf' && tab === 'tailored' && sourceLatex && tailoredLatex ? (
            <span className="hidden rounded border border-line bg-canvas px-1.5 py-0.5 text-[11px] tabular-nums text-muted sm:inline-flex">
              {diff.changedCount} {diff.changedCount === 1 ? 'line' : 'lines'} changed
            </span>
          ) : null}
          {tab !== 'pdf' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCopy}
            disabled={!activeText}
            aria-label={tab === 'tailored' ? 'Copy tailored LaTeX' : 'Copy original LaTeX'}
          >
            {copied === tab ? (
              <Check className="size-3.5 text-success" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            {copied === tab ? 'Copied' : 'Copy'}
          </Button>
          ) : null}
          {tab !== 'pdf' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleDownload}
            disabled={!tailoredLatex}
            aria-label="Download tailored .tex"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Download .tex
          </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <p role="alert" className="border-b border-line bg-danger-soft px-3 py-2 text-[11.5px] text-danger">
          {actionError}
        </p>
      ) : null}

      <div
        role="tabpanel"
        id={panelId(tab)}
        aria-labelledby={tabId(tab)}
        className="min-w-0 bg-surface"
      >
        {tab === 'pdf' ? (
          <PdfDiffViewer
            sourceLatex={sourceLatex}
            tailoredLatex={tailoredLatex}
          />
        ) : activeText ? (
          <LatexCode
            code={activeText}
            highlightLines={
              tab === 'tailored' && sourceLatex ? diff.addedLineIndexes : undefined
            }
            ariaLabel={tab === 'tailored' ? 'Tailored LaTeX source' : 'Original LaTeX source'}
            autoRevealChanges={tab === 'tailored' && Boolean(sourceLatex)}
          />
        ) : (
          <p className="px-3 py-6 text-[12px] leading-5 text-muted">
            {tab === 'tailored'
              ? 'The tailored LaTeX wasn’t saved for this run. Tailor the posting again to get a fresh file.'
              : 'The original LaTeX wasn’t saved for this run, so there is nothing to compare.'}
          </p>
        )}
      </div>

      <span role="status" className="sr-only">
        {copied ? `${copied === 'tailored' ? 'Tailored' : 'Original'} LaTeX copied to clipboard.` : ''}
      </span>
    </div>
  )
}
