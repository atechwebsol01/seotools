/**
 * Turns the raw `details` of a Lighthouse audit into lines a site owner can act
 * on ("29 KB to save: https://…/hero.webp: 1200x747 shown at 648x405"), and
 * gives each common audit a plain fix. Pure functions: no network.
 */

export interface PsiDetails {
  type?: string;
  items?: PsiItem[];
  chains?: Record<string, ChainNode>;
  data?: string;
  overallSavingsMs?: number;
}

export interface PsiItem {
  url?: string;
  wastedBytes?: number;
  wastedMs?: number;
  totalBytes?: number;
  transferSize?: number;
  reflowTime?: number;
  duration?: number;
  groupLabel?: string;
  issueType?: string;
  reason?: string;
  signal?: string;
  description?: string;
  entity?: string | { text?: string };
  mainThreadTime?: number;
  blockingTime?: number;
  node?: { nodeLabel?: string; snippet?: string; selector?: string };
  source?: { url?: string; line?: number; column?: number; type?: string } | string;
  location?: { url?: string; line?: number };
  subItems?: { items?: PsiItem[] };
  value?: { type?: string; chains?: Record<string, ChainNode>; items?: PsiItem[] };
  [key: string]: unknown;
}

interface ChainNode {
  url: string;
  transferSize?: number;
  navStartToEndTime?: number;
  children?: Record<string, ChainNode>;
}

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const ms = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`);

function sourceText(src: PsiItem["source"] | PsiItem["location"]): string {
  if (!src) return "";
  if (typeof src === "string") return src;
  if (!src.url) return "";
  // Lighthouse counts lines from 0; editors count from 1.
  return typeof src.line === "number" ? `${src.url}:${src.line + 1}` : src.url;
}

function entityName(e: PsiItem["entity"]): string {
  if (!e) return "";
  return typeof e === "string" ? e : (e.text ?? "");
}

/** The first sentence of a Lighthouse reason, without the generic advice after it. */
function shortReason(reason: string): string {
  const first = reason.split(/(?<=\.)\s/)[0] ?? reason;
  return first.replace(/\s*Use responsive images.*$/i, "").replace(/\.$/, "");
}

/** One line for one table row, or "" when the row says nothing useful. */
export function rowText(it: PsiItem): string {
  const what =
    (typeof it.url === "string" && it.url) ||
    sourceText(it.source) ||
    sourceText(it.location) ||
    it.issueType ||
    it.groupLabel ||
    entityName(it.entity) ||
    it.node?.nodeLabel ||
    it.node?.snippet ||
    it.signal ||
    "";
  if (!what) return "";
  const numbers: string[] = [];
  if (typeof it.wastedBytes === "number" && it.wastedBytes > 0) numbers.push(`${kb(it.wastedBytes)} to save`);
  if (typeof it.wastedMs === "number" && it.wastedMs > 0) numbers.push(`${ms(it.wastedMs)} to save`);
  if (!numbers.length && typeof it.totalBytes === "number" && it.totalBytes > 0) numbers.push(kb(it.totalBytes));
  if (!numbers.length && typeof it.transferSize === "number" && it.transferSize > 0) numbers.push(kb(it.transferSize));
  if (typeof it.reflowTime === "number") numbers.push(`${ms(it.reflowTime)} of forced layout`);
  if (typeof it.duration === "number" && it.groupLabel) numbers.push(ms(it.duration));
  if (typeof it.mainThreadTime === "number" && it.mainThreadTime > 0) numbers.push(`${ms(it.mainThreadTime)} of main-thread time`);
  return numbers.length ? `${numbers.join(", ")}: ${what}` : what;
}

function subText(it: PsiItem): string {
  if (it.reason) return shortReason(it.reason);
  if (it.signal) return it.signal;
  return rowText(it);
}

function walkChains(chains: Record<string, ChainNode>, depth: number, out: string[]) {
  for (const node of Object.values(chains)) {
    const facts = [node.transferSize ? kb(node.transferSize) : "", node.navStartToEndTime ? `done at ${ms(node.navStartToEndTime)}` : ""]
      .filter(Boolean)
      .join(", ");
    out.push(`${"→ ".repeat(depth)}${node.url}${facts ? ` (${facts})` : ""}`);
    if (node.children) walkChains(node.children, depth + 1, out);
  }
}

/** Up to `max` lines naming exactly what an audit found. */
export function auditItems(details: PsiDetails | undefined, max = 25): string[] {
  if (!details) return [];
  const out: string[] = [];
  if (details.chains) walkChains(details.chains, 0, out);
  for (const it of details.items ?? []) {
    // Insights put several small tables in one "list"; only the request chain and
    // plain tables say what to change.
    if (it.value) {
      if (it.value.type === "network-tree" && it.value.chains) walkChains(it.value.chains, 0, out);
      continue;
    }
    const line = rowText(it);
    const subs = (it.subItems?.items ?? []).map(subText).filter(Boolean);
    // Legacy JavaScript lists dozens of polyfills per file: one line is enough.
    const uniqueSubs = [...new Set(subs)];
    if (line) out.push(uniqueSubs.length > 3 ? `${line} (${uniqueSubs.slice(0, 4).join(", ")}…)` : line);
    if (uniqueSubs.length && uniqueSubs.length <= 3) for (const s of uniqueSubs) out.push(`   ${s}`);
  }
  return out.slice(0, max);
}

/** Plain fixes for the audits people see most. */
const FIXES: [RegExp, string][] = [
  [/^render-blocking/, "Put the CSS the first screen needs inline in the <head> (the whole stylesheet if it's small) and load the rest without blocking. Add defer to scripts in the <head>."],
  [/^(image-delivery|uses-responsive-images|modern-image-formats|uses-optimized-images|efficient-animated-content)/, "Serve each image at the size it's shown, with srcset and sizes, as WebP or AVIF. The files listed are the ones to resize or recompress."],
  [/^offscreen-images/, 'Add loading="lazy" to images below the first screen.'],
  [/^(network-dependency-tree|critical-request-chains)/, "Shorten the chain: inline small critical CSS, preload fonts and files the page finds late, and drop requests the first screen doesn't need."],
  [/^unused-javascript/, "Load only the scripts each page uses: split bundles, remove unused libraries and tags, and defer what can wait."],
  [/^unused-css-rules/, "Remove CSS no page uses, or split it so each page loads only its own styles."],
  [/^(legacy-javascript|duplicated-javascript)/, "Build for current browsers (browserslist) so the bundle stops carrying old polyfills, and remove duplicate copies of the same library."],
  [/^inspector-issues/, "Open the page in Chrome, then DevTools › Issues. A Content Security Policy issue means the policy blocked a script, style, image or connection the page tried to use: allow it in the policy or stop loading it."],
  [/^forced-reflow/, "Don't read layout (scrollY, offsetWidth, getBoundingClientRect) right after changing the page in JavaScript. Batch the reads, or read on the next animation frame."],
  [/^font-display/, "Add font-display: swap so text shows while web fonts load."],
  [/^(lcp-discovery|lcp-lazy-loaded|prioritize-lcp-image)/, 'Don\'t lazy-load the main image at the top. Put it in the HTML as an <img> with fetchpriority="high".'],
  [/^(cls-culprits|layout-shifts|unsized-images)/, "Give images, embeds and ads a width and height (or aspect-ratio) so the page doesn't jump as they load."],
  [/^(document-latency|server-response-time|redirects)/, "Make the server answer faster: page caching or a CDN, no redirects before the page, and compression."],
  [/^(third-parties|third-party)/, "Load chat widgets, analytics and ads after the page, or drop the ones you don't use."],
  [/^(cache-insight|uses-long-cache-ttl)/, "Cache images, CSS and JavaScript for a year, with a version in each file name so updates still show."],
  [/^(dom-size)/, "Simplify the page: fewer nested elements, and paginate long lists."],
  [/^(bootup-time|mainthread-work-breakdown|long-tasks)/, "Cut the JavaScript that runs on load: remove unused scripts, defer what can wait, split large bundles."],
  [/^errors-in-console/, "Open DevTools › Console on the page and fix the errors listed."],
  [/^color-contrast/, "Darken the text or lighten the background until the contrast is at least 4.5 to 1 (3 to 1 for large text)."],
  [/^(image-alt|input-image-alt)/, "Give each image alt text that says what it shows (alt=\"\" for decoration)."],
  [/^(link-name|button-name)/, "Give every link and button text, or an aria-label, that says where it goes or what it does."],
  [/^label/, "Give every form field a <label>."],
  [/^heading-order/, "Use heading levels in order (H2 under H1, H3 under H2)."],
  [/^target-size/, "Make buttons and links at least 24 px, with space between them."],
  [/^(html-has-lang|html-lang-valid)/, 'Add a valid lang attribute to <html>, e.g. lang="en-GB".'],
  [/^document-title/, "Add a <title> to the page."],
  [/^meta-description/, "Add a meta description of 70 to 160 characters."],
  [/^is-crawlable/, "Remove noindex or the robots.txt rule that blocks this page, if it should be in search."],
  [/^crawlable-anchors/, "Use real links (<a href=\"/page\">) so search engines can follow them."],
  [/^(is-on-https|redirects-http)/, "Serve every page over https and redirect http to https."],
  [/^(csp-xss|has-hsts|clickjacking|origin-isolation)/, "Set the missing security header (see the Security section of the audit for the exact line)."],
];

export function auditFix(id: string): string | undefined {
  return FIXES.find(([re]) => re.test(id))?.[1];
}
