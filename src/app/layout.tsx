import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/chrome";
import { CommandPalette } from "@/components/palette";
import { themeScript } from "@/components/theme";
import { SITE_URL } from "@/lib/tools";
import "./globals.css";

const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", weight: ["500", "600", "700"] });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", weight: ["400", "600"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Free SEO Tools & Website Audit | ATECH SEO Tools",
    template: "%s | ATECH SEO Tools",
  },
  description:
    "Free, honest SEO tools: full website audit, page speed and Core Web Vitals, meta tags, broken links, robots.txt, sitemaps, SSL, DNS and AI search readiness. No sign-up, no ads.",
  applicationName: "ATECH SEO Tools",
  authors: [{ name: "ATECH Web Solutions", url: "https://atechwebsolutions.com" }],
  icons: { icon: "/logo-small.png", apple: "/logo-small.png" },
  openGraph: { type: "website", siteName: "ATECH SEO Tools", locale: "en" },
  twitter: { card: "summary_large_image", site: "@atechtoolsorg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#05060f" },
    { media: "(prefers-color-scheme: light)", color: "#f6f7fc" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${grotesk.variable} ${inter.variable} ${jetbrains.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className="sr-only">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <CommandPalette />
      </body>
    </html>
  );
}
