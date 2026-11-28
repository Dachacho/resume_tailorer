# Resume Tailorer

Upload a LaTeX resume (`.tex`), paste a job description, and download a tailored
`.tex` with before/after match scores. The result viewer also compiles and diffs
the PDFs. Free accounts get 3 tailors a month; Pro is a Lemon Squeezy
subscription.

## Tech Stack

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4, minimal monochrome dark/light UI
- **Backend:** Node.js + Express 4 (ESM) + TypeScript
- **Database:** PostgreSQL 16 + Drizzle ORM
- **Auth:** Google OAuth → httpOnly JWT cookie (Bearer also accepted)
- **AI:** Google AI Studio (Gemini), OpenAI, or OpenCode Go
- **PDF:** Tectonic compile + pdf.js viewer with a pixel diff
- **Payments:** Lemon Squeezy subscriptions + webhooks
- **Tests:** Vitest + Supertest (server), Playwright MCP (UI checks)

## Design

A code-first, monochrome interface inspired by Vercel and Linear: system sans
typography, hairline borders, one restrained indigo accent, and no decorative
chrome. LaTeX is shown in a monospace viewer with Original/Tailored tabs and a
line-change count.

The **PDF diff** tab compiles both documents with Tectonic, renders them with
pdf.js, and overlays changed pixels in red, with page controls and PDF
downloads.

## Project Structure

```
├── client/                  # React app
│   ├── src/pages/           # Home, login, callback, dashboard, history, pricing
│   ├── src/components/      # Layout, file drop, LaTeX viewer, PDF diff, UI
│   ├── src/lib/             # API client, mock transport, helpers
│   ├── src/providers/       # Auth + theme providers
│   └── src/mocks/           # Dev-only fixtures + sample .tex resume
├── server/                  # Express API
│   └── src/
│       ├── routes/          # auth, resume, payments
│       ├── services/        # ai, latex compiler, file parsing, payments
│       ├── middleware/      # auth, errors, request logging
│       ├── db/              # schema, connection, migrations
│       ├── lib/             # jwt, usage, cookies, oauth state
│       └── config/          # env validation
├── docs/api-contract.md     # Shared API contract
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
- Tectonic for PDF preview/diff
- One AI provider (see below), or none for demo mode

### Install Tectonic

```bash
brew install tectonic
# or download a release:
# https://github.com/tectonic-typesetting/tectonic/releases
```

If the binary is not on `PATH`, set `TECTONIC_PATH` in `server/.env` to its
absolute path. The first PDF compile downloads TeX packages and can take
10–20 seconds; later compiles are cached.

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

For a local demo without any real credentials:

```env
# server/.env
MOCK_EXTERNALS=true
```

```env
# client/.env
VITE_API_URL=http://localhost:3001
VITE_MOCK_API=false
VITE_DEMO_LOGIN=true
```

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

## Using Your Own API Key

The server supports three AI providers. Put keys only in `server/.env` — never
in the client, never in git.

### Option A — Google AI Studio / Gemini (free tier)

1. Open https://aistudio.google.com/apikey and sign in with Google.
2. Click **Create API key**, choose or create a project, and copy the key.
3. Add it to `server/.env`:

   ```env
   GEMINI_API_KEY=your-key-from-ai-studio
   GEMINI_MODEL=gemini-2.5-flash
   ```

4. Restart the server (`Ctrl+C`, then `npm run dev`).

`gemini-2.5-flash` is the tested default. Free-tier keys are rate-limited and
can be slow; newer models (for example `gemini-3.5-flash`) may be available on
your project, but availability and quotas vary. A `429` means you hit the
free-tier limit.

### Option B — OpenAI

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```

### Option C — OpenCode Go

If you subscribe to OpenCode Go, you can either:

- Sign in to OpenCode locally. In development the server auto-detects the
  OpenCode credential stored on this machine and uses OpenCode Go without
  copying a key.
