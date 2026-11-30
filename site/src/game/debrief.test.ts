// debrief.test.ts — THE DAILY DEBRIEF (owner 2026-10-22).
//
// The pins that matter: the record rolls on the game's own day
// (beside the devotion roll), per-day window state resets on the
// roll; the inaugural roll has watched no night (standing only, no
// overnight delta); actions refuse a stale day and unknown messages;
// the digest speaks ONLY from derivable state — expedition returns
// by completedAt, research/study finishes by their derived finish,
// battles by result.endedAt, bunker movement only against a watched
// baseline; unposted fields send no message; the Oracle's checkup
// omits the population line when no population was read; and the
// offer decision offers a fresh day at once but makes an answered
// window wait out the full inactivity threshold.
import { describe, expect, test } from "bun:test";
import {
  applyDebriefAction,
  buildDebriefDigest,
  countBunkers,
  debriefDayStartMs,
  debriefShouldOffer,
  ensureDebrief,
  hallReadoutLines,
  rollDebriefDay,
  type DebriefBoard,
  type HallRecord,
} from "./debrief";
import { assignFieldHero, escortCandidates } from "./escort";
import { prologueState } from "./prologue/prologue-engine";
import type { GameState } from "./types";
import { emptyVehicleLoadouts, rackReadiness } from "./vehicle-loadouts";

const DAY1 = Date.UTC(2026, 9, 22, 12, 0, 0); // 2026-10-22 12:00 UTC — inside game day 2026-10-22 (turns 10:00 UTC)
const DAY1_LATE = Date.UTC(2026, 9, 22, 20, 0, 0);
const DAY2 = Date.UTC(2026, 9, 23, 12, 0, 0); // the next game day
const DAY_START = Date.UTC(2026, 9, 22, 10, 0, 0); // the reset hour — game day 2026-10-22 begins here

function state(now = DAY1): GameState {
  return prologueState(now, "watchers");
}

function postHero(st: GameState, field: "helm" | "exploration" | "barracks" | "sanctuary" | "lab" | "beachhead") {
  const cand = escortCandidates(st)[0];
  if (!cand) throw new Error("fixture needs a hero");
  const res = assignFieldHero(st, field, cand.id);
  if (!res.ok) throw new Error("posting failed");
  return cand;
}

function bunker(colonyId: string | null, conversion?: { by: string; defender?: string }) {
  return {
    id: `bk-${Math.random()}`,
    sectorId: "sec-1",
    x: 0.5,
    y: 0.5,
    depth: "line",
    controller: colonyId ? { colonyId, colonyName: colonyId, worldId: "w" } : null,
    garrison: null,
    conversion: conversion
      ? {
          by: { colonyId: conversion.by, colonyName: conversion.by, worldId: "w" },
          defender: { colonyId: conversion.defender ?? "", colonyName: "", worldId: "w" },
          startedAt: DAY1,
          progressMs: 0,
          durationMs: 1000,
          crew: null,
          defenderForce: null,
        }
      : null,
  } as never;
}

function beachhead(st: GameState, bunkers: never[]) {
  st.beachheads = [{ id: "bh-1", name: "First Strip", worldId: "w", sectors: [], bunkers, createdAt: DAY1 } as never];
}

describe("the day roll", () => {
  test("rolls on the game's day; the inaugural roll watched no night", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const d = ensureDebrief(st);
    expect(d.dayKey).toBe("2026-10-22");
    expect(d.baselineWatched).toBe(false);
    expect(d.dismissed).toBe(false);
  });

  test("a same-day roll is a no-op; the next day resets the window and watches", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    applyDebriefAction(st, "dismiss", null, DAY1);
    applyDebriefAction(st, "check", "oracle", DAY1);
    rollDebriefDay(st, DAY1_LATE);
    expect(ensureDebrief(st).dismissed).toBe(true); // untouched same-day
    rollDebriefDay(st, DAY2);
    const d = ensureDebrief(st);
    expect(d.dayKey).toBe("2026-10-23");
    expect(d.dismissed).toBe(false);
    expect(d.checked).toEqual([]);
    expect(d.takenAt).toBe(null);
    expect(d.baselineWatched).toBe(true);
  });

  test("day start math is the reset hour of the key", () => {
    expect(debriefDayStartMs("2026-10-22")).toBe(DAY_START);
  });
});

describe("the window's actions", () => {
  test("take, later, dismiss, check and uncheck land on the record", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    expect(applyDebriefAction(st, "later", null, DAY1).ok).toBe(true);
    expect(ensureDebrief(st).snoozedAt).toBe(DAY1);
    expect(applyDebriefAction(st, "take", null, DAY1).ok).toBe(true);
    expect(ensureDebrief(st).takenAt).toBe(DAY1);
    expect(ensureDebrief(st).snoozedAt).toBe(null);
    expect(applyDebriefAction(st, "check", "helm", DAY1).ok).toBe(true);
    expect(ensureDebrief(st).checked).toEqual(["helm"]);
    expect(applyDebriefAction(st, "uncheck", "helm", DAY1).ok).toBe(true);
    expect(ensureDebrief(st).checked).toEqual([]);
    expect(applyDebriefAction(st, "dismiss", null, DAY1).ok).toBe(true);
    expect(ensureDebrief(st).dismissed).toBe(true);
  });

  test("a stale day and an unknown message are refused", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    expect(applyDebriefAction(st, "take", null, DAY2).ok).toBe(false);
    expect(applyDebriefAction(st, "check", "nonsense", DAY1).ok).toBe(false);
  });
});

