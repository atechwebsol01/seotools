import "server-only";
import dns from "node:dns/promises";
import tls from "node:tls";
import type { Finding, Metric, Section, Status } from "@/lib/report";
import { FetchRefused, normaliseTarget, safeFetch, safeLookup } from "../safe-fetch";
import { kb, plural } from "../page";
import { blockFix, blockMessage, detectBlock } from "../blocked";
import { auditFix, auditItems, type PsiDetails } from "./psi-details";
import { emailFindings } from "./email";

/* ---------------------------------------------------------------- headers */

const SECURITY_HEADERS: { name: string; why: string; example: string; weight: Status }[] = [
  {
    name: "strict-transport-security",
    why: "Tells browsers to use https only, so nobody can downgrade a visitor to an insecure connection.",
    example: "Strict-Transport-Security: max-age=31536000; includeSubDomains",
    weight: "fail",
  },
  {
    name: "content-security-policy",
    why: "Limits where scripts may load from: the strongest protection against injected scripts (XSS).",
    example: "Content-Security-Policy: default-src 'self'; img-src 'self' data: https:",
    weight: "warn",
  },
  {
    name: "x-content-type-options",
    why: "Stops browsers guessing file types, which attackers can abuse.",
    example: "X-Content-Type-Options: nosniff",
    weight: "warn",
  },
  {
    name: "x-frame-options",
    why: "Stops other sites showing yours in a hidden frame to trick clicks (or use CSP frame-ancestors).",
    example: "X-Frame-Options: SAMEORIGIN",
    weight: "warn",
  },
  {
    name: "referrer-policy",
    why: "Controls how much of your page address is sent to other sites when visitors click away.",
    example: "Referrer-Policy: strict-origin-when-cross-origin",
    weight: "warn",
  },
  {
    name: "permissions-policy",
    why: "Switches off browser features you don't use (camera, microphone, location).",
    example: "Permissions-Policy: camera=(), microphone=(), geolocation=()",
    weight: "info",
  },
];

