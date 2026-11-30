// ============================================================================
// MUSTER RALLIES — Hans's physical rally (owner, designed live
// Nov 11 2026; "we're gonna lay it out and invent it tonight").
//
// THE SHAPE, in his words' substance (MEMORY.md, THE RALLY SYSTEM):
//   · A rally is CALLED (a reinforcement call's third door, or the board),
//     its MUSTER location is chosen from a list — the creator's colony
//     (a colony counts as a waypoint) or one of his NAMEABLE WAYPOINTS —
//     and CONFIRMED before the rally can start. The clock is already
//     running when anyone can join it.
//   · Joining is PHYSICAL: travel in real time to the muster, troops WITH
//     you. At zero the rally JUMPS everyone who made it — together, one
//     landing time — to the target. Physics to the rally, jump from it:
//     the one sanctioned exception to the no-teleport law.
//   · After the jump there is NO timer. The rally stands until its
//     commander abolishes it. Members leave at any time and rejoin with
//     new troops. The creator can kick and can disband at any time; the
//     ALLIANCE LEADER can force-close his alliance's rallies (they pile
//     up comms channels and clutter — closing the rally closes its room).
//   · Members are TIED TO THE RALLY'S COMMS CHANNEL while in it. That
//     falls out of the shared record for free: voiceRoomsFor lists
//     `voice:rally:<id>` for the caller + pledgers of open/launched
//     rallies — join and the room is yours; leave, get kicked, or watch
//     it disband and the room leaves your list with the same sync.
//   · THE BONUS pays ON MAKING THE JUMP (ruled: "making the jump
//     definitely") — not for signing the roster.
//
// THE RECORD: this layer rides the standing rally record (rallies.ts) —
// canonical on the caller's account, mirrors converging by versioned
// sync-rally fx. Hans's phases map onto the legacy states so every older
// reader (voice rooms, the alliance board) keeps one truth:
//   mustering = state "open"     field = state "launched" (phase field)
//   ended     = state "cancelled" + muster.endReason
// The legacy battle launch NEVER fires for a muster rally (advanceRallies
// skips records carrying `muster`); the muster tick below owns them.
//
// PENCILS (owner grades; every one a named constant):
//   · MUSTER_MIN_LEAD_MS = 2 min (the fast scrimmage floor).
//   · MUSTER_MAX_LEAD_MS = 48 h (planned rallies).
//   · MUSTER_STANDARD_CAPACITY = 5 (default AND max, standard rallies).
//   · MUSTER_BEACHHEAD_CAPACITY = 50.
//   · MUSTER_SECTION_MEMBER_CAP = 10 (both slots of a section combined).
//   · RALLY_CONTRIBUTION_BONUS = 25 service points per made jump.
//   · Arrival radius = waypoints' WAYPOINT_ARRIVAL_M (25 m) — one law.
// ============================================================================

import type { GameState } from "../types";
import type { BattleHeroSnapshot } from "./war-types";
import {
  type MusterDeployment,
  type Rally,
  type RallyPoint,
  type RallyPledge,
  type RallyCrossWorldTarget,
  rallyOf,
  ensureRallies,
  touchRally,
  syncRallyTo,
  rallyAudience,
  lockPledgeLocal,
  validatePledge,
} from "./rallies";
import { commitRosterWeight, rosterForCommit } from "./roster-commit";
import { availableWeight, releaseWeight } from "./troops";
import {
  allianceOf,
  doctrineGuide,
  doctrinesOf,
  fxDone,
  logAllianceActivity,
  markFxDone,
  memberCan,
  memberRole,
  queueAllianceFx,
  unlockRallyHeroes,
  type Alliance,
  type AllianceResult,
} from "./alliances";
import { formationTroopCount, type Formation } from "../formations";
import { EXTRACTOR_PACK_KIND, turretPackStateOf } from "../turret-packs";
import { assignedEscortId, escortCandidates } from "../escort";
import { FIELD_WAYPOINT_SPAN, WORLD_WAYPOINT_SPAN, waypointBookFor, WAYPOINT_ARRIVAL_M } from "../waypoints";
import { HOME_GROUND_ID } from "../home-ground";
import { SECTION_M } from "../ground/ground-radar-disc";
import { ensurePresence, recordStand, resolvePresence } from "../presence";
import { serverRegistry } from "../server-registry";
import { WORLD_CONFIG } from "../world-config";
import { colonyGlobePosition } from "../globe-layers";
import { colonyMarkerName } from "../worldmap";
import { DEFAULT_WORLD_SIZE, sectionOfPosition, wrapSection } from "../world-grid";
import { stanceToward } from "../diplomacy";

/** The fast-scrimmage floor: a rally clock never runs shorter. PENCIL. */
export const MUSTER_MIN_LEAD_MS = 2 * 60_000;
/** Transit tolerance under the floor: a launchAt stamped by the client
 *  ages on its way to the server, so a pick of exactly the floor would
 *  always arrive short and be refused (proven by the rally drive,
 *  Nov 12 2026 — 300 ms of latency killed the 2-minute preset). A
 *  shortfall inside this tolerance is CLAMPED up to the floor from the
 *  server's receipt — the law (never launch sooner than the floor
 *  after the server takes the call) holds exactly; a bigger shortfall
 *  is a genuinely too-soon call and is refused. */
export const MUSTER_LEAD_TOLERANCE_MS = 15_000;
/** Planned rallies reach at most this far ahead. PENCIL (Hans: 48 h). */
export const MUSTER_MAX_LEAD_MS = 48 * 3600_000;
/** Standard rally size: default when unspecified AND the max. PENCIL. */
export const MUSTER_STANDARD_CAPACITY = 5;
/** A standard rally never seats fewer (creator + at least one more). */
export const MUSTER_MIN_CAPACITY = 2;
/** Beachhead rally size cap. PENCIL (Hans: up to 50). */
export const MUSTER_BEACHHEAD_CAPACITY = 50;
/** Both rally slots of one ordinary section carry at most this many
 *  members combined. PENCIL (Hans: the 10, resolved). */
export const MUSTER_SECTION_MEMBER_CAP = 10;
/** Contribution points paid into a member's alliance service record for
 *  MAKING THE JUMP with a rally (rides MemberServiceRecord.rallyBonus;
 *  memberContribution reads it). PENCIL — Hans gave no number. */
export const RALLY_CONTRIBUTION_BONUS = 25;
/** CROSS-PLANET CROSSING (owner, RULED Nov 12 2026): a cross-planet
 *  rally crossing takes TWO MINUTES total — one minute getting out of
 *  the home atmosphere, the jump itself, one minute coming in and
 *  landing on the far side. The 60/60 split is the owner's LAW, not a
 *  pencil. Same-planet rallies keep the instant-at-zero jump; this
 *  crossing is for cross-planet targets only. */
export const RALLY_CROSS_ATMOSPHERE_OUT_MS = 60_000;
export const RALLY_CROSS_ATMOSPHERE_IN_MS = 60_000;
export const RALLY_CROSS_WORLD_TRANSIT_MS =
  RALLY_CROSS_ATMOSPHERE_OUT_MS + RALLY_CROSS_ATMOSPHERE_IN_MS;
/** STAGING OFFSET (PENCIL): a rally aimed at an intel colony lands
 *  this many sections over from the colony's own section — near it,
 *  never inside or on top of it. Taking the ground must feel earned. */
export const RALLY_STAGING_OFFSET_SECTIONS = 1;
/** The clock presets the creation form offers (minutes). */
export const MUSTER_PRESET_MINUTES = [2, 5, 10, 15, 30, 60] as const;

export type MusterResult<T = undefined> = AllianceResult<T>;

// ---- points, sections, runners -------------------------------------------

/** One selectable place in the creation list: the colony itself (a
 *  colony counts as a waypoint) or one of the creator's named marks. */
export interface MusterPlaceOption extends RallyPoint {
  /** "colony" for the home stand, else the waypoint's own id. */
  optionId: string;
}

/** The creator's selectable places: his colony first (his CURRENT stand
 *  on the home ground if he stands there, else the ground's origin —
 *  the command center stands rear-center on every scene), then every
 *  named waypoint in every ground book he keeps. One list, one truth:
 *  the same list feeds muster AND target selection. */
