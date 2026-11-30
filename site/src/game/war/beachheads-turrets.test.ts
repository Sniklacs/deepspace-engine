// BEACHHEADS — TURRET SLICE 1 (design/turrets.md §§0/2/4/5/6, owner
// build order Oct 24 2026). Pins: the turret catalog on the emplaced
// seam (emplace validations — holder, mounts pencil 1/2/3, the Lance's
// size gate, build costs debited from home stores, mutate-on-success);
// the DEPOT (cap by size, the Supply Turret's +50%-per-turret raise,
// stocking from home stores, refill behind held ground with the
// Supply Turret's own/linked multipliers); the FEED PLAN (emplacement
// order, sequential affordability); the JUDGE (fixed-squad fire,
// prey-weighted: the Chaingun shreds infantry and glances off armor,
// the Lance burns armor and is swarmed); THE SUPPLY LAW (an unfed gun
// is silent — the assault resolves exactly as if it weren't there —
// and a restocked depot wakes it: the resurrection); conversion (a
// taken bunker's surviving guns pass to the taker and fight for him,
// fed from the captured depot); and the satellite read (defenses are
// public, the depot is the holder's alone).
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
  depotCap,
  emplaceTurret,
  dismantleEmplacedTurret,
  forceCount,
  forcePower,
  garrisonBunker,
  resolveTurretFire,
  satelliteReadBunker,
  seedFirstStripBeachhead,
  stockDepot,
  turretFeedPlan,
  turretFeedPlanFor,
  turretMountState,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type ControllerRef,
  type TurretStores,
} from "./beachheads";
import { addCohort, emptyRoster, type TroopRoster } from "./troops";

const T0 = 1_700_000_000_000;
const HOUR = 3_600_000;

function rosterWith(spec: Partial<Record<string, number>>, now = T0): TroopRoster {
  const r = emptyRoster();
  for (const [type, count] of Object.entries(spec)) {
    if (count) addCohort(r, type as never, count, now);
  }
  return r;
}

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const OTHER: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

function freshStrip(now = T0): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-t", name: "Turret Test", worldId: "world-a", now });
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

/** ME garrisons a quiet empty bunker of the given size and the column
 *  arrives — the bunker is HELD. Returns the bunker. */
function holdBunker(bh: Beachhead, size: BunkerSize, spec: Partial<Record<string, number>>): Bunker {
  const b = quietEmpty(bh, size);
  const total = Object.values(spec).reduce<number>((sum, c) => sum + (c ?? 0), 0);
  if (total > bunkerCapacity(b)) throw new Error("test force exceeds capacity");
  const res = garrisonBunker(bh, b.id, ME, rosterWith(spec), spec, bh.lastAdvanceAt);
  if (!res.ok) throw new Error(`garrison failed: ${res.error}`);
  arriveAll(bh);
  if (!b.garrison || b.garrison.owner.colonyId !== ME.colonyId) throw new Error("bunker not held after arrival");
  return b;
}

// ============================================================================
// The catalog + emplacement
// ============================================================================

describe("turret slice 1 — the catalog", () => {
  test("three turrets, book shapes: feeds, mounts, the supply turret's silence", () => {
    expect(TURRETS.chaingun.feedPerFight).toBeGreaterThan(0);
    expect(TURRETS.chaingun.minSize).toBeNull();
    expect(TURRETS["plasma-lance"].minSize).toBe("bastion");
    expect(TURRETS["plasma-lance"].power).toBeGreaterThan(TURRETS.chaingun.power);
    expect(TURRETS["supply-turret"].power).toBe(0);
    expect(TURRETS["supply-turret"].feedPerFight).toBe(0);
    expect(TURRETS["supply-turret"].capBonusFrac).toBeGreaterThan(0);
  });

  test("prey profiles carry the counter web: chaingun anti-infantry, lance anti-armor", () => {
    expect(TURRETS.chaingun.prey.reaver).toBe(1);
    expect(TURRETS.chaingun.prey.bulwark).toBeLessThan(0.25);
    expect(TURRETS["plasma-lance"].prey.bulwark).toBe(1);
    expect(TURRETS["plasma-lance"].prey.reaver).toBeLessThan(0.5);
  });
});

