"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AUDIT, TOOLS } from "@/lib/tools";
import { ToolIcon } from "./icons";

const ENTRIES = [
  { href: "/audit", name: AUDIT.name, short: AUDIT.short, icon: "ScanSearch" },
  ...TOOLS.map((t) => ({ href: `/tools/${t.slug}`, name: t.name, short: t.short, icon: t.icon })),
];

export function matches(query: string, text: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = text.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Ctrl/⌘ K opens a quick search over every tool. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const show = () => {
      setQuery("");
      setActive(0);
      setOpen(true);
      setTimeout(() => input.current?.focus(), 0);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (!o) {
            setQuery("");
            setActive(0);
            setTimeout(() => input.current?.focus(), 0);
          }
          return !o;
        });
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpen = show;
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-palette", onOpen);
    };
  }, []);

  const results = useMemo(
    () => ENTRIES.filter((e) => matches(query, `${e.name} ${e.short}`)).slice(0, 12),
    [query],
  );

  if (!open) return null;
  return (
    <div className="palette-backdrop" onMouseDown={() => setOpen(false)}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Find a tool"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          ref={input}
          value={query}
          placeholder="Find a tool…"
          aria-label="Find a tool"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) {
              setOpen(false);
              router.push(results[active].href);
            }
          }}
        />
        <ul role="listbox">
          {results.map((r, i) => (
            <li key={r.href}>
              <Link href={r.href} aria-selected={i === active} role="option" onClick={() => setOpen(false)}>
                <ToolIcon name={r.icon} />
                <span>
                  {r.name}
                  <small>{r.short}</small>
                </span>
              </Link>
            </li>
          ))}
          {!results.length && (
            <li style={{ padding: "1rem", color: "var(--muted)" }}>
              <Search size={16} aria-hidden="true" /> No tool matches “{query}”.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

export function PaletteButton() {
  return (
    <button type="button" className="hide-sm" onClick={() => window.dispatchEvent(new Event("open-palette"))}>
      <Search size={16} aria-hidden="true" /> Find a tool <span className="kbd">Ctrl K</span>
    </button>
  );
}
