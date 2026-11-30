// ============================================================================
// §1E PINS — COMMANDED BOMBARDMENT ACROSS BUNKER BOUNDARIES.
//
// Owner ruling (Hans, Nov 3 2026): a Trebuchet's reach is real across
// the beachhead — "everybody within 3 miles of me that is an enemy" is
// a target. FIRST SHOT IS FAIR. A turret still being built is a valid
// target; destroyed mid-build the placement is LOST (no pack back).
//
// Pinned here:
//   · a cross-section shot lands and damages (painted, spotter rule)
//   · blind fire spreads by the target's width (the locked falloff)
//   · out of range refused — and the RANGE TABLE governs: the same
//     geometry refuses a Thunder and admits the Trebuchet
//   · a construction target takes damage and dies as a lost placement
//   · own-section fire unchanged (same math, same result)
//   · THE SUPPLY LAW: an unfed depot refuses; plan order rules
//   · the other arcing guns ride the same path (Thunder full shell,
//     Thresher salvo total); a direct-fire gun cannot bombard
//   · refusals: your own gun, a still-building gun as the shooter,
//     a bunker you don't hold
//   · defender visibility: the shot is on the public ordnance sky
//
// Fixture note: emplaced kit is built through kit() — it stamps the
// name exactly as emplaceTurret does ({ kind, name: spec.name });
// EmplacedKit.name is required and every reader names kit by it.
// ============================================================================

import { describe, expect, test } from "bun:test";
import {
  bombardBunker,
  defenseListAt,
  satelliteReadBeachhead,
  TURRETS,
  type Beachhead,
  type Bunker,
  type ControllerRef,
  type EmplacedKit,
  type FieldedTurretRecord,
  type TurretKind,
} from "./beachheads";
import { siegeFalloff } from "./battle-scene-model";
import type { TroopType } from "./troops";

const T0 = 1_700_000_000_000;
const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const OTHER: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

type FireArgs = {
  actor: ControllerRef;
  from: string;
  gun: number;
  to: string;
  idx: number;
  fielded?: FieldedTurretRecord[];
};
const fire = (bh: Beachhead, o: FireArgs) =>
  bombardBunker(bh, o.from, o.actor, o.gun, o.to, o.idx, o.fielded, T0);

/** Emplaced kit the way emplaceTurret stamps it. */
const kit = (kind: TurretKind): EmplacedKit => ({ kind, name: TURRETS[kind].name });
const emOf = (b: Bunker): EmplacedKit[] => b.emplaced ?? [];

function mkBunker(id: string, sectorId: string, x: number, y = 0.5, size: Bunker["size"] = "outpost"): Bunker {
  return {
    id, sectorId, x, y, depth: "mid", size,
    controller: null, garrison: null, conversion: null, emplaced: [], depot: 0,
  };
}
function hold(b: Bunker, owner: ControllerRef = ME, troops: Partial<Record<TroopType, number>> = { bulwark: 4 }) {
  b.garrison = {
    owner,
    parts: Object.entries(troops)
      .filter(([, c]) => (c ?? 0) > 0)
      .map(([type, count]) => ({ type: type as TroopType, tier: 1 as const, count: count ?? 0 })),
    committedAt: T0,
  };
  b.controller = owner;
}
function mkBh(sectorCount: number, bunkers: Bunker[]): Beachhead {
  return {
    id: "bh-x", name: "X", worldId: "world-a", layoutV: 2,
    sectors: Array.from({ length: sectorCount }, (_, i) => ({
      id: `s${i}`, index: i, label: `Sector ${i}`, bunkerIds: [],
    })),
    bunkers, columns: [], columnSeq: 0, createdAt: T0, lastAdvanceAt: T0,
  };
}

/** The cross-boundary stage: 2 sectors. F (mine, sector 0) carries a
 *  Longeye Post + Trebuchet on a full depot; T (the enemy's, sector 1)
 *  carries one Chaingun. F→T = 0.5 × 2 sections = 1,609.34 m. */
function crossStage() {
  const F = mkBunker("bk-f", "s0", 0.10);
  hold(F);
  F.emplaced = [kit("longeye-post"), kit("trebuchet")];
  F.depot = 96;
  const T = mkBunker("bk-t", "s1", 0.60);
  hold(T, OTHER);
  T.emplaced = [kit("chaingun")];
  T.depot = 96;
  return { bh: mkBh(2, [F, T]), F, T };
}

