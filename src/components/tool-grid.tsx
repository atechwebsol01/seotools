"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { AUDIT, CATEGORIES, TOOLS, type Category } from "@/lib/tools";
import { ToolIcon } from "./icons";
import { matches } from "./palette";
import { useGlide } from "./glide";

export function ToolGrid() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const filtered = useMemo(
    () => TOOLS.filter((t) => (cat === "all" || t.category === cat) && matches(query, `${t.name} ${t.short} ${t.category}`)),
    [query, cat],
  );
  const grouped = query || cat !== "all";
  const chips = useGlide<HTMLDivElement>(cat);
  return (
    <div>
      <div className="toolbar">
        <div className="search">
          <Search size={18} aria-hidden="true" />
          <label htmlFor="tool-search" className="sr-only">
            Search tools
          </label>
          <input
            id="tool-search"
            className="field"
            placeholder={`Search ${TOOLS.length} tools…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="chips glide" ref={chips} role="group" aria-label="Filter by category">
          <span className="pill-bg" aria-hidden="true" />
          <button type="button" className="chip" aria-pressed={cat === "all"} onClick={() => setCat("all")}>
            All
          </button>
          {CATEGORIES.filter((c) => TOOLS.some((t) => t.category === c.id)).map((c) => (
            <button key={c.id} type="button" className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      </div>
      {grouped ? (
        <div className="grid">
          {filtered.map((t) => (
            <Tile key={t.slug} slug={t.slug} />
          ))}
          {!filtered.length && <p className="hint">No tool matches that. Try fewer words.</p>}
        </div>
      ) : (
        CATEGORIES.map((c) => {
          const tools = TOOLS.filter((t) => t.category === c.id);
          if (!tools.length) return null;
          return (
            <section key={c.id} id={c.id} aria-labelledby={`cat-${c.id}`}>
              <h3 className="cat-title" id={`cat-${c.id}`}>
                {c.name}
              </h3>
              <p className="cat-blurb">{c.blurb}</p>
              <div className="grid">
                {c.id === "audit" && (
                  <Link href="/audit" className="tile featured">
                    <span className="icon">
                      <ToolIcon name="ScanSearch" />
                    </span>
                    <h3>{AUDIT.name}</h3>
                    <p>{AUDIT.short}</p>
                    <span className="tag">Start here</span>
                  </Link>
                )}
                {tools.map((t) => (
                  <Tile key={t.slug} slug={t.slug} />
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}

function Tile({ slug }: { slug: string }) {
  const t = TOOLS.find((x) => x.slug === slug)!;
  return (
    <Link href={`/tools/${t.slug}`} className="tile">
      <span className="icon">
        <ToolIcon name={t.icon} />
      </span>
      <h3>{t.name}</h3>
      <p>{t.short}</p>
      <span className="tag">{t.server ? "Checks a live site" : "Runs in your browser"}</span>
    </Link>
  );
}
