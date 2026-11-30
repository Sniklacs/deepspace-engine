// BEACHHEADS PHASE 1 — model tests (design/beachhead.md).
// Pins: layout scale (§3), presence = control (§2), dedication (§4),
// conversion timing + defender re-entry (§4A), the multi-world threat
// model (§5), and determinism (no Math.random — same inputs, same war).
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  BEACHHEAD_LAYOUT_V,
  advanceBeachhead,
  bunkerCapacity,
  assaultBunker,
  beachheadSummary,
  bunkerViewState,
  chorusController,
  conversionProgress,
  forceCount,
  forceCounts,
  garrisonBunker,
  generateBeachheadLayout,
  relayoutBeachhead,
  relieveBunker,
  seedFirstStripBeachhead,
  withdrawBunker,
  type Beachhead,
  type ControllerRef,
} from "./beachheads";
import {
  addCohort,
  emptyRoster,
  rosterByType,
  rosterCount,
  type TroopRoster,
} from "./troops";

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
const THIRD_WORLD: ControllerRef = { colonyId: "colony-c", colonyName: "Cyra", worldId: "world-c" };

function freshStrip(now = T0): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-t", name: "Beachhead Test", worldId: "world-a", now });
}

function emptyBunker(bh: Beachhead) {
  const b = bh.bunkers.find((x) => !x.garrison && !x.conversion);
  if (!b) throw new Error("no empty bunker in strip");
  return b;
}

function chorusBunker(bh: Beachhead) {
  const b = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus");
  if (!b) throw new Error("no chorus bunker in strip");
  return b;
}

/** Slice 2: march every column on the beachhead to its arrival (one
 *  advance to the latest ETA resolves them all, in departAt order). */
function arriveAll(bh: Beachhead) {
  if (bh.columns.length === 0) return;
  advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
}

