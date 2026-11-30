// BEACHHEADS — TURRET SLICE 2 (design/turrets.md §§2.3/2.4/2.8/5/6,
// owner build order Oct 24 2026). Pins: the sight-layer catalog
// (Thunder the siege gun, EMP the field, Longeye Post the mast —
// book shapes, size gates, build costs); THE SPOTTER RULE (blind
// siege fires pre-sighted points at the threshold, priced by the
// LOCKED falloff; a fed Longeye Post or longeye troops paint it to
// full effect; an unfed post drops it back to blind); THE EMP FIELD
// over the judge's shield math (the strike's warden shield drinks
// turret fire and re-forms — under the field it forms once, and the
// strike's energy-cycling power slows; kinetic walks through);
// THE SUPPLY LAW across all three (a drained depot silences the
// whole array — the fight is the turretless fight — and a restock
// resurrects it); the column toll borne by a real Thunder; and
// conversion passing the sight layer to the taker, painted.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  TURRETS,
  advanceBeachhead,
  assaultBunker,
  bunkerCapacity,
  bunkerDefenses,
  bunkerDepot,
  bunkerSize,
  emplaceTurret,
  forceCounts,
  forcePower,
  garrisonBunker,
  resolveEmpField,
  resolveTurretFire,
  satelliteReadBeachhead,
  satelliteReadBunker,
  seedFirstStripBeachhead,
  stockDepot,
  thunderImpactMeters,
  turretFeedPlan,
  turretFeedPlanFor,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type CommittedForce,
  type ControllerRef,
  type TurretFireResult,
  type TurretStores,
} from "./beachheads";
import { siegeFalloff } from "./battle-scene-model";
import { addCohort, emptyRoster, rosterByType, type TroopRoster } from "./troops";

const T0 = 1_700_000_000_000;

function rosterWith(spec: Partial<Record<string, number>>, now = T0): TroopRoster {
  const r = emptyRoster();
  for (const [type, count] of Object.entries(spec)) {
    if (count) addCohort(r, type as never, count, now);
  }
  return r;
}

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const OTHER: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };
const THIRD: ControllerRef = { colonyId: "colony-c", colonyName: "Cinder", worldId: "world-c" };

function freshStrip(now = T0): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-t2", name: "Turret Test 2", worldId: "world-a", now });
}

function richStores(): TurretStores {
  return { supplies: 500, warplate: 100, plasma: 50 };
}

/** March every column on the beachhead to its arrival. */
function arriveAll(bh: Beachhead) {
  if (bh.columns.length === 0) return;
  advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
}

/** An empty bunker far enough from every Chorus gun that a marching
 *  column takes no siege toll arriving (the toll's own rule, with
 *  margin) — casualty-free setups for exact power math. */
function quietEmpty(bh: Beachhead, size?: BunkerSize): Bunker {
  const guns = bh.bunkers.filter((x) => x.garrison?.owner.colonyId === "chorus");
  const b = bh.bunkers.find(
    (x) =>
      !x.garrison &&
      !x.conversion &&
      (size === undefined || bunkerSize(x) === size) &&
      guns.every((g) => Math.hypot(g.x - x.x, g.y - x.y) > BEACHHEAD_CONFIG.siegeRange + 0.05),
  );
  if (!b) throw new Error(`no quiet empty ${size ?? "any-size"} bunker in strip`);
  return b;
}

/** ME garrisons an empty bunker of the given size (quiet when one
 *  exists) and the column arrives — the bunker is HELD. */
function holdBunker(bh: Beachhead, size: BunkerSize, spec: Partial<Record<string, number>>, quiet = true): Bunker {
  let b: Bunker | undefined;
  if (quiet) {
    try {
      b = quietEmpty(bh, size);
    } catch {
      b = undefined;
    }
  }
  if (!b) b = bh.bunkers.find((x) => !x.garrison && !x.conversion && bunkerSize(x) === size);
  if (!b) throw new Error(`no empty ${size} bunker in strip`);
  const res = garrisonBunker(bh, b.id, ME, rosterWith(spec), spec, bh.lastAdvanceAt);
  if (!res.ok) throw new Error(`garrison failed: ${res.error}`);
  arriveAll(bh);
  if (!b.garrison || b.garrison.owner.colonyId !== ME.colonyId) throw new Error("bunker not held after arrival");
  return b;
}

