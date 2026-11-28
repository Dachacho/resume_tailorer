# Goal: working Resume Tailorer MVP

OpenCode V2 has a built-in `/goal` command (`/goal`, `/goal pause`,
`/goal resume`, `/goal clear`) that keeps the session working until a reviewer
confirms the objective is met. Do **not** add a custom `/goal` command under
`.opencode/commands/`: it would replace the built-in one and disable the
review loop.

To start a one-shot build, run:

```text
/goal <paste the short objective below>
```

The short objective is kept under `/goal`'s 4,000-character limit and points to
this file for the full build plan. The reviewer checks progress against the
done criteria in the objective and what the session actually ran.

## Short objective (copy-paste into /goal)

```text
Build the Resume Tailorer MVP into a genuinely working, tested product. Read AGENTS.md and GOAL.md first. You are the orchestrator: use exactly 2 built-in `general` subagents in parallel (backend + frontend), then integrate, verify, and commit. Do not stop at a plan or ask for approval.

Orchestrator first: checkpoint git if dirty; install deps; start Postgres; create env files; run migrations; get a green baseline (npm test/build/lint); write docs/api-contract.md (routes, request/response shapes, auth, errors, mock flags), the DB schema/migration, and shared types; commit that contract. Then spawn both subagents in parallel in one turn via the subagent tool with disjoint ownership: backend owns server/**, frontend owns client/**; neither edits root files or runs git in a shared tree. Frontend builds against the contract using a dev-only mock API behind VITE_MOCK_API=true. Use separate git worktrees (.worktrees/backend, .worktrees/frontend, branches goal/backend, goal/frontend) only if shared files or conflicts require it; otherwise share the tree and let the orchestrator commit.

Frontend subagent: load the frontend-design and apple-design skills via the skill tool before UI work and apply their design direction (ignore any "Initial Response" preamble). Use the Playwright MCP to run the client, test 375px and 1280px in light/dark, exercise the full flow (dev login, upload, tailor, history, upgrade), check console errors and screenshots, and fix issues.

Deliver backend: env validation; PDF/DOCX upload (10MB, memory); text extraction; OpenAI tailoring returning validated JSON (scoreBefore, scoreAfter, tailoredResume, suggestions) without inventing experience; monthly free limit enforced before AI calls; user-scoped history; hardened Google OAuth + JWT; Lemon Squeezy checkout, portal, webhook with raw-body signature verification and idempotent state; migrations.
Frontend: replace the Vite demo; Tailwind, router, dark mode; Home, Login, callback, Dashboard, History, Pricing; protected routes; upload + job description + loading/error states; score visualization; result copy + .md download; usage indicator + upgrade prompt; accessible, responsive UI.
Demo mode: with MOCK_EXTERNALS=true and NODE_ENV!=production, the full flow must work without real keys (guarded dev login, mock AI, mock checkout). Real integrations stay implemented behind env config. Never hardcode secrets.

Orchestrator integrates backend first, then frontend; resolves conflicts; runs npm test, npm run build, npm run lint, migrations, and a Playwright end-to-end check; updates README.md, PROGRESS.md, server/.env.example.

Git: commit each logical green slice (feat/fix/test/docs/chore) with Why + Verified; never commit .env, secrets, node_modules, dist, or .worktrees; never push or rewrite history. Revert bad commits with git revert or reset to the last green local checkpoint; stash incomplete work and leave HEAD green. End clean and report start/end SHAs and how to revert.

Done when every ❌/actionable ⏳ in PROGRESS.md is complete or blocked on human-only credentials, the mock-mode flow works end to end, all gates pass, docs match, and commits are logical. If real OAuth/OpenAI/Lemon Squeezy keys are missing, finish everything else and report exact human steps. Never weaken tests.
```

## Full build plan

### Mission

Leave the project in the best working state you can: a real, usable product with
tests, docs, and a clean git history another agent can resume from or revert.
Working software beats scaffolding. Every feature you claim must work end to end
through the real API, not just in isolation.

### Operating model

You are the **orchestrator**. Do foundation work yourself, then run exactly two
parallel streams with the built-in `general` subagent:

- **Backend stream:** `server/**`, server tests, migrations, API contract
  implementation.
- **Frontend stream:** `client/**`, design system, pages, Playwright checks.

