import "server-only";
import dns from "node:dns/promises";
import type { Finding, Section } from "@/lib/report";
import { FetchRefused, normaliseTarget, safeFetch } from "../safe-fetch";
import { plural } from "../page";

/* ------------------------------------------------------------------ SPF */

export interface SpfTerm {
  qualifier: string;
  name: string;
  value: string;
}

/** The terms of an SPF record: "include:_spf.google.com", "~all", "redirect=x"... */
export function spfTerms(record: string): SpfTerm[] {
  return record
    .trim()
    .split(/\s+/)
    .slice(1)
    .filter(Boolean)
    .map((term) => {
      const m = /^([+\-~?]?)([a-z0-9]+)(?:[:=](.*))?$/i.exec(term);
      return m ? { qualifier: m[1] || "+", name: m[2].toLowerCase(), value: m[3] ?? "" } : { qualifier: "+", name: term.toLowerCase(), value: "" };
    });
}

/** Terms that cost a DNS lookup; receivers stop at 10 (RFC 7208, 4.6.4). */
const LOOKUP_TERMS = new Set(["include", "a", "mx", "ptr", "exists", "redirect"]);

type TxtResolver = (name: string) => Promise<string[][]>;

/** Counts the DNS lookups an SPF check needs, following include and redirect. */
export async function countSpfLookups(record: string, resolveTxt: TxtResolver, seen = new Set<string>(), depth = 0): Promise<{ lookups: number; problems: string[] }> {
  let lookups = 0;
  const problems: string[] = [];
  for (const term of spfTerms(record)) {
    if (!LOOKUP_TERMS.has(term.name)) continue;
    lookups++;
    if ((term.name === "include" || term.name === "redirect") && term.value) {
      const domain = term.value.toLowerCase();
      if (seen.has(domain) || depth >= 8 || lookups > 20) continue;
      seen.add(domain);
      let child: string | undefined;
      try {
        child = (await resolveTxt(domain)).map((r) => r.join("")).find((t) => /^v=spf1(\s|$)/i.test(t));
      } catch {
        child = undefined;
      }
      if (!child) {
        problems.push(`${term.name}:${domain} has no SPF record`);
        continue;
      }
      const inner = await countSpfLookups(child, resolveTxt, seen, depth + 1);
      lookups += inner.lookups;
      problems.push(...inner.problems);
    }
  }
  return { lookups, problems };
}

/* ----------------------------------------------------------------- DKIM */

/**
 * DKIM keys live at <selector>._domainkey.<domain>, and each provider picks its own
 * selector, so there's no list to read. These are the ones the common providers use.
 */
export const DKIM_SELECTORS: [string, string][] = [
  ["google", "Google Workspace"],
  ["selector1", "Microsoft 365"],
  ["selector2", "Microsoft 365"],
  ["brevo1", "Brevo"],
  ["brevo2", "Brevo"],
  ["mail", "Brevo / others"],
  ["k1", "Mailchimp"],
  ["k2", "Mailchimp"],
  ["k3", "Mailchimp"],
  ["s1", "SendGrid"],
  ["s2", "SendGrid"],
  ["resend", "Resend"],
  ["mailjet", "Mailjet"],
  ["zoho", "Zoho"],
  ["zmail", "Zoho"],
  ["titan1", "Titan"],
  ["protonmail", "Proton"],
  ["protonmail2", "Proton"],
  ["fm1", "Fastmail"],
  ["fm2", "Fastmail"],
  ["sig1", "iCloud"],
  ["hs1", "HubSpot"],
  ["hs2", "HubSpot"],
  ["cm", "Campaign Monitor"],
  ["mandrill", "Mandrill"],
  ["mxvault", "MXroute"],
  ["x", "cPanel"],
  ["default", "cPanel / others"],
  ["dkim", "others"],
  ["key1", "others"],
  ["smtp", "others"],
];

