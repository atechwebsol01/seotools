"use client";

import { useState } from "react";
import { SerpCard } from "../report/parts";

/** Rough pixel width of text in Google's 20px Arial title, for the cut-off guide. */
function titleWidth(text: string) {
  let w = 0;
  for (const ch of text) {
    if (/[ilj.,:;'|!]/.test(ch)) w += 5;
    else if (/[frtI\-() ]/.test(ch)) w += 6.5;
    else if (/[mwMW]/.test(ch)) w += 16;
    else if (/[A-Z]/.test(ch)) w += 13;
    else w += 10;
  }
  return Math.round(w);
}

function Gauge({ value, max, unit }: { value: number; max: number; unit: string }) {
  const pct = Math.min(100, (value / max) * 100);
  const colour = value > max ? "var(--fail)" : value > max * 0.85 ? "var(--warn)" : "var(--pass)";
  return (
    <div>
      <div className="meter">
        <i style={{ width: `${pct}%`, background: colour }} />
      </div>
      <div className="hint">
        {value} / {max} {unit}
        {value > max ? " — likely cut off" : ""}
      </div>
    </div>
  );
}

export function SerpPreviewTool() {
  const [title, setTitle] = useState("Free SEO Tools: Audit Your Website in Seconds | ATECH");
  const [description, setDescription] = useState(
    "Check your site's speed, meta tags, broken links, SSL and AI search readiness. Free, no sign-up, with plain-English fixes.",
  );
  const [url, setUrl] = useState("https://seotools.atechwebsolutions.com/");
  return (
    <div className="two-col wide-right">
      <div className="form-grid">
        <div>
          <label className="lbl" htmlFor="sp-title">
            Title
          </label>
          <input id="sp-title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Gauge value={titleWidth(title)} max={600} unit="pixels (about)" />
        </div>
        <div>
          <label className="lbl" htmlFor="sp-desc">
            Meta description
          </label>
          <textarea id="sp-desc" className="field" value={description} onChange={(e) => setDescription(e.target.value)} />
          <Gauge value={[...description].length} max={160} unit="characters" />
        </div>
        <div>
          <label className="lbl" htmlFor="sp-url">
            Address
          </label>
          <input id="sp-url" className="field" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
      </div>
      <div style={{ display: "grid", gap: "1rem", alignContent: "start", minWidth: 0 }}>
        <div className="serp-col desktop">
          <div className="hint" style={{ marginBottom: "0.4rem" }}>
            Desktop
          </div>
          <SerpCard preview={{ kind: "serp", url, title, description }} />
        </div>
        <div className="serp-col">
          <div className="hint" style={{ marginBottom: "0.4rem" }}>
            Phone
          </div>
          <SerpCard preview={{ kind: "serp", url, title, description }} mobile />
        </div>
      </div>
    </div>
  );
}