Do not write agent definition files. Use the `subagent` tool with
`agent: "general"` and a self-contained prompt per stream. Start both in the
same turn so they run concurrently; they run in the background and report back.

**Ownership rules**

- Backend subagent may edit `server/**` and `docs/api-contract.md`-conforming
  server tests only.
- Frontend subagent may edit `client/**` only.
- The orchestrator owns root files: `package.json`, `package-lock.json`,
  `README.md`, `PROGRESS.md`, `AGENTS.md`, `GOAL.md`, `opencode.json`, `.gitignore`,
  `docker-compose.yml`, `docs/**`.
- In a shared tree, subagents must **not** run `git add`, `git commit`,
  `git checkout`, `git stash`, or any other mutating git command. The
  orchestrator commits each stream separately after review.
- If streams need to touch shared files, or a risky experiment could break the
  other stream, use separate worktrees (below).

### Phase 0 — Reconcile, protect, and define the contract

1. Run `git status`, `git log --oneline -10`, and read `AGENTS.md`,
   `PROGRESS.md`, and `README.md`.
2. If the working tree is dirty when you start, make a safety checkpoint before
   touching anything: `git add -A && git commit -m "chore: checkpoint before
   goal run"`. Never discard existing changes. If they look like secrets, stop
   and report instead.
3. Inspect `server/src` and `client/src`; note what already works and do not
   rebuild it.
4. Set up:
   - `node -v` (18+) and `npm install` from the repo root.
   - `docker compose up -d`; verify with `docker compose ps`.
   - Create `server/.env` from `server/.env.example` with local development
     values, `MOCK_EXTERNALS=true`, and placeholders for external keys. Never
     commit it.
   - Create `client/.env` with `VITE_API_URL=http://localhost:3001` and
     `VITE_MOCK_API=true` for the parallel phase.
   - Run `npm run db:migrate --workspace=server`. If Docker is unavailable,
     still generate migrations, keep tests DB-free, and record the blocker.
5. Run the existing gates (`npm test`, `npm run build`, `npm run lint`). Fix
   pre-existing breakage first and commit it as
   `chore: establish green baseline`.
6. Write `docs/api-contract.md` before parallel work. It must define:
   - Auth: `GET /api/auth/google`, `GET /api/auth/google/callback`,
     `GET /api/auth/me`, `POST /api/auth/logout`, and a mock-only dev login.
   - Resume: `POST /api/resume/tailor` (multipart fields `resume`,
     `jobDescription`) and `GET /api/resume/history`.
   - Payments: `POST /api/payments/create-checkout`,
     `POST /api/payments/portal`, `POST /api/payments/webhook`.
   - Exact request/response JSON, status codes, `{ error }` envelope, auth
     mechanism, and pagination/limit behavior.
   - Mock flags: `MOCK_EXTERNALS` (server) and `VITE_MOCK_API` (client).
7. Add the DB schema/migration and shared types needed by both streams, then
   commit: `feat(api): define contract and schema for parallel build`.
8. Only after the contract is committed, spawn the two subagents.

### Parallel streams

**Backend subagent prompt must include:** repo path, ownership, the contract
path, its build scope, test requirements, `MOCK_EXTERNALS` behavior, no git
mutations in a shared tree, and a final report of files changed and commands
run. It should work through the backend checklist below and verify with
`npm test --workspace=server` plus `npm run build --workspace=server`.

**Frontend subagent prompt must include:** repo path, ownership, the contract
path, mock API requirement, design skills, Playwright MCP usage, verification
matrix, no git mutations in a shared tree, and a final report. It should:

1. Load the `frontend-design` skill and the `apple-design` skill with the
   `skill` tool before touching UI code. Treat them as design direction: a
   distinctive, intentional identity; strong typography; restrained motion;
   springs and interruptibility where interactive; reduced-motion support;
   depth, focus, and feedback. Ignore any skill text that says to reply with an
   "initial response" and proceed with implementation.
2. Build against `docs/api-contract.md`. Until the backend merges, use a
   dev-only mock layer behind `VITE_MOCK_API=true` that returns contract-shaped
   fixtures. The mock must never ship in production and must be easy to delete
   at integration.
3. Run the client (`npm run dev --workspace=client`) and use the Playwright MCP
   to verify: 375px and 1280px viewports, light and dark color schemes, dev
   login, upload (use a sample PDF/DOCX), tailor, score display, result copy and
   download, history, pricing/upgrade, loading/empty/error states, keyboard
   navigation, and zero console errors. Take screenshots at each key state and
   fix what looks wrong.
