// BEACHHEADS SLICE 1 — capacity by size + the satellite read
// (design/beachhead-build.md, Oct 22 2026 rulings 1+2).
// Pins: deterministic size derivation in depth bands, capacity math,
// enforcement on every garrison-family verb path with grandfathering,
// the assault crew cap (overflow marches home at conversion start), the
// emplaced-kit seam, and the satellite read's blindness — another
// holder's counts exist NOWHERE in the read, the viewer's own in full.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  advanceBeachhead,
  assaultBunker,
  bunkerCapacity,
  bunkerDefenses,
  bunkerSize,
  chorusController,
  deriveBunkerSize,
  forceCount,
  forceCounts,
  forcePower,
  garrisonBunker,
  generateBeachheadLayout,
  relieveBunker,
  satelliteReadBeachhead,
  satelliteReadBunker,
  seedFirstStripBeachhead,
  type Beachhead,
  type Bunker,
  type BunkerSize,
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

function emptyBunkerOfSize(bh: Beachhead, size: BunkerSize): Bunker {
  const b = bh.bunkers.find((x) => !x.garrison && !x.conversion && bunkerSize(x) === size);
  if (!b) throw new Error(`no empty ${size} bunker in strip`);
  return b;
}

function chorusBunker(bh: Beachhead): Bunker {
  const b = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus");
  if (!b) throw new Error("no chorus bunker in strip");
  return b;
}

/** Slice 2: march every column on the beachhead to its arrival (one
 *  advance to the latest ETA resolves them all, in departAt order).
 *  Capacity REFUSALS happen at launch and need no march; this helper is
 *  for the orders the law allows — they land only when the column does. */
function arriveAll(bh: Beachhead) {
  if (bh.columns.length === 0) return;
  advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
}

/** Recursively collect every object key in a value. */
function allKeys(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const item of v) allKeys(item, out);
  else if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      out.push(k);
      allKeys(val, out);
    }
  }
  return out;
}

/** Recursively collect every number in a value. */
function allNumbers(v: unknown, out: number[] = []): number[] {
  if (typeof v === "number") out.push(v);
  else if (Array.isArray(v)) for (const item of v) allNumbers(item, out);
  else if (v && typeof v === "object") for (const val of Object.values(v as Record<string, unknown>)) allNumbers(val, out);
  return out;
}

const COUNTISH = /count|total|power|crew|garrison|defenderForce|parts/i;

describe("size derivation (slice 1 — depth bands, deterministic)", () => {
  test("bands hold across generated layouts: shore never small, every band in its pair", () => {
    const bands: Record<string, BunkerSize[]> = {
      shore: ["fortress", "bastion"],
      mid: ["bastion", "outpost"],
      rear: ["outpost", "bastion"],
    };
    for (const id of ["bh-x", "bh-t", "bh-z9", "bh-long-name"]) {
      const { bunkers } = generateBeachheadLayout(id, 50);
      for (const b of bunkers) {
        expect(bands[b.depth].includes(bunkerSize(b))).toBe(true);
        expect(b.size).toBeDefined(); // generation stamps it
        expect(b.size).toBe(bunkerSize(b));
      }
      // The shore of a full strip fields BOTH its sizes (the shell is
      // the toughest line, never a row of outposts).
      const shoreSizes = new Set(bunkers.filter((b) => b.depth === "shore").map((b) => b.size));
      expect(shoreSizes.has("outpost")).toBe(false);
    }
    const big = generateBeachheadLayout("bh-x", 1000);
    for (const b of big.bunkers) expect(bands[b.depth].includes(bunkerSize(b))).toBe(true);
  });

  test("determinism: derive twice, equal — and an unstamped bunker derives its stamped value", () => {
    const { bunkers } = generateBeachheadLayout("bh-x", 50);
    for (const b of bunkers) {
      expect(deriveBunkerSize(b.id, b.depth)).toBe(deriveBunkerSize(b.id, b.depth));
      const unstamped: Bunker = { ...b, size: undefined };
      expect(bunkerSize(unstamped)).toBe(b.size);
      expect(bunkerSize(unstamped)).toBe(bunkerSize(b));
    }
  });

  test("stored size wins over derivation (a stamped bunker keeps its size)", () => {
    const bh = freshStrip();
    const b = bh.bunkers[0];
    const derived = deriveBunkerSize(b.id, b.depth);
    const stored: BunkerSize = derived === "outpost" ? "fortress" : "outpost";
    b.size = stored;
    expect(bunkerSize(b)).toBe(stored);
    expect(bunkerCapacity(b)).toBe(BEACHHEAD_CONFIG.capacityBySize[stored]);
  });
});

