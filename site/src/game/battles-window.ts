// battles-window.ts — THE BATTLES WINDOW's pure derivation (owner
// 2026-11-11/12: Battles leaves the bottom nav for a FLOATING BUTTON on
// every surface; the button opens a Window-Law BATTLES WINDOW listing
// every battle the player has going, joinable from there).
//
// This module is the window's one source of truth, and it reads the
// SAME state the Battles tab reads: `state.battles`, filtered to
// status "active", oldest first — the exact rule BattlesTab's
// ActiveBattles and nav-badges' liveFights already use. The floating
// button's battle-going skin derives from the same count, never from
// a local flag: if the tab would list it, the button wears it.
//
// Pure: no clock read of its own (the caller hands `now` in), no
// storage, no React. The window body and the button are thin renders
// over these functions.
import type { GameState } from "./types";
import type { Battle } from "./war/war-types";
import { battleMoment } from "./war/battle-engine";
import { liveFights } from "./nav-badges";

/** Every battle the player has going, oldest first — the Battles
 *  tab's own list rule, shared so the window can never disagree. */
export function activeBattles(state: GameState): Battle[] {
  return (state.battles ?? [])
    .filter((b) => b.status === "active")
    .sort((a, b) => a.startedAt - b.startedAt);
}

/** One row of the Battles window: everything the row renders, derived
 *  through the same pure battle-engine functions the tab derives with. */
export interface BattlesWindowRow {
  id: string;
  /** the battleground's name (zone name, zone id as the fallback) */
  zone: string;
  attackerName: string;
  defenderName: string;
  attackerTroops: number;
  defenderTroops: number;
  elapsedMs: number;
  remainingMs: number;
  /** the shifting-line read: "stalemate" | "pressing" | "rout-risk" */
  chip: string;
}

export function battlesWindowRows(state: GameState, now: number): BattlesWindowRow[] {
  return activeBattles(state).map((b) => {
    const m = battleMoment(b, now);
    return {
      id: b.id,
      zone: b.zoneName || b.zoneId,
      attackerName: b.attacker.colonyName,
      defenderName: b.defender.colonyName,
      attackerTroops: Math.trunc(b.attacker.troops),
      defenderTroops: Math.max(0, Math.trunc(b.defender.troops)),
      elapsedMs: m.elapsedMs,
      remainingMs: m.remainingMs,
      chip: m.chip,
    };
  });
}

/**
 * Is a battle GOING for this player right now — the floating button's
 * skin/flash predicate. Two honest sources, both real:
 *   • a live fight on his fronts (state.battles, the tab's source);
 *   • the guided/training battle standing open (the tutorial store's
 *     battleOpen — the one battle a new commander has going before
 *     any war exists; the window lists it as its own row).
 */
export function battleGoing(state: GameState, guidedOpen: boolean): boolean {
  return guidedOpen || liveFights(state) > 0;
}
