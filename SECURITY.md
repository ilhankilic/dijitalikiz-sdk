# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in any package or starter template in this repository, please report it responsibly to **support@dijitalikiz.app** instead of opening a public GitHub issue.

## Critical Integration Security Rules

1. **Server-Side Only API Keys:** `DIJITALIKIZ_API_KEY` (`dk_live_…` / `dk_test_…`) grants access to your workspace and credits. Never embed it in browser JavaScript, mobile app binaries, or public environment variables (`NEXT_PUBLIC_*`, `VITE_*`, `REACT_APP_*`).
2. **Protect Your BFF Proxy in Production:** The starter examples under `examples/` expose `/api/ikiz/*` routes without user authentication so you can test locally in 60 seconds. **Before deploying to production**, always add your own authentication (session cookie, JWT, or rate limiting) and origin/CORS checks on `/api/ikiz/*` so unauthorized visitors cannot consume your workspace credits.
3. **Always Close Sessions:** Call `DELETE /v1/oturumlar/{oturum_id}` on exit (`pagehide` / `beforeunload` / idle timeout) to prevent unintended billing.
4. **Never Commit `.env` Files:** Only commit `.env.example` with placeholder values. Rotate compromised keys immediately in the Dijitalİkiz dashboard (`/app/api`).
