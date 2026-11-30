// THE COMMAND OVERVIEW — the colony side's answer to the War Room's
// Operations Board (owner's order, Nov 23 2026, live in his own game:
// "I need a fucking overview in the command center. I need to see what
// the fuck's up.").
//
// The owner could not see his own operation. The exploration screen
// showed nothing about what a returned team brought; the Cradle's
// timer board showed studies/research/armory only, and a landed team
// simply vanished from it; production, ship builds, tier builds,
// raids in flight and the unclaimed Ember balance each lived on a
// different screen or none. This module is the ONE readout: a pure
// derivation over the SAME records the owning systems settle —
// state.expeditions (advance()'s loop), state.expeditionLandings
// (written by resolveExpedition itself), studies / researchJobs /
// armoryBuilds / production.jobs / both shipyard queues /
// buildingTiers.builds / programDeploy, unclaimedRewards (claimed
// only at the Trading Post), worldMap.raids and state.battles. It
// never re-judges, never keeps a second copy, and never mutates:
// rows are structure (ids, the game's own stamped names, epoch
// times) — the component words them, so every language reads the
// same truth.
//
// DOORS: every row carries the door to the thing it names — a tab to
// switch to, or an element id on the Cradle page to scroll to
// (EVERYTHING IS CLICKABLE; FINDABILITY — if a man has to hunt for
// it, it's broken). IDLE: a queue standing empty is reported as an
// idle line, plainly — the officer doctrine: silence is not an
// answer.

import type { DomainId, ExpeditionLanding, GameState, RaceId } from "./types";
import { getZone } from "./zones";
import { waitingRewardCount } from "./rewards";
import { allianceOf } from "./war/alliances";

/** Where a row's door leads: a play-tab to switch to, or an element
 *  id already standing on the Cradle page to scroll into view. */
export type CoDoor =
  | { tab: "expeditions" | "lab" | "armory" | "market" | "alliance" | "world" | "battles" }
  | { scroll: string };

export interface CoOutRow {
  id: string;
  /** The run's launch label — the name it left under. */
  label: string;
  zoneName: string;
  scientists: number;
  /** Epoch ms the run comes due (startedAt + durationMs). */
  returnsAt: number;
  door: CoDoor;
}

export type CoWorkKind =
  | "study"
  | "research"
  | "armory"
  | "production"
  | "ship-personal"
  | "ship-alliance"
  | "tier"
  | "deploy";

export interface CoWorkRow {
  kind: CoWorkKind;
  id: string;
  /** Epoch ms the job lands (token-adjusted where the record keeps
   *  token time). A past time means the desk holds it ready. */
  readyAt: number;
  startedAt: number;
  /** Study kind ("ember" | "chipset") for kind "study". */
  studyKind?: string;
  /** The tech's id for kind "research" (the component names it). */
  techId?: string;
  /** The weapon family's id for kind "armory". */
  familyId?: string;
  /** The tier being built TO, for "armory" and "tier" rows. */
  toTier?: number;
  /** The production job's name, stamped at start (ProdJob.name). */
  name?: string;
  /** Ship class + race for ship rows (the component names the hull). */
  shipClass?: string;
  shipRace?: RaceId;
  /** The building's id for kind "tier". */
  buildingId?: string;
  /** The domain for kind "deploy". */
  domainId?: DomainId;
  door: CoDoor;
}

/** A queue standing empty — shown as idle, plainly, never omitted. */
export type CoIdleKind = "research" | "armory" | "production" | "ships" | "tiers";

export interface CoMovingRow {
  kind: "raid" | "battle";
  id: string;
  /** The raid's target colony, or the battle's ground. */
  name: string;
  /** The other side's name, for battles. */
  otherName?: string;
  /** The record's own status word (raid phase / "active"). */
  phase: string;
  /** "raid" | "glean" for raid rows. */
  purpose?: string;
  /** The hero riding the raid, when one does. */
  heroName?: string;
  /** Epoch ms of the phase's next landing, when the record keeps one. */
  etaAt?: number;
  door: CoDoor;
}

export interface CommandOverviewData {
  out: CoOutRow[];
  /** Newest landing first. */
  landed: ExpeditionLanding[];
  working: CoWorkRow[];
  idle: CoIdleKind[];
  /** The unclaimed Ember balance awaiting the owner's hand at the
   *  Trading Post — null when nothing waits. */
  waiting: { embers: number; count: number } | null;
  moving: CoMovingRow[];
  counts: { out: number; landed: number; working: number; moving: number; waiting: boolean };
}

const DOOR_EXPEDITIONS: CoDoor = { tab: "expeditions" };
const DOOR_LAB: CoDoor = { tab: "lab" };
const DOOR_ARMORY: CoDoor = { tab: "armory" };

