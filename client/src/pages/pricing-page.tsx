import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Check, CreditCard, ExternalLink } from 'lucide-react'
import { useAuth } from '../context/auth'
import { usePageTitle } from '../hooks/use-page-title'
import { Alert } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { buttonStyles } from '../components/ui/button-styles'
import { PageHeader } from '../components/ui/page-header'
import { createCheckout, isMockMode, openPortal } from '../lib/api'
import { errorMessage, isApiError } from '../lib/api-error'
import { cn } from '../lib/cn'
import { SPACING } from '../lib/motion'

const FREE_FEATURES = [
  '3 tailored .tex files each month',
  'Before and after match scores',
  'Original and tailored side by side',
  'Every run saved to your history',
]

const PRO_FEATURES = [
  'Unlimited tailored .tex files',
  'Everything in the Free plan',
  'Line-level change count on every run',
  'Manage billing from the customer portal',
]

type BillingNotice = 'checkout' | 'portal'

type Notice = { tone: 'success' | 'info'; title: string; body: string } | null

const FAQ = [
  {
    question: 'What counts as one tailor?',
    answer:
      'One .tex upload plus one job description sent through the model. Re-reading a saved run in history does not use another pass.',
  },
  {
    question: 'When do the free tailors reset?',
    answer: 'On the first day of each month. Your history stays available either way.',
  },
  {
    question: 'Does the download still compile?',
    answer:
      'Yes. The preamble, packages, custom commands, and document environment are preserved. The return value is a full .tex document, not Markdown.',
  },
  {
    question: 'What happens to my resume?',
    answer:
      'The file is used for that pass. The original LaTeX, the tailored LaTeX, the posting, and the scores are saved to your account so you can reopen them. Other users can’t see any of it.',
  },
  {
    question: 'Can I cancel Pro?',
    answer:
      'Yes. Open the customer portal from this page and cancel there. Pro stays active until the end of the paid period.',
  },
]

