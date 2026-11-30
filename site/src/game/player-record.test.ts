// player-record.test.ts — TRANSPARENCY (Nov 6 2026): the public
// contribution ledger's pins.
//   1. The record reads the REAL counters — a seeded Warmonger kill BY
//      SHIP shows under by-ship, on the hero line and the colony roll-up.
//   2. PRIVACY: the payload can never carry stores/supplies/positions/
//      relic internals/revelation counters/pair keys — deep key scan +
//      seeded secret values must not appear anywhere in the JSON.
//   3. PARITY: one builder, deterministic — the owner's door and the
//      public door are the same function, so the same state yields the
//      identical record object on both.
//   4. Honesty: an empty book reads as zeros and empty lines, never as
//      invented rows (no zero-rows for unwired reward sources).
import { describe, expect, test } from "bun:test";
import { playerRecordView, recordDirectoryFromRanking } from "./player-record";
import { contributionRanking } from "./engine";
import { HERO_BY_ID } from "./heroes-data";
import { newHeroUnit, type HeroUnit } from "./hero-xp";
import { ORACLE_IDS } from "./oracles";
import { pilotProgressOf } from "./pilot-skills";
import type { GameState } from "./types";
import type { ArenaLadderEntry } from "./war/arena";

const NOW = Date.UTC(2026, 10, 6, 12, 0, 0); // Fri Nov 6 2026
const OWN = "colony-killer";
const OTHER = "colony-victim";

function hero(id: string): HeroUnit {
  const def = HERO_BY_ID[id];
  if (!def) throw new Error(`no hero def ${id}`);
  return newHeroUnit(def, "hero_first_breach", NOW);
}

function seededState(): GameState {
  const killer = hero("vesper-syllabus");
  killer.warmongerKills = { total: 3, byShip: 1, onFoot: 2, other: 0 };
  killer.killRanks = 2;
  killer.killRankPairs = [`${OTHER}:azazel-3`]; // must NEVER leak
  const otherId = Object.keys(HERO_BY_ID).find((k) => k !== "vesper-syllabus")!;
  const quiet = hero(otherId); // no deeds — must not appear as a hero line
  const st = {
    gameId: OWN,
    playerName: "Snacks Hell",
    race: "draconians",
    createdAt: NOW - 86_400_000,
    earnedHeroes: [killer, quiet],
    completedExpeditions: 4,
    techsResearched: ["t1", "t2"],
    totalCodicesEarned: 7,
    deedsCompleted: ["d1"],
    totalBreakthroughs: 1,
    devotion: 55,
    devotionStreak: 3,
    battleReports: [
      { winnerColonyId: OWN },
      { winnerColonyId: OTHER },
      { winnerColonyId: undefined },
    ],
    rewardLog: [
      { reason: "checkin", embers: 11, at: 1 },
      { reason: "exploration", embers: 28, at: 2 },
      { reason: "checkin", embers: 11, at: 3 },
    ],
    relics: {
      relics: [
        { keeperName: "Ice Cold Steel", revealedAt: 5, attributes: [{ name: "SECRETATTR" }] },
        { attributes: [] },
      ],
      dust: 999,
      pullSeq: 2,
      incubation: null,
      lastReveal: null,
    },
    weaponsBuilt: 9,
    satellites: { seasonId: "s1", stages: {}, restored: ["sat-1"] },
    // Secrets that must never reach the payload:
    resources: { supplies: 777777, embers: 424242 },
    revelationCounters: { cleanRecoveries: 31337 },
  } as unknown as GameState;
  (st as unknown as { oracles: unknown }).oracles = {
    oracles: { [ORACLE_IDS[0]]: { met: true } },
  };
  return st;
}

function ctxFor(st: GameState) {
  const entries = contributionRanking([st]);
  const arena: ArenaLadderEntry = {
    colonyId: OWN, colonyName: "Snacks Hell",
    wins: 2, losses: 1, draws: 1, stakesWins: 1, stakesLosses: 0, bouts: 4,
  };
  return { entry: entries[0] ?? null, rank: 1, totalColonies: 1, arena, arenaSeason: "s1" };
}