export function musterPlaceOptions(state: GameState, colonyName: string): MusterPlaceOption[] {
  const out: MusterPlaceOption[] = [];
  const view = resolvePresence(state, Date.now());
  const homeStand = view.stand && view.stand.groundId === HOME_GROUND_ID ? view.stand : null;
  out.push({
    optionId: "colony",
    groundId: HOME_GROUND_ID,
    groundLabel: colonyName,
    x: homeStand ? homeStand.x : 0,
    z: homeStand ? homeStand.z : 0,
    label: colonyName,
  });
  const books = state.waypoints ?? {};
  for (const groundId of Object.keys(books)) {
    const book = waypointBookFor(state.waypoints, groundId, groundId === HOME_GROUND_ID ? WORLD_WAYPOINT_SPAN : FIELD_WAYPOINT_SPAN);
    for (const wp of book.list) {
      out.push({
        optionId: `wp:${groundId}:${wp.id}`,
        groundId,
        groundLabel: groundId === HOME_GROUND_ID ? colonyName : groundId,
        x: wp.x,
        z: wp.z,
        label: wp.name,
      });
    }
  }
  return out;
}

// ---- cross-planet targets (owner, Nov 12 2026) ----------------------------
//
// A standard rally can aim at ANOTHER WORLD. The creator names the
// target — an optionId, never coordinates (the voice law's shape) —
// and the server derives the landing point from its own truth:
//   · xw-colony:<worldId>:<colonyId> — an INTEL COLONY: a colony on
//     the target world in the creator's known-colonies book (scouted
//     by probe or visit), raidable (active / rival sub-colony), and
//     NOT aligned with the creator (diplomacy law: a pact is not a
//     target). The party lands at the staging offset — a section
//     over from the colony's own section, never inside it.
//   · xw-section:<worldId>:<col>:<row> — a NAMED SECTION of the
//     target world's grid (a beachhead address the creator knows).
//   · xw-blind:<worldId> — a BLIND planet jump: the world alone.
//     The party lands at the world's arrival section (the grid's
//     centre section). Which colonies stand on that world is earned
//     on the ground after landing — satellite honesty.

/** Display name for a world id: its race's world ("Grays world").
 *  The two Watchers entries share a race; the beta (TEST) world is
 *  named as such so a picker never confuses it with the live one. */
export function crossWorldName(worldId: string): string {
  const e = serverRegistry().find((x) => x.worldId === worldId);
  if (!e) return worldId;
  const race = e.raceLock.charAt(0).toUpperCase() + e.raceLock.slice(1);
  return worldId === "watchers-beta" ? `${race} world (beta)` : `${race} world`;
}

/** The worlds a rally can cross to: every registered world but this one. */
export function crossWorldWorlds(): { worldId: string; worldName: string }[] {
  return serverRegistry()
    .filter((e) => e.worldId !== WORLD_CONFIG.worldId)
    .map((e) => ({ worldId: e.worldId, worldName: crossWorldName(e.worldId) }));
}

/** One selectable cross-planet target in the creation list. */
export interface CrossWorldOption {
  optionId: string;
  worldId: string;
  worldName: string;
  kind: "intel-colony" | "blind";
  colonyId?: string;
  colonyName?: string;
  /** Picker line: who, on which world. */
  label: string;
}

/** The intel colonies the creator may aim at, across every other
 *  world: known (scouted/marked), raidable, not aligned. This is the
 *  honest reach of the data — a colony nobody has ever scouted is
 *  not on this list, and no address is ever invented for one. */
export function crossWorldColonyOptions(state: GameState): CrossWorldOption[] {
  const out: CrossWorldOption[] = [];
  const known = state.worldMap?.known ?? {};
  for (const c of Object.values(known)) {
    if (c.serverId === WORLD_CONFIG.worldId) continue;
    if (c.status !== "active" && c.status !== "sub_colony") continue;
    if (stanceToward(state, c.serverId, c.id) === "aligned") continue;
    out.push({
      optionId: `xw-colony:${c.serverId}:${c.id}`,
      worldId: c.serverId,
      worldName: crossWorldName(c.serverId),
      kind: "intel-colony",
      colonyId: c.id,
      colonyName: colonyMarkerName(c.ownerName),
      label: `${colonyMarkerName(c.ownerName)} — ${crossWorldName(c.serverId)}`,
    });
  }
  return out.sort((a, b) => a.worldName.localeCompare(b.worldName) || (a.colonyName ?? "").localeCompare(b.colonyName ?? ""));
}

/** A section's centre in the world-grid metre frame (x east, z south,
 *  origin at the grid's north-west corner; the world wraps at
 *  side × SECTION_M). Landing stands speak this frame on the far side. */
function sectionCentreM(s: { col: number; row: number }): { x: number; z: number } {
  return { x: (s.col + 0.5) * SECTION_M, z: (s.row + 0.5) * SECTION_M };
}

/** The far landing ground id for a cross-planet target — namespaced
 *  to the target world so a stand there can never be mistaken for a
 *  home-world ground. */
function crossWorldGroundId(t: RallyCrossWorldTarget): string {
  if (t.kind === "intel-colony") return `xw:${t.worldId}:${t.colonyId}`;
  if (t.kind === "named-section" && t.section) return `xw:${t.worldId}:s${t.section.col}-${t.section.row}`;
  return `xw:${t.worldId}`;
}

/**
 * Resolve a cross-planet target optionId against the creator's own
 * truth (creation calls this; the descriptor AND the landing point
 * are derived here, never taken from the client). Returns a refusal
 * line when the named target is not one the creator may honestly aim
 * at (unknown world, un-scouted colony, an aligned pact, a section
 * off the grid).
 */
export function resolveCrossWorldTarget(
  state: GameState,
  optionId: string,
): { crossWorld: RallyCrossWorldTarget; targetPoint: RallyPoint } | { error: string } {
  const parts = optionId.split(":");
  const kind = parts[0];
  const worldId = parts[1] ?? "";
  const world = crossWorldWorlds().find((w) => w.worldId === worldId);
  if (!world) return { error: "That world isn't one a rally can cross to." };
  const size = DEFAULT_WORLD_SIZE;

  if (kind === "xw-blind") {
    const section = { col: Math.floor(size.side / 2), row: Math.floor(size.side / 2) };
    const crossWorld: RallyCrossWorldTarget = { worldId, worldName: world.worldName, kind: "blind" };
    const c = sectionCentreM(section);
    return {
      crossWorld,
      targetPoint: {
        groundId: crossWorldGroundId(crossWorld),
        groundLabel: world.worldName,
        x: c.x, z: c.z,
        label: `${world.worldName} — arrival section`,
      },
    };
  }

  if (kind === "xw-section") {
    const col = Number(parts[2]);
    const row = Number(parts[3]);
    if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= size.side || row >= size.side) {
      return { error: "That section isn't on that world's grid." };
    }
    const crossWorld: RallyCrossWorldTarget = {
      worldId, worldName: world.worldName, kind: "named-section", section: { col, row },
    };
    const c = sectionCentreM({ col, row });
    return {
      crossWorld,
      targetPoint: {
        groundId: crossWorldGroundId(crossWorld),
        groundLabel: world.worldName,
        x: c.x, z: c.z,
        label: `${world.worldName} — section ${col}, ${row}`,
      },
    };
  }

  if (kind === "xw-colony") {
    const colonyId = parts.slice(2).join(":");
    const opt = crossWorldColonyOptions(state).find((o) => o.colonyId === colonyId && o.worldId === worldId);
    if (!opt) {
      return { error: "That colony isn't intel your alliance holds — scout it first, and a pact is never a target." };
    }
    const home = sectionOfPosition(colonyGlobePosition(`${worldId}:${colonyId}`), size);
    const staging = wrapSection(
      { col: home.col + RALLY_STAGING_OFFSET_SECTIONS, row: home.row },
      size,
    );
    const crossWorld: RallyCrossWorldTarget = {
      worldId, worldName: world.worldName, kind: "intel-colony",
      colonyId, colonyName: opt.colonyName,
    };
    const c = sectionCentreM(staging);
    return {
      crossWorld,
      targetPoint: {
        groundId: crossWorldGroundId(crossWorld),
        groundLabel: world.worldName,
        x: c.x, z: c.z,
        label: `${opt.colonyName} — staging ground (${world.worldName})`,
      },
    };
  }

  return { error: "That isn't a cross-planet target." };
}

/** An ordinary section's key: the ground + the surveyor's square the
 *  point stands in (SECTION_M — the one section measure). */
export function musterSectionKey(p: Pick<RallyPoint, "groundId" | "x" | "z">): string {  const sx = Math.floor(p.x / SECTION_M);
  const sz = Math.floor(p.z / SECTION_M);
  return `${p.groundId}:${sx}:${sz}`;
}

function rallyStore(state: GameState): Record<string, Rally> {
  ensureRallies(state);
  return (state as unknown as { rallies: Record<string, Rally> }).rallies;
}

