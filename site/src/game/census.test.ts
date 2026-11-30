// Tests for the world census (game/census.ts) — cross-world raid
// infrastructure step 3 (target discovery). The census is what a world
// answers about ITSELF when probed: real colonies, probe grade.
// Run: bun test site/src/game/census.test.ts
import { describe, expect, test } from "bun:test";
import {
  buildWorldCensus,
  censusColonyOf,
  censusIsClean,
  defenseSummaryOf,
  isWorldCensus,
  type WorldCensus,
} from "./census";
import { colonyGlobePosition } from "./globe-layers";
import type { GameState } from "./types";
import type { AccountSaves } from "./store";

const DAY = 24 * 3600_000;
const NOW = 1_700_000_000_000;

function fakeState(over: Record<string, unknown> = {}): GameState {
  return {
    gameId: "col-1",
    playerName: "Ashkar the Render",
    race: "draconians",
    createdAt: NOW - 60 * DAY,
    lastTick: NOW,
    // A full storehouse — the census must NEVER let any of this leak.
    resources: {
      supplies: 999999, embers: 5000, chipsets: 500, alloys: 1000,
      hazmat: 3, shots: 4, medkit: 5, mechkit: 6, armorkit: 7,
      skmech: 0, gas: 800, battery: 900, plasma: 2, warplate: 1,
      mats: { grays: 1, nephilim: 1, draconians: 1, anunnaki: 1, ashtar: 1, watchers: 1 },
    },
    worldMap: { lastActive: NOW },
    turretPacks: { packs: {}, building: [], fielded: [] },
    beachheads: [],
    ...over,
  } as unknown as GameState;
}

function savesOf(games: Record<string, GameState>): AccountSaves {
  const ids = Object.keys(games);
  return { version: 2, activeGameId: ids[0] ?? null, games } as AccountSaves;
}

describe("buildWorldCensus", () => {
  test("returns the world's real colonies under their real save ids", () => {
    const all = [
      { accountId: "ashkar", saves: savesOf({ "col-1": fakeState() }) },
      {
        accountId: "vexnal",
        saves: savesOf({
          "col-2": fakeState({ gameId: "col-2", playerName: "Vexnal Bloodwing", race: "grays" }),
        }),
      },
    ];
    const census = buildWorldCensus(all, "grays-world", NOW);
    expect(census.worldId).toBe("grays-world");
    expect(census.colonies.map((c) => c.gameId)).toEqual(["col-1", "col-2"]);
    expect(census.colonies[0].colonyName).toBe("Ashkar the Render");
    expect(census.colonies[1].race).toBe("grays");
    expect(census.holderCount).toBe(2);
  });

  test("holderCount counts accounts, not colonies", () => {
    const all = [
      {
        accountId: "ashkar",
        saves: savesOf({
          "col-1": fakeState(),
          "col-9": fakeState({ gameId: "col-9", playerName: "Ashkar Minor" }),
        }),
      },
    ];
    const census = buildWorldCensus(all, "grays-world", NOW);
    expect(census.colonies).toHaveLength(2);
    expect(census.holderCount).toBe(1);
  });

  test("unfounded games (no race yet) are not colonies", () => {
    const all = [{ accountId: "newbie", saves: savesOf({ "col-3": fakeState({ gameId: "col-3", race: null }) }) }];
    const census = buildWorldCensus(all, "grays-world", NOW);
    expect(census.colonies).toHaveLength(0);
    expect(census.holderCount).toBe(0);
  });

  test("status follows the game's own 30-day abandonment rule", () => {
    const stale = fakeState({ lastTick: NOW - 31 * DAY, worldMap: { lastActive: NOW - 31 * DAY } });
    const fresh = fakeState({ gameId: "col-2", lastTick: NOW - DAY, worldMap: { lastActive: NOW - DAY } });
    const all = [{ accountId: "a", saves: savesOf({ "col-1": stale, "col-2": fresh }) }];
    const census = buildWorldCensus(all, "grays-world", NOW);
    expect(census.colonies.find((c) => c.gameId === "col-1")!.status).toBe("abandoned");
    expect(census.colonies.find((c) => c.gameId === "col-2")!.status).toBe("active");
  });

  test("a fresh lastTick keeps a colony active even when worldMap.lastActive is stale", () => {
    // Regression pin for the Nov 3 2026 field finding: nothing stamps
    // wm.lastActive after creation, so lastTick is the live signal.
    const s = fakeState({ lastTick: NOW, worldMap: { lastActive: NOW - 90 * DAY } });
    expect(censusColonyOf("col-1", s, NOW)!.status).toBe("active");
  });

  test("position is the colony's real globe position", () => {
    const census = buildWorldCensus([{ accountId: "a", saves: savesOf({ "col-1": fakeState() }) }], "w", NOW);
    expect(census.colonies[0].position).toEqual(colonyGlobePosition("home:col-1"));
  });
});