/** ME holds a bunker with a garrison + turrets + an exact depot. */
function fortress(
  bh: Beachhead,
  size: BunkerSize,
  garrisonSpec: Partial<Record<string, number>>,
  kinds: ("thunder-turret" | "emp-turret" | "longeye-post" | "chaingun" | "plasma-lance" | "supply-turret")[],
  depot: number,
): Bunker {
  const b = holdBunker(bh, size, garrisonSpec);
  const stores = richStores();
  for (const k of kinds) {
    const r = emplaceTurret(bh, b.id, ME, k, stores, bh.lastAdvanceAt);
    if (!r.ok) throw new Error(`emplace ${k} failed: ${r.error}`);
  }
  b.depot = depot;
  return b;
}

/** GT2 Piece 4c (the ranked-bunkers ruling) made depth rank scale a held
 *  garrison's power in the assault judge (shore ×1.30, mid ×1.15, rear
 *  ×1.00). The slice-2 tests below were calibrated at face value to
 *  measure turret/shield math — pin the fixture to the rear rank with
 *  its size frozen, so they keep measuring what they name. Depth-rank
 *  behavior itself is pinned in beachheads-gt2.test.ts. */
function pinRearRank(b: Bunker): void {
  b.size = bunkerSize(b);
  b.depth = "rear";
}

const counts = (spec: Partial<Record<string, number>>) => ({
  bulwark: 0,
  reaver: 0,
  longeye: 0,
  thunder: 0,
  warden: 0,
  ...spec,
});

// ============================================================================
// The catalog + emplacement
// ============================================================================

describe("turret slice 2 — the catalog", () => {
  test("six turrets now; the sight layer carries the book's shapes", () => {
    expect(TURRETS["thunder-turret"].sight).toBe("arcing");
    expect(TURRETS["thunder-turret"].minSize).toBe("bastion");
    // Shells are the dearest feed on the line.
    expect(TURRETS["thunder-turret"].feedPerFight).toBeGreaterThan(TURRETS["plasma-lance"].feedPerFight);
    expect(TURRETS["emp-turret"].power).toBe(0); // it kills nothing with a hull
    expect(TURRETS["emp-turret"].sight).toBe("field");
    expect(TURRETS["emp-turret"].minSize).toBe("bastion");
    expect(TURRETS["longeye-post"].power).toBe(0); // a mast, not a gun
    expect(TURRETS["longeye-post"].minSize).toBeNull(); // any bunker
    expect(TURRETS["longeye-post"].feedPerFight).toBe(1); // a trickle
    expect(TURRETS["longeye-post"].feedPerFight).toBeLessThan(TURRETS.chaingun.feedPerFight);
  });

  test("size gates: Thunder and EMP need a bastion mount; the Post mounts anywhere", () => {
    const bh = freshStrip();
    const out = holdBunker(bh, "outpost", { bulwark: 2 });
    const badT = emplaceTurret(bh, out.id, ME, "thunder-turret", richStores(), bh.lastAdvanceAt);
    expect(badT.ok).toBe(false);
    expect((badT.error ?? "").includes("needs a bastion")).toBe(true);
    const badE = emplaceTurret(bh, out.id, ME, "emp-turret", richStores(), bh.lastAdvanceAt);
    expect(badE.ok).toBe(false);
    const good = emplaceTurret(bh, out.id, ME, "longeye-post", richStores(), bh.lastAdvanceAt);
    expect(good.ok).toBe(true);
    expect(bunkerDefenses(out)).toEqual([{ kind: "longeye-post", name: "Longeye Post" }]);
  });

  test("build costs debit exactly: Thunder is supply-heavy, EMP drinks plasma", () => {
    const bh = freshStrip();
    const bas = holdBunker(bh, "bastion", { bulwark: 2 });
    const stores = richStores();
    expect(emplaceTurret(bh, bas.id, ME, "thunder-turret", stores, bh.lastAdvanceAt).ok).toBe(true);
    expect(stores.supplies).toBe(500 - 60);
    expect(stores.warplate).toBe(100 - 10);
    const fort = holdBunker(bh, "fortress", { bulwark: 2 });
    const stores2 = richStores();
    expect(emplaceTurret(bh, fort.id, ME, "emp-turret", stores2, bh.lastAdvanceAt).ok).toBe(true);
    expect(stores2.supplies).toBe(500 - 20);
    expect(stores2.plasma).toBe(50 - 25);
    const poor: TurretStores = { supplies: 500, warplate: 100, plasma: 24 };
    const bas2 = holdBunker(bh, "bastion", { bulwark: 2 });
    const short = emplaceTurret(bh, bas2.id, ME, "emp-turret", poor, bh.lastAdvanceAt);
    expect(short.ok).toBe(false);
    expect((short.error ?? "").includes("short 1 plasma")).toBe(true);
    expect(poor.plasma).toBe(24); // a refusal mutates nothing
  });

  test("the feed plan prices the sight layer in emplacement order", () => {
    const kits = [
      { kind: "thunder-turret", name: "Thunder Turret" },
      { kind: "longeye-post", name: "Longeye Post" },
    ];
    const at = (depot: number) => turretFeedPlanFor(kits, depot).map((e) => [e.spec.kind, e.fed] as const);
    expect(at(6)).toEqual([
      ["thunder-turret", true],
      ["longeye-post", false], // 6 − 6 = 0 < the trickle
    ]);
    expect(at(7)).toEqual([
      ["thunder-turret", true],
      ["longeye-post", true],
    ]);
    const emp = [{ kind: "emp-turret", name: "EMP Turret" }];
    expect(turretFeedPlanFor(emp, 2)[0].fed).toBe(false);
    expect(turretFeedPlanFor(emp, 3)[0].fed).toBe(true);
  });
});

