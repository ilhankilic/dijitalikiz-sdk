import { DEFAULT_BASE_URL } from "./catalog.js";
import { DijitalIkizError } from "./errors.js";
import { SessionHeartbeat, type HeartbeatOptions } from "./heartbeat.js";
import { SandboxEngine } from "./sandbox.js";
import type {
  AcilisV1,
  AraIstek,
  AraSonuc,
  Bilgi,
  BilgiEkle,
  BilgiListesi,
  DinlemeDonguleri,
  HazirYaniti,
  Ikiz,
  IkizAyrinti,
  IkizListesi,
  IkizYaz,
  KarsilamaKlibi,
  KullanimSorgu,
  KullanimV1,
  MesajlarIstek,
  MesajYaniti,
  NabizIstek,
  NabizV1,
  OkumaMetni,
  OturumIstek,
  OturumV1,
  ParcaYazildi,
  ParcaliBaslat,
  ParcaliYukleme,
  PromptIstek,
  PromptSonuc,
  RizaBeyani,
  RizaIstek,
  RizaMetni,
  Saglik,
  SesKaydi,
  SeslendirIstek,
  SeslendirSonuc,
  SonSozler,
  SoyleIstek,
  SozAdayi,
  SttJetonIstek,
  SttJetonYaniti,
  SurumMusteri,
  UretimKabul,
  UretimTalebi,
  UretIstek,
  Varlik,
  VarlikListesi,
  WhepYaniti,
} from "./types.js";

export interface DijitalIkizClientOptions {
  /** Server-side API key (`dk_live_…` or `dk_test_…`). Required unless `sandbox: true`. */
  apiKey?: string;
  /** Base URL for Dijitalİkiz API. Defaults to `https://dijitalikiz.app`. */
  baseUrl?: string;
  /** Use `X-API-Key` (default) or `Authorization: Bearer`. */
  authScheme?: "x-api-key" | "bearer";
  /** Default request timeout in milliseconds (default 30_000; TTS defaults to 180_000). */
  timeoutMs?: number;
  /** Enable zero-credit local sandbox mode for development/UI testing. */
  sandbox?: boolean;
  /** Optional custom fetch implementation (for testing or custom runtimes). */
  fetch?: typeof globalThis.fetch;
}