/** Every muster rally this save knows (canonical + mirrors). */
export function musterRallies(state: GameState): Rally[] {
  // SCAR GUARD (Nov 23 2026): a non-record entry is not a rally.
  return Object.values(rallyStore(state)).filter((r) => !!r && typeof r === "object" && !!r.muster);
}

export function isMusterRally(r: Rally | null | undefined): r is Rally {
  return !!r && !!r.muster;
}

/** The runner of a new rally: the hero written into the seat — barracks
 *  for standard rallies, the beachhead's own person for beachhead
 *  rallies (both are real escort assignment fields). Null = the seat
 *  sits empty; comms then speaks for the rally in the caller's name and
 *  the record says so honestly (runnerHeroId null). */
export function musterRunner(
  state: GameState,
  kind: "standard" | "beachhead",
): { heroId: string | null; heroName: string | null; seat: "barracks" | "beachhead" } {
  const seat = kind === "beachhead" ? "beachhead" : "barracks";
  const heroId = assignedEscortId(state, seat);
  if (!heroId) return { heroId: null, heroName: null, seat };
  const c = escortCandidates(state).find((x) => x.id === heroId);
  return { heroId, heroName: c?.name ?? null, seat };
}

/** Live member count: pledges standing on the record. */
export function musterMemberCount(r: Rally): number {
  return r.pledges.length;
}

/** Section arbitration over the rallies THIS save can see (canonical +
 *  alliance mirrors — the honest v1 scope; a world-wide registry is the
 *  named seam in the checkpoint). Returns a refusal line or null.
 *  Beachhead rallies are exempt by the owner's law (chaos intended). */
export function musterSectionRefusal(
  state: GameState,
  candidate: { kind: "standard" | "beachhead"; side: "invader" | "defender"; targetPoint: RallyPoint; extraMembers: number },
  excludeRallyId?: string,
): string | null {
  if (candidate.kind === "beachhead") return null;
  const key = musterSectionKey(candidate.targetPoint);
  let members = candidate.extraMembers;
  for (const r of musterRallies(state)) {
    if (r.id === excludeRallyId) continue;
    if (r.state !== "open" && r.state !== "launched") continue;
    if (!r.muster || r.muster.kind === "beachhead") continue;
    if (musterSectionKey(r.muster.targetPoint) !== key) continue;
    if (r.muster.side === candidate.side) {
      return candidate.side === "invader"
        ? "An invading rally already stands on that section — one hammer per side."
        : "A defending rally already stands on that section — one hammer per side.";
    }
    members += musterMemberCount(r);
  }
  if (members > MUSTER_SECTION_MEMBER_CAP) {
    return `That section's rallies are full — ${MUSTER_SECTION_MEMBER_CAP} rally members to a section, and the feet are always free.`;
  }
  return null;
}

// ---- creation --------------------------------------------------------------

export interface CreateMusterInput {
  name?: string;
  kind: "standard" | "beachhead";
  side: "invader" | "defender";
  /** Members INCLUDING the creator; standard defaults to MAX (5). */
  capacity?: number;
  muster: RallyPoint;
  targetPoint: RallyPoint;
  /** Cross-planet target (owner, Nov 12 2026): present when the
   *  target stands on another world. `targetPoint` is then the
   *  DERIVED far-side landing point (resolveCrossWorldTarget) — the
   *  descriptor is stored on the record so every reader knows the
   *  rally crosses planets and what it aimed at. Standard rallies
   *  only: the five-man rally raid is the ruled shape. */
  crossWorld?: RallyCrossWorldTarget;
  launchAt: number;
  /** The creator's own troops — a rally member brings troops, the
   *  creator first of all. Locked from his garrison at creation. */
  troops: number;
  heroes?: BattleHeroSnapshot[];
}

let musterSeq = 0;
function newMusterRallyId(now: number): string {
  musterSeq += 1;
  return `muster-${now.toString(36)}-${musterSeq.toString(36)}`;
}

/**
 * Create a muster rally (canonical, on the creator's account). The
 * creator's own pledge is locked from his garrison first (troops are
 * the price of the seat); if he's already standing at the muster his
 * arrival stamps on the spot. Fans a sync to the whole alliance.
 */
export function createMusterRally(
  state: GameState,
  caller: { id: string; name: string },
  allianceId: string,
  input: CreateMusterInput,
  now: number,
): MusterResult<Rally> {
  const a = allianceOf(state, caller.id);
  if (!a || a.id !== allianceId) return { ok: false, error: "Rallies are called for your own alliance." };
  const lead = input.launchAt - now;
  if (lead < MUSTER_MIN_LEAD_MS - MUSTER_LEAD_TOLERANCE_MS) {
    return { ok: false, error: "A rally needs at least 2 minutes to muster — that's the fast scrimmage floor." };
  }
  // Inside the tolerance: the clock starts at the floor from receipt.
  const launchAt = Math.max(input.launchAt, now + MUSTER_MIN_LEAD_MS);
  if (lead > MUSTER_MAX_LEAD_MS) {
    return { ok: false, error: "Rallies plan at most 48 hours ahead." };
  }
  if (!input.muster?.groundId || !input.targetPoint?.groundId) {
    return { ok: false, error: "Confirm the muster location first — no location, no rally." };
  }
  if (input.crossWorld && input.kind !== "standard") {
    return { ok: false, error: "Cross-planet rallies are standard rallies — five seats, one planet to another." };
  }
  if (input.crossWorld && input.crossWorld.worldId === WORLD_CONFIG.worldId) {
    return { ok: false, error: "That target is on THIS world — pick it from your places instead." };
  }
  const maxCap = input.kind === "beachhead" ? MUSTER_BEACHHEAD_CAPACITY : MUSTER_STANDARD_CAPACITY;
  const capacity = Math.trunc(input.capacity ?? maxCap) || maxCap;
  if (capacity < MUSTER_MIN_CAPACITY) {
    return { ok: false, error: "A rally seats at least 2 — a rally of one is not a rally." };
  }
  if (capacity > maxCap) {
    return { ok: false, error: input.kind === "beachhead" ? "A beachhead rally seats at most 50." : "A rally seats at most 5." };
  }
  const refusal = musterSectionRefusal(state, {
    kind: input.kind, side: input.side, targetPoint: input.targetPoint, extraMembers: 1,
  });
  if (refusal) return { ok: false, error: refusal };
  const troops = Math.max(0, Math.trunc(input.troops) || 0);
  if (troops <= 0) return { ok: false, error: "Bring troops — you can't rally as just a hero." };
  const roster = rosterForCommit(state, { kind: "home" });
  if (!roster) return { ok: false, error: "No garrison to muster from." };
  if (troops > availableWeight(roster)) return { ok: false, error: "Your garrison can't spare that many." };

  const runner = musterRunner(state, input.kind);
  const name = (input.name ?? "").trim().slice(0, 60) || `${caller.name}'s rally`;
  const r: Rally = {
    id: newMusterRallyId(now),
    allianceId: a.id,
    allianceName: a.name,
    name,
    target: { kind: "defense-point", label: input.targetPoint.label, zoneId: input.targetPoint.groundId },
    callerId: caller.id,
    callerName: caller.name,
    launchAt: Math.trunc(launchAt),
    state: "open",
    pledges: [],
    createdAt: now,
    version: 1,
    muster: {
      kind: input.kind,
      side: input.side,
      capacity,
      muster: { ...input.muster },
      targetPoint: { ...input.targetPoint },
      ...(input.crossWorld ? { crossWorld: { ...input.crossWorld } } : {}),
      phase: "mustering",
      runnerHeroId: runner.heroId,
      runnerHeroName: runner.heroName,
      runnerSeat: runner.seat,
    },
  };
  rallyStore(state)[r.id] = r;
  // The creator's own pledge: his troops lock like everyone else's.
  const locked = lockPledgeLocal(state, r, caller, troops, input.heroes ?? [], now);
  if (!locked.ok) {
    delete rallyStore(state)[r.id];
    return locked;
  }
  const pledge = locked.value;
  if (arrivalJudgement(state, r) === "arrived") pledge.arrivedAt = now;
  r.pledges.push(pledge);
  touchRally(r);
  logAllianceActivity(a, "rally-called", `📯 ${caller.name} called the rally "${name}" — muster at ${r.muster!.muster.label}, jump at ${new Date(r.launchAt).toLocaleTimeString()}.`, {
    byColonyId: caller.id,
    byColonyName: caller.name,
    at: now,
  });
  syncRallyTo(state, r, a.members.map((m) => m.colonyId));
  return { ok: true, value: r };
}

// ---- everything jumps together (owner, Nov 12 2026) ------------------------

/** Where a carried machine touches down beside the landing point —
 *  the party lands together, not stacked in one spot. */
