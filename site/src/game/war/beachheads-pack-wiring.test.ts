// PACK TURRETS AT THE JUDGE — THE REGRESSION PIN (owner, Nov 1 2026:
// "go ahead and pour them"). The break this file exists to make
// impossible to repeat silently: deployPack wrote
// state.turretPacks.fielded and the turrets showed, built, stood,
// held a section and dismantled — but no judge under src/game/war/
// ever read the record, so a pack-fielded turret NEVER FIRED in a
// beachhead battle while emplaced kit fought on the same seam
// (field log 2026-10-31 ~21:55). The wiring is ONE FIRE SEAM: a live
// fielded pack turret joins its bunker's array as kit and eats,
// fires, tolls, paints and stands silent under the exact rules
// emplaced kit has always had. Every test here fails if the judge
// stops consuming the fielded record.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  TURRETS,
  advanceBeachhead,
  assaultBunker,
  bunkerCapacity,
  bunkerDepot,
  bunkerSize,
  fieldedKitAt,
  forceCount,
  garrisonBunker,
  resolveTurretFire,
  satelliteReadBeachhead,
  seedFirstStripBeachhead,
  turretFeedPlan,
  turretFeedPlanCombined,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type CommittedForce,
  type ControllerRef,
  type FieldedTurretRecord,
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
  // The layout is generated from the beachhead id — "bh-t" is the
  // turret suites' calibrated strip (same depths, same quiet
  // bastions), so the assault calibrations proven there (10 reavers
  // lose to 12; a fed Chaingun turns it) carry over exactly.
  return seedFirstStripBeachhead({ id: "bh-t", name: "Pack Wiring Test", worldId: "world-a", now });
}

function arriveAll(bh: Beachhead, fielded?: FieldedTurretRecord[]) {
  if (bh.columns.length === 0) return [];
  return advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)), fielded);
}

/** An empty bunker far enough from every Chorus gun that a marching
 *  column takes no siege toll arriving (the turrets suite's helper). */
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

/** ME garrisons a quiet empty bunker and the column arrives — HELD. */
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

function forceOf(owner: ControllerRef, spec: Partial<Record<string, number>>): CommittedForce {
  return {
    owner,
    parts: Object.entries(spec)
      .filter(([, count]) => (count ?? 0) > 0)
      .map(([type, count]) => ({ type: type as never, tier: 1 as const, count: count ?? 0 })),
    committedAt: T0,
  };
}

function setGarrison(b: Bunker, owner: ControllerRef, spec: Partial<Record<string, number>>): void {
  b.garrison = forceOf(owner, spec);
  b.controller = owner;
}