export async function headerSections(target: string): Promise<Section[]> {
  const res = await safeFetch(target, { maxBytes: 1024 * 1024 });
  const h = res.headers;
  const findings: Finding[] = [];
  const block = detectBlock(res.status, h, res.body);
  if (block) {
    findings.push({
      id: "firewall",
      status: "warn",
      title: `A ${block.by === "a firewall" ? "firewall" : block.by} check answered our request`,
      detail: `${blockMessage(new URL(res.finalUrl).host, block, res.status)} The headers below are the firewall's, which may differ from your pages'.`,
      fix: blockFix(block),
    });
  }
  findings.push(
    res.status < 400
      ? { id: "status", status: "pass", title: `Server answered ${res.status} ${res.statusText}` }
      : { id: "status", status: "fail", title: `Server answered ${res.status} ${res.statusText}` },
  );
  // Connecting (DNS, TCP, TLS) depends on the distance between our server and theirs;
  // only the wait after that says whether their server is slow.
  findings.push(
    res.waitMs < 600
      ? {
          id: "ttfb",
          status: "pass",
          title: `Server answered in ${res.waitMs} ms`,
          detail: `First byte after ${res.ttfbMs} ms from our server, ${res.connectMs} ms of it spent connecting.`,
        }
      : {
          id: "ttfb",
          status: res.waitMs > 1800 ? "fail" : "warn",
          title: `Slow server: ${res.waitMs} ms before the first byte`,
          detail: `That's the time the server took once we were connected (connecting took another ${res.connectMs} ms). Under 600 ms is good; a slow server delays everything else on the page.`,
          fix: "Add page caching (your host's cache, a caching plugin or a CDN), check slow database queries and plugins, or move to faster hosting.",
        },
  );
  const encoding = h["content-encoding"];
  findings.push(
    encoding
      ? { id: "compression", status: "pass", title: `Compressed (${encoding})`, detail: `${kb(res.transferBytes)} sent for ${kb(res.bytes)} of content.` }
      : res.bytes > 2048
        ? {
            id: "compression",
            status: "warn",
            title: "Not compressed",
            detail: `${kb(res.bytes)} sent as is. Compression usually makes HTML 70 to 80% smaller.`,
            fix: "Turn on gzip or Brotli in your server or host settings.",
          }
        : { id: "compression", status: "info", title: "Not compressed (the page is tiny)" },
  );
  const cache = h["cache-control"];
  findings.push(
    cache
      ? { id: "cache", status: "info", title: `Cache-Control: ${cache}` }
      : { id: "cache", status: "info", title: "No Cache-Control header", detail: "Browsers and CDNs guess how long to keep the page." },
  );
  if (h["x-powered-by"]) {
    findings.push({
      id: "powered-by",
      status: "warn",
      title: `Reveals its software: X-Powered-By: ${h["x-powered-by"]}`,
      detail: "Tells attackers exactly which software and version to target.",
      fix: "Remove the X-Powered-By header (e.g. expose_php = Off in PHP).",
    });
  }
  const https = new URL(res.finalUrl).protocol === "https:";
  const security: Finding[] = SECURITY_HEADERS.map((s) => {
    let value = h[s.name];
    if (s.name === "x-frame-options" && !value && /frame-ancestors/i.test(h["content-security-policy"] ?? "")) {
      value = "(set through CSP frame-ancestors)";
    }
    if (s.name === "strict-transport-security" && !https) {
      return { id: s.name, status: "fail" as Status, title: "Site is not on https", fix: "Install an SSL certificate (free from Let's Encrypt) and redirect http to https." };
    }
    return value
      ? { id: s.name, status: "pass" as Status, title: `${title(s.name)} is set`, detail: value.slice(0, 300) }
      : { id: s.name, status: s.weight, title: `${title(s.name)} is missing`, detail: s.why, fix: `Add: ${s.example}` };
  });
  const passed = security.filter((f) => f.status === "pass").length;
  const grade = ["F", "E", "D", "C", "B", "A", "A+"][passed] ?? "F";

  // Which HTTP version the server offers. Our own request speaks HTTP/1.1, so
  // ask the server directly (TLS ALPN), and read Alt-Svc for HTTP/3.
  const host = new URL(res.finalUrl).hostname;
  const alpn = https ? await negotiateAlpn(host) : null;
  const h3 = /\bh3(-\d+)?=/.test(h["alt-svc"] ?? "");
  const protocol = h3 ? "HTTP/3" : alpn === "h2" ? "HTTP/2" : "HTTP/1.1";
  findings.push(
    alpn === "h2"
      ? { id: "http2", status: "pass", title: `Serves HTTP/2${h3 ? " and HTTP/3" : ""}`, detail: h3 ? undefined : "HTTP/3 (QUIC) is optional; some CDNs add it for faster loading on weak mobile connections." }
      : https
        ? {
            id: "http2",
            status: "warn",
            title: "Only HTTP/1.1",
            detail: "HTTP/2 loads a page's files in parallel over one connection, which is noticeably faster on phones.",
            fix: "Turn on HTTP/2 in your host's or CDN's settings (on nginx: listen 443 ssl; http2 on;).",
          }
        : { id: "http2", status: "info", title: "HTTP/2 needs https", detail: "Browsers only use HTTP/2 over a secure connection." },
  );
  findings.push(...cspNotes(h["content-security-policy"], h["content-security-policy-report-only"]));
  const hsts = /max-age=(\d+)/i.exec(h["strict-transport-security"] ?? "");
  if (hsts && Number(hsts[1]) < 15_552_000) {
    findings.push({
      id: "hsts-short",
      status: "info",
      title: `HSTS lasts only ${plural(Math.round(Number(hsts[1]) / 86_400), "day")}`,
      detail: "Browsers forget the https-only rule after this time. Six months or more is the usual minimum.",
      fix: "Strict-Transport-Security: max-age=31536000; includeSubDomains",
    });
  }
  const cookies = cookieRows(h["set-cookie"]);
  if (cookies.length) findings.push(...cookieFindings(cookies, https));
  return [
    {
      id: "summary",
      title: "Response",
      metrics: [
        { label: "Status", value: String(res.status), status: res.status < 400 ? "pass" : "fail" },
        { label: "Server time", value: `${res.waitMs} ms`, status: res.waitMs < 600 ? "pass" : res.waitMs > 1800 ? "fail" : "warn", hint: `First byte ${res.ttfbMs} ms` },
        { label: "Total time", value: `${res.totalMs} ms` },
        { label: "HTTP version", value: protocol, status: protocol === "HTTP/1.1" && https ? "warn" : "pass" },
        { label: "Size", value: `${kb(res.transferBytes)} sent` },
        { label: "Security grade", value: grade, status: passed >= 5 ? "pass" : passed >= 3 ? "warn" : "fail" },
      ],
    },
    { id: "server", title: "Speed and server", findings },
    { id: "security", title: `Security headers (${passed} of ${SECURITY_HEADERS.length})`, findings: security },
    ...(cookies.length
      ? [
          {
            id: "cookies",
            title: `Cookies set by this page (${cookies.length})`,
            table: {
              columns: ["Cookie", "Secure", "HttpOnly", "SameSite"],
              rows: cookies.map((c) => [c.name, c.secure ? "Yes" : "No", c.httpOnly ? "Yes" : "No", c.sameSite || "—"]),
            },
          } satisfies Section,
        ]
      : []),
    {
      id: "all",
      title: "All response headers",
      table: { columns: ["Header", "Value"], rows: Object.entries(h).map(([k, v]) => [k, v.slice(0, 500)]) },
    },
  ];
}

function title(header: string) {
  return header.replace(/(^|-)([a-z])/g, (_, dash: string, c: string) => dash + c.toUpperCase());
}

/** The protocol the server picks when offered HTTP/2 and HTTP/1.1, or null if we couldn't ask. */
function negotiateAlpn(host: string): Promise<string | null> {
  return new Promise((resolve) => {
    const socket = tls.connect({
      host,
      port: 443,
      servername: host,
      lookup: safeLookup,
      ALPNProtocols: ["h2", "http/1.1"],
      rejectUnauthorized: false,
      timeout: 8_000,
    });
    socket.once("secureConnect", () => {
      resolve(socket.alpnProtocol || "http/1.1");
      socket.end();
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(null);
    });
    socket.once("error", () => resolve(null));
  });
}

