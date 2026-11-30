// medpacks.test.ts — the medpack (owner order Oct 27 2026: "get the
// goddamn medpacks in there"). The field counterpart to the Samitra
// Sanctuary: crafted from supplies at the Workshop, carried in
// inventory, spent to stand ONE wounded troop whole instantly —
// skipping the Sanctuary stay and its per-rank care fee.
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { HERO_BY_ID } from "./heroes-data";
import { newHeroUnit } from "./hero-xp";
import {
  MEDPACK_CONFIG,
  MEDPACK_STRENGTHS,
  craftMedpacks,
  useMedpack,
  useMedpackOnHero,
  medpackCount,
  heroHp01,
  woundedTotal,
} from "./medpacks";
import type { GameState } from "./types";

const T0 = 1_900_000_000_000;

function makePlayer(): GameState {
  const st = newGame("Medic", "draconians", T0);
  advance(st, T0); // ensureTroops backfills the muster state
  return st;
}

function wound(st: GameState, cohortId: string, wounded: number) {
  const cohorts = st.troops!.home.roster.cohorts;
  cohorts.push({
    id: cohortId,
    type: "bulwark",
    count: 10,
    wounded,
  } as unknown as (typeof cohorts)[number]);
}

describe("crafting", () => {
  test("supplies become medpacks, ledger spelled out", () => {
    const st = makePlayer();
    st.resources.supplies = 100;
    const res = craftMedpacks(st, 2, T0);
    expect(res.ok).toBe(true);
    expect(st.resources.supplies).toBe(100 - 2 * MEDPACK_CONFIG.craftSupplies);
    expect(st.medpacks).toBe(2);
    expect(res.ledger).toEqual({
      hold: 100,
      cost: 2 * MEDPACK_CONFIG.craftSupplies,
      remainder: 100 - 2 * MEDPACK_CONFIG.craftSupplies,
    });
  });

  test("insufficient supplies refuses and moves nothing", () => {
    const st = makePlayer();
    st.resources.supplies = MEDPACK_CONFIG.craftSupplies - 1;
    const res = craftMedpacks(st, 1, T0);
    expect(res.ok).toBe(false);
    expect(st.resources.supplies).toBe(MEDPACK_CONFIG.craftSupplies - 1);
    expect(st.medpacks ?? 0).toBe(0);
  });
});

describe("field use", () => {
  test("one pack stands exactly one wounded troop whole", () => {
    const st = makePlayer();
    st.medpacks = 2;
    wound(st, "coh-1", 2);
    expect(woundedTotal(st)).toBe(2);
    const res = useMedpack(st);
    expect(res.ok).toBe(true);
    expect(res.healedCohortId).toBe("coh-1");
    expect(woundedTotal(st)).toBe(1);
    expect(st.medpacks).toBe(1);
    useMedpack(st);
    expect(woundedTotal(st)).toBe(0);
    expect(st.medpacks).toBe(0);
  });

  test("a named cohort is healed first", () => {
    const st = makePlayer();
    st.medpacks = 1;
    wound(st, "coh-1", 1);
    wound(st, "coh-2", 3);
    const res = useMedpack(st, "coh-2");
    expect(res.ok).toBe(true);
    expect(res.healedCohortId).toBe("coh-2");
    expect(woundedTotal(st)).toBe(3); // 1 + (3-1) + ... = coh-1's 1 + coh-2's 2
  });

  test("no wounded refuses; no packs refuses", () => {
    const st = makePlayer();
    st.medpacks = 1;
    expect(useMedpack(st).ok).toBe(false);
    expect(st.medpacks).toBe(1); // unspent
    wound(st, "coh-1", 1);
    st.medpacks = 0;
    const res = useMedpack(st);
    expect(res.ok).toBe(false);
    expect(woundedTotal(st)).toBe(1); // still wounded
  });
});

// ----------------------------------------------------------------------
// MEDPACKS ON HEROES (owner ruling Oct 27 2026, 02:14 + the two-strength
// amendment 02:16): a medpack heals a hero who is WOUNDED AND STANDING —
// the standard pack by 25% of max HP, the strong by 50%, the strong
// costing exactly twice the standard everywhere. A DOWN hero (the Fall)
// is refused: extraction owns his recovery, no resurrection. A whole
// hero is refused: save the pack. Troop use is unchanged (one pack
// stands one wounded troop whole); the troop spend draws the standard
// stack first and the strong stack only when standard is empty.
// ----------------------------------------------------------------------

function giveHero(st: GameState, hp01?: number) {
  const hero = newHeroUnit(HERO_BY_ID["vesper-syllabus"]!, "test_deed", T0);
  if (hp01 !== undefined) hero.hp01 = hp01;
  st.earnedHeroes = [hero];
  return hero;
}

