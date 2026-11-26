// BEACHHEADS — TURRET SLICE 3 (design/turrets.md §§2.5/2.6/5/6,
// owner build order Oct 24 2026). Pins: the sky layer's catalog
// (Flak the sky gun, Aegis the interceptor — book shapes, size
// gates, build costs); THE AEGIS UMBRELLA under the attrition
// governor (a fed Aegis destroys a fraction of incoming siege
// fire — never a wall — and the governor's per-fight cap means a
// strike sized past it leaks at full effect: saturation, its
// named death); THE FLAK'S HONEST BLIND SPOT (this judge fields
// no air — strikes are ground troops — and the book's own law
// says the sky gun cannot depress onto them: prey 0, a ground
// fight under a fed Flak is the turretless fight); THE SUPPLY
// LAW across both (a drained depot silences the pair, a restock
// resurrects the umbrella); and conversion passing both pieces
// to the taker, intercepting for him.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  TURRETS,
  TURRET_KINDS,
  advanceBeachhead,
  assaultBunker,
  bunkerDefenses,
  bunkerDepot,
  bunkerSize,
  emplaceTurret,
  forcePower,
  garrisonBunker,
  resolveAegis,
  resolveEmpField,
  resolveTurretFire,
  satelliteReadBunker,
  seedFirstStripBeachhead,
  stockDepot,
  turretFeedPlan,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type CommittedForce,
  type ControllerRef,
  type TurretFireResult,
  type TurretKind,
  type TurretStores,
} from "./beachheads";
import { addCohort, emptyRoster, rosterByType, type TroopRoster, type TroopType } from "./troops";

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

function freshStrip(now = T0): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-t3", name: "Turret Test 3", worldId: "world-a", now });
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
 *  column takes no siege toll arriving — casualty-free setups for
 *  exact power math (the slice-2 fixture, same rule). */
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

/** ME garrisons an empty bunker of the given size and the column
 *  arrives — the bunker is HELD. */
