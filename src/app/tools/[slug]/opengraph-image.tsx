import { OG_SIZE, ogCard } from "@/og/card";
import { CATEGORIES, TOOLS, toolBySlug } from "@/lib/tools";

export const alt = "ATECH SEO Tools";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const tool = toolBySlug((await params).slug);
  const category = CATEGORIES.find((c) => c.id === tool?.category)?.name ?? "SEO";
  return ogCard({
    eyebrow: `${category} · free tool`,
    title: tool?.name ?? "Free SEO tools",
    sub: tool?.short ?? "No sign-up, no ads.",
  });
}