/** Weak spots in a Content-Security-Policy that the "is it set" check can't see. */
export function cspNotes(policy: string | undefined, reportOnly: string | undefined): Finding[] {
  if (!policy) {
    return reportOnly
      ? [{ id: "csp-report-only", status: "info", title: "Content-Security-Policy is in report-only mode", detail: "Browsers report what it would block but block nothing yet. Switch to Content-Security-Policy once the reports are clean." }]
      : [];
  }
  const directives = new Map<string, string[]>();
  for (const part of policy.split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name && !directives.has(name.toLowerCase())) directives.set(name.toLowerCase(), values);
  }
  const scripts = directives.get("script-src") ?? directives.get("default-src") ?? [];
  const notes: Finding[] = [];
  const hasNonceOrHash = scripts.some((v) => /^'(nonce-|sha(256|384|512)-)/i.test(v));
  if (scripts.includes("'unsafe-inline'") && !hasNonceOrHash && !scripts.includes("'strict-dynamic'")) {
    notes.push({
      id: "csp-inline",
      status: "info",
      title: "Content-Security-Policy allows inline scripts",
      detail: "script-src has 'unsafe-inline', so an injected <script> would still run. That removes most of the protection CSP gives against cross-site scripting.",
      fix: "Move inline scripts into files, or allow each one by hash or nonce, then remove 'unsafe-inline' from script-src.",
    });
  }
  if (scripts.includes("'unsafe-eval'")) {
    notes.push({
      id: "csp-eval",
      status: "info",
      title: "Content-Security-Policy allows eval()",
      detail: "script-src has 'unsafe-eval'. Some older libraries need it; most sites don't.",
      fix: "Remove 'unsafe-eval' and test the site.",
    });
  }
  if (scripts.some((v) => v === "*" || v === "https:" || v === "http:")) {
    notes.push({
      id: "csp-wildcard",
      status: "info",
      title: "Content-Security-Policy lets scripts load from any site",
      fix: "List the script hosts you use instead of * or https:.",
    });
  }
  if (!directives.has("object-src") && !(directives.get("default-src") ?? []).includes("'none'")) {
    notes.push({ id: "csp-object", status: "info", title: "Content-Security-Policy doesn't set object-src", fix: "Add object-src 'none' (plugins are an old attack route and no current site needs them)." });
  }
  return notes;
}

export interface CookieRow {
  name: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: string;
}

export function cookieRows(header: string | undefined): CookieRow[] {
  if (!header) return [];
  return header
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [pair, ...attrs] = line.split(";").map((p) => p.trim());
      const lower = attrs.map((a) => a.toLowerCase());
      return {
        name: pair.split("=")[0] ?? "",
        secure: lower.includes("secure"),
        httpOnly: lower.includes("httponly"),
        sameSite: attrs.find((a) => /^samesite=/i.test(a))?.split("=")[1] ?? "",
      };
    });
}

function cookieFindings(cookies: CookieRow[], https: boolean): Finding[] {
  const out: Finding[] = [];
  const insecure = cookies.filter((c) => !c.secure);
  if (https && insecure.length) {
    out.push({
      id: "cookie-secure",
      status: "warn",
      title: `${plural(insecure.length, "cookie")} without Secure`,
      detail: "Without Secure, a browser may send the cookie over plain http, where others on the network can read it.",
      fix: "Add Secure to every cookie on an https site.",
      items: insecure.map((c) => c.name),
    });
  }
  const readable = cookies.filter((c) => !c.httpOnly);
  if (readable.length) {
    out.push({
      id: "cookie-httponly",
      status: "info",
      title: `${plural(readable.length, "cookie")} readable by JavaScript (no HttpOnly)`,
      detail: "Fine for preferences and analytics. Login and session cookies should be HttpOnly so an injected script can't steal them.",
      items: readable.map((c) => c.name),
    });
  }
  const noSameSite = cookies.filter((c) => !c.sameSite);
  if (noSameSite.length) {
    out.push({
      id: "cookie-samesite",
      status: "info",
      title: `${plural(noSameSite.length, "cookie")} without SameSite`,
      detail: "Browsers treat these as SameSite=Lax. Setting it yourself makes the behaviour clear.",
      items: noSameSite.map((c) => c.name),
    });
  }
  if (!out.length) out.push({ id: "cookies", status: "pass", title: `${plural(cookies.length, "cookie")}, all Secure, HttpOnly and SameSite` });
  return out;
}

/* -------------------------------------------------------------------- SSL */

