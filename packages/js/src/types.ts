export type ApiScope =
  | "ikiz:oku"
  | "ikiz:yaz"
  | "bilgi:yaz"
  | "oturum"
  | "kullanim:oku"
  | "ses:uret"
  | "medya:oku";

export interface HataGovdesi {
  hata: {
    kod: string;
    mesaj: string;
    istek_id?: string | null;
    ayrinti?: unknown;
  };
}

export interface Saglik {
  ok: boolean;
  db: boolean;
  anahtar: boolean;
  ad: string;
  surum: string;
}

export interface SurumMusteri {
  ad: string;
  surum: string;
  kiraci: string;
  kid: string;
  yonetici: boolean;
  ortam?: "live" | "test";
  kapsamlar?: ApiScope[];
}

export interface Persona {
  hitap?: string;
  ton?: string;
  uzunluk_kurali?: string;
  kurallar?: string[];
  karsilama?: string;
  talimat?: string;
  bilinmiyor?: string;
  ton_kodu?: "resmi" | "samimi" | "teknik";
  uzunluk_kodu?: "kisa" | "orta" | "uzun";
  korkuluklar?: Array<"nomed" | "noprice" | "onlykb" | "yonlendir">;
  iletisim?: string;
}

export interface IkizYaz {
  ad_soyad: string;
  unvan?: string;
  kurum?: string;
  uzmanlik?: string;
  persona?: Persona;
  ses_id?: string | null;
  avatar_id?: string | null;
  durum?: "taslak" | "hazir" | "kapali" | null;
}

export interface Ikiz {
  id: string;
  ad_soyad: string;
  unvan?: string;
  kurum?: string;
  uzmanlik?: string;
  persona?: Persona;
  ses_id?: string | null;
  avatar_id?: string | null;
  durum: "taslak" | "hazir" | "kapali";
  parca_sayisi: number;
  olusturuldu: string;
  guncellendi: string;
}

export interface RizaDurumu {
  var: boolean;
  iliski: "kendisi" | "ucuncu_kisi";
  kanal: "kayit_kabulu" | "belge" | "beyan" | "lms_tek_onay";
  kapsam: Array<"ses" | "goruntu">;
  dil: "tr" | "en" | null;
}

export interface UretimDurumu {
  is_id: string;
  durum: "kuyrukta" | "calisiyor" | "hazir" | "hata" | "iptal";
  adim: string | null;
  ilerleme: number | null;
  hata: { kod: string; mesaj: string } | null;
}

export interface UretimBedeli {
  birim: "ikiz_uretim" | "yeniden_uretim";
  milli: number;
  muaf: boolean;
}

export interface IkizAyrinti extends Ikiz {
  dil: string;
  diller: string[];
  eksikler: string[];
  uretim: UretimDurumu | null;
  uretim_bedeli: UretimBedeli | null;
  riza: RizaDurumu | null;
  izinler: {
    api_seslendirme: boolean;
  };
}

export interface IkizListesi {
  toplam: number;
  limit: number;
  offset: number;
  ikizler: Ikiz[];
}

export interface BilgiEkle {
  baslik: string;
  icerik: string;
  kategori?: string;
  kaynak?: string;
}

export interface Bilgi {
  id: number;
  kategori: string;
  baslik: string;
  icerik: string;
  kaynak?: string;
  olusturuldu: string;
}

export interface BilgiListesi {
  toplam: number;
  limit: number;
  offset: number;
  bilgiler: Bilgi[];
}

export interface AraIstek {
  sorgu: string;
  top_k?: number;
  min_skor?: number;
}

export interface AraParca {
  id: number;
  kategori?: string;
  baslik: string;
  icerik: string;
  kaynak?: string;
  skor: number;
}

export interface AraSonuc {
  sonuc_sayisi: number;
  parcalar: AraParca[];
}

export interface PromptIstek {
  sorgu?: string | null;
  top_k?: number;
  min_skor?: number;
  baglam_ayri?: boolean;
  sohbet_kapisi?: boolean;
}

export interface PromptSonuc {
  prompt: string;
  baglam?: string;
  kullanilan_parcalar: Array<{ id: number; baslik: string; skor: number }>;
}

export type OturumModu = "video" | "ses" | "metin";

