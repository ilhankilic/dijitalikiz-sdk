import { API_SCOPES, READY_ASSISTANTS } from "./catalog.js";
import type {
  AcilisV1,
  AraIstek,
  AraSonuc,
  Bilgi,
  BilgiEkle,
  BilgiListesi,
  HazirYaniti,
  Ikiz,
  IkizAyrinti,
  IkizListesi,
  IkizYaz,
  KullanimSorgu,
  KullanimV1,
  MesajlarIstek,
  MesajYaniti,
  NabizV1,
  OturumIstek,
  OturumV1,
  PromptIstek,
  PromptSonuc,
  Saglik,
  SeslendirIstek,
  SeslendirSonuc,
  SonSozler,
  SoyleIstek,
  SozAdayi,
  SttJetonIstek,
  SttJetonYaniti,
  SurumMusteri,
  WhepYaniti,
} from "./types.js";

interface SandboxSession {
  id: string;
  disId: string;
  mod: "video" | "ses" | "metin";
  durum: "acik" | "kapali";
  startedAt: string;
  utterances: Array<{ yas_sn: number; metin: string }>;
}

/**
 * Deterministic zero-credit sandbox responder for local UI/BFF development and testing.
 */
export class SandboxEngine {
  private readonly twins = new Map<string, Ikiz>();
  private readonly knowledge = new Map<string, Bilgi[]>();
  private readonly sessions = new Map<string, SandboxSession>();
  private nextKnowledgeId = 1;
  private nextSessionSeq = 1;

  constructor() {
    const now = new Date().toISOString();
    for (const assistant of READY_ASSISTANTS) {
      this.twins.set(assistant.sandboxId, {
        id: assistant.sandboxId,
        ad_soyad: assistant.name,
        unvan: assistant.categoryTr,
        kurum: "Dijitalİkiz Sandbox",
        uzmanlik: assistant.summaryTr,
        durum: "hazir",
        parca_sayisi: 1,
        olusturuldu: now,
        guncellendi: now,
      });
      this.knowledge.set(assistant.sandboxId, [
        {
          id: this.nextKnowledgeId++,
          kategori: "genel",
          baslik: `${assistant.name} — Sandbox Özeti`,
          icerik: assistant.summaryTr,
          kaynak: "sandbox",
          olusturuldu: now,
        },
      ]);
    }
  }

  health(): Saglik {
    return { ok: true, db: true, anahtar: true, ad: "ikiz-api-sandbox", surum: "0.70.14-sandbox" };
  }

  version(): SurumMusteri {
    return {
      ad: "ikiz-api-sandbox",
      surum: "0.70.14-sandbox",
      kiraci: "sandbox",
      kid: "dk_test_sandbox",
      yonetici: false,
      ortam: "test",
      kapsamlar: [...API_SCOPES],
    };
  }

  listTwins(limit = 50, offset = 0): IkizListesi {
    const all = Array.from(this.twins.values());
    return {
      toplam: all.length,
      limit,
      offset,
      ikizler: all.slice(offset, offset + limit),
    };
  }

  getTwin(disId: string): IkizAyrinti {
    const existing = this.twins.get(disId) ?? {
      id: disId,
      ad_soyad: `Sandbox İkiz (${disId})`,
      durum: "hazir" as const,
      parca_sayisi: (this.knowledge.get(disId) ?? []).length,
      olusturuldu: new Date().toISOString(),
      guncellendi: new Date().toISOString(),
    };
    return {
      ...existing,
      dil: "tr",
      diller: ["tr", "en"],
      eksikler: [],
      uretim: null,
      uretim_bedeli: { birim: "ikiz_uretim", milli: 400000, muaf: false },
      riza: { var: true, iliski: "kendisi", kanal: "lms_tek_onay", kapsam: ["goruntu", "ses"], dil: null },
      izinler: { api_seslendirme: true },
    };
  }

  upsertTwin(disId: string, body: IkizYaz): Ikiz {
    const now = new Date().toISOString();
    const prev = this.twins.get(disId);
    const updated: Ikiz = {
      id: disId,
      ad_soyad: body.ad_soyad,
      unvan: body.unvan ?? prev?.unvan,
      kurum: body.kurum ?? prev?.kurum,
      uzmanlik: body.uzmanlik ?? prev?.uzmanlik,
      persona: { ...(prev?.persona ?? {}), ...(body.persona ?? {}) },
      ses_id: prev?.ses_id ?? null,
      avatar_id: prev?.avatar_id ?? null,
      durum: body.durum ?? prev?.durum ?? "hazir",
      parca_sayisi: (this.knowledge.get(disId) ?? []).length,
      olusturuldu: prev?.olusturuldu ?? now,
      guncellendi: now,
    };
    this.twins.set(disId, updated);
    return updated;
  }

