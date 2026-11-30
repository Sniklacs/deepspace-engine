// MEDPACKS — the field healing consumable (owner order Oct 27 2026:
// "get the goddamn medpacks in there"). No medpack item existed; this is
// it — the tradable, pocketable counterpart to the Samitra Sanctuary.
//
// THE SHAPE. A wounded troop enters his next battle at half health until
// healed (war/wounds.ts). The Sanctuary heals him under a roof: a stay
// of 10 minutes + 5 per rank, priced at 10 supplies + 4 per rank
// (war/sanctuary.ts SANCTUARY_CONFIG). A medpack is that care, carried:
// use one from inventory and ONE wounded troop is whole again — now,
// in the field, no bed, no stay.
//
// TWO STRENGTHS (owner Oct 27 2026, minutes after the item landed):
// medpacks are DENOMINATIONS, like the time tokens — a standard pack
// and a strong pack. For TROOPS the strength changes nothing: one pack
// stands one wounded troop whole, whichever you spend (field use draws
// the standard stack first — see useMedpack). For HEROES the strength
// is the heal: standard restores 25% of the hero's max health, strong
// restores 50% (the hero pool is the house normalized hp01 — max = 1,
// so the percents ARE the pool fractions). The strong pack costs
// exactly TWICE the standard everywhere its price appears.
//
// MEDPACKS ON HEROES (owner Oct 27 2026, ~02:14 EDT): "they heal the
// hero before he's dead — but once he's dead he doesn't need any more
// medpacks, does he; he'll just need them the next time." So:
//   · A hero WOUNDED AND STANDING (0 < hp01 < 1) can be healed, pack
//     after pack, up to whole.
//   · A hero who is DOWN (hp01 = 0 — the Fall state) REFUSES the pack.
//     No resurrection: extraction/recovery owns him
//     (design/fallen-hero-recovery.md); the packs wait for the next
//     time he stands wounded.
//   · A whole hero refuses too — save the pack.
//
// THE NUMBERS (CREW PENCIL — the owner's pen may move them):
//   · Craft cost: 20 SUPPLIES per standard medpack at the Workshop,
//     40 per strong — anchored to the Sanctuary's own care price: a
//     mid-rank troop's stay costs ~10 + 4×rank supplies (≈22 at rank 3)
//     AND the stay's time; the pack buys the care without the bed or
//     the wait, at one flat price per strength.
//   · Hero heal: 25% / 50% of max health (the ruling's own numbers).
//
// CHANNELS. Crafted from supplies (the game's normal supply channel),
// stored as two stacks on the colony (state.medpacks = standard,
// state.medpacksStrong = strong), usable from the Trading Post's
// medpack shelf, and TRADABLE at the Trading Post (game/market.ts
// registry kind "medpack", sub = the strength).

import type { GameState } from "./types";
import type { HeroUnit } from "./hero-xp";

/** The two medpack denominations (owner: "just break it down"). */
export type MedpackStrength = "standard" | "strong";

export const MEDPACK_STRENGTHS: Readonly<
  Record<MedpackStrength, { heroHeal01: number; craftSupplies: number; pct: number }>
> = {
  /** CREW PENCIL anchor: 25% of a hero's max health; 20 supplies. */
  standard: { heroHeal01: 0.25, craftSupplies: 20, pct: 25 },
  /** Exactly twice the standard everywhere (ruling): 50%; 40 supplies. */
  strong: { heroHeal01: 0.5, craftSupplies: 40, pct: 50 },
};

export const MEDPACK_CONFIG = {
  /** CREW PENCIL: supplies per STANDARD medpack at the Workshop. */
  craftSupplies: MEDPACK_STRENGTHS.standard.craftSupplies,
  /** CREW PENCIL (the ruling's number): a standard pack restores this
   *  fraction of a hero's max health; strong restores twice it. */
  heroHeal01: MEDPACK_STRENGTHS.standard.heroHeal01,
} as const;

export function isMedpackStrength(v: unknown): v is MedpackStrength {
  return v === "standard" || v === "strong";
}

export interface MedpackResult {
  ok: boolean;
  error?: string;
  /** Ledger Rule numbers for the craft: supplies hold/cost/remainder. */
  ledger?: { hold: number; cost: number; remainder: number };
  healedCohortId?: string;
  healedHeroId?: string;
  /** The strength actually spent (troop field use auto-picks). */
  strengthUsed?: MedpackStrength;
  /** Hero heal receipt: health before/after, normalized 0..1. */
  heroHpFrom?: number;
  heroHpTo?: number;
}

export function medpackCount(st: GameState, strength: MedpackStrength = "standard"): number {
  const raw = strength === "strong" ? st.medpacksStrong : st.medpacks;
  return Math.max(0, Math.floor(raw ?? 0));
}

function setMedpackCount(st: GameState, strength: MedpackStrength, next: number): void {
  if (strength === "strong") st.medpacksStrong = next;
  else st.medpacks = next;
}

/** Spend one pack of a strength. Returns false when that stack is empty. */
function spendMedpack(st: GameState, strength: MedpackStrength): boolean {
  const held = medpackCount(st, strength);
  if (held < 1) return false;
  setMedpackCount(st, strength, held - 1);
  return true;
}

