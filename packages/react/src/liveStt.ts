export type SttMode = "auto" | "live" | "browser";

export interface SttTokenPayload {
  saglayici: string;
  ws_url: string;
  sorgu?: {
    model_id?: string;
    language_code?: string;
    audio_format?: string;
    commit_strategy?: string;
  };
  jeton: string;
  gecerlilik_sn?: number;
  kalan_jeton?: number;
  uc?: {
    ara_commit_ms?: number;
  };
  /** Optional full wss:// URL pre-resolved by a BFF proxy via `buildSttWebSocketUrl()`. */
  ws_full_url?: string;
}

export type SttServerEvent =
  | { type: "session_started" }
  | { type: "partial_transcript"; text: string }
  | { type: "committed_transcript"; text: string }
  | { type: "error"; code: string }
  | { type: "unknown" };

const DEFAULT_API_BASE = "https://dijitalikiz.app";
const TARGET_SAMPLE_RATE = 16000;
const ALLOWED_QUERY_KEYS = ["model_id", "language_code", "audio_format", "commit_strategy"] as const;

export function isSandboxSttToken(token: SttTokenPayload | null | undefined): boolean {
  return Boolean(token && typeof token.jeton === "string" && token.jeton.startsWith("gstt_sandbox_"));
}

/**
 * Resolve a `/v1/oturumlar/{id}/stt/jeton` payload to a browser-connectable `wss://` (or `ws://`) URL.
 */
export function resolveSttWebSocketUrl(
  token: SttTokenPayload | null | undefined,
  apiBaseUrl: string = DEFAULT_API_BASE
): string | null {
  if (!token || typeof token !== "object") return null;
  if (typeof token.ws_full_url === "string") {
    const full = token.ws_full_url.trim();
    if (full.startsWith("wss://") || full.startsWith("ws://")) return full;
  }
  const wsPath = typeof token.ws_url === "string" ? token.ws_url.trim() : "";
  const jeton = typeof token.jeton === "string" ? token.jeton.trim() : "";
  if (!wsPath || !jeton) return null;

  let baseWs: string;
  if (wsPath.startsWith("wss://") || wsPath.startsWith("ws://")) {
    baseWs = wsPath;
  } else if (wsPath.startsWith("/")) {
    const clean = apiBaseUrl.replace(/\/+$/, "");
    const wsOrigin = clean.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
    baseWs = `${wsOrigin}${wsPath}`;
  } else {
    return null;
  }

  const params = new URLSearchParams();
  for (const key of ALLOWED_QUERY_KEYS) {
    const val = token.sorgu?.[key];
    if (typeof val === "string" && val.trim()) {
      params.set(key, val.trim());
    }
  }
  params.set("token", jeton);
  const sep = baseWs.includes("?") ? "&" : "?";
  return `${baseWs}${sep}${params.toString()}`;
}

/**
 * Downsample mono Float32 [-1, 1] audio from `inputSampleRate` to 16 kHz signed 16-bit little-endian PCM.
 */