  deleteTwin(disId: string): void {
    this.twins.delete(disId);
    this.knowledge.delete(disId);
  }

  addKnowledge(disId: string, body: BilgiEkle): Bilgi {
    const list = this.knowledge.get(disId) ?? [];
    const item: Bilgi = {
      id: this.nextKnowledgeId++,
      kategori: body.kategori ?? "genel",
      baslik: body.baslik,
      icerik: body.icerik,
      kaynak: body.kaynak,
      olusturuldu: new Date().toISOString(),
    };
    list.push(item);
    this.knowledge.set(disId, list);
    const twin = this.twins.get(disId);
    if (twin) twin.parca_sayisi = list.length;
    return item;
  }

  listKnowledge(disId: string, limit = 100, offset = 0): BilgiListesi {
    const list = this.knowledge.get(disId) ?? [];
    return {
      toplam: list.length,
      limit,
      offset,
      bilgiler: list.slice(offset, offset + limit),
    };
  }

  deleteKnowledge(disId: string, parcaId: number): void {
    const list = this.knowledge.get(disId) ?? [];
    const next = list.filter((p) => p.id !== parcaId);
    this.knowledge.set(disId, next);
    const twin = this.twins.get(disId);
    if (twin) twin.parca_sayisi = next.length;
  }

  searchKnowledge(disId: string, body: AraIstek): AraSonuc {
    const list = this.knowledge.get(disId) ?? [];
    const q = body.sorgu.toLowerCase();
    const topK = body.top_k ?? 4;
    const minSkor = body.min_skor ?? 0;
    const scored = list
      .map((item) => {
        const hay = `${item.baslik} ${item.icerik}`.toLowerCase();
        const match = hay.includes(q) ? 0.92 : 0.55;
        return {
          id: item.id,
          kategori: item.kategori,
          baslik: item.baslik,
          icerik: item.icerik,
          kaynak: item.kaynak,
          skor: match,
        };
      })
      .filter((x) => x.skor >= minSkor)
      .sort((a, b) => b.skor - a.skor)
      .slice(0, topK);

    return { sonuc_sayisi: scored.length, parcalar: scored };
  }

  buildPrompt(disId: string, body: PromptIstek = {}): PromptSonuc {
    const twin = this.getTwin(disId);
    const results = body.sorgu
      ? this.searchKnowledge(disId, { sorgu: body.sorgu, top_k: body.top_k, min_skor: body.min_skor }).parcalar
      : [];
    const baglam = results.map((r) => `- ${r.baslik}: ${r.icerik}`).join("\n");
    const basePrompt = `Sen ${twin.ad_soyad} dijital ikizisin (${twin.unvan ?? "Asistan"}).`;
    return {
      prompt: body.baglam_ayri ? basePrompt : baglam ? `${basePrompt}\n\nBağlam:\n${baglam}` : basePrompt,
      ...(body.baglam_ayri ? { baglam } : {}),
      kullanilan_parcalar: results.map((r) => ({ id: r.id, baslik: r.baslik, skor: r.skor })),
    };
  }

  openSession(disId: string, body: OturumIstek = {}): AcilisV1 {
    const mod = body.mod ?? "video";
    const id = `00000000-0000-4000-8000-${String(this.nextSessionSeq++).padStart(12, "0")}`;
    this.sessions.set(id, {
      id,
      disId,
      mod,
      durum: "acik",
      startedAt: new Date().toISOString(),
      utterances: [
        { yas_sn: 1, metin: `[Sandbox] Merhaba! ${disId} ile test görüşmesi başladı (kredi harcanmaz).` },
      ],
    });
    return {
      oturum_id: id,
      durum: "acik",
      mod,
      kanal: "api",
      whep: mod === "metin" ? null : `/v1/oturumlar/${id}/whep`,
      nabiz_sn: 15,
      kopma_sn: 45,
      hazirlik_sn: 60,
      tavan_dk: 15,
      uyari_sn: 60,
      bosta_sn: 180,
      ice_servers: [],
      kredi: {
        birim: mod === "metin" ? "metin_dk" : "api_dk",
        birim_milli: mod === "metin" ? 0 : 20000,
        yuvarlama: "dakika_yukari",
        katalog_surum: 12,
        muaf: true,
        kip: "golge",
        kalan_kredi_milli: 3000000,
        kredi_kalan_sn: 9000,
      },
    };
  }

