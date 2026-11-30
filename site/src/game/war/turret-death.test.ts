// TURRET DEATH — BEACHHEAD + PACKS (owner, Nov 3 2026: "Yes, they
// need to die, because guns have to die.").
//
// Pins: the beachhead judge tolls a bunker's guns under the SAME
// hp01 truth the battle scene reads — siege (and only siege) writes
// turret hull; a gun driven to zero stops firing, stops being a
// target of the fire plan, draws NO feed, and stands as a wreck in
// the ledger until its holder clears it; CLEAR WRECK removes the
// ruin, frees the mount, and returns NOTHING (dismantle refuses a
// wreck — there is no pack in a ruin); a wreck is not clearable by
// anyone but the holder; wrecks persist across a save/load round
// trip; fielded pack turrets die on the same seam and clear the
// same way.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  TURRETS,
  advanceBeachhead,
  applySiegeTollToGuns,
  assaultBunker,
  bunkerCapacity,
  bunkerDefenses,
  bunkerSize,
  clearEmplacedWreck,
  depotCap,
  dismantleEmplacedTurret,
  emplaceTurret,
  garrisonBunker,
  kitHp01,
  kitWrecked,
  resolveTurretFire,
  satelliteReadBunker,
  seedFirstStripBeachhead,
  stampKitWreck,
  stockDepot,
  turretFeedPlan,
  turretMountState,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type ControllerRef,
  type FieldedTurretRecord,
  type TurretKind,
  type TurretStores,
} from "./beachheads";
import {
  clearFieldedWreck,
  dismantleFieldedTurret,
  emptyTurretPackState,
  fieldedWrecked,
  turretCanFire,
  turretPackStateOf,
  wreckFieldedTurret,
  type TurretPackState,
} from "../turret-packs";
import { addCohort, emptyRoster, type TroopRoster } from "./troops";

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
  return seedFirstStripBeachhead({ id: "bh-td", name: "Turret Death Test", worldId: "world-a", now });
}

function richStores(): TurretStores {
  return { supplies: 5000, warplate: 1000, plasma: 500 };
}

function arriveAll(bh: Beachhead) {
  if (bh.columns.length === 0) return;
  advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
}

/** An empty bunker far from every Chorus gun (no arrival toll). */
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

/** `who` garrisons a quiet bunker, emplaces `kinds`, stocks `depot`. */
function heldWithGuns(
  bh: Beachhead,
  who: ControllerRef,
  size: BunkerSize,
  spec: Partial<Record<string, number>>,
  kinds: TurretKind[],
  depot: number,
): Bunker {
  const b = quietEmpty(bh, size);
  const total = Object.values(spec).reduce<number>((sum, c) => sum + (c ?? 0), 0);
  if (total > bunkerCapacity(b)) throw new Error("test force exceeds capacity");
  const res = garrisonBunker(bh, b.id, who, rosterWith(spec), spec, bh.lastAdvanceAt);
  if (!res.ok) throw new Error(`garrison failed: ${res.error}`);
  arriveAll(bh);
  if (!b.garrison || b.garrison.owner.colonyId !== who.colonyId) throw new Error("bunker not held after arrival");
  const stores = richStores();
  for (const kind of kinds) {
    const e = emplaceTurret(bh, b.id, who, kind, stores, bh.lastAdvanceAt);
    if (!e.ok) throw new Error(`emplace ${kind} failed: ${e.error}`);
  }
  if (depot > 0) {
    const s = stockDepot(bh, b.id, who, depot, stores, bh.lastAdvanceAt);
    if (!s.ok) throw new Error(`stock failed: ${s.error}`);
  }
  return b;
}

// ===========================================================================
// The judge's siege toll
// ===========================================================================

