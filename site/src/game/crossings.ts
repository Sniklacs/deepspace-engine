// ============================================================================
// CROSSINGS — the ONE read of "my crossings in progress" (owner,
// Nov 13 2026: "I guess I'm flying but how would I know — it doesn't
// tell me, doesn't show me anything").
//
// Before this module, a crossing in progress was visible in exactly
// one place — the destination planet's sheet — and every other
// surface was blind. This is the single derivation every consumer
// reads (the shell's transit line, the solar-system ship, any future
// board): never a private copy, never a second judgement of what
// counts as a crossing.
//
// What counts, and where each truth already lives:
//   · SOLO FLIGHT — `state.soloFlight` (game/solo-flight.ts): the
//     ruled 2:00 crossing, 60 s out of the atmosphere / 60 s coming
//     in. Legs come from soloFlightLeg, the sheet's own read.
//   · RAID PARTIES — `state.worldMap.raids` (game/raids.ts):
//     `in_transit` (departedAt → landsAt, the 5:00 out leg) and
//     `returning` (returnedAt is the arrival; the return's departure
//     is returnedAt − RAID_TRAVEL_BACK_MS — the engine stamps no
//     departure for the home leg). Raids have NO ruled atmosphere
//     legs, so their reads carry leg: null — the line shows the
//     destination and the countdown, and invents nothing.
//   · RALLY JUMPS — `state.rallies` (game/war/rallies.ts): a muster
//     in phase "transit" with a crossWorld target. Departure is
//     touchdownAt − RALLY_CROSS_WORLD_TRANSIT_MS (the phase flip
//     stamps the touchdown, not the departure). A rally is MINE when
//     I called it or my pledge is still aboard — departure already
//     excluded everyone who never made the muster, so the roster
//     that stands IS the party crossing. The 2:00 legs apply (the
//     rally crossing is the same ruled crossing as the solo one).
//
// Pure: no I/O, no Date.now() inside — `now` is the caller's. A
// malformed record degrades to "not a crossing", never a throw:
// a hand-edited or legacy save must not strand the read.
// ============================================================================

import type { GameState } from "./types";
import { soloFlightOf, soloFlightLeg } from "./solo-flight";
import { RAID_TRAVEL_BACK_MS, type RaidParty } from "./raids";
import { RALLY_CROSS_ATMOSPHERE_OUT_MS, RALLY_CROSS_WORLD_TRANSIT_MS } from "./war/rally-muster";
import { planetDefById } from "./system-view";
import { WORLD_CONFIG } from "./world-config";

export type CrossingKind = "solo" | "raid-out" | "raid-back" | "rally";

/** Which ruled leg of a 2:00 crossing he is in. `null` where no leg
 *  is ruled (the raid's 5:00 flat legs) — the line then shows the
 *  destination and countdown without a leg phrase. */
export type CrossingLeg = "out" | "in" | null;

export interface CrossingRead {
  /** Stable per crossing: "solo" | `raid:<id>` | `rally:<id>`. */
  id: string;
  kind: CrossingKind;
  /** The raid's id (kind raid-out / raid-back) — the desk focus key. */
  raidId?: string;
  /** The rally's id (kind rally). */
  rallyId?: string;
  /** Party purpose for raid legs (owner Nov 13 2026: a gleaning run
   *  rides the raid wire but is named for what it is). Absent = raid. */
  purpose?: "raid" | "glean";
  /** The rally's name (kind rally) — the party's own name. */
  rallyName?: string;
  /** Endpoint world ids, in the one id space (KnownServer.id). */
  fromWorldId: string;
  toWorldId: string;
  /** Endpoint display names (proper names — never translated). */
  fromName: string;
  toName: string;
  /** A finer destination label where one exists (a raid's target
   *  colony owner, a rally's aimed colony) — display only. */
  targetLabel?: string;
  departsAt: number;
  arrivesAt: number;
  leg: CrossingLeg;
  /** Milliseconds until touchdown (never negative). */
  msLeft: number;
  /** 0..1 along the route — the system map's riding mark reads it. */
  progress: number;
}

function legOf(departsAt: number, now: number): CrossingLeg {
  return now - departsAt < RALLY_CROSS_ATMOSPHERE_OUT_MS ? "out" : "in";
}

