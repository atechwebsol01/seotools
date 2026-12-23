/** Every tool on the site: what it's called, where it lives, and the text on its page. */

export type Category = "audit" | "on-page" | "crawl" | "ai" | "technical" | "domain" | "generators" | "content";

export const CATEGORIES: { id: Category; name: string; blurb: string }[] = [
  { id: "audit", name: "Audit", blurb: "The full picture: speed, search, security." },
  { id: "on-page", name: "On-page", blurb: "What search engines read on each page." },
  { id: "crawl", name: "Crawl & index", blurb: "Can search engines find and reach your pages?" },
  { id: "ai", name: "AI search", blurb: "Be found and cited by AI assistants." },
  { id: "technical", name: "Technical", blurb: "Server, headers, certificates." },
  { id: "domain", name: "Domain & email", blurb: "Registration, DNS and email delivery." },
  { id: "content", name: "Content", blurb: "Words, keywords and readability." },
  { id: "generators", name: "Generators", blurb: "Write the code for you." },
];

export type Input = "url" | "domain" | "urls" | "none";

export interface Tool {
  slug: string;
  name: string;
  category: Category;
  /** One line for the tile. */
  short: string;
  /** For <title> and the meta description. */
  seoTitle: string;
  seoDescription: string;
  input: Input;
  /** Runs on our server (true) or entirely in the browser (false). */
  server: boolean;
  icon: string;
  placeholder?: string;
  about: string[];
  faq: [string, string][];
  related: string[];
}