// The CATCH-UP veteran (Nov 6 2026, second pass): a colony whose books
// carry the vehicle-era ledgers — a pilot hero (XP only, no hunter
// deeds), raid verdicts on the world map (with loot/loss secrets
// planted on the raw records), and a keeper log whose detail lines
// and drawn items must never reach the payload.
const PILOT_ID = Object.keys(HERO_BY_ID).find((k) => k !== "vesper-syllabus")!;

function veteranState(): { st: GameState; pilotName: string } {
  const pilot = hero(PILOT_ID); // no hunter kills, no ranks — pilot XP only
  const st = {
    gameId: OWN,
    playerName: "Snacks Hell",
    race: "draconians",
    createdAt: NOW - 86_400_000,
    earnedHeroes: [pilot],
    pilotSkills: { [PILOT_ID]: { xp: 1234 } },
    worldMap: {
      raids: [
        { id: "raid-1", leaderId: OWN, status: "done", won: true, lootTaken: { supplies: 888888 } },
        { id: "raid-2", leaderId: OWN, status: "landed", won: false, defenderLosses: 6543 },
        { id: "raid-3", leaderId: OWN, status: "in_transit" }, // no verdict yet — counts nowhere
        { id: "raid-4", leaderId: OTHER, status: "done", won: true }, // not led by me
      ],
      incomingRaids: [
        { raidId: "in-1", targetColonyId: OWN, verdictAppliedAt: 5, won: true, lootTaken: { embers: 999999 }, defenderLossesApplied: 4321 },
        { raidId: "in-2", targetColonyId: OWN, verdictAppliedAt: 6, won: false },
        { raidId: "in-3", targetColonyId: OWN, verdictAppliedAt: 7 }, // turned back — zero verdict, held
        { raidId: "in-4", targetColonyId: OWN }, // no verdict applied — counts nowhere
        { raidId: "in-5", targetColonyId: OTHER, verdictAppliedAt: 8, won: true }, // not my ground
      ],
    },
    vehicleFits: {
      buggy: { gunKind: null, tier: 0, rack: [], hazardDuty: null, driverId: PILOT_ID, presets: {} },
      ship: { gunKind: null, tier: 0, rack: [], hazardDuty: null, pilotId: null, presets: {} },
      keeperAsks: { buggy: 1, ship: 0 },
      keeperLog: [
        { at: 1, vehicle: "buggy", heroId: PILOT_ID, stage: "ask", askNumber: 1, detail: "SECRETDETAIL rack short" },
        { at: 2, vehicle: "buggy", heroId: PILOT_ID, stage: "ask", askNumber: 2, detail: "SECRETDETAIL again" },
        { at: 3, vehicle: "buggy", heroId: PILOT_ID, stage: "draw", detail: "Drew from stocks: SECRETDRAW", items: [{ type: "resource", id: "hazmat", qty: 77 }] },
        { at: 4, vehicle: "ship", heroId: null, stage: "ask", askNumber: 1, detail: "keeperless post" },
      ],
    },
    resources: { supplies: 777777, embers: 424242 },
  } as unknown as GameState;
  return { st, pilotName: pilot.name };
}

