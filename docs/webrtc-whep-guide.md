# WebRTC (WHEP) Live Session Guide

To embed live video (`mod: "video"`) or audio (`mod: "ses"`) conversations in your application via the Dijitalİkiz `/v1` API, implement the **BFF + WHEP** lifecycle below.

> **Security Rule:** `DIJITALIKIZ_API_KEY` stays strictly on your server (BFF). The browser only talks to your `/api/ikiz/*` routes, while video and audio flow directly over WebRTC (WHEP).

## Lifecycle Diagram

```mermaid
sequenceDiagram
  participant B as Browser (@dijitalikiz/react)
  participant S as Your Server / BFF (@dijitalikiz/sdk)
  participant D as dijitalikiz.app (/v1)

  B->>S: 1. POST /api/ikiz/oturumlar { dis_id, mod: "video" }
  S->>D: POST /v1/ikizler/{dis_id}/oturumlar
  D-->>S: 202 { oturum_id, durum: "hazirlaniyor", nabiz_sn: 15, hazirlik_sn, ice_servers }
  S-->>B: 202

  loop Poll every 2s (up to hazirlik_sn)
    B->>S: 2. GET /api/ikiz/oturumlar/{id}
    S->>D: GET /v1/oturumlar/{id}
    D-->>S: 200 { durum: "hazirlaniyor" | "acik" }
  end

  B->>B: RTCPeerConnection + audio/video recvonly + createOffer()
  B->>S: 3. POST /api/ikiz/oturumlar/{id}/whep (application/sdp)
  S->>D: POST /v1/oturumlar/{id}/whep (application/sdp)
  D-->>S: 201 SDP Answer (application/sdp)
  S-->>B: 201 SDP Answer
  B->>B: setRemoteDescription(answer)

  B->>S: 4. POST /api/ikiz/oturumlar/{id}/hazir
  S->>D: POST /v1/oturumlar/{id}/hazir {}
  D-->>S: 200 { karsilama: true }

  loop Every 15s (nabiz_sn)
    B->>S: 5. POST /api/ikiz/oturumlar/{id}/nabiz { konusuyor }
    S->>D: POST /v1/oturumlar/{id}/nabiz
    D-->>S: 200 { kalan_sn, bosta_kalan_sn, kalan_kredi_milli, kredi_uyari }
  end

  B->>S: 6. POST /api/ikiz/oturumlar/{id}/mesajlar { metin }
  S->>D: POST /v1/oturumlar/{id}/mesajlar
  D-->>S: 202 { gonderildi: true }

  Note over B,S: On pagehide / user end:
  B->>S: 7. DELETE /api/ikiz/oturumlar/{id} (keepalive / sendBeacon)
  S->>D: DELETE /v1/oturumlar/{id}
  D-->>S: 204
```

## Step-by-Step Implementation Notes

### 1. Open Session (`202 Accepted`)
- Call `POST /v1/ikizler/{dis_id}/oturumlar` with `{ "mod": "video" }` or `{ "mod": "ses" }`.
- Optionally include a `not` tag (max 200 chars) for your own session tracking.
- If live capacity is busy, the API returns **409 `canli_mesgul`** + `Retry-After`; display a countdown before retrying.
- If credits are exhausted, the API returns **402 `kredi_yok`**.

### 2. Poll Until Ready (`hazirlaniyor` → `acik`)
- Poll `GET /v1/oturumlar/{oturum_id}` **every 2 seconds** (up to `hazirlik_sn`, typically 60s).
- Proceed to WHEP as soon as `durum === "acik"`.
- If `durum === "kapali"`, stop polling and surface `kapanis_nedeni`.

### 3. WHEP SDP Exchange
- Create `new RTCPeerConnection({ iceServers })` using `ice_servers` from the open response.
- Add receive-only transceivers: `pc.addTransceiver("video", { direction: "recvonly" })` and `pc.addTransceiver("audio", { direction: "recvonly" })`.
- Call `createOffer()` → `setLocalDescription(offer)` → wait for ICE gathering (up to ~1500 ms).
- Send `pc.localDescription.sdp` via your BFF to `POST /v1/oturumlar/{oturum_id}/whep` with `Content-Type: application/sdp` (max 64 KiB).
- Apply the **201** SDP Answer via `pc.setRemoteDescription({ type: "answer", sdp: answerSdp })`.

### 4. Trigger Greeting (`hazir`)
- Once `ontrack` fires or `connectionState === "connected"`, call `POST /v1/oturumlar/{oturum_id}/hazir` **once** so the twin speaks its welcome greeting.

### 5. Heartbeat (`nabiz`) — 15-Second Rule
- Send `POST /v1/oturumlar/{oturum_id}/nabiz` with `{ "konusuyor": boolean }` every `nabiz_sn` seconds (default **15s**).
- If no heartbeat arrives for **45 seconds**, the session auto-closes with reason `kopma`.
- Display `kalan_sn`, `bosta_kalan_sn`, `kalan_kredi_milli`, and `kredi_uyari` in your UI.

### 6. Live Streaming STT (`stt/jeton` + `WS /stt/akis`), Messaging, Barge-In & Subtitles
- **Server-streamed multilingual STT:**
  1. Your BFF calls `POST /v1/oturumlar/{oturum_id}/stt/jeton` (via `client.createSttToken(id, { dil: "auto", sozluk: ["..."] })`) to mint a single-use WebSocket token (`Cache-Control: no-store`).
  2. Resolve the full WebSocket URL via `buildSttWebSocketUrl(tok, client.baseUrl)` → `wss://dijitalikiz.app/v1/oturumlar/{id}/stt/akis?model_id=...&language_code=auto&audio_format=pcm_16000&commit_strategy=manual&token=...`.
  3. Stream 16 kHz mono Int16 PCM base64 frames (`{"message_type":"input_audio_chunk","audio_base_64":"...","commit":false,"sample_rate":16000}`), display `partial_transcript`, and send `commit: true` at end-of-turn to receive `committed_transcript` (handled automatically by `<DijitalIkizPlayer sttMode="auto" sttLang="auto" />`).
- **Send user turn:** `POST /v1/oturumlar/{oturum_id}/mesajlar` (`{ "metin": "..." }`). If the twin is currently speaking, it automatically stops and responds (`202 { gonderildi: true }`).
- **Instant interrupt (barge-in):** `POST /v1/oturumlar/{oturum_id}/kes` (`{}`) → `204`.
- **Recent utterances / echo guard:** `GET /v1/oturumlar/{oturum_id}/son-sozler` → `{ sozler: [{ yas_sn, metin }] }`.
- **Verbatim speech (Ready Assistants only):** `POST /v1/oturumlar/{oturum_id}/soyle` (`{ "metin": "...", "kesme": true }`). Returns `403 yetki_yok` on custom personal twins.

### 7. Clean Teardown (`DELETE`) — Protect Credits
- Always call `DELETE /v1/oturumlar/{oturum_id}` via your BFF when the user clicks "End" or on browser `pagehide` / `beforeunload`.
- Use `fetch(url, { method: "DELETE", keepalive: true })` or `navigator.sendBeacon(...)` so the close request survives tab closure.