describe("the Oracle's checkup", () => {
  test("speaks first, names her world Oracle, and only claims what it read", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    st.chorusAttention = 10;
    const digest = buildDebriefDigest(st, { now: DAY1, population: 14 });
    expect(digest[0].id).toBe("oracle");
    expect(digest[0].speakerKind).toBe("oracle");
    const keys = digest[0].lines.map((l) => l.key);
    expect(keys.includes("debrief.oracle.population")).toBe(true);
    expect(digest[0].lines.find((l) => l.key === "debrief.oracle.population")?.params?.count).toBe("14");
    expect(keys.includes("debrief.oracle.noInbound")).toBe(true);
    expect(keys.includes("debrief.oracle.shieldRest")).toBe(true);
    // Without a population read, the line is absent — never invented.
    const noPop = buildDebriefDigest(st, { now: DAY1 });
    expect(noPop[0].lines.map((l) => l.key).includes("debrief.oracle.population")).toBe(false);
  });

  test("an inbound raid raises the shield word", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    st.chorusAttention = 5;
    st.worldMap = {
      ...(st.worldMap ?? ({} as never)),
      incomingRaids: [{ raidId: "r1", resolved: false }, { raidId: "r2", resolved: true }],
    } as never;
    const digest = buildDebriefDigest(st, { now: DAY1 });
    const keys = digest[0].lines.map((l) => l.key);
    expect(keys.includes("debrief.oracle.inbound")).toBe(true);
    expect(digest[0].lines.find((l) => l.key === "debrief.oracle.inbound")?.params?.count).toBe("1");
    expect(keys.includes("debrief.oracle.shieldUp")).toBe(true);
  });
});

describe("the Escorts' check-ins", () => {
  test("an unposted field sends no message — no man, no report", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const digest = buildDebriefDigest(st, { now: DAY1 });
    expect(digest.map((m) => m.id)).toEqual(["oracle", "logistics"]);
  });

  test("the helm reports the night's battles by their end stamps, and the still-fighting", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const hero = postHero(st, "helm");
    st.battles = [
      { id: "b1", zoneId: "z1", zoneName: "Ashen Flats", status: "resolved", result: { outcome: "attacker_victory", endedAt: DAY_START + 3_600_000 } },
      { id: "b2", zoneId: "z2", zoneName: "Old Front", status: "resolved", result: { outcome: "defender_victory", endedAt: DAY_START - 3_600_000 } }, // yesterday
      { id: "b3", zoneId: "z3", zoneName: "The Rim", status: "active", result: null },
    ] as never;
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    const helm = digest.find((m) => m.id === "helm");
    expect(helm?.speakerName).toBe(hero.name);
    expect(helm?.field).toBe("helm");
    const keys = helm!.lines.map((l) => l.key);
    expect(keys).toEqual(["debrief.helm.battleAttacker", "debrief.helm.stillFighting"]);
    expect(helm!.lines[0].params?.zone).toBe("Ashen Flats");
  });

  test("exploration reports returns by completedAt, finishes by derivation, and the still-out", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    postHero(st, "exploration");
    st.expeditions = [
      { id: "e1", status: "complete", completedAt: DAY_START + 7_200_000 },
      { id: "e2", status: "complete", completedAt: DAY_START - 7_200_000 }, // yesterday
      { id: "e3", status: "out" },
    ] as never;
    st.researchJobs = [
      // derived finish: DAY_START -1h + 2h = DAY_START +1h → in the window
      { id: "j1", techId: "w1", status: "complete", startedAt: DAY_START - 3_600_000, durationMs: 7_200_000, timeTokenMs: 0 },
      { id: "j2", techId: "w2", status: "researching", startedAt: DAY_START, durationMs: 86_400_000, timeTokenMs: 0 },
    ] as never;
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    const exp = digest.find((m) => m.id === "exploration");
    const keys = exp!.lines.map((l) => l.key);
    expect(keys.includes("debrief.explore.teamsHome")).toBe(true);
    expect(exp!.lines.find((l) => l.key === "debrief.explore.teamsHome")?.params?.count).toBe("1");
    expect(keys.includes("debrief.explore.researchDone")).toBe(true);
    expect(keys.includes("debrief.explore.teamsOut")).toBe(true);
    expect(keys.includes("debrief.explore.researching")).toBe(true);
  });

  test("a field with nothing to report says so in one line", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    postHero(st, "helm");
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    expect(digest.find((m) => m.id === "helm")!.lines.map((l) => l.key)).toEqual(["debrief.helm.quiet"]);
  });
});