function holdBunker(bh: Beachhead, size: BunkerSize, spec: Partial<Record<string, number>>): Bunker {
  let b: Bunker | undefined;
  try {
    b = quietEmpty(bh, size);
  } catch {
    b = undefined;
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
  kinds: TurretKind[],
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

describe("turret slice 3 — the catalog", () => {
  test("fifteen turrets now (the Beam Turret Nov 23 2026; the Small Radar Nov 26 2026); the sky layer carries the book's shapes", () => {
    expect(TURRET_KINDS.length).toBe(15);
    // Flak (§2.5): DIRECT, sky arc only — no prey on the ground at
    // all, because it cannot depress onto troops at its feet.
    expect(TURRETS["flak-turret"].sight).toBe("direct");
    expect(TURRETS["flak-turret"].minSize).toBe("bastion"); // bastion/fortress roofs
    expect(TURRETS["flak-turret"].power).toBe(0);
    expect(Object.values(TURRETS["flak-turret"].prey).every((v) => v === 0)).toBe(true);
    expect(TURRETS["flak-turret"].weapon).toBe(true);
    // Aegis (§2.6): FIELD — its own sky. Kills shells, not shooters.
    expect(TURRETS["aegis-interceptor"].sight).toBe("field");
    expect(TURRETS["aegis-interceptor"].minSize).toBeNull(); // any size
    expect(TURRETS["aegis-interceptor"].power).toBe(0);
    expect(Object.values(TURRETS["aegis-interceptor"].prey).every((v) => v === 0)).toBe(true);
    expect(TURRETS["aegis-interceptor"].weapon).toBe(true);
    // It spends in bursts: its feed tops the Flak's steady watch.
    expect(TURRETS["aegis-interceptor"].feedPerFight).toBeGreaterThan(TURRETS["flak-turret"].feedPerFight);
  });

  test("size gates: Flak needs a bastion roof; the Aegis mounts anywhere", () => {
    const bh = freshStrip();
    const out = holdBunker(bh, "outpost", { bulwark: 2 });
    const bad = emplaceTurret(bh, out.id, ME, "flak-turret", richStores(), bh.lastAdvanceAt);
    expect(bad.ok).toBe(false);
    expect((bad.error ?? "").includes("needs a bastion")).toBe(true);
    const good = emplaceTurret(bh, out.id, ME, "aegis-interceptor", richStores(), bh.lastAdvanceAt);
    expect(good.ok).toBe(true);
    expect(bunkerDefenses(out)).toEqual([{ kind: "aegis-interceptor", name: "Aegis Interceptor" }]);
  });

  test("build costs debit exactly: both are supply builds", () => {
    const bh = freshStrip();
    const bas = holdBunker(bh, "bastion", { bulwark: 2 });
    const stores = richStores();
    expect(emplaceTurret(bh, bas.id, ME, "flak-turret", stores, bh.lastAdvanceAt).ok).toBe(true);
    expect(stores.supplies).toBe(500 - 45);
    expect(stores.warplate).toBe(100);
    expect(emplaceTurret(bh, bas.id, ME, "aegis-interceptor", stores, bh.lastAdvanceAt).ok).toBe(true);
    expect(stores.supplies).toBe(500 - 45 - 40);
  });
});

// ============================================================================
// The Aegis umbrella — pure resolution
// ============================================================================

describe("turret slice 3 — resolveAegis", () => {
  const fireWith = (aegisUp: boolean): TurretFireResult => ({
    power: 0,
    debit: 0,
    fired: [],
    silent: [],
    painted: false,
    thunderFired: 0,
    empUp: false,
    aegisUp,
    flakUp: false,
    trebuchetFired: 0,
    rocketsFired: 0,
    beamFired: 0,
    arrayUp: false,
    radarUp: false,
    gravitonUp: false,
  });
  const strikeOf = (parts: { type: TroopType; count: number }[]): CommittedForce => ({
    owner: OTHER,
    parts: parts.map((p) => ({ type: p.type, tier: 1 as const, count: p.count })),
    committedAt: T0,
  });

  test("a fed Aegis destroys half the siege fire aimed at its bunker", () => {
    // 6 T1 thunder = 12 siege power (weight 2 each).
    const strike = strikeOf([{ type: "thunder", count: 6 }]);
    const up = resolveAegis(fireWith(true), strike, 12);
    expect(up.aegisUp).toBe(true);
    expect(up.siegePower).toBe(12);
    expect(up.intercepted).toBe(6); // min(12 × 0.5, cap 6)
    expect(up.atkPowerEff).toBe(6);
    const down = resolveAegis(fireWith(false), strike, 12);
    expect(down.intercepted).toBe(0);
    expect(down.atkPowerEff).toBe(12);
  });

  test("the governor caps it: saturation leaks past the cap at full effect", () => {
    // 20 T1 thunder = 40 siege power. Half would be 20; the cap holds 6.
    const strike = strikeOf([{ type: "thunder", count: 20 }]);
    const r = resolveAegis(fireWith(true), strike, 40);
    expect(r.intercepted).toBe(BEACHHEAD_CONFIG.aegisGovernorCap);
    expect(r.atkPowerEff).toBe(34); // the rest lands — nobody is deleted at once, nobody is safe
  });

  test("never a wall: a thin strike still lands its other half", () => {
    const strike = strikeOf([{ type: "thunder", count: 2 }]);
    const r = resolveAegis(fireWith(true), strike, 4);
    expect(r.intercepted).toBe(2);
    expect(r.atkPowerEff).toBe(2);
  });

  test("the umbrella answers shells only — a ground strike is untouched", () => {
    const strike = strikeOf([
      { type: "reaver", count: 10 },
      { type: "bulwark", count: 5 },
    ]);
    const r = resolveAegis(fireWith(true), strike, 15);
    expect(r.siegePower).toBe(0);
    expect(r.intercepted).toBe(0);
    expect(r.atkPowerEff).toBe(15);
  });

  test("it composes after the EMP: it answers the shells that actually flew", () => {
    // A bunker with a fed EMP + fed Aegis, read through both layers.
    const bh = freshStrip();
    const b = quietEmpty(bh, "fortress");
    b.emplaced = [
      { kind: "emp-turret", name: "EMP Turret" },
      { kind: "aegis-interceptor", name: "Aegis Interceptor" },
    ];
    b.depot = 20;
    const strike = {
      owner: OTHER,
      parts: [
        { type: "thunder" as const, tier: 1 as const, count: 6 },
        { type: "warden" as const, tier: 1 as const, count: 6 },
      ],
      committedAt: T0,
    };
    const fire = resolveTurretFire(b, counts({ thunder: 6, warden: 6 }));
    expect(fire.empUp).toBe(true);
    expect(fire.aegisUp).toBe(true);
    const emp = resolveEmpField(fire, strike);
    // Energy power 18 (12 thunder + 6 warden) cut by half → 9 in.
    expect(emp.atkPowerEff).toBeCloseTo(9, 6);
    const aegis = resolveAegis(fire, strike, emp.atkPowerEff);
    // The siege component scaled with the whole: 12 × 9/18 = 6 flew;
    // the umbrella destroys half of what flew.
    expect(aegis.siegePower).toBeCloseTo(6, 6);
    expect(aegis.intercepted).toBeCloseTo(3, 6);
    expect(aegis.atkPowerEff).toBeCloseTo(6, 6);
  });
});

// ============================================================================
// The Aegis umbrella — the assault judge
// ============================================================================

describe("turret slice 3 — the aegis in the assault", () => {
  test("the guarded bunker holds where the identical unguarded strike takes it", () => {
    // Strike: 4 thunder = 8 power. Garrison: 4 bulwark = 4 power.
    const bhC = freshStrip();
    const control = fortress(bhC, "bastion", { bulwark: 4 }, [], 0);
    const rc = assaultBunker(bhC, control.id, OTHER, rosterWith({ thunder: 4 }), { thunder: 4 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    expect(control.conversion).not.toBeNull(); // 8 > 4 — it falls unguarded

    const bh = freshStrip();
    const b = fortress(bh, "bastion", { bulwark: 4 }, ["aegis-interceptor"], 10);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ thunder: 4 }), { thunder: 4 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).toBeNull(); // 8 − 4 intercepted = 4, and 4 is not > 4 — it holds
    expect((r.note ?? "").includes("Aegis answered the siege fire — 4 of it never landed")).toBe(true);
    expect((r.note ?? "").includes("repelled")).toBe(true);
    expect(bunkerDepot(b)).toBe(10 - 3); // the umbrella spent its burst
  });

  test("saturation beats the umbrella at honest cost: the capped strike still falls", () => {
    const bh = freshStrip();
    const b = fortress(bh, "bastion", { bulwark: 4 }, ["aegis-interceptor"], 10);
    // 12 thunder = 24 power; the governor lets the Aegis kill only 6.
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ thunder: 12 }), { thunder: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("Aegis answered the siege fire — 6 of it never landed")).toBe(true);
    expect(b.conversion).not.toBeNull(); // 24 − 6 = 18 > 4 — saturation, its named death
  });

  test("a ground strike walks under the umbrella unanswered", () => {
    const bh = freshStrip();
    const b = fortress(bh, "bastion", { bulwark: 4 }, ["aegis-interceptor"], 10);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 12 }), { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("Aegis answered")).toBe(false);
    expect(b.conversion).not.toBeNull(); // 12 > 4 — boots under the umbrella, §3
    expect(bunkerDepot(b)).toBe(10 - 3); // it stood its watch and ate, shells or none
  });
});