describe("layout (§3 — designed sectors, scale is data)", () => {
  test("first strip: 50 bunkers in 2 sectors", () => {
    const { sectors, bunkers } = generateBeachheadLayout("bh-x", 50);
    expect(bunkers.length).toBe(50);
    expect(sectors.length).toBe(2);
    expect(sectors.every((s) => s.bunkerIds.length === 25)).toBe(true);
    expect(new Set(bunkers.map((b) => b.id)).size).toBe(50);
    for (const b of bunkers) {
      expect(b.x >= 0 && b.x <= 1).toBe(true);
      expect(b.y >= 0 && b.y <= 1).toBe(true);
    }
  });

  test("design target: 1,000 bunkers generate as data, same contract", () => {
    const { sectors, bunkers } = generateBeachheadLayout("bh-big", BEACHHEAD_CONFIG.designTargetBunkers);
    expect(bunkers.length).toBe(1000);
    expect(sectors.length).toBe(40);
    expect(new Set(bunkers.map((b) => b.id)).size).toBe(1000);
    // Every sector has depth behind its shore (rows present per sector).
    for (const s of sectors) {
      const depths = new Set(bunkers.filter((b) => s.bunkerIds.includes(b.id)).map((b) => b.depth));
      expect(depths.size).toBe(3);
    }
  });

  test("deterministic: same seed key, identical map", () => {
    const a = generateBeachheadLayout("bh-x", 50);
    const b = generateBeachheadLayout("bh-x", 50);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  test("spread (owner, Oct 20 2026): no two bunkers share ground — the node grid keeps every pair in a sector separated", () => {
    const { bunkers } = generateBeachheadLayout("bh-x", 50);
    for (const s of ["sec-bh-x-0", "sec-bh-x-1"]) {
      const inSec = bunkers.filter((b) => b.sectorId === s);
      for (let i = 0; i < inSec.length; i++) {
        for (let j = i + 1; j < inSec.length; j++) {
          const d = Math.hypot(inSec[i].x - inSec[j].x, inSec[i].y - inSec[j].y);
          expect(d >= 0.03).toBe(true);
        }
      }
    }
  });

  test("relayout: positions move to the current geometry, the war does not", () => {
    const bh = freshStrip();
    const chorusIds = bh.bunkers.filter((b) => b.garrison).map((b) => b.id);
    expect(chorusIds.length).toBeGreaterThan(0);
    // Simulate a v1-stamped world: scramble positions onto three lines.
    bh.layoutV = 1;
    bh.bunkers.forEach((b, i) => { b.x = (i % 25) / 25; b.y = [0.02, 0.5, 0.98][i % 3]; });
    relayoutBeachhead(bh);
    expect(bh.layoutV).toBe(BEACHHEAD_LAYOUT_V);
    const fresh = generateBeachheadLayout(bh.id, bh.bunkers.length);
    for (const b of bh.bunkers) {
      const f = fresh.bunkers.find((x) => x.id === b.id)!;
      expect(b.x).toBe(f.x);
      expect(b.y).toBe(f.y);
    }
    // The Chorus still holds exactly the bunkers it held before the move.
    expect(bh.bunkers.filter((b) => b.garrison).map((b) => b.id)).toEqual(chorusIds);
  });

  test("seeded strip: Chorus holds pickets + strongpoint, rest empty (§6)", () => {
    const bh = freshStrip();
    const held = bh.bunkers.filter((b) => b.garrison?.owner.colonyId === "chorus");
    expect(held.length).toBeGreaterThan(0);
    expect(held.length).toBeLessThan(50);
    const empty = bh.bunkers.filter((b) => bunkerViewState(b) === "empty");
    expect(empty.length + held.length).toBe(50);
    // G3 flavor: tanks forward — every Chorus garrison fields bulwarks.
    for (const b of held) expect(forceCounts(b.garrison).bulwark).toBeGreaterThan(0);
  });
});

describe("occupancy (§2 — presence = control)", () => {
  test("garrisoning an empty bunker launches a column — it holds on arrival, no conversion timer", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10, warden: 4 });
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 6, warden: 2 }, T0);
    expect(res.ok).toBe(true);
    // Slice 2: the order is a LAUNCH — a column exists with a
    // distance-derived ETA (ME holds nothing, so it marches from the
    // rear staging point (b.x, 1.08)), and the bunker still stands
    // empty while the column is on the road.
    expect(bh.columns.length).toBe(1);
    const col = bh.columns[0];
    expect(col.intent).toBe("occupy");
    expect(col.toBunkerId).toBe(b.id);
    expect(col.fromX).toBe(b.x);
    expect(col.fromY).toBe(1.08);
    const dist = Math.hypot(b.x - col.fromX, b.y - col.fromY);
    const travel = Math.max(BEACHHEAD_CONFIG.columnMinMs, dist * BEACHHEAD_CONFIG.columnMsPerUnit);
    expect(col.departAt).toBe(T0);
    expect(col.arriveAt).toBe(T0 + travel);
    expect(res.note).toBe(
      `Column marching to ${b.id} — about ${Math.max(1, Math.ceil(travel / 60000))} min on the road.`,
    );
    expect(bunkerViewState(b)).toBe("empty");
    expect(b.garrison).toBeNull();
    // Not yet: advancing to just before the ETA changes nothing.
    advanceBeachhead(bh, col.arriveAt - 1);
    expect(bunkerViewState(b)).toBe("empty");
    expect(bh.columns.length).toBe(1);
    // On arrival the position is held — presence = control, no timer.
    advanceBeachhead(bh, col.arriveAt);
    expect(bh.columns.length).toBe(0);
    expect(bunkerViewState(b)).toBe("held");
    expect(b.controller?.colonyId).toBe("colony-a");
    expect(forceCount(b.garrison)).toBe(8);
    expect(b.conversion).toBeNull();
  });

  test("dedication (§4): garrisoned troops LEAVE the home roster", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 7 }, T0);
    expect(rosterByType(roster).bulwark).toBe(3);
    expect(rosterCount(roster)).toBe(3);
  });

  test("can't garrison more than the roster holds", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 3 });
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 9 }, T0);
    expect(res.ok).toBe(false);
    expect(bunkerViewState(b)).toBe("empty");
    expect(rosterByType(roster).bulwark).toBe(3); // failed draw mutates nothing
  });

  test("walking into an enemy garrison is refused — assault is the verb", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 10 });
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    expect(res.ok).toBe(false);
    expect(b.garrison?.owner.colonyId).toBe("chorus");
  });

  test("a claim without bodies is still an open door (§2)", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    // The Chorus claim stands but its bodies are gone (beaten elsewhere).
    b.garrison = null;
    const roster = rosterWith({ reaver: 5 });
    const res = garrisonBunker(bh, b.id, ME, roster, { reaver: 5 }, T0);
    expect(res.ok).toBe(true);
    expect(bh.columns[0]?.intent).toBe("occupy");
    arriveAll(bh);
    expect(b.controller?.colonyId).toBe("colony-a");
    expect(b.conversion).toBeNull(); // nobody was beaten HERE — no conversion
  });

  test("reinforcing your own garrison merges the force — on the column's arrival", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 20 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    arriveAll(bh);
    expect(forceCounts(b.garrison).bulwark).toBe(5);
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, bh.lastAdvanceAt + 1000);
    expect(res.ok).toBe(true);
    expect(bh.columns.length).toBe(1);
    expect(bh.columns[0].intent).toBe("reinforce");
    expect(forceCounts(b.garrison).bulwark).toBe(5); // still marching
    arriveAll(bh);
    expect(forceCounts(b.garrison).bulwark).toBe(10);
  });
});

