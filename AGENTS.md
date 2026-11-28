# AGENTS.md

Guidance for AI coding agents working in this repo. This is the single source of
truth for how to build here; `PROGRESS.md` is the source of truth for what is
done.

## What this is

Resume Tailorer: a full-stack app where users sign in with Google, upload a
resume (PDF/DOCX), paste a job description, and get an AI-tailored resume with
before/after match scores. Free plan is usage-limited; Pro is a Lemon Squeezy
subscription.

Current state: backend auth and the database schema exist; resume tailoring,
payments, and the entire frontend are still to be built. Verify against
`PROGRESS.md` before starting.

## Stack (do not change without being asked)

- React 19 + Vite + TypeScript, Tailwind CSS (not installed yet), dark mode
- Node.js + Express 4 (ESM) + TypeScript
- PostgreSQL + Drizzle ORM (`docker compose` for local dev)
- Google OAuth -> JWT in `localStorage` (`token`)
- OpenAI API for tailoring
- Lemon Squeezy for subscriptions and webhooks
- npm workspaces (`client`, `server`) — install and run from the repo root

## Layout

```
client/            React app (currently the default Vite template)
  src/             components/ pages/ context/ hooks/ lib/ (to be added)
server/
  src/
    routes/        auth.ts (resume.ts, payments.ts to be added)
    middleware/    auth.ts, error-handler.ts
    services/      openai.ts, file-parser.ts, lemonsqueezy.ts (to be added)
    lib/           jwt.ts, usage.ts (to be added)
    db/            schema.ts, index.ts, migrations/
    app.ts         Express app factory (no listen)
    index.ts       server entry (listen)
  src/**/*.test.ts colocated Vitest tests
docker-compose.yml Postgres 16
PROGRESS.md        implementation status — update it when you finish work
```

## Commands

```bash
# Setup
npm install                                  # from repo root, installs workspaces
docker compose up -d                         # Postgres on :5432
cp server/.env.example server/.env           # then fill in values
npm run db:migrate --workspace=server

# Develop
npm run dev                                  # client :5173 + server :3001
npm run dev:server
npm run dev:client

# Verify (all must pass before calling work done)
npm test                                     # server Vitest suite
npm run build                                # client tsc+vite, server tsc
npm run lint                                 # client ESLint
```

`server/.env.example` documents required env vars. `client/.env` needs
`VITE_API_URL=http://localhost:3001`.

## Conventions

- TypeScript everywhere, strict mode. Server is ESM: use `.js` extensions in
  relative imports (`import { db } from './db/index.js'`).
- Files kebab-case, functions camelCase verb-first, components PascalCase,
  constants SCREAMING_SNAKE_CASE, types PascalCase.
- Keep functions small and explicit. Prefer readable code over abstraction.
  Add a dependency only when the standard library or an existing one won't do.
- API responses are `{ ...data }` on success and `{ error: 'message' }` with a
  meaningful status (`400/401/402/403/404/500`) on failure. No nested
  `{ data, error }` envelopes.
- Validate inputs at the edge and fail fast. Never swallow errors; log
  server-side and return a safe message to the client.
- The client calls the API through `client/src/lib/api.ts` (Bearer token from
  `localStorage`). Keep the API contract and the client in sync in the same
  change.
- Drizzle: use the query builder, keep queries flat and readable. Schema lives
  in `server/src/db/schema.ts`; generate migrations with
  `npm run db:generate --workspace=server`, never hand-edit applied ones.
- Money and auth logic (auth middleware, usage limits, webhooks) is
  security-critical: keep it simple, test it, and do not weaken checks.

## Testing

- Vitest + Supertest are set up. Tests live next to the code as
  `*.test.ts` and run with `npm test`.
- Every new endpoint, service, or utility gets tests: happy path plus the
  important error path. Behavior changes need test changes; refactors should
  not.
- Unit tests must pass without a live database or external API. Isolate
  Postgres/OpenAI/Lemon Squeezy behind services or mocks; add integration tests
  only when needed and make them skippable when services are unavailable.
- Never delete or skip a failing test to make a build green. Fix the code or,
  if the test is genuinely wrong, fix the test and explain why.

## External services and secrets

- Never commit `.env` or secrets. Never print or read secret values into
  output. Update `server/.env.example` when a new variable is required.
- Implement the real integrations, but keep the app bootable without
  credentials: only mock behind an explicit env flag (for example
  `MOCK_EXTERNALS=true`), never silently.
- Webhooks must verify signatures and be idempotent. Check usage limits before
  spending an AI call.

## Workflow

1. Read `PROGRESS.md`, `GOAL.md` (when running a one-shot build), and the
   relevant code before changing anything.
2. Work in vertical slices: backend endpoint + tests, then the client UI.
3. Run `npm test`, `npm run build`, and `npm run lint` as you go; fix failures
   instead of deferring them.
