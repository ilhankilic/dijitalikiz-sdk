import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DijitalIkizKiosk,
  DijitalIkizPlayer,
  buildAudioChunkPayload,
  downsampleTo16kPcm16,
  isSandboxSttToken,
  parseSttServerMessage,
  pickLatestUtterance,
  resolveSttWebSocketUrl,
} from "../src/index.js";

describe("@dijitalikiz/react", () => {
  it("renders DijitalIkizPlayer with BFF-only props and no API keys", () => {
    const html = renderToStaticMarkup(
      React.createElement(DijitalIkizPlayer, {
        proxyBaseUrl: "/api/ikiz",
        twinId: "tw-sandbox-defne",
        title: "Defne İngilizce Koçu",
      })
    );
    expect(html).toContain("Defne İngilizce Koçu");
    expect(html).toContain("tw-sandbox-defne");
    expect(html).toContain("Görüşmeyi Başlat");
  });

  it("renders DijitalIkizKiosk welcome pre-check screen with idle reset notice", () => {
    const html = renderToStaticMarkup(
      React.createElement(DijitalIkizKiosk, {
        proxyBaseUrl: "/api/ikiz",
        twinId: "tw-sandbox-can",
        title: "Fuar Standı Kiosk",
        idleResetSeconds: 60,
      })
    );
    expect(html).toContain("Fuar Standı Kiosk");
    expect(html).toContain("Mikrofonu Test Et");
    expect(html).toContain("Kiosk Görüşmesini Başlat");
    expect(html).toContain("60 sn");
  });

  it("pickLatestUtterance selects the freshest utterance regardless of array order", () => {
    // Chronological (oldest first, as returned by /v1/oturumlar/{id}/son-sozler)
    expect(
      pickLatestUtterance([
        { yas_sn: 14.2, metin: "Merhaba, hoş geldiniz." },
        { yas_sn: 5.1, metin: "Size nasıl yardımcı olabilirim?" },
        { yas_sn: 0.4, metin: "Son güncel cümle." },
      ])
    ).toBe("Son güncel cümle.");

    // Reverse chronological (newest first)
    expect(
      pickLatestUtterance([
        { yas_sn: 0.8, metin: "En yeni." },
        { yas_sn: 9.5, metin: "Daha eski." },
      ])
    ).toBe("En yeni.");

    // Missing yas_sn falls back to last non-empty entry
    expect(pickLatestUtterance([{ metin: "Birinci" }, { metin: "İkinci" }])).toBe("İkinci");
    expect(pickLatestUtterance([])).toBeNull();
  });

  it("supports live streaming STT helpers (WS URL, 16kHz PCM16, events)", () => {
    const html = renderToStaticMarkup(
      React.createElement(DijitalIkizPlayer, {
        proxyBaseUrl: "/api/ikiz",
        twinId: "tw-sandbox-defne",
        sttMode: "auto",
        sttLang: "auto",
        sttVocabulary: ["Dijitalİkiz", "Acme Corp"],
      })
    );
    expect(html).toContain("Görüşmeyi Başlat");

    const tok = {
      saglayici: "google",
      ws_url: "/v1/oturumlar/sess-1/stt/akis",
      sorgu: {
        model_id: "dijitalikiz-stt-live",
        language_code: "auto",
        audio_format: "pcm_16000",
        commit_strategy: "manual",
      },
      jeton: "gstt_live_xyz",
    };
    expect(isSandboxSttToken(tok)).toBe(false);
    expect(isSandboxSttToken({ ...tok, jeton: "gstt_sandbox_0001" })).toBe(true);
    expect(resolveSttWebSocketUrl(tok, "https://dijitalikiz.app")).toBe(
      "wss://dijitalikiz.app/v1/oturumlar/sess-1/stt/akis?model_id=dijitalikiz-stt-live&language_code=auto&audio_format=pcm_16000&commit_strategy=manual&token=gstt_live_xyz"
    );
    expect(
      resolveSttWebSocketUrl({ ...tok, ws_full_url: "wss://custom.example/stt?token=1" })
    ).toBe("wss://custom.example/stt?token=1");

    // 48 kHz -> 16 kHz downsampling (3:1 ratio) + JSON wire payload
    const pcm48 = new Float32Array(480).fill(0.5);
    const pcm16 = downsampleTo16kPcm16(pcm48, 48000);
    expect(pcm16.length).toBe(160);
    expect(pcm16[0]).toBeGreaterThan(16000);
    const chunk = JSON.parse(buildAudioChunkPayload(pcm16, true)) as {
      message_type: string;
      audio_base_64: string;
      commit: boolean;
      sample_rate: number;
    };
    expect(chunk.message_type).toBe("input_audio_chunk");
    expect(chunk.commit).toBe(true);
    expect(chunk.sample_rate).toBe(16000);
    expect(chunk.audio_base_64.length).toBeGreaterThan(100);

    expect(parseSttServerMessage('{"message_type":"session_started"}')).toEqual({
      type: "session_started",
    });
    expect(
      parseSttServerMessage('{"message_type":"partial_transcript","text":"merhaba"}')
    ).toEqual({ type: "partial_transcript", text: "merhaba" });
    expect(
      parseSttServerMessage('{"message_type":"committed_transcript","text":"Merhaba dünya."}')
    ).toEqual({ type: "committed_transcript", text: "Merhaba dünya." });
    expect(parseSttServerMessage('{"message_type":"auth_error"}')).toEqual({
      type: "error",
      code: "auth_error",
    });
  });
});