describe("the logistics report", () => {
  test("standing counts by holder; overnight deltas only against a watched baseline", () => {
    const st = state();
    const own = st.gameId ?? "";
    beachhead(st, [bunker(own), bunker(own), bunker("chorus"), bunker(null)]);
    expect(countBunkers(st)).toEqual({ own: 2, chorus: 1, other: 0, empty: 1 });
    // Day 1: the inaugural roll watched nothing → standing only.
    rollDebriefDay(st, DAY1);
    let digest = buildDebriefDigest(st, { now: DAY1_LATE });
    let logi = digest.find((m) => m.id === "logistics")!;
    expect(logi.lines.map((l) => l.key)).toEqual(["debrief.logi.standing"]);
    // Day 2: baseline = the front as day 2 began (2 own). The night
    // takes one (now 1 own, chorus 2) → lost 1, no claimed line.
    rollDebriefDay(st, DAY2);
    beachhead(st, [bunker(own), bunker("chorus"), bunker("chorus"), bunker(null)]);
    digest = buildDebriefDigest(st, { now: DAY2 });
    logi = digest.find((m) => m.id === "logistics")!;
    const keys = logi.lines.map((l) => l.key);
    expect(keys.includes("debrief.logi.lost")).toBe(true);
    expect(logi.lines.find((l) => l.key === "debrief.logi.lost")?.params?.count).toBe("1");
    expect(keys.includes("debrief.logi.claimed")).toBe(false);
  });

  test("present conversions read as losing and pressing", () => {
    const st = state();
    const own = st.gameId ?? "";
    beachhead(st, [
      bunker(own, { by: "chorus" }), // ours, being taken → losing
      bunker("chorus", { by: own }), // theirs, we are converting → pressing
    ]);
    rollDebriefDay(st, DAY1);
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    const logi = digest.find((m) => m.id === "logistics")!;
    const keys = logi.lines.map((l) => l.key);
    expect(keys.includes("debrief.logi.losing")).toBe(true);
    expect(keys.includes("debrief.logi.pressing")).toBe(true);
  });
});

describe("the Oracle's Hall readout", () => {
  const boardRow = (over: Partial<DebriefBoard["leaders"][number]> = {}) => ({
    colonyName: "Ashen Crown",
    score: 900,
    expeditions: 2,
    deeds: 12,
    codices: 3,
    techs: 5,
    foundedAt: DAY_START - 30 * 86_400_000, // an old colony
    ...over,
  });

  test("rides inside HER message — and an empty Hall is quiet in one line", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const digest = buildDebriefDigest(st, { now: DAY1 });
    // Still exactly the oracle + logistics messages: the readout is
    // lines in hers, not a message of its own.
    expect(digest.map((m) => m.id)).toEqual(["oracle", "logistics"]);
    const keys = digest[0].lines.map((l) => l.key);
    expect(keys.includes("debrief.hall.readout")).toBe(true);
    expect(keys.includes("debrief.hall.quiet")).toBe(true);
    // No board read → no board lines, never an invented leader.
    expect(keys.includes("debrief.hall.leader")).toBe(false);
    expect(keys.includes("debrief.hall.youStand")).toBe(false);
  });

  test("a played Book and a led ladder are announced from the Hall's own record", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const record: HallRecord = {
      book: [
        { id: "g1", week: 1, gameName: "Hero Wars", bannerId: "the-legends-standard", topThree: ["Mara", "Ilya", "Tove"], winner: "Mara" },
        { id: "g2", week: 2, gameName: "The Proving Shore", bannerId: "planted-in-enemy-soil", topThree: ["Ilya", "Mara", "Ren"], winner: "Ilya" },
      ],
      ladder: [
        { player: "Ilya", planet: "The Ashen Wastes", points: 21 },
        { player: "Mara", planet: "The Ashen Wastes", points: 18 },
      ],
    };
    const lines = hallReadoutLines(st, { now: DAY1 }, DAY_START, "Cinder", record);
    const keys = lines.map((l) => l.key);
    expect(keys.includes("debrief.hall.quiet")).toBe(false);
    // The LATEST game in the Book — announcer depth, not play-by-play.
    const won = lines.find((l) => l.key === "debrief.hall.gameWon");
    expect(won?.params).toEqual({ winner: "Ilya", game: "The Proving Shore" });
    const lead = lines.find((l) => l.key === "debrief.hall.seasonLeader");
    expect(lead?.params).toEqual({ player: "Ilya" });
  });

  test("the board names who's ahead, what the lead is built on, and where you stand", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const board: DebriefBoard = {
      leaders: [boardRow(), boardRow({ colonyName: "Second Shore", score: 400 })],
      me: { rank: 3, colonyName: st.playerName ?? "", total: 14 },
    };
    const digest = buildDebriefDigest(st, { now: DAY1, board });
    const lines = digest[0].lines;
    const leader = lines.find((l) => l.key === "debrief.hall.leader");
    expect(leader?.params).toEqual({ name: "Ashen Crown", score: "900" });
    // Deeds (12) are the leader's largest composition — aggregate only.
    const built = lines.find((l) => l.key === "debrief.hall.leadDeeds");
    expect(built?.params).toEqual({ count: "12" });
    const stand = lines.find((l) => l.key === "debrief.hall.youStand");
    expect(stand?.params).toEqual({ rank: "3", total: "14" });
    // The board's leader IS announced even when the Hall is quiet —
    // and the reader leading the board gets no "you stand" echo.
    const mine: DebriefBoard = {
      leaders: [boardRow({ colonyName: st.playerName ?? "", score: 950 })],
      me: { rank: 1, colonyName: st.playerName ?? "", total: 14 },
    };
    const keys2 = buildDebriefDigest(st, { now: DAY1, board: mine })[0].lines.map((l) => l.key);
    expect(keys2.includes("debrief.hall.leader")).toBe(true);
    expect(keys2.includes("debrief.hall.youStand")).toBe(false);
  });

  test("new colonies are named from the board's rows — the day before and overnight only", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    const board: DebriefBoard = {
      leaders: [
        boardRow(),
        boardRow({ colonyName: "Night Founding", score: 40, foundedAt: DAY_START - 3_600_000 }), // last night
        boardRow({ colonyName: "Old Rising", score: 30, foundedAt: DAY_START - 3 * 86_400_000 }), // three days back — not news
        boardRow({ colonyName: st.playerName ?? "", score: 20, foundedAt: DAY_START - 1_800_000 }), // the reader's own — never announced
      ],
      me: { rank: 4, colonyName: st.playerName ?? "", total: 14 },
    };
    const lines = buildDebriefDigest(st, { now: DAY1, board })[0].lines;
    const arrivals = lines.filter((l) => l.key === "debrief.hall.newColony");
    expect(arrivals.map((l) => l.params?.name)).toEqual(["Night Founding"]);
  });

  test("heroes granted in the night are announced by name; yesterday's and ungranted deeds are not", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    st.heroDeeds = [
      { deedId: "hero_climax_3", heroId: "gadreel", grant: true, at: DAY_START + 3_600_000, evidence: "test" },
      { deedId: "hero_march_5", heroId: "enki", grant: true, at: DAY_START - 3_600_000, evidence: "test" }, // yesterday — was yesterday's news
      { deedId: "hero_haul_10", heroId: "keeper-mend", grant: false, at: DAY_START + 3_600_000, evidence: "test" }, // a completion, not a grant
      { deedId: "hero_first_breach", heroId: null, grant: true, at: DAY_START + 3_600_000, evidence: "test" }, // names nobody — stays in the Hall
    ] as never;
    const lines = buildDebriefDigest(st, { now: DAY1_LATE })[0].lines;
    const earned = lines.filter((l) => l.key === "debrief.hall.heroEarned");
    expect(earned.map((l) => l.params?.heroId)).toEqual(["gadreel"]);
  });

  test("with a raid inbound she touches the war in headlines and points at logistics", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    st.worldMap = {
      ...(st.worldMap ?? ({} as never)),
      incomingRaids: [{ raidId: "r1", resolved: false }],
    } as never;
    const keys = buildDebriefDigest(st, { now: DAY1 })[0].lines.map((l) => l.key);
    expect(keys.includes("debrief.oracle.askLogistics")).toBe(true);
    // No raid → no pointer: she does not route what isn't there.
    const st2 = state();
    rollDebriefDay(st2, DAY1);
    const keys2 = buildDebriefDigest(st2, { now: DAY1 })[0].lines.map((l) => l.key);
    expect(keys2.includes("debrief.oracle.askLogistics")).toBe(false);
  });
});

