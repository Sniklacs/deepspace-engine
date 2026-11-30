// BEACHHEADS SLICE 2 — columns: transit + the siege-range toll
// (design/beachhead-build.md, Oct 22 2026 ruling 3).
// Pins: garrison-family orders LAUNCH a BeachheadColumn (origin = the
// owner's nearest held bunker excluding the destination, else the rear
// staging point; travel = distance × columnMsPerUnit floored at
// columnMinMs), arrivals resolve in advanceBeachhead BEFORE conversion
// ticks (siege toll → intent ladder → capacity-at-arrival with the
// excess riding the event home), the satellite read carries columns
// with counts only for the viewer's own, and the engine wrapper lands
// a turned-back OWN column's bodies back in the home roster while a
// foreign owner's return is logged only.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  advanceBeachhead,
  assaultBunker,
  bunkerCapacity,
  bunkerDistanceM,
  chorusController,
  forceCount,
  forceCounts,
  garrisonBunker,
  ordnanceFlightMs,
  recordOrdnance,
  satelliteReadBeachhead,
  seedFirstStripBeachhead,
  type Beachhead,
  type Bunker,
  type CommittedForce,
  type ControllerRef,
} from "./beachheads";
import {
  addCohort,
  emptyRoster,
  emptyTroopHome,
  rosterByType,
  rosterCount,
  type TroopRoster,
} from "./troops";
import { advanceBeachheads, newGame } from "../engine";

const T0 = 1_700_000_000_000;

function rosterWith(spec: Partial<Record<string, number>>, now = T0): TroopRoster {
  const r = emptyRoster();
  for (const [type, count] of Object.entries(spec)) {
    if (count) addCohort(r, type as never, count, now);
  }
  return r;
}

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const OTHER_WORLD: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

function freshStrip(now = T0): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-t", name: "Beachhead Test", worldId: "world-a", now });
}

function emptyBunkers(bh: Beachhead): Bunker[] {
  return bh.bunkers.filter((x) => !x.garrison && !x.conversion);
}

function forceOf(owner: ControllerRef, spec: Partial<Record<string, number>>): CommittedForce {
  return {
    owner,
    parts: Object.entries(spec)
      .filter(([, count]) => (count ?? 0) > 0)
      .map(([type, count]) => ({ type: type as never, tier: 1 as const, count: count ?? 0 })),
    committedAt: T0,
  };
}

/** Put a garrison directly on a bunker (setup — the state a marched-in
 *  force or another verb would have left behind). */
function setGarrison(b: Bunker, owner: ControllerRef, spec: Partial<Record<string, number>>): void {
  b.garrison = forceOf(owner, spec);
  b.controller = owner;
}

/** Strip every garrison's thunder (setup for exact-count tests — the
 *  siege toll has its own suite below and must not tax these marches). */
