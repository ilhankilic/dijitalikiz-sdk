# `@dijitalikiz/react`

React hook, WebRTC WHEP player, and fullscreen Kiosk components for **Dijitalİkiz**.

> **Security rule:** Components in this package talk **only** to your own server BFF proxy (e.g. `proxyBaseUrl="/api/ikiz"`). They never accept or transmit `DIJITALIKIZ_API_KEY` in the browser.

## Components & Hooks

- `useDijitalIkizSession({ proxyBaseUrl, twinId, mediaMode })` — full WebRTC WHEP lifecycle (`open` → `poll` → `WHEP SDP` → `hazir` → `nabiz` heartbeat → `mesajlar`/`kes` → `DELETE`), plus signed history tracking for `metin` mode.
- `<DijitalIkizPlayer />` — ready-to-use video/audio/text player with barge-in, subtitle overlay, voice input (Web Speech API), and live credit/time badges.
- `<DijitalIkizKiosk />` — fullscreen Kiosk wrapper with pre-call microphone/camera check and idle auto-reset.

See the root [README.md](../../README.md) and [docs/kiosk-guide.md](../../docs/kiosk-guide.md) for complete examples.