describe("crafting — the strong pack", () => {
  test("the strong pack costs exactly twice the standard, everywhere it is priced", () => {
    expect(MEDPACK_STRENGTHS.standard.craftSupplies).toBe(20);
    expect(MEDPACK_STRENGTHS.strong.craftSupplies).toBe(2 * MEDPACK_STRENGTHS.standard.craftSupplies);
    expect(MEDPACK_STRENGTHS.strong.heroHeal01).toBe(2 * MEDPACK_STRENGTHS.standard.heroHeal01);
    expect(MEDPACK_CONFIG.craftSupplies).toBe(MEDPACK_STRENGTHS.standard.craftSupplies);
  });

  test("crafting strong packs spends 40 each and lands in the strong stack", () => {
    const st = makePlayer();
    st.resources.supplies = 100;
    const res = craftMedpacks(st, 2, T0, "strong");
    expect(res.ok).toBe(true);
    expect(st.resources.supplies).toBe(20);
    expect(medpackCount(st, "strong")).toBe(2);
    expect(medpackCount(st)).toBe(0);
    expect(res.ledger).toEqual({ hold: 100, cost: 80, remainder: 20 });
  });
});

describe("heroes — the ruling", () => {
  test("a standard pack heals a standing wounded hero by 25%", () => {
    const st = makePlayer();
    const hero = giveHero(st, 0.4);
    st.medpacks = 1;
    const res = useMedpackOnHero(st, hero.id);
    expect(res.ok).toBe(true);
    expect(res.strengthUsed).toBe("standard");
    expect(res.heroHpFrom).toBe(0.4);
    expect(res.heroHpTo).toBe(0.65);
    expect(heroHp01(hero)).toBe(0.65);
    expect(medpackCount(st)).toBe(0);
  });

  test("a strong pack heals by 50%", () => {
    const st = makePlayer();
    const hero = giveHero(st, 0.4);
    st.medpacksStrong = 1;
    const res = useMedpackOnHero(st, hero.id, "strong");
    expect(res.ok).toBe(true);
    expect(res.heroHpTo).toBe(0.9);
    expect(medpackCount(st, "strong")).toBe(0);
  });

  test("healing caps at max HP and clears the wound", () => {
    const st = makePlayer();
    const hero = giveHero(st, 0.9);
    st.medpacksStrong = 1;
    const res = useMedpackOnHero(st, hero.id, "strong");
    expect(res.ok).toBe(true);
    expect(res.heroHpTo).toBe(1);
    expect(hero.hp01).toBeUndefined();
    expect(heroHp01(hero)).toBe(1);
  });

  test("packs stack: two standard packs take a hero from 10% to 60%", () => {
    const st = makePlayer();
    const hero = giveHero(st, 0.1);
    st.medpacks = 2;
    expect(useMedpackOnHero(st, hero.id).ok).toBe(true);
    expect(useMedpackOnHero(st, hero.id).ok).toBe(true);
    expect(heroHp01(hero)).toBe(0.6);
  });

  test("a DOWN hero is refused — no resurrection, pack unspent", () => {
    const st = makePlayer();
    const hero = giveHero(st, 0);
    st.medpacks = 1;
    st.medpacksStrong = 1;
    const res = useMedpackOnHero(st, hero.id);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/can't raise the fallen/);
    expect(useMedpackOnHero(st, hero.id, "strong").ok).toBe(false);
    expect(medpackCount(st)).toBe(1);
    expect(medpackCount(st, "strong")).toBe(1);
    expect(hero.hp01).toBe(0);
  });

  test("a whole hero is refused — save the pack", () => {
    const st = makePlayer();
    const hero = giveHero(st); // no hp01 = whole
    st.medpacks = 1;
    const res = useMedpackOnHero(st, hero.id);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/whole/);
    expect(medpackCount(st)).toBe(1);
  });

  test("an unknown hero is refused; the wrong strength is refused without spending the other", () => {
    const st = makePlayer();
    const hero = giveHero(st, 0.5);
    st.medpacksStrong = 1;
    expect(useMedpackOnHero(st, "hero-nobody").ok).toBe(false);
    const res = useMedpackOnHero(st, hero.id, "standard");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/25%/);
    expect(medpackCount(st, "strong")).toBe(1);
    expect(heroHp01(hero)).toBe(0.5);
  });
});

describe("troops — the two stacks", () => {
  test("a troop heal spends the standard stack first", () => {
    const st = makePlayer();
    st.medpacks = 1;
    st.medpacksStrong = 1;
    wound(st, "coh-1", 1);
    const res = useMedpack(st);
    expect(res.ok).toBe(true);
    expect(res.strengthUsed).toBe("standard");
    expect(medpackCount(st)).toBe(0);
    expect(medpackCount(st, "strong")).toBe(1);
    expect(woundedTotal(st)).toBe(0);
  });

  test("a troop heal falls back to the strong stack when standard is empty", () => {
    const st = makePlayer();
    st.medpacksStrong = 1;
    wound(st, "coh-1", 2);
    const res = useMedpack(st);
    expect(res.ok).toBe(true);
    expect(res.strengthUsed).toBe("strong");
    expect(medpackCount(st, "strong")).toBe(0);
    expect(woundedTotal(st)).toBe(1); // one pack still stands exactly one troop whole
  });
});