describe("turret slice 1 — emplace", () => {
  test("the holder emplaces; stores are debited exactly; the kit lands satellite-visible", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "outpost", { bulwark: 2 });
    const stores = richStores();
    const res = emplaceTurret(bh, b.id, ME, "chaingun", stores, bh.lastAdvanceAt);
    expect(res.ok).toBe(true);
    expect((res.note ?? "").includes("emplaced on")).toBe(true);
    expect(stores.supplies).toBe(500 - TURRETS.chaingun.build.supplies);
    expect(stores.warplate).toBe(100);
    expect(bunkerDefenses(b)).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]);
  });

  test("only the holder works the bench — foreign, enemy-held, and empty all refuse", () => {
    const bh = freshStrip();
    const mine = holdBunker(bh, "outpost", { bulwark: 2 });
    const chorus = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus")!;
    const empty = quietEmpty(bh);
    for (const [target, actor] of [
      [mine, OTHER],
      [chorus, ME],
      [empty, ME],
    ] as const) {
      const stores = richStores();
      const res = emplaceTurret(bh, target.id, actor, "chaingun", stores, bh.lastAdvanceAt);
      expect(res.ok).toBe(false);
      expect((res.error ?? "").includes("Only the bunker's holder")).toBe(true);
      expect(stores.supplies).toBe(500); // a refusal mutates nothing
    }
  });

  test("a shortage refuses in one line naming the shortfall, stores untouched", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { bulwark: 2 });
    const stores: TurretStores = { supplies: 0, warplate: 30, plasma: 9 };
    const res = emplaceTurret(bh, b.id, ME, "plasma-lance", stores, bh.lastAdvanceAt);
    expect(res.ok).toBe(false);
    expect((res.error ?? "").includes("short 1 plasma")).toBe(true);
    expect(stores).toEqual({ supplies: 0, warplate: 30, plasma: 9 });
    expect(bunkerDefenses(b)).toEqual([]);
  });

  test("the Lance's size gate: no mount on an outpost, a bastion takes it", () => {
    const bh = freshStrip();
    const out = holdBunker(bh, "outpost", { bulwark: 2 });
    const bad = emplaceTurret(bh, out.id, ME, "plasma-lance", richStores(), bh.lastAdvanceAt);
    expect(bad.ok).toBe(false);
    expect((bad.error ?? "").includes("needs a bastion")).toBe(true);
    const bas = holdBunker(bh, "bastion", { bulwark: 2 });
    const stores = richStores();
    const good = emplaceTurret(bh, bas.id, ME, "plasma-lance", stores, bh.lastAdvanceAt);
    expect(good.ok).toBe(true);
    expect(stores.warplate).toBe(100 - 30);
    expect(stores.plasma).toBe(50 - 10);
  });

  test("mounts are the pencil 1/2/3 — full is full, duplicates allowed within them", () => {
    const bh = freshStrip();
    const out = holdBunker(bh, "outpost", { bulwark: 2 });
    expect(emplaceTurret(bh, out.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    const full = emplaceTurret(bh, out.id, ME, "supply-turret", richStores(), bh.lastAdvanceAt);
    expect(full.ok).toBe(false);
    expect((full.error ?? "").includes("mounts are full (1/1)")).toBe(true);
    const fort = holdBunker(bh, "fortress", { bulwark: 2 });
    for (let i = 0; i < 3; i++) {
      expect(emplaceTurret(bh, fort.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    }
    expect(emplaceTurret(bh, fort.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(false);
    expect(turretMountState("fortress", bunkerDefenses(fort))).toEqual({ used: 3, max: 3 });
  });

  test("legacy kit on the seam is not a turret: it takes no mount and never fires", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "outpost", { bulwark: 2 });
    b.emplaced = [{ kind: "tripod-plasma", name: "Tripod Plasma Gun" }];
    expect(turretMountState("outpost", bunkerDefenses(b))).toEqual({ used: 0, max: 1 });
    expect(emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    expect(turretFeedPlan(b).map((e) => e.spec.kind)).toEqual(["chaingun"]);
  });

  test("the taker emplaces during his own conversion; the defender may not", () => {
    const bh = freshStrip();
    const chorus = bh.bunkers.find((x) => x.garrison?.owner.colonyId === "chorus")!;
    const strike = rosterWith({ reaver: 20 });
    const won = assaultBunker(bh, chorus.id, ME, strike, { reaver: 20 }, bh.lastAdvanceAt);
    expect(won.ok).toBe(true);
    expect(chorus.conversion?.by.colonyId).toBe(ME.colonyId);
    expect(emplaceTurret(bh, chorus.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    const chorusRef: ControllerRef = { colonyId: "chorus", colonyName: "The Chorus", worldId: "world-a" };
    const bad = emplaceTurret(bh, chorus.id, chorusRef, "chaingun", richStores(), bh.lastAdvanceAt);
    expect(bad.ok).toBe(false);
  });
});

// ============================================================================
// The depot — cap, stocking, refill
// ============================================================================

describe("turret slice 1 — the depot", () => {
  test("cap by size, and each Supply Turret raises it by half the base", () => {
    const bh = freshStrip();
    const bySize = (size: BunkerSize) => bh.bunkers.find((x) => bunkerSize(x) === size)!;
    expect(depotCap(bySize("outpost"))).toBe(48);
    expect(depotCap(bySize("bastion"))).toBe(96);
    expect(depotCap(bySize("fortress"))).toBe(192);
    const bas = bySize("bastion");
    bas.emplaced = [{ kind: "supply-turret", name: "Supply Turret" }];
    expect(depotCap(bas)).toBe(144);
    bas.emplaced.push({ kind: "supply-turret", name: "Supply Turret" });
    expect(depotCap(bas)).toBe(192);
  });

  test("stocking moves real supplies, respects the cap, refuses empties plainly", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "outpost", { bulwark: 2 });
    b.depot = 0; // the arrival advance booked a few minutes of refill — start the ledger at zero
    const stores = richStores();
    const r1 = stockDepot(bh, b.id, ME, 30, stores, bh.lastAdvanceAt);
    expect(r1.ok).toBe(true);
    expect((r1.note ?? "").includes("30 supplies stocked")).toBe(true);
    expect((r1.note ?? "").includes("30 / 48 on hand")).toBe(true);
    expect(bunkerDepot(b)).toBe(30);
    expect(stores.supplies).toBe(470);
    const r2 = stockDepot(bh, b.id, ME, 100, stores, bh.lastAdvanceAt);
    expect(r2.ok).toBe(true);
    expect(bunkerDepot(b)).toBe(48); // only the room there was
    expect(stores.supplies).toBe(470 - 18);
    const full = stockDepot(bh, b.id, ME, 10, stores, bh.lastAdvanceAt);
    expect(full.ok).toBe(false);
    expect((full.error ?? "").includes("depot is full")).toBe(true);
    const b2 = holdBunker(bh, "bastion", { bulwark: 2 });
    const broke: TurretStores = { supplies: 0, warplate: 0, plasma: 0 };
    const none = stockDepot(bh, b2.id, ME, 10, broke, bh.lastAdvanceAt);
    expect(none.ok).toBe(false);
    expect((none.error ?? "").includes("No supplies in home stores")).toBe(true);
    const zero = stockDepot(bh, b2.id, ME, 0, stores, bh.lastAdvanceAt);
    expect(zero.ok).toBe(false);
    const foreign = stockDepot(bh, b2.id, OTHER, 10, stores, bh.lastAdvanceAt);
    expect(foreign.ok).toBe(false);
    expect((foreign.error ?? "").includes("Only the bunker's holder")).toBe(true);
  });

  test("refill: held ground gains the base rate, clamped at cap; empty ground gains nothing", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "outpost", { bulwark: 2 });
    b.depot = 0;
    const t1 = bh.lastAdvanceAt;
    advanceBeachhead(bh, t1 + HOUR);
    expect(bunkerDepot(b)).toBeCloseTo(BEACHHEAD_CONFIG.depotRefillPerHour, 6);
    advanceBeachhead(bh, t1 + 100 * HOUR);
    expect(bunkerDepot(b)).toBe(48); // the cap, never past it
    const empty = quietEmpty(bh);
    empty.depot = 0;
    const t2 = bh.lastAdvanceAt;
    advanceBeachhead(bh, t2 + HOUR);
    expect(bunkerDepot(empty)).toBe(0);
  });

  test("a Supply Turret triples its own bunker's refill and doubles a linked neighbour's", () => {
    const bh = freshStrip();
    // Find two quiet empty bunkers within the supply-link range.
    const empties = bh.bunkers.filter((x) => !x.garrison && !x.conversion);
    const guns = bh.bunkers.filter((x) => x.garrison?.owner.colonyId === "chorus");
    const quiet = (x: Bunker) => guns.every((g) => Math.hypot(g.x - x.x, g.y - x.y) > BEACHHEAD_CONFIG.siegeRange + 0.05);
    let pair: [Bunker, Bunker] | null = null;
    for (const a of empties) {
      if (!quiet(a)) continue;
      const c = empties.find((x) => x.id !== a.id && quiet(x) && Math.hypot(x.x - a.x, x.y - a.y) <= BEACHHEAD_CONFIG.supplyLinkRange);
      if (c) { pair = [a, c]; break; }
    }
    if (!pair) throw new Error("no linked quiet pair in strip");
    const [a, c] = pair;
    for (const b of pair) {
      const res = garrisonBunker(bh, b.id, ME, rosterWith({ bulwark: 2 }), { bulwark: 2 }, bh.lastAdvanceAt);
      expect(res.ok).toBe(true);
      arriveAll(bh);
    }
    expect(emplaceTurret(bh, a.id, ME, "supply-turret", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    a.depot = 0;
    c.depot = 0;
    const t1 = bh.lastAdvanceAt;
    advanceBeachhead(bh, t1 + HOUR);
    expect(bunkerDepot(a)).toBeCloseTo(BEACHHEAD_CONFIG.depotRefillPerHour * 3, 6);
    expect(bunkerDepot(c)).toBeCloseTo(BEACHHEAD_CONFIG.depotRefillPerHour * 2, 6);
  });

  test("a foreign Supply Turret next door speeds nothing of yours", () => {
    const bh = freshStrip();
    // Hold a bunker that HAS a Chorus neighbour within link range
    // (the 2-bulwark column's siege toll rounds to zero on arrival).
    const mine = bh.bunkers.find(
      (x) =>
        !x.garrison &&
        !x.conversion &&
        bh.bunkers.some(
          (g) => g.garrison?.owner.colonyId === "chorus" && Math.hypot(g.x - x.x, g.y - x.y) <= BEACHHEAD_CONFIG.supplyLinkRange,
        ),
    );
    if (!mine) throw new Error("no empty bunker with a chorus neighbour in strip");
    const res = garrisonBunker(bh, mine.id, ME, rosterWith({ bulwark: 2 }), { bulwark: 2 }, bh.lastAdvanceAt);
    expect(res.ok).toBe(true);
    arriveAll(bh);
    expect(mine.garrison?.owner.colonyId).toBe(ME.colonyId);
    // The Chorus neighbour is given a supply turret directly on the
    // seam (their logistics are not this slice's verbs).
    const near = bh.bunkers.find(
      (x) => x.garrison?.owner.colonyId === "chorus" && Math.hypot(x.x - mine.x, x.y - mine.y) <= BEACHHEAD_CONFIG.supplyLinkRange,
    );
    if (!near) throw new Error("no chorus bunker within link range of the held bunker");
    near.emplaced = [{ kind: "supply-turret", name: "Supply Turret" }];
    mine.depot = 0;
    const t1 = bh.lastAdvanceAt;
    advanceBeachhead(bh, t1 + HOUR);
    expect(bunkerDepot(mine)).toBeCloseTo(BEACHHEAD_CONFIG.depotRefillPerHour, 6);
  });
});

// ============================================================================
// The feed plan + the judge
// ============================================================================

describe("turret slice 1 — feed plan", () => {
  test("turrets eat in emplacement order; the plan is the judge's own arithmetic", () => {
    const kits = [
      { kind: "chaingun", name: "Double Chaingun Turret" },
      { kind: "plasma-lance", name: "Plasma Lance" },
      { kind: "supply-turret", name: "Supply Turret" },
    ];
    const at = (depot: number) => turretFeedPlanFor(kits, depot).map((e) => [e.spec.kind, e.fed] as const);
    expect(at(0)).toEqual([["chaingun", false], ["plasma-lance", false], ["supply-turret", true]]);
    expect(at(5)).toEqual([["chaingun", true], ["plasma-lance", false], ["supply-turret", true]]); // 5−2=3 < 4
    expect(at(6)).toEqual([["chaingun", true], ["plasma-lance", true], ["supply-turret", true]]);
  });

  test("resolveTurretFire: prey weighting over the strike's mix; silence at an empty depot", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.emplaced = [{ kind: "chaingun", name: "Double Chaingun Turret" }];
    b.depot = 10;
    const vsInfantry = resolveTurretFire(b, { bulwark: 0, reaver: 10, longeye: 0, thunder: 0, warden: 0 });
    expect(vsInfantry.power).toBeCloseTo(TURRETS.chaingun.power, 6);
    expect(vsInfantry.debit).toBe(TURRETS.chaingun.feedPerFight);
    expect(vsInfantry.fired).toEqual(["Double Chaingun Turret"]);
    const vsMixed = resolveTurretFire(b, { bulwark: 10, reaver: 10, longeye: 0, thunder: 0, warden: 0 });
    expect(vsMixed.power).toBeCloseTo(TURRETS.chaingun.power * (0.5 * 1 + 0.5 * 0.15), 6);
    b.depot = 0;
    const silent = resolveTurretFire(b, { bulwark: 0, reaver: 10, longeye: 0, thunder: 0, warden: 0 });
    expect(silent.power).toBe(0);
    expect(silent.debit).toBe(0);
    expect(silent.silent).toEqual(["Double Chaingun Turret"]);
  });
});

describe("turret slice 1 — the judge", () => {
  /** ME holds a bastion with the given garrison + turrets + depot. */
  function fortress(
    bh: Beachhead,
    garrisonSpec: Partial<Record<string, number>>,
    kinds: ("chaingun" | "plasma-lance" | "supply-turret")[],
    depot: number,
  ): Bunker {
    const b = holdBunker(bh, "bastion", garrisonSpec);
    const stores = richStores();
    for (const k of kinds) {
      const r = emplaceTurret(bh, b.id, ME, k, stores, bh.lastAdvanceAt);
      if (!r.ok) throw new Error(`emplace ${k} failed: ${r.error}`);
    }
    b.depot = depot;
    return b;
  }

  test("a fed Chaingun turns an assault the garrison alone would lose — and eats", () => {
    // Control: 10 reavers (power 10) lose to a 12-reaver strike.
    const bhC = freshStrip();
    const control = holdBunker(bhC, "bastion", { reaver: 10 });
    const rc = assaultBunker(bhC, control.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    expect(control.conversion).not.toBeNull();
    expect((rc.note ?? "").includes("Turret")).toBe(false); // turretless fights read as they always have

    const bh = freshStrip();
    const b = fortress(bh, { reaver: 10 }, ["chaingun"], 10);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("repelled")).toBe(true);
    expect((r.note ?? "").includes("Double Chaingun Turret fired on depot feed (−2)")).toBe(true);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe(ME.colonyId);
    expect(bunkerDepot(b)).toBe(8); // 10 − the chaingun's 2
    expect(forceCount(b.garrison)).toBe(9); // the winner's toll: 10 − round(10 × 0.10)
  });

  test("the Chaingun glances off armor: the same strike in Bulwarks still takes the bunker", () => {
    const bh = freshStrip();
    const b = fortress(bh, { bulwark: 10 }, ["chaingun"], 10);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ bulwark: 12 }), { bulwark: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // 10 + 6×0.15 = 10.9 < 12 — it fired, it glanced, it fell
    expect((r.note ?? "").includes("Double Chaingun Turret fired on depot feed")).toBe(true);
  });

  test("the Lance burns armor — and a Reaver swarm walks over it (its named death)", () => {
    const bh = freshStrip();
    const b = fortress(bh, { bulwark: 10 }, ["plasma-lance"], 10);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ bulwark: 12 }), { bulwark: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).toBeNull(); // 10 + 9 = 19 > 12
    expect(bunkerDepot(b)).toBe(6); // the lance's heavier feed: 10 − 4

    const bh2 = freshStrip();
    const b2 = fortress(bh2, { bulwark: 10 }, ["plasma-lance"], 10);
    const r2 = assaultBunker(bh2, b2.id, OTHER, rosterWith({ reaver: 20 }), { reaver: 20 }, bh2.lastAdvanceAt);
    expect(r2.ok).toBe(true);
    expect(b2.conversion).not.toBeNull(); // 10 + 9×0.3 = 12.7 < 20 — swarmed
  });

  test("THE SUPPLY LAW: at an empty depot the gun is silent and the fight is the turretless fight", () => {
    const bh = freshStrip();
    const b = fortress(bh, { reaver: 10 }, ["chaingun"], 0);
    const plan = turretFeedPlan(b);
    expect(plan[0].fed).toBe(false);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // exactly the control outcome above
    expect((r.note ?? "").includes("Double Chaingun Turret stood silent — no feed in the depot")).toBe(true);
    expect(bunkerDepot(b)).toBe(0); // silence eats nothing
  });

  test("partial feed: the first gun fires, the second stands silent, in emplacement order", () => {
    const bh = freshStrip();
    const b = fortress(bh, { reaver: 10 }, ["chaingun", "plasma-lance"], 3);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).toBeNull(); // the chaingun alone (10 + 6) held it
    expect((r.note ?? "").includes("Double Chaingun Turret fired on depot feed (−2)")).toBe(true);
    expect((r.note ?? "").includes("Plasma Lance stood silent — no feed in the depot")).toBe(true);
    expect(bunkerDepot(b)).toBe(1);
  });

  test("the resurrection: a drained line, restocked, wakes and fires again", () => {
    const bh = freshStrip();
    const b = fortress(bh, { reaver: 10 }, ["chaingun"], 2);
    const stores = richStores();
    const r1 = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect((r1.note ?? "").includes("fired on depot feed")).toBe(true);
    expect(bunkerDepot(b)).toBe(0); // drained by its own fire
    expect(turretFeedPlan(b)[0].fed).toBe(false); // the line is asleep
    const st = stockDepot(bh, b.id, ME, 10, stores, bh.lastAdvanceAt);
    expect(st.ok).toBe(true);
    const r2 = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect((r2.note ?? "").includes("Double Chaingun Turret fired on depot feed (−2)")).toBe(true);
    expect(b.conversion).toBeNull(); // 9 remaining + 6 beats 12 — it woke up shooting
    expect(bunkerDepot(b)).toBe(8);
  });

  test("conversion: the taken bunker's guns pass to the taker and fight for him, on the captured depot", () => {
    const bh = freshStrip();
    const b = fortress(bh, { reaver: 5 }, ["chaingun"], 10);
    // Brakka overwhelms: 40 bulwarks vs 5 reavers + a glancing chaingun.
    const take = assaultBunker(bh, b.id, OTHER, rosterWith({ bulwark: 40 }), { bulwark: 40 }, bh.lastAdvanceAt);
    expect(take.ok).toBe(true);
    expect(b.conversion?.by.colonyId).toBe(OTHER.colonyId);
    expect(bunkerDefenses(b)).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]); // the gun survives the fall
    const crewPower = forcePower(b.conversion!.crew);
    advanceBeachhead(bh, bh.lastAdvanceAt + BEACHHEAD_CONFIG.conversionMs + 1000);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe(OTHER.colonyId);
    // Aurel counter-assaults with a strike sized BETWEEN the crew alone
    // and the crew + the chaingun at full prey (reavers are its prey).
    const strike = Math.floor(crewPower) + 3;
    b.depot = 10;
    const back = assaultBunker(bh, b.id, ME, rosterWith({ reaver: strike }), { reaver: strike }, bh.lastAdvanceAt);
    expect(back.ok).toBe(true);
    expect((back.note ?? "").includes("repelled")).toBe(true); // the captured gun held its new owner's ground
    expect((back.note ?? "").includes("Double Chaingun Turret fired on depot feed (−2)")).toBe(true);
    expect(bunkerDepot(b)).toBe(8); // fed from the captured depot

    // Control: the same capture on a turretless bastion — the same
    // counter-strike takes it back.
    const bh2 = freshStrip();
    const b2 = holdBunker(bh2, "bastion", { reaver: 5 });
    const take2 = assaultBunker(bh2, b2.id, OTHER, rosterWith({ bulwark: 40 }), { bulwark: 40 }, bh2.lastAdvanceAt);
    expect(take2.ok).toBe(true);
    const crew2 = forcePower(b2.conversion!.crew);
    expect(crew2).toBe(crewPower); // identical fights but for the gun
    advanceBeachhead(bh2, bh2.lastAdvanceAt + BEACHHEAD_CONFIG.conversionMs + 1000);
    const back2 = assaultBunker(bh2, b2.id, ME, rosterWith({ reaver: strike }), { reaver: strike }, bh2.lastAdvanceAt);
    expect(back2.ok).toBe(true);
    expect(b2.conversion?.by.colonyId).toBe(ME.colonyId); // taken back
  });
});

