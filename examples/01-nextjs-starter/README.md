# 01 · Next.js App Router Starter (BFF + Live Twin + RAG + Usage)

1. Build the workspace SDK packages from the repository root first:
   ```bash
   npm install && npm run build
   ```
2. Copy `.env.example` to `.env.local` and set `DIJITALIKIZ_API_KEY` (or leave `DIJITALIKIZ_SANDBOX=true` for zero-credit local testing).
3. Install dependencies and start:
   ```bash
   npm install
   npm run dev
   ```
4. Open `http://localhost:3000`. All calls go through `/api/ikiz/*`; your API key never reaches the browser.