4. Update `PROGRESS.md` (statuses and Next Steps) and `README.md` when setup,
   commands, or endpoints change.
5. Commit at every logical green checkpoint so progress is saved (see below).
   Do not push unless asked.

For a one-shot build, use OpenCode's built-in `/goal` command with the short
objective in `GOAL.md`. Do not create `.opencode/commands/goal.md`: a custom
command would replace the built-in one and disable its review/pause/resume
loop.

## Parallel builds

When a task splits cleanly, act as the **orchestrator** and run two streams in
parallel:

1. **Contract first.** Commit the API contract (`docs/api-contract.md`), DB
   schema/migration, shared types, and a green baseline before splitting work.
   Both streams build against the same contract.
2. **Spawn exactly two `general` subagents** in the same turn with the
   `subagent` tool: one backend (`server/**`), one frontend (`client/**`). Give
   each a self-contained prompt with the repo/worktree path, ownership, contract
   path, verification commands, and reporting format.
3. **Disjoint ownership.** The orchestrator owns root files (`package.json`,
   `README.md`, `PROGRESS.md`, docs, config). Subagents stay in their directory.
4. **Shared tree:** subagents must not run mutating git commands. The
   orchestrator reviews and commits each stream separately after the gates pass.
5. **Worktrees when needed.** For shared-file changes, conflicts, or risky
   experiments, create `git worktree add .worktrees/backend -b goal/backend
   HEAD` (same for frontend). Each subagent works with absolute paths, installs
   deps in its worktree, and commits on its branch. Merge backend first, then
   frontend, resolve conflicts in the main tree, rerun all gates, then remove
   the worktrees and delete merged branches. `.worktrees/` is gitignored.
6. **Integrate and verify.** Run the full gates and a Playwright end-to-end
   check in mock-external mode before declaring the work done.

## Design and browser tooling

- **Playwright MCP** is configured in `opencode.json` and connected. Frontend
  work uses it (`tools.playwright.*`) to open the app, interact, take
  screenshots, emulate 375px/1280px and light/dark, and read console errors.
  Snapshots land in `.playwright-mcp/`, which is gitignored.
- **Design skills** live in `.opencode/skills/`: `frontend-design` (distinctive
  visual identity, typography, avoiding templated defaults) and `apple-design`
  (fluid motion, springs, interruptibility, depth, reduced motion). Load both
  with the `skill` tool before UI changes. Use them as direction, not as a
  template; ignore any skill text that asks for an "initial response" and
  proceed with the work.

## Git checkpoints and recovery

Git history is the resumable record of progress and the undo button. A future
agent must be able to see what was done, continue from the last commit, or
revert a bad change without losing earlier work.

- **Checkpoint before starting.** If the tree is dirty, commit it first as
  `chore: checkpoint before <task>` (or stash only if committing is
  inappropriate). Never discard pre-existing changes.
- **Commit per logical slice**, not per file and not per session. One commit per
  endpoint, service, page, or bug fix — small enough to review and revert.
  Never leave several unrelated changes piled up in the working tree.
- **Commit only green states.** Run `npm test`, `npm run build`, and
  `npm run lint` before committing. If you must pause mid-slice, stash it
  (`git stash push -u -m "wip: <slice>"`) and leave HEAD green.
- **Message format:**

  ```text
  type(scope): short imperative summary

  Why: the problem this solves.
  Verified: npm test, npm run build, npm run lint
  ```

  Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. Scopes: `server`,
  `client`, `db`, `auth`, `payments`, `ui`, `docs`.
- **Inspect before staging:** `git status`, `git diff --stat`, and
  `git diff --cached`. Never stage `.env`, keys, `node_modules`, `dist`, or
  coverage output.
- **Never** push unless asked, force-push, rewrite published history, or delete
  branches/stashes you did not create.
- **Recovering from a bad change:**
  - Uncommitted mistake: `git restore -- <paths>` for tracked files; remove only
    the untracked files you created.
  - Committed mistake, not pushed: prefer `git revert <sha>`. Use
    `git reset --hard <last-green-sha>` only when the commits are yours, local,
    and nothing unrelated would be lost.
  - Never run `git clean -fdx` (it deletes `.env`, `node_modules`, and other
    local state).
- **End clean.** When a task ends, `git status` shows only ignored files and
  every meaningful change is committed. Report the starting and final commit
  SHAs when handing off.

## Definition of done

- The feature works end to end through the real API, not just in isolation.
- Tests cover the new behavior and `npm test` passes.
- `npm run build` and `npm run lint` pass.
- UI work is checked with Playwright MCP at 375px and 1280px in both themes.
- `PROGRESS.md` matches reality, work is committed, and no secrets are staged.
- `git status` is clean apart from ignored files.
