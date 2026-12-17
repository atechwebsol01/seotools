"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "../report/parts";

interface LinkRow {
  title: string;
  url: string;
  note: string;
}

export function LlmsTxtGenerator() {
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const [links, setLinks] = useState<LinkRow[]>([
    { title: "Services", url: "https://example.com/services", note: "What we offer and prices" },
    { title: "Contact", url: "https://example.com/contact", note: "Phone, WhatsApp, address and hours" },
  ]);
  const text = useMemo(() => {
    const out = [`# ${name || "Your business name"}`, "", `> ${summary || "One or two sentences: who you are, what you do, where."}`];
    if (details.trim()) out.push("", details.trim());
    const rows = links.filter((l) => l.url.trim());
    if (rows.length) {
      out.push("", "## Key pages", "");
      for (const l of rows) out.push(`- [${l.title || l.url}](${l.url.trim()})${l.note.trim() ? `: ${l.note.trim()}` : ""}`);
    }
    return out.join("\n") + "\n";
  }, [name, summary, details, links]);
  const update = (i: number, k: keyof LinkRow, v: string) => setLinks(links.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <div className="two-col">
      <div className="form-grid">
        <div>
          <label className="lbl" htmlFor="ll-name">
            Name
          </label>
          <input id="ll-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="ATECH Web Solutions" />
        </div>
        <div>
          <label className="lbl" htmlFor="ll-sum">
            Summary (one or two sentences)
          </label>
          <textarea id="ll-sum" className="field" style={{ minHeight: "5rem" }} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>
        <div>
          <label className="lbl" htmlFor="ll-det">
            More detail (optional, Markdown)
          </label>
          <textarea id="ll-det" className="field" style={{ minHeight: "5rem" }} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Areas served, opening hours, what makes you different." />
        </div>
        <div>
          <span className="lbl">Key pages</span>
          <div style={{ display: "grid", gap: "0.6rem" }}>
            {links.map((l, i) => (
              <div key={i} className="panel" style={{ padding: "0.75rem", display: "grid", gap: "0.4rem" }}>
                <div className="row">
                  <input className="field" style={{ flex: "1 1 140px" }} aria-label="Page title" placeholder="Title" value={l.title} onChange={(e) => update(i, "title", e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove page" onClick={() => setLinks(links.filter((_, j) => j !== i))}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <input className="field" aria-label="Page address" placeholder="https://" value={l.url} onChange={(e) => update(i, "url", e.target.value)} />
                <input className="field" aria-label="Short note" placeholder="What's on this page" value={l.note} onChange={(e) => update(i, "note", e.target.value)} />
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLinks([...links, { title: "", url: "", note: "" }])}>
              <Plus size={14} aria-hidden="true" /> Add a page
            </button>
          </div>
        </div>
      </div>
      <div>
        <div className="code-head">
          <span>Save as llms.txt at the root of your site</span>
          <CopyButton text={text} />
        </div>
        <pre className="code" style={{ whiteSpace: "pre-wrap" }}>
          {text}
        </pre>
      </div>
    </div>
  );
}
