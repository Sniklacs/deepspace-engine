// BUNKER PRESETS (owner Nov 26 2026 — "And bunkers.") — a bunker's
// turret setup saves as an ORDERED kind list in an ACCOUNT book
// (never on the contested beachhead); apply is pre-flighted whole
// (holder gate, wreck bar, size gates, mount cap, summed build cost
// with NEED / HAVE / SHORT) and refuses with nothing moved; a landed
// swap debits the summed cost and returns the dismantled kinds as
// packsBack for the handler to credit (the dismantle split).
import { describe, expect, test } from "bun:test";
import type { GameState } from "../types";
import {
  BEACHHEAD_CONFIG,
  TURRETS,
  advanceBeachhead,
  bunkerCapacity,
  bunkerDefenses,
  bunkerSize,
  emplaceTurret,
  garrisonBunker,
  seedFirstStripBeachhead,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type ControllerRef,
  type TurretStores,
} from "./beachheads";
import {
  applyBunkerPresetChange,
  ensureBunkerPresets,
  sanitizeBunkerPresetBook,
} from "./bunker-presets";
import { addCohort, emptyRoster, type TroopRoster } from "./troops";
import { PRESET_CAP, PRESET_NAME_MAX } from "../vehicle-loadouts";

const T0 = 1_700_000_000_000;

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const OTHER: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

function fakeState(): GameState {
  return {} as GameState;
}

function rosterWith(spec: Partial<Record<string, number>>, now = T0): TroopRoster {
  const r = emptyRoster();
  for (const [type, count] of Object.entries(spec)) {
    if (count) addCohort(r, type as never, count, now);
  }
  return r;
}

function richStores(): TurretStores {
  return { supplies: 5000, warplate: 1000, plasma: 500 };
}

function arriveAll(bh: Beachhead) {
  if (bh.columns.length === 0) return;
  advanceBeachhead(bh, Math.max(...bh.columns.map((c) => c.arriveAt)));
}

/** An empty bunker far from every Chorus gun (the turret tests'
 *  quiet-ground rule), of the given size when named. */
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

function holdBunker(bh: Beachhead, size: BunkerSize): Bunker {
  const b = quietEmpty(bh, size);
  const spec = { bulwark: Math.min(6, bunkerCapacity(b)) };
  const res = garrisonBunker(bh, b.id, ME, rosterWith(spec), spec, bh.lastAdvanceAt);
  if (!res.ok) throw new Error(`garrison failed: ${res.error}`);
  arriveAll(bh);
  if (!b.garrison || b.garrison.owner.colonyId !== ME.colonyId) throw new Error("bunker not held");
  return b;
}

/** A held fortress wearing chaingun + plasma-lance (mount order),
 *  with the preset "Wall" saved from it. */
function savedWall() {
  const st = fakeState();
  const bh = seedFirstStripBeachhead({ id: "bh-bp", name: "Preset Test", worldId: "world-a", now: T0 });
  const fort = holdBunker(bh, "fortress");
  const stores = richStores();
  expect(emplaceTurret(bh, fort.id, ME, "chaingun", stores, T0).ok).toBe(true);
  expect(emplaceTurret(bh, fort.id, ME, "plasma-lance", stores, T0).ok).toBe(true);
  const saved = applyBunkerPresetChange(st, bh, ME, { type: "save-preset", bunkerId: fort.id, name: "Wall" }, richStores());
  expect(saved.ok).toBe(true);
  return { st, bh, fort };
}