describe("census honesty — what never crosses the wire", () => {
  test("the payload is clean: no stores, no depot, no headcounts, anywhere", () => {
    const all = [{ accountId: "a", saves: savesOf({ "col-1": fakeState() }) }];
    const census = buildWorldCensus(all, "grays-world", NOW);
    expect(censusIsClean(census)).toBe(true);
    // And after a JSON round trip (what the wire actually carries).
    expect(censusIsClean(JSON.parse(JSON.stringify(census)))).toBe(true);
  });

  test("a colony entry carries exactly the probe-grade fields — nothing finer", () => {
    const entry = censusColonyOf("col-1", fakeState(), NOW)!;
    // defenseLevel joined the probe-grade set in the Wave 5 wiring
    // (Nov 9 2026): defenses are public, and the LEVEL is a defense
    // fact (it gates the turrets above) — never a store or headcount.
    expect(Object.keys(entry).sort()).toEqual(
      ["colonyName", "defenseLevel", "defenses", "gameId", "position", "race", "status"].sort(),
    );
    expect((entry as any).approxTroops).toBeUndefined();
    expect((entry as any).resources).toBeUndefined();
    expect((entry as any).loot).toBeUndefined();
  });

  test("defenseLevel is the colony's real Defense Systems level — and the payload stays clean", () => {
    const leveled = fakeState({ techsResearched: ["defense_1", "defense_2"] });
    expect(censusColonyOf("col-1", leveled, NOW)!.defenseLevel).toBe(2);
    const unresearched = fakeState({ techsResearched: [] });
    expect(censusColonyOf("col-1", unresearched, NOW)!.defenseLevel).toBe(0);
    const census = buildWorldCensus([{ accountId: "a", saves: savesOf({ "col-1": leveled }) }], "w", NOW);
    expect(censusIsClean(census)).toBe(true);
    expect(isWorldCensus(census)).toBe(true);
  });

  test("censusIsClean catches a smuggled store", () => {
    const dirty: any = { worldId: "w", colonies: [{ gameId: "x", defenses: { depot: 50 } }] };
    expect(censusIsClean(dirty)).toBe(false);
    const dirty2: any = { colonies: [{ gameId: "x", approxTroops: 1000 }] };
    expect(censusIsClean(dirty2)).toBe(false);
  });

  test("isWorldCensus accepts a built census and rejects junk", () => {
    const census = buildWorldCensus([{ accountId: "a", saves: savesOf({ "col-1": fakeState() }) }], "w", NOW);
    expect(isWorldCensus(census)).toBe(true);
    expect(isWorldCensus(null)).toBe(false);
    expect(isWorldCensus({ worldId: "w" })).toBe(false);
    expect(isWorldCensus({ worldId: "w", takenAt: 1, holderCount: 1, colonies: [{ gameId: 7 }] })).toBe(false);
  });
});

