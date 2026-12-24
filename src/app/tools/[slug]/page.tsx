import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HireCta } from "@/components/chrome";
import { ToolIcon } from "@/components/icons";
import { BulkStatus } from "@/components/tools/bulk-status";
import { LlmsTxtGenerator } from "@/components/tools/llms-generator";
import { MetaTagGenerator } from "@/components/tools/meta-tag-generator";
import { RobotsTxtGenerator } from "@/components/tools/robots-generator";
import { SchemaGenerator } from "@/components/tools/schema-generator";
import { SerpPreviewTool } from "@/components/tools/serp-preview";
import { WordCounter } from "@/components/tools/word-counter";
import { UrlTool, UrlToolFallback } from "@/components/url-tool";
import { pageMeta, PUBLISHER } from "@/lib/seo";
import { AUDIT, CATEGORIES, SITE_URL, TOOLS, toolBySlug } from "@/lib/tools";

export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: PageProps<"/tools/[slug]">): Promise<Metadata> {
  const tool = toolBySlug((await params).slug);
  if (!tool) return {};
  return pageMeta({ title: tool.seoTitle, description: tool.seoDescription, path: `/tools/${tool.slug}` });
}

const CLIENT_TOOLS: Record<string, () => React.ReactNode> = {
  "word-counter": () => <WordCounter />,
  "serp-preview": () => <SerpPreviewTool />,
  "meta-tag-generator": () => <MetaTagGenerator />,
  "robots-txt-generator": () => <RobotsTxtGenerator />,
  "schema-generator": () => <SchemaGenerator />,
  "llms-txt-generator": () => <LlmsTxtGenerator />,
};

const WAITING: Record<string, string> = {
  "page-speed": "Running Lighthouse through Google PageSpeed Insights (usually 15 to 40 seconds)",
  "broken-link-checker": "Following every link on the page",
  "sitemap-validator": "Reading the sitemap and spot-checking addresses",
  "image-seo-checker": "Weighing the images",
  "site-crawler": "Following links across the site, a few pages at a time (up to a minute)",
  "email-security-checker": "Reading SPF, DKIM, DMARC and MTA-STS records",
  "tech-stack-checker": "Reading the page, headers and cookies",
  "mixed-content-checker": "Listing every file the page loads",
};

export default async function ToolPage({ params }: PageProps<"/tools/[slug]">) {
  const tool = toolBySlug((await params).slug);
  if (!tool) notFound();
  const category = CATEGORIES.find((c) => c.id === tool.category)!;
  const related = tool.related
    .map((slug) => (slug === AUDIT.slug ? { href: "/audit", name: AUDIT.name, short: AUDIT.short, icon: "ScanSearch" } : (() => {
      const t = toolBySlug(slug);
      return t ? { href: `/tools/${t.slug}`, name: t.name, short: t.short, icon: t.icon } : null;
    })()))
    .filter((x): x is { href: string; name: string; short: string; icon: string } => x !== null);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: tool.name,
      applicationCategory: "WebApplication",
      operatingSystem: "Any",
      url: `${SITE_URL}/tools/${tool.slug}`,
      description: tool.seoDescription,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      isAccessibleForFree: true,
      publisher: PUBLISHER,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "SEO Tools", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: category.name, item: `${SITE_URL}/#${category.id}` },
        { "@type": "ListItem", position: 3, name: tool.name },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: tool.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> › <Link href={`/#${category.id}`}>{category.name}</Link> › {tool.name}
      </nav>
      <div className="tool-head">
        <span className="icon">
          <ToolIcon name={tool.icon} size={26} />
        </span>
        <div>
          <h1>{tool.name}</h1>
          <p>{tool.short}</p>
        </div>
      </div>

      {tool.input === "urls" ? (
        <BulkStatus />
      ) : tool.server ? (
        <Suspense
          fallback={
            <UrlToolFallback
              slug={tool.slug}
              placeholder={tool.placeholder ?? (tool.input === "domain" ? "example.com" : "example.com or a full page address")}
              strategies={tool.slug === "page-speed"}
            />
          }
        >
          <UrlTool
            slug={tool.slug}
            name={tool.name}
            placeholder={tool.placeholder ?? (tool.input === "domain" ? "example.com" : "example.com or a full page address")}
            waiting={WAITING[tool.slug]}
            strategies={tool.slug === "page-speed"}
          />
        </Suspense>
      ) : (
        CLIENT_TOOLS[tool.slug]?.()
      )}

      <section className="section" style={{ paddingBottom: 0 }}>
        <div className="two-col" style={{ alignItems: "start" }}>
          <div className="prose">
            <h2>About this tool</h2>
            {tool.about.map((p) => (
              <p key={p.slice(0, 40)}>{p}</p>
            ))}
          </div>
          <div className="prose">
            <h2>Questions</h2>
            {tool.faq.map(([q, a]) => (
              <details key={q} className="faq">
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section" aria-labelledby="related">
          <h2 id="related">Related tools</h2>
          <div className="grid">
            {related.map((r) => (
              <Link key={r.href} href={r.href} className="tile">
                <span className="icon">
                  <ToolIcon name={r.icon} />
                </span>
                <h3>{r.name}</h3>
                <p>{r.short}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <HireCta compact />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