export async function sslSections(target: string): Promise<Section[]> {
  const url = normaliseTarget(target);
  const host = url.hostname;
  const info = await new Promise<{
    cert: tls.DetailedPeerCertificate;
    authorized: boolean;
    error: string | null;
    protocol: string | null;
    cipher: string;
  }>((resolve, reject) => {
    const socket = tls.connect({
      host,
      port: 443,
      servername: host,
      lookup: safeLookup,
      rejectUnauthorized: false,
      timeout: 10_000,
    });
    socket.once("secureConnect", () => {
      resolve({
        cert: socket.getPeerCertificate(true),
        authorized: socket.authorized,
        error: socket.authorizationError ? String(socket.authorizationError) : null,
        protocol: socket.getProtocol(),
        cipher: socket.getCipher()?.name ?? "",
      });
      socket.end();
    });
    socket.once("timeout", () => {
      socket.destroy();
      reject(new FetchRefused(`No secure connection to ${host} within 10 seconds.`));
    });
    socket.once("error", (error: Error & { code?: string }) => {
      reject(
        error instanceof FetchRefused
          ? error
          : new FetchRefused(
              error.code === "ENOTFOUND" ? `${host} doesn't exist.` : `No secure (HTTPS) connection to ${host}: ${error.message}`,
            ),
      );
    });
  });
  const { cert } = info;
  if (!cert || !cert.valid_to) throw new FetchRefused(`${host} didn't present a certificate.`);
  const validTo = new Date(cert.valid_to);
  const validFrom = new Date(cert.valid_from);
  const daysLeft = Math.floor((validTo.getTime() - Date.now()) / 86_400_000);
  const names = (cert.subjectaltname ?? "")
    .split(",")
    .map((s) => s.trim().replace(/^DNS:/, ""))
    .filter(Boolean);
  const matches = names.some((n) => n === host || (n.startsWith("*.") && host.endsWith(n.slice(1)) && host.split(".").length === n.split(".").length));
  const findings: Finding[] = [];
  findings.push(
    info.authorized
      ? { id: "trusted", status: "pass", title: "Certificate is trusted by browsers" }
      : {
          id: "trusted",
          status: "fail",
          title: "Browsers will show a security warning",
          detail: info.error ?? "The certificate is not trusted.",
          fix: info.error?.includes("UNABLE_TO_VERIFY_LEAF_SIGNATURE") || info.error?.includes("issuer")
            ? "Install the full certificate chain (your certificate plus the intermediate certificates) on the server."
            : "Install a valid certificate for this domain; Let's Encrypt is free and most hosts install it in one click.",
        },
  );
  findings.push(
    matches
      ? { id: "name", status: "pass", title: `Certificate covers ${host}` }
      : { id: "name", status: "fail", title: `Certificate does not cover ${host}`, detail: `It covers: ${names.slice(0, 10).join(", ")}`, fix: `Issue a certificate that includes ${host}.` },
  );
  findings.push(
    daysLeft < 0
      ? { id: "expiry", status: "fail", title: `Expired ${-daysLeft} days ago`, fix: "Renew the certificate now." }
      : daysLeft < 14
        ? { id: "expiry", status: "warn", title: `Expires in ${plural(daysLeft, "day")}`, fix: "Renew it, and turn on automatic renewal." }
        : { id: "expiry", status: "pass", title: `Valid for another ${plural(daysLeft, "day")}`, detail: `Until ${validTo.toUTCString()}` },
  );
  findings.push(
    info.protocol === "TLSv1.3" || info.protocol === "TLSv1.2"
      ? { id: "protocol", status: "pass", title: `Modern protocol: ${info.protocol}` }
      : { id: "protocol", status: "fail", title: `Old protocol: ${info.protocol}`, fix: "Enable TLS 1.2 and 1.3 and turn off older versions." },
  );
  const chain: (string | number)[][] = [];
  let node: tls.DetailedPeerCertificate | undefined = cert;
  const seen = new Set<string>();
  while (node && node.fingerprint256 && !seen.has(node.fingerprint256) && chain.length < 5) {
    seen.add(node.fingerprint256);
    chain.push([fmtName(node.subject), fmtName(node.issuer), new Date(node.valid_to).toISOString().slice(0, 10)]);
    node = node.issuerCertificate;
  }
  return [
    { id: "checks", title: "SSL certificate checks", findings },
    {
      id: "facts",
      title: "Certificate",
      facts: [
        ["Issued to", fmtName(cert.subject)],
        ["Issued by", fmtName(cert.issuer)],
        ["Valid from", validFrom.toUTCString()],
        ["Valid until", validTo.toUTCString()],
        ["Names covered", names.slice(0, 30).join(", ") || "—"],
        ["Protocol", info.protocol ?? "—"],
        ["Cipher", info.cipher || "—"],
        ["Serial number", cert.serialNumber ?? "—"],
      ],
    },
    { id: "chain", title: "Certificate chain", table: { columns: ["Certificate", "Issued by", "Expires"], rows: chain } },
  ];
}

function fmtName(n: tls.Certificate | undefined): string {
  if (!n) return "—";
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return [pick(n.CN), pick(n.O)].filter(Boolean).join(" · ") || "—";
}

/* -------------------------------------------------------------------- DNS */

export function hostFrom(input: string): string {
  const url = normaliseTarget(input);
  return url.hostname.replace(/^\[|\]$/g, "");
}

