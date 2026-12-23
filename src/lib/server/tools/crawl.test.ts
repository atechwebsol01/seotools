import assert from "node:assert/strict";
import { test } from "node:test";
import { pageKey } from "./crawl";

test("treats address variants as the same page", () => {
  const key = pageKey("https://example.com/about");
  assert.equal(pageKey("https://www.example.com/about/"), key);
  assert.equal(pageKey("https://example.com/about#team"), key);
  assert.equal(pageKey("https://EXAMPLE.com/about?utm_source=x&fbclid=y"), key);
  assert.equal(pageKey("https://example.com/index.html"), pageKey("https://example.com/"));
});

test("keeps query strings that change the page", () => {
  assert.notEqual(pageKey("https://example.com/shop?page=2"), pageKey("https://example.com/shop"));
});