function shape(
  base: Omit<CrossingRead, "msLeft" | "progress">,
  now: number,
): CrossingRead {
  const span = Math.max(1, base.arrivesAt - base.departsAt);
  return {
    ...base,
    msLeft: Math.max(0, base.arrivesAt - now),
    progress: Math.min(1, Math.max(0, (now - base.departsAt) / span)),
  };
}

function worldName(worldId: string): string {
  return planetDefById(worldId, WORLD_CONFIG.worldId)?.name ?? worldId;
}

/** Every crossing of mine in progress at `now`, soonest landing first. */
export function crossingsOf(state: GameState, now: number): CrossingRead[] {
  const out: CrossingRead[] = [];

  // ---- SOLO FLIGHT -------------------------------------------------
  const solo = soloFlightOf(state);
  if (solo) {
    const leg = soloFlightLeg(solo, now);
    out.push(
      shape(
        {
          id: "solo",
          kind: "solo",
          fromWorldId: solo.fromWorldId,
          toWorldId: solo.toWorldId,
          fromName: solo.fromWorldName,
          toName: solo.toWorldName,
          departsAt: solo.departsAt,
          arrivesAt: solo.arrivesAt,
          leg: leg.leg,
        },
        now,
      ),
    );
  }

  // ---- RAID PARTIES ------------------------------------------------
  const raids: RaidParty[] = state.worldMap?.raids ?? [];
  for (const raid of raids) {
    if (!raid || typeof raid.id !== "string") continue;
    if (raid.status === "in_transit") {
      if (!Number.isFinite(raid.departedAt) || !Number.isFinite(raid.landsAt)) continue;
      out.push(
        shape(
          {
            id: `raid:${raid.id}`,
            kind: "raid-out",
            raidId: raid.id,
            purpose: raid.purpose,
            fromWorldId: WORLD_CONFIG.worldId,
            toWorldId: raid.targetServerId,
            fromName: WORLD_CONFIG.worldName,
            toName: worldName(raid.targetServerId),
            targetLabel: raid.targetOwnerName || undefined,
            departsAt: raid.departedAt!,
            arrivesAt: raid.landsAt!,
            leg: null,
          },
          now,
        ),
      );
    } else if (raid.status === "returning") {
      if (!Number.isFinite(raid.returnedAt)) continue;
      const arrivesAt = raid.returnedAt!;
      out.push(
        shape(
          {
            id: `raid:${raid.id}`,
            kind: "raid-back",
            raidId: raid.id,
            purpose: raid.purpose,
            fromWorldId: raid.targetServerId,
            toWorldId: WORLD_CONFIG.worldId,
            fromName: worldName(raid.targetServerId),
            toName: WORLD_CONFIG.worldName,
            targetLabel: raid.targetOwnerName || undefined,
            departsAt: arrivesAt - RAID_TRAVEL_BACK_MS,
            arrivesAt,
            leg: null,
          },
          now,
        ),
      );
    }
  }

  // ---- RALLY JUMPS -------------------------------------------------
  const me = state.gameId ?? "";
  const rallies = state.rallies ?? {};
  for (const id of Object.keys(rallies)) {
    const r = rallies[id];
    if (!r || !r.muster) continue;
    if (r.muster.phase !== "transit") continue;
    const cw = r.muster.crossWorld;
    if (!cw || !Number.isFinite(r.muster.touchdownAt)) continue;
    const aboard =
      r.callerId === me || (r.pledges ?? []).some((p) => p && p.colonyId === me);
    if (!aboard) continue;
    const arrivesAt = r.muster.touchdownAt!;
    const departsAt = arrivesAt - RALLY_CROSS_WORLD_TRANSIT_MS;
    out.push(
      shape(
        {
          id: `rally:${r.id}`,
          kind: "rally",
          rallyId: r.id,
          rallyName: r.name || undefined,
          fromWorldId: WORLD_CONFIG.worldId,
          toWorldId: cw.worldId,
          fromName: WORLD_CONFIG.worldName,
          toName: cw.worldName || worldName(cw.worldId),
          targetLabel: cw.colonyName || undefined,
          departsAt,
          arrivesAt,
          leg: legOf(departsAt, now),
        },
        now,
      ),
    );
  }

  return out.sort((a, b) => a.arrivesAt - b.arrivesAt);
}
