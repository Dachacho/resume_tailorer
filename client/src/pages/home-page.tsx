import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import type { Variants } from 'motion/react'
import { ArrowRight, Check } from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { buttonStyles } from '../components/ui/button-styles'
import { cn } from '../lib/cn'
import { SPACING, SPRING_UI } from '../lib/motion'

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
}

const item: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: SPRING_UI },
}

const proofItem: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { ...SPRING_UI, delay: 0.12 } },
}

function ProofSheet() {
  return (
    <div className="relative">
      <div
        className="absolute -left-4 inset-y-8 hidden w-px bg-line-strong/70 sm:block"
        aria-hidden="true"
      />
      <div className="sheet overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            <span className="text-[0.75rem] font-medium tracking-[0.01em] text-muted">
              Sample pass
            </span>
          </div>
          <div className="flex items-baseline gap-2 font-serif tabular-nums">
            <span className="text-[0.9375rem] text-muted">54</span>
            <ArrowRight className="size-3.5 self-center text-muted" aria-hidden="true" />
            <span className="text-[1.375rem] font-medium leading-none text-accent">88</span>
          </div>
        </div>

        <div className="px-5 py-6 sm:px-6">
          <p className="text-[0.6875rem] font-medium text-muted">Original</p>
          <p className="mt-1.5 text-[0.875rem] leading-6 text-muted line-through decoration-line-strong/80 decoration-1">
            Responsible for working with product teams on various design initiatives to improve the
            user experience across the platform.
          </p>

          <div className="mt-6 border-l-2 border-accent pl-4">
            <p className="text-[0.6875rem] font-medium text-accent">Tailored</p>
            <p className="mt-1.5 text-[0.9375rem] leading-6 text-ink">
              Led design for{' '}
              <span className="rounded-[3px] bg-accent-soft px-0.5 text-ink">activation</span> and{' '}
              <span className="rounded-[3px] bg-accent-soft px-0.5 text-ink">onboarding</span> with
              product and engineering, from discovery to shipped interface.
            </p>
          </div>

          <div className="mt-6 grid gap-2 border-t border-line pt-4 text-[0.75rem] leading-5 text-muted">
            <p className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
              Named the actual surface area instead of “various initiatives.”
            </p>
            <p className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
              Kept the employer, scope, and every claim already on the resume.
            </p>
          </div>
        </div>
      </div>
      <p className="mt-3 text-right text-[0.6875rem] text-muted">
        Illustrative output · scores are estimates
      </p>
    </div>
  )
}

