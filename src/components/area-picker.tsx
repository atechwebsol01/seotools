"use client";

import { AREAS, AREA_IDS } from "@/lib/areas";

/**
 * "Everything", or any mix of the audit's areas. Picking an area while everything is
 * on starts a custom check with just that area; unpicking the last one goes back to
 * everything.
 */
export function AreaPicker({ value, onChange, disabled = false }: { value: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const all = value.length === AREA_IDS.length;
  const toggle = (id: string) => {
    if (all) return onChange([id]);
    const next = value.includes(id) ? value.filter((v) => v !== id) : [...value, id];
    onChange(next.length ? AREA_IDS.filter((a) => next.includes(a)) : AREA_IDS);
  };
  return (
    <div className="picker" role="group" aria-label="What to check">
      <span className="picker-label">Check</span>
      <button type="button" className="chip" aria-pressed={all} disabled={disabled} onClick={() => onChange(AREA_IDS)}>
        Everything
      </button>
      {AREAS.map((a) => (
        <button key={a.id} type="button" className="chip" aria-pressed={!all && value.includes(a.id)} title={a.blurb} disabled={disabled} onClick={() => toggle(a.id)}>
          {a.name}
        </button>
      ))}
    </div>
  );
}
