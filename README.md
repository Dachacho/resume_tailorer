# AI Scrapper

A TypeScript monorepo with a React frontend (Vite) and Express backend.

## Project Structure

```
├── client/          # React + Vite frontend
├── server/          # Express backend
├── package.json     # Root package.json with workspaces
└── tsconfig.json    # Shared TypeScript configuration
```

## Prerequisites

- Node.js >= 18
- npm >= 8

## Setup

Install all dependencies from the root directory:

```bash
npm install
```

## Development

Run both client and server in development mode:

```bash
npm run dev
```

Or run them separately:

```bash
# Run only the client (http://localhost:5173)
npm run dev:client

# Run only the server (http://localhost:3001)
npm run dev:server
```

## Build

Build both client and server:

```bash
npm run build
```

## API Endpoints

- `GET /api/health` - Health check endpoint
- `GET /api/hello` - Sample hello endpoint
