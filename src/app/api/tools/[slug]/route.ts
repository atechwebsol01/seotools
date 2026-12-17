import { NextResponse } from "next/server";
import { allFindings, scoreFindings, type Report } from "@/lib/report";
import { RUNNERS } from "@/lib/server/run";
import { allow, clientKey } from "@/lib/server/rate-limit";
import { FetchRefused, normaliseTarget } from "@/lib/server/safe-fetch";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request, ctx: RouteContext<"/api/tools/[slug]">) {
  const { slug } = await ctx.params;
  const runner = RUNNERS[slug];
  if (!runner) return NextResponse.json({ error: "Unknown tool." }, { status: 404 });

  const key = clientKey(request.headers);
  const slow = slug === "page-speed";
  const gate = allow(`${slow ? "speed" : "tools"}:${key}`, slow ? 10 : 60, 60_000);
  if (!gate.ok) {
    return NextResponse.json(
      { error: `You've run a lot of checks in the last minute. Try again in ${gate.retryAfter} seconds.` },
      { status: 429, headers: { "retry-after": String(gate.retryAfter) } },
    );
  }

  let body: { url?: unknown; strategy?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Send JSON: { \"url\": \"example.com\" }" }, { status: 400 });
  }
  const url = typeof body.url === "string" ? body.url.slice(0, 2048) : "";
  const strategy = body.strategy === "desktop" ? "desktop" : "mobile";

  try {
    const target = normaliseTarget(url).toString();
    const sections = await runner({ url: target, strategy });
    let score = scoreFindings(allFindings(sections));
    if (slug === "page-speed") {
      const perf = sections[0]?.metrics?.[0]?.value;
      score = perf ? Number(perf) : undefined;
    }
    const report: Report = { tool: slug, target, checkedAt: new Date().toISOString(), score, sections };
    return NextResponse.json(report, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof FetchRefused) return NextResponse.json({ error: error.message }, { status: 422 });
    console.error(`[${slug}]`, error);
    return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
}
