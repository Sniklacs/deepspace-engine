// THE TRAFFIC COUNTER'S SERVER SIDE — one row per landing-page hit.
//
// Owner 2026-10-26: "any hit that comes through I got to have it — I
// needed to put that traffic counter on there anyway so I can see what
// kind of traffic we're getting." The landing page fires a beacon here on
// load (see hit-beacon.ts); this route records when it happened, which
// path, and the referrer's HOST — nothing else. No IP, no user agent, no
// fingerprint. The readout lives on /owner (owner-route.ts).
//
// WHO CALLS IT. `serve.ts`, the Vite dev-server middleware in
// `vite.config.ts`, and `vercel-entry.ts` — all three hosts answer on the
// same path constant, wired exactly like the beta signup, because this
// route must answer with status codes, not a page.
//
// STATUS CODES:
//   204 (no body)          — the hit is on the books.
//   400 { ok: false, error } — bad_json / invalid_hit. The beacon ignores
//                              responses entirely; the codes exist so the
//                              contract is testable and logs stay honest.
//   500 { ok: false, error: "store_failure" } — the hit could not be
//                              persisted; never faked as counted.
//
// SERVER-ONLY: this module imports the store. Nothing client-side may
// import it (the beacon module is hit-beacon.ts).

import { recordHit } from "./store";

/** The one path all three servers answer on. `vite.config.ts` repeats this
 *  literal (the config cannot import this module at load time);
 *  hit-route.test.ts pins the copies to each other so they cannot drift. */
export const HIT_PATH = "/api/hit";

export interface HitHttpResult {
  status: number;
  body: Record<string, unknown> | null;
}

export interface ParsedHit {
  path: string;
  referrerHost: string | null;
}

const PATH_MAX_LENGTH = 512;
const REFERRER_MAX_LENGTH = 2048;

/**
 * Reduce a referrer to its host, here on the server: the client sends the
 * full `document.referrer`, and the full URL (path, query and all) is
 * never stored. Accepts a full URL ("https://www.google.com/search?…")
 * or a bare host; anything unparseable, empty, or non-string is a direct
 * visit — null.
 */
export function referrerHost(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const ref = raw.trim().slice(0, REFERRER_MAX_LENGTH);
  if (!ref) return null;
  try {
    return new URL(ref).host || null;
  } catch {
    // Not a URL — a bare host ("example.com") is still just a host.
    if (/^[a-z0-9.-]+(:\d+)?$/i.test(ref)) return ref.toLowerCase();
    return null;
  }
}

/**
 * Validate the beacon payload into a storable hit. Returns null for a
 * shape we refuse to record: a path that is present but not a string, or
 * one that does not start with "/" (a hit is a page on THIS site; the
 * beacon always sends location.pathname, so anything else is not a hit).
 * A missing path defaults to "/" — the landing page is the only sender.
 */
export function parseHitPayload(parsed: unknown): ParsedHit | null {
  if (parsed === null || typeof parsed !== "object") return null;
  const { path: rawPath, referrer } = parsed as { path?: unknown; referrer?: unknown };
  let path = "/";
  if (rawPath !== undefined) {
    if (typeof rawPath !== "string") return null;
    path = rawPath.trim().slice(0, PATH_MAX_LENGTH);
    if (!path.startsWith("/")) return null;
  }
  return { path, referrerHost: referrerHost(referrer) };
}

/**
 * Handle one hit. Never throws: an unexpected store failure becomes a
 * 500, never a 204 the books cannot back up.
 */
export async function handleHitRequest(input: {
  rawBody: string;
  now?: number;
  /** Test seam; production passes nothing and the real store is used. */
  record?: (hit: { createdAt: number; path: string; referrerHost: string | null }) => Promise<void>;
}): Promise<HitHttpResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: "bad_json" } };
  }
  const hit = parseHitPayload(parsed);
  if (!hit) {
    return { status: 400, body: { ok: false, error: "invalid_hit" } };
  }
  const record = input.record ?? recordHit;
  try {
    await record({ createdAt: input.now ?? Date.now(), path: hit.path, referrerHost: hit.referrerHost });
    return { status: 204, body: null };
  } catch (err) {
    console.error(`[hit] store failure: ${(err as Error)?.message ?? err}`);
    return { status: 500, body: { ok: false, error: "store_failure" } };
  }
}

/** Response for whichever server called the handler. */
export function hitResponse(result: HitHttpResult): Response {
  if (result.body === null) {
    return new Response(null, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
