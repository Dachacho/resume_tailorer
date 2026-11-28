import { useEffect, useRef } from 'react'
import { cn } from '../lib/cn'
import { splitLines } from '../lib/latex'

const MAX_RENDERED_LINES = 700
const TOKEN_PATTERN = /(%.*|\\(?:[a-zA-Z@]+\*?|.)|[{}])/

function renderLine(line: string) {
  return line.split(TOKEN_PATTERN).map((part, index) => {
    if (!part) return null
    if (part.startsWith('%')) {
      return (
        <span key={index} className="text-muted">
          {part}
        </span>
      )
    }
    if (part.startsWith('\\')) {
      return (
        <span key={index} className="font-medium">
          {part}
        </span>
      )
    }
    if (part === '{' || part === '}') {
      return (
        <span key={index} className="text-muted">
          {part}
        </span>
      )
    }
    return <span key={index}>{part}</span>
  })
}

export function LatexCode({
  code,
  highlightLines,
  className,
  ariaLabel = 'LaTeX source',
  maxHeightClass = 'max-h-[420px] sm:max-h-[520px]',
  autoRevealChanges = false,
}: {
  code: string
  highlightLines?: Set<number>
  className?: string
  ariaLabel?: string
  maxHeightClass?: string
  autoRevealChanges?: boolean
}) {
  const allLines = splitLines(code)
  const lines = allLines.slice(0, MAX_RENDERED_LINES)
  const truncated = allLines.length > MAX_RENDERED_LINES
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = scrollRef.current
    if (!container) return

    if (!autoRevealChanges || !highlightLines?.size) {
      container.scrollTop = 0
      return
    }

    const firstChanged = Math.min(...highlightLines)
    const line = container.querySelector<HTMLElement>(`[data-line="${firstChanged}"]`)
    if (!line) return
    container.scrollTop = Math.max(0, line.offsetTop - container.clientHeight / 3)
  }, [autoRevealChanges, highlightLines])

  if (lines.length === 0) {
    return (
      <div className={cn('px-4 py-6 text-[12px] text-muted', className)}>
        This document is empty.
      </div>
    )
  }

  return (
    <div className={cn('min-w-0', className)}>
      <div
        ref={scrollRef}
        role="region"
        aria-label={`${ariaLabel}, ${allLines.length} lines`}
        className={cn('scroll-thin overflow-auto', maxHeightClass)}
        tabIndex={0}
      >
        <div className="min-w-max py-2.5 font-mono text-[11.5px] leading-[1.7] text-ink sm:text-[12px]">
          {lines.map((line, index) => {
            const highlighted = highlightLines?.has(index) ?? false
            return (
              <div
                key={index}
                data-line={index}
                className={cn(
                  'flex min-h-[1.7em]',
                  highlighted && 'bg-accent/[0.06] dark:bg-accent/[0.09]',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'sticky left-0 z-10 w-10 shrink-0 select-none border-r border-line/70 bg-surface px-2 text-right text-[10.5px] tabular-nums sm:w-11',
                    highlighted ? 'text-accent-text' : 'text-muted',
                  )}
                >
                  {index + 1}
                </span>
                <span className="whitespace-pre px-3">{line ? renderLine(line) : '\u00a0'}</span>
              </div>
            )
          })}
        </div>
      </div>

      {truncated ? (
        <p className="border-t border-line bg-surface px-3 py-2 text-[11px] text-muted">
          Showing the first {MAX_RENDERED_LINES.toLocaleString()} of{' '}
          {allLines.length.toLocaleString()} lines. Download the .tex to see the rest.
        </p>
      ) : null}
    </div>
  )
}