function clearSiegeGuns(bh: Beachhead): void {
  for (const b of bh.bunkers) {
    if (b.garrison) b.garrison.parts = b.garrison.parts.filter((p) => p.type !== "thunder");
    b.emplaced = (b.emplaced ?? []).filter((k) => k.kind !== "thunder-turret");
  }
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** A pack turret standing LIVE on `b` since before `now`. */
const livePack = (b: Bunker, kind: string): FieldedTurretRecord => ({
  kind,
  spotId: b.id,
  status: "live",
  readyAt: T0,
});

// ============================================================================
// The combined plan — one plan for both families
// ============================================================================

describe("pack wiring — the combined feed plan", () => {
  test("a live fielded pack turret stands in the bunker's plan as kit; a building one is absent entirely", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.depot = 10;
    const now = bh.lastAdvanceAt;
    expect(turretFeedPlan(b)).toEqual([]); // no emplaced kit: the old plan is empty
    const fielded: FieldedTurretRecord[] = [livePack(b, "chaingun")];
    const plan = turretFeedPlanCombined(b, fielded, now);
    expect(plan.map((e) => [e.spec.kind, e.fed])).toEqual([["chaingun", true]]);
    // Still building: silent AND non-feeding — absent from the plan,
    // exactly the pack model's own law (a building turret never eats).
    const building: FieldedTurretRecord[] = [
      { kind: "chaingun", spotId: b.id, status: "building", readyAt: now + HOUR },
    ];
    expect(turretFeedPlanCombined(b, building, now)).toEqual([]);
    expect(fieldedKitAt(b, building, now)).toEqual([]);
    // Live on the record but the build clock has not run out: also out.
    const notReady: FieldedTurretRecord[] = [
      { kind: "chaingun", spotId: b.id, status: "live", readyAt: now + HOUR },
    ];
    expect(fieldedKitAt(b, notReady, now)).toEqual([]);
    // Once the clock runs out it stands — no other change needed.
    expect(fieldedKitAt(b, notReady, now + HOUR).map((k) => k.kind)).toEqual(["chaingun"]);
    // A pack fielded on ANOTHER bunker never joins this one's plan.
    const elsewhere: FieldedTurretRecord[] = [{ ...livePack(b, "chaingun"), spotId: "bk-elsewhere" }];
    expect(turretFeedPlanCombined(b, elsewhere, now)).toEqual([]);
  });

  test("feed order across the families: emplaced eats first, the pack eats after — one depot", () => {
    const bh = freshStrip();
    const b = quietEmpty(bh, "bastion");
    b.emplaced = [{ kind: "chaingun", name: "Double Chaingun Turret" }];
    b.depot = 3; // covers the emplaced Chaingun (2), not the pack Lance (4)
    const plan = turretFeedPlanCombined(b, [livePack(b, "plasma-lance")], bh.lastAdvanceAt);
    expect(plan.map((e) => [e.spec.kind, e.fed])).toEqual([
      ["chaingun", true],
      ["plasma-lance", false],
    ]);
  });

  test("PARITY at the resolver: a fielded Chaingun resolves exactly as an emplaced one", () => {
    const mk = (withPack: boolean) => {
      const bh = freshStrip();
      const b = quietEmpty(bh, "bastion");
      b.depot = 10;
      if (!withPack) b.emplaced = [{ kind: "chaingun", name: "Double Chaingun Turret" }];
      return { b, bh };
    };
    const counts = { bulwark: 0, reaver: 10, longeye: 0, thunder: 0, warden: 0 };
    const a = mk(false);
    const emplaced = resolveTurretFire(a.b, counts);
    const c = mk(true);
    const fielded = resolveTurretFire(c.b, counts, [livePack(c.b, "chaingun")], c.bh.lastAdvanceAt);
    expect(fielded).toEqual(emplaced);
    expect(fielded.power).toBeCloseTo(TURRETS.chaingun.power, 6);
    expect(fielded.debit).toBe(TURRETS.chaingun.feedPerFight);
    expect(fielded.fired).toEqual(["Double Chaingun Turret"]);
  });
});

// ============================================================================
// The judge — assaults
// ============================================================================

