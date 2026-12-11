import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { DijitalIkizKiosk } from "@dijitalikiz/react";

function KioskApp() {
  const [twinId, setTwinId] = useState("tw-sandbox-can");

  useEffect(() => {
    fetch("/api/ikiz/config")
      .then((r) => r.json())
      .then((d: { twinId?: string }) => {
        if (d.twinId) setTwinId(d.twinId);
      })
      .catch(() => undefined);
  }, []);

  return (
    <DijitalIkizKiosk
      proxyBaseUrl="/api/ikiz"
      twinId={twinId}
      title="Fuar Standımıza Hoş Geldiniz"
      subtitle="Canlı dijital asistanımızla konuşmak için mikrofonu test edin ve başlayın."
      idleResetSeconds={90}
    />
  );
}

createRoot(document.getElementById("root")!).render(<KioskApp />);