4. Report the Playwright flows exercised and any limitation.

**Worktrees (only if needed).** If shared files or conflicts make a shared tree
risky, the orchestrator creates:

```bash
git worktree add .worktrees/backend -b goal/backend HEAD
git worktree add .worktrees/frontend -b goal/frontend HEAD
```

Then each subagent works with absolute paths inside its worktree, runs
`npm install` there, and commits its own logical slices on its branch. The
orchestrator merges backend first, then frontend:

```bash
git merge --no-ff goal/backend
git merge --no-ff goal/frontend
```

Resolve conflicts in the main tree, rerun all gates, then remove the worktrees
(`git worktree remove .worktrees/backend`) and delete the merged branches.
`.worktrees/` is gitignored.

### Backend checklist

1. **Server foundation.** Env loading/validation with clear startup errors, a
   lazy or guarded DB connection, request logging, JSON body limits, consistent
   error handling. Mount routers in `app.ts`; keep `index.ts` listen-only.
   Tests must not need a live DB or real credentials.

2. **Resume tailoring.** `multer` (memory storage, 10 MB, PDF/DOCX MIME and
   extension checks), `pdf-parse`, `mammoth`, OpenAI service, usage limiting,
   `POST /api/resume/tailor`, `GET /api/resume/history`.
   - Reject unreadable/scanned PDFs with a clear 400.
   - OpenAI returns strict JSON: `scoreBefore`, `scoreAfter` (integers 0–100),
     `tailoredResume` (markdown), `suggestions` (string array), optional
     `missingKeywords`. Validate and clamp; never trust model output.
   - Tailor truthfully: improve wording, keywords, and ordering; never invent
     experience. Model is configurable with a sane default.
   - Check the monthly limit before the AI call, persist the result, then
     increment usage. Make the check as race-safe as is reasonable and test the
     edge cases.
   - History is scoped to the authenticated user, newest first.

3. **Auth.** Keep Google OAuth + JWT working. If both sides can migrate safely,
   remove the JWT from the callback URL query (httpOnly cookie or one-time
   code); otherwise leave the contract intact and note it. In mock mode only,
   add a guarded dev login (`NODE_ENV !== 'production' && MOCK_EXTERNALS ===
   'true'`). Add `POST /api/auth/logout` if cookies are adopted. Test
   invalid/expired tokens, the auth middleware, and the dev-login guard.

4. **Payments.** Lemon Squeezy checkout, portal, and webhooks.
   - Mount the webhook route with a raw body parser **before** `express.json()`.
   - Verify the HMAC signature with a timing-safe compare.
   - Handle `subscription_created`, `subscription_updated`,
     `subscription_cancelled`, and `subscription_expired` idempotently.
   - Map only active/trialing states to Pro and keep the subscriptions table in
     sync.
   - Disable checkout/portal with a clear error when payments are not
     configured.
   - Verify current Lemon Squeezy API shapes against its docs; do not guess.

5. **Tests.** New endpoints, services, and non-trivial utilities get tests:
   happy path plus important failure paths. Mock Postgres, OpenAI, Google, and
   Lemon Squeezy boundaries with `vi.mock`; no network. Cover auth, usage-limit
   reset/exhaustion, file-type/size rejection, OpenAI response validation,
   webhook signature rejection, and subscription state transitions. Never
   delete, skip, or weaken a test to get green.

### Frontend checklist

1. Replace the Vite demo; install/configure Tailwind for the current Vite
   version, React Router, and a small API client with typed errors and 401
   handling.
2. Build the layout (header, nav, theme toggle, user menu), protected routes,
   persisted class-based dark mode, and a real design system: spacing,
   typography, focus states, responsive from 360px up.
3. Pages: Home/landing, Login, OAuth callback, Dashboard, History, Pricing.
   - Dashboard: file picker/drag-and-drop for PDF/DOCX, job description input,
     submit/loading state, clear errors, before/after score visualization,
     tailored resume display, copy and `.md` download, "tailor another".
   - Show remaining usage for free users and an upgrade prompt at the limit.
   - Handle loading, empty, and error states everywhere; no dark-mode
     readability or layout-shift problems.
