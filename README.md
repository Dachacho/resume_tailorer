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
└── .cursor/rules/       # AI coding guidelines
```

## Prerequisites

- Node.js >= 18
- npm >= 8
- Docker (for PostgreSQL)

## Setup

### 1. Start the database

```bash
docker-compose up -d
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
```

Create `client/.env`:

```env
VITE_API_URL=http://localhost:3001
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
