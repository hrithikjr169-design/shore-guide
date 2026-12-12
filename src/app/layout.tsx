import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SHORE GUIDE – Raspberry Pi Shore Monitor & Fishermen Rescue System",
  description:
    "Raspberry Pi central controller dashboard, Leaflet/OSM multi-ESP32 tracker, and interactive navigation/hardware simulator for SHORE GUIDE (Phase 1 Report – October 2026).",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className="antialiased"
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}