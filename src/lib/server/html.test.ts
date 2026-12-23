import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePage } from "./html";

const html = `<!doctype html><html><head>
<script src="/blocking.js"></script>
<script src="/deferred.js" defer></script>
<script type="module" src="/module.js"></script>
<script src="/legacy.js" noModule></script>
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/print.css" media="print">
<link rel="preload" as="font" href="/f.woff2" crossorigin>
</head><body>
<img src="http://cdn.example.net/a.jpg" srcset="/a-400.jpg 400w, /a-800.jpg 800w">
<iframe src="https://www.youtube.com/embed/x"></iframe>
<script src="/late.js"></script>
<a href="javascript:void(0)">x</a>
</body></html>`;

test("lists the files a page loads and which ones block it", () => {
  const { resources } = parsePage(html, "https://example.com/");
  const by = (url: string) => resources.find((r) => r.url === url);
  assert.equal(by("https://example.com/blocking.js")?.blocking, true);
  assert.equal(by("https://example.com/deferred.js")?.blocking, false);
  assert.equal(by("https://example.com/module.js")?.blocking, false);
  assert.equal(by("https://example.com/late.js")?.blocking, false);
  assert.equal(by("https://example.com/site.css")?.blocking, true);
  assert.equal(by("https://example.com/print.css")?.blocking, false);
  assert.equal(by("https://example.com/f.woff2")?.kind, "font");
  assert.equal(by("http://cdn.example.net/a.jpg")?.kind, "image");
  assert.equal(by("https://example.com/legacy.js")?.blocking, false);
  assert.equal(by("https://example.com/a-800.jpg")?.variant, true);
  assert.equal(by("http://cdn.example.net/a.jpg")?.variant, undefined);
  assert.equal(by("https://www.youtube.com/embed/x")?.kind, "iframe");
  assert.equal(resources.some((r) => r.url.startsWith("javascript")), false);
});
