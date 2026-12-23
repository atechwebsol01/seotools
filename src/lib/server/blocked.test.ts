import assert from "node:assert/strict";
import { test } from "node:test";
import { detectBlock } from "./blocked";

test("challenge pages are recognised", () => {
  assert.equal(detectBlock(200, {}, "<html><head><title>One moment, please...</title></head><body>Please wait while your request is being verified...</body></html>")?.by, "Imunify360");
  assert.equal(detectBlock(403, { server: "cloudflare" }, "<title>Attention Required! | Cloudflare</title>")?.by, "Cloudflare");
  assert.equal(detectBlock(403, { "cf-mitigated": "challenge" }, "")?.by, "Cloudflare");
  assert.equal(detectBlock(503, {}, "<title>Just a moment...</title><script src='/cdn-cgi/challenge-platform/h/b/orchestrate/jsch/v1'></script>")?.by, "Cloudflare");
  assert.equal(detectBlock(403, {}, "<title>Access denied</title>")?.by, "a firewall");
});

test("normal pages are not mistaken for challenges", () => {
  const big = "<p>" + "word ".repeat(5000) + "</p>";
  // Cloudflare adds its challenge-platform script to ordinary pages.
  assert.equal(detectBlock(200, { server: "cloudflare" }, `<title>Shop</title>${big}<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script>`), null);
  assert.equal(detectBlock(200, {}, `<title>How we fight bots</title>${big} DataDome captcha-delivery.com wordfence`), null);
  assert.equal(detectBlock(404, {}, `<title>Not found</title>${big}`), null);
});
