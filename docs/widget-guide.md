# Web Widget (`w.js`) Embed Guide

Add a live talking digital twin to any website with **a single HTML `<script>` tag** — no backend server and no API key required.

## 1. One-Line Installation

Create a widget in the Dijitalİkiz dashboard (**Widget** settings), add your domain to the origin allowlist, and paste the snippet before `</body>`:

```html
<script
  src="https://w.dijitalikiz.app/w.js"
  data-widget="wg_xxxxxxxxxxxx"
  referrerpolicy="no-referrer"
  async
></script>
```

- `src="https://w.dijitalikiz.app/w.js"`: Served from the dedicated isolated widget origin (`w.dijitalikiz.app`, not `dijitalikiz.app/w.js`).

- `data-widget`: Your 12-character widget ID generated in the dashboard (`^wg_[a-z0-9]{12}$`).
- `referrerpolicy="no-referrer"`: Prevents leaking the page URL in HTTP headers; context is passed only via the iframe fragment (`#u=...&k=...`).
- Uses zero cookies or `localStorage`; mounts an isolated `<iframe>` with `allow="microphone; autoplay"`.

## 2. Inline Mode & JavaScript API (`window.dzWidget`)

To render the widget inside a specific page container instead of a floating corner bubble, set `data-balon="0"`:

```html
<div id="twin-container" style="width: 420px; height: 640px;"></div>
<button onclick="window.dzWidget?.ac({ hedef: document.getElementById('twin-container'), baslat: true })">
  Talk to Assistant
</button>
<button onclick="window.dzWidget?.kapat()">Close</button>

<script
  src="https://w.dijitalikiz.app/w.js"
  data-widget="wg_xxxxxxxxxxxx"
  data-balon="0"
  referrerpolicy="no-referrer"
  async
></script>
```

### `window.dzWidget` Methods & Events
- `window.dzWidget.ac()` — Opens the floating widget panel.
- `window.dzWidget.ac({ hedef: element })` — Anchors the widget directly over the target DOM element (tracks layout changes via `ResizeObserver`).
- `window.dzWidget.ac({ baslat: true })` — Opens the panel and starts the conversation immediately (requires `dis_baslat` enabled in widget settings).
- `window.dzWidget.kapat()` — Closes the widget panel.
- `window.addEventListener("dzwidget", (e) => console.log(e.detail.acik))` — Fires whenever the widget opens or closes.

## 3. Domain Allowlist & Security

- The widget only loads on origins explicitly listed in your dashboard **origin allowlist**.
- For local testing (e.g., `http://localhost:3000`), add your dev origin temporarily and remove it before going live.
- **SPA Support (React / Next.js / Vue):** `w.js` automatically tracks `location.href` changes every second with zero extra configuration.
- Ready-to-run 5-line HTML example: [`examples/05-widget-html/index.html`](../examples/05-widget-html/index.html).
