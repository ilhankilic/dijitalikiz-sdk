import { Hono } from "hono";
import { DijitalIkizClient, DijitalIkizError, buildSttWebSocketUrl } from "@dijitalikiz/sdk";

interface Env {
  DIJITALIKIZ_API_KEY?: string;
  DIJITALIKIZ_BASE_URL?: string;
  DIJITALIKIZ_SANDBOX?: string;
}

const app = new Hono<{ Bindings: Env }>();

// NOTE: In production, protect /api/ikiz/* with your own user-session or token
// middleware so unauthorized callers cannot consume your Dijitalİkiz credits.

function getClient(env: Env): DijitalIkizClient {
  const apiKey = env.DIJITALIKIZ_API_KEY?.trim();
  const sandbox = env.DIJITALIKIZ_SANDBOX === "true" || !apiKey;
  return new DijitalIkizClient({
    apiKey,
    baseUrl: env.DIJITALIKIZ_BASE_URL?.trim() || undefined,
    sandbox,
  });
}

app.onError((err, c) => {
  if (err instanceof DijitalIkizError) {
    return c.json(
      { hata: { kod: err.kod, mesaj: err.mesaj, istek_id: err.istekId, ayrinti: err.ayrinti } },
      err.status as 400
    );
  }
  return c.json({ hata: { kod: "ic_hata", mesaj: err.message } }, 500);
});

app.get("/api/ikiz/ikizler", async (c) => {
  return c.json(await getClient(c.env).listTwins());
});

app.get("/api/ikiz/kullanim", async (c) => {
  const q = c.req.query();
  const kanal = q.kanal === "api" || q.kanal === "widget" || q.kanal === "hepsi" ? q.kanal : undefined;
  return c.json(
    await getClient(c.env).getUsage({
      baslangic: q.baslangic || undefined,
      bitis: q.bitis || undefined,
      kanal,
      ikiz_id: q.ikiz_id || undefined,
    })
  );
});

app.post("/api/ikiz/oturumlar", async (c) => {
  const body = (await c.req.json()) as { dis_id?: string; mod?: "video" | "ses" | "metin" };
  const disId = body.dis_id?.trim();
  if (!disId) {
    return c.json({ hata: { kod: "gecersiz_girdi", mesaj: "dis_id zorunludur" } }, 400);
  }
  const opened = await getClient(c.env).openSession(disId, { mod: body.mod ?? "video" });
  return c.json(opened, body.mod === "metin" ? 201 : 202);
});

app.get("/api/ikiz/oturumlar/:id", async (c) => {
  return c.json(await getClient(c.env).getSession(c.req.param("id")));
});

app.post("/api/ikiz/oturumlar/:id/whep", async (c) => {
  const offerSdp = await c.req.text();
  const whep = await getClient(c.env).exchangeWhep(c.req.param("id"), offerSdp);
  const headers: Record<string, string> = { "Content-Type": "application/sdp" };
  if (whep.location) headers.Location = whep.location;
  return new Response(whep.answerSdp, { status: 201, headers });
});

app.post("/api/ikiz/oturumlar/:id/hazir", async (c) => {
  return c.json(await getClient(c.env).sendReady(c.req.param("id")));
});

app.post("/api/ikiz/oturumlar/:id/nabiz", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { konusuyor?: boolean };
  return c.json(await getClient(c.env).sendHeartbeat(c.req.param("id"), { konusuyor: Boolean(body.konusuyor) }));
});

app.post("/api/ikiz/oturumlar/:id/mesajlar", async (c) => {
  const body = (await c.req.json()) as {
    metin?: string;
    gecmis?: Array<{ rol: "kullanici" | "ikiz"; metin: string; imza?: string; onceki?: string }>;
  };
  const metin = body.metin?.trim();
  if (!metin) {
    return c.json({ hata: { kod: "gecersiz_girdi", mesaj: "metin zorunludur" } }, 400);
  }
  const result = await getClient(c.env).sendMessage(c.req.param("id"), { ...body, metin });
  return c.json(result, "yanit" in result ? 200 : 202);
});

app.post("/api/ikiz/oturumlar/:id/kes", async (c) => {
  await getClient(c.env).interruptSession(c.req.param("id"));
  return c.body(null, 204);
});

app.post("/api/ikiz/oturumlar/:id/stt/jeton", async (c) => {
  const client = getClient(c.env);
  const body = (await c.req.json().catch(() => ({}))) as {
    dil?: string;
    yedek_dil?: string;
    sozluk?: string[];
  };
  const tok = await client.createSttToken(c.req.param("id"), body);
  return c.json(
    { ...tok, ws_full_url: buildSttWebSocketUrl(tok, client.baseUrl) },
    200,
    { "Cache-Control": "no-store" }
  );
});

app.get("/api/ikiz/oturumlar/:id/son-sozler", async (c) => {
  return c.json(await getClient(c.env).getRecentUtterances(c.req.param("id")));
});

app.delete("/api/ikiz/oturumlar/:id", async (c) => {
  await getClient(c.env).closeSession(c.req.param("id"));
  return c.body(null, 204);
});

app.get("/", (c) => {
  return c.html(`<!doctype html>
<html lang="tr">
<head><meta charset="utf-8"><title>Dijitalİkiz Cloudflare Edge Demo</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;max-width:600px;margin:auto">
  <h1>Dijitalİkiz Cloudflare Worker BFF</h1>
  <p>Edge BFF hazır. <code>/api/ikiz/ikizler</code> ve <code>/api/ikiz/oturumlar</code> uçları canlı/sandbox modunda çalışır.</p>
  <button id="btn">İkizleri Listele</button>
  <pre id="out" style="background:#020617;padding:12px;border-radius:8px;overflow:auto"></pre>
  <script>
    document.getElementById('btn').onclick = async () => {
      const r = await fetch('/api/ikiz/ikizler');
      document.getElementById('out').textContent = JSON.stringify(await r.json(), null, 2);
    };
  </script>
</body>
</html>`);
});

export default app;