function clearSiegeGuns(bh: Beachhead): void {
  for (const b of bh.bunkers) {
    if (b.garrison) b.garrison.parts = b.garrison.parts.filter((p) => p.type !== "thunder");
  }
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** March every column on the beachhead to its arrival. */
function arriveAll(bh: Beachhead) {
  if (bh.columns.length === 0) return [];
  return advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
}

describe("the ledger (slice 2 — types + seed)", () => {
  test("a seeded beachhead starts with no columns and sequence 0; launches take sequential ids", () => {
    const bh = freshStrip();
    expect(bh.columns).toEqual([]);
    expect(bh.columnSeq).toBe(0);
    const [d1, d2] = emptyBunkers(bh);
    const roster = rosterWith({ bulwark: 20 });
    expect(garrisonBunker(bh, d1.id, ME, roster, { bulwark: 5 }, T0).ok).toBe(true);
    expect(garrisonBunker(bh, d2.id, ME, roster, { bulwark: 5 }, T0).ok).toBe(true);
    expect(bh.columns.map((c) => c.id)).toEqual(["col-bh-t-1", "col-bh-t-2"]);
    expect(bh.columnSeq).toBe(2);
    expect(bh.columns[0].owner.colonyId).toBe(ME.colonyId);
    expect(forceCounts({ owner: ME, parts: bh.columns[0].parts, committedAt: T0 }).bulwark).toBe(5);
  });
});

describe("origin selection (slice 2 — the line feeds the column)", () => {
  test("origin is the owner's NEAREST held bunker", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const empties = emptyBunkers(bh);
    const dest = empties[0];
    const byDist = empties.slice(1).sort((a, b) => dist(a, dest) - dist(b, dest));
    const near = byDist[0];
    const far = byDist[byDist.length - 1];
    setGarrison(near, ME, { bulwark: 5 });
    setGarrison(far, ME, { bulwark: 5 });
    const roster = rosterWith({ bulwark: 10 });
    const res = garrisonBunker(bh, dest.id, ME, roster, { bulwark: 4 }, T0);
    expect(res.ok).toBe(true);
    const col = bh.columns[0];
    expect(col.fromX).toBe(near.x);
    expect(col.fromY).toBe(near.y);
    // (toBeCloseTo: arriveAt rides on an epoch-ms stamp, where float64
    // spacing eats sub-millisecond precision.)
    expect(col.arriveAt - col.departAt).toBeCloseTo(
      Math.max(BEACHHEAD_CONFIG.columnMinMs, dist(near, dest) * BEACHHEAD_CONFIG.columnMsPerUnit),
      2,
    );
  });

  test("the destination itself is EXCLUDED as origin — a reinforcement marches from the next held bunker", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const empties = emptyBunkers(bh);
    const dest = empties[0];
    const other = empties[empties.length - 1];
    setGarrison(dest, ME, { bulwark: 5 });
    setGarrison(other, ME, { bulwark: 5 });
    const roster = rosterWith({ bulwark: 10 });
    const res = garrisonBunker(bh, dest.id, ME, roster, { bulwark: 3 }, T0);
    expect(res.ok).toBe(true);
    expect(bh.columns[0].intent).toBe("reinforce");
    expect(bh.columns[0].fromX).toBe(other.x);
    expect(bh.columns[0].fromY).toBe(other.y);
  });

  test("when the destination is the owner's ONLY held bunker, the column forms at rear staging", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh)[0];
    setGarrison(dest, ME, { bulwark: 5 });
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 3 }, T0).ok).toBe(true);
    expect(bh.columns[0].fromX).toBe(dest.x);
    expect(bh.columns[0].fromY).toBe(1.08);
  });

  test("rear staging fallback: an owner holding nothing marches from (destination.x, 1.08)", () => {
    const bh = freshStrip();
    const dest = emptyBunkers(bh)[0];
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 4 }, T0).ok).toBe(true);
    expect(bh.columns[0].fromX).toBe(dest.x);
    expect(bh.columns[0].fromY).toBe(1.08);
  });

  test("a held CONVERSION does not count as origin — garrisons only", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const taken = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus")!;
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, taken.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    expect(bh.bunkers.some((x) => x.garrison && x.garrison.owner.colonyId === ME.colonyId)).toBe(false);
    const dest = emptyBunkers(bh)[0];
    const res = garrisonBunker(bh, dest.id, ME, roster, { bulwark: 4 }, T0);
    expect(res.ok).toBe(true);
    // Not the conversion's position — the rear staging point.
    expect(bh.columns[0].fromX).toBe(dest.x);
    expect(bh.columns[0].fromY).toBe(1.08);
  });
});

