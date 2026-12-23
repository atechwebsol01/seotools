"use client";

import { ArrowRight, TriangleAlert } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Report } from "@/lib/report";
import { ReportView } from "./report/report-view";
import { WHATSAPP_URL } from "@/lib/links";
import { useGlide } from "./glide";

export async function runTool(slug: string, url: string, extra: Record<string, unknown> = {}, signal?: AbortSignal): Promise<Report> {
  const res = await fetch(`/api/tools/${slug}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url, ...extra }),
    signal,
  });
  let data: Report | { error: string; fix?: string };
  try {
    data = await res.json();
  } catch {
    throw new Error(res.status === 504 ? "The check took too long. Try again, or a smaller page." : "Our server didn't answer properly. Please try again.");
  }
  if (!res.ok || "error" in data) {
    const error = new Error("error" in data ? data.error : `Error ${res.status}`) as Error & { fix?: string };
    if ("error" in data && data.fix) error.fix = data.fix;
    throw error;
  }
  return data;
}

export function useElapsed(running: boolean) {
  const [tick, setTick] = useState<{ start: number; now: number } | null>(null);
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const id = setInterval(() => setTick({ start, now: Date.now() }), 500);
    return () => {
      clearInterval(id);
      setTick(null);
    };
  }, [running]);
  return running && tick ? Math.floor((tick.now - tick.start) / 1000) : 0;
}

interface Props {
  slug: string;
  name: string;
  placeholder?: string;
  /** Shown while waiting, e.g. "Running Lighthouse on a simulated phone". */
  waiting?: string;
  strategies?: boolean;
}

export function UrlTool({ slug, name, placeholder = "example.com", waiting, strategies = false }: Props) {
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get("url") ?? "";
  const [value, setValue] = useState(initial);
  const [strategy, setStrategy] = useState<"mobile" | "desktop">(params.get("strategy") === "desktop" ? "desktop" : "mobile");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<{ message: string; fix?: string } | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const elapsed = useElapsed(running);
  const seg = useGlide<HTMLDivElement>(strategy);
  const ran = useRef(false);

  const run = useCallback(
    async (url: string, strat: "mobile" | "desktop") => {
      if (!url.trim()) return;
      controller.current?.abort();
      const ctl = new AbortController();
      controller.current = ctl;
      setRunning(true);
      setError(null);
      setReport(null);
      try {
        const r = await runTool(slug, url.trim(), strategies ? { strategy: strat } : {}, ctl.signal);
        setReport(r);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError({ message: (e as Error).message, fix: (e as Error & { fix?: string }).fix });
      } finally {
        if (controller.current === ctl) setRunning(false);
      }
    },
    [slug, strategies],
  );

  useEffect(() => {
    if (initial && !ran.current) {
      ran.current = true;
      void run(initial, strategy);
    }
  }, [initial, run, strategy]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const url = value.trim();
    if (!url) return;
    const q = new URLSearchParams({ url });
    if (strategies && strategy === "desktop") q.set("strategy", "desktop");
    router.replace(`?${q.toString()}`, { scroll: false });
    void run(url, strategy);
  };

  return (
    <div>
      <form className="url-form" onSubmit={submit} role="search">
        <label htmlFor={`${slug}-url`} className="sr-only">
          Website address
        </label>
        <input
          id={`${slug}-url`}
          className="field"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        <button className="btn btn-primary" type="submit" disabled={running}>
          {running ? "Checking…" : "Check"} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>
      {strategies && (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <span className="hint" style={{ margin: 0 }}>
            Test as:
          </span>
          <div className="seg glide" ref={seg} role="group" aria-label="Device">
            <span className="pill-bg" aria-hidden="true" />
            {(["mobile", "desktop"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={strategy === s} onClick={() => setStrategy(s)}>
                {s === "mobile" ? "Phone" : "Desktop"}
              </button>
            ))}
          </div>
        </div>
      )}
      <div aria-live="polite">
        {running && <ReportSkeleton />}
        {running && (
          <div className="loading">
            <span className="spinner" aria-hidden="true" />
            <span>
              {waiting ?? `Running ${name.toLowerCase()}`}… {elapsed > 2 ? `${elapsed}s` : ""}
              {elapsed > 12 && <span className="hint"> Big pages and slow servers take longer.</span>}
            </span>
          </div>
        )}
        {error && <ErrorBox message={error.message} fix={error.fix} />}
      </div>
      {report && <ReportView report={report} title={name} />}
    </div>
  );
}

/** A check that couldn't run. When a firewall is to blame, say what to change and offer help. */
export function ErrorBox({ message, fix }: { message: string; fix?: string }) {
  return (
    <div className="error-box" style={{ marginTop: "1rem" }} role="alert">
      <TriangleAlert size={18} aria-hidden="true" />
      <div>
        <div>{message}</div>
        {fix && (
          <>
            <p style={{ margin: "0.5rem 0 0" }}>
              <b>Fix:</b> {fix}
            </p>
            <p style={{ margin: "0.5rem 0 0" }}>
              <a href={WHATSAPP_URL} target="_blank" rel="noopener">
                Ask ATECH to sort it out
              </a>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** Placeholder blocks shaped like a report, so the result settles in without a jump. */
export function ReportSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeleton" aria-hidden="true">
      <div className="sk-head">
        <span className="sk-ring" />
        <span className="sk-lines">
          <i style={{ width: "40%" }} />
          <i style={{ width: "65%" }} />
        </span>
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="sk-row">
          <i style={{ width: `${70 - i * 9}%` }} />
          <i style={{ width: `${45 + i * 7}%` }} />
        </div>
      ))}
    </div>
  );
}

/** The form as the server renders it, so the page doesn't jump when the live one takes over. */
export function UrlToolFallback({ slug, placeholder = "example.com", strategies = false }: { slug: string; placeholder?: string; strategies?: boolean }) {
  return (
    <div>
      <form className="url-form" role="search" action={`/tools/${slug}`}>
        <label htmlFor={`${slug}-url`} className="sr-only">
          Website address
        </label>
        <input id={`${slug}-url`} name="url" className="field" type="text" inputMode="url" autoComplete="url" spellCheck={false} placeholder={placeholder} required />
        <button className="btn btn-primary" type="submit">
          Check <ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>
      {strategies && (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <span className="hint" style={{ margin: 0 }}>
            Test as:
          </span>
          <div className="seg" role="group" aria-label="Device">
            <button type="button" aria-pressed="true">
              Phone
            </button>
            <button type="button" aria-pressed="false">
              Desktop
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