export const CARRIAGE_BUGGY_OFFSET_M = 6;
export const CARRIAGE_SHIP_OFFSET_M = 14;

export interface MusterCarriage {
  buggy: boolean;
  ship: boolean;
}

/**
 * EVERYTHING JUMPS TOGETHER (owner, Nov 12 2026): what a member has
 * WITH him at the muster crosses with him — his parked buggy and his
 * parked cargo ship standing on the muster ground relocate to the
 * landing ground, beside his stand, in the same landing. Their fits
 * and rack loads (vehicle-loadouts.ts) are colony records, not
 * ground records: they ride with the member by construction, so a
 * loaded ship lands loaded — no cargo-capacity system is built or
 * implied here (which hull carries how much is a later build).
 *
 * What does NOT cross, honestly: a machine parked on any OTHER
 * ground (it was not at the muster), a DOWN ship and a DESTROYED
 * buggy (wrecks do not fly — recovery is their road home), and
 * anything still being built. Judged on the member's OWN save at
 * the moment his jump lands — the canonical save never holds his
 * machine records, so the member's side is the only honest judge.
 */
export function carryMachinesWithJump(
  state: GameState,
  fromGroundId: string,
  to: { groundId: string; x: number; z: number },
): MusterCarriage {
  const out: MusterCarriage = { buggy: false, ship: false };
  const vm = state.vehicleMachines;
  if (!vm) return out;
  if (vm.buggy && vm.buggy.groundId === fromGroundId && !vm.buggy.destroyed) {
    vm.buggy = { ...vm.buggy, groundId: to.groundId, x: to.x - CARRIAGE_BUGGY_OFFSET_M, z: to.z };
    out.buggy = true;
  }
  if (vm.ship && vm.ship.groundId === fromGroundId && vm.ship.mode === "parked") {
    vm.ship = { ...vm.ship, groundId: to.groundId, x: to.x + CARRIAGE_SHIP_OFFSET_M, z: to.z };
    out.ship = true;
  }
  return out;
}

// ---- the join manifest + the doctrine ladder (owner, Nov 12 2026) ----------

/** Clamp a client-supplied deployment pick into a storable one:
 *  known source, bounded name, bounded groups. Null = no pick. */
export function sanitizeMusterDeployment(raw: unknown): MusterDeployment | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { source?: unknown; name?: unknown; groups?: unknown };
  if (r.source !== "personal" && r.source !== "doctrine") return null;
  const name = typeof r.name === "string" ? r.name.trim().slice(0, 60) : "";
  if (!name) return null;
  const groups: MusterDeployment["groups"] = [];
  if (Array.isArray(r.groups)) {
    for (const g of r.groups.slice(0, 24)) {
      const gg = g as { type?: unknown; count?: unknown; role?: unknown; tier?: unknown };
      if (!gg || typeof gg !== "object" || typeof gg.type !== "string") continue;
      const count = Math.max(0, Math.min(100_000, Math.trunc(Number(gg.count) || 0)));
      if (count <= 0) continue;
      groups.push({
        type: gg.type.slice(0, 24),
        count,
        ...(typeof gg.role === "string" && gg.role ? { role: gg.role.slice(0, 24) } : {}),
        ...(Number.isFinite(Number(gg.tier)) ? { tier: Math.max(0, Math.min(99, Math.trunc(Number(gg.tier)))) } : {}),
      });
    }
  }
  return { source: r.source, name, groups };
}

/** One pickable preset at the join door (doctrine ladder rungs 1–2):
 *  a personal saved formation, or an alliance doctrine the member
 *  holds the "doctrines" permission to view. */
export interface MusterPresetOption {
  /** `<source>:<id>` — the select's value. */
  optionId: string;
  source: "personal" | "doctrine";
  id: string;
  name: string;
  /** Troops the preset calls for. */
  total: number;
  groups: { type: string; count: number; role?: string; tier?: number }[];
  /** Personal formations carry a hero leader; doctrines do not. */
  heroId?: string;
  heroName?: string;
  deployment: MusterDeployment;
}

function personalPreset(f: Formation): MusterPresetOption {
  const planGroups = (f.plan?.groups ?? []).filter((g) => g.count > 0);
  let groups: MusterPresetOption["groups"];
  let total: number;
  if (planGroups.length > 0) {
    groups = planGroups.map((g) => ({ type: g.type, count: g.count, role: g.role }));
    total = groups.reduce((n, g) => n + g.count, 0);
  } else {
    const byType = new Map<string, number>();
    for (const s of f.ships) {
      for (const [type, count] of Object.entries(s.troops)) {
        if (count) byType.set(type, (byType.get(type) ?? 0) + count);
      }
    }
    groups = [...byType.entries()].map(([type, count]) => ({ type, count }));
    total = formationTroopCount(f);
  }
  return {
    optionId: `personal:${f.id}`,
    source: "personal",
    id: f.id,
    name: f.name,
    total,
    groups,
    heroId: f.heroId,
    heroName: f.heroName,
    deployment: { source: "personal", name: f.name, groups },
  };
}

/**
 * The ladder as it stands at the join door (owner, Nov 12 2026):
 * rung 1 — the member's own saved formations (game/formations.ts);
 * rung 2 — the alliance's doctrine shelf (alliances.ts doctrines),
 * shown ONLY where the library exists AND the member holds the
 * "doctrines" permission (default OFF for new joins, leader/officer
 * grant it; leaders and officers hold it by role). A rung that
 * isn't there is simply not offered — never faked.
 */
export function musterPresetOptions(state: GameState, alliance: Alliance | null, me: string): MusterPresetOption[] {
  const out: MusterPresetOption[] = [];
  for (const f of state.formations?.formations ?? []) {
    if (f.status !== "standby") continue;
    out.push(personalPreset(f));
  }
  if (alliance && memberCan(alliance, me, "doctrines")) {
    for (const d of doctrinesOf(alliance)) {
      const guide = doctrineGuide(d);
      const groups = guide.lines.map((l) => ({ type: l.type, count: l.count, tier: l.tier }));
      out.push({
        optionId: `doctrine:${d.id}`,
        source: "doctrine",
        id: d.id,
        name: d.name,
        total: guide.total,
        groups,
        deployment: { source: "doctrine", name: d.name, groups },
      });
    }
  }
  return out;
}

/** One ledger line of the manifest. Text composes in-module English,
 *  the rallyNoticeText precedent; the panel heads the two blocks
 *  with translated labels. */
export interface MusterManifestLine {
  label: string;
  detail?: string;
}

export interface MusterManifest {
  loaded: MusterManifestLine[];
  notLoaded: MusterManifestLine[];
}

/**
 * THE MUSTER IS THE MANIFEST (owner, Nov 12 2026): before a joiner
 * commits, the full ledger of what crosses with him and what does
 * NOT — troops (by plan group when a deployment is picked, else one
 * body), heroes, his buggy and cargo ship as they stand at the
 * muster (parked machines on the muster ground cross; anything else
 * plainly does not), turret packs and extractor packs from his
 * stores, and what stays home. Read from the JOINER's own save: his
 * side is the only place this truth lives.
 */