export async function dnsSections(target: string): Promise<Section[]> {
  const host = hostFrom(target);
  const apex = host.replace(/^www\./, "");
  const settle = async <T,>(p: Promise<T>): Promise<T | null> => {
    try {
      return await p;
    } catch {
      return null;
    }
  };
  const [a, aaaa, cname, mx, ns, txt, caa, soa, dmarc, wwwA] = await Promise.all([
    settle(dns.resolve4(host)),
    settle(dns.resolve6(host)),
    settle(dns.resolveCname(host)),
    settle(dns.resolveMx(apex)),
    settle(dns.resolveNs(apex)),
    settle(dns.resolveTxt(apex)),
    settle(dns.resolveCaa(apex)),
    settle(dns.resolveSoa(apex)),
    settle(dns.resolveTxt(`_dmarc.${apex}`)),
    settle(dns.resolve4(`www.${apex}`)),
  ]);
  if (!a && !aaaa && !cname && !ns && !mx) throw new FetchRefused(`No DNS records found for ${host}.`);
  const txtFlat = (txt ?? []).map((r) => r.join(""));
  const dmarcRec = (dmarc ?? []).map((r) => r.join("")).find((t) => /^v=DMARC1/i.test(t));
  const findings: Finding[] = [];
  findings.push(
    a?.length || aaaa?.length
      ? { id: "address", status: "pass", title: `${host} points to ${[...(a ?? []), ...(aaaa ?? [])].slice(0, 4).join(", ")}` }
      : { id: "address", status: "warn", title: `${host} has no A or AAAA record`, detail: cname ? `It is an alias (CNAME) of ${cname.join(", ")}.` : undefined },
  );
  findings.push(
    aaaa?.length
      ? { id: "ipv6", status: "pass", title: "Reachable over IPv6" }
      : { id: "ipv6", status: "info", title: "No IPv6 (AAAA) record", detail: "Optional; a growing share of mobile networks prefer IPv6." },
  );
  if (!host.startsWith("www.")) {
    findings.push(
      wwwA?.length
        ? { id: "www", status: "pass", title: `www.${apex} also resolves` }
        : { id: "www", status: "warn", title: `www.${apex} doesn't resolve`, detail: "People often type www. in front of a domain.", fix: `Add a record for www.${apex} and redirect it to ${apex}.` },
    );
  }
  findings.push(
    (ns?.length ?? 0) >= 2
      ? { id: "ns", status: "pass", title: `${plural(ns!.length, "name server")}`, detail: ns!.join(", ") }
      : { id: "ns", status: "warn", title: ns?.length ? "Only one name server" : "No name servers found", fix: "Use at least two name servers (your registrar or DNS host provides them)." },
  );
  const email = await emailFindings({ apex, mx, txt: txtFlat, dmarc: dmarcRec });
  findings.push(...email.findings);
  findings.push(
    caa?.length
      ? { id: "caa", status: "pass", title: "CAA set: only named authorities may issue certificates", detail: caa.map((c) => Object.entries(c).map(([k, v]) => `${k} ${v}`).join(" ")).join("; ") }
      : {
          id: "caa",
          status: "info",
          title: "No CAA record",
          detail: "Optional: CAA names the only certificate authorities allowed to issue SSL certificates for your domain.",
          fix: `Add a CAA record for ${apex}: 0 issue "letsencrypt.org" (use your own certificate authority's name).`,
        },
  );
  const rows: (string | number)[][] = [];
  for (const r of a ?? []) rows.push(["A", host, r]);
  for (const r of aaaa ?? []) rows.push(["AAAA", host, r]);
  for (const r of cname ?? []) rows.push(["CNAME", host, r]);
  for (const r of mx ?? []) rows.push(["MX", apex, `${r.priority} ${r.exchange}`]);
  for (const r of ns ?? []) rows.push(["NS", apex, r]);
  for (const r of txtFlat) rows.push(["TXT", apex, r]);
  for (const r of (dmarc ?? []).map((x) => x.join(""))) rows.push(["TXT", `_dmarc.${apex}`, r]);
  for (const d of email.dkim) rows.push(["TXT (DKIM)", `${d.selector}._domainkey.${apex}`, d.record.slice(0, 120) + (d.record.length > 120 ? "…" : "")]);
  for (const r of caa ?? []) rows.push(["CAA", apex, Object.entries(r).map(([k, v]) => `${k} ${v}`).join(" ")]);
  if (soa) rows.push(["SOA", apex, `${soa.nsname} ${soa.hostmaster} serial ${soa.serial}`]);
  return [
    { id: "checks", title: "DNS and email checks", findings },
    { id: "records", title: "Records", table: { columns: ["Type", "Name", "Value"], rows } },
  ];
}

/* ------------------------------------------------------------ domain RDAP */

interface RdapEvent {
  eventAction: string;
  eventDate: string;
}
interface RdapEntity {
  roles?: string[];
  vcardArray?: [string, [string, unknown, string, string][]];
  publicIds?: { type: string; identifier: string }[];
}
interface RdapDomain {
  ldhName?: string;
  events?: RdapEvent[];
  status?: string[];
  nameservers?: { ldhName: string }[];
  entities?: RdapEntity[];
  secureDNS?: { delegationSigned?: boolean };
}