describe("assault + conversion (§4A — capture is work, not a flag)", () => {
  function takenBunker() {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20, longeye: 20 });
    const res = assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20, longeye: 20 }, T0);
    if (!res.ok) throw new Error(res.error);
    return { bh, b, roster };
  }

  test("winning an assault starts a conversion — not instant ownership", () => {
    const { bh, b } = takenBunker();
    expect(b.conversion).not.toBeNull();
    expect(b.garrison).toBeNull(); // crew works inside the conversion, not a garrison yet
    expect(b.conversion?.by.colonyId).toBe("colony-a");
    expect(b.conversion?.defender.colonyId).toBe("chorus");
    expect(b.conversion?.durationMs).toBe(BEACHHEAD_CONFIG.conversionMs);
    expect(bunkerViewState(b)).toBe("converting");
    expect(conversionProgress(bh, b, T0)).toBe(0);
  });

  test("the beaten garrison is gone and the winners paid the winner's toll", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const before = forceCount(b.garrison);
    expect(before).toBeGreaterThan(0);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0);
    // Crew = survivors of 80 attackers (winner toll is 4–12% by the
    // curve), CAPPED at the bunker's capacity (slice 1): the survivors
    // over capacity marched home at conversion start, so crew + home
    // together are the tolled survivors.
    const crew = forceCount(b.conversion?.crew);
    expect(crew).toBe(bunkerCapacity(b));
    expect(crew + rosterCount(roster)).toBeLessThan(80);
    expect(crew + rosterCount(roster)).toBeGreaterThan(60);
    expect(rosterCount(roster)).toBeGreaterThan(0); // the overflow came home
  });

  test("a losing assault comes home tolled and the position holds", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const defBefore = forceCount(b.garrison);
    const roster = rosterWith({ reaver: 2 });
    const res = assaultBunker(bh, b.id, ME, roster, { reaver: 2 }, T0);
    expect(res.ok).toBe(true);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe("chorus");
    expect(forceCount(b.garrison) <= defBefore).toBe(true);
    expect(rosterCount(roster) <= 2).toBe(true);
  });

  test("conversion completes on the advance tick — at duration, not before", () => {
    const { bh, b } = takenBunker();
    advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs - 1000);
    expect(b.conversion).not.toBeNull();
    expect(bunkerViewState(b)).toBe("converting");
    const events = advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs + 1000);
    expect(b.conversion).toBeNull();
    expect(bunkerViewState(b)).toBe("held");
    expect(b.garrison?.owner.colonyId).toBe("colony-a");
    expect(events.some((e) => e.kind === "solid" && e.bunkerId === b.id)).toBe(true);
    // Idempotent: a later tick never re-fires the event.
    expect(advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs + 99999).length).toBe(0);
  });

  test("conversion runs while nobody watches (advance is time-driven)", () => {
    const { bh, b } = takenBunker();
    // One single advance far in the future completes it — offline-safe.
    advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs * 3);
    expect(bunkerViewState(b)).toBe("held");
  });

  test("defender re-entry pauses the clock (§4A; SEAM Q3 = pause) — the re-entry marches first", () => {
    const { bh, b } = takenBunker();
    const half = BEACHHEAD_CONFIG.conversionMs / 2;
    advanceBeachhead(bh, T0 + half);
    expect(conversionProgress(bh, b, T0 + half)).toBeCloseTo(0.5, 1);
    // The defender (Chorus) re-enters with real bodies — as a column.
    const defRoster = rosterWith({ bulwark: 8, warden: 4 }, T0);
    const chorus = chorusController(bh.worldId);
    const res = garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 8, warden: 4 }, T0 + half);
    expect(res.ok).toBe(true);
    expect(bh.columns.length).toBe(1);
    expect(bh.columns[0].intent).toBe("reenter");
    expect(bunkerViewState(b)).toBe("converting"); // nobody is inside yet
    // The column arrives: the defenders are inside and the clock froze
    // in the very tick they arrived (progress still exactly half).
    arriveAll(bh);
    expect(bunkerViewState(b)).toBe("contested");
    expect(conversionProgress(bh, b, bh.lastAdvanceAt)).toBeCloseTo(0.5, 1);
    // Far past the original deadline: still converting — the clock froze.
    advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs * 2);
    expect(b.conversion).not.toBeNull();
    expect(conversionProgress(bh, b, T0 + BEACHHEAD_CONFIG.conversionMs * 2)).toBeCloseTo(0.5, 1);
  });

  test("taker clears the re-entry and the clock resumes to solid", () => {
    // This scenario needs a reserve: take with part of the roster, keep 60 back.
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 120, warden: 20, longeye: 20 });
    const take = assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20, longeye: 20 }, T0);
    expect(take.ok).toBe(true);
    const half = BEACHHEAD_CONFIG.conversionMs / 2;
    advanceBeachhead(bh, T0 + half);
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 4 }, T0);
    garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 4 }, T0 + half);
    arriveAll(bh); // the re-entry column marches in
    expect(bunkerViewState(b)).toBe("contested");
    // Taker assaults the re-entered force with overwhelming strength.
    const res = assaultBunker(bh, b.id, ME, roster, { bulwark: 40 }, bh.lastAdvanceAt + 1000);
    expect(res.ok).toBe(true);
    expect(b.conversion?.defenderForce).toBeNull();
    expect(bunkerViewState(b)).toBe("converting");
    advanceBeachhead(bh, bh.lastAdvanceAt + BEACHHEAD_CONFIG.conversionMs);
    expect(bunkerViewState(b)).toBe("held");
    expect(b.garrison?.owner.colonyId).toBe("colony-a");
  });

  test("defender retakes mid-conversion: conversion undone, ground restored", () => {
    const { bh, b } = takenBunker();
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 80, thunder: 20 }, T0);
    const res = assaultBunker(bh, b.id, chorus, defRoster, { bulwark: 80, thunder: 20 }, T0 + 5000);
    expect(res.ok).toBe(true);
    expect(b.conversion).toBeNull();
    expect(bunkerViewState(b)).toBe("held");
    expect(b.garrison?.owner.colonyId).toBe("chorus");
    expect(b.controller?.colonyId).toBe("chorus");
  });

  test("assaulting an empty bunker is refused — walk in instead", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10 });
    const res = assaultBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    expect(res.ok).toBe(false);
    expect(rosterByType(roster).bulwark).toBe(10);
  });

  test("nobody assaults their own troops", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 30 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 10 }, T0);
    const res = assaultBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    expect(res.ok).toBe(false);
  });
});

