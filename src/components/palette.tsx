"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  const [from, setFrom] = useState<DOMRect | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // Origin-aware: the dialog grows out of the button that opened it.
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const r = el.getBoundingClientRect();
    el.style.transformOrigin = from ? `${from.left + from.width / 2 - r.left}px ${from.top + from.height / 2 - r.top}px` : "50% 0%";
  }, [open, from]);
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
            setFrom(null);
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
    // Grow from the button that opened it (origin-aware); from the top centre for Ctrl K.
    const onOpen = (e: Event) => {
      setFrom((e as CustomEvent<DOMRect | undefined>).detail ?? null);
      show();
    };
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
        ref={box}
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
    <button
      type="button"
      className="find-btn"
      aria-label="Find a tool"
      onClick={(e) => window.dispatchEvent(new CustomEvent("open-palette", { detail: e.currentTarget.getBoundingClientRect() }))}
    >
      <Search size={16} aria-hidden="true" />
      <span className="hide-sm">Find a tool</span> <span className="kbd hide-sm">Ctrl K</span>
    </button>
  );
}