/** example.com from www.blog.example.com; example.com.ng from shop.example.com.ng. */
export function registrableDomain(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".");
  const secondLevel = /^(com|co|org|net|gov|edu|ac|ltd|plc|sch|name|mil|mobi|info|nom|gen|biz)$/;
  if (labels.length >= 3 && labels[labels.length - 1].length === 2 && secondLevel.test(labels[labels.length - 2])) {
    return labels.slice(-3).join(".");
  }
  return labels.slice(-2).join(".");
}

export async function domainSections(target: string): Promise<Section[]> {
  const domain = registrableDomain(hostFrom(target));
  let data: RdapDomain | null = null;
  let problem = "";
  // rdap.org forwards to the registry's own server. Registries can be slow, so one retry.
  for (let attempt = 0; attempt < 2 && !data; attempt++) {
    try {
      const res = await safeFetch(`https://rdap.org/domain/${domain}`, {
        headers: { accept: "application/rdap+json, application/json" },
        timeoutMs: 12_000,
        maxBytes: 1024 * 1024,
      });
      if (res.status === 200) {
        data = JSON.parse(res.body) as RdapDomain;
        problem = "";
      } else if (res.status === 404) {
        problem = `No registration record for ${domain}: it may not be registered, or its registry doesn't publish RDAP data (some country registries, including .ng, don't).`;
        break;
      } else problem = `The registry answered ${res.status} for ${domain}.`;
    } catch {
      problem = `The registry for .${domain.split(".").pop()} didn't answer in time. Try again in a minute; your registrar's dashboard also shows the dates.`;
    }
  }
  if (!data) throw new FetchRefused(problem || `No registration record for ${domain}.`);
  const tried = domain;
  const event = (action: string) => data!.events?.find((e) => e.eventAction === action)?.eventDate;
  const registered = event("registration");
  const expires = event("expiration");
  const changed = event("last changed");
  const registrar = data.entities?.find((e) => e.roles?.includes("registrar"));
  const registrarName =
    (registrar?.vcardArray?.[1]?.find((v) => v[0] === "fn")?.[3] as string | undefined) ?? "—";
  const findings: Finding[] = [];
  const metrics: Metric[] = [];
  if (registered) {
    const ms = Date.now() - Date.parse(registered);
    const years = Math.floor(ms / (365.25 * 86_400_000));
    const months = Math.floor((ms % (365.25 * 86_400_000)) / (30.44 * 86_400_000));
    metrics.push({ label: "Domain age", value: years ? `${years} y ${months} m` : `${months} months` });
    findings.push({ id: "age", status: "info", title: `Registered ${new Date(registered).toDateString()}`, detail: "Age alone doesn't rank a site, but an older domain usually has more history and links." });
  }
  if (expires) {
    const days = Math.floor((Date.parse(expires) - Date.now()) / 86_400_000);
    metrics.push({ label: "Expires in", value: plural(days, "day"), status: days < 30 ? "fail" : days < 90 ? "warn" : "pass" });
    findings.push(
      days < 30
        ? { id: "expiry", status: "fail", title: `Expires in ${plural(days, "day")}`, fix: "Renew now and turn on auto-renew. An expired domain takes the website and email down, and someone else can register it." }
        : days < 90
          ? { id: "expiry", status: "warn", title: `Expires in ${plural(days, "day")}`, fix: "Turn on auto-renew at your registrar." }
          : { id: "expiry", status: "pass", title: `Paid up until ${new Date(expires).toDateString()}` },
    );
  }
  const locked = (data.status ?? []).some((s) => /transfer prohibited/i.test(s));
  findings.push(
    locked
      ? { id: "lock", status: "pass", title: "Transfer lock is on", detail: "Protects the domain from being moved to another registrar without you." }
      : { id: "lock", status: "warn", title: "Transfer lock is off", fix: "Turn on the registrar lock (\"domain lock\") in your registrar's dashboard." },
  );
  findings.push(
    data.secureDNS?.delegationSigned
      ? { id: "dnssec", status: "pass", title: "DNSSEC is on" }
      : { id: "dnssec", status: "info", title: "DNSSEC is off", detail: "Optional: DNSSEC protects visitors from forged DNS answers." },
  );
  return [
    { id: "summary", title: data.ldhName?.toLowerCase() ?? tried, metrics },
    { id: "checks", title: "Domain checks", findings },
    {
      id: "facts",
      title: "Registration",
      facts: [
        ["Domain", (data.ldhName ?? tried).toLowerCase()],
        ["Registrar", registrarName],
        ["Registered", registered ? new Date(registered).toUTCString() : "—"],
        ["Last changed", changed ? new Date(changed).toUTCString() : "—"],
        ["Expires", expires ? new Date(expires).toUTCString() : "—"],
        ["Status", (data.status ?? []).join(", ") || "—"],
        ["Name servers", (data.nameservers ?? []).map((n) => n.ldhName.toLowerCase()).join(", ") || "—"],
      ],
    },
  ];
}

