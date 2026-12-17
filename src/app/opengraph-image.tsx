import { OG_SIZE, ogCard } from "@/og/card";
import { TOOLS } from "@/lib/tools";

export const alt = "ATECH SEO Tools: free website audit and SEO tools";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    eyebrow: "Free website audit",
    title: "See what to fix on your website",
    sub: `Speed, Google basics, broken links, security and AI search. Plus ${TOOLS.length} free tools.`,
  });
}
