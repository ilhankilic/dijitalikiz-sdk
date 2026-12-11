# Credits, Plans, Scopes & Rate Limits

This reference is compiled from the live `https://dijitalikiz.app/api/katalog` (version 12) and the official [`openapi/ikiz-api.yaml`](../openapi/ikiz-api.yaml) contract. You can always verify live pricing via `GET https://dijitalikiz.app/api/katalog`.

## 1. Credit Unit & Rounding Rules

- **Unit:** API responses return credit amounts in thousandths (`kredi_milli`):
  `1 credit = 1,000 kredi_milli` (e.g., `4500 kredi_milli = 4.5 credits`).
- **Rounding (`yuvarlama: "dakika_yukari"`):** Live session duration is **rounded up to the next full minute** (e.g., a 65-second conversation is billed as 2 minutes).
- **Important:** Always call `DELETE /v1/oturumlar/{oturum_id}` from your server when a session ends. Otherwise, billing continues until the heartbeat timeout (45s) or idle close (`bosta_sn`).

## 2. Per-Operation Credit Costs

| Code | Operation | Credits | Unit |
| :--- | :--- | :---: | :--- |
| `api_dk` | API live conversation (custom twin, video/audio) | **20** | per minute |
| `panel_dk` | Panel test conversation | **18** | per minute |
| `widget_dk` | Web Widget conversation | **18** | per minute |
| `asistan_dk_rt` | Ready assistant conversation (Standard) | **4.5** | per minute |
| `asistan_dk_rt_pro` | Ready assistant conversation (Pro) | **10** | per minute |
| `ikiz_uretimi` | Twin production (video + voice) | **400** | per twin |
| `yeniden_olustur` | Twin rebuild (update) | **100** | per rebuild |

> **Notes:**
> - **Text mode (`mod: "metin"`):** Does not allocate a live video/audio media pipeline; responses are returned directly from `POST /v1/oturumlar/{id}/mesajlar` and reported under `kredi.birim = "metin_dk"`.
> - **Text-to-Speech (`POST /v1/ikizler/{dis_id}/seslendir`):** Synthesizes audio using the twin's voice without opening a live session; text is not stored and calls are governed by hourly rate limits.
> - **Live balance & remaining time:** Returned in the session open response (`kredi.kalan_kredi_milli`, `kredi.kredi_kalan_sn`) and in every 15s `POST /v1/oturumlar/{id}/nabiz` heartbeat (`kalan_kredi_milli`, `kredi_kalan_sn`, `kredi_uyari`).

## 3. Plans

| Plan | Price (USD / TRY) | Billing | Credits | Twins | Docs | Highlights |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Trial (`deneme`)** | $0 / 0 TL | One-time | 460 | 1 | 20 | Max 3 min per call, branded widget |
| **Pro (`pro`)** | $59 / 1,990 TL | Monthly | 3,000 | 2 | 500 | Full API access, unbranded widget, 1-month credit rollover |
| **Enterprise (`kurumsal`)** | Custom | Custom | Custom | Unlimited | Unlimited | On-premise deployment option, dedicated support |

## 4. Add-On Credit Packs (Valid for 12 Months)

| Pack Code | Credits | Price (USD) | Price (TRY) |
| :--- | :---: | :---: | :---: |
| `p1000` | 1,000 | $24 | 790 TL |
| `p5000` | 5,000 | $99 | 3,490 TL |
| `p20000` | 20,000 | $399 | 13,900 TL |

## 5. API Key Scopes

Every API key carries one or more scopes. Missing scopes return **403 `kapsam_yok`** (`ayrinti.gereken`).

| Scope | Permitted Operations |
| :--- | :--- |
| `ikiz:oku` | List/get twins, list knowledge chunks, semantic search (`ara`), system prompt (`prompt`), consent/reading scripts, list face assets |
| `ikiz:yaz` | Create/update/delete twins; submit consent, upload voice reference, upload/delete face assets, trigger twin production (`uret`) — requires explicit scope |
| `bilgi:yaz` | Add knowledge chunks (`POST .../bilgiler`) and delete chunks (`DELETE .../bilgiler/{parca_id}`) |
| `oturum` | Open session (`POST .../oturumlar`), poll status, WHEP exchange, `hazir`, `nabiz`, `mesajlar`, `kes`, `soyle`, `soz-adayi`, `son-sozler`, `DELETE` |
| `kullanim:oku` | Query usage report (`GET /v1/kullanim`) |
| `ses:uret` | Synthesize speech with twin voice (`POST /v1/ikizler/{dis_id}/seslendir`) — requires explicit scope |
| `medya:oku` | Welcome clip, clip video, portrait, listening loops |

## 6. Rate & Technical Limits

- **General `/v1` rate limit:** **600 requests/min** per API key.
- **Embedding & inference endpoints (`bilgiler` POST, `ara`, `prompt`, `oturumlar` POST, `mesajlar`):** **60 requests/min** per key (burst **20**), **120 requests/min** workspace total.
- **In-session messages (`mesajlar` + `soyle`):** **30 requests/min** per session. `soz-adayi`: **60 requests/min**.
- **Text-to-Speech (`seslendir`):** **200 requests/hour** per workspace & key. Max **1,500 characters** total, max **160 characters** per sentence/clause, max **40 digits**. Recommended client timeout: **>= 180s**.
- **Knowledge chunks (`bilgiler`):** Max **4,000 characters** per chunk (returns `413 icerik_uzun` if exceeded; never silently truncated).
- **Voice reference:** 30–120 seconds, max 25 MB (`WAV`, `MP3`, `M4A`, `AAC`, `OGG`, `WEBM`, `FLAC`).
- **Face reference:** 3–10s face video (MP4) or single portrait (JPEG/PNG); max 100 MiB single upload, max 500 MB chunked upload. Workspace quota: 50 files / 2 GB.
- **Concurrent live sessions:** Capacity-bounded; when full, returns `409 canli_mesgul` + `Retry-After`.

## 7. Querying Live Usage

```bash
curl -s "https://dijitalikiz.app/v1/kullanim?kanal=hepsi" \
  -H "X-API-Key: $DIJITALIKIZ_API_KEY"
```

Returns closed session counts (`oturum_sayisi`), billable seconds (`ucretli_sn`), and credits (`kredi_milli`) broken down by twin, API key, widget, and mode over up to 366 days.
