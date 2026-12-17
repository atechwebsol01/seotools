import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Audit } from "@/components/audit";
import { HireCta } from "@/components/chrome";
import { ToolIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Free Website SEO Audit: Speed, SEO, Links, Security",
  description:
    "Audit any website free: Lighthouse speed and Core Web Vitals, meta tags, headings, images, broken links, robots.txt, sitemap, redirects, SSL, security headers, DNS and AI search readiness, with fixes.",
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
          <p>Sixteen checks in one report: speed, search, links, security, AI readiness and your domain. Takes about a minute.</p>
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