const noPacksError = (strength?: MedpackStrength): string =>
  strength
    ? `No ${MEDPACK_STRENGTHS[strength].pct}% medpacks in stores — craft some at the Workshop or buy them at the Trading Post.`
    : "No medpacks in stores — craft some at the Workshop or buy them at the Trading Post.";

/** Craft medpacks from supplies (Workshop channel), one strength at a time. */
export function craftMedpacks(
  st: GameState,
  count: number,
  _now: number,
  strength: MedpackStrength = "standard",
): MedpackResult {
  const n = Math.floor(count ?? 0);
  if (!isFinite(n) || n < 1) return { ok: false, error: "Craft at least 1 medpack." };
  const cost = n * MEDPACK_STRENGTHS[strength].craftSupplies;
  const hold = st.resources.supplies;
  if (hold < cost) {
    return {
      ok: false,
      error: `Not enough supplies — ${n} medpack${n === 1 ? "" : "s"} cost ${cost}, you hold ${hold}.`,
      ledger: { hold, cost, remainder: hold - cost },
    };
  }
  st.resources.supplies = hold - cost;
  setMedpackCount(st, strength, medpackCount(st, strength) + n);
  return { ok: true, ledger: { hold, cost, remainder: hold - cost }, strengthUsed: strength };
}

/** Use one medpack on a wounded cohort: one wounded troop stands whole.
 *  cohortId omitted → the first cohort carrying wounded. Strength is
 *  irrelevant to a troop (wounded → whole either way), so field use
 *  draws the STANDARD stack first and only dips into the strong stack
 *  when no standard pack is left — unless a strength is named, which
 *  spends exactly that stack. */
export function useMedpack(st: GameState, cohortId?: string, strength?: MedpackStrength): MedpackResult {
  if (medpackCount(st) + medpackCount(st, "strong") < 1) return { ok: false, error: noPacksError() };
  if (strength && medpackCount(st, strength) < 1) return { ok: false, error: noPacksError(strength) };
  const roster = st.troops?.home?.roster;
  if (!roster) return { ok: false, error: "No garrison yet — found the colony first." };
  const cohort = cohortId
    ? roster.cohorts.find((c) => c.id === cohortId)
    : roster.cohorts.find((c) => (c.wounded ?? 0) > 0);
  if (!cohort) return { ok: false, error: cohortId ? "That cohort isn't on the roster." : "Nobody's wounded — save the pack." };
  if ((cohort.wounded ?? 0) < 1) return { ok: false, error: "That cohort has no wounded to heal." };
  const spent: MedpackStrength = strength ?? (medpackCount(st) >= 1 ? "standard" : "strong");
  if (!spendMedpack(st, spent)) return { ok: false, error: noPacksError(strength) };
  cohort.wounded = (cohort.wounded ?? 0) - 1;
  if (cohort.wounded <= 0) delete cohort.wounded;
  return { ok: true, healedCohortId: cohort.id, strengthUsed: spent };
}

/** A hero's standing health, normalized: absent hp01 = whole (1). */
export function heroHp01(hero: Pick<HeroUnit, "hp01">): number {
  const hp = hero.hp01;
  if (typeof hp !== "number" || !isFinite(hp)) return 1;
  return Math.min(1, Math.max(0, hp));
}

/** Use one medpack on a hero (owner Oct 27 2026): heals a hero who is
 *  WOUNDED AND STANDING by the pack's strength (25% / 50% of max
 *  health, capped at whole; stackable pack after pack). A DOWN hero
 *  (hp01 = 0, the Fall) is refused — no resurrection — and a whole
 *  hero is refused. The pack is spent only when the heal lands. */
export function useMedpackOnHero(
  st: GameState,
  heroId: string,
  strength: MedpackStrength = "standard",
): MedpackResult {
  const hero = (st.earnedHeroes ?? []).find((h) => h.id === heroId);
  if (!hero) return { ok: false, error: "That hero isn't in your service." };
  const from = heroHp01(hero);
  if (from <= 0) {
    return {
      ok: false,
      error:
        "He's down in the field — a medpack can't raise the fallen. Extraction brings him home; he'll need the packs the next time he stands wounded.",
    };
  }
  if (from >= 1) return { ok: false, error: "He's whole — save the pack." };
  if (!spendMedpack(st, strength)) return { ok: false, error: noPacksError(strength) };
  const to = Math.min(1, Math.round((from + MEDPACK_STRENGTHS[strength].heroHeal01) * 1000) / 1000);
  if (to >= 1) delete hero.hp01;
  else hero.hp01 = to;
  return { ok: true, healedHeroId: hero.id, strengthUsed: strength, heroHpFrom: from, heroHpTo: to };
}

/** Total wounded across the home roster (UI counts, tests). */
export function woundedTotal(st: GameState): number {
  const roster = st.troops?.home?.roster;
  if (!roster) return 0;
  return roster.cohorts.reduce((sum, c) => sum + Math.max(0, c.wounded ?? 0), 0);
}
