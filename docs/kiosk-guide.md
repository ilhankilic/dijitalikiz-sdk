# Kiosk Guide (Pure `/v1` API Kiosk + Panel Kiosk)

Dijitalİkiz supports **two Kiosk modes** for trade-show booths, reception desks, classrooms, and interactive touchscreens.

---

## Option 1: Pure `/v1` API + BFF Kiosk (Fully Customizable)

Use `@dijitalikiz/sdk` (server) + `@dijitalikiz/react` (`<DijitalIkizKiosk />`) when you need full branding control, custom workflows, hardware integrations, or custom buttons.

### Working Example
[`examples/02-vite-express-kiosk`](../examples/02-vite-express-kiosk) runs out of the box with just `DIJITALIKIZ_API_KEY` in `.env` (or in zero-credit sandbox mode without a key).

### Key Features
- **Camera / Microphone Pre-Check:** Verifies audio/video permissions before starting; unlocks browser `autoplay` policy on the first tap.
- **Fullscreen Mode (`Fullscreen API`):** One-tap fullscreen booth experience.
- **Idle Auto-Reset:** Automatically closes the session via `DELETE /v1/oturumlar/{id}` after a configurable idle timeout (e.g., 60–90s) and returns to the attract screen so credits are never wasted.
- **Instant Barge-In:** One-tap `POST /v1/oturumlar/{id}/kes` on touchscreens.
- **Live Credit & Countdown Badges:** Surfaces `kalan_sn` and `kalan_kredi_milli` from `nabiz` heartbeats.

### React Usage

```tsx
import { DijitalIkizKiosk } from "@dijitalikiz/react";

export function BoothScreen() {
  return (
    <DijitalIkizKiosk
      proxyBaseUrl="/api/ikiz"
      twinId="YOUR_TWIN_ID" // Twin or ready assistant ID from GET /v1/ikizler
      title="Welcome to Our Booth"
      idleResetSeconds={90}
      mediaMode="video"
    />
  );
}
```

---

## Option 2: Panel Kiosk Link (Zero-Code / PWA / Iframe)

To launch a booth screen in minutes without writing any backend code, create a Kiosk link directly from the Dijitalİkiz dashboard (`/app/kiosk`):

1. Open **Kiosk Screens** (`/app/kiosk`) in the dashboard and click **Create Kiosk Screen**.
2. Select a published custom twin or one of the **Ready Assistants** added to your workspace.
3. Configure access mode (direct link or username + password), expiration (up to 30 days), per-session cap, idle timeout (`30 / 60 / 180s`), and daily minute limit.
4. Open the generated URL (`https://dijitalikiz.app/kiosk#ks_<id>.<secret>` or themed `https://dijitalikiz.app/kiosk?tema=<key>#ks_<id>.<secret>`) in a **dedicated Chrome profile** with `--kiosk`.

> **Security & Browser Notes (Panel Kiosk):**
> - The `#ks_...` URL fragment is never sent to server access logs, but treat the link as a secret.
> - Opening a Panel Kiosk link in a browser profile with an active dashboard login signs out the dashboard session — always use a separate Chrome profile on booth devices.
> - When embedding a Kiosk URL in an `<iframe>`, include `allow="microphone; camera; autoplay; fullscreen"`. See [`examples/05-widget-html`](../examples/05-widget-html).
