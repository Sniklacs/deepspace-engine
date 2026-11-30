// THE BARRACKS HERO (owner revision, Oct 22 2026) — the standalone
// instructor system is THROWN OUT and replaced with a hero:
//
//   "Take the instructors, throw them out, replace it with a hero. We
//    assign a hero to the Barracks — that hero has dominance over the
//    formations and over the War Room. That hero is basically the
//    military training arm. In order to get the Dream Squad, he has to
//    have experience. He gains experience from building troops, from
//    making formations. He is the one Escort that needs to be in the
//    Arena running practice formations when you run them — the more
//    you do, the more experience he is, and then he will be able to
//    put Dream Squads together."
//
// MERGE RECONCILIATION (Oct 22 2026): there is ONE assignment system.
// The Barracks is a FIELD in the escort registry (game/escort.ts,
// ESCORT_FIELDS) — the hero holding the Barracks is
// `assignedEscortId(state, "barracks")`, assigned and cleared through
// escort.ts's assignFieldHero like every other post (one hero, one
// field; the earned roster; the fallen hold no post). No Barracks-
// local slot survives: pre-merge saves carried the holder inside
// this module's record (`heroId`); ensureBarracksHero (engine.ts)
// migrates that holder into the escort assignment on first touch.
// What remains HERE is the Barracks field's own substance:
//   • HIS EXPERIENCE is a training-line value PER HERO (trainXp),
//     locked in: it never decreases, it is the hero's own (it
//     survives the hero being rotated out of the Barracks and back),
//     and it is SEPARATE from battle XP (hero-xp.ts), from escort
//     seasoning (escort.ts), from troop ranks (troop-ranks.ts), and
//     from gear.
//   • It accrues ONLY while he holds the Barracks, from the training
//     arm's three kinds of work: troops mustered (building troops),
//     formations made, and Arena practice run with him as the Escort.
//   • THE DREAM GATE v2: a standing squad fields as a Dream Squad
//     only when every member is Elite+ AND the Barracks hero's
//     training experience meets BARRACKS_DREAM_XP. It is a property
//     of the hero ("he will be able to put Dream Squads together"),
//     not a per-squad posting — the gate is the same for every bus,
//     and it reads the holder through the unified assignment.
//   • THE CLIMB SEAM: the old instructor climb multiplier, re-pointed
//     at the Barracks hero — while a hero holds the Barracks his
//     troops climb faster (consumed by the troop-XP ladder).
//
// PACING (provisional tuning, toward the owner's week-6 Dream Squad):
// a working trainer's day — ~10 troops mustered (10 XP), a formation
// made or saved (10 XP), a couple of practice runs escorted (10 XP) —
// earns ~30 XP, crossing 200 inside a week. A light hand (~10 XP/day)
// crosses around day 20. Even a week-4 start crosses before week 6
// closes. As before, the binding constraint on a week-6 Dream Squad
// is the Elite climb itself, whose pacing belongs to the ladder build.

import type { GameState } from "../types";
import { assignedEscortId } from "../escort";

/** PROVISIONAL TUNING — training XP per troop whose muster completes
 *  while the hero holds the Barracks ("building troops"). */
export const BARRACKS_XP_PER_TROOP = 1;
/** PROVISIONAL TUNING — training XP per formation made (War Room save,
 *  formation muster, Builder plan save) while he holds the Barracks. */
export const BARRACKS_XP_PER_FORMATION = 10;
/** PROVISIONAL TUNING — training XP per Arena practice run he escorts
 *  (deploy-your-squads, a War Room practice formation, the proving
 *  ground) — "the more you do, the more experience he is." */
export const BARRACKS_XP_PER_PRACTICE = 5;
/** PROVISIONAL TUNING — the Dream gate's bar: training experience at
 *  or above this, the Barracks hero can put Dream Squads together.
 *  See the pacing note in the header. */
export const BARRACKS_DREAM_XP = 200;
/**
 * PROVISIONAL TUNING — how much faster troops climb while a hero
 * holds the Barracks: +50% (×1.5). The ~50% figure was floated in
 * design for instructors (troop-experience.md §3) "for the owner's
 * pen, not ruled"; it carries to the Barracks hero UNCHANGED and is
 * still NOT the owner's number. The XP ladder consumes
 * barracksClimbMultiplier.
 */
export const BARRACKS_CLIMB_BONUS = 0.5;

/** The three kinds of training-arm work that season the Barracks hero. */
export type BarracksWorkKind = "muster" | "formation" | "practice";

/**
 * The Barracks field's persisted record: training-line experience
 * per hero id — locked in, monotone, the hero's own. THE HOLDER IS
 * NOT HERE ANYMORE: he is the escort assignment for "barracks"
 * (escort.ts). Pre-merge records carried `heroId` alongside; sanitize
 * drops it and legacyBarracksHolder reads it for the migration.
 */
