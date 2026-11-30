// ============================================================================
// SOLO FLIGHT — interplanetary access for one man, no rally (owner,
// Nov 13 2026: "After probing a planet, I would like to, you know,
// actually go there. Anybody should have the choice to go to any
// planet at any time without a rally" — and, minutes later, at
// maximum urgency: "put this in the fucking build and get it done —
// I need to have interplanetary access").
//
// Interplanetary flight is a SOLO RIGHT. The rally is a group
// instrument, never a gate on travel. This module is the personal
// crossing, built on the rally crossing's own grain — never a
// second invention of it:
//
//   · THE CROSSING is the ruled cross-planet law (owner, Nov 12
//     2026): RALLY_CROSS_WORLD_TRANSIT_MS — 60 s out of the home
//     atmosphere, the jump, 60 s coming in and landing. The
//     constants are imported from rally-muster, not restated.
//   · THE ARRIVAL is the rally blind jump's shape: the far world's
//     arrival section (the grid's centre section), ground id
//     `xw:<worldId>` — the same namespacing the rally's landings
//     use, so a foreign stand can never be mistaken for home ground.
//     What colonies stand there is earned on the ground after
//     landing — satellite honesty.
//   · THE CARRIAGE is the rally's: machines parked on the departure
//     ground cross with him (carryMachinesWithJump); fits and rack
//     loads are colony records and ride by construction. Troops and
//     cargo do NOT cross — this is a man and his machines, not a
//     convoy.
//   · THE PRICE is the rally's: none. No jump charge, no seated
//     pilot — he flies himself ("I wanna do it by myself"). His
//     ship must stand parked on the ground he departs from; a
//     flight is flown in a hull, not wished.
//
// THE RETURN (owner correction, Nov 13 2026): "No I don't need to
// probe my own planet to come back. I should be able to just come
// back on my own planet. Anytime I want to." The home leg asks for
// NO probe, NO report, NO conditions — from a foreign ground it
// always flies. The one refusal is the NO DEATH-DODGE law's: a man
// standing on a same-world ground (a site, a belt rock, a
// sub-colony) leaves by that ground's own door first — a flight
// home never lifts him out of a ground he hasn't exited.
//
// GO THERE (owner, Nov 14 2026 ~00:06 — "GO THERE — FULL"): every
// operation carries a third door beside its report and its join
// door — the man HIMSELF crosses to the operation, on this same
// ruled crossing, and stands on the target colony's OWN section.
// The destination is resolved HERE, from the operation's own record
// on his books (a raid party, a cross-world rally, or — from a
// filed report's door — a colony his map holds), never trusted
// from the client. A resolved operation destination WAIVES the
// probe gate: the operation is the road in — the party flies
// there, his map holds the target, and a man following his own
// operation needs no second charting. Every other gate stands.
//
// THE LANDING SPLIT, said plainly: a rally MUSTER lands at the
// staging offset, one section east — a party in force never lands
// on top of its target (rally doctrine). The avatar's own arrival
// under this ruling lands at the colony's OWN section, as the
// owner worded it. The arrival-ground scene is one section's
// ground, so the landing point is the scene origin (the plain
// crossing's own point) and the stand's LABEL carries the address,
// the rally targetPoint label's grain; the section itself is
// computed by the rally module's own math and rides the record.
//
// THE HOME WAYPOINT (owner addition, Nov 13 2026): "There's always
// a waypoint back to my colony." The home mark is SYNTHETIC —
// computed at read time by homeWaypointRead below, never stored in
// any waypoint book. It therefore never expires, can never be
// deleted, and can never eat one of the book's WAYPOINT_CAP slots:
// the cap governs stored marks, and this is not one. The FLY HOME
// door rides it (the ground Nav panel abroad; the home planet's
// sheet everywhere).
//
// NAMED DIVERGENCE (said plainly, not silently reconciled):
// ship-jump.ts — the uncrewed piloted-HULL wire to his own colony
// on another DEPLOYMENT — still times its arrivals at
// RAID_TRAVEL_OUT_MS (5:00 one-way) under berthing law. That is a
// cargo act between deployments, a different thing from this
// piloted crossing; the crossing follows the ruled 2:00.
// ============================================================================

