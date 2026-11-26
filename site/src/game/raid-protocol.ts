// RAID PROTOCOL — cross-server message shapes (owner 2026-10-03).
//
// When a raid launches on the attacker's server, the attacker's server
// POSTs to the defender's server:
//
//   POST {defenderUrl}/api/raid-incoming
//   { secret, raid: IncomingRaidPayload }
//
// When the raid lands and the battle resolves, the attacker's server POSTs:
//
//   POST {defenderUrl}/api/raid-result
//   { secret, result: RaidResultPayload }
//
// The defender's server writes these into the defender's save (mailbox +
// world state) so the defender sees warnings and battle reports on login.

import type { RaidLoot } from "./raids";
import type { TroopType } from "./war/troops";

/** The defender's REAL fight card, computed by the DEFENDER's side from
 *  its own save (defender-judged resolution, Nov 3 2026). The attacker's
 *  server obtains it before the battle may start:
 *    • same-world — the api layer reads the defender's save directly;
 *    • cross-world — POST /api/raid-grounding on the defender's server,
 *      which answers ONLY for a raid it holds a filed warning for.
 *  The tactical battle is then fought against these numbers — the real
 *  garrison, in its real composition, over the real stores at risk.
 *  Server-to-server only; it is never a probe surface (satellite honesty
 *  governs what clients learn, and a raid is an in-person visit — the
 *  battle screen itself shows the defender's forces once fighting). */
/** The sub-colony slice of a grounding card (sub-colony assault,
 *  Nov 4 2026) — present ONLY when the raid's target is a sub
 *  colony. Built by the defender's side from subColonyDefenderStocks:
 *  the place's real garrison stands, its real guns on their real
 *  ground, and the fight's feed stock. HOLDER-SIDE ONLY, like the
 *  card itself: kittyFeed is the kitty's balance at grounding, and
 *  it rides this server-to-server channel exactly the way the main
 *  card's stores do — it is never a probe or census surface (the
 *  public read, subColonyDefenseRead, carries no kitty at any
 *  depth; a depot is the holder's alone). */
export interface SubColonyGroundingSlice {
  /** The defender's worldmap key for the sub-colony record. */
  key: string;
  /** The section record's id (the place's ground + height key). */
  sectionId: string;
  /** The garrison's stands on its own ground, heights included. */
  stands: { x: number; z: number; height: number; name: string }[];
  /** Standing guns at the place: id + kind + build state + the
   *  ground position a free-placed gun holds. */
  turrets: { id: string; kind: string; status: "building" | "live"; x?: number; z?: number }[];
  /** The fight's feed stock: the kitty balance at grounding. Every
   *  defensive shot in the judged fight draws against this, and the
   *  verdict debits the real kitty by exactly what was drawn. */
  kittyFeed: number;
  /** True when the place's garrison had already defected (kitty-
   *  starved past grace) — no garrison meets the raid; the guns
   *  answer alone, if fed. */
  garrisonDefected?: boolean;
}

/** The judged fight's sub-colony record, carried on the result
 *  payload so the defender's server applies the fight to the real
 *  place: the kitty draw per gun (debited exactly, itemized), the
 *  round the feed ran dry (the guns fell silent — NO FEED), and the
 *  fall facts (decisive + the taker's id) the existing seizure
 *  verb consumes. Absent for main-colony verdicts. */
export interface SubColonyFightRecord {
  kittyDrawn: number;
  shotsByGun: { turretId: string; kind: string; shots: number; drawn: number }[];
  kittyDriedAtRound?: number;
  garrisonDefected?: boolean;
  decisive?: boolean;
  attackerLeaderId?: string;
}

export interface DefenderGroundingCard {
  /** The defender's colony id (its gameId on its own world). */
  targetColonyId: string;
  /** The defender's display name, from their own save. */
  ownerName: string;
  /** Real garrison headcount at the target colony (home roster). */
  garrisonCount: number;
  /** Real garrison by troop type (home roster). */
  garrisonByType: Partial<Record<TroopType, number>>;
  /** Composition fractions for the tactical engine (canonical mix order). */
  composition?: Partial<Record<TroopType, number>>;
  /** The real stores at risk — the ONLY loot pool a raid may draw from.
   *  Cargo only (owner LOOT RULE): no equipped modules, no artifacts.
   *  For a sub-colony target this is the place's stock: supplies =
   *  the kitty balance, every other field 0 (a sub colony holds no
   *  other stock — subColonyDefenderStocks is the definition). */
  stores: RaidLoot;
  /** When the defender's side computed this card (ms epoch). */
  groundedAt: number;
  /** Present only when the target is a sub colony: the place's own
   *  defense record (guns, stands, feed stock). */
  subColony?: SubColonyGroundingSlice;
}