const DKIM_RECORD = /(^|;)\s*(v=DKIM1|k=rsa|k=ed25519|p=)/i;

/**
 * The DKIM record at a name. Providers like Brevo point the name at their own through
 * two CNAMEs, and some resolvers answer the first name with no TXT at all, so the
 * CNAMEs are followed here by hand.
 */
async function dkimRecord(name: string, hops = 4): Promise<string | null> {
  try {
    const record = (await dns.resolveTxt(name)).map((r) => r.join("")).find((t) => DKIM_RECORD.test(t));
    if (record) return record;
  } catch {
    // no TXT here: there may still be a CNAME
  }
  if (hops <= 0) return null;
  try {
    const [target] = await dns.resolveCname(name);
    return target ? dkimRecord(target, hops - 1) : null;
  } catch {
    return null;
  }
}

export async function findDkim(domain: string): Promise<{ selector: string; provider: string; record: string }[]> {
  const found = await Promise.all(
    DKIM_SELECTORS.map(async ([selector, provider]) => {
      const record = await dkimRecord(`${selector}._domainkey.${domain}`);
      return record ? { selector, provider, record } : null;
    }),
  );
  return found.filter((f): f is { selector: string; provider: string; record: string } => f !== null);
}

/* ---------------------------------------------------------------- DMARC */

export function dmarcTags(record: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const part of record.split(";")) {
    const [k, ...v] = part.split("=");
    if (k?.trim()) tags[k.trim().toLowerCase()] = v.join("=").trim();
  }
  return tags;
}

/* ------------------------------------------------------------- findings */

export interface EmailInput {
  apex: string;
  mx: { exchange: string; priority: number }[] | null;
  txt: string[];
  dmarc: string | undefined;
}

export interface EmailResult {
  findings: Finding[];
  dkim: { selector: string; provider: string; record: string }[];
}