import type { GameState } from "./types";
import type { PresenceStand } from "./presence";
import { resolvePresence, recordStand } from "./presence";
import { HOME_GROUND_ID } from "./home-ground";
import { homeGroundOf } from "./home-ground";
import { WORLD_CONFIG } from "./world-config";
import { planetDefById } from "./system-view";
import { colonyGlobePosition, siteTier, worldSiteGlobePosition } from "./globe-layers";
import { getZone } from "./zones";
import {
  RALLY_CROSS_ATMOSPHERE_IN_MS,
  RALLY_CROSS_ATMOSPHERE_OUT_MS,
  RALLY_CROSS_WORLD_TRANSIT_MS,
  carryMachinesWithJump,
  musterPlaceOptions,
} from "./war/rally-muster";
import { DEFAULT_WORLD_SIZE, sectionOfPosition, worldPeriodM, wrappedDeltaM } from "./world-grid";
import { SECTION_M } from "./ground/ground-radar-disc";
import { compassDeg } from "./ground/ground-model";
import { noteFirst } from "./firsts";
import { stagingPostForWorldArrival, stagingPostStateOf } from "./staging-post";
import type { CensusSite } from "./census";
import type { Beachhead } from "./war/beachheads";

/** The arrival ground's Beachhead-shaped record — the bare-ground
 *  shape GroundView hosts (siteBeachheadRecord's precedent): one
 *  open section, no bunkers, no columns. The ground's name IS the
 *  world's name — the scene says where he stands. */
export function arrivalBeachheadRecord(worldId: string, worldName: string): Beachhead {
  return {
    id: soloArrivalGroundId(worldId),
    name: worldName,
    worldId,
    sectors: [],
    bunkers: [],
    columns: [],
    columnSeq: 0,
    createdAt: 0,
    lastAdvanceAt: 0,
    bareGround: true,
  };
}

// ---------------------------------------------------------------------------
// The record — one crossing in flight, nothing more.
// ---------------------------------------------------------------------------

export interface SoloFlightRecord {
  kind: "out" | "home";
  /** The world he left (for "out": his home world; for "home": the
   *  foreign world he stands on). */
  fromWorldId: string;
  fromWorldName: string;
  /** The world he lands on. */
  toWorldId: string;
  toWorldName: string;
  /** His stand the moment he departed — the landing writes the new
   *  one; the carriage is judged from this ground. */
  fromStand: PresenceStand;
  departsAt: number;
  /** departsAt + RALLY_CROSS_WORLD_TRANSIT_MS. Nobody lands early. */
  arrivesAt: number;
  /** STAGING POST LANDING (Nov 14 2026): set when the crossing was
   *  flown TO his staging post on the far world — the landing writes
   *  his stand (and parks his carried machines) at the post's own
   *  ground instead of the bare arrival point. Absent/null = the
   *  plain arrival-section landing. The post's coords are copied at
   *  departure: the flight lands where the post stood when he left,
   *  even if the post is struck mid-crossing.
   *  GO THERE (Nov 14 2026): an operation landing also rides here —
   *  the point is the arrival scene's origin and the LABEL names
   *  the target colony's own section, the address the stand
   *  carries. settleSoloFlight prefers a carried label. */
  landAt?: { x: number; z: number; label?: string } | null;
  /** GO THERE (Nov 14 2026): the operation this crossing answers,
   *  copied at departure from the operation's own record — the
   *  arrival can name whose ground he came to stand on. Absent on
   *  plain and staging-post crossings. */
  opRef?: {
    kind: "raid" | "rally" | "colony";
    id: string;
    colonyName?: string;
  } | null;
  /** GO THERE: the target colony's own section on the far world's
   *  grid (the rally module's math), when the landing names one. */
  landSection?: { col: number; row: number } | null;
}

