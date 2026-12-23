import type { Metadata } from "next";
import Link from "next/link";
import { USER_AGENT_PUBLIC } from "@/lib/bot-info";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "About our crawler (ATECH-SEOTools bot)",
  description: "What the ATECH-SEOTools crawler is, when it visits your site, what it fetches, and how to block it in robots.txt.",
  path: "/bot",
});

export default function BotPage() {
  return (
    <div className="wrap prose" style={{ paddingTop: "2rem" }}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> › About our crawler
      </nav>
      <h1>About the ATECH-SEOTools crawler</h1>
      <p>
        If you saw this user agent in your logs, someone used <Link href="/">ATECH SEO Tools</Link> to check your website:
      </p>
      <pre className="code" style={{ whiteSpace: "pre-wrap" }}>
        {USER_AGENT_PUBLIC}
      </pre>
      <h2>What it does</h2>
      <p>
        It only visits when a person runs a check, and only fetches what that check needs: the page they entered, the
        files and links on it (to check they work), robots.txt, the sitemap and a few sample addresses from it. It
        doesn&apos;t fill in forms or log in, and it never contacts private network addresses.
      </p>
      <p>
        When someone runs the site crawl or the full audit, it also follows links from that page to other pages on the
        same site: at most 50 pages, four at a time, and never an address your robots.txt closes to ATECH-SEOTools.
      </p>
      <p>
        The AI search check also asks for your home page once under the names of three AI crawlers (OAI-SearchBot,
        PerplexityBot and GPTBot), to see whether a firewall treats them differently from a browser. Those requests come
        from the same server as the rest.
      </p>
      <p>
        Each check is limited in size and time, and every visitor is limited to a small number of checks a minute.
      </p>
      <h2>How to block it</h2>
      <p>The site crawl obeys robots.txt. Add this to stop it:</p>
      <pre className="code">{"User-agent: ATECH-SEOTools\nDisallow: /"}</pre>
      <p>To stop single-page checks as well, block the user agent on your server.</p>
      <h2>Contact</h2>
      <p>
        Questions or problems: <a href="https://atechwebsolutions.com">ATECH Web Solutions</a>.
      </p>
    </div>
  );
}
