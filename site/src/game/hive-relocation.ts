// hive-relocation.ts — COLONY PLACEMENT + RELOCATION (Wave 5 — World
// + Hives; founded on Hans, Oct 4 2026 Globe Wave 2 WS-E; REBASED on
// his Q1 law, Nov 8 2026, and the 7A answer, Nov 9 2026).
//
// THE LAW (Q1, Hans's own, stronger than any option put to him):
// NO walls, NO borders, FREE ROAM — a player places and relocates on
// free ground, judged by the section grid (game/world-grid.ts):
// occupancy and the world's edge are the only placement refusals.
// The v1 separation law (refuse landings within 4° of any colony) is
// DEAD — it made the hive impossible (a section is ~0.0145°). The
// 4,828 m Trebuchet floor survives as the founding guarantee + the
// clearance WARNING in world-grid's judge: named, never a wall.
//
// RELOCATION (7A): cost by distance — 500 supplies flat (the hive kit)
// + fuel per section of grid distance (0.1/section, the placement
// spec's pencil: cheap at hive distances, a real decision across the
// world) — 7-day cooldown, blocked under attack / with a party away.
// Judged server-side (api.ts relocateColonyFn builds the own-world
// census and passes the real colony list in); the local read here is
// the client's instant panel math over what its map knows.
//
// FOUNDING PLACEMENT: a new colony's FIRST explicit placement is free
// (no kit, no cooldown) inside its founding grace — new players choose
// their ground (the spec's survey step). Existing colonies keep their
// derived ground (world-grid §migration): nobody is ever moved by a
// read, and the grace never yanks anyone.
//
// Pure data + pure functions. No UI, no clock, no I/O. The pick-mode
// UI lives in components/WorldGlobe.tsx.

import type { GameState } from "./types";
import { ensureWorldMap } from "./worldmap";
import {
  colonyGlobePosition,
  currentHomeGlobePosition,
  greatCircleDeg,
  GLOBE_KM_PER_DEGREE,
} from "./globe-layers";
import {
  DEFAULT_WORLD_SIZE,
  judgePlacement,
  sectionCentre,
  sectionDistanceM,
  sectionDistanceSections,
  sectionId,
  sectionOfPosition,
  type PlacedColony,
  type SectionRef,
  type WorldSize,
} from "./world-grid";
import { allianceOf } from "./war/alliances";
import { defenseSystemsLevel } from "./research";
import type { RaidStatus } from "./raids";

/** 7 days between relocations — the hive kit needs time to recharge. */
export const HIVE_MOVE_COOLDOWN_MS = 7 * 24 * 3600_000;

/** Flat supplies fee per move — the hive kit itself. */
export const HIVE_MOVE_SUPPLIES_FLAT = 500;

/** Jump charge per SECTION of grid distance, in fuel (resources.gas).
 *  The placement spec's pencil (§6.7): 0.1/section — a 10-section hive
 *  hop costs 1 fuel; crossing the 128-section world costs 13. Cheap at
 *  hive distances on purpose: the kit fee is the decision, not fuel. */
export const HIVE_MOVE_FUEL_PER_SECTION = 0.1;

/** A brand-new colony may place itself freely within this window of
 *  its founding (the survey step). WAS a 24 h pencil; the owner RULED
 *  7 DAYS on Nov 10 2026 ("we have to give them 7 days or maybe a
 *  first move of 48 hours"). Inside the window the founding placement
 *  stays free; after it, ground changes are relocations (7A). */
export const FOUNDING_GRACE_MS = 7 * 24 * 3600_000;

/** THE FIRST MOVE (owner ruling, Nov 10 2026): inside 48 HOURS, the
 *  colony's first relocation is FREE — no kit, no fuel, and it starts
 *  no cooldown. The 48 h runs from the founding placement when one
 *  was made, else from the founding itself; and the free move must
 *  always BEGIN inside the 7-day founding window (the outer bound
 *  both of the owner's numbers share). */
export const FIRST_MOVE_WINDOW_MS = 48 * 3600_000;