/** The far landing ground id — the rally cross-world namespacing. */
export function soloArrivalGroundId(worldId: string): string {
  return `xw:${worldId}`;
}

export function isSoloArrivalGround(groundId: string | null | undefined): boolean {
  return typeof groundId === "string" && groundId.startsWith("xw:");
}

/** The world id an arrival ground belongs to (null when not one). */
export function soloArrivalWorldId(groundId: string | null | undefined): string | null {
  return isSoloArrivalGround(groundId) ? (groundId as string).slice(3).split(":")[0] ?? null : null;
}

/** Read the standing record, tolerating a corrupt one (a hand-edited
 *  or legacy record degrades to "not crossing", never a failed load). */
export function soloFlightOf(state: GameState): SoloFlightRecord | null {
  const r = state.soloFlight;
  if (!r || typeof r !== "object") return null;
  if (r.kind !== "out" && r.kind !== "home") return null;
  if (typeof r.toWorldId !== "string" || typeof r.fromWorldId !== "string") return null;
  if (!Number.isFinite(r.departsAt) || !Number.isFinite(r.arrivesAt)) return null;
  if (!r.fromStand || typeof r.fromStand.groundId !== "string") return null;
  return r;
}

/** Which leg of the ruled crossing he is in, and how long is left. */
export function soloFlightLeg(
  rec: SoloFlightRecord,
  now: number,
): { leg: "out" | "in"; msLeft: number } {
  const elapsed = Math.max(0, now - rec.departsAt);
  return {
    leg: elapsed < RALLY_CROSS_ATMOSPHERE_OUT_MS ? "out" : "in",
    msLeft: Math.max(0, rec.arrivesAt - now),
  };
}

export { RALLY_CROSS_ATMOSPHERE_IN_MS, RALLY_CROSS_ATMOSPHERE_OUT_MS, RALLY_CROSS_WORLD_TRANSIT_MS };

// ---------------------------------------------------------------------------
// The colony anchor + the permanent home waypoint.
// ---------------------------------------------------------------------------

/** His colony's name, as the home ground itself carries it. */
export function colonyNameOf(state: GameState): string {
  return homeGroundOf(state)?.name ?? state.playerName ?? "Your colony";
}

/** The colony point on the home ground — musterPlaceOptions' first
 *  entry, the one truth the rally musters by (his current home stand
 *  when he stands there, else the ground's origin). */
export function homeColonyPoint(state: GameState): { groundId: string; x: number; z: number; label: string } {
  const first = musterPlaceOptions(state, colonyNameOf(state))[0];
  return { groundId: HOME_GROUND_ID, x: first?.x ?? 0, z: first?.z ?? 0, label: colonyNameOf(state) };
}

/** THE PERMANENT HOME WAYPOINT's id — reserved; no stored mark may
 *  wear it (stored ids are wp-<n> by construction). */
export const HOME_WAYPOINT_ID = "home";

/**
 * The home waypoint read — synthetic, computed fresh on every read:
 * it is never stored, so it never expires, offers no delete door,
 * and stands outside every book's cap. `here` is true when he
 * already stands on the home ground (the mark is his colony under
 * his feet); `abroad` is true on a foreign (xw:) ground, where the
 * FLY HOME door rides the mark.
 */
export function homeWaypointRead(
  state: GameState,
  currentGroundId: string | null | undefined,
): { id: string; name: string; here: boolean; abroad: boolean } {
  return {
    id: HOME_WAYPOINT_ID,
    name: colonyNameOf(state),
    here: currentGroundId === HOME_GROUND_ID,
    abroad: isSoloArrivalGround(currentGroundId),
  };
}

// ---------------------------------------------------------------------------
// Departure — the verb's whole judgement, in plain words.
// ---------------------------------------------------------------------------

