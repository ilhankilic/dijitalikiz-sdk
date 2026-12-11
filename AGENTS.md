# AGENTS.md — AI Coding Agent Instructions for `dijitalikiz.app`

You are integrating **Dijitalİkiz (`https://dijitalikiz.app`)** into a developer's application. Follow these rules strictly to build a secure, working integration in a single pass.

## 1. Security Rule (NON-NEGOTIABLE)
- `DIJITALIKIZ_API_KEY` (`dk_live_…` or `dk_test_…`) is **server-to-server ONLY**.
- **NEVER** put `DIJITALIKIZ_API_KEY` in client bundles, React components, browser `fetch()` calls, `NEXT_PUBLIC_*`, `VITE_*`, or `REACT_APP_*` env vars.
- Browser `/v1` calls are not supported (no CORS). Always create a thin **BFF (Backend-for-Frontend)** proxy under `/api/ikiz/*` on the developer's server (Next.js Route Handlers, Express, Hono/Cloudflare Worker, FastAPI) that reads `process.env.DIJITALIKIZ_API_KEY` and calls `https://dijitalikiz.app/v1/*`.
- Use `X-API-Key: <key>` or `Authorization: Bearer <key>` on the server.

## 2. Exact API Paths & Turkish Contract
- All endpoints live under `https://dijitalikiz.app/v1` and use Turkish path names (never invent English aliases).
- Authoritative spec: `openapi/ikiz-api.yaml` (live: `https://dijitalikiz.app/v1/openapi.yaml`).
- Always use flat session endpoints (`/v1/oturumlar/{oturum_id}/*`), NEVER deprecated nested `/v1/ikizler/{dis_id}/oturumlar/{oturum_id}` or `/v1/ikizler/{dis_id}/mesaj`.
- Request bodies enforce `extra="forbid"` (`additionalProperties: false`): sending unknown JSON keys causes `422 dogrulama_hatasi`.

## 3. Mandatory WebRTC (WHEP) Live Session Lifecycle
For `mod: "video"` or `mod: "ses"` conversations, implement this exact 7-step loop:
1. **Open session (BFF):** `POST /v1/ikizler/{dis_id}/oturumlar` with `{"mod": "video"}` (or `"ses"`). Returns **202** with `{ oturum_id, durum: "hazirlaniyor", nabiz_sn, hazirlik_sn, ice_servers, kredi }`.
2. **Poll until ready (BFF or client via BFF):** Poll `GET /v1/oturumlar/{oturum_id}` every **2 seconds** (up to `hazirlik_sn`, typically 60s) until `durum === "acik"` (stop immediately if `durum === "kapali"`).
3. **WebRTC WHEP SDP Exchange:**
   - Browser creates `RTCPeerConnection({ iceServers })`, adds `audio` and `video` transceivers (`direction: "recvonly"`), creates SDP offer, waits for ICE gathering (`iceGatheringState === "complete"` or ~1.5s timeout), sends raw SDP text to BFF.
   - BFF forwards SDP to `POST /v1/oturumlar/{oturum_id}/whep` with `Content-Type: application/sdp` (max 64 KiB).
   - Server returns **201** with `application/sdp` answer. Browser calls `pc.setRemoteDescription({ type: "answer", sdp })`.
4. **Trigger Greeting:** Once WebRTC track/connection is established, call `POST /v1/oturumlar/{oturum_id}/hazir` (`{}`) once so the twin speaks its greeting.
5. **Heartbeat (`nabiz`) EVERY 15 SECONDS:** Call `POST /v1/oturumlar/{oturum_id}/nabiz` with `{"konusuyor": boolean}` every `nabiz_sn` (default **15s**). If no heartbeat arrives for **45 seconds**, the session closes automatically (`kopma`). Use the response (`kalan_sn`, `bosta_kalan_sn`, `kalan_kredi_milli`, `kredi_uyari`) for UI countdowns.
6. **Send Messages / Interrupt / Verbatim Speak:**
   - User speech/text: `POST /v1/oturumlar/{oturum_id}/mesajlar` with `{"metin": "..."}` → returns **202** `{ gonderildi: true }` in video/ses mode.
   - Barge-in / mute twin: `POST /v1/oturumlar/{oturum_id}/kes` (`{}`) → **204**.
   - Verbatim speech (ready-made assistants ONLY): `POST /v1/oturumlar/{oturum_id}/soyle` with `{"metin": "...", "kesme": true}` → **202** (returns `403 yetki_yok` on personal twins).
   - Subtitles / echo-guard: `GET /v1/oturumlar/{oturum_id}/son-sozler` → `{ sozler: [{ yas_sn, metin }] }`.
