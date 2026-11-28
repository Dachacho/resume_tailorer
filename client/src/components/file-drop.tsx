import { useId, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { FileText, FileUp, X } from 'lucide-react'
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
}

export function FileDrop({ id, file, onFile, error, disabled = false }: FileDropProps) {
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
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft">
            <FileText className="size-5 text-accent" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{file.name}</p>
            <p className="text-[0.75rem] text-muted">{formatBytes(file.size)} · ready to tailor</p>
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
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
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
            'rounded-xl border border-dashed transition-colors',
            dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface',
            error && 'border-danger/60',
          )}
        >
          <label
            htmlFor={inputId}
            className="flex cursor-pointer flex-col items-center gap-3 rounded-xl px-5 py-8 text-center peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas"
          >
            <span
              className={cn(
                'flex size-11 items-center justify-center rounded-full border transition-colors',
                dragging
                  ? 'border-accent/40 bg-surface text-accent'
                  : 'border-line bg-surface-2 text-muted',
              )}
            >
              <FileUp className="size-5" aria-hidden="true" />
            </span>
            <span className="grid gap-0.5">
              <span className="text-sm font-medium text-ink">
                {dragging ? 'Drop to attach your resume' : 'Drop your resume here'}
              </span>
              <span className="text-[0.8125rem] text-muted">
                or <span className="text-accent underline decoration-accent/40 underline-offset-2">browse files</span>
              </span>
            </span>
            <span className="text-[0.6875rem] text-muted">PDF or DOCX, up to 10 MB</span>
          </label>
        </div>
      )}

      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-[0.8125rem] leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
