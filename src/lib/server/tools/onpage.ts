import "server-only";
import type { Finding, Section } from "@/lib/report";
import { analyseText, readingEaseLabel } from "@/lib/text";
import type { PageResource } from "../html";
import { safeFetch } from "../safe-fetch";
import { kb, plural, type LoadedPage } from "../page";

const list = (items: string[], max = 25) => items.slice(0, max);

/* ------------------------------------------------------------------ meta */

export function metaSections({ response, page }: LoadedPage): Section[] {
  const findings: Finding[] = [];
  if (response.status >= 400) {
    findings.push({
      id: "status",
      status: "fail",
      title: `This page answers ${response.status} ${response.statusText}`.trim(),
      detail: "Search engines drop pages that answer with an error code, even when the page shows text.",
      fix: "If the page should exist, make it answer 200. If it moved, redirect the old address to the new one with a 301.",
    });
  }
  if (response.redirects.length) {
    findings.push({
      id: "redirected",
      status: "info",
      title: `Checked ${response.finalUrl}`,
      detail: `The address you entered redirects there (${plural(response.redirects.length, "hop")}).`,
      items: response.redirects.map((r) => `${r.status}  ${r.url} → ${r.location}`),
    });
  }
  if (response.truncated) {
    findings.push({
      id: "truncated",
      status: "warn",
      title: `Very large or slow page: we read the first ${kb(response.bytes)}`,
      detail: "Search engines also stop reading very large pages (Google reads the first 15 MB of HTML), and phones on slow connections wait for all of it.",
      fix: "Trim the HTML: move big inline data and scripts into files, and paginate very long lists.",
    });
  }
  const title = page.titles[0] ?? "";
  if (!page.titles.length || !title) {
    findings.push({
      id: "title-missing",
      status: "fail",
      title: "No page title",
      detail: "The page has no <title>. Google shows the title as the blue link in results.",
      fix: "Add a <title> in the <head>: what the page is about first, then your brand, in 30 to 60 characters.",
    });
  } else {
    const len = [...title].length;
    findings.push(
      len < 30
        ? {
            id: "title-length",
            status: "warn",
            title: `Title is short (${len} characters)`,
            detail: `"${title}"`,
            fix: "Use 30 to 60 characters: say what the page offers and who it's for, then the brand.",
          }
        : len > 60
          ? {
              id: "title-length",
              status: "warn",
              title: `Title may be cut off (${len} characters)`,
              detail: `"${title}". Google usually shows about 50 to 60 characters before cutting with "...".`,
              fix: "Put the words that matter first and keep the title under about 60 characters.",
            }
          : { id: "title-length", status: "pass", title: `Title length is good (${len} characters)`, detail: `"${title}"` },
    );
    if (page.titles.length > 1) {
      findings.push({
        id: "title-multiple",
        status: "warn",
        title: `${page.titles.length} <title> tags`,
        detail: "Search engines use one; which one they pick is not guaranteed.",
        fix: "Keep a single <title> in the <head>.",
        items: page.titles,
      });
    }
  }

  const description = page.descriptions[0] ?? "";
  if (!description) {
    findings.push({
      id: "description-missing",
      status: "warn",
      title: "No meta description",
      detail: "Without one, Google picks some text from the page to show under the title, often not the best.",
      fix: 'Add <meta name="description" content="..."> with 70 to 160 characters that make someone want to click.',
    });
  } else {
    const len = [...description].length;
    findings.push(
      len < 70
        ? {
            id: "description-length",
            status: "warn",
            title: `Meta description is short (${len} characters)`,
            detail: `"${description}"`,
            fix: "Use 70 to 160 characters: what the reader gets, and a reason to choose you.",
          }
        : len > 160
          ? {
              id: "description-length",
              status: "warn",
              title: `Meta description may be cut off (${len} characters)`,
              detail: `"${description}"`,
              fix: "Keep it under about 160 characters, with the important part first.",
            }
          : {
              id: "description-length",
              status: "pass",
              title: `Meta description length is good (${len} characters)`,
              detail: `"${description}"`,
            },
    );
    if (page.descriptions.length > 1) {
      findings.push({
        id: "description-multiple",
        status: "warn",
        title: `${page.descriptions.length} meta descriptions`,
        fix: "Keep one.",
        items: page.descriptions,
      });
    }
  }

  const robots = [...page.metaRobots, response.headers["x-robots-tag"] ?? ""].join(",").toLowerCase();
  if (/noindex|none/.test(robots)) {
    findings.push({
      id: "noindex",
      status: "fail",
      title: "This page asks search engines not to index it",
      detail: `Found "noindex" in ${page.metaRobots.length ? "the robots meta tag" : "the X-Robots-Tag header"}. It will not appear in search results.`,
      fix: "If the page should be found, remove noindex from the robots meta tag or the X-Robots-Tag header.",
    });
  } else {
    findings.push({ id: "indexable", status: "pass", title: "Search engines may index this page" });
  }
  if (/nofollow/.test(robots)) {
    findings.push({
      id: "nofollow",
      status: "warn",
      title: "Links on this page are marked nofollow",
      detail: "Search engines won't follow any link on this page to discover other pages.",
      fix: "Remove nofollow from the robots meta tag unless that is intended.",
    });
  }

  if (!page.canonicals.length) {
    findings.push({
      id: "canonical-missing",
      status: "warn",
      title: "No canonical link",
      detail: "A canonical link tells search engines which address is the main one when the same page has several (with tracking codes, www and non-www, http and https).",
      fix: `Add <link rel="canonical" href="${response.finalUrl}"> in the <head>.`,
    });
  } else if (page.canonicals.length > 1) {
    findings.push({
      id: "canonical-multiple",
      status: "fail",
      title: `${page.canonicals.length} canonical links that disagree`,
      detail: "With more than one, search engines may ignore them all.",
      fix: "Keep one canonical link.",
      items: page.canonicals,
    });
  } else {
    const canonical = page.canonicals[0];
    const same = normaliseForCompare(canonical) === normaliseForCompare(response.finalUrl);
    findings.push(
      same
        ? { id: "canonical", status: "pass", title: "Canonical points to this page", detail: canonical }
        : {
            id: "canonical",
            status: "info",
            title: "Canonical points to another address",
            detail: `${canonical}. That's right if this page is a copy or variant; otherwise this page won't rank on its own.`,
          },
    );
  }

  findings.push(
    page.viewport && /width\s*=\s*device-width/i.test(page.viewport)
      ? { id: "viewport", status: "pass", title: "Set up for phones (viewport tag)", detail: page.viewport }
      : {
          id: "viewport",
          status: "fail",
          title: "No mobile viewport tag",
          detail: "Phones will show the page zoomed out. Google indexes the mobile version of pages.",
          fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
        },
  );
  findings.push(
    page.lang
      ? { id: "lang", status: "pass", title: `Language declared: ${page.lang}` }
      : {
          id: "lang",
          status: "warn",
          title: "No language declared",
          detail: "Screen readers and translation tools use it; search engines use it as a hint.",
          fix: 'Add lang to the <html> tag, for example <html lang="en">.',
        },
  );
  findings.push(
    page.charset
      ? { id: "charset", status: "pass", title: `Character set declared: ${page.charset}` }
      : {
          id: "charset",
          status: "warn",
          title: "No character set declared",
          fix: 'Add <meta charset="utf-8"> as the first thing in the <head>.',
        },
  );
  findings.push(
    page.favicon
      ? { id: "favicon", status: "pass", title: "Has a favicon", detail: page.favicon }
      : {
          id: "favicon",
          status: "warn",
          title: "No favicon link",
          detail: "Google shows the favicon next to your result on phones.",
          fix: 'Add <link rel="icon" href="/favicon.svg"> (or .png / .ico, at least 48x48).',
        },
  );

  const sections: Section[] = [
    {
      id: "serp",
      title: "How it may look on Google",
      preview: {
        kind: "serp",
        url: response.finalUrl,
        title: title || new URL(response.finalUrl).hostname,
        description: description || page.text.slice(0, 160),
        favicon: page.favicon,
      },
    },
    { id: "meta", title: "Meta tags", findings },
  ];
  if (page.hreflang.length) {
    sections.push({
      id: "hreflang",
      title: "Language versions (hreflang)",
      table: { columns: ["Language", "Address"], rows: page.hreflang.map((h) => [h.lang, h.href]) },
    });
  }
  sections.push({
    id: "tags",
    title: "All tags found",
    facts: [
      ["Title", title || "—"],
      ["Description", description || "—"],
      ["Robots", page.metaRobots.join(" | ") || "— (default: index, follow)"],
      ["X-Robots-Tag header", response.headers["x-robots-tag"] ?? "—"],
      ["Canonical", page.canonicals.join(" | ") || "—"],
      ["Viewport", page.viewport ?? "—"],
      ["Language", page.lang ?? "—"],
      ["Charset", page.charset ?? "—"],
      ["Generator", page.generator ?? "—"],
    ],
  });
  return sections;
}

