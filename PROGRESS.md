# Implementation Progress

This file tracks what is implemented, where it lives, and what still needs a
human or real credentials.

## Backend (`server/`)

### Database Schema
| Status | Feature | File |
|--------|---------|------|
| ✅ | Users table (OAuth, plan, usage) | `src/db/schema.ts` |
| ✅ | Subscriptions table | `src/db/schema.ts` |
| ✅ | Tailored resumes table (scores, markdown, suggestions) | `src/db/schema.ts` |
| ✅ | Lazy Drizzle/Postgres setup | `src/db/index.ts` |
| ✅ | Drizzle config | `drizzle.config.ts` |
| ✅ | Migrations generated and applied (0000, 0001) | `src/db/migrations/` |

### Authentication
| Status | Feature | File |
|--------|---------|------|
| ✅ | Env validation + startup checks | `src/config/env.ts` |
| ✅ | JWT sign/verify utilities | `src/lib/jwt.ts` |
| ✅ | Auth middleware (httpOnly cookie or Bearer) | `src/middleware/auth.ts` |
| ✅ | HMAC-signed OAuth state cookie | `src/lib/oauth-state.ts` |
| ✅ | Google OAuth redirect + callback (no token in URL) | `src/routes/auth.ts` |
| ✅ | Current user with plan, usage, `tailorLimit` | `src/routes/auth.ts` → `GET /api/auth/me` |
| ✅ | Logout (clears cookie) | `src/routes/auth.ts` → `POST /api/auth/logout` |
| ✅ | Mock-only dev login | `src/routes/auth.ts` → `POST /api/auth/dev` |
| ⏳ | Real Google OAuth credentials | https://console.cloud.google.com |

### Resume Tailoring
| Status | Feature | File |
|--------|---------|------|
| ✅ | LaTeX `.tex` upload (2 MB, UTF-8, structure validation) | `src/routes/resume.ts` |
| ✅ | LaTeX source validation (documentclass/begin/end) | `src/services/file-parser.ts` |
| ✅ | OpenAI, OpenCode Go (DeepSeek/Gemini), and Google AI Studio providers | `src/services/openai.ts` |
| ✅ | Model-output validation (clamps scores, verifies LaTeX) | `src/services/openai.ts` |
| ✅ | Dev auto-detect of the local OpenCode credential | `src/services/openai.ts` |
| ✅ | Deterministic mock relevance pass (reorders bullets, no AI call) | `src/services/openai.ts` |
| ✅ | Monthly free limit (3, reset monthly) | `src/lib/usage.ts` |
| ✅ | Tailor endpoint returning `tailoredLatex` | `src/routes/resume.ts` → `POST /api/resume/tailor` |
| ✅ | User-scoped history with original + tailored LaTeX | `src/routes/resume.ts` → `GET /api/resume/history` |
| ✅ | Tectonic PDF compile endpoint (auth, cache, rate limit, --untrusted) | `src/services/latex-compiler.ts` |

### Payments (Lemon Squeezy)
| Status | Feature | File |
|--------|---------|------|
| ✅ | Create subscription checkout | `src/routes/payments.ts` |
| ✅ | Customer portal URL | `src/routes/payments.ts` |
| ✅ | Webhook handling (raw body, timing-safe HMAC) | `src/routes/payments.ts` |
| ✅ | Idempotent subscription/plan sync | `src/services/subscription.ts` |
| ✅ | Lemon Squeezy service | `src/services/lemonsqueezy.ts` |
| ✅ | Mock checkout upgrades the local demo user | `src/routes/payments.ts` |
| ⏳ | Real Lemon Squeezy credentials + public webhook URL | Lemon Squeezy dashboard |

### Express App
| Status | Feature | File |
|--------|---------|------|
| ✅ | App factory with CORS, cookies, JSON limit | `src/app.ts` |
| ✅ | Server entry + env validation | `src/index.ts` |
| ✅ | Request logging | `src/middleware/request-logger.ts` |
| ✅ | Health check | `src/app.ts` → `GET /api/health` |
| ✅ | Auth/resume/payment routes mounted | `src/app.ts` |
| ✅ | Consistent error handler | `src/middleware/error-handler.ts` |
| ✅ | 139 Vitest tests (no live DB/network) | `src/**/*.test.ts` |

---

## Frontend (`client/`)

