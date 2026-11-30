// ============================================================================
// THE LOGISTICS WHEEL — the command ship's brain on a spoke (owner,
// Nov 9 2026 ~20:42 EST: "that's a whole different control... a
// little button that says Logistics, pop it open, it's a spoke
// wheel. I've got target painting, I've got radar jamming. And
// I've got — what else?"). The table lives in game/spokes.ts
// (LOGISTICS_SPOKES); this adapter resolves it against the live
// truth the host (GroundView, seated in the command ship) feeds:
//
//   PAINT  — the star verb. Needs a DESIGNATED mark with a true
//            position: a presence designation is a warning, not a
//            firing solution (radar law — presence carries no
//            x/z), so paint stands with its hint on a presence and
//            on no designation at all. A landed paint is judged
//            server-side (paintTargetFn → target-paint.placePaint:
//            reach from the ship's own recorded position, the
//            seated officer's bends); friendly turrets in range
//            of the paint engage it (target-paint's arbitration),
//            the Supply Law still gating every gun.
//   JAM    — needs a designated enemy HERO (a presence designation
//            carries his id — jamming a warning is exactly the
//            verb's home ground). Server-judged (jamTargetFn →
//            ew.placeJam): the mark degrades THAT hero's presence
//            readings (ew.ts's bend scope, named there).
//   SWEEP  — the presence tracker's own pulse (ew.SWEEP_FIRM on a
//            pencil cooldown): firms the picture the ship already
//            holds; conjures nothing. Client-side verb, no server
//            round-trip — the tracker is the view's own instrument.
//   SUPPLY — the ship's ledgers (burn source + carried feed, the
//            camera build's reads) with the refuel verb
//            (machineRefuelFn) where she can take fuel/charge
//            aboard; the host words NEED/HAVE and the verb's own
//            refusals speak when she cannot.
//   COURSE & JUMP — the course is the designation's own read (the
//            cockpit dash shows it the moment a mark is
//            designated); the jump door is the standing ship-jump
//            surface. The host resolves: a designation stands →
//            the spoke reports the course in words; the jump half
//            routes to the existing door, never a second one.
//   COMMS  — every wheel carries one (the Spoke Law): the host
//            opens the comms surface addressed to the ship's
//            company (rally/alliance voice + world chat doors).
//
// BUTTON LAW rides every spoke: an unusable verb STANDS and names
// what is missing. The wheel works for the commander alone — the
// seated logistics officer's bends stretch paint and jam on the
// server; an empty seat reads the plain numbers and locks nothing
// (logistics-skills' header doctrine).
// ============================================================================

import { resolveSpokes, type SpokeItem } from "./spokes";

/** The wheel's translate: the i18n T shape (key, fallback, params)
 *  — the adapters' narrower SpokeTranslate cannot carry the sweep
 *  cooldown's seconds, and the catalogue entries use {s}. */
export type LogisticsTranslate = (key: string, fallback: string, params?: Record<string, string>) => string;

export interface LogisticsWheelHost {
  t: LogisticsTranslate;
  /** The designated mark's true position, or null when there is no
   *  designation or the designation is a presence (no x/z by law). */
  paintTarget: { id: string; x: number; z: number } | null;
  /** Why paint cannot run, in the player's words — the host picks
   *  between "nothing designated" and "a presence is not a firing
   *  solution"; this adapter only enforces that the hint stands. */
  paintHint: string;
  paint: (target: { id: string; x: number; z: number }) => void;
  /** The designated enemy hero's id, or null (jam's target). */
  jamHeroId: string | null;
  jamHint: string;
  jam: (heroId: string) => void;
  /** Whole seconds until the next sweep may fire; 0 = ready. */
  sweepReadyInS: number;
  sweep: () => void;
  /** Supply: the refuel action when she can take stores aboard,
   *  else a hint naming the state (afield, dry stores, full tanks). */
  supplyAction?: () => void;
  supplyHint?: string;
  /** Course & Jump: the host's resolution — an action when a door
   *  can open from here, else the hint that names where it stands. */
  courseAction?: () => void;
  courseHint?: string;
  /** Comms: opens the comms surface (the Spoke Law's own spoke). */
  comms: () => void;
  /** The resolver's floor: a verb nobody resolved still stands. */
  unwiredHint: string;
}

/** Resolve the LOGISTICS table into the wheel's rings. Every verb
 *  resolves to an action or a standing hint — never neither (the
 *  spoke model's law, pinned by the tests beside this file). */
export function buildLogisticsWheelRings(host: LogisticsWheelHost): SpokeItem[][] {
  const { t } = host;
  return resolveSpokes("logistics", t, (verb) => {
    switch (verb.id) {
      case "logi.paint":
        return host.paintTarget
          ? { action: () => host.paint(host.paintTarget!) }
          : { hint: host.paintHint };
      case "logi.jam":
        return host.jamHeroId
          ? { action: () => host.jam(host.jamHeroId!) }
          : { hint: host.jamHint };
      case "logi.sweep":
        return host.sweepReadyInS > 0
          ? { hint: t("logi.hint.sweepCooling", "The sweep is still recharging — {s} seconds.", { s: String(host.sweepReadyInS) }) }
          : { action: host.sweep };
      case "logi.supply":
        return host.supplyAction
          ? { action: host.supplyAction }
          : { hint: host.supplyHint ?? host.unwiredHint };
      case "logi.course":
        return host.courseAction
          ? { action: host.courseAction }
          : { hint: host.courseHint ?? host.unwiredHint };
      case "comms":
        return { action: host.comms };
      default:
        return {};
    }
  }, host.unwiredHint);
}
