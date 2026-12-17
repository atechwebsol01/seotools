import assert from "node:assert/strict";
import { test } from "node:test";
import { registrableDomain } from "./tech";

test("finds the registrable domain", () => {
  assert.equal(registrableDomain("www.blog.example.com"), "example.com");
  assert.equal(registrableDomain("shop.example.com.ng"), "example.com.ng");
  assert.equal(registrableDomain("example.co.uk"), "example.co.uk");
  assert.equal(registrableDomain("seotools.atechwebsolutions.com"), "atechwebsolutions.com");
  assert.equal(registrableDomain("example.ng"), "example.ng");
});