export type SoloFlightDest =
  | {
      kind: "out";
      toWorldId: string;
      landAtPost?: boolean;
      /** GO THERE (Nov 14 2026): fly to one of MY raid parties,
       *  resolved from its own record — never a named destination. */
      goToRaidId?: string;
      /** GO THERE: fly to one of MY cross-world rallies, resolved
       *  from its muster record. */
      goToRallyId?: string;
      /** GO THERE from a filed report's door: fly to a colony my
       *  map holds, resolved from the known book (fog law). */
      goToColony?: { worldId: string; colonyId: string };
    }
  | { kind: "home" };

// ---------------------------------------------------------------------------
// GO THERE — the operation destination, resolved from his own books.
// ---------------------------------------------------------------------------

export interface GoToLanding {
  toWorldId: string;
  /** The stand label the landing writes — the address he arrives
   *  at, in the rally targetPoint label's grain. */
  label: string;
  /** The target colony's own section (absent for a blind/named
   *  rally landing, whose label already names its ground). */
  section: { col: number; row: number } | null;
  opRef: { kind: "raid" | "rally" | "colony"; id: string; colonyName?: string };
}

/** A colony's own section on its world's grid — the rally module's
 *  math (sectionOfPosition over colonyGlobePosition), the same
 *  resolution a muster aims by. */
function colonyOwnSection(worldId: string, colonyId: string): { col: number; row: number } {
  return sectionOfPosition(colonyGlobePosition(`${worldId}:${colonyId}`), DEFAULT_WORLD_SIZE);
}

function colonyLanding(
  worldId: string,
  colonyId: string | undefined,
  colonyName: string | undefined,
  opRef: GoToLanding["opRef"],
  fallbackLabel?: string,
): GoToLanding {
  const worldName = planetDefById(worldId, WORLD_CONFIG.worldId)?.name ?? worldId;
  if (colonyId && colonyName) {
    return {
      toWorldId: worldId,
      label: `${colonyName} — her own section (${worldName})`,
      section: colonyOwnSection(worldId, colonyId),
      opRef,
    };
  }
  return {
    toWorldId: worldId,
    label: fallbackLabel ?? `${worldName} — arrival section`,
    section: null,
    opRef,
  };
}

/**
 * Resolve a GO THERE destination against the operation's own record.
 * Every refusal is one plain line naming the state the operation is
 * actually in — the Button Law's grain: the door stays, the tap
 * explains.
 */