/* ------------------------------------------------------ PageSpeed Insights */

interface PsiAudit {
  id: string;
  title: string;
  description?: string;
  score: number | null;
  displayValue?: string;
  numericValue?: number;
  scoreDisplayMode?: string;
  metricSavings?: Record<string, number>;
  details?: PsiDetails;
}
interface PsiMetric {
  percentile: number;
  category: "FAST" | "AVERAGE" | "SLOW";
}
interface PsiResponse {
  lighthouseResult?: {
    finalDisplayedUrl?: string;
    categories: Record<string, { title: string; score: number | null; auditRefs?: { id: string }[] }>;
    audits: Record<string, PsiAudit>;
  };
  loadingExperience?: { metrics?: Record<string, PsiMetric>; overall_category?: string };
  error?: { message: string };
}

/** Lighthouse errors worth one more try: they come from Google's test browser, not the site. */
const PSI_TRANSIENT = /UNKNOWN_ERROR|Execution context was destroyed|PROTOCOL_TIMEOUT|Target closed|NO_NAVSTART|internal error|backend error|deadline/i;

async function callPsi(api: URL, timeoutMs: number): Promise<{ status: number; data: PsiResponse | null }> {
  try {
    const res = await fetch(api, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    const text = await res.text();
    try {
      return { status: res.status, data: JSON.parse(text) as PsiResponse };
    } catch {
      return { status: res.status, data: null };
    }
  } catch {
    return { status: 0, data: null };
  }
}

export async function speedSections(target: string, strategy: "mobile" | "desktop" = "mobile"): Promise<Section[]> {
  const started = Date.now();
  let url = normaliseTarget(target).toString();
  // Lighthouse sometimes fails part way through a redirect (example.com to www),
  // so follow redirects ourselves and test the final address.
  let redirectedFrom = "";
  try {
    const first = await safeFetch(url, { maxBytes: 64 * 1024, timeoutMs: 10_000 });
    if (first.finalUrl !== url && first.status < 400) {
      redirectedFrom = url;
      url = first.finalUrl;
    }
  } catch (error) {
    if (error instanceof FetchRefused && /doesn't exist|private|ports|username/.test(error.message)) throw error;
  }
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", url);
  api.searchParams.set("strategy", strategy);
  for (const c of ["performance", "accessibility", "best-practices", "seo"]) api.searchParams.append("category", c);
  if (process.env.PAGESPEED_API_KEY) api.searchParams.set("key", process.env.PAGESPEED_API_KEY);
  let { status, data } = await callPsi(api, 75_000);
  const message = () => data?.error?.message ?? (status ? `PageSpeed Insights answered ${status}` : "no answer");
  // One more try when Google's browser tripped over itself and there's time left.
  if ((!data?.lighthouseResult && (status === 0 || status >= 500 || PSI_TRANSIENT.test(message()))) && Date.now() - started < 45_000) {
    ({ status, data } = await callPsi(api, 110_000 - (Date.now() - started)));
  }
  if (!data?.lighthouseResult) {
    const m = message();
    if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|DNS_FAILURE/i.test(m)) {
      throw new FetchRefused("Google's test browser couldn't load the page: it may block automated visitors, show nothing without a click, or be very slow.");
    }
    if (status === 429) throw new FetchRefused("Too many speed tests right now. Try again in a minute.");
    if (status === 0 || !data) throw new FetchRefused("Google's speed test didn't answer in time. Slow pages sometimes take longer than it allows; try again in a minute.");
    if (PSI_TRANSIENT.test(m)) throw new FetchRefused("Google's test browser hit an error on this page twice. Try again in a minute.");
    throw new FetchRefused(`The speed test failed: ${m.slice(0, 200)}`);
  }
  const lh = data.lighthouseResult;
  const cat = (id: string) => Math.round((lh.categories[id]?.score ?? 0) * 100);
  const scoreStatus = (n: number): Status => (n >= 90 ? "pass" : n >= 50 ? "warn" : "fail");
  const audit = (id: string) => lh.audits[id];
  const lab: Metric[] = [
    ["first-contentful-paint", "First content"],
    ["largest-contentful-paint", "Largest content (LCP)"],
    ["total-blocking-time", "Blocking time"],
    ["cumulative-layout-shift", "Layout shift (CLS)"],
    ["speed-index", "Speed index"],
  ].map(([id, label]) => {
    const a = audit(id);
    return { label, value: a?.displayValue ?? "—", status: a?.score == null ? undefined : scoreStatus(a.score * 100) };
  });
  const field = data.loadingExperience?.metrics;
  const fieldMetric = (key: string, label: string, fmt: (n: number) => string): Metric | null => {
    const m = field?.[key];
    if (!m) return null;
    const status: Status = m.category === "FAST" ? "pass" : m.category === "AVERAGE" ? "warn" : "fail";
    return { label, value: fmt(m.percentile), status, hint: m.category === "FAST" ? "Good" : m.category === "AVERAGE" ? "Needs improvement" : "Poor" };
  };
  const real = [
    fieldMetric("LARGEST_CONTENTFUL_PAINT_MS", "LCP", (n) => `${(n / 1000).toFixed(1)} s`),
    fieldMetric("INTERACTION_TO_NEXT_PAINT", "INP", (n) => `${n} ms`),
    fieldMetric("CUMULATIVE_LAYOUT_SHIFT_SCORE", "CLS", (n) => (n / 100).toFixed(2)),
    fieldMetric("FIRST_CONTENTFUL_PAINT_MS", "FCP", (n) => `${(n / 1000).toFixed(1)} s`),
    fieldMetric("EXPERIMENTAL_TIME_TO_FIRST_BYTE", "TTFB", (n) => `${(n / 1000).toFixed(2)} s`),
  ].filter((m): m is Metric => m !== null);
  const METRIC_IDS = new Set([
    "first-contentful-paint",
    "largest-contentful-paint",
    "speed-index",
    "total-blocking-time",
    "cumulative-layout-shift",
    "interactive",
    "max-potential-fid",
  ]);
  const savings = (a: PsiAudit) =>
    Math.max(0, a.details?.overallSavingsMs ?? 0, ...Object.values(a.metricSavings ?? {}).map((v) => (typeof v === "number" ? v : 0)));
  const failing = Object.entries(lh.audits)
    .map(([id, a]) => ({ ...a, id }))
    .filter(
      (a) =>
        !METRIC_IDS.has(a.id) &&
        a.score !== null &&
        a.score < 0.9 &&
        !["notApplicable", "informative", "manual"].includes(a.scoreDisplayMode ?? ""),
    );
  const opportunities = failing
    .filter((a) => savings(a) > 0)
    .sort((a, b) => savings(b) - savings(a))
    .slice(0, 8);
  const diagnostics = failing.filter((a) => !opportunities.includes(a) && (a.score ?? 1) < 0.5);
  const categoryOf = (id: string) =>
    Object.entries(lh.categories).find(([, c]) => c.auditRefs?.some((r) => r.id === id))?.[0] ?? "performance";
  const finding = (a: PsiAudit, status: Status, extra = ""): Finding => ({
    id: a.id,
    status,
    title: `${a.title}${a.displayValue ? ` (${a.displayValue})` : extra}`,
    detail: stripMarkdown(a.description ?? ""),
    fix: auditFix(a.id),
    items: auditItems(a.details),
  });
  const screenshot = audit("final-screenshot")?.details?.data;
  const sections: Section[] = [
    {
      id: "scores",
      title: `Lighthouse scores (${strategy})`,
      intro: redirectedFrom ? `Tested ${url}, where ${redirectedFrom} redirects.` : undefined,
      metrics: [
        { label: "Performance", value: String(cat("performance")), status: scoreStatus(cat("performance")) },
        { label: "Accessibility", value: String(cat("accessibility")), status: scoreStatus(cat("accessibility")) },
        { label: "Best practices", value: String(cat("best-practices")), status: scoreStatus(cat("best-practices")) },
        { label: "SEO", value: String(cat("seo")), status: scoreStatus(cat("seo")) },
      ],
    },
    real.length
      ? {
          id: "field",
          title: `Core Web Vitals from real visitors (${data.loadingExperience?.overall_category === "FAST" ? "passing" : "not passing"})`,
          intro: "Chrome users' experience over the last 28 days. This is what Google uses for ranking.",
          metrics: real,
        }
      : {
          id: "field",
          title: "Core Web Vitals from real visitors",
          intro: "Not enough Chrome visitors yet for Google to report real-world data. The lab test below is the best guide until then.",
        },
    { id: "lab", title: "Lab test", metrics: lab },
  ];
  if (opportunities.length) {
    sections.push({
      id: "opportunities",
      title: "Biggest speed wins",
      findings: opportunities.map((o) =>
        finding(o, (o.score ?? 0) < 0.5 ? "fail" : "warn", savings(o) >= 100 ? ` (could save about ${(savings(o) / 1000).toFixed(1)} s)` : ""),
      ),
    });
  }
  // Problems without a time saving, grouped by the Lighthouse category they come from.
  const GROUPS: [string, string, string][] = [
    ["performance", "diagnostics", "Other speed problems"],
    ["accessibility", "accessibility", "Accessibility problems (Lighthouse)"],
    ["best-practices", "best-practices", "Best-practice problems (Lighthouse)"],
    ["seo", "lighthouse-seo", "SEO problems (Lighthouse)"],
  ];
  for (const [cat, id, title] of GROUPS) {
    const found = diagnostics.filter((d) => categoryOf(d.id) === cat).slice(0, 10);
    if (found.length) sections.push({ id, title, findings: found.map((d) => finding(d, "warn")) });
  }
  if (screenshot) sections.push({ id: "screenshot", title: "How the page finished loading", image: { src: screenshot, alt: `Screenshot of ${url} on ${strategy}` } });
  return sections;
}

function stripMarkdown(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`/g, "");
}
