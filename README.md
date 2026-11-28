# Resume Tailorer

A full-stack app where users sign in with Google, upload a LaTeX resume (`.tex`),
paste a job description, and get an AI-tailored resume with before/after match
scores, ready to download as `.tex`. Free accounts get 3 tailors a month; Pro is a Lemon Squeezy
subscription.

## Tech Stack

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4, minimal monochrome dark/light UI
- **Backend:** Node.js + Express 4 (ESM) + TypeScript
- **Database:** PostgreSQL 16 + Drizzle ORM
- **Auth:** Google OAuth → httpOnly JWT cookie (Bearer also accepted)
- **AI:** OpenAI, OpenCode Go, or Google AI Studio, returning a validated LaTeX document
- **Payments:** Lemon Squeezy subscriptions + webhooks
- **Tests:** Vitest + Supertest (server), Playwright MCP (UI checks)

## Design

A code-first, monochrome interface inspired by Vercel and Linear: system sans
typography, hairline borders, one restrained indigo accent, and no decorative
chrome. LaTeX is shown in a monospace viewer with Original/Tailored tabs and a
line-change count, so the result reads like a document diff rather than a chat
transcript. The same result can be compiled on demand: a PDF
tab shows the original and tailored PDFs side by side with a red pixel-diff
overlay, page controls, and PDF downloads.

## Project Structure

```
├── client/                  # React app
│   ├── src/pages/           # Home, login, callback, dashboard, history, pricing
│   ├── src/components/      # Layout, file drop, score ledger, UI primitives
│   ├── src/lib/             # API client, mock transport, helpers
│   ├── src/providers/       # Auth + theme providers
│   └── src/mocks/           # Dev-only fixtures + sample .tex resume
├── server/                  # Express API
│   └── src/
│       ├── routes/          # auth, resume, payments
│       ├── services/        # openai, file-parser, lemonsqueezy, subscription
│       ├── middleware/      # auth, errors, request logging
│       ├── db/              # schema, connection, migrations
│       ├── lib/             # jwt, usage, cookies, oauth state
│       └── config/          # env validation
├── docs/api-contract.md     # Shared contract for both streams
├── AGENTS.md                # Agent conventions + git recovery rules
├── GOAL.md                  # One-shot build objective for built-in /goal
├── PROGRESS.md              # Implementation status
├── opencode.json            # Playwright MCP config
├── .opencode/skills/        # frontend-design + apple-design
└── docker-compose.yml       # PostgreSQL for local dev
```

## Prerequisites

- Node.js >= 18 (tested on 24)
- npm >= 8
- Docker (for PostgreSQL)
- Tectonic for PDF preview/diff (`brew install tectonic`, or download a release
  and set `TECTONIC_PATH` in `server/.env`)

## Setup

### 1. Start the database