describe("turret death — the judge", () => {
  test("an all-siege strike that takes the bunker WRECKS its guns; the ruins pass to the taker", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "bastion", { reaver: 5 }, ["chaingun", "thunder-turret"], 40);
    const r = assaultBunker(bh, b.id, ME, rosterWith({ thunder: 60 }), { thunder: 60 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // the bunker fell
    const kit = b.emplaced ?? [];
    expect(kit.length).toBe(2); // the wrecks still stand on their mounts
    expect(kit.every((k) => kitWrecked(k))).toBe(true);
    expect((r.note ?? "").includes("Siege fire wrecked")).toBe(true);
    expect((r.note ?? "").includes("Double Chaingun Turret")).toBe(true);
  });

  test("a rifle rush kills NO turret: siege, and only siege, writes hull", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "bastion", { reaver: 5 }, ["chaingun"], 40);
    const r = assaultBunker(bh, b.id, ME, rosterWith({ reaver: 80 }), { reaver: 80 }, bh.lastAdvanceAt);
    expect(r.ok).toBe(true);
    expect(b.conversion).not.toBeNull(); // the bunker fell to infantry
    const kit = b.emplaced ?? [];
    expect(kit.length).toBe(1);
    expect(kitHp01(kit[0])).toBe(1); // untouched — and it passes to the taker whole
    expect(kitWrecked(kit[0])).toBe(false);
  });

  test("a repelled siege strike still tolls the guns — damage accumulates across assaults", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "fortress", { bulwark: 40 }, ["chaingun"], 60);
    const strike = { thunder: 4, bulwark: 10 };
    const r1 = assaultBunker(bh, b.id, ME, rosterWith(strike), strike, bh.lastAdvanceAt);
    expect(r1.ok).toBe(true);
    expect(b.conversion).toBeNull(); // repelled — the position holds
    const hp1 = kitHp01((b.emplaced ?? [])[0]);
    expect(hp1).toBeLessThan(1);
    expect(hp1).toBeGreaterThan(0);
    const r2 = assaultBunker(bh, b.id, ME, rosterWith(strike), strike, bh.lastAdvanceAt);
    expect(r2.ok).toBe(true);
    const hp2 = kitHp01((b.emplaced ?? [])[0]);
    expect(hp2).toBeLessThan(hp1); // the toll is cumulative in the save
    expect(kitWrecked((b.emplaced ?? [])[0])).toBe(false);
  });

  test("a wrecked gun stops firing and stops being fed: the fire plan reads it dead", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "bastion", { reaver: 5 }, ["chaingun", "chaingun"], 2);
    // Wreck the FIRST gun only (direct toll on the seam the judge uses).
    const downed = applySiegeTollToGuns(b, undefined, bh.lastAdvanceAt, 0);
    expect(downed).toEqual([]);
    (b.emplaced ?? [])[0].hp01 = 0;
    const plan = turretFeedPlan(b);
    expect(plan.length).toBe(2);
    expect(plan[0].wrecked).toBe(true);
    expect(plan[0].fed).toBe(false);
    // The depot holds exactly one gun's feed: the wreck must NOT eat
    // it — the standing gun behind it is fed instead.
    expect(plan[1].fed).toBe(true);
    const fire = resolveTurretFire(b, { bulwark: 0, reaver: 10, longeye: 0, thunder: 0, warden: 0 });
    expect(fire.fired).toEqual(["Double Chaingun Turret"]); // exactly one gun fired
    expect(fire.silent).toEqual([]); // a wreck is not "silent for no feed"
    expect(fire.debit).toBe(TURRETS.chaingun.feedPerFight);
  });

  test("a wrecked Supply Turret stops raising the depot cap", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "bastion", { reaver: 5 }, ["supply-turret"], 0);
    const raised = depotCap(b);
    (b.emplaced ?? [])[0].hp01 = 0;
    expect(depotCap(b)).toBeLessThan(raised);
  });

  test("the toll strikes fielded pack turrets on the bunker too — and a wreck leaves the firing array", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "bastion", { reaver: 5 }, [], 40);
    const fielded: FieldedTurretRecord[] = [
      { kind: "chaingun", spotId: b.id, status: "live", readyAt: 0 },
      { kind: "chaingun", spotId: "bk-elsewhere", status: "live", readyAt: 0 },
    ];
    const downed = applySiegeTollToGuns(b, fielded, bh.lastAdvanceAt, 1);
    expect(downed).toEqual(["Double Chaingun Turret"]);
    expect(fielded[0].hp01).toBe(0);
    expect(fielded[1].hp01).toBeUndefined(); // another bunker's gun is untouched
    const fire = resolveTurretFire(b, { bulwark: 0, reaver: 10, longeye: 0, thunder: 0, warden: 0 }, fielded, bh.lastAdvanceAt);
    expect(fire.fired).toEqual([]); // the wreck does not fire
  });
});

// ===========================================================================
// CLEAR WRECK + the dismantle line
// ===========================================================================

