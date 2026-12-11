import React, { useEffect, useRef, useState } from "react";
import {
  LiveSttCapture,
  isSandboxSttToken,
  resolveSttWebSocketUrl,
  type SttMode,
} from "./liveStt.js";
import { useDijitalIkizSession, type CreditExhaustedReason } from "./useDijitalIkizSession.js";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface DijitalIkizPlayerProps {
  /** Base URL of your server BFF proxy (e.g. "/api/ikiz"). */
  proxyBaseUrl: string;
  /** Twin or ready assistant ID. */
  twinId: string;
  /** Display title above the player. */
  title?: string;
  /** Conversation mode: "video" | "ses" | "metin". Default "video". */
  mediaMode?: "video" | "ses" | "metin";
  /** Optional poster image URL while idle. */
  posterUrl?: string;
  /** Show live credit & countdown badges. Default true. */
  showMetrics?: boolean;
  /** Speech recognition BCP-47 locale for browser Web Speech fallback (default "tr-TR"). */
  speechLang?: string;
  /**
   * Speech-to-text mode:
   * - `"auto"` (default): uses server-streamed `/v1` live STT (via BFF `/stt/jeton`)
   *   and falls back seamlessly to browser Web Speech API if unavailable or in sandbox mode.
   * - `"live"`: server-streamed `/v1` live STT only.
   * - `"browser"`: browser Web Speech API only.
   */
  sttMode?: SttMode;
  /** Language sent to `/v1/oturumlar/{id}/stt/jeton` (default `"auto"` for multilingual detection). */
  sttLang?: string;
  /** Optional custom domain vocabulary / proper nouns (up to 200 items) for server-streamed live STT. */
  sttVocabulary?: string[];
  /** Dijitalİkiz API origin used to resolve relative `ws_url` paths (default `"https://dijitalikiz.app"`). */
  apiBaseUrl?: string;
  /** Custom className for the outer container. */
  className?: string;
  /** Optional callback when a session ends. */
  onSessionEnd?: () => void;
  /** Optional callback when credits are exhausted on open or mid-session. */
  onCreditExhausted?: (reason: CreditExhaustedReason) => void;
}

const PHASE_LABELS: Record<string, string> = {
  idle: "Hazır",
  opening: "Oturum açılıyor…",
  preparing: "İkiz hazırlanıyor…",
  connecting: "WebRTC bağlanıyor…",
  live: "Canlı",
  closed: "Kapatıldı",
  error: "Hata",
};