describe("the offer decision", () => {
  const base = {
    dayMatches: true,
    dismissed: false,
    taken: false,
    snoozed: false,
    complete: false,
    idleMs: 0,
    idleThresholdMs: 30 * 60_000,
    doorDone: true,
  };
  test("a fresh day offers at once", () => {
    expect(debriefShouldOffer(base)).toBe(true);
  });
  test("the door holds the offer until the first fight is behind the founder (spec D3)", () => {
    expect(debriefShouldOffer({ ...base, doorDone: false })).toBe(false);
    expect(debriefShouldOffer({ ...base, doorDone: false, taken: true, idleMs: 31 * 60_000 })).toBe(false);
  });
  test("dismissed, complete, or a wrong day hides it for the day", () => {
    expect(debriefShouldOffer({ ...base, dismissed: true })).toBe(false);
    expect(debriefShouldOffer({ ...base, complete: true, taken: true })).toBe(false);
    expect(debriefShouldOffer({ ...base, dayMatches: false })).toBe(false);
  });
  test("an answered window waits out the full inactivity threshold", () => {
    expect(debriefShouldOffer({ ...base, snoozed: true, idleMs: 29 * 60_000 })).toBe(false);
    expect(debriefShouldOffer({ ...base, snoozed: true, idleMs: 30 * 60_000 })).toBe(true);
    expect(debriefShouldOffer({ ...base, taken: true, idleMs: 5 * 60_000 })).toBe(false);
    expect(debriefShouldOffer({ ...base, taken: true, idleMs: 31 * 60_000 })).toBe(true);
  });
});