export interface BarracksHeroState {
  trainXp: Record<string, number>;
}

export function emptyBarracksHero(): BarracksHeroState {
  return { trainXp: {} };
}

/** Normalize any stored value (migration-safe). Pure. */
export function sanitizeBarracksHero(raw: unknown): BarracksHeroState {
  const out = emptyBarracksHero();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as { trainXp?: unknown };
  if (r.trainXp && typeof r.trainXp === "object") {
    for (const [id, xp] of Object.entries(r.trainXp as Record<string, unknown>)) {
      if (typeof xp === "number" && isFinite(xp) && xp > 0) out.trainXp[id] = Math.floor(xp);
    }
  }
  return out;
}

/** The holder a PRE-MERGE record carried in its own slot, if any —
 *  read once by the migration (engine.ensureBarracksHero) and then
 *  never again: the escort assignment is the only holder now. */
export function legacyBarracksHolder(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const h = (raw as { heroId?: unknown }).heroId;
  return typeof h === "string" && h.length > 0 ? h : null;
}

/** The hero holding the Barracks — the escort assignment, the one
 *  system's answer (null = the post stands empty). */
export function barracksHolderId(state: GameState): string | null {
  return assignedEscortId(state, "barracks");
}

/** The state's training record, sanitized for reading (no write). */
export function barracksRecord(state: GameState): BarracksHeroState {
  return sanitizeBarracksHero((state as { barracksHero?: unknown }).barracksHero);
}

/** A hero's locked-in training experience (0 when he's never held
 *  the Barracks or never worked). */
export function trainXpOf(bh: BarracksHeroState, heroId: string | null | undefined): number {
  if (!heroId) return 0;
  const xp = bh.trainXp[heroId];
  return typeof xp === "number" && xp > 0 ? Math.floor(xp) : 0;
}

/** The current Barracks hero's training experience (0 when the post
 *  stands empty). */
export function currentTrainXp(state: GameState): number {
  return trainXpOf(barracksRecord(state), barracksHolderId(state));
}

/** Training XP one work event earns: `count` troops mustered, or one
 *  formation made, or one practice run escorted. */
export function barracksXpFor(kind: BarracksWorkKind, count = 1): number {
  const n = Math.max(0, Math.trunc(count));
  if (kind === "muster") return n * BARRACKS_XP_PER_TROOP;
  if (kind === "formation") return n * BARRACKS_XP_PER_FORMATION;
  return n * BARRACKS_XP_PER_PRACTICE;
}

export interface BarracksAccrual {
  /** XP actually gained (0 when no hero holds the Barracks). */
  gained: number;
  /** The current hero's total after the accrual. */
  total: number;
  /** True when THIS accrual carried him across the Dream bar (fire
   *  the announcement once, at the crossing). */
  crossedDreamBar: boolean;
}

/**
 * Accrue training experience from one piece of training-arm work.
 * Only the hero CURRENTLY holding the Barracks (the escort
 * assignment) gains — a rotated-out hero's record stands untouched
 * (locked in). Mutates the state's training record.
 */
export function accrueBarracksTraining(
  state: GameState,
  kind: BarracksWorkKind,
  count = 1,
): BarracksAccrual {
  const holder = barracksHolderId(state);
  const gained = barracksXpFor(kind, count);
  if (!holder || gained <= 0) {
    return { gained: 0, total: currentTrainXp(state), crossedDreamBar: false };
  }
  const rec = sanitizeBarracksHero((state as { barracksHero?: unknown }).barracksHero);
  const before = trainXpOf(rec, holder);
  const total = before + gained;
  rec.trainXp[holder] = total;
  (state as { barracksHero?: BarracksHeroState }).barracksHero = rec;
  return { gained, total, crossedDreamBar: before < BARRACKS_DREAM_XP && total >= BARRACKS_DREAM_XP };
}

/** The Dream gate's hero half: a hero holds the Barracks (through
 *  the unified assignment) AND his training experience meets the bar. */
export function barracksDreamReady(state: GameState): boolean {
  return barracksHolderId(state) !== null && currentTrainXp(state) >= BARRACKS_DREAM_XP;
}

/**
 * XP climb multiplier while a hero holds the Barracks: ×(1 +
 * BARRACKS_CLIMB_BONUS); ×1 with the post empty. THE SEAM the troop-XP
 * ladder consumes (re-pointed from the thrown-out instructor seam).
 * Flagged provisional.
 */
export function barracksClimbMultiplier(state: GameState): number {
  return barracksHolderId(state) ? 1 + BARRACKS_CLIMB_BONUS : 1;
}