describe("capacity math (slice 1)", () => {
  test("capacityBySize is the ruled calibration and bunkerCapacity reads it by size", () => {
    expect(BEACHHEAD_CONFIG.capacityBySize).toEqual({ outpost: 12, bastion: 24, fortress: 48 });
    const bh = freshStrip();
    for (const size of ["outpost", "bastion", "fortress"] as BunkerSize[]) {
      const b = bh.bunkers.find((x) => bunkerSize(x) === size);
      if (!b) throw new Error(`no ${size} in strip`);
      expect(bunkerCapacity(b)).toBe(BEACHHEAD_CONFIG.capacityBySize[size]);
    }
  });
});

describe("capacity enforcement — garrison paths (slice 1)", () => {
  test("occupy: over capacity refused with the plain line, at capacity allowed", () => {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "outpost"); // holds 12
    const roster = rosterWith({ bulwark: 30 });
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 13 }, T0);
    expect(res.ok).toBe(false);
    expect(res.error).toBe("That outpost bunker holds 12 — this order would put 13 inside.");
    expect(b.garrison).toBeNull(); // a refused order mutates nothing
    expect(bh.columns.length).toBe(0); // …and launches nothing (refusals happen at launch)
    expect(rosterByType(roster).bulwark).toBe(30);
    const at = garrisonBunker(bh, b.id, ME, roster, { bulwark: 12 }, T0);
    expect(at.ok).toBe(true);
    expect(bh.columns.length).toBe(1); // slice 2: a legal order marches…
    arriveAll(bh);
    expect(forceCount(b.garrison)).toBe(12); // …and the full force lands
  });

  test("reinforce own garrison: the MERGED force must fit", () => {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "bastion"); // holds 24
    const roster = rosterWith({ bulwark: 40 });
    expect(garrisonBunker(bh, b.id, ME, roster, { bulwark: 20 }, T0).ok).toBe(true);
    arriveAll(bh);
    expect(forceCount(b.garrison)).toBe(20);
    const over = garrisonBunker(bh, b.id, ME, roster, { bulwark: 5 }, bh.lastAdvanceAt);
    expect(over.ok).toBe(false);
    expect(over.error).toBe("That bastion bunker holds 24 — this order would put 25 inside.");
    expect(forceCount(b.garrison)).toBe(20);
    expect(garrisonBunker(bh, b.id, ME, roster, { bulwark: 4 }, bh.lastAdvanceAt).ok).toBe(true);
    arriveAll(bh);
    expect(forceCount(b.garrison)).toBe(24);
  });

  test("conversion crew reinforce: merged crew must fit; filling exactly to capacity allowed", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh); // a bastion, holds 24
    expect(bunkerCapacity(b)).toBe(24);
    const roster = rosterWith({ bulwark: 60 });
    // A modest winning strike leaves a crew of 14 — under capacity.
    expect(assaultBunker(bh, b.id, ME, roster, { bulwark: 16 }, T0).ok).toBe(true);
    expect(forceCount(b.conversion?.crew)).toBe(14);
    // Slice 2: the reinforcement now MARCHES, and this bunker's Chorus
    // neighbors field thunder — their siege toll would tax the column
    // on the approach (that math is slice 2's own test). This test pins
    // CAPACITY, so clear the approach guns in setup.
    for (const other of bh.bunkers) {
      if (other.garrison) other.garrison.parts = other.garrison.parts.filter((p) => p.type !== "thunder");
    }
    expect(garrisonBunker(bh, b.id, ME, roster, { bulwark: 10 }, T0).ok).toBe(true);
    expect(bh.columns[0]?.intent).toBe("crew");
    arriveAll(bh);
    expect(forceCount(b.conversion?.crew)).toBe(24); // exactly at capacity
    const over = garrisonBunker(bh, b.id, ME, roster, { bulwark: 1 }, bh.lastAdvanceAt);
    expect(over.ok).toBe(false);
    expect(over.error).toBe("That bastion bunker holds 24 — this order would put 25 inside.");
    expect(forceCount(b.conversion?.crew)).toBe(24);
  });

  test("defender re-entry and restock: the defenderForce must fit", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh); // bastion, holds 24
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 40 });
    const over = garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 25 }, T0);
    expect(over.ok).toBe(false);
    expect(over.error).toBe("That bastion bunker holds 24 — this order would put 25 inside.");
    expect(b.conversion?.defenderForce).toBeNull();
    // Re-enter at 20, restock +5 refused (25 merged), +4 allowed (24).
    expect(garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 20 }, T0).ok).toBe(true);
    expect(bh.columns[0]?.intent).toBe("reenter");
    arriveAll(bh);
    expect(forceCount(b.conversion?.defenderForce)).toBe(20);
    const restockOver = garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 5 }, bh.lastAdvanceAt);
    expect(restockOver.ok).toBe(false);
    expect(restockOver.error).toBe("That bastion bunker holds 24 — this order would put 25 inside.");
    expect(garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 4 }, bh.lastAdvanceAt).ok).toBe(true);
    expect(bh.columns[0]?.intent).toBe("restock");
    arriveAll(bh);
    expect(forceCount(b.conversion?.defenderForce)).toBe(24);
  });

  test("relieve: the relief force must fit; at capacity allowed", () => {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "bastion"); // holds 24
    const roster = rosterWith({ bulwark: 60 });
    expect(garrisonBunker(bh, b.id, ME, roster, { bulwark: 10 }, T0).ok).toBe(true);
    arriveAll(bh);
    const over = relieveBunker(bh, b.id, ME, roster, { bulwark: 25 }, bh.lastAdvanceAt);
    expect(over.ok).toBe(false);
    expect(over.error).toBe("That bastion bunker holds 24 — this order would put 25 inside.");
    expect(forceCount(b.garrison)).toBe(10); // the old garrison never left
    const at = relieveBunker(bh, b.id, ME, roster, { bulwark: 24 }, bh.lastAdvanceAt);
    expect(at.ok).toBe(true);
    expect(forceCount(b.garrison)).toBe(24);
    expect(rosterByType(roster).bulwark).toBe(60 - 24); // 10 relieved home, 24 out
  });
});

