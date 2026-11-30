// Tests for THE REINFORCEMENT BIN (war/reinforcement-bin.ts) — the
// held pool, finished-troop routing, and the auto-fill judge in
// battle-engine.ts. Run: bun test src/game/war/reinforcement-bin.test.ts
import { describe, expect, test } from "bun:test";
import {
  binFillPostings,
  binSupplyFor,
  ensureReinforcementBin,
  moveGatheredToBin,
  pullSquadFromBin,
  routeMusteredToBin,
  sanitizeReinforcementBin,
  setBinDestination,
  setBinSupplyDefault,
  setBinWaypoint,
  squadsLost,
  stagePresetInBin,
  stageSquadInBin,
  stampBinSupplyChoice,
} from "./reinforcement-bin";
import { advanceBinReinforcements, createBattle } from "./battle-engine";
import { segmentsFor, stampRosterSegment } from "./roster-commit";
import {
  addCohort,
  availableWeight,
  commitWeight,
  emptyTroopHome,
} from "./troops";
import type { Battle, CommittedForce } from "./war-types";
import type { GameState } from "../types";

const T0 = 1_000_000;
const INTERVAL = 60_000;

function fakeState(): GameState {
  return {
    gameId: "my-colony",
    playerName: "Mine",
    troops: { home: emptyTroopHome(0), bands: [], history: [] },
    forwardBases: {},
    battles: [],
    log: [],
  } as unknown as GameState;
}

function force(side: "attacker" | "defender", colonyId: string, troops: number): CommittedForce {
  return { side, colonyId, colonyName: `${colonyId} colony`, heroSquad: [], weapons: [], troops, fobStage: 0 };
}

/** A battle where MY colony attacks with two 100-weight squads
 *  (stamped segments), final attacker toll 200, 100 tick intervals. */
function myBattle(st: GameState): Battle {
  const battle = createBattle(
    {
      zoneId: "test-zone",
      zoneName: "Test Zone",
      attacker: force("attacker", "my-colony", 200),
      defender: force("defender", "foe-colony", 200),
    },
    T0,
  );
  battle.durationMs = 100 * INTERVAL;
  battle.casualties.attacker = 200;
  stampRosterSegment(battle, "attacker", {
    id: "rc-a", kind: "maneuver", home: { kind: "home" }, weight: 100, tollsPaid: 0, committedAt: T0,
  });
  stampRosterSegment(battle, "attacker", {
    id: "rc-b", kind: "maneuver", home: { kind: "home" }, weight: 100, tollsPaid: 0, committedAt: T0,
  });
  st.battles.push(battle);
  return battle;
}

function stockAndStage(st: GameState, names: string[]): void {
  addCohort(st.troops!.home.roster, "bulwark", 400, 0);
  commitWeight(st.troops!.home.roster, 200); // the battle's own commitment
  for (const name of names) {
    const r = stageSquadInBin(st, { name, picks: [{ type: "bulwark", tier: 1, count: 50 }] }, T0);
    if (!r.ok) throw new Error(r.error);
  }
}

describe("sanitizeReinforcementBin", () => {
  test("empty and scarred shapes read as the default bin", () => {
    const d = sanitizeReinforcementBin(null);
    expect(d.supplyByDefault).toBe(true);
    expect(d.defaultDestination).toBe("garrison");
    expect(d.squads).toEqual([]);
    const scarred = sanitizeReinforcementBin({
      defaultDestination: "sideways",
      waypoint: { x: 9999, z: -9999 },
      squads: [null, { id: "x" }, { id: "ok", picks: [{ type: "bulwark", tier: 1, count: 5 }], weight: 5 }],
      gathered: [{ type: "dragon", tier: 1, count: 3 }, { type: "reaver", tier: 2, count: 4 }],
    });
    expect(scarred.defaultDestination).toBe("garrison");
    expect(scarred.waypoint).toEqual({ x: 260, z: -160 }); // clamped to the home field
    expect(scarred.squads.map((s) => s.id)).toEqual(["ok"]);
    expect(scarred.gathered).toEqual([{ type: "reaver", tier: 2, count: 4 }]);
  });
});

