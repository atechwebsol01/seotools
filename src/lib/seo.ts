import type { Metadata } from "next";

export const BRAND = "ATECH SEO Tools";

/** Next replaces a parent's openGraph object instead of merging it, so every page spreads this in. */
export const OG_BASE = { type: "website", siteName: BRAND, locale: "en_GB" } as const;

/** Title, description, canonical and share tags for a page; the brand is added when it fits in 60 characters. */
export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const branded = `${title} | ${BRAND}`;
  return {
    title: branded.length <= 60 ? title : { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { ...OG_BASE, title: branded.length <= 60 ? branded : title, description, url: path },
    twitter: { card: "summary_large_image", site: "@atechwebsol", title: branded.length <= 60 ? branded : title, description },
  };
}

export const PUBLISHER = {
  "@type": "ProfessionalService",
  "@id": "https://atechwebsolutions.com/#business",
  name: "ATECH Web Solutions",
  url: "https://atechwebsolutions.com/",
  logo: "https://atechwebsolutions.com/assets/logo.png",
  telephone: "+2349067160056",
  email: "atechwebsitesolutions@gmail.com",
  address: { "@type": "PostalAddress", addressLocality: "Lagos", addressCountry: "NG" },
  sameAs: [
    "https://github.com/atechwebsol01",
    "https://www.instagram.com/atech_web_solutions/",
    "https://www.tiktok.com/@atechwebsol",
    "https://x.com/atechwebsol",
    "https://t.me/atechwebsol",
  ],
} as const;