describe("pack wiring — the judge", () => {
  test("a fielded, ready, fed pack turret FIRES in a resolved assault — and turns it", () => {
    // Control, calibrated against the CURRENT judge (probed
    // 2026-11-01 on this strip's quiet bastion, bk-bh-t-0): 10
    // reavers repel a 12-strike but fall to a 14-strike with no
    // turret in the fight. (The older turret suites' 12-strike
    // calibration predates a judge change and sits in the standing
    // red set — field-logged, not silently inherited here.)
    const bhC = freshStrip();
    const control = holdBunker(bhC, "bastion", { reaver: 10 });
    const rc = assaultBunker(bhC, control.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bhC.lastAdvanceAt);
    expect(rc.ok).toBe(true);
    expect(control.conversion).not.toBeNull();

    // The same bunker, the same strike — plus ONE fielded pack
    // Chaingun, live and fed from the bunker's depot.
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { reaver: 10 });
    b.depot = 10;
    const r = assaultBunker(
      bh, b.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bh.lastAdvanceAt,
      [livePack(b, "chaingun")],
    );
    expect(r.ok).toBe(true);
    expect((r.note ?? "").includes("repelled")).toBe(true);
    expect((r.note ?? "").includes("Double Chaingun Turret fired on depot feed (−2)")).toBe(true);
    expect(b.conversion).toBeNull();
    expect(b.garrison?.owner.colonyId).toBe(ME.colonyId);
    expect(bunkerDepot(b)).toBe(8); // 10 − the chaingun's feedPerFight, from the BUNKER's depot
    expect(forceCount(b.garrison)).toBe(9); // the winner's toll, exactly the emplaced fight's
  });

  test("THE SUPPLY LAW for packs: at an empty depot the pack turret stands silent and the fight is the turretless fight", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { reaver: 10 });
    b.depot = 0;
    const r = assaultBunker(
      bh, b.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bh.lastAdvanceAt,
      [livePack(b, "chaingun")],
    );
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // exactly the control outcome
    expect((r.note ?? "").includes("Double Chaingun Turret stood silent — no feed in the depot")).toBe(true);
    expect(bunkerDepot(b)).toBe(0); // silence eats nothing
  });

  test("a still-BUILDING pack turret stays silent: no fire, no debit, no silent entry — the fight never knew it was there", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { reaver: 10 });
    b.depot = 10;
    const building: FieldedTurretRecord[] = [
      { kind: "chaingun", spotId: b.id, status: "building", readyAt: bh.lastAdvanceAt + HOUR },
    ];
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bh.lastAdvanceAt, building);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // the turretless outcome
    expect((r.note ?? "").includes("Turret")).toBe(false);
    expect(bunkerDepot(b)).toBe(10); // a building turret eats nothing
  });

  test("a pack turret fielded on ANOTHER bunker does not fire here", () => {
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { reaver: 10 });
    b.depot = 10;
    const elsewhere: FieldedTurretRecord[] = [{ ...livePack(b, "chaingun"), spotId: "bk-elsewhere" }];
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 14 }), { reaver: 14 }, bh.lastAdvanceAt, elsewhere);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull();
    expect((r.note ?? "").includes("Turret")).toBe(false);
    expect(bunkerDepot(b)).toBe(10);
  });

  test("parity through the whole roster seam: a fielded pack turret is never destroyed by the assault math — turrets are positions (the emplaced law)", () => {
    // §1C: the assault math never tolls turrets; when their bunker
    // falls they pass to the taker. The wiring invents no new
    // persistence: the fielded record is the pack ledger's to keep,
    // and the judge leaves it exactly as it found it.
    const bh = freshStrip();
    const b = holdBunker(bh, "bastion", { reaver: 10 });
    b.depot = 10;
    const fielded: FieldedTurretRecord[] = [livePack(b, "chaingun")];
    const before = JSON.stringify(fielded);
    const r = assaultBunker(bh, b.id, OTHER, rosterWith({ reaver: 40 }), { reaver: 40 }, bh.lastAdvanceAt, fielded);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // the bunker fell…
    expect(JSON.stringify(fielded)).toBe(before); // …the record stands untouched
  });
});

// ============================================================================
// The advance seam — the siege toll and the satellite read
// ============================================================================

