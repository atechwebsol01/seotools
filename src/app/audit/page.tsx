import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Audit } from "@/components/audit";
import { HireCta } from "@/components/chrome";
import { ToolIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Free Website SEO Audit: Speed, SEO, Links, Security",
  description:
    "Audit any website free: Lighthouse speed and Core Web Vitals, meta tags, headings, images, a 25-page crawl, broken links, robots.txt, sitemap, redirects, SSL, HTTP/2, security headers, SPF, DKIM, DMARC and AI search readiness, with fixes.",
  alternates: { canonical: "/audit" },
};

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
      <Suspense>
        <Audit />
      </Suspense>
      <div style={{ marginTop: "3rem" }}>
        <HireCta compact />
      </div>
    </div>
  );
}
