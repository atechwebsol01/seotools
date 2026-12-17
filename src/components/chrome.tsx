import Link from "next/link";
import { CATEGORIES, TOOLS } from "@/lib/tools";
import { PaletteButton } from "./palette";
import { ThemeToggle } from "./theme";

export const REPO_URL = "https://github.com/atechwebsol01/seotools";
export const ATECH_URL = "https://atechwebsolutions.com";
export const WHATSAPP_URL =
  "https://wa.me/2349067160056?text=" + encodeURIComponent("Hello ATECH, I ran your SEO tools and I'd like help fixing my website.");

function BrandMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="brand-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset=".5" stopColor="#3d47ff" />
          <stop offset="1" stopColor="#7c5cff" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#brand-g)" />
      <circle cx="28" cy="28" r="14" fill="none" stroke="#fff" strokeWidth="5" />
      <path d="M38.5 38.5 49 49" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
      <path d="m21.5 28.5 4.5 4.5 8.5-9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap bar">
        <Link href="/" className="brand" aria-label="ATECH SEO Tools, home">
          <BrandMark />
          <span>
            ATECH SEO Tools <small className="hide-sm">by ATECH Web Solutions</small>
          </span>
        </Link>
        <nav className="nav" aria-label="Main">
          <PaletteButton />
          <Link href="/#tools" className="hide-sm">
            All tools
          </Link>
          <Link href="/audit">Audit</Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const popular = ["page-speed", "meta-tags-analyzer", "broken-link-checker", "ai-crawler-checker", "ssl-checker", "schema-generator"];
  return (
    <footer className="site-footer">
      <div className="wrap cols">
        <div>
          <h4>ATECH SEO Tools</h4>
          <p style={{ margin: "0 0 0.75rem", maxWidth: "46ch" }}>
            Free, honest SEO tools: no sign-up, no ads, no spam tricks. Built and run by{" "}
            <a href={ATECH_URL}>ATECH Web Solutions</a>, who also build fast, search-friendly websites.
          </p>
          <p style={{ margin: 0 }}>
            Open source on <a href={REPO_URL}>GitHub</a> (MIT). Our crawler: <Link href="/bot">about the bot</Link>.
          </p>
        </div>
        <div>
          <h4>Popular tools</h4>
          <ul>
            {popular.map((slug) => {
              const t = TOOLS.find((x) => x.slug === slug)!;
              return (
                <li key={slug}>
                  <Link href={`/tools/${slug}`}>{t.name}</Link>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h4>Categories</h4>
          <ul>
            {CATEGORIES.filter((c) => c.id !== "audit").map((c) => (
              <li key={c.id}>
                <Link href={`/#${c.id}`}>{c.name}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="wrap" style={{ marginTop: "2rem" }}>
        © {new Date().getFullYear()} ATECH Web Solutions. Results are guidance, not guarantees: search engines decide rankings.
      </div>
    </footer>
  );
}

export function HireCta({ compact = false }: { compact?: boolean }) {
  return (
    <aside className="cta no-print" aria-label="Get help from ATECH Web Solutions">
      <div>
        <h2>{compact ? "Want these fixed for you?" : "Rather have it fixed than read about it?"}</h2>
        <p>
          ATECH Web Solutions builds and repairs websites that load fast and get found: speed, technical SEO, structured
          data and content. Send us your report and we&apos;ll tell you what it takes.
        </p>
      </div>
      <div className="row">
        <a className="btn btn-primary" href={WHATSAPP_URL} target="_blank" rel="noopener">
          Chat on WhatsApp
        </a>
        <a className="btn btn-ghost" href={ATECH_URL} target="_blank" rel="noopener">
          See our work
        </a>
      </div>
    </aside>
  );
}
