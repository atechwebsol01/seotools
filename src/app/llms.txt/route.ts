import { AUDIT, CATEGORIES, SITE_URL, TOOLS } from "@/lib/tools";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    "# ATECH SEO Tools",
    "",
    "> Free, open-source SEO tools by ATECH Web Solutions (Nigeria): a full website audit plus single-purpose checkers and generators. No sign-up, no ads.",
    "",
    `- [${AUDIT.name}](${SITE_URL}/audit): ${AUDIT.short}`,
  ];
  for (const c of CATEGORIES) {
    const tools = TOOLS.filter((t) => t.category === c.id);
    if (!tools.length) continue;
    lines.push("", `## ${c.name}`, "");
    for (const t of tools) lines.push(`- [${t.name}](${SITE_URL}/tools/${t.slug}): ${t.short}`);
  }
  lines.push("", "## About", "", "- [ATECH Web Solutions](https://atechwebsolutions.com): web design, development and SEO", "");
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