describe("grandfathering (slice 1 — an over-capacity phase-1 garrison may shrink, never grow)", () => {
  function overCapacityBastion() {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "bastion"); // holds 24
    // A phase-1 save's garrison, written before the capacity law existed.
    b.garrison = { owner: ME, parts: [{ type: "bulwark", tier: 1, count: 30 }], committedAt: T0 };
    b.controller = ME;
    return { bh, b };
  }

  test("growing an over-capacity garrison is refused; the garrison itself is untouched", () => {
    const { bh, b } = overCapacityBastion();
    const roster = rosterWith({ bulwark: 10 });
    const res = garrisonBunker(bh, b.id, ME, roster, { bulwark: 1 }, T0);
    expect(res.ok).toBe(false);
    expect(res.error).toBe("That bastion bunker holds 24 — this order would put 31 inside.");
    expect(forceCount(b.garrison)).toBe(30);
    expect(rosterByType(roster).bulwark).toBe(10);
  });

  test("relieving an over-capacity garrison with a fitting force succeeds; a bigger relief is refused", () => {
    const { bh, b } = overCapacityBastion();
    const roster = rosterWith({ bulwark: 40 });
    const bigger = relieveBunker(bh, b.id, ME, roster, { bulwark: 31 }, T0);
    expect(bigger.ok).toBe(false);
    expect(bigger.error).toBe("That bastion bunker holds 24 — this order would put 31 inside.");
    expect(forceCount(b.garrison)).toBe(30);
    const fitting = relieveBunker(bh, b.id, ME, roster, { bulwark: 20 }, T0);
    expect(fitting.ok).toBe(true);
    expect(forceCount(b.garrison)).toBe(20); // shrunk under the law
    expect(rosterByType(roster).bulwark).toBe(40 - 20 + 30); // relief out, the 30 home
  });

  test("relieving with a still-over-capacity but SMALLER force also succeeds (shrink, not grow)", () => {
    const { bh, b } = overCapacityBastion();
    const roster = rosterWith({ bulwark: 40 });
    const shrink = relieveBunker(bh, b.id, ME, roster, { bulwark: 26 }, T0);
    expect(shrink.ok).toBe(true);
    expect(forceCount(b.garrison)).toBe(26);
  });
});