describe("travel time (slice 2 — distance is the clock)", () => {
  test("the floor: a short hop still takes columnMinMs, and the note rounds up to whole minutes", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const empties = emptyBunkers(bh);
    // Find an adjacent pair whose raw march would beat the floor.
    let origin: Bunker | null = null;
    let dest: Bunker | null = null;
    for (const a of empties) {
      for (const b of empties) {
        if (a !== b && dist(a, b) * BEACHHEAD_CONFIG.columnMsPerUnit < BEACHHEAD_CONFIG.columnMinMs) {
          origin = a;
          dest = b;
          break;
        }
      }
      if (dest) break;
    }
    expect(dest).not.toBeNull();
    setGarrison(origin!, ME, { bulwark: 5 });
    const roster = rosterWith({ bulwark: 10 });
    const res = garrisonBunker(bh, dest!.id, ME, roster, { bulwark: 3 }, T0);
    expect(res.ok).toBe(true);
    const col = bh.columns[0];
    expect(col.arriveAt - col.departAt).toBe(BEACHHEAD_CONFIG.columnMinMs);
    expect(res.note).toBe(`Column marching to ${dest!.id} — about 1 min on the road.`);
  });

  test("beyond the floor, travel is distance × columnMsPerUnit", () => {
    const bh = freshStrip();
    const dest = emptyBunkers(bh).find((b) => b.y < 0.5) ?? emptyBunkers(bh)[0];
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 3 }, T0).ok).toBe(true);
    const col = bh.columns[0];
    const d = Math.hypot(dest.x - col.fromX, dest.y - col.fromY);
    expect(d * BEACHHEAD_CONFIG.columnMsPerUnit).toBeGreaterThan(BEACHHEAD_CONFIG.columnMinMs);
    expect(col.arriveAt - col.departAt).toBeCloseTo(d * BEACHHEAD_CONFIG.columnMsPerUnit, 2);
  });
});

describe("arrival — the intent ladder (slice 2)", () => {
  test("occupy: the column takes the empty bunker (garrison + controller) with a column-arrived event", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh)[0];
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 6 }, T0).ok).toBe(true);
    expect(bh.columns[0].intent).toBe("occupy");
    const events = arriveAll(bh);
    expect(dest.garrison?.owner.colonyId).toBe(ME.colonyId);
    expect(forceCount(dest.garrison)).toBe(6);
    expect(dest.controller?.colonyId).toBe(ME.colonyId);
    const ev = events.find((e) => e.bunkerId === dest.id);
    expect(ev?.kind).toBe("column-arrived");
    expect(ev?.returnedForce).toBeUndefined();
    expect(bh.columns.length).toBe(0);
  });

  test("reinforce: the column merges into its own garrison", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh)[0];
    setGarrison(dest, ME, { bulwark: 5 });
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 4 }, T0).ok).toBe(true);
    expect(bh.columns[0].intent).toBe("reinforce");
    arriveAll(bh);
    expect(forceCounts(dest.garrison).bulwark).toBe(9);
  });

  test("crew: the taker's column merges into the conversion crew", () => {
    const bh = freshStrip();
    const taken = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus")!;
    const roster = rosterWith({ bulwark: 60 });
    expect(assaultBunker(bh, taken.id, ME, roster, { bulwark: 16 }, T0).ok).toBe(true);
    expect(forceCount(taken.conversion?.crew)).toBe(14);
    clearSiegeGuns(bh); // the approach march must not be taxed in this test
    expect(garrisonBunker(bh, taken.id, ME, roster, { bulwark: 4 }, T0).ok).toBe(true);
    expect(bh.columns[0].intent).toBe("crew");
    arriveAll(bh);
    expect(forceCount(taken.conversion?.crew)).toBe(18);
    expect(taken.conversion).not.toBeNull(); // the work goes on
  });

  test("reenter: the defender's column becomes the defenderForce; restock: the next one merges into it", () => {
    const bh = freshStrip();
    const taken = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus")!;
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, taken.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 20 });
    expect(garrisonBunker(bh, taken.id, chorus, defRoster, { bulwark: 6 }, T0).ok).toBe(true);
    expect(bh.columns[0].intent).toBe("reenter");
    arriveAll(bh);
    expect(forceCount(taken.conversion?.defenderForce)).toBe(6);
    expect(garrisonBunker(bh, taken.id, chorus, defRoster, { bulwark: 4 }, bh.lastAdvanceAt).ok).toBe(true);
    expect(bh.columns[0].intent).toBe("restock");
    arriveAll(bh);
    expect(forceCount(taken.conversion?.defenderForce)).toBe(10);
  });
});