describe("staging", () => {
  test("staging locks real weight; pulling back releases it", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "bulwark", 100, 0);
    const r = stageSquadInBin(st, { name: "First", picks: [{ type: "bulwark", tier: 1, count: 40 }] }, T0);
    expect(r.ok).toBe(true);
    expect(st.troops!.home.roster.committedWeight).toBe(40);
    expect(availableWeight(st.troops!.home.roster)).toBe(60);
    const bin = ensureReinforcementBin(st);
    expect(bin.squads).toHaveLength(1);
    expect(pullSquadFromBin(st, bin.squads[0].id).ok).toBe(true);
    expect(st.troops!.home.roster.committedWeight).toBe(0);
    expect(ensureReinforcementBin(st).squads).toHaveLength(0);
  });

  test("a squad the garrison can only partly spare stages SHORT and says so", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "bulwark", 40, 0);
    const r = stageSquadInBin(st, { picks: [{ type: "bulwark", tier: 1, count: 60 }] }, T0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.squad.weight).toBe(40);
      expect(r.squad.picks).toEqual([{ type: "bulwark", tier: 1, count: 40 }]);
      expect(r.note).toContain("short");
    }
    // Nothing spare at all = a plain refusal, never a ghost squad.
    const r2 = stageSquadInBin(st, { picks: [{ type: "bulwark", tier: 1, count: 10 }] }, T0);
    expect(r2.ok).toBe(false);
  });

  test("the bin never double-books its own bodies", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "reaver", 30, 0);
    expect(stageSquadInBin(st, { picks: [{ type: "reaver", tier: 1, count: 30 }] }, T0).ok).toBe(true);
    // The roster still HOLDS 30 reavers — but they're the bin's now.
    expect(stageSquadInBin(st, { picks: [{ type: "reaver", tier: 1, count: 1 }] }, T0).ok).toBe(false);
  });

  test("the preset seam stages a preset's picks under its name", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "longeye", 20, 0);
    const r = stagePresetInBin(st, "Watchers' Answer", { picks: [{ type: "longeye", tier: 1, count: 20 }] }, T0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.squad.source).toBe("preset");
      expect(r.squad.presetName).toBe("Watchers' Answer");
      expect(r.squad.name).toBe("Watchers' Answer");
    }
  });
});

describe("squadsLost", () => {
  test("walks segments in order; a squad dies when its full weight is consumed", () => {
    expect(squadsLost([100, 100, 100], 0)).toBe(0);
    expect(squadsLost([100, 100, 100], 99)).toBe(0);
    expect(squadsLost([100, 100, 100], 100)).toBe(1);
    expect(squadsLost([100, 100, 100], 250)).toBe(2);
    expect(squadsLost([100, 100, 100], 300)).toBe(3);
    expect(squadsLost([0, 50], 50)).toBe(1); // zero-weight entries are not squads
  });
});

describe("finished-troop routing", () => {
  test("destination BIN: a finished order stages as its own squad and locks", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "reaver", 30, 0); // the tick already landed them
    setBinDestination(st, "bin");
    const lines = routeMusteredToBin(st, [{ type: "reaver", tier: 1, count: 30 }], T0);
    const bin = ensureReinforcementBin(st);
    expect(bin.squads).toHaveLength(1);
    expect(bin.squads[0].weight).toBe(30);
    expect(bin.squads[0].source).toBe("muster");
    expect(st.troops!.home.roster.committedWeight).toBe(30);
    expect(lines).toHaveLength(1);
  });

  test("destination WAYPOINT: troops gather unlocked; no waypoint marked = muster home", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "reaver", 30, 0);
    setBinDestination(st, "waypoint");
    // No waypoint yet — nothing routes, nothing locks.
    expect(routeMusteredToBin(st, [{ type: "reaver", tier: 1, count: 30 }], T0)).toEqual([]);
    expect(ensureReinforcementBin(st).gathered).toEqual([]);
    setBinWaypoint(st, { x: 10, z: 100 });
    routeMusteredToBin(st, [{ type: "reaver", tier: 1, count: 30 }], T0);
    const bin = ensureReinforcementBin(st);
    expect(bin.gathered).toEqual([{ type: "reaver", tier: 1, count: 30 }]);
    expect(st.troops!.home.roster.committedWeight).toBe(0); // a meeting place, not a lock
    // Moving the gathered pool into the bin forms the squad and locks it.
    const moved = moveGatheredToBin(st, T0);
    expect(moved.moved).toBe(1);
    expect(ensureReinforcementBin(st).gathered).toEqual([]);
    expect(ensureReinforcementBin(st).squads).toHaveLength(1);
    expect(st.troops!.home.roster.committedWeight).toBe(30);
  });

  test("destination GARRISON: nothing routes", () => {
    const st = fakeState();
    addCohort(st.troops!.home.roster, "reaver", 30, 0);
    expect(routeMusteredToBin(st, [{ type: "reaver", tier: 1, count: 30 }], T0)).toEqual([]);
    expect(ensureReinforcementBin(st).squads).toEqual([]);
  });
});