// ============================================================================
// The satellite read
// ============================================================================

describe("turret slice 1 — the satellite read", () => {
  test("defenses are public from orbit; the depot level is the holder's alone", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { bulwark: 3 });
    expect(emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    b.depot = 37;
    const foreign = satelliteReadBunker(bh, b, OTHER);
    expect(foreign.defenses).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]);
    expect(foreign.ownDepot).toBeNull();
    expect(foreign.ownForce).toBeNull();
    const own = satelliteReadBunker(bh, b, ME);
    expect(own.defenses).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]);
    expect(own.ownDepot).toEqual({ units: 37, cap: 96 });
  });
});

describe("turret slice 1 — dismantle (owner's walk, Oct 31 2026)", () => {
  test("the holder dismantles; the kit leaves the bunker, the satellite read, and the feed plan at once", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { bulwark: 2 });
    expect(emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    expect(emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    const res = dismantleEmplacedTurret(bh, b.id, ME, 0);
    expect(res.ok).toBe(true);
    expect(res.kind).toBe("chaingun");
    // The SECOND gun stands; the first is gone from every read.
    expect(bunkerDefenses(b)).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]);
    expect(satelliteReadBunker(bh, b, ME).defenses).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]);
    expect(turretFeedPlan(b)).toHaveLength(1);
    const res2 = dismantleEmplacedTurret(bh, b.id, ME, 0);
    expect(res2.ok).toBe(true);
    expect(bunkerDefenses(b)).toEqual([]);
  });

  test("a foreign hand refuses; a stale index refuses; neither mutates the mount list", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { bulwark: 2 });
    expect(emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt).ok).toBe(true);
    const foreign = dismantleEmplacedTurret(bh, b.id, OTHER, 0);
    expect(foreign.ok).toBe(false);
    expect((foreign.error ?? "").includes("Only the bunker's holder")).toBe(true);
    const stale = dismantleEmplacedTurret(bh, b.id, ME, 5);
    expect(stale.ok).toBe(false);
    expect(bunkerDefenses(b)).toEqual([{ kind: "chaingun", name: "Double Chaingun Turret" }]);
  });
});
