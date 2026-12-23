import "server-only";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { LookupFunction } from "node:net";

/**
 * Every request this site makes to a URL a visitor typed goes through here.
 *
 * A public "fetch any URL" tool is an open door into whatever network the
 * server sits on unless it refuses private addresses. The check has to happen
 * on the address the socket actually connects to, not on a lookup done
 * beforehand (a hostname can resolve to a public address once and a private
 * one a moment later), so the guard is a custom `lookup` passed to the socket,
 * and redirects are followed by hand so every hop is checked again.
 */

export { USER_AGENT_PUBLIC as USER_AGENT } from "@/lib/bot-info";
import { USER_AGENT_PUBLIC as USER_AGENT } from "@/lib/bot-info";

const blocked = new net.BlockList();
for (const [range, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(range, bits, "ipv4");
}
for (const [range, bits] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(range, bits, "ipv6");
}

/** True when an address must never be contacted. */
export function isBlockedAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blocked.check(mapped[1], "ipv4");
    if (/^::ffff:/i.test(address)) return true;
    return blocked.check(address, "ipv6");
  }
  return true;
}

export class FetchRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FetchRefused";
  }
}

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet"];

/**
 * Turns what a visitor typed into an absolute http(s) URL, or throws a
 * FetchRefused with a message fit to show them.
 */
export function normaliseTarget(input: string): URL {
  let text = input.trim();
  if (!text) throw new FetchRefused("Enter a website address.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new FetchRefused("That doesn't look like a website address.");
  }
  checkUrl(url);
  url.hash = "";
  return url;
}

function checkUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchRefused("Only http and https addresses can be checked.");
  }
  if (url.username || url.password) {
    throw new FetchRefused("Addresses with a username or password can't be checked.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new FetchRefused("Only the standard web ports (80 and 443) can be checked.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (net.isIP(host)) {
    if (isBlockedAddress(host)) throw new FetchRefused("That address is private and can't be checked.");
    return;
  }
  if (!host.includes(".") || host === "localhost" || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new FetchRefused("That address is private and can't be checked.");
  }
}

/** A `lookup` for sockets that refuses any hostname resolving to a blocked address. */
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true, family: options.family ?? 0 }, (error, addresses) => {
    if (error) return callback(error, "", 4);
    const list = addresses as dns.LookupAddress[];
    if (!list.length) return callback(new Error(`No address for ${hostname}`), "", 4);
    if (list.some((a) => isBlockedAddress(a.address))) {
      return callback(new FetchRefused("That address is private and can't be checked."), "", 4);
    }
    if (options.all) {
      (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    } else {
      callback(null, list[0].address, list[0].family);
    }
  });
};

export interface Hop {
  url: string;
  status: number;
  location?: string;
}

export interface FetchResult {
  /** The address asked for. */
  url: string;
  /** Where the redirects ended. */
  finalUrl: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  /** Decoded body as text (empty for HEAD or when not wanted). */
  body: string;
  /** Bytes received over the wire, before decompression. */
  transferBytes: number;
  /** Bytes after decompression. */
  bytes: number;
  truncated: boolean;
  /** Time to the first byte of the final response, in milliseconds (connecting included). */
  ttfbMs: number;
  /** Of that, the time spent connecting (DNS, TCP and TLS): it grows with distance, not with a slow server. */
  connectMs: number;
  /** Of that, the time the server took to answer once connected. */
  waitMs: number;
  /** Total time including redirects, in milliseconds. */
  totalMs: number;
  redirects: Hop[];
  httpVersion: string;
}

export interface FetchOptions {
  method?: "GET" | "HEAD";
  /** Follow redirects (default true, up to `maxRedirects`). */
  follow?: boolean;
  maxRedirects?: number;
  timeoutMs?: number;
  /** Stop reading after this many decompressed bytes (default 5 MB). */
  maxBytes?: number;
  /** Read the body (default true for GET). */
  readBody?: boolean;
  headers?: Record<string, string>;
}

const DEFAULTS = { maxRedirects: 10, timeoutMs: 10_000, maxBytes: 5 * 1024 * 1024 };

export async function safeFetch(target: string | URL, options: FetchOptions = {}): Promise<FetchResult> {
  const start = Date.now();
  const method = options.method ?? "GET";
  const follow = options.follow ?? true;
  const maxRedirects = options.maxRedirects ?? DEFAULTS.maxRedirects;
  const timeoutMs = options.timeoutMs ?? DEFAULTS.timeoutMs;
  const deadline = start + timeoutMs;
  const redirects: Hop[] = [];
  let url = typeof target === "string" ? normaliseTarget(target) : target;
  checkUrl(url);
  const requested = url.toString();

  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new FetchRefused(`No answer from ${url.host} within ${timeoutMs / 1000} seconds.`);
    const hopStart = Date.now();
    const response = await request(url, method, options, remaining);
    const location = response.headers["location"];
    if (follow && response.status >= 300 && response.status < 400 && location) {
      redirects.push({ url: url.toString(), status: response.status, location });
      if (redirects.length > maxRedirects) throw new FetchRefused(`More than ${maxRedirects} redirects.`);
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new FetchRefused(`The redirect to "${location}" is not a valid address.`);
      }
      checkUrl(next);
      url = next;
      continue;
    }
    return {
      url: requested,
      finalUrl: url.toString(),
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
      body: response.body,
      transferBytes: response.transferBytes,
      bytes: response.bytes,
      truncated: response.truncated,
      ttfbMs: response.ttfbAt - hopStart,
      connectMs: Math.max(0, response.connectedAt - hopStart),
      waitMs: response.ttfbAt - Math.max(hopStart, response.connectedAt),
      totalMs: Date.now() - start,
      redirects,
      httpVersion: response.httpVersion,
    };
  }
}

