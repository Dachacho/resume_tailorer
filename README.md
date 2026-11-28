# Resume Tailorer

A full-stack web application where users sign up with Google, upload resumes (PDF/DOCX), paste job descriptions, and receive AI-tailored resumes with match scores.

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS (dark mode, responsive)
- **Backend**: Node.js + Express
- **Database**: PostgreSQL + Drizzle ORM
- **Auth**: Google OAuth → JWT sessions
- **Payments**: Lemon Squeezy (subscriptions)
- **AI**: OpenAI API

## Project Structure

```
├── client/              # React frontend
├── server/              # Express backend
├── docker-compose.yml   # PostgreSQL for local dev
├── package.json         # Root workspace config
├── AGENTS.md            # Agent/coding guidelines
├── PROGRESS.md          # Implementation status
├── GOAL.md              # One-shot objective for the built-in /goal
├── opencode.json        # Playwright MCP config
└── .opencode/skills/    # frontend-design + apple-design skills
```

## Prerequisites

- Node.js >= 18
- npm >= 8
- Docker (for PostgreSQL)

## Setup

### 1. Start the database

```bash
docker compose up -d
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create `server/.env`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/resume_tailorer
JWT_SECRET=your-jwt-secret-min-32-chars

# Google OAuth (https://console.cloud.google.com)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:3001/api/auth/google/callback

# OpenAI
OPENAI_API_KEY=sk-...

# Lemon Squeezy
LEMONSQUEEZY_API_KEY=your-api-key
LEMONSQUEEZY_STORE_ID=your-store-id
LEMONSQUEEZY_PRO_VARIANT_ID=your-variant-id
LEMONSQUEEZY_WEBHOOK_SECRET=your-webhook-secret

CLIENT_URL=http://localhost:5173

# Optional: run without real Google/OpenAI/Lemon Squeezy credentials
# (dev only; never enable in production)
MOCK_EXTERNALS=true
```

Create `client/.env`:

```env
VITE_API_URL=http://localhost:3001

# Optional: use contract-shaped fixtures while the backend is in progress
VITE_MOCK_API=true
```

### 4. Run database migrations

```bash
npm run db:migrate --workspace=server
```

## Development

Run both client and server:

```bash
npm run dev
```

Or separately:

```bash
npm run dev:client  # http://localhost:5173
npm run dev:server  # http://localhost:3001
```

## One-shot build with `/goal`

OpenCode V2 has a built-in `/goal` that keeps working until a reviewer confirms
the objective is met (`/goal pause`, `/goal resume`, `/goal clear`). This repo
does not override it.

Copy the short objective from [`GOAL.md`](./GOAL.md) and run:

```text
/goal <short objective from GOAL.md>
```

The orchestrator defines the API contract first, then runs backend and frontend
as two parallel `general` subagents (separate git worktrees only if needed),
integrates both, and verifies with tests, build, lint, and a Playwright
end-to-end pass. `GOAL.md` holds the full plan and git checkpoint/recovery
rules; `AGENTS.md` holds the standing conventions.

## Agent tooling

- **Playwright MCP** (`opencode.json`) is connected and runs headless Chromium.
  Agents use it to exercise the UI at 375px/1280px in light and dark mode,
  inspect console errors, and take screenshots.
- **Skills** in `.opencode/skills/`:
  - `frontend-design` — distinctive visual identity, typography, and avoiding
    templated defaults.
  - `apple-design` — fluid motion, springs, interruptibility, depth, and
    reduced-motion behavior.

## API Endpoints

### Auth
- `GET /api/auth/google` - Redirect to Google OAuth
- `GET /api/auth/google/callback` - OAuth callback
- `GET /api/auth/me` - Get current user

### Resume
- `POST /api/resume/tailor` - Upload resume + job description
- `GET /api/resume/history` - Get tailoring history

### Payments
- `POST /api/payments/create-checkout` - Create subscription checkout
- `POST /api/payments/portal` - Get customer portal URL
- `POST /api/payments/webhook` - Lemon Squeezy webhook

## Subscription Plans

| Plan | Price | Features |
|------|-------|----------|
| Free | $0 | Limited tailors/month |
| Pro | TBD | Unlimited tailors |