export function HomePage() {
  const { user } = useAuth()
  const reducedMotion = useReducedMotion()
  usePageTitle()
  const startTo = user ? '/dashboard' : '/login'
  const initial = reducedMotion ? false : 'hidden'

  return (
    <div>
      <section className={cn(SPACING.page, 'pb-16 pt-12 sm:pb-24 sm:pt-20')}>
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <motion.div variants={container} initial={initial} animate="show">
            <motion.h1
              variants={item}
              className="max-w-[13ch] font-serif text-[clamp(2.75rem,7vw,4.75rem)] font-normal leading-[0.95] tracking-[-0.035em] text-ink"
            >
              Stop sending the same resume.
            </motion.h1>
            <motion.p
              variants={item}
              className="mt-6 max-w-[48ch] text-[1.0625rem] leading-7 text-muted"
            >
              Paste the job posting and upload the resume you have. You get a version written for
              that role — reordered, reworded, and aligned to its language — with the match score
              before and after. Nothing invented.
            </motion.p>
            <motion.div variants={item} className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={startTo} className={buttonStyles('primary', 'lg')}>
                Tailor my resume
              </Link>
              <a href="#how-it-works" className={buttonStyles('ghost', 'lg')}>
                See how it works
              </a>
            </motion.div>
            <motion.p variants={item} className="mt-5 text-[0.8125rem] leading-6 text-muted">
              Free plan includes 3 tailors a month. PDF or DOCX up to 10 MB.
            </motion.p>
          </motion.div>

          <motion.div variants={proofItem} initial={initial} animate="show">
            <ProofSheet />
          </motion.div>
        </div>
      </section>

      <section className="border-y border-line bg-surface/50">
        <div className={cn(SPACING.page, 'py-14 sm:py-16')}>
          <h2 className="max-w-[24ch] font-serif text-[clamp(1.625rem,3.4vw,2.25rem)] leading-[1.08] tracking-[-0.02em] text-ink">
            Three things a pass fixes
          </h2>
          <div className="mt-10 grid gap-9 sm:grid-cols-3 sm:gap-8">
            {[
              {
                title: 'The order',
                body: 'The experience that matters for this role moves to the top, where the first read actually lands.',
              },
              {
                title: 'The vocabulary',
                body: 'Postings and resumes often describe the same work in different words. We use the posting’s terms only where your history supports them.',
              },
              {
                title: 'The noise',
                body: 'Bullets that carry no weight for this posting come out. Roles, dates, and education stay exactly as they were.',
              },
            ].map((entry) => (
              <div key={entry.title} className="border-t border-line-strong/70 pt-5">
                <h3 className="font-serif text-[1.25rem] leading-tight tracking-[-0.01em] text-ink">
                  {entry.title}
                </h3>
                <p className="mt-2 text-[0.875rem] leading-6 text-muted">{entry.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className={cn(SPACING.page, 'scroll-mt-28 py-16 sm:py-24')}>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <h2 className="max-w-[14ch] font-serif text-[clamp(1.875rem,4vw,2.75rem)] leading-[1.02] tracking-[-0.025em] text-ink">
              One pass, three steps.
            </h2>
            <p className="mt-4 max-w-[36ch] text-[0.9375rem] leading-7 text-muted">
              About a minute of your time. No cover letter, no rebuild from scratch, no account
              setup beyond signing in.
            </p>
          </div>

          <ol className="grid gap-0">
            {[
              {
                title: 'Upload the resume you use now',
                body: 'PDF or DOCX, up to 10 MB. It stays attached to your account, not to a public link.',
              },
              {
                title: 'Paste the whole posting',
                body: 'Responsibilities, requirements, the parts a keyword scan would read. We use all of it.',
              },
              {
                title: 'Read the draft, then take it',
                body: 'Check the before and after scores and the list of changes. Copy the markdown or download it as a file.',
              },
            ].map((step, index) => (
              <li
                key={step.title}
                className="grid grid-cols-[2.75rem_1fr] gap-4 border-t border-line py-6 first:border-t-0 first:pt-0 sm:grid-cols-[3.5rem_1fr]"
              >
                <span
                  className="font-serif text-[1.75rem] leading-none tabular-nums text-accent/70"
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="text-[1.0625rem] font-medium leading-snug text-ink">{step.title}</h3>
                  <p className="mt-1.5 max-w-[54ch] text-[0.875rem] leading-6 text-muted">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-line">
        <div className={cn(SPACING.page, 'grid gap-8 py-16 sm:py-20 lg:grid-cols-2 lg:gap-16')}>
          <h2 className="max-w-[15ch] font-serif text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.0] tracking-[-0.03em] text-ink">
            We rewrite. We don’t invent.
          </h2>
          <div className="max-w-[52ch] space-y-4 text-[0.9375rem] leading-7 text-muted">
            <p>
              Tailoring goes wrong when it starts adding jobs, degrees, or numbers that were never
              yours. This tool works the other way: it improves the wording you brought, pulls the
              relevant work forward, and uses the posting’s vocabulary only where it is true.
            </p>
            <p>
              You still read the draft before it goes anywhere. Scores are an estimate of fit
              against the posting, not a promise about a hiring decision.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div
          className={cn(
            SPACING.page,
            'flex flex-col gap-6 py-14 sm:flex-row sm:items-center sm:justify-between sm:py-16',
          )}
        >
          <p className="max-w-[34ch] font-serif text-[clamp(1.5rem,3vw,2rem)] leading-[1.12] tracking-[-0.02em] text-ink">
            The next application can read like it was written for the job.
          </p>
          <Link to={startTo} className={buttonStyles('primary', 'lg', 'self-start sm:self-auto')}>
            Tailor my resume
          </Link>
        </div>
      </section>
    </div>
  )
}
