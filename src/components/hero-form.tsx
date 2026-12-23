"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AREA_IDS, checksParam } from "@/lib/areas";
import { AreaPicker } from "./area-picker";

export function HeroForm() {
  const [value, setValue] = useState("");
  const [checks, setChecks] = useState<string[]>(AREA_IDS);
  const router = useRouter();
  const everything = checks.length === AREA_IDS.length;
  return (
    <div style={{ maxWidth: 680 }}>
      <form
        className="url-form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (!value.trim()) return;
          const q = new URLSearchParams({ url: value.trim() });
          const only = checksParam(checks);
          if (only) q.set("checks", only);
          router.push(`/audit?${q.toString()}`);
        }}
      >
        <label htmlFor="hero-url" className="sr-only">
          Website address
        </label>
        <input
          id="hero-url"
          className="field"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          placeholder="Enter your website, e.g. yourbusiness.com"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        <button className="btn btn-primary" type="submit">
          {everything ? "Audit my site" : "Check my site"} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>
      <AreaPicker value={checks} onChange={setChecks} />
    </div>
  );
}
