// ops-board.ts — THE OPERATIONS BOARD's pure derivation (owner,
// Nov 13 2026 22:31 + 22:41: the War Room's front board becomes
// OPERATIONS — "first line always YOU; then every live thing, every
// row a door"; and NO operations cap, ever: the board counts, it
// never caps).
//
// One board, two doors: the Battles window already carries the
// transit/fight face of this same list (game/battles-window.ts
// operationRows). This module is the War Room face of the SAME
// reads — it composes them, it never re-judges them:
//   · crossings — game/crossings.ts crossingsOf, ALL kinds (the
//     Battles window omits the solo crossing and the returning raid
//     because they need no join door there; the board is the full
//     ledger of what is moving, so they stand here).
//   · fights ("boots abroad") — operationRows' fight rows: raid
//     parties that have touched down and are fighting abroad.
//   · battles — battlesWindowRows: the fights on his own fronts.
// The count is the rows' count — crossings + fights + battles —
// nothing is admitted or refused: as many operations as his ships,
// troops, supplies and head allow (the no-cap ruling).
//
// The YOU line: where the man himself stands, in the same order the
// game already judges it — mid-crossing (soloFlightOf) outranks a
// stand (he is in his ship, not on the ground), a stand outranks
// home. The stand's wording is presence.ts's one line
// (presenceStandLine) — this module hands the component the view,
// never a second wording.
//
// Pure: no I/O, no clock of its own — `now` is the caller's.
import type { GameState } from "./types";
import { crossingsOf, type CrossingRead } from "./crossings";
import { battlesWindowRows, operationRows, type BattlesWindowRow, type OperationRow } from "./battles-window";
import { soloFlightOf, colonyNameOf } from "./solo-flight";
import { resolvePresence, type PresenceView } from "./presence";
import { WORLD_CONFIG } from "./world-config";

export type OpsYou =
  /** He is in his ship, mid-crossing — the destination world's name. */
  | { kind: "crossing"; toWorldName: string }
  /** His avatar stands somewhere in the field (home ground, a site,
   *  a beachhead, foreign ground) — presence.ts's view, worded by
   *  presenceStandLine at render. */
  | { kind: "stand"; view: PresenceView }
  /** No stand, no crossing: he is home at his colony. */
  | { kind: "home"; colonyName: string; worldName: string };

export interface OpsBoard {
  you: OpsYou;
  /** Every crossing in flight — solo, raid out, raid home, rally —
   *  soonest landing first (crossingsOf's own order). */
  crossings: CrossingRead[];
  /** Boots abroad: raid parties touched down and fighting. */
  fights: OperationRow[];
  /** Battles running on his fronts, oldest first. */
  battles: BattlesWindowRow[];
  /** Operations running: every row on the board. A count, never a cap. */
  count: number;
}

export function opsBoard(state: GameState, now: number): OpsBoard {
  const crossings = crossingsOf(state, now);
  // Boots abroad: fights standing NOW, and gleaning crews working a
  // husk (phase "work" — an operation on foreign ground like any
  // other; its row doors to the party's desk panel).
  const fights = operationRows(state, now).filter((r) => r.phase === "fight" || r.phase === "work");
  const battles = battlesWindowRows(state, now);

  const solo = soloFlightOf(state);
  let you: OpsYou;
  if (solo) {
    you = { kind: "crossing", toWorldName: solo.toWorldName };
  } else {
    const view = resolvePresence(state, now);
    you = view.stand
      ? { kind: "stand", view }
      : { kind: "home", colonyName: colonyNameOf(state), worldName: WORLD_CONFIG.worldName };
  }

  return { you, crossings, fights, battles, count: crossings.length + fights.length + battles.length };
}
