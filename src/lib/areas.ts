/** The parts of the website audit. Visitors can run all of them or pick a few. */

export interface AreaCall {
  slug: string;
  label: string;
}

export interface Area {
  id: string;
  name: string;
  /** One line for the picker. */
  blurb: string;
  calls: AreaCall[];
  weight: number;
}

export const AREAS: Area[] = [
  { id: "speed", name: "Speed on phones", blurb: "Lighthouse and Core Web Vitals", calls: [{ slug: "page-speed", label: "Lighthouse speed test" }], weight: 3 },
  { id: "page", name: "On-page SEO", blurb: "Titles, headings, images, sharing, schema", calls: [{ slug: "audit-page", label: "Reading the page" }], weight: 3 },
  { id: "pages", name: "Site pages", blurb: "Crawls 25 pages: broken, duplicate, orphaned", calls: [{ slug: "audit-crawl", label: "Crawling the site" }], weight: 2 },
  {
    id: "crawl",
    name: "Crawling & indexing",
    blurb: "robots.txt, sitemap, redirects",
    calls: [
      { slug: "robots-txt-tester", label: "robots.txt" },
      { slug: "sitemap-validator", label: "Sitemap" },
      { slug: "redirect-checker", label: "Redirects" },
    ],
    weight: 2,
  },
  { id: "links", name: "Links", blurb: "Every link on the page", calls: [{ slug: "broken-link-checker", label: "Checking links" }], weight: 1 },
  {
    id: "security",
    name: "Security",
    blurb: "SSL, HTTP/2, security headers, cookies",
    calls: [
      { slug: "ssl-checker", label: "SSL certificate" },
      { slug: "http-header-checker", label: "Headers" },
    ],
    weight: 2,
  },
  { id: "ai", name: "AI search", blurb: "ChatGPT, Perplexity and AI crawlers", calls: [{ slug: "ai-crawler-checker", label: "AI crawlers" }], weight: 1 },
  {
    id: "domain",
    name: "Domain & email",
    blurb: "Registration, DNS, SPF, DKIM, DMARC",
    calls: [
      { slug: "domain-age-checker", label: "Registration" },
      { slug: "dns-lookup", label: "DNS and email" },
    ],
    weight: 1,
  },
];

export const AREA_IDS = AREAS.map((a) => a.id);

/** "speed,links" → ["speed", "links"]; empty or unknown → every area. */
export function parseChecks(value: string | null | undefined): string[] {
  const picked = (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => AREA_IDS.includes(s));
  return picked.length ? AREA_IDS.filter((id) => picked.includes(id)) : AREA_IDS;
}

/** The query string value for a choice: "" when everything is picked. */
export function checksParam(ids: string[]): string {
  return ids.length && ids.length < AREA_IDS.length ? AREA_IDS.filter((id) => ids.includes(id)).join(",") : "";
}
