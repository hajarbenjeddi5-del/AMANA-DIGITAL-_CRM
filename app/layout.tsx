import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://amana-digital-crm.hajarbenjeddi5.chatgpt.site"),
  title: "Amana Digital — Visibility. Trust. Growth.",
  description: "Amana Digital's secure workspace for client relationships, projects, media and growth.",
  openGraph: { images: ["/og-login.png"] },
  twitter: { card: "summary_large_image", images: ["/og-login.png"] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><link rel="icon" href="/favicon.svg" type="image/svg+xml" /><link rel="manifest" href="/manifest.webmanifest" /></head><body>{children}</body></html>;
}
