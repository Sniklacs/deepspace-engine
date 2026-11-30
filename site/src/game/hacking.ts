// HACKING — the quiet craft's one table (Spy Research, Hans Nov 8 2026).
//
// Combo locks guard field crates (crates.ts). Cracking one in the field
// is HACKING's live effect this season; the wider spy systems the tree
// also studies belong to Version 2 (research.ts carries that honesty).
//
// THE MODEL (crew's pencils — the owner's pen settles them):
//   · A lock has a STRENGTH, 1..3, set by its combo's length when the
//     owner locks the crate (comboComboStrength in crates.ts).
//   · Your HACKING TIER (research.ts hackingLevel, 0..3) must reach the
//     lock's strength to attempt it at all.
//   · CRACK TIME: a base per strength, cut 20% per level of margin
//     (your tier minus the lock's strength): even match ×1.0, one over
//     ×0.8, two over ×0.6. The crack is real work in real time — the
//     attempt lands on the crate as a timer and resolves when it does.
//   · SUCCESS: with any margin (tier above the lock) the crack always
//     lands. An EVEN match is a contest: 60% per attempt. A failed
//     attempt still burns the full crack time — the lock worked you,
//     and trying again costs the same patience again.
// This module is the ONLY place these numbers live: the crate verbs and
// the Lab's NOW → NEXT ladder both read them here.

/** Crack-time base per lock strength (ms). PENCIL. */
export const CRACK_BASE_MS: Record<number, number> = {
  1: 30_000,
  2: 60_000,
  3: 120_000,
};

/** Success chance of one crack attempt on an EVEN match. PENCIL. */
export const EVEN_MATCH_SUCCESS = 0.6;

/** Time multiplier per level of margin (tier − strength). PENCIL. */
export const MARGIN_TIME_CUT = 0.2;

/** Can this hacking tier attempt a lock of this strength at all? */
export function canAttemptHack(hackingTier: number, lockStrength: number): boolean {
  return hackingTier >= 1 && lockStrength >= 1 && hackingTier >= lockStrength;
}

/** The crack's duration for a tier against a lock strength (ms).
 *  Callers gate with canAttemptHack first; an unattemptable pairing
 *  returns the even-match base as a display value, never a promise. */
export function crackMs(hackingTier: number, lockStrength: number): number {
  const base = CRACK_BASE_MS[lockStrength] ?? CRACK_BASE_MS[1];
  const margin = Math.max(0, hackingTier - lockStrength);
  return Math.round(base * (1 - MARGIN_TIME_CUT * margin));
}

/** One attempt's success chance (0 when the pairing can't be attempted). */
export function crackSuccessChance(hackingTier: number, lockStrength: number): number {
  if (!canAttemptHack(hackingTier, lockStrength)) return 0;
  return hackingTier > lockStrength ? 1 : EVEN_MATCH_SUCCESS;
}

/** The Lab's NOW → NEXT read: what the tier buys, in the table's own
 *  numbers, at tiers 0..3 (index = tier). */
export interface HackingTierGains {
  /** Highest lock strength crackable at this tier (0 = none). */
  strongestLock: number;
  /** Crack time (seconds) against a Tier 1 lock at this tier; null at 0. */
  tier1CrackSeconds: number | null;
  /** Failure risk (%) on an even match at this tier; 100 at tier 0
   *  (every attempt fails — there is no attempt). */
  evenMatchFailPct: number;
}

export function hackingGainsAt(tier: number): HackingTierGains {
  const t = Math.max(0, Math.min(3, Math.floor(tier)));
  return {
    strongestLock: t,
    tier1CrackSeconds: t === 0 ? null : Math.round(crackMs(t, 1) / 1000),
    evenMatchFailPct: t === 0 ? 100 : Math.round((1 - crackSuccessChance(t, t)) * 100),
  };
}