/** Sent when a raid launches (in_transit). The defender gets warned. */
export interface IncomingRaidPayload {
  /** Unique raid id (attacker-world-scoped). */
  raidId: string;
  /** Attacker's world id. */
  attackerWorldId: string;
  /** Attacker's world name (for display). */
  attackerWorldName: string;
  /** Names of the raiders. */
  attackerNames: string[];
  /** Defender's colony id (on the defender's world). */
  targetColonyId: string;
  /** Defender's account username (for display). */
  targetOwnerName: string;
  shipCount: number;
  /** Ship classes in the raid (parallel to the attacker's shipIds). Used for
   *  stage-2 partial / stage-3 full ship intel on the satellite alarm. */
  shipClasses?: import("./worldmap").ShipClass[];
  troopCount: number;
  /** When the raid touches down (ms epoch). */
  landsAt: number;
  /** When the raid launched (ms epoch). */
  launchedAt: number;
}

/** Sent when the raid lands and the battle resolves. */
export interface RaidResultPayload {
  raidId: string;
  attackerWorldId: string;
  attackerNames: string[];
  targetColonyId: string;
  won: boolean;
  /** Attacker casualties (approx heads). */
  attackerLosses: number;
  /** Defender casualties — applied to the defender's REAL garrison by
   *  their own server on receipt (defender-judged, Nov 3 2026). */
  defenderLosses: number;
  /** COMPENSATION (owner Nov 26 2026): committed headcounts at fight
   *  start, stamped by the fight's own server so the defender's
   *  mismatch judge reads judged numbers, never a claim. Optional —
   *  stale senders omit them and the defender's door-1 read skips. */
  attackerCommitted?: number;
  defenderCommitted?: number;
  lootTaken: RaidLoot;
  resolvedAt: number;
  /** True when the raid stood down without a fight (the defender's side
   *  refused grounding — no real colony answered). The verdict is zero:
   *  no losses, no loot; the report says the raiders turned back.
   *  Optional — stale receivers ignore it and read a plain repelled. */
  stoodDown?: boolean;
  /** Present only for sub-colony targets: the judged fight's record
   *  against the place (kitty draw per gun, the dry round, the fall
   *  facts). The defender's server applies the fight to the real
   *  place from this record. Optional — stale receivers ignore it. */
  subColonyFight?: SubColonyFightRecord;
}

/** Incoming raid alert stored on the defender's world map. */
export interface IncomingRaidAlert {
  raidId: string;
  attackerWorldId: string;
  attackerWorldName: string;
  attackerNames: string[];
  targetColonyId: string;
  /** Defender's account username (for display on the alarm). */
  targetOwnerName?: string;
  shipCount: number;
  /** Ship classes in the raid (when the attacker reported them). */
  shipClasses?: import("./worldmap").ShipClass[];
  troopCount: number;
  landsAt: number;
  launchedAt: number;
  /** Set when the battle result arrives. */
  resolved?: boolean;
  won?: boolean;
  /** The loot the defender's server ACTUALLY deducted (the transaction
   *  record, Nov 3 2026) — equals what it credited the attacker, field
   *  for field. On first application this replaces the attacker's claim
   *  in this record; re-delivery of the same result returns this record
   *  and deducts nothing twice. */
  lootTaken?: RaidLoot;
  /** When the verdict was applied to this save (ms epoch). */
  verdictAppliedAt?: number;
  /** Garrison troops the verdict actually cost this colony. */
  defenderLossesApplied?: number;
  /** Defender has seen this alert. */
  seen: boolean;
  /** The satellite alarm already fired for this raid (tick sweep + server
   *  receipt both check this — the klaxon sounds exactly once per raid). */
  alarmFired?: boolean;
}

// ---------------------------------------------------------------------------
// RAID ALARM — the satellite klaxon (owner 2026-10-03).
//
// Detection is satellite-only. When an incoming raid heads for a node whose
// satellite sits at stage >= 1, the alarm fires: a full-screen visual klaxon
// + synthesized siren + alliance-wide broadcast. Stage 0 (blind) = nothing.
//
// Detail is stage-gated (owner refinement 2026-10-03):
//   stage 1 (online):    "UNIDENTIFIED SIGNATURE" + node name. Nothing else.
//   stage 2 (tracking):  + identity (attacker names/world) + PARTIAL ship
//                        types (50–70% of classes present, never 100%).
//   stage 3 (full):      + every ship class + troop count.
// ---------------------------------------------------------------------------

/** A fired raid alarm. Lives on GameState (raidAlarm) — persists across
 *  refreshes, cleared on acknowledge or when the raid lands/resolves. */
export interface RaidAlarm {
  raidId: string;
  /** Node the raid is inbound to (the defender colony's node). */
  nodeId: string;
  nodeName: string;
  /** Satellite intel level that fired this alarm. */
  intel: "presence" | "identity" | "full";
  /** Stage 2+: who is coming. Absent at stage 1. */
  attackerWorldName?: string;
  attackerNames?: string[];
  /** Stage 2: PARTIAL ship classes (subset, never all when >1 class).
   *  Stage 3: every class present. Absent at stage 1. */
  revealedShipClasses?: import("./worldmap").ShipClass[];
  /** True when more ship classes exist than revealed (stage 2 partial). */
  shipsPartial?: boolean;
  /** Stage 3 only: total attacking hulls. */
  shipCount?: number;
  /** Stage 3 only: approximate attacking troops. */
  troopCount?: number;
  targetColonyId: string;
  targetOwnerName: string;
  landsAt: number;
  launchedAt: number;
  triggeredAt: number;
}
