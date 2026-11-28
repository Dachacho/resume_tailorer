# API Contract

Single source of truth for the backend and frontend streams. Both sides build
against this document; change it here first, then update both implementations in
the same commit.

Base URL (dev): `http://localhost:3001`. Client base: `VITE_API_URL`.

## Conventions

- JSON unless noted. Multipart only for resume upload.
- Success responses are the documented object with HTTP 200/201.
- Errors are always `{ "error": "human readable message" }` with
  `400` (validation), `401` (unauthenticated), `403` (limit/forbidden),
  `404` (not found), `413` (file too large), `429` (rate limit),
  `502` (upstream provider failure), `500` (unexpected).
- Auth: an httpOnly cookie named `token` (JWT, 7 days) set by the auth
  endpoints. Clients send `credentials: "include"`. The server also accepts
  `Authorization: Bearer <jwt>` for API clients and tests. The JWT is never put
  in a URL.
- Cookie flags: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when
  `NODE_ENV=production`.
- All user-scoped endpoints return only the authenticated user's data.
- Timestamps are ISO 8601 strings.

## Shared types

```ts
type Plan = 'free' | 'pro';

interface User {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  plan: Plan;
  tailorsUsedThisMonth: number;
  tailorLimit: number; // 3; plan === 'pro' means unlimited on the client
  createdAt?: string;
}

// tailorLimit is 3 for free users. The client treats plan === 'pro' as
// unlimited.

interface TailorResult {
  id: string;
  scoreBefore: number; // 0-100
  scoreAfter: number; // 0-100
  tailoredLatex: string; // full compilable LaTeX document
  suggestions: string[];
  createdAt: string;
}

interface HistoryItem {
  id: string;
  originalFilename: string | null;
  jobDescription: string;
  scoreBefore: number | null;
  scoreAfter: number | null;
  sourceLatex: string | null;
  tailoredLatex: string | null;
  suggestions: string[] | null;
  createdAt: string;
}

interface AuthResponse {
  user: User;
}

interface HistoryResponse {
  history: HistoryItem[];
}

interface CheckoutResponse {
  url: string;
}

interface PortalResponse {
  url: string;
}

interface HealthResponse {
  status: 'ok';
  timestamp: string;
  mockMode: boolean;
  aiProvider: 'mock' | 'openai' | 'opencode-go' | 'gemini';
  aiModel: string;
}
```

`FREE_MONTHLY_LIMIT = 3` on the server and `tailorLimit` in `User` must match.

## Auth

### `GET /api/auth/google`

Redirects (302) to Google's consent screen. No body.

### `GET /api/auth/google/callback`

Handles the OAuth code, upserts the user, sets the `token` cookie, and redirects
to `${CLIENT_URL}/auth/callback`. On failure redirects to
`${CLIENT_URL}/login?error=<code>` (`missing_code`, `oauth_failed`, `state`).
No token is placed in the URL. Uses a signed `state` cookie and validates it.

### `POST /api/auth/dev`

Mock mode only: enabled when `NODE_ENV !== 'production'` and
`MOCK_EXTERNALS === 'true'`. Creates or reuses a demo user, sets the cookie, and
returns `{ user }`. Returns `404` when disabled.

Request: `{}` (optional `{ email?: string }` for deterministic demo users).

### `GET /api/auth/me`

Auth required. Returns `{ user }`. Includes `tailorsUsedThisMonth` and
`tailorLimit`.

### `POST /api/auth/logout`

Auth optional. Clears the `token` cookie. Returns `{ ok: true }`.

## Resume

### `POST /api/resume/tailor`

Auth required. `multipart/form-data`:

- `resume`: LaTeX `.tex` file, max 2 MB, required. Must be UTF-8 text and
  contain `\documentclass`, `\begin{document}`, and `\end{document}`.
- `jobDescription`: string, required, 20-20,000 characters.

Pipeline: validate file -> read UTF-8 LaTeX -> check monthly limit -> call the
AI service -> validate the returned LaTeX -> persist -> return.

The AI must return the **full compilable document**, preserving the preamble,
packages, custom commands, section order that still makes sense, and every
claim in the original. It may reword, reorder, and re-emphasize content to match
the posting, but must never invent employers, dates, degrees, metrics, or
experience. The response must not contain Markdown fences.

Response 200: `TailorResult`.

Errors: `400` missing/invalid file or description, `401` unauthenticated,
`403` monthly limit reached (`Free plan limit reached (3/month). Upgrade to Pro
for unlimited.`), `413` file too large, `502` AI provider failure or invalid
LaTeX returned by the model.

### `POST /api/resume/compile`

Auth required. JSON `{ "latex": string }` (the same 60,000-character limit).

Compiles the document with Tectonic (`--untrusted`, temporary directory, shell
escape disabled) and returns `application/pdf`. pdfTeX-only glyph-to-Unicode
lines are skipped so common resumes compile under XeTeX. Results are cached by
source hash.

Responses: `200` PDF bytes, `400` missing/invalid LaTeX, `401` unauthenticated,
`422` compiler error (message includes the first compiler error), `429` more than
10 compiles/minute, `503` Tectonic unavailable, `504` compile timeout.