4. Use the design skills for visual direction, not as a template. Avoid generic
   AI-dashboard aesthetics: no default purple gradients, no endless card grids,
   no decorative bloat.
5. Verify with Playwright MCP at 375px and 1280px in both color schemes,
   including the full mock-mode flow and console cleanliness.

### Demo mode

With `MOCK_EXTERNALS=true` and `NODE_ENV != production`, the app must boot and
support the full flow without external accounts:

- A clearly labeled dev login (never enabled in production).
- Deterministic mock tailoring with plausible scores and markdown.
- Mock checkout returning a fake success URL.

Real integrations remain implemented behind env config. The client may use
`VITE_MOCK_API=true` during parallel development, but final integration must be
verified against the real backend in `MOCK_EXTERNALS` mode.

### Quality bar

- Clear, human copy; no lorem ipsum or debug text in the UI.
- Empty states explain the next action; errors say what happened and what to do.
- Main flow works at 375px and 1280px, in light and dark mode, with reduced
  motion respected.
- Server responses: data on success, `{ error: "message" }` with a meaningful
  status on failure.
- Logs never print tokens, passwords, full resumes, or secrets.
- No `any` shortcuts in new server code; strict TypeScript stays green.
- No unused dependencies, dead files, or commented-out blocks left behind.

### Verification gates

Before every commit, and all of them at the end:

```bash
npm test                                   # server Vitest suite
npm run build                              # client + server production build
npm run lint                               # client ESLint
npm run db:migrate --workspace=server      # when schema changed
```

Integration smoke test:

```bash
npm run dev:server &
npm run dev:client &
curl -s http://localhost:3001/api/health
```

Then use Playwright MCP to exercise: dev login -> upload sample resume -> enter
job description -> tailor -> verify scores/result -> copy/download -> history ->
mock upgrade -> reload and confirm session persists. Test error states (wrong
file type, empty description, API failure) and mobile/desktop dark/light. Never
call a flow working if you could not exercise it; state what was verified and
how.

### Git protocol

Git is how progress survives between runs and how a future agent recovers.

- **Checkpoint first.** Clean tree or `chore: checkpoint before goal run`.
- **Commit each logical slice**, not each file and not the whole project. In a
  shared tree the orchestrator commits backend and frontend paths separately
  (`git add server && git commit`, then `git add client && git commit`). In
  worktrees each subagent commits its own slices and the orchestrator merges.
- **Only commit green states.** Run the gates first. A commit that breaks the
  build is worse than no commit.
- **Format:**

  ```text
  type(scope): short imperative summary

  Why: the problem this solves.
  Verified: npm test, npm run build, npm run lint
  ```

  Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. Scopes: `server`,
  `client`, `db`, `auth`, `payments`, `ui`, `docs`.
- **Inspect before staging:** `git status`, `git diff --stat`,
  `git diff --cached`. No `.env`, keys, `node_modules`, `dist`, `.worktrees/`, or
  coverage.
- **Never push** unless explicitly asked. Never force-push, rewrite published
  history, or delete branches/stashes you did not create.
- **Recovery:**
  - Uncommitted mistake: `git restore -- <paths>` (tracked) or remove only the
    untracked files you created.
  - Committed mistake, not pushed: prefer `git revert <sha>`; use
    `git reset --hard <last-green-sha>` only when the commits are yours, local,
    and nothing unrelated would be lost.
  - Blocked mid-slice: `git stash push -u -m "wip: <slice>"`, return HEAD to the
    last green commit, and continue or report. Never end with a broken HEAD.
- **End clean.** `git status` shows only ignored files and
  `git log --oneline` tells the story. Record the starting checkpoint and final
  HEAD so the user can `git reset --hard <sha>` or `git revert <sha>`.

### Stop conditions

Stop only when the objective is implemented, verified, documented, and
committed, or when blocked by something only a human can provide (real OAuth,
OpenAI, or Lemon Squeezy credentials; a paid account; DNS; production access).

If blocked, finish everything that does not depend on the blocker, keep HEAD
green and the app bootable, leave mocks working, and report the exact human
steps needed.

### Final report

- What works now, feature by feature.
- What you verified, with exact commands/results, including the Playwright flows.
- Commits created (short SHA + subject), merge commits, and starting/final
  checkpoints.
- What is blocked or deliberately deferred, and why.
- New env vars or manual steps a human must perform.
- How to run the app in both real and mock mode.
