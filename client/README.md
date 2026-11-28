# Client

React 19 + Vite + TypeScript front end for Resume Tailorer. Styling is Tailwind
CSS v4 (via `@tailwindcss/vite`), routing is React Router, and the API contract
lives in [`../docs/api-contract.md`](../docs/api-contract.md).

The product works on LaTeX `.tex` resumes: upload a file, paste a posting, and
download the tailored document.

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
VITE_DEMO_LOGIN=false
```

## Mock mode

`VITE_MOCK_API=true` plus Vite's dev server (`import.meta.env.DEV`) switches the
API client to `src/lib/mock-api.ts`. The demo session, usage count, plan, and
history are stored in `localStorage` under `rt-demo-state-v2`.

- The login page shows a "Continue with the demo account" action instead of
  Google.
- `src/mocks/sample-resume.tex` is a realistic, compilable resume. In mock mode
  the dashboard offers "Use the sample .tex"; the file can also be uploaded from
  disk.
- Mock tailoring preserves the uploaded document and appends a clearly marked,
  valid LaTeX block before `\end{document}`, so the returned file still
  compiles.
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
  components/   layout, LaTeX viewer/code panel, score panel, file drop, UI
  context/      auth and theme contexts
  hooks/        page title
  lib/          API client, errors, formatting, downloads, upload rules, diff
  mocks/        dev-only mock tailoring and sample .tex
  pages/        Home, Login, Auth callback, Dashboard, History, Pricing, 404
  providers/    auth and theme providers
```
