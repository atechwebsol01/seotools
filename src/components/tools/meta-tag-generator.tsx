"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "../report/parts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function MetaTagGenerator() {
  const [f, setF] = useState({
    title: "",
    description: "",
    url: "",
    image: "",
    siteName: "",
    type: "website",
    lang: "en",
    index: true,
    follow: true,
    twitter: "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const code = useMemo(() => {
    const lines = [
      `<!-- In <html lang="${esc(f.lang || "en")}"> -->`,
      `<meta charset="utf-8">`,
      `<meta name="viewport" content="width=device-width, initial-scale=1">`,
      f.title && `<title>${esc(f.title)}</title>`,
      f.description && `<meta name="description" content="${esc(f.description)}">`,
      f.url && `<link rel="canonical" href="${esc(f.url)}">`,
      (!f.index || !f.follow) && `<meta name="robots" content="${f.index ? "index" : "noindex"}, ${f.follow ? "follow" : "nofollow"}">`,
      "",
      "<!-- Open Graph: WhatsApp, Facebook, LinkedIn -->",
      `<meta property="og:type" content="${esc(f.type)}">`,
      f.title && `<meta property="og:title" content="${esc(f.title)}">`,
      f.description && `<meta property="og:description" content="${esc(f.description)}">`,
      f.url && `<meta property="og:url" content="${esc(f.url)}">`,
      f.image && `<meta property="og:image" content="${esc(f.image)}">`,
      f.siteName && `<meta property="og:site_name" content="${esc(f.siteName)}">`,
      "",
      "<!-- X (Twitter) -->",
      `<meta name="twitter:card" content="${f.image ? "summary_large_image" : "summary"}">`,
      f.twitter && `<meta name="twitter:site" content="${esc(f.twitter.startsWith("@") ? f.twitter : `@${f.twitter}`)}">`,
    ];
    return lines.filter((l) => l !== false && l !== undefined && l !== null).join("\n").replace(/\n{3,}/g, "\n\n");
  }, [f]);
  return (
    <div className="two-col">
      <div className="form-grid">
        <div>
          <label className="lbl" htmlFor="mt-title">
            Page title
          </label>
          <input id="mt-title" className="field" value={f.title} onChange={set("title")} placeholder="Handmade Adire Fabrics | Ọjà Crafts Lagos" />
          <div className="hint">{[...f.title].length} characters (aim for 30–60)</div>
        </div>
        <div>
          <label className="lbl" htmlFor="mt-desc">
            Description
          </label>
          <textarea id="mt-desc" className="field" value={f.description} onChange={set("description")} placeholder="What the visitor gets and why they should choose you." />
          <div className="hint">{[...f.description].length} characters (aim for 70–160)</div>
        </div>
        <div>
          <label className="lbl" htmlFor="mt-url">
            Page address (canonical)
          </label>
          <input id="mt-url" className="field" value={f.url} onChange={set("url")} placeholder="https://example.com/page" />
        </div>
        <div>
          <label className="lbl" htmlFor="mt-image">
            Share image address (1200 × 630)
          </label>
          <input id="mt-image" className="field" value={f.image} onChange={set("image")} placeholder="https://example.com/share.jpg" />
        </div>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 160px" }}>
            <label className="lbl" htmlFor="mt-site">
              Site name
            </label>
            <input id="mt-site" className="field" value={f.siteName} onChange={set("siteName")} />
          </div>
          <div style={{ flex: "1 1 120px" }}>
            <label className="lbl" htmlFor="mt-type">
              Type
            </label>
            <select id="mt-type" className="field" value={f.type} onChange={set("type")}>
              <option value="website">website</option>
              <option value="article">article</option>
              <option value="product">product</option>
              <option value="profile">profile</option>
            </select>
          </div>
          <div style={{ flex: "0 1 90px" }}>
            <label className="lbl" htmlFor="mt-lang">
              Language
            </label>
            <input id="mt-lang" className="field" value={f.lang} onChange={set("lang")} />
          </div>
        </div>
        <div>
          <label className="lbl" htmlFor="mt-tw">
            X (Twitter) handle
          </label>
          <input id="mt-tw" className="field" value={f.twitter} onChange={set("twitter")} placeholder="@yourbrand" />
        </div>
        <div className="row">
          <label className="row">
            <input type="checkbox" checked={f.index} onChange={set("index")} /> Show in search results
          </label>
          <label className="row">
            <input type="checkbox" checked={f.follow} onChange={set("follow")} /> Follow links
          </label>
        </div>
      </div>
      <div>
        <div className="code-head">
          <span>Paste inside &lt;head&gt;</span>
          <CopyButton text={code} />
        </div>
        <pre className="code">{code}</pre>
      </div>
    </div>
  );
}