export interface WaitSessionOptions {
  pollIntervalMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

const ALLOWED_STT_QUERY_KEYS = ["model_id", "language_code", "audio_format", "commit_strategy"] as const;

/**
 * Resolve a `/v1/oturumlar/{id}/stt/jeton` response into the final browser-connectable `wss://` (or `ws://`) URL.
 * Works with both relative Google paths (`/v1/oturumlar/{id}/stt/akis`) and absolute provider `wss://` URLs.
 */
export function buildSttWebSocketUrl(
  token: SttJetonYaniti,
  apiBaseUrl: string = DEFAULT_BASE_URL
): string {
  const wsPath = (token.ws_url ?? "").trim();
  if (!wsPath) {
    throw new Error("Invalid STT token response: missing `ws_url`.");
  }
  const jwt = (token.jeton ?? "").trim();
  if (!jwt) {
    throw new Error("Invalid STT token response: missing `jeton`.");
  }
  let baseWsUrl: string;
  if (wsPath.startsWith("wss://") || wsPath.startsWith("ws://")) {
    baseWsUrl = wsPath;
  } else if (wsPath.startsWith("/")) {
    const cleanBase = apiBaseUrl.replace(/\/+$/, "");
    const wsOrigin = cleanBase
      .replace(/^https:\/\//i, "wss://")
      .replace(/^http:\/\//i, "ws://");
    baseWsUrl = `${wsOrigin}${wsPath}`;
  } else {
    throw new Error(`Unsupported STT ws_url format: ${wsPath}`);
  }

  const params = new URLSearchParams();
  for (const key of ALLOWED_STT_QUERY_KEYS) {
    const val = token.sorgu?.[key];
    if (typeof val === "string" && val.trim()) {
      params.set(key, val.trim());
    }
  }
  params.set("token", jwt);
  const sep = baseWsUrl.includes("?") ? "&" : "?";
  return `${baseWsUrl}${sep}${params.toString()}`;
}

export class DijitalIkizClient {
  public readonly baseUrl: string;
  public readonly sandbox: boolean;
  private readonly apiKey: string;
  private readonly authScheme: "x-api-key" | "bearer";
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof globalThis.fetch;
  private readonly sandboxEngine?: SandboxEngine;

  constructor(options: DijitalIkizClientOptions = {}) {
    this.sandbox = Boolean(options.sandbox);
    this.apiKey = (options.apiKey ?? "").trim();
    if (!this.sandbox && !this.apiKey) {
      throw new Error(
        "DijitalIkizClient requires `apiKey` (or set `sandbox: true` for zero-credit local testing). Keep DIJITALIKIZ_API_KEY server-side only."
      );
    }
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.authScheme = options.authScheme ?? "x-api-key";
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.fetchFn = options.fetch ?? globalThis.fetch;
    if (this.sandbox) {
      this.sandboxEngine = new SandboxEngine();
    }
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    const auth: Record<string, string> = this.apiKey
      ? this.authScheme === "bearer"
        ? { Authorization: `Bearer ${this.apiKey}` }
        : { "X-API-Key": this.apiKey }
      : {};
    return { ...auth, ...(extra ?? {}) };
  }

  private async requestRaw(
    path: string,
    init: RequestInit & { timeoutMs?: number; skipAuth?: boolean } = {}
  ): Promise<Response> {
    const { timeoutMs, skipAuth, headers, signal, ...rest } = init;
    const effectiveTimeout = timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);

    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    try {
      const mergedHeaders = skipAuth
        ? (headers as Record<string, string> | undefined)
        : this.authHeaders(headers as Record<string, string> | undefined);

      const res = await this.fetchFn(`${this.baseUrl}${path}`, {
        ...rest,
        headers: mergedHeaders,
        signal: controller.signal,
      });

      if (!res.ok) {
        throw await DijitalIkizError.fromResponse(res);
      }
      return res;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onExternalAbort);
    }
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit & { timeoutMs?: number; skipAuth?: boolean } = {}
  ): Promise<T> {
    const res = await this.requestRaw(path, init);
    const ct = res.headers?.get?.("content-type") ?? "";
    if (ct && !ct.toLowerCase().includes("json")) {
      throw new DijitalIkizError({
        status: res.status,
        kod: "beklenmeyen_yanit",
        mesaj: `Expected JSON from ${path} but received ${ct}`,
      });
    }
    return (await res.json()) as T;
  }

  // ------------------------------------------------------------------ Health & Version

  /** Direct backend health check (`/health`). Against https://dijitalikiz.app, prefer `getVersion()` (`/v1/surum`). */
  async health(): Promise<Saglik> {
    if (this.sandboxEngine) return this.sandboxEngine.health();
    return this.requestJson<Saglik>("/health", { skipAuth: true });
  }

  async getVersion(): Promise<SurumMusteri> {
    if (this.sandboxEngine) return this.sandboxEngine.version();
    return this.requestJson<SurumMusteri>("/v1/surum");
  }

  /** Fetch the public live pricing, plans, and limits catalog (`GET /api/katalog`). */
  async fetchCatalog(): Promise<Record<string, unknown>> {
    return this.requestJson<Record<string, unknown>>("/api/katalog", { skipAuth: true });
  }

  // ------------------------------------------------------------------ Twins

  async listTwins(params?: { limit?: number; offset?: number }): Promise<IkizListesi> {
    if (this.sandboxEngine) return this.sandboxEngine.listTwins(params?.limit, params?.offset);
    const qs = new URLSearchParams();
    if (params?.limit !== undefined) qs.set("limit", String(params.limit));
    if (params?.offset !== undefined) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.requestJson<IkizListesi>(`/v1/ikizler${suffix}`);
  }

  async getTwin(disId: string): Promise<IkizAyrinti> {
    if (this.sandboxEngine) return this.sandboxEngine.getTwin(disId);
    return this.requestJson<IkizAyrinti>(`/v1/ikizler/${encodeURIComponent(disId)}`);
  }

  async upsertTwin(disId: string, body: IkizYaz): Promise<Ikiz> {
    if (this.sandboxEngine) return this.sandboxEngine.upsertTwin(disId, body);
    return this.requestJson<Ikiz>(`/v1/ikizler/${encodeURIComponent(disId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async deleteTwin(disId: string): Promise<void> {
    if (this.sandboxEngine) {
      this.sandboxEngine.deleteTwin(disId);
      return;
    }
    await this.requestRaw(`/v1/ikizler/${encodeURIComponent(disId)}`, { method: "DELETE" });
  }

  // ------------------------------------------------------------------ Knowledge Base & RAG

  async addKnowledge(disId: string, body: BilgiEkle): Promise<Bilgi> {
    if (this.sandboxEngine) return this.sandboxEngine.addKnowledge(disId, body);
    return this.requestJson<Bilgi>(`/v1/ikizler/${encodeURIComponent(disId)}/bilgiler`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async listKnowledge(disId: string, params?: { limit?: number; offset?: number }): Promise<BilgiListesi> {
    if (this.sandboxEngine) return this.sandboxEngine.listKnowledge(disId, params?.limit, params?.offset);
    const qs = new URLSearchParams();
    if (params?.limit !== undefined) qs.set("limit", String(params.limit));
    if (params?.offset !== undefined) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.requestJson<BilgiListesi>(`/v1/ikizler/${encodeURIComponent(disId)}/bilgiler${suffix}`);
  }

  async deleteKnowledge(disId: string, parcaId: number): Promise<void> {
    if (this.sandboxEngine) {
      this.sandboxEngine.deleteKnowledge(disId, parcaId);
      return;
    }
    await this.requestRaw(`/v1/ikizler/${encodeURIComponent(disId)}/bilgiler/${parcaId}`, {
      method: "DELETE",
    });
  }

  async searchKnowledge(disId: string, body: AraIstek): Promise<AraSonuc> {
    if (this.sandboxEngine) return this.sandboxEngine.searchKnowledge(disId, body);
    return this.requestJson<AraSonuc>(`/v1/ikizler/${encodeURIComponent(disId)}/ara`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async buildPrompt(disId: string, body: PromptIstek = {}): Promise<PromptSonuc> {
    if (this.sandboxEngine) return this.sandboxEngine.buildPrompt(disId, body);
    return this.requestJson<PromptSonuc>(`/v1/ikizler/${encodeURIComponent(disId)}/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  // ------------------------------------------------------------------ Live & Text Sessions

  async openSession(disId: string, body: OturumIstek = { mod: "video" }): Promise<AcilisV1> {
    if (this.sandboxEngine) return this.sandboxEngine.openSession(disId, body);
    return this.requestJson<AcilisV1>(`/v1/ikizler/${encodeURIComponent(disId)}/oturumlar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async getSession(oturumId: string): Promise<OturumV1> {
    if (this.sandboxEngine) return this.sandboxEngine.getSession(oturumId);
    return this.requestJson<OturumV1>(`/v1/oturumlar/${encodeURIComponent(oturumId)}`);
  }

  /**
   * Poll `GET /v1/oturumlar/{oturum_id}` every `pollIntervalMs` (default 2000ms)
   * until `durum === "acik"`. Throws if the session closes or times out.
   */
  async waitUntilSessionOpen(oturumId: string, options: WaitSessionOptions = {}): Promise<OturumV1> {
    const pollIntervalMs = options.pollIntervalMs ?? 2000;
    const timeoutMs = options.timeoutMs ?? 60_000;
    const deadline = Date.now() + timeoutMs;

    while (true) {
      if (options.signal?.aborted) {
        throw new Error("Session polling aborted");
      }
      const status = await this.getSession(oturumId);
      if (status.durum === "acik") return status;
      if (status.durum === "kapali") {
        throw new DijitalIkizError({
          status: 410,
          kod: "oturum_kapandi",
          mesaj: `Session closed during startup (${status.kapanis_nedeni ?? "unknown"})`,
          ayrinti: { neden: status.kapanis_nedeni ?? null },
        });
      }
      if (Date.now() >= deadline) {
        throw new DijitalIkizError({
          status: 504,
          kod: "canli_zaman_asimi",
          mesaj: `Session did not become open within ${timeoutMs}ms`,
        });
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }

  async exchangeWhep(oturumId: string, offerSdp: string): Promise<WhepYaniti> {
    if (this.sandboxEngine) return this.sandboxEngine.exchangeWhep(oturumId, offerSdp);
    const res = await this.requestRaw(`/v1/oturumlar/${encodeURIComponent(oturumId)}/whep`, {
      method: "POST",
      headers: { "Content-Type": "application/sdp" },
      body: offerSdp,
    });
    const answerSdp = await res.text();
    return { answerSdp, location: res.headers.get("location") };
  }

  async closeWhep(oturumId: string): Promise<void> {
    if (this.sandboxEngine) return;
    await this.requestRaw(`/v1/oturumlar/${encodeURIComponent(oturumId)}/whep`, {
      method: "DELETE",
    });
  }

  async sendReady(oturumId: string): Promise<HazirYaniti> {
    if (this.sandboxEngine) return this.sandboxEngine.sendReady();
    return this.requestJson<HazirYaniti>(`/v1/oturumlar/${encodeURIComponent(oturumId)}/hazir`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  }

  async sendHeartbeat(oturumId: string, body: NabizIstek = { konusuyor: false }): Promise<NabizV1> {
    if (this.sandboxEngine) return this.sandboxEngine.sendHeartbeat();
    return this.requestJson<NabizV1>(`/v1/oturumlar/${encodeURIComponent(oturumId)}/nabiz`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  /** Create and start an automatic heartbeat loop for an open session. */
  startHeartbeat(
    oturumId: string,
    options: Omit<HeartbeatOptions, "sendBeat"> = {}
  ): SessionHeartbeat {
    const loop = new SessionHeartbeat({
      ...options,
      sendBeat: (konusuyor) => this.sendHeartbeat(oturumId, { konusuyor }),
    });
    loop.start();
    return loop;
  }

  async sendMessage(oturumId: string, body: MesajlarIstek): Promise<MesajYaniti> {
    if (this.sandboxEngine) return this.sandboxEngine.sendMessage(oturumId, body);
    return this.requestJson<MesajYaniti>(`/v1/oturumlar/${encodeURIComponent(oturumId)}/mesajlar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async interruptSession(oturumId: string): Promise<void> {
    if (this.sandboxEngine) return;
    await this.requestRaw(`/v1/oturumlar/${encodeURIComponent(oturumId)}/kes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  }

  async speakVerbatim(oturumId: string, body: SoyleIstek): Promise<{ gonderildi: true }> {
    if (this.sandboxEngine) return this.sandboxEngine.speakVerbatim(oturumId, body);
    return this.requestJson<{ gonderildi: true }>(
      `/v1/oturumlar/${encodeURIComponent(oturumId)}/soyle`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
  }

  async checkTurnHint(oturumId: string, metin: string): Promise<SozAdayi> {
    if (this.sandboxEngine) return this.sandboxEngine.checkTurnHint();
    return this.requestJson<SozAdayi>(
      `/v1/oturumlar/${encodeURIComponent(oturumId)}/soz-adayi`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metin }),
      }
    );
  }

  /**
   * Request a single-use live streaming STT token (`POST /v1/oturumlar/{oturum_id}/stt/jeton`).
   * Use `dil: "auto"` for server-side multilingual auto-detection and pass optional
   * domain terms in `sozluk` (up to 200 entries). Pair with `buildSttWebSocketUrl()`.
   */
  async createSttToken(
    oturumId: string,
    body: SttJetonIstek = {}
  ): Promise<SttJetonYaniti> {
    if (this.sandboxEngine) return this.sandboxEngine.createSttToken(oturumId, body);
    const payload: Record<string, unknown> = {};
    if (body.dil !== undefined && body.dil !== null) payload.dil = body.dil;
    if (body.yedek_dil !== undefined && body.yedek_dil !== null) payload.yedek_dil = body.yedek_dil;
    if (body.sozluk !== undefined && body.sozluk !== null) payload.sozluk = body.sozluk;
    return this.requestJson<SttJetonYaniti>(
      `/v1/oturumlar/${encodeURIComponent(oturumId)}/stt/jeton`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
  }

  async getRecentUtterances(oturumId: string): Promise<SonSozler> {
    if (this.sandboxEngine) return this.sandboxEngine.getRecentUtterances(oturumId);
    return this.requestJson<SonSozler>(`/v1/oturumlar/${encodeURIComponent(oturumId)}/son-sozler`);
  }

  async closeSession(oturumId: string): Promise<void> {
    if (this.sandboxEngine) {
      this.sandboxEngine.closeSession(oturumId);
      return;
    }
    await this.requestRaw(`/v1/oturumlar/${encodeURIComponent(oturumId)}`, {
      method: "DELETE",
    });
  }

  // ------------------------------------------------------------------ Usage

  async getUsage(query: KullanimSorgu = {}): Promise<KullanimV1> {
    if (this.sandboxEngine) return this.sandboxEngine.getUsage(query);
    const qs = new URLSearchParams();
    if (query.baslangic) qs.set("baslangic", query.baslangic);
    if (query.bitis) qs.set("bitis", query.bitis);
    if (query.kanal) qs.set("kanal", query.kanal);
    if (query.ikiz_id) qs.set("ikiz_id", query.ikiz_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.requestJson<KullanimV1>(`/v1/kullanim${suffix}`);
  }

  // ------------------------------------------------------------------ Media & TTS

  /**
   * Speak text in the twin's cloned voice (`ses:uret` scope required).
   * Default timeout is 180s as recommended by the OpenAPI contract.
   */
  async synthesizeSpeech(
    disId: string,
    body: SeslendirIstek,
    options?: { timeoutMs?: number }
  ): Promise<SeslendirSonuc> {
    if (this.sandboxEngine) return this.sandboxEngine.synthesizeSpeech(body);
    const res = await this.requestRaw(`/v1/ikizler/${encodeURIComponent(disId)}/seslendir`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      timeoutMs: options?.timeoutMs ?? 180_000,
    });
    const audio = await res.arrayBuffer();
    const sureHeader = res.headers.get("x-ikiz-sure-ms");
    const parsedSure = sureHeader ? Number(sureHeader) : NaN;
    return {
      audio,
      contentType: res.headers.get("content-type") ?? "audio/mpeg",
      sureMs: Number.isFinite(parsedSure) ? parsedSure : null,
      filigran: res.headers.get("x-ikiz-filigran") === "1",
      yapayZeka: res.headers.get("x-ikiz-yapay-zeka") === "1",
      sesSaglayici: res.headers.get("x-ikiz-ses-saglayici"),
    };
  }

  async getGreetingClip(
    disId: string,
    params?: { etiket?: string; dil?: "tr" | "en" }
  ): Promise<KarsilamaKlibi> {
    const qs = new URLSearchParams();
    if (params?.etiket) qs.set("etiket", params.etiket);
    if (params?.dil) qs.set("dil", params.dil);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.requestJson<KarsilamaKlibi>(
      `/v1/ikizler/${encodeURIComponent(disId)}/karsilama-klibi${suffix}`
    );
  }

  async downloadGreetingClipVideo(
    disId: string,
    params?: { etiket?: string; dil?: "tr" | "en" }
  ): Promise<{ video: ArrayBuffer; etag: string | null; contentType: string }> {
    const qs = new URLSearchParams();
    if (params?.etiket) qs.set("etiket", params.etiket);
    if (params?.dil) qs.set("dil", params.dil);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await this.requestRaw(
      `/v1/ikizler/${encodeURIComponent(disId)}/karsilama-klibi/video${suffix}`
    );
    return {
      video: await res.arrayBuffer(),
      etag: res.headers.get("etag"),
      contentType: res.headers.get("content-type") ?? "video/mp4",
    };
  }

  async downloadPortrait(
    disId: string
  ): Promise<{ image: ArrayBuffer; contentType: string }> {
    const res = await this.requestRaw(`/v1/ikizler/${encodeURIComponent(disId)}/portre`);
    return {
      image: await res.arrayBuffer(),
      contentType: res.headers.get("content-type") ?? "image/png",
    };
  }

  async listListeningLoops(disId: string): Promise<DinlemeDonguleri> {
    return this.requestJson<DinlemeDonguleri>(
      `/v1/ikizler/${encodeURIComponent(disId)}/dinleme-donguleri`
    );
  }

  async downloadListeningLoopVideo(
    disId: string,
    ad: string
  ): Promise<{ video: ArrayBuffer; etag: string | null; contentType: string }> {
    const res = await this.requestRaw(
      `/v1/ikizler/${encodeURIComponent(disId)}/dinleme-donguleri/${encodeURIComponent(ad)}/video`
    );
    return {
      video: await res.arrayBuffer(),
      etag: res.headers.get("etag"),
      contentType: res.headers.get("content-type") ?? "video/mp4",
    };
  }

  // ------------------------------------------------------------------ Twin Production

  async getConsentText(): Promise<RizaMetni> {
    return this.requestJson<RizaMetni>("/v1/riza-metni");
  }

  async recordConsent(disId: string, body: RizaIstek): Promise<RizaBeyani> {
    return this.requestJson<RizaBeyani>(`/v1/ikizler/${encodeURIComponent(disId)}/riza`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async getReadingText(dil: "tr" | "en" = "tr"): Promise<OkumaMetni> {
    return this.requestJson<OkumaMetni>(`/v1/okuma-metni?dil=${encodeURIComponent(dil)}`);
  }

  /**
   * Upload a 30–120s voice recording (`multipart/form-data` with field `referans`) to clone the twin's voice.
   * Synchronous on the server (~20–60s, up to ~4 min); default timeout is 300s.
   */
  async uploadVoiceRecording(
    disId: string,
    formData: FormData,
    options?: { timeoutMs?: number }
  ): Promise<SesKaydi> {
    return this.requestJson<SesKaydi>(`/v1/ikizler/${encodeURIComponent(disId)}/ses`, {
      method: "POST",
      body: formData,
      timeoutMs: options?.timeoutMs ?? 300_000,
    });
  }

  /** Upload a single face photo (JPEG/PNG) or video (MP4) up to 100 MiB. */
  async uploadFaceAsset(
    disId: string,
    data: ArrayBuffer | Uint8Array,
    options?: { filename?: string; contentType?: string; timeoutMs?: number }
  ): Promise<Varlik> {
    const headers: Record<string, string> = {
      "Content-Type": options?.contentType ?? "application/octet-stream",
    };
    if (options?.filename) {
      headers["X-Dosya-Adi"] = encodeURIComponent(options.filename);
    }
    const body = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data);
    return this.requestJson<Varlik>(`/v1/ikizler/${encodeURIComponent(disId)}/varliklar`, {
      method: "POST",
      headers,
      body,
      timeoutMs: options?.timeoutMs ?? 120_000,
    });
  }

  async listFaceAssets(disId: string): Promise<VarlikListesi> {
    return this.requestJson<VarlikListesi>(`/v1/ikizler/${encodeURIComponent(disId)}/varliklar`);
  }

  async deleteFaceAsset(disId: string, varlikId: string): Promise<void> {
    await this.requestRaw(
      `/v1/ikizler/${encodeURIComponent(disId)}/varliklar/${encodeURIComponent(varlikId)}`,
      { method: "DELETE" }
    );
  }

  /** Start a chunked face file upload for large files (up to 500 MB, 8 MiB chunks). */
  async startChunkedFaceUpload(disId: string, body: ParcaliBaslat): Promise<ParcaliYukleme> {
    return this.requestJson<ParcaliYukleme>(
      `/v1/ikizler/${encodeURIComponent(disId)}/varliklar/parcali`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
  }

  async uploadFaceChunk(
    disId: string,
    yuklemeId: string,
    offsetBytes: number,
    chunk: ArrayBuffer | Uint8Array
  ): Promise<ParcaYazildi> {
    const body = chunk instanceof Uint8Array ? new Uint8Array(chunk) : new Uint8Array(chunk);
    return this.requestJson<ParcaYazildi>(
      `/v1/ikizler/${encodeURIComponent(disId)}/varliklar/parcali/${encodeURIComponent(yuklemeId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Parca-Baslangic": String(offsetBytes),
        },
        body,
      }
    );
  }

  async finishChunkedFaceUpload(disId: string, yuklemeId: string): Promise<Varlik> {
    return this.requestJson<Varlik>(
      `/v1/ikizler/${encodeURIComponent(disId)}/varliklar/parcali/${encodeURIComponent(yuklemeId)}/bitir`,
      { method: "POST" }
    );
  }

  async cancelChunkedFaceUpload(disId: string, yuklemeId: string): Promise<void> {
    await this.requestRaw(
      `/v1/ikizler/${encodeURIComponent(disId)}/varliklar/parcali/${encodeURIComponent(yuklemeId)}`,
      { method: "DELETE" }
    );
  }

  async startAvatarGeneration(
    disId: string,
    body: UretIstek
  ): Promise<UretimKabul | UretimTalebi> {
    return this.requestJson<UretimKabul | UretimTalebi>(
      `/v1/ikizler/${encodeURIComponent(disId)}/uret`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
  }
}
