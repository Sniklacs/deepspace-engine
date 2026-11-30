// hit-route.test.ts — the traffic counter's pins (owner 2026-10-26).
//
// Two halves, like the beta signup's:
//   1. BEHAVIOR — the handler through its store seam: a hit is recorded
//      with the referrer reduced to its HOST, direct visits record null,
//      malformed payloads are 400s, and a store failure is a 500 — never
//      a 204 the books cannot back up.
//   2. WIRING — the path literal cannot drift between the route module,
//      the three hosts, and the landing page's beacon.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { HIT_PATH, handleHitRequest, parseHitPayload, referrerHost } from "./hit-route";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function memoryRecorder() {
  const rows: { createdAt: number; path: string; referrerHost: string | null }[] = [];
  return {
    rows,
    record: async (hit: { createdAt: number; path: string; referrerHost: string | null }) => {
      rows.push(hit);
    },
  };
}

describe("hit handler", () => {
  test("the path is the one the beacon fires at", () => {
    expect(HIT_PATH).toBe("/api/hit");
  });

  test("referrerHost keeps only the host", () => {
    expect(referrerHost("https://www.google.com/search?q=unbound")).toBe("www.google.com");
    expect(referrerHost("https://facebook.com/")).toBe("facebook.com");
    expect(referrerHost("example.com")).toBe("example.com");
    expect(referrerHost("")).toBe(null);
    expect(referrerHost("   ")).toBe(null);
    expect(referrerHost(undefined)).toBe(null);
    expect(referrerHost(42)).toBe(null);
    expect(referrerHost("not a url or host!!")).toBe(null);
  });

  test("a hit is recorded with path, host, and timestamp", async () => {
    const rec = memoryRecorder();
    const res = await handleHitRequest({
      rawBody: JSON.stringify({ path: "/", referrer: "https://www.google.com/search?q=x" }),
      now: 4242,
      record: rec.record,
    });
    expect(res.status).toBe(204);
    expect(res.body).toBe(null);
    expect(rec.rows).toEqual([{ createdAt: 4242, path: "/", referrerHost: "www.google.com" }]);
  });

  test("a direct visit records a null referrer host", async () => {
    const rec = memoryRecorder();
    const res = await handleHitRequest({
      rawBody: JSON.stringify({ path: "/", referrer: "" }),
      now: 7,
      record: rec.record,
    });
    expect(res.status).toBe(204);
    expect(rec.rows).toEqual([{ createdAt: 7, path: "/", referrerHost: null }]);
  });

  test("a missing path defaults to the landing page", () => {
    expect(parseHitPayload({})).toEqual({ path: "/", referrerHost: null });
    expect(parseHitPayload({ referrer: "https://x.com/a" })).toEqual({
      path: "/",
      referrerHost: "x.com",
    });
  });

  test("bad payloads are 400s and record nothing", async () => {
    const rec = memoryRecorder();
    const malformed = await handleHitRequest({ rawBody: "{oops", record: rec.record });
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ ok: false, error: "bad_json" });
    const noSlash = await handleHitRequest({
      rawBody: JSON.stringify({ path: "https://elsewhere.example/" }),
      record: rec.record,
    });
    expect(noSlash.status).toBe(400);
    expect(noSlash.body).toEqual({ ok: false, error: "invalid_hit" });
    const wrongType = await handleHitRequest({
      rawBody: JSON.stringify({ path: 42 }),
      record: rec.record,
    });
    expect(wrongType.status).toBe(400);
    expect(rec.rows.length).toBe(0);
  });

  test("a store failure is a 500, never a faked 204", async () => {
    const res = await handleHitRequest({
      rawBody: JSON.stringify({ path: "/" }),
      record: async () => {
        throw new Error("db down");
      },
    });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ ok: false, error: "store_failure" });
  });
});

describe("hit wiring (the three hosts cannot drift)", () => {
  const read = (rel: string) => readFileSync(join(SITE_ROOT, rel), "utf-8");

  test("vite.config.ts repeats the literal and routes it in dev", () => {
    const vite = read("vite.config.ts");
    expect(vite.includes('const HIT_PATH = "/api/hit"')).toBe(true);
    expect(vite.includes("hitDevRoute()")).toBe(true);
    expect(vite.includes('"/src/game/hit-route.ts"')).toBe(true);
  });

  test("serve.ts answers on the shared constant", () => {
    const serve = read("serve.ts");
    expect(serve.includes("HIT_PATH")).toBe(true);
    expect(serve.includes("handleHitRequest")).toBe(true);
    expect(serve.includes('from "./src/game/hit-route"')).toBe(true);
  });

  test("vercel-entry.ts answers on the shared constant", () => {
    const entry = read("vercel-entry.ts");
    expect(entry.includes("HIT_PATH")).toBe(true);
    expect(entry.includes("handleHitRequest")).toBe(true);
    expect(entry.includes('from "./src/game/hit-route"')).toBe(true);
  });

  test("the landing page fires the beacon at the same path", () => {
    const beacon = read("src/game/hit-beacon.ts");
    expect(beacon.includes('"/api/hit"')).toBe(true);
    expect(beacon.includes("sendBeacon")).toBe(true);
    const landing = read("src/routes/index.tsx");
    expect(landing.includes("fireHitBeacon()")).toBe(true);
  });
});