export function resolveGoToLanding(
  state: GameState,
  dest: { goToRaidId?: string; goToRallyId?: string; goToColony?: { worldId: string; colonyId: string } },
): { ok: true; landing: GoToLanding } | { ok: false; error: string } {
  if (dest.goToRaidId) {
    const raid = (state.worldMap?.raids ?? []).find((r) => r && r.id === dest.goToRaidId);
    if (!raid) {
      return { ok: false, error: "That party isn't on your books any more — the operation it names is gone." };
    }
    if (raid.status === "preparing") {
      return {
        ok: false,
        error: "Your party is still forming at home — there's no fight abroad to go to yet. Launch it, and this door follows it out.",
      };
    }
    if (raid.status === "returning") {
      return {
        ok: false,
        error: "Your party is already flying home — its after-action report files when it lands, and the report carries the doors.",
      };
    }
    if (raid.status === "done") {
      return {
        ok: false,
        error: "That operation is over — its after-action report stands in the World desk, with the doors on it.",
      };
    }
    return {
      ok: true,
      landing: colonyLanding(raid.targetServerId, raid.targetColonyId, raid.targetOwnerName || undefined, {
        kind: "raid",
        id: raid.id,
        colonyName: raid.targetOwnerName || undefined,
      }),
    };
  }
  if (dest.goToRallyId) {
    const rally = state.rallies?.[dest.goToRallyId];
    if (!rally || !rally.muster) {
      return { ok: false, error: "That rally isn't on your books any more — the operation it names is gone." };
    }
    const cw = rally.muster.crossWorld;
    if (!cw) {
      return {
        ok: false,
        error: "That rally fights on this world — there's no crossing to fly. The muster board walks you to it.",
      };
    }
    if (rally.state !== "open" && rally.state !== "launched") {
      return {
        ok: false,
        error: "That rally is over — its after-action report stands in the World desk, with the doors on it.",
      };
    }
    if (rally.muster.phase !== "transit" && rally.muster.phase !== "field") {
      return {
        ok: false,
        error: "The rally hasn't jumped yet — it musters at home. When it crosses, this door follows it.",
      };
    }
    const me = state.gameId ?? "";
    if (rally.callerId !== me && !(rally.pledges ?? []).some((p) => p && p.colonyId === me)) {
      return { ok: false, error: "That rally isn't yours to chase — you're not on its roster." };
    }
    return {
      ok: true,
      landing: colonyLanding(
        cw.worldId,
        cw.colonyId,
        cw.colonyName,
        { kind: "rally", id: rally.id, colonyName: cw.colonyName },
        rally.muster.targetPoint.label,
      ),
    };
  }
  if (dest.goToColony) {
    const { worldId, colonyId } = dest.goToColony;
    const known = state.worldMap?.known?.[`${worldId}:${colonyId}`];
    if (!known) {
      return {
        ok: false,
        error: "That colony isn't on your map — a probe or a visit puts it there, and then this door flies you to it.",
      };
    }
    return {
      ok: true,
      landing: colonyLanding(worldId, colonyId, known.ownerName || undefined, {
        kind: "colony",
        id: colonyId,
        colonyName: known.ownerName || undefined,
      }),
    };
  }
  return { ok: false, error: "That door names no operation to fly to." };
}

