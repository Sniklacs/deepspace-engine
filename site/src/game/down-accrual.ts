// ============================================================================
// DOWN ACCRUAL — the bridge from a JUDGED fall to the two books
// (small wires, Nov 9 2026).
//
// The books were built dark: kill ranks (game/kill-ranks.ts —
// recordHeroDowned) and the Hunter Book (game/vehicles/hunter-status.ts —
// recordWarmongerDown) had NO live callers; nothing that fell anywhere
// in the game ever accrued. The field log named the seam three times
// (Nov 3: "the first hero-carrying beachhead fight's judge calls
// recordHeroDowned on the downing blow"; Nov 6 ~00:30: "call
// recordWarmongerDown from the judge at the down moment — one call
// site pays the rank AND counts the hunter kill; do not wire
// recordHeroDowned separately or the two books will disagree";
// Nov 6 ~22:05: "wherever a Warmonger death is judged — the same
// ruling point that pays the ship-kill pilot XP — call
// recordWarmongerDown with the method the judge already knows").
//
// This module is that one call site, split at the client/server seam
// the ground already uses:
//
//   · CLIENT (GroundView): at the exact moments its judges rule a
//     member down (the ship gun's "ship-down", a telegraphed
//     touchdown's crush, the buggy gun's down, a run-over, the fight's
//     "enemy-down"), the view records a JudgedDownFact — who fell, who
//     the judge seats as the killer, the method the judge knows. The
//     facts ride the pilot heartbeat (the onPilotXp channel →
//     awardPilotXpFn), grouped by killer, beside the flight deeds
//     they were judged next to.
//   · SERVER (applyJudgedDowns, below): every fact is stamped into
//     heroEventIds BEFORE it is judged — the noteWarEvent discipline
//     (stamp both ways, fold once) — so one fall can never accrue
//     twice, however many times a heartbeat redelivers it. A
//     Warmonger fact rides recordWarmongerDown ALONE (its composition
//     pays the kill rank on a beachhead); a non-Warmonger PLAYER fact
//     rides recordHeroDowned (which enforces beachhead-only itself).
//     Ship-method facts carry one more gate, the pilot gate's own:
//     the killer must be the pilot the SERVER's fit record seats —
//     a client cannot name a hero into a ship kill.
//
// Hans's standing ruling (Nov 7 2026) stands untouched: squad fire on
// a downed hero stays as-is. The fight's "enemy-down" is judged by the
// fight the commander on the scene leads, so the fact names that
// commander — no new credit machinery for remote finishes, no assist
// split (assists remain the kill-ranks pencil they always were).
//
// NAMED, NOT BUILT (the honest edges of this wire):
//   · The war layer's async battles judge aggregate troop casualties —
//     no per-down judge exists there to ride. When one lands, it makes
//     this same one call; nothing here needs to change.
//   · BattleScene's killUnit judges Warmonger-rank TROOP downs, but
//     the scene is a presentation sim over synthetic units: its
//     verdicts never leave the client by design, and its victims are
//     troops, not the hero-scale quarry the Hunter Book counts.
//   · The ground patrol fields no Warmonger today (CHORUS_SQUAD is
//     five T1 troops, no rank) — the witness bit rides every fact, so
//     the day the patrol fields a ranked heavy, the wire counts it
//     with no further build.
// ============================================================================

import type { GameState } from "./types";
import { ensureHeroEarn } from "./hero-earn";
import {
  recordHeroDowned,
  type HeroDownFact,
  type KillRankVenue,
} from "./kill-ranks";
import {
  recordWarmongerDown,
  type WarmongerKillMethod,
} from "./vehicles/hunter-status";

/** How the judge ruled the fall — the three methods the Hunter Book
 *  splits by, read off the judging seam (ship gun / touchdown = ship;
 *  the fight's own fire = foot; the buggy gun and the wheels = other). */
export type JudgedDownMethod = WarmongerKillMethod;

/** Where the fall was judged. Only a beachhead pays kill ranks (the
 *  kill-ranks law); every other ground reports "other". The Hunter
 *  Book itself is not venue-locked. */
export type JudgedDownVenue = KillRankVenue;

/** One judged fall, as the judging view witnessed it. `downId` is the
 *  fall's own name — minted once at the ruling point — and the server
 *  stamps it so the fall is judged exactly once. */
export interface JudgedDownFact {
  downId: string;
  /** The hero the judge seats as the killer (the seated pilot for a
   *  ship kill; the commander on the scene for the fight's fire). */
  killerHeroId: string;
  victimId: string;
  /** "chorus" for the Chorus (the canonical colony id), or the
   *  victim's own colony id for a player. */
  victimColonyId: string;
  victimKind: "chorus" | "player";
  /** The judge's own witness: was the fallen the hero-scale heavy the
   *  Hunter Book counts (the ground figure's Aegis witness). */
  warmonger: boolean;
  method: JudgedDownMethod;
  venue: JudgedDownVenue;
}

