import { useCallback, useEffect, useRef, useState } from "react";
import type { SttTokenPayload } from "./liveStt.js";

export type SessionPhase = "idle" | "opening" | "preparing" | "connecting" | "live" | "closed" | "error";

export type CreditExhaustedReason = "kredi_yok" | "kredi_bitti" | "kredi_tavani";

export interface UseDijitalIkizSessionOptions {
  /** Base URL of YOUR server BFF proxy (e.g. "/api/ikiz"). NEVER pass an API key here. */
  proxyBaseUrl: string;
  /** Workspace twin or ready assistant ID (from GET /v1/ikizler). */
  twinId: string;
  /** Conversation mode: "video" | "ses" | "metin". Defaults to "video". */
  mediaMode?: "video" | "ses" | "metin";
  /** Poll interval while status is "hazirlaniyor" (ms). Default 2000. */
  pollIntervalMs?: number;
  /** Optional callback when subtitles/utterances update. */
  onUtterance?: (text: string) => void;
  /** Optional callback on error. */
  onError?: (message: string) => void;
  /** Optional callback when credits are exhausted on open (402 kredi_yok) or mid-session (410 kredi_bitti / kredi_tavani). */
  onCreditExhausted?: (reason: CreditExhaustedReason) => void;
  /** Optional callback when a heartbeat reports low credits (`kredi_uyari: true`). */
  onCreditWarning?: (metrics: SessionMetrics) => void;
}

export interface SessionMetrics {
  remainingSec: number | null;
  idleRemainingSec: number | null;
  remainingCredits: number | null;
  creditRemainingSec: number | null;
  creditWarning: boolean;
  timeWarning: boolean;
}

export interface UseDijitalIkizSessionReturn {
  phase: SessionPhase;
  sessionId: string | null;
  error: string | null;
  subtitle: string | null;
  metrics: SessionMetrics;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  sendMessage: (text: string) => Promise<{ reply?: string } | null>;
  interrupt: () => Promise<void>;
  setSpeaking: (speaking: boolean) => void;
  /** Request a single-use live streaming STT token from your BFF (`POST {proxyBaseUrl}/oturumlar/{id}/stt/jeton`). */
  requestSttToken: (opts?: {
    dil?: string;
    yedek_dil?: string;
    sozluk?: string[];
  }) => Promise<SttTokenPayload | null>;
}

/**
 * Select the most recent utterance from `/v1/oturumlar/{id}/son-sozler`.
 * Picks the item with the smallest `yas_sn` (seconds ago) so subtitle display
 * works regardless of whether the server returns entries oldest-first or newest-first.
 */
export function pickLatestUtterance(
  sozler?: Array<{ metin?: string; yas_sn?: number }> | null
): string | null {
  if (!Array.isArray(sozler) || sozler.length === 0) return null;
  let bestText: string | null = null;
  let bestAge = Number.POSITIVE_INFINITY;
  let sawAge = false;
  for (const item of sozler) {
    const text = typeof item?.metin === "string" ? item.metin.trim() : "";
    if (!text) continue;
    if (typeof item?.yas_sn === "number" && Number.isFinite(item.yas_sn)) {
      if (!sawAge || item.yas_sn <= bestAge) {
        bestAge = item.yas_sn;
        bestText = text;
        sawAge = true;
      }
    } else if (!sawAge) {
      bestText = text;
    }
  }
  return bestText;
}

async function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 1500): Promise<void> {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    const onChange = () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", onChange);
        resolve();
      }
    };
    pc.addEventListener("icegatheringstatechange", onChange);
  });
}

function parseErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object") {
    const p = payload as { hata?: { kod?: string; mesaj?: string }; error?: string };
    if (p.hata?.mesaj) return `${p.hata.kod ? `[${p.hata.kod}] ` : ""}${p.hata.mesaj}`;
    if (p.error) return p.error;
  }
  return fallback;
}