// ============================================================================
// The Flak — the honest blind spot
// ============================================================================

describe("turret slice 3 — the flak's blind spot", () => {
  test("a fed Flak answers nothing on the ground: no power, no shots, the watch stands", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "fortress");
    b.emplaced = [{ kind: "flak-turret", name: "Flak Turret" }];
    b.depot = 10;
    const fire = resolveTurretFire(b, counts({ reaver: 8, bulwark: 4, thunder: 3 }));
    expect(fire.flakUp).toBe(true);
    expect(fire.power).toBe(0); // it cannot depress onto troops at its feet (§2.5)
    expect(fire.fired).toEqual([]);
    expect(fire.debit).toBe(TURRETS["flak-turret"].feedPerFight); // the watch eats
  });

  test("a ground assault under a fed Flak is the turretless fight, body for body", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 10 }, ["flak-turret"], 10);
    const roster = rosterWith({ reaver: 12 });
    const r = assaultBunker(bh, b.id, OTHER, roster, { reaver: 12 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);

    const bhC = freshStrip();
    const control = holdBunker(bhC, "fortress", { reaver: 10 });
    const rosterC = rosterWith({ reaver: 12 });
    const rc = assaultBunker(bhC, control.id, OTHER, rosterC, { reaver: 12 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    expect(b.conversion?.crew.parts).toEqual(control.conversion?.crew.parts);
    expect(rosterByType(roster)).toEqual(rosterByType(rosterC));
    expect(r.note).toBe(rc.note); // the Flak adds no sentence to a ground fight
  });
});

// ============================================================================
// The Supply Law across the sky layer + the resurrection
// ============================================================================

