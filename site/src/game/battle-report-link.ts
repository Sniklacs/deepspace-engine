// ===========================================================================
// BATTLE REPORT ↔ BATTLE DESIGN LINK (owner, Nov 29 2026: "in the
// battlefield report, link that one to our upgraded new battle design,
// so that it can actually be read that way" — and the back path: "it
// has a back button back to that where it came from, that path").
//
// THE LAW: a battlefield report is not a flat page divorced from the
// fight. Every battlefield report carries the door into its battle as
// the battle design renders it, its lines — the relic tributes
// included — read against the battle as fought, and the battle view
// carries a Back button that returns the player to exactly where he
// came from: the same report, on the same surface, by the path he took
// (the Wire law — you always land back in the seat you left).
//
// WHAT THE DATA HONESTLY SUPPORTS (the audit — never fake a replay):
// a finished battle leaves up to three traces, and the door opens the
// truest one that stands:
//   1. CAPTURE — a BattleReplay keyframe record (game/war/
//      battle-replays.ts), recorded by the live scene: 1Hz unit
//      keyframes + an event log, keyed by battleId. A TRUE replay.
//      It exists only when the scene recorded the fight — PvP duels
//      always; anything else pending (24h) or saved by hand.
//   2. RECORD — the Battle itself in state.battles, resolved, whose
//      public slices (replayIntel / maneuverIntel / planState) drive
//      the plan-driven field view. The design's read of the fight
//      from the battle's own record.
//   3. LEDGER — the append-only BattleReport in state.battleReports:
//      per-side facts, the decisions trail, and the relic tributes.
//      Always filed at resolution; never mutated; the floor that
//      never disappears.
// This module owns the ladder and the tribute grouping so the rule
// is pinned by tests; the surfaces own only their open state (the
// view stacks in place above the surface, so Back lands on the exact
// seat — see components/BattleReportBattleView.tsx).
// ===========================================================================

import type { GameState } from "./types";
import type { Battle, BattleReport, BattleSide, RelicTributeLine } from "./war/war-types";
import { listReplays, type BattleReplay } from "./war/battle-replays";

/** Every surface a battlefield report can be opened from. The origin
 *  is recorded when the door is tapped so the battle view's Back
 *  button names — and walks — the exact path back. */
export type BattleReportSurface = "shelf" | "mail" | "battles-log" | "battles-resolved";

export interface BattleReportOrigin {
  surface: BattleReportSurface;
  /** The battle the report is about — the door's whole payload. */
  battleId: string;
  /** The after-action report's id (shelf / resolved card origins). */
  reportId?: string;
  /** The mail message's id (mail origins). */
  mailMessageId?: string;
}

/** The truest read of a finished battle that its traces support. */
export interface BattleRead {
  battleId: string;
  /** 1. The captured keyframe replay, when the scene recorded one. */
  capture: BattleReplay | null;
  /** 2. The resolved Battle record, while it stands in state. */
  battle: Battle | null;
  /** 3. The filed ledger entry — the floor; carries the tributes. */
  ledger: BattleReport | null;
}

/**
 * Resolve a battle's read from the three traces, truest first. Pure
 * over the given traces (the caller gathers them) so the ladder is
 * testable without a store. Returns null when NO trace stands — the
 * door then stands gated (Button Law), it never invents a fight.
 */
export function battleReadFromTraces(
  battleId: string,
  traces: {
    captures: readonly BattleReplay[];
    battles: readonly Battle[] | undefined;
    ledgers: readonly BattleReport[] | undefined;
  },
): BattleRead | null {
  const capture = traces.captures.find((r) => r && r.battleId === battleId) ?? null;
  const battle = (traces.battles ?? []).find((b) => b && b.id === battleId) ?? null;
  const ledger = (traces.ledgers ?? []).find((r) => r && r.battleId === battleId) ?? null;
  if (!capture && !battle && !ledger) return null;
  return { battleId, capture, battle, ledger };
}

/** Resolve a battle's read from live game state (+ the replay shelf). */
export function resolveBattleRead(
  state: GameState,
  battleId: string,
  now: number = Date.now(),
): BattleRead | null {
  return battleReadFromTraces(battleId, {
    captures: listReplays(now),
    battles: state.battles,
    ledgers: state.battleReports,
  });
}

/** True when the door can open — at least one trace of the battle stands. */
export function battleDoorStands(state: GameState, battleId: string, now: number = Date.now()): boolean {
  return resolveBattleRead(state, battleId, now) !== null;
}

/**
 * The report's relic tributes, grouped by the side whose relics did
 * the work — the lines that read against the fight. A tribute names
 * its relic, its lever, and its measured amount (RelicTributeLine);
 * grouping is by the line's own side stamp, never re-derived. Absent
 * tributes (no relic rode, or a pre-relic filing) read as two empty
 * hands, not an error.
 */
export function tributesBySide(
  ledger: BattleReport | null | undefined,
): Record<BattleSide, RelicTributeLine[]> {
  const out: Record<BattleSide, RelicTributeLine[]> = { attacker: [], defender: [] };
  for (const line of ledger?.tributes ?? []) {
    if (line && (line.side === "attacker" || line.side === "defender")) out[line.side].push(line);
  }
  return out;
}

/** The i18n key for the battle view's Back button, by origin surface:
 *  the button names the seat it returns to. */
export function backKeyForOrigin(origin: BattleReportOrigin): "brbattle.backToReport" | "brbattle.backToLog" {
  return origin.surface === "battles-log" ? "brbattle.backToLog" : "brbattle.backToReport";
}