export function musterManifestFor(
  state: GameState,
  rally: Rally,
  input: { troops: number; heroes: BattleHeroSnapshot[]; deployment?: MusterDeployment | null },
): MusterManifest {
  const loaded: MusterManifestLine[] = [];
  const notLoaded: MusterManifestLine[] = [];
  const m = rally.muster!;
  const troops = Math.max(0, Math.trunc(input.troops) || 0);
  if (input.deployment && input.deployment.groups.length > 0) {
    const planTotal = input.deployment.groups.reduce((n, g) => n + g.count, 0);
    loaded.push({
      label: `Battle plan — ${input.deployment.name}`,
      detail: (input.deployment.source === "doctrine" ? "alliance doctrine" : "personal formation")
        + (troops !== planTotal ? ` · the plan calls for ×${planTotal.toLocaleString()}, you bring ×${troops.toLocaleString()}` : ""),
    });
    for (const g of input.deployment.groups) {
      loaded.push({ label: `Troops — ${g.type}${g.tier ? ` T${g.tier}` : ""}`, detail: `×${g.count.toLocaleString()}${g.role ? ` · ${g.role}` : ""}` });
    }
  } else {
    loaded.push({ label: "Troops", detail: `×${troops.toLocaleString()} — one body, no plan picked` });
    notLoaded.push({ label: "Battle plan", detail: "NOT loaded — no preset picked; your troops cross as one body" });
  }
  if (input.heroes.length > 0) {
    loaded.push({ label: "Heroes", detail: input.heroes.map((h) => h.name ?? h.id).join(", ") });
  } else {
    notLoaded.push({ label: "Heroes", detail: "NOT loaded — no hero rides with this pledge" });
  }
  const vm = state.vehicleMachines;
  const musterGround = m.muster.groundId;
  if (vm?.buggy?.groundId === musterGround && !vm.buggy.destroyed) {
    loaded.push({ label: "Buggy", detail: "stands at the muster — jumps with you" });
  } else if (vm?.buggy?.destroyed) {
    notLoaded.push({ label: "Buggy", detail: "NOT loaded — she is a wreck; recovery is her road home, not the jump" });
  } else if (vm?.buggy) {
    notLoaded.push({ label: "Buggy", detail: `NOT loaded — she stands at ${vm.buggy.groundId}, not at this muster` });
  } else {
    notLoaded.push({ label: "Buggy", detail: "NOT loaded — no buggy stands anywhere" });
  }
  if (vm?.ship?.groundId === musterGround && vm.ship.mode === "parked") {
    const rack = state.vehicleFits?.ship?.rack ?? [];
    loaded.push({ label: "Cargo ship", detail: `stands at the muster — jumps with you, rack as loaded (${rack.length} rack item${rack.length === 1 ? "" : "s"})` });
  } else if (vm?.ship?.mode === "down") {
    notLoaded.push({ label: "Cargo ship", detail: "NOT loaded — she is down; a wreck does not fly" });
  } else if (vm?.ship) {
    notLoaded.push({ label: "Cargo ship", detail: `NOT loaded — she stands at ${vm.ship.groundId}, not at this muster` });
  } else {
    notLoaded.push({ label: "Cargo ship", detail: "NOT loaded — no ship stands anywhere" });
  }
  const packs = turretPackStateOf(state).packs;
  const turretKinds = Object.entries(packs).filter(([k, n]) => k !== EXTRACTOR_PACK_KIND && (n ?? 0) > 0);
  if (turretKinds.length > 0) {
    loaded.push({ label: "Turret packs", detail: turretKinds.map(([k, n]) => `${k} ×${n}`).join(", ") });
  } else {
    notLoaded.push({ label: "Turret packs", detail: "NOT loaded — none built in your stores" });
  }
  const extractors = packs[EXTRACTOR_PACK_KIND] ?? 0;
  if (extractors > 0) {
    loaded.push({ label: "Extractor pack", detail: `×${extractors}` });
  } else {
    notLoaded.push({ label: "Extractor pack", detail: "NOT loaded — none built in your stores" });
  }
  const roster = rosterForCommit(state, { kind: "home" });
  const staying = roster ? Math.max(0, availableWeight(roster) - troops) : 0;
  notLoaded.push({ label: "Staying home", detail: `${staying.toLocaleString()} troops hold the colony — they do not cross` });
  return { loaded, notLoaded };
}

// ---- arrival ---------------------------------------------------------------

/** Judge a member's saved stand against a point: same ground, inside
 *  the one arrival radius the waypoint law already speaks. */
export function standWithin(stand: { groundId: string; x: number; z: number } | null, p: RallyPoint): boolean {
  if (!stand) return false;
  if (stand.groundId !== p.groundId) return false;
  const dx = stand.x - p.x;
  const dz = stand.z - p.z;
  return Math.sqrt(dx * dx + dz * dz) <= WAYPOINT_ARRIVAL_M;
}

function arrivalJudgement(state: GameState, r: Rally): "arrived" | "away" {
  const view = resolvePresence(state, Date.now());
  return standWithin(view.stand, r.muster!.muster) ? "arrived" : "away";
}

/**
 * THE GROUND CHIP'S JUDGEMENT (rally finish, Nov 12 2026): the one
 * muster check-in this player can honestly make while standing on
 * `groundId` — a mustering rally they have pledged, not yet checked
 * in, whose muster point stands on this ground, with their saved
 * stand already inside arrival reach (the same standWithin the
 * server judges with). Soonest clock wins. Null = no chip: the
 * ground never offers a check-in the server would refuse.
 */
export function musterCheckInFor(
  state: GameState,
  groundId: string,
  now: number,
): { rallyId: string; rallyName: string; musterLabel: string } | null {
  const me = state.gameId ?? "";
  if (!me) return null;
  const view = resolvePresence(state, now);
  let best: Rally | null = null;
  for (const r of Object.values(state.rallies ?? {})) {
    if (!r.muster || r.state !== "open" || r.muster.phase !== "mustering") continue;
    if (r.muster.muster.groundId !== groundId) continue;
    const mine = r.pledges.find((p) => p.colonyId === me);
    if (!mine || mine.arrivedAt) continue;
    if (!standWithin(view.stand, r.muster.muster)) continue;
    if (!best || r.launchAt < best.launchAt) best = r;
  }
  return best
    ? { rallyId: best.id, rallyName: best.name, musterLabel: best.muster!.muster.label }
    : null;
}

/**
 * Check in at the muster (member's own account): the server judges the
 * member's own saved presence stand — never a client-claimed position.
 * Stamps the local mirror at once and sends the arrival to the
 * canonical record by fx (or stamps it directly when the member holds
 * the canonical record himself).
 */
export function arriveMuster(
  state: GameState,
  rallyId: string,
  member: { id: string },
  now: number,
): MusterResult {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "open" || r.muster.phase !== "mustering") {
    return { ok: false, error: "The muster is over — the rally has jumped or closed." };
  }
  const p = r.pledges.find((x) => x.colonyId === member.id);
  if (!p) return { ok: false, error: "You're not in this rally." };
  if (arrivalJudgement(state, r) !== "arrived") {
    return { ok: false, error: `You're not at the muster yet — the rally gathers at ${r.muster.muster.label}.` };
  }
  p.arrivedAt = now;
  if (r.callerId === member.id) {
    touchRally(r);
    const a = allianceOf(state, member.id);
    syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
  } else {
    queueAllianceFx(state, {
      kind: "muster-arrive",
      colonyId: r.callerId,
      rallyId: r.id,
      memberId: member.id,
      at: now,
      key: `muster-arrive:${r.id}:${member.id}:${now}`,
    });
  }
  return { ok: true, value: undefined };
}

/** Canonical applier: muster-arrive. Idempotent on the fx key; a late
 *  arrival for a closed rally is a no-op (the record has moved on). */
export function applyMusterArrive(
  state: GameState,
  rallyId: string,
  memberId: string,
  at: number,
  key: string,
): boolean {
  if (fxDone(state, key)) return false;
  markFxDone(state, key);
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster || r.state !== "open") return false;
  const p = r.pledges.find((x) => x.colonyId === memberId);
  if (!p || p.arrivedAt) return false;
  p.arrivedAt = at;
  touchRally(r);
  const a = allianceOf(state, r.callerId);
  syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
  return true;
}

// ---- joining / leaving / rejoining ----------------------------------------

/** Validate a muster join against the LOCAL mirror (no mutation):
 *  troops are required (a hero alone cannot rally), one seat per
 *  colony, seats remain. Capacity is re-judged canonically when the
 *  pledge lands on the caller's record (applyMusterPledge). */
export function validateMusterJoin(
  state: GameState,
  rallyId: string,
  joiner: { id: string; name: string },
  troops: number,
  heroes: BattleHeroSnapshot[],
): MusterResult<{ weight: number; heroList: BattleHeroSnapshot[] }> {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "open" || r.muster.phase !== "mustering") {
    return { ok: false, error: "That rally has already jumped — rejoin it in the field instead." };
  }
  if (r.pledges.some((p) => p.colonyId === joiner.id)) {
    return { ok: false, error: "You're already in this rally." };
  }
  if (musterMemberCount(r) >= r.muster.capacity) {
    return { ok: false, error: "That rally is full — the creator set its size." };
  }
  const w = Math.max(0, Math.trunc(troops) || 0);
  if (w <= 0) return { ok: false, error: "Bring troops — you can't rally as just a hero." };
  const v = validatePledge(state, rallyId, joiner, w, heroes ?? []);
  if (!v.ok) return { ok: false, error: v.error };
  return { ok: true, value: v.value };
}

/**
 * Canonical-side record of a muster pledge (the caller holds the
 * record): capacity + the section member cap are judged HERE, on the
 * canonical record, whatever the joiner's mirror believed. Idempotent
 * on pledge.id. On refusal the caller queues the release fx back so
 * the joiner's locked troops march home — a refused seat never eats a
 * garrison.
 */
