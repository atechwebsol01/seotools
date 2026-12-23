import "server-only";
import type { Finding, Section } from "@/lib/report";
import { USER_AGENT_PUBLIC } from "@/lib/bot-info";
import { FetchRefused, normaliseTarget, safeFetch } from "../safe-fetch";
import { parsePage } from "../html";
import { Blocked, plural } from "../page";
import { fetchRobots, parseSitemap, robotsAllows, type RobotsData } from "./site";
import { blockFix, blockMessage, detectBlock } from "../blocked";
import { mapLimit } from "./onpage";

/* -------------------------------------------------------------- crawling */

const NOT_PAGES = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|zip|rar|7z|gz|tar|mp4|webm|mov|avi|mp3|wav|ogg|m4a|docx?|xlsx?|pptx?|csv|txt|xml|json|css|js|mjs|map|woff2?|ttf|otf|eot|apk|exe|dmg|msi|rss|atom)$/i;
const TRACKING = /^(utm_\w+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref|_ga)$/i;
const OUR_BOT = /ATECH-SEOTools/.exec(USER_AGENT_PUBLIC)?.[0] ?? "ATECH-SEOTools";

/** The address we treat as "the same page": no #fragment, no tracking codes, no trailing slash. */
export function pageKey(input: string): string {
  const url = new URL(input);
  url.hash = "";
  for (const k of [...url.searchParams.keys()]) if (TRACKING.test(k)) url.searchParams.delete(k);
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  let path = url.pathname.replace(/\/index\.html?$/i, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  return `${url.hostname}${path}${url.search}`;
}

interface Crawled {
  url: string;
  key: string;
  depth: number;
  status: number;
  finalUrl: string;
  redirectTo?: string;
  ms: number;
  html: boolean;
  error?: string;
  title?: string;
  description?: string;
  h1s?: string[];
  words?: number;
  canonical?: string;
  noindex?: boolean;
  /** A firewall answered instead of the page. */
  blockedBy?: string;
}

async function sitemapLocs(base: URL, robots: RobotsData, max = 500): Promise<string[]> {
  const queue = robots.robots?.getSitemaps().slice(0, 5) ?? [];
  if (!queue.length) queue.push(new URL("/sitemap.xml", base).toString());
  const locs: string[] = [];
  const seen = new Set<string>();
  while (queue.length && seen.size < 6 && locs.length < max) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    try {
      const res = await safeFetch(url, { maxBytes: 5 * 1024 * 1024, timeoutMs: 10_000 });
      if (res.status >= 400) continue;
      const { urls, children } = parseSitemap(res.body);
      locs.push(...urls.map((u) => u.loc));
      queue.push(...children);
    } catch {
      /* a missing sitemap is the sitemap tool's business */
    }
  }
  return locs.slice(0, max);
}

const short = (u: string) => {
  try {
    const url = new URL(u);
    return `${url.pathname}${url.search}` || "/";
  } catch {
    return u;
  }
};

