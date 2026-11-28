# Implementation Progress

This file tracks what features have been implemented, where they live, and what's still pending.

## Backend (`server/`)

### Database Schema
| Status | Feature | File |
|--------|---------|------|
| ✅ | Users table (Google OAuth, subscription tracking) | `src/db/schema.ts` |
| ✅ | Subscriptions table | `src/db/schema.ts` |
| ✅ | Tailored resumes table | `src/db/schema.ts` |
| ✅ | Drizzle ORM setup | `src/db/index.ts` |
| ✅ | Drizzle config | `drizzle.config.ts` |
| ⏳ | Run migrations | Need Docker + `npm run db:generate && npm run db:migrate` |

### Authentication
| Status | Feature | File |
|--------|---------|------|
| ✅ | JWT sign/verify utilities | `src/lib/jwt.ts` |
| ✅ | Auth middleware | `src/middleware/auth.ts` |
| ✅ | Error handler middleware | `src/middleware/error-handler.ts` |
| ✅ | Google OAuth redirect | `src/routes/auth.ts` → `GET /api/auth/google` |
| ✅ | Google OAuth callback | `src/routes/auth.ts` → `GET /api/auth/google/callback` |
| ✅ | Get current user | `src/routes/auth.ts` → `GET /api/auth/me` |
| ⏳ | Set up Google OAuth credentials | https://console.cloud.google.com |

### Resume Tailoring
| Status | Feature | File |
|--------|---------|------|
| ❌ | File upload (PDF/DOCX) | `src/routes/resume.ts` |
| ❌ | PDF text extraction | `src/services/file-parser.ts` |
| ❌ | DOCX text extraction | `src/services/file-parser.ts` |
| ❌ | OpenAI integration | `src/services/openai.ts` |
| ❌ | Usage limit checking | `src/lib/usage.ts` |
| ❌ | Tailor endpoint | `src/routes/resume.ts` → `POST /api/resume/tailor` |
| ❌ | History endpoint | `src/routes/resume.ts` → `GET /api/resume/history` |

### Payments (Lemon Squeezy)
| Status | Feature | File |
|--------|---------|------|
| ❌ | Create subscription checkout | `src/routes/payments.ts` |
| ❌ | Customer portal URL | `src/routes/payments.ts` |
| ❌ | Webhook handling | `src/routes/payments.ts` |
| ❌ | Lemon Squeezy service | `src/services/lemonsqueezy.ts` |

### Express App
| Status | Feature | File |
|--------|---------|------|
| ✅ | App entry point | `src/index.ts` |
| ✅ | CORS configuration | `src/index.ts` |
| ✅ | Health check endpoint | `src/index.ts` → `GET /api/health` |
| ✅ | Auth routes mounted | `src/index.ts` |
| ❌ | Resume routes mounted | `src/index.ts` |
| ❌ | Payment routes mounted | `src/index.ts` |

---

## Frontend (`client/`)

### Setup
| Status | Feature | File |
|--------|---------|------|
| ✅ | Vite + React + TypeScript | Initial scaffold |
| ❌ | Tailwind CSS setup | `tailwind.config.js` |
| ❌ | Dark mode configuration | `tailwind.config.js` |

### Context & State
| Status | Feature | File |
|--------|---------|------|
| ❌ | Auth context (Google OAuth) | `src/context/AuthContext.tsx` |
| ❌ | Theme context (dark mode) | `src/context/ThemeContext.tsx` |

### Pages
| Status | Feature | File |
|--------|---------|------|
| ❌ | Home/landing page | `src/pages/HomePage.tsx` |
| ❌ | Login page | `src/pages/LoginPage.tsx` |
| ❌ | OAuth callback handler | `src/pages/AuthCallbackPage.tsx` |
| ❌ | Dashboard (main app) | `src/pages/DashboardPage.tsx` |
| ❌ | Pricing page | `src/pages/PricingPage.tsx` |
| ❌ | History page | `src/pages/HistoryPage.tsx` |

### Components
| Status | Feature | File |
|--------|---------|------|
| ❌ | Layout (header, nav) | `src/components/Layout.tsx` |
| ❌ | Button | `src/components/Button.tsx` |
| ❌ | Theme toggle | `src/components/ThemeToggle.tsx` |
| ❌ | Resume uploader | `src/components/ResumeUploader.tsx` |
| ❌ | Job description input | `src/components/JobDescriptionInput.tsx` |
| ❌ | Match score display | `src/components/MatchScore.tsx` |
| ❌ | Tailored result display | `src/components/TailoredResult.tsx` |
| ❌ | Usage indicator | `src/components/UsageIndicator.tsx` |

### Utilities
| Status | Feature | File |
|--------|---------|------|
| ❌ | API client | `src/lib/api.ts` |

---

## Infrastructure

| Status | Feature | File |
|--------|---------|------|
| ✅ | Docker Compose (PostgreSQL) | `docker-compose.yml` |
| ✅ | Root package.json (workspaces) | `package.json` |
| ✅ | Agent guidelines | `AGENTS.md` |
| ✅ | One-shot goal brief (for the built-in `/goal`) | `GOAL.md` |
| ✅ | Parallel build + git checkpoint rules | `AGENTS.md`, `GOAL.md` |
| ✅ | Playwright MCP (headless Chromium) | `opencode.json` |
| ✅ | Design skills (`frontend-design`, `apple-design`) | `.opencode/skills/` |
| ✅ | Environment example | `server/.env.example` |
| ⏳ | Start Docker | `docker-compose up -d` |

---

## Legend

- ✅ Implemented
- ⏳ Needs manual step / external setup
- ❌ Not implemented yet

---

## Next Steps

Run OpenCode's built-in `/goal` with the short objective from `GOAL.md` to work
through this list in one autonomous pass, or do them manually:

1. Start Docker Desktop and run `docker compose up -d`
2. Run database migrations: `cd server && npm run db:generate && npm run db:migrate`
3. Set up Google OAuth credentials at https://console.cloud.google.com
4. Update `server/.env` with real Google OAuth credentials
5. Build frontend auth flow
6. Implement resume tailoring feature
7. Implement payments