7. **ALWAYS Close on Exit (`DELETE`):** On button click, `pagehide`, or `beforeunload`, call `fetch("/api/ikiz/oturumlar/" + encodeURIComponent(id), { method: "DELETE", keepalive: true })` (or add a dedicated `POST` close route if you prefer `navigator.sendBeacon`) so your BFF executes `DELETE /v1/oturumlar/{oturum_id}`. **Never skip DELETE** — otherwise billing continues until heartbeat timeout (45s) or idle close!

## 4. Text-Only Mode (`mod: "metin"`)
- `POST /v1/ikizler/{dis_id}/oturumlar` with `{"mod": "metin"}` returns **201** immediately (does not occupy the live video line).
- `POST /v1/oturumlar/{oturum_id}/mesajlar` returns **200** `{ yanit, kaynaklar, imza, kalan_sn }`.
- Conversation history is stateless on the server: pass previous turns in `gecmis` (up to 6 turns / 8,000 chars), preserving each twin turn's `imza`.

## 5. Error Envelope & Handling
Every error has the exact shape:
```json
{ "hata": { "kod": "canli_mesgul", "mesaj": "...", "istek_id": "...", "ayrinti": {} } }
```
Handle these key codes gracefully:
- `401 anahtar_eksik | anahtar_gecersiz | anahtar_iptal`: Invalid/missing API key.
- `402 kredi_yok`: Insufficient credits.
- `403 kapsam_yok`: Missing scope (`ikiz:oku`, `ikiz:yaz`, `bilgi:yaz`, `oturum`, `kullanim:oku`, `ses:uret`, `medya:oku`).
- `403 seslendirme_kapali | riza_kapsami_yetersiz`: Twin TTS setting is off or consent is third-party.
- `404 ikiz_yok | oturum_yok`: Not found (other workspaces also return 404).
- `409 canli_mesgul`: Live line busy; respect `Retry-After` header.
- `409 ikiz_hazir_degil`: Twin is still in draft (`eksikler` lists missing steps).
- `410 oturum_kapandi`: Session already ended (`ayrinti.neden`).
- `429 oran_asildi | canli_kota | ses_mesgul`: Rate/quota/TTS busy; wait `Retry-After` seconds.
- `503 ses_mesgul | canli_kapali`: Service busy or maintenance; wait `Retry-After`.

## 6. Credit-Saving Tips
- Rounding is `dakika_yukari` (ceiling per minute). Always `DELETE` sessions immediately when the user finishes or leaves.
- Use `sandbox: true` (`DIJITALIKIZ_SANDBOX=true`) in `@dijitalikiz/sdk` while building and styling UI to avoid spending credits.
- Use `mod: "metin"` or RAG (`POST /v1/ikizler/{dis_id}/ara`) when live video is not needed.
- Ready assistants (`asistan_dk_rt`: 4.5 credits/min) cost significantly less than custom twin API sessions (`api_dk`: 20 credits/min).
- For TTS (`POST /v1/ikizler/{dis_id}/seslendir`): set client timeout >= 180s, keep each sentence/comma chunk <= 160 chars, total <= 1,500 chars, <= 40 digits.

## 7. Quick Package Usage
- **Server (TS/JS):** `import { DijitalIkizClient } from "@dijitalikiz/sdk";`
- **Browser (React):** `import { DijitalIkizPlayer, DijitalIkizKiosk, useDijitalIkizSession } from "@dijitalikiz/react";`
- **Server (Python):** `from dijitalikiz import DijitalIkizClient, AsyncDijitalIkizClient`
- **IDE MCP Server (after `npm install && npm run build`):** `node packages/mcp-server/dist/cli.js` with `DIJITALIKIZ_API_KEY` (or `DIJITALIKIZ_SANDBOX=true`)
