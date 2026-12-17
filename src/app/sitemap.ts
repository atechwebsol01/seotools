import type { MetadataRoute } from "next";
import { SITE_URL, TOOLS } from "@/lib/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/audit`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    ...TOOLS.map((t) => ({ url: `${SITE_URL}/tools/${t.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${SITE_URL}/bot`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
  ];
}