describe("player record — the real counters", () => {
  test("a seeded kill BY SHIP shows under by-ship, hero line and colony roll-up alike", () => {
    const view = playerRecordView(seededState(), ctxFor(seededState()));
    expect(view.hunter.total).toEqual({ total: 3, byShip: 1, onFoot: 2, other: 0 });
    expect(view.heroes).toHaveLength(1);
    expect(view.heroes[0].hunter.byShip).toBe(1);
    expect(view.heroes[0].hunter.onFoot).toBe(2);
    // Tier math rides the Hunter pencils: 3 kills, first tier at 5.
    expect(view.hunter.tierLabel).toBeNull();
    expect(view.hunter.nextTierAt).toBe(5);
    expect(view.hunter.killsToNextTier).toBe(2);
    expect(view.hunter.statusName).toBe("Hunter");
  });

  test("kill ranks read as count + bonus; the war book counts reports", () => {
    const view = playerRecordView(seededState(), ctxFor(seededState()));
    expect(view.killRanksTotal).toBe(2);
    expect(view.heroes[0].killRanks).toBe(2);
    expect(view.heroes[0].killRankBonusPct).toBe(5);
    expect(view.war.battlesFought).toBe(3);
    expect(view.war.battlesWon).toBe(1);
    expect(view.war.arena).toEqual({ bouts: 4, wins: 2, losses: 1, draws: 1, stakesWins: 1, stakesLosses: 0 });
  });

  test("milestones, the rewards trail, devotion, relic counts, works", () => {
    const view = playerRecordView(seededState(), ctxFor(seededState()));
    expect(view.milestones).toEqual({
      expeditionsCompleted: 4, techsResearched: 2, codicesEarned: 7, deedsCompleted: 1, breakthroughs: 1,
    });
    expect(view.rewardsTrail.entriesKept).toBe(3);
    expect(view.rewardsTrail.totalEmbers).toBe(50);
    expect(view.rewardsTrail.byReason).toEqual([
      { reason: "exploration", count: 1, embers: 28 },
      { reason: "checkin", count: 2, embers: 22 },
    ]);
    expect(view.devotion.total).toBe(55);
    expect(view.devotion.streak).toBe(3);
    expect(view.devotion.oraclesMet).toBe(1);
    expect(view.devotion.oraclesTotal).toBe(ORACLE_IDS.length);
    expect(view.devotion.metOracleIds).toEqual([ORACLE_IDS[0]]);
    expect(view.relics).toEqual({ held: 2, named: 1, read: 1 });
    expect(view.works).toEqual({ weaponsBuilt: 9, satellitesRestored: 1 });
    expect(view.standing.score).toBeGreaterThan(0);
    expect(view.standing.rank).toBe(1);
  });
});

describe("player record — the catch-up books (vehicles, raids, keepers)", () => {
  test("a pilot-only hero earns a hero line: pilot XP + level off the game's own curve", () => {
    const { st, pilotName } = veteranState();
    const view = playerRecordView(st, ctxFor(st));
    expect(view.heroes).toHaveLength(1);
    expect(view.heroes[0].heroName).toBe(pilotName);
    expect(view.heroes[0].hunter.total).toBe(0);
    const prog = pilotProgressOf(st, PILOT_ID);
    expect(view.heroes[0].pilotXp).toBe(1234);
    expect(view.heroes[0].pilotLevel).toBe(prog.level);
    expect(view.heroes[0].pilotNextLevelAt).toBe(prog.nextLevelAt);
    expect(view.heroes[0].pilotToNext).toBe(prog.toNext);
    expect(prog.level).toBeGreaterThan(1); // 1,234 XP is a flown pilot, not a seat-warmer
  });

  test("raid verdicts count outcomes — led and weathered — and nothing else on the map", () => {
    const { st } = veteranState();
    const view = playerRecordView(st, ctxFor(st));
    expect(view.raids).toEqual({ led: 2, ledWon: 1, ledLost: 1, weathered: 3, held: 2, overrun: 1 });
  });

  test("the keeper book counts asks and draws from the kept log, and names the keeper on duty", () => {
    const { st, pilotName } = veteranState();
    const view = playerRecordView(st, ctxFor(st));
    expect(view.keepers.logKept).toBe(4);
    expect(view.keepers.asks).toBe(3);
    expect(view.keepers.draws).toBe(1);
    expect(view.keepers.byVehicle).toEqual([
      { vehicle: "buggy", asks: 2, draws: 1 },
      { vehicle: "ship", asks: 1, draws: 0 },
    ]);
    expect(view.keepers.onDuty).toEqual([{ vehicle: "buggy", heroName: pilotName }]);
  });
});