describe("the Barracks check-in (merge reconciliation)", () => {
  test("a posted Barracks hero reports: seasoning diffed honestly, formations counted, the queue named", () => {
    const st = state();
    rollDebriefDay(st, DAY1); // day 1: nobody posted — the inaugural roll
    const hero = postHero(st, "barracks");
    st.barracksHero = { trainXp: { [hero.id]: 30 } };
    rollDebriefDay(st, DAY2); // day 2 opens: baseline = holder + 30 XP, watched
    st.barracksHero = { trainXp: { [hero.id]: 55 } }; // the day's work so far
    st.formations = {
      formations: [{ createdAt: DAY2 }, { createdAt: DAY1 }],
      seq: 2,
    } as never;
    st.troops = {
      home: { roster: { cohorts: [] }, musterQueue: [{ id: "m1", type: "reaver", tier: 1, count: 12, startedAt: DAY2, completesAt: DAY2 + 600_000 }] },
    } as never;
    const digest = buildDebriefDigest(st, { now: DAY2 + 3_600_000 });
    const msg = digest.find((m) => m.id === "barracks");
    expect(msg).toBeDefined();
    expect(msg!.speakerName).toBe(hero.name);
    // Respond rides the message: field + heroId are the address.
    expect(msg!.field).toBe("barracks");
    expect(msg!.heroId).toBe(hero.id);
    const keys = msg!.lines.map((l) => l.key);
    expect(keys.includes("debrief.barracks.seasoned")).toBe(true);
    expect(msg!.lines.find((l) => l.key === "debrief.barracks.seasoned")?.params?.xp).toBe("25");
    expect(msg!.lines.find((l) => l.key === "debrief.barracks.formations")?.params?.count).toBe("1");
    expect(keys.includes("debrief.barracks.dreamProgress")).toBe(true);
    expect(msg!.lines.find((l) => l.key === "debrief.barracks.stillTraining")?.params?.troops).toBe("12");
    // Order in the digest: oracle, the fields in registry order, logistics.
    expect(digest.map((m) => m.id)).toEqual(["oracle", "barracks", "logistics"]);
  });

  test("no watched night, no claimed seasoning — the inaugural day reports standing only", () => {
    const st = state();
    const hero = postHero(st, "barracks");
    st.barracksHero = { trainXp: { [hero.id]: 90 } };
    rollDebriefDay(st, DAY1); // inaugural roll: baselineWatched = false
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    const msg = digest.find((m) => m.id === "barracks");
    expect(msg).toBeDefined();
    const keys = msg!.lines.map((l) => l.key);
    expect(keys.includes("debrief.barracks.seasoned")).toBe(false);
    expect(keys.includes("debrief.barracks.dreamProgress")).toBe(true);
    expect(msg!.lines.find((l) => l.key === "debrief.barracks.dreamProgress")?.params?.xp).toBe("90");
  });

  test("a seasoned holder past the bar reports the Dream standing ready", () => {
    const st = state();
    const hero = postHero(st, "barracks");
    st.barracksHero = { trainXp: { [hero.id]: 500 } };
    rollDebriefDay(st, DAY1);
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    const keys = digest.find((m) => m.id === "barracks")!.lines.map((l) => l.key);
    expect(keys.includes("debrief.barracks.dreamReady")).toBe(true);
  });
});

describe("the Sanctuary check-in (Sanctuary merge)", () => {
  function house(keeperXp: Record<string, number>, healedTotal: number, extra: Record<string, unknown> = {}) {
    return {
      keeperXp,
      research: { keeper: 0, speed: 0, cost: 0, capacity: 0 },
      researchJob: null,
      jobs: [],
      healedTotal,
      seq: 1,
      ...extra,
    } as never;
  }

  test("a posted keeper reports: healed-overnight from the house tally, seasoning diffed honestly, a study landed, the ward named", () => {
    const st = state();
    rollDebriefDay(st, DAY1); // inaugural: nobody posted
    const hero = postHero(st, "sanctuary");
    st.sanctuary = house({ [hero.id]: 10 }, 4); // the house as day 2 turns
    rollDebriefDay(st, DAY2); // baseline: keeper + 10 XP, 4 healed, watched
    // The day's work so far: 3 more walked out whole, 15 more keeper
    // XP, Swift Hands landed, two men still under the roof.
    st.sanctuary = house({ [hero.id]: 25 }, 7, {
      research: { keeper: 0, speed: 1, cost: 0, capacity: 0 },
      jobs: [
        { id: "j1", cohortId: "c1", kind: "reaver", count: 2, cohort: null, startedAt: DAY2, completesAt: DAY2 + 600_000 },
      ],
    });
    const digest = buildDebriefDigest(st, { now: DAY2 + 3_600_000 });
    const msg = digest.find((m) => m.id === "sanctuary");
    expect(msg).toBeDefined();
    expect(msg!.speakerName).toBe(hero.name);
    // Respond rides the message: field + heroId are the address.
    expect(msg!.field).toBe("sanctuary");
    expect(msg!.heroId).toBe(hero.id);
    expect(msg!.lines.find((l) => l.key === "debrief.sanctuary.healed")?.params?.count).toBe("3");
    expect(msg!.lines.find((l) => l.key === "debrief.sanctuary.seasoned")?.params?.xp).toBe("15");
    const study = msg!.lines.find((l) => l.key === "debrief.sanctuary.studyDone");
    expect(study?.params?.lineId).toBe("speed");
    expect(study?.params?.level).toBe("1");
    const ward = msg!.lines.find((l) => l.key === "debrief.sanctuary.stillHealing");
    expect(ward?.params?.count).toBe("2");
    expect(ward?.params?.free).toBe("18");
    // The check-off accepts the new message id.
    expect(applyDebriefAction(st, "check", "sanctuary", DAY2 + 3_600_000).ok).toBe(true);
    expect(digest.map((m) => m.id)).toEqual(["oracle", "sanctuary", "logistics"]);
  });

  test("no watched night, no claimed healing — the inaugural day reads the quiet ward", () => {
    const st = state();
    const hero = postHero(st, "sanctuary");
    st.sanctuary = house({ [hero.id]: 40 }, 9);
    rollDebriefDay(st, DAY1); // inaugural roll: baselineWatched = false
    const digest = buildDebriefDigest(st, { now: DAY1_LATE });
    const msg = digest.find((m) => m.id === "sanctuary");
    expect(msg).toBeDefined();
    const keys = msg!.lines.map((l) => l.key);
    expect(keys.includes("debrief.sanctuary.healed")).toBe(false);
    expect(keys.includes("debrief.sanctuary.seasoned")).toBe(false);
    expect(keys).toEqual(["debrief.sanctuary.quiet"]);
  });

  test("a keeper who took the post mid-day claims no seasoning he did not earn at the roll", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    rollDebriefDay(st, DAY2); // baseline: no keeper posted (holderId null)
    const hero = postHero(st, "sanctuary"); // posted AFTER the roll
    st.sanctuary = house({ [hero.id]: 12 }, 3);
    const digest = buildDebriefDigest(st, { now: DAY2 + 3_600_000 });
    const msg = digest.find((m) => m.id === "sanctuary");
    expect(msg).toBeDefined();
    const keys = msg!.lines.map((l) => l.key);
    // The house tally still speaks (healed is the house's fact) —
    // but the personal seasoning delta does not.
    expect(keys.includes("debrief.sanctuary.healed")).toBe(true);
    expect(keys.includes("debrief.sanctuary.seasoned")).toBe(false);
  });
});