export async function crawlSections(target: string, limit = 50): Promise<Section[]> {
  const start = normaliseTarget(target);
  const deadline = Date.now() + 75_000;
  const robots = await fetchRobots(start.toString());
  const mayFetch = (u: string) => robotsAllows(robots, u, OUR_BOT) !== false;
  const googleMay = (u: string) => robotsAllows(robots, u, "Googlebot") !== false;
  if (!mayFetch(start.toString())) {
    throw new FetchRefused(`${start.hostname}'s robots.txt asks crawlers (including ours, ${OUR_BOT}) to stay out, so we don't crawl it.`);
  }
  const fromSitemap = await sitemapLocs(start, robots);
  const sitemapKeys = new Set(fromSitemap.flatMap((u) => { try { return [pageKey(u)]; } catch { return []; } }));

  const pages = new Map<string, Crawled>();
  const inlinks = new Map<string, Set<string>>();
  const blocked = new Map<string, string>();
  const queued = new Set<string>([pageKey(start.toString())]);
  const queue: { url: string; depth: number }[] = [{ url: start.toString(), depth: 0 }];
  let siteHost = start.hostname.replace(/^www\./, "");
  const same = (u: URL) => u.hostname.replace(/^www\./, "") === siteHost;
  let fetched = 0;

  const visit = async ({ url, depth }: { url: string; depth: number }) => {
    const key = pageKey(url);
    const t0 = Date.now();
    try {
      const res = await safeFetch(url, { maxBytes: 2 * 1024 * 1024, timeoutMs: 10_000 });
      const type = (res.headers["content-type"] ?? "").toLowerCase();
      const html = res.status < 400 && (!type || type.includes("html"));
      const finalKey = pageKey(res.finalUrl);
      const record: Crawled = { url, key, depth, status: res.redirects[0]?.status ?? res.status, finalUrl: res.finalUrl, ms: Date.now() - t0, html: false };
      if (finalKey !== key) {
        record.redirectTo = res.finalUrl;
        pages.set(key, record);
        if (depth === 0 && fetched === 1) siteHost = new URL(res.finalUrl).hostname.replace(/^www\./, "");
        if (pages.has(finalKey) || !same(new URL(res.finalUrl))) return;
      }
      const block = detectBlock(res.status, res.headers, res.body);
      const page: Crawled = { url: res.finalUrl, key: finalKey, depth, status: res.status, finalUrl: res.finalUrl, ms: res.waitMs, html: html && !block };
      if (block) page.blockedBy = block.by;
      pages.set(finalKey, page);
      queued.add(finalKey);
      if (block && fetched <= 1) throw new Blocked(blockMessage(new URL(res.finalUrl).host, block, res.status), blockFix(block));
      if (!page.html) return;
      const parsed = parsePage(res.body, res.finalUrl);
      page.title = parsed.titles[0] ?? "";
      page.description = parsed.descriptions[0] ?? "";
      page.h1s = parsed.headings.filter((h) => h.level === 1).map((h) => h.text);
      page.words = parsed.wordCount;
      page.canonical = parsed.canonicals[0];
      page.noindex = /noindex|none/i.test([...parsed.metaRobots, res.headers["x-robots-tag"] ?? ""].join(","));
      for (const link of parsed.links) {
        let u: URL;
        try {
          u = new URL(link.href);
        } catch {
          continue;
        }
        if (!same(u) || NOT_PAGES.test(u.pathname) || /nofollow/.test(link.rel)) continue;
        const k = pageKey(u.toString());
        if (!inlinks.has(k)) inlinks.set(k, new Set());
        inlinks.get(k)!.add(res.finalUrl);
        if (queued.has(k)) continue;
        queued.add(k);
        if (!mayFetch(u.toString())) {
          blocked.set(k, u.toString());
          continue;
        }
        queue.push({ url: u.toString(), depth: depth + 1 });
      }
    } catch (error) {
      if (error instanceof Blocked) throw error;
      pages.set(key, { url, key, depth, status: 0, finalUrl: url, ms: Date.now() - t0, html: false, error: (error as Error).message });
    }
  };

  // Breadth first, four pages at a time, until the limit or the time runs out.
  while (queue.length && fetched < limit && Date.now() < deadline) {
    const batch = queue.splice(0, Math.min(4, limit - fetched));
    fetched += batch.length;
    await Promise.all(batch.map(visit));
  }
  const finished = queue.length === 0;
  const leftOver = queue.length;

  const all = [...pages.values()];
  const ok = all.filter((p) => p.html && p.status < 300 && !p.redirectTo);
  const indexable = ok.filter((p) => !p.noindex && (!p.canonical || pageKey(p.canonical) === p.key));
  const findings: Finding[] = [];
  const from = (k: string) => {
    const set = inlinks.get(k);
    return set?.size ? ` (linked from ${short([...set][0])}${set.size > 1 ? ` and ${set.size - 1} more` : ""})` : "";
  };

  findings.push(
    finished
      ? { id: "coverage", status: "pass", title: `Crawled all ${plural(all.length, "address", "addresses")} we could reach from ${short(start.toString())}` }
      : { id: "coverage", status: "info", title: `Crawled ${plural(all.length, "address", "addresses")}; ${plural(leftOver, "more was", "more were")} found`, detail: `We stop at ${limit} pages so a check stays quick. The pages here are the ones closest to the start page.` },
  );
  const walled = all.filter((p) => p.blockedBy);
  if (walled.length) {
    findings.push({
      id: "firewall",
      status: "warn",
      title: `${plural(walled.length, "page")} answered with a ${walled[0].blockedBy === "a firewall" ? "firewall" : walled[0].blockedBy} check`,
      detail: "Part way through the crawl the site's firewall started challenging our checker. Search engines that crawl quickly can be slowed the same way.",
      items: walled.map((p) => `${p.status}  ${p.url}`),
    });
  }
  const broken = all.filter((p) => !p.blockedBy && (p.status >= 400 || p.status === 0));
  if (broken.length) {
    findings.push({
      id: "broken",
      status: "fail",
      title: `${plural(broken.length, "page")} on the site ${broken.length === 1 ? "is" : "are"} broken`,
      detail: "Links on your own site lead to these, and they answer with an error.",
      fix: "Fix the page, or update the links to point at a page that works (and redirect the old address with 301 if it moved).",
      items: broken.map((p) => `${p.status || "no answer"}  ${p.url}${from(p.key)}`),
    });
  } else {
    findings.push({ id: "broken", status: "pass", title: "No broken pages found" });
  }
  const redirects = all.filter((p) => p.redirectTo && p.depth > 0);
  if (redirects.length) {
    findings.push({
      id: "redirects",
      status: redirects.length > 3 ? "warn" : "info",
      title: `${plural(redirects.length, "internal link")} ${redirects.length === 1 ? "goes" : "go"} through a redirect`,
      detail: "Each redirect costs visitors a round trip and search engines a little crawl time.",
      fix: "Point these links straight at the final address.",
      items: redirects.map((p) => `${p.status}  ${p.url} → ${p.redirectTo}${from(p.key)}`),
    });
  }

  const missingTitle = ok.filter((p) => !p.title);
  if (missingTitle.length) findings.push({ id: "title-missing", status: "fail", title: `${plural(missingTitle.length, "page")} without a title`, fix: "Give every page its own <title>.", items: missingTitle.map((p) => p.url) });
  const dupes = (field: "title" | "description") => {
    const groups = new Map<string, Crawled[]>();
    for (const p of indexable) {
      const v = (p[field] ?? "").trim().toLowerCase();
      if (v) groups.set(v, [...(groups.get(v) ?? []), p]);
    }
    return [...groups.values()].filter((g) => g.length > 1);
  };
  const dupTitles = dupes("title");
  findings.push(
    dupTitles.length
      ? {
          id: "title-duplicate",
          status: "warn",
          title: `${plural(dupTitles.length, "title")} used on more than one page`,
          detail: "Search engines use the title to tell pages apart. Shared titles make pages compete with each other.",
          fix: "Write a title for each page that says what's on that page.",
          items: dupTitles.map((g) => `"${g[0].title}": ${g.map((p) => short(p.url)).join(", ")}`),
        }
      : { id: "title-duplicate", status: "pass", title: "Every page has its own title" },
  );
  const longTitles = ok.filter((p) => (p.title ?? "").length > 65);
  if (longTitles.length) findings.push({ id: "title-long", status: "info", title: `${plural(longTitles.length, "title")} longer than about 60 characters`, detail: "Google may cut these short in results.", items: longTitles.map((p) => `${[...p.title!].length} chars  ${short(p.url)}`) });
  const missingDesc = indexable.filter((p) => !p.description);
  if (missingDesc.length) findings.push({ id: "description-missing", status: "warn", title: `${plural(missingDesc.length, "page")} without a meta description`, fix: "Add a meta description of 70 to 160 characters to each page.", items: missingDesc.map((p) => p.url) });
  const dupDesc = dupes("description");
  findings.push(
    dupDesc.length
      ? {
          id: "description-duplicate",
          status: "warn",
          title: `${plural(dupDesc.length, "meta description")} used on more than one page`,
          fix: "Write a description for each page.",
          items: dupDesc.map((g) => `"${g[0].description!.slice(0, 80)}…": ${g.map((p) => short(p.url)).join(", ")}`),
        }
      : { id: "description-duplicate", status: missingDesc.length ? "info" : "pass", title: "No meta description is used twice" },
  );
  const noH1 = indexable.filter((p) => !p.h1s?.length);
  if (noH1.length) findings.push({ id: "h1-missing", status: "warn", title: `${plural(noH1.length, "page")} without an H1 heading`, fix: "Give each page one H1 that says what it's about.", items: noH1.map((p) => p.url) });
  const manyH1 = indexable.filter((p) => (p.h1s?.length ?? 0) > 1);
  if (manyH1.length) findings.push({ id: "h1-multiple", status: "info", title: `${plural(manyH1.length, "page")} with more than one H1`, items: manyH1.map((p) => `${p.h1s!.length} H1s  ${short(p.url)}`) });
  const thin = indexable.filter((p) => (p.words ?? 0) < 200);
  if (thin.length) findings.push({ id: "thin", status: "info", title: `${plural(thin.length, "page")} with under 200 words`, detail: "Fine for contact or legal pages. Pages you want found in search usually need more.", items: thin.map((p) => `${p.words} words  ${short(p.url)}`) });
  const noindex = ok.filter((p) => p.noindex);
  if (noindex.length) findings.push({ id: "noindex", status: "info", title: `${plural(noindex.length, "page")} marked noindex`, detail: "These won't appear in search. Check that's intended.", items: noindex.map((p) => p.url) });
  const canonicalElsewhere = ok.filter((p) => p.canonical && pageKey(p.canonical) !== p.key);
  if (canonicalElsewhere.length) findings.push({ id: "canonical", status: "info", title: `${plural(canonicalElsewhere.length, "page")} name another page as canonical`, detail: "Right for copies and variants; otherwise these pages won't rank on their own.", items: canonicalElsewhere.map((p) => `${short(p.url)} → ${p.canonical}`) });
  const slow = ok.filter((p) => p.ms > 1000);
  if (slow.length) findings.push({ id: "slow", status: "warn", title: `${plural(slow.length, "page")} slow to answer (over 1 second)`, detail: "Time the server took to start answering, measured from our server once connected.", fix: "Add page caching, or look for slow database queries on these pages.", items: slow.map((p) => `${p.ms} ms  ${short(p.url)}`) });
  const deep = indexable.filter((p) => p.depth > 3);
  if (deep.length) findings.push({ id: "deep", status: "info", title: `${plural(deep.length, "page")} more than 3 clicks from the start page`, detail: "Pages buried deep get crawled less often.", fix: "Link to important pages from the menu or from pages near the top.", items: deep.map((p) => `${p.depth} clicks  ${short(p.url)}`) });
  if (blocked.size) {
    const forGoogle = [...blocked.values()].filter((u) => !googleMay(u));
    findings.push({
      id: "robots-blocked",
      status: "info",
      title: `${plural(blocked.size, "linked page")} blocked by robots.txt`,
      detail: forGoogle.length ? "Google can't crawl these either. Fine for admin and private areas." : "Blocked for crawlers like ours, but not for Google.",
      items: [...blocked.values()].slice(0, 30),
    });
  }
  if (sitemapKeys.size) {
    const orphans = [...sitemapKeys].filter((k) => !pages.has(k) && !inlinks.has(k) && !blocked.has(k));
    if (finished && orphans.length) {
      const locs = fromSitemap.filter((u) => { try { return orphans.includes(pageKey(u)); } catch { return false; } });
      findings.push({
        id: "orphans",
        status: "warn",
        title: `${plural(orphans.length, "page")} in the sitemap that no page links to`,
        detail: "Search engines find and value pages through links. A page reachable only from the sitemap looks unimportant.",
        fix: "Link to these from a related page or the menu, or remove them from the sitemap if they're old.",
        items: locs.slice(0, 30),
      });
    }
    const notInSitemap = indexable.filter((p) => !sitemapKeys.has(p.key));
    if (notInSitemap.length) {
      findings.push({ id: "not-in-sitemap", status: "info", title: `${plural(notInSitemap.length, "page")} not in the sitemap`, fix: "Add the pages you want in search to the sitemap.", items: notInSitemap.map((p) => p.url).slice(0, 30) });
    }
  }

  const avg = ok.length ? Math.round(ok.reduce((s, p) => s + p.ms, 0) / ok.length) : 0;
  return [
    { id: "checks", title: "Site crawl", findings },
    {
      id: "summary",
      title: "Pages found",
      metrics: [
        { label: "Addresses crawled", value: String(all.length) },
        { label: "Pages that work", value: String(ok.length) },
        { label: "Redirects", value: String(all.filter((p) => p.redirectTo).length) },
        { label: "Broken", value: String(broken.length), status: broken.length ? "fail" : "pass" },
        { label: "Average server time", value: `${avg} ms`, status: avg < 600 ? "pass" : "warn" },
        { label: "In the sitemap", value: String(sitemapKeys.size) },
      ],
    },
    {
      id: "pages",
      title: "Every address crawled",
      table: {
        columns: ["Page", "Status", "Title", "Words", "H1s", "Clicks from start", "Time"],
        rows: all
          .sort((x, y) => x.depth - y.depth || x.url.localeCompare(y.url))
          .map((p) => [
            p.url,
            p.redirectTo ? `${p.status} → ${short(p.redirectTo)}` : p.status || p.error || "no answer",
            (p.title ?? "").slice(0, 70) || (p.html ? "(none)" : "—"),
            p.words ?? "—",
            p.h1s?.length ?? "—",
            p.depth,
            `${p.ms} ms`,
          ]),
      },
    },
  ];
}