export async function emailFindings({ apex, mx, txt, dmarc }: EmailInput): Promise<EmailResult> {
  const findings: Finding[] = [];
  const sends = Boolean(mx?.length);
  if (mx?.length) {
    findings.push({ id: "mx", status: "pass", title: `Receives email (${plural(mx.length, "mail server")})`, detail: [...mx].sort((x, y) => x.priority - y.priority).map((m) => m.exchange).join(", ") });
  } else {
    findings.push({ id: "mx", status: "info", title: "No mail servers (MX)", detail: `${apex} can't receive email.` });
  }

  const spf = txt.filter((t) => /^v=spf1(\s|$)/i.test(t));
  if (spf.length > 1) {
    findings.push({ id: "spf", status: "fail", title: `${spf.length} SPF records`, detail: "Receivers treat more than one SPF record as an error, so your email may go to spam.", fix: "Merge them into one v=spf1 record.", items: spf });
  } else if (!spf.length) {
    findings.push({
      id: "spf",
      status: sends ? "warn" : "info",
      title: "No SPF record",
      detail: "SPF lists the servers allowed to send email for your domain. Without it, your messages are more likely to land in spam, and others can fake your address more easily.",
      fix: sends ? 'Add a TXT record like "v=spf1 include:_spf.google.com ~all" (your email provider tells you the exact value).' : `If ${apex} never sends email, publish "v=spf1 -all" so nobody can send in its name.`,
    });
  } else {
    const record = spf[0];
    const terms = spfTerms(record);
    const all = terms.find((t) => t.name === "all");
    const { lookups, problems } = await countSpfLookups(record, (n) => dns.resolveTxt(n));
    findings.push(
      lookups > 10
        ? { id: "spf", status: "fail", title: `SPF needs ${lookups} DNS lookups (the limit is 10)`, detail: record, fix: "Receivers fail SPF past 10 lookups. Remove senders you no longer use, or replace include: with the ip4:/ip6: ranges they publish." }
        : all?.qualifier === "+"
          ? { id: "spf", status: "fail", title: "SPF ends in +all: anyone may send as you", detail: record, fix: "End the record with ~all or -all." }
          : !all && !terms.some((t) => t.name === "redirect")
            ? { id: "spf", status: "warn", title: "SPF has no ending (~all or -all)", detail: record, fix: "Add ~all (soft fail) or -all (fail) at the end." }
            : all?.qualifier === "?"
              ? { id: "spf", status: "warn", title: "SPF ends in ?all, which protects nothing", detail: record, fix: "Use ~all or -all." }
              : { id: "spf", status: "pass", title: `SPF is set (${plural(lookups, "DNS lookup")} of 10)`, detail: record },
    );
    if (problems.length) findings.push({ id: "spf-broken", status: "warn", title: "Part of the SPF record points nowhere", fix: "Remove or correct these terms.", items: problems });
  }

  const dkim = await findDkim(apex);
  findings.push(
    dkim.length
      ? { id: "dkim", status: "pass", title: `DKIM keys found: ${dkim.map((d) => d.selector).join(", ")}`, detail: `Email is signed for ${apex} (${[...new Set(dkim.map((d) => d.provider))].join(", ")}).` }
      : {
          id: "dkim",
          status: "info",
          title: "No DKIM key under the usual names",
          detail: `DKIM signs your email so receivers can trust it came from you. Each provider picks its own name for the key; we tried ${DKIM_SELECTORS.length} common ones.`,
          fix: sends ? "Turn on DKIM in your email provider's settings and add the record it gives you." : undefined,
        },
  );

  if (!dmarc) {
    findings.push({
      id: "dmarc",
      status: sends ? "warn" : "info",
      title: "No DMARC record",
      detail: "Gmail and Yahoo now require DMARC from bulk senders. It stops others sending email in your name.",
      fix: `Add a TXT record at _dmarc.${apex}: "v=DMARC1; p=none; rua=mailto:dmarc@${apex}" and tighten it later.`,
    });
  } else {
    const tags = dmarcTags(dmarc);
    const policy = (tags.p ?? "").toLowerCase();
    findings.push(
      policy === "reject" || policy === "quarantine"
        ? { id: "dmarc", status: "pass", title: `DMARC is set to ${policy}`, detail: dmarc }
        : {
            id: "dmarc",
            status: "warn",
            title: policy === "none" ? "DMARC is set but only monitors (p=none)" : "DMARC has no valid policy",
            detail: dmarc,
            fix: dkim.length
              ? `Your mail is DKIM-signed, so you can move to p=quarantine now, then p=reject: change the TXT record at _dmarc.${apex}.`
              : "Once reports look clean, move to p=quarantine, then p=reject.",
          },
    );
    if (tags.pct && Number(tags.pct) < 100 && policy !== "none") {
      findings.push({ id: "dmarc-pct", status: "info", title: `DMARC applies to only ${tags.pct}% of failing mail`, fix: "Raise pct to 100 (or remove it) once you're confident." });
    }
    if (!tags.rua) {
      findings.push({ id: "dmarc-rua", status: "info", title: "DMARC sends no reports (no rua)", detail: "Reports show who sends email in your name, so you can tighten the policy safely.", fix: `Add rua=mailto:dmarc@${apex} (or a free DMARC report service's address).` });
    }
  }
  return { findings, dkim };
}

/* -------------------------------------------------------------- the tool */

