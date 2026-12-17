import assert from "node:assert/strict";
import { test } from "node:test";
import { FetchRefused, isBlockedAddress, normaliseTarget, safeFetch } from "./safe-fetch";

test("private, loopback, link-local and reserved addresses are blocked", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
  ]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
});

test("public addresses are allowed", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "198.187.29.73", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});

test("targets are normalised to https and refused when unsafe", () => {
  assert.equal(normaliseTarget("example.com").toString(), "https://example.com/");
  assert.equal(normaliseTarget("  http://Example.com/a#frag ").toString(), "http://example.com/a");
  for (const bad of [
    "",
    "localhost",
    "http://localhost:3000",
    "file:///etc/passwd",
    "ftp://example.com",
    "http://user:pass@example.com",
    "http://example.com:8080",
    "http://127.0.0.1",
    "http://[::1]/",
    "http://0x7f000001/",
    "http://2130706433/",
    "http://127.1/",
    "http://printer.local/",
    "http://intranet/",
  ]) {
    assert.throws(() => normaliseTarget(bad), FetchRefused, bad);
  }
});

test("a hostname that resolves to a private address is refused at connect time", { skip: !process.env.NETWORK_TESTS }, async () => {
  // localtest.me resolves to 127.0.0.1.
  await assert.rejects(() => safeFetch("http://localtest.me/"), FetchRefused);
});