/** The last moment the free first move can be taken, or null when it
 *  is already spent (a relocation stands, or the free move was used).
 *  The reading is the most generous one that keeps both of the
 *  owner's numbers true: placed at day 6 → the 48 h would run to day
 *  8, but the 7-day window caps it at day 7 (24 free hours remain);
 *  never placed → the plain 48 h from founding. NAMED SEAM for the
 *  owner's grade (world-wrap checkpoint, Nov 10 2026). */
export function firstMoveFreeUntil(state: GameState): number | null {
  const wm = state.worldMap;
  if (!wm) return null;
  if (wm.lastHiveMoveAt || wm.firstMoveUsedAt) return null;
  const created = state.createdAt ?? 0;
  if (!created) return null;
  const base = wm.foundingPlacedAt ?? created;
  return Math.min(base + FIRST_MOVE_WINDOW_MS, created + FOUNDING_GRACE_MS);
}

/** True when a relocation judged NOW rides the free first move. */
export function firstMoveFreeNow(state: GameState, now: number): boolean {
  const until = firstMoveFreeUntil(state);
  return until !== null && now <= until;
}

/** |lat| ≤ 78 — the same pole clamp colonyGlobePosition uses.
 *  Candidates are clamped (not rejected): the point lands where the
 *  tap resolves. */
export const HIVE_MAX_LAT = 78;

/** Raid statuses that keep a party off-home. The spec names in_transit
 *  and landed; the deploying / tactical / returning legs are equally
 *  committed (troops and ships not at home), so v1 blocks the whole
 *  away set. */
export const HIVE_BLOCKING_RAID_STATUSES: ReadonlySet<RaidStatus> = new Set([
  "in_transit",
  "deploying",
  "tactical",
  "landed",
  "returning",
]);

/** Clamp a hive candidate exactly like the existing globe code clamps
 *  generated positions: |lat| ≤ 78, lon wrapped to [-180, 180]. */
export function clampHiveCandidate(c: { lat: number; lon: number }): { lat: number; lon: number } {
  return {
    lat: Math.max(-HIVE_MAX_LAT, Math.min(HIVE_MAX_LAT, c.lat)),
    lon: ((c.lon + 540) % 360) - 180,
  };
}

// ---------------------------------------------------------------------------
// Where home stands — the section read every placement surface shares.
// ---------------------------------------------------------------------------

/** The home colony's section: the stamped section after a placement
 *  or move; otherwise DERIVED from the standing position (hash or
 *  override). Derivation is the migration story — every existing
 *  colony already has a section, and no read ever moves anyone. */
export function homeSectionOf(
  state: GameState,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): SectionRef {
  const stamped = state.worldMap?.homeSection;
  if (stamped && Number.isInteger(stamped.col) && Number.isInteger(stamped.row)) {
    return { col: stamped.col, row: stamped.row };
  }
  return sectionOfPosition(currentHomeGlobePosition(state), size);
}

/** Standing Trebuchets at the reader's own colony (live pack guns —
 *  public summaries count the same way for foreign colonies). */
function ownTrebuchetCount(state: GameState): number {
  const fielded = state.turretPacks?.fielded ?? [];
  return fielded.filter((t) => t.kind === "trebuchet" && t.status === "live").length;
}

/** The local placement read: every colony THIS state knows, placed on
 *  the grid — own home (stamped/derived section), own sub-colonies
 *  (their standing positions), and known colonies at their map
 *  positions, carrying the public trebuchet counts their last census
 *  reported and their alliance flag where the roster names them. The
 *  SERVER replaces this with the census truth at confirm time; the
 *  panel's warnings ride this read. */
