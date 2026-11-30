// report-doors.ts — THE REPORT IS THE DOOR (owner, Nov 13 2026).
//
// Every probe report — the live one in the planet sheet and every
// archived copy on the shelf — carries three doors: Fly to (solo),
// Raid, Rally, each preset with the report's world. These are the
// pure READS behind the doors: what each door may honestly offer for
// a given report, judged by the SAME rules the verbs themselves
// enforce (solo-flight's crossing, raid-targeting's eligibility —
// the mirror of engine.setRaidTarget — and the rally board's
// cross-world options). The reads never mutate; the doors' taps hand
// off to the existing verbs/flows, and a gated door stays standing
// with its gate named (the Button Law) instead of disappearing.

import type { GameState } from "./types";
import { colonyKey, type KnownColony } from "./worldmap";
import { targetBlockReason } from "./raid-targeting";
import { stanceToward } from "./diplomacy";
import { soloFlightOf } from "./solo-flight";
import { allianceOf } from "./war/alliances";
import { crossWorldColonyOptions, type CrossWorldOption } from "./war/rally-muster";

/**
 * THE FLY DOOR's gate. The verb itself (beginSoloFlight, behind
 * soloFlightFn) judges everything else — report present, stand,
 * ship — and its refusal surfaces through the same error channel as
 * the planet sheet's FLY THERE today. The one gate the door itself
 * must name up front is the standing crossing: mid-flight there is
 * nowhere new to fly TO, and the sheet already hides its own fly
 * section while a crossing stands.
 */
export type ReportFlyGate = "ok" | "crossing";

export function reportFlyGate(state: GameState): ReportFlyGate {
  return soloFlightOf(state) ? "crossing" : "ok";
}

/**
 * THE RAID DOOR's targets: the colonies this save KNOWS on the
 * report's world that can honestly be raided right now — active
 * colonies and rival sub colonies, never your own, never an aligned
 * pact partner's. Judged by raid-targeting.targetBlockReason, the
 * exact mirror of engine.setRaidTarget the raid panel itself uses,
 * with the stance resolved the same way (a sub colony answers for
 * its claimer). Fog law holds: a report counts a world's colonies,
 * it does not name them — targets come only from what the player's
 * OWN map already knows, never from the report.
 */
export function reportRaidTargets(state: GameState, serverId: string): KnownColony[] {
  const wm = state.worldMap;
  if (!wm) return [];
  return Object.values(wm.known).filter((c) => {
    if (c.serverId !== serverId) return false;
    const counterpartId =
      c.status === "sub_colony" ? (c.subClaim?.claimedBy ?? c.id) : c.id;
    const stance = stanceToward(state, c.serverId, counterpartId);
    return (
      targetBlockReason(c, colonyKey(c.serverId, c.id), state.gameId ?? undefined, stance) ===
      null
    );
  });
}

/** THE RALLY DOOR's read: the board needs an alliance behind it, and
 *  the colonies the board can honestly offer on the report's world. */
export interface ReportRallyRead {
  /** Rally musters are alliance business — no alliance, no board. */
  hasAlliance: boolean;
  /** Cross-world colony options on the report's world (empty when
   *  the world holds no charted colonies — the blind jump still
   *  stands for a registered foreign world). */
  colonies: CrossWorldOption[];
}

export function reportRallyRead(state: GameState, serverId: string): ReportRallyRead {
  return {
    hasAlliance: !!allianceOf(state, state.gameId ?? ""),
    colonies: crossWorldColonyOptions(state).filter((o) => o.worldId === serverId),
  };
}