describe("save — the paper snapshot", () => {
  test("the preset records the emplaced kinds in mount order, on the account book", () => {
    const { st, bh } = savedWall();
    expect(ensureBunkerPresets(st).presets["Wall"].kinds).toEqual(["chaingun", "plasma-lance"]);
    // The book is the account's — the beachhead record carries none of it.
    expect(JSON.stringify(bh)).not.toContain("bunkerPresets");
  });

  test("an empty bunker saves an empty setup (a strip-this-bunker paper)", () => {
    const st = fakeState();
    const bh = seedFirstStripBeachhead({ id: "bh-bp2", name: "Preset Test", worldId: "world-a", now: T0 });
    const b = holdBunker(bh, "bastion");
    const r = applyBunkerPresetChange(st, bh, ME, { type: "save-preset", bunkerId: b.id, name: "Bare" }, richStores());
    expect(r.ok).toBe(true);
    expect(ensureBunkerPresets(st).presets["Bare"].kinds).toEqual([]);
  });

  test("a gun the array doesn't know refuses the save, named", () => {
    const st = fakeState();
    const bh = seedFirstStripBeachhead({ id: "bh-bp3", name: "Preset Test", worldId: "world-a", now: T0 });
    const b = holdBunker(bh, "bastion");
    b.emplaced = [{ kind: "mystery-gun", name: "Mystery Gun" }];
    const r = applyBunkerPresetChange(st, bh, ME, { type: "save-preset", bunkerId: b.id, name: "Odd" }, richStores());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("mystery-gun");
    expect(ensureBunkerPresets(st).presets["Odd"]).toBeUndefined();
  });

  test("name discipline: over-long names refused, the capped book refuses one more", () => {
    const { st, bh, fort } = savedWall();
    const long = applyBunkerPresetChange(st, bh, ME, { type: "save-preset", bunkerId: fort.id, name: "x".repeat(PRESET_NAME_MAX + 1) }, richStores());
    expect(long.ok).toBe(false);
    const seeded = fakeState();
    const full: Record<string, { kinds: string[] }> = {};
    for (let i = 0; i < PRESET_CAP; i++) full[`P${i}`] = { kinds: [] };
    (seeded as { bunkerPresets?: unknown }).bunkerPresets = { presets: full };
    const over = applyBunkerPresetChange(seeded, bh, ME, { type: "save-preset", bunkerId: fort.id, name: "OneMore" }, richStores());
    expect(over.ok).toBe(false);
  });
});

