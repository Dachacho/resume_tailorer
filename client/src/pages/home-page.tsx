import { Link } from 'react-router-dom'
import { ArrowRight, Check, FileCode2, Minus } from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { LatexCode } from '../components/latex-code'
import { buttonStyles } from '../components/ui/button-styles'
import { cn } from '../lib/cn'
import { SPACING } from '../lib/motion'

const HERO_LATEX = String.raw`\documentclass[10pt,letterpaper]{article}
\usepackage[margin=0.7in]{geometry}
\usepackage{enumitem}

\begin{document}

\section*{Summary}
Product designer with eight years shipping B2B tools.
% tailored: lead with the posting's language
\section*{Experience}
\textbf{Northwind Labs} --- Senior Product Designer
\hfill 2021--Present
\begin{itemize}
  \item Led design for activation and onboarding,
        with product and engineering.
  \item Built a 40-component design system used by
        three product teams.
\end{itemize}

\end{document}`

const HERO_HIGHLIGHTS = new Set([7, 8, 10, 11, 13, 14, 15, 16])

const STEPS = [
  {
    title: 'Upload your .tex',
    body: 'Drop in the LaTeX file you already maintain. It needs \\documentclass and a complete document environment; it can be up to 2 MB.',
  },
  {
    title: 'Paste the posting',
    body: 'The responsibilities, the requirements, the words the company keeps repeating. That is what the pass reads.',
  },
  {
    title: 'Take the tailored .tex',
    body: 'Compare original and tailored side by side, check the line-level changes, then copy it or download the file.',
  },
]

export function HomePage() {
  const { user } = useAuth()
  usePageTitle()
  const startTo = user ? '/dashboard' : '/login'

  return (
    <div>
      <section className="relative overflow-hidden border-b border-line">
        <div className="dot-field pointer-events-none absolute inset-0" aria-hidden="true" />
        <div
          className={cn(
            SPACING.page,
            'relative grid items-center gap-10 pb-14 pt-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:pb-20 lg:pt-20',
          )}
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-0.5 text-[11.5px] text-muted">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
              LaTeX in, LaTeX out
            </span>
            <h1 className="mt-5 max-w-[15ch] text-balance text-[clamp(2.5rem,6vw,4rem)] font-semibold leading-[1.01] tracking-[-0.04em] text-ink">
              Tailor the .tex, not the PDF.
            </h1>
            <p className="mt-5 max-w-[52ch] text-[14.5px] leading-6 text-muted">
              Upload your LaTeX resume, paste the posting, and download a version written for that
              role. The preamble, employers, and dates stay exactly as they are.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link to={startTo} className={buttonStyles('primary', 'lg')}>
                Tailor a resume
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <a href="#how-it-works" className={buttonStyles('secondary', 'lg')}>
                See how it works
              </a>
            </div>
            <p className="mt-4 text-[12px] text-muted">
              Free plan includes 3 tailors a month. .tex files up to 2 MB.
            </p>
          </div>

          <div className="min-w-0">
            <div className="overflow-hidden rounded-[10px] border border-line bg-surface">
              <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <FileCode2 className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                  <span className="truncate font-mono text-[11.5px] text-ink">alex-rivera.tex</span>
                </div>
                <span
                  className="inline-flex items-baseline gap-1 text-[11px] tabular-nums text-muted"
                  aria-label="Illustrative score: 58 before, 91 after"
                >
                  58
                  <span aria-hidden="true">→</span>
                  <span className="font-medium text-accent-text">91</span>
                </span>
              </div>
              <LatexCode
                code={HERO_LATEX}
                highlightLines={HERO_HIGHLIGHTS}
                ariaLabel="Example tailored LaTeX"
              />
              <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="size-3 text-success" aria-hidden="true" />
                  Preamble preserved
                </span>
                <span>8 lines changed</span>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-muted">
              Illustrative output. Scores estimate fit against one posting.
            </p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 border-b border-line">
        <div className={cn(SPACING.page, 'py-12 sm:py-16')}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-ink sm:text-[24px]">
              Three steps, one file
            </h2>
            <p className="max-w-[44ch] text-[12.5px] leading-5 text-muted sm:text-right">
              Nothing is rebuilt from scratch. The document you brought is the document that comes
              back.
            </p>
          </div>

          <ol className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-5">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-t border-line-strong pt-4">
                <span className="font-mono text-[11px] tabular-nums text-muted" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-2 text-[13.5px] font-medium text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-5 text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b border-line">
        <div
          className={cn(
            SPACING.page,
            'grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14',
          )}
        >
          <div>
            <h2 className="max-w-[18ch] text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[26px]">
              A rewrite you can read line by line.
            </h2>
            <p className="mt-3 max-w-[42ch] text-[13px] leading-6 text-muted">
              The model may reorder sections, reword bullets, and borrow the posting&rsquo;s
              vocabulary where your history supports it. It may not invent a single fact.
            </p>
          </div>

          <div className="grid overflow-hidden rounded-[10px] border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-line">
            <div className="p-5">
              <h3 className="text-[12px] font-medium text-ink">It may change</h3>
              <ul className="mt-3 grid gap-2.5">
                {[
                  'The order of sections and bullets',
                  'Wording, emphasis, and tense',
                  'Which bullets carry the posting’s language',
                ].map((entry) => (
                  <li key={entry} className="flex items-start gap-2 text-[12.5px] leading-5 text-muted">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-line p-5 sm:border-t-0">
              <h3 className="text-[12px] font-medium text-ink">It never changes</h3>
              <ul className="mt-3 grid gap-2.5">
                {[
                  'Employers, titles, dates, or degrees',
                  'Numbers and results you did not write',
                  'Your preamble, packages, or custom commands',
                ].map((entry) => (
                  <li key={entry} className="flex items-start gap-2 text-[12.5px] leading-5 text-muted">
                    <Minus className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div
          className={cn(
            SPACING.page,
            'flex flex-col gap-5 py-10 sm:flex-row sm:items-center sm:justify-between',
          )}
        >
          <div>
            <p className="text-[15px] font-medium tracking-[-0.01em] text-ink">
              One posting. One tailored .tex.
            </p>
            <p className="mt-1 text-[12.5px] text-muted">
              About a minute from upload to download.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to={startTo} className={buttonStyles('primary', 'lg')}>
              Tailor a resume
            </Link>
            {!user ? (
              <Link to="/pricing" className={buttonStyles('secondary', 'lg')}>
                See pricing
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  )
}
