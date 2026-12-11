import type { ApiScope, ReadyAssistantInfo } from "./types.js";

export const DEFAULT_BASE_URL = "https://dijitalikiz.app";

export const API_SCOPES: readonly ApiScope[] = [
  "ikiz:oku",
  "ikiz:yaz",
  "bilgi:yaz",
  "oturum",
  "kullanim:oku",
  "ses:uret",
  "medya:oku",
] as const;

export const CREDIT_COSTS = {
  rounding: "dakika_yukari" as const,
  milliPerCredit: 1000,
  items: [
    { kod: "api_dk", kredi: 20, birim: "dakika", adTr: "API görüşmesi", adEn: "API conversation" },
    { kod: "panel_dk", kredi: 18, birim: "dakika", adTr: "Panel testi görüşmesi", adEn: "Panel test conversation" },
    { kod: "widget_dk", kredi: 18, birim: "dakika", adTr: "Widget görüşmesi", adEn: "Widget conversation" },
    { kod: "asistan_dk_rt", kredi: 4.5, birim: "dakika", adTr: "Hazır asistan görüşmesi", adEn: "Ready assistant conversation" },
    { kod: "asistan_dk_rt_pro", kredi: 10, birim: "dakika", adTr: "Hazır asistan görüşmesi (Pro)", adEn: "Ready assistant conversation (Pro)" },
    { kod: "ikiz_uretimi", kredi: 400, birim: "ikiz başına", adTr: "İkiz üretimi (görüntü + ses)", adEn: "Twin production (video + voice)" },
    { kod: "yeniden_olustur", kredi: 100, birim: "güncelleme başına", adTr: "Yeniden oluştur", adEn: "Rebuild" },
  ],
} as const;

export const READY_ASSISTANTS: readonly ReadyAssistantInfo[] = [
  {
    slug: "defne",
    sandboxId: "tw-sandbox-defne",
    name: "Defne",
    categoryTr: "Sahneli İngilizce Konuşma Koçu",
    categoryEn: "Scene-based English Speaking Coach",
    tone: "samimi",
    summaryTr: "6 görsel sahnede (Kafe, Havaalanı, Otel, Doktor, İş Görüşmesi, Şehir Turu) canlı İngilizce rol yapma koçu.",
    summaryEn: "Interactive English speaking coach with 6 visual roleplay scenes.",
  },
  {
    slug: "simule-hasta",
    sandboxId: "tw-sandbox-simule-hasta",
    name: "Simüle Hasta",
    categoryTr: "Tıp Eğitimi Simüle Hasta (OSCE)",
    categoryEn: "Medical Education Simulated Patient (OSCE)",
    tone: "notr",
    summaryTr: "20 klinik vaka ve 208 tetkik ile OSCE uyumlu anamnez ve tanı pratiği.",
    summaryEn: "OSCE-aligned simulated patient with 20 clinical cases and 208 exams/labs.",
  },
  {
    slug: "elif",
    sandboxId: "tw-sandbox-elif",
    name: "Elif",
    categoryTr: "Kurumsal Eğitim ve Oryantasyon",
    categoryEn: "Corporate Training & Onboarding",
    tone: "samimi",
    summaryTr: "Yeni çalışan oryantasyonu, kurum içi eğitim programları ve iş akışı rehberi.",
    summaryEn: "Employee onboarding, corporate training, and internal workflow guide.",
  },
  {
    slug: "murat",
    sandboxId: "tw-sandbox-murat",
    name: "Murat",
    categoryTr: "Üniversite ve Akademik Danışman",
    categoryEn: "University & Academic Advisor",
    tone: "resmi",
    summaryTr: "Fakülteler, başvuru koşulları, burslar, yatay geçiş ve kampüs yaşamı danışmanı.",
    summaryEn: "Academic advisor for faculties, admissions, scholarships, and campus life.",
  },
  {
    slug: "ayse",
    sandboxId: "tw-sandbox-ayse",
    name: "Ayşe",
    categoryTr: "Müşteri Hizmetleri ve Destek",
    categoryEn: "Customer Service & Support",
    tone: "samimi",
    summaryTr: "Sipariş, teslimat, iade/değişim, abonelik ve teknik sorun giderme destek asistanı.",
    summaryEn: "Empathetic first-line support for orders, returns, billing, and troubleshooting.",
  },
  {
    slug: "zeynep",
    sandboxId: "tw-sandbox-zeynep",
    name: "Zeynep",
    categoryTr: "İnsan Kaynakları ve Ön Görüşme",
    categoryEn: "HR & Pre-screening Interview",
    tone: "resmi",
    summaryTr: "Açık pozisyonlar, işe alım süreci ve yapılandırılmış aday ön mülakatı.",
    summaryEn: "HR assistant for open roles, hiring stages, and structured pre-screening.",
  },
  {
    slug: "can",
    sandboxId: "tw-sandbox-can",
    name: "Can",
    categoryTr: "Fuar Standı ve Ürün Tanıtımı",
    categoryEn: "Trade Fair Booth & Product Showcase",
    tone: "samimi",
    summaryTr: "Fuar ve etkinlik stantlarında enerjik ziyaretçi karşılama ve demo yönlendirmesi.",
    summaryEn: "Energetic trade-show host for product showcase and demo lead routing.",
  },
  {
    slug: "kerem",
    sandboxId: "tw-sandbox-kerem",
    name: "Kerem",
    categoryTr: "Kurumsal Satış ve Çözüm Danışmanı",
    categoryEn: "Enterprise Sales & Solutions Consultant",
    tone: "resmi",
    summaryTr: "B2B ihtiyaç keşfi, çözüm eşleştirme ve toplantı/teklif adımına yönlendirme.",
    summaryEn: "B2B discovery, solution mapping, and sales meeting qualification.",
  },
  {
    slug: "emre",
    sandboxId: "tw-sandbox-emre",
    name: "Emre",
    categoryTr: "İş İngilizcesi ve Sunum Koçu",
    categoryEn: "Business English & Presentation Coach",
    tone: "notr",
    summaryTr: "Toplantı, sunum ve mülakat provası, teknik kelime seçimi ve akıcılık koçu.",
    summaryEn: "Business English coach for meetings, presentations, interviews, and fluency.",
  },
] as const;

export function milliToCredits(milli: number | null | undefined): number {
  if (typeof milli !== "number" || !Number.isFinite(milli)) return 0;
  return Number((milli / CREDIT_COSTS.milliPerCredit).toFixed(3));
}