describe("assault crew overflow (slice 1 — capped at conversion start, excess marches home)", () => {
  test("survivors over capacity return home immediately; the crew is the fitting remainder", () => {
    const bh = freshStrip();
    const b = bh.bunkers.find((x) => x.id === "bk-bh-t-31")!; // Chorus fortress, holds 48
    expect(bunkerSize(b)).toBe("fortress");
    expect(b.garrison?.owner.colonyId).toBe("chorus");
    const roster = rosterWith({ bulwark: 90, warden: 10 });
    const res = assaultBunker(bh, b.id, ME, roster, { bulwark: 90, warden: 10 }, T0);
    expect(res.ok).toBe(true);
    const crew = b.conversion?.crew;
    expect(forceCount(crew)).toBe(48); // exactly capacity
    // Trimmed from the END of the parts list: bulwark (first part) fills
    // the bunker alone, so no warden stands in the crew — every surviving
    // warden marched home with the overflow.
    expect(forceCounts(crew).warden).toBe(0);
    expect(forceCounts(crew).bulwark).toBe(48);
    expect(rosterByType(roster).warden).toBeGreaterThan(0);
    expect(rosterCount(roster)).toBe(46); // the overflow, home at conversion start
    expect((res.note ?? "").includes("46 survivors over the bunker's 48 capacity marched home.")).toBe(true);
    // And the capped crew is what goes solid on the tick.
    advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs);
    expect(forceCount(b.garrison)).toBe(48);
  });

  test("a crew under capacity keeps every survivor — nobody marches home", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 16 });
    const res = assaultBunker(bh, b.id, ME, roster, { bulwark: 16 }, T0);
    expect(res.ok).toBe(true);
    expect(forceCount(b.conversion?.crew)).toBe(14);
    expect(rosterCount(roster)).toBe(0);
    expect((res.note ?? "").includes("marched home")).toBe(false);
  });
});

describe("emplaced seam (slice 1 — data only)", () => {
  test("bunkerDefenses returns [] when unset and the kit when set, as copies", () => {
    const bh = freshStrip();
    const b = bh.bunkers[0];
    expect(bunkerDefenses(b)).toEqual([]);
    b.emplaced = [{ kind: "tripod-plasma", name: "Tripod Plasma Gun" }];
    const defs = bunkerDefenses(b);
    expect(defs).toEqual([{ kind: "tripod-plasma", name: "Tripod Plasma Gun" }]);
    defs.push({ kind: "x", name: "y" });
    expect(b.emplaced.length).toBe(1); // the bunker's own array is not handed out
  });
});

