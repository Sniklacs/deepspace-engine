// ============================================================================
// HUNTER STATUS — Warmonger kills, counted by method (owner, Nov 5
// 2026, his words in substance): "We'll just call it Warmonger status
// or Hunter status — after you kill so many Warmongers, no matter how
// you do it." And: "give the details under that status — show how many
// kills by how — and that then fuels players to compete amongst those."
// And the pillar under it: "Total transparency amongst the actions of
// players makes players know each other"; "Contribution is measured in
// every way, shape and form."
//
// THE LEDGER: every Warmonger a hero downs is counted on his record,
// BY METHOD — by ship, on foot, any other way — in the open. The count
// is not pair-locked and not venue-locked: the hunter record is the
// TRANSPARENCY record, and transparency counts every deed, every time.
// (The Kill Ranks are a different, stricter book — beachhead-only,
// PvP-only, pair-once, paying attribute growth; this ledger FEEDS that
// seam whenever a down satisfies its rulings and reports what it said,
// but a refused rank never un-counts a hunter kill, and a counted
// hunter kill never forces a rank. Two books, two laws, neither bent
// for the other.)
//
// THE STATUS: earned at a kill threshold (PENCIL number below), with
// higher tiers above it — the public detail under the status shows the
// count and the method split for every player to read. The STATUS
// NAME is the owner's open pencil: he offered both "Warmonger status"
// and "Hunter status" in one breath; this module reads HUNTER until
// his pen picks — one constant, one-line change.
//
// Written ONLY through recordWarmongerDown below (the grant-seam
// discipline, same as kill-ranks): a client cannot mint a hunter kill;
// the witnessing judge reports the down, this module writes the book.
// ============================================================================

import type { GameState } from "../types";
import type { HeroUnit } from "../hero-xp";
import {
  recordHeroDowned,
  type KillRankVenue,
  type RecordHeroDownedResult,
} from "../kill-ranks";

// ---- config — PENCILS (owner's red pen) ----------------------------------------

/** The status name — PENCIL: the owner offered "Warmonger status" and
 *  "Hunter status" in the same sentence and has not picked. */
export const HUNTER_STATUS_NAME = "Hunter";

/** Kill-count tiers of the status. PENCIL numbers — "after you kill
 *  SO many Warmongers" was left unnumbered by the owner; these stand
 *  until his pen prices them. The status is EARNED at the first tier. */
export const HUNTER_STATUS_TIERS: ReadonlyArray<{ at: number; label: string }> = [
  { at: 5, label: "Hunter" },
  { at: 15, label: "Hunter of Renown" },
  { at: 40, label: "Warmonger’s Bane" },
];

// ---- the ledger ------------------------------------------------------------------

export type WarmongerKillMethod = "ship" | "foot" | "other";

export interface WarmongerKillLedger {
  total: number;
  byShip: number;
  onFoot: number;
  other: number;
}

/** The hero's Warmonger ledger (lazily read: absent = no kills). */
export function warmongerLedgerOf(hero: Pick<HeroUnit, "warmongerKills">): WarmongerKillLedger {
  const w = hero.warmongerKills;
  const n = (v: number | undefined) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.trunc(v) : 0;
  const byShip = n(w?.byShip);
  const onFoot = n(w?.onFoot);
  const other = n(w?.other);
  return { total: Math.max(n(w?.total), byShip + onFoot + other), byShip, onFoot, other };
}

/** The public detail under the status — the read any board, profile,
 *  or memorial calls. Total, the method split, the tier earned, and
 *  the next tier's distance: the competition fuel, in the open. */
export function hunterStatusOf(hero: Pick<HeroUnit, "warmongerKills">): {
  earned: boolean;
  statusName: string;
  tierLabel: string | null;
  nextTierAt: number | null;
  killsToNextTier: number | null;
  ledger: WarmongerKillLedger;
} {
  const ledger = warmongerLedgerOf(hero);
  let tierLabel: string | null = null;
  let nextTierAt: number | null = null;
  for (const tier of HUNTER_STATUS_TIERS) {
    if (ledger.total >= tier.at) tierLabel = tier.label;
    else if (nextTierAt === null) nextTierAt = tier.at;
  }
  return {
    earned: tierLabel !== null,
    statusName: HUNTER_STATUS_NAME,
    tierLabel,
    nextTierAt,
    killsToNextTier: nextTierAt === null ? null : Math.max(0, nextTierAt - ledger.total),
    ledger,
  };
}

// ---- the grant -------------------------------------------------------------------

/** The witnessed fact of a Warmonger going down, as the judge reports
 *  it. `victimIsWarmonger` is the witness's assertion — the scene
 *  knows ranks (war/capstones.ts isWarmonger); this module counts only
 *  what is witnessed to be a Warmonger. */
export interface WarmongerDownFact {
  killerHeroId: string;
  victimHeroId: string;
  victimColonyId: string;
  victimIsWarmonger: boolean;
  /** "player" = another commander's; "chorus" = a Chorus heavy. The
   *  hunter ledger counts both (no matter how, no matter whose); the
   *  Kill Ranks seam pays only off a player's — its own law decides. */
  victimKind: "player" | "chorus";
  method: WarmongerKillMethod;
  venue: KillRankVenue;
}

export interface RecordWarmongerDownResult {
  counted: boolean;
  reason?: string;
  ledger?: WarmongerKillLedger;
  /** The Kill Ranks seam's answer when this down was put to it (a
   *  beachhead down of a player's hero); null when the fact never
   *  reaches the seam (other venues — the seam's location lock would
   *  only refuse, and the refusal is not news). The rank's grant or
   *  refusal NEVER changes the hunter count. */
  rank: RecordHeroDownedResult | null;
}

/**
 * Record a witnessed Warmonger down: count it in the killer's public
 * ledger by method, and — when the down is a beachhead down — put it
 * to the Kill Ranks seam, which applies its own four rulings.
 * Mutates the KILLER's save (the caller's state). Refusals mutate
 * nothing and say why, in the house style.
 */
export function recordWarmongerDown(
  state: GameState,
  ownColonyId: string,
  fact: WarmongerDownFact,
): RecordWarmongerDownResult {
  if (!fact.victimIsWarmonger) {
    return { counted: false, reason: "The hunter ledger counts Warmongers — that down was not one.", rank: null };
  }
  if (!fact.victimColonyId || fact.victimColonyId === ownColonyId) {
    return { counted: false, reason: "A hunter kill comes off an enemy — never your own colony's heavy.", rank: null };
  }
  const killer = (state.earnedHeroes ?? []).find((h) => h.id === fact.killerHeroId);
  if (!killer) {
    return { counted: false, reason: "That hero is not in your live roster — there is no standing record to carry the kill.", rank: null };
  }
  const ledger = warmongerLedgerOf(killer);
  ledger.total += 1;
  if (fact.method === "ship") ledger.byShip += 1;
  else if (fact.method === "foot") ledger.onFoot += 1;
  else ledger.other += 1;
  killer.warmongerKills = { ...ledger };

  // The Kill Ranks seam: only a beachhead down is ever put to it.
  const rank =
    fact.venue === "beachhead"
      ? recordHeroDowned(state, ownColonyId, {
          killerHeroId: fact.killerHeroId,
          victimHeroId: fact.victimHeroId,
          victimColonyId: fact.victimColonyId,
          victimKind: fact.victimKind,
          venue: fact.venue,
        })
      : null;

  return { counted: true, ledger, rank };
}
