import React from "react";

export const metadata = {
  title: "Dijitalİkiz Next.js Starter",
  description: "BFF-backed live digital twin, RAG search, and usage dashboard",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, background: "#ffffff", color: "#0f172a" }}>{children}</body>
    </html>
  );
}
