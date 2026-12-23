import "server-only";
import type { Finding, Section } from "@/lib/report";
import { loadPage, plural } from "../page";

export type TechCategory =
  | "CMS"
  | "Shop"
  | "Framework"
  | "JavaScript library"
  | "CSS"
  | "Web server"
  | "Hosting / CDN"
  | "Language"
  | "Analytics"
  | "Marketing"
  | "Payments"
  | "Chat"
  | "Fonts"
  | "Security"
  | "Backend"
  | "Media"
  | "Maps";

interface Signature {
  name: string;
  category: TechCategory;
  /** Header name → pattern for its value. */
  headers?: Record<string, RegExp>;
  /** Pattern in the HTML. */
  html?: RegExp;
  /** Pattern in a cookie name. */
  cookie?: RegExp;
  /** Pattern for the meta generator tag. */
  generator?: RegExp;
  /** Group 1 of this pattern (in HTML or a header) is the version. */
  version?: RegExp;
}

const SIGNATURES: Signature[] = [
  // CMS and site builders
  { name: "WordPress", category: "CMS", html: /\/wp-(content|includes)\//i, generator: /WordPress/i, cookie: /^wordpress_|^wp-settings/, version: /WordPress ([\d.]+)/i },
  { name: "WooCommerce", category: "Shop", html: /woocommerce/i },
  { name: "Elementor", category: "CMS", html: /elementor/i },
  { name: "Shopify", category: "Shop", html: /cdn\.shopify\.com|Shopify\.theme/i, headers: { "x-shopify-stage": /./, "x-shopid": /./ }, cookie: /^_shopify_/ },
  { name: "Wix", category: "CMS", html: /static\.wixstatic\.com|wix-bolt|_wixCssImports/i, headers: { "x-wix-request-id": /./ }, generator: /Wix/i },
  { name: "Squarespace", category: "CMS", html: /static1?\.squarespace\.com/i, generator: /Squarespace/i },
  { name: "Webflow", category: "CMS", html: /data-wf-site|webflow\.com\/css/i, generator: /Webflow/i },
  { name: "Ghost", category: "CMS", generator: /Ghost/i, html: /ghost-(url|portal)/i },
  { name: "Drupal", category: "CMS", html: /Drupal\.settings|\/sites\/(default|all)\/files/i, generator: /Drupal/i, headers: { "x-drupal-cache": /./, "x-generator": /Drupal/i } },
  { name: "Joomla", category: "CMS", generator: /Joomla/i, html: /\/media\/jui\/|com_content/i },
  { name: "Magento", category: "Shop", html: /Mage\.Cookies|\/static\/version\d+\/frontend\//i, cookie: /^(frontend|mage-cache)/ },
  { name: "PrestaShop", category: "Shop", generator: /PrestaShop/i, cookie: /^PrestaShop-/ },
  { name: "BigCommerce", category: "Shop", html: /cdn\d*\.bigcommerce\.com/i },
  { name: "Blogger", category: "CMS", generator: /Blogger/i, html: /blogger\.com\/static/i },
  { name: "Framer", category: "CMS", html: /framerusercontent\.com|data-framer-/i, generator: /Framer/i },
  // Frameworks
  { name: "Next.js", category: "Framework", html: /\/_next\/static\/|__NEXT_DATA__|self\.__next_f/i, headers: { "x-powered-by": /Next\.js/i, "x-nextjs-cache": /./, "x-nextjs-prerender": /./ } },
  { name: "Nuxt", category: "Framework", html: /\/_nuxt\/|__NUXT__|window\.__NUXT/i },
  { name: "Gatsby", category: "Framework", html: /___gatsby|gatsby-image/i, generator: /Gatsby/i },
  { name: "Astro", category: "Framework", html: /astro-island|\/_astro\//i, generator: /Astro/i },
  { name: "SvelteKit", category: "Framework", html: /__sveltekit|data-sveltekit/i },
  { name: "Remix", category: "Framework", html: /__remixContext|__remixManifest/i },
  { name: "Angular", category: "Framework", html: /ng-version="([\d.]+)"|ng-app/i, version: /ng-version="([\d.]+)"/i },
  { name: "React", category: "JavaScript library", html: /data-reactroot|react(-dom)?(\.production)?(\.min)?\.js|__NEXT_DATA__|\/_next\/static\//i },
  { name: "Vue.js", category: "JavaScript library", html: /data-v-[0-9a-f]{8}|vue(\.runtime)?(\.global)?(\.prod)?(\.min)?\.js|__NUXT__/i },
  { name: "Laravel", category: "Framework", cookie: /^laravel_session$|^XSRF-TOKEN$/ },
  { name: "Livewire", category: "Framework", html: /wire:(id|model|click)|livewire\.js/i },
  { name: "Django", category: "Framework", cookie: /^csrftoken$|^django_language$/, html: /csrfmiddlewaretoken/i },
  { name: "Ruby on Rails", category: "Framework", html: /csrf-param" content="authenticity_token"/i, cookie: /^_[a-z0-9_]+_session$/ },
  { name: "ASP.NET", category: "Framework", headers: { "x-aspnet-version": /./, "x-powered-by": /ASP\.NET/i }, cookie: /^ASP\.NET_SessionId$|^\.AspNetCore\./, html: /__VIEWSTATE/ },
  { name: "Express", category: "Framework", headers: { "x-powered-by": /Express/i } },
  // Libraries and CSS
  { name: "jQuery", category: "JavaScript library", html: /jquery[.-]?([\d.]+)?(\.min)?\.js/i, version: /jquery[.-]([\d]+\.[\d.]+)(?:\.min)?\.js/i },
  { name: "Alpine.js", category: "JavaScript library", html: /x-data=|alpine(\.min)?\.js|alpinejs/i },
  { name: "htmx", category: "JavaScript library", html: /hx-(get|post|target)=|htmx(\.min)?\.js/i },
  { name: "GSAP", category: "JavaScript library", html: /gsap(\.min)?\.js|ScrollTrigger/i },
  { name: "Bootstrap", category: "CSS", html: /bootstrap(\.bundle)?(\.min)?\.(css|js)/i },
  { name: "Tailwind CSS", category: "CSS", html: /tailwind(css)?|\b(?:md|lg):(?:flex|grid|hidden|block)\b/i },
  { name: "Font Awesome", category: "Fonts", html: /font-?awesome|kit\.fontawesome\.com/i },
  { name: "Google Fonts", category: "Fonts", html: /fonts\.(googleapis|gstatic)\.com/i },
  { name: "Adobe Fonts", category: "Fonts", html: /use\.typekit\.net/i },
  // Servers, languages, hosting
  { name: "Nginx", category: "Web server", headers: { server: /nginx/i } },
  { name: "Apache", category: "Web server", headers: { server: /apache/i } },
  { name: "LiteSpeed", category: "Web server", headers: { server: /litespeed/i, "x-litespeed-cache": /./ } },
  { name: "Microsoft IIS", category: "Web server", headers: { server: /IIS/i } },
  { name: "Caddy", category: "Web server", headers: { server: /caddy/i } },
  { name: "PHP", category: "Language", headers: { "x-powered-by": /PHP/i }, cookie: /^PHPSESSID$/, version: /PHP\/([\d.]+)/i },
  { name: "Node.js", category: "Language", headers: { "x-powered-by": /Next\.js|Express|Nuxt/i } },
  { name: "Cloudflare", category: "Hosting / CDN", headers: { "cf-ray": /./, server: /cloudflare/i } },
  { name: "Vercel", category: "Hosting / CDN", headers: { "x-vercel-id": /./, server: /vercel/i } },
  { name: "Netlify", category: "Hosting / CDN", headers: { "x-nf-request-id": /./, server: /netlify/i } },
  { name: "GitHub Pages", category: "Hosting / CDN", headers: { server: /GitHub\.com/i, "x-github-request-id": /./ } },
  { name: "Amazon CloudFront", category: "Hosting / CDN", headers: { "x-amz-cf-id": /./, via: /cloudfront/i } },
  { name: "Fastly", category: "Hosting / CDN", headers: { "x-served-by": /cache-/i, via: /varnish/i } },
  { name: "Fly.io", category: "Hosting / CDN", headers: { "fly-request-id": /./, server: /fly\/?/i } },
  { name: "Render", category: "Hosting / CDN", headers: { "x-render-origin-server": /./, "rndr-id": /./ } },
  { name: "Firebase Hosting", category: "Hosting / CDN", headers: { "x-firebase-hosting": /./ }, html: /\/__\/firebase\// },
  // Analytics and marketing
  { name: "Google Analytics", category: "Analytics", html: /googletagmanager\.com\/gtag\/js\?id=G-|google-analytics\.com\/(analytics|ga)\.js/i },
  { name: "Google Tag Manager", category: "Analytics", html: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/ },
  { name: "Microsoft Clarity", category: "Analytics", html: /clarity\.ms\/tag/i },
  { name: "Hotjar", category: "Analytics", html: /static\.hotjar\.com|hjSetting/i },
  { name: "Plausible", category: "Analytics", html: /plausible\.io\/js/i },
  { name: "Umami", category: "Analytics", html: /umami(\.is)?\/script\.js|data-website-id/i },
  { name: "Matomo", category: "Analytics", html: /matomo\.(js|php)|piwik\.js/i },
  { name: "Vercel Analytics", category: "Analytics", html: /\/_vercel\/(insights|speed-insights)/i },
  { name: "Meta Pixel", category: "Marketing", html: /connect\.facebook\.net\/[a-z_]+\/fbevents\.js|fbq\(/i },
  { name: "TikTok Pixel", category: "Marketing", html: /analytics\.tiktok\.com/i },
  { name: "LinkedIn Insight", category: "Marketing", html: /snap\.licdn\.com\/li\.lms-analytics/i },
  { name: "HubSpot", category: "Marketing", html: /js\.hs-scripts\.com|js\.hsforms\.net/i },
  { name: "Mailchimp", category: "Marketing", html: /list-manage\.com|chimpstatic\.com/i },
  { name: "Google AdSense", category: "Marketing", html: /pagead2\.googlesyndication\.com/i },
  // Payments
  { name: "Stripe", category: "Payments", html: /js\.stripe\.com/i },
  { name: "Paystack", category: "Payments", html: /js\.paystack\.co|checkout\.paystack\.com/i },
  { name: "Flutterwave", category: "Payments", html: /checkout\.flutterwave\.com|flutterwave\.com\/v3\.js/i },
  { name: "PayPal", category: "Payments", html: /paypal\.com\/sdk\/js|paypalobjects\.com/i },
  // Chat
  { name: "Tawk.to", category: "Chat", html: /embed\.tawk\.to/i },
  { name: "Intercom", category: "Chat", html: /widget\.intercom\.io|intercomSettings/i },
  { name: "Crisp", category: "Chat", html: /client\.crisp\.chat/i },
  { name: "Zendesk", category: "Chat", html: /static\.zdassets\.com/i },
  { name: "Tidio", category: "Chat", html: /code\.tidio\.co/i },
  { name: "WhatsApp chat link", category: "Chat", html: /wa\.me\/\d|api\.whatsapp\.com\/send/i },
  // Security
  { name: "Google reCAPTCHA", category: "Security", html: /google\.com\/recaptcha|grecaptcha/i },
  { name: "hCaptcha", category: "Security", html: /hcaptcha\.com\/1\/api\.js/i },
  { name: "Cloudflare Turnstile", category: "Security", html: /challenges\.cloudflare\.com\/turnstile/i },
  // Backends
  { name: "Supabase", category: "Backend", html: /[a-z0-9]{20}\.supabase\.co/i, headers: { "content-security-policy": /supabase\.co/i } },
  { name: "Firebase", category: "Backend", html: /firebaseapp\.com|firebase(-app)?(\.js)?["']|firebaseio\.com/i },
  // Media and maps
  { name: "YouTube embeds", category: "Media", html: /youtube(-nocookie)?\.com\/embed\//i },
  { name: "Vimeo embeds", category: "Media", html: /player\.vimeo\.com/i },
  { name: "Cloudinary", category: "Media", html: /res\.cloudinary\.com/i },
  { name: "Google Maps", category: "Maps", html: /maps\.googleapis\.com|google\.com\/maps\/embed/i },
  { name: "Mapbox", category: "Maps", html: /api\.mapbox\.com|mapbox-gl/i },
  { name: "Leaflet", category: "Maps", html: /leaflet(\.min)?\.(js|css)|unpkg\.com\/leaflet/i },
];

export interface DetectInput {
  html: string;
  headers: Record<string, string>;
  generator: string | null;
}

export interface Detected {
  name: string;
  category: TechCategory;
  version?: string;
  evidence: string;
}

export function detectTech({ html, headers, generator }: DetectInput): Detected[] {
  const cookies = (headers["set-cookie"] ?? "")
    .split("\n")
    .map((c) => c.split("=")[0].trim())
    .filter(Boolean);
  const out: Detected[] = [];
  for (const sig of SIGNATURES) {
    let evidence = "";
    if (sig.generator && generator && sig.generator.test(generator)) evidence = `meta generator "${generator}"`;
    if (!evidence && sig.headers) {
      for (const [name, re] of Object.entries(sig.headers)) {
        const value = headers[name];
        if (value && re.test(value)) {
          evidence = `${name} header${name === "server" || name === "x-powered-by" ? `: ${value.slice(0, 60)}` : ""}`;
          break;
        }
      }
    }
    if (!evidence && sig.cookie) {
      const hit = cookies.find((c) => sig.cookie!.test(c));
      if (hit) evidence = `cookie ${hit}`;
    }
    if (!evidence && sig.html) {
      const m = sig.html.exec(html);
      if (m) evidence = `in the page: ${m[0].slice(0, 60)}`;
    }
    if (!evidence) continue;
    const versionSource = `${generator ?? ""} ${headers["x-powered-by"] ?? ""} ${headers.server ?? ""} ${html}`;
    const version = sig.version ? sig.version.exec(versionSource)?.[1] : undefined;
    out.push({ name: sig.name, category: sig.category, version, evidence });
  }
  return out;
}

const CLIENT_RENDERED = new Set(["React", "Vue.js", "Angular", "SvelteKit", "Nuxt", "Next.js", "Gatsby", "Remix", "Astro"]);

export async function techSections(target: string): Promise<Section[]> {
  const loaded = await loadPage(target);
  const { response, page, html } = loaded;
  const found = detectTech({ html, headers: response.headers, generator: page.generator });
  const findings: Finding[] = [];
  findings.push(
    found.length
      ? { id: "found", status: "info", title: `Found ${plural(found.length, "technology", "technologies")}`, detail: found.map((f) => f.name).join(", ") }
      : { id: "found", status: "info", title: "No well-known technology found", detail: "The site may be hand-built, or hides the usual signs." },
  );
  // Does the HTML carry the words, or do they only appear after JavaScript runs?
  const jsApp = found.some((f) => CLIENT_RENDERED.has(f.name));
  if (jsApp) {
    findings.push(
      page.wordCount < 80
        ? {
            id: "rendering",
            status: "warn",
            title: `Only ${plural(page.wordCount, "word")} in the HTML: the content is drawn by JavaScript`,
            detail: "Google can run JavaScript, but later and not always; other search engines, link previews and most AI crawlers read only the HTML.",
            fix: "Render pages on the server or at build time (server-side rendering or static generation) so the HTML carries the text.",
          }
        : { id: "rendering", status: "pass", title: `The HTML carries the content (${plural(page.wordCount, "word")})`, detail: "Search engines and AI crawlers can read the page without running JavaScript." },
    );
  }
  const exposed = [response.headers["x-powered-by"], response.headers.server].filter((v) => v && /\d/.test(v));
  if (exposed.length) {
    findings.push({
      id: "versions",
      status: "info",
      title: "The server announces its software version",
      detail: `${exposed.join(" · ")}. Version numbers tell attackers which known holes to try.`,
      fix: "Hide version numbers in the server settings (server_tokens off in nginx, expose_php = Off in PHP).",
    });
  }
  const oldJquery = found.find((f) => f.name === "jQuery" && f.version && Number(f.version.split(".")[0]) < 3);
  if (oldJquery) {
    findings.push({ id: "jquery-old", status: "warn", title: `jQuery ${oldJquery.version} is out of date`, detail: "Versions before 3.5 have known security holes.", fix: "Update jQuery, or remove it if little of the site needs it." });
  }
  const byCategory = new Map<string, Detected[]>();
  for (const f of found) byCategory.set(f.category, [...(byCategory.get(f.category) ?? []), f]);
  return [
    { id: "checks", title: "What the site is built with", findings },
    {
      id: "stack",
      title: "Technologies",
      table: {
        columns: ["Technology", "Category", "Version", "How we know"],
        rows: [...byCategory.entries()].flatMap(([, list]) => list.map((f) => [f.name, f.category, f.version ?? "—", f.evidence])),
      },
    },
    { id: "source", title: "Where this came from", facts: [["Page", response.finalUrl], ["Note", "Found from the page's HTML, headers and cookies. Tools loaded only after a click or by JavaScript later may not show."]] },
  ];
}
