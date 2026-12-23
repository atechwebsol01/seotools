/**
 * Firewalls and bot checks (Cloudflare, Imunify360, Sucuri...) answer an automated
 * visitor with a small "checking your browser" page instead of the real one. Reading
 * that page as if it were the site gives nonsense ("title is short", "no H1"), so
 * every check that reads a page asks here first.
 */

export interface Block {
  /** Who is in the way, as people know it: "Cloudflare", "Imunify360"... */
  by: string;
  /** The page title the firewall showed, when it had one. */
  title?: string;
}

type Headers = Record<string, string>;

const TITLE = /<title[^>]*>([^<]{0,120})<\/title>/i;

/**
 * Body patterns. "sure" ones are titles only a challenge page has; the rest also turn
 * up in normal pages (Cloudflare adds its challenge-platform script to ordinary pages,
 * security plugins leave their names in comments), so they count only on an error
 * status or a tiny page.
 */
const BODY: [RegExp, string, "sure" | "weak"][] = [
  [/<title[^>]*>\s*One moment, please/i, "Imunify360", "sure"],
  [/<title[^>]*>\s*(Just a moment\.\.\.|Attention Required! \| Cloudflare)/i, "Cloudflare", "sure"],
  [/<title[^>]*>\s*Vercel Security Checkpoint/i, "Vercel", "sure"],
  [/<title[^>]*>\s*Sucuri WebSite Firewall/i, "Sucuri", "sure"],
  [/imunify360|i360[-_]?captcha/i, "Imunify360", "weak"],
  [/\/cdn-cgi\/challenge-platform\//i, "Cloudflare", "weak"],
  [/Sucuri WebSite Firewall|sucuri\.net\/privacy-policy/i, "Sucuri", "weak"],
  [/_Incapsula_Resource|Incapsula incident ID/i, "Imperva", "weak"],
  [/captcha-delivery\.com/i, "DataDome", "weak"],
  [/px-captcha|_pxCaptcha/i, "HUMAN (PerimeterX)", "weak"],
  [/awswaf|aws-waf-token/i, "AWS WAF", "weak"],
  [/\/\.well-known\/sgcaptcha|sgcaptcha/i, "SiteGround", "weak"],
  [/access to this site has been limited by the site owner/i, "Wordfence", "weak"],
  [/DDoS-Guard/i, "DDoS-Guard", "weak"],
  [/<title[^>]*>\s*Access Denied<\/title>[\s\S]{0,2000}Reference\s*#/i, "Akamai", "weak"],
  [/<title[^>]*>\s*(Access denied|Security check|Checking your browser|Bot verification|Are you a robot|Human verification|Please wait)/i, "a firewall", "weak"],
];

/** The firewall or bot check that answered instead of the page, or null for a real answer. */
export function detectBlock(status: number, headers: Headers, body: string): Block | null {
  const title = TITLE.exec(body.slice(0, 20_000))?.[1]?.trim() || undefined;
  if ((headers["cf-mitigated"] ?? "").toLowerCase() === "challenge") return { by: "Cloudflare", title };
  if (headers["x-amzn-waf-action"]) return { by: "AWS WAF", title };
  if (headers["x-sucuri-block"]) return { by: "Sucuri", title };
  if (headers["x-datadome"] && status >= 400) return { by: "DataDome", title };
  if (body.length > 250_000) return null;
  const head = body.slice(0, 60_000);
  const suspicious = status === 403 || status === 429 || status === 503 || (status >= 400 && body.length < 30_000) || body.length < 12_000;
  for (const [pattern, by, strength] of BODY) {
    if (strength === "weak" && !suspicious) continue;
    if (pattern.test(head)) return { by, title };
  }
  if (status === 403 && /cloudflare/i.test(headers["server"] ?? "") && /cloudflare/i.test(head)) return { by: "Cloudflare", title };
  return null;
}

/** One plain sentence about the block, for an error box or a finding. */
export function blockMessage(host: string, block: Block, status: number): string {
  const page = block.title ? ` ("${block.title}")` : "";
  return `${host} showed our checker a ${block.by === "a firewall" ? "firewall" : block.by} security check${page} instead of the page (status ${status}). Search engines, AI crawlers and link previews on WhatsApp, Facebook and LinkedIn may be stopped the same way.`;
}

/** What the site owner can do about it, per firewall. */
export function blockFix(block: Block): string {
  switch (block.by) {
    case "Imunify360":
      return "Ask your host to stop Imunify360's bot check (WebShield / anti-bot) from challenging search engines and link-preview bots: facebookexternalhit, WhatsApp, LinkedInBot, Twitterbot, Googlebot, Bingbot. On cPanel hosting it's a support ticket; they whitelist the bots or turn the check off for your domain.";
    case "Cloudflare":
      return "In Cloudflare, check Security → Bots and WAF rules: keep \"Verified bots\" allowed, and make sure Bot Fight Mode or a custom rule isn't challenging link-preview bots (facebookexternalhit, WhatsApp, LinkedInBot) and search engines.";
    case "SiteGround":
      return "SiteGround's anti-bot check (sgcaptcha) is challenging automated visitors. Ask SiteGround support to whitelist search engines and link-preview bots for your site.";
    case "Wordfence":
      return "In Wordfence → Firewall → Rate Limiting, make sure verified crawlers are allowed and the rules aren't blocking link-preview bots.";
    default:
      return `Check ${block.by === "a firewall" ? "your firewall" : block.by}'s bot settings: search engines and link-preview bots (facebookexternalhit, WhatsApp, LinkedInBot, Twitterbot) should get the real page.`;
  }
}
