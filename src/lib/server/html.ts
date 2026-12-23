import "server-only";
import { parseDocument } from "htmlparser2";
import { findAll, getAttributeValue, removeElement } from "domutils";
import { isTag, isText, type AnyNode, type Document, type Element } from "domhandler";

const BLOCK = new Set([
  "address", "article", "aside", "blockquote", "br", "dd", "div", "dl", "dt", "figcaption", "figure", "footer",
  "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section",
  "table", "td", "th", "tr", "ul", "option", "label", "button",
]);

/** Text of a node with a space wherever a line break or block boundary would show one. */
function textContent(node: AnyNode | AnyNode[]): string {
  const out: string[] = [];
  const walk = (n: AnyNode) => {
    if (isText(n)) out.push(n.data);
    else if (isTag(n)) {
      const block = BLOCK.has(n.name);
      if (block) out.push(" ");
      n.children.forEach(walk);
      if (block) out.push(" ");
    } else if ("children" in n) (n.children as AnyNode[]).forEach(walk);
  };
  (Array.isArray(node) ? node : [node]).forEach(walk);
  return out.join("").replace(/&nbsp;/g, " ");
}

export interface Heading {
  level: number;
  text: string;
}

export interface PageLink {
  href: string;
  text: string;
  rel: string;
  internal: boolean;
}

export interface PageImage {
  src: string;
  alt: string | null;
  width: string | null;
  height: string | null;
  loading: string | null;
  srcset: boolean;
}

/** A file the page loads by itself (not a link the visitor clicks). */
export interface PageResource {
  kind: "script" | "stylesheet" | "image" | "iframe" | "media" | "font" | "form" | "other";
  url: string;
  /** In the <head> and loaded in a way that stops the page showing until it arrives. */
  blocking: boolean;
  /** One of several sizes in a srcset: the browser loads only one of them. */
  variant?: boolean;
}

export interface JsonLdBlock {
  raw: string;
  data?: unknown;
  error?: string;
}

export interface ParsedPage {
  lang: string | null;
  titles: string[];
  descriptions: string[];
  metaRobots: string[];
  canonicals: string[];
  viewport: string | null;
  charset: string | null;
  generator: string | null;
  hreflang: { lang: string; href: string }[];
  og: Record<string, string>;
  twitter: Record<string, string>;
  favicon: string | null;
  headings: Heading[];
  links: PageLink[];
  images: PageImage[];
  jsonLd: JsonLdBlock[];
  microdataTypes: string[];
  scripts: number;
  stylesheets: number;
  resources: PageResource[];
  /** Visible text of the main content, whitespace collapsed. */
  text: string;
  wordCount: number;
  /** Share of the HTML that is visible text, 0 to 1. */
  textRatio: number;
}

const tag = (name: string) => (el: Element) => el.name === name;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function resolve(href: string | undefined, base: URL): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || /^(javascript|mailto|tel|data|sms|whatsapp):/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function sameSite(a: URL, b: URL) {
  const strip = (h: string) => h.replace(/^www\./, "");
  return strip(a.hostname) === strip(b.hostname);
}

