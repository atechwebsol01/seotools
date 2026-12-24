import { AUDIT, CATEGORIES, SITE_URL, TOOLS } from "@/lib/tools";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    "# ATECH SEO Tools",
    "",
    `> Free website audit and ${TOOLS.length} SEO tools by ATECH Web Solutions, a web studio in Lagos, Nigeria. No sign-up, no ads, nothing stored. Open source (MIT).`,
    "",
    "Who it's for: small business owners, schools and web designers who want to know why a site is slow or hard to find, and what to fix first.",
    "",
    "What it checks: speed on phones (Google Lighthouse and real-visitor Core Web Vitals), titles and descriptions, headings, images, share previews, structured data, broken links, a 25-page crawl, robots.txt, sitemaps, redirects, SSL, security headers, AI search readiness (robots rules for 17 AI crawlers, firewalls that turn them away, text that needs JavaScript, llms.txt), DNS and email security (SPF, DKIM, DMARC).",
    "",
    "How it differs: every problem comes with a plain fix; firewall and bot-check pages are recognised instead of being reported as the site; AI search crawlers are tested under their own names; it is free with no account.",
    "",
    "Price: free. Fixing the problems it finds is a paid service from ATECH Web Solutions (SEO and site speed work from €500).",
    "",
    "Contact: WhatsApp +234 906 716 0056, atechwebsitesolutions@gmail.com, https://atechwebsolutions.com",
    "",
    "## Start here",
    "",
    `- [${AUDIT.name}](${SITE_URL}/audit): ${AUDIT.short}`,
  ];
  for (const c of CATEGORIES) {
    const tools = TOOLS.filter((t) => t.category === c.id);
    if (!tools.length) continue;
    lines.push("", `## ${c.name}`, "");
    for (const t of tools) lines.push(`- [${t.name}](${SITE_URL}/tools/${t.slug}): ${t.short}`);
  }
  lines.push(
    "",
    "## About",
    "",
    "- [ATECH Web Solutions](https://atechwebsolutions.com): websites, online stores, school portals, web apps and mobile apps for clients worldwide, priced in euros",
    `- [About our crawler](${SITE_URL}/bot): the ATECH-SEOTools user agent and how to block it`,
    "- [Source code](https://github.com/atechwebsol01/seotools): MIT licence",
    "",
  );
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
