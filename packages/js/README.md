# `@dijitalikiz/sdk`

Zero-runtime-dependency TypeScript / ESM client for the official **Dijitalİkiz `/v1` REST API** (Node 18+, Cloudflare Workers, Bun, Deno).

> **Security rule:** Always run `@dijitalikiz/sdk` on your server or edge BFF — never put `DIJITALIKIZ_API_KEY` in client-side browser bundles.

## Quickstart

```ts
import { DijitalIkizClient } from "@dijitalikiz/sdk";

const client = new DijitalIkizClient({
  apiKey: process.env.DIJITALIKIZ_API_KEY!,
});

const { ikizler } = await client.listTwins();
const twinId = ikizler[0].id;

const opened = await client.openSession(twinId, { mod: "video" });
const ready = await client.waitUntilSessionOpen(opened.oturum_id);
// ... exchange WHEP SDP via client.exchangeWhep(...) and send heartbeats ...
await client.closeSession(ready.oturum_id);
```

## Sandbox Mode (Zero Credit)

```ts
const sandboxClient = new DijitalIkizClient({ sandbox: true });
const { ikizler } = await sandboxClient.listTwins();
```

See the root [README.md](../../README.md) for full documentation, credit tables, and starter apps.