export function commandOverview(state: GameState, _now: number): CommandOverviewData {
  // ---- OUT: every team away, on the record advance() settles. ----
  const out: CoOutRow[] = state.expeditions
    .filter((e) => e.status === "out")
    .map((e) => ({
      id: e.id,
      label: e.label,
      zoneName: e.zoneDef?.name ?? getZone(e.zoneId)?.name ?? e.zoneId,
      scientists: e.assignedScientists,
      returnsAt: e.startedAt + e.durationMs,
      door: DOOR_EXPEDITIONS,
    }))
    .sort((a, b) => a.returnsAt - b.returnsAt);

  // ---- LANDED: the resolver's own landing records, newest first. ----
  const landed: ExpeditionLanding[] = [...(state.expeditionLandings ?? [])].reverse();

  // ---- WORKING: every queue with a timer on it. ----
  const working: CoWorkRow[] = [];

  for (const j of state.studies ?? []) {
    working.push({
      kind: "study",
      id: j.id,
      studyKind: j.kind,
      startedAt: j.startedAt,
      readyAt: j.startedAt + j.durationMs,
      door: DOOR_LAB,
    });
  }
  for (const j of state.researchJobs ?? []) {
    if (j.status !== "researching") continue;
    working.push({
      kind: "research",
      id: j.id,
      techId: j.techId,
      startedAt: j.startedAt,
      readyAt: j.startedAt + j.durationMs - (j.timeTokenMs ?? 0),
      door: DOOR_LAB,
    });
  }
  for (const [familyId, b] of Object.entries(state.armoryBuilds ?? {})) {
    if (!b) continue;
    working.push({
      kind: "armory",
      id: familyId,
      familyId,
      toTier: b.targetTier,
      startedAt: b.startedAt,
      readyAt: b.doneAt - (b.timeTokenMs ?? 0),
      door: DOOR_ARMORY,
    });
  }
  for (const j of state.production?.jobs ?? []) {
    working.push({
      kind: "production",
      id: j.id,
      name: j.name,
      startedAt: j.startedAt,
      readyAt: j.readyAt,
      door: DOOR_ARMORY,
    });
  }
  for (const b of state.worldMap?.shipyard?.queue ?? []) {
    working.push({
      kind: "ship-personal",
      id: b.id,
      shipClass: b.shipClass,
      shipRace: b.raceId,
      startedAt: b.startedAt,
      readyAt: b.doneAt,
      door: { scroll: "cradle-shipyard" },
    });
  }
  const alliance = allianceOf(state, state.gameId ?? "");
  for (const b of alliance?.shipyard?.queue ?? []) {
    working.push({
      kind: "ship-alliance",
      id: b.id,
      shipClass: b.shipClass,
      shipRace: b.raceId,
      startedAt: b.startedAt,
      readyAt: b.doneAt,
      door: { tab: "alliance" },
    });
  }
  for (const [buildingId, job] of Object.entries(state.buildingTiers?.builds ?? {})) {
    if (!job) continue;
    working.push({
      kind: "tier",
      id: buildingId,
      buildingId,
      toTier: job.toTier,
      startedAt: job.startedAt,
      readyAt: job.startedAt + job.durationMs,
      door: { scroll: `tier-card-${buildingId}` },
    });
  }
  if (state.programDeploy) {
    working.push({
      kind: "deploy",
      id: `deploy-${state.programDeploy.domain}`,
      domainId: state.programDeploy.domain,
      startedAt: state.programDeploy.startedAt,
      readyAt: state.programDeploy.startedAt + state.programDeploy.durationMs,
      door: DOOR_EXPEDITIONS,
    });
  }
  working.sort((a, b) => a.readyAt - b.readyAt);

  // ---- IDLE: the queues standing empty say so. ----
  const idle: CoIdleKind[] = [];
  const hasKind = (k: CoWorkKind) => working.some((w) => w.kind === k);
  if (!hasKind("study") && !hasKind("research")) idle.push("research");
  if (!hasKind("armory")) idle.push("armory");
  if (!hasKind("production")) idle.push("production");
  if (!hasKind("ship-personal") && !hasKind("ship-alliance")) idle.push("ships");
  if (!hasKind("tier")) idle.push("tiers");

  // ---- WAITING: the balance that waits for the owner's hand. ----
  const unclaimed = Math.floor(state.unclaimedRewards ?? 0);
  const waiting = unclaimed > 0 ? { embers: unclaimed, count: waitingRewardCount(state) } : null;

  // ---- MOVING: raids and fights in flight, one line each. ----
  const moving: CoMovingRow[] = [];
  for (const r of state.worldMap?.raids ?? []) {
    if (r.status === "done") continue;
    moving.push({
      kind: "raid",
      id: r.id,
      name: r.targetOwnerName,
      phase: r.status,
      purpose: r.purpose,
      heroName: r.heroName,
      etaAt:
        r.status === "in_transit" ? r.landsAt
        : r.status === "returning" ? r.returnedAt
        : r.status === "working" ? r.workEndsAt
        : undefined,
      door: { tab: "world" },
    });
  }
  for (const b of state.battles ?? []) {
    if (b.status !== "active") continue;
    moving.push({
      kind: "battle",
      id: b.id,
      name: b.zoneName,
      otherName: b.defender?.colonyName,
      phase: b.status,
      etaAt: b.startedAt + b.durationMs,
      door: { tab: "battles" },
    });
  }

  return {
    out,
    landed,
    working,
    idle,
    waiting,
    moving,
    counts: {
      out: out.length,
      landed: landed.length,
      working: working.length,
      moving: moving.length,
      waiting: waiting !== null,
    },
  };
}
