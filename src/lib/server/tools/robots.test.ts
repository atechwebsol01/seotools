import assert from "node:assert/strict";
import { test } from "node:test";
import robotsParser from "robots-parser";
import { robotsAllows, type RobotsData } from "./site";

const data = (url: string, body: string): RobotsData => ({ url, status: 200, body, robots: robotsParser(url, body), block: null });

test("rules apply across www and non-www, http and https", () => {
  // bbc.co.uk/robots.txt redirects to www.bbc.co.uk; the rules still rule bbc.co.uk.
  const r = data("https://bbc.co.uk/robots.txt", "User-agent: *\nDisallow: /search\n\nUser-agent: GPTBot\nDisallow: /\n");
  assert.equal(robotsAllows(r, "https://bbc.co.uk/", "Googlebot"), true);
  assert.equal(robotsAllows(r, "https://www.bbc.co.uk/", "Googlebot"), true);
  assert.equal(robotsAllows(r, "https://www.bbc.co.uk/search?q=x", "Googlebot"), false);
  assert.equal(robotsAllows(r, "http://www.bbc.co.uk/news", "GPTBot"), false);
  assert.equal(robotsAllows(r, "https://www.bbc.co.uk/news", "OAI-SearchBot"), true);
});

test("no rules means no answer", () => {
  assert.equal(robotsAllows({ url: "https://x.com/robots.txt", status: 404, body: "", robots: null, block: null }, "https://x.com/", "Googlebot"), undefined);
});
