# Client

React 19 + Vite + TypeScript front end for Resume Tailorer. Styling is Tailwind
CSS v4 (via `@tailwindcss/vite`), routing is React Router, and the API contract
lives in [`../docs/api-contract.md`](../docs/api-contract.md).

## Run it

```bash
# From the repo root
npm run dev --workspace=client     # http://localhost:5173
npm run build --workspace=client   # type-check + production build
npm run lint --workspace=client
```

`client/.env`:

```env
VITE_API_URL=http://localhost:3001
VITE_MOCK_API=true
```

## Mock mode

`VITE_MOCK_API=true` plus Vite's dev server (`import.meta.env.DEV`) switches the
API client to fixtures in `src/mocks/` and `src/lib/mock-api.ts`. The demo
session, usage count, plan, and history are stored in `localStorage` under
`rt-demo-state-v1`.

- The login page shows a "Continue with the demo account" action instead of
  Google.
- Sample uploads live in `src/mocks/` (`sample-resume.pdf`,
  `sample-resume.docx`, and `sample-notes.txt` for the wrong-type check).
- A job description containing `[simulate-error]` returns a 502 so the error
  state can be tested.
- `localStorage.setItem('rt-demo-payments', 'off')` makes checkout return a 400
  so the payments-unavailable state can be tested.

The mock module is loaded through a guarded dynamic import, and `DEV` is
statically `false` in production, so it is excluded from the production bundle.
Set `VITE_MOCK_API=false` (or remove it) to use the real backend.

## Structure

```
src/
  components/   layout, UI primitives, score ledger, file drop, markdown
  context/      auth and theme contexts
  hooks/        page title
  lib/          API client, errors, formatting, downloads, upload rules
  mocks/        dev-only fixtures and sample resumes
  pages/        Home, Login, Auth callback, Dashboard, History, Pricing, 404
  providers/    auth and theme providers
```
