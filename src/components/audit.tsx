"use client";

import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AREAS, checksParam, parseChecks, type Area } from "@/lib/areas";
import { allFindings, scoreFindings, type Finding, type Report, type Section } from "@/lib/report";
import { AreaPicker } from "./area-picker";
import { ErrorBox, runTool } from "./url-tool";
import { FindingList, ScoreRing, SectionView, StatusIcon, scoreColour } from "./report/parts";
import { FindingFilter, ReportActions } from "./report/report-view";
import { GetFixed } from "./get-fixed";

type CallState = { status: "running" } | { status: "done"; report: Report } | { status: "error"; error: string; fix?: string };

function areaScore(area: Area, results: Record<string, CallState>): number | undefined {
  if (area.id === "speed") {
    const r = results["page-speed"];
    return r?.status === "done" ? r.report.score : undefined;
  }
  const findings: Finding[] = [];
  for (const c of area.calls) {
    const r = results[c.slug];
    if (r?.status === "done") findings.push(...allFindings(r.report.sections));
  }
  return scoreFindings(findings);
}

export function Audit() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get("url") ?? "";
  const initialChecks = params.get("checks");
  const [value, setValue] = useState(initial);
  const [checks, setChecks] = useState<string[]>(() => parseChecks(initialChecks));
  /** The areas of the run on screen (the picker may change before the next run). */
  const [areas, setAreas] = useState<Area[]>([]);
  const [target, setTarget] = useState("");
  const [results, setResults] = useState<Record<string, CallState>>({});
  const ran = useRef(false);
  const generation = useRef(0);
  const [show, setShow] = useState<"all" | "problems">("all");

  const start = useCallback((url: string, ids: string[]) => {
    const gen = ++generation.current;
    const picked = AREAS.filter((a) => ids.includes(a.id));
    setTarget(url);
    setAreas(picked);
    const calls = picked.flatMap((a) => a.calls);
    setResults(Object.fromEntries(calls.map((c) => [c.slug, { status: "running" } as CallState])));
    // The slow speed test first, so it overlaps everything else.
    for (const c of calls) {
      runTool(c.slug, url, c.slug === "page-speed" ? { strategy: "mobile" } : {})
        .then((report) => {
          if (gen === generation.current) setResults((r) => ({ ...r, [c.slug]: { status: "done", report } }));
        })
        .catch((e: Error) => {
          if (gen === generation.current) setResults((r) => ({ ...r, [c.slug]: { status: "error", error: e.message, fix: (e as Error & { fix?: string }).fix } }));
        });
    }
  }, []);

  useEffect(() => {
    if (initial && !ran.current) {
      ran.current = true;
      start(initial, parseChecks(initialChecks));
    }
  }, [initial, initialChecks, start]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const url = value.trim();
    if (!url) return;
    const q = new URLSearchParams({ url });
    const only = checksParam(checks);
    if (only) q.set("checks", only);
    router.replace(`?${q.toString()}`, { scroll: false });
    start(url, checks);
  };

  const pageFailed = results["audit-page"]?.status === "error" ? (results["audit-page"] as { error: string; fix?: string }) : null;
  const pageError = pageFailed?.error ?? "";
  const running = Object.values(results).filter((r) => r.status === "running").length;
  const total = Object.keys(results).length;

  const overall = useMemo(() => {
    let sum = 0;
    let weights = 0;
    for (const a of areas) {
      const s = areaScore(a, results);
      if (s !== undefined) {
        sum += s * a.weight;
        weights += a.weight;
      }
    }
    return weights ? Math.round(sum / weights) : undefined;
  }, [results, areas]);

  const top = useMemo(() => {
    const out: (Finding & { area: string })[] = [];
    for (const a of areas) {
      for (const c of a.calls) {
        const r = results[c.slug];
        if (r?.status !== "done") continue;
        for (const f of allFindings(r.report.sections)) if (f.status === "fail" || f.status === "warn") out.push({ ...f, area: a.name });
      }
    }
    return out.sort((x, y) => (x.status === y.status ? 0 : x.status === "fail" ? -1 : 1)).slice(0, 10);
  }, [results, areas]);

  const combined: Report | null = useMemo(() => {
    if (!target || running) return null;
    const sections: Section[] = [];
    for (const a of areas)
      for (const c of a.calls) {
        const r = results[c.slug];
        if (r?.status === "done") sections.push(...r.report.sections.map((s) => ({ ...s, title: `${a.name}: ${s.title}` })));
      }
    const full = areas.length === AREAS.length;
    return { tool: full ? "website-audit" : "custom-check", target, checkedAt: new Date().toISOString(), score: overall, sections };
  }, [results, running, target, overall, areas]);
  const full = areas.length === AREAS.length;

  return (
    <div>
      <form className="url-form" onSubmit={submit} role="search">
        <label htmlFor="audit-url" className="sr-only">
          Website address
        </label>
        <input
          id="audit-url"
          className="field"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          placeholder="yourwebsite.com"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        <button
          className={`btn btn-primary run-btn ${running ? "busy" : ""}`}
          type="submit"
          disabled={running > 0}
          aria-busy={running > 0}
          style={{ ["--p" as string]: total ? (total - running) / total : 0 }}
        >
          <span className="run-label">
            {running ? (
              `Checking ${total - running} of ${total}`
            ) : (
              <>
                {checks.length === AREAS.length ? "Audit" : "Check"} <ArrowRight size={16} aria-hidden="true" />
              </>
            )}
          </span>
        </button>
      </form>
      <AreaPicker value={checks} onChange={setChecks} disabled={running > 0} />

      {pageFailed && <ErrorBox message={pageFailed.error} fix={pageFailed.fix} />}

      {target && !pageError && (
        <>
          <div className="report-head">
            <div style={{ display: "flex", gap: "1.25rem", alignItems: "center" }}>
              {overall !== undefined ? <ScoreRing score={overall} label="overall" size={108} /> : <span className="spinner" aria-hidden="true" />}
              <div>
                <h2>{full ? "Website audit" : "Custom check"}</h2>
                <div className="target">{target}</div>
                {!full && <div className="hint">{areas.map((a) => a.name).join(" · ")}</div>}
                <div className="hint" aria-live="polite">
                  {running ? `Running ${running} of ${total} checks… the speed test takes up to a minute.` : "All checks finished."}
                </div>
              </div>
            </div>
            <div style={{ display: "grid", gap: "0.6rem", justifyItems: "start" }}>
              {combined && <ReportActions report={combined} />}
              <FindingFilter value={show} onChange={setShow} />
            </div>
          </div>

          <div className={`audit-grid ${show === "problems" ? "only-problems" : ""}`}>
            <nav className="audit-nav" aria-label="Audit sections">
              {top.length > 0 && <a href="#top-fixes">Top fixes</a>}
              {areas.map((a) => {
                const s = areaScore(a, results);
                const busy = a.calls.some((c) => results[c.slug]?.status === "running");
                return (
                  <a key={a.id} href={`#area-${a.id}`}>
                    <span>{a.name}</span>
                    {busy ? (
                      <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} aria-label="running" />
                    ) : s !== undefined ? (
                      <span className={`pill ${s >= 90 ? "pass" : s >= 50 ? "warn" : "fail"}`}>{s}</span>
                    ) : (
                      <span className="pill">–</span>
                    )}
                  </a>
                );
              })}
            </nav>
            <div>
              {top.length > 0 && (
                <section className="area" id="top-fixes">
                  <h2>Top fixes</h2>
                  <div className="rsection">
                    <FindingList findings={top.map((f) => ({ ...f, title: `${f.area}: ${f.title}` }))} />
                  </div>
                  {combined && <GetFixed report={combined} title={full ? "Website audit" : "Custom check"} />}
                </section>
              )}
              {areas.map((a) => {
                const s = areaScore(a, results);
                return (
                  <section key={a.id} className="area" id={`area-${a.id}`}>
                    <h2>
                      {a.name}
                      {s !== undefined && <span style={{ color: scoreColour(s), fontSize: "1rem" }}>{s}/100</span>}
                    </h2>
                    {a.calls.map((c) => {
                      const r = results[c.slug];
                      if (!r || r.status === "running")
                        return (
                          <div key={c.slug} className="rsection sk-section" aria-busy="true">
                            <h3>{c.label}…</h3>
                            <div className="sk-row" aria-hidden="true">
                              <i style={{ width: "62%" }} />
                              <i style={{ width: "48%" }} />
                            </div>
                            <div className="sk-row" aria-hidden="true">
                              <i style={{ width: "54%" }} />
                              <i style={{ width: "70%" }} />
                            </div>
                          </div>
                        );
                      if (r.status === "error")
                        return (
                          <div key={c.slug} className="rsection">
                            <div className="finding warn">
                              <StatusIcon status="warn" />
                              <div>
                                <div className="t">{c.label}: couldn&apos;t check</div>
                                <div className="d">{r.error}</div>
                              </div>
                            </div>
                          </div>
                        );
                      return r.report.sections.map((sec) => <SectionView key={`${c.slug}-${sec.id}`} section={{ ...sec, id: `${c.slug}-${sec.id}` }} />);
                    })}
                  </section>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** The audit form as the server renders it (before the address in the URL is read). */
export function AuditFallback() {
  const [checks, setChecks] = useState<string[]>(AREAS.map((a) => a.id));
  return (
    <div>
      <form className="url-form" role="search" action="/audit">
        <label htmlFor="audit-url" className="sr-only">
          Website address
        </label>
        <input id="audit-url" name="url" className="field" type="text" inputMode="url" autoComplete="url" spellCheck={false} placeholder="yourwebsite.com" required />
        <button className="btn btn-primary run-btn" type="submit">
          <span className="run-label">
            Audit <ArrowRight size={16} aria-hidden="true" />
          </span>
        </button>
      </form>
      <AreaPicker value={checks} onChange={setChecks} />
    </div>
  );
}
