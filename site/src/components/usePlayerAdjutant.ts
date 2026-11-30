// THE PLAYER'S ADJUTANT, for components — the school, the meet, the
// appointment card and the battle comms all face the SAME man: the
// adjutant actually posted to this colony (per-race postings, owner
// ruling Nov 12 2026 — game/adjutant.ts). Components that hold no game
// state read him here; play.tsx (which holds the state) keeps this
// record current via setPlayerAdjutantFromState.
//
// The seed is the WORLD's race (world-config's lock — the same source
// the world itself reads), so the pre-founding meet — which happens
// before any grant exists — already fronts the race's own adjutant.
// He is the COLONY'S RACE's adjutant, always (owner correction,
// Nov 12 2026): resolution keys off the race, never off whichever
// adjutant an older build happened to grant the save.
import { useSyncExternalStore } from "react";
import {
  adjutantForRace,
  playerAdjutant,
  type AdjutantRecord,
  type AdjutantStateLike,
} from "../game/adjutant";
import { WORLD_CONFIG } from "../game/world-config";

let current: AdjutantRecord = adjutantForRace(WORLD_CONFIG.raceLock);
const listeners = new Set<() => void>();

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getCurrent(): AdjutantRecord {
  return current;
}

/** Feed the live game state in; the colony race's adjutant becomes the
 *  face/name every tutorial surface renders. Null state — and a state
 *  with no race stamped yet (a blank, un-founded slot) — is ignored:
 *  signed-out and door surfaces keep the world's own adjutant, the
 *  seed this store started from. */
export function setPlayerAdjutantFromState(state: AdjutantStateLike | null | undefined): void {
  if (!state || !state.race) return;
  const rec = playerAdjutant(state);
  if (rec.def.id !== current.def.id) {
    current = rec;
    for (const fn of listeners) fn();
  }
}

/** The current record, for non-component callers (the comms router
 *  host names its question-asker from here). */
export function currentAdjutantRecord(): AdjutantRecord {
  return current;
}

/** The adjutant this player is taught by — face, name, and lines. */
export function usePlayerAdjutant(): AdjutantRecord {
  return useSyncExternalStore(subscribe, getCurrent, getCurrent);
}