// ===========================================================================
// THE LAB CHECK-IN (fifth field, owner Oct 23 2026) — the keeper
// reports the house's work in the Exploration pattern: finished
// studies/research are the did, work still on the benches is the
// didn't, and an idle house reads its quiet. No baseline, no
// seasoning claim — the post has no track of its own yet.
// ===========================================================================

describe("the Lab check-in (fifth field)", () => {
  test("a posted keeper reports the bench still cooking, and the check-off takes the new id", () => {
    const st = state();
    rollDebriefDay(st, DAY1); // the record stands on today, so the check-off is not stale-day refused
    const hero = postHero(st, "lab");
    st.researchJobs = [
      { id: "job-lab-1", techId: "w2", leaderId: "ld-1", startedAt: DAY1 - 60_000, durationMs: 600_000, status: "researching", timeTokenMs: 0 },
    ];
    const digest = buildDebriefDigest(st, { now: DAY1 });
    const msg = digest.find((m) => m.id === "lab");
    expect(msg).toBeDefined();
    expect(msg!.speakerName).toBe(hero.name);
    expect(msg!.field).toBe("lab");
    expect(msg!.heroId).toBe(hero.id);
    expect(msg!.lines.find((l) => l.key === "debrief.lab.researching")?.params?.techId).toBe("w2");
    expect(applyDebriefAction(st, "check", "lab", DAY1).ok).toBe(true);
    expect(digest.map((m) => m.id)).toEqual(["oracle", "lab", "logistics"]);
  });

  test("finished work is the did; an idle house reads its quiet", () => {
    const st = state();
    postHero(st, "lab");
    st.studies = [
      { id: "study-lab-1", kind: "ember", startedAt: DAY_START - 30_000, durationMs: 60_000, status: "complete" },
    ];
    const digest = buildDebriefDigest(st, { now: DAY1 });
    const msg = digest.find((m) => m.id === "lab");
    expect(msg!.lines.find((l) => l.key === "debrief.lab.studyDone")?.params?.count).toBe("1");

    const idle = state();
    postHero(idle, "lab");
    const quietMsg = buildDebriefDigest(idle, { now: DAY1 }).find((m) => m.id === "lab");
    expect(quietMsg!.lines.map((l) => l.key)).toEqual(["debrief.lab.quiet"]);
  });

  test("no keeper posted — no Lab report, no placeholder", () => {
    const st = state();
    const digest = buildDebriefDigest(st, { now: DAY1 });
    expect(digest.find((m) => m.id === "lab")).toBeUndefined();
  });
});

// ===========================================================================
// THE BEACHHEAD CHECK-IN (sixth field, owner Oct 23 2026) — the
// commander reports the front: bunkers taken since the watched
// day-roll baseline are the did, bunkers held and columns still on
// the road are the standing, and an untouched front reads its quiet.
// ===========================================================================

