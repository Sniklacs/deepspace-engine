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
import { crossingsOf, type CrossingLeg } from "./crossings";
import { planetDefById } from "./system-view";
import { WORLD_CONFIG } from "./world-config";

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

// ---------------------------------------------------------------------------
// OPERATIONS — the Battles window is the anywhere face of the player's
// operations (owner, Nov 13 2026 23:38: "I open up the battles — it
// should show me that I'm going to the Watchers world, and that that
// should be an operation going on. That battle thing — it should be
// our operations.").
//
// One list, two faces: the future War Room board reads this same
// derivation. An operation here is a raid, a rally, or a gleaning
// run with somewhere to be:
//   · TRANSIT — still flying. Read from the ONE crossings read
//     (game/crossings.ts), never a private copy: the row names the
//     target world and carries the live countdown.
//   · FIGHT — a raid that has touched down (deploying / tactical):
//     the fight stands at the raid's desk panel, and the row is its
//     JOIN door.
//   · WORK — a gleaning party on the ground at its husk (working):
//     the row counts down the work and doors to the same desk panel.
// A returning raid is not listed: it needs no door (the transit line
// already walks it home), and a solo crossing is the pilot's own
// ship, not an operation with a fight to join.
// ---------------------------------------------------------------------------

export interface OperationRow {
  /** Stable row key: the crossing's id, or `raid:<id>` for a fight. */
  key: string;
  kind: "raid" | "rally" | "glean";
  phase: "transit" | "fight" | "work";
  raidId?: string;
  rallyId?: string;
  targetWorldId: string;
  /** The destination world's proper name (never translated). */
  targetWorldName: string;
  /** The aimed colony's owner label, where one exists. */
  targetLabel?: string;
  leg: CrossingLeg;
  /** Transit: ms until touchdown. Fight: 0 (it is standing NOW). */
  msLeft: number;
}

export function operationRows(state: GameState, now: number): OperationRow[] {
  const rows: OperationRow[] = [];
  for (const c of crossingsOf(state, now)) {
    if (c.kind === "raid-out") {
      rows.push({
        key: c.id,
        kind: c.purpose === "glean" ? "glean" : "raid",
        phase: "transit",
        raidId: c.raidId,
        targetWorldId: c.toWorldId,
        targetWorldName: c.toName,
        targetLabel: c.targetLabel,
        leg: c.leg,
        msLeft: c.msLeft,
      });
    } else if (c.kind === "rally") {
      rows.push({
        key: c.id,
        kind: "rally",
        phase: "transit",
        rallyId: c.rallyId,
        targetWorldId: c.toWorldId,
        targetWorldName: c.toName,
        targetLabel: c.targetLabel,
        leg: c.leg,
        msLeft: c.msLeft,
      });
    }
  }
  for (const raid of state.worldMap?.raids ?? []) {
    if (!raid || typeof raid.id !== "string") continue;
    // GLEANING (owner Nov 13 2026): a party working a husk is boots
    // abroad like any fight — its row is the door to its desk panel,
    // counting down the work, not a battle.
    if (raid.status === "working" && raid.purpose === "glean") {
      rows.push({
        key: `raid:${raid.id}`,
        kind: "glean",
        phase: "work",
        raidId: raid.id,
        targetWorldId: raid.targetServerId,
        targetWorldName:
          planetDefById(raid.targetServerId, WORLD_CONFIG.worldId)?.name ?? raid.targetServerId,
        targetLabel: raid.targetOwnerName || undefined,
        leg: null,
        msLeft: Math.max(0, (raid.workEndsAt ?? now) - now),
      });
      continue;
    }
    if (raid.status !== "deploying" && raid.status !== "tactical") continue;
    rows.push({
      key: `raid:${raid.id}`,
      kind: "raid",
      phase: "fight",
      raidId: raid.id,
      targetWorldId: raid.targetServerId,
      targetWorldName:
        planetDefById(raid.targetServerId, WORLD_CONFIG.worldId)?.name ?? raid.targetServerId,
      targetLabel: raid.targetOwnerName || undefined,
      leg: null,
      msLeft: 0,
    });
  }
  // Fights first — they need him NOW — then work crews abroad, then
  // transits by soonest landing.
  const rank = (p: OperationRow["phase"]) => (p === "fight" ? 0 : p === "work" ? 1 : 2);
  return rows.sort((a, b) =>
    a.phase === b.phase ? a.msLeft - b.msLeft : rank(a.phase) - rank(b.phase),
  );
}