/* ------------------------------------------------------- bulk status codes */

export async function bulkStatusSections(inputs: string[]): Promise<Section[]> {
  const list = [...new Set(inputs.map((u) => u.trim()).filter(Boolean))].slice(0, 50);
  if (!list.length) throw new FetchRefused("Paste at least one address, one per line.");
  const results = await mapLimit(list, 6, async (input) => {
    const t0 = Date.now();
    let url: string;
    try {
      url = normaliseTarget(input).toString();
    } catch (error) {
      return { input, url: input, first: 0, status: 0, final: "", hops: [] as { status: number; url: string }[], ms: 0, error: (error as Error).message };
    }
    try {
      let res = await safeFetch(url, { method: "HEAD", timeoutMs: 10_000 });
      if ([403, 404, 405, 501].includes(res.status)) res = await safeFetch(url, { timeoutMs: 10_000, maxBytes: 64 * 1024 });
      return { input, url, first: res.redirects[0]?.status ?? res.status, status: res.status, final: res.finalUrl, hops: res.redirects, ms: Date.now() - t0, error: "" };
    } catch (error) {
      return { input, url, first: 0, status: 0, final: "", hops: [] as { status: number; url: string }[], ms: Date.now() - t0, error: (error as Error).message };
    }
  });
  const ok = results.filter((r) => r.status >= 200 && r.status < 300 && !r.hops.length);
  const redirected = results.filter((r) => r.hops.length && r.status < 400 && r.status);
  const broken = results.filter((r) => r.status >= 400 || r.status === 0);
  const findings: Finding[] = [];
  findings.push(
    broken.length
      ? { id: "broken", status: "fail", title: `${plural(broken.length, "address", "addresses")} broken or unreachable`, fix: "Fix these pages, or redirect them (301) to the right page.", items: broken.map((r) => `${r.status || `no answer (${r.error})`}  ${r.url}`) }
      : { id: "broken", status: "pass", title: `All ${plural(results.length, "address", "addresses")} answer` },
  );
  if (redirected.length) {
    const chains = redirected.filter((r) => r.hops.length > 1);
    const temporary = redirected.filter((r) => r.hops.some((h) => h.status === 302 || h.status === 307));
    findings.push({ id: "redirects", status: "info", title: `${plural(redirected.length, "address", "addresses")} redirect`, items: redirected.map((r) => `${r.hops.map((h) => h.status).join(" → ")} → ${r.status}  ${r.url} → ${r.final}`) });
    if (chains.length) findings.push({ id: "chains", status: "warn", title: `${plural(chains.length, "redirect chain")} (more than one hop)`, fix: "Redirect straight to the final address.", items: chains.map((r) => `${r.hops.length} hops  ${r.url} → ${r.final}`) });
    if (temporary.length) findings.push({ id: "temporary", status: "warn", title: `${plural(temporary.length, "temporary redirect")} (302 / 307)`, detail: "Search engines may keep the old address in results.", fix: "Use 301 or 308 for permanent moves.", items: temporary.map((r) => r.url) });
  }
  return [
    { id: "checks", title: "Status checks", findings },
    {
      id: "summary",
      title: "Summary",
      metrics: [
        { label: "Checked", value: String(results.length) },
        { label: "OK (2xx)", value: String(ok.length), status: "pass" },
        { label: "Redirected", value: String(redirected.length) },
        { label: "Broken", value: String(broken.length), status: broken.length ? "fail" : "pass" },
      ],
    },
    {
      id: "all",
      title: "Every address",
      table: {
        columns: ["Address", "First answer", "Final answer", "Redirects", "Ends at", "Time"],
        rows: results.map((r) => [r.url, r.first || "—", r.status || r.error || "no answer", r.hops.length, r.final && r.final !== r.url ? r.final : "", `${r.ms} ms`]),
      },
    },
  ];
}