describe("turret slice 3 — the supply law", () => {
  test("a drained depot silences BOTH: the fight is the turretless fight, body for body", () => {
    const bh = freshStrip();
    const b = fortress(bh, "bastion", { bulwark: 4 }, ["flak-turret", "aegis-interceptor"], 0);
    const plan = turretFeedPlan(b);
    expect(plan.map((e) => e.fed)).toEqual([false, false]);
    const roster = rosterWith({ thunder: 4 });
    const r = assaultBunker(bh, b.id, OTHER, roster, { thunder: 4 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("Flak Turret")).toBe(true);
    expect((r.note ?? "").includes("Aegis Interceptor")).toBe(true);
    expect((r.note ?? "").includes("stood silent — no feed in the depot")).toBe(true);
    expect(bunkerDepot(b)).toBe(0); // silence eats nothing

    const bhC = freshStrip();
    const control = fortress(bhC, "bastion", { bulwark: 4 }, [], 0);
    const rosterC = rosterWith({ thunder: 4 });
    const rc = assaultBunker(bhC, control.id, OTHER, rosterC, { thunder: 4 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    // The silent umbrella stops nothing: the strike takes both
    // bunkers with the same bodies, exactly as if no array stood.
    expect(b.conversion?.crew.parts).toEqual(control.conversion?.crew.parts);
    expect(rosterByType(roster)).toEqual(rosterByType(rosterC));
  });

  test("the resurrection: a drained Aegis, restocked, answers again", () => {
    const bh = freshStrip();
    const b = fortress(bh, "bastion", { reaver: 10 }, ["aegis-interceptor"], 3);
    // 3 thunder = 6 power; the umbrella kills 3 of it, eats its 3, sleeps.
    const r1 = assaultBunker(bh, b.id, OTHER, rosterWith({ thunder: 3 }), { thunder: 3 }, bh.lastAdvanceAt);
    expect((r1.note ?? "").includes("Aegis answered the siege fire")).toBe(true);
    expect(bunkerDepot(b)).toBe(0);
    expect(turretFeedPlan(b)[0].fed).toBe(false); // the umbrella is asleep
    const st = stockDepot(bh, b.id, ME, 3, richStores(), bh.lastAdvanceAt);
    expect(st.ok).toBe(true);
    const r2 = assaultBunker(bh, b.id, OTHER, rosterWith({ thunder: 3 }), { thunder: 3 }, bh.lastAdvanceAt);
    expect((r2.note ?? "").includes("Aegis answered the siege fire")).toBe(true);
    expect(b.conversion).toBeNull(); // it woke up answering
  });
});

// ============================================================================
// Conversion + the satellite read
// ============================================================================

describe("turret slice 3 — conversion and the satellite read", () => {
  test("the taken bunker's sky layer passes to the taker — and intercepts for him", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { reaver: 5 }, ["flak-turret", "aegis-interceptor"], 20);
    const take = assaultBunker(bh, b.id, OTHER, rosterWith({ bulwark: 40 }), { bulwark: 40 }, bh.lastAdvanceAt);
    expect(take.ok).toBe(true);
    expect(b.conversion?.by.colonyId).toBe(OTHER.colonyId);
    advanceBeachhead(bh, bh.lastAdvanceAt + BEACHHEAD_CONFIG.conversionMs + 1000);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe(OTHER.colonyId);
    expect(bunkerDefenses(b)).toEqual([
      { kind: "flak-turret", name: "Flak Turret" },
      { kind: "aegis-interceptor", name: "Aegis Interceptor" },
    ]);
    // Counter-assault in siege, sized so only the captured umbrella
    // saves the crew: raw thunder power beats the crew, capped
    // interception brings it back under.
    const crewPower = forcePower(b.garrison);
    const thunderCount = Math.floor(crewPower / 2) + 3;
    b.depot = 20;
    const back = assaultBunker(bh, b.id, ME, rosterWith({ thunder: thunderCount }), { thunder: thunderCount }, bh.lastAdvanceAt);
    expect(back.ok).toBe(true);
    expect((back.note ?? "").includes("repelled")).toBe(true);
    expect((back.note ?? "").includes("Aegis answered the siege fire")).toBe(true);
    expect(bunkerDepot(b)).toBe(20 - 2 - 3); // the Flak's watch + the Aegis's burst
  });

  test("satellite: the new kit is public from orbit; the depot stays the holder's alone", () => {
    const bh = freshStrip();
    const b = fortress(bh, "fortress", { bulwark: 3 }, ["flak-turret", "aegis-interceptor"], 33);
    const foreign = satelliteReadBunker(bh, b, OTHER);
    expect(foreign.defenses).toEqual([
      { kind: "flak-turret", name: "Flak Turret" },
      { kind: "aegis-interceptor", name: "Aegis Interceptor" },
    ]);
    expect(foreign.ownDepot).toBeNull();
    expect(foreign.ownForce).toBeNull();
    const own = satelliteReadBunker(bh, b, ME);
    expect(own.ownDepot).toEqual({ units: 33, cap: 192 });
  });
});