export function PricingPage() {
  const { user, refreshUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  usePageTitle('Pricing')
  const [busy, setBusy] = useState<'checkout' | 'portal' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paymentsUnavailable, setPaymentsUnavailable] = useState(false)

  const isPro = user?.plan === 'pro'

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const checkoutDone = params.get('mock_checkout')
    const portalDone = params.get('mock_portal')

    if (!checkoutDone && !portalDone) return

    const billingNotice: BillingNotice | null =
      checkoutDone === 'success' ? 'checkout' : portalDone === 'success' ? 'portal' : null

    navigate('/pricing', { replace: true, state: billingNotice ? { billingNotice } : null })
    void refreshUser().catch(() => undefined)
  }, [location.search, navigate, refreshUser])

  const billingNotice = (location.state as { billingNotice?: BillingNotice } | null)?.billingNotice
  const notice: Notice =
    billingNotice === 'checkout'
      ? {
          tone: 'success',
          title: 'You’re on Pro.',
          body: 'Unlimited tailoring is active in this demo. No charge was made; the plan is set locally.',
        }
      : billingNotice === 'portal'
        ? {
            tone: 'info',
            title: 'Back from the customer portal.',
            body: 'Billing changes are handled by Lemon Squeezy. Your plan is unchanged in this demo.',
          }
        : null

  async function handleCheckout() {
    setBusy('checkout')
    setError(null)
    try {
      const { url } = await createCheckout()
      window.location.assign(url)
    } catch (checkoutError) {
      setError(
        errorMessage(
          checkoutError,
          'Checkout couldn’t start. Nothing was charged. Try again in a moment.',
        ),
      )
      if (isApiError(checkoutError) && (checkoutError.status === 400 || checkoutError.status === 501)) {
        setPaymentsUnavailable(true)
      }
    } finally {
      setBusy(null)
    }
  }

  async function handlePortal() {
    setBusy('portal')
    setError(null)
    try {
      const { url } = await openPortal()
      window.location.assign(url)
    } catch (portalError) {
      setError(
        errorMessage(
          portalError,
          'The customer portal couldn’t open. Try again, or contact support if it keeps failing.',
        ),
      )
    } finally {
      setBusy(null)
    }
  }

  const disabled = busy !== null || paymentsUnavailable

  return (
    <div className={cn(SPACING.page, 'pb-12 pt-8 sm:pt-10')}>
      <PageHeader
        title="Pricing"
        description="Start with three .tex files a month. Move to Pro when you’re applying often enough that a cap gets in the way."
      />

      {notice ? (
        <Alert
          tone={notice.tone}
          title={notice.title}
          className="mt-5 max-w-2xl"
          action={
            <button
              type="button"
              onClick={() => navigate('/pricing', { replace: true, state: null })}
              className="text-[11.5px] font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-accent"
            >
              Dismiss
            </button>
          }
        >
          {notice.body}
        </Alert>
      ) : null}

      {error ? (
        <Alert
          tone="error"
          title={paymentsUnavailable ? 'Payments aren’t available here' : 'That didn’t open'}
          className="mt-5 max-w-2xl"
        >
          {error}
          {paymentsUnavailable ? ' The Free plan keeps working exactly as before.' : ''}
        </Alert>
      ) : null}

      <div className="mt-6 max-w-3xl overflow-hidden rounded-[10px] border border-line bg-surface">
        <div className="grid md:grid-cols-2 md:divide-x md:divide-line">
          <section className="flex flex-col p-5 sm:p-6" aria-labelledby="plan-free">
            <div className="flex items-center justify-between gap-3">
              <h2 id="plan-free" className="text-[13px] font-medium text-ink">
                Free
              </h2>
              {user && !isPro ? (
                <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10.5px] font-medium text-muted">
                  Current plan
                </span>
              ) : null}
            </div>
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-[32px] font-semibold leading-none tracking-[-0.03em] text-ink">
                $0
              </span>
              <span className="text-[11.5px] text-muted">forever</span>
            </p>
            <p className="mt-1.5 text-[12px] leading-5 text-muted">
              For an occasional application. No card, no trial countdown.
            </p>

            <ul className="mt-5 grid gap-2 border-t border-line pt-4">
              {FREE_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-[12.5px] leading-5 text-ink">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-6">
              {!user ? (
                <Link to="/login" className={buttonStyles('secondary', 'md', 'w-full')}>
                  Start free
                </Link>
              ) : isPro ? (
                <p className="text-[11.5px] leading-5 text-muted">Included with your Pro plan.</p>
              ) : (
                <Link to="/dashboard" className={buttonStyles('secondary', 'md', 'w-full')}>
                  Open dashboard
                </Link>
              )}
            </div>
          </section>

          <section className="flex flex-col border-t border-line p-5 sm:p-6 md:border-t-0" aria-labelledby="plan-pro">
            <div className="flex items-center justify-between gap-3">
              <h2 id="plan-pro" className="text-[13px] font-medium text-ink">
                Pro
              </h2>
              {isPro ? (
                <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-medium text-accent-text">
                  Current plan
                </span>
              ) : (
                <span className="rounded border border-line px-1.5 py-0.5 text-[10.5px] text-muted">
                  Unlimited
                </span>
              )}
            </div>
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-[32px] font-semibold leading-none tracking-[-0.03em] text-ink">
                $9
              </span>
              <span className="text-[11.5px] text-muted">/ month</span>
            </p>
            <p className="mt-1.5 text-[12px] leading-5 text-muted">
              For an active search. Billed monthly, cancel whenever the search ends.
            </p>

            <ul className="mt-5 grid gap-2 border-t border-line pt-4">
              {PRO_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-[12.5px] leading-5 text-ink">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-6">
              {!user ? (
                <Link to="/login" className={buttonStyles('primary', 'md', 'w-full')}>
                  Sign in to upgrade
                </Link>
              ) : isPro ? (
                <Button
                  size="md"
                  variant="secondary"
                  className="w-full"
                  loading={busy === 'portal'}
                  disabled={disabled}
                  onClick={handlePortal}
                >
                  {busy !== 'portal' ? <ExternalLink className="size-3.5" aria-hidden="true" /> : null}
                  Manage subscription
                </Button>
              ) : (
                <Button
                  size="md"
                  className="w-full"
                  loading={busy === 'checkout'}
                  disabled={disabled}
                  onClick={handleCheckout}
                >
                  {busy !== 'checkout' ? <CreditCard className="size-3.5" aria-hidden="true" /> : null}
                  Upgrade to Pro
                </Button>
              )}
              <p className="mt-2.5 text-[11px] leading-4 text-muted">
                {paymentsUnavailable
                  ? 'Payments aren’t configured on this deployment yet. Nothing was charged.'
                  : !user
                    ? 'Sign in first, then checkout opens here.'
                    : isPro
                      ? 'The demo portal is simulated. No billing changes are made.'
                      : isMockMode
                        ? 'Demo checkout upgrades this browser only. No payment is taken.'
                        : 'Checkout and billing are handled securely by Lemon Squeezy.'}
              </p>
            </div>
          </section>
        </div>
      </div>

      <section className="mt-10 max-w-2xl">
        <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-ink">
          Questions before upgrading
        </h2>
        <div className="mt-3 border-t border-line">
          {FAQ.map((entry) => (
            <details key={entry.question} className="group border-b border-line py-3">
              <summary className="cursor-pointer list-none text-[12.5px] font-medium text-ink marker:content-none">
                <span className="flex items-center justify-between gap-4">
                  {entry.question}
                  <span
                    className="text-muted transition-transform duration-150 group-open:rotate-45"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </span>
              </summary>
              <p className="mt-1.5 max-w-[64ch] pr-8 text-[12px] leading-5 text-muted">
                {entry.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