```bash
docker compose up -d
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Fill in `server/.env`. For a local demo without any real credentials, keep:

```env
MOCK_EXTERNALS=true
```

and in `client/.env`:

```env
VITE_API_URL=http://localhost:3001
VITE_MOCK_API=false
VITE_DEMO_LOGIN=true
```

For real OAuth/OpenAI/Lemon Squeezy, set `MOCK_EXTERNALS=false` and provide the
keys documented in `server/.env.example`.

### 4. Run migrations

```bash
npm run db:migrate --workspace=server
```

### 5. Develop

```bash
npm run dev
```

- Client: http://localhost:5173
- API: http://localhost:3001

## Local Demo Without Credentials

With `MOCK_EXTERNALS=true` (server) and `VITE_DEMO_LOGIN=true` (client):

1. Open http://localhost:5173 and choose **Continue with the demo account**.
2. Upload `client/src/mocks/sample-resume.tex`, paste a job description, and
   tailor.
3. History, usage limits, and mock checkout/portal all work against the real
   API without Google, OpenAI, or Lemon Squeezy keys.

The mock paths are disabled when `NODE_ENV=production`. The client-only fixture
transport (`VITE_MOCK_API=true`) is a separate dev mode for working without a
backend; it never ships in production builds.

In development, the server auto-detects the OpenCode credential stored by
OpenCode and tailors with **OpenCode Go** — no separate API key needed. It
defaults to DeepSeek; set `OPENCODE_GO_MODEL=gemini-4-argon` to use the included
Gemini model, which is faster in local tests.

To use a **free Google AI Studio key** instead:

1. Open https://aistudio.google.com/apikey while signed in to Google.
2. Create an API key (free tier) and copy it.
3. Put it in `server/.env`:

   ```env
   GEMINI_API_KEY=AIza...
   GEMINI_MODEL=gemini-2.5-flash
   ```

4. Restart the server. Free-tier keys can be slow or rate-limited; `gemini-2.5-flash` is the tested default.

## PDF preview and diff

The result viewer has a **PDF diff** tab. It compiles the original and tailored
LaTeX with Tectonic, renders both with pdf.js, and overlays changed pixels in
red. Use the page controls to compare every page and download either PDF.

`TECTONIC_PATH` defaults to `tectonic`; the local setup here uses
`~/.local/bin/tectonic`. Compilation runs with `--untrusted` in a temp directory
and is cached by source hash.

Provider order: explicit `AI_PROVIDER`, `GEMINI_API_KEY`, local OpenCode
credential, `OPENAI_API_KEY`, then the deterministic demo pass.

Without any AI provider the server runs a demo relevance pass: it reorders
single-line bullets by keyword overlap, preserves every fact, and adds comments
explaining what moved. It does **not** rewrite sentences, and the dashboard
shows a **Demo mode** notice.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Client + server with reload |
| `npm run dev:client` | Vite dev server on :5173 |
| `npm run dev:server` | Express API on :3001 |
| `npm run build` | Build client and server |
| `npm test` | Server Vitest suite |
| `npm run lint` | Client ESLint |
| `npm run db:generate --workspace=server` | Generate a migration from the schema |
| `npm run db:migrate --workspace=server` | Apply migrations |
| `npm run db:studio --workspace=server` | Drizzle Studio |

## API

All `/api` responses use JSON; errors are `{ "error": "message" }`.

### Auth (httpOnly `token` cookie)

- `GET /api/auth/google` — redirect to Google
- `GET /api/auth/google/callback` — signed-state validation, set cookie, redirect
- `POST /api/auth/dev` — demo login (mock mode only, never in production)
- `GET /api/auth/me` — current user, plan, usage, `tailorLimit`
- `POST /api/auth/logout` — clear the cookie

Bearer tokens are accepted for API clients; browser requests use the cookie
with `credentials: "include"`.

### Resume

- `POST /api/resume/tailor` — multipart `resume` (`.tex`, 2 MB) +
  `jobDescription`; returns scores, the full `tailoredLatex` document, and
  suggestions
- `GET /api/resume/history?limit=50` — user-scoped runs, newest first,
  including original and tailored LaTeX

### Payments

- `POST /api/payments/create-checkout` — Pro checkout URL
- `POST /api/payments/portal` — customer portal URL
- `POST /api/payments/webhook` — Lemon Squeezy webhook (raw body, HMAC verified)

### Health

- `GET /api/health` — `{ status: "ok", timestamp }`

## Auth and Security Notes

- The JWT is set as an httpOnly, SameSite=Lax cookie and is never placed in a
  redirect URL. State is HMAC-signed and validated on the OAuth callback.
- Webhooks are mounted before `express.json()` so the signature is checked over
  the exact raw bytes, using a timing-safe compare.
- Free usage is checked before every AI call; pro users are unlimited.
- Uploads are capped at 2 MB, require a `.tex` extension, and must be UTF-8
  LaTeX containing `\documentclass`, `\begin{document}`, and `\end{document}`.
  Invalid or binary files return a clear 400.

## Testing and Verification

```bash
npm test             # 131 server tests, no DB or network required
npm run build        # tsc for both workspaces + Vite production build
npm run lint         # ESLint
```

The UI was checked with Playwright MCP at 375×812 and 1280×900 in light and dark
mode, covering login, `.tex` upload, tailoring, Original/Tailored tabs, copy and
download, history, pricing/upgrade, logout, protected routes, and error states.

## One-Shot Build With `/goal`

OpenCode V2 has a built-in `/goal` that keeps working until a reviewer confirms
the objective is met (`/goal pause`, `/goal resume`, `/goal clear`). This repo
does not override it.

Copy the short objective from [`GOAL.md`](./GOAL.md) and run:

```text
/goal <short objective from GOAL.md>
```

The orchestrator defines the API contract first, then runs backend and frontend
as two parallel `general` subagents (separate git worktrees only if needed),
integrates both, and verifies with tests, build, lint, and Playwright.
`AGENTS.md` holds the standing conventions and git checkpoint/recovery rules.

## Agent Tooling

- **Playwright MCP** (`opencode.json`) — headless Chromium UI verification.
- **Skills** in `.opencode/skills/`:
  - `frontend-design` — distinctive visual identity and typography.
  - `apple-design` — fluid motion, springs, depth, reduced-motion behavior.

## Known Limits

- Real Google/OpenAI/Lemon Squeezy flows require credentials and a publicly
  reachable callback/webhook URL; they are implemented but were not exercised
  without keys.
- Demo mode without an OpenAI key only reorders bullets by keyword relevance;
  it does not rewrite sentences. Set `OPENAI_API_KEY` for real tailoring.
- The app validates LaTeX structure but does not bundle a TeX engine, so it
  cannot guarantee the model's output compiles. Keep a local `pdflatex` or
  `tectonic` check in your workflow.
- The client bundle is a single ~316 kB chunk; route-level code splitting is the
  next performance step.
