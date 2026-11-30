// THE TICK ROUTE — the auth legs and the wiring pins
// (SERVER-TICKER-AUDIT §2: the raid endpoints' fail-closed shape).
//
//   • No secret configured → 503, and the sweep NEVER runs.
//   • Wrong secret → 403, and the sweep NEVER runs — proven against
//     a real store holding a due colony: zero writes, no strike.
//   • The right secret (body, the raid convention; or a Bearer
//     header, a header-only cron's shape) → the sweep runs.
//   • A dark world answers 503 with dark: true — an honest skip,
//     never a hollow 200.
//   • WIRING — the path literal cannot drift between the route
//     module and its two hosts (vercel-entry.ts, serve.ts).
//
// Run: bun test src/game/tick-route.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { TICK_PATH, handleTickRequest, presentedSecret } from "./tick-route";
import { runServerTick, type TickSummary } from "./ticker";
import { newGame } from "./engine";
import { standingChorusStrike } from "./chorus-strike";
import { colonyNodeId, setSatelliteStage } from "./satellites";
import { addCohort, emptyTroopHome } from "./war/troops";
import type { ColonyStore } from "./alliance-transact";
import type { AccountSaves } from "./store";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SECRET = "tick-test-secret-not-a-real-one";

function summaryStub(over: Partial<TickSummary> = {}): TickSummary {
  return {
    ok: true,
    dark: false,
    at: 0,
    bound: 25,
    guardMs: 300_000,
    scannedAccounts: 0,
    scannedGames: 0,
    due: 0,
    advanced: 0,
    skippedRecentlyTouched: 0,
    skippedBusy: 0,
    failed: 0,
    pushesDrained: 0,
    incomplete: false,
    ...over,
  };
}

describe("AUTH — fail closed, zero advances on failure", () => {
  test("no secret configured → 503 secret_not_configured, the sweep never runs", async () => {
    let calls = 0;
    const res = await handleTickRequest({
      rawBody: JSON.stringify({ secret: "anything" }),
      expectedSecret: null,
      runTick: async () => {
        calls++;
        return summaryStub();
      },
    });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "secret_not_configured" });
    expect(calls).toBe(0);
  });

  test("wrong secret → 403 invalid_secret, the sweep never runs", async () => {
    let calls = 0;
    const res = await handleTickRequest({
      rawBody: JSON.stringify({ secret: "wrong" }),
      expectedSecret: SECRET,
      runTick: async () => {
        calls++;
        return summaryStub();
      },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ ok: false, error: "invalid_secret" });
    expect(calls).toBe(0);
  });

  test("wrong secret against a REAL store with a due colony: zero writes, no strike filed", async () => {
    const data = new Map<string, AccountSaves>();
    const writes: string[] = [];
    const store: ColonyStore = {
      async loadAccountSaves(accountId) {
        const s = data.get(accountId);
        return s ? (structuredClone(s) as AccountSaves) : null;
      },
      async saveAccountSaves(accountId, saves) {
        writes.push(accountId);
        data.set(accountId, structuredClone(saves) as AccountSaves);
      },
      async loadAllSaves() {
        return [...data.entries()].map(([accountId, saves]) => ({
          accountId,
          saves: structuredClone(saves) as AccountSaves,
        }));
      },
    };
    const s = newGame("Route Vet", "watchers", Date.now() - 30 * 24 * 3600_000);
    if (!s.troops) s.troops = { home: emptyTroopHome(Date.now()), bands: [], history: [] };
    s.gameId = "colony-tick-route-test";
    s.chorusAttention = 100;
    s.corruption = 30;
    addCohort(s.troops!.home.roster, "bulwark", 300, Date.now() - 1000);
    setSatelliteStage(s, colonyNodeId(s), 3);
    s.lastTick = Date.now() - 10 * 60_000;
    data.set("acct-route", { version: 2, activeGameId: s.gameId, games: { [s.gameId]: s } });

    const res = await handleTickRequest({
      rawBody: JSON.stringify({ secret: "wrong" }),
      expectedSecret: SECRET,
      runTick: (deps) => runServerTick({ ...deps, store, sendPushes: async () => {} }),
    });
    expect(res.status).toBe(403);
    expect(writes).toHaveLength(0);
    expect(standingChorusStrike(data.get("acct-route")!.games[s.gameId])).toBeNull();
  });

  test("the right secret in the body runs the sweep", async () => {
    let calls = 0;
    const res = await handleTickRequest({
      rawBody: JSON.stringify({ secret: SECRET }),
      expectedSecret: SECRET,
      runTick: async () => {
        calls++;
        return summaryStub({ advanced: 2, due: 2 });
      },
    });
    expect(res.status).toBe(200);
    expect(res.body?.ok).toBe(true);
    expect(res.body?.advanced).toBe(2);
    expect(calls).toBe(1);
  });

  test("a Bearer header is the same credential (a header-only cron can drive the clock)", async () => {
    const res = await handleTickRequest({
      rawBody: "",
      authorization: `Bearer ${SECRET}`,
      expectedSecret: SECRET,
      runTick: async () => summaryStub(),
    });
    expect(res.status).toBe(200);
    expect(presentedSecret({ rawBody: "", authorization: `Bearer ${SECRET}` })).toBe(SECRET);
    expect(presentedSecret({ rawBody: "not json" })).toBeNull();
    expect(presentedSecret({ rawBody: JSON.stringify({ secret: 42 }) })).toBeNull();
  });

  test("a dark world answers 503 with dark: true — an honest skip", async () => {
    const res = await handleTickRequest({
      rawBody: JSON.stringify({ secret: SECRET }),
      expectedSecret: SECRET,
      runTick: async () => summaryStub({ ok: false, dark: true }),
    });
    expect(res.status).toBe(503);
    expect(res.body?.ok).toBe(false);
    expect(res.body?.dark).toBe(true);
  });

  test("a sweep that throws answers 500, never a fake success", async () => {
    const res = await handleTickRequest({
      rawBody: JSON.stringify({ secret: SECRET }),
      expectedSecret: SECRET,
      runTick: async () => {
        throw new Error("scan exploded");
      },
    });
    expect(res.status).toBe(500);
    expect(res.body?.ok).toBe(false);
  });
});

describe("WIRING — the path cannot drift", () => {
  test("the path is /api/tick", () => {
    expect(TICK_PATH).toBe("/api/tick");
  });

  test("both hosts answer on the route module's path", () => {
    const entry = readFileSync(join(SITE_ROOT, "vercel-entry.ts"), "utf8");
    const serve = readFileSync(join(SITE_ROOT, "serve.ts"), "utf8");
    for (const host of [entry, serve]) {
      expect(host.includes("TICK_PATH")).toBe(true);
      expect(host.includes("handleTickRequest")).toBe(true);
      expect(host.includes("tick-route")).toBe(true);
    }
  });
});
