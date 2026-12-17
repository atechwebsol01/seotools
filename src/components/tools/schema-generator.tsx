"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "../report/parts";

type Kind = "Organization" | "LocalBusiness" | "Product" | "Article" | "FAQPage" | "BreadcrumbList";

const KINDS: { id: Kind; label: string }[] = [
  { id: "Organization", label: "Organization" },
  { id: "LocalBusiness", label: "Local business" },
  { id: "Product", label: "Product" },
  { id: "Article", label: "Article / blog post" },
  { id: "FAQPage", label: "FAQ" },
  { id: "BreadcrumbList", label: "Breadcrumbs" },
];

type Fields = Record<string, string>;

const FIELDS: Record<Exclude<Kind, "FAQPage" | "BreadcrumbList">, [string, string, string?][]> = {
  Organization: [
    ["name", "Name"],
    ["url", "Website", "https://"],
    ["logo", "Logo address", "https://…/logo.png"],
    ["email", "Email"],
    ["telephone", "Phone", "+234…"],
    ["sameAs", "Social profiles (one per line)", "https://x.com/…"],
  ],
  LocalBusiness: [
    ["name", "Business name"],
    ["url", "Website", "https://"],
    ["image", "Photo or logo address", "https://"],
    ["telephone", "Phone", "+234…"],
    ["streetAddress", "Street address"],
    ["addressLocality", "City / town"],
    ["addressRegion", "State"],
    ["postalCode", "Postcode"],
    ["addressCountry", "Country code", "NG"],
    ["openingHours", "Opening hours", "Mo-Fr 09:00-18:00, Sa 10:00-16:00"],
    ["priceRange", "Price range", "₦₦"],
  ],
  Product: [
    ["name", "Product name"],
    ["image", "Image address", "https://"],
    ["description", "Description"],
    ["brand", "Brand"],
    ["sku", "SKU"],
    ["price", "Price", "25000"],
    ["priceCurrency", "Currency", "NGN"],
    ["availability", "Availability", "InStock"],
    ["url", "Product page address", "https://"],
    ["ratingValue", "Average rating (optional)", "4.6"],
    ["reviewCount", "Number of reviews (optional)", "38"],
  ],
  Article: [
    ["headline", "Headline"],
    ["image", "Image address", "https://"],
    ["author", "Author name"],
    ["datePublished", "Published", "2026-12-17"],
    ["dateModified", "Updated (optional)"],
    ["publisher", "Publisher name"],
    ["publisherLogo", "Publisher logo address", "https://"],
  ],
};

/** Drops empty strings, empty lists and objects left with nothing but their @type. */
const clean = (o: unknown): unknown => {
  if (typeof o === "string") return o.trim() || undefined;
  if (Array.isArray(o)) {
    const list = o.map(clean).filter((v) => v !== undefined);
    return list.length ? list : undefined;
  }
  if (o && typeof o === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
      const c = clean(v);
      if (c !== undefined) out[k] = c;
    }
    return Object.keys(out).some((k) => !k.startsWith("@")) ? out : undefined;
  }
  return o;
};

