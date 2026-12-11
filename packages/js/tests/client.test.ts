import { describe, expect, it, vi } from "vitest";
import {
  DijitalIkizClient,
  DijitalIkizError,
  READY_ASSISTANTS,
  SessionHeartbeat,
  buildSttWebSocketUrl,
  milliToCredits,
} from "../src/index.js";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("@dijitalikiz/sdk", () => {
  it("requires apiKey when not in sandbox mode", () => {
    expect(() => new DijitalIkizClient({})).toThrow(/requires `apiKey`/i);
  });

  it("sends X-API-Key or Bearer headers accurately", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        ad: "ikiz-api",
        surum: "0.70.14",
        kiraci: "acme",
        kid: "dk_live_demo",
        yonetici: false,
        ortam: "live",
        kapsamlar: ["ikiz:oku"],
      })
    );

    const client = new DijitalIkizClient({
      apiKey: "dk_live_demo.secret",
      baseUrl: "https://dijitalikiz.app/",
      fetch: fetchMock,
    });

    const version = await client.getVersion();
    expect(version.kiraci).toBe("acme");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://dijitalikiz.app/v1/surum",
      expect.objectContaining({
        headers: expect.objectContaining({ "X-API-Key": "dk_live_demo.secret" }),
      })
    );

    const bearerClient = new DijitalIkizClient({
      apiKey: "dk_live_demo.secret",
      authScheme: "bearer",
      fetch: fetchMock,
    });
    await bearerClient.getVersion();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "https://dijitalikiz.app/v1/surum",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer dk_live_demo.secret" }),
      })
    );
  });

  it("parses DijitalIkizError envelope and Retry-After header", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          hata: {
            kod: "canli_mesgul",
            mesaj: "Hat dolu",
            istek_id: "req_123",
            ayrinti: { yeniden_dene_sn: 12 },
          },
        },
        409,
        { "Retry-After": "12" }
      )
    );

    const client = new DijitalIkizClient({ apiKey: "dk_live_demo.secret", fetch: fetchMock });
    await expect(client.openSession("tw-sandbox-defne")).rejects.toMatchObject({
      name: "DijitalIkizError",
      status: 409,
      kod: "canli_mesgul",
      istekId: "req_123",
      retryAfterSec: 12,
    });

    try {
      await client.openSession("tw-sandbox-defne");
    } catch (err) {
      expect(err).toBeInstanceOf(DijitalIkizError);
      expect((err as DijitalIkizError).isRetryable()).toBe(true);
      expect((err as DijitalIkizError).isSessionClosed()).toBe(false);
    }
  });

  it("runs full WebRTC session lifecycle (open -> poll -> whep -> hazir -> nabiz -> mesajlar -> kes -> delete)", async () => {
    const calls: string[] = [];
    let pollCount = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push(`${method} ${url}`);

      if (url.endsWith("/v1/ikizler/tw-sandbox-defne/oturumlar") && method === "POST") {
        return jsonResponse(
          {
            oturum_id: "sess-1",
            durum: "hazirlaniyor",
            mod: "video",
            kanal: "api",
            nabiz_sn: 15,
            hazirlik_sn: 60,
            tavan_dk: 10,
            bosta_sn: 180,
            ice_servers: [],
            kredi: { birim: "api_dk", birim_milli: 20000 },
          },
          202
        );
      }
      if (url.endsWith("/v1/oturumlar/sess-1") && method === "GET") {
        pollCount += 1;
        return jsonResponse({
          oturum_id: "sess-1",
          kanal: "api",
          mod: "video",
          durum: pollCount >= 2 ? "acik" : "hazirlaniyor",
        });
      }
      if (url.endsWith("/v1/oturumlar/sess-1/whep") && method === "POST") {
        return new Response("v=0\r\ns=answer\r\n", {
          status: 201,
          headers: { "Content-Type": "application/sdp", Location: "/v1/oturumlar/sess-1/whep" },
        });
      }
      if (url.endsWith("/v1/oturumlar/sess-1/hazir")) {
        return jsonResponse({ karsilama: true });
      }
      if (url.endsWith("/v1/oturumlar/sess-1/nabiz")) {
        return jsonResponse({
          durum: "acik",
          kalan_sn: 580,
          bosta_kalan_sn: 170,
          uyari: false,
          kalan_kredi_milli: 2980000,
          kredi_kalan_sn: 8940,
          kredi_uyari: false,
        });
      }
      if (url.endsWith("/v1/oturumlar/sess-1/mesajlar")) {
        return jsonResponse({ gonderildi: true }, 202);
      }
      if (url.endsWith("/v1/oturumlar/sess-1/kes")) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/v1/oturumlar/sess-1") && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return new Response("not found", { status: 404 });
    });

    const client = new DijitalIkizClient({ apiKey: "dk_live_demo.secret", fetch: fetchMock });

    const opened = await client.openSession("tw-sandbox-defne", { mod: "video" });
    expect(opened.oturum_id).toBe("sess-1");

    const openState = await client.waitUntilSessionOpen("sess-1", { pollIntervalMs: 5 });
    expect(openState.durum).toBe("acik");
    expect(pollCount).toBe(2);

    const whep = await client.exchangeWhep("sess-1", "v=0\r\ns=offer\r\n");
    expect(whep.answerSdp).toContain("s=answer");
    expect(whep.location).toBe("/v1/oturumlar/sess-1/whep");

    const ready = await client.sendReady("sess-1");
    expect(ready.karsilama).toBe(true);

    const beat = await client.sendHeartbeat("sess-1", { konusuyor: true });
    expect(beat.kalan_sn).toBe(580);

    const msg = await client.sendMessage("sess-1", { metin: "Merhaba!" });
    expect(msg).toEqual({ gonderildi: true });

    await client.interruptSession("sess-1");
    await client.closeSession("sess-1");

    expect(calls.length).toBe(9);
  });

  it("synthesizes speech and parses watermark/duration headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "X-Ikiz-Filigran": "1",
          "X-Ikiz-Yapay-Zeka": "1",
          "X-Ikiz-Sure-Ms": "2450",
          "X-Ikiz-Ses-Saglayici": "yerel",
        },
      })
    );

    const client = new DijitalIkizClient({ apiKey: "dk_live_demo.secret", fetch: fetchMock });
    const tts = await client.synthesizeSpeech("tw-demo", { metin: "Merhaba.", bicim: "mp3" });
    expect(tts.audio.byteLength).toBe(4);
    expect(tts.filigran).toBe(true);
    expect(tts.yapayZeka).toBe(true);
    expect(tts.sureMs).toBe(2450);
    expect(tts.sesSaglayici).toBe("yerel");
  });

  it("stops SessionHeartbeat automatically on 410 oturum_kapandi", async () => {
    const onClosed = vi.fn();
    const loop = new SessionHeartbeat({
      intervalSec: 15,
      sendBeat: async () => {
        throw new DijitalIkizError({ status: 410, kod: "oturum_kapandi", mesaj: "Kapandı" });
      },
      onClosed,
    });
    loop.start();
    expect(loop.isRunning()).toBe(true);
    await loop.tick();
    expect(loop.isRunning()).toBe(false);
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("works end-to-end in zero-credit sandbox mode", async () => {
    const client = new DijitalIkizClient({ sandbox: true });
    const twins = await client.listTwins();
    expect(twins.ikizler.length).toBe(READY_ASSISTANTS.length);

    const added = await client.addKnowledge("tw-sandbox-defne", {
      baslik: "Fiyatlar",
      icerik: "Pro plan aylık 3.000 kredi içerir.",
    });
    expect(added.id).toBeGreaterThan(0);

    const search = await client.searchKnowledge("tw-sandbox-defne", { sorgu: "kredi" });
    expect(search.sonuc_sayisi).toBeGreaterThan(0);

    const session = await client.openSession("tw-sandbox-defne", { mod: "metin" });
    const reply = await client.sendMessage(session.oturum_id, { metin: "Merhaba" });
    expect("yanit" in reply && reply.yanit).toContain("Merhaba");

    const usage = await client.getUsage();
    expect(usage.oturum_sayisi).toBe(1);
    expect(milliToCredits(4500)).toBe(4.5);

    const sttTok = await client.createSttToken(session.oturum_id, {
      dil: "auto",
      sozluk: ["Dijitalİkiz", "Acme Corp"],
    });
    expect(sttTok.saglayici).toBe("google");
    expect(sttTok.sorgu.model_id).toBe("dijitalikiz-stt-live");
    expect(sttTok.sorgu.language_code).toBe("auto");
    expect(sttTok.jeton).toMatch(/^gstt_sandbox_/);
  });

  it("creates live streaming STT token and builds relative & absolute WebSocket URLs", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        dil: "auto",
        sozluk: ["Dijitalİkiz", "Acme Corp"],
      });
      return jsonResponse({
        saglayici: "google",
        ws_url: "/v1/oturumlar/sess-9/stt/akis",
        sorgu: {
          model_id: "dijitalikiz-stt-live",
          language_code: "auto",
          audio_format: "pcm_16000",
          commit_strategy: "manual",
        },
        jeton: "gstt_live_abc123",
        gecerlilik_sn: 120,
        kalan_jeton: 23,
      });
    });

    const client = new DijitalIkizClient({ apiKey: "dk_live_demo.secret", fetch: fetchMock });
    const tok = await client.createSttToken("sess-9", {
      dil: "auto",
      sozluk: ["Dijitalİkiz", "Acme Corp"],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://dijitalikiz.app/v1/oturumlar/sess-9/stt/jeton",
      expect.anything()
    );

    const wssUrl = buildSttWebSocketUrl(tok, "https://dijitalikiz.app");
    expect(wssUrl).toBe(
      "wss://dijitalikiz.app/v1/oturumlar/sess-9/stt/akis?model_id=dijitalikiz-stt-live&language_code=auto&audio_format=pcm_16000&commit_strategy=manual&token=gstt_live_abc123"
    );

    const localWs = buildSttWebSocketUrl(tok, "http://localhost:8930/");
    expect(localWs.startsWith("ws://localhost:8930/v1/oturumlar/sess-9/stt/akis?")).toBe(true);

    const elUrl = buildSttWebSocketUrl({
      saglayici: "external",
      ws_url: "wss://stt.example.com/v1/realtime",
      sorgu: {
        model_id: "realtime_v1",
        audio_format: "pcm_16000",
        commit_strategy: "manual",
      },
      jeton: "ek_tok_1",
      gecerlilik_sn: 900,
      kalan_jeton: 10,
    });
    expect(elUrl).toBe(
      "wss://stt.example.com/v1/realtime?model_id=realtime_v1&audio_format=pcm_16000&commit_strategy=manual&token=ek_tok_1"
    );
  });
});