describe("the auto-fill judge", () => {
  test("a dead squad is filled from the bin, in order, exactly once", () => {
    const st = fakeState();
    const battle = myBattle(st);
    stockAndStage(st, ["First", "Second"]);
    // Half the intervals gone: ticked casualties = 100 — squad one is dead.
    const now = T0 + 49 * INTERVAL;
    expect(advanceBinReinforcements(st, battle, now)).toBe(1);
    expect(battle.attacker.troops).toBe(250);
    const bin = ensureReinforcementBin(st);
    expect(bin.squads.map((s) => s.name)).toEqual(["Second"]);
    expect(battle.binFills).toHaveLength(1);
    expect(battle.binFills![0].squadName).toBe("First");
    const segs = segmentsFor(battle, "attacker");
    const fill = segs.find((s) => s.kind === "reinforcement");
    expect(fill?.weight).toBe(50);
    expect(fill?.colonyId).toBe("my-colony");
    // Same tick again: no double-march.
    expect(advanceBinReinforcements(st, battle, now)).toBe(0);
    // The war board's read of the fill.
    const postings = binFillPostings(battle);
    expect(postings).toHaveLength(1);
    expect(postings[0]).toMatchObject({ responderName: "Mine", troops: 50, status: "arrived", squadName: "First" });
  });

  test("toggle OFF (stamped at the battle's start) — nothing marches", () => {
    const st = fakeState();
    const battle = myBattle(st);
    stockAndStage(st, ["First"]);
    stampBinSupplyChoice(battle, "attacker", "my-colony", false);
    expect(binSupplyFor(battle, "attacker", "my-colony", ensureReinforcementBin(st))).toBe(false);
    expect(advanceBinReinforcements(st, battle, T0 + 49 * INTERVAL)).toBe(0);
    expect(ensureReinforcementBin(st).squads).toHaveLength(1);
  });

  test("the standing default rules an unstamped battle; a stamped YES beats a default NO", () => {
    const st = fakeState();
    const battle = myBattle(st);
    stockAndStage(st, ["First"]);
    setBinSupplyDefault(st, false);
    expect(advanceBinReinforcements(st, battle, T0 + 49 * INTERVAL)).toBe(0);
    stampBinSupplyChoice(battle, "attacker", "my-colony", true);
    expect(advanceBinReinforcements(st, battle, T0 + 49 * INTERVAL)).toBe(1);
  });

  test("SHIPS SHORT: two squads dead, one in the bin — the one marches, no refusal", () => {
    const st = fakeState();
    const battle = myBattle(st);
    stockAndStage(st, ["Only"]);
    // 99 intervals: ticked casualties = 200 — both squads dead.
    expect(advanceBinReinforcements(st, battle, T0 + 99 * INTERVAL)).toBe(1);
    expect(ensureReinforcementBin(st).squads).toHaveLength(0);
    expect(battle.binFills).toHaveLength(1);
    // And it never invents a second fill on later ticks.
    expect(advanceBinReinforcements(st, battle, T0 + 99 * INTERVAL)).toBe(0);
  });

  test("my defense is supplied too (the Chorus shape: I hold the defender side)", () => {
    const st = fakeState();
    const battle = createBattle(
      {
        zoneId: "home",
        zoneName: "Home Ground",
        attacker: force("attacker", "chorus", 200),
        defender: force("defender", "my-colony", 200),
      },
      T0,
    );
    battle.durationMs = 100 * INTERVAL;
    battle.casualties.defender = 200;
    stampRosterSegment(battle, "defender", {
      id: "rc-d", kind: "initial", home: { kind: "home" }, weight: 100, tollsPaid: 0, committedAt: T0,
    });
    addCohort(st.troops!.home.roster, "bulwark", 100, 0);
    expect(stageSquadInBin(st, { name: "Wall", picks: [{ type: "bulwark", tier: 1, count: 50 }] }, T0).ok).toBe(true);
    expect(advanceBinReinforcements(st, battle, T0 + 49 * INTERVAL)).toBe(1);
    expect(battle.defender.troops).toBe(250);
  });

  test("a side fighting out of a forward base does not draw the bin (v1 seam)", () => {
    const st = fakeState();
    const battle = myBattle(st);
    for (const s of segmentsFor(battle, "attacker")) s.home = { kind: "base", serverId: "elsewhere" };
    stockAndStage(st, ["First"]);
    expect(advanceBinReinforcements(st, battle, T0 + 49 * INTERVAL)).toBe(0);
  });

  test("the creation stamp rides createBattle (the rally door's path)", () => {
    const battle = createBattle(
      {
        zoneId: "z",
        zoneName: "Z",
        attacker: force("attacker", "my-colony", 100),
        defender: force("defender", "foe-colony", 100),
        binSupply: [{ side: "attacker", colonyId: "my-colony", enabled: false }],
      },
      T0,
    );
    expect(battle.binSupply).toEqual([{ side: "attacker", colonyId: "my-colony", enabled: false }]);
  });
});
