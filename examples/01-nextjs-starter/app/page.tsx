"use client";

import React, { useEffect, useState } from "react";
import { DijitalIkizPlayer } from "@dijitalikiz/react";

interface TwinItem {
  id: string;
  ad_soyad: string;
  unvan?: string;
}

interface UsageSummary {
  oturum_sayisi: number;
  ucretli_sn: number;
  kredi_milli: number;
}

interface RagChunk {
  id: number;
  baslik: string;
  icerik: string;
  skor: number;
}

export default function HomePage() {
  const [twins, setTwins] = useState<TwinItem[]>([]);
  const [selectedTwin, setSelectedTwin] = useState<string>("tw-sandbox-defne");
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [query, setQuery] = useState("");
  const [ragResults, setRagResults] = useState<RagChunk[]>([]);

  useEffect(() => {
    fetch("/api/ikiz/ikizler")
      .then((r) => r.json())
      .then((d: { ikizler?: TwinItem[] }) => {
        if (d.ikizler?.length) {
          setTwins(d.ikizler);
          setSelectedTwin(d.ikizler[0].id);
        }
      })
      .catch(() => undefined);

    fetch("/api/ikiz/kullanim?kanal=hepsi")
      .then((r) => r.json())
      .then((d: UsageSummary) => setUsage(d))
      .catch(() => undefined);
  }, []);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    const res = await fetch("/api/ikiz/ara", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dis_id: selectedTwin, sorgu: query }),
    });
    const data = (await res.json()) as { parcalar?: RagChunk[] };
    setRagResults(data.parcalar ?? []);
  };

  return (
    <main style={{ maxWidth: 1080, margin: "0 auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1>Dijitalİkiz Next.js Starter</h1>
      <p style={{ color: "#64748b" }}>
        Tüm istekler Next.js BFF (<code>/api/ikiz/*</code>) üzerinden geçer; <code>DIJITALIKIZ_API_KEY</code> tarayıcıya inmez.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, alignItems: "start" }}>
        <div>
          <label style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>
            İkiz / Hazır Asistan Seçin
          </label>
          <select
            value={selectedTwin}
            onChange={(e) => setSelectedTwin(e.target.value)}
            style={{ width: "100%", padding: 10, borderRadius: 8, marginBottom: 16 }}
          >
            {twins.map((t) => (
              <option key={t.id} value={t.id}>
                {t.ad_soyad} ({t.id})
              </option>
            ))}
          </select>

          <DijitalIkizPlayer
            proxyBaseUrl="/api/ikiz"
            twinId={selectedTwin}
            title={twins.find((t) => t.id === selectedTwin)?.ad_soyad ?? "Dijital İkiz"}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section style={{ padding: 16, border: "1px solid #e2e8f0", borderRadius: 12 }}>
            <h2 style={{ marginTop: 0 }}>Bu Ay Kullanım (/v1/kullanim)</h2>
            {usage ? (
              <ul>
                <li>Görüşme sayısı: <strong>{usage.oturum_sayisi}</strong></li>
                <li>Ücretli süre: <strong>{usage.ucretli_sn} sn</strong></li>
                <li>Harcanan kredi: <strong>{(usage.kredi_milli / 1000).toFixed(2)}</strong></li>
              </ul>
            ) : (
              <p>Yükleniyor…</p>
            )}
          </section>

          <section style={{ padding: 16, border: "1px solid #e2e8f0", borderRadius: 12 }}>
            <h2 style={{ marginTop: 0 }}>RAG Bilgi Tabanı Arama (/ara)</h2>
            <form onSubmit={runSearch} style={{ display: "flex", gap: 8 }}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Örn: çalışma saatleri, fiyatlar…"
                style={{ flex: 1, padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
              <button type="submit" style={{ padding: "8px 14px", borderRadius: 8 }}>
                Ara
              </button>
            </form>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              {ragResults.map((chunk) => (
                <div key={chunk.id} style={{ padding: 10, background: "#f8fafc", borderRadius: 8 }}>
                  <strong>{chunk.baslik}</strong> <small>({chunk.skor.toFixed(2)})</small>
                  <p style={{ margin: "4px 0 0", fontSize: 13 }}>{chunk.icerik}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