function normaliseForCompare(u: string) {
  try {
    const url = new URL(u);
    return `${url.protocol}//${url.host.toLowerCase()}${url.pathname.replace(/\/$/, "")}${url.search}`;
  } catch {
    return u;
  }
}

/* -------------------------------------------------------------- headings */

export function headingSections({ page }: LoadedPage): Section[] {
  const findings: Finding[] = [];
  const h1s = page.headings.filter((h) => h.level === 1);
  if (!h1s.length) {
    findings.push({
      id: "h1-missing",
      status: "fail",
      title: "No H1 heading",
      detail: "The H1 is the page's main headline. Readers and search engines use it to see what the page is about.",
      fix: "Add one <h1> near the top that says what the page is about.",
    });
  } else if (h1s.length > 1) {
    findings.push({
      id: "h1-multiple",
      status: "warn",
      title: `${h1s.length} H1 headings`,
      detail: "Allowed, but one clear main headline is easier for readers and screen readers.",
      fix: "Keep one H1 and make the others H2.",
      items: h1s.map((h) => h.text || "(empty)"),
    });
  } else {
    findings.push({ id: "h1", status: "pass", title: "One H1 heading", detail: `"${h1s[0].text}"` });
  }
  const skips: string[] = [];
  for (let i = 1; i < page.headings.length; i++) {
    const prev = page.headings[i - 1].level;
    const cur = page.headings[i].level;
    if (cur > prev + 1) skips.push(`H${prev} → H${cur}: "${page.headings[i].text}"`);
  }
  findings.push(
    skips.length
      ? {
          id: "skips",
          status: "warn",
          title: `${plural(skips.length, "skipped heading level")}`,
          detail: "Headings should step down one level at a time, like a table of contents.",
          fix: "Change the heading tags so each level follows the one above it (H2 under H1, H3 under H2).",
          items: list(skips),
        }
      : { id: "skips", status: "pass", title: "Heading levels step down in order" },
  );
  const empty = page.headings.filter((h) => !h.text);
  if (empty.length) {
    findings.push({
      id: "empty",
      status: "warn",
      title: `${plural(empty.length, "empty heading")}`,
      fix: "Give every heading text, or change it to a normal element if it's only there for styling.",
    });
  }
  const long = page.headings.filter((h) => h.text.length > 120);
  if (long.length) {
    findings.push({
      id: "long",
      status: "info",
      title: `${plural(long.length, "very long heading")}`,
      detail: "Headings work best as short labels; long text may be a paragraph styled as a heading.",
      items: list(long.map((h) => h.text.slice(0, 140))),
    });
  }
  return [
    { id: "checks", title: "Heading checks", findings },
    {
      id: "outline",
      title: `Outline (${plural(page.headings.length, "heading")})`,
      table: {
        columns: ["Level", "Text"],
        rows: page.headings.slice(0, 200).map((h) => [`H${h.level}`, `${"  ".repeat(h.level - 1)}${h.text || "(empty)"}`]),
        note: page.headings.length > 200 ? `First 200 of ${page.headings.length}.` : undefined,
      },
    },
  ];
}