export const TOOLS: Tool[] = [
  {
    slug: "page-speed",
    name: "Page speed & Core Web Vitals",
    category: "audit",
    short: "Lighthouse scores, real-visitor Core Web Vitals and the biggest speed wins.",
    seoTitle: "Page Speed Test & Core Web Vitals Checker",
    seoDescription:
      "Free page speed test: Lighthouse performance, accessibility and SEO scores, real-user Core Web Vitals (LCP, INP, CLS) and the fixes that save the most time.",
    input: "url",
    server: true,
    icon: "Gauge",
    about: [
      "This test runs Google Lighthouse on your page through Google's PageSpeed Insights, on a simulated mid-range phone (or a desktop), and adds Core Web Vitals measured from real Chrome visitors over the last 28 days when Google has enough data for your site.",
      "Real-visitor data is what Google uses in ranking. The lab test is what you use to find the cause: the \"biggest speed wins\" are sorted by how much time each fix would save.",
    ],
    faq: [
      [
        "What are Core Web Vitals?",
        "Three measurements of how a page feels: Largest Contentful Paint (LCP, how fast the main content appears; good is under 2.5 s), Interaction to Next Paint (INP, how fast the page reacts to taps; good is under 200 ms) and Cumulative Layout Shift (CLS, how much things jump around; good is under 0.1).",
      ],
      [
        "Why is my score different each time?",
        "Lab tests vary a few points with network and server load. Compare trends, not single runs, and trust the real-visitor numbers when they're available.",
      ],
      [
        "Why test on mobile?",
        "Google indexes and ranks the mobile version of your pages, and most visitors in Nigeria and much of the world browse on phones over mobile data.",
      ],
    ],
    related: ["image-seo-checker", "http-header-checker", "website-audit"],
  },
  {
    slug: "meta-tags-analyzer",
    name: "Meta tags analyzer",
    category: "on-page",
    short: "Title, description, canonical, robots and viewport, with a Google preview.",
    seoTitle: "Meta Tags Analyzer: Check Title, Description & Canonical",
    seoDescription:
      "Check any page's title, meta description, canonical, robots and viewport tags, see how it may look on Google, and get plain-English fixes.",
    input: "url",
    server: true,
    icon: "Tags",
    about: [
      "Meta tags sit in a page's <head> and tell search engines what the page is, which address is the main one, and whether to show it at all. The title and description are also your advert in search results: they decide whether people click.",
      "We read the live page the way a search engine does and check each tag against current guidance, then show how the result may look on Google.",
    ],
    faq: [
      ["How long should a title be?", "About 30 to 60 characters. Google cuts titles by width (about 600 pixels), so put the words that matter first."],
      ["Does the meta description affect ranking?", "Not directly, but it affects how many people click your result, and Google often shows it as the snippet."],
      ["What is a canonical link?", "A tag that names the main address of a page when the same content is reachable at several addresses, so search engines combine their signals instead of splitting them."],
    ],
    related: ["serp-preview", "meta-tag-generator", "open-graph-checker"],
  },
  {
    slug: "heading-checker",
    name: "Heading structure checker",
    category: "on-page",
    short: "H1 to H6 outline, missing H1, skipped levels and empty headings.",
    seoTitle: "Heading Checker: H1-H6 Structure & Outline",
    seoDescription: "See any page's heading outline (H1 to H6), and find a missing H1, skipped levels and empty headings that confuse readers and search engines.",
    input: "url",
    server: true,
    icon: "Heading",
    about: [
      "Headings are the table of contents of a page. Search engines use them to understand the topics a page covers, and screen-reader users jump between them to find what they need.",
      "A good page has one H1 that says what it's about, then H2s for the main sections and H3s inside those, without skipping levels.",
    ],
    faq: [
      ["Can a page have more than one H1?", "HTML allows it and Google copes, but one clear H1 is easier for people and assistive technology."],
      ["Should my H1 match my title?", "They should agree on the topic. The title is written for search results, the H1 for people already on the page, so they can differ in wording."],
    ],
    related: ["meta-tags-analyzer", "keyword-density-checker", "website-audit"],
  },
  {
    slug: "image-seo-checker",
    name: "Image SEO checker",
    category: "on-page",
    short: "Missing alt text, heavy images, old formats, layout shift and broken images.",
    seoTitle: "Image SEO Checker: Alt Text, Size & Format",
    seoDescription: "Find images without alt text, images over 200 KB, JPEG/PNG that should be WebP or AVIF, missing width and height, and broken images on any page.",
    input: "url",
    server: true,
    icon: "Image",
    about: [
      "Images are usually most of a page's weight, so they're the first place to look when a page is slow. They also bring visitors through Google Images when their alt text says what they show.",
      "We list every image on the page, weigh up to 30 of them, and flag what to fix first.",
    ],
    faq: [
      ["What makes good alt text?", "A short description of what the image shows and why it's there: \"Adire indigo fabric drying on a line\", not \"image1\" or a list of keywords."],
      ["Which image format should I use?", "WebP or AVIF for photos and most graphics, SVG for logos and icons. Every current browser supports them."],
    ],
    related: ["page-speed", "heading-checker", "website-audit"],
  },
  {
    slug: "open-graph-checker",
    name: "Social share preview",
    category: "on-page",
    short: "How your link looks on WhatsApp, Facebook, X and LinkedIn, with tag checks.",
    seoTitle: "Open Graph Checker & Social Share Preview",
    seoDescription: "Preview how a link appears when shared on WhatsApp, Facebook, X and LinkedIn, and check its Open Graph and Twitter card tags and share image.",
    input: "url",
    server: true,
    icon: "Share2",
    about: [
      "When someone shares your link, apps read the page's Open Graph tags to build the card: headline, short description and picture. Without them, you get a bare link that few people tap.",
      "We read the tags, check that the share image loads and isn't too heavy for WhatsApp, and show a preview.",
    ],
    faq: [
      ["What size should the share image be?", "1200 x 630 pixels, JPEG or PNG, under 300 KB so WhatsApp shows it."],
      ["I fixed my tags but the old card still shows", "Apps cache cards. Facebook's Sharing Debugger and LinkedIn's Post Inspector can refresh them; WhatsApp refreshes on its own after a while."],
    ],
    related: ["meta-tags-analyzer", "structured-data-checker", "meta-tag-generator"],
  },
  {
    slug: "structured-data-checker",
    name: "Structured data checker",
    category: "on-page",
    short: "Finds schema.org JSON-LD, checks it parses and has the key properties.",
    seoTitle: "Structured Data Checker: Schema.org JSON-LD Validator",
    seoDescription: "Extract and check a page's schema.org structured data (JSON-LD and microdata): syntax errors and missing properties for rich results.",
    input: "url",
    server: true,
    icon: "Braces",
    about: [
      "Structured data is a small block of code that states facts about a page in a form machines can't misread: this is a product, it costs ₦25,000, it's in stock, it has 4.6 stars. Google uses it for rich results, and AI assistants use it to describe you correctly.",
      "We find every JSON-LD block and microdata item on the page, check that it parses, and check the properties Google needs for common types.",
    ],
    faq: [
      ["Which format should I use?", "JSON-LD. It sits in one <script> block, separate from your HTML, and it's what Google recommends."],
      ["Does structured data improve ranking?", "Not directly. It makes your result eligible for rich features (stars, prices, FAQs, breadcrumbs) that get more clicks."],
    ],
    related: ["schema-generator", "open-graph-checker", "ai-crawler-checker"],
  },
  {
    slug: "broken-link-checker",
    name: "Broken link checker",
    category: "crawl",
    short: "Checks every link on a page: broken, redirected, insecure.",
    seoTitle: "Broken Link Checker: Find Dead Links on Any Page",
    seoDescription: "Check up to 150 links on a page for 404s, server errors, redirects and insecure http:// links, with the link text so you can find them.",
    input: "url",
    server: true,
    icon: "Unlink",
    about: [
      "Broken links send visitors to error pages and waste the attention search engines give your site. They creep in as pages move and other sites close.",
      "We follow every link on the page (up to 150), and separate truly broken links from sites that simply refuse automated checks.",
    ],
    faq: [
      ["Why does a working link show as refused?", "Some sites (LinkedIn, Instagram, some shops) block automated visitors. Those are listed separately so you can check them by hand."],
      ["Do broken outbound links hurt SEO?", "A few won't, but many suggest a neglected page and a poor experience. Fix the ones on your important pages first."],
    ],
    related: ["site-crawler", "redirect-checker", "sitemap-validator"],
  },
  {
    slug: "site-crawler",
    name: "Site crawler",
    category: "crawl",
    short: "Follows your links across up to 50 pages: broken pages, duplicate titles, orphans.",
    seoTitle: "Free Site Crawler: Find Broken Pages & Duplicate Titles",
    seoDescription:
      "Crawl up to 50 pages of your website like a search engine: broken pages, redirects, missing or duplicate titles and descriptions, missing H1s, thin pages and pages no link points to.",
    input: "url",
    server: true,
    icon: "Workflow",
    about: [
      "Search engines find your pages by following links, one after another. This tool does the same from the address you enter, up to 50 pages, and checks every page it reaches.",
      "You get the problems that only show across a whole site: two pages with the same title, pages that link to a page that's gone, pages buried many clicks deep, and pages in your sitemap that nothing links to. It obeys your robots.txt.",
    ],
    faq: [
      ["Why only 50 pages?", "To keep each check quick and gentle on your server. The pages nearest your home page are crawled first, and those matter most."],
      ["What is an orphan page?", "A page listed in your sitemap that no other page links to. Search engines find it, but treat it as unimportant because your own site doesn't point to it."],
      ["Will it slow my site down?", "No. It fetches four pages at a time, once, and stops at 50."],
    ],
    related: ["broken-link-checker", "sitemap-validator", "website-audit"],
  },
  {
    slug: "bulk-status-checker",
    name: "Bulk HTTP status checker",
    category: "crawl",
    short: "Paste up to 50 addresses: status code, redirects and where each one ends.",
    seoTitle: "Bulk HTTP Status Code Checker (up to 50 URLs)",
    seoDescription:
      "Check the HTTP status of up to 50 URLs at once: 200, 301, 302, 404 or 500, every redirect hop, the final address and the response time.",
    input: "urls",
    server: true,
    icon: "ListChecks",
    about: [
      "Paste a list of addresses, one per line, and see what each one answers: 200 (fine), 301 or 302 (redirects, with every hop), 404 (gone) or 5xx (server error).",
      "Useful after moving a site or changing addresses: paste the old addresses and make sure each one redirects once, permanently, to the right new page.",
    ],
    faq: [
      ["What's the difference between 301 and 302?", "301 is a permanent move: search engines pass the old address's ranking to the new one. 302 is temporary: they may keep showing the old address."],
      ["Can I check more than 50?", "Run the list in batches of 50. The limit keeps each check quick for everyone."],
    ],
    related: ["redirect-checker", "site-crawler", "broken-link-checker"],
  },
  {
    slug: "redirect-checker",
    name: "Redirect checker",
    category: "crawl",
    short: "Redirect chains, 301 vs 302, and whether http/https and www agree.",
    seoTitle: "Redirect Checker: 301, 302 & Redirect Chains",
    seoDescription: "Trace every redirect from an address to its final page, spot chains and temporary redirects, and check that http, https, www and non-www all end in one place.",
    input: "url",
    server: true,
    icon: "Route",
    about: [
      "Redirects send visitors and search engines from an old address to a new one. Each extra hop costs time, and the wrong type (302 instead of 301) can keep the old address in search results.",
      "We trace the path from the address you enter, then try the four common variants of your domain (http and https, with and without www) to make sure they all end at one address.",
    ],
    faq: [
      ["301 or 302?", "301 (or 308) for a permanent move: search engines transfer the old address's signals to the new one. 302 (or 307) only for something temporary."],
      ["Why do www and non-www matter?", "To a search engine they're different sites. If both answer with content, your ranking signals are split between them."],
    ],
    related: ["broken-link-checker", "ssl-checker", "http-header-checker"],
  },
  {
    slug: "robots-txt-tester",
    name: "Robots.txt tester",
    category: "crawl",
    short: "Reads robots.txt and shows which search and AI crawlers may visit an address.",
    seoTitle: "Robots.txt Tester & Validator",
    seoDescription: "Fetch and test a site's robots.txt: is a page blocked for Googlebot or Bingbot, which AI crawlers are allowed, and are sitemaps listed?",
    input: "url",
    server: true,
    icon: "Bot",
    placeholder: "example.com/some/page",
    about: [
      "robots.txt is a small file at the root of a site that tells crawlers where they may go. One wrong line can hide a whole site from Google.",
      "Enter any address on a site: we read its robots.txt with the same matching rules Google uses and show, crawler by crawler, whether that address may be crawled.",
    ],
    faq: [
      ["Does robots.txt stop a page appearing in Google?", "Not reliably: a blocked page can still be listed if other sites link to it. Use a noindex tag to keep a page out of results, and don't block it in robots.txt, or Google can't see the noindex."],
      ["Should I block AI crawlers?", "It's a business choice. Blocking training crawlers keeps your content out of future models; blocking AI search crawlers also stops assistants citing and linking to you."],
    ],
    related: ["robots-txt-generator", "ai-crawler-checker", "sitemap-validator"],
  },
  {
    slug: "sitemap-validator",
    name: "XML sitemap validator",
    category: "crawl",
    short: "Finds your sitemap, counts addresses and spot-checks that they answer 200.",
    seoTitle: "XML Sitemap Validator & Checker",
    seoDescription: "Find and check a site's XML sitemap: sitemap indexes, number of URLs, lastmod dates, other-domain or http URLs, and a sample of pages that redirect or fail.",
    input: "url",
    server: true,
    icon: "Network",
    about: [
      "An XML sitemap lists the pages you want search engines to find. It helps most on new sites, large sites and pages with few links pointing to them.",
      "Enter your domain (we find the sitemap through robots.txt or the usual addresses) or the sitemap's own address. We follow sitemap indexes and spot-check 20 addresses spread across the file.",
    ],
    faq: [
      ["What should a sitemap contain?", "Only the final, indexable addresses of pages you want in search: no redirects, no error pages, no noindex pages, no duplicates."],
      ["How do I tell Google about it?", "List it in robots.txt (Sitemap: https://yourdomain.com/sitemap.xml) and submit it once in Google Search Console."],
    ],
    related: ["robots-txt-tester", "broken-link-checker", "redirect-checker"],
  },
  {
    slug: "ai-crawler-checker",
    name: "AI search readiness",
    category: "ai",
    short: "Can ChatGPT, Perplexity and other AI assistants read and cite your site?",
    seoTitle: "AI Crawler Checker: Is Your Site Ready for AI Search?",
    seoDescription: "Check whether AI search assistants and AI training crawlers (GPTBot, OAI-SearchBot, PerplexityBot, Google-Extended, CCBot and more) may crawl your site, plus llms.txt and structured data.",
    input: "url",
    server: true,
    icon: "Sparkles",
    about: [
      "More and more people ask AI assistants instead of searching. Those assistants fetch pages to answer and link to their sources, but only if your robots.txt lets their crawlers in.",
      "We check each known AI crawler against your robots.txt, separating search crawlers (which can send you visitors) from training crawlers (a choice about your content), and look for llms.txt and structured data.",
    ],
    faq: [
      ["What's the difference between AI search and AI training crawlers?", "Search and user-fetch crawlers read pages to answer a question now and usually cite the source. Training crawlers collect text to build future models."],
      ["What is llms.txt?", "A proposed Markdown file at /llms.txt that summarises your site and links to its key pages for AI tools. It's optional and not yet widely used, but cheap to add."],
    ],
    related: ["robots-txt-tester", "llms-txt-generator", "structured-data-checker"],
  },
  {
    slug: "http-header-checker",
    name: "HTTP headers & security",
    category: "technical",
    short: "Status, response time, HTTP/2, compression, caching, cookies and a security-header grade.",
    seoTitle: "HTTP Header Checker & Security Headers Test",
    seoDescription: "See a page's HTTP status and response headers, time to first byte, HTTP/2 and HTTP/3, compression, caching and cookie flags, and grade its security headers (HSTS, CSP, X-Frame-Options and more).",
    input: "url",
    server: true,
    icon: "ServerCog",
    about: [
      "Headers are the instructions a server sends before the page itself: the status code, how to cache it, whether it's compressed, and how browsers should protect visitors.",
      "We fetch the page, time the server's answer, and grade six security headers with the exact line to add for each one missing.",
    ],
    faq: [
      ["What's a good time to first byte?", "Under about 600 ms from where your visitors are. Ours is measured from our server, so treat it as a guide."],
      ["Will security headers break my site?", "HSTS, X-Content-Type-Options, Referrer-Policy and X-Frame-Options rarely do. Content-Security-Policy can, so start it in report-only mode."],
    ],
    related: ["mixed-content-checker", "ssl-checker", "tech-stack-checker"],
  },
  {
    slug: "mixed-content-checker",
    name: "Mixed content & page files",
    category: "technical",
    short: "Every file a page loads: insecure http:// files, scripts that block the page, other sites.",
    seoTitle: "Mixed Content Checker & Page Resources Scanner",
    seoDescription:
      "Find insecure http:// scripts, styles, images and frames on an https page, scripts in the <head> that block rendering, and every other site a page loads files from.",
    input: "url",
    server: true,
    icon: "ShieldHalf",
    about: [
      "A secure (https) page that loads a script, stylesheet or frame over plain http has mixed content: browsers block those files, so parts of the page break, and the padlock can disappear.",
      "We list every file the page asks for, flag the insecure ones, the scripts in the <head> that make the page wait, and the other sites your page depends on.",
    ],
    faq: [
      ["How do I fix mixed content?", "Change each http:// address to https:// (or to a relative address like /images/logo.png). If the other site has no https version, host the file yourself."],
      ["Why do other sites matter?", "Every extra site costs a new connection before its file can load, and a slow or broken third-party script can slow or break your page."],
    ],
    related: ["http-header-checker", "page-speed", "ssl-checker"],
  },
  {
    slug: "tech-stack-checker",
    name: "Website technology checker",
    category: "technical",
    short: "What a site is built with: CMS, framework, server, hosting, analytics, payments.",
    seoTitle: "What Is This Website Built With? Technology Checker",
    seoDescription:
      "See what any website is built with: WordPress, Shopify, Next.js or another CMS or framework, its web server, hosting and CDN, analytics, payment and chat tools, and whether search engines can read its content without JavaScript.",
    input: "url",
    server: true,
    icon: "Layers",
    about: [
      "We read a page's HTML, headers and cookies and match them against the signs that over 90 common tools leave: site builders and shops, frameworks, servers, hosts, analytics, payments and chat.",
      "For JavaScript frameworks we also check what matters for SEO: whether the words are in the HTML, or only appear after JavaScript runs, which some search engines and most AI crawlers never do.",
    ],
    faq: [
      ["Why is a tool I use missing?", "Some tools load only after a click or a delay, and some hide their signs. We report only what the page shows on first load."],
      ["Does the technology affect SEO?", "Less than people think. What matters is the result: fast pages, text in the HTML, clean addresses and good content. Any of these tools can do that well or badly."],
    ],
    related: ["http-header-checker", "mixed-content-checker", "page-speed"],
  },
  {
    slug: "ssl-checker",
    name: "SSL certificate checker",
    category: "technical",
    short: "Trusted or not, names covered, expiry date, protocol and chain.",
    seoTitle: "SSL Checker: Test Your SSL Certificate",
    seoDescription: "Check a site's SSL/TLS certificate: trusted by browsers, covers the domain, days until expiry, TLS version and the full certificate chain.",
    input: "domain",
    server: true,
    icon: "LockKeyhole",
    placeholder: "example.com",
    about: [
      "The SSL certificate is what puts the padlock in the address bar. If it's expired, missing a name or missing part of its chain, browsers show a full-page warning and most visitors leave.",
      "We connect the way a browser does and report what we find, including problems some browsers hide but others don't (like a missing intermediate certificate).",
    ],
    faq: [
      ["Is SSL a ranking factor?", "https is a light ranking signal, and Chrome labels http pages \"Not secure\", which costs far more in trust."],
      ["Where do I get a certificate?", "Let's Encrypt issues free certificates, and most hosts (including cPanel hosts) install and renew them automatically."],
    ],
    related: ["http-header-checker", "redirect-checker", "dns-lookup"],
  },
  {
    slug: "dns-lookup",
    name: "DNS lookup & email security",
    category: "domain",
    short: "A, AAAA, MX, NS, TXT and CAA records, with SPF, DKIM and DMARC checks.",
    seoTitle: "DNS Lookup with SPF & DMARC Check",
    seoDescription: "Look up a domain's DNS records (A, AAAA, CNAME, MX, NS, TXT, CAA, SOA) and check email security: SPF, DMARC and name servers.",
    input: "domain",
    server: true,
    icon: "Waypoints",
    placeholder: "example.com",
    about: [
      "DNS records point your domain at your website and your email. Mistakes here take a site offline or send your emails to spam.",
      "Besides listing the records, we check the two that decide whether your email is trusted: SPF (who may send for you) and DMARC (what receivers should do with fakes).",
    ],
    faq: [
      ["Why do my emails go to spam?", "Missing or broken SPF and DMARC are the most common reasons. Gmail and Yahoo now require both from anyone sending in bulk."],
      ["How long do DNS changes take?", "Usually minutes, up to the record's TTL (often an hour). The \"48 hours\" rule is mostly a thing of the past."],
    ],
    related: ["email-security-checker", "domain-age-checker", "ssl-checker"],
  },
  {
    slug: "email-security-checker",
    name: "SPF, DKIM & DMARC checker",
    category: "domain",
    short: "Will your email reach the inbox? SPF lookups, DKIM keys, DMARC policy, MTA-STS.",
    seoTitle: "SPF, DKIM & DMARC Checker: Email Deliverability Test",
    seoDescription:
      "Check a domain's email security: SPF record and its 10-lookup limit, DKIM keys for Google, Microsoft, Brevo, Mailchimp and more, DMARC policy and reports, MTA-STS, TLS-RPT and BIMI.",
    input: "domain",
    server: true,
    icon: "MailCheck",
    placeholder: "example.com",
    about: [
      "Gmail, Yahoo and Outlook check three DNS records before they trust an email: SPF (which servers may send for you), DKIM (a signature on each message) and DMARC (what to do with mail that fails).",
      "We read all three, count SPF's DNS lookups (receivers give up after 10), look for DKIM keys under the names common providers use, and tell you when your DMARC policy is ready to move from monitoring to protection.",
    ],
    faq: [
      ["Why do my emails go to spam?", "Missing or broken SPF, DKIM or DMARC is the most common cause. Since 2024 Gmail and Yahoo require all three from anyone sending in bulk."],
      ["Why can't you find my DKIM key?", "Each provider names its key differently (the \"selector\"), and DNS can't list them. We try over 30 common ones; your email provider's settings show the name it uses."],
      ["When should I move DMARC from p=none?", "Once your reports show all your real email passes SPF or DKIM. If your provider signs with DKIM, you can usually move to p=quarantine straight away."],
    ],
    related: ["dns-lookup", "domain-age-checker", "ssl-checker"],
  },
  {
    slug: "domain-age-checker",
    name: "Domain age & registration",
    category: "domain",
    short: "When a domain was registered, when it expires, registrar and lock status.",
    seoTitle: "Domain Age Checker & WHOIS (RDAP) Lookup",
    seoDescription: "Check when a domain was registered and when it expires, its registrar, name servers, transfer lock and DNSSEC, from official registry (RDAP) data.",
    input: "domain",
    server: true,
    icon: "CalendarClock",
    placeholder: "example.com",
    about: [
      "We read the official registration record (RDAP, the modern replacement for WHOIS) from the domain's registry.",
      "Expiry is the date to watch: an expired domain takes the website and email down at once, and can be registered by someone else.",
    ],
    faq: [
      ["Why no owner name?", "Registries hide personal details for privacy; RDAP shows the registrar, dates and status."],
      ["My .ng domain shows no record", "Some country registries don't publish RDAP data yet. Your registrar's dashboard shows the dates."],
    ],
    related: ["dns-lookup", "ssl-checker", "website-audit"],
  },
  {
    slug: "keyword-density-checker",
    name: "Keyword density checker",
    category: "content",
    short: "Top words and phrases on a page, word count and reading ease.",
    seoTitle: "Keyword Density Checker for Any Web Page",
    seoDescription: "See the words and two- and three-word phrases a page uses most, word count, reading time, reading ease and whether the title matches the content.",
    input: "url",
    server: true,
    icon: "ChartColumn",
    about: [
      "Keyword density shows what a page is really about, judged by its words. If the words you want to rank for aren't near the top, the page probably isn't about them as far as a reader (or a search engine) can tell.",
      "We read the page's main text (leaving out menus and footers where we can) and count words and phrases, ignoring common words like \"the\" and \"and\".",
    ],
    faq: [
      ["What's the ideal keyword density?", "There isn't one. Write for the reader; if one word goes above about 5% of all words, it usually reads as repetitive."],
      ["Can I paste my own text?", "Yes: use the Word counter, which works on text you paste and never sends it anywhere."],
    ],
    related: ["word-counter", "heading-checker", "meta-tags-analyzer"],
  },
  // ---------------------------------------------------------------- browser-only tools
  {
    slug: "word-counter",
    name: "Word counter & keyword density",
    category: "content",
    short: "Paste text: words, characters, reading time, reading ease, top phrases.",
    seoTitle: "Word Counter with Keyword Density & Readability",
    seoDescription: "Count words, characters, sentences and reading time, and see keyword density and reading ease for any text. Runs in your browser; your text never leaves it.",
    input: "none",
    server: false,
    icon: "Type",
    about: [
      "Paste or type any text to count words, characters (with and without spaces), sentences and paragraphs, and see reading time, Flesch reading ease and the words and phrases you use most.",
      "Everything runs in your browser: the text is never sent to us.",
    ],
    faq: [
      ["How is reading time worked out?", "At 230 words a minute, a typical adult reading speed for web text."],
      ["What is reading ease?", "The Flesch score, from 0 (very hard) to 100 (very easy), based on sentence length and syllables per word. It's designed for English."],
    ],
    related: ["keyword-density-checker", "serp-preview", "meta-tag-generator"],
  },
  {
    slug: "serp-preview",
    name: "Google result preview",
    category: "on-page",
    short: "Write a title and description and see them as a Google result, live.",
    seoTitle: "SERP Preview Tool: Google Snippet Simulator",
    seoDescription: "Preview how your title and meta description look in Google results on mobile and desktop, with live length guides so nothing gets cut off.",
    input: "none",
    server: false,
    icon: "Search",
    about: [
      "Type a title, description and address to see them laid out like a Google result, with a guide showing where Google is likely to cut them off.",
      "Use it to write titles that get clicked: say what the page offers, put the important words first, and give a reason to choose you.",
    ],
    faq: [
      ["Will Google always use my description?", "Often, but not always: Google may pick text from the page that better matches the search. A clear, relevant description is used more often."],
    ],
    related: ["meta-tags-analyzer", "meta-tag-generator", "word-counter"],
  },
  {
    slug: "meta-tag-generator",
    name: "Meta tag generator",
    category: "generators",
    short: "Fill in a form, copy ready <head> tags: SEO, Open Graph and X cards.",
    seoTitle: "Meta Tag Generator: SEO, Open Graph & Twitter Cards",
    seoDescription: "Generate the meta tags every page needs: title, description, canonical, robots, viewport, Open Graph and Twitter card tags, ready to paste into your <head>.",
    input: "none",
    server: false,
    icon: "Code",
    about: [
      "Fill in the fields and copy the tags into your page's <head>. We include what search engines and social apps actually read, and leave out tags they ignore (like meta keywords).",
    ],
    faq: [
      ["Should I use meta keywords?", "No. Google has ignored them for over fifteen years, and they show competitors which keywords you target."],
    ],
    related: ["meta-tags-analyzer", "open-graph-checker", "schema-generator"],
  },
  {
    slug: "robots-txt-generator",
    name: "Robots.txt generator",
    category: "generators",
    short: "Build a robots.txt with sitemap, private folders and AI crawler choices.",
    seoTitle: "Robots.txt Generator with AI Crawler Controls",
    seoDescription: "Create a correct robots.txt: allow search engines, keep private folders out, list your sitemap, and choose which AI search and training crawlers may visit.",
    input: "none",
    server: false,
    icon: "FileCog",
    about: [
      "Choose what to allow and copy the result to a file called robots.txt at the root of your site (https://yourdomain.com/robots.txt).",
      "The AI section lets you allow AI search assistants (which can cite and link to you) while blocking training crawlers, or any mix you prefer.",
    ],
    faq: [
      ["Can robots.txt keep a page secret?", "No. It's public, and it's a request that well-behaved crawlers follow. Protect private pages with a login."],
    ],
    related: ["robots-txt-tester", "ai-crawler-checker", "llms-txt-generator"],
  },
  {
    slug: "schema-generator",
    name: "Schema markup generator",
    category: "generators",
    short: "JSON-LD for your business, products, articles, FAQs and breadcrumbs.",
    seoTitle: "Schema Markup Generator (JSON-LD)",
    seoDescription: "Generate schema.org JSON-LD for Organization, LocalBusiness, Product, Article, FAQ and Breadcrumb, ready to paste into your page.",
    input: "none",
    server: false,
    icon: "Braces",
    about: [
      "Pick a type, fill in the fields, and paste the result into your page inside the <script type=\"application/ld+json\"> block we give you. Then test the page with our Structured data checker.",
    ],
    faq: [
      ["Where does the code go?", "Anywhere in the page's HTML, usually the <head>. One block per thing the page describes."],
      ["Should I mark up things that aren't on the page?", "No. Structured data must describe what visitors can see on the page; otherwise Google may ignore it or apply a penalty."],
    ],
    related: ["structured-data-checker", "meta-tag-generator", "ai-crawler-checker"],
  },
  {
    slug: "llms-txt-generator",
    name: "llms.txt generator",
    category: "ai",
    short: "Write an llms.txt that sums up your site for AI assistants.",
    seoTitle: "llms.txt Generator for AI Search",
    seoDescription: "Create an llms.txt file: a short Markdown summary of your site and links to its key pages, for AI assistants and AI search tools.",
    input: "none",
    server: false,
    icon: "FileText",
    about: [
      "llms.txt is a proposed standard: a Markdown file at the root of your site with your name, a one-paragraph summary, and links to the pages that matter, each with a short note.",
      "It's optional and still early, but it takes five minutes and gives AI tools a clean summary instead of your menus and footers.",
    ],
    faq: [["Does llms.txt replace a sitemap?", "No. The sitemap is for search engines and lists every page; llms.txt is a short, human-written guide to the key ones."]],
    related: ["ai-crawler-checker", "robots-txt-generator", "schema-generator"],
  },
];

export const AUDIT = {
  slug: "website-audit",
  name: "Full website audit",
  short: "Speed, search, links, security and AI readiness in one report.",
};

export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug);
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://seotools.atechwebsolutions.com";
