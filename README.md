# ATECH SEO Tools

Free, honest SEO tools and a full website audit. No sign-up, no ads, no spam tricks.

**Live:** https://seotools.atechwebsolutions.com

![The home page: an address box for the audit and a sample report](docs/home.png)

## What it does

**Full website audit**: eighteen checks in one report, with an overall score, a score per area and a "top fixes" list:
speed on phones, on-page SEO and the files a page loads, a 25-page crawl, crawling and indexing, links, security, AI
search readiness, domain and email. Visitors can run all of it or pick only the areas they want
(`/audit?url=example.com&checks=speed,security`).

Every Lighthouse problem comes with the files or lines it is about and a plain fix, so the report can be acted on
without opening PageSpeed Insights.

**Tools that check a live site**

| Tool | What you get |
| --- | --- |
| Page speed & Core Web Vitals | Lighthouse scores, real-visitor LCP / INP / CLS, the fixes that save the most time |
| Meta tags analyzer | Title, description, canonical, robots, viewport, with a Google preview |
| Heading structure checker | H1 to H6 outline, missing H1, skipped levels |
| Image SEO checker | Missing alt text, images over 200 KB, old formats, missing width/height, broken images |
| Social share preview | How a link looks on WhatsApp, Facebook, X and LinkedIn; Open Graph checks |
| Structured data checker | schema.org JSON-LD and microdata: syntax and the properties rich results need |
| Site crawler | Follows links across up to 50 pages: broken pages, duplicate titles and descriptions, missing H1s, thin, slow and deep pages, orphans |
| Bulk HTTP status checker | Up to 50 pasted addresses: status, every redirect hop, final address, time |
| Broken link checker | Up to 150 links: broken, redirected, insecure; sites that block checkers (Instagram, LinkedIn…) listed apart |
| Redirect checker | Redirect chains, 301 vs 302, whether http / https / www / non-www agree |
| Robots.txt tester | Which search and AI crawlers may visit an address |
| XML sitemap validator | Sitemap indexes, URL counts, lastmod, a spot-check of 20 addresses |
| AI search readiness | robots.txt rules for 17 AI search and training crawlers, whether a firewall turns them away, text that needs JavaScript, noindex / nosnippet, who-runs-the-site schema, FAQ answers, llms.txt |
| HTTP headers & security | Status, time to first byte, HTTP/2 and HTTP/3, compression, caching, a security-header grade, CSP and cookie checks |
| Mixed content & page files | Every file a page loads: insecure http:// files, render-blocking scripts, other sites |
| Website technology checker | CMS, framework, server, hosting, analytics, payments; whether content needs JavaScript |
| SSL certificate checker | Trust, names covered, expiry, TLS version, chain |
| DNS lookup & email security | A, AAAA, MX, NS, TXT, CAA, SOA; SPF, DKIM and DMARC checks |
| SPF, DKIM & DMARC checker | SPF and its 10-lookup limit, DKIM keys for common senders, DMARC policy, MTA-STS, TLS-RPT, BIMI |
| Domain age & registration | Registration and expiry dates, registrar, transfer lock, DNSSEC (from RDAP) |
| Keyword density checker | Top words and phrases on a page, reading ease |

**Tools that run in your browser** (nothing is sent anywhere): word counter and keyword density, Google result
preview, meta tag generator, robots.txt generator with AI crawler choices, schema markup (JSON-LD) generator,
llms.txt generator.

Every warning says why it matters and how to fix it. Reports can be copied as text, downloaded as JSON or printed to
PDF, and any check can be shared as a link (`/tools/meta-tags-analyzer?url=example.com`).

## Built on

| Project | Licence | Used for |
| --- | --- | --- |
| [Lighthouse](https://github.com/GoogleChrome/lighthouse) through the [PageSpeed Insights API](https://developers.google.com/speed/docs/insights/v5/get-started) | Apache-2.0 | Speed, accessibility, best-practice and SEO scores; Core Web Vitals from real Chrome users |
| [htmlparser2](https://github.com/fb55/htmlparser2) and [domutils](https://github.com/fb55/domutils) | MIT / BSD-2-Clause | Reading pages and sitemaps |
| [robots-parser](https://github.com/samclarke/robots-parser) | MIT | robots.txt rules, matched the way Google matches them |
| [RDAP](https://about.rdap.org/) via rdap.org | open data | Domain registration records |
| [Next.js](https://nextjs.org), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com), [Lucide](https://lucide.dev) | MIT / ISC | The site |

## Safety

A public "check any URL" tool can be turned against the network it runs on. Every request a visitor triggers goes
through [`src/lib/server/safe-fetch.ts`](src/lib/server/safe-fetch.ts):

- only http and https, only ports 80 and 443, no credentials in the address;
- the socket's own DNS lookup refuses private, loopback, link-local, carrier-grade NAT, multicast and reserved
  addresses (IPv4 and IPv6, including IPv4-mapped forms), so a hostname can't be switched to an internal address
  between a check and the connection;
- redirects are followed one hop at a time and every hop is checked again;
- 10-second timeouts (a hard limit, even for pages that trickle in), a 5 MB cap per response, at most 150 links and 20 sitemap addresses per check;
- the site crawl stays on one host, fetches four pages at a time, stops at 50 pages or 75 seconds and obeys
  robots.txt;
- a per-visitor limit of 60 checks a minute (10 for speed tests, crawls and bulk checks).

The crawler identifies itself as `ATECH-SEOTools/1.0` and explains itself at [`/bot`](https://seotools.atechwebsolutions.com/bot).

## Run it yourself

Needs Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env.local   # add a PageSpeed Insights key (free)
npm run dev                  # http://localhost:3000
npm test                     # unit tests (NETWORK_TESTS=1 for the DNS test)
npm run build                # standalone server in .next/standalone
```

| Variable | Needed for |
| --- | --- |
| `PAGESPEED_API_KEY` | The speed test. Without it Google's shared quota is used, which is usually exhausted. [Get a key](https://developers.google.com/speed/docs/insights/v5/get-started#APIKey) (free, 25,000 tests a day). |
| `NEXT_PUBLIC_SITE_URL` | Canonical links and the sitemap when you run your own copy. |

The build is a self-contained Node server (`output: "standalone"`): copy `.next/standalone`, `.next/static` and
`public` to any host that runs Node 22 and start `server.js`.

## Contributing

Ideas for tools and bug reports are welcome as issues. A new tool needs: an entry in
[`src/lib/tools.ts`](src/lib/tools.ts) (with real "about" text and FAQs), and either a runner in
[`src/lib/server/run.ts`](src/lib/server/run.ts) that returns `Section[]`, or a component in
`src/components/tools/` if it runs in the browser. We won't add article spinners, backlink generators or anything
else that works against the sites that use it.

## Licence

[MIT](LICENSE) © 2026 ATECH Web Solutions. Made in Nigeria by [ATECH Web Solutions](https://atechwebsolutions.com).