export function beginSoloFlight(
  state: GameState,
  dest: SoloFlightDest,
  now: number,
): { ok: true; record: SoloFlightRecord } | { ok: false; error: string } {
  if (soloFlightOf(state)) {
    const rec = soloFlightOf(state)!;
    return {
      ok: false,
      error: `You're mid-crossing to ${rec.toWorldName} — she lands when she lands.`,
    };
  }
  const stand = resolvePresence(state, now).stand;
  const depGroundId = stand?.groundId ?? HOME_GROUND_ID;
  const fromStand: PresenceStand = stand ?? {
    groundId: HOME_GROUND_ID,
    groundLabel: colonyNameOf(state),
    x: homeColonyPoint(state).x,
    z: homeColonyPoint(state).z,
    yaw: 0,
  };

  if (dest.kind === "home") {
    // THE RETURN — probe-free, unconditional, from a foreign ground.
    if (!isSoloArrivalGround(depGroundId)) {
      if (depGroundId === HOME_GROUND_ID) {
        return { ok: false, error: "You stand on your home world already — there's no flight home to take." };
      }
      return {
        ok: false,
        error: `You're standing on ${stand?.groundLabel ?? "another ground"} — leave by its door first, and the flight home waits for you at the star map.`,
      };
    }
    const fromWorldId = soloArrivalWorldId(depGroundId) ?? "";
    const fromWorldName =
      planetDefById(fromWorldId, WORLD_CONFIG.worldId)?.name ?? fromWorldId;
    const record: SoloFlightRecord = {
      kind: "home",
      fromWorldId,
      fromWorldName,
      toWorldId: WORLD_CONFIG.worldId,
      toWorldName: WORLD_CONFIG.worldName,
      fromStand,
      departsAt: now,
      arrivesAt: now + RALLY_CROSS_WORLD_TRANSIT_MS,
    };
    state.soloFlight = record;
    return { ok: true, record };
  }

  // GO THERE (Nov 14 2026): an operation destination resolves
  // FIRST, from the operation's own record — it names the world,
  // and it is the road in (the probe gate below is waived for it:
  // the party flies there, his map holds the target). The op door
  // is the stronger address: it wins over a staging-post ask,
  // which the api never sends together with it anyway.
  let goTo: GoToLanding | null = null;
  if (dest.goToRaidId || dest.goToRallyId || dest.goToColony) {
    const resolved = resolveGoToLanding(state, dest);
    if (!resolved.ok) return resolved;
    goTo = resolved.landing;
  }

  // THE OUTWARD LEG — the probe is the road in (the ruling's shape:
  // "after probing a planet, I would like to actually go there").
  const toWorldId = goTo?.toWorldId ?? dest.toWorldId;
  if (!toWorldId || toWorldId === WORLD_CONFIG.worldId) {
    return { ok: false, error: "Name another world to fly to — you're standing on this one." };
  }
  const planet = planetDefById(toWorldId, WORLD_CONFIG.worldId);
  if (!planet) return { ok: false, error: "That isn't a world on the chart." };
  const report = state.worldMap?.reports?.[toWorldId];
  if (!report && !goTo) {
    return {
      ok: false,
      error: `No probe has charted ${planet.name} — launch a scout probe first, and when its report is back, this door flies you there.`,
    };
  }
  if (isSoloArrivalGround(depGroundId) && soloArrivalWorldId(depGroundId) !== toWorldId) {
    return {
      ok: false,
      error: `You're standing on ${stand?.groundLabel ?? "another world"} — fly home first; crossings run from your own sky.`,
    };
  }
  if (depGroundId !== HOME_GROUND_ID && !isSoloArrivalGround(depGroundId)) {
    return {
      ok: false,
      error: `You're standing on ${stand?.groundLabel ?? "another ground"} — leave by its door first; a crossing launches from your colony's ground.`,
    };
  }
  // His ship, standing where he stands. A flight is flown, not wished.
  const ship = state.vehicleMachines?.ship ?? null;
  if (!ship || ship.groundId !== depGroundId || ship.mode !== "parked") {
    return {
      ok: false,
      error: "Your ship doesn't stand on this ground — a crossing is flown in your own hull. Board her where she stands, then fly.",
    };
  }
  // STAGING POST LANDING (Nov 14 2026): the crossing may be flown
  // TO his post on the far world — the arrival anchor's solo face.
  // The post must stand when he departs; its coords ride the record.
  // GO THERE: an operation landing rides the same slot — the scene
  // origin for the point, the colony's own section in the label.
  let landAt: { x: number; z: number; label?: string } | null = null;
  if (goTo) {
    landAt = { x: 0, z: 0, label: goTo.label };
  } else if (dest.landAtPost) {
    const post = stagingPostForWorldArrival(stagingPostStateOf(state), toWorldId);
    if (!post) {
      return {
        ok: false,
        error: `No staging post of yours stands on ${planet.name} — fly the plain crossing and plant one, and this door lands you on it next time.`,
      };
    }
    landAt = { x: post.x, z: post.z };
  }
  const record: SoloFlightRecord = {
    kind: "out",
    fromWorldId: WORLD_CONFIG.worldId,
    fromWorldName: WORLD_CONFIG.worldName,
    toWorldId,
    toWorldName: planet.name,
    fromStand,
    departsAt: now,
    arrivesAt: now + RALLY_CROSS_WORLD_TRANSIT_MS,
    landAt,
    ...(goTo ? { opRef: goTo.opRef, landSection: goTo.section } : {}),
  };
  state.soloFlight = record;
  return { ok: true, record };
}

// ---------------------------------------------------------------------------
// The landing — settled lazily by the engine's advance, the rally's
// own pattern: nothing lands before touchdown, ever.
// ---------------------------------------------------------------------------

