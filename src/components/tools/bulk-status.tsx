"use client";

import { ArrowRight, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import type { Report } from "@/lib/report";
import { ReportView } from "../report/report-view";
import { runTool, useElapsed } from "../url-tool";

const MAX = 50;

function lines(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\r\n]+/)) {
    const line = raw.trim();
    if (!line || seen.has(line)) continue;
    seen.add(line);
    out.push(line);
  }
  return out;
}

export function BulkStatus() {
  const [value, setValue] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const elapsed = useElapsed(running);
  const urls = lines(value);
  const tooMany = urls.length > MAX;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (urls.length === 0 || tooMany) return;
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setRunning(true);
    setError("");
    setReport(null);
    try {
      setReport(await runTool("bulk-status-checker", "", { urls }, ctl.signal));
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
    } finally {
      if (controller.current === ctl) setRunning(false);
    }
  };

  return (
    <div>
      <form onSubmit={submit}>
        <label htmlFor="bulk-urls" className="sr-only">
          Addresses, one per line
        </label>
        <textarea
          id="bulk-urls"
          className="field bulk-input"
          placeholder={"example.com\nexample.com/old-page\nhttps://example.com/blog/post"}
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        <div className="row" style={{ marginTop: "0.75rem", justifyContent: "space-between" }}>
          <span className="hint" style={{ margin: 0, color: tooMany ? "var(--fail)" : undefined }}>
            {urls.length} of {MAX} addresses{tooMany ? ". Remove some to check." : ""}
          </span>
          <button className="btn btn-primary" type="submit" disabled={running || urls.length === 0 || tooMany}>
            {running ? "Checking…" : "Check all"} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {running && (
          <div className="loading">
            <span className="spinner" aria-hidden="true" />
            <span>
              Checking {urls.length} {urls.length === 1 ? "address" : "addresses"}… {elapsed > 2 ? `${elapsed}s` : ""}
            </span>
          </div>
        )}
        {error && (
          <div className="error-box" style={{ marginTop: "1rem" }}>
            <TriangleAlert size={18} aria-hidden="true" />
            <div>{error}</div>
          </div>
        )}
      </div>
      {report && <ReportView report={report} title="Bulk HTTP status checker" />}
    </div>
  );
}
