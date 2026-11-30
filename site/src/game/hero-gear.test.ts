// Tests for HERO GEAR (design/hero-gear.md) — the catalog, the Forge
// spring (craft + Ledger math + idempotency), the rack (equip/unequip,
// server-side validation), the battle effect path (bends folded into the
// snapshot; the games bar), and persistence.
// Run: bun test src/game/hero-gear.test.ts
import { describe, expect, test } from "bun:test";
import {
  advance,
  applyHeroGearToSnapshot,
  craftHeroGear,
  equipHeroGear,
  heroGearQuote,
  heroRackOf,
  serialize,
  unequipHeroGear,
} from "./engine";
import {
  GEAR_CRAFT_COSTS,
  HERO_GEAR_DEFS,
  gearBendsAt,
  gearDef,
  signatureGearFor,
} from "./hero-gear";
import { HERO_BY_ID, HERO_DEFS } from "./heroes-data";
import { FORGE_GRADE_IDS } from "./forge";
import { snapshotHero } from "./prologue/act1-battle";
import { prologueState } from "./prologue/prologue-engine";
import { heroUnitPower } from "./war/battle-engine";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;

function stockedState(): GameState {
  // The prologue seed carries the REAL roster records (the same factory
  // the game founds with) — gear tests run against real heroes.
  const st = prologueState(NOW, "watchers");
  st.resources.warplate = 500;
  st.resources.supplies = 50_000;
  st.resources.embers = 5_000;
  st.deployedDomains.industry = 2; // both gear gates open (armor L1, modifier L2)
  return st;
}

/** A seeded prologue hero that is in the catalog (the watchers flagship). */
function seededHero(st: GameState) {
  const rec = (st.prologue?.heroes ?? []).find((h) => HERO_BY_ID[h.id]);
  if (!rec) throw new Error("no catalog hero seeded");
  return rec;
}

describe("hero-gear catalog", () => {
  test("every one of the 17 heroes has a signature armor and a modifier", () => {
    expect(HERO_DEFS.length).toBe(17);
    for (const hero of HERO_DEFS) {
      const sig = signatureGearFor(hero.id);
      expect(sig.armor).toBeDefined();
      expect(sig.modifier).toBeDefined();
      expect(sig.armor!.heroId).toBe(hero.id);
      expect(sig.modifier!.heroId).toBe(hero.id);
    }
    expect(HERO_GEAR_DEFS.length).toBe(34);
  });

  test("defs are well-formed: real heroes, valid bend keys, bends on all five grades, costs for every kind+grade", () => {
    const validKeys = ["strength", "damageReduction", "guardPenalty", "scoring", "costReduction"];
    for (const def of HERO_GEAR_DEFS) {
      expect(HERO_BY_ID[def.heroId]).toBeDefined();
      expect(def.name.length).toBeGreaterThan(2);
      expect(def.blurb.length).toBeGreaterThan(20);
      const keys = Object.keys(def.bends);
      expect(keys.length).toBeGreaterThan(0);
      for (const k of keys) expect(validKeys.includes(k)).toBe(true);
      // Bends grow (never shrink) up the grade ladder, and the top grade
      // delivers exactly the published magnitude.
      for (const k of keys as (keyof typeof def.bends)[]) {
        let prev = 0;
        for (const grade of FORGE_GRADE_IDS) {
          const v = gearBendsAt(def, grade)[k] ?? 0;
          expect(v >= prev).toBe(true);
          prev = v;
        }
        expect(gearBendsAt(def, "prewar")[k]).toBe(def.bends[k]);
      }
    }
    for (const kind of ["armor", "modifier"] as const) {
      for (const grade of FORGE_GRADE_IDS) {
        const c = GEAR_CRAFT_COSTS[kind][grade];
        expect(c.warplate).toBeGreaterThan(0);
        expect(c.supplies).toBeGreaterThan(0);
        expect(c.embers).toBeGreaterThan(0);
      }
    }
  });

  test("each piece's bends deepen numbers its hero's own skills actually carry", () => {
    // The design principle (owner 2026-10-17): gear is based on the
    // hero's strong traits — a signature piece must bend at least one
    // number the hero already publishes, or it would do nothing for them.
    for (const def of HERO_GEAR_DEFS) {
      const hero = HERO_BY_ID[def.heroId];
      const carried = new Set<string>();
      for (const s of hero.skills) for (const k of Object.keys(s.values ?? {})) carried.add(k);
      const hits = Object.keys(def.bends).filter((k) => carried.has(k));
      expect(hits.length).toBeGreaterThan(0);
    }
  });
});

