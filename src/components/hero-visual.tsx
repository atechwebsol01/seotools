import { ScoreRing, StatusIcon } from "./report/parts";

const AREAS: [string, number][] = [
  ["Speed on phones", 72],
  ["On-page SEO", 94],
  ["Crawling", 100],
  ["Security", 88],
  ["AI search", 75],
];

const colour = (n: number) => (n >= 90 ? "var(--pass)" : n >= 50 ? "var(--warn)" : "var(--fail)");

/** An illustration of a finished report, clearly labelled as a sample. */
export function HeroVisual() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <span className="label">Sample report</span>
      <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
        <ScoreRing score={86} label="overall" />
        <div>
          <div className="display" style={{ fontWeight: 700, fontSize: "1.1rem" }}>
            yourbusiness.com
          </div>
          <div className="hint" style={{ margin: 0 }}>
            18 checks · 58 seconds
          </div>
        </div>
      </div>
      <div className="bars">
        {AREAS.map(([name, n]) => (
          <div key={name} className="bar-row">
            <span>{name}</span>
            <div className="meter" style={{ marginTop: 0 }}>
              <i style={{ width: `${n}%`, background: colour(n) }} />
            </div>
            <b style={{ color: colour(n) }}>{n}</b>
          </div>
        ))}
      </div>
      <ul className="findings">
        <li className="finding fail" style={{ padding: "0.6rem 0.75rem" }}>
          <StatusIcon status="fail" size={16} />
          <div>
            <div className="t" style={{ fontSize: "0.88rem" }}>Hero image is 1.4 MB</div>
            <div className="d" style={{ fontSize: "0.8rem" }}>Fix: resize to 1600px and save as WebP (≈ 140 KB)</div>
          </div>
        </li>
        <li className="finding warn" style={{ padding: "0.6rem 0.75rem" }}>
          <StatusIcon status="warn" size={16} />
          <div>
            <div className="t" style={{ fontSize: "0.88rem" }}>No structured data</div>
            <div className="d" style={{ fontSize: "0.8rem" }}>Fix: add LocalBusiness JSON-LD with your address and hours</div>
          </div>
        </li>
      </ul>
    </div>
  );
}