// ============================================================================
// The spotter rule + the locked falloff
// ============================================================================

describe("turret slice 2 — thunder, the spotter rule, the locked falloff", () => {
  test("impact distance: painted lands at 2 m; blind lands at the threshold (half-width)", () => {
    const bh = freshStrip();
    const bas = bh.bunkers.find((x) => bunkerSize(x) === "bastion")!;
    const fort = bh.bunkers.find((x) => bunkerSize(x) === "fortress")!;
    expect(thunderImpactMeters(bas, true)).toBe(2);
    expect(thunderImpactMeters(bas, false)).toBe(9.5);
    expect(thunderImpactMeters(fort, false)).toBe(13.5);
    expect(siegeFalloff(2)).toBe(1);
  });

  test("blind siege is priced by the locked ladder at the threshold — not a private falloff", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.emplaced = [{ kind: "thunder-turret", name: "Thunder Turret" }];
    b.depot = 10;
    const fire = resolveTurretFire(b, counts({ bulwark: 10 }));
    expect(fire.thunderFired).toBe(1);
    expect(fire.painted).toBe(false);
    // Prey 1.0 vs bulwarks; the ladder at 9.5 m does the rest.
    expect(fire.power).toBeCloseTo(TURRETS["thunder-turret"].power * siegeFalloff(9.5), 6);
    expect(fire.power).toBeCloseTo(5.2, 6);
    expect(fire.debit).toBe(TURRETS["thunder-turret"].feedPerFight);
    const fort = quietEmpty(bh, "fortress");
    fort.emplaced = [{ kind: "thunder-turret", name: "Thunder Turret" }];
    fort.depot = 10;
    const fireF = resolveTurretFire(fort, counts({ bulwark: 10 }));
    expect(fireF.power).toBeCloseTo(TURRETS["thunder-turret"].power * siegeFalloff(13.5), 6);
    expect(fireF.power).toBeCloseTo(3.6, 6);
  });

  test("a fed Longeye Post paints: full effect, and the mast eats its trickle", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.emplaced = [
      { kind: "thunder-turret", name: "Thunder Turret" },
      { kind: "longeye-post", name: "Longeye Post" },
    ];
    b.depot = 10;
    const fire = resolveTurretFire(b, counts({ bulwark: 10 }));
    expect(fire.painted).toBe(true);
    expect(fire.power).toBeCloseTo(TURRETS["thunder-turret"].power, 6); // falloff(2 m) = 1
    expect(fire.debit).toBe(TURRETS["thunder-turret"].feedPerFight + TURRETS["longeye-post"].feedPerFight);
  });

  test("an UNFED post drops the Thunder back to blind — the paint is the feed", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.emplaced = [
      { kind: "thunder-turret", name: "Thunder Turret" },
      { kind: "longeye-post", name: "Longeye Post" },
    ];
    b.depot = TURRETS["thunder-turret"].feedPerFight; // covers the gun, not the mast
    const plan = turretFeedPlan(b);
    expect(plan.map((e) => [e.spec.kind, e.fed])).toEqual([
      ["thunder-turret", true],
      ["longeye-post", false],
    ]);
    const fire = resolveTurretFire(b, counts({ bulwark: 10 }));
    expect(fire.painted).toBe(false);
    expect(fire.power).toBeCloseTo(5.2, 6);
  });

  test("longeye TROOPS in the garrison spot too (the spotter rule's second eye)", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.emplaced = [{ kind: "thunder-turret", name: "Thunder Turret" }];
    b.depot = 10;
    b.garrison = {
      owner: ME,
      parts: [{ type: "longeye", tier: 1, count: 2 }],
      committedAt: T0,
    };
    const fire = resolveTurretFire(b, counts({ bulwark: 10 }));
    expect(fire.painted).toBe(true);
    expect(fire.power).toBeCloseTo(TURRETS["thunder-turret"].power, 6);
  });

  test("painted holds what blind loses: the same strike, two sight states", () => {
    // Blind: 10 reavers + 10 × 0.6 prey × falloff(9.5 m) 0.52 = 13.12 < 14 — falls.
    const bhB = freshStrip();
    const blind = fortress(bhB, "bastion", { reaver: 10 }, ["thunder-turret"], 10);
    pinRearRank(blind);
    const rB = assaultBunker(bhB, blind.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bhB.lastAdvanceAt);
    expect(rB.ok).toBe(true);
    expect(blind.conversion).not.toBeNull();
    expect((rB.note ?? "").includes("Thunder fire fell blind — pre-sighted points only")).toBe(true);

    // Painted: 10 + 10 × 0.6 × 1 = 16 > 14 — holds.
    const bhP = freshStrip();
    const painted = fortress(bhP, "bastion", { reaver: 10 }, ["thunder-turret", "longeye-post"], 10);
    pinRearRank(painted);
    const rP = assaultBunker(bhP, painted.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bhP.lastAdvanceAt);
    expect(rP.ok).toBe(true);
    expect(painted.conversion).toBeNull();
    expect((rP.note ?? "").includes("Thunder fire fell on a painted target — full effect")).toBe(true);
    expect(bunkerDepot(painted)).toBe(10 - 7); // the shells (6) and the mast's trickle (1)
  });

  test("the governor caps even a painted fortress: the curve, not the gun, prices the blood", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { bulwark: 40 }, ["thunder-turret", "longeye-post"], 30);
    const roster = rosterWith({ reaver: 10 });
    const r = assaultBunker(bh, b.id, OTHER, roster, { reaver: 10 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("repelled")).toBe(true);
    // Defense 40 + painted thunder vs reavers 10×0.6 = 46 vs 10:
    // gap 36/46 → winFrac = 0.12 − 0.08×(36/46) ≈ 0.0574 → the
    // garrison pays round(40 × 0.0574) = 2, never a free stand.
    expect(forceCounts(b.garrison).bulwark).toBe(38);
    // The loser pays the curve too: loseFrac ≈ 0.652 → 10 − round(6.52) = 3 home.
    expect(rosterByType(roster).reaver).toBe(3);
  });
});