export interface OturumIstek {
  mod?: OturumModu;
  not?: string | null;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface OturumKrediBilgisi {
  birim?: "api_dk" | "metin_dk";
  birim_milli?: number | null;
  yuvarlama?: string | null;
  katalog_surum?: number | null;
  muaf?: boolean | null;
  kip?: "golge" | "uygula";
  kalan_kredi_milli?: number | null;
  kredi_kalan_sn?: number | null;
}

export interface AcilisV1 {
  oturum_id: string;
  durum: "hazirlaniyor" | "acik";
  mod: OturumModu;
  kanal: "api";
  whep?: string | null;
  nabiz_sn: number;
  kopma_sn?: number | null;
  hazirlik_sn?: number | null;
  tavan_dk: number;
  uyari_sn?: number | null;
  bosta_sn: number;
  ice_servers?: IceServerConfig[];
  kredi: OturumKrediBilgisi;
}

export interface OturumV1 {
  oturum_id: string;
  ikiz_id?: string | null;
  kanal: "api";
  mod: OturumModu;
  durum: "hazirlaniyor" | "acik" | "kapali";
  baslangic?: string | null;
  acildi?: string | null;
  bitis?: string | null;
  tavan_bitis?: string | null;
  kapanis_nedeni?: string | null;
  ucretli_sn?: number | null;
  kredi_milli?: number | null;
}

export interface NabizIstek {
  konusuyor?: boolean;
}

export interface NabizV1 {
  durum: "hazirlaniyor" | "acik";
  kalan_sn: number | null;
  bosta_kalan_sn: number | null;
  uyari: boolean;
  kalan_kredi_milli: number | null;
  kredi_kalan_sn: number | null;
  kredi_uyari: boolean;
}

export interface MetinGecmisOgesi {
  rol: "kullanici" | "ikiz";
  metin: string;
  imza?: string;
  onceki?: string;
}

export interface MesajlarIstek {
  metin: string;
  gecmis?: MetinGecmisOgesi[] | null;
}

export interface CanliMesajYaniti {
  gonderildi: true;
}

export interface MetinYaniti {
  yanit: string;
  kaynaklar: Array<{ id: number; baslik: string; skor: number }>;
  imza: string;
  kalan_sn: number | null;
}

export type MesajYaniti = CanliMesajYaniti | MetinYaniti;

export interface SoyleIstek {
  metin: string;
  kesme?: boolean;
}

export interface SozAdayi {
  aday: boolean;
  sessizlik_ms: number | null;
}

export interface SttJetonIstek {
  /** Preferred speech language (`"auto"` for multilingual auto-detection, or ISO/BCP-47 like `"tr"`, `"en"`, `"tr-TR"`). */
  dil?: string | null;
  /** Optional fallback language code (e.g. `"tr"`, `"en"`). */
  yedek_dil?: string | null;
  /** Optional domain vocabulary / proper nouns (max 200 items) to improve recognition accuracy. */
  sozluk?: string[] | null;
}

export interface SttJetonSorgu {
  model_id: string;
  language_code?: string;
  audio_format: "pcm_16000" | string;
  commit_strategy: "manual" | string;
}

export interface SttJetonYaniti {
  saglayici: string;
  /** Relative `/v1/oturumlar/{id}/stt/akis` path or full `wss://...` stream URL. */
  ws_url: string;
  sorgu: SttJetonSorgu;
  /** Single-use HMAC / realtime STT token (`gstt_...` for Google). Never log or store permanently. */
  jeton: string;
  gecerlilik_sn: number;
  kalan_jeton: number;
  uc?: {
    ara_commit_ms?: number;
  };
  /** Optional convenience full WebSocket URL populated by a BFF proxy via `buildSttWebSocketUrl()`. */
  ws_full_url?: string;
}

export interface SonSozler {
  sozler: Array<{ yas_sn: number; metin: string }>;
}

export interface WhepYaniti {
  answerSdp: string;
  location: string | null;
}

export interface HazirYaniti {
  karsilama: boolean;
}

export interface KullanimSorgu {
  baslangic?: string;
  bitis?: string;
  kanal?: "api" | "widget" | "hepsi";
  ikiz_id?: string;
}

export interface KullanimSatiri {
  oturum_sayisi: number;
  ucretli_sn: number;
  kredi_milli: number;
}

export interface KullanimV1 extends KullanimSatiri {
  baslangic: string;
  bitis: string;
  kanal: "api" | "widget" | "hepsi";
  istenen_milli: number;
  ikiz_bazinda: Array<KullanimSatiri & { ikiz_id: string; ikiz_ad: string | null }>;
  anahtar_bazinda?: Array<KullanimSatiri & { kid: string }>;
  widget_bazinda?: Array<KullanimSatiri & { widget_id: string; ad: string | null }>;
  mod_bazinda: Array<{ mod: string; oturum_sayisi: number; ucretli_sn: number }>;
}

export interface SeslendirIstek {
  metin: string;
  dil?: "tr" | "en";
  bicim?: "mp3" | "wav";
  toplu?: boolean;
}

export interface SeslendirSonuc {
  audio: ArrayBuffer;
  contentType: string;
  sureMs: number | null;
  filigran: boolean;
  yapayZeka: boolean;
  sesSaglayici: string | null;
}

export interface KarsilamaKlibi {
  ikiz_id: string;
  metin: string;
  etiket: string;
  dil: "tr" | "en";
  guncel: boolean | null;
  video: {
    url: string;
    mime: string;
    bayt: number;
    sure_sn: number | null;
    sha256: string;
  };
  portre: {
    url: string;
    mime: string;
    bayt: number;
  } | null;
  yapay_zeka_uretimi: true;
  olusturuldu: string;
}

export interface DinlemeDonguleri {
  ikiz_id: string;
  donguler: Array<{
    ad: string;
    sha256: string;
    sure_sn: number;
    kare: number;
    fps: number;
    genislik?: number | null;
    yukseklik?: number | null;
    avatar_id: string;
    yuz_sha256?: string | null;
    kapi_sinifi: "kalite" | "sert" | "elle" | "kapisiz";
    video: { url: string; mime: string; bayt: number };
  }>;
  yapay_zeka_uretimi: true;
}

export interface RizaMetni {
  surum: string;
  baslik: Record<string, string>;
  maddeler: Record<string, string[]>;
}

export interface RizaIstek {
  kisi_ad_soyad: string;
  iliski: "kendisi";
  kanal: "lms_tek_onay";
  kapsam?: Array<"ses" | "goruntu">;
  metin_surumu: string;
  kabul_zamani: string;
  kabul_eden_ref?: string | null;
  onay: boolean;
}

export interface RizaBeyani {
  riza_id: string;
  durum: string;
  kanal: "lms_tek_onay";
  kapsam: Array<"ses" | "goruntu">;
  kullanilabilir: boolean;
  metin_surumu: string;
  kabul_zamani: string | null;
}

export interface OkumaMetni {
  dil: "tr" | "en";
  paragraflar: string[];
  referans_metin: string;
}

export interface Varlik {
  varlik_id: string;
  tur: "yuz_foto" | "yuz_video";
  mime: string;
  bayt: number;
  ozgun_ad: string;
  olusturuldu: string;
}

export interface VarlikListesi {
  varliklar: Varlik[];
}

export interface SesKaydi {
  voice_id: string;
  durum: "etkin" | "askida";
  referans_sn: number | null;
  temizlendi: boolean | null;
  gurultu_tabani_db: Record<string, unknown>;
  rumble_db: Record<string, unknown>;
  dogrulama: Record<string, unknown>;
  kopyalar: unknown[];
}

export interface ParcaliBaslat {
  ad?: string;
  boyut: number;
}

export interface ParcaliYukleme {
  yukleme_id: string;
  parca_bayt: number;
  boyut: number;
}

export interface ParcaYazildi {
  yukleme_id: string;
  yazilan: number;
}

export interface UretIstek {
  varlik_id: string;
  foto_onay?: boolean;
  beklenen_milli?: number | null;
}

export interface UretimKabul {
  is_id: string;
  avatar_id: string;
  kredi: {
    birim: "ikiz_uretim" | "yeniden_uretim";
    istenen_milli: number;
    dusulen_milli: number;
    eksik_milli: number;
    muaf: boolean;
  } | null;
}

export interface UretimTalebi {
  talep_id: string;
  durum: string;
  mod: string;
  olusturuldu: string;
}

export interface ReadyAssistantInfo {
  /** URL-friendly catalog slug (e.g. "defne", "can"). */
  slug: string;
  /** Deterministic fake ID used only in local sandbox mode. In production, fetch your workspace twin ID via GET /v1/ikizler. */
  sandboxId: string;
  name: string;
  categoryTr: string;
  categoryEn: string;
  tone: "samimi" | "resmi" | "notr";
  summaryTr: string;
  summaryEn: string;
}
