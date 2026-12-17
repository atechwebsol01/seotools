import "server-only";

/**
 * A per-visitor allowance kept in memory. Simple on purpose: one server
 * process, a few thousand visitors a day. Behind several processes each keeps
 * its own count, which only makes the limit looser.
 */
const windows = new Map<string, number[]>();

export function allow(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const hits = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    windows.set(key, hits);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  }
  hits.push(now);
  windows.set(key, hits);
  if (windows.size > 20_000) {
    for (const [k, v] of windows) if (!v.some((t) => now - t < windowMs)) windows.delete(k);
  }
  return { ok: true, retryAfter: 0 };
}

/** The visitor's address as the proxy in front of us saw it. */
export function clientKey(headers: Headers): string {
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    return parts[parts.length - 1] ?? "unknown";
  }
  return "unknown";
}
