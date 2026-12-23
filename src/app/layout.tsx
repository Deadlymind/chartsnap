import type { Metadata, Viewport } from "next";
import { Libre_Franklin } from "next/font/google";
import { Providers } from "@/components/shell/Providers";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { siteConfig } from "@/lib/site";
import { LanguageRuntime } from "./language";
import "@/styles/tokens.css";
import "@/styles/base.css";
import "@/styles/controls.css";
import "@/styles/shell.css";

// Only the Latin letters are fetched ahead. The files with other alphabets come when a page shows such letters.
const franklin = Libre_Franklin({ variable: "--font-franklin", subsets: ["latin"], display: "swap" });

const title = `${siteConfig.name} — ${siteConfig.tagline}`;
const card = { url: "/social/en.png", width: 1200, height: 630, alt: title };

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: title, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  applicationName: siteConfig.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { type: "website", siteName: siteConfig.name, title, description: siteConfig.description, url: "/", images: [card] },
  twitter: { card: "summary_large_image", title, description: siteConfig.description, images: [card.url] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e7eef4" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1a26" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={franklin.variable}>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <a href="#main" className="skip">
          Skip to content
        </a>
        <Providers>{children}</Providers>
        <LanguageRuntime />
      </body>
    </html>
  );
}