describe("forge spring — craft + ledger", () => {
  test("quote math: hold / cost / remains are exact, before any tap", () => {
    const st = stockedState();
    const q = heroGearQuote(st, "gadreel-armor", "tempered");
    const cost = GEAR_CRAFT_COSTS.armor.tempered;
    expect(q.ok).toBe(true);
    expect(q.cost).toEqual(cost);
    expect(q.hold).toEqual({ warplate: 500, supplies: 50_000, embers: 5_000 });
    expect(q.remains).toEqual({
      warplate: 500 - cost.warplate,
      supplies: 50_000 - cost.supplies,
      embers: 5_000 - cost.embers,
    });
  });

  test("craft deducts exactly the quoted cost and materializes the named piece at the named grade", () => {
    const st = stockedState();
    const before = { ...st.resources };
    const res = craftHeroGear(st, "gadreel-armor", "tempered", "req-craft-0001", NOW);
    expect(res.ok).toBe(true);
    const cost = GEAR_CRAFT_COSTS.armor.tempered;
    expect(st.resources.warplate).toBe(before.warplate - cost.warplate);
    expect(st.resources.supplies).toBe(before.supplies - cost.supplies);
    expect(st.resources.embers).toBe(before.embers - cost.embers);
    expect(res.item?.defId).toBe("gadreel-armor");
    expect(res.item?.grade).toBe("tempered");
    expect(res.item?.equippedHeroId).toBeNull();
    expect((st.heroGear ?? []).some((g) => g.id === res.item?.id)).toBe(true);
  });

  test("unaffordable craft refuses without mutation — no charge, no piece", () => {
    const st = stockedState();
    st.resources.embers = 0;
    const before = { ...st.resources };
    const res = craftHeroGear(st, "gadreel-modifier", "prewar", "req-craft-0002", NOW);
    expect(res.ok).toBe(false);
    expect(st.resources).toEqual(before);
    expect(st.heroGear ?? []).toHaveLength(0);
  });

  test("the industry gate refuses modifier patterns below L2, armor below L1", () => {
    const st = stockedState();
    st.deployedDomains.industry = 1;
    expect(craftHeroGear(st, "gadreel-modifier", "makeshift", "req-craft-0003", NOW).ok).toBe(false);
    expect(craftHeroGear(st, "gadreel-armor", "makeshift", "req-craft-0004", NOW).ok).toBe(true);
    st.deployedDomains.industry = 0;
    expect(craftHeroGear(st, "gadreel-armor", "makeshift", "req-craft-0005", NOW).ok).toBe(false);
  });

  test("a retried craft (same requestId) replays the first piece — charged once", () => {
    const st = stockedState();
    const first = craftHeroGear(st, "gadreel-armor", "patterned", "req-craft-0006", NOW);
    const afterFirst = { ...st.resources };
    const second = craftHeroGear(st, "gadreel-armor", "patterned", "req-craft-0006", NOW);
    expect(second.ok).toBe(true);
    expect(second.replay).toBe(true);
    expect(second.item?.id).toBe(first.item?.id);
    expect(st.resources).toEqual(afterFirst);
    expect(st.heroGear).toHaveLength(1);
  });
});

describe("the rack — equip / unequip, server-validated", () => {
  test("equip puts the piece on the hero; a second armor swaps the first back to the racks", () => {
    const st = stockedState();
    const hero = seededHero(st);
    const a = craftHeroGear(st, "gadreel-armor", "tempered", "req-rack-0001", NOW).item!;
    const b = craftHeroGear(st, "semira-revealer-armor", "tempered", "req-rack-0002", NOW).item!;
    expect(equipHeroGear(st, a.id, hero.id, NOW).ok).toBe(true);
    expect(heroRackOf(st, hero.id).armor?.id).toBe(a.id);
    const swap = equipHeroGear(st, b.id, hero.id, NOW);
    expect(swap.ok).toBe(true);
    expect(swap.swappedId).toBe(a.id);
    expect(heroRackOf(st, hero.id).armor?.id).toBe(b.id);
    expect(st.heroGear!.find((g) => g.id === a.id)?.equippedHeroId).toBeNull();
    expect(unequipHeroGear(st, b.id, NOW).ok).toBe(true);
    expect(heroRackOf(st, hero.id).armor).toBeUndefined();
  });

  test("racks are NOT identity-locked: a piece forged for one hero dresses another", () => {
    const st = stockedState();
    const hero = seededHero(st);
    // Semira's lenses on whoever the colony seeded — the adaptability ruling.
    const lenses = craftHeroGear(st, "semira-revealer-armor", "prewar", "req-rack-0003", NOW).item!;
    expect(equipHeroGear(st, lenses.id, hero.id, NOW).ok).toBe(true);
    expect(heroRackOf(st, hero.id).armor?.id).toBe(lenses.id);
  });

  test("equip refuses a hero not with the colony and a piece already worn by another", () => {
    const st = stockedState();
    const hero = seededHero(st);
    const other = (st.prologue?.heroes ?? []).find((h) => h.id !== hero.id)!;
    const piece = craftHeroGear(st, "gadreel-armor", "makeshift", "req-rack-0004", NOW).item!;
    expect(equipHeroGear(st, piece.id, "no-such-hero", NOW).ok).toBe(false);
    expect(equipHeroGear(st, piece.id, hero.id, NOW).ok).toBe(true);
    expect(equipHeroGear(st, piece.id, other.id, NOW).ok).toBe(false);
    expect(equipHeroGear(st, "no-such-piece", hero.id, NOW).ok).toBe(false);
  });
});