describe("the Beachhead check-in (sixth field)", () => {
  test("a posted commander reports gains against the watched baseline, the standing, and the road", () => {
    const st = state();
    const own = st.gameId ?? "";
    const hero = postHero(st, "beachhead");
    beachhead(st, [bunker(own)]);
    rollDebriefDay(st, DAY1); // inaugural roll — watches nothing
    rollDebriefDay(st, DAY2); // day 2's baseline: 1 own bunker
    beachhead(st, [bunker(own), bunker(own), bunker(own), bunker("chorus")]);
    (st.beachheads![0] as { columns?: unknown }).columns = [
      { id: "col-1", owner: { colonyId: own, colonyName: own, worldId: "w" }, parts: [], toBunkerId: "bk", intent: "garrison", fromX: 0, fromY: 1, departAt: DAY2, arriveAt: DAY2 + 60_000 },
    ];
    const digest = buildDebriefDigest(st, { now: DAY2 });
    const msg = digest.find((m) => m.id === "beachhead");
    expect(msg).toBeDefined();
    expect(msg!.speakerName).toBe(hero.name);
    expect(msg!.field).toBe("beachhead");
    expect(msg!.heroId).toBe(hero.id);
    expect(msg!.lines.find((l) => l.key === "debrief.beachhead.gained")?.params?.count).toBe("2");
    expect(msg!.lines.find((l) => l.key === "debrief.beachhead.held")?.params?.count).toBe("3");
    expect(msg!.lines.find((l) => l.key === "debrief.beachhead.marching")?.params?.count).toBe("1");
    expect(applyDebriefAction(st, "check", "beachhead", DAY2).ok).toBe(true);
    expect(digest.map((m) => m.id)).toEqual(["oracle", "beachhead", "logistics"]);
  });

  test("an untouched front reads its quiet — no invented gains on an unwatched baseline", () => {
    const st = state();
    postHero(st, "beachhead");
    const digest = buildDebriefDigest(st, { now: DAY1 });
    const msg = digest.find((m) => m.id === "beachhead");
    expect(msg!.lines.map((l) => l.key)).toEqual(["debrief.beachhead.quiet"]);
  });

  test("no commander posted — no Beachhead report, no placeholder", () => {
    const st = state();
    const digest = buildDebriefDigest(st, { now: DAY1 });
    expect(digest.find((m) => m.id === "beachhead")).toBeUndefined();
  });
});

// ===========================================================================
// THE RACK REPORT (vehicle loadouts, Nov 6 2026): the digest renders
// the loadout module's own dailyRackReport — the debrief recomputes
// nothing — and the day roll is the keeper escalation's caller:
// one step on each watched day, renders never tick.
// ===========================================================================

const DAY3 = Date.UTC(2026, 9, 24, 12, 0, 0);
const DAY4 = Date.UTC(2026, 9, 25, 12, 0, 0);

/** A buggy entered into the loadout system: a Leader appointed her
 *  keeper-driver; stocked = her mechanics pack rides the rack. */
function crewedBuggy(st: GameState, opts: { stocked?: boolean; keeper?: boolean; stocks?: number } = {}) {
  const fits = emptyVehicleLoadouts();
  if (opts.keeper !== false) fits.buggy.driverId = st.leaders[0].id;
  if (opts.stocked) fits.buggy.rack = [{ type: "resource", id: "mechkit", qty: 1 }];
  st.vehicleFits = fits;
  st.resources.mechkit = opts.stocks ?? 2;
  return fits;
}

