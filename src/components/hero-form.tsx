"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function HeroForm() {
  const [value, setValue] = useState("");
  const router = useRouter();
  return (
    <form
      className="url-form"
      style={{ maxWidth: 680 }}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) router.push(`/audit?url=${encodeURIComponent(value.trim())}`);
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
        Audit my site <ArrowRight size={16} aria-hidden="true" />
      </button>
    </form>
  );
}