export interface JudgedDownOutcome {
  downId: string;
  applied: boolean;
  /** Plain words when a book refused or nothing stood to accrue. */
  note?: string;
}

/** Per-delivery cap — a heartbeat batch is a handful of falls; anything
 *  past this is not a heartbeat, it's a flood, and the tail waits for
 *  the next beat (the facts it drops were never stamped). */
export const JUDGED_DOWNS_PER_CALL = 8;

// ---- the client queue ---------------------------------------------------

/** Record a judged fall on the view's queue. Deduped by downId: a
 *  judge that reports the same fall twice in one stand queues it once
 *  (the server stamp is the second lock, not the only one). */
export function queueJudgedDown(queue: JudgedDownFact[], fact: JudgedDownFact): void {
  if (!fact.downId || !fact.killerHeroId) return;
  if (queue.some((f) => f.downId === fact.downId)) return;
  queue.push(fact);
}

/** Drain the queue grouped by killer — the heartbeat pays per hero,
 *  exactly like the flight-deed ledger it rides beside. The queue is
 *  emptied either way (the heartbeat's standing at-most-once honesty:
 *  a lost batch is lost, never replayed into a double count — and the
 *  server stamps make a redelivery safe when one does happen). */
export function drainJudgedDowns(queue: JudgedDownFact[]): Map<string, JudgedDownFact[]> {
  const byKiller = new Map<string, JudgedDownFact[]>();
  for (const fact of queue) {
    const list = byKiller.get(fact.killerHeroId) ?? [];
    list.push(fact);
    byKiller.set(fact.killerHeroId, list);
  }
  queue.length = 0;
  return byKiller;
}

// ---- the server application ----------------------------------------------

/**
 * Judge a delivered batch of falls against the killer's own save.
 * Pure over the save, like every book it feeds.
 *
 * `seatedShipPilotId` is the pilot the SERVER's fit record seats (the
 * handler reads it with fitOf — the same read applyPilotXpAwards
 * judges by). A ship-method fact naming any other killer is refused:
 * the seat is the earner.
 */
export function applyJudgedDowns(
  state: GameState,
  ownColonyId: string,
  facts: readonly JudgedDownFact[],
  opts?: { seatedShipPilotId?: string | null },
): JudgedDownOutcome[] {
  ensureHeroEarn(state);
  const stamped = state.heroEventIds!;
  const outcomes: JudgedDownOutcome[] = [];
  for (const fact of facts.slice(0, JUDGED_DOWNS_PER_CALL)) {
    if (!fact || typeof fact.downId !== "string" || !fact.downId || typeof fact.killerHeroId !== "string" || !fact.killerHeroId) {
      continue;
    }
    // STAMP BEFORE JUDGING (the noteWarEvent discipline): a refused
    // fall still consumes its stamp — redelivery can never re-judge it
    // into a second accrual under a changed sky.
    if (stamped[fact.downId]) {
      outcomes.push({ downId: fact.downId, applied: false, note: "That fall is already in the books." });
      continue;
    }
    stamped[fact.downId] = true;

    if (fact.method === "ship" && fact.killerHeroId !== (opts?.seatedShipPilotId ?? null)) {
      outcomes.push({ downId: fact.downId, applied: false, note: "A ship kill pays the pilot the ship's own record seats." });
      continue;
    }

    if (fact.warmonger) {
      // ONE call site pays the rank AND counts the hunter kill — the
      // Nov 6 follow-up's whole point. Never call recordHeroDowned
      // beside it, or the two books will disagree.
      const res = recordWarmongerDown(state, ownColonyId, {
        killerHeroId: fact.killerHeroId,
        victimHeroId: fact.victimId,
        victimColonyId: fact.victimColonyId,
        victimIsWarmonger: true,
        victimKind: fact.victimKind,
        method: fact.method,
        venue: fact.venue,
      });
      outcomes.push({
        downId: fact.downId,
        applied: res.counted,
        note: res.counted ? undefined : "The Hunter Book refused that fall.",
      });
      continue;
    }

    if (fact.victimKind === "player") {
      const factForRank: HeroDownFact = {
        killerHeroId: fact.killerHeroId,
        victimHeroId: fact.victimId,
        victimColonyId: fact.victimColonyId,
        victimKind: "player",
        venue: fact.venue,
      };
      const res = recordHeroDowned(state, ownColonyId, factForRank);
      outcomes.push({
        downId: fact.downId,
        applied: res.granted,
        note: res.granted ? undefined : res.reason,
      });
      continue;
    }

    // A Chorus troop's fall: judged, witnessed, stamped — and no book
    // moves. The Hunter Book counts only the heavy; kill ranks pay
    // only player blood on a beachhead.
    outcomes.push({ downId: fact.downId, applied: false, note: "A Chorus troop's fall — no book counts it." });
  }
  return outcomes;
}