export const DijitalIkizPlayer: React.FC<DijitalIkizPlayerProps> = ({
  proxyBaseUrl,
  twinId,
  title = "Dijital İkiz",
  mediaMode = "video",
  posterUrl,
  showMetrics = true,
  speechLang = "tr-TR",
  sttMode = "auto",
  sttLang = "auto",
  sttVocabulary,
  apiBaseUrl = "https://dijitalikiz.app",
  className,
  onSessionEnd,
  onCreditExhausted,
}) => {
  const session = useDijitalIkizSession({
    proxyBaseUrl,
    twinId,
    mediaMode,
    onCreditExhausted,
  });
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [partialTranscript, setPartialTranscript] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveSttRef = useRef<LiveSttCapture | null>(null);

  useEffect(() => {
    return () => {
      liveSttRef.current?.abort();
      liveSttRef.current = null;
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  const startBrowserSpeechFallback = () => {
    const w = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : null;
    const SpeechRec = (w?.SpeechRecognition || w?.webkitSpeechRecognition) as
      | (new () => BrowserSpeechRecognition)
      | undefined;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = speechLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        void session.sendMessage(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
      session.setSpeaking(false);
    };
    rec.onend = () => {
      setListening(false);
      session.setSpeaking(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    session.setSpeaking(true);
    rec.start();
  };

  const toggleVoiceInput = async () => {
    if (listening) {
      if (liveSttRef.current) {
        const activeCapture = liveSttRef.current;
        liveSttRef.current = null;
        setListening(false);
        session.setSpeaking(false);
        const transcript = await activeCapture.commitAndStop();
        setPartialTranscript("");
        if (transcript) {
          void session.sendMessage(transcript);
        }
        return;
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        setListening(false);
        session.setSpeaking(false);
      }
      return;
    }

    if (sttMode !== "browser") {
      const token = await session.requestSttToken({
        dil: sttLang,
        sozluk: sttVocabulary,
      });
      if (token && !isSandboxSttToken(token)) {
        const wsUrl = resolveSttWebSocketUrl(token, apiBaseUrl);
        if (wsUrl) {
          const capture = new LiveSttCapture({
            wsUrl,
            onPartial: (text) => setPartialTranscript(text),
          });
          try {
            liveSttRef.current = capture;
            setPartialTranscript("");
            setListening(true);
            session.setSpeaking(true);
            await capture.start();
            return;
          } catch {
            capture.abort();
            liveSttRef.current = null;
            setListening(false);
            session.setSpeaking(false);
            setPartialTranscript("");
            if (sttMode === "live") return;
          }
        }
      } else if (sttMode === "live") {
        return;
      }
    }

    startBrowserSpeechFallback();
  };

  const isBusy =
    session.phase === "opening" ||
    session.phase === "preparing" ||
    session.phase === "connecting";
  const isLive = session.phase === "live";

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !isLive || sending) return;
    setSending(true);
    try {
      await session.sendMessage(input);
      setInput("");
    } finally {
      setSending(false);
    }
  };

  const handleStop = async () => {
    liveSttRef.current?.abort();
    liveSttRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
    setPartialTranscript("");
    session.setSpeaking(false);
    await session.stop();
    onSessionEnd?.();
  };

  return (
    <div
      className={className}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        background: "#0f172a",
        color: "#f8fafc",
        borderRadius: 16,
        padding: 16,
        border: "1px solid rgba(148,163,184,0.2)",
        maxWidth: 520,
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: 16 }}>{title}</div>
          <div style={{ fontSize: 12, color: "#94a3b8" }}>{twinId}</div>
        </div>
        <span
          style={{
            fontSize: 12,
            padding: "4px 10px",
            borderRadius: 999,
            background: isLive ? "#065f46" : session.phase === "error" ? "#7f1d1d" : "#1e293b",
            color: "#f8fafc",
          }}
        >
          {PHASE_LABELS[session.phase] ?? session.phase}
        </span>
      </div>

      {mediaMode === "metin" ? (
        <div
          style={{
            minHeight: 140,
            maxHeight: 260,
            overflowY: "auto",
            background: "#020617",
            borderRadius: 12,
            padding: 14,
            fontSize: 14,
            lineHeight: 1.5,
            color: session.subtitle ? "#f8fafc" : "#64748b",
          }}
        >
          {session.subtitle || "Metin oturumu hazır. Görüşmeyi başlatıp soru yazabilirsiniz."}
        </div>
      ) : (
        <div
          style={{
            position: "relative",
            width: "100%",
            aspectRatio: "9 / 12",
            maxHeight: 460,
            background: "#020617",
            borderRadius: 12,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <video
            ref={session.videoRef}
            autoPlay
            playsInline
            poster={posterUrl}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
          {session.subtitle && (
            <div
              style={{
                position: "absolute",
                bottom: 12,
                left: 12,
                right: 12,
                background: "rgba(2,6,23,0.78)",
                padding: "8px 12px",
                borderRadius: 8,
                fontSize: 13,
                lineHeight: 1.4,
              }}
            >
              {session.subtitle}
            </div>
          )}
        </div>
      )}

      {showMetrics && isLive && (
        <div style={{ display: "flex", gap: 12, fontSize: 12, color: "#cbd5e1", flexWrap: "wrap" }}>
          {session.metrics.remainingSec != null && (
            <span>Kalan süre: {session.metrics.remainingSec} sn</span>
          )}
          {session.metrics.remainingCredits != null && (
            <span style={{ color: session.metrics.creditWarning ? "#fbbf24" : "#34d399" }}>
              Kalan kredi: {session.metrics.remainingCredits}
              {session.metrics.creditRemainingSec != null ? ` (~${session.metrics.creditRemainingSec} sn)` : ""}
            </span>
          )}
        </div>
      )}

      {showMetrics && isLive && session.metrics.creditWarning && (
        <div
          role="status"
          style={{
            background: "rgba(180,83,9,0.28)",
            border: "1px solid #f59e0b",
            color: "#fde68a",
            padding: "8px 12px",
            borderRadius: 8,
            fontSize: 13,
          }}
        >
          Düşük kredi uyarısı: kalan krediniz ({session.metrics.remainingCredits ?? 0}) azalıyor. Panelden kredi yükleyebilirsiniz — yeni kredi bir sonraki nabızda geçerli olur.
        </div>
      )}

      {session.error && (
        <div
          role="alert"
          style={{
            background: "rgba(185,28,28,0.25)",
            border: "1px solid #ef4444",
            color: "#fecaca",
            padding: "8px 12px",
            borderRadius: 8,
            fontSize: 13,
          }}
        >
          {session.error}
        </div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        {!isLive ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void session.start()}
            style={{
              flex: 1,
              padding: "10px 14px",
              borderRadius: 10,
              border: 0,
              background: "#2563eb",
              color: "#fff",
              fontWeight: 600,
              cursor: isBusy ? "wait" : "pointer",
            }}
          >
            {isBusy ? "Bağlanıyor…" : "Görüşmeyi Başlat"}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void session.interrupt()}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid rgba(148,163,184,0.35)",
                background: "#1e293b",
                color: "#f8fafc",
                cursor: "pointer",
              }}
            >
              Sustur (Barge-In)
            </button>
            <button
              type="button"
              onClick={() => void handleStop()}
              style={{
                flex: 1,
                padding: "10px 14px",
                borderRadius: 10,
                border: 0,
                background: "#dc2626",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Bitir
            </button>
          </>
        )}
      </div>

      {isLive && (
        <>
          {listening && partialTranscript && (
            <div
              role="status"
              style={{
                background: "rgba(30,41,59,0.7)",
                border: "1px solid rgba(56,189,248,0.35)",
                color: "#e0f2fe",
                padding: "6px 10px",
                borderRadius: 8,
                fontSize: 13,
              }}
            >
              {partialTranscript}
            </div>
          )}
          <form onSubmit={handleSend} style={{ display: "flex", gap: 8 }}>
            {mediaMode !== "metin" && (
              <button
                type="button"
                onClick={() => void toggleVoiceInput()}
                title="Mikrofonla konuş (Canlı Akış STT / Web Speech API)"
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid rgba(148,163,184,0.35)",
                  background: listening ? "#dc2626" : "#1e293b",
                  color: "#f8fafc",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                {listening ? "Gönder" : "Konuş"}
              </button>
            )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="İkize bir soru yazın…"
            style={{
              flex: 1,
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid rgba(148,163,184,0.3)",
              background: "#020617",
              color: "#f8fafc",
              fontSize: 14,
            }}
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: 0,
              background: "#0ea5e9",
              color: "#020617",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Gönder
          </button>
          </form>
        </>
      )}
    </div>
  );
};
