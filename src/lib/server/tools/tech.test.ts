import assert from "node:assert/strict";
import { test } from "node:test";
import { cookieRows, cspNotes, registrableDomain } from "./tech";

test("finds the registrable domain", () => {
  assert.equal(registrableDomain("www.blog.example.com"), "example.com");
  assert.equal(registrableDomain("shop.example.com.ng"), "example.com.ng");
  assert.equal(registrableDomain("example.co.uk"), "example.co.uk");
  assert.equal(registrableDomain("seotools.atechwebsolutions.com"), "atechwebsolutions.com");
  assert.equal(registrableDomain("example.ng"), "example.ng");
});

test("flags weak spots in a Content-Security-Policy", () => {
  const ids = (p: string) => cspNotes(p, undefined).map((f) => f.id);
  assert.deepEqual(ids("default-src 'self'; script-src 'self' 'unsafe-inline'"), ["csp-inline", "csp-object"]);
  assert.deepEqual(ids("default-src 'none'; script-src 'self' 'sha256-abc=' 'unsafe-inline'"), []);
  assert.deepEqual(ids("script-src * 'unsafe-eval'; object-src 'none'"), ["csp-eval", "csp-wildcard"]);
  assert.deepEqual(cspNotes(undefined, "default-src 'self'").map((f) => f.id), ["csp-report-only"]);
  assert.deepEqual(cspNotes(undefined, undefined), []);
});

test("reads cookie flags from Set-Cookie lines", () => {
  const rows = cookieRows("sid=1; Path=/; Secure; HttpOnly; SameSite=Lax\ntheme=dark; Path=/");
  assert.deepEqual(rows, [
    { name: "sid", secure: true, httpOnly: true, sameSite: "Lax" },
    { name: "theme", secure: false, httpOnly: false, sameSite: "" },
  ]);
});