describe("pack wiring — the advance seam", () => {
  test("a fed FIELDED Thunder Turret tolls an enemy column on the approach — an emplaced gun's exact toll", () => {
    const setup = (withPack: boolean) => {
      const bh = freshStrip();
      clearSiegeGuns(bh);
      const empties = bh.bunkers.filter((x) => !x.garrison && !x.conversion);
      const dest = empties.find((x) => bunkerCapacity(x) >= 20) ?? empties[0];
      const gunPost = empties.find((x) => x.id !== dest.id && dist(x, dest) <= BEACHHEAD_CONFIG.siegeRange);
      if (!gunPost) throw new Error("no gun post in siege range of a destination");
      setGarrison(gunPost, OTHER, { bulwark: 5 }); // enemy-held, NO thunder troops, NO emplaced thunder
      gunPost.depot = 10;
      const fielded: FieldedTurretRecord[] = withPack ? [livePack(gunPost, "thunder-turret")] : [];
      const roster = rosterWith({ bulwark: 30 });
      const launched = garrisonBunker(bh, dest.id, ME, roster, { bulwark: 20 }, T0);
      if (!launched.ok) throw new Error(`column launch failed: ${launched.error}`);
      const events = arriveAll(bh, fielded);
      return { dest, events };
    };

    const control = setup(false);
    expect(control.events.some((e) => e.kind === "column-tolled")).toBe(false);
    expect(forceCount(control.dest.garrison)).toBe(20); // untolled, whole

    const wired = setup(true);
    const tolled = wired.events.find((e) => e.kind === "column-tolled" && e.bunkerId === wired.dest.id);
    expect(tolled).toBeDefined();
    expect((tolled?.note ?? "").includes("3 lost")).toBe(true); // round(20 × 0.15) — the same toll
    expect(forceCount(wired.dest.garrison)).toBe(17);
  });

  test("an UNFED fielded Thunder tolls nothing — the Supply Law on the approach too", () => {
    const bh = freshStrip();
    clearSiegeGuns(bh);
    const empties = bh.bunkers.filter((x) => !x.garrison && !x.conversion);
    const dest = empties.find((x) => bunkerCapacity(x) >= 20) ?? empties[0];
    const gunPost = empties.find((x) => x.id !== dest.id && dist(x, dest) <= BEACHHEAD_CONFIG.siegeRange);
    if (!gunPost) throw new Error("no gun post in siege range of a destination");
    setGarrison(gunPost, OTHER, { bulwark: 5 });
    gunPost.depot = 0; // the gun stands, the depot is dry
    const roster = rosterWith({ bulwark: 30 });
    expect(garrisonBunker(bh, dest.id, ME, roster, { bulwark: 20 }, T0).ok).toBe(true);
    const events = arriveAll(bh, [livePack(gunPost, "thunder-turret")]);
    expect(events.some((e) => e.kind === "column-tolled")).toBe(false);
    expect(forceCount(dest.garrison)).toBe(20);
  });

  test("a fed FIELDED Longeye Post wakes the satellite read — the holder's post flags an enemy column", () => {
    const bh = freshStrip();
    const post = holdBunker(bh, "outpost", { bulwark: 2 });
    post.depot = 5;
    const dest = bh.bunkers.find(
      (x) =>
        x.id !== post.id &&
        !x.garrison &&
        !x.conversion &&
        bunkerCapacity(x) >= 4 &&
        dist(x, post) <= BEACHHEAD_CONFIG.longeyeSightRange,
    );
    if (!dest) throw new Error("no destination within the post's sight in strip");
    expect(garrisonBunker(bh, dest.id, OTHER, rosterWith({ reaver: 4 }), { reaver: 4 }, bh.lastAdvanceAt).ok).toBe(true);

    const fielded: FieldedTurretRecord[] = [livePack(post, "longeye-post")];
    const now = bh.lastAdvanceAt;
    // Without the record in hand, the read sees no post (the old world).
    const blind = satelliteReadBeachhead(bh, ME, now);
    expect(blind.columns.find((c) => c.toBunkerId === dest.id)?.spottedByPost).toBeUndefined();
    // With it, the fielded post flags the column — presence, never a count.
    const mine = satelliteReadBeachhead(bh, ME, now, fielded);
    const seen = mine.columns.find((c) => c.toBunkerId === dest.id);
    expect(seen?.spottedByPost).toBe(true);
    expect(seen?.ownForce).toBeNull();
    // A dry depot puts the fielded post's eye out, same as an emplaced one.
    post.depot = 0;
    const dark = satelliteReadBeachhead(bh, ME, now, fielded);
    expect(dark.columns.find((c) => c.toBunkerId === dest.id)?.spottedByPost).toBeUndefined();
  });
});