describe("defenseSummaryOf — public defenses only", () => {
  test("fielded turrets are counted by kind", () => {
    const s = fakeState({
      turretPacks: {
        packs: { chaingun: 3 }, // packs in inventory are NOT defenses
        building: [],
        fielded: [
          { id: "pt-1", kind: "chaingun", spotId: "bk-1", chair: "bench", status: "live", readyAt: 0 },
          { id: "pt-2", kind: "chaingun", spotId: "bk-2", chair: "bench", status: "live", readyAt: 0 },
          { id: "pt-3", kind: "thresher", spotId: "bk-1", chair: "ground", status: "building", readyAt: 999 },
        ],
      },
    });
    const d = defenseSummaryOf(s, "col-1");
    expect(d.turretTotal).toBe(3);
    expect(d.turrets).toEqual([
      { kind: "chaingun", count: 2 },
      { kind: "thresher", count: 1 },
    ]);
  });

  test("held bunkers and their emplaced kit are counted; other holders' are not", () => {
    const bunker = (id: string, colonyId: string | null, kinds: string[]) => ({
      id, sectorId: "s1", x: 0, y: 0, depth: "front",
      controller: colonyId ? { colonyId, colonyName: "X", worldId: "w" } : null,
      garrison: null, conversion: null,
      emplaced: kinds.map((kind) => ({ kind, name: kind })),
    });
    const s = fakeState({
      beachheads: [{
        id: "bh-1", name: "Strip", worldId: "w", sectors: [], columnSeq: 0, createdAt: 0, lastAdvanceAt: 0,
        bunkers: [
          bunker("bk-1", "col-1", ["chaingun", "supply"]),
          bunker("bk-2", "col-1", ["chaingun"]),
          bunker("bk-3", "someone-else", ["thresher"]),
          bunker("bk-4", null, []),
        ],
      }],
    });
    const d = defenseSummaryOf(s, "col-1");
    expect(d.bunkersHeld).toBe(2);
    expect(d.bunkerKit).toEqual([
      { kind: "chaingun", count: 2 },
      { kind: "supply", count: 1 },
    ]);
  });

  test("a colony with no defenses reads as an honest empty summary", () => {
    const d = defenseSummaryOf(fakeState(), "col-1");
    expect(d).toEqual({ turrets: [], turretTotal: 0, bunkersHeld: 0, bunkerKit: [] });
  });
});

// ---------------------------------------------------------------------------
// fetchWorldCensus — the wire in, fail-closed. fetch is stubbed, so no
// real network happens; the target is a built-in registry world.
// ---------------------------------------------------------------------------
describe("fetchWorldCensus", () => {
  const goodCensus: WorldCensus = {
    worldId: "draconians-world",
    takenAt: NOW,
    holderCount: 1,
    colonies: [{
      gameId: "testwarlord6", colonyName: "Testwarlord6", race: "draconians", status: "active",
      position: { lat: 5, lon: 6 },
      defenses: { turrets: [], turretTotal: 0, bunkersHeld: 0, bunkerKit: [] },
      defenseLevel: 2,
    }],
  };

  test("a clean answer comes back as the census", async () => {
    // A configured secret is required to reach the wire at all since the
    // fail-closed sweep landed (train rebase 2026-11-04) — set one so
    // this pin exercises the answer path, not the refusal path.
    process.env.RAID_SHARED_SECRET = "census-pin-secret";
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
      ok: true, status: 200,
      json: async () => ({ ok: true, census: goodCensus }),
      text: async () => "",
    })) as any;
    try {
      const { fetchWorldCensus } = await import("./raid-delivery");
      const res = await fetchWorldCensus("draconians-world");
      expect(res.ok).toBe(true);
      expect(res.census!.colonies[0].gameId).toBe("testwarlord6");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.RAID_SHARED_SECRET;
    }
  });

  test("a dirty answer (stores smuggled in) is refused — fail closed", async () => {
    process.env.RAID_SHARED_SECRET = "census-pin-secret";
    const realFetch = globalThis.fetch;
    const dirty: any = JSON.parse(JSON.stringify(goodCensus));
    dirty.colonies[0].defenses = { ...dirty.colonies[0].defenses, depot: 12345 };
    globalThis.fetch = (async () => ({
      ok: true, status: 200,
      json: async () => ({ ok: true, census: dirty }),
      text: async () => "",
    })) as any;
    try {
      const { fetchWorldCensus } = await import("./raid-delivery");
      const res = await fetchWorldCensus("draconians-world");
      expect(res.ok).toBe(false);
      expect(res.error).toBe("bad_census");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.RAID_SHARED_SECRET;
    }
  });

  test("an answer from the wrong world is refused", async () => {
    process.env.RAID_SHARED_SECRET = "census-pin-secret";
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
      ok: true, status: 200,
      json: async () => ({ ok: true, census: { ...goodCensus, worldId: "grays-world" } }),
      text: async () => "",
    })) as any;
    try {
      const { fetchWorldCensus } = await import("./raid-delivery");
      const res = await fetchWorldCensus("draconians-world");
      expect(res.ok).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.RAID_SHARED_SECRET;
    }
  });

  test("an unknown world has no address — no fetch attempted", async () => {
    const { fetchWorldCensus } = await import("./raid-delivery");
    const res = await fetchWorldCensus("unbound-world");
    expect(res.ok).toBe(false);
    expect(res.error).toBe("unknown_world");
  });
});

