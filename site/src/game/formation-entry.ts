// FORMATION ENTRY — the saved plan drives the real entry (Ground-Truth
// Wave 2, workstream 1: OPEN FORMATION BUILDER + ENTRY TIMERS +
// TRAVELING REINFORCEMENTS).
//
// What was missing before this module: the Builder saved a plan
// (formations.ts FormationPlan — groups, roles, entry timers) and the
// drive preview played it back, but nothing CONSUMED the plan when a
// force actually took the field — staging fell back to doctrine
// defaults (deploy-loadout assignVectors). This module is the consumer:
//
//   • placedUnitsFromPlan turns picks + the saved plan into the battle
//     scene's PlacedUnit[]: a unit fields under its plan group's role
//     (vector) and on its plan group's clock — the arrangement the
//     player laid out IS the formation that launches.
//   • ENTRY IS TRAVEL, never teleport (standing law: reinforcements
//     travel real distance at real speed). A group musters on the south
//     edge (the battle scene's staging line) and MARCHES to the spot
//     the player laid for it. Its effective entry clock is therefore
//     max(enterAtS, travel time from the muster line to its laid
//     position at ENTRY_MARCH_SPEED) — a deep-laid group on an early
//     timer still arrives late, because the ground is real. A group
//     whose timer has not fired, or whose march has not finished, is
//     NOT on the field and does not fight (the scene's staging state
//     already enforces exactly that: units enter at enterAtS).
//   • entrySchedule / entryProgress are the muster read the UI renders
//     with the shared ProgressBar: when the first group is live, when
//     the whole formation is live, and how far along the entry runs at
//     any battle-clock second. Nothing is live before its clock.
//
// Pure module: no state, no UI, no Math.random.
import type { FormationPlan, FormationPlanGroup } from "./formations";
import { doctrineEnterAtS } from "./formation-plan";
import { TROOP_TYPES, type TroopType } from "./war/troops";
import { WORLD_H } from "./war/battle-scene-model";
import type { DeploymentPick, PlacedUnit } from "./war/deploy-loadout";
import { squadCommandsForGroup } from "./war/squad-commands";
import { WOUNDED_ENTRY_HEALTH01 } from "./war/wounds";

/** The muster line: where every group starts, on the player's own south
 *  edge — the same staging line the drive preview uses
 *  (formation-plan.ts STAGE_Y). */
export const MUSTER_Y = WORLD_H - 0.1;

/** March speed across the field, in world units per battle-clock
 *  second. PROVISIONAL calibration (the war layer's standing rule:
 *  numbers here are tuning, never contracts) — at 1.5 world units of
 *  field, a full-depth march is ~19 s of battle clock. */
export const ENTRY_MARCH_SPEED = 0.08;

/** Seconds for a group to travel from the muster line to its laid
 *  position. Straight-line distance at ENTRY_MARCH_SPEED. */
export function groupTravelS(g: Pick<FormationPlanGroup, "x" | "y">): number {
  // The group musters on its own lane at the south edge, so the march
  // is the depth distance from the muster line to its laid position.
  const dist = Math.max(0, MUSTER_Y - g.y);
  return Math.ceil(dist / ENTRY_MARCH_SPEED);
}

/** The battle-clock second a plan group is actually LIVE on the field:
 *  its saved entry timer, or whenever its march from the muster line
 *  finishes — whichever is later. Before this second it does not fight. */
export function groupLiveAtS(g: FormationPlanGroup): number {
  return Math.max(Math.max(0, Math.trunc(g.enterAtS) || 0), groupTravelS(g));
}

/** Expand picks into per-unit shells in TROOP_TYPES order (the same
 *  deterministic expansion assignVectors performs: whole members first,
 *  the wounded at the back of each pick at WOUNDED_ENTRY_HEALTH01). */
function expandPicks(picks: DeploymentPick[]): { type: TroopType; tier: PlacedUnit["tier"]; rank?: number; hp01?: number }[] {
  const out: { type: TroopType; tier: PlacedUnit["tier"]; rank?: number; hp01?: number }[] = [];
  const byType = new Map<TroopType, DeploymentPick[]>();
  for (const p of picks) {
    const list = byType.get(p.type) ?? [];
    list.push(p);
    byType.set(p.type, list);
  }
  for (const t of TROOP_TYPES) {
    for (const p of byType.get(t) ?? []) {
      const count = Math.max(0, Math.trunc(p.count) || 0);
      const wounded = Math.max(0, Math.min(Math.trunc(p.wounded ?? 0) || 0, count));
      for (let i = 0; i < count; i++) {
        out.push({ type: t, tier: p.tier, rank: p.rank, hp01: i >= count - wounded ? WOUNDED_ENTRY_HEALTH01 : 1 });
      }
    }
  }
  return out;
}