describe("arrival — the ground changed (slice 2)", () => {
  test("the enemy takes the destination mid-march: the column turns back, its bodies on the event", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh)[0];
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 6 }, T0).ok).toBe(true);
    // While the column is on the road, Brakka's troops walk in.
    setGarrison(dest, OTHER_WORLD, { bulwark: 5 });
    const events = arriveAll(bh);
    expect(dest.garrison?.owner.colonyId).toBe(OTHER_WORLD.colonyId);
    expect(forceCount(dest.garrison)).toBe(5); // no fight on arrival
    const ev = events.find((e) => e.bunkerId === dest.id);
    expect(ev?.kind).toBe("column-turned-back");
    expect(ev?.returnedForce?.owner.colonyId).toBe(ME.colonyId);
    expect(forceCount(ev?.returnedForce)).toBe(6);
    expect(events.some((e) => e.kind === "column-arrived")).toBe(false);
  });

  test("capacity at arrival: two columns race one outpost — what fits enters, the excess rides the event home", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh).find((b) => bunkerCapacity(b) === 12) ?? emptyBunkers(bh)[0];
    expect(bunkerCapacity(dest)).toBe(12);
    const roster = rosterWith({ bulwark: 40 });
    // Both orders pass the launch check (the bunker stands empty at each
    // launch: 10 ≤ 12 and 8 ≤ 12). They arrive in departAt order.
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 10 }, T0).ok).toBe(true);
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 8 }, T0 + 1000).ok).toBe(true);
    const events = arriveAll(bh);
    expect(forceCount(dest.garrison)).toBe(12); // 10 in, then only 2 of the 8 fit
    const arrived = events.filter((e) => e.kind === "column-arrived" && e.bunkerId === dest.id);
    expect(arrived.length).toBe(2);
    expect(forceCount(arrived[1].returnedForce)).toBe(6); // the excess, turned back
    expect((arrived[1].note ?? "").includes("6 over the bunker's 12 capacity turned back home.")).toBe(true);
  });

  test("capacity at arrival: a column reaching a FULL bunker turns back whole", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh).find((b) => bunkerCapacity(b) === 12) ?? emptyBunkers(bh)[0];
    const roster = rosterWith({ bulwark: 40 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 12 }, T0).ok).toBe(true);
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 5 }, T0 + 1000).ok).toBe(true);
    const events = arriveAll(bh);
    expect(forceCount(dest.garrison)).toBe(12);
    const ev = events.find((e) => e.kind === "column-turned-back" && e.bunkerId === dest.id);
    expect(forceCount(ev?.returnedForce)).toBe(5);
  });
});

