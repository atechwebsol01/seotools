import assert from "node:assert/strict";
import { test } from "node:test";
import { detectTech } from "./techstack";

const names = (input: Parameters<typeof detectTech>[0]) => detectTech(input).map((d) => d.name);

test("finds WordPress from the generator tag and paths", () => {
  const found = detectTech({
    html: '<link rel="stylesheet" href="/wp-content/themes/x/style.css">',
    headers: {},
    generator: "WordPress 6.5.2",
  });
  const wp = found.find((d) => d.name === "WordPress");
  assert.ok(wp);
  assert.equal(wp.version, "6.5.2");
});

test("finds Next.js, the server and Cloudflare from headers and markup", () => {
  const found = names({
    html: '<script src="/_next/static/chunks/main.js"></script><div id="__next"></div>',
    headers: { "x-powered-by": "Next.js", server: "cloudflare", "cf-ray": "abc" },
    generator: null,
  });
  assert.ok(found.includes("Next.js"));
  assert.ok(found.includes("Cloudflare"));
});

test("finds tools from cookies", () => {
  const found = names({ html: "", headers: { "set-cookie": "PHPSESSID=1; path=/\n_ga=GA1; path=/" }, generator: null });
  assert.ok(found.includes("PHP"));
});

test("finds nothing on a plain page", () => {
  assert.deepEqual(names({ html: "<html><body><p>Hello</p></body></html>", headers: {}, generator: null }), []);
});