export function addMusterPledge(
  state: GameState,
  rallyId: string,
  pledge: RallyPledge,
  memberColonyIds: string[],
): MusterResult {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.pledges.some((p) => p.id === pledge.id)) return { ok: true, value: undefined };
  const refuse = (error: string): MusterResult => {
    queueAllianceFx(state, {
      kind: "release-rally-pledge",
      colonyId: pledge.colonyId,
      rallyId: r.id,
      pledgeId: pledge.id,
      troops: pledge.troops,
      heroIds: pledge.heroes.map((h) => h.id),
      key: `release-pledge:${r.id}:${pledge.id}`,
    });
    return { ok: false, error };
  };
  if (r.state !== "open" || r.muster.phase !== "mustering") return refuse("That rally has already jumped.");
  if (pledge.troops <= 0) return refuse("Bring troops — you can't rally as just a hero.");
  if (r.pledges.some((p) => p.colonyId === pledge.colonyId)) return refuse("You're already in this rally.");
  if (musterMemberCount(r) >= r.muster.capacity) return refuse("That rally is full — the creator set its size.");
  const sectionRefusal = musterSectionRefusal(state, {
    kind: r.muster.kind, side: r.muster.side, targetPoint: r.muster.targetPoint, extraMembers: 1,
  }, r.id);
  if (sectionRefusal) return refuse(sectionRefusal);
  // The deployment pick is re-sanitized at the canonical record —
  // the joiner's client named it, the record keeps only the
  // bounded shape (doctrine ladder rung 3).
  const deployment = sanitizeMusterDeployment(pledge.deployment);
  const record: RallyPledge = { ...pledge, heroes: [...pledge.heroes] };
  delete record.deployment;
  if (deployment) record.deployment = deployment;
  r.pledges.push(record);
  touchRally(r);
  syncRallyTo(state, r, memberColonyIds);
  return { ok: true, value: undefined };
}

/**
 * Leave a rally (member's own account): the local lock releases here
 * (mustering: troops march home; field: the same release — v1 keeps
 * one lock law, the checkpoint names it), the local mirror drops the
 * pledge, and the canonical record is told by fx. In the FIELD phase
 * leaving never ends the rally — it stands until its commander
 * abolishes it. Rejoining later is a fresh pledge (rejoinMuster).
 */
export function leaveMuster(
  state: GameState,
  rallyId: string,
  memberId: string,
  now: number,
): MusterResult {
  void now;
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "open" && r.state !== "launched") return { ok: false, error: "That rally is already over." };
  if (memberId === r.callerId) {
    return { ok: false, error: "The commander doesn't leave his own rally — disband it, or stand with it." };
  }
  const p = r.pledges.find((x) => x.colonyId === memberId);
  if (!p) return { ok: false, error: "You're not in this rally." };
  const releaseKey = `release-pledge:${r.id}:${p.id}`;
  if (!fxDone(state, releaseKey)) {
    const roster = rosterForCommit(state, { kind: "home" });
    if (roster && p.troops > 0) releaseWeight(roster, p.troops);
    unlockRallyHeroes(state, r.id, p.heroes);
    markFxDone(state, releaseKey);
  }
  r.pledges = r.pledges.filter((x) => x.colonyId !== memberId);
  if (r.callerId === memberId) {
    // (unreachable per the guard above; kept for the type's sake)
    return { ok: true, value: undefined };
  }
  queueAllianceFx(state, {
    kind: "muster-leave",
    colonyId: r.callerId,
    rallyId: r.id,
    memberId,
    key: `muster-leave:${r.id}:${p.id}`,
  });
  return { ok: true, value: undefined };
}

/** Canonical applier: muster-leave. Drops the pledge, fans the sync.
 *  Idempotent on the fx key. A leave for an ended rally is a no-op. */
export function applyMusterLeave(
  state: GameState,
  rallyId: string,
  memberId: string,
  key: string,
): boolean {
  if (fxDone(state, key)) return false;
  markFxDone(state, key);
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return false;
  if (r.state !== "open" && r.state !== "launched") return false;
  const before = r.pledges.length;
  r.pledges = r.pledges.filter((x) => x.colonyId !== memberId);
  if (r.pledges.length === before) return false;
  touchRally(r);
  const a = allianceOf(state, r.callerId);
  syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
  return true;
}

/**
 * REJOIN in the field (member's own account): the rally has jumped and
 * stands open-ended. The rejoiner pledges NEW troops (locked fresh from
 * his garrison) and must be standing at the rally's field position —
 * its target point — judged from his saved stand like every arrival.
 * Rides the same muster-pledge door; the canonical applier's field
 * branch (addMusterRejoin) seats him with arrivedAt/jumpedAt stamped:
 * he is IN, on the channel, from that moment.
 */
export function validateMusterRejoin(
  state: GameState,
  rallyId: string,
  joiner: { id: string; name: string },
  troops: number,
): MusterResult {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "launched" || r.muster.phase !== "field") {
    return { ok: false, error: "That rally isn't standing in the field." };
  }
  if (r.pledges.some((p) => p.colonyId === joiner.id)) {
    return { ok: false, error: "You're already in this rally." };
  }
  if (musterMemberCount(r) >= r.muster.capacity) {
    return { ok: false, error: "That rally is full — the creator set its size." };
  }
  const w = Math.max(0, Math.trunc(troops) || 0);
  if (w <= 0) return { ok: false, error: "Bring troops — you can't rally as just a hero." };
  const view = resolvePresence(state, Date.now());
  if (!standWithin(view.stand, r.muster.targetPoint)) {
    return { ok: false, error: `The rally stands at ${r.muster.targetPoint.label} — get there, then rejoin.` };
  }
  const roster = rosterForCommit(state, { kind: "home" });
  if (!roster) return { ok: false, error: "No garrison to draw troops from." };
  if (w > availableWeight(roster)) return { ok: false, error: "Your garrison can't spare that many." };
  return { ok: true, value: undefined };
}

/** Canonical-side rejoin record: seats a field-phase pledge with its
 *  arrival + jump stamps set (he stands at the target — he IS in).
 *  Same refusal-release law as addMusterPledge. */
export function addMusterRejoin(
  state: GameState,
  rallyId: string,
  pledge: RallyPledge,
  memberColonyIds: string[],
  now: number,
): MusterResult {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.pledges.some((p) => p.id === pledge.id)) return { ok: true, value: undefined };
  const refuse = (error: string): MusterResult => {
    queueAllianceFx(state, {
      kind: "release-rally-pledge",
      colonyId: pledge.colonyId,
      rallyId: r.id,
      pledgeId: pledge.id,
      troops: pledge.troops,
      heroIds: pledge.heroes.map((h) => h.id),
      key: `release-pledge:${r.id}:${pledge.id}`,
    });
    return { ok: false, error };
  };
  if (r.state !== "launched" || r.muster.phase !== "field") return refuse("That rally isn't standing in the field.");
  if (pledge.troops <= 0) return refuse("Bring troops — you can't rally as just a hero.");
  if (r.pledges.some((p) => p.colonyId === pledge.colonyId)) return refuse("You're already in this rally.");
  if (musterMemberCount(r) >= r.muster.capacity) return refuse("That rally is full — the creator set its size.");
  const deployment = sanitizeMusterDeployment(pledge.deployment);
  const record: RallyPledge = { ...pledge, heroes: [...pledge.heroes], arrivedAt: now, jumpedAt: now };
  delete record.deployment;
  if (deployment) record.deployment = deployment;
  r.pledges.push(record);
  touchRally(r);
  syncRallyTo(state, r, memberColonyIds);
  return { ok: true, value: undefined };
}

// ---- kick / disband / leader override --------------------------------------

/**
 * The one ending every muster rally shares (canonical account only):
 * release every standing pledge by fx (the caller keeps his own —
 * his lock releases locally in the verb that calls this), stamp the
 * reason, notice every member plainly, log it, sync it out. Ending the
 * record IS closing the comms channel: voiceRoomsFor stops listing the
 * room the moment the state leaves open/launched.
 */