describe("arrival — the siege toll (slice 2, ruling 3)", () => {
  /** An empty destination within siege range of a Chorus gun bunker. */
  function tolledDest(bh: Beachhead): { gun: Bunker; dest: Bunker } {
    const guns = bh.bunkers.filter(
      (b) => b.garrison && b.garrison.owner.colonyId === "chorus" && forceCounts(b.garrison).thunder > 0,
    );
    for (const gun of guns) {
      const dest = emptyBunkers(bh).find(
        (b) => bunkerCapacity(b) >= 20 && dist(b, gun) <= BEACHHEAD_CONFIG.siegeRange - 0.01,
      );
      if (dest) return { gun, dest };
    }
    throw new Error("no tolled destination in strip");
  }

  test("in-range enemy thunder takes 15% on the approach", () => {
    const bh = freshStrip();
    const { gun, dest } = tolledDest(bh);
    const roster = rosterWith({ bulwark: 30 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 20 }, T0).ok).toBe(true);
    const events = arriveAll(bh);
    const tolled = events.find((e) => e.kind === "column-tolled" && e.bunkerId === dest.id);
    expect(tolled).toBeDefined();
    // tollForce: round(20 × 0.15) = 3 lost, named in the note with the gun.
    expect((tolled?.note ?? "").includes("3 lost")).toBe(true);
    expect((tolled?.note ?? "").includes(gun.id)).toBe(true);
    expect(forceCount(dest.garrison)).toBe(17); // the survivors hold
    expect(events.some((e) => e.kind === "column-arrived" && e.bunkerId === dest.id)).toBe(true);
  });

  test("out of range of every enemy gun: no toll", () => {
    const bh = freshStrip();
    const dest = emptyBunkers(bh).find(
      (b) =>
        bunkerCapacity(b) >= 20 &&
        bh.bunkers.every(
          (g) => !g.garrison || forceCounts(g.garrison).thunder === 0 || dist(b, g) > BEACHHEAD_CONFIG.siegeRange,
        ),
    );
    expect(dest).toBeDefined();
    const roster = rosterWith({ bulwark: 30 });
    expect(garrisonBunker(bh, dest!.id, ME, roster, { bulwark: 20 }, T0).ok).toBe(true);
    const events = arriveAll(bh);
    expect(events.some((e) => e.kind === "column-tolled")).toBe(false);
    expect(forceCount(dest!.garrison)).toBe(20);
  });

  test("friendly thunder never tolls its own side's column", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh); // no enemy guns anywhere in this test
    const empties = emptyBunkers(bh);
    const dest = empties.find((b) => bunkerCapacity(b) >= 20) ?? empties[0];
    const gunPost = empties.find((b) => b.id !== dest.id && dist(b, dest) <= BEACHHEAD_CONFIG.siegeRange);
    expect(gunPost).toBeDefined();
    setGarrison(gunPost!, ME, { bulwark: 5, thunder: 2 }); // MY siege post, in range
    const roster = rosterWith({ bulwark: 20 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 10 }, T0).ok).toBe(true);
    const events = arriveAll(bh);
    expect(events.some((e) => e.kind === "column-tolled")).toBe(false);
    expect(forceCount(dest.garrison)).toBe(10);
  });

  test("an enemy garrison WITHOUT thunder in range does not fire", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const empties = emptyBunkers(bh);
    const dest = empties.find((b) => bunkerCapacity(b) >= 20) ?? empties[0];
    const post = empties.find((b) => b.id !== dest.id && dist(b, dest) <= BEACHHEAD_CONFIG.siegeRange);
    expect(post).toBeDefined();
    setGarrison(post!, OTHER_WORLD, { bulwark: 8 }); // enemy-held, no thunder
    const roster = rosterWith({ bulwark: 20 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 10 }, T0).ok).toBe(true);
    const events = arriveAll(bh);
    expect(events.some((e) => e.kind === "column-tolled")).toBe(false);
    expect(forceCount(dest.garrison)).toBe(10);
  });

  test("a column wiped out on the approach never arrives — and nothing returns", () => {
    const bh = freshStrip();
    const { dest } = tolledDest(bh);
    // Calibration note: at the shipped 0.15 the per-part rounding of
    // tollForce can never reduce a positive force to zero (a part of 3
    // or fewer loses nobody) — the wipe branch guards the arrival
    // ladder for any harder calibration. Drive it at frac 1 to prove
    // the branch: wiped out, no arrival, no returnedForce.
    const cfg = BEACHHEAD_CONFIG as unknown as { siegeEntryTollFrac: number };
    const shipped = cfg.siegeEntryTollFrac;
    cfg.siegeEntryTollFrac = 1;
    try {
      const roster = rosterWith({ bulwark: 10 });
      expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 5 }, T0).ok).toBe(true);
      const events = arriveAll(bh);
      const tolled = events.find((e) => e.kind === "column-tolled" && e.bunkerId === dest.id);
      expect(tolled).toBeDefined();
      expect((tolled?.note ?? "").includes("wiped out on the approach")).toBe(true);
      expect(tolled?.returnedForce).toBeUndefined();
      expect(events.some((e) => e.kind === "column-arrived" || e.kind === "column-turned-back")).toBe(false);
      expect(dest.garrison).toBeNull();
      expect(bh.columns.length).toBe(0);
    } finally {
      cfg.siegeEntryTollFrac = shipped;
    }
  });
});

describe("arrival ordering (slice 2 — columns before ticks)", () => {
  test("a re-entry arriving this tick pauses the conversion clock THIS tick", () => {
    const bh = freshStrip();
    const taken = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus")!;
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, taken.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, taken.id, chorus, defRoster, { bulwark: 6 }, T0).ok).toBe(true);
    const arriveAt = bh.columns[0].arriveAt;
    // ONE advance call, far past the conversion deadline. If conversion
    // ticks ran first, the bunker would go solid for the taker and the
    // defender's column would find the wrong ground entirely.
    const events = advanceBeachhead(bh, arriveAt + BEACHHEAD_CONFIG.conversionMs);
    expect(taken.conversion).not.toBeNull();
    expect(forceCount(taken.conversion?.defenderForce)).toBe(6);
    expect(taken.conversion?.progressMs).toBe(0); // the clock never moved
    expect(events.some((e) => e.kind === "solid" && e.bunkerId === taken.id)).toBe(false);
    expect(events.some((e) => e.kind === "column-arrived" && e.bunkerId === taken.id)).toBe(true);
  });
});

