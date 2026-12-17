"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { analyseText, readingEaseLabel } from "@/lib/text";
import { Metrics } from "../report/parts";

export function WordCounter() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const stats = useMemo(() => analyseText(deferred, 12), [deferred]);
  const [n, setN] = useState<"one" | "two" | "three">("one");
  return (
    <div className="two-col">
      <div>
        <label className="lbl" htmlFor="wc-text">
          Your text
        </label>
        <textarea
          id="wc-text"
          className="field"
          style={{ minHeight: "22rem" }}
          placeholder="Paste or type here. Nothing is sent anywhere: the counting happens in your browser."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
        <Metrics
          metrics={[
            { label: "Words", value: stats.words.toLocaleString("en") },
            { label: "Characters", value: stats.characters.toLocaleString("en") },
            { label: "Without spaces", value: stats.charactersNoSpaces.toLocaleString("en") },
            { label: "Sentences", value: stats.sentences.toLocaleString("en") },
            { label: "Paragraphs", value: stats.paragraphs.toLocaleString("en") },
            { label: "Reading time", value: `${stats.readingMinutes} min` },
          ]}
        />
        <div className="panel">
          <div className="lbl">Reading ease</div>
          {stats.readingEase === null ? (
            <p className="hint" style={{ margin: 0 }}>
              Needs at least 30 English words.
            </p>
          ) : (
            <>
              <div className="display" style={{ fontSize: "1.6rem", fontWeight: 700 }}>
                {stats.readingEase}
                <span className="hint"> / 100</span>
              </div>
              <div className="meter">
                <i style={{ width: `${stats.readingEase}%`, background: "var(--grad)" }} />
              </div>
              <p className="hint">{readingEaseLabel(stats.readingEase)}</p>
            </>
          )}
        </div>
        <div className="panel">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.6rem" }}>
            <div className="lbl" style={{ margin: 0 }}>
              Keyword density
            </div>
            <div className="seg" role="group" aria-label="Phrase length">
              {(
                [
                  ["one", "1 word"],
                  ["two", "2 words"],
                  ["three", "3 words"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={n === k} onClick={() => setN(k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {stats.keywords[n].length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Phrase</th>
                    <th>Count</th>
                    <th>Density</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.keywords[n].map((k) => (
                    <tr key={k.phrase}>
                      <td>{k.phrase}</td>
                      <td>{k.count}</td>
                      <td>{k.density}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="hint" style={{ margin: 0 }}>
              {n === "one" ? "Start typing to see your most used words." : "Phrases appear once they're used at least twice."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