export function placedColoniesForState(
  state: GameState,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): PlacedColony[] {
  const out: PlacedColony[] = [];
  const me = state.gameId ?? "";
  const myLevel = defenseSystemsLevel(state.techsResearched ?? []);
  out.push({
    id: me,
    ownerName: state.playerName ?? "Your colony",
    section: homeSectionOf(state, size),
    trebuchets: ownTrebuchetCount(state),
    defenseLevel: myLevel,
    own: true,
  });
  const wm = state.worldMap;
  if (!wm) return out;
  const alliance = allianceOf(state, me);
  const memberNames = new Set((alliance?.members ?? []).map((m) => m.colonyName));
  for (const c of Object.values(wm.known ?? {})) {
    const isOwnSub = !!c.subClaim && c.subClaim.claimedBy === me;
    const pos = colonyGlobePosition(`${c.serverId}:${c.id}`);
    const treb =
      c.defenses?.turrets?.find((t) => t.kind === "trebuchet")?.count ?? 0;
    out.push({
      id: c.id,
      ownerName: c.ownerName,
      section: sectionOfPosition(pos, size),
      trebuchets: treb,
      // Own sub-colonies scale on their OWNER's level (the same save
      // fields them); foreign colonies carry the level their last
      // census reported — or null when no probe ever reported one
      // (hive scaling says "unknown" then, never a guess).
      defenseLevel: isOwnSub ? myLevel : (c.defenseLevel ?? null),
      own: isOwnSub,
      allied: !isOwnSub && memberNames.has(c.ownerName),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cost — by grid distance (7A).
// ---------------------------------------------------------------------------

export interface HiveMoveCost {
  /** Great-circle distance of the move, degrees (panel flavor). */
  distanceDeg: number;
  /** v1 flavor distance (GLOBE_KM_PER_DEGREE scale). */
  distanceKm: number;
  /** Grid distance of the move, in sections (the price scale). */
  distanceSections: number;
  /** Grid distance in metres. */
  distanceM: number;
  /** Flat supplies fee (HIVE_MOVE_SUPPLIES_FLAT). */
  supplies: number;
  /** Distance-scaled jump charge, in fuel. */
  fuel: number;
}

/** Cost of moving between two globe points, priced on the GRID: the
 *  points resolve to their sections and the fuel reads the sections. */
export function hiveMoveCost(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  size: WorldSize = DEFAULT_WORLD_SIZE,
): HiveMoveCost {
  const a = sectionOfPosition(from, size);
  const b = sectionOfPosition(to, size);
  return hiveMoveSectionCost(a, b, from, to);
}

/** Cost of moving between two sections. */
export function hiveMoveSectionCost(
  from: SectionRef,
  to: SectionRef,
  fromPos?: { lat: number; lon: number },
  toPos?: { lat: number; lon: number },
): HiveMoveCost {
  const distanceSections = sectionDistanceSections(from, to);
  const distanceDeg =
    fromPos && toPos ? greatCircleDeg(fromPos.lat, fromPos.lon, toPos.lat, toPos.lon) : 0;
  return {
    distanceDeg,
    distanceKm: distanceDeg * GLOBE_KM_PER_DEGREE,
    distanceSections,
    distanceM: sectionDistanceM(from, to),
    supplies: HIVE_MOVE_SUPPLIES_FLAT,
    fuel: Math.max(1, Math.ceil(distanceSections * HIVE_MOVE_FUEL_PER_SECTION)),
  };
}

/** Ms until the player may relocate again (0 when the kit is ready). */
export function hiveMoveCooldownRemainingMs(
  wm: { lastHiveMoveAt?: number },
  now: number,
): number {
  const last = wm.lastHiveMoveAt ?? 0;
  if (!last) return 0;
  return Math.max(0, HIVE_MOVE_COOLDOWN_MS - (now - last));
}

/** "2d 5h" / "7h 12m" / "45m" — for the cooldown inline message. */
export function formatHiveDuration(ms: number): string {
  const m = Math.max(0, Math.ceil(ms / 60000));
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

/** State-level blockers that don't need a destination yet: cooldown,
 *  being under attack, parties away. The home sheet shows these inline
 *  when the player taps "Relocate to hive"; full validation runs on
 *  confirm. */
export function hiveMoveBlockers(state: GameState, now: number): string[] {
  const out: string[] = [];
  const wm = state.worldMap;
  if (!wm) return out;
  const rem = hiveMoveCooldownRemainingMs(wm, now);
  if (rem > 0) {
    out.push(`The hive kit is recharging — your next relocation is ready in ${formatHiveDuration(rem)}.`);
  }
  const unresolved = (wm.incomingRaids ?? []).filter((r) => !r.resolved);
  if (unresolved.length > 0) {
    out.push(
      unresolved.length === 1
        ? "You're under attack — an incoming raid is still unresolved. Fight it off first."
        : `You're under attack — ${unresolved.length} incoming raids are still unresolved. Fight them off first.`,
    );
  }
  const away = (wm.raids ?? []).filter((r) => HIVE_BLOCKING_RAID_STATUSES.has(r.status));
  if (away.length > 0) {
    out.push(
      away.length === 1
        ? `A raid party is away from home (${away[0].status.replace(/_/g, " ")}) — relocation waits until it returns.`
        : `${away.length} raid parties are away from home — relocation waits until they return.`,
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// The relocation judge (7A) — server-ruled, client-previewed.
// ---------------------------------------------------------------------------

export interface HiveMoveValidation {
  ok: boolean;
  error?: string;
  /** NEED/HAVE/SHORT detail when the refusal is affordability — the
   *  panel prints the error line; the numbers ride here for ledgers. */
  shortfall?: { suppliesNeeded: number; suppliesHave: number; fuelNeeded: number; fuelHave: number };
  /** Set when ok — the destination section's cost. */
  cost?: HiveMoveCost;
  /** Set when ok — this move rides the FREE FIRST MOVE (Nov 10 2026):
   *  the cost above is zeroed, and applyHiveMove must be told so it
   *  stamps the first move spent WITHOUT starting the cooldown. */
  freeFirstMove?: boolean;
  /** Set when ok — the destination section. */
  section?: SectionRef;
  /** Clearance warnings (Q1): named Trebuchet neighbourhoods the
   *  destination stands inside. Warnings never block. */
  warnings: string[];
}

/** The world the judge rules against: the server passes the census
 *  truth; absent, the state's own map read stands in (client preview). */
export interface HiveJudgeWorld {
  size?: WorldSize;
  colonies?: readonly PlacedColony[];
}

function judgeWorld(state: GameState, world?: HiveJudgeWorld): { size: WorldSize; colonies: PlacedColony[] } {
  const size = world?.size ?? DEFAULT_WORLD_SIZE;
  return { size, colonies: world?.colonies ? [...world.colonies] : placedColoniesForState(state, size) };
}

/** Full validation for one relocation. Every failure names the blocker
 *  (and, where it helps, what fixes it) — Hans's UI rule: never a dead
 *  button. THE refusal list: state blockers (cooldown / attack /
 *  party away), already-there, the placement judge (edge + occupancy),
 *  affordability. NO distance refusal exists (Q1). */
export function validateHiveMove(
  state: GameState,
  candidate: { lat: number; lon: number },
  now: number,
  world?: HiveJudgeWorld,
): HiveMoveValidation {
  const wm = ensureWorldMap(state, now);
  void wm;
  const { size, colonies } = judgeWorld(state, world);
  const dest = clampHiveCandidate(candidate);
  const destSection = sectionOfPosition(dest, size);
  const fromSection = homeSectionOf(state, size);
  const priced = hiveMoveSectionCost(fromSection, destSection, currentHomeGlobePosition(state), dest);
  // THE FREE FIRST MOVE (Nov 10 2026): inside its window the move
  // costs nothing — the price reads zero, affordability never speaks.
  const freeFirstMove = firstMoveFreeNow(state, now);
  const cost = freeFirstMove ? { ...priced, supplies: 0, fuel: 0 } : priced;

  // State-level blockers first — they name the real problem.
  const blockers = hiveMoveBlockers(state, now);
  if (blockers.length > 0) return { ok: false, error: blockers[0], warnings: [] };

  if (destSection.col === fromSection.col && destSection.row === fromSection.row) {
    return {
      ok: false,
      error: "That's the section your colony already holds — pick a new section on the globe.",
      warnings: [],
    };
  }

  // The placement judge (Q1 + the wrap): occupancy refuses; Trebuchet
  // neighbourhoods warn. The mover never collides with itself.
  const verdict = judgePlacement(size, colonies, destSection, state.gameId ?? "");
  if (!verdict.ok) return { ok: false, error: verdict.error, warnings: verdict.warnings };
  if (freeFirstMove) return { ok: true, cost, section: destSection, freeFirstMove: true, warnings: verdict.warnings };

  // Affordability — checked last so the message is about resources,
  // not rules. NEED / HAVE / SHORT, spelled out.
  const suppliesHave = Math.floor(state.resources.supplies ?? 0);
  if (suppliesHave < cost.supplies) {
    return {
      ok: false,
      error: `The hive kit costs ${cost.supplies} supplies — you hold ${suppliesHave} (short ${cost.supplies - suppliesHave}).`,
      shortfall: { suppliesNeeded: cost.supplies, suppliesHave, fuelNeeded: cost.fuel, fuelHave: Math.floor(state.resources.gas ?? 0) },
      warnings: verdict.warnings,
    };
  }
  const fuelHave = Math.floor(state.resources.gas ?? 0);
  if (fuelHave < cost.fuel) {
    return {
      ok: false,
      error: `The jump needs ${cost.fuel} fuel for ${cost.distanceSections.toFixed(1)} sections — you hold ${fuelHave} (short ${cost.fuel - fuelHave}).`,
      shortfall: { suppliesNeeded: cost.supplies, suppliesHave, fuelNeeded: cost.fuel, fuelHave },
      warnings: verdict.warnings,
    };
  }

  return { ok: true, cost, section: destSection, warnings: verdict.warnings };
}

/** Apply a validated move: deduct the real cost, stamp the section
 *  AND the globe override at the section's centre (every existing
 *  marker/raid reader keeps agreeing), set the cooldown stamp.
 *  Callers MUST validate first — this trusts the cost.
 *  THE FREE FIRST MOVE (opts.freeFirstMove): deducts nothing, stamps
 *  firstMoveUsedAt, and deliberately leaves lastHiveMoveAt UNSET —
 *  the free move starts no cooldown (the owner's window grants the
 *  move itself, not a kit recharge). */
export function applyHiveMove(
  state: GameState,
  cost: HiveMoveCost,
  candidate: { lat: number; lon: number },
  now: number,
  size: WorldSize = DEFAULT_WORLD_SIZE,
  opts?: { freeFirstMove?: boolean },
): void {
  const wm = ensureWorldMap(state, now);
  const dest = clampHiveCandidate(candidate);
  const section = sectionOfPosition(dest, size);
  if (opts?.freeFirstMove) {
    wm.homeSection = { col: section.col, row: section.row };
    wm.homeGlobeOverride = sectionCentre(section, size);
    wm.firstMoveUsedAt = now;
    return;
  }
  state.resources.supplies = Math.max(0, (state.resources.supplies ?? 0) - cost.supplies);
  state.resources.gas = Math.max(0, (state.resources.gas ?? 0) - cost.fuel);
  wm.homeSection = { col: section.col, row: section.row };
  wm.homeGlobeOverride = sectionCentre(section, size);
  wm.lastHiveMoveAt = now;
}

// ---------------------------------------------------------------------------
// Founding placement — the new colony's free first choice of ground.
// ---------------------------------------------------------------------------

/** True when this colony may still make its free founding placement:
 *  never explicitly placed, never relocated, and inside the founding
 *  grace from its creation. Existing colonies past the grace keep
 *  their derived ground — the grace never yanks anyone. */
export function foundingPlacementAvailable(state: GameState, now: number): boolean {
  const wm = state.worldMap;
  if (wm?.homeSection) return false;
  if (wm?.lastHiveMoveAt) return false;
  const created = state.createdAt ?? 0;
  if (!created) return false;
  return now - created <= FOUNDING_GRACE_MS;
}

/** THE FOUNDING DOOR (Part A fix, Nov 10 2026): should the founding
 *  placement step STAND for this colony on this arrival? The step was
 *  born session-flagged only (wave5-wiring) — a reload, an app
 *  restart, or any interruption between founding and placing lost
 *  the door FOREVER, and the founder kept the surveyed ground with
 *  no way back to the choice (the owner's device report: "that's not
 *  working on that screen"). The door now derives from the colony's
 *  own truth: it stands while the free placement stands available,
 *  unless the player SETTLED (kept the surveyed ground) — a choice
 *  the device remembers per colony (the settled set is the caller's
 *  device record; this judge is pure). Placing closes the door by
 *  stamping homeSection, which ends availability itself. */
export function foundingStepStands(
  state: GameState,
  now: number,
  settledColonyIds: ReadonlySet<string>,
): boolean {
  const id = state.gameId ?? "";
  if (!id) return false;
  if (settledColonyIds.has(id)) return false;
  return foundingPlacementAvailable(state, now);
}

export interface FoundingPlacementValidation {
  ok: boolean;
  error?: string;
  section?: SectionRef;
  warnings: string[];
}

/** Judge a founding placement: the placement judge only (occupancy +
 *  edge), no cost, no cooldown. The clearance warnings ride along so
 *  the founding read can steer a new player to clear ground first. */
export function validateFoundingPlacement(
  state: GameState,
  candidate: { lat: number; lon: number },
  now: number,
  world?: HiveJudgeWorld,
): FoundingPlacementValidation {
  if (!foundingPlacementAvailable(state, now)) {
    return {
      ok: false,
      error: "Your free founding placement is spent — ground changes from here are relocations (500 supplies + fuel, 7-day cooldown).",
      warnings: [],
    };
  }
  const { size, colonies } = judgeWorld(state, world);
  const dest = clampHiveCandidate(candidate);
  const section = sectionOfPosition(dest, size);
  const verdict = judgePlacement(size, colonies, section, state.gameId ?? "");
  if (!verdict.ok) return { ok: false, error: verdict.error, warnings: verdict.warnings };
  return { ok: true, section, warnings: verdict.warnings };
}

/** Apply a validated founding placement: stamp the section + centre
 *  override. No cost, no cooldown stamp (lastHiveMoveAt stays unset —
 *  the first RELOCATION still waits for nothing but its kit). The
 *  placement moment is stamped too: the free first move's 48 h runs
 *  from here (firstMoveFreeUntil). */
export function applyFoundingPlacement(
  state: GameState,
  candidate: { lat: number; lon: number },
  now: number,
  size: WorldSize = DEFAULT_WORLD_SIZE,
): void {
  const wm = ensureWorldMap(state, now);
  const dest = clampHiveCandidate(candidate);
  const section = sectionOfPosition(dest, size);
  wm.homeSection = { col: section.col, row: section.row };
  wm.homeGlobeOverride = sectionCentre(section, size);
  wm.foundingPlacedAt = now;
}

// ---------------------------------------------------------------------------
// Defense-response delta (v1 flavor — kept: the confirm panel reads it)
// ---------------------------------------------------------------------------

export interface AlliedColonyPin {
  ownerName: string;
  lat: number;
  lon: number;
}

/** Known colonies that belong to the player's own alliance. v1
 *  best-effort: known colonies carry owner names (not alliance ids),
 *  so members match by colony name; the player's own colony is
 *  excluded. Pure. */
export function alliedKnownColonies(state: GameState): AlliedColonyPin[] {
  const me = state.gameId ?? "";
  const a = allianceOf(state, me);
  if (!a) return [];
  const wm = state.worldMap;
  if (!wm) return [];
  const myName = state.playerName ?? "";
  const pins: AlliedColonyPin[] = [];
  for (const m of a.members) {
    if (m.colonyId === me) continue;
    for (const c of Object.values(wm.known)) {
      if (c.ownerName === m.colonyName && c.ownerName !== myName) {
        const pos = colonyGlobePosition(`${c.serverId}:${c.id}`);
        pins.push({ ownerName: c.ownerName, lat: pos.lat, lon: pos.lon });
        break;
      }
    }
  }
  return pins;
}

/** Mean great-circle distance in km from `at` to each ally pin. The v1
 *  "defense response" feel: a shorter mean distance means the war band
 *  can muster to your hive faster. Flavor only — real muster math is
 *  future. */
export function meanAllyDistanceKm(
  allies: { lat: number; lon: number }[],
  at: { lat: number; lon: number },
): number {
  if (allies.length === 0) return 0;
  let sum = 0;
  for (const p of allies) sum += greatCircleDeg(at.lat, at.lon, p.lat, p.lon);
  return (sum / allies.length) * GLOBE_KM_PER_DEGREE;
}

/** Section-id convenience for panels: the section a candidate point
 *  resolves to, named. */
export function candidateSectionId(
  candidate: { lat: number; lon: number },
  size: WorldSize = DEFAULT_WORLD_SIZE,
): string {
  return sectionId(sectionOfPosition(clampHiveCandidate(candidate), size));
}