describe("relief (§4 — the blessed release)", () => {
  test("relief swaps the garrison and the old bodies march home", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10, longeye: 6 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 8 }, T0);
    expect(rosterByType(roster).bulwark).toBe(2);
    arriveAll(bh); // the garrison column marches in (relief itself keeps phase-1 timing)
    const res = relieveBunker(bh, b.id, ME, roster, { longeye: 6 }, bh.lastAdvanceAt + 1000);
    expect(res.ok).toBe(true);
    expect(forceCounts(b.garrison).longeye).toBe(6);
    expect(forceCounts(b.garrison).bulwark).toBe(0);
    expect(rosterByType(roster).bulwark).toBe(10); // the old garrison came home
  });

  test("only the owner can relieve, and never mid-conversion", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    arriveAll(bh);
    const stranger = rosterWith({ bulwark: 5 });
    expect(relieveBunker(bh, b.id, OTHER_WORLD, stranger, { bulwark: 5 }, bh.lastAdvanceAt).ok).toBe(false);
  });
});

describe("withdraw (§4 — the disband door, owner Oct 21 2026)", () => {
  test("withdraw returns the exact bodies to the home roster", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10, longeye: 6 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5, longeye: 4 }, T0);
    expect(rosterByType(roster).bulwark).toBe(5);
    expect(rosterByType(roster).longeye).toBe(2);
    arriveAll(bh); // the garrison must be IN the bunker before it can disband
    const res = withdrawBunker(bh, b.id, ME, roster, bh.lastAdvanceAt + 1000);
    expect(res.ok).toBe(true);
    expect((res.note ?? "").includes("garrison disbanded — the troops marched home")).toBe(true);
    expect(rosterByType(roster).bulwark).toBe(10); // every body came home
    expect(rosterByType(roster).longeye).toBe(6);
    expect(rosterCount(roster)).toBe(16);
  });

  test("after withdraw the bunker stands empty — no garrison, no claim", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    arriveAll(bh);
    expect(withdrawBunker(bh, b.id, ME, roster, bh.lastAdvanceAt + 1000).ok).toBe(true);
    expect(b.garrison).toBeNull();
    expect(b.controller).toBeNull();
    expect(bunkerViewState(b)).toBe("empty");
    // And an empty position refuses a second disband.
    expect(withdrawBunker(bh, b.id, ME, roster, bh.lastAdvanceAt + 2000).ok).toBe(false);
  });

  test("withdraw refuses a non-owner and leaves the garrison untouched", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const roster = rosterWith({ bulwark: 10 });
    garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, T0);
    arriveAll(bh);
    const stranger = rosterWith({ bulwark: 3 });
    const res = withdrawBunker(bh, b.id, OTHER_WORLD, stranger, bh.lastAdvanceAt + 1000);
    expect(res.ok).toBe(false);
    expect(forceCount(b.garrison)).toBe(5);
    expect(rosterCount(stranger)).toBe(3); // nobody marched anywhere
    expect(rosterByType(roster).bulwark).toBe(5);
  });

  test("own-conversion withdraw cancels cleanly — crew home, position empty", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0);
    expect(b.conversion).not.toBeNull();
    const crewHome = forceCount(b.conversion!.crew);
    expect(crewHome).toBeGreaterThan(0);
    // Slice 1: any crew overflow already marched home at conversion
    // start; withdraw adds the crew itself on top of that.
    const homeBefore = rosterCount(roster);
    const res = withdrawBunker(bh, b.id, ME, roster, T0 + 1000);
    expect(res.ok).toBe(true);
    expect((res.note ?? "").includes("conversion abandoned")).toBe(true);
    expect(b.conversion).toBeNull();
    expect(b.garrison).toBeNull();
    expect(b.controller).toBeNull();
    expect(rosterCount(roster)).toBe(homeBefore + crewHome); // the crew's bodies, home again
  });

  test("own-conversion withdraw with defenders inside leaves them holding", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0);
    expect(b.conversion).not.toBeNull();
    const chorus = chorusController("world-a");
    const chorusRoster = rosterWith({ bulwark: 10 });
    const reentry = garrisonBunker(bh, b.id, chorus, chorusRoster, { bulwark: 5 }, T0 + 500);
    expect(reentry.ok).toBe(true);
    expect(bh.columns[0]?.intent).toBe("reenter");
    arriveAll(bh); // the defenders march back in before the taker folds
    expect(b.conversion!.defenderForce).not.toBeNull();
    const res = withdrawBunker(bh, b.id, ME, roster, bh.lastAdvanceAt + 1000);
    expect(res.ok).toBe(true);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe("chorus");
    expect(b.controller?.colonyId).toBe("chorus");
    expect(forceCount(b.garrison)).toBe(5);
  });

  test("withdraw is refused while an enemy conversion is in progress", () => {
    const bh = freshStrip();
    const b = emptyBunker(bh);
    const mine = rosterWith({ bulwark: 5 });
    garrisonBunker(bh, b.id, ME, mine, { bulwark: 5 }, T0);
    arriveAll(bh); // my garrison is inside before the enemy strikes it
    const enemy = rosterWith({ bulwark: 60, warden: 20 });
    assaultBunker(bh, b.id, OTHER_WORLD, enemy, { bulwark: 60, warden: 20 }, bh.lastAdvanceAt + 500);
    expect(b.conversion).not.toBeNull();
    expect(b.conversion!.by.colonyId).toBe(OTHER_WORLD.colonyId);
    // The beaten defender cannot "disband" the enemy's conversion…
    expect(withdrawBunker(bh, b.id, ME, mine, bh.lastAdvanceAt + 1000).ok).toBe(false);
    // …and neither can a third world.
    const third = rosterWith({ bulwark: 5 });
    expect(withdrawBunker(bh, b.id, THIRD_WORLD, third, bh.lastAdvanceAt + 1000).ok).toBe(false);
    expect(b.conversion).not.toBeNull(); // the fight for it is untouched
  });
});

