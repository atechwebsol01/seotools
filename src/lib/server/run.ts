import "server-only";
import type { Section } from "@/lib/report";
import { loadPage } from "./page";
import {
  contentSections,
  headingSections,
  imageSections,
  metaSections,
  resourceSections,
  socialSections,
  structuredDataSections,
} from "./tools/onpage";
import { linkSections, redirectSections, robotsSections, sitemapSections } from "./tools/site";
import { aiSections } from "./tools/ai";
import { bulkStatusSections, crawlSections } from "./tools/crawl";
import { emailSections } from "./tools/email";
import { techSections } from "./tools/techstack";
import { dnsSections, domainSections, headerSections, speedSections, sslSections } from "./tools/tech";

export interface RunInput {
  url: string;
  strategy?: "mobile" | "desktop";
  /** Bulk tools: the addresses to check. */
  urls?: string[];
}

type Runner = (input: RunInput) => Promise<Section[]>;

const prefix = (name: string, sections: Section[]) => sections.map((s) => ({ ...s, id: `${name}-${s.id}` }));

/** Tools that fetch many addresses: a smaller per-visitor allowance. */
export const HEAVY = new Set(["page-speed", "site-crawler", "audit-crawl", "bulk-status-checker"]);

export const RUNNERS: Record<string, Runner> = {
  "page-speed": ({ url, strategy }) => speedSections(url, strategy),
  "meta-tags-analyzer": async ({ url }) => metaSections(await loadPage(url)),
  "heading-checker": async ({ url }) => headingSections(await loadPage(url)),
  "image-seo-checker": async ({ url }) => imageSections(await loadPage(url)),
  "open-graph-checker": async ({ url }) => socialSections(await loadPage(url)),
  "structured-data-checker": async ({ url }) => structuredDataSections(await loadPage(url)),
  "keyword-density-checker": async ({ url }) => contentSections(await loadPage(url)),
  "mixed-content-checker": async ({ url }) => resourceSections(await loadPage(url)),
  "broken-link-checker": async ({ url }) => linkSections(await loadPage(url)),
  "site-crawler": ({ url }) => crawlSections(url, 50),
  "bulk-status-checker": ({ urls }) => bulkStatusSections(urls ?? []),
  "redirect-checker": ({ url }) => redirectSections(url),
  "robots-txt-tester": ({ url }) => robotsSections(url),
  "sitemap-validator": ({ url }) => sitemapSections(url),
  "ai-crawler-checker": ({ url }) => aiSections(url),
  "http-header-checker": ({ url }) => headerSections(url),
  "ssl-checker": ({ url }) => sslSections(url),
  "tech-stack-checker": ({ url }) => techSections(url),
  "dns-lookup": ({ url }) => dnsSections(url),
  "email-security-checker": ({ url }) => emailSections(url),
  "domain-age-checker": ({ url }) => domainSections(url),
  /** Everything that reads the page itself, from one fetch: the audit's main request. */
  "audit-page": async ({ url }) => {
    const loaded = await loadPage(url);
    const [images, social] = await Promise.all([imageSections(loaded), socialSections(loaded)]);
    return [
      ...prefix("meta", metaSections(loaded)),
      ...prefix("headings", headingSections(loaded)),
      ...prefix("images", images),
      ...prefix("social", social),
      ...prefix("schema", structuredDataSections(loaded)),
      ...prefix("content", contentSections(loaded)),
      ...prefix("files", resourceSections(loaded)),
    ];
  },
  /** The audit's site crawl: fewer pages than the standalone tool, so the audit stays quick. */
  "audit-crawl": ({ url }) => crawlSections(new URL("/", url).toString(), 25),
};