describe("apply — whole or not at all", () => {
  test("stamps the set in order, debits the summed build, packs nothing back from an empty bunker", () => {
    const { st, bh } = savedWall();
    const target = holdBunker(bh, "fortress");
    const stores = richStores();
    const before = { ...stores };
    const r = applyBunkerPresetChange(st, bh, ME, { type: "apply-preset", bunkerId: target.id, name: "Wall" }, stores);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.packsBack).toEqual([]);
    expect(bunkerDefenses(target).map((k) => k.kind)).toEqual(["chaingun", "plasma-lance"]);
    for (const res of ["supplies", "warplate", "plasma"] as const) {
      const summed = TURRETS.chaingun.build[res] + TURRETS["plasma-lance"].build[res];
      expect(stores[res]).toBe(before[res] - summed);
    }
  });

  test("a swap takes the standing guns down as packsBack and the new set stands", () => {
    const { st, bh } = savedWall();
    const target = holdBunker(bh, "fortress");
    const stores = richStores();
    expect(emplaceTurret(bh, target.id, ME, "supply-turret", stores, T0).ok).toBe(true);
    const r = applyBunkerPresetChange(st, bh, ME, { type: "apply-preset", bunkerId: target.id, name: "Wall" }, stores);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.packsBack).toEqual(["supply-turret"]);
    expect(bunkerDefenses(target).map((k) => k.kind)).toEqual(["chaingun", "plasma-lance"]);
  });

  test("another holder's bunker refuses — nothing moves, nothing is spent", () => {
    const { st, bh, fort } = savedWall();
    const stores = richStores();
    const before = { ...stores };
    const defsBefore = bunkerDefenses(fort).map((k) => k.kind);
    const r = applyBunkerPresetChange(st, bh, OTHER, { type: "apply-preset", bunkerId: fort.id, name: "Wall" }, stores);
    expect(r.ok).toBe(false);
    expect(stores).toEqual(before);
    expect(bunkerDefenses(fort).map((k) => k.kind)).toEqual(defsBefore);
  });

  test("a wreck on the target refuses the swap outright, pointing at its own door", () => {
    const { st, bh } = savedWall();
    const target = holdBunker(bh, "fortress");
    const stores = richStores();
    expect(emplaceTurret(bh, target.id, ME, "chaingun", stores, T0).ok).toBe(true);
    target.emplaced![0].hp01 = 0;
    const r = applyBunkerPresetChange(st, bh, ME, { type: "apply-preset", bunkerId: target.id, name: "Wall" }, stores);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("wreck");
    expect(bunkerDefenses(target).length).toBe(1);
  });

  test("the size gate refuses a gated kind on a smaller bunker", () => {
    // (House matcher note, battle-report-mail.test.ts: this tree's
    // bun Matchers stubs don't declare toBeTruthy — the same check,
    // asserted as a boolean.)
    expect(!!TURRETS["plasma-lance"].minSize).toBe(true);
    const { st, bh } = savedWall();
    const outpost = holdBunker(bh, "outpost");
    const r = applyBunkerPresetChange(st, bh, ME, { type: "apply-preset", bunkerId: outpost.id, name: "Wall" }, richStores());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(TURRETS["plasma-lance"].name);
    expect(bunkerDefenses(outpost)).toEqual([]);
  });

  test("the mount cap refuses a set wider than the bunker's mounts", () => {
    const st = fakeState();
    const bh = seedFirstStripBeachhead({ id: "bh-bp4", name: "Preset Test", worldId: "world-a", now: T0 });
    const fort = holdBunker(bh, "fortress");
    const stores = richStores();
    for (let i = 0; i < 3; i++) expect(emplaceTurret(bh, fort.id, ME, "chaingun", stores, T0).ok).toBe(true);
    expect(applyBunkerPresetChange(st, bh, ME, { type: "save-preset", bunkerId: fort.id, name: "Triple" }, richStores()).ok).toBe(true);
    const bastion = holdBunker(bh, "bastion");
    const r = applyBunkerPresetChange(st, bh, ME, { type: "apply-preset", bunkerId: bastion.id, name: "Triple" }, richStores());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("mounts hold 2");
    expect(bunkerDefenses(bastion)).toEqual([]);
  });

  test("short stores refuse with the NEED / HAVE / SHORT ledger — nothing moves", () => {
    const { st, bh } = savedWall();
    const target = holdBunker(bh, "fortress");
    const poor: TurretStores = { supplies: 0, warplate: 0, plasma: 0 };
    const r = applyBunkerPresetChange(st, bh, ME, { type: "apply-preset", bunkerId: target.id, name: "Wall" }, poor);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("short");
      const lines = r.ledger ?? [];
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.every((l) => l.need > 0 && l.have === 0 && l.short === l.need)).toBe(true);
    }
    expect(poor).toEqual({ supplies: 0, warplate: 0, plasma: 0 });
    expect(bunkerDefenses(target)).toEqual([]);
  });
});

describe("the book's other doors + the sanitizer", () => {
  test("rename moves the entry and keeps the book's order; delete strikes it", () => {
    const { st, bh, fort } = savedWall();
    expect(applyBunkerPresetChange(st, bh, ME, { type: "save-preset", bunkerId: fort.id, name: "Second" }, richStores()).ok).toBe(true);
    const r = applyBunkerPresetChange(st, bh, ME, { type: "rename-preset", name: "Wall", to: "Rampart" }, richStores());
    expect(r.ok).toBe(true);
    expect(Object.keys(ensureBunkerPresets(st).presets)).toEqual(["Rampart", "Second"]);
    expect(applyBunkerPresetChange(st, bh, ME, { type: "delete-preset", name: "Rampart" }, richStores()).ok).toBe(true);
    expect(Object.keys(ensureBunkerPresets(st).presets)).toEqual(["Second"]);
    expect(applyBunkerPresetChange(st, bh, ME, { type: "delete-preset", name: "Rampart" }, richStores()).ok).toBe(false);
  });

  test("the sanitizer sheds unknown kinds, caps the kind list at the widest mount count, drops over-long names", () => {
    const book = sanitizeBunkerPresetBook({
      presets: {
        Mixed: { kinds: ["chaingun", "mystery-gun", "chaingun", "chaingun", "chaingun"] },
        ["x".repeat(PRESET_NAME_MAX + 1)]: { kinds: ["chaingun"] },
      },
    });
    expect(book.presets["Mixed"].kinds).toEqual(["chaingun", "chaingun", "chaingun"]);
    expect(Object.keys(book.presets)).toEqual(["Mixed"]);
  });
});
