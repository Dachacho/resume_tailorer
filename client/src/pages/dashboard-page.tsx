import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  History,
  LockKeyhole,
  RotateCcw,
} from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { FileDrop } from '../components/file-drop'
import { LatexViewer } from '../components/latex-viewer'
import { ScorePanel } from '../components/score-panel'
import { UsageMeter } from '../components/usage-meter'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { PageHeader } from '../components/ui/page-header'
import { getHealth, tailorResume } from '../lib/api'
import { errorMessage, isApiError } from '../lib/api-error'
import { cn } from '../lib/cn'
import { formatDateTime, lineCount } from '../lib/format'
import { SPACING } from '../lib/motion'
import type { TailorResult } from '../lib/types'
import { inspectLatexFile } from '../lib/upload'

const MIN_DESCRIPTION = 20
const MAX_DESCRIPTION = 20_000

export function DashboardPage() {
  const { user, refreshUser, mockMode } = useAuth()
  usePageTitle('New tailor')

  const [file, setFile] = useState<File | null>(null)
  const [sourceLatex, setSourceLatex] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [checkingFile, setCheckingFile] = useState(false)
  const [jobDescription, setJobDescription] = useState('')
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [limitReached, setLimitReached] = useState(false)
  const [result, setResult] = useState<TailorResult | null>(null)
  const [sourceFilename, setSourceFilename] = useState<string | null>(null)
  const [demoMode, setDemoMode] = useState(mockMode)

  const resultHeadingRef = useRef<HTMLHeadingElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const fileCheckRef = useRef(0)

  useEffect(() => {
    return () => {
      fileCheckRef.current += 1
    }
  }, [])

  useEffect(() => {
    if (result) resultHeadingRef.current?.focus()
  }, [result])

  useEffect(() => {
    if (mockMode) return
    let active = true
    getHealth()
      .then((health) => {
        if (active) setDemoMode(health.mockMode)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [mockMode])

  if (!user) return null

  const remaining =
    user.plan === 'pro' ? Number.POSITIVE_INFINITY : Math.max(user.tailorLimit - user.tailorsUsedThisMonth, 0)
  const atLimit = user.plan === 'free' && (limitReached || remaining === 0)

  async function handleFile(nextFile: File | null) {
    setApiError(null)
    if (!nextFile) {
      fileCheckRef.current += 1
      setFile(null)
      setSourceLatex(null)
      setFileError(null)
      setCheckingFile(false)
      return
    }

    const checkId = fileCheckRef.current + 1
    fileCheckRef.current = checkId
    setCheckingFile(true)
    setFileError(null)

    const inspection = await inspectLatexFile(nextFile)
    if (checkId !== fileCheckRef.current) return

    setCheckingFile(false)
    if (inspection.error) {
      setFile(null)
      setSourceLatex(null)
      setFileError(inspection.error)
      return
    }

    setFile(nextFile)
    setSourceLatex(inspection.text)
    setFileError(null)
  }

  async function handleLoadSample() {
    if (!import.meta.env.DEV || import.meta.env.VITE_MOCK_API !== 'true') return
    setApiError(null)
    setCheckingFile(true)
    try {
      const { default: sampleLatex } = await import('../mocks/sample-resume.tex?raw')
      const sampleFile = new File([sampleLatex], 'alex-rivera.tex', { type: 'text/x-tex' })
      fileCheckRef.current += 1
      setFile(sampleFile)
      setSourceLatex(sampleLatex)
      setFileError(null)
    } catch {
      setFileError('The sample file could not be loaded. Choose a .tex from disk instead.')
    } finally {
      setCheckingFile(false)
    }
  }

  function handleDescriptionChange(value: string) {
    setJobDescription(value)
    setApiError(null)
    if (descriptionError && value.trim().length >= MIN_DESCRIPTION) setDescriptionError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || !sourceLatex) {
      setFileError('Choose a .tex resume before tailoring.')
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

    try {
      const nextResult = await tailorResume(file, trimmed)
      setResult(nextResult)
      setSourceFilename(file.name)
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

  function handleReset() {
    setResult(null)
    setSourceFilename(null)
    setFile(null)
    setSourceLatex(null)
    setFileError(null)
    setJobDescription('')
    setDescriptionError(null)
    setApiError(null)
    requestAnimationFrame(() => document.getElementById('resume-file')?.focus())
  }

  return (
    <div className={cn(SPACING.page, 'pb-12 pt-8 sm:pt-10')}>
      {result ? (
        <div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-success">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Tailored
              </p>
              <h1
                ref={resultHeadingRef}
                tabIndex={-1}
                className="mt-1 truncate text-[22px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[26px]"
              >
                {sourceFilename ?? 'Tailored resume'}
              </h1>
              <p className="mt-1 text-[12px] text-muted">
                {formatDateTime(result.createdAt)} · {lineCount(result.tailoredLatex)} lines
              </p>
            </div>
            <Button variant="secondary" onClick={handleReset} className="shrink-0 self-start">
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Tailor another
            </Button>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
            <LatexViewer
              sourceLatex={sourceLatex}
              tailoredLatex={result.tailoredLatex}
              filename={sourceFilename}
            />

            <aside className="grid gap-4">
              <div className="panel p-3.5">
                <ScorePanel before={result.scoreBefore} after={result.scoreAfter} />
              </div>

              {result.suggestions.length > 0 ? (
                <div className="panel p-3.5">
                  <h2 className="text-[12px] font-medium text-ink">What changed</h2>
                  <ul className="mt-2.5 grid gap-2">
                    {result.suggestions.map((suggestion) => (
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
                <UsageMeter user={user} />
                <div className="mt-3 border-t border-line pt-2.5">
                  <Link
                    to="/pricing"
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-ink hover:text-accent-text"
                  >
                    {user.plan === 'pro'
                      ? 'Manage subscription'
                      : atLimit
                        ? 'Upgrade for unlimited'
                        : 'See what Pro adds'}
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      ) : (
        <div>
          <PageHeader
            title="New tailor"
            description="Upload the LaTeX resume you maintain and paste the posting. You get the same document, reordered and reworded for that role, with every fact intact."
            actions={
              <Link to="/history" className={buttonStyles('secondary', 'md')}>
                <History className="size-3.5" aria-hidden="true" />
                History
              </Link>
            }
          />

          {demoMode ? (
            <Alert tone="info" title="Demo mode" className="mt-5 max-w-3xl">
              This server reorders bullets by keyword relevance instead of rewriting them with AI.
              Add <code className="font-mono text-[11px]">OPENAI_API_KEY</code> and set{' '}
              <code className="font-mono text-[11px]">MOCK_EXTERNALS=false</code> for sentence-level
              tailoring.
            </Alert>
          ) : null}

          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
            <div className="min-w-0">
              {atLimit ? (
                <div className="panel p-6">
                  <span className="flex size-8 items-center justify-center rounded-md border border-line bg-surface-2 text-muted">
                    <LockKeyhole className="size-4" aria-hidden="true" />
                  </span>
                  <h2 className="mt-3 text-[18px] font-semibold tracking-[-0.02em] text-ink">
                    You&rsquo;ve used all three free tailors this month.
                  </h2>
                  <p className="mt-1.5 max-w-[52ch] text-[13px] leading-6 text-muted">
                    They reset on the 1st. Pro removes the monthly cap and keeps every run in one
                    place.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link to="/pricing" className={buttonStyles('primary', 'md')}>
                      See Pro
                    </Link>
                    <Link to="/history" className={buttonStyles('secondary', 'md')}>
                      View past runs
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="panel p-4 sm:p-5">
                  {apiError ? (
                    <Alert tone="error" title="That pass didn’t go through" className="mb-5">
                      {apiError}
                    </Alert>
                  ) : null}

                  <fieldset disabled={submitting || checkingFile} className="m-0 min-w-0 border-0 p-0">
                    <div>
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="text-[12.5px] font-medium text-ink">Resume</h2>
                        <span className="text-[11.5px] text-muted">.tex · 2 MB max</span>
                      </div>
                      <div className="mt-2.5">
                        <FileDrop
                          id="resume-file"
                          file={file}
                          onFile={handleFile}
                          error={fileError}
                          disabled={submitting}
                          busy={checkingFile}
                          detail={sourceLatex ? `${lineCount(sourceLatex)} lines` : null}
                        />
                      </div>
                      {mockMode ? (
                        <button
                          type="button"
                          onClick={handleLoadSample}
                          disabled={checkingFile}
                          className="mt-2 text-[11.5px] text-muted underline decoration-line-strong underline-offset-2 transition-colors hover:text-ink disabled:opacity-50"
                        >
                          Use the sample .tex
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-5 border-t border-line pt-5">
                      <div className="flex items-baseline justify-between gap-3">
                        <label htmlFor="job-description" className="text-[12.5px] font-medium text-ink">
                          Job description
                        </label>
                        <span className="text-[11px] tabular-nums text-muted">
                          {jobDescription.length.toLocaleString()} / 20,000
                        </span>
                      </div>
                      <textarea
                        ref={descriptionRef}
                        id="job-description"
                        value={jobDescription}
                        onChange={(event) => handleDescriptionChange(event.target.value)}
                        rows={8}
                        placeholder="Paste the posting here. Responsibilities, requirements, and the language the company keeps using."
                        aria-describedby={
                          descriptionError
                            ? 'job-description-hint job-description-error'
                            : 'job-description-hint'
                        }
                        aria-invalid={descriptionError ? true : undefined}
                        className={cn(
                          'field-input scroll-thin mt-2.5 min-h-40 resize-y',
                          descriptionError && 'border-danger/60',
                        )}
                      />
                      {descriptionError ? (
                        <p
                          id="job-description-error"
                          role="alert"
                          className="mt-2 text-[12px] leading-5 text-danger"
                        >
                          {descriptionError}
                        </p>
                      ) : null}
                      <p id="job-description-hint" className="field-hint mt-2">
                        At least 20 characters. The full posting gives the model more to work with.
                      </p>
                    </div>

                    <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-[11.5px] leading-5 text-muted">
                        {user.plan === 'pro'
                          ? 'Pro plan. Unlimited tailors.'
                          : remaining === 1
                            ? 'This is your last free tailor this month.'
                            : `${remaining} free tailors left this month.`}
                      </p>
                      <Button
                        type="submit"
                        loading={submitting}
                        disabled={checkingFile}
                        size="lg"
                        className="sm:min-w-44"
                      >
                        {submitting ? 'Tailoring…' : 'Tailor resume'}
                      </Button>
                    </div>
                  </fieldset>

                  <p role="status" className="sr-only">
                    {submitting
                      ? 'Tailoring in progress. Reading the LaTeX, matching the posting, and rewriting the document.'
                      : ''}
                  </p>
                </form>
              )}
            </div>

            <aside className="hidden lg:sticky lg:top-20 lg:block">
              <div className="panel p-3.5">
                <UsageMeter user={user} />
              </div>
              <div className="mt-4 border-t border-line pt-4">
                <h2 className="text-[12px] font-medium text-ink">What stays fixed</h2>
                <ul className="mt-2 grid gap-2 text-[11.5px] leading-5 text-muted">
                  <li>The preamble, packages, and custom commands.</li>
                  <li>Employers, titles, dates, degrees, and metrics.</li>
                  <li>The file format: you download a compilable .tex.</li>
                </ul>
              </div>
              <div className="mt-4 border-t border-line pt-4">
                <h2 className="text-[12px] font-medium text-ink">Before you paste</h2>
                <ul className="mt-2 grid gap-2 text-[11.5px] leading-5 text-muted">
                  <li>Include the full requirements list, not just the title.</li>
                  <li>Keep the numbers already in your resume; they carry weight.</li>
                  <li>Tailor one posting at a time.</li>
                </ul>
                <Link
                  to="/history"
                  className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-ink hover:text-accent-text"
                >
                  See past tailors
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
