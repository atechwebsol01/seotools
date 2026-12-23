"use client";

import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { useGlide } from "../glide";
import { allFindings, type Report } from "@/lib/report";
import { CopyButton, ScoreRing, SectionView, StatusIcon } from "./parts";
import { GetFixed } from "../get-fixed";

export function reportAsText(report: Report): string {
  const lines = [`${report.tool} — ${report.target}`, `Checked ${new Date(report.checkedAt).toUTCString()}`];
  if (report.score !== undefined) lines.push(`Score: ${report.score}/100`);
  for (const s of report.sections) {
    lines.push("", `## ${s.title}`);
    for (const f of s.findings ?? []) {
      lines.push(`[${f.status.toUpperCase()}] ${f.title}`);
      if (f.detail) lines.push(`  ${f.detail}`);
      if (f.fix) lines.push(`  Fix: ${f.fix}`);
      for (const item of (f.items ?? []).slice(0, 20)) lines.push(`  - ${item}`);
    }
    for (const m of s.metrics ?? []) lines.push(`${m.label}: ${m.value}`);
    for (const [k, v] of s.facts ?? []) lines.push(`${k}: ${v}`);
  }
  lines.push("", "Checked with ATECH SEO Tools — https://seotools.atechwebsolutions.com");
  return lines.join("\n");
}

export function downloadJson(report: Report) {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  let host = "report";
  try {
    host = new URL(report.target).hostname;
  } catch {
    /* keep default */
  }
  a.download = `${report.tool}-${host}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Counts({ report }: { report: Report }) {
  const findings = allFindings(report.sections);
  const n = (s: string) => findings.filter((f) => f.status === s).length;
  return (
    <div className="counts">
      {(["fail", "warn", "pass"] as const).map((s) =>
        n(s) ? (
          <span key={s} className="count">
            <StatusIcon status={s} size={15} /> {n(s)} {s === "fail" ? "to fix" : s === "warn" ? "to improve" : "passed"}
          </span>
        ) : null,
      )}
    </div>
  );
}

export function ReportActions({ report }: { report: Report }) {
  return (
    <div className="row no-print">
      <CopyButton text={reportAsText(report)} label="Copy as text" />
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadJson(report)}>
        <Download size={14} aria-hidden="true" /> JSON
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
          // Closed <details> don't print their contents: open the item lists first.
          document.querySelectorAll<HTMLDetailsElement>(".finding details").forEach((d) => (d.open = true));
          window.print();
        }}
      >
        <Printer size={14} aria-hidden="true" /> Print / PDF
      </button>
    </div>
  );
}

const CHECKED = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** All findings, or only the ones to act on: long reports bury the problems. */
export function FindingFilter({ value, onChange }: { value: "all" | "problems"; onChange: (v: "all" | "problems") => void }) {
  const group = useGlide<HTMLDivElement>(value);
  return (
    <div className="seg glide no-print" ref={group} role="group" aria-label="Show">
      <span className="pill-bg" aria-hidden="true" />
      <button type="button" aria-pressed={value === "all"} onClick={() => onChange("all")}>
        Everything
      </button>
      <button type="button" aria-pressed={value === "problems"} onClick={() => onChange("problems")}>
        Problems only
      </button>
    </div>
  );
}

export function ReportView({ report, title }: { report: Report; title: string }) {
  const [show, setShow] = useState<"all" | "problems">("all");
  return (
    <div className={`report-in ${show === "problems" ? "only-problems" : ""}`}>
      <div className="report-head">
        <div style={{ display: "flex", gap: "1.25rem", alignItems: "center" }}>
          {report.score !== undefined && <ScoreRing score={report.score} />}
          <div>
            <h2>{title}</h2>
            <div className="target">{report.target}</div>
            <div className="checked">Checked {CHECKED.format(new Date(report.checkedAt))}</div>
            <div style={{ marginTop: "0.6rem" }}>
              <Counts report={report} />
            </div>

          </div>
        </div>
        <div style={{ display: "grid", gap: "0.6rem", justifyItems: "start" }}>
          <ReportActions report={report} />
          <FindingFilter value={show} onChange={setShow} />
        </div>
      </div>
      {report.sections.map((s) => (
        <SectionView key={s.id} section={s} />
      ))}
      <GetFixed report={report} title={title} />
    </div>
  );
}