interface RawResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  transferBytes: number;
  bytes: number;
  truncated: boolean;
  ttfbAt: number;
  /** When the connection (and TLS) was ready; the request start for a reused connection. */
  connectedAt: number;
  httpVersion: string;
}

function request(url: URL, method: "GET" | "HEAD", options: FetchOptions, timeoutMs: number): Promise<RawResponse> {
  const maxBytes = options.maxBytes ?? DEFAULTS.maxBytes;
  const readBody = options.readBody ?? method === "GET";
  const client = url.protocol === "https:" ? https : http;
  const startedAt = Date.now();
  let connectedAt = startedAt;
  // The socket timeout below only fires when nothing arrives for a while; a server
  // that trickles a huge page would otherwise keep us reading for minutes.
  let onDeadline: () => void = () =>
    req.destroy(new FetchRefused(`No answer from ${url.host} within ${Math.round(timeoutMs / 1000)} seconds.`));
  const hardStop = setTimeout(() => onDeadline(), timeoutMs);
  let req: http.ClientRequest;
  return new Promise<RawResponse>((resolve, reject) => {
    req = client.request(
      url,
      {
        method,
        lookup: safeLookup,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "en;q=0.9,*;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          ...options.headers,
        },
        // Certificates are checked by the SSL tool; here a bad certificate
        // must not stop the rest of the report.
        rejectUnauthorized: false,
      },
      (res) => {
        const ttfbAt = Date.now();
        const headers: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers)) {
          if (value === undefined) continue;
          // Cookies keep one per line: their Expires dates contain commas.
          headers[key.toLowerCase()] = Array.isArray(value) ? value.join(key.toLowerCase() === "set-cookie" ? "\n" : ", ") : value;
        }
        const status = res.statusCode ?? 0;
        const done = (body: string, transferBytes: number, bytes: number, truncated: boolean) =>
          resolve({
            status,
            statusText: res.statusMessage ?? "",
            headers,
            body,
            transferBytes,
            bytes,
            truncated,
            ttfbAt,
            connectedAt,
            httpVersion: res.httpVersion,
          });
        if (!readBody || method === "HEAD" || (status >= 300 && status < 400)) {
          res.resume();
          done("", Number(headers["content-length"] ?? 0) || 0, 0, false);
          return;
        }
        let transferBytes = 0;
        res.on("data", (chunk: Buffer) => {
          transferBytes += chunk.length;
        });
        const encoding = (headers["content-encoding"] ?? "").toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
        else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
        else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
        const chunks: Buffer[] = [];
        let bytes = 0;
        let truncated = false;
        stream.on("data", (chunk: Buffer) => {
          if (truncated) return;
          bytes += chunk.length;
          if (bytes > maxBytes) {
            truncated = true;
            chunks.push(chunk.subarray(0, chunk.length - (bytes - maxBytes)));
            bytes = maxBytes;
            req.destroy();
            finish();
            return;
          }
          chunks.push(chunk);
        });
        let finished = false;
        // Out of time: keep what arrived, marked as cut short.
        onDeadline = () => {
          if (finished) return;
          truncated = true;
          req.destroy();
          finish();
        };
        const finish = () => {
          if (finished) return;
          finished = true;
          const buffer = Buffer.concat(chunks);
          done(decode(buffer, headers["content-type"]), transferBytes, bytes, truncated);
        };
        stream.on("end", finish);
        stream.on("error", (error) => {
          if (truncated) return;
          if (chunks.length) {
            truncated = true;
            finish();
          } else reject(error);
        });
      },
    );
    req.on("socket", (socket) => {
      const ready = () => {
        connectedAt = Date.now();
      };
      socket.once(url.protocol === "https:" ? "secureConnect" : "connect", ready);
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new FetchRefused(`No answer from ${url.host} within ${Math.round(timeoutMs / 1000)} seconds.`));
    });
    req.on("error", (error) => reject(friendlyError(error, url)));
    req.end();
  }).finally(() => clearTimeout(hardStop));
}

function decode(buffer: Buffer, contentType: string | undefined): string {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType ?? "")?.[1];
  if (!charset) {
    const head = buffer.subarray(0, 2048).toString("latin1");
    charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

function friendlyError(error: Error & { code?: string }, url: URL): Error {
  if (error instanceof FetchRefused) return error;
  switch (error.code) {
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return new FetchRefused(`${url.hostname} doesn't exist (no DNS record found).`);
    case "ECONNREFUSED":
      return new FetchRefused(`${url.host} refused the connection.`);
    case "ECONNRESET":
      return new FetchRefused(`${url.host} closed the connection.`);
    case "ETIMEDOUT":
      return new FetchRefused(`No answer from ${url.host}.`);
    case "CERT_HAS_EXPIRED":
      return new FetchRefused(`${url.host}'s SSL certificate has expired.`);
    case "EPROTO":
    case "ERR_SSL_WRONG_VERSION_NUMBER":
      return new FetchRefused(`${url.host} didn't complete a secure (HTTPS) connection.`);
    default:
      return new FetchRefused(`Couldn't reach ${url.host}: ${error.message}`);
  }
}