export function SchemaGenerator() {
  const [kind, setKind] = useState<Kind>("LocalBusiness");
  const [f, setF] = useState<Fields>({});
  const [pairs, setPairs] = useState<{ a: string; b: string }[]>([{ a: "", b: "" }]);
  const v = (k: string) => f[k] ?? "";

  const json = useMemo(() => {
    let data: Record<string, unknown>;
    switch (kind) {
      case "Organization":
        data = {
          "@context": "https://schema.org",
          "@type": "Organization",
          name: v("name"),
          url: v("url"),
          logo: v("logo"),
          email: v("email"),
          telephone: v("telephone"),
          sameAs: v("sameAs").split("\n").map((s) => s.trim()).filter(Boolean),
        };
        break;
      case "LocalBusiness":
        data = {
          "@context": "https://schema.org",
          "@type": "LocalBusiness",
          name: v("name"),
          url: v("url"),
          image: v("image"),
          telephone: v("telephone"),
          priceRange: v("priceRange"),
          openingHours: v("openingHours").split(",").map((s) => s.trim()).filter(Boolean),
          address: {
            "@type": "PostalAddress",
            streetAddress: v("streetAddress"),
            addressLocality: v("addressLocality"),
            addressRegion: v("addressRegion"),
            postalCode: v("postalCode"),
            addressCountry: v("addressCountry"),
          },
        };
        break;
      case "Product":
        data = {
          "@context": "https://schema.org",
          "@type": "Product",
          name: v("name"),
          image: v("image"),
          description: v("description"),
          sku: v("sku"),
          brand: { "@type": "Brand", name: v("brand") },
          offers: {
            "@type": "Offer",
            price: v("price"),
            priceCurrency: v("priceCurrency"),
            availability: v("availability") ? `https://schema.org/${v("availability").replace(/^https?:\/\/schema\.org\//, "")}` : "",
            url: v("url"),
          },
          aggregateRating: { "@type": "AggregateRating", ratingValue: v("ratingValue"), reviewCount: v("reviewCount") },
        };
        break;
      case "Article":
        data = {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: v("headline"),
          image: v("image"),
          datePublished: v("datePublished"),
          dateModified: v("dateModified"),
          author: { "@type": "Person", name: v("author") },
          publisher: { "@type": "Organization", name: v("publisher"), logo: { "@type": "ImageObject", url: v("publisherLogo") } },
        };
        break;
      case "FAQPage":
        data = {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: pairs
            .filter((p) => p.a.trim() && p.b.trim())
            .map((p) => ({ "@type": "Question", name: p.a.trim(), acceptedAnswer: { "@type": "Answer", text: p.b.trim() } })),
        };
        break;
      case "BreadcrumbList":
        data = {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: pairs
            .filter((p) => p.a.trim())
            .map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.a.trim(), item: p.b.trim() || undefined })),
        };
        break;
    }
    return `<script type="application/ld+json">\n${JSON.stringify(clean(data) ?? data, null, 2)}\n</script>`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, f, pairs]);

  const pairMode = kind === "FAQPage" || kind === "BreadcrumbList";
  return (
    <div className="two-col">
      <div className="form-grid">
        <div>
          <label className="lbl" htmlFor="sg-kind">
            What does the page describe?
          </label>
          <select
            id="sg-kind"
            className="field"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Kind);
              setPairs([{ a: "", b: "" }]);
            }}
          >
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        {!pairMode &&
          FIELDS[kind as keyof typeof FIELDS].map(([key, label, ph]) => (
            <div key={`${kind}-${key}`}>
              <label className="lbl" htmlFor={`sg-${key}`}>
                {label}
              </label>
              {key === "sameAs" || key === "description" ? (
                <textarea id={`sg-${key}`} className="field" style={{ minHeight: "5rem" }} placeholder={ph} value={v(key)} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
              ) : key === "availability" ? (
                <select id={`sg-${key}`} className="field" value={v(key) || "InStock"} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
                  {["InStock", "OutOfStock", "PreOrder", "BackOrder", "LimitedAvailability"].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              ) : (
                <input id={`sg-${key}`} className="field" placeholder={ph} value={v(key)} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
              )}
            </div>
          ))}
        {pairMode && (
          <div style={{ display: "grid", gap: "0.6rem" }}>
            {pairs.map((p, i) => (
              <div key={i} className="panel" style={{ padding: "0.75rem", display: "grid", gap: "0.4rem" }}>
                <div className="row">
                  <input
                    className="field"
                    style={{ flex: "1 1 160px" }}
                    aria-label={kind === "FAQPage" ? "Question" : "Page name"}
                    placeholder={kind === "FAQPage" ? "Question" : `Level ${i + 1} name (e.g. ${["Home", "Shop", "Bags"][i] ?? "Page"})`}
                    value={p.a}
                    onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))}
                  />
                  <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove" onClick={() => setPairs(pairs.filter((_, j) => j !== i))}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                {kind === "FAQPage" ? (
                  <textarea className="field" style={{ minHeight: "4rem" }} aria-label="Answer" placeholder="Answer" value={p.b} onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, b: e.target.value } : x)))} />
                ) : (
                  <input className="field" aria-label="Address" placeholder="https://" value={p.b} onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, b: e.target.value } : x)))} />
                )}
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPairs([...pairs, { a: "", b: "" }])}>
              <Plus size={14} aria-hidden="true" /> {kind === "FAQPage" ? "Add a question" : "Add a level"}
            </button>
          </div>
        )}
      </div>
      <div>
        <div className="code-head">
          <span>Paste into the page&apos;s HTML</span>
          <CopyButton text={json} />
        </div>
        <pre className="code">{json}</pre>
        <p className="hint">Only mark up what visitors can see on the page. Then test it with the Structured data checker.</p>
      </div>
    </div>
  );
}
