import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  History,
  LockKeyhole,
  RotateCcw,
} from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { FileDrop } from '../components/file-drop'
import { MarkdownDocument } from '../components/markdown-document'
import { ScoreLedger } from '../components/score-ledger'
import { UsageMeter } from '../components/usage-meter'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { PageHeader } from '../components/ui/page-header'
import { tailorResume } from '../lib/api'
import { errorMessage, isApiError } from '../lib/api-error'
import { cn } from '../lib/cn'
import { copyText, downloadMarkdown, markdownFilename } from '../lib/files'
import { formatDateTime } from '../lib/format'
import { SPACING } from '../lib/motion'
import { validateResumeFile } from '../lib/upload'
import type { TailorResult } from '../lib/types'

const MIN_DESCRIPTION = 20
const MAX_DESCRIPTION = 20_000

export function DashboardPage() {
  const { user, refreshUser } = useAuth()
  usePageTitle('Tailor a resume')

  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [jobDescription, setJobDescription] = useState('')
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [limitReached, setLimitReached] = useState(false)
  const [result, setResult] = useState<TailorResult | null>(null)
  const [sourceFilename, setSourceFilename] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle')
  const [actionError, setActionError] = useState<string | null>(null)

  const resultHeadingRef = useRef<HTMLHeadingElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const copyTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    }
  }, [])

  useEffect(() => {
    if (result) resultHeadingRef.current?.focus()
  }, [result])

  if (!user) return null

  const remaining =
    user.plan === 'pro'
      ? Number.POSITIVE_INFINITY
      : Math.max(user.tailorLimit - user.tailorsUsedThisMonth, 0)
  const atLimit = user.plan === 'free' && (limitReached || remaining === 0)

  function handleFile(nextFile: File | null) {
    setApiError(null)
    if (!nextFile) {
      setFile(null)
      setFileError(null)
      return
    }
    const validationError = validateResumeFile(nextFile)
    if (validationError) {
      setFile(null)
      setFileError(validationError)
      return
    }
    setFile(nextFile)
    setFileError(null)
  }

  function handleDescriptionChange(value: string) {
    setJobDescription(value)
    setApiError(null)
    if (descriptionError && value.trim().length >= MIN_DESCRIPTION) setDescriptionError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) {
      setFileError('Choose a PDF or DOCX resume before tailoring.')
      document.getElementById('resume-file')?.focus()
      return
    }

    const trimmed = jobDescription.trim()
    if (trimmed.length < MIN_DESCRIPTION) {
      setDescriptionError(`Paste at least ${MIN_DESCRIPTION} characters of the job description.`)
      descriptionRef.current?.focus()
      return
    }
    if (trimmed.length > MAX_DESCRIPTION) {
      setDescriptionError('Keep the job description under 20,000 characters.')
      descriptionRef.current?.focus()
      return
    }

    setSubmitting(true)
    setApiError(null)
    setFileError(null)
    setDescriptionError(null)
    setActionError(null)

    try {
      const nextResult = await tailorResume(file, trimmed)
      setResult(nextResult)
      setSourceFilename(file.name)
      setCopyState('idle')
      void refreshUser().catch(() => undefined)
    } catch (error) {
      if (isApiError(error) && error.status === 403) {
        setLimitReached(true)
        void refreshUser().catch(() => undefined)
      }
      setApiError(
        errorMessage(
          error,
          'The tailor request failed. Your resume was not changed. Try again in a moment.',
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCopy() {
    if (!result) return
    setActionError(null)
    try {
      await copyText(result.tailoredResume)
      setCopyState('copied')
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopyState('idle'), 2200)
    } catch {
      setActionError('Copy didn’t work in this browser. Select the draft and copy it manually.')
    }
  }

  function handleDownload() {
    if (!result) return
    setActionError(null)
    try {
      downloadMarkdown(result.tailoredResume, markdownFilename(sourceFilename))
    } catch {
      setActionError('The download couldn’t start. Try again, or copy the markdown instead.')
    }
  }

  function handleReset() {
    setResult(null)
    setSourceFilename(null)
    setFile(null)
    setFileError(null)
    setJobDescription('')
    setDescriptionError(null)
    setApiError(null)
    setActionError(null)
    setCopyState('idle')
    requestAnimationFrame(() => document.getElementById('resume-file')?.focus())
  }

  return (
    <div className={cn(SPACING.page, 'pb-8 pt-10 sm:pt-14')}>
      {result ? (
        <div>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-success">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Tailored draft ready
              </p>
              <h1
                ref={resultHeadingRef}
                tabIndex={-1}
                className="mt-2 max-w-[26ch] text-balance font-serif text-[clamp(2rem,4.5vw,2.875rem)] leading-[1.02] tracking-[-0.025em] text-ink focus:outline-none"
              >
                Your resume, written for this role.
              </h1>
              <p className="mt-2.5 text-[0.8125rem] text-muted">
                {sourceFilename ?? 'Resume'} · {formatDateTime(result.createdAt)}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={handleCopy}>
                {copyState === 'copied' ? (
                  <Check className="size-4 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copyState === 'copied' ? 'Copied' : 'Copy markdown'}
              </Button>
              <Button variant="secondary" onClick={handleDownload}>
                <Download className="size-4" aria-hidden="true" />
                Download .md
              </Button>
              <Button onClick={handleReset} className="w-full sm:w-auto">
                <RotateCcw className="size-4" aria-hidden="true" />
                Tailor another
              </Button>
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
                <ScoreLedger before={result.scoreBefore} after={result.scoreAfter} />
              </div>

              {result.suggestions.length > 0 ? (
                <div className="sheet p-5">
                  <h2 className="text-[0.9375rem] font-medium text-ink">What changed</h2>
                  <ul className="mt-3 grid gap-2.5">
                    {result.suggestions.map((suggestion) => (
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

              <div
                className={cn(
                  'rounded-2xl border p-5',
                  atLimit
                    ? 'border-accent/30 bg-accent-soft'
                    : 'border-line bg-surface-2/60',
                )}
              >
                <UsageMeter user={user} />
                <div className="mt-3 border-t border-line/80 pt-3">
                  {user.plan === 'pro' ? (
                    <Link
                      to="/pricing"
                      className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-ink hover:text-accent"
                    >
                      Manage subscription
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  ) : atLimit ? (
                    <Link
                      to="/pricing"
                      className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-accent hover:underline"
                    >
                      Upgrade for unlimited passes
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      to="/pricing"
                      className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-ink hover:text-accent"
                    >
                      See what Pro adds
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            </aside>

            <div className="sheet min-w-0 p-5 sm:p-8">
              <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                <h2 className="text-[0.9375rem] font-medium text-ink">Tailored resume</h2>
                <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[0.6875rem] text-muted">
                  Markdown
                </span>
              </div>
              <MarkdownDocument markdown={result.tailoredResume} className="mt-6" />
            </div>
          </div>
        </div>
      ) : (
        <div>
          <PageHeader
            title="Tailor a resume"
            description="Upload the resume you use now and paste the posting. The draft keeps your experience and changes how it is framed."
            actions={
              <div className="flex items-center gap-2">
                <Link to="/history" className={buttonStyles('secondary', 'sm')}>
                  <History className="size-4" aria-hidden="true" />
                  History
                </Link>
              </div>
            }
          />

          <div className="mt-6 rounded-xl border border-line bg-surface-2/60 px-4 py-3 sm:hidden">
            <UsageMeter user={user} />
          </div>

          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
            <div className="max-w-3xl">
              <div className="mb-4 hidden sm:block lg:hidden">
                <UsageMeter user={user} className="max-w-xs" />
              </div>

              {atLimit ? (
                <div className="sheet p-6 sm:p-8">
                  <span className="flex size-11 items-center justify-center rounded-full border border-accent/30 bg-accent-soft text-accent">
                    <LockKeyhole className="size-5" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 font-serif text-[1.75rem] leading-tight tracking-[-0.02em] text-ink">
                    You’ve used all three free tailors this month.
                  </h2>
                  <p className="mt-2 max-w-[48ch] text-[0.9375rem] leading-7 text-muted">
                    They reset on the 1st. Pro removes the monthly cap and keeps your history in
                    one place.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link to="/pricing" className={buttonStyles('primary', 'md')}>
                      See Pro
                    </Link>
                    <Link to="/history" className={buttonStyles('secondary', 'md')}>
                      View past runs
                    </Link>
                  </div>
                </div>
              ) : (
              <form onSubmit={handleSubmit} noValidate className="sheet p-5 sm:p-7">
                {apiError ? (
                  <Alert tone="error" title="That pass didn’t go through" className="mb-6">
                    {apiError}
                  </Alert>
                ) : null}

                <fieldset disabled={submitting} className="m-0 min-w-0 border-0 p-0">
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="text-[0.9375rem] font-medium text-ink">
                        <span className="mr-2 font-serif text-muted" aria-hidden="true">
                          01
                        </span>
                        Resume
                      </h2>
                      <span className="text-[0.75rem] text-muted">PDF or DOCX · 10 MB max</span>
                    </div>
                    <div className="mt-3">
                      <FileDrop
                        id="resume-file"
                        file={file}
                        onFile={handleFile}
                        error={fileError}
                        disabled={submitting}
                      />
                    </div>
                  </div>

                  <div className="mt-7 border-t border-line pt-6">
                    <div className="flex items-baseline justify-between gap-3">
                      <label
                        htmlFor="job-description"
                        className="text-[0.9375rem] font-medium text-ink"
                      >
                        <span className="mr-2 font-serif text-muted" aria-hidden="true">
                          02
                        </span>
                        Job description
                      </label>
                      <span className="text-[0.75rem] tabular-nums text-muted">
                        {jobDescription.length.toLocaleString()} / 20,000
                      </span>
                    </div>
                    <textarea
                      ref={descriptionRef}
                      id="job-description"
                      value={jobDescription}
                      onChange={(event) => handleDescriptionChange(event.target.value)}
                      rows={9}
                      placeholder="Paste the posting here — responsibilities, requirements, and the language the company uses."
                      aria-describedby={
                        descriptionError
                          ? 'job-description-hint job-description-error'
                          : 'job-description-hint'
                      }
                      aria-invalid={descriptionError ? true : undefined}
                      className={cn('field-input mt-3 min-h-44 resize-y', descriptionError && 'border-danger/60')}
                    />
                    {descriptionError ? (
                      <p
                        id="job-description-error"
                        role="alert"
                        className="mt-2 text-[0.8125rem] leading-5 text-danger"
                      >
                        {descriptionError}
                      </p>
                    ) : null}
                    <p id="job-description-hint" className="field-hint mt-2">
                      Paste the whole posting, at least 20 characters. More context gives the model
                      more to work with.
                    </p>
                  </div>

                  <div className="mt-7 flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[0.75rem] leading-5 text-muted">
                      {user.plan === 'pro'
                        ? 'Pro plan · unlimited tailors.'
                        : remaining === 1
                          ? 'This is your last free tailor this month.'
                          : `This pass uses one of your ${remaining} free tailors this month.`}
                    </p>
                    <Button type="submit" loading={submitting} size="lg" className="sm:min-w-52">
                      {submitting ? 'Tailoring your resume…' : 'Tailor my resume'}
                    </Button>
                  </div>
                </fieldset>

                <p role="status" className="sr-only">
                  {submitting
                    ? 'Tailoring in progress. Reading the resume, matching keywords, and rewriting bullets.'
                    : ''}
                </p>
              </form>
              )}
            </div>

            <aside className="hidden lg:sticky lg:top-24 lg:block">
              <div className="border-t border-line-strong/70 pt-4">
                <UsageMeter user={user} />
              </div>
              <div className="mt-6 border-t border-line pt-4">
                <h2 className="text-[0.75rem] font-medium text-ink">Before you paste</h2>
                <ul className="mt-2.5 grid gap-2.5 text-[0.75rem] leading-5 text-muted">
                  <li>Include the full requirements list, not just the job title.</li>
                  <li>
                    Keep the numbers and results already in your resume; they carry the most weight.
                  </li>
                  <li>Tailor one posting at a time. A blended description dilutes the draft.</li>
                </ul>
                <Link
                  to="/history"
                  className="mt-4 inline-flex items-center gap-1 text-[0.75rem] font-medium text-ink hover:text-accent"
                >
                  See past passes
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </Link>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  )
}
