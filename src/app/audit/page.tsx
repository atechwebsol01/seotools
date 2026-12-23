import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Audit, AuditFallback } from "@/components/audit";
import { HireCta } from "@/components/chrome";
import { ToolIcon } from "@/components/icons";
import { pageMeta, PUBLISHER } from "@/lib/seo";
import { SITE_URL } from "@/lib/tools";

const DESCRIPTION = "Audit any website free in a minute: phone speed, on-page SEO, 25 crawled pages, broken links, security, AI search and email, with a fix for every problem.";

export const metadata: Metadata = pageMeta({ title: "Free Website Audit: Speed, SEO, Security & AI", description: DESCRIPTION, path: "/audit" });

const FAQ: [string, string][] = [
  ["What does the audit check?", "Speed on a phone (Google Lighthouse and real-visitor Core Web Vitals), titles, descriptions, headings, images and share tags, up to 25 pages of the site, every link on the page, robots.txt, the sitemap, redirects, the SSL certificate, security headers, AI search readiness, domain registration and email security (SPF, DKIM, DMARC)."],
  ["How long does it take?", "About a minute. The speed test is the slowest part, because Google loads your page in a real browser."],
  ["Is it really free?", "Yes. No account, no email, no limit beyond a fair-use cap per minute. Nothing is stored."],
  ["Can you fix what it finds?", "Yes. ATECH Web Solutions fixes speed, technical SEO, structured data and security for businesses in Nigeria and the UK. Send the report from the results page and we reply with what it takes and a fixed price."],
];

export default function AuditPage() {
  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> › Website audit
      </nav>
      <div className="tool-head">
        <span className="icon">
          <ToolIcon name="ScanSearch" size={26} />
        </span>
        <div>
          <h1>Full website audit</h1>
          <p>Speed, on-page SEO, 25 crawled pages, links, security, AI readiness and your domain in one report. Run it all, or pick only the parts you need. Takes about a minute.</p>
        </div>
      </div>
      <Suspense fallback={<AuditFallback />}>
        <Audit />
      </Suspense>
      <section className="section" style={{ paddingBottom: 0 }} aria-labelledby="audit-faq">
        <div className="prose">
          <h2 id="audit-faq">Questions</h2>
          {FAQ.map(([q, a]) => (
            <details key={q} className="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div style={{ marginTop: "3rem" }}>
        <HireCta compact />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Free website audit",
    url: `${SITE_URL}/audit`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    description: DESCRIPTION,
    offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" },
    isAccessibleForFree: true,
    publisher: PUBLISHER,
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "SEO Tools", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Website audit" },
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  },
];