describe("player record — privacy (the depot is the holder's alone)", () => {
  const FORBIDDEN_KEYS = [
    "resources", "supplies", "depot", "chipsets", "alloys", "plasma", "hazmat",
    "position", "positions", "troops", "killRankPairs", "revelationCounters",
    "currency", "timeTokenLedger", "hidden", "readings", "purse", "dust",
    "attributes", "xp", "unclaimedRewards",
    // The catch-up sections' raw books (Nov 6 2026, second pass): the
    // map's verdict records carry loot + loss figures; the keeper log
    // carries detail lines + drawn items. None may ride the record.
    "lootTaken", "attackerLosses", "defenderLosses", "defenderLossesApplied",
    "detail", "items", "keeperLog", "worldMap", "vehicleFits", "pilotSkills",
    "suppliesInvested",
  ];
  function allKeys(v: unknown, out: Set<string>): Set<string> {
    if (Array.isArray(v)) v.forEach((x) => allKeys(x, out));
    else if (v && typeof v === "object") {
      for (const k of Object.keys(v)) { out.add(k); allKeys((v as Record<string, unknown>)[k], out); }
    }
    return out;
  }
  test("no forbidden key exists anywhere in the payload; seeded secrets never surface", () => {
    const view = playerRecordView(seededState(), ctxFor(seededState()));
    const keys = allKeys(view, new Set());
    for (const f of FORBIDDEN_KEYS) expect(keys.has(f)).toBe(false);
    const json = JSON.stringify(view);
    // NOTE: `.includes` + toBe, never expect(string).toContain — in this
    // tree's typecheck config the Matchers type lacks toContain, so every
    // use adds TS2339 debt and fails the guard (field-logged Nov 6 2026).
    expect(json.includes("777777")).toBe(false); // supplies balance
    expect(json.includes("424242")).toBe(false); // embers balance
    expect(json.includes("31337")).toBe(false); // revelation counter
    expect(json.includes("SECRETATTR")).toBe(false); // relic attribute internals
    expect(json.includes(OTHER)).toBe(false); // the kill-rank pair's victim colony
    expect(json.includes("azazel-3")).toBe(false); // the pair's victim hero
    expect(json.includes("Ice Cold Steel")).toBe(false); // a relic NAME (counts only)
  });

  test("the catch-up books leak nothing: no loot, no losses, no keeper detail, no drawn items", () => {
    const { st } = veteranState();
    const view = playerRecordView(st, ctxFor(st));
    const keys = allKeys(view, new Set());
    for (const f of FORBIDDEN_KEYS) expect(keys.has(f)).toBe(false);
    const json = JSON.stringify(view);
    expect(json.includes("999999")).toBe(false); // raid loot taken (embers)
    expect(json.includes("888888")).toBe(false); // raid loot taken (supplies)
    expect(json.includes("4321")).toBe(false); // defender losses applied
    expect(json.includes("6543")).toBe(false); // defender losses on the party record
    expect(json.includes("SECRETDETAIL")).toBe(false); // keeper log detail lines
    expect(json.includes("SECRETDRAW")).toBe(false); // the draw's detail line
    expect(json.includes("hazmat")).toBe(false); // a drawn item's id (store stock)
  });
});

describe("player record — parity + honesty", () => {
  test("the same state yields the identical record on every call (one record, two doors)", () => {
    const st = seededState();
    const a = playerRecordView(st, ctxFor(st));
    const b = playerRecordView(st, ctxFor(st));
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  test("an empty book reads as zeros — no invented rows, no throw", () => {
    const blank = { gameId: "colony-blank", playerName: "", race: null, createdAt: 0 } as unknown as GameState;
    const view = playerRecordView(blank, { entry: null, rank: null, totalColonies: 0, arena: null, arenaSeason: "s1" });
    expect(view.hunter.total.total).toBe(0);
    expect(view.heroes).toEqual([]);
    expect(view.killRanksTotal).toBe(0);
    expect(view.rewardsTrail.byReason).toEqual([]);
    expect(view.relics).toEqual({ held: 0, named: 0, read: 0 });
    expect(view.standing.score).toBe(0);
    expect(view.raids).toEqual({ led: 0, ledWon: 0, ledLost: 0, weathered: 0, held: 0, overrun: 0 });
    expect(view.keepers.logKept).toBe(0);
    expect(view.keepers.asks).toBe(0);
    expect(view.keepers.draws).toBe(0);
    expect(view.keepers.onDuty).toEqual([]);
  });

  test("directory rows are presence-grade: identity + score only", () => {
    const rows = recordDirectoryFromRanking(contributionRanking([seededState()]));
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["colonyId", "colonyName", "foundedAt", "race", "score"]);
  });
});
