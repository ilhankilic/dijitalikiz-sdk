import express from "express";
import { DijitalIkizClient, DijitalIkizError, buildSttWebSocketUrl } from "@dijitalikiz/sdk";

const app = express();
app.use(express.json({ limit: "64kb" }));
app.use(express.text({ type: "application/sdp", limit: "64kb" }));

// NOTE: In production, add your own authentication / kiosk device-token middleware
// before exposing /api/ikiz/* publicly so third parties cannot spend your credits.
const apiKey = process.env.DIJITALIKIZ_API_KEY?.trim();
const sandbox = process.env.DIJITALIKIZ_SANDBOX === "true" || !apiKey;
const defaultTwinId = process.env.DIJITALIKIZ_TWIN_ID?.trim() || "tw-sandbox-can";

const client = new DijitalIkizClient({
  apiKey,
  baseUrl: process.env.DIJITALIKIZ_BASE_URL?.trim() || undefined,
  sandbox,
});

function sendErr(res, err) {
  if (err instanceof DijitalIkizError) {
    return res.status(err.status).json({
      hata: { kod: err.kod, mesaj: err.mesaj, istek_id: err.istekId, ayrinti: err.ayrinti },
    });
  }
  return res.status(500).json({ hata: { kod: "ic_hata", mesaj: err?.message || "Hata" } });
}

app.get("/api/ikiz/config", (_req, res) => {
  res.json({ twinId: defaultTwinId, sandbox });
});

app.post("/api/ikiz/oturumlar", async (req, res) => {
  try {
    const { dis_id = defaultTwinId, mod = "video" } = req.body || {};
    const opened = await client.openSession(dis_id, { mod });
    res.status(mod === "metin" ? 201 : 202).json(opened);
  } catch (err) {
    sendErr(res, err);
  }
});

app.get("/api/ikiz/oturumlar/:id", async (req, res) => {
  try {
    res.json(await client.getSession(req.params.id));
  } catch (err) {
    sendErr(res, err);
  }
});

app.post("/api/ikiz/oturumlar/:id/whep", async (req, res) => {
  try {
    const whep = await client.exchangeWhep(req.params.id, String(req.body || ""));
    if (whep.location) res.setHeader("Location", whep.location);
    res.status(201).type("application/sdp").send(whep.answerSdp);
  } catch (err) {
    sendErr(res, err);
  }
});

app.post("/api/ikiz/oturumlar/:id/hazir", async (req, res) => {
  try {
    res.json(await client.sendReady(req.params.id));
  } catch (err) {
    sendErr(res, err);
  }
});

app.post("/api/ikiz/oturumlar/:id/nabiz", async (req, res) => {
  try {
    res.json(await client.sendHeartbeat(req.params.id, { konusuyor: Boolean(req.body?.konusuyor) }));
  } catch (err) {
    sendErr(res, err);
  }
});

app.post("/api/ikiz/oturumlar/:id/mesajlar", async (req, res) => {
  try {
    const metin = String(req.body?.metin || "").trim();
    if (!metin) {
      return res.status(400).json({ hata: { kod: "gecersiz_girdi", mesaj: "metin boş olamaz" } });
    }
    const result = await client.sendMessage(req.params.id, {
      metin,
      ...(Array.isArray(req.body?.gecmis) ? { gecmis: req.body.gecmis } : {}),
    });
    res.status("yanit" in result ? 200 : 202).json(result);
  } catch (err) {
    sendErr(res, err);
  }
});

app.post("/api/ikiz/oturumlar/:id/kes", async (req, res) => {
  try {
    await client.interruptSession(req.params.id);
    res.status(204).end();
  } catch (err) {
    sendErr(res, err);
  }
});

app.post("/api/ikiz/oturumlar/:id/stt/jeton", async (req, res) => {
  try {
    const { dil, yedek_dil, sozluk } = req.body || {};
    const tok = await client.createSttToken(req.params.id, {
      ...(typeof dil === "string" ? { dil } : {}),
      ...(typeof yedek_dil === "string" ? { yedek_dil } : {}),
      ...(Array.isArray(sozluk) ? { sozluk } : {}),
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({ ...tok, ws_full_url: buildSttWebSocketUrl(tok, client.baseUrl) });
  } catch (err) {
    sendErr(res, err);
  }
});

app.get("/api/ikiz/oturumlar/:id/son-sozler", async (req, res) => {
  try {
    res.json(await client.getRecentUtterances(req.params.id));
  } catch (err) {
    sendErr(res, err);
  }
});

app.delete("/api/ikiz/oturumlar/:id", async (req, res) => {
  try {
    await client.closeSession(req.params.id);
    res.status(204).end();
  } catch (err) {
    sendErr(res, err);
  }
});

const port = Number(process.env.PORT || 3001);
app.listen(port, () => {
  console.log(`[Dijitalİkiz Kiosk BFF] http://localhost:${port} (sandbox=${sandbox})`);
});
