"use client";

import { Check, CircleCheck, CircleX, Copy, Info, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Finding, Metric, Section, SerpPreview, SocialPreview, Status } from "@/lib/report";

export function StatusIcon({ status, size = 18 }: { status: Status; size?: number }) {
  const label = { pass: "Passed", warn: "Warning", fail: "Problem", info: "Note" }[status];
  const Icon = { pass: CircleCheck, warn: TriangleAlert, fail: CircleX, info: Info }[status];
  return (
    <span className={`st ${status}`} title={label}>
      <Icon size={size} aria-hidden="true" />
      <span className="sr-only">{label}: </span>
    </span>
  );
}

export function scoreColour(score: number) {
  return score >= 90 ? "var(--pass)" : score >= 50 ? "var(--warn)" : "var(--fail)";
}

export function ScoreRing({ score, label = "score", size = 92 }: { score: number; label?: string; size?: number }) {
  const colour = scoreColour(score);
  return (
    <div
      className="score"
      role="img"
      aria-label={`${label}: ${score} out of 100`}
      style={{
        ["--size" as string]: `${size}px`,
        background: `radial-gradient(closest-side, var(--panel) 78%, transparent 80% 100%), conic-gradient(${colour} ${score}%, var(--line) 0)`,
        color: colour,
      }}
    >
      <div>
        {score}
        <span>{label}</span>
      </div>
    </div>
  );
}

const ORDER: Record<Status, number> = { fail: 0, warn: 1, info: 2, pass: 3 };

export function FindingList({ findings }: { findings: Finding[] }) {
  const sorted = [...findings].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return (
    <ul className="findings">
      {sorted.map((f, i) => (
        <li key={`${f.id}-${i}`} className={`finding ${f.status}`}>
          <StatusIcon status={f.status} />
          <div>
            <div className="t">{f.title}</div>
            {f.detail && <div className="d">{f.detail}</div>}
            {f.fix && (
              <div className="fix">
                <b>Fix:</b> {f.fix}
              </div>
            )}
            {f.items && f.items.length > 0 && (
              <details>
                <summary>
                  Show {f.items.length} {f.items.length === 1 ? "item" : "items"}
                </summary>
                <ul>
                  {f.items.map((item, j) => (
                    <li key={j}>{item}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Metrics({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="metrics">
      {metrics.map((m) => (
        <div key={m.label} className={`metric ${m.status ?? ""}`}>
          <div className="l">{m.label}</div>
          <div className="v">{m.value}</div>
          {m.hint && <div className="h">{m.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          /* clipboard blocked: the text is still selectable */
        }
      }}
    >
      {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {done ? "Copied" : label}
    </button>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function crumbs(url: string) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    return [u.origin, ...parts].join(" › ");
  } catch {
    return url;
  }
}

export function SerpCard({ preview, mobile = false }: { preview: SerpPreview; mobile?: boolean }) {
  return (
    <div className={`serp ${mobile ? "mobile" : ""}`}>
      <div className="site">
        <span className="fav">
          {preview.favicon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.favicon} alt="" referrerPolicy="no-referrer" />
          ) : (
            <span style={{ fontSize: 12 }}>🌐</span>
          )}
        </span>
        <span>
          <div className="name">{hostOf(preview.url)}</div>
          <div className="url">{crumbs(preview.url)}</div>
        </span>
      </div>
      <div className="title">{preview.title || "Untitled page"}</div>
      <div className="desc">{preview.description || "No description: Google will pick text from the page."}</div>
    </div>
  );
}

export function SocialCard({ preview }: { preview: SocialPreview }) {
  return (
    <div className="social">
      <div className="img">
        {preview.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.image} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span>No share image</span>
        )}
      </div>
      <div className="body">
        <div className="site">{preview.site ?? hostOf(preview.url)}</div>
        <div className="title">{preview.title || "No title"}</div>
        <div className="desc">{preview.description}</div>
      </div>
    </div>
  );
}

export function SectionView({ section }: { section: Section }) {
  return (
    <section className="rsection" id={section.id}>
      <h3>{section.title}</h3>
      {section.intro && <p className="intro">{section.intro}</p>}
      {section.metrics && section.metrics.length > 0 && <Metrics metrics={section.metrics} />}
      {section.findings && section.findings.length > 0 && <FindingList findings={section.findings} />}
      {section.preview?.kind === "serp" && (
        <div className="row" style={{ alignItems: "flex-start", gap: "1rem" }}>
          <div className="serp-col desktop">
            <div className="hint" style={{ marginBottom: "0.4rem" }}>
              Desktop
            </div>
            <SerpCard preview={section.preview} />
          </div>
          <div className="serp-col">
            <div className="hint" style={{ marginBottom: "0.4rem" }}>
              Phone
            </div>
            <SerpCard preview={section.preview} mobile />
          </div>
        </div>
      )}
      {section.preview?.kind === "social" && <SocialCard preview={section.preview} />}
      {section.facts && (
        <dl className="facts">
          {section.facts.map(([k, v]) => (
            <div key={k} style={{ display: "contents" }}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {section.table && section.table.rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {section.table.columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.table.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>{String(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {section.table.note && <div className="table-note">{section.table.note}</div>}
        </>
      )}
      {section.table && section.table.rows.length === 0 && <p className="hint">Nothing found.</p>}
      {section.code && (
        <div>
          <div className="code-head">
            <span>{section.code.label}</span>
            <CopyButton text={section.code.text} />
          </div>
          <pre className="code">{section.code.text}</pre>
        </div>
      )}
      {section.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="shot" src={section.image.src} alt={section.image.alt} />
      )}
    </section>
  );
}