### `GET /api/resume/history`

Auth required. Query `?limit=50` (default 50, max 100). Returns
`{ history: HistoryItem[] }`, newest first, scoped to the user. Includes both
the original and tailored LaTeX so a run can be reopened and downloaded.

### `POST /api/resume/compile`

Auth required. JSON `{ "latex": string }` (the same 60,000-character limit).

Compiles the document with Tectonic (`--untrusted`, temporary directory, shell
escape disabled) and returns `application/pdf`. pdfTeX-only glyph-to-Unicode
lines are skipped so common resumes compile under XeTeX. Results are cached by
source hash.

Responses: `200` PDF bytes, `400` missing/invalid LaTeX, `401` unauthenticated,
`422` compiler error (message includes the first compiler error), `429` more than
10 compiles/minute, `503` Tectonic unavailable, `504` compile timeout.

### `GET /api/resume/history`

Auth required. Query `?limit=50` (default 50, max 100). Returns
`{ history: HistoryItem[] }`, newest first, scoped to the user.

## Payments

### `POST /api/payments/create-checkout`

Auth required. Creates a Lemon Squeezy checkout for the Pro variant. Custom data
must include `user_id`. Returns `{ url }`.

Errors: `400` payments not configured, `401`, `500`.

### `POST /api/payments/portal`

Auth required. Returns `{ url }` for the Lemon Squeezy customer portal.

Errors: `400` no subscription/customer id, `401`, `500`.

### `POST /api/payments/webhook`

No cookie auth. Raw JSON body, signature header `X-Signature` (hex HMAC-SHA256
of the raw body with `LEMONSQUEEZY_WEBHOOK_SECRET`). Mount with
`express.raw({ type: 'application/json' })` **before** `express.json()`.

Handled events:

- `subscription_created`, `subscription_updated`: upsert the subscriptions row
  and set `users.plan` to `pro` only when status is `active` or `on_trial`;
  otherwise downgrade to `free` for `cancelled`, `expired`, `past_due`,
  `paused`, `unpaid`.
- `subscription_cancelled`, `subscription_expired`: downgrade matching user to
  `free`.
- All handlers are idempotent (safe to replay).

Responses: `200 { received: true }`; `401` invalid signature; `400` malformed
payload.

## Health

### `GET /api/health`

No auth. Returns `HealthResponse`. `mockMode` is true when the server is running
with `MOCK_EXTERNALS=true` outside production (dev login and mock payments).
`aiProvider` reports which tailoring backend is active; when it is `mock`, the
client explains that tailoring is a deterministic relevance pass rather than an
AI rewrite.

## AI provider

Resolution order for tailoring:

1. Explicit `AI_PROVIDER` (`mock`, `openai`, `opencode-go`, or `gemini`).
2. `GEMINI_API_KEY`, which selects `gemini` (Google AI Studio, OpenAI-compatible
   endpoint at `https://generativelanguage.googleapis.com/v1beta/openai`).
3. Development only: the OpenCode credential stored locally by OpenCode, which
   selects `opencode-go` (DeepSeek by default).
4. `OPENAI_API_KEY`, which selects `openai`.
5. The deterministic mock relevance pass.

`opencode-go` calls the OpenAI-compatible endpoint
`https://opencode.ai/zen/go/v1/chat/completions` with
`OPENCODE_GO_MODEL` (default `deepseek-v4.1-flash`; `gemini-4-argon` is also included in OpenCode Go) and a per-request
`x-opencode-session` UUID. Local OpenCode credentials are never read in
production; set `OPENCODE_API_KEY` there.

## Mock mode

Server (`server/.env`):

```env
MOCK_EXTERNALS=true
```

Enabled only when `NODE_ENV !== 'production'`. When on:

- `POST /api/auth/dev` is available.
- The AI service returns deterministic mock LaTeX (a real relevance pass that
  reorders bullets, plus comments explaining the change) and plausible scores;
  no OpenAI call.
- Checkout immediately upgrades the user to Pro in the local database (there is
  no real webhook) and returns
  `${CLIENT_URL}/pricing?mock_checkout=success`; the portal returns
  `${CLIENT_URL}/pricing?mock_portal=success`.
- Real integrations remain implemented and are selected when the flag is off.

Client (`client/.env`):

```env
VITE_MOCK_API=false
VITE_DEMO_LOGIN=true
```

- `VITE_MOCK_API=true` enables dev-only fixtures matching this contract, used by
  the frontend stream while the backend is in progress. It is excluded from
  production builds and must be off for final integration.
- `VITE_DEMO_LOGIN=true` shows a "Continue with the demo account" button in
  development; it calls the real `POST /api/auth/dev` and therefore requires the
  server's `MOCK_EXTERNALS=true`. It never ships in production.

## Auth state on the client

- On app load call `GET /api/auth/me` with `credentials: "include"`.
- `401` means signed out; clear local user state and show the login page.
- Login buttons call `window.location.assign(\`${API_URL}/api/auth/google\`)`
  or, in mock mode, `POST /api/auth/dev`.
- Logout calls `POST /api/auth/logout` then clears local state.
