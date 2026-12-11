# 02 · Fullscreen Interactive Kiosk (Vite + Express BFF)

1. Build the workspace SDK packages from the repository root first:
   ```bash
   npm install && npm run build
   ```
2. Copy `.env.example` to `.env` and set `DIJITALIKIZ_API_KEY` (or leave `DIJITALIKIZ_SANDBOX=true` for zero-credit testing).
3. Start the Express BFF in terminal 1:
   ```bash
   npm install
   node --env-file=.env server.mjs
   ```
4. Start the Vite Kiosk frontend in terminal 2:
   ```bash
   npm run dev:web
   ```
5. Open `http://localhost:5173`, test microphone, toggle Fullscreen, and start talking. Idle auto-reset closes sessions automatically to protect credits.