export function downsampleTo16kPcm16(samples: Float32Array, inputSampleRate: number): Int16Array {
  if (samples.length === 0) return new Int16Array(0);
  const srcRate = inputSampleRate > 0 ? inputSampleRate : TARGET_SAMPLE_RATE;
  const ratio = srcRate / TARGET_SAMPLE_RATE;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Int16Array(outLength);

  if (Math.abs(ratio - 1) < 1e-4) {
    for (let i = 0; i < outLength; i += 1) {
      const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
      out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    }
    return out;
  }

  for (let i = 0; i < outLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const a = samples[idx] ?? 0;
    const b = samples[Math.min(idx + 1, samples.length - 1)] ?? a;
    const sample = a + (b - a) * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return out;
}

export function pcm16ToBase64(pcm16: Int16Array): string {
  const bytes = new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
  if (typeof btoa === "function") {
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      const slice = bytes.subarray(i, i + step);
      binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
  }
  // Node / SSR fallback
  const buf = (globalThis as { Buffer?: { from: (arr: Uint8Array) => { toString: (enc: string) => string } } }).Buffer;
  if (buf) return buf.from(bytes).toString("base64");
  return "";
}

export function buildAudioChunkPayload(pcm16: Int16Array, commit = false): string {
  return JSON.stringify({
    message_type: "input_audio_chunk",
    audio_base_64: pcm16.length > 0 ? pcm16ToBase64(pcm16) : "",
    commit,
    sample_rate: TARGET_SAMPLE_RATE,
  });
}

export function parseSttServerMessage(raw: unknown): SttServerEvent {
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object") obj = parsed as Record<string, unknown>;
    } catch {
      return { type: "unknown" };
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return { type: "unknown" };

  const mt = typeof obj.message_type === "string" ? obj.message_type : "";
  if (mt === "session_started") return { type: "session_started" };
  if (mt === "partial_transcript") {
    return { type: "partial_transcript", text: typeof obj.text === "string" ? obj.text : "" };
  }
  if (mt === "committed_transcript") {
    return { type: "committed_transcript", text: typeof obj.text === "string" ? obj.text : "" };
  }
  if (mt.includes("error") || mt === "commit_throttled" || mt === "chunk_size_exceeded" || obj.error != null) {
    return { type: "error", code: mt || "error" };
  }
  return { type: "unknown" };
}

export interface LiveSttCaptureOptions {
  wsUrl: string;
  onPartial?: (text: string) => void;
  onError?: (code: string) => void;
}

/**
 * Browser microphone → 16 kHz PCM16 WebSocket streaming capture for `/v1/oturumlar/{id}/stt/akis`
 * (server-streamed multilingual STT).
 */
export class LiveSttCapture {
  private ws: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private silentGain: GainNode | null = null;
  private latestPartial = "";
  private hasSentAudio = false;
  private pendingCommitResolve: ((text: string) => void) | null = null;
  private closed = false;

  constructor(private readonly options: LiveSttCaptureOptions) {}

  async start(): Promise<void> {
    if (typeof WebSocket === "undefined" || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("live_stt_unsupported");
    }

    const ws = new WebSocket(this.options.wsUrl);
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("stt_ws_timeout")), 5000);
      ws.onmessage = (ev) => {
        const parsed = parseSttServerMessage(ev.data);
        if (parsed.type === "session_started") {
          clearTimeout(timer);
          resolve();
          return;
        }
        if (parsed.type === "partial_transcript") {
          this.latestPartial = parsed.text;
          this.options.onPartial?.(parsed.text);
        } else if (parsed.type === "committed_transcript") {
          const resolveFn = this.pendingCommitResolve;
          this.pendingCommitResolve = null;
          resolveFn?.(parsed.text || this.latestPartial);
        } else if (parsed.type === "error") {
          this.options.onError?.(parsed.code);
          if (this.pendingCommitResolve) {
            const resolveFn = this.pendingCommitResolve;
            this.pendingCommitResolve = null;
            resolveFn(this.latestPartial);
          }
        }
      };
      ws.onerror = () => {
        clearTimeout(timer);
        reject(new Error("stt_ws_error"));
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (this.pendingCommitResolve) {
          const resolveFn = this.pendingCommitResolve;
          this.pendingCommitResolve = null;
          resolveFn(this.latestPartial);
        }
        if (!this.audioCtx) reject(new Error("stt_ws_closed"));
      };
    });

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });
    if (this.closed) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.abort();
      throw new Error("audio_context_unsupported");
    }
    const ctx = new AudioCtx();
    this.audioCtx = ctx;
    const source = ctx.createMediaStreamSource(stream);
    this.source = source;
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    this.processor = processor;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    this.silentGain = gain;

    processor.onaudioprocess = (ev) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const channelData = ev.inputBuffer.getChannelData(0);
      const pcm16 = downsampleTo16kPcm16(channelData, ctx.sampleRate);
      if (pcm16.length > 0) {
        this.hasSentAudio = true;
        this.ws.send(buildAudioChunkPayload(pcm16, false));
      }
    };

    source.connect(processor);
    processor.connect(gain);
    gain.connect(ctx.destination);
  }

  private stopAudioCapture(): void {
    try {
      this.processor?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.source?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.silentGain?.disconnect();
    } catch {
      // ignore
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.processor = null;
    this.source = null;
    this.silentGain = null;
  }

  async commitAndStop(): Promise<string> {
    this.stopAudioCapture();
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN || !this.hasSentAudio) {
      this.abort();
      return this.latestPartial.trim();
    }

    const transcript = await new Promise<string>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingCommitResolve = null;
        resolve(this.latestPartial);
      }, 4000);
      this.pendingCommitResolve = (text) => {
        clearTimeout(timer);
        resolve(text);
      };
      try {
        ws.send(buildAudioChunkPayload(new Int16Array(0), true));
      } catch {
        clearTimeout(timer);
        this.pendingCommitResolve = null;
        resolve(this.latestPartial);
      }
    });

    this.abort();
    return transcript.trim();
  }

  abort(): void {
    this.closed = true;
    this.stopAudioCapture();
    if (this.ws) {
      try {
        this.ws.close(1000);
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.pendingCommitResolve = null;
  }
}
