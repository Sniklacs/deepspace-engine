// THE TICK ROUTE — the server ticker's front door (SERVER-TICKER-AUDIT
// §2; the sweep itself lives in ticker.ts).
//
// POST /api/tick { secret } → one strikes-only sweep of THIS world's
// saves (ticker.ts runServerTick). Each deployment ticks only its own
// database, so the fleet's clock is six independent doors, and a dark
// world can never block its neighbours.
//
// AUTH — the raid endpoints' FAIL-CLOSED shape, verbatim in spirit
// (vercel-entry.ts, /api/raid-incoming): the secret lives ONLY in the
// deployment's environment (TICK_SECRET, one per world, generated and
// installed per world — never in the repo, never in a log). No secret
// configured → 503 secret_not_configured, no service. Wrong secret →
// 403 invalid_secret. ZERO advances happen on either failure — the
// auth gate stands in front of the sweep, never inside it. The body
// carries the secret (the raid endpoints' convention); an
// `Authorization: Bearer <secret>` header is accepted as the same
// credential so a platform cron that can only set headers can drive
// the clock too. CALLER-AGNOSTIC by design: anything that can present
// the secret may tick — a platform cron, an external pinger, a
// scheduled job in Hans's own fleet. The cadence (the audit's
// recommendation: 5 minutes, P-T1) lives with that caller, never in
// this code.
//
// STATUS CODES:
//   200 { ok: true, …summary } — the sweep ran; the summary counts
//         (scanned / due / advanced / skipped / pushes) ride along so
//         a dead or stalled clock is a VISIBLE fact in the caller's
//         logs, not a discovered one (the audit's heartbeat rule).
//   503 { ok: false, error: "secret_not_configured" } — no TICK_SECRET
//         in this deployment's env; the door is closed by design.
//   403 { ok: false, error: "invalid_secret" } — wrong credential.
//   503 { ok: false, dark: true, …summary } — the world's store is
//         dark (TEST's Neon outage is the standing example): the
//         sweep skipped honestly instead of reporting a hollow
//         success. Not an error storm — one answer per call.
//   500 { ok: false, error } — the sweep itself failed.
//
// WHO CALLS IT: `vercel-entry.ts` and `serve.ts` answer on the same
// path constant, wired exactly like the hit counter, because this
// route must answer with status codes, not a page.
//
// SERVER-ONLY: this module imports the store (through ticker.ts).
// Nothing client-side may import it.

import { runServerTick, type TickDeps, type TickSummary } from "./ticker";

/** The one path both hosts answer on. */
export const TICK_PATH = "/api/tick";

export interface TickHttpResult {
  status: number;
  body: Record<string, unknown> | null;
}

/** The credential the caller presented, from the body (the raid
 *  endpoints' convention) or a Bearer header (a header-only cron's).
 *  Returns null when nothing usable was presented. */
export function presentedSecret(input: { rawBody: string; authorization?: string | null }): string | null {
  if (typeof input.authorization === "string") {
    const m = /^Bearer\s+(.+)$/i.exec(input.authorization.trim());
    if (m && m[1]) return m[1];
  }
  try {
    const parsed = JSON.parse(input.rawBody) as { secret?: unknown };
    if (typeof parsed?.secret === "string" && parsed.secret) return parsed.secret;
  } catch {
    /* an unparseable body presents no credential */
  }
  return null;
}

export async function handleTickRequest(input: {
  rawBody: string;
  authorization?: string | null;
  /** The deployment's configured secret (process.env.TICK_SECRET in
   *  the hosts). Injectable so the auth legs are testable without
   *  touching the process env. */
  expectedSecret?: string | null;
  /** Test seam; production passes nothing and the real sweep runs. */
  runTick?: (deps: TickDeps) => Promise<TickSummary>;
  tickDeps?: TickDeps;
}): Promise<TickHttpResult> {
  const expected =
    input.expectedSecret !== undefined ? input.expectedSecret : process.env.TICK_SECRET;
  // FAIL CLOSED: no configured secret, no service. There is no
  // fallback and no default — a world that never installed its tick
  // secret simply has no clock door.
  if (!expected) {
    return { status: 503, body: { ok: false, error: "secret_not_configured" } };
  }
  const presented = presentedSecret(input);
  if (presented !== expected) {
    return { status: 403, body: { ok: false, error: "invalid_secret" } };
  }
  const runTick = input.runTick ?? runServerTick;
  try {
    const summary = await runTick(input.tickDeps ?? {});
    if (summary.dark) {
      return { status: 503, body: { ...summary, ok: false, dark: true } };
    }
    return { status: 200, body: { ...summary, ok: true } };
  } catch (e) {
    console.error("[tick] sweep failed", e);
    return { status: 500, body: { ok: false, error: (e as Error)?.message || "tick_failed" } };
  }
}

export function tickResponse(result: TickHttpResult): Response {
  if (result.body === null) {
    return new Response(null, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
