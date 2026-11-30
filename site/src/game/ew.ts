// ============================================================================
// ELECTRONIC WARFARE — JAMMING + THE SWEEP (crew-lines build, owner
// Nov 9 2026: the Logistics spoke carries RADAR JAMMING and, from
// the officer's list Muse filled in and he approved, the SWEEP).
//
// JAMMING, v1's exact shape — read this before assuming more:
// a jam is a state laid on a designated HERO (a presence contact).
// While it stands, every presence READING OF THAT HERO is degraded
// through the read transform below. WHAT IT BENDS (and only this):
//   · the reading's firmness — halved;
//   · the bearing sector's half-width — doubled (capped at the
//     tracker's vaguest, 58°);
//   · the distance band's spread — doubled (capped at 0.60).
// WHAT IT DOES NOT BEND, by construction: ordinary troop pinpoint
// contacts (they are not presence readings), paint records or
// their arbitration, any turret's fire judge or feed gate, line of
// sight, and the jammed hero's actual position or actions — a jam
// blurs a picture; it moves nothing and silences no gun.
//
// THE DELIVERY TRUTH (named, not hidden): the record lives on a
// colony's state as jamMarks, written by jamTargetFn when a
// commander lays a jam from his wheel. The read transform consumes
// the book of the colony whose view is rendering — so in v1 the
// live consumer is a jam laid on the VIEWER's own heroes (a
// friendly wheel cloaking its own people reads true on any enemy
// picture fed through the same seam, and the writer for incoming
// jams is the cross-colony delivery this build names as its gap —
// the same family as cross-colony paint delivery, target-paint.ts).
//
// THE SWEEP: the wheel's active pulse — the radar doctrine's
// firming, triggered by hand instead of by the target's own noise:
// every tracked hero's firmness jumps by SWEEP_FIRM (the tracker's
// own sweep method, ground-hero-presence.ts), once, on a pencil
// cooldown. A sweep firms YOUR picture of them; it is not a jam
// and touches no one else's reads.
//
// EVERY NUMBER IS PENCIL.
// ============================================================================

import type { HeroPresenceReading } from "./ground/ground-hero-presence";
import type { LogisticsBends } from "./logistics-skills";

/** How long a jam stands (PENCIL — the officer's bends stretch it). */
export const JAM_DURATION_MS = 20_000;
/** The firmness a jam leaves standing (PENCIL — the halving). */
export const JAM_FIRMNESS_FACTOR = 0.5;
/** The sector/spread widening a jam lays on (PENCIL — doubled). */
export const JAM_WIDEN_FACTOR = 2;
/** The tracker's vaguest sector / spread — a jam widens toward
 *  these, never past them (the presence module's own births). */
export const JAM_MAX_HALF_WIDTH_DEG = 58;
export const JAM_MAX_DIST_SPREAD = 0.6;

/** The sweep's firming, in the tracker's firmness units (PENCIL —
 *  a shout's worth, PRESENCE_FIRE_FIRM's neighborhood). */
export const SWEEP_FIRM = 0.35;
/** The sweep's cooldown (PENCIL). */
export const SWEEP_COOLDOWN_MS = 20_000;

export interface JamRecord {
  /** The jammed hero's id — the reading subject. */
  heroId: string;
  /** The colony that laid the jam. */
  laidByColonyId: string;
  placedAt: number;
  expiresAt: number;
}

/** LAY A JAM, judged into the book: one standing jam per hero (a
 *  fresh jam refreshes his), the life stretched by the seated
 *  officer's jam bend. Expired marks prune on the way through. */
export function placeJam(
  book: JamRecord[],
  input: { heroId: string; laidByColonyId: string; now: number; bends: LogisticsBends },
): JamRecord {
  const jam: JamRecord = {
    heroId: input.heroId,
    laidByColonyId: input.laidByColonyId,
    placedAt: input.now,
    expiresAt: input.now + JAM_DURATION_MS * input.bends.jamDurationMul,
  };
  const live = book.filter((j) => j.expiresAt > input.now && j.heroId !== input.heroId);
  book.length = 0;
  book.push(...live, jam);
  return jam;
}

/** Is this hero under a live jam at this moment? */
export function jamActiveAt(book: readonly JamRecord[], heroId: string, now: number): boolean {
  return book.some((j) => j.heroId === heroId && j.placedAt <= now && j.expiresAt > now);
}

/** THE READ TRANSFORM: a jammed hero's presence reading, degraded —
 *  firmness halved, sector and band widened toward the vaguest the
 *  tracker ever draws. An unjammed reading passes through by
 *  identity (the same object — callers may map unconditionally). */
export function applyJamToReading(reading: HeroPresenceReading, jammed: boolean): HeroPresenceReading {
  if (!jammed) return reading;
  return {
    ...reading,
    firmness: reading.firmness * JAM_FIRMNESS_FACTOR,
    halfWidthDeg: Math.min(JAM_MAX_HALF_WIDTH_DEG, reading.halfWidthDeg * JAM_WIDEN_FACTOR),
    distSpread: Math.min(JAM_MAX_DIST_SPREAD, reading.distSpread * JAM_WIDEN_FACTOR),
  };
}