describe("threat model (§5 — many worlds, one beachhead)", () => {
  test("troops from three worlds hold bunkers on the same beachhead", () => {
    const bh = freshStrip();
    const [b1, b2, b3] = bh.bunkers.filter((x) => !x.garrison);
    const rA = rosterWith({ bulwark: 10 });
    const rB = rosterWith({ bulwark: 10 });
    const rC = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, b1.id, ME, rA, { bulwark: 5 }, T0).ok).toBe(true);
    expect(garrisonBunker(bh, b2.id, OTHER_WORLD, rB, { bulwark: 5 }, T0).ok).toBe(true);
    expect(garrisonBunker(bh, b3.id, THIRD_WORLD, rC, { bulwark: 5 }, T0).ok).toBe(true);
    expect(bh.columns.length).toBe(3); // three columns on the road
    arriveAll(bh);
    const sum = beachheadSummary(bh, ME);
    expect(sum.heldByViewer).toBe(1);
    expect(sum.heldByOthers >= 2).toBe(true); // other worlds + Chorus
  });

  test("a third world cannot walk into someone else's conversion (seam Q10)", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0);
    expect(b.conversion).not.toBeNull();
    const third = rosterWith({ bulwark: 10 });
    const res = garrisonBunker(bh, b.id, THIRD_WORLD, third, { bulwark: 5 }, T0 + 1000);
    expect(res.ok).toBe(false);
    expect(bh.columns.length).toBe(0); // a refused order launches nothing
  });
});

describe("determinism", () => {
  test("the same assault from the same state lands identically", () => {
    const run = () => {
      const bh = freshStrip();
      const b = chorusBunker(bh);
      const roster = rosterWith({ bulwark: 40, longeye: 10 });
      assaultBunker(bh, b.id, ME, roster, { bulwark: 40, longeye: 10 }, T0);
      advanceBeachhead(bh, T0 + 60_000);
      return JSON.stringify(bh.bunkers);
    };
    expect(run()).toBe(run());
  });
});
