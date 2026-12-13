# Dijitalİkiz SDK & AI Starter Kit

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![npm @dijitalikiz/sdk](https://img.shields.io/npm/v/@dijitalikiz/sdk.svg?label=%40dijitalikiz%2Fsdk)](https://www.npmjs.com/package/@dijitalikiz/sdk)
[![npm @dijitalikiz/react](https://img.shields.io/npm/v/@dijitalikiz/react.svg?label=%40dijitalikiz%2Freact)](https://www.npmjs.com/package/@dijitalikiz/react)
[![PyPI](https://img.shields.io/pypi/v/dijitalikiz.svg)](https://pypi.org/project/dijitalikiz/)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-green.svg)](openapi/ikiz-api.yaml)

**Official MIT-licensed open-source developer SDK, React WebRTC/Kiosk kit, Python SDK, MCP server, and ready-to-run starter templates for [dijitalikiz.app](https://dijitalikiz.app).**

---

## 60-Second Quickstart

Point any developer or AI coding agent (**Antigravity, Cursor, Claude Code, Codex, Lovable, Bolt, v0**) to this repository and set a single `DIJITALIKIZ_API_KEY` in `.env`:

1. **Get an API Key:** Create a key (`dk_live_…` or `dk_test_…`) at [dijitalikiz.app/app/api](https://dijitalikiz.app/app/api).
2. **Configure Environment:**
   ```bash
   cp .env.example .env
   # Put your server-side API key inside .env:
   DIJITALIKIZ_API_KEY=dk_live_xxxxxxxx.<48-hex>
   ```
3. **Install SDK Packages (npm / PyPI) or Build Monorepo:**
   ```bash
   # TypeScript / JavaScript SDK & React Kit (from npm):
   npm install @dijitalikiz/sdk @dijitalikiz/react

   # MCP Server for AI IDEs (from npm):
   npx @dijitalikiz/mcp-server

   # Python SDK (from PyPI):
   pip install dijitalikiz

   # Or build & test the monorepo locally:
   npm install
   npm run build
   npm test
   ```
4. **Run a Starter Example:**
   - **Next.js App Router (Live Twin + RAG + Usage):** [`examples/01-nextjs-starter`](examples/01-nextjs-starter)
   - **Fullscreen Interactive Kiosk (Vite + Express):** [`examples/02-vite-express-kiosk`](examples/02-vite-express-kiosk)
   - **Cloudflare Workers Edge BFF (Hono):** [`examples/03-cloudflare-worker`](examples/03-cloudflare-worker)
   - **Python TTS (`seslendir`) + RAG CLI & FastAPI:** [`examples/04-python-tts-rag`](examples/04-python-tts-rag)
   - **5-Line HTML Web Widget (`w.js`) & Panel Kiosk:** [`examples/05-widget-html`](examples/05-widget-html)

> **Critical Security Rule:**
> `DIJITALIKIZ_API_KEY` is **server-to-server only**. Never expose it in browser bundles (`NEXT_PUBLIC_*`, `VITE_*`, or client-side JS). All web, React, and Kiosk examples route API calls through a thin **BFF (Backend-for-Frontend) proxy** (`/api/ikiz/*`).

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser<br/>(@dijitalikiz/react)"] -->|"1. POST /api/ikiz/oturumlar<br/>2. POST /api/ikiz/whep (SDP)<br/>3. POST /api/ikiz/nabiz (every 15s)<br/>4. POST /api/ikiz/mesajlar<br/>5. DELETE on pagehide"| BFF["Your Server / BFF<br/>(@dijitalikiz/sdk)<br/>DIJITALIKIZ_API_KEY"]
  BFF -->|"X-API-Key / Bearer<br/>https://dijitalikiz.app/v1/*"| API["dijitalikiz.app /v1 API"]
  Browser <-->|"WebRTC (WHEP) Video + Audio<br/>Direct media stream"| Media["Media Stream"]
```

---

## Packages

| Package | Path | Description |
| :--- | :--- | :--- |
| **`@dijitalikiz/sdk`** | [`packages/js`](packages/js) | Zero-runtime-dependency TypeScript/ESM `/v1` client (Node 18+, Cloudflare Workers, Bun, Deno) — `npm i @dijitalikiz/sdk` ([npm](https://www.npmjs.com/package/@dijitalikiz/sdk)). Full `/v1` coverage, typed `DijitalIkizError`, automatic `nabiz` heartbeat helper, and zero-credit `sandbox` mode. |
| **`@dijitalikiz/react`** | [`packages/react`](packages/react) | `<DijitalIkizPlayer />`, `useDijitalIkizSession()` hook, and `<DijitalIkizKiosk />` — `npm i @dijitalikiz/react` ([npm](https://www.npmjs.com/package/@dijitalikiz/react)). Accepts only a BFF proxy URL. |
| **`dijitalikiz`** (Python) | [`packages/python`](packages/python) | Typed synchronous (`DijitalIkizClient`) and asynchronous (`AsyncDijitalIkizClient`) Python SDK built on `httpx` — `pip install dijitalikiz` ([PyPI](https://pypi.org/project/dijitalikiz/)). |
| **`@dijitalikiz/mcp-server`** | [`packages/mcp-server`](packages/mcp-server) | Thin stdio MCP server for AI IDEs — `npx @dijitalikiz/mcp-server` ([npm](https://www.npmjs.com/package/@dijitalikiz/mcp-server)): `list_twins`, `get_usage`, `search_knowledge`, `get_credit_guide`, `get_integration_recipe`. |

---

## Credits & Limits Snapshot

*(Source: live `https://dijitalikiz.app/api/katalog` — rounding: `dakika_yukari` (round up per minute), `1 credit = 1,000 kredi_milli`)*

| Operation | Credit Cost | Unit |
| :--- | :---: | :--- |
| API Conversation (`api_dk`) | **20 credits** | per minute |
| Panel Test / Web Widget (`panel_dk`, `widget_dk`) | **18 credits** | per minute |
| Ready Assistant Conversation (`asistan_dk_rt`) | **4.5 credits** | per minute |
| Ready Assistant Conversation Pro (`asistan_dk_rt_pro`) | **10 credits** | per minute |
| Twin Production (`ikiz_uretimi`) | **400 credits** | per twin |
| Twin Rebuild (`yeniden_olustur`) | **100 credits** | per rebuild |

For full plans, credit packs, API key scopes, and rate limits, see **[docs/credits-and-limits.md](docs/credits-and-limits.md)**.

---

## Documentation

- [Credits, Plans, Scopes & Limits](docs/credits-and-limits.md)
- [WebRTC (WHEP) Live Session Guide](docs/webrtc-whep-guide.md)
- [Kiosk Guide (Pure `/v1` API + Panel Kiosk)](docs/kiosk-guide.md)
- [Web Widget (`w.js`) Embed Guide](docs/widget-guide.md)
- [9 Ready Assistants Catalog](docs/ready-assistants.md)
- [OpenAPI 3.1 Specification](openapi/ikiz-api.yaml) (live: `https://dijitalikiz.app/v1/openapi.yaml`)
- [AI Coding Rules](AGENTS.md) | [Claude Code](CLAUDE.md) | [Cursor](.cursorrules) | [llms.txt](llms.txt)

---

## Working Examples

1. [`examples/01-nextjs-starter`](examples/01-nextjs-starter) — Next.js App Router BFF + live talking twin/assistant + RAG search + live usage/credits panel
2. [`examples/02-vite-express-kiosk`](examples/02-vite-express-kiosk) — Fullscreen interactive Kiosk (camera/mic pre-check, idle auto-reset, fullscreen mode)
3. [`examples/03-cloudflare-worker`](examples/03-cloudflare-worker) — Hono + Cloudflare Workers edge BFF + WebRTC client (with sandbox mode)
4. [`examples/04-python-tts-rag`](examples/04-python-tts-rag) — FastAPI + CLI for twin voice synthesis (`seslendir`) and RAG knowledge management/search
5. [`examples/05-widget-html`](examples/05-widget-html) — 5-line zero-backend HTML `w.js` Web Widget + Panel Kiosk launcher

---

## License

MIT © 2026 Dijitalİkiz ([dijitalikiz.app](https://dijitalikiz.app))
