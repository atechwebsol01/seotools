import "server-only";
import dns from "node:dns/promises";
import tls from "node:tls";
import type { Finding, Metric, Section, Status } from "@/lib/report";
import { FetchRefused, normaliseTarget, safeFetch, safeLookup } from "../safe-fetch";
import { kb, plural } from "../page";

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
  findings.push(
    res.status < 400
      ? { id: "status", status: "pass", title: `Server answered ${res.status} ${res.statusText}` }
      : { id: "status", status: "fail", title: `Server answered ${res.status} ${res.statusText}` },
  );
  findings.push(
    res.ttfbMs < 600
      ? { id: "ttfb", status: "pass", title: `First byte in ${res.ttfbMs} ms` }
      : {
          id: "ttfb",
          status: res.ttfbMs > 1500 ? "fail" : "warn",
          title: `Slow first byte: ${res.ttfbMs} ms`,
          detail: "Measured from our server. Under 600 ms is good; a slow server delays everything else.",
          fix: "Add page caching (a CDN or your host's cache), check slow database queries, or move to faster hosting.",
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
  return [
    {
      id: "summary",
      title: "Response",
      metrics: [
        { label: "Status", value: String(res.status), status: res.status < 400 ? "pass" : "fail" },
        { label: "First byte", value: `${res.ttfbMs} ms`, status: res.ttfbMs < 600 ? "pass" : "warn" },
        { label: "Total time", value: `${res.totalMs} ms` },
        { label: "HTTP version", value: res.httpVersion },
        { label: "Size", value: `${kb(res.transferBytes)} sent` },
        { label: "Security grade", value: grade, status: passed >= 5 ? "pass" : passed >= 3 ? "warn" : "fail" },
      ],
    },
    { id: "server", title: "Speed and server", findings },
    { id: "security", title: `Security headers (${passed} of ${SECURITY_HEADERS.length})`, findings: security },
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
  const spf = txtFlat.filter((t) => /^v=spf1/i.test(t));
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
  if (mx?.length) {
    findings.push({ id: "mx", status: "pass", title: `Receives email (${plural(mx.length, "mail server")})`, detail: mx.sort((x, y) => x.priority - y.priority).map((m) => m.exchange).join(", ") });
  } else {
    findings.push({ id: "mx", status: "info", title: "No mail servers (MX)", detail: `${apex} can't receive email.` });
  }
  findings.push(
    spf.length === 1
      ? { id: "spf", status: "pass", title: "SPF is set", detail: spf[0] }
      : spf.length > 1
        ? { id: "spf", status: "fail", title: `${spf.length} SPF records`, detail: "Receivers treat more than one SPF record as an error, so your email may go to spam.", fix: "Merge them into one v=spf1 record.", items: spf }
        : { id: "spf", status: mx?.length ? "warn" : "info", title: "No SPF record", detail: "SPF lists the servers allowed to send email for your domain. Without it, your messages are more likely to land in spam, and others can fake your address more easily.", fix: 'Add a TXT record like "v=spf1 include:_spf.google.com ~all" (your email provider tells you the exact value).' },
  );
  findings.push(
    dmarcRec
      ? { id: "dmarc", status: /p=(quarantine|reject)/i.test(dmarcRec) ? "pass" : "warn", title: /p=none/i.test(dmarcRec) ? "DMARC is set but only monitors (p=none)" : "DMARC is set", detail: dmarcRec, fix: /p=none/i.test(dmarcRec) ? "Once reports look clean, move to p=quarantine, then p=reject." : undefined }
      : { id: "dmarc", status: mx?.length ? "warn" : "info", title: "No DMARC record", detail: "Gmail and Yahoo now require DMARC from bulk senders. It stops others sending email in your name.", fix: `Add a TXT record at _dmarc.${apex}: "v=DMARC1; p=none; rua=mailto:dmarc@${apex}" and tighten it later.` },
  );
  findings.push(
    caa?.length
      ? { id: "caa", status: "pass", title: "CAA set: only named authorities may issue certificates", detail: caa.map((c) => Object.entries(c).map(([k, v]) => `${k} ${v}`).join(" ")).join("; ") }
      : { id: "caa", status: "info", title: "No CAA record", detail: "Optional: CAA names the only certificate authorities allowed to issue SSL certificates for your domain." },
  );
  const rows: (string | number)[][] = [];
  for (const r of a ?? []) rows.push(["A", host, r]);
  for (const r of aaaa ?? []) rows.push(["AAAA", host, r]);
  for (const r of cname ?? []) rows.push(["CNAME", host, r]);
  for (const r of mx ?? []) rows.push(["MX", apex, `${r.priority} ${r.exchange}`]);
  for (const r of ns ?? []) rows.push(["NS", apex, r]);
  for (const r of txtFlat) rows.push(["TXT", apex, r]);
  for (const r of (dmarc ?? []).map((x) => x.join(""))) rows.push(["TXT", `_dmarc.${apex}`, r]);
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
  try {
    const res = await safeFetch(`https://rdap.org/domain/${domain}`, {
      headers: { accept: "application/rdap+json, application/json" },
      timeoutMs: 12_000,
      maxBytes: 1024 * 1024,
    });
    if (res.status === 200) data = JSON.parse(res.body) as RdapDomain;
    else if (res.status === 404) problem = `No registration record for ${domain}: it may not be registered, or its registry doesn't publish RDAP data.`;
    else problem = `The registry answered ${res.status} for ${domain}.`;
  } catch {
    problem = `The registry for .${domain.split(".").pop()} didn't answer in time. Some country registries (including .ng) run slow or unreliable RDAP servers; your registrar's dashboard shows the dates.`;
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
  details?: { type?: string; overallSavingsMs?: number; data?: string };
}
interface PsiMetric {
  percentile: number;
  category: "FAST" | "AVERAGE" | "SLOW";
}
interface PsiResponse {
  lighthouseResult?: {
    finalDisplayedUrl?: string;
    categories: Record<string, { title: string; score: number | null }>;
    audits: Record<string, PsiAudit>;
  };
  loadingExperience?: { metrics?: Record<string, PsiMetric>; overall_category?: string };
  error?: { message: string };
}

export async function speedSections(target: string, strategy: "mobile" | "desktop" = "mobile"): Promise<Section[]> {
  const url = normaliseTarget(target).toString();
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", url);
  api.searchParams.set("strategy", strategy);
  for (const c of ["performance", "accessibility", "best-practices", "seo"]) api.searchParams.append("category", c);
  if (process.env.PAGESPEED_API_KEY) api.searchParams.set("key", process.env.PAGESPEED_API_KEY);
  const res = await fetch(api, { signal: AbortSignal.timeout(90_000), cache: "no-store" });
  const data = (await res.json()) as PsiResponse;
  if (!res.ok || !data.lighthouseResult) {
    const message = data.error?.message ?? `PageSpeed Insights answered ${res.status}`;
    if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP/i.test(message)) {
      throw new FetchRefused("Google's test browser couldn't load the page (it may block automated visitors or be very slow).");
    }
    if (res.status === 429) throw new FetchRefused("Too many speed tests right now. Try again in a minute.");
    throw new FetchRefused(`The speed test failed: ${message.slice(0, 200)}`);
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
  const diagnostics = failing
    .filter((a) => !opportunities.includes(a) && (a.score ?? 1) < 0.5)
    .slice(0, 10);
  const screenshot = audit("final-screenshot")?.details?.data;
  const sections: Section[] = [
    {
      id: "scores",
      title: `Lighthouse scores (${strategy})`,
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
      findings: opportunities.map((o) => ({
        id: o.id,
        status: (o.score ?? 0) < 0.5 ? "fail" : "warn",
        title: `${o.title}${o.displayValue ? ` (${o.displayValue})` : savings(o) >= 100 ? ` (could save about ${(savings(o) / 1000).toFixed(1)} s)` : ""}`,
        detail: stripMarkdown(o.description ?? ""),
      })),
    });
  }
  if (diagnostics.length) {
    sections.push({
      id: "diagnostics",
      title: "Other problems found",
      findings: diagnostics.map((d) => ({ id: d.id, status: "warn", title: `${d.title}${d.displayValue ? ` (${d.displayValue})` : ""}`, detail: stripMarkdown(d.description ?? "") })),
    });
  }
  if (screenshot) sections.push({ id: "screenshot", title: "How the page finished loading", image: { src: screenshot, alt: `Screenshot of ${url} on ${strategy}` } });
  return sections;
}

function stripMarkdown(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`/g, "");
}
