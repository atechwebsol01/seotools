import assert from "node:assert/strict";
import { test } from "node:test";
import { auditFix, auditItems } from "./psi-details";

test("lists the files a table audit names, with the saving", () => {
  const lines = auditItems({
    type: "table",
    items: [
      { url: "https://example.com/hero.webp", wastedBytes: 48_000, totalBytes: 90_000 },
      { url: "https://example.com/logo.png", wastedBytes: 0, totalBytes: 12_000 },
    ],
  });
  assert.match(lines[0], /^47 KB to save: https:\/\/example\.com\/hero\.webp$/);
  assert.match(lines[1], /12 KB: https:\/\/example\.com\/logo\.png/);
});

test("flattens a request chain into indented lines", () => {
  const lines = auditItems({
    type: "list",
    items: [
      {
        value: {
          type: "network-tree",
          chains: {
            a: { url: "https://example.com/", transferSize: 10_240, children: { b: { url: "https://example.com/site.css", transferSize: 5_120 } } },
          },
        },
      },
    ],
  });
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^https:\/\/example\.com\/ \(10 KB/);
  assert.match(lines[1], /^→ https:\/\/example\.com\/site\.css/);
});

test("shows the 1-based line of a script source", () => {
  const lines = auditItems({ type: "table", items: [{ source: { type: "source-location", url: "https://example.com/js/site.js", line: 41, column: 3 }, reflowTime: 12 }] });
  assert.match(lines[0], /site\.js:42/);
  assert.match(lines[0], /forced layout/);
});

test("caps the number of lines", () => {
  const items = Array.from({ length: 40 }, (_, i) => ({ url: `https://example.com/${i}.js`, totalBytes: 2048 }));
  assert.equal(auditItems({ type: "table", items }, 25).length, 25);
  assert.deepEqual(auditItems(undefined), []);
});

test("has a plain fix for the common audits", () => {
  assert.match(auditFix("render-blocking-insight") ?? "", /inline/);
  assert.match(auditFix("image-delivery-insight") ?? "", /srcset/);
  assert.match(auditFix("inspector-issues") ?? "", /Content Security Policy/);
  assert.match(auditFix("forced-reflow-insight") ?? "", /animation frame/);
  assert.equal(auditFix("made-up-audit"), undefined);
});
