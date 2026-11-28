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
  '3 tailored resumes each month',
  'Before and after match scores',
  'Every pass saved to your history',
  'Copy or download the draft as Markdown',
]

const PRO_FEATURES = [
  'Unlimited tailored resumes',
  'Everything in the Free plan',
  'Manage billing from the customer portal',
  'Cancel any time; access lasts to the end of the period',
]

type BillingNotice = 'checkout' | 'portal'

type Notice = { tone: 'success' | 'info'; title: string; body: string } | null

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
          body: 'Unlimited tailoring is active in this demo. No charge was made; your plan is set to Pro on the local server.',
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
    <div className={cn(SPACING.page, 'pb-8 pt-10 sm:pt-14')}>
      <PageHeader
        title="Pricing"
        description="Start with three passes a month. Move to Pro when you’re applying often enough that a cap gets in the way."
      />

      {notice ? (
        <Alert tone={notice.tone} title={notice.title} className="mt-6 max-w-3xl" action={
          <button
            type="button"
            onClick={() => navigate('/pricing', { replace: true, state: null })}
            className="text-[0.75rem] font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-accent"
          >
            Dismiss
          </button>
        }>
          {notice.body}
        </Alert>
      ) : null}

      {error ? (
        <Alert
          tone="error"
          title={paymentsUnavailable ? 'Payments aren’t available here' : 'That didn’t open'}
          className="mt-6 max-w-3xl"
        >
          {error}
          {paymentsUnavailable
            ? ' The Free plan keeps working exactly as before.'
            : ''}
        </Alert>
      ) : null}

      <div className="mt-8 max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="grid md:grid-cols-2 md:divide-x md:divide-line">
          <section className="flex flex-col p-6 sm:p-8" aria-labelledby="plan-free">
            <div className="flex items-center justify-between gap-3">
              <h2 id="plan-free" className="font-serif text-[1.5rem] leading-none text-ink">
                Free
              </h2>
              {user && !isPro ? (
                <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[0.6875rem] font-medium text-muted">
                  Current plan
                </span>
              ) : null}
            </div>
            <p className="mt-4 flex items-baseline gap-1.5">
              <span className="font-serif text-[2.75rem] leading-none tracking-[-0.03em] text-ink">
                $0
              </span>
              <span className="text-[0.8125rem] text-muted">forever</span>
            </p>
            <p className="mt-2 text-[0.8125rem] leading-6 text-muted">
              For an occasional application. No card, no trial countdown.
            </p>

            <ul className="mt-6 grid gap-3 border-t border-line pt-6">
              {FREE_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-[0.875rem] leading-6 text-ink">
                  <Check className="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-8">
              {!user ? (
                <Link to="/login" className={buttonStyles('secondary', 'lg', 'w-full')}>
                  Start free
                </Link>
              ) : isPro ? (
                <p className="text-[0.8125rem] leading-6 text-muted">
                  Included with your Pro plan.
                </p>
              ) : (
                <Link to="/dashboard" className={buttonStyles('secondary', 'lg', 'w-full')}>
                  Open dashboard
                </Link>
              )}
            </div>
          </section>

          <section
            className="relative flex flex-col border-t border-line bg-accent-soft/40 p-6 sm:p-8 md:border-t-0"
            aria-labelledby="plan-pro"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="plan-pro" className="font-serif text-[1.5rem] leading-none text-ink">
                Pro
              </h2>
              {isPro ? (
                <span className="rounded-full bg-accent px-2.5 py-1 text-[0.6875rem] font-medium text-accent-contrast">
                  Current plan
                </span>
              ) : null}
            </div>
            <p className="mt-4 flex items-baseline gap-1.5">
              <span className="font-serif text-[2.75rem] leading-none tracking-[-0.03em] text-ink">
                $9
              </span>
              <span className="text-[0.8125rem] text-muted">/ month</span>
            </p>
            <p className="mt-2 text-[0.8125rem] leading-6 text-muted">
              For an active search. Billed monthly, cancel whenever the search ends.
            </p>

            <ul className="mt-6 grid gap-3 border-t border-line pt-6">
              {PRO_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-[0.875rem] leading-6 text-ink">
                  <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-8">
              {!user ? (
                <Link to="/login" className={buttonStyles('primary', 'lg', 'w-full')}>
                  Sign in to upgrade
                </Link>
              ) : isPro ? (
                <Button
                  size="lg"
                  variant="secondary"
                  className="w-full"
                  loading={busy === 'portal'}
                  disabled={disabled}
                  onClick={handlePortal}
                >
                  {busy !== 'portal' ? <ExternalLink className="size-4" aria-hidden="true" /> : null}
                  Manage subscription
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="w-full"
                  loading={busy === 'checkout'}
                  disabled={disabled}
                  onClick={handleCheckout}
                >
                  {busy !== 'checkout' ? <CreditCard className="size-4" aria-hidden="true" /> : null}
                  Upgrade to Pro
                </Button>
              )}
              <p className="mt-3 text-[0.75rem] leading-5 text-muted">
                {paymentsUnavailable
                  ? 'Payments aren’t configured on this deployment yet. Nothing was charged.'
                  : !user
                    ? 'Sign in first, then checkout opens here.'
                    : isPro
                      ? 'Demo portal is simulated. No billing changes are made.'
                      : isMockMode
                        ? 'Demo checkout upgrades this browser only. No payment is taken.'
                        : 'Checkout and billing are handled securely by Lemon Squeezy.'}
              </p>
            </div>
          </section>
        </div>
      </div>

      <section className="mt-14 max-w-3xl">
        <h2 className="font-serif text-[1.625rem] leading-tight tracking-[-0.02em] text-ink">
          Questions before upgrading
        </h2>
        <div className="mt-4 border-t border-line">
          {[
            {
              question: 'What counts as one tailor?',
              answer:
                'One resume upload plus one job description sent through the model. Re-reading a saved draft in history does not use another pass.',
            },
            {
              question: 'When do the free tailors reset?',
              answer:
                'On the first day of each month. Your history stays available either way.',
            },
            {
              question: 'What happens to my resume?',
              answer:
                'The file is used to extract the text for that pass. The tailored draft, scores, and the posting are saved to your account so you can revisit them. Other users can’t see any of it.',
            },
            {
              question: 'Can I cancel Pro?',
              answer:
                'Yes. Open the customer portal from this page, cancel there, and Pro stays active until the end of the paid period.',
            },
          ].map((entry) => (
            <details key={entry.question} className="group border-b border-line py-4">
              <summary className="cursor-pointer list-none text-[0.9375rem] font-medium text-ink marker:content-none">
                <span className="flex items-center justify-between gap-4">
                  {entry.question}
                  <span
                    className="text-muted transition-transform group-open:rotate-45"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </span>
              </summary>
              <p className="mt-2.5 max-w-[62ch] pr-8 text-[0.875rem] leading-6 text-muted">
                {entry.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
