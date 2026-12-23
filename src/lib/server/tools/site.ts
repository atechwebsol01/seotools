import "server-only";
import robotsParser from "robots-parser";
import { parseDocument } from "htmlparser2";
import { findAll, textContent } from "domutils";
import type { Element } from "domhandler";
import type { Finding, Section } from "@/lib/report";
import { FetchRefused, safeFetch, normaliseTarget } from "../safe-fetch";
import { kb, plural, type LoadedPage } from "../page";
import { mapLimit } from "./onpage";
import { AI_BOTS, SEARCH_BOTS } from "@/lib/bots";

/* ----------------------------------------------------------- broken links */

/**
 * Sites that refuse automated visitors (login walls, 429 "too many requests", or no
 * answer at all to a data-centre address). A failure from one of these says nothing
 * about whether the link works, so it's listed for a check by hand, not as broken.
 */
const BOT_WALLS = [
  "instagram.com", "facebook.com", "fb.com", "fb.me", "linkedin.com", "lnkd.in", "x.com", "twitter.com", "t.co",
  "tiktok.com", "threads.net", "pinterest.com", "quora.com", "reddit.com", "medium.com", "glassdoor.com",
  "indeed.com", "yelp.com", "crunchbase.com", "upwork.com", "fiverr.com", "snapchat.com", "tripadvisor.com",
  "amazon.com", "amazon.co.uk", "booking.com", "airbnb.com", "etsy.com", "behance.net", "dribbble.com",
];

