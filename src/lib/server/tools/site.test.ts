import assert from "node:assert/strict";
import { test } from "node:test";
import { isBotWall, parseSitemap } from "./site";

test("knows the sites that block checkers", () => {
  assert.equal(isBotWall("https://www.instagram.com/someone/"), true);
  assert.equal(isBotWall("https://uk.linkedin.com/company/x"), true);
  assert.equal(isBotWall("https://x.com/someone"), true);
  assert.equal(isBotWall("https://example.com/"), false);
  assert.equal(isBotWall("https://notinstagram.com/"), false);
  assert.equal(isBotWall("not a url"), false);
});

test("reads a sitemap and a sitemap index", () => {
  const urls = parseSitemap(
    '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc><lastmod>2026-01-02</lastmod></url><url><loc>https://example.com/a</loc></url></urlset>',
  );
  assert.equal(urls.urls.length, 2);
  assert.equal(urls.urls[0].loc, "https://example.com/");
  const index = parseSitemap('<sitemapindex><sitemap><loc>https://example.com/s1.xml</loc></sitemap></sitemapindex>');
  assert.deepEqual(index.children, ["https://example.com/s1.xml"]);
});