/* ---------------------------------------------------------------- images */

export async function imageSections({ page }: LoadedPage): Promise<Section[]> {
  const imgs = page.images.filter((i) => i.src);
  const findings: Finding[] = [];
  if (!imgs.length) {
    return [{ id: "images", title: "Images", findings: [{ id: "none", status: "info", title: "No images on this page" }] }];
  }
  // Blur placeholders and tiny icons written into the page as data: addresses.
  const inline = (src: string) => src.startsWith("data:");
  const show = (src: string) => (inline(src) ? "inline image (data: address in the HTML)" : src);
  const noAlt = imgs.filter((i) => i.alt === null);
  findings.push(
    noAlt.length
      ? {
          id: "alt-missing",
          status: noAlt.length > imgs.length / 4 ? "fail" : "warn",
          title: `${plural(noAlt.length, "image")} without alt text`,
          detail: "Alt text is read aloud to blind visitors and tells search engines what an image shows (it helps in Google Images).",
          fix: 'Describe each image in a few words: alt="Red leather handbag with gold clasp". For decorative images use alt="".',
          items: list(noAlt.map((i) => show(i.src))),
        }
      : { id: "alt-missing", status: "pass", title: "Every image has an alt attribute" },
  );
  const emptyAlt = imgs.filter((i) => i.alt === "" && !inline(i.src));
  if (emptyAlt.length) {
    findings.push({
      id: "alt-empty",
      status: "info",
      title: `${plural(emptyAlt.length, "image")} marked decorative (alt="")`,
      detail: "Right for decoration; check none of these carry meaning (products, charts, people).",
      items: list([...new Set(emptyAlt.map((i) => i.src))], 10),
    });
  }
  const noSize = imgs.filter((i) => !i.width || !i.height);
  findings.push(
    noSize.length
      ? {
          id: "dimensions",
          status: "warn",
          title: `${plural(noSize.length, "image")} without width and height`,
          detail: "Without them the page jumps as images load (layout shift, part of Core Web Vitals).",
          fix: "Add width and height attributes with the image's real size; CSS can still make it responsive.",
          items: list(noSize.map((i) => show(i.src))),
        }
      : { id: "dimensions", status: "pass", title: "Every image has width and height" },
  );
  // Inline images cost no download, so only real files need lazy loading.
  const files = imgs.filter((i) => !inline(i.src));
  const eager = files.slice(3).filter((i) => i.loading !== "lazy");
  if (files.length > 4) {
    findings.push(
      eager.length
        ? {
            id: "lazy",
            status: "warn",
            title: `${plural(eager.length, "image")} below the top load straight away`,
            detail: "Images further down the page can wait until the visitor scrolls to them.",
            fix: 'Add loading="lazy" to images that are not in the first screen.',
            items: list(eager.map((i) => i.src), 10),
          }
        : { id: "lazy", status: "pass", title: "Images further down load lazily" },
    );
  }

  // Weigh up to 30 images with HEAD requests. Ask the way a browser does: image CDNs
  // (Unsplash, Cloudinary, imgix...) pick WebP or AVIF from this header, and without it
  // they send JPEG and the format check would blame the site for it.
  const asBrowser = { accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" };
  const sample = [...new Map(imgs.map((i) => [i.src, i])).values()].filter((i) => /^https?:/.test(i.src)).slice(0, 30);
  const weighed = await mapLimit(sample, 6, async (img) => {
    try {
      const res = await safeFetch(img.src, { method: "HEAD", timeoutMs: 6000, headers: asBrowser });
      let size = Number(res.headers["content-length"] ?? 0);
      let type = res.headers["content-type"] ?? "";
      if (res.status === 405 || res.status === 403 || !size) {
        const got = await safeFetch(img.src, { timeoutMs: 8000, maxBytes: 8 * 1024 * 1024, readBody: true, headers: asBrowser });
        size = got.transferBytes || got.bytes;
        type = got.headers["content-type"] ?? type;
      }
      return { src: img.src, size, type: type.split(";")[0], status: res.status };
    } catch {
      return { src: img.src, size: 0, type: "", status: 0 };
    }
  });
  const heavy = weighed.filter((w) => w.size > 200 * 1024);
  findings.push(
    heavy.length
      ? {
          id: "heavy",
          status: heavy.some((w) => w.size > 500 * 1024) ? "fail" : "warn",
          title: `${plural(heavy.length, "image")} over 200 KB`,
          detail: "Large images are the most common reason pages load slowly on phones.",
          fix: "Resize images to the size they're shown at and save them as WebP or AVIF (often 60 to 80% smaller).",
          items: heavy.map((w) => `${kb(w.size)}  ${w.src}`),
        }
      : { id: "heavy", status: "pass", title: `No image over 200 KB (checked ${sample.length})` },
  );
  const old = weighed.filter((w) => /image\/(jpeg|png|gif|bmp)/.test(w.type));
  if (old.length) {
    findings.push({
      id: "format",
      status: old.length > weighed.length / 2 ? "warn" : "info",
      title: `${plural(old.length, "image")} in older formats (JPEG / PNG / GIF)`,
      fix: "Serve WebP or AVIF; every current browser supports them.",
      items: list(old.map((w) => w.src), 10),
    });
  }
  const broken = weighed.filter((w) => w.status >= 400 || w.status === 0);
  if (broken.length) {
    findings.push({
      id: "broken",
      status: "fail",
      title: `${plural(broken.length, "image")} that don't load`,
      fix: "Fix or remove these image addresses.",
      items: broken.map((w) => `${w.status || "no answer"}  ${w.src}`),
    });
  }
  return [
    { id: "images", title: `Image checks (${plural(imgs.length, "image")})`, findings },
    {
      id: "list",
      title: "Images",
      table: {
        columns: ["Image", "Alt text", "Size", "Type"],
        rows: imgs.slice(0, 100).map((i) => {
          const w = weighed.find((x) => x.src === i.src);
          return [show(i.src), i.alt === null ? "(missing)" : i.alt || '""', w?.size ? kb(w.size) : "—", w?.type || "—"];
        }),
        note: imgs.length > 100 ? `First 100 of ${imgs.length}.` : undefined,
      },
    },
  ];
}

/* ---------------------------------------------------------------- social */

export async function socialSections({ response, page }: LoadedPage): Promise<Section[]> {
  const og = page.og;
  const tw = page.twitter;
  const title = og["og:title"] || tw["twitter:title"] || page.titles[0] || "";
  const description = og["og:description"] || tw["twitter:description"] || page.descriptions[0] || "";
  const image = og["og:image"] || tw["twitter:image"] || "";
  const imageUrl = image ? safeResolve(image, response.finalUrl) : null;
  const findings: Finding[] = [];
  const need: [string, string][] = [
    ["og:title", "The headline shown on the shared card."],
    ["og:description", "One or two lines under the headline."],
    ["og:image", "The picture on the card. Without it most apps show a plain link."],
    ["og:url", "The page's main address."],
    ["og:type", 'Usually "website" or "article".'],
  ];
  for (const [key, why] of need) {
    findings.push(
      og[key]
        ? { id: key, status: "pass", title: `${key} is set`, detail: og[key] }
        : {
            id: key,
            status: key === "og:image" || key === "og:title" ? "fail" : "warn",
            title: `${key} is missing`,
            detail: why,
            fix: `Add <meta property="${key}" content="..."> in the <head>.`,
          },
    );
  }
  findings.push(
    tw["twitter:card"]
      ? { id: "twitter:card", status: "pass", title: `twitter:card is set (${tw["twitter:card"]})` }
      : {
          id: "twitter:card",
          status: "warn",
          title: "twitter:card is missing",
          detail: "X shows a small card or none without it.",
          fix: '<meta name="twitter:card" content="summary_large_image">',
        },
  );
  if (imageUrl) {
    try {
      const res = await safeFetch(imageUrl, { method: "HEAD", timeoutMs: 6000 });
      const type = res.headers["content-type"] ?? "";
      const size = Number(res.headers["content-length"] ?? 0);
      if (res.status >= 400) {
        findings.push({
          id: "image-load",
          status: "fail",
          title: `The share image doesn't load (${res.status})`,
          fix: "Point og:image to an image that exists, with a full https:// address.",
          items: [imageUrl],
        });
      } else if (type && !type.startsWith("image/")) {
        findings.push({ id: "image-type", status: "fail", title: `The share image is ${type}, not an image`, items: [imageUrl] });
      } else if (size > 5 * 1024 * 1024) {
        findings.push({
          id: "image-size",
          status: "warn",
          title: `The share image is ${kb(size)}`,
          detail: "WhatsApp and some apps skip images over about 5 MB (WhatsApp prefers under 300 KB).",
          fix: "Use a 1200 x 630 JPEG or PNG under 300 KB.",
        });
      } else {
        findings.push({ id: "image-load", status: "pass", title: `The share image loads${size ? ` (${kb(size)})` : ""}` });
      }
    } catch (error) {
      findings.push({ id: "image-load", status: "fail", title: "The share image couldn't be reached", detail: (error as Error).message });
    }
  }
  return [
    {
      id: "preview",
      title: "Preview when shared",
      preview: {
        kind: "social",
        url: response.finalUrl,
        title,
        description,
        image: imageUrl,
        site: og["og:site_name"] || new URL(response.finalUrl).hostname,
      },
    },
    { id: "checks", title: "Open Graph and X (Twitter) tags", findings },
    {
      id: "tags",
      title: "All social tags",
      table: {
        columns: ["Tag", "Value"],
        rows: [...Object.entries(og), ...Object.entries(tw)],
      },
    },
  ];
}

function safeResolve(href: string, base: string) {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

/* -------------------------------------------------------- structured data */

const EXPECTED: Record<string, string[]> = {
  Organization: ["name", "url", "logo"],
  LocalBusiness: ["name", "address", "telephone"],
  Product: ["name", "image", "offers"],
  Offer: ["price", "priceCurrency"],
  Article: ["headline", "image", "datePublished", "author"],
  NewsArticle: ["headline", "image", "datePublished", "author"],
  BlogPosting: ["headline", "image", "datePublished", "author"],
  BreadcrumbList: ["itemListElement"],
  FAQPage: ["mainEntity"],
  WebSite: ["name", "url"],
  Event: ["name", "startDate", "location"],
  Recipe: ["name", "image", "recipeIngredient"],
  JobPosting: ["title", "datePosted", "description", "hiringOrganization"],
  Course: ["name", "description", "provider"],
  VideoObject: ["name", "thumbnailUrl", "uploadDate"],
  Person: ["name"],
};

interface Node {
  type: string;
  props: Record<string, unknown>;
}

function collectNodes(value: unknown, out: Node[]) {
  if (Array.isArray(value)) {
    for (const v of value) collectNodes(v, out);
    return;
  }
  if (!value || typeof value !== "object") return;
  const obj = value as Record<string, unknown>;
  if (obj["@graph"]) collectNodes(obj["@graph"], out);
  const t = obj["@type"];
  if (t) {
    const types = Array.isArray(t) ? t : [t];
    for (const type of types) out.push({ type: String(type).replace(/^https?:\/\/schema\.org\//, ""), props: obj });
  }
  for (const [key, v] of Object.entries(obj)) {
    if (key !== "@graph" && v && typeof v === "object") collectNodes(v, out);
  }
}

export function structuredDataSections({ page }: LoadedPage): Section[] {
  const findings: Finding[] = [];
  const nodes: Node[] = [];
  const broken = page.jsonLd.filter((b) => b.error);
  for (const block of page.jsonLd) if (!block.error) collectNodes(block.data, nodes);
  if (!page.jsonLd.length && !page.microdataTypes.length) {
    findings.push({
      id: "none",
      status: "warn",
      title: "No structured data",
      detail: "Structured data (schema.org) tells search engines and AI assistants exactly what the page is: a product with a price, a business with opening hours, an article with an author. It can earn rich results (stars, prices, FAQs).",
      fix: "Add JSON-LD for what the page is. Our Schema generator writes it for you.",
    });
  }
  for (const block of broken) {
    findings.push({
      id: "invalid-json",
      status: "fail",
      title: "A JSON-LD block is not valid JSON",
      detail: block.error,
      fix: "Fix the syntax (a missing comma or quote is usual); search engines ignore the whole block otherwise.",
      items: [block.raw.slice(0, 300)],
    });
  }
  const seen = new Set<string>();
  for (const node of nodes) {
    const expected = EXPECTED[node.type];
    if (!expected) continue;
    const missing = expected.filter((p) => node.props[p] === undefined || node.props[p] === "");
    const key = `${node.type}:${missing.join(",")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push(
      missing.length
        ? {
            id: `${node.type}-props`,
            status: "warn",
            title: `${node.type}: missing ${missing.join(", ")}`,
            detail: "Google needs these properties to show a rich result for this type.",
            fix: `Add ${missing.map((m) => `"${m}"`).join(", ")} to the ${node.type} object.`,
          }
        : { id: `${node.type}-props`, status: "pass", title: `${node.type} has its key properties` },
    );
  }
  if (nodes.length && !findings.some((f) => f.status !== "pass")) {
    findings.push({ id: "valid", status: "pass", title: `${plural(page.jsonLd.length, "JSON-LD block")} parsed without errors` });
  }
  const types = [...new Set(nodes.map((n) => n.type))];
  const sections: Section[] = [
    { id: "checks", title: "Structured data checks", findings },
    {
      id: "types",
      title: "Types found",
      facts: [
        ["JSON-LD blocks", String(page.jsonLd.length)],
        ["Types (JSON-LD)", types.join(", ") || "—"],
        ["Types (microdata)", page.microdataTypes.join(", ") || "—"],
      ],
    },
  ];
  page.jsonLd.slice(0, 6).forEach((block, i) => {
    sections.push({
      id: `block-${i}`,
      title: `JSON-LD block ${i + 1}`,
      code: {
        label: "json",
        text: block.data ? JSON.stringify(block.data, null, 2).slice(0, 20000) : block.raw.slice(0, 20000),
      },
    });
  });
  return sections;
}

/* --------------------------------------------------------------- content */

export function contentSections({ response, page, html }: LoadedPage): Section[] {
  const stats = analyseText(page.text, 20);
  const findings: Finding[] = [];
  findings.push(
    page.wordCount < 300
      ? {
          id: "thin",
          status: page.wordCount < 100 ? "fail" : "warn",
          title: `Thin content: ${plural(page.wordCount, "word")}`,
          detail: "Pages with little text rarely rank unless they are tools, product pages or similar. Answer the visitor's question fully.",
          fix: "Add useful text: what it is, who it's for, how it works, prices, questions people ask.",
        }
      : { id: "thin", status: "pass", title: `${plural(page.wordCount, "word")} of content` },
  );
  findings.push(
    page.textRatio < 0.1
      ? {
          id: "ratio",
          status: "info",
          title: `Text is ${(page.textRatio * 100).toFixed(1)}% of the HTML`,
          detail: "Not a ranking factor on its own, but a very low share often means heavy markup or inline scripts slowing the page.",
        }
      : { id: "ratio", status: "pass", title: `Text is ${(page.textRatio * 100).toFixed(1)}% of the HTML` },
  );
  if (stats.readingEase !== null) {
    findings.push({
      id: "readability",
      status: stats.readingEase >= 50 ? "pass" : "info",
      title: `Reading ease ${stats.readingEase}/100`,
      detail: readingEaseLabel(stats.readingEase),
    });
  }
  const top = stats.keywords.one[0];
  if (top && top.density > 5 && stats.words > 150) {
    findings.push({
      id: "stuffing",
      status: "warn",
      title: `"${top.phrase}" is ${top.density}% of all words`,
      detail: "Repeating one word this often reads badly and can look like keyword stuffing.",
      fix: "Use natural variations and synonyms.",
    });
  }
  const title = (page.titles[0] ?? "").toLowerCase();
  const h1 = (page.headings.find((h) => h.level === 1)?.text ?? "").toLowerCase();
  const mainTerms = stats.keywords.one.slice(0, 5).map((k) => k.phrase);
  const inTitle = mainTerms.filter((t) => title.includes(t));
  findings.push(
    inTitle.length
      ? { id: "focus", status: "pass", title: "The title uses the page's main words", detail: inTitle.join(", ") }
      : {
          id: "focus",
          status: "info",
          title: "The title doesn't use the page's most frequent words",
          detail: `Most used: ${mainTerms.join(", ") || "—"}. Title: "${page.titles[0] ?? ""}". H1: "${h1}".`,
        },
  );
  const kw = (rows: typeof stats.keywords.one) => rows.map((r) => [r.phrase, r.count, `${r.density}%`]);
  return [
    { id: "checks", title: "Content checks", findings },
    {
      id: "stats",
      title: "Text statistics",
      metrics: [
        { label: "Words", value: stats.words.toLocaleString("en") },
        { label: "Sentences", value: stats.sentences.toLocaleString("en") },
        { label: "Reading time", value: `${stats.readingMinutes} min` },
        { label: "Reading ease", value: stats.readingEase === null ? "—" : `${stats.readingEase}/100` },
        { label: "Page size", value: kb(Buffer.byteLength(html)) },
        { label: "Text share", value: `${(page.textRatio * 100).toFixed(1)}%` },
      ],
    },
    { id: "one", title: "Top words", table: { columns: ["Word", "Count", "Density"], rows: kw(stats.keywords.one) } },
    { id: "two", title: "Top two-word phrases", table: { columns: ["Phrase", "Count", "Density"], rows: kw(stats.keywords.two) } },
    { id: "three", title: "Top three-word phrases", table: { columns: ["Phrase", "Count", "Density"], rows: kw(stats.keywords.three) } },
    { id: "source", title: "Where this came from", facts: [["Page", response.finalUrl]] },
  ];
}

/* -------------------------------------------------------------- resources */

export function resourceSections({ response, page }: LoadedPage): Section[] {
  const pageUrl = new URL(response.finalUrl);
  const secure = pageUrl.protocol === "https:";
  // One entry per file; a file used both as src and in a srcset counts as the src.
  const byKey = new Map<string, PageResource>();
  for (const r of page.resources) {
    const key = `${r.kind} ${r.url}`;
    const seen = byKey.get(key);
    if (!seen || (seen.variant && !r.variant)) byKey.set(key, r);
  }
  const res = [...byKey.values()];
  const findings: Finding[] = [];

  const insecure = secure ? res.filter((r) => r.url.startsWith("http:")) : [];
  const active = insecure.filter((r) => ["script", "stylesheet", "iframe", "font", "form"].includes(r.kind));
  const passive = insecure.filter((r) => !active.includes(r));
  if (active.length) {
    findings.push({
      id: "mixed-active",
      status: "fail",
      title: `${plural(active.length, "file")} loaded over http:// on a secure page`,
      detail: "Browsers block insecure scripts, styles, frames and form targets on an https page, so these parts of the page don't work.",
      fix: "Change each address to https:// (or a relative address), and make sure the other server supports https.",
      items: list(active.map((r) => `${r.kind}  ${r.url}`)),
    });
  }
  if (passive.length) {
    findings.push({
      id: "mixed-passive",
      status: "warn",
      title: `${plural(passive.length, "image or media file")} over http://`,
      detail: "Browsers try to upgrade these to https and drop them if that fails. Some show a \"Not secure\" warning.",
      fix: "Change each address to https://.",
      items: list(passive.map((r) => r.url)),
    });
  }
  if (secure && !insecure.length) findings.push({ id: "mixed", status: "pass", title: "No mixed content: every file loads over https" });

  const blockingScripts = res.filter((r) => r.kind === "script" && r.blocking);
  findings.push(
    blockingScripts.length
      ? {
          id: "blocking-scripts",
          status: "warn",
          title: `${plural(blockingScripts.length, "script")} in the <head> ${blockingScripts.length === 1 ? "holds" : "hold"} up the page`,
          detail: "The browser stops building the page until each of these downloads and runs.",
          fix: 'Add defer (or async for independent scripts like analytics) to each <script src>, or move it to the end of <body>.',
          items: list(blockingScripts.map((r) => r.url)),
        }
      : { id: "blocking-scripts", status: "pass", title: "No script in the <head> holds up the page" },
  );
  const blockingCss = res.filter((r) => r.kind === "stylesheet" && r.blocking);
  if (blockingCss.length > 2) {
    findings.push({
      id: "blocking-css",
      status: "info",
      title: `${plural(blockingCss.length, "stylesheet")} load before the first paint`,
      detail: "Each one is a request the first screen waits for.",
      fix: "Combine them, and inline the small part the first screen needs.",
      items: list(blockingCss.map((r) => r.url)),
    });
  }

  const site = (h: string) => h.replace(/^www\./, "");
  const hosts = new Map<string, number>();
  for (const r of res) {
    if (r.kind === "form") continue;
    try {
      const host = new URL(r.url).hostname;
      if (site(host) !== site(pageUrl.hostname)) hosts.set(host, (hosts.get(host) ?? 0) + 1);
    } catch {
      /* skip */
    }
  }
  if (hosts.size) {
    findings.push({
      id: "third-party",
      status: hosts.size > 10 ? "warn" : "info",
      title: `Files from ${plural(hosts.size, "other site")}`,
      detail: "Each new site costs a connection (often 100 to 300 ms on phones), and its scripts can slow or break your page.",
      fix: hosts.size > 10 ? "Drop the ones you don't need, and host fonts and small libraries yourself." : undefined,
      items: [...hosts.entries()].sort((x, y) => y[1] - x[1]).map(([h, n]) => `${h} (${plural(n, "file")})`),
    });
  }

  const count = (k: string) => res.filter((r) => r.kind === k && !r.variant).length;
  // srcset sizes are alternatives to one image: list them only when insecure.
  const listed = res.filter((r) => !r.variant || insecure.includes(r));
  const variants = res.length - listed.length;
  const note = [
    listed.length > 150 ? `First 150 of ${listed.length}.` : "",
    variants ? `${plural(variants, "other image size")} from srcset not listed.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return [
    { id: "checks", title: "Page files and mixed content", findings },
    {
      id: "counts",
      title: "What the page loads",
      metrics: [
        { label: "Scripts", value: String(count("script")) },
        { label: "Stylesheets", value: String(count("stylesheet")) },
        { label: "Images", value: String(count("image")) },
        { label: "Frames", value: String(count("iframe")) },
        { label: "Other sites", value: String(hosts.size) },
      ],
    },
    {
      id: "list",
      title: "Files",
      table: {
        columns: ["Type", "Address", "Blocks first paint"],
        rows: listed.slice(0, 150).map((r) => [r.kind, r.url, r.blocking ? "Yes" : ""]),
        note: note || undefined,
      },
    },
  ];
}

/* ------------------------------------------------------------- utilities */

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
      }
    }),
  );
  return results;
}