  getSession(oturumId: string): OturumV1 {
    const s = this.sessions.get(oturumId);
    return {
      oturum_id: oturumId,
      ikiz_id: s?.disId ?? null,
      kanal: "api",
      mod: s?.mod ?? "video",
      durum: s?.durum ?? "kapali",
      baslangic: s?.startedAt ?? null,
      acildi: s?.startedAt ?? null,
      bitis: s?.durum === "kapali" ? new Date().toISOString() : null,
      kapanis_nedeni: s?.durum === "kapali" ? "istemci" : null,
      ucretli_sn: 0,
      kredi_milli: 0,
    };
  }

  exchangeWhep(oturumId: string, offerSdp: string): WhepYaniti {
    return {
      answerSdp: `v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\ns=dijitalikiz-sandbox\r\nt=0 0\r\n; offer_bytes=${offerSdp.length}\r\n`,
      location: `/v1/oturumlar/${oturumId}/whep`,
    };
  }

  sendReady(): HazirYaniti {
    return { karsilama: true };
  }

  sendHeartbeat(): NabizV1 {
    return {
      durum: "acik",
      kalan_sn: 840,
      bosta_kalan_sn: 180,
      uyari: false,
      kalan_kredi_milli: 3000000,
      kredi_kalan_sn: 9000,
      kredi_uyari: false,
    };
  }

  sendMessage(oturumId: string, body: MesajlarIstek): MesajYaniti {
    const s = this.sessions.get(oturumId);
    const reply = `[Sandbox Yanıtı] "${body.metin}" mesajınızı aldım.`;
    if (s) {
      s.utterances.unshift({ yas_sn: 0.5, metin: reply });
      if (s.mod === "metin") {
        return {
          yanit: reply,
          kaynaklar: [],
          imza: `mi_1.${"A".repeat(43)}`,
          kalan_sn: 840,
        };
      }
    }
    return { gonderildi: true };
  }

  speakVerbatim(oturumId: string, body: SoyleIstek): { gonderildi: true } {
    const s = this.sessions.get(oturumId);
    if (s) {
      s.utterances.unshift({ yas_sn: 0.2, metin: body.metin });
    }
    return { gonderildi: true };
  }

  checkTurnHint(): SozAdayi {
    return { aday: false, sessizlik_ms: null };
  }

  createSttToken(oturumId: string, body: SttJetonIstek = {}): SttJetonYaniti {
    return {
      saglayici: "google",
      ws_url: `/v1/oturumlar/${encodeURIComponent(oturumId)}/stt/akis`,
      sorgu: {
        model_id: "dijitalikiz-stt-live",
        language_code: body.dil?.trim() || "auto",
        audio_format: "pcm_16000",
        commit_strategy: "manual",
      },
      jeton: `gstt_sandbox_${oturumId.slice(0, 8)}`,
      gecerlilik_sn: 120,
      kalan_jeton: 24,
    };
  }

  getRecentUtterances(oturumId: string): SonSozler {
    const s = this.sessions.get(oturumId);
    return { sozler: s?.utterances ?? [] };
  }

  closeSession(oturumId: string): void {
    const s = this.sessions.get(oturumId);
    if (s) s.durum = "kapali";
  }

  getUsage(query: KullanimSorgu = {}): KullanimV1 {
    const today = new Date().toISOString().slice(0, 10);
    return {
      baslangic: query.baslangic ?? `${today.slice(0, 7)}-01`,
      bitis: query.bitis ?? today,
      kanal: query.kanal ?? "api",
      oturum_sayisi: this.sessions.size,
      ucretli_sn: 0,
      kredi_milli: 0,
      istenen_milli: 0,
      ikiz_bazinda: [],
      anahtar_bazinda: [{ kid: "dk_test_sandbox", oturum_sayisi: this.sessions.size, ucretli_sn: 0, kredi_milli: 0 }],
      mod_bazinda: [],
    };
  }

  synthesizeSpeech(body: SeslendirIstek): SeslendirSonuc {
    const sample = new TextEncoder().encode(`SANDBOX_AUDIO:${body.bicim ?? "mp3"}:${body.metin.slice(0, 40)}`);
    return {
      audio: sample.buffer.slice(sample.byteOffset, sample.byteOffset + sample.byteLength),
      contentType: body.bicim === "wav" ? "audio/wav" : "audio/mpeg",
      sureMs: 1200,
      filigran: true,
      yapayZeka: true,
      sesSaglayici: "yerel",
    };
  }
}