describe("§1E bombardment — across the boundary", () => {
  test("cross-boundary shot lands and damages — painted by the Longeye Post", () => {
    const { bh, F, T } = crossStage();
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    expect(r.error).toBeUndefined();
    expect(r.fired?.painted).toBe(true);
    expect(r.fired?.damage).toBeCloseTo(0.75, 6);
    expect(emOf(T)[0]!.hp01).toBeCloseTo(0.25, 6);
    // THE SUPPLY LAW: the shot paid the Trebuchet's feedPerFight (8).
    expect(F.depot).toBe(88);
    // The shell is on the public sky.
    expect(bh.ordnance).toHaveLength(1);
    expect(bh.ordnance![0]!.kind).toBe("trebuchet");
    expect(bh.ordnance![0]!.toBunkerId).toBe("bk-t");
    // The defender hears it, named.
    expect((r.defenderNote ?? "").includes("Trebuchet")).toBe(true);
    expect((r.defenderNote ?? "").includes("Chaingun")).toBe(true);
  });

  test("the second shell destroys — the gun leaves the bunker at once", () => {
    const { bh, T } = crossStage();
    fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    expect(r.fired?.destroyed).toBe(true);
    expect(emOf(T)).toHaveLength(0);
    expect((r.note ?? "").includes("DESTROYED")).toBe(true);
    expect((r.defenderNote ?? "").includes("DESTROYED")).toBe(true);
  });

  test("blind fire spreads by the target's width — less lands than painted", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("trebuchet")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s1", 0.60, 0.5, "bastion");
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(2, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 0, to: "bk-t", idx: 0 });
    expect(r.fired?.painted).toBe(false);
    // Impact = half the bastion's width (19 m / 2 = 9.5 m) down the
    // LOCKED falloff ladder — the wiring is pinned, not a magic number.
    expect(r.fired?.damage).toBeCloseTo(0.75 * siegeFalloff(9.5), 6);
    expect(r.fired!.damage).toBeLessThan(0.75);
  });

  test("defender visibility: the satellite read carries the shell while it flies", () => {
    const { bh } = crossStage();
    fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    const read = satelliteReadBeachhead(bh, OTHER, T0);
    expect(read.ordnance).toHaveLength(1);
    expect(read.ordnance[0]!.kind).toBe("trebuchet");
    expect(read.ordnance[0]!.fromBunkerId).toBe("bk-f");
    expect(read.ordnance[0]!.toBunkerId).toBe("bk-t");
  });
});

describe("§1E bombardment — the range table governs", () => {
  test("out of range refused — nothing moves, no shell, no feed spent", () => {
    const F = mkBunker("bk-f", "s0", 0.02);
    hold(F);
    F.emplaced = [kit("trebuchet")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s3", 0.98);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(4, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 0, to: "bk-t", idx: 0 });
    expect((r.error ?? "").includes("Out of range")).toBe(true);
    expect((r.error ?? "").includes("4828")).toBe(true);
    expect(F.depot).toBe(96);
    expect(emOf(T)[0]!.hp01).toBeUndefined();
    expect(bh.ordnance ?? []).toHaveLength(0);
  });

  test("the same geometry refuses a Thunder and admits the Trebuchet", () => {
    // 4 sectors; F x=0.02 → T x=0.55 = 0.53 × 6,437.36 ≈ 3,412 m:
    // past Thunder reach (3,219), inside Trebuchet reach (4,828).
    const F = mkBunker("bk-f", "s0", 0.02);
    hold(F);
    F.emplaced = [kit("thunder-turret"), kit("trebuchet")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s2", 0.55);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(4, [F, T]);
    const thunder = fire(bh, { actor: ME, from: "bk-f", gun: 0, to: "bk-t", idx: 0 });
    expect((thunder.error ?? "").includes("Out of range")).toBe(true);
    const treb = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    // Blind (no post): the Trebuchet's shell landed by the falloff of
    // the outpost's half-width (13 m / 2 = 6.5 m).
    expect(treb.error).toBeUndefined();
    expect(treb.fired?.damage).toBeCloseTo(0.75 * siegeFalloff(6.5), 6);
  });

  test("the other arcing guns ride the same path — Thunder's full shell, the Thresher's salvo", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("longeye-post"), kit("thunder-turret"), kit("rocket-turret")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s1", 0.60);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun"), kit("flak-turret")];
    const bh = mkBh(2, [F, T]);
    const thunder = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    expect(thunder.fired?.damage).toBeCloseTo(1.0, 6);
    expect(thunder.fired?.destroyed).toBe(true); // 1.00 shell vs 1.00 hull
    const thresher = fire(bh, { actor: ME, from: "bk-f", gun: 2, to: "bk-t", idx: 0 });
    expect(thresher.fired?.damage).toBeCloseTo(0.6, 6); // 4 rockets × 0.15
    expect(emOf(T)).toHaveLength(1);
    expect(emOf(T)[0]!.kind).toBe("flak-turret");
    expect(emOf(T)[0]!.hp01).toBeCloseTo(0.4, 6);
  });

  test("a direct-fire gun cannot bombard — refused by name", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("chaingun")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s1", 0.60);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(2, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 0, to: "bk-t", idx: 0 });
    expect((r.error ?? "").includes("not a bombardment piece")).toBe(true);
  });
});