export function closeMusterRally(
  state: GameState,
  r: Rally,
  reason: "disbanded" | "leader" | "auto" | "cancelled",
  opts: { byName?: string; now: number },
): void {
  const noticeKind =
    reason === "leader" ? "leader-closed"
    : reason === "auto" ? "auto-cancelled"
    : "disbanded";
  // The ending always runs on (or for) the canonical account; when it
  // runs ON the caller's own save, his own lock releases here too —
  // one lock, one release, whichever ending got here first.
  if ((state.gameId ?? "") === r.callerId) releaseOwnPledge(state, r);
  for (const p of r.pledges) {
    if (p.colonyId !== r.callerId) {
      queueAllianceFx(state, {
        kind: "release-rally-pledge",
        colonyId: p.colonyId,
        rallyId: r.id,
        pledgeId: p.id,
        troops: p.troops,
        heroIds: p.heroes.map((h) => h.id),
        key: `release-pledge:${r.id}:${p.id}`,
      });
      queueAllianceFx(state, {
        kind: "muster-notice",
        colonyId: p.colonyId,
        rallyId: r.id,
        rallyName: r.name,
        noticeKind,
        byName: opts.byName,
        key: `muster-notice:${r.id}:${p.colonyId}:${reason}`,
      });
    }
  }
  r.pledges = [];
  r.state = "cancelled";
  if (r.muster) {
    r.muster.endReason = reason;
    if (opts.byName) r.muster.closedByName = opts.byName;
  }
  touchRally(r);
  const a = allianceOf(state, r.callerId);
  if (a && a.id === r.allianceId) {
    const line =
      reason === "leader"
        ? `📯 ${opts.byName ?? "The alliance leader"} closed the rally "${r.name}" — its comms channel is closed.`
        : reason === "auto"
          ? `📯 The rally "${r.name}" mustered nobody and stood down on its own.`
          : `📯 The rally "${r.name}" was disbanded${opts.byName ? ` by ${opts.byName}` : ""}.`;
    logAllianceActivity(a, "rally-cancelled", line, { at: opts.now });
  }
  syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
}

/** Release the CALLER's own pledge lock on his own account (the ending
 *  verbs run there): same one-lock-one-release key as everyone else. */
function releaseOwnPledge(state: GameState, r: Rally): void {
  const p = r.pledges.find((x) => x.colonyId === r.callerId);
  if (!p) return;
  const releaseKey = `release-pledge:${r.id}:${p.id}`;
  if (fxDone(state, releaseKey)) return;
  const roster = rosterForCommit(state, { kind: "home" });
  if (roster && p.troops > 0) releaseWeight(roster, p.troops);
  unlockRallyHeroes(state, r.id, p.heroes);
  markFxDone(state, releaseKey);
}

/** DISBAND (the creator/commander, any time — mustering or field). */
export function disbandMusterRally(
  state: GameState,
  rallyId: string,
  actorId: string,
  now: number,
): MusterResult {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "open" && r.state !== "launched") return { ok: false, error: "That rally is already over." };
  if (actorId !== r.callerId) return { ok: false, error: "Only the rally's commander disbands it — or the alliance leader closes it." };
  releaseOwnPledge(state, r);
  closeMusterRally(state, r, "disbanded", { byName: r.callerName, now });
  return { ok: true, value: undefined };
}

/** KICK (the creator, any time): the member's pledge releases by fx,
 *  he gets a plain notice, and the record drops him — his comms room
 *  leaves his list with the same sync that carries the roster. */
export function kickMusterMember(
  state: GameState,
  rallyId: string,
  actorId: string,
  memberId: string,
  now: number,
): MusterResult {
  void now;
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "open" && r.state !== "launched") return { ok: false, error: "That rally is already over." };
  if (actorId !== r.callerId) return { ok: false, error: "Only the rally's creator kicks." };
  if (memberId === r.callerId) return { ok: false, error: "The creator can't kick himself — disband it instead." };
  const p = r.pledges.find((x) => x.colonyId === memberId);
  if (!p) return { ok: false, error: "That member isn't in this rally." };
  queueAllianceFx(state, {
    kind: "release-rally-pledge",
    colonyId: p.colonyId,
    rallyId: r.id,
    pledgeId: p.id,
    troops: p.troops,
    heroIds: p.heroes.map((h) => h.id),
    key: `release-pledge:${r.id}:${p.id}`,
  });
  queueAllianceFx(state, {
    kind: "muster-notice",
    colonyId: p.colonyId,
    rallyId: r.id,
    rallyName: r.name,
    noticeKind: "kicked",
    byName: r.callerName,
    key: `muster-notice:${r.id}:${p.colonyId}:kicked:${p.id}`,
  });
  r.pledges = r.pledges.filter((x) => x.colonyId !== memberId);
  touchRally(r);
  const a = allianceOf(state, r.callerId);
  syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : rallyAudience(state, r));
  return { ok: true, value: undefined };
}

/**
 * ALLIANCE LEADER OVERRIDE (canonical side): force-close a rally of
 * the leader's alliance. Runs on the CALLER's account (via the
 * muster-leader-close fx when the leader isn't the caller, or directly
 * when he is). Leadership is judged on THIS account's alliance record:
 * memberRole === "leader" — the same seat the diplomacy/leader
 * permissions read. Members are noticed by closeMusterRally.
 */
export function leaderCloseMusterRally(
  state: GameState,
  rallyId: string,
  byColonyId: string,
  byName: string,
  now: number,
): MusterResult {
  const r = rallyOf(state, rallyId);
  if (!r || !r.muster) return { ok: false, error: "That rally doesn't exist." };
  if (r.state !== "open" && r.state !== "launched") return { ok: false, error: "That rally is already over." };
  const a = allianceOf(state, byColonyId);
  if (!a || a.id !== r.allianceId) return { ok: false, error: "That rally isn't your alliance's." };
  if (memberRole(a, byColonyId) !== "leader") {
    return { ok: false, error: "Only the alliance leader can force-close a rally." };
  }
  if (byColonyId === r.callerId) releaseOwnPledge(state, r);
  closeMusterRally(state, r, "leader", { byName, now });
  return { ok: true, value: undefined };
}

/** Applier: muster-leader-close — lands on the caller's account and
 *  force-disbands there. Idempotent on the fx key. */
export function applyMusterLeaderClose(
  state: GameState,
  fx: { rallyId: string; byColonyId: string; byName: string; key: string },
  now: number,
): boolean {
  if (fxDone(state, fx.key)) return false;
  markFxDone(state, fx.key, now);
  const res = leaderCloseMusterRally(state, fx.rallyId, fx.byColonyId, fx.byName, now);
  return res.ok;
}

// ---- the tick: the jump + the auto-cancel ----------------------------------

/**
 * Engine tick for muster rallies (canonical account only — mirrors
 * converge by sync). At zero:
 *   · NOBODY JOINED (creator alone on the roster) → AUTO-CANCEL: a
 *     rally needs more than its creator.
 *   · Members who never made the muster are excluded and released —
 *     they travel solo the whole way, by the owner's law.
 *   · SAME-PLANET: THE JUMP, at zero — every arrived member's saved
 *     stand is written to the target (a muster-jump fx on their own
 *     account), and the contribution bonus pays THERE, on the jump.
 *   · CROSS-PLANET (owner, RULED Nov 12 2026): the party DEPARTS at
 *     zero and crosses for RALLY_CROSS_WORLD_TRANSIT_MS (2:00 —
 *     a minute out of the home atmosphere, the jump, a minute in).
 *     Nobody lands early; at touchdown everyone who departed lands
 *     together, the bonus pays on the landing, and only then does
 *     the FIELD phase open.
 *   · The rally enters the FIELD phase: state "launched", NO timer —
 *     it stands until its commander abolishes it (or the leader
 *     closes it). No countdown is ever rendered for the field phase.
 */
export function advanceMusterRallies(state: GameState, now: number): void {
  ensureRallies(state);
  const store = rallyStore(state);
  const me = state.gameId ?? "";
  for (const id of Object.keys(store)) {
    const r = store[id];
    if (!r || typeof r !== "object") continue; // SCAR GUARD: not a record
    if (!r.muster || r.callerId !== me) continue;
    if (r.state !== "open") continue;
    // SETTLE ISOLATION (Nov 23 2026): one scarred rally (a pledges list
    // that cannot be walked, a target point that cannot be read) must
    // never abort the advance or starve the rallies beside it. The fx
    // this body queues are keyed and idempotent, so a retry next tick
    // cannot double-pay; the scarred rally simply stays open.
    try {
      if (r.muster.phase === "transit") {
        // The crossing: nothing lands before touchdown, ever.
        if ((r.muster.touchdownAt ?? 0) > now) continue;
        landMusterJump(state, r, now);
        continue;
      }
      if (r.muster.phase !== "mustering") continue;
      if (r.launchAt > now) continue;
      const joiners = r.pledges.filter((p) => p.colonyId !== r.callerId);
      if (joiners.length === 0) {
        closeMusterRally(state, r, "auto", { now });
        continue;
      }
      excludeNonArrived(state, r);
      if (r.muster.crossWorld) {
        if (r.pledges.length === 0) {
          // Nobody made the muster: a crossing with nobody aboard is
          // no crossing — the rally stands down like a solo muster.
          closeMusterRally(state, r, "auto", { now });
          continue;
        }
        r.muster.phase = "transit";
        r.muster.touchdownAt = now + RALLY_CROSS_WORLD_TRANSIT_MS;
        touchRally(r);
        const a = allianceOf(state, r.callerId);
        if (a && a.id === r.allianceId) {
          logAllianceActivity(a, "rally-launched", `🚀 The rally "${r.name}" departed for ${r.muster.crossWorld.worldName} — touchdown in 2 minutes, together.`, { at: now });
        }
        syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
        continue;
      }
      landMusterJump(state, r, now);
    } catch (err) {
      console.error(`[advance] muster rally ${id} failed to settle; left open for the next tick:`, (err as Error)?.message || err);
    }
  }
}