describe("turret death — clear wreck", () => {
  test("the holder clears a wreck: ruin gone, mount free, a fresh gun emplaces on the spot", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, ME, "outpost", { bulwark: 4 }, ["chaingun"], 10);
    expect(turretMountState(bunkerSize(b), b.emplaced ?? []).used).toBe(1);
    const stamp = stampKitWreck(bh, b.id, 0);
    expect(stamp.ok).toBe(true);
    // The wreck still OCCUPIES the mount until cleared.
    expect(turretMountState(bunkerSize(b), b.emplaced ?? []).used).toBe(1);
    const blocked = emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt);
    expect(blocked.ok).toBe(false); // outpost has one mount and the ruin holds it
    const cleared = clearEmplacedWreck(bh, b.id, ME, 0);
    expect(cleared.ok).toBe(true);
    expect((cleared.note ?? "").includes("Nothing came back")).toBe(true);
    expect(b.emplaced ?? []).toEqual([]);
    expect(turretMountState(bunkerSize(b), b.emplaced ?? []).used).toBe(0);
    const fresh = emplaceTurret(bh, b.id, ME, "chaingun", richStores(), bh.lastAdvanceAt);
    expect(fresh.ok).toBe(true); // the freed spot builds again
  });

  test("an enemy's wreck is not yours to clear", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "outpost", { bulwark: 4 }, ["chaingun"], 10);
    stampKitWreck(bh, b.id, 0);
    const r = clearEmplacedWreck(bh, b.id, ME, 0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("their ground")).toBe(true);
    expect((b.emplaced ?? []).length).toBe(1); // the ruin stands
  });

  test("clearing a STANDING gun refuses — its verb is dismantle; dismantling a WRECK refuses — its verb is clear", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, ME, "outpost", { bulwark: 4 }, ["chaingun"], 10);
    const c = clearEmplacedWreck(bh, b.id, ME, 0);
    expect(c.ok).toBe(false);
    expect((c.error ?? "").includes("still stands")).toBe(true);
    stampKitWreck(bh, b.id, 0);
    const d = dismantleEmplacedTurret(bh, b.id, ME, 0);
    expect(d.ok).toBe(false); // no pack from a ruin — the handler must never credit one
    expect((d.error ?? "").includes("no pack in a ruin")).toBe(true);
    expect((b.emplaced ?? []).length).toBe(1);
  });

  test("the satellite read carries the wreck: defenses are public, hull and all", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, OTHER, "outpost", { bulwark: 4 }, ["chaingun"], 10);
    stampKitWreck(bh, b.id, 0);
    const read = satelliteReadBunker(bh, b, ME, bh.lastAdvanceAt);
    expect(read.defenses.length).toBe(1);
    expect(kitWrecked(read.defenses[0])).toBe(true);
  });

  test("wrecks persist across a save/load round trip", () => {
    const bh = freshStrip();
    const b = heldWithGuns(bh, ME, "outpost", { bulwark: 4 }, ["chaingun"], 10);
    stampKitWreck(bh, b.id, 0);
    const revived = JSON.parse(JSON.stringify(bh)) as Beachhead;
    const rb = revived.bunkers.find((x) => x.id === b.id)!;
    expect(kitWrecked((rb.emplaced ?? [])[0])).toBe(true);
    expect(turretFeedPlan(rb)[0].wrecked).toBe(true);
    expect(bunkerDefenses(rb)[0].kind).toBe("chaingun");
  });
});

// ===========================================================================
// Fielded pack turrets — the same death, the same clear
// ===========================================================================

describe("turret death — fielded packs", () => {
  function packStateWith(hp01?: number): TurretPackState {
    const st = emptyTurretPackState();
    st.fielded.push({
      id: "pt-chaingun-1",
      kind: "chaingun",
      spotId: "bk-x",
      chair: "bench",
      status: "live",
      readyAt: 0,
      ...(hp01 !== undefined ? { hp01 } : {}),
    });
    return st;
  }

  test("a wrecked pack turret cannot fire; dismantle refuses it; clear removes it and returns NO pack", () => {
    const st = packStateWith();
    expect(turretCanFire(st.fielded[0], T0)).toBe(true);
    expect(wreckFieldedTurret(st, "pt-chaingun-1")).toBe(true);
    expect(fieldedWrecked(st.fielded[0])).toBe(true);
    expect(turretCanFire(st.fielded[0], T0)).toBe(false);
    const d = dismantleFieldedTurret(st, "pt-chaingun-1");
    expect(d.ok).toBe(false);
    expect(st.packs.chaingun ?? 0).toBe(0);
    const c = clearFieldedWreck(st, "pt-chaingun-1");
    expect(c.ok).toBe(true);
    expect(st.fielded).toEqual([]);
    expect(st.packs.chaingun ?? 0).toBe(0); // nothing came back from the ruin
  });

  test("clearing a standing pack turret refuses — dismantle is its verb", () => {
    const st = packStateWith();
    const c = clearFieldedWreck(st, "pt-chaingun-1");
    expect(c.ok).toBe(false);
    expect(st.fielded.length).toBe(1);
  });

  test("a pack wreck persists through the tolerant state read (save/load)", () => {
    const st = packStateWith(0);
    const revived = turretPackStateOf(JSON.parse(JSON.stringify({ turretPacks: st })));
    expect(revived.fielded.length).toBe(1);
    expect(fieldedWrecked(revived.fielded[0])).toBe(true);
  });
});