export function isBotWall(href: string): boolean {
  try {
    const host = new URL(href).hostname.toLowerCase();
    return BOT_WALLS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

/** A link's status, asked politely: HEAD first, then GET for servers that mishandle HEAD. */
export async function probeLink(href: string): Promise<{ status: number; final: string; hops: number; error: string }> {
  let headError = "";
  try {
    const res = await safeFetch(href, { method: "HEAD", timeoutMs: 8000 });
    if (![403, 404, 405, 501].includes(res.status)) return { status: res.status, final: res.finalUrl, hops: res.redirects.length, error: "" };
  } catch (error) {
    headError = (error as Error).message;
  }
  try {
    const res = await safeFetch(href, { timeoutMs: 10_000, maxBytes: 64 * 1024 });
    return { status: res.status, final: res.finalUrl, hops: res.redirects.length, error: "" };
  } catch (error) {
    return { status: 0, final: "", hops: 0, error: (error as Error).message || headError };
  }
}

export async function linkSections({ response, page }: LoadedPage, limit = 150): Promise<Section[]> {
  const unique = [...new Map(page.links.map((l) => [l.href, l])).values()];
  const toCheck = unique.slice(0, limit);
  const checked = await mapLimit(toCheck, 8, async (link) => ({ ...link, ...(await probeLink(link.href)) }));
  const broken = checked.filter((c) => c.status >= 400 || c.status === 0);
  // Sites that block robots (LinkedIn 999, Instagram's login wall, some 403/429) are not truly broken.
  const blockedBots = broken.filter((c) => [403, 429, 999].includes(c.status) || (isBotWall(c.href) && c.status !== 404 && c.status !== 410));
  const reallyBroken = broken.filter((c) => !blockedBots.includes(c));
  // A social site sending a checker to its login page says nothing about the link.
  const redirected = checked.filter((c) => c.hops > 0 && c.status < 400 && !isBotWall(c.href));
  const internal = unique.filter((l) => l.internal).length;
  const nofollow = unique.filter((l) => /nofollow|ugc|sponsored/.test(l.rel)).length;
  const insecure =
    new URL(response.finalUrl).protocol === "https:" ? unique.filter((l) => l.href.startsWith("http:")) : [];
  const findings: Finding[] = [
    reallyBroken.length
      ? {
          id: "broken",
          status: reallyBroken.length > 2 ? "fail" : "warn",
          title: `${plural(reallyBroken.length, "broken link")}`,
          detail: "Broken links frustrate visitors and waste the attention search engines give your site.",
          fix: "Update each link to the right address, or remove it.",
          items: reallyBroken.map((c) => `${c.status || `no answer (${c.error || "timed out"})`}  ${c.href}${c.text ? `  ("${c.text.slice(0, 60)}")` : ""}`),
        }
      : { id: "broken", status: "pass", title: `No broken links (checked ${toCheck.length})` },
  ];
  if (blockedBots.length) {
    findings.push({
      id: "blocked",
      status: "info",
      title: blockedBots.length === 1 ? "1 link to a site that blocks checkers" : `${blockedBots.length} links to sites that block checkers`,
      detail: "These sites refuse automated visitors (LinkedIn, Instagram, Facebook and some shops do), so no checker can tell whether the page exists. Open them once in a browser to be sure.",
      items: blockedBots.map((c) => `${c.status || "no answer"}  ${c.href}`),
    });
  }
  if (redirected.length) {
    findings.push({
      id: "redirects",
      status: redirected.length > 10 ? "warn" : "info",
      title: redirected.length === 1 ? "1 link goes through a redirect" : `${redirected.length} links go through a redirect`,
      detail: "They work, but each redirect adds a delay. Link straight to the final address where you can.",
      items: redirected.slice(0, 30).map((c) => `${c.href}  →  ${c.final}`),
    });
  }
  if (insecure.length) {
    findings.push({
      id: "http",
      status: "warn",
      title: `${plural(insecure.length, "link")} to http:// (not secure)`,
      fix: "Change them to https:// where the site supports it.",
      items: insecure.slice(0, 30).map((l) => l.href),
    });
  }
  if (unique.length > limit) {
    findings.push({
      id: "limit",
      status: "info",
      title: `Checked the first ${limit} of ${unique.length} links`,
    });
  }
  return [
    { id: "checks", title: "Link checks", findings },
    {
      id: "counts",
      title: "Links on this page",
      metrics: [
        { label: "Unique links", value: String(unique.length) },
        { label: "Internal", value: String(internal) },
        { label: "External", value: String(unique.length - internal) },
        { label: "Nofollow / ugc / sponsored", value: String(nofollow) },
        { label: "Broken", value: String(reallyBroken.length), status: reallyBroken.length ? "fail" : "pass" },
      ],
    },
    {
      id: "all",
      title: "Every link checked",
      table: {
        columns: ["Status", "Link", "Text", "Type"],
        rows: checked.map((c) => [
          c.status || (isBotWall(c.href) ? "blocks checkers" : "no answer"),
          c.href,
          c.text.slice(0, 80),
          `${c.internal ? "internal" : "external"}${c.rel ? ` (${c.rel})` : ""}`,
        ]),
      },
    },
  ];
}

/* -------------------------------------------------------------- redirects */

export async function redirectSections(target: string): Promise<Section[]> {
  const start = normaliseTarget(target);
  const main = await safeFetch(start, { method: "GET", maxBytes: 256 * 1024 });
  const hops = [...main.redirects.map((r) => [r.status, r.url, r.location ?? ""]), [main.status, main.finalUrl, ""]];
  const findings: Finding[] = [];
  findings.push(
    main.redirects.length === 0
      ? { id: "chain", status: "pass", title: "No redirect: the address answers directly", detail: `${main.status} ${main.statusText}` }
      : main.redirects.length === 1
        ? { id: "chain", status: "pass", title: "One redirect", detail: `${main.url} → ${main.finalUrl}` }
        : {
            id: "chain",
            status: "warn",
            title: `${main.redirects.length} redirects in a row`,
            detail: "Each hop adds a round trip (often 100 to 300 ms on phones) and can lose link value.",
            fix: `Redirect straight to the final address: ${main.finalUrl}`,
          },
  );
  const temporary = main.redirects.filter((r) => r.status === 302 || r.status === 307);
  if (temporary.length) {
    findings.push({
      id: "temporary",
      status: "warn",
      title: `${plural(temporary.length, "temporary redirect")} (302 / 307)`,
      detail: "Temporary redirects tell search engines the old address will come back, so they may keep it in results.",
      fix: "If the move is permanent, use 301 or 308.",
      items: temporary.map((r) => `${r.status}  ${r.url} → ${r.location}`),
    });
  }
  if (main.status >= 400) {
    findings.push({ id: "final", status: "fail", title: `The final address answers ${main.status} ${main.statusText}` });
  }

  // Do http / https and www / non-www all land in the same place?
  const host = start.hostname.replace(/^www\./, "");
  const variants = [`http://${host}/`, `https://${host}/`, `http://www.${host}/`, `https://www.${host}/`];
  const results = await mapLimit(variants, 4, async (v) => {
    try {
      const r = await safeFetch(v, { method: "GET", maxBytes: 64 * 1024, timeoutMs: 8000 });
      return { variant: v, final: r.finalUrl, status: r.status, hops: r.redirects.length, error: "" };
    } catch (error) {
      return { variant: v, final: "", status: 0, hops: 0, error: (error as Error).message };
    }
  });
  const reachable = results.filter((r) => r.status && r.status < 400);
  const finals = new Set(reachable.map((r) => r.final.replace(/\/$/, "")));
  findings.push(
    finals.size <= 1
      ? {
          id: "variants",
          status: "pass",
          title: "http, https, www and non-www all end at one address",
          detail: [...finals][0],
        }
      : {
          id: "variants",
          status: "fail",
          title: `The site answers at ${finals.size} different addresses`,
          detail: "Search engines may treat them as duplicate sites and split your ranking between them.",
          fix: "Pick one (usually https:// with or without www) and redirect the others to it with 301.",
          items: reachable.map((r) => `${r.variant} → ${r.final}`),
        },
  );
  const httpStays = results.find((r) => r.variant.startsWith("http://") && r.final.startsWith("http://") && r.status < 400 && r.status);
  if (httpStays) {
    findings.push({
      id: "https",
      status: "fail",
      title: "http:// doesn't redirect to https://",
      detail: `${httpStays.variant} stays on an insecure address. Browsers mark it "Not secure".`,
      fix: "Redirect every http:// request to https:// with a 301.",
    });
  }
  return [
    { id: "checks", title: "Redirect checks", findings },
    {
      id: "chain",
      title: "The path your address takes",
      table: { columns: ["Status", "Address", "Goes to"], rows: hops },
    },
    {
      id: "variants",
      title: "Address variants",
      table: {
        columns: ["Typed", "Ends at", "Status", "Redirects"],
        rows: results.map((r) => [r.variant, r.final || r.error, r.status || "—", r.hops]),
      },
    },
  ];
}

/* ------------------------------------------------------- robots and AI */


export interface RobotsData {
  url: string;
  status: number;
  body: string;
  robots: ReturnType<typeof robotsParser> | null;
}

export async function fetchRobots(target: string): Promise<RobotsData> {
  const base = normaliseTarget(target);
  const url = new URL("/robots.txt", base).toString();
  try {
    const res = await safeFetch(url, { maxBytes: 512 * 1024 });
    const isText = res.status < 400 && !/html/i.test(res.headers["content-type"] ?? "");
    return { url: res.finalUrl, status: res.status, body: isText ? res.body : "", robots: isText ? robotsParser(res.finalUrl, res.body) : null };
  } catch (error) {
    if (error instanceof FetchRefused) throw error;
    return { url, status: 0, body: "", robots: null };
  }
}

export async function robotsSections(target: string, testPath?: string): Promise<Section[]> {
  const data = await fetchRobots(target);
  const pageUrl = normaliseTarget(testPath ? new URL(testPath, normaliseTarget(target)).toString() : target).toString();
  const findings: Finding[] = [];
  if (!data.robots) {
    findings.push(
      data.status === 404 || data.status === 410
        ? {
            id: "missing",
            status: "warn",
            title: "No robots.txt",
            detail: "Everything may be crawled, which is fine, but you can't point crawlers to your sitemap or keep them out of private areas.",
            fix: "Create /robots.txt. Our Robots.txt generator writes one.",
          }
        : {
            id: "unreadable",
            status: "warn",
            title: data.status ? `robots.txt answered ${data.status}` : "robots.txt could not be read",
            detail: "A 5xx answer makes Google pause crawling the whole site until it can read the file.",
          },
    );
  } else {
    findings.push({ id: "found", status: "pass", title: `robots.txt found (${kb(Buffer.byteLength(data.body))})` });
    if (Buffer.byteLength(data.body) > 500 * 1024) {
      findings.push({ id: "size", status: "warn", title: "robots.txt is over 500 KB", detail: "Google ignores rules after the first 500 KB." });
    }
    const blockedAll = data.robots.isDisallowed(new URL("/", pageUrl).toString(), "Googlebot");
    if (blockedAll) {
      findings.push({
        id: "blocks-site",
        status: "fail",
        title: "robots.txt blocks Google from the home page",
        fix: 'Remove "Disallow: /" from the rules that apply to Googlebot (or to *).',
      });
    }
    const sitemaps = data.robots.getSitemaps();
    findings.push(
      sitemaps.length
        ? { id: "sitemap", status: "pass", title: `Points to ${plural(sitemaps.length, "sitemap")}`, items: sitemaps }
        : {
            id: "sitemap",
            status: "warn",
            title: "No sitemap listed",
            fix: "Add a line: Sitemap: https://yourdomain.com/sitemap.xml",
          },
    );
    const disallowedPage = SEARCH_BOTS.filter((b) => data.robots!.isDisallowed(pageUrl, b));
    findings.push(
      disallowedPage.length
        ? {
            id: "page",
            status: "fail",
            title: `This address is blocked for ${disallowedPage.join(", ")}`,
            detail: pageUrl,
            fix: "Change the Disallow rule if this page should appear in search.",
          }
        : { id: "page", status: "pass", title: "Search engines may crawl this address", detail: pageUrl },
    );
  }
  const sections: Section[] = [{ id: "checks", title: "robots.txt checks", findings }];
  sections.push({
    id: "bots",
    title: "Who may crawl this address",
    table: {
      columns: ["Crawler", "What it is", "Allowed"],
      rows: [
        ...SEARCH_BOTS.map((b) => [b, "Search engine", allowedLabel(data, pageUrl, b)]),
        ...AI_BOTS.map(([b, what]) => [b, what, allowedLabel(data, pageUrl, b)]),
      ],
    },
  });
  if (data.body) sections.push({ id: "file", title: "The file", code: { label: "robots.txt", text: data.body.slice(0, 20000) } });
  return sections;
}

function allowedLabel(data: RobotsData, url: string, bot: string) {
  if (!data.robots) return "Yes (no rules)";
  const allowed = data.robots.isAllowed(url, bot);
  return allowed === false ? "Blocked" : "Yes";
}

export async function aiSections(target: string): Promise<Section[]> {
  const base = normaliseTarget(target);
  const [data, llms] = await Promise.all([
    fetchRobots(target),
    safeFetch(new URL("/llms.txt", base), { maxBytes: 256 * 1024 }).catch(() => null),
  ]);
  const pageUrl = base.toString();
  const blocked = AI_BOTS.filter(([b]) => data.robots?.isAllowed(pageUrl, b) === false);
  const search = AI_BOTS.filter(([, , kind]) => kind === "search").map(([b]) => b);
  const blockedSearch = blocked.filter(([b]) => search.includes(b));
  const findings: Finding[] = [];
  findings.push(
    blockedSearch.length
      ? {
          id: "ai-search",
          status: "warn",
          title: `AI search assistants are blocked: ${blockedSearch.map(([b]) => b).join(", ")}`,
          detail: "These crawlers fetch pages to answer people's questions and link to the source. Blocking them means you won't be cited in ChatGPT, Perplexity and similar answers.",
          fix: "Allow the search and user-fetch crawlers even if you block training crawlers.",
        }
      : {
          id: "ai-search",
          status: "pass",
          title: "AI search assistants may read this site",
          detail: "ChatGPT search, Perplexity and similar assistants can fetch and cite your pages.",
        },
  );
  const training = blocked.filter(([b]) => !search.includes(b));
  findings.push({
    id: "ai-training",
    status: "info",
    title: training.length ? `Blocked for AI training: ${training.map(([b]) => b).join(", ")}` : "AI training crawlers are not blocked",
    detail: "A choice, not an error: blocking training crawlers keeps your content out of future models but does not affect search.",
  });
  const llmsOk = llms && llms.status === 200 && !/html/i.test(llms.headers["content-type"] ?? "") && llms.body.trim().startsWith("#");
  findings.push(
    llmsOk
      ? { id: "llms", status: "pass", title: "Has /llms.txt", detail: llms!.body.split("\n")[0].slice(0, 120) }
      : {
          id: "llms",
          status: "info",
          title: "No /llms.txt",
          detail: "llms.txt is a proposed plain-Markdown summary of your site for AI assistants. Optional; a few AI tools read it. Our llms.txt generator writes one.",
        },
  );
  let structured = 0;
  try {
    const res = await safeFetch(base, { maxBytes: 2 * 1024 * 1024 });
    const doc = parseDocument(res.body);
    structured = findAll((el) => el.name === "script" && /ld\+json/i.test(el.attribs.type ?? ""), doc.children).length;
    const title = findAll((el) => el.name === "title", doc.children)[0];
    findings.push(
      structured
        ? { id: "schema", status: "pass", title: `Home page has structured data (${plural(structured, "JSON-LD block")})`, detail: "Helps AI assistants state facts about you correctly." }
        : {
            id: "schema",
            status: "warn",
            title: "Home page has no structured data",
            detail: `AI assistants and search engines read schema.org data to describe businesses accurately${title ? ` ("${textContent(title).trim().slice(0, 60)}")` : ""}.`,
            fix: "Add Organization or LocalBusiness JSON-LD to the home page.",
          },
    );
  } catch {
    /* the robots check above already reports reachability */
  }
  return [
    { id: "checks", title: "AI search readiness", findings },
    {
      id: "bots",
      title: "AI crawlers",
      table: {
        columns: ["Crawler", "What it is", "Allowed"],
        rows: AI_BOTS.map(([b, what]) => [b, what, allowedLabel(data, pageUrl, b)]),
      },
    },
  ];
}

/* ---------------------------------------------------------------- sitemap */

interface SitemapEntry {
  loc: string;
  lastmod?: string;
}

export function parseSitemap(xml: string): { urls: SitemapEntry[]; children: string[] } {
  const doc = parseDocument(xml, { xmlMode: true });
  const nameIs = (n: string) => (el: { name: string }) => el.name.replace(/^.*:/, "").toLowerCase() === n;
  const get = (el: Element, n: string) => {
    const child = findAll(nameIs(n), el.children)[0];
    return child ? textContent(child).trim() : undefined;
  };
  const urls = findAll(nameIs("url"), doc.children).map((el) => ({ loc: get(el, "loc") ?? "", lastmod: get(el, "lastmod") }));
  const children = findAll(nameIs("sitemap"), doc.children)
    .map((el) => get(el, "loc") ?? "")
    .filter(Boolean);
  return { urls: urls.filter((u) => u.loc), children };
}

export async function sitemapSections(target: string): Promise<Section[]> {
  const base = normaliseTarget(target);
  let sitemapUrls: string[];
  if (/\.xml(\.gz)?$|sitemap/i.test(base.pathname)) {
    sitemapUrls = [base.toString()];
  } else {
    const robots = await fetchRobots(target);
    sitemapUrls = robots.robots?.getSitemaps() ?? [];
    if (!sitemapUrls.length) sitemapUrls = [new URL("/sitemap.xml", base).toString(), new URL("/sitemap_index.xml", base).toString()];
  }
  const findings: Finding[] = [];
  const fetched: { url: string; status: number; count: number; kind: string; bytes: number }[] = [];
  const entries: SitemapEntry[] = [];
  const queue = [...sitemapUrls];
  const seen = new Set<string>();
  while (queue.length && fetched.length < 8) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    try {
      const res = await safeFetch(url, { maxBytes: 10 * 1024 * 1024, timeoutMs: 15000 });
      if (res.status >= 400) {
        fetched.push({ url, status: res.status, count: 0, kind: "—", bytes: 0 });
        continue;
      }
      const { urls, children } = parseSitemap(res.body);
      fetched.push({ url: res.finalUrl, status: res.status, count: urls.length || children.length, kind: children.length ? "index" : "urls", bytes: res.bytes });
      entries.push(...urls);
      queue.push(...children);
      if (res.bytes >= 10 * 1024 * 1024) {
        findings.push({ id: "big", status: "info", title: `${url} is large; read the first 10 MB` });
      }
    } catch (error) {
      fetched.push({ url, status: 0, count: 0, kind: (error as Error).message, bytes: 0 });
    }
  }
  const working = fetched.filter((f) => f.status && f.status < 400 && f.count);
  if (!working.length) {
    findings.push({
      id: "none",
      status: "fail",
      title: "No working sitemap found",
      detail: `Tried: ${fetched.map((f) => f.url).join(", ")}`,
      fix: "Publish an XML sitemap at /sitemap.xml and list it in robots.txt. Most site builders and CMS plugins make one.",
    });
    return [{ id: "checks", title: "Sitemap checks", findings }];
  }
  findings.push({ id: "found", status: "pass", title: `Sitemap found: ${plural(entries.length, "address", "addresses")}`, detail: working.map((w) => w.url).join(", ") });
  const otherHost = entries.filter((e) => {
    try {
      return new URL(e.loc).hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "");
    } catch {
      return true;
    }
  });
  if (otherHost.length) {
    findings.push({
      id: "host",
      status: "warn",
      title: `${plural(otherHost.length, "address", "addresses")} on another domain`,
      fix: "A sitemap should list only its own site's pages.",
      items: otherHost.slice(0, 10).map((e) => e.loc),
    });
  }
  const mixed = entries.filter((e) => e.loc.startsWith("http:")).length;
  if (mixed && base.protocol === "https:") {
    findings.push({ id: "http", status: "warn", title: `${plural(mixed, "address", "addresses")} use http://`, fix: "List the https:// addresses." });
  }
  const badDates = entries.filter((e) => e.lastmod && Number.isNaN(Date.parse(e.lastmod)));
  if (badDates.length) {
    findings.push({ id: "lastmod", status: "warn", title: `${plural(badDates.length, "lastmod date")} not in W3C format`, fix: "Use dates like 2026-12-17 or 2026-12-17T09:30:00+01:00." });
  }
  const withDates = entries.filter((e) => e.lastmod).length;
  if (!withDates) {
    findings.push({ id: "nodates", status: "info", title: "No lastmod dates", detail: "Google uses lastmod (when it's accurate) to decide what to recrawl." });
  }
  // Spot-check 20 addresses spread across the sitemap.
  const step = Math.max(1, Math.floor(entries.length / 20));
  const sample = entries.filter((_, i) => i % step === 0).slice(0, 20);
  const spot = await mapLimit(sample, 6, async (e) => {
    try {
      const r = await safeFetch(e.loc, { method: "HEAD", timeoutMs: 8000 });
      return { loc: e.loc, status: r.status, hops: r.redirects.length };
    } catch {
      return { loc: e.loc, status: 0, hops: 0 };
    }
  });
  const bad = spot.filter((s) => s.status >= 400 || s.status === 0 || s.hops > 0);
  findings.push(
    bad.length
      ? {
          id: "spot",
          status: "warn",
          title: `${bad.length} of ${spot.length} sampled addresses redirect or fail`,
          detail: "A sitemap should list only final addresses that answer 200.",
          fix: "Remove redirected, broken and noindex pages from the sitemap.",
          items: bad.map((b) => `${b.status || "no answer"}${b.hops ? " (redirect)" : ""}  ${b.loc}`),
        }
      : { id: "spot", status: "pass", title: spot.length === 1 ? "The sampled address answers 200" : `All ${spot.length} sampled addresses answer 200` },
  );
  return [
    { id: "checks", title: "Sitemap checks", findings },
    {
      id: "files",
      title: "Sitemap files",
      table: { columns: ["File", "Status", "Type", "Entries", "Size"], rows: fetched.map((f) => [f.url, f.status || "error", f.kind, f.count, f.bytes ? kb(f.bytes) : "—"]) },
    },
    {
      id: "urls",
      title: "Addresses (first 100)",
      table: {
        columns: ["Address", "Last modified"],
        rows: entries.slice(0, 100).map((e) => [e.loc, e.lastmod ?? "—"]),
        note: entries.length > 100 ? `${entries.length.toLocaleString("en")} in total.` : undefined,
      },
    },
  ];
}