export function useDijitalIkizSession(
  options: UseDijitalIkizSessionOptions
): UseDijitalIkizSessionReturn {
  const base = options.proxyBaseUrl.replace(/\/+$/, "");
  const mediaMode = options.mediaMode ?? "video";
  const pollIntervalMs = options.pollIntervalMs ?? 2000;

  const [phase, setPhase] = useState<SessionPhase>("idle");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<SessionMetrics>({
    remainingSec: null,
    idleRemainingSec: null,
    remainingCredits: null,
    creditRemainingSec: null,
    creditWarning: false,
    timeWarning: false,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const subtitleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speakingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const historyRef = useRef<Array<{ rol: "kullanici" | "ikiz"; metin: string; imza?: string }>>([]);
  const onUtteranceRef = useRef(options.onUtterance);
  const onErrorRef = useRef(options.onError);
  const onCreditExhaustedRef = useRef(options.onCreditExhausted);
  const onCreditWarningRef = useRef(options.onCreditWarning);
  onUtteranceRef.current = options.onUtterance;
  onErrorRef.current = options.onError;
  onCreditExhaustedRef.current = options.onCreditExhausted;
  onCreditWarningRef.current = options.onCreditWarning;
  const twinId = options.twinId;

  const clearTimersAndPeer = useCallback(() => {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (subtitleTimerRef.current) {
      clearInterval(subtitleTimerRef.current);
      subtitleTimerRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const closeRemoteSession = useCallback(
    async (id: string, useKeepalive = false) => {
      try {
        await fetch(`${base}/oturumlar/${encodeURIComponent(id)}`, {
          method: "DELETE",
          keepalive: useKeepalive,
        });
      } catch {
        // Best-effort cleanup on unmount/pagehide
      }
    },
    [base]
  );

  const stop = useCallback(async () => {
    abortRef.current?.abort();
    clearTimersAndPeer();
    const id = sessionIdRef.current;
    sessionIdRef.current = null;
    setSessionId(null);
    setPhase("closed");
    if (id) {
      await closeRemoteSession(id, false);
    }
  }, [clearTimersAndPeer, closeRemoteSession]);

  // Guaranteed cleanup on tab close / navigation to prevent unintended credit billing
  useEffect(() => {
    const onPageHide = () => {
      const id = sessionIdRef.current;
      if (id) {
        sessionIdRef.current = null;
        void closeRemoteSession(id, true);
      }
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
      const id = sessionIdRef.current;
      clearTimersAndPeer();
      if (id) {
        sessionIdRef.current = null;
        void closeRemoteSession(id, true);
      }
    };
  }, [clearTimersAndPeer, closeRemoteSession]);

  const start = useCallback(async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    clearTimersAndPeer();
    historyRef.current = [];
    setError(null);
    setSubtitle(null);
    setPhase("opening");

    try {
      // 1. Open session via BFF
      const openRes = await fetch(`${base}/oturumlar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dis_id: twinId, mod: mediaMode }),
        signal: ac.signal,
      });
      const openData = (await openRes.json().catch(() => null)) as {
        oturum_id?: string;
        durum?: "hazirlaniyor" | "acik";
        nabiz_sn?: number;
        hazirlik_sn?: number;
        ice_servers?: RTCIceServer[];
        kredi?: { kalan_kredi_milli?: number | null; kredi_kalan_sn?: number | null };
      } | null;

      if (!openRes.ok || !openData?.oturum_id) {
        const errPayload = openData as { hata?: { kod?: string } } | null;
        if (openRes.status === 402 || errPayload?.hata?.kod === "kredi_yok") {
          onCreditExhaustedRef.current?.("kredi_yok");
        }
        throw new Error(parseErrorMessage(openData, `Oturum açılamadı (HTTP ${openRes.status})`));
      }

      const id = openData.oturum_id;
      sessionIdRef.current = id;
      setSessionId(id);

      if (openData.kredi?.kalan_kredi_milli != null || openData.kredi?.kredi_kalan_sn != null) {
        setMetrics((m) => ({
          ...m,
          remainingCredits:
            openData.kredi?.kalan_kredi_milli != null
              ? Number((openData.kredi.kalan_kredi_milli / 1000).toFixed(2))
              : m.remainingCredits,
          creditRemainingSec: openData.kredi?.kredi_kalan_sn ?? m.creditRemainingSec,
        }));
      }

      // 2. Poll until durum === "acik"
      if (openData.durum !== "acik") {
        setPhase("preparing");
        const maxMs = (openData.hazirlik_sn ?? 60) * 1000;
        const deadline = Date.now() + maxMs;

        while (Date.now() < deadline) {
          if (ac.signal.aborted) return;
          await new Promise((r) => setTimeout(r, pollIntervalMs));
          const pollRes = await fetch(`${base}/oturumlar/${encodeURIComponent(id)}`, {
            signal: ac.signal,
          });
          const pollData = (await pollRes.json().catch(() => null)) as {
            durum?: "hazirlaniyor" | "acik" | "kapali";
            kapanis_nedeni?: string | null;
          } | null;
          if (!pollRes.ok) {
            throw new Error(parseErrorMessage(pollData, `Oturum durumu alınamadı (HTTP ${pollRes.status})`));
          }
          if (pollData?.durum === "acik") break;
          if (pollData?.durum === "kapali") {
            throw new Error(`Oturum hazırlık sırasında kapandı (${pollData.kapanis_nedeni ?? "bilinmiyor"})`);
          }
        }
      }

      // 3. WebRTC WHEP handshake for video / ses modes
      if (mediaMode !== "metin" && typeof RTCPeerConnection !== "undefined") {
        setPhase("connecting");
        const pc = new RTCPeerConnection({
          iceServers: openData.ice_servers ?? [],
        });
        pcRef.current = pc;

        const remoteStream = new MediaStream();
        pc.ontrack = (ev) => {
          remoteStream.addTrack(ev.track);
          if (videoRef.current) {
            videoRef.current.srcObject = remoteStream;
            void videoRef.current.play().catch(() => undefined);
          }
        };

        pc.addTransceiver("audio", { direction: "recvonly" });
        if (mediaMode === "video") {
          pc.addTransceiver("video", { direction: "recvonly" });
        }

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc, 1500);

        const whepRes = await fetch(`${base}/oturumlar/${encodeURIComponent(id)}/whep`, {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: pc.localDescription?.sdp ?? offer.sdp ?? "",
          signal: ac.signal,
        });
        const answerSdp = await whepRes.text();
        if (whepRes.ok && answerSdp.includes("v=0")) {
          // Only apply real WebRTC SDP answers (sandbox returns a stub SDP without m= lines)
          if (answerSdp.includes("\nm=") || answerSdp.includes("\r\nm=")) {
            await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
          }
        }

        // 4. Trigger greeting once connected
        await fetch(`${base}/oturumlar/${encodeURIComponent(id)}/hazir`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          signal: ac.signal,
        }).catch(() => undefined);
      }

      setPhase("live");

      // 5. Heartbeat every nabiz_sn (default 15s)
      const beatMs = Math.max(5000, (openData.nabiz_sn ?? 15) * 1000);
      heartbeatTimerRef.current = setInterval(async () => {
        const activeId = sessionIdRef.current;
        if (!activeId) return;
        try {
          const beatRes = await fetch(`${base}/oturumlar/${encodeURIComponent(activeId)}/nabiz`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ konusuyor: speakingRef.current }),
          });
          if (beatRes.status === 404 || beatRes.status === 410) {
            const closedBody = (await beatRes.json().catch(() => null)) as {
              hata?: { kod?: string; mesaj?: string; ayrinti?: { neden?: string } };
            } | null;
            const reason = closedBody?.hata?.ayrinti?.neden;
            if (reason === "kredi_bitti" || reason === "kredi_tavani") {
              const creditMsg =
                reason === "kredi_bitti"
                  ? "Session ended because credits were exhausted (kredi_bitti)."
                  : "Session ended because the twin's monthly credit cap was reached (kredi_tavani).";
              setError(creditMsg);
              onErrorRef.current?.(creditMsg);
              onCreditExhaustedRef.current?.(reason);
            } else if (beatRes.status === 410) {
              const closedMsg = parseErrorMessage(
                closedBody,
                `Session closed (${reason ?? "oturum_kapandi"}).`
              );
              setError(closedMsg);
              onErrorRef.current?.(closedMsg);
            }
            void stop();
            return;
          }
          if (beatRes.ok) {
            const beat = (await beatRes.json()) as {
              kalan_sn?: number | null;
              bosta_kalan_sn?: number | null;
              kalan_kredi_milli?: number | null;
              kredi_kalan_sn?: number | null;
              kredi_uyari?: boolean;
              uyari?: boolean;
            };
            const nextMetrics: SessionMetrics = {
              remainingSec: beat.kalan_sn ?? null,
              idleRemainingSec: beat.bosta_kalan_sn ?? null,
              remainingCredits:
                beat.kalan_kredi_milli != null
                  ? Number((beat.kalan_kredi_milli / 1000).toFixed(2))
                  : null,
              creditRemainingSec: beat.kredi_kalan_sn ?? null,
              creditWarning: Boolean(beat.kredi_uyari),
              timeWarning: Boolean(beat.uyari),
            };
            setMetrics(nextMetrics);
            if (nextMetrics.creditWarning) {
              onCreditWarningRef.current?.(nextMetrics);
            }
          }
        } catch {
          // Transient network blip; next beat will retry
        }
      }, beatMs);

      // 6. Optional subtitle polling (/son-sozler)
      if (mediaMode !== "metin") {
        subtitleTimerRef.current = setInterval(async () => {
          const activeId = sessionIdRef.current;
          if (!activeId) return;
          try {
            const r = await fetch(`${base}/oturumlar/${encodeURIComponent(activeId)}/son-sozler`);
            if (!r.ok) return;
            const d = (await r.json()) as { sozler?: Array<{ metin?: string; yas_sn?: number }> };
            const latest = pickLatestUtterance(d.sozler);
            if (latest) {
              setSubtitle(latest);
              onUtteranceRef.current?.(latest);
            }
          } catch {
            // ignore
          }
        }, 2500);
      }
    } catch (err) {
      if (ac.signal.aborted) return;
      const msg = err instanceof Error ? err.message : "Beklenmeyen bağlantı hatası";
      setError(msg);
      setPhase("error");
      onErrorRef.current?.(msg);
      const id = sessionIdRef.current;
      if (id) {
        sessionIdRef.current = null;
        setSessionId(null);
        void closeRemoteSession(id, false);
      }
    }
  }, [base, clearTimersAndPeer, closeRemoteSession, mediaMode, pollIntervalMs, stop, twinId]);

  const sendMessage = useCallback(
    async (text: string): Promise<{ reply?: string } | null> => {
      const id = sessionIdRef.current;
      const trimmed = text.trim();
      if (!id || !trimmed) return null;
      const payload: Record<string, unknown> = { metin: trimmed };
      if (mediaMode === "metin" && historyRef.current.length > 0) {
        payload.gecmis = historyRef.current.slice(-12);
      }
      const res = await fetch(`${base}/oturumlar/${encodeURIComponent(id)}/mesajlar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as { yanit?: string; imza?: string } | null;
      if (!res.ok) {
        const msg = parseErrorMessage(data, `Mesaj gönderilemedi (HTTP ${res.status})`);
        setError(msg);
        return null;
      }
      if (data?.yanit) {
        setSubtitle(data.yanit);
        if (mediaMode === "metin") {
          historyRef.current.push({ rol: "kullanici", metin: trimmed });
          historyRef.current.push({
            rol: "ikiz",
            metin: data.yanit,
            ...(data.imza ? { imza: data.imza } : {}),
          });
          if (historyRef.current.length > 12) {
            historyRef.current = historyRef.current.slice(-12);
          }
        }
      }
      return { reply: data?.yanit };
    },
    [base, mediaMode]
  );

  const interrupt = useCallback(async () => {
    const id = sessionIdRef.current;
    if (!id) return;
    await fetch(`${base}/oturumlar/${encodeURIComponent(id)}/kes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => undefined);
  }, [base]);

  const setSpeaking = useCallback((speaking: boolean) => {
    speakingRef.current = speaking;
  }, []);

  const requestSttToken = useCallback(
    async (opts?: {
      dil?: string;
      yedek_dil?: string;
      sozluk?: string[];
    }): Promise<SttTokenPayload | null> => {
      const id = sessionIdRef.current;
      if (!id) return null;
      const payload: Record<string, unknown> = {};
      if (opts?.dil) payload.dil = opts.dil;
      if (opts?.yedek_dil) payload.yedek_dil = opts.yedek_dil;
      if (opts?.sozluk && opts.sozluk.length > 0) payload.sozluk = opts.sozluk;
      try {
        const res = await fetch(`${base}/oturumlar/${encodeURIComponent(id)}/stt/jeton`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return null;
        const data = (await res.json().catch(() => null)) as SttTokenPayload | null;
        if (!data || typeof data.ws_url !== "string" || typeof data.jeton !== "string") {
          return null;
        }
        return data;
      } catch {
        return null;
      }
    },
    [base]
  );

  return {
    phase,
    sessionId,
    error,
    subtitle,
    metrics,
    videoRef,
    start,
    stop,
    sendMessage,
    interrupt,
    setSpeaking,
    requestSttToken,
  };
}