describe("satellite read — columns (slice 2, ruling 1 covers transit)", () => {
  test("movement is public; a column's counts exist only for its owner", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const [d1, d2] = emptyBunkers(bh);
    const rA = rosterWith({ bulwark: 10 });
    const rB = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, d1.id, ME, rA, { bulwark: 6 }, T0).ok).toBe(true);
    expect(garrisonBunker(bh, d2.id, OTHER_WORLD, rB, { bulwark: 7 }, T0).ok).toBe(true);

    const read = satelliteReadBeachhead(bh, ME, T0);
    expect(read.columns.length).toBe(2);
    const mine = read.columns.find((c) => c.owner.colonyId === ME.colonyId)!;
    const col = bh.columns.find((c) => c.owner.colonyId === ME.colonyId)!;
    expect(mine.id).toBe(col.id);
    expect(mine.toBunkerId).toBe(d1.id);
    expect(mine.fromX).toBe(col.fromX);
    expect(mine.fromY).toBe(col.fromY);
    expect(mine.toX).toBe(d1.x);
    expect(mine.toY).toBe(d1.y);
    expect(mine.departAt).toBe(T0);
    expect(mine.arriveAt).toBe(col.arriveAt);
    // The owner is a copy, not the column's own object.
    expect(mine.owner).not.toBe(col.owner);
    expect(mine.owner.colonyId).toBe(col.owner.colonyId);
    // My own column reads in full…
    expect(mine.ownForce?.total).toBe(6);
    expect(mine.ownForce?.counts.bulwark).toBe(6);
    // …the other holder's column carries NO counts at all.
    const theirs = read.columns.find((c) => c.owner.colonyId === OTHER_WORLD.colonyId)!;
    expect(theirs.ownForce).toBeNull();
    expect(theirs.toBunkerId).toBe(d2.id); // movement is still public
    const json = JSON.stringify(theirs);
    expect(json.includes("counts")).toBe(false);
    expect(json.includes("total")).toBe(false);
    expect(json.includes("power")).toBe(false);
    expect(json.includes("parts")).toBe(false);
    // From the other side, the blindness flips exactly.
    const back = satelliteReadBeachhead(bh, OTHER_WORLD, T0);
    expect(back.columns.find((c) => c.owner.colonyId === ME.colonyId)?.ownForce).toBeNull();
    expect(back.columns.find((c) => c.owner.colonyId === OTHER_WORLD.colonyId)?.ownForce?.total).toBe(7);
  });
});

describe("engine wrapper (slice 2 — returned bodies land at home)", () => {
  test("a turned-back OWN column's bodies land back in the home roster; a foreign return is logged only", () => {
    const st = newGame("Column Test", "watchers", T0);
    st.gameId = "game-col";
    st.troops = { home: emptyTroopHome(T0), bands: [], history: [] };
    addCohort(st.troops.home.roster, "bulwark", 20, T0);
    advanceBeachheads(st, T0); // seeds the first strip on game-col
    const bh = st.beachheads![0];
    clearSiegeGuns(bh);
    // The actor exactly as the API builds it (colonyId = the save's
    // game id, worldId = the colony's home world).
    const actor: ControllerRef = { colonyId: "game-col", colonyName: "Column Test", worldId: "game-col" };
    const dest = emptyBunkers(bh)[0];
    const roster = st.troops.home.roster;
    expect(garrisonBunker(bh, dest.id, actor, roster, { bulwark: 6 }, T0).ok).toBe(true);
    expect(rosterByType(roster).bulwark).toBe(14); // the bodies are on the road
    // Brakka takes the destination while the column marches.
    setGarrison(dest, OTHER_WORLD, { bulwark: 5 });
    const arriveAt = bh.columns[0].arriveAt;
    advanceBeachheads(st, arriveAt);
    expect(rosterByType(roster).bulwark).toBe(20); // every body came home
    expect(rosterCount(roster)).toBe(20);
    expect(st.log.some((l) => l.includes("turned back") && l.includes(dest.id))).toBe(true);

    // A FOREIGN (Chorus) column turned back on this same beachhead is
    // logged — its bodies do NOT land in this colony's roster (their
    // home lives in another state's save; documented seam).
    const chorus = chorusController(bh.worldId);
    const chorusRoster = rosterWith({ bulwark: 5 });
    const dest2 = emptyBunkers(bh)[0];
    expect(garrisonBunker(bh, dest2.id, chorus, chorusRoster, { bulwark: 5 }, bh.lastAdvanceAt).ok).toBe(true);
    setGarrison(dest2, actor, { bulwark: 4 });
    advanceBeachheads(st, bh.columns[0].arriveAt);
    expect(rosterCount(roster)).toBe(20); // unchanged — no Chorus bodies at home
    expect(st.log.some((l) => l.includes("The Chorus") && l.includes("turned back"))).toBe(true);
  });
});