// ============================================================================
// The EMP field + the shield layer
// ============================================================================

describe("turret slice 2 — the EMP field and the shield layer", () => {
  const fireWith = (power: number, empUp: boolean): TurretFireResult => ({
    power,
    debit: 0,
    fired: [],
    silent: [],
    painted: false,
    thunderFired: 0,
    empUp,
    aegisUp: false,
    flakUp: false,
    trebuchetFired: 0,
    rocketsFired: 0,
    beamFired: 0,
    arrayUp: false,
    radarUp: false,
    gravitonUp: false,
  });
  const strikeOf = (parts: CommittedForce["parts"]): CommittedForce => ({ owner: OTHER, parts, committedAt: T0 });

  test("the shield drinks turret fire and RE-FORMS: pool × cycles, capped at the fire", () => {
    const strike = strikeOf([
      { type: "warden", tier: 1, count: 6 },
      { type: "reaver", tier: 1, count: 10 },
    ]);
    const emp = resolveEmpField(fireWith(6, false), strike);
    expect(emp.shieldPool).toBeCloseTo(3, 6); // 6 wardens × 0.5
    expect(emp.shieldSoak).toBeCloseTo(6, 6); // formed + one re-form: 3 × 2 ≥ the fire
    expect(emp.landedTurretPower).toBeCloseTo(0, 6);
    expect(emp.energyCut).toBe(0);
    expect(emp.atkPowerEff).toBeCloseTo(16, 6);
  });

  test("under the field the shield forms ONCE, and energy cycles slow", () => {
    const strike = strikeOf([
      { type: "warden", tier: 1, count: 6 },
      { type: "reaver", tier: 1, count: 10 },
    ]);
    const emp = resolveEmpField(fireWith(6, true), strike);
    expect(emp.empUp).toBe(true);
    expect(emp.shieldSoak).toBeCloseTo(3, 6); // the pool, spent once
    expect(emp.landedTurretPower).toBeCloseTo(3, 6);
    // Energy share: the wardens' 6 power (emitters). Reavers are kinetic.
    expect(emp.energyCut).toBeCloseTo(3, 6);
    expect(emp.atkPowerEff).toBeCloseTo(13, 6);
  });

  test("thunder troops cycle electronically too: siege power is slowed, kinetic is not", () => {
    const strike = strikeOf([
      { type: "thunder", tier: 1, count: 4 }, // power 4 × weight 2 = 8, siege class
      { type: "bulwark", tier: 1, count: 4 }, // kinetic
    ]);
    const emp = resolveEmpField(fireWith(0, true), strike);
    expect(emp.energyCut).toBeCloseTo(4, 6); // half the siege share
    expect(emp.atkPowerEff).toBeCloseTo(12 - 4, 6);
    const kinetic = strikeOf([
      { type: "reaver", tier: 1, count: 10 },
      { type: "bulwark", tier: 1, count: 5 },
    ]);
    const empK = resolveEmpField(fireWith(6, true), kinetic);
    expect(empK.energyCut).toBe(0); // lead does not care about the pulse
    expect(empK.shieldPool).toBe(0); // no wardens, no shield
    expect(empK.atkPowerEff).toBeCloseTo(15, 6);
  });

  test("assault: the shield alone turns a held bunker — the strike walks through its own blue bar", () => {
    // Control: 12 reavers vs 10 + a fed chaingun (6 at prey 1) = 16 — repelled.
    const bhC = freshStrip();
    const control = fortress(bhC, "fortress", { reaver: 10 }, ["chaingun"], 10);
    const rc = assaultBunker(bhC, control.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    expect(control.conversion).toBeNull();

    // The same power in wardens + reavers: the shield drinks the
    // chaingun's whole contribution (4.05 ≤ pool 3 × 2 cycles).
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 10 }, ["chaingun"], 10);
    pinRearRank(b);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ warden: 6, reaver: 6 }), { warden: 6, reaver: 6 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // 12 > 10 + 0 landed — the shield carried them in
    expect((r.note ?? "").includes("Warden shield drank")).toBe(true);
    expect((r.note ?? "").includes("never re-formed")).toBe(false); // no EMP here — it re-formed
  });

  test("assault: a fed EMP flips it back — no re-form, slow cycles, the bunker holds", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 10 }, ["chaingun", "emp-turret"], 20);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ warden: 6, reaver: 6 }), { warden: 6, reaver: 6 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).toBeNull(); // 9 effective vs 10 + 1.05 landed
    expect((r.note ?? "").includes("never re-formed")).toBe(true);
    expect((r.note ?? "").includes("EMP field slowed the strike's energy cycles")).toBe(true);
    expect(bunkerDepot(b)).toBe(20 - 5); // the chaingun's 2 + the field's 3
  });

  test("assault: kinetic walks through the field — an all-lead strike is unslowed", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 10 }, ["chaingun", "emp-turret"], 20);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).toBeNull(); // exactly the chaingun-only outcome: 16 > 12
    expect((r.note ?? "").includes("slowed the strike's energy cycles")).toBe(false);
    expect((r.note ?? "").includes("Warden shield")).toBe(false);
  });

  test("an UNFED EMP is no field at all: shields re-form against it", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "fortress");
    b.emplaced = [
      { kind: "chaingun", name: "Double Chaingun Turret" },
      { kind: "emp-turret", name: "EMP Turret" },
    ];
    b.depot = 2; // the chaingun eats; the field never stands
    const fire = resolveTurretFire(b, counts({ warden: 6, reaver: 6 }));
    expect(fire.empUp).toBe(false);
    expect(fire.debit).toBe(2);
    const emp = resolveEmpField(fire, {
      owner: OTHER,
      parts: [
        { type: "warden", tier: 1, count: 6 },
        { type: "reaver", tier: 1, count: 6 },
      ],
      committedAt: T0,
    });
    expect(emp.shieldSoak).toBeCloseTo(fire.power, 6); // re-formed shield drank it all
  });
});

