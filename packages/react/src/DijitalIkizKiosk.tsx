import React, { useEffect, useRef, useState } from "react";
import { DijitalIkizPlayer } from "./DijitalIkizPlayer.js";
import type { SttMode } from "./liveStt.js";

export interface DijitalIkizKioskProps {
  /** Base URL of your server BFF proxy (e.g. "/api/ikiz"). */
  proxyBaseUrl: string;
  /** Twin or ready assistant ID. */
  twinId: string;
  /** Kiosk headline. */
  title?: string;
  /** Subtitle on the welcome/pre-check screen. */
  subtitle?: string;
  /** Conversation mode: "video" | "ses". Default "video". */
  mediaMode?: "video" | "ses";
  /** Automatically return to welcome screen after N seconds of inactivity. Default 90. */
  idleResetSeconds?: number;
  /** Speech-to-text mode (`"auto"` tries server-streamed `/v1` live STT first). */
  sttMode?: SttMode;
  /** Language for live streaming STT (default `"auto"` for multilingual detection). */
  sttLang?: string;
  /** Optional custom domain vocabulary / proper nouns (up to 200 items). */
  sttVocabulary?: string[];
  /** Dijitalİkiz API origin for resolving relative `ws_url` paths (default `"https://dijitalikiz.app"`). */
  apiBaseUrl?: string;
}

export const DijitalIkizKiosk: React.FC<DijitalIkizKioskProps> = ({
  proxyBaseUrl,
  twinId,
  title = "Dijitalİkiz Kiosk",
  subtitle = "Mikrofon ve kamera iznini doğrulayıp konuşmaya başlayın.",
  mediaMode = "video",
  idleResetSeconds = 90,
  sttMode,
  sttLang,
  sttVocabulary,
  apiBaseUrl,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<"welcome" | "active">("welcome");
  const [micStatus, setMicStatus] = useState<"unknown" | "granted" | "denied">("unknown");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const checkDevices = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        stream.getTracks().forEach((t) => t.stop());
      }
      setMicStatus("granted");
    } catch {
      setMicStatus("denied");
    }
  };

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      await containerRef.current?.requestFullscreen?.().catch(() => undefined);
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.().catch(() => undefined);
      setIsFullscreen(false);
    }
  };

  // Idle auto-reset to protect credits in unattended booth setups
  useEffect(() => {
    if (stage !== "active" || idleResetSeconds <= 0) return;
    let timer = setTimeout(() => setStage("welcome"), idleResetSeconds * 1000);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setStage("welcome"), idleResetSeconds * 1000);
    };
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [stage, idleResetSeconds]);

  return (
    <div
      ref={containerRef}
      style={{
        minHeight: "100vh",
        background: "radial-gradient(circle at top, #1e293b 0%, #020617 70%)",
        color: "#f8fafc",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <div
        style={{
          position: "fixed",
          top: 16,
          right: 16,
          display: "flex",
          gap: 8,
        }}
      >
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          style={{
            padding: "8px 14px",
            borderRadius: 999,
            border: "1px solid rgba(148,163,184,0.35)",
            background: "rgba(15,23,42,0.8)",
            color: "#f8fafc",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          {isFullscreen ? "Tam Ekrandan Çık" : "Tam Ekran"}
        </button>
      </div>

      {stage === "welcome" ? (
        <div
          style={{
            maxWidth: 480,
            textAlign: "center",
            background: "rgba(15,23,42,0.85)",
            border: "1px solid rgba(148,163,184,0.25)",
            borderRadius: 20,
            padding: 32,
          }}
        >
          <h1 style={{ margin: "0 0 8px", fontSize: 28 }}>{title}</h1>
          <p style={{ margin: "0 0 24px", color: "#94a3b8", lineHeight: 1.5 }}>{subtitle}</p>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <button
              type="button"
              onClick={() => void checkDevices()}
              style={{
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid rgba(148,163,184,0.35)",
                background: "#1e293b",
                color: "#f8fafc",
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              {micStatus === "granted"
                ? "Mikrofon Hazır"
                : micStatus === "denied"
                  ? "Mikrofon İzni Reddedildi (Tekrar Dene)"
                  : "Mikrofonu Test Et"}
            </button>

            <button
              type="button"
              onClick={() => setStage("active")}
              style={{
                padding: "14px 20px",
                borderRadius: 12,
                border: 0,
                background: "#2563eb",
                color: "#fff",
                fontSize: 16,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Kiosk Görüşmesini Başlat
            </button>
          </div>
          <p style={{ marginTop: 16, fontSize: 12, color: "#64748b" }}>
            {idleResetSeconds} sn etkileşim olmazsa oturum otomatik sıfırlanır.
          </p>
        </div>
      ) : (
        <div style={{ width: "100%", display: "flex", justifyContent: "center" }}>
          <DijitalIkizPlayer
            proxyBaseUrl={proxyBaseUrl}
            twinId={twinId}
            title={title}
            mediaMode={mediaMode}
            sttMode={sttMode}
            sttLang={sttLang}
            sttVocabulary={sttVocabulary}
            apiBaseUrl={apiBaseUrl}
            onSessionEnd={() => setStage("welcome")}
          />
        </div>
      )}
    </div>
  );
};