describe("ordnance in flight (owner, Nov 2 2026 — shells must be seen)", () => {
  function tolledDest2(bh: Beachhead): { gun: Bunker; dest: Bunker } {
    const guns = bh.bunkers.filter(
      (b) => b.garrison && b.garrison.owner.colonyId === "chorus" && forceCounts(b.garrison).thunder > 0,
    );
    for (const gun of guns) {
      const dest = emptyBunkers(bh).find(
        (b) => bunkerCapacity(b) >= 20 && dist(b, gun) <= BEACHHEAD_CONFIG.siegeRange - 0.01,
      );
      if (dest) return { gun, dest };
    }
    throw new Error("no tolled destination in strip");
  }

  test("the toll records a real shell: gun bunker → destination, thunder class, real window", () => {
    const bh = freshStrip();
    const { gun, dest } = tolledDest2(bh);
    const roster = rosterWith({ bulwark: 30 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 20 }, T0).ok).toBe(true);
    const events = arriveAll(bh);
    expect(events.some((e) => e.kind === "column-tolled")).toBe(true);
    const ord = (bh.ordnance ?? []).filter((o) => o.toBunkerId === dest.id);
    expect(ord.length).toBe(1);
    const o = ord[0];
    expect(o.fromBunkerId).toBe(gun.id);
    expect(o.kind).toBe("thunder"); // thunder TROOPS bore in this strip (no fed turret)
    expect(o.fromX).toBe(gun.x);
    expect(o.toX).toBe(dest.x);
    expect(o.landAt - o.firedAt).toBe(ordnanceFlightMs(bunkerDistanceM(bh, gun, dest)));
    expect(o.landAt).toBeGreaterThan(o.firedAt);
  });

  test("no toll, no shell — the sky only carries what the judge dealt", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const dest = emptyBunkers(bh).find((b) => bunkerCapacity(b) >= 20)!;
    const roster = rosterWith({ bulwark: 20 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 10 }, T0).ok).toBe(true);
    arriveAll(bh);
    expect((bh.ordnance ?? []).length).toBe(0);
  });

  test("the flight pencil: longer shot, longer flight; clamped at both ends", () => {
    expect(ordnanceFlightMs(4828)).toBe(28_400); // the full 3-mile arc
    expect(ordnanceFlightMs(100)).toBe(2_500); // the floor
    expect(ordnanceFlightMs(20_000)).toBe(30_000); // the ceiling
    expect(ordnanceFlightMs(870)).toBeGreaterThan(ordnanceFlightMs(300));
  });

  test("the satellite read carries the live sky (in flight + fresh tracks only)", () => {
    const bh = freshStrip();
    const a = bh.bunkers[0];
    const b = bh.bunkers[10];
    const live = recordOrdnance(bh, "trebuchet", a, b, T0);
    const old = recordOrdnance(bh, "thunder", a, b, T0 - 3_600_000);
    void live;
    void old;
    const read = satelliteReadBeachhead(bh, ME, T0 + 1_000);
    expect(read.ordnance.some((o) => o.id === live.id)).toBe(true);
    expect(read.ordnance.some((o) => o.id === old.id)).toBe(false);
  });
});