### Setup
| Status | Feature | File |
|--------|---------|------|
| ✅ | React + Vite + TypeScript | `vite.config.ts` |
| ✅ | Tailwind CSS v4 via `@tailwindcss/vite` | `vite.config.ts`, `src/index.css` |
| ✅ | Dark/light theme (class-based, persisted, system default) | `src/context/theme.ts`, `src/providers/theme-provider.tsx` |
| ✅ | Vercel/Linear-inspired monochrome design system (system type, hairline borders, one accent) | `src/index.css` |
| ✅ | LaTeX code viewer with Original/Tailored tabs, line numbers, and diff count | `src/components/latex-code.tsx`, `src/components/latex-viewer.tsx` |
| ✅ | PDF diff viewer (pdf.js canvases, red pixel overlay, page controls) | `src/components/pdf-diff-viewer.tsx` |
| ✅ | Score panel + usage meter | `src/components/score-panel.tsx`, `src/components/usage-meter.tsx` |

### State & Utilities
| Status | Feature | File |
|--------|---------|------|
| ✅ | Auth context/provider (cookie session, 401 handling) | `src/context/auth.ts`, `src/providers/auth-provider.tsx` |
| ✅ | API client (`credentials: include`, typed errors) | `src/lib/api.ts` |
| ✅ | Dev-only mock transport (fixtures, no production ship) | `src/lib/mock-api.ts`, `src/mocks/` |
| ✅ | File validation (.tex, 2 MB, LaTeX markers), copy/download helpers | `src/lib/upload.ts`, `src/lib/files.ts` |
| ✅ | Dependency-free LaTeX line diff | `src/lib/latex.ts` |
| ✅ | Demo login against the local server (`VITE_DEMO_LOGIN`) | `src/lib/api.ts`, `src/pages/login-page.tsx` |

### Pages
| Status | Feature | File |
|--------|---------|------|
| ✅ | Home/landing (LaTeX hero, code proof, how it works) | `src/pages/home-page.tsx` |
| ✅ | Login (Google, demo login, error states) | `src/pages/login-page.tsx` |
| ✅ | OAuth callback handler | `src/pages/auth-callback-page.tsx` |
| ✅ | Dashboard (.tex upload, job description, result, diff) | `src/pages/dashboard-page.tsx` |
| ✅ | History list + detail | `src/pages/history-page.tsx`, `src/pages/history-detail-page.tsx` |
| ✅ | Pricing (Free/Pro, checkout, portal) | `src/pages/pricing-page.tsx` |
| ✅ | 404 | `src/pages/not-found-page.tsx` |

### Components
| Status | Feature | File |
|--------|---------|------|
| ✅ | App shell (sticky header, nav, account menu) | `src/components/layout/app-shell.tsx` |
| ✅ | Protected route | `src/components/protected-route.tsx` |
| ✅ | File drop / picker (.tex only) | `src/components/file-drop.tsx` |
| ✅ | Usage meter | `src/components/usage-meter.tsx` |
| ✅ | Theme toggle | `src/components/theme-toggle.tsx` |
| ✅ | UI primitives (button, alert, empty state, spinner, page header) | `src/components/ui/` |

---

## Infrastructure

| Status | Feature | File |
|--------|---------|------|
| ✅ | Docker Compose (PostgreSQL 16) | `docker-compose.yml` |
| ✅ | Root workspace scripts (`dev`, `build`, `test`, `lint`) | `package.json` |
| ✅ | Agent guidelines + git checkpoint rules | `AGENTS.md` |
| ✅ | One-shot goal brief for built-in `/goal` | `GOAL.md` |
| ✅ | API contract | `docs/api-contract.md` |
| ✅ | Playwright MCP (headless Chromium) | `opencode.json` |
| ✅ | Design skills (`frontend-design`, `apple-design`) | `.opencode/skills/` |
| ✅ | Server env example | `server/.env.example` |
| ✅ | Client env example | `client/.env.example` |

---

## Legend

- ✅ Implemented and verified locally
- ⏳ Needs manual step / real credentials

---

## Next Steps

Only real-credential work remains:

1. Create Google OAuth credentials and set `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` in `server/.env`.
2. Set `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`) and set
   `MOCK_EXTERNALS=false`.
3. Create the Lemon Squeezy store/product/variant, set
   `LEMONSQUEEZY_API_KEY`, `LEMONSQUEEZY_STORE_ID`,
   `LEMONSQUEEZY_PRO_VARIANT_ID`, and `LEMONSQUEEZY_WEBHOOK_SECRET`, then point
   the webhook at `/api/payments/webhook`.
4. Expose the API publicly (or use a tunnel) for the OAuth callback and webhook.
5. Re-run `npm test`, `npm run build`, and `npm run lint` after any config
   change.