describe("the rack report", () => {
  test("no machine in service — no rack section at all", () => {
    const st = state();
    rollDebriefDay(st, DAY1);
    expect(buildDebriefDigest(st, { now: DAY1 }).find((m) => m.id === "racks")).toBeUndefined();
    // A pristine fit record (created, never used) changes nothing.
    st.vehicleFits = emptyVehicleLoadouts();
    expect(buildDebriefDigest(st, { now: DAY1 }).find((m) => m.id === "racks")).toBeUndefined();
  });

  test("a stocked machine reads RACKED, keeper named, no ledger lines", () => {
    const st = state();
    crewedBuggy(st, { stocked: true });
    rollDebriefDay(st, DAY1);
    const msg = buildDebriefDigest(st, { now: DAY1 }).find((m) => m.id === "racks");
    expect(msg).toBeDefined();
    expect(msg!.stationKey).toBe("debrief.racks.station");
    expect(msg!.lines[0].key).toBe("debrief.racks.racked");
    expect(msg!.lines[0].params?.vehicleId).toBe("buggy");
    expect(msg!.lines.some((l) => l.key === "debrief.racks.line")).toBe(false);
    const keeper = msg!.lines.find((l) => l.key === "debrief.racks.keeper");
    expect(keeper?.params?.keeper).toBe(st.leaders[0].name);
    expect(st.vehicleFits!.keeperLog.length).toBe(0);
  });

  test("a short machine spells NEED / HAVE / SHORT — the module's own numbers", () => {
    const st = state();
    crewedBuggy(st);
    rollDebriefDay(st, DAY1);
    const readiness = rackReadiness(st, "buggy");
    expect(readiness.status).toBe("missing");
    const msg = buildDebriefDigest(st, { now: DAY1 }).find((m) => m.id === "racks");
    expect(msg).toBeDefined();
    expect(msg!.lines[0].key).toBe("debrief.racks.missing");
    const ledger = msg!.lines.filter((l) => l.key === "debrief.racks.line");
    expect(ledger.length).toBe(readiness.missing.length);
    for (let i = 0; i < ledger.length; i++) {
      expect(ledger[i].params?.item).toBe(readiness.missing[i].label);
      expect(ledger[i].params?.need).toBe(String(readiness.missing[i].need));
      expect(ledger[i].params?.have).toBe(String(readiness.missing[i].have));
      expect(ledger[i].params?.short).toBe(String(readiness.missing[i].short));
    }
    expect(msg!.lines.some((l) => l.key === "vehicle.keeperNone")).toBe(false);
  });

  test("the roll ticks the keeper once a day — ask, ask, then he draws", () => {
    const st = state();
    crewedBuggy(st, { stocks: 2 });
    // The module sanitizes the fit record into a fresh object on
    // first touch — the record ON THE STATE is the truth to read.
    const live = () => st.vehicleFits!;
    // The inaugural roll watched no night: it ticks nothing.
    rollDebriefDay(st, DAY1);
    rollDebriefDay(st, DAY1_LATE);
    expect(live().keeperAsks.buggy).toBe(0);
    expect(live().keeperLog.length).toBe(0);
    // Day 2: ask 1. Same-day rolls and renders never re-ask.
    rollDebriefDay(st, DAY2);
    expect(live().keeperAsks.buggy).toBe(1);
    rollDebriefDay(st, DAY2 + 3_600_000);
    buildDebriefDigest(st, { now: DAY2 + 3_600_000 });
    buildDebriefDigest(st, { now: DAY2 + 3_600_000 });
    expect(live().keeperAsks.buggy).toBe(1);
    expect(live().keeperLog.length).toBe(1);
    const day2 = buildDebriefDigest(st, { now: DAY2 + 3_600_000 }).find((m) => m.id === "racks");
    expect(day2!.lines.find((l) => l.key === "debrief.racks.asked")?.params?.ask).toBe("1");
    expect(day2!.lines.find((l) => l.key === "vehicle.keeperAsks")?.params?.n).toBe("1");
    // Day 3: ask 2.
    rollDebriefDay(st, DAY3);
    expect(live().keeperAsks.buggy).toBe(2);
    // Day 4: he draws — stocks pay the shortfall, the rack is whole.
    rollDebriefDay(st, DAY4);
    expect(st.resources.mechkit).toBe(1);
    expect(live().buggy.rack.some((e) => e.type === "resource" && e.id === "mechkit" && e.qty === 1)).toBe(true);
    expect(live().keeperAsks.buggy).toBe(0);
    const draw = live().keeperLog.find((e) => e.stage === "draw");
    expect(draw?.at).toBe(DAY4);
    expect(draw?.items).toEqual([{ type: "resource", id: "mechkit", qty: 1 }]);
    const day4 = buildDebriefDigest(st, { now: DAY4 }).find((m) => m.id === "racks");
    expect(day4!.lines[0].key).toBe("debrief.racks.racked");
    const drew = day4!.lines.find((l) => l.key === "debrief.racks.drew");
    expect(drew?.params?.keeper).toBe(st.leaders[0].name);
    expect((drew?.params?.items ?? "").includes("Mechanics kit")).toBe(true);
    // Yesterday's asks are not re-reported today (windowed claims).
    expect(day4!.lines.some((l) => l.key === "debrief.racks.asked")).toBe(false);
  });

  test("a fitted machine with no keeper renders quietly and never ticks", () => {
    const st = state();
    const fits = emptyVehicleLoadouts();
    fits.buggy.gunKind = "thunder";
    st.vehicleFits = fits;
    rollDebriefDay(st, DAY1);
    rollDebriefDay(st, DAY2);
    rollDebriefDay(st, DAY3);
    expect(st.vehicleFits!.keeperAsks.buggy).toBe(0);
    expect(st.vehicleFits!.keeperLog.length).toBe(0);
    void fits;
    const msg = buildDebriefDigest(st, { now: DAY3 }).find((m) => m.id === "racks");
    expect(msg).toBeDefined();
    expect(msg!.lines.some((l) => l.key === "vehicle.keeperNone")).toBe(true);
    expect(msg!.lines.some((l) => l.key === "debrief.racks.keeper")).toBe(false);
  });

  test("the ship speaks for herself — hero keeper, buggy silent", () => {
    const st = state();
    const fits = emptyVehicleLoadouts();
    const hero = escortCandidates(st)[0];
    fits.ship.pilotId = hero.id;
    fits.ship.rack = [{ type: "resource", id: "mechkit", qty: 1 }];
    st.vehicleFits = fits;
    rollDebriefDay(st, DAY1);
    const msg = buildDebriefDigest(st, { now: DAY1 }).find((m) => m.id === "racks");
    expect(msg).toBeDefined();
    const status = msg!.lines.filter((l) => l.key === "debrief.racks.racked" || l.key === "debrief.racks.missing");
    expect(status.length).toBe(1);
    expect(status[0].params?.vehicleId).toBe("ship");
    expect(msg!.lines.find((l) => l.key === "debrief.racks.keeper")?.params?.keeper).toBe(hero.name);
  });

  test("the rack message checks off like any other", () => {
    const st = state();
    crewedBuggy(st, { stocked: true });
    rollDebriefDay(st, DAY1);
    expect(applyDebriefAction(st, "check", "racks", DAY1).ok).toBe(true);
    expect(ensureDebrief(st).checked.includes("racks")).toBe(true);
  });
});