// ============================================================================
// The Supply Law across the sight layer + the resurrection
// ============================================================================

describe("turret slice 2 — the supply law", () => {
  test("a drained depot silences ALL THREE: the fight is the turretless fight, body for body", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 10 }, ["thunder-turret", "emp-turret", "longeye-post"], 0);
    const roster = rosterWith({ reaver: 12 });
    const r = assaultBunker(bh, b.id, OTHER, roster, { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("Thunder Turret stood silent — no feed in the depot")).toBe(true);
    expect(bunkerDepot(b)).toBe(0); // silence eats nothing

    const bhC = freshStrip();
    const control = holdBunker(bhC, "fortress", { reaver: 10 });
    const rosterC = rosterWith({ reaver: 12 });
    const rc = assaultBunker(bhC, control.id, OTHER, rosterC, { reaver: 12 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    // Byte-identical outcome: same conversion, same crew bodies, same survivors home.
    expect(b.conversion?.crew.parts).toEqual(control.conversion?.crew.parts);
    expect(rosterByType(roster)).toEqual(rosterByType(rosterC));
    expect(b.conversion?.by.colonyId).toBe(control.conversion?.by.colonyId);
  });

  test("the resurrection: a drained Thunder line, restocked, wakes and fires again", () => {
    const bh = freshStrip();
    const b = fortress(bh, "bastion", { reaver: 10 }, ["thunder-turret"], 6);
    const r1 = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect((r1.note ?? "").includes("Thunder Turret fired on depot feed (−6)")).toBe(true);
    expect(bunkerDepot(b)).toBe(0); // drained by its own shells
    expect(turretFeedPlan(b)[0].fed).toBe(false); // the line is asleep
    const st = stockDepot(bh, b.id, ME, 6, richStores(), bh.lastAdvanceAt);
    expect(st.ok).toBe(true);
    const r2 = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect((r2.note ?? "").includes("Thunder Turret fired on depot feed (−6)")).toBe(true);
    expect(b.conversion).toBeNull(); // it woke up shooting
  });
});