/** Departure processing, shared by the instant jump and the
 *  cross-planet crossing: every member who never made the muster is
 *  excluded — lock released by fx, off the roster — the caller
 *  included (his own lock releases on this save). After this runs,
 *  the roster is exactly the party that jumps. */
function excludeNonArrived(state: GameState, r: Rally): void {
  for (const p of [...r.pledges]) {
    if (p.colonyId === r.callerId) continue;
    if (p.arrivedAt) continue;
    queueAllianceFx(state, {
      kind: "release-rally-pledge",
      colonyId: p.colonyId,
      rallyId: r.id,
      pledgeId: p.id,
      troops: p.troops,
      heroIds: p.heroes.map((h) => h.id),
      key: `release-pledge:${r.id}:${p.id}`,
    });
    r.pledges = r.pledges.filter((x) => x.id !== p.id);
  }
  const callerPledge = r.pledges.find((p) => p.colonyId === r.callerId);
  if (callerPledge && !callerPledge.arrivedAt) {
    releaseOwnPledge(state, r);
    r.pledges = r.pledges.filter((x) => x.id !== callerPledge.id);
  }
}

/** THE LANDING, one shape for both crossings: every member still on
 *  the roster (departure already excluded the rest) lands together —
 *  one landing time = this tick. A muster-jump fx writes each
 *  member's saved stand to the target on his own account and pays
 *  the bonus there; the caller's own jump + bonus land on this very
 *  save. The rally enters the FIELD phase on the target ground (the
 *  target world, for a cross-planet rally). */
function landMusterJump(state: GameState, r: Rally, now: number): void {
  const tp = r.muster!.targetPoint;
  for (const p of r.pledges) {
    if (p.colonyId === r.callerId) continue; // the caller settles below, on his own save
    p.jumpedAt = now;
    queueAllianceFx(state, {
      kind: "muster-jump",
      colonyId: p.colonyId,
      rallyId: r.id,
      stand: { groundId: tp.groundId, groundLabel: tp.groundLabel, x: tp.x, z: tp.z },
      key: `muster-jump:${r.id}:${p.colonyId}`,
    });
  }
  const callerPledge = r.pledges.find((p) => p.colonyId === r.callerId);
  if (callerPledge) {
    callerPledge.jumpedAt = now;
    recordStand(state, { groundId: tp.groundId, groundLabel: tp.groundLabel, x: tp.x, z: tp.z, yaw: 0 }, now);
    // Everything jumps together: his machines at the muster cross too.
    carryMachinesWithJump(state, r.muster!.muster.groundId, tp);
    applyRallyJumpBonus(state, r);
  }
  r.state = "launched";
  r.launchedAt = now;
  r.muster!.phase = "field";
  delete r.muster!.touchdownAt;
  touchRally(r);
  const a = allianceOf(state, r.callerId);
  if (a && a.id === r.allianceId) {
    logAllianceActivity(a, "rally-launched", `⚔️ The rally "${r.name}" jumped to ${tp.label} — ${r.pledges.length} members landed together.`, { at: now });
  }
  syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
}

/**
 * THE BONUS, on the member's own save: RALLY_CONTRIBUTION_BONUS points
 * into his alliance service record (rallyBonus — memberContribution
 * reads it). Called by the muster-jump applier and, for the caller, by
 * the tick itself. Idempotency is the caller's job (fx key / jumpedAt
 * stamp) — this helper only accrues.
 */
export function applyRallyJumpBonus(state: GameState, r: Rally): void {
  const a = allianceOf(state, state.gameId ?? "");
  if (!a || a.id !== r.allianceId) return;
  const m = a.members.find((x) => x.colonyId === (state.gameId ?? ""));
  if (!m) return;
  const s = m.service ?? { troopsLost: 0, battles: 0, donated: 0 };
  s.rallyBonus = (s.rallyBonus ?? 0) + RALLY_CONTRIBUTION_BONUS;
  m.service = s;
}

/** Applier: muster-jump — lands on the member's own account. Writes
 *  his saved stand to the rally's target point (the jump itself) and
 *  pays the contribution bonus. Idempotent on the fx key: a replayed
 *  jump never double-pays and never re-drops a member who has since
 *  walked away from the landing point. */
export function applyMusterJump(
  state: GameState,
  fx: { rallyId: string; stand: { groundId: string; groundLabel: string; x: number; z: number }; key: string },
  now: number,
): boolean {
  if (fxDone(state, fx.key)) return false;
  markFxDone(state, fx.key, now);
  ensurePresence(state);
  recordStand(state, { ...fx.stand, yaw: 0 }, now);
  const r = rallyOf(state, fx.rallyId);
  if (r) applyRallyJumpBonus(state, r);
  // Everything jumps together (owner, Nov 12 2026): the machines
  // standing at this rally's muster, on THIS member's own save,
  // land beside him — judged here because only his save holds them.
  if (r?.muster) carryMachinesWithJump(state, r.muster.muster.groundId, fx.stand);
  return true;
}

// ---- notices -----------------------------------------------------------------

export interface RallyNotice {
  rallyId: string;
  rallyName: string;
  noticeKind: "leader-closed" | "disbanded" | "kicked" | "auto-cancelled";
  byName?: string;
  at: number;
}

interface NoticeHolder {
  rallyNotices?: RallyNotice[];
}

/** A member's standing rally notices (his own save), newest first. */
export function rallyNoticesOf(state: GameState): RallyNotice[] {
  const h = state as unknown as NoticeHolder;
  return Array.isArray(h.rallyNotices) ? h.rallyNotices : [];
}

/** The plain words a notice speaks — one line, no jargon. */
export function rallyNoticeText(n: RallyNotice): string {
  switch (n.noticeKind) {
    case "leader-closed":
      return `${n.byName ?? "Your alliance leader"} closed the rally "${n.rallyName}". Its comms channel is closed.`;
    case "disbanded":
      return `The rally "${n.rallyName}" was disbanded. Its comms channel is closed.`;
    case "kicked":
      return `You were removed from the rally "${n.rallyName}".`;
    case "auto-cancelled":
      return `The rally "${n.rallyName}" stood down — nobody mustered in time.`;
  }
}

/** Applier: muster-notice — a plain notice lands in the member's own
 *  save (newest first, capped). Idempotent on the fx key. */
export function applyMusterNotice(
  state: GameState,
  fx: { rallyId: string; rallyName: string; noticeKind: RallyNotice["noticeKind"]; byName?: string; key: string },
  now: number,
): boolean {
  if (fxDone(state, fx.key)) return false;
  markFxDone(state, fx.key, now);
  const h = state as unknown as NoticeHolder;
  const list = Array.isArray(h.rallyNotices) ? h.rallyNotices : [];
  list.unshift({
    rallyId: fx.rallyId,
    rallyName: fx.rallyName,
    noticeKind: fx.noticeKind,
    byName: fx.byName,
    at: now,
  });
  h.rallyNotices = list.slice(0, 20);
  return true;
}

/** The member has read his notices (his own save clears them). */
export function clearRallyNotices(state: GameState): void {
  (state as unknown as NoticeHolder).rallyNotices = [];
}

let rejoinSeq = 0;
/** Rejoin-side lock: commit the NEW troops out of the rejoiner's own
 *  garrison and build his field-phase pledge (validateMusterRejoin has
 *  already judged the seat). lockPledgeLocal can't serve here — its
 *  validator speaks for the mustering phase only. */
export function lockMusterRejoinLocal(
  state: GameState,
  _r: Rally,
  joiner: { id: string; name: string },
  troops: number,
  now: number,
): MusterResult<RallyPledge> {
  const committed = commitRosterWeight(state, { kind: "home" }, Math.max(0, Math.trunc(troops) || 0));
  if (committed <= 0) return { ok: false, error: "Your garrison can't spare that many." };
  rejoinSeq += 1;
  return {
    ok: true,
    value: {
      id: `pledge-${now.toString(36)}-rj${rejoinSeq.toString(36)}`,
      colonyId: joiner.id,
      colonyName: joiner.name,
      troops: committed,
      heroes: [],
      pledgedAt: now,
    },
  };
}