/**
 * Place a force by its SAVED PLAN (the launch path for Piece 1: "can
 * launch with it"). Units are drawn per troop type in plan-group order:
 * each group claims up to its `count` of that type, and its units field
 * under the group's role at the group's effective live clock
 * (groupLiveAtS — timer + real travel). RESERVE groups ride on-call,
 * like doctrine reserves. Units the plan does not claim (the plan
 * fields fewer than the force carries) fall back to doctrine for their
 * type/role, so a stale or partial plan never strands troops at home.
 * Plan groups claiming more than the force carries are trimmed to what
 * exists — the plan is an arrangement, not a conjuring trick.
 */
export function placedUnitsFromPlan(plan: FormationPlan, picks: DeploymentPick[]): PlacedUnit[] {
  const pool = expandPicks(picks);
  const placed: PlacedUnit[] = [];
  const used = new Array(pool.length).fill(false);
  const take = (type: TroopType, n: number): number[] => {
    const idx: number[] = [];
    for (let i = 0; i < pool.length && idx.length < n; i++) {
      if (!used[i] && pool[i].type === type) {
        used[i] = true;
        idx.push(i);
      }
    }
    return idx;
  };
  for (const g of plan.groups ?? []) {
    const want = Math.max(0, Math.trunc(g.count) || 0);
    if (want === 0) continue;
    // The group's designed commands (Hans, Nov 25 2026) ride onto
    // every unit the group fields: "Target Wardens" saved in the
    // Formation Room is the order the squad fights under.
    const commands = squadCommandsForGroup(g);
    for (const i of take(g.type, want)) {
      placed.push({
        ...pool[i],
        vector: g.role,
        enterAtS: groupLiveAtS(g),
        ...(g.role === "RESERVE" ? { onCall: true } : {}),
        ...(commands.length ? { commands } : {}),
      });
    }
  }
  // Unclaimed remainder: doctrine seats (formation-plan's own clocks).
  for (let i = 0; i < pool.length; i++) {
    if (used[i]) continue;
    const u = pool[i];
    const role = u.type === "bulwark" ? "MAIN" : u.type === "reaver" ? "FLANK_LEFT" : "REAR";
    placed.push({ ...u, vector: role, enterAtS: doctrineEnterAtS(u.type, role) });
  }
  return placed;
}

// ============================================================================
// THE ENTRY SCHEDULE — the visible muster/entry timer's data (Piece 2).
// The UI renders this with the shared ProgressBar + percent + remaining
// text (Progress Bars law): a formation is entering from firstLiveAtS
// until fullyLiveAtS, and at any battle-clock second the schedule says
// how many groups/bodies are live and how many are still on their
// clocks or on the march. A group not yet live does not fight.
// ============================================================================

export interface EntrySchedule {
  /** Battle-clock second the first group is live. */
  firstLiveAtS: number;
  /** Battle-clock second the LAST group is live — entry complete. */
  fullyLiveAtS: number;
  /** Per-group live clocks, in plan order. */
  groups: { id: string; type: TroopType; count: number; liveAtS: number }[];
  totalBodies: number;
}

export function entrySchedule(plan: FormationPlan): EntrySchedule {
  const groups = (plan.groups ?? []).map((g) => ({
    id: g.id,
    type: g.type,
    count: Math.max(0, Math.trunc(g.count) || 0),
    liveAtS: groupLiveAtS(g),
  }));
  const totalBodies = groups.reduce((n, g) => n + g.count, 0);
  return {
    firstLiveAtS: groups.length ? Math.min(...groups.map((g) => g.liveAtS)) : 0,
    fullyLiveAtS: groups.length ? Math.max(...groups.map((g) => g.liveAtS)) : 0,
    groups,
    totalBodies,
  };
}

/** Entry progress at a battle-clock second: 0 before the first group is
 *  live, 1 once the whole formation is on the field. Bodies-weighted —
 *  the bar reads how much of the FORCE is live, not how many timers
 *  have fired. */
export function entryProgress(plan: FormationPlan, atS: number): {
  progress01: number;
  liveBodies: number;
  totalBodies: number;
  liveGroups: number;
  totalGroups: number;
  complete: boolean;
} {
  const s = entrySchedule(plan);
  const t = Math.max(0, atS);
  let liveBodies = 0;
  let liveGroups = 0;
  for (const g of s.groups) {
    if (t >= g.liveAtS) {
      liveBodies += g.count;
      liveGroups += 1;
    }
  }
  return {
    progress01: s.totalBodies > 0 ? liveBodies / s.totalBodies : 1,
    liveBodies,
    totalBodies: s.totalBodies,
    liveGroups,
    totalGroups: s.groups.length,
    complete: liveGroups === s.groups.length,
  };
}