// ============================================================================
// The column toll with a real Thunder in the line
// ============================================================================

describe("turret slice 2 — the column toll", () => {
  /** Stage: an empty bastion (the gun) with an empty destination in
   *  siege range, such that NO other siege bearer stands in range of
   *  the destination and the gun itself is out of Chorus siege range. */
  function tollStage(bh: Beachhead): { gun: Bunker; dest: Bunker } {
    const chorus = bh.bunkers.filter((x) => x.garrison?.owner.colonyId === "chorus");
    for (const g of bh.bunkers) {
      if (g.garrison || g.conversion || bunkerSize(g) !== "bastion") continue;
      if (!chorus.every((c) => Math.hypot(c.x - g.x, c.y - g.y) > BEACHHEAD_CONFIG.siegeRange)) continue;
      for (const d of bh.bunkers) {
        if (d.id === g.id || d.garrison || d.conversion) continue;
        if (bunkerCapacity(d) < 20) continue;
        if (Math.hypot(d.x - g.x, d.y - g.y) > BEACHHEAD_CONFIG.siegeRange) continue;
        const polluted = bh.bunkers.some(
          (o) =>
            o.id !== d.id &&
            o.id !== g.id &&
            o.garrison &&
            forceCounts(o.garrison).thunder > 0 &&
            Math.hypot(o.x - d.x, o.y - d.y) <= BEACHHEAD_CONFIG.siegeRange,
        );
        if (!polluted) return { gun: g, dest: d };
      }
    }
    throw new Error("no toll stage in strip");
  }

  test("a fed Thunder Turret tolls a marching column — and pays its feed for the toll", () => {
    const bh = freshStrip();
    const { gun, dest } = tollStage(bh);
    const g = garrisonBunker(bh, gun.id, ME, rosterWith({ bulwark: 2 }), { bulwark: 2 }, bh.lastAdvanceAt);
    expect(g.ok).toBe(true);
    arriveAll(bh);
    expect(emplaceTurret(bh, gun.id, ME, "thunder-turret", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    gun.depot = 10;
    const launch = garrisonBunker(bh, dest.id, OTHER, rosterWith({ reaver: 20 }), { reaver: 20 }, bh.lastAdvanceAt);
    expect(launch.ok).toBe(true);
    const t0 = bh.lastAdvanceAt;
    const arriveAt = Math.max(...bh.columns.map((c) => c.arriveAt));
    const events = advanceBeachhead(bh, arriveAt);
    const toll = events.find((e) => e.kind === "column-tolled");
    expect(toll?.note.includes(`siege fire from ${gun.id}`)).toBe(true);
    expect(forceCounts(dest.garrison).reaver).toBe(17); // 20 − round(20 × 0.15)
    // The feed was paid (−6); the depot also refilled over the march
    // (held ground, the base rate) — the ledger shows both.
    const refill = (BEACHHEAD_CONFIG.depotRefillPerHour * (arriveAt - t0)) / 3_600_000;
    expect(bunkerDepot(gun)).toBeCloseTo(10 - TURRETS["thunder-turret"].feedPerFight + refill, 6);
  });

  test("an UNFED Thunder tolls nothing: the column arrives whole (the Supply Law on the road)", () => {
    const bh = freshStrip();
    const { gun, dest } = tollStage(bh);
    expect(garrisonBunker(bh, gun.id, ME, rosterWith({ bulwark: 2 }), { bulwark: 2 }, bh.lastAdvanceAt).ok).toBe(true);
    arriveAll(bh);
    expect(emplaceTurret(bh, gun.id, ME, "thunder-turret", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    gun.depot = 0;
    expect(garrisonBunker(bh, dest.id, OTHER, rosterWith({ reaver: 20 }), { reaver: 20 }, bh.lastAdvanceAt).ok).toBe(true);
    const events = advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
    expect(events.some((e) => e.kind === "column-tolled")).toBe(false);
    expect(forceCounts(dest.garrison).reaver).toBe(20);
  });
});

// ============================================================================
// Conversion + the satellite read
// ============================================================================

describe("turret slice 2 — conversion and the satellite read", () => {
  test("the taken bunker's sight layer passes to the taker — and paints for him", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 5 }, ["thunder-turret", "longeye-post"], 20);
    const take = assaultBunker(bh, b.id, OTHER, rosterWith({ bulwark: 40 }), { bulwark: 40 }, bh.lastAdvanceAt);
    expect(take.ok).toBe(true);
    expect(b.conversion?.by.colonyId).toBe(OTHER.colonyId);
    advanceBeachhead(bh, bh.lastAdvanceAt + BEACHHEAD_CONFIG.conversionMs + 1000);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe(OTHER.colonyId);
    expect(bunkerDefenses(b)).toEqual([
      { kind: "thunder-turret", name: "Thunder Turret" },
      { kind: "longeye-post", name: "Longeye Post" },
    ]);
    // Counter-assault sized between the crew alone and the crew +
    // the PAINTED thunder (the captured mast paints for its taker).
    const crewPower = forcePower(b.garrison);
    const strike = Math.floor(crewPower) + 3;
    b.depot = 20;
    const back = assaultBunker(bh, b.id, ME, rosterWith({ reaver: strike }), { reaver: strike }, bh.lastAdvanceAt);
    expect(back.ok).toBe(true);
    expect((back.note ?? "").includes("repelled")).toBe(true);
    expect((back.note ?? "").includes("painted target — full effect")).toBe(true);
    expect(bunkerDepot(b)).toBe(20 - 7);
  });

  test("satellite: the new kit is public from orbit; the depot stays the holder's alone", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { bulwark: 3 }, ["thunder-turret", "emp-turret", "longeye-post"], 33);
    const foreign = satelliteReadBunker(bh, b, OTHER);
    expect(foreign.defenses).toEqual([
      { kind: "thunder-turret", name: "Thunder Turret" },
      { kind: "emp-turret", name: "EMP Turret" },
      { kind: "longeye-post", name: "Longeye Post" },
    ]);
    expect(foreign.ownDepot).toBeNull();
    expect(foreign.ownForce).toBeNull();
    const own = satelliteReadBunker(bh, b, ME);
    expect(own.ownDepot).toEqual({ units: 33, cap: 192 });
  });

  test("the Longeye's approach read: the holder's post flags an enemy column — presence, never a count", () => {
    const bh = freshStrip();
    const post = holdBunker(bh, "outpost", { bulwark: 2 });
    expect(emplaceTurret(bh, post.id, ME, "longeye-post", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    post.depot = 5;
    const dest = bh.bunkers.find(
      (x) =>
        x.id !== post.id &&
        !x.garrison &&
        !x.conversion &&
        bunkerCapacity(x) >= 4 &&
        Math.hypot(x.x - post.x, x.y - post.y) <= BEACHHEAD_CONFIG.longeyeSightRange,
    );
    if (!dest) throw new Error("no destination within the post's sight in strip");
    expect(garrisonBunker(bh, dest.id, OTHER, rosterWith({ reaver: 4 }), { reaver: 4 }, bh.lastAdvanceAt).ok).toBe(true);

    const mine = satelliteReadBeachhead(bh, ME);
    const seen = mine.columns.find((c) => c.toBunkerId === dest.id);
    expect(seen?.spottedByPost).toBe(true);
    expect(seen?.ownForce).toBeNull(); // flagged, never counted

    const theirs = satelliteReadBeachhead(bh, OTHER);
    expect(theirs.columns.find((c) => c.toBunkerId === dest.id)?.spottedByPost).toBeUndefined(); // their own column
    const third = satelliteReadBeachhead(bh, THIRD);
    expect(third.columns.find((c) => c.toBunkerId === dest.id)?.spottedByPost).toBeUndefined(); // not their post

    // A dark post sees nothing: drain it and the flag dies.
    post.depot = 0;
    const dark = satelliteReadBeachhead(bh, ME);
    expect(dark.columns.find((c) => c.toBunkerId === dest.id)?.spottedByPost).toBeUndefined();
  });
});