export async function emailSections(target: string): Promise<Section[]> {
  const host = normaliseTarget(target).hostname.replace(/^\[|\]$/g, "");
  const apex = host.replace(/^www\./, "");
  const settle = async <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  const [mx, txt, dmarc, mtaSts, tlsRpt, bimi] = await Promise.all([
    settle(dns.resolveMx(apex)),
    settle(dns.resolveTxt(apex)),
    settle(dns.resolveTxt(`_dmarc.${apex}`)),
    settle(dns.resolveTxt(`_mta-sts.${apex}`)),
    settle(dns.resolveTxt(`_smtp._tls.${apex}`)),
    settle(dns.resolveTxt(`default._bimi.${apex}`)),
  ]);
  if (!mx && !txt) throw new FetchRefused(`No DNS records found for ${apex}.`);
  const txtFlat = (txt ?? []).map((r) => r.join(""));
  const dmarcRec = (dmarc ?? []).map((r) => r.join("")).find((t) => /^v=DMARC1/i.test(t));
  const { findings, dkim } = await emailFindings({ apex, mx, txt: txtFlat, dmarc: dmarcRec });

  const sts = (mtaSts ?? []).map((r) => r.join("")).find((t) => /^v=STSv1/i.test(t));
  let stsPolicy = "";
  if (sts) {
    try {
      const res = await safeFetch(`https://mta-sts.${apex}/.well-known/mta-sts.txt`, { maxBytes: 64 * 1024, timeoutMs: 8000 });
      if (res.status === 200) stsPolicy = res.body;
    } catch {
      /* reported below as a record without a policy file */
    }
  }
  findings.push(
    sts && /mode:\s*(enforce|testing)/i.test(stsPolicy)
      ? { id: "mta-sts", status: "pass", title: `MTA-STS is on (${/mode:\s*(\w+)/i.exec(stsPolicy)?.[1]})`, detail: "Other mail servers must use an encrypted connection to deliver to you." }
      : sts
        ? { id: "mta-sts", status: "warn", title: "MTA-STS record without a working policy file", fix: `Publish https://mta-sts.${apex}/.well-known/mta-sts.txt, or remove the _mta-sts record.` }
        : { id: "mta-sts", status: "info", title: "No MTA-STS", detail: "Optional: makes other mail servers use encryption when they deliver to you." },
  );
  const tlsRptRec = (tlsRpt ?? []).map((r) => r.join("")).find((t) => /^v=TLSRPTv1/i.test(t));
  findings.push(
    tlsRptRec
      ? { id: "tls-rpt", status: "pass", title: "TLS reports are on (TLS-RPT)", detail: tlsRptRec }
      : { id: "tls-rpt", status: "info", title: "No TLS-RPT", detail: "Optional: daily reports when mail to you couldn't be delivered securely." },
  );
  const bimiRec = (bimi ?? []).map((r) => r.join("")).find((t) => /^v=BIMI1/i.test(t));
  findings.push(
    bimiRec
      ? { id: "bimi", status: "pass", title: "BIMI logo record found", detail: bimiRec }
      : { id: "bimi", status: "info", title: "No BIMI logo", detail: "Optional: shows your logo next to your emails in Gmail and Apple Mail. Needs DMARC at quarantine or reject first." },
  );

  const rows: (string | number)[][] = [];
  for (const r of mx ?? []) rows.push(["MX", apex, `${r.priority} ${r.exchange}`]);
  for (const r of txtFlat.filter((t) => /^v=spf1/i.test(t))) rows.push(["TXT (SPF)", apex, r]);
  for (const d of dkim) rows.push(["TXT (DKIM)", `${d.selector}._domainkey.${apex}`, d.record.slice(0, 120) + (d.record.length > 120 ? "…" : "")]);
  if (dmarcRec) rows.push(["TXT (DMARC)", `_dmarc.${apex}`, dmarcRec]);
  if (sts) rows.push(["TXT (MTA-STS)", `_mta-sts.${apex}`, sts]);
  if (tlsRptRec) rows.push(["TXT (TLS-RPT)", `_smtp._tls.${apex}`, tlsRptRec]);
  if (bimiRec) rows.push(["TXT (BIMI)", `default._bimi.${apex}`, bimiRec]);
  return [
    { id: "checks", title: "Email security checks", findings },
    { id: "records", title: "Email records", table: { columns: ["Type", "Name", "Value"], rows } },
  ];
}