- Or provide an API key explicitly:

  ```env
  AI_PROVIDER=opencode-go
  OPENCODE_API_KEY=your-opencode-go-key
  OPENCODE_GO_MODEL=gemini-4-argon
  ```

Included models include DeepSeek and Gemini variants. `gemini-4-argon` was the
fastest in local tests; `deepseek-v4.1-flash` also works.

### Provider priority

1. Explicit `AI_PROVIDER` (`gemini`, `openai`, `opencode-go`, or `mock`)
2. `GEMINI_API_KEY` set → Gemini
3. Development only: local OpenCode credential → OpenCode Go
4. `OPENAI_API_KEY` set → OpenAI
5. Deterministic demo relevance pass

If several keys are present, Gemini wins unless you set `AI_PROVIDER`.

### Key safety

- `server/.env` is gitignored. Never commit a key, paste it into a screenshot,
  or put it in `client/.env` (anything prefixed `VITE_` is shipped to browsers).
- Rotate any key that has been exposed. For Google AI Studio, delete it at
  https://aistudio.google.com/apikey and create a new one.
- The API key is only used server-side. The browser talks to your Express API.

### Demo mode (no key)

With no provider configured, the server performs a deterministic relevance pass:
it reorders single-line bullets by keyword overlap, preserves every fact, and
adds comments explaining what moved. It does **not** rewrite sentences. The
dashboard shows a **Demo mode** notice. Add a key to get real AI tailoring.

## Local Demo Without Credentials

With `MOCK_EXTERNALS=true` (server) and `VITE_DEMO_LOGIN=true` (client):

1. Open http://localhost:5173 and choose **Continue with the demo account**.
2. Upload `client/src/mocks/sample-resume.tex`, paste a job description, and
   tailor.
3. History, usage limits, mock checkout/portal, and PDF diff all work without
   Google OAuth or Lemon Squeezy keys.

Mock payment/auth paths are disabled when `NODE_ENV=production`. The client-only
fixture transport (`VITE_MOCK_API=true`) is a separate dev mode for working
without a backend; it never ships in production builds.

## PDF Preview and Diff

The result viewer has a **PDF diff** tab:

- Compiles the original and tailored LaTeX with Tectonic in a temp directory.
- Runs with `--untrusted` (shell escape disabled).
- Caches PDFs by source hash.
- Renders pages with pdf.js; red pixels mark visual changes.
- Page controls and downloads for both PDFs.

The diff is raster-level, so reflow and font changes count as red pixels. Use the
Original/Tailored LaTeX tabs for exact line changes. Compilation requires
Tectonic; a missing binary returns a clear `503`.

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

All `/api` responses use JSON unless noted; errors are `{ "error": "message" }`.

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
  `jobDescription`; returns scores, the full `tailoredLatex`, and suggestions
- `POST /api/resume/compile` — JSON `{ latex }`; returns `application/pdf`
  (auth required, 10 compiles/minute)
- `GET /api/resume/history?limit=50` — user-scoped runs, newest first,
  including original and tailored LaTeX

### Payments

- `POST /api/payments/create-checkout` — Pro checkout URL
- `POST /api/payments/portal` — customer portal URL
- `POST /api/payments/webhook` — Lemon Squeezy webhook (raw body, HMAC verified)

### Health

- `GET /api/health` — includes `mockMode`, `aiProvider`, and `aiModel`

## Environment Variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | JWT signing secret (32+ chars) |
| `CLIENT_URL` | Allowed browser origin / redirect target |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` | Google OAuth |
| `AI_PROVIDER` | `gemini`, `openai`, `opencode-go`, or `mock` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Google AI Studio |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | OpenAI |
| `OPENCODE_API_KEY` / `OPENCODE_GO_MODEL` / `OPENCODE_GO_BASE_URL` | OpenCode Go |
| `LEMONSQUEEZY_*` | Checkout, portal, and webhook |
| `MOCK_EXTERNALS` | Dev login + mock payments/AI fallback |
| `TECTONIC_PATH` | Path to the Tectonic binary |
| `PORT` / `JSON_BODY_LIMIT` | Server port and body limit |

Client `.env`:

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | API origin, e.g. `http://localhost:3001` |
| `VITE_MOCK_API` | Dev-only fixture transport; keep `false` for real API |
| `VITE_DEMO_LOGIN` | Shows the demo login button in development |

