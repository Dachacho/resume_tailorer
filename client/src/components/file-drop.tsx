import { useId, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { FileCode2, Upload, X } from 'lucide-react'
import { buttonStyles } from './ui/button-styles'
import { cn } from '../lib/cn'
import { formatBytes } from '../lib/format'
import { ACCEPTED_FILE_TYPES } from '../lib/upload'

interface FileDropProps {
  id?: string
  file: File | null
  onFile: (file: File | null) => void
  error?: string | null
  disabled?: boolean
  detail?: string | null
  busy?: boolean
}

export function FileDrop({
  id,
  file,
  onFile,
  error,
  disabled = false,
  detail,
  busy = false,
}: FileDropProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const errorId = `${inputId}-error`

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (disabled) return
    const dropped = event.dataTransfer.files?.[0]
    if (dropped) onFile(dropped)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setDragging(false)
  }

  function handleChange(files: FileList | null) {
    const next = files?.[0]
    if (next) onFile(next)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        className="peer sr-only"
        tabIndex={file ? -1 : undefined}
        disabled={disabled}
        onChange={(event) => handleChange(event.target.files)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        data-testid="resume-input"
      />

      {file ? (
        <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2">
            <FileCode2 className="size-4 text-muted" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[12.5px] font-medium text-ink">{file.name}</p>
            <p className="text-[11.5px] text-muted">
              {detail ? `${detail} · ` : ''}
              {formatBytes(file.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className={buttonStyles('ghost', 'sm', 'hidden sm:inline-flex')}
          >
            Replace
          </button>
          <button
            type="button"
            onClick={() => onFile(null)}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-50"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragEnter={(event) => {
            event.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'rounded-lg border border-dashed transition-colors duration-150',
            dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-canvas',
            error && 'border-danger/60',
            disabled && 'opacity-60',
          )}
        >
          <label
            htmlFor={inputId}
            className="flex cursor-pointer flex-col items-center gap-2 rounded-lg px-4 py-6 text-center peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas peer-disabled:cursor-not-allowed"
          >
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-md border transition-colors',
                dragging ? 'border-accent/40 bg-canvas text-accent' : 'border-line bg-surface-2 text-muted',
              )}
            >
              <Upload className="size-3.5" aria-hidden="true" />
            </span>
            <span className="grid gap-0.5">
              <span className="text-[12.5px] font-medium text-ink">
                {busy ? 'Checking the LaTeX…' : dragging ? 'Drop to attach your .tex' : 'Drop your .tex here'}
              </span>
              <span className="text-[11.5px] text-muted">
                or{' '}
                <span className="text-ink underline decoration-line-strong underline-offset-2">
                  browse files
                </span>
              </span>
            </span>
            <span className="text-[11px] text-muted">LaTeX .tex, up to 2 MB</span>
          </label>
        </div>
      )}

      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-[12px] leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
