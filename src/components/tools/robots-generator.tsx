"use client";

import { useMemo, useState } from "react";
import { AI_BOTS } from "@/lib/bots";
import { CopyButton } from "../report/parts";

type AiChoice = "allow-all" | "search-only" | "block-all" | "custom";

export function RobotsTxtGenerator() {
  const [sitemap, setSitemap] = useState("https://example.com/sitemap.xml");
  const [disallow, setDisallow] = useState("/admin/\n/cart/\n/checkout/\n/account/");
  const [allowAll, setAllowAll] = useState(true);
  const [ai, setAi] = useState<AiChoice>("search-only");
  const [custom, setCustom] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(AI_BOTS.map(([b, , kind]) => [b, kind === "search"])),
  );

  const allowed = (bot: string, kind: "search" | "training") =>
    ai === "allow-all" ? true : ai === "block-all" ? false : ai === "search-only" ? kind === "search" : custom[bot];

  const text = useMemo(() => {
    const paths = disallow
      .split("\n")
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => (p.startsWith("/") ? p : `/${p}`));
    const out: string[] = ["# robots.txt", "", "User-agent: *"];
    if (!allowAll) out.push("Disallow: /");
    else if (paths.length) out.push(...paths.map((p) => `Disallow: ${p}`));
    else out.push("Allow: /");
    const blocked = AI_BOTS.filter(([b, , kind]) => !allowed(b, kind));
    if (blocked.length) {
      out.push("", "# AI crawlers you've chosen to keep out");
      for (const [b, what] of blocked) out.push(`# ${what}`, `User-agent: ${b}`, "Disallow: /", "");
      if (out[out.length - 1] === "") out.pop();
    }
    if (sitemap.trim()) out.push("", `Sitemap: ${sitemap.trim()}`);
    return out.join("\n") + "\n";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sitemap, disallow, allowAll, ai, custom]);

  return (
    <div className="two-col">
      <div className="form-grid">
        <div>
          <span className="lbl">Search engines</span>
          <div className="seg" role="group" aria-label="Search engines">
            <button type="button" aria-pressed={allowAll} onClick={() => setAllowAll(true)}>
              Allow
            </button>
            <button type="button" aria-pressed={!allowAll} onClick={() => setAllowAll(false)}>
              Block everything
            </button>
          </div>
          {!allowAll && <p className="hint">Blocks the whole site for every crawler: only for staging or private sites.</p>}
        </div>
        {allowAll && (
          <div>
            <label className="lbl" htmlFor="rg-dis">
              Keep crawlers out of (one path per line)
            </label>
            <textarea id="rg-dis" className="field" value={disallow} onChange={(e) => setDisallow(e.target.value)} />
            <p className="hint">Only areas with no search value. Never block CSS, JavaScript or images.</p>
          </div>
        )}
        <div>
          <label className="lbl" htmlFor="rg-sm">
            Sitemap address
          </label>
          <input id="rg-sm" className="field" value={sitemap} onChange={(e) => setSitemap(e.target.value)} />
        </div>
        <div>
          <span className="lbl">AI crawlers</span>
          <div className="seg" role="group" aria-label="AI crawlers" style={{ flexWrap: "wrap" }}>
            {(
              [
                ["search-only", "Allow AI search, block training"],
                ["allow-all", "Allow all"],
                ["block-all", "Block all"],
                ["custom", "Choose"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={ai === k} onClick={() => setAi(k)}>
                {label}
              </button>
            ))}
          </div>
          {ai === "custom" && (
            <div style={{ display: "grid", gap: "0.35rem", marginTop: "0.75rem" }}>
              {AI_BOTS.map(([b, what]) => (
                <label key={b} className="row" style={{ fontSize: "0.9rem" }}>
                  <input type="checkbox" checked={custom[b]} onChange={(e) => setCustom({ ...custom, [b]: e.target.checked })} />
                  <span>
                    <b>{b}</b> <span className="hint">{what}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
      <div>
        <div className="code-head">
          <span>Save as robots.txt at the root of your site</span>
          <CopyButton text={text} />
        </div>
        <pre className="code">{text}</pre>
      </div>
    </div>
  );
}