export function settleSoloFlight(state: GameState, now: number): boolean {
  const rec = soloFlightOf(state);
  if (!rec) {
    if (state.soloFlight) state.soloFlight = null; // a corrupt record never strands him
    return false;
  }
  if (now < rec.arrivesAt) return false;
  if (rec.kind === "out") {
    const groundId = soloArrivalGroundId(rec.toWorldId);
    // A post landing writes the stand at the post's own ground; the
    // plain crossing lands at the arrival point (0, 0).
    const at = rec.landAt ?? { x: 0, z: 0 };
    const label =
      rec.landAt?.label ??
      (rec.landAt
        ? `${rec.toWorldName} — your staging post`
        : `${rec.toWorldName} — arrival section`);
    recordStand(state, { groundId, groundLabel: label, x: at.x, z: at.z, yaw: 0 }, now);
    carryMachinesWithJump(state, rec.fromStand.groundId, { groundId, x: at.x, z: at.z });
  } else {
    const pt = homeColonyPoint(state);
    recordStand(state, { groundId: HOME_GROUND_ID, groundLabel: pt.label, x: pt.x, z: pt.z, yaw: 0 }, now);
    carryMachinesWithJump(state, rec.fromStand.groundId, { groundId: HOME_GROUND_ID, x: pt.x, z: pt.z });
  }
  state.soloFlight = null;
  noteFirst(state, "jump-flown");
  return true;
}

// ---------------------------------------------------------------------------
// The charted sites — the probe's cargo, read at the arrival section.
// ---------------------------------------------------------------------------

/** The sites a probe charted on a world (empty until one has). */
export function chartedSitesOf(state: GameState, worldId: string): CensusSite[] {
  return state.worldMap?.reports?.[worldId]?.sites ?? [];
}

export interface ChartedSiteRead extends CensusSite {
  /** World-grid metres from the arrival section's centre to the
   *  site's section centre — the wrapped grid delta, the same
   *  measure the waypoint nav reads by. */
  distM: number;
  /** Compass bearing of the site's section from the arrival section. */
  bearingDeg: number;
}

/** A section's centre in the world-grid metre frame (the rally's
 *  sectionCentreM shape, restated locally — it is not exported). */
function sectionCentreM(s: { col: number; row: number }): { x: number; z: number } {
  return { x: (s.col + 0.5) * SECTION_M, z: (s.row + 0.5) * SECTION_M };
}

/** The arrival section — the grid's centre section (the blind
 *  jump's landing, the rally's own resolution). */
export function arrivalSectionCentreM(): { x: number; z: number } {
  const side = DEFAULT_WORLD_SIZE.side;
  return sectionCentreM({ col: Math.floor(side / 2), row: Math.floor(side / 2) });
}

/**
 * The charted sites of a foreign world, read from its arrival
 * section: each site's name, tier, bearing and distance — the
 * waypoint system's own grain (a standing mark you navigate by),
 * computed in the world-grid frame where sections live. Tier 1
 * first (the dust ground), then nearest.
 */
export function chartedSiteReads(state: GameState, worldId: string): ChartedSiteRead[] {
  const sites = chartedSitesOf(state, worldId);
  if (sites.length === 0) return [];
  const from = arrivalSectionCentreM();
  const period = worldPeriodM(DEFAULT_WORLD_SIZE);
  const out: ChartedSiteRead[] = sites.map((s) => {
    const tier = (s.tier === 1 || s.tier === 2 || s.tier === 3 ? s.tier : siteTier(getZone(s.zoneId).risk)) as 1 | 2 | 3;
    const pos = worldSiteGlobePosition(s.zoneId, tier);
    const sec = sectionOfPosition(pos, DEFAULT_WORLD_SIZE);
    const c = sectionCentreM(sec);
    const dx = wrappedDeltaM(from.x, c.x, period);
    const dz = wrappedDeltaM(from.z, c.z, period);
    return {
      ...s,
      tier,
      distM: Math.round(Math.hypot(dx, dz)),
      bearingDeg: Math.round(compassDeg(Math.atan2(dx, dz))),
    };
  });
  return out.sort((a, b) => a.tier - b.tier || a.distM - b.distM);
}
