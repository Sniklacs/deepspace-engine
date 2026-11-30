// owner-route.test.ts — the owner readout's pins (owner 2026-10-26).
//
// Two halves, like the beta signup's:
//   1. BEHAVIOR — the gate: no key, wrong key, or no key configured at
//      all are all the same 404, and data is never loaded behind a failed
//      gate. Behind the right key: the summary math (totals, today, the
//      7-day window, top referrers) and the rendered page (newest signups
//      first, capped at 50, emails escaped).
//   2. WIRING — the path literal cannot drift between the route module
//      and the three hosts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { OWNER_PATH, handleOwnerRequest, renderOwnerPage, summarizeHits } from "./owner-route";
import type { HitRecord } from "./store";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const DAY = 86_400_000;
// 2026-10-26 12:00 UTC — a Monday noon, mid-bucket for the day math.
const NOW = Date.UTC(2026, 9, 26, 12, 0, 0);
const TODAY_START = Math.floor(NOW / DAY) * DAY;

function hitsAt(...specs: [number, string | null][]): HitRecord[] {
  return specs.map(([createdAt, referrerHost]) => ({ createdAt, path: "/", referrerHost }));
}

describe("owner gate", () => {
  test("the path is the quiet one", () => {
    expect(OWNER_PATH).toBe("/owner");
  });

  test("no key, wrong key, and unconfigured are all the same 404 — and load nothing", async () => {
    let loads = 0;
    const load = async () => {
      loads += 1;
      return { hits: [], signups: [] };
    };
    expect((await handleOwnerRequest({ key: null, expectedKey: "sekret", load })).status).toBe(404);
    expect((await handleOwnerRequest({ key: "wrong", expectedKey: "sekret", load })).status).toBe(404);
    expect((await handleOwnerRequest({ key: "", expectedKey: "sekret", load })).status).toBe(404);
    // A deployment with no OWNER_VIEW_KEY has no owner page at all.
    expect((await handleOwnerRequest({ key: "sekret", expectedKey: "", load })).status).toBe(404);
    expect(loads).toBe(0);
  });

  test("the right key renders the page", async () => {
    const res = await handleOwnerRequest({
      key: "sekret",
      expectedKey: "sekret",
      now: NOW,
      load: async () => ({
        hits: hitsAt([NOW, "www.google.com"]),
        signups: [{ email: "a@b.co", createdAt: NOW }],
      }),
    });
    expect(res.status).toBe(200);
    expect(res.html?.includes("Owner Readout")).toBe(true);
    expect(res.html?.includes("a@b.co")).toBe(true);
  });

  test("a load failure behind the gate is a 500 with no page", async () => {
    const res = await handleOwnerRequest({
      key: "sekret",
      expectedKey: "sekret",
      load: async () => {
        throw new Error("db down");
      },
    });
    expect(res.status).toBe(500);
    expect(res.html).toBe(null);
  });
});

describe("summarizeHits", () => {
  test("totals, today, and the 7-day window", () => {
    const hits = hitsAt(
      [TODAY_START + 10, "a.com"],
      [TODAY_START + DAY - 1, null],
      [TODAY_START - DAY, "a.com"], // yesterday
      [TODAY_START - 6 * DAY, "b.com"], // oldest day in the window
      [TODAY_START - 7 * DAY, "c.com"], // outside the window: counts in total only
      [TODAY_START - 30 * DAY, null]
    );
    const s = summarizeHits(hits, NOW);
    expect(s.total).toBe(6);
    expect(s.today).toBe(2);
    expect(s.perDay.length).toBe(7);
    expect(s.perDay[6]).toEqual({ day: "2026-10-26", count: 2 });
    expect(s.perDay[5]).toEqual({ day: "2026-10-25", count: 1 });
    expect(s.perDay[0]).toEqual({ day: "2026-10-20", count: 1 });
  });

  test("top referrers count direct visits and sort by count", () => {
    const hits = hitsAt(
      [NOW, null],
      [NOW, null],
      [NOW, "b.com"],
      [NOW, "a.com"],
      [NOW, "a.com"],
      [NOW, "a.com"]
    );
    const s = summarizeHits(hits, NOW);
    expect(s.topReferrers).toEqual([
      { host: "a.com", count: 3 },
      { host: "(direct)", count: 2 },
      { host: "b.com", count: 1 },
    ]);
  });

  test("an empty history summarizes to zeroes", () => {
    const s = summarizeHits([], NOW);
    expect(s.total).toBe(0);
    expect(s.today).toBe(0);
    expect(s.perDay.every((d) => d.count === 0)).toBe(true);
    expect(s.topReferrers).toEqual([]);
  });
});

describe("renderOwnerPage", () => {
  test("signups render newest-first, capped at 50, with the true total", () => {
    const signups = Array.from({ length: 60 }, (_, i) => ({
      email: `user${i}@x.co`,
      createdAt: NOW + i * 1000,
    }));
    const html = renderOwnerPage({ hits: [], signups, now: NOW });
    expect(html.includes("Beta signups — 60 total")).toBe(true);
    expect(html.includes("showing 50 of 60")).toBe(true);
    // Newest (user59) appears; the 51st-newest (user9) is cut.
    expect(html.includes("user59@x.co")).toBe(true);
    expect(html.includes("user9@x.co")).toBe(false);
    expect(html.indexOf("user59@x.co")).toBeLessThan(html.indexOf("user58@x.co"));
  });

  test("emails are escaped, never raw HTML", () => {
    const html = renderOwnerPage({
      hits: [],
      signups: [{ email: "<script>alert(1)</script>@x.co", createdAt: NOW }],
      now: NOW,
    });
    expect(html.includes("<script>alert(1)</script>")).toBe(false);
    expect(html.includes("&lt;script&gt;")).toBe(true);
  });
});

describe("owner wiring (the three hosts cannot drift)", () => {
  const read = (rel: string) => readFileSync(join(SITE_ROOT, rel), "utf-8");

  test("vite.config.ts repeats the literal and routes it in dev", () => {
    const vite = read("vite.config.ts");
    expect(vite.includes('const OWNER_PATH = "/owner"')).toBe(true);
    expect(vite.includes("ownerDevRoute()")).toBe(true);
    expect(vite.includes('"/src/game/owner-route.ts"')).toBe(true);
  });

  test("serve.ts answers on the shared constant", () => {
    const serve = read("serve.ts");
    expect(serve.includes("OWNER_PATH")).toBe(true);
    expect(serve.includes("handleOwnerRequest")).toBe(true);
    expect(serve.includes('from "./src/game/owner-route"')).toBe(true);
  });

  test("vercel-entry.ts answers on the shared constant", () => {
    const entry = read("vercel-entry.ts");
    expect(entry.includes("OWNER_PATH")).toBe(true);
    expect(entry.includes("handleOwnerRequest")).toBe(true);
    expect(entry.includes('from "./src/game/owner-route"')).toBe(true);
  });
});