## Auth and Security Notes

- The JWT is set as an httpOnly, SameSite=Lax cookie and is never placed in a
  redirect URL. OAuth state is HMAC-signed and validated on the callback.
- Webhooks are mounted before `express.json()` so the signature is checked over
  the exact raw bytes, using a timing-safe compare.
- Free usage is checked before every AI call; pro users are unlimited.
- Uploads are capped at 2 MB, require a `.tex` extension, and must be UTF-8
  LaTeX containing `\documentclass`, `\begin{document}`, and `\end{document}`.
- Tailored output is rejected and retried if it is not valid LaTeX, has
  unbalanced braces, or drops bullets/sections/projects/skills. The original
  preamble is spliced back so package options cannot be changed.
- PDF compilation runs with `--untrusted` in a temporary directory.

## Deployment Notes

1. Set `NODE_ENV=production`, `MOCK_EXTERNALS=false`, and real provider/auth/
   payment keys on the **server**.
2. Set `CLIENT_URL` to the public client origin and configure the Google
   callback URL and Lemon Squeezy webhook against the public API.
3. Build the client with `VITE_API_URL` pointing at the public API,
   `VITE_MOCK_API=false`, and `VITE_DEMO_LOGIN=false`.
4. Run migrations, then `npm run build` and `npm start`.
5. Install Tectonic on the server and set `TECTONIC_PATH` if needed.
6. Serve over HTTPS; the auth cookie is `Secure` in production.

## Troubleshooting

| Symptom | Fix |
|---|---|
| **Demo mode** banner | No AI provider configured. Add `GEMINI_API_KEY` or `OPENAI_API_KEY`, or set `AI_PROVIDER`. |
| `429` from Gemini | Free-tier quota. Wait, switch models, or use OpenCode Go. |
| “AI service returned an invalid response” | The model returned unusable LaTeX twice. Try again, or switch model/provider. |
| “AI removed content” | The model dropped a bullet/section; the request was rejected instead of saving a lossy resume. Retry. |
| PDF preview `503` | Tectonic is missing. Install it and set `TECTONIC_PATH`. |
| PDF preview `422` | LaTeX did not compile; the message quotes the first compiler error. |
| Google OAuth redirect error | `GOOGLE_CALLBACK_URL` must exactly match the Google console value. |
| `401` in the browser | Cookie/CORS issue: check `CLIENT_URL`, `credentials: "include"`, and HTTPS in production. |
| Gemini is slow | Free-tier latency. OpenCode Go `gemini-4-argon` was faster in tests. |

## Testing and Verification

```bash
npm test             # 139 server tests, no DB or network required
npm run build        # tsc for both workspaces + Vite production build
npm run lint         # ESLint
```

The UI was checked with Playwright MCP at 375×812 and 1280×900 in light and dark
mode, covering login, `.tex` upload, tailoring, Original/Tailored tabs, copy and
download, history, pricing/upgrade, logout, protected routes, error states, and
the PDF diff viewer. PDF diff was verified on a two-page resume (14.6% and 1.2%
changed pixels) at desktop and mobile widths.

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

- Real Google OAuth and Lemon Squeezy flows require credentials and a publicly
  reachable callback/webhook URL.
- Free AI tiers are rate-limited and can be slow.
- PDF compilation depends on Tectonic and the packages it can fetch; unusual
  document classes/macros may fail. Shell escape is disabled.
- Pixel diff is visual, not semantic: reflow and font changes show as red.
- Only LaTeX input is supported; scanned PDFs require OCR first.
- The initial client bundle is ~324 kB; the pdf.js viewer (~445 kB) and worker
  (~1.27 MB) load lazily only when the PDF diff tab is opened.
