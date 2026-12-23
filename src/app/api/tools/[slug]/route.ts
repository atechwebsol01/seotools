import { NextResponse } from "next/server";
import { allFindings, scoreFindings, type Report } from "@/lib/report";
import { HEAVY, RUNNERS } from "@/lib/server/run";
import { allow, clientKey } from "@/lib/server/rate-limit";
import { Blocked } from "@/lib/server/page";
import { FetchRefused, normaliseTarget } from "@/lib/server/safe-fetch";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request, ctx: RouteContext<"/api/tools/[slug]">) {
  const { slug } = await ctx.params;
  const runner = RUNNERS[slug];
  if (!runner) return NextResponse.json({ error: "Unknown tool." }, { status: 404 });

  const key = clientKey(request.headers);
  const heavy = HEAVY.has(slug);
  const gate = allow(`${heavy ? "heavy" : "tools"}:${key}`, heavy ? 10 : 60, 60_000);
  if (!gate.ok) {
    return NextResponse.json(
      { error: `You've run a lot of checks in the last minute. Try again in ${gate.retryAfter} seconds.` },
      { status: 429, headers: { "retry-after": String(gate.retryAfter) } },
    );
  }

  let body: { url?: unknown; strategy?: unknown; urls?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Send JSON: { \"url\": \"example.com\" }" }, { status: 400 });
  }
  const url = typeof body.url === "string" ? body.url.slice(0, 2048) : "";
  const strategy = body.strategy === "desktop" ? "desktop" : "mobile";
  const urls = Array.isArray(body.urls)
    ? body.urls.filter((u): u is string => typeof u === "string").map((u) => u.slice(0, 2048)).slice(0, 50)
    : undefined;

  try {
    const bulk = slug === "bulk-status-checker";
    const target = bulk ? `${urls?.length ?? 0} addresses` : normaliseTarget(url).toString();
    const sections = await runner({ url: bulk ? "" : target, strategy, urls });
    let score = scoreFindings(allFindings(sections));
    if (slug === "page-speed") {
      const perf = sections[0]?.metrics?.[0]?.value;
      score = perf ? Number(perf) : undefined;
    }
    if (bulk) {
      // The share of addresses that work, so one 404 in fifty doesn't read as zero.
      const metric = (label: string) => Number(sections.flatMap((s) => s.metrics ?? []).find((m) => m.label === label)?.value ?? 0);
      const checked = metric("Checked");
      score = checked ? Math.round(((checked - metric("Broken")) / checked) * 100) : undefined;
    }
    const report: Report = { tool: slug, target, checkedAt: new Date().toISOString(), score, sections };
    return NextResponse.json(report, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Blocked) return NextResponse.json({ error: error.message, fix: error.fix, blocked: true }, { status: 422 });
    if (error instanceof FetchRefused) return NextResponse.json({ error: error.message }, { status: 422 });
    console.error(`[${slug}]`, error);
    return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
}
