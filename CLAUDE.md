# CLAUDE.md

This repository is the official MIT-licensed SDK and starter kit for **Dijitalİkiz (`https://dijitalikiz.app`)**.

Read [AGENTS.md](AGENTS.md) for the full integration specification. Key reminders when editing or generating code in this repo or user projects:

1. **Never leak `DIJITALIKIZ_API_KEY` to the browser.** All frontend apps (Next.js, Vite/React, Kiosk) MUST talk to their own BFF proxy (`/api/ikiz/*`), never directly to `https://dijitalikiz.app/v1/*`.
2. **Use `@dijitalikiz/sdk` on the server** (`packages/js`) and **`@dijitalikiz/react` in the browser** (`packages/react`). For Python backends, use `dijitalikiz` (`packages/python`).
3. **Follow the 7-step WebRTC WHEP loop:** `POST /v1/ikizler/{dis_id}/oturumlar` (202) -> poll `GET /v1/oturumlar/{id}` every 2s until `acik` -> `POST /v1/oturumlar/{id}/whep` (SDP) -> `POST .../hazir` -> `POST .../nabiz` every 15s -> `POST .../mesajlar` or `.../kes` -> `DELETE /v1/oturumlar/{id}` on unmount/pagehide.
4. **Never invent endpoints, fields, or prices.** Verify everything against `openapi/ikiz-api.yaml` and `docs/credits-and-limits.md`.
5. **Run tests after changes:**
   - JS/TS/React/MCP: `npm run build && npm test`
   - Python: `cd packages/python && pytest -v`