describe("satellite read (slice 1 — ruling 1: presence yes, counts never)", () => {
  test("a non-viewer reading a held enemy bunker sees presence and NO force numbers anywhere", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh); // the seeded Chorus garrison: 13 troops
    expect(forceCount(b.garrison)).toBe(13);
    const read = satelliteReadBunker(bh, b, ME, T0);
    expect(read.id).toBe(b.id);
    expect(read.sectorId).toBe(b.sectorId);
    expect(read.x).toBe(b.x);
    expect(read.y).toBe(b.y);
    expect(read.depth).toBe(b.depth);
    expect(read.size).toBe(bunkerSize(b));
    expect(read.capacity).toBe(bunkerCapacity(b));
    expect(read.viewState).toBe("held");
    expect(read.holder?.colonyId).toBe("chorus");
    expect(read.conversionProgress).toBe(0);
    expect(read.defenses).toEqual([]);
    expect(read.ownForce).toBeNull();
    // No count-ish field exists anywhere in the object…
    for (const k of allKeys(read)) expect(COUNTISH.test(k)).toBe(false);
    // …and the garrison's 13 appears in no number in the read (the only
    // numbers are position, capacity metadata, and progress).
    for (const n of allNumbers(read)) expect(n).not.toBe(13);
    // The raw bunker is not reachable: no garrison/conversion/controller keys.
    expect("garrison" in read).toBe(false);
    expect("conversion" in read).toBe(false);
    expect("controller" in read).toBe(false);
  });

  test("the viewer reads their OWN garrison in full; everyone else reads none of it", () => {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "bastion");
    const roster = rosterWith({ bulwark: 10, warden: 6 });
    expect(garrisonBunker(bh, b.id, ME, roster, { bulwark: 5, warden: 3 }, T0).ok).toBe(true);
    arriveAll(bh);
    const mine = satelliteReadBunker(bh, b, ME, bh.lastAdvanceAt);
    expect(mine.holder?.colonyId).toBe(ME.colonyId);
    expect(mine.ownForce).not.toBeNull();
    expect(mine.ownForce?.total).toBe(8);
    expect(mine.ownForce?.counts.bulwark).toBe(5);
    expect(mine.ownForce?.counts.warden).toBe(3);
    expect(mine.ownForce?.power).toBe(forcePower(b.garrison));
    const theirs = satelliteReadBunker(bh, b, OTHER_WORLD, T0);
    expect(theirs.ownForce).toBeNull();
    for (const k of allKeys(theirs)) expect(COUNTISH.test(k)).toBe(false);
    for (const n of allNumbers(theirs)) expect(n).not.toBe(8);
  });

  test("mid-conversion, a third party sees the taker, the progress — and neither force", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 8 });
    expect(garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 5 }, T0).ok).toBe(true);
    arriveAll(bh); // the re-entry column marches in
    expect(b.conversion?.defenderForce).not.toBeNull();

    const read = satelliteReadBunker(bh, b, THIRD_WORLD, bh.lastAdvanceAt);
    expect(read.viewState).toBe("contested");
    expect(read.holder?.colonyId).toBe(ME.colonyId); // presence: the taker
    expect(read.ownForce).toBeNull();
    for (const k of allKeys(read)) expect(COUNTISH.test(k)).toBe(false);
    // Neither the crew's capped 24 nor the defenders' 5 leaks as a number
    // (24 may appear ONLY as the capacity metadata itself).
    const nums = allNumbers(read);
    expect(nums.filter((n) => n === 24).length).toBe(1); // capacity, once
    expect(nums.includes(5)).toBe(false);
  });

  test("mid-conversion, taker and defender each read ONLY their own force in full", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    const chorus = chorusController(bh.worldId);
    const defRoster = rosterWith({ bulwark: 8 });
    expect(garrisonBunker(bh, b.id, chorus, defRoster, { bulwark: 5 }, T0).ok).toBe(true);
    arriveAll(bh); // the re-entry column marches in

    const takerRead = satelliteReadBunker(bh, b, ME, bh.lastAdvanceAt);
    expect(takerRead.ownForce?.total).toBe(forceCount(b.conversion?.crew));
    expect(takerRead.ownForce?.counts).toEqual(forceCounts(b.conversion?.crew));
    expect(takerRead.ownForce?.power).toBe(forcePower(b.conversion?.crew));

    const defenderRead = satelliteReadBunker(bh, b, chorus, bh.lastAdvanceAt);
    expect(defenderRead.ownForce?.total).toBe(5);
    expect(defenderRead.ownForce?.counts.bulwark).toBe(5);
    expect(defenderRead.ownForce?.power).toBe(forcePower(b.conversion?.defenderForce));
    // The defender's read carries no second force: exactly one counts block.
    expect(allKeys(defenderRead).filter((k) => k === "counts").length).toBe(1);
  });

  test("conversion progress reads for every viewer (work from orbit is not a count)", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    const roster = rosterWith({ bulwark: 60, warden: 20 });
    expect(assaultBunker(bh, b.id, ME, roster, { bulwark: 60, warden: 20 }, T0).ok).toBe(true);
    advanceBeachhead(bh, T0 + BEACHHEAD_CONFIG.conversionMs / 2);
    for (const viewer of [ME, OTHER_WORLD, THIRD_WORLD]) {
      expect(satelliteReadBunker(bh, b, viewer).conversionProgress).toBeCloseTo(0.5, 2);
    }
  });

  test("defenses seam: emplaced kit surfaces in the read for any viewer", () => {
    const bh = freshStrip();
    const b = chorusBunker(bh);
    b.emplaced = [{ kind: "tripod-plasma", name: "Tripod Plasma Gun" }];
    const read = satelliteReadBunker(bh, b, ME, T0);
    expect(read.defenses).toEqual([{ kind: "tripod-plasma", name: "Tripod Plasma Gun" }]);
    expect(read.ownForce).toBeNull(); // defenses are public; the garrison is not
  });

  test("satelliteReadBeachhead reads the whole front under the same discipline", () => {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "bastion");
    const roster = rosterWith({ bulwark: 10 });
    expect(garrisonBunker(bh, b.id, ME, roster, { bulwark: 4 }, T0).ok).toBe(true);
    arriveAll(bh);
    // Slice 2: the beachhead read is { bunkers, columns } — the bunker
    // discipline is unchanged; no columns remain once the march lands.
    const reads = satelliteReadBeachhead(bh, ME, bh.lastAdvanceAt).bunkers;
    expect(reads.length).toBe(bh.bunkers.length);
    expect(reads.map((r) => r.id)).toEqual(bh.bunkers.map((x) => x.id));
    // Exactly one bunker on the whole front is ME's — exactly one full read.
    expect(reads.filter((r) => r.ownForce !== null).length).toBe(1);
    expect(reads.find((r) => r.id === b.id)?.ownForce?.total).toBe(4);
    for (const r of reads) {
      if (r.ownForce === null) for (const k of allKeys(r)) expect(COUNTISH.test(k)).toBe(false);
    }
  });

  test("an empty bunker's read: no holder, no force, size and capacity plain", () => {
    const bh = freshStrip();
    const b = emptyBunkerOfSize(bh, "fortress");
    const read = satelliteReadBunker(bh, b, ME, T0);
    expect(read.viewState).toBe("empty");
    expect(read.holder).toBeNull();
    expect(read.ownForce).toBeNull();
    expect(read.size).toBe("fortress");
    expect(read.capacity).toBe(48);
  });
});
