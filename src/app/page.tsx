import { EyeOff, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { HireCta } from "@/components/chrome";
import { HeroForm } from "@/components/hero-form";
import { HeroVisual } from "@/components/hero-visual";
import { ToolGrid } from "@/components/tool-grid";
import { SITE_URL, TOOLS } from "@/lib/tools";

const FAQ: [string, string][] = [
  ["Are the tools really free?", "Yes. No account, no trial, no limit beyond a fair-use cap per minute so one visitor can't slow the site for everyone."],
  [
    "What do you do with the websites I check?",
    "We fetch the public pages you ask about, the same way a search engine does, and show you the result. We don't store reports or sell data. Text you paste into browser tools (like the word counter) never leaves your device.",
  ],
  [
    "Where do the speed scores come from?",
    "From Google Lighthouse through Google's PageSpeed Insights, plus real-visitor Core Web Vitals from the Chrome User Experience Report when Google has enough data for your site.",
  ],
  [
    "Why don't you have an article rewriter or backlink maker?",
    "Because they hurt the sites that use them. Spun articles and automated backlinks are exactly what Google's spam systems look for. Every tool here is one we'd use on our own clients' sites.",
  ],
  ["Is it open source?", "Yes, under the MIT licence. You can read the code, suggest a tool, or run your own copy."],
];

export default function Home() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "ATECH SEO Tools",
      url: SITE_URL,
      publisher: { "@type": "Organization", name: "ATECH Web Solutions", url: "https://atechwebsolutions.com", logo: `${SITE_URL}/logo.png` },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid" style={{ position: "relative" }}>
          <div>
            <div className="eyebrow">
              <Sparkles size={14} aria-hidden="true" /> Full audit + {TOOLS.length} free tools · no sign-up · no ads
            </div>
            <h1>
              See what&apos;s holding your website <span className="grad-text">back on Google</span>
            </h1>
            <p className="lede">
              One audit checks speed, search basics, broken links, security and AI search readiness, and tells you in plain words
              what to fix first.
            </p>
            <HeroForm />
            <div className="trust">
              <span>
                <Zap size={15} aria-hidden="true" /> Results in under a minute
              </span>
              <span>
                <ShieldCheck size={15} aria-hidden="true" /> Real Lighthouse data
              </span>
              <span>
                <EyeOff size={15} aria-hidden="true" /> Nothing stored
              </span>
            </div>
          </div>
          <HeroVisual />
        </div>
      </section>

      <section className="wrap" id="tools" aria-labelledby="tools-title">
        <h2 id="tools-title" className="display" style={{ fontSize: "1.8rem", margin: "0 0 1.25rem" }}>
          Every tool
        </h2>
        <ToolGrid />
      </section>

      <section className="section">
        <div className="wrap">
          <h2>Built to be useful, not to fill a list</h2>
          <div className="features">
            <div className="feature">
              <ShieldCheck aria-hidden="true" color="var(--cyan)" />
              <h3>Fixes, not just scores</h3>
              <p>Every warning says why it matters and exactly what to change, often with the code to paste.</p>
            </div>
            <div className="feature">
              <Sparkles aria-hidden="true" color="var(--cyan)" />
              <h3>Ready for AI search</h3>
              <p>Check whether ChatGPT, Perplexity and other assistants can read and cite you, and add llms.txt and schema.</p>
            </div>
            <div className="feature">
              <EyeOff aria-hidden="true" color="var(--cyan)" />
              <h3>No ads, no tracking walls</h3>
              <p>No pop-ups, no sign-up to see results, no selling your data. Share any report with a link.</p>
            </div>
            <div className="feature">
              <Zap aria-hidden="true" color="var(--cyan)" />
              <h3>Open source</h3>
              <p>MIT licensed. Read the code, suggest a tool, or run your own copy for your agency.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap" aria-labelledby="faq-title">
        <h2 id="faq-title" className="display" style={{ fontSize: "1.6rem" }}>
          Questions
        </h2>
        <div className="prose">
          {FAQ.map(([q, a]) => (
            <details key={q} className="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="wrap" style={{ marginTop: "3rem" }}>
        <HireCta />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