describe("§1E bombardment — the construction target", () => {
  function buildStage() {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("longeye-post"), kit("trebuchet")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s1", 0.60);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const fielded: FieldedTurretRecord[] = [
      { id: "pt-thunder-1", kind: "thunder-turret", spotId: "bk-t", status: "building", readyAt: T0 + 7 * 60_000 },
    ];
    return { bh: mkBh(2, [F, T]), F, T, fielded };
  }

  test("a turret still building takes damage on the same hull", () => {
    const { bh, fielded } = buildStage();
    const list = defenseListAt(bh.bunkers[1]!, fielded, T0);
    expect(list.map((d) => d.kind)).toEqual(["chaingun", "thunder-turret"]);
    expect(list[1]!.building).toBe(true);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 1, fielded });
    expect(r.error).toBeUndefined();
    expect(r.fired?.targetBuilding).toBe(true);
    expect(fielded[0]!.hp01).toBeCloseTo(0.25, 6);
    expect(fielded).toHaveLength(1); // damaged, still building
  });

  test("destroyed mid-build: the placement is LOST — the record is gone, nothing comes back", () => {
    const { bh, fielded } = buildStage();
    fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 1, fielded });
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 1, fielded });
    expect(r.fired?.destroyed).toBe(true);
    // The placement died with the build: the fielded record is gone.
    // No pack is credited anywhere in the judge — the caller's array
    // losing the record IS the loss (packs only return on dismantle).
    expect(fielded).toHaveLength(0);
    expect((r.defenderNote ?? "").includes("half-built")).toBe(true);
    expect((r.defenderNote ?? "").includes("placement is lost")).toBe(true);
  });

  test("a gun still building cannot fire a commanded shot", () => {
    const { bh, fielded } = buildStage();
    const r = fire(bh, { actor: OTHER, from: "bk-t", gun: 1, to: "bk-f", idx: 1, fielded });
    expect((r.error ?? "").includes("still building")).toBe(true);
  });
});

describe("§1E bombardment — law and refusals", () => {
  test("own-section fire unchanged — same distance and paint, same shell result", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("longeye-post"), kit("trebuchet")];
    F.depot = 96;
    const T = mkBunker("bk-t", "s0", 0.30); // SAME sector as F
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(2, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    expect(r.error).toBeUndefined();
    expect(r.fired?.damage).toBeCloseTo(0.75, 6);
    expect(emOf(T)[0]!.hp01).toBeCloseTo(0.25, 6);
  });

  test("THE SUPPLY LAW: an unfed depot refuses — NO FEED, nothing moves", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("trebuchet")];
    F.depot = 4; // the Trebuchet eats 8
    const T = mkBunker("bk-t", "s1", 0.60);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(2, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 0, to: "bk-t", idx: 0 });
    expect((r.error ?? "").includes("NO FEED")).toBe(true);
    expect(F.depot).toBe(4);
    expect(emOf(T)[0]!.hp01).toBeUndefined();
    expect(bh.ordnance ?? []).toHaveLength(0);
  });

  test("feed plan order rules: an earlier gun's appetite starves the Trebuchet", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("chaingun"), kit("trebuchet")]; // chaingun eats 2 first
    F.depot = 8; // 8 − 2 = 6 left < the Trebuchet's 8
    const T = mkBunker("bk-t", "s1", 0.60);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(2, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    expect((r.error ?? "").includes("NO FEED")).toBe(true);
    expect(F.depot).toBe(8);
  });

  test("your own gun is refused; a bunker you don't hold refuses", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.emplaced = [kit("longeye-post"), kit("trebuchet")];
    F.depot = 96;
    const MINE2 = mkBunker("bk-m2", "s1", 0.60);
    hold(MINE2, ME); // my own second bunker — its guns are mine
    MINE2.emplaced = [kit("chaingun")];
    const T = mkBunker("bk-t", "s1", 0.80);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const bh = mkBh(2, [F, MINE2, T]);
    const own = fire(bh, { actor: ME, from: "bk-f", gun: 1, to: "bk-m2", idx: 0 });
    expect((own.error ?? "").includes("your own")).toBe(true);
    const alien = fire(bh, { actor: OTHER, from: "bk-f", gun: 1, to: "bk-t", idx: 0 });
    expect((alien.error ?? "").includes("Only the bunker's holder")).toBe(true);
  });

  test("a fielded live Trebuchet fires the same shot", () => {
    const F = mkBunker("bk-f", "s0", 0.10);
    hold(F);
    F.depot = 96;
    const T = mkBunker("bk-t", "s1", 0.60);
    hold(T, OTHER);
    T.emplaced = [kit("chaingun")];
    const fielded: FieldedTurretRecord[] = [
      { id: "pt-treb-1", kind: "trebuchet", spotId: "bk-f", status: "live", readyAt: T0 },
    ];
    const bh = mkBh(2, [F, T]);
    const r = fire(bh, { actor: ME, from: "bk-f", gun: 0, to: "bk-t", idx: 0, fielded });
    expect(r.error).toBeUndefined();
    expect(r.fired?.kind).toBe("trebuchet");
    expect(F.depot).toBe(88);
    expect(emOf(T)[0]!.hp01).toBeDefined();
  });
});
