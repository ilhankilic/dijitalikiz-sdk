# 03 · Cloudflare Worker Edge BFF (Hono + WebRTC Client)

Zero-Node-dependency edge BFF using `@dijitalikiz/sdk` + Hono on Cloudflare Workers.

1. Build the workspace SDK packages from the repository root first:
   ```bash
   npm install && npm run build
   ```
2. Copy `.dev.vars.example` to `.dev.vars` (sandbox mode works out of the box with zero credits; set `DIJITALIKIZ_SANDBOX=false` and `DIJITALIKIZ_API_KEY` for live sessions).
3. Run locally:
   ```bash
   npm install
   npm run dev
   ```
4. For production, store your API key securely with Wrangler secrets:
   ```bash
   npx wrangler secret put DIJITALIKIZ_API_KEY
   npm run deploy
   ```