export function parsePage(html: string, pageUrl: string): ParsedPage {
  const doc: Document = parseDocument(html, { lowerCaseTags: true, lowerCaseAttributeNames: true });
  const base = new URL(pageUrl);
  const baseEl = findAll(tag("base"), doc.children)[0];
  const baseHref = baseEl ? resolve(getAttributeValue(baseEl, "href"), base) : null;
  const linkBase = baseHref ? new URL(baseHref) : base;

  const htmlEl = findAll(tag("html"), doc.children)[0];
  const metas = findAll(tag("meta"), doc.children);
  const linkEls = findAll(tag("link"), doc.children);
  const meta = (pred: (el: Element) => boolean) =>
    metas.filter(pred).map((el) => clean(getAttributeValue(el, "content") ?? ""));
  const nameIs = (n: string) => (el: Element) => (getAttributeValue(el, "name") ?? "").toLowerCase() === n;
  const relHas = (el: Element, r: string) =>
    (getAttributeValue(el, "rel") ?? "").toLowerCase().split(/\s+/).includes(r);

  const og: Record<string, string> = {};
  const twitter: Record<string, string> = {};
  for (const el of metas) {
    const property = (getAttributeValue(el, "property") ?? getAttributeValue(el, "name") ?? "").toLowerCase();
    const content = clean(getAttributeValue(el, "content") ?? "");
    if (property.startsWith("og:") && !(property in og)) og[property] = content;
    if (property.startsWith("twitter:") && !(property in twitter)) twitter[property] = content;
  }

  const charsetEl = metas.find((el) => getAttributeValue(el, "charset"));
  const httpEquivCharset = metas
    .map((el) => /charset=([\w-]+)/i.exec(getAttributeValue(el, "content") ?? "")?.[1])
    .find(Boolean);

  const headings: Heading[] = findAll((el) => /^h[1-6]$/.test(el.name), doc.children).map((el) => ({
    level: Number(el.name[1]),
    text: clean(textContent(el)),
  }));

  const links: PageLink[] = [];
  for (const el of findAll(tag("a"), doc.children)) {
    const href = resolve(getAttributeValue(el, "href"), linkBase);
    if (!href) continue;
    links.push({
      href,
      text: clean(textContent(el)) || clean(getAttributeValue(el, "aria-label") ?? "") || imgAlt(el),
      rel: (getAttributeValue(el, "rel") ?? "").toLowerCase(),
      internal: sameSite(new URL(href), base),
    });
  }

  const images: PageImage[] = findAll(tag("img"), doc.children).map((el) => ({
    src:
      resolve(getAttributeValue(el, "src") ?? getAttributeValue(el, "data-src"), linkBase) ??
      (getAttributeValue(el, "src") ?? "").slice(0, 120),
    alt: el.attribs.alt === undefined ? null : clean(el.attribs.alt),
    width: getAttributeValue(el, "width") ?? null,
    height: getAttributeValue(el, "height") ?? null,
    loading: getAttributeValue(el, "loading") ?? null,
    srcset: Boolean(getAttributeValue(el, "srcset")),
  }));

  const scriptEls = findAll(tag("script"), doc.children);
  const jsonLd: JsonLdBlock[] = scriptEls
    .filter((el) => (getAttributeValue(el, "type") ?? "").toLowerCase().includes("ld+json"))
    .map((el) => {
      const raw = textContent(el).trim();
      try {
        return { raw, data: JSON.parse(raw) as unknown };
      } catch (error) {
        return { raw, error: (error as Error).message };
      }
    });

  const microdataTypes = [
    ...new Set(
      findAll((el) => Boolean(el.attribs.itemtype), doc.children).map((el) =>
        (el.attribs.itemtype ?? "").replace(/^https?:\/\/schema\.org\//, ""),
      ),
    ),
  ];

  const hreflang = linkEls
    .filter((el) => relHas(el, "alternate") && getAttributeValue(el, "hreflang"))
    .map((el) => ({
      lang: getAttributeValue(el, "hreflang") ?? "",
      href: resolve(getAttributeValue(el, "href"), linkBase) ?? getAttributeValue(el, "href") ?? "",
    }));

  const iconEl = linkEls.find((el) => relHas(el, "icon"));

  const result: Omit<ParsedPage, "text" | "wordCount" | "textRatio"> = {
    lang: htmlEl ? (getAttributeValue(htmlEl, "lang") ?? null) : null,
    titles: findAll(tag("title"), doc.children)
      .filter((el) => !isInside(el, "svg"))
      .map((el) => clean(textContent(el))),
    descriptions: meta(nameIs("description")),
    metaRobots: meta((el) => ["robots", "googlebot"].includes((getAttributeValue(el, "name") ?? "").toLowerCase())),
    canonicals: linkEls
      .filter((el) => relHas(el, "canonical"))
      .map((el) => resolve(getAttributeValue(el, "href"), linkBase) ?? getAttributeValue(el, "href") ?? ""),
    viewport: meta(nameIs("viewport"))[0] ?? null,
    charset: charsetEl ? (getAttributeValue(charsetEl, "charset") ?? null) : (httpEquivCharset ?? null),
    generator: meta(nameIs("generator"))[0] ?? null,
    hreflang,
    og,
    twitter,
    favicon: iconEl ? resolve(getAttributeValue(iconEl, "href"), linkBase) : null,
    headings,
    links,
    images,
    jsonLd,
    microdataTypes,
    scripts: scriptEls.filter((el) => getAttributeValue(el, "src")).length,
    stylesheets: linkEls.filter((el) => relHas(el, "stylesheet")).length,
    resources: collectResources(doc, linkBase, relHas),
  };

  // Visible text: drop what never shows, then prefer <main> / <article>.
  for (const el of findAll(
    (el) => ["script", "style", "noscript", "template", "svg", "iframe", "head"].includes(el.name),
    doc.children,
  )) {
    removeElement(el);
  }
  const allText = clean(textContent(doc));
  const main = findAll(tag("main"), doc.children)[0] ?? findAll(tag("article"), doc.children)[0];
  let text: string;
  if (main) {
    text = clean(textContent(main));
  } else {
    for (const el of findAll((el) => ["nav", "header", "footer", "aside"].includes(el.name), doc.children)) {
      removeElement(el);
    }
    text = clean(textContent(doc));
  }
  if (text.split(" ").length < 50) text = allText;
  const wordCount = countWords(text);
  return {
    ...result,
    text,
    wordCount,
    textRatio: html.length ? Math.min(1, Buffer.byteLength(allText) / Buffer.byteLength(html)) : 0,
  };
}

function collectResources(doc: Document, base: URL, relHas: (el: Element, r: string) => boolean): PageResource[] {
  const out: PageResource[] = [];
  const add = (kind: PageResource["kind"], raw: string | undefined, blocking = false, variant = false) => {
    const url = resolve(raw, base);
    if (url) out.push(variant ? { kind, url, blocking, variant } : { kind, url, blocking });
  };
  const srcset = (value: string | undefined) => (value ?? "").split(",").map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
  for (const el of findAll(() => true, doc.children)) {
    const a = (n: string) => getAttributeValue(el, n);
    switch (el.name) {
      case "script": {
        if (!a("src")) break;
        const type = (a("type") ?? "").toLowerCase();
        // nomodule scripts are for old browsers: current ones skip them.
        const deferred = a("async") !== undefined || a("defer") !== undefined || a("nomodule") !== undefined || type === "module";
        add("script", a("src"), isInside(el, "head") && !deferred && !/json|template/.test(type));
        break;
      }
      case "link": {
        if (relHas(el, "stylesheet")) {
          const media = (a("media") ?? "all").toLowerCase();
          add("stylesheet", a("href"), isInside(el, "head") && !relHas(el, "alternate") && a("disabled") === undefined && /all|screen/.test(media));
        } else if (relHas(el, "preload") && a("as") === "font") add("font", a("href"));
        else if (relHas(el, "icon") || relHas(el, "manifest") || relHas(el, "preload") || relHas(el, "modulepreload")) add("other", a("href"));
        break;
      }
      case "img":
        add("image", a("src") ?? a("data-src"));
        for (const u of srcset(a("srcset"))) add("image", u, false, true);
        break;
      case "source":
        add("media", a("src"));
        for (const u of srcset(a("srcset"))) add("image", u, false, true);
        break;
      case "iframe":
        add("iframe", a("src"));
        break;
      case "video":
      case "audio":
      case "embed":
      case "track":
        add("media", a("src"));
        if (el.name === "video") add("image", a("poster"));
        break;
      case "object":
        add("media", a("data"));
        break;
      case "form":
        add("form", a("action"));
        break;
    }
  }
  return out;
}

function imgAlt(el: Element): string {
  const img = findAll(tag("img"), el.children)[0];
  return img ? clean(getAttributeValue(img, "alt") ?? "") : "";
}

function isInside(el: Element, name: string): boolean {
  let parent = el.parent;
  while (parent && "name" in parent) {
    if ((parent as Element).name === name) return true;
    parent = parent.parent;
  }
  return false;
}

export function countWords(text: string): number {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu);
  return words ? words.length : 0;
}
