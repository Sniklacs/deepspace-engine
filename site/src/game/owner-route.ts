// THE OWNER READOUT — traffic and the Early Access list, on one plain page.
//
// Owner 2026-10-26: the counter exists so the owner can SEE the traffic
// and every beta signup as they come in. This is that window. It is not
// linked from anywhere in the game and it does not exist without the key:
//
//   /owner?key=<OWNER_VIEW_KEY>   → the page
//   /owner (anything else)        → 404, as if the route were not there
//
// The key comes from the OWNER_VIEW_KEY env var (set per project in
// Vercel; never in code, never in the client bundle). A deployment
// without the var set has NO owner page — the gate fails closed.
//
// WHO CALLS IT. `serve.ts`, the Vite dev-server middleware in
// `vite.config.ts`, and `vercel-entry.ts`, on the same path constant,
// wired like the beta signup: transport answers here because the gate
// must be able to say 404 instead of rendering the app.
//
// SERVER-ONLY: this module imports the store. Nothing client-side may
// import it.

import { timingSafeEqual } from "node:crypto";
import { listBetaSignups, listHits } from "./store";
import type { BetaSignupRecord, HitRecord } from "./store";

/** The one path all three servers answer on. `vite.config.ts` repeats this
 *  literal (the config cannot import this module at load time);
 *  owner-route.test.ts pins the copies to each other so they cannot drift. */
export const OWNER_PATH = "/owner";

export interface OwnerHttpResult {
  status: number;
  /** The rendered page, or null for a bare status (404 / 500). */
  html: string | null;
}

export interface HitSummary {
  total: number;
  today: number;
  /** Oldest first, exactly 7 entries ending today (UTC). */
  perDay: { day: string; count: number }[];
  /** Most frequent first, at most 10. "(direct)" counts referrer-less hits. */
  topReferrers: { host: string; count: number }[];
}

const DAY_MS = 86_400_000;
const DIRECT = "(direct)";
const SIGNUPS_SHOWN = 50;

/** UTC day bucket ("2026-10-26") for a ms-epoch timestamp — the same
 *  day reckoning the deletion watch uses. */
export function utcDay(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

/** Pure aggregation the page renders; unit-tested without a store. */
export function summarizeHits(hits: HitRecord[], now: number): HitSummary {
  const todayStart = Math.floor(now / DAY_MS) * DAY_MS;
  const perDay = Array.from({ length: 7 }, (_, i) => ({
    day: utcDay(todayStart - (6 - i) * DAY_MS),
    count: 0,
  }));
  const byDay = new Map(perDay.map((d) => [d.day, d]));
  const byHost = new Map<string, number>();
  let today = 0;
  for (const hit of hits) {
    const bucket = byDay.get(utcDay(hit.createdAt));
    if (bucket) bucket.count += 1;
    if (hit.createdAt >= todayStart && hit.createdAt < todayStart + DAY_MS) today += 1;
    const host = hit.referrerHost ?? DIRECT;
    byHost.set(host, (byHost.get(host) ?? 0) + 1);
  }
  const topReferrers = [...byHost.entries()]
    .map(([host, count]) => ({ host, count }))
    .sort((a, b) => b.count - a.count || a.host.localeCompare(b.host))
    .slice(0, 10);
  return { total: hits.length, today, perDay, topReferrers };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The page itself: one server-rendered HTML string, no client JS. */
export function renderOwnerPage(input: {
  hits: HitRecord[];
  signups: BetaSignupRecord[];
  now: number;
}): string {
  const summary = summarizeHits(input.hits, input.now);
  const newest = [...input.signups].sort((a, b) => b.createdAt - a.createdAt);
  const shown = newest.slice(0, SIGNUPS_SHOWN);
  const dayRows = summary.perDay
    .map((d) => `<tr><td>${d.day}</td><td class="n">${d.count}</td></tr>`)
    .join("\n");
  const refRows =
    summary.topReferrers.length === 0
      ? `<tr><td colspan="2">no hits yet</td></tr>`
      : summary.topReferrers
          .map((r) => `<tr><td>${escapeHtml(r.host)}</td><td class="n">${r.count}</td></tr>`)
          .join("\n");
  const signupRows =
    shown.length === 0
      ? `<tr><td colspan="2">no signups yet</td></tr>`
      : shown
          .map(
            (s) =>
              `<tr><td>${escapeHtml(s.email)}</td><td>${new Date(s.createdAt).toISOString().replace("T", " ").slice(0, 19)} UTC</td></tr>`
          )
          .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>The Unbound — Owner</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 44rem; padding: 0 1rem; background: #0b0e14; color: #e6e9ef; }
  h1 { font-size: 1.3rem; } h2 { font-size: 1.05rem; margin-top: 2rem; }
  .big { font-size: 2rem; font-weight: 700; }
  table { border-collapse: collapse; width: 100%; margin-top: .5rem; }
  td, th { border-bottom: 1px solid #26304a; padding: .3rem .5rem; text-align: left; font-size: .95rem; }
  td.n { text-align: right; font-variant-numeric: tabular-nums; }
  .muted { color: #8b94a7; font-size: .85rem; }
</style>
</head>
<body>
<h1>The Unbound — Owner Readout</h1>
<p class="muted">As of ${new Date(input.now).toISOString().replace("T", " ").slice(0, 19)} UTC. Days are UTC.</p>
<h2>Traffic (landing-page hits)</h2>
<p><span class="big">${summary.total}</span> total hits &nbsp;·&nbsp; <span class="big">${summary.today}</span> today</p>
<table>
<tr><th>Day (UTC)</th><th style="text-align:right">Hits</th></tr>
${dayRows}
</table>
<h2>Top referrers</h2>
<table>
<tr><th>Host</th><th style="text-align:right">Hits</th></tr>
${refRows}
</table>
<h2>Beta signups — ${input.signups.length} total</h2>
<p class="muted">Newest first, showing ${shown.length} of ${input.signups.length}.</p>
<table>
<tr><th>Email</th><th>Signed up</th></tr>
${signupRows}
</table>
</body>
</html>`;
}

function keyMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Handle one owner-page request. The gate is checked before any data is
 * loaded: a wrong or missing key — or no key configured at all — is a
 * 404 with no body, indistinguishable from a route that does not exist.
 */
export async function handleOwnerRequest(input: {
  key: string | null;
  /** Test seam; production reads OWNER_VIEW_KEY from the environment. */
  expectedKey?: string;
  now?: number;
  /** Test seam; production loads from the real store. */
  load?: () => Promise<{ hits: HitRecord[]; signups: BetaSignupRecord[] }>;
}): Promise<OwnerHttpResult> {
  const expected = input.expectedKey ?? process.env.OWNER_VIEW_KEY ?? "";
  if (!expected || !input.key || !keyMatches(input.key, expected)) {
    return { status: 404, html: null };
  }
  const load =
    input.load ??
    (async () => {
      const [hits, signups] = await Promise.all([listHits(), listBetaSignups()]);
      return { hits, signups };
    });
  try {
    const data = await load();
    return { status: 200, html: renderOwnerPage({ ...data, now: input.now ?? Date.now() }) };
  } catch (err) {
    console.error(`[owner] load failure: ${(err as Error)?.message ?? err}`);
    return { status: 500, html: null };
  }
}

/** Response for whichever server called the handler. */
export function ownerResponse(result: OwnerHttpResult): Response {
  if (result.html === null) {
    return new Response(null, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return new Response(result.html, {
    status: result.status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
