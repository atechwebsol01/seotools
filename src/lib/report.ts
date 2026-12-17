/** The shape every tool returns, so one set of components can show any result. */

export type Status = "pass" | "warn" | "fail" | "info";

export interface Finding {
  id: string;
  status: Status;
  title: string;
  /** What we saw, in plain words. */
  detail?: string;
  /** How to fix it (only for warn / fail). */
  fix?: string;
  /** Up to a few dozen examples (URLs, image sources...). */
  items?: string[];
}

export interface Table {
  columns: string[];
  rows: (string | number)[][];
  /** Shown under the table when rows were cut. */
  note?: string;
}

export interface SerpPreview {
  kind: "serp";
  url: string;
  title: string;
  description: string;
  favicon?: string | null;
}

export interface SocialPreview {
  kind: "social";
  url: string;
  title: string;
  description: string;
  image?: string | null;
  site?: string;
}

export interface Section {
  id: string;
  title: string;
  intro?: string;
  findings?: Finding[];
  table?: Table;
  facts?: [string, string][];
  preview?: SerpPreview | SocialPreview;
  code?: { label: string; text: string };
  image?: { src: string; alt: string };
  metrics?: Metric[];
}

export interface Metric {
  label: string;
  value: string;
  status?: Status;
  hint?: string;
}

export interface Report {
  tool: string;
  target: string;
  checkedAt: string;
  /** 0 to 100, when the tool can score. */
  score?: number;
  summary?: string;
  sections: Section[];
}

export interface ToolError {
  error: string;
}

/** Score from findings: pass counts 1, warning a half, failure nothing; info is left out. */
export function scoreFindings(findings: Finding[]): number | undefined {
  const scored = findings.filter((f) => f.status !== "info");
  if (!scored.length) return undefined;
  const points = scored.reduce((sum, f) => sum + (f.status === "pass" ? 1 : f.status === "warn" ? 0.5 : 0), 0);
  return Math.round((points / scored.length) * 100);
}

export function allFindings(sections: Section[]): Finding[] {
  return sections.flatMap((s) => s.findings ?? []);
}