describe("collectScoutProbe — self-exclusion is same-world only", () => {
  // The two-world drive's find (Nov 3 2026): both worlds seeded with the
  // same fixture names, the foreign testwarlord1 silently vanished from
  // the attacker's map because discovery excluded the prober's gameId
  // across worlds. gameIds are per-world: a foreign colony carrying the
  // prober's id is a DIFFERENT colony and must be charted.
  async function proberWithReturnedProbe() {
    const { newGame, collectScoutProbe } = await import("./engine");
    const { ensureWorldMap } = await import("./worldmap");
    const st = newGame("Testwarlord1", "draconians", NOW - 60 * DAY);
    st.gameId = "testwarlord1";
    const wm = ensureWorldMap(st, NOW);
    wm.scoutTechResearched = true;
    wm.inflight.push({
      id: "probe-x", targetServerId: "grays-world",
      launchedAt: NOW - 60_000, returnsAt: NOW - 1_000, status: "inflight",
    });
    return { st, collectScoutProbe };
  }
  const foreignCensus: WorldCensus = {
    worldId: "grays-world", takenAt: NOW, holderCount: 1,
    colonies: [{
      gameId: "testwarlord1", colonyName: "Testwarlord1", race: "draconians",
      status: "active", position: { lat: 1, lon: 2 },
      defenses: { turrets: [], turretTotal: 0, bunkersHeld: 0, bunkerKit: [] },
      defenseLevel: 1,
    }],
  };

  test("foreign collect (excludeSelf=false) charts the same-id colony", async () => {
    const { st, collectScoutProbe } = await proberWithReturnedProbe();
    const res = collectScoutProbe(st, "probe-x", foreignCensus, NOW, false);
    expect(res.ok).toBe(true);
    const entry = st.worldMap!.known["grays-world:testwarlord1"];
    expect(entry?.id).toBe("testwarlord1");
    expect(entry?.status).toBe("active");
  });

  test("own-world collect (default) still excludes the prober's own colony", async () => {
    const { st, collectScoutProbe } = await proberWithReturnedProbe();
    const ownCensus: WorldCensus = { ...foreignCensus, worldId: "draconians-world" };
    st.worldMap!.inflight[0].targetServerId = "draconians-world";
    const res = collectScoutProbe(st, "probe-x", ownCensus, NOW);
    expect(res.ok).toBe(true);
    expect(st.worldMap!.known["draconians-world:testwarlord1"]).toBeUndefined();
  });
});
