import assert from "node:assert/strict";
import { test } from "node:test";
import { countSpfLookups, dmarcTags, spfTerms } from "./email";

test("splits an SPF record into terms", () => {
  assert.deepEqual(spfTerms("v=spf1 include:_spf.google.com ip4:1.2.3.4 ~all"), [
    { qualifier: "+", name: "include", value: "_spf.google.com" },
    { qualifier: "+", name: "ip4", value: "1.2.3.4" },
    { qualifier: "~", name: "all", value: "" },
  ]);
  assert.equal(spfTerms("v=spf1 redirect=_spf.example.com")[0].name, "redirect");
});

const zone: Record<string, string> = {
  "a.example": "v=spf1 include:b.example include:c.example mx ~all",
  "b.example": "v=spf1 ip4:1.2.3.4 include:c.example -all",
  "c.example": "v=spf1 a ip6:2001:db8::1 -all",
};
const resolveTxt = async (name: string) => {
  if (!zone[name]) throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
  return [[zone[name]]];
};

test("counts SPF lookups through includes, once per domain", async () => {
  // include:b (1) → include:c (1) → a (1); include:c again (1, not followed twice); mx (1)
  const { lookups, problems } = await countSpfLookups(zone["a.example"], resolveTxt);
  assert.equal(lookups, 5);
  assert.deepEqual(problems, []);
});

test("reports an include that has no SPF record", async () => {
  const { lookups, problems } = await countSpfLookups("v=spf1 include:gone.example -all", resolveTxt);
  assert.equal(lookups, 1);
  assert.match(problems[0], /gone\.example has no SPF record/);
});

test("reads DMARC tags", () => {
  const tags = dmarcTags("v=DMARC1; p=quarantine; rua=mailto:rua@dmarc.brevo.com; pct=50");
  assert.equal(tags.p, "quarantine");
  assert.equal(tags.rua, "mailto:rua@dmarc.brevo.com");
  assert.equal(tags.pct, "50");
});
