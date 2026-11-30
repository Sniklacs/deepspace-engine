// ARTIFACT RELINQUISHMENT — the Laying Down (design/unbound-ascension.md §7)
// Built Nov 9 2026 at the book's PROPOSED (◆, B6) default's verb, without
// its gate: §7 proposes that ASCENSION require relinquishing carried
// artifacts — that precondition is the owner's unconfirmed call, and the
// locked gate (B1: unanimous max trust) is not touched by this module.
// What ships is the surrender itself, open to any colony at any time:
// transcendence leaves material legend behind, and a player may lay a
// relic down to the Oracles before any gate asks it of them.
//
// THE LAW, CHECKED BEFORE BUILDING:
//   · A COOKED relic is never sold, gifted, traded, or wagered (Relic
//     Law, Nov 3 2026) — it changes hands only by theft in battle.
//     A surrender is none of those: the relic goes to NO player. It
//     leaves the surrendering colony's record entirely, and what the
//     world keeps is the Oracles' own ledger entry (OraclesState.
//     surrenders) and a Dent. There is no collision — the law guards
//     transfers between players; this is a giving-up, not a giving-to.
//   · A RAW relic is nobody's and trades freely; surrendering one is
//     equally lawful — it simply stops being anybody's, forever.
//   · NO FAVOR IS GRANTED. Favor is earn-only, and a favor faucet on
//     surrenders would make trust farmable by churning found relics.
//     The surrender is its own act: recorded, permanent, unrewarded.
//   · §7 says the surrendered artifacts "return to the world (as wild
//     finds, per the artifact rules)". No cross-player wild-find pool
//     exists in the store today — relics are born from Cores inside a
//     colony's own record. The removal + ledger here are real; the
//     world-pool return is a named seam in the checkpoint, not faked.
//
// THE ACT: the relic must be the colony's own (it is read out of the
// colony's own RelicsState — there is no other player's relic to
// name), must not be sleeping in incubation (the Vault's dead week is
// a ceremony already in motion), and is received by an Oracle the
// colony has MET. A racked relic is unracked by the act — laying it
// down means taking it off the hero who carried it. Irreversible:
// there is no un-surrender verb, and the refusal copy says so before
// the act, not after.

import type { GameState } from "./types";
import {
  ORACLE_BY_ID,
  ensureOracles,
  hasMetOracle,
  noteDent,
  MAX_SURRENDERS,
  type OracleId,
  type OraclesState,
  type RelicSurrender,
} from "./oracles";
import { ensureRelics, isCookedRelic, relicById } from "./relics";

export interface RelinquishResult {
  ok: boolean;
  /** The ledger entry, on success — name, cooked/raw, receiving Oracle. */
  surrender?: RelicSurrender;
  error?: string;
}

/**
 * Lay a relic down to an Oracle. Server-judged: ownership, incubation,
 * and the meeting are all re-read from the records at the moment of
 * the act. On success the relic is REMOVED from the colony's relics —
 * gone from the Vault, gone from any rack — and the surrender is
 * written to the Oracles' ledger, capped like every bounded history.
 */
export function relinquishRelic(
  state: GameState,
  relicId: string,
  oracleId: OracleId,
  now: number,
): RelinquishResult {
  const def = ORACLE_BY_ID[oracleId];
  if (!def) return { ok: false, error: "No such Oracle." };
  const rs = ensureRelics(state);
  const rec = relicById(state, relicId);
  if (!rec) return { ok: false, error: "No such relic in your Vault. It cannot be laid down twice." };
  if (rec.incubated || rs.incubation?.relicId === relicId) {
    return {
      ok: false,
      error: "That relic sleeps in incubation, mid-ceremony. The Oracles will not take what the Vault is still working on — let the dead week finish.",
    };
  }
  if (!hasMetOracle(state, oracleId)) {
    return {
      ok: false,
      error: `You have not met ${def.name}. She cannot receive what she does not know is yours. Touch their soil in battle first.`,
    };
  }
  const surrender: RelicSurrender = {
    relicId: rec.id,
    // The name it wore: the keeper's spoken name when cooked; a raw
    // relic wears no name under the new law (its dealt birth name
    // stands in its history) — the ledger takes that, or says plainly
    // that it was unnamed.
    name: rec.keeperName ?? (rec.name || rec.nameHistory[rec.nameHistory.length - 1] || "an unnamed relic"),
    cooked: isCookedRelic(rec),
    oracleId,
    at: now,
    seasonId: (state as GameState & { seasonId?: string }).seasonId ?? "",
  };
  // The act itself: unracked by the surrender, then out of the record
  // entirely. No other record in the game points at a relic by id
  // except the rack (cleared here) and the incubation deposit (gated
  // above) — nothing dangles.
  rs.relics = rs.relics.filter((r) => r.id !== relicId);
  ensureOracles(state);
  const o = (state as GameState & { oracles: OraclesState }).oracles;
  o.surrenders.push(surrender);
  if (o.surrenders.length > MAX_SURRENDERS) o.surrenders.splice(0, o.surrenders.length - MAX_SURRENDERS);
  noteDent(state, "earned_unlock", `Laid down ${surrender.name} to ${def.name}`, 1, now);
  return { ok: true, surrender };
}

/** The colony's surrender ledger, newest last (read-only view). */
export function relinquishmentsOf(state: GameState): RelicSurrender[] {
  ensureOracles(state);
  return (state as GameState & { oracles: OraclesState }).oracles.surrenders ?? [];
}