describe("the effect path — bends fold into the battle snapshot", () => {
  test("equipping gear changes the computed effect totals by exactly the bend", () => {
    const st = stockedState();
    const rec = seededHero(st);
    const def = gearDef(`${rec.id}-armor`) ?? signatureGearFor(rec.id).armor!;
    const piece = craftHeroGear(st, def.id, "prewar", "req-fx-0001", NOW).item!;
    expect(equipHeroGear(st, piece.id, rec.id, NOW).ok).toBe(true);

    const bare = snapshotHero(rec);
    const geared = applyHeroGearToSnapshot(st, snapshotHero(rec));
    const bends = gearBendsAt(def, "prewar");
    for (let i = 0; i < bare.skills.length; i++) {
      for (const key of ["strength", "damageReduction", "guardPenalty", "scoring", "costReduction"] as const) {
        const b = bare.skills[i][key];
        const g = geared.skills[i][key];
        if (typeof b === "number" && bends[key]) {
          expect(g).toBeCloseTo(b + bends[key]!, 6);
        } else {
          expect(g).toBe(b);
        }
      }
    }
    // The rack's identity rides the snapshot — scouting can read it.
    expect(geared.gear?.armor?.defId).toBe(def.id);
    expect(geared.gear?.armor?.grade).toBe("prewar");
  });

  test("a strength piece raises the hero's computed battle power (heroUnitPower)", () => {
    const st = stockedState();
    const rec = seededHero(st);
    // Gadreel's modifier bends strength — worn by the seeded hero, whose
    // skills carry strength (every catalog hero's kit carries it somewhere).
    const mod = craftHeroGear(st, "gadreel-modifier", "prewar", "req-fx-0002", NOW).item!;
    expect(equipHeroGear(st, mod.id, rec.id, NOW).ok).toBe(true);
    const barePower = heroUnitPower(snapshotHero(rec));
    const gearedPower = heroUnitPower(applyHeroGearToSnapshot(st, snapshotHero(rec)));
    expect(gearedPower).toBeGreaterThan(barePower);
  });

  test("re-stamping is idempotent — folding twice never double-bends", () => {
    const st = stockedState();
    const rec = seededHero(st);
    const piece = craftHeroGear(st, "gadreel-armor", "prewar", "req-fx-0003", NOW).item!;
    expect(equipHeroGear(st, piece.id, rec.id, NOW).ok).toBe(true);
    const once = applyHeroGearToSnapshot(st, snapshotHero(rec));
    const twice = applyHeroGearToSnapshot(st, JSON.parse(JSON.stringify(once)));
    expect(twice.skills).toEqual(once.skills);
  });

  test("THE GAMES BAR: a mirrored commit folds nothing and carries no gear block", () => {
    const st = stockedState();
    const rec = seededHero(st);
    const piece = craftHeroGear(st, "gadreel-armor", "prewar", "req-fx-0004", NOW).item!;
    expect(equipHeroGear(st, piece.id, rec.id, NOW).ok).toBe(true);
    const snap = snapshotHero(rec);
    const mirrored = applyHeroGearToSnapshot(st, snap, { mirrored: true });
    expect(mirrored.skills).toEqual(snapshotHero(rec).skills);
    expect(mirrored.gear).toBeUndefined();
  });
});

describe("persistence", () => {
  test("the rack survives a serialize round-trip; a legacy save backfills clean", () => {
    const st = stockedState();
    const rec = seededHero(st);
    const piece = craftHeroGear(st, "gadreel-armor", "masterworked", "req-persist-01", NOW).item!;
    expect(equipHeroGear(st, piece.id, rec.id, NOW).ok).toBe(true);
    const text = serialize(st);
    const revived = JSON.parse(text) as GameState;
    expect(revived.heroGear).toHaveLength(1);
    expect(revived.heroGear![0].id).toBe(piece.id);
    expect(revived.heroGear![0].equippedHeroId).toBe(rec.id);
    expect(heroRackOf(revived, rec.id).armor?.id).toBe(piece.id);

    // Legacy shape: no gear fields at all → advance() backfills empties.
    const legacy = stockedState();
    delete legacy.heroGear;
    delete legacy.gearCrafts;
    delete legacy.gearSeq;
    advance(legacy, NOW);
    expect(legacy.heroGear).toEqual([]);
    expect(legacy.gearCrafts).toEqual({});
    expect(legacy.gearSeq).toBe(0);
  });
});
