import "server-only";
import type { Finding, Metric, Section } from "@/lib/report";
import { AI_BOTS } from "@/lib/bots";
import { blockFix, blockMessage, detectBlock } from "../blocked";
import { parsePage } from "../html";
import { plural } from "../page";
import { normaliseTarget, safeFetch, type FetchResult } from "../safe-fetch";
import { allowedLabel, fetchRobots, robotsAllows, robotsProblem } from "./site";

/**
 * Firewalls often treat AI crawlers differently from browsers (Cloudflare's "block AI
 * bots" switch, host bot checks), whatever robots.txt says. We ask for the home page
 * once under each of these names and compare the answers.
 */
const PROBES: [string, string][] = [
  ["OAI-SearchBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)"],
  ["PerplexityBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)"],
  ["GPTBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)"],
];

const ENTITY = /(Organization|Organisation|Business|Corporation|Person|Store|Service|Restaurant|Establishment|School|University|Agency|Hotel|Clinic|Dentist|Physician|Bakery|CafeOrCoffeeShop|NGO|LocalBusiness)$/;
const QUESTION = /\?\s*$|^(what|how|why|when|where|who|which|can|do|does|is|are|should|will)\b/i;

interface Node {
  type: string;
  props: Record<string, unknown>;
}

function nodesOf(value: unknown, out: Node[] = []): Node[] {
  if (Array.isArray(value)) {
    for (const v of value) nodesOf(v, out);
  } else if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const t = obj["@type"];
    for (const type of Array.isArray(t) ? t : t ? [t] : []) out.push({ type: String(type).replace(/^https?:\/\/schema\.org\//, ""), props: obj });
    for (const v of Object.values(obj)) if (v && typeof v === "object") nodesOf(v, out);
  }
  return out;
}

export async function aiSections(target: string): Promise<Section[]> {
  const base = normaliseTarget(target);
  const home = new URL("/", base).toString();
  const pageUrl = base.toString();
  const [robots, page, llms] = await Promise.all([
    fetchRobots(pageUrl),
    safeFetch(base, { maxBytes: 3 * 1024 * 1024 }),
    safeFetch(new URL("/llms.txt", base), { maxBytes: 256 * 1024, timeoutMs: 8000 }).catch(() => null),
  ]);
  // After the plain requests, one at a time: some firewalls block the whole address for
  // a moment after seeing an AI crawler's name, which would spoil the other answers.
  const probes: (FetchResult | null)[] = [];
  for (const [, ua] of PROBES) {
    probes.push(await safeFetch(home, { maxBytes: 64 * 1024, timeoutMs: 8000, headers: { "user-agent": ua } }).catch(() => null));
  }
  const findings: Finding[] = [];
  const host = new URL(page.finalUrl).host;

  // 1. Can crawlers get the page at all?
  const block = detectBlock(page.status, page.headers, page.body);
  if (block) {
    findings.push({
      id: "firewall",
      status: "fail",
      title: "AI crawlers get a security check instead of your page",
      detail: blockMessage(host, block, page.status),
      fix: blockFix(block),
    });
  }

  const ok = page.status < 400 && !block;
  if (!ok && !block) {
    findings.push({
      id: "refused",
      status: "warn",
      title: `${host} refused our checker (${page.status} ${page.statusText})`.trim(),
      detail: "We couldn't read the page, so the page checks are skipped. Sites that turn away unknown visitors from data centres often turn away AI crawlers as well.",
      fix: "If you didn't mean to block automated visitors, check your firewall or CDN rules.",
    });
  }
  // robots.txt we couldn't read says nothing about who is allowed.
  const robotsKnown = Boolean(robots.robots) || robots.status === 404 || robots.status === 410;
  if (!robotsKnown) findings.push(robotsProblem(robots));

  // 2. robots.txt rules, search assistants apart from training.
  const searchBots = AI_BOTS.filter(([, , kind]) => kind === "search");
  const blockedSearch = searchBots.filter(([b]) => robotsAllows(robots, pageUrl, b) === false);
  const blockedTraining = AI_BOTS.filter(([b, , kind]) => kind === "training" && robotsAllows(robots, pageUrl, b) === false);
  const engines = ["Googlebot", "Bingbot"].filter((b) => robotsAllows(robots, pageUrl, b) === false);
  if (engines.length) {
    findings.push({
      id: "engines",
      status: "fail",
      title: `robots.txt blocks ${engines.join(" and ")}`,
      detail: "Google's AI Overviews and Gemini answer from Google's index; ChatGPT search and Copilot lean on Bing's. Blocked here, you're missing from both.",
      fix: "Remove the Disallow rule for these crawlers (or for *) on pages you want found.",
    });
  }
  if (robotsKnown) findings.push(
    blockedSearch.length
      ? {
          id: "ai-search",
          status: blockedSearch.length === searchBots.length ? "fail" : "warn",
          title: `robots.txt blocks AI search: ${blockedSearch.map(([b]) => b).join(", ")}`,
          detail: "These crawlers fetch pages to answer people's questions and link to the source. Blocked, you won't be quoted or linked in those answers.",
          fix: "Allow the search and user crawlers, even if you block training crawlers. Our robots.txt generator has a \"search only\" setting.",
        }
      : {
          id: "ai-search",
          status: "pass",
          title: `robots.txt lets AI search crawlers in (${searchBots.length} checked)`,
          detail: "ChatGPT, Perplexity, Claude and DuckDuckGo's assistant may fetch and cite your pages.",
        },
  );
  if (robotsKnown) findings.push({
    id: "ai-training",
    status: "info",
    title: blockedTraining.length ? `Blocked for AI training: ${blockedTraining.map(([b]) => b).join(", ")}` : "AI training crawlers are not blocked",
    detail: "A choice, not an error: blocking training crawlers keeps your text out of future models and doesn't affect AI search.",
  });

  // 3. Does the firewall answer AI crawlers differently from us?
  const refused = PROBES.map(([name], i) => ({ name, res: probes[i] }))
    .filter(({ name, res }) => {
      if (!ok || robotsAllows(robots, home, name) === false) return false;
      if (!res) return true;
      return res.status >= 400 || Boolean(detectBlock(res.status, res.headers, res.body));
    })
    .map(({ name, res }) => ({ name, status: res?.status ?? 0 }));
  const refusedSearch = refused.filter((r) => r.name !== "GPTBot");
  if (refusedSearch.length) {
    findings.push({
      id: "ua-blocked",
      status: "fail",
      title: `Your firewall turns away ${refusedSearch.map((r) => r.name).join(" and ")}`,
      detail: `robots.txt allows them, but the server answered ${refusedSearch.map((r) => `${r.name} with ${r.status || "no answer"}`).join(", ")} when we used their names (a browser gets ${page.status}). Cloudflare's "Block AI bots" setting and host bot checks do this.`,
      fix: "In your CDN or firewall, allow AI search crawlers (OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot). You can still block training crawlers.",
    });
  } else if (ok) {
    findings.push({ id: "ua-blocked", status: "pass", title: "The firewall lets AI search crawlers through", detail: `We asked as ${PROBES.filter(([n]) => n !== "GPTBot").map(([n]) => n).join(" and ")}: same answer as a browser.` });
  }
  if (refused.some((r) => r.name === "GPTBot")) {
    findings.push({ id: "ua-training", status: "info", title: "The firewall turns away GPTBot (AI training)", detail: "Fine if you meant to keep your text out of model training." });
  }

  // 4. What the crawler finds on the page.
  let words = 0;
  if (ok) {
    const parsed = parsePage(page.body, page.finalUrl);
    words = parsed.wordCount;
    const robotsMeta = [...parsed.metaRobots, page.headers["x-robots-tag"] ?? ""].join(",").toLowerCase();
    if (/noindex|(^|[\s,])none([\s,]|$)/.test(robotsMeta)) {
      findings.push({ id: "noindex", status: "fail", title: "The page says noindex", detail: "Search engines, and the AI answers built on them, leave it out.", fix: "Remove noindex from the robots meta tag or X-Robots-Tag header." });
    } else if (/nosnippet|max-snippet\s*:\s*0/.test(robotsMeta)) {
      findings.push({ id: "nosnippet", status: "warn", title: "The page forbids snippets (nosnippet)", detail: "Google won't quote this page in AI Overviews or under your result.", fix: "Remove nosnippet / max-snippet:0 unless you mean it." });
    }
    const appShell = /<div[^>]+id=["'](root|app|__next|__nuxt|q-app)["'][^>]*>\s*<\/div>/i.test(page.body);
    findings.push(
      words < 80 && (appShell || parsed.scripts >= 3)
        ? {
            id: "js",
            status: "fail",
            title: `Only ${plural(words, "word")} before JavaScript runs`,
            detail: "GPTBot, ClaudeBot, PerplexityBot and most AI crawlers don't run JavaScript. They see an almost empty page and have nothing to quote.",
            fix: "Render the text on the server (server-side rendering or a static build), so it's in the HTML.",
          }
        : words < 80
          ? { id: "js", status: "warn", title: `Very little text on the page (${plural(words, "word")})`, detail: "AI answers quote plain sentences. Say what you do, for whom, where and for how much." }
          : { id: "js", status: "pass", title: `Text is in the HTML (${plural(words, "word")})`, detail: "Crawlers that don't run JavaScript can still read it." },
    );

    const nodes = parsed.jsonLd.flatMap((b) => (b.error ? [] : nodesOf(b.data)));
    const entity = nodes.find((n) => ENTITY.test(n.type));
    if (!parsed.jsonLd.length) {
      findings.push({
        id: "schema",
        status: "warn",
        title: "No structured data",
        detail: "schema.org data states facts (who you are, where, contact, prices) in a form assistants read without guessing.",
        fix: "Add Organization or LocalBusiness JSON-LD with name, url, logo, address, telephone and sameAs links. Our schema generator writes it.",
      });
    } else if (!entity) {
      findings.push({ id: "schema", status: "warn", title: `Structured data, but no business or person (${[...new Set(nodes.map((n) => n.type))].slice(0, 4).join(", ")})`, fix: "Add an Organization, LocalBusiness or Person block so assistants know who is behind the site." });
    } else {
      const missing = ["logo", "sameAs", entity.type === "Person" ? "jobTitle" : "contactPoint"].filter((p) => entity.props[p] === undefined && !(p === "contactPoint" && (entity.props.telephone || entity.props.email)));
      findings.push(
        missing.length
          ? { id: "schema", status: "pass", title: `Says who runs the site (${entity.type})`, detail: `Worth adding: ${missing.join(", ")}. sameAs links your social and directory profiles, which helps assistants match you to them.` }
          : { id: "schema", status: "pass", title: `Says who runs the site (${entity.type}, with logo, links and contact)` },
      );
    }
    const questions = parsed.headings.filter((h) => h.level >= 2 && QUESTION.test(h.text));
    const faq = nodes.some((n) => n.type === "FAQPage");
    findings.push(
      faq || questions.length >= 2
        ? { id: "answers", status: "pass", title: faq ? "Answers questions (FAQ with FAQPage data)" : `Answers questions (${plural(questions.length, "question heading")})`, detail: "Question-and-answer text is what assistants lift into their replies." }
        : {
            id: "answers",
            status: "info",
            title: "No questions answered on the page",
            detail: "People ask assistants questions. A short FAQ with the questions customers really ask (prices, area, delivery, hours) gives them answers to quote.",
            fix: "Add 4 to 8 real questions with one- or two-sentence answers, plus FAQPage JSON-LD.",
          },
    );
  }

  // 5. llms.txt
  const llmsText = llms && llms.status === 200 && !/html/i.test(llms.headers["content-type"] ?? "") && !detectBlock(llms.status, llms.headers, llms.body) ? llms.body.trim() : "";
  if (!llmsText) {
    findings.push({
      id: "llms",
      status: "info",
      title: "No /llms.txt",
      detail: "llms.txt is a short Markdown summary of your site for AI tools. Optional and young: a few tools read it. Our llms.txt generator writes one in a minute.",
    });
  } else {
    const problems = [
      !/^#\s+\S/.test(llmsText) && "doesn't start with a # title",
      !/^>\s+\S/m.test(llmsText) && "has no > summary line",
      !/\[[^\]]+\]\(https?:\/\/[^)]+\)/.test(llmsText) && "has no links to key pages",
    ].filter(Boolean) as string[];
    findings.push(
      problems.length
        ? { id: "llms", status: "warn", title: "/llms.txt is there but incomplete", detail: `It ${problems.join(", ")}.`, fix: "Start with # Site name, then a > one-line summary, then lists of [Page](https://…): what it's for." }
        : { id: "llms", status: "pass", title: "Has a well-formed /llms.txt", detail: llmsText.split("\n")[0].slice(0, 120) },
    );
  }

  // 6. Can crawlers find the rest of the site?
  const sitemaps = robots.robots?.getSitemaps() ?? [];
  findings.push(
    sitemaps.length
      ? { id: "sitemap", status: "pass", title: "robots.txt lists a sitemap", detail: "Bing (behind ChatGPT search and Copilot) and other crawlers find new pages from it." }
      : robotsKnown
        ? { id: "sitemap", status: "info", title: "robots.txt doesn't list a sitemap", fix: `Add: Sitemap: ${new URL("/sitemap.xml", base).toString()}` }
        : { id: "sitemap", status: "info", title: "Couldn't see whether robots.txt lists a sitemap" },
  );

  const metrics: Metric[] = [
    { label: "AI search crawlers allowed", value: robotsKnown ? `${searchBots.length - blockedSearch.length} of ${searchBots.length}` : "—", status: robotsKnown ? (blockedSearch.length ? "warn" : "pass") : undefined },
    { label: "Training crawlers blocked", value: robotsKnown ? String(blockedTraining.length) : "—" },
    { label: "Words without JavaScript", value: ok ? words.toLocaleString("en") : "—", status: ok ? (words < 80 ? "fail" : "pass") : undefined },
    { label: "llms.txt", value: llmsText ? "Yes" : "No" },
  ];
  const probed = new Map(PROBES.map(([name], i) => [name, probes[i]]));
  return [
    { id: "summary", title: "AI search readiness", metrics },
    { id: "checks", title: "Checks", findings },
    {
      id: "bots",
      title: "AI crawlers",
      table: {
        columns: ["Crawler", "What it is", "robots.txt", "Firewall"],
        rows: AI_BOTS.map(([b, what]) => {
          const res = probed.get(b);
          const wall = !probed.has(b) ? "not tested" : !res ? "no answer" : res.status >= 400 || detectBlock(res.status, res.headers, res.body) ? `refused (${res.status})` : `lets in (${res.status})`;
          return [b, what, allowedLabel(robots, pageUrl, b), wall];
        }),
      },
    },
  ];
}
