// ============================================================================
// WORMHOLE LEDGER — the world's wormhole truth, kept (owner,
// Nov 21 2026).
//
// The wormhole is a WORLD object: one cycle per world, and a
// pass by ANY player spends against the same budget. This
// module is her world file — the cycle's mutable truth (what's
// left of her, the phase her clock has reached) and the pocket
// field's shared wear — persisted by store.ts (loadWorldWormhole
// / transactWorldWormhole: Postgres singleton + fs fallback,
// the world_belts pattern line for line).
//
// THE READ OBEYS THE OWNER'S NO-NUMBERS LAW: the client read
// (wormholeReadFor) carries her class and her spots — the facts
// the gravimetric scan is allowed to know — and NEVER her
// remaining capacity, her spawn time, or her closing time.
// Those live in this file and in the pass judge, and nowhere
// else. A wormhole is figured out by flying her, not by
// reading a ledger.
// ============================================================================

import {
  generateCycle,
  WORMHOLE_DARK_MS,
  type WormholeClass,
  type WormholeCycle,
  type WormholeSpot,
} from "./wormhole";
import type { RockLife } from "./space-belts";

/** The world's whole wormhole file — one versioned document
 *  per world (a deployment IS one world, world-config.ts). */
export interface WorldWormholeFile {
  version: 1;
  cycle: WormholeCycle | null;
  /** The pocket field's shared wear (worked units per rock). */
  pocketLives: Record<string, RockLife>;
}

export function emptyWorldWormhole(): WorldWormholeFile {
  return { version: 1, cycle: null, pocketLives: {} };
}

// ---- sanitize (tolerant: anything untrue reads as absent) ---------------------

function saneNum(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function saneSpot(raw: unknown): WormholeSpot | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Number.isFinite(o.x as number) || !Number.isFinite(o.z as number)) return null;
  if (o.frame === "belt") {
    const beltIndex = Math.max(0, Math.min(2, Math.floor(saneNum(o.beltIndex))));
    return { frame: "belt", beltIndex, x: o.x as number, z: o.z as number };
  }
  if (o.frame === "planet") return { frame: "planet", x: o.x as number, z: o.z as number };
  return null;
}

function sanitizeCycle(raw: unknown): WormholeCycle | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const outside = saneSpot(o.outside);
  if (!outside) return null;
  if (o.phase !== "open" && o.phase !== "dark") return null;
  if (o.cls !== "Light" && o.cls !== "Heavy" && o.cls !== "Great") return null;
  const insideRaw = (o.inside ?? {}) as Record<string, unknown>;
  if (!Number.isFinite(insideRaw.x as number) || !Number.isFinite(insideRaw.z as number)) return null;
  return {
    cycleIndex: Math.max(0, Math.floor(saneNum(o.cycleIndex))),
    phase: o.phase,
    cls: o.cls as WormholeClass,
    capacityTotal: Math.max(0, saneNum(o.capacityTotal)),
    capacityLeft: Math.max(0, saneNum(o.capacityLeft)),
    spawnedAt: saneNum(o.spawnedAt),
    closesAt: saneNum(o.closesAt),
    darkUntil: saneNum(o.darkUntil),
    outside,
    inside: { x: insideRaw.x as number, z: insideRaw.z as number },
  };
}

export function normalizeWorldWormhole(raw: Partial<WorldWormholeFile> | null | undefined): WorldWormholeFile {
  const out = emptyWorldWormhole();
  out.cycle = sanitizeCycle(raw?.cycle);
  if (raw?.pocketLives && typeof raw.pocketLives === "object") {
    for (const [rockId, l] of Object.entries(raw.pocketLives)) {
      const worked = saneNum((l as RockLife | null)?.workedUnits);
      out.pocketLives[rockId] = { workedUnits: worked > 0 ? Math.floor(worked) : 0 };
    }
  }
  return out;
}

// ---- the clock (lazy settle — the ship-arrival pattern) ------------------------

/** Advance the cycle against the server clock: a life spent
 *  (timer) closes her; a dark run out respawns her at the next
 *  cycle's own moment, so a world nobody reads still cycles on
 *  schedule. Budget closes happen in judgePass, not here.
 *  Returns true when the file moved. */
export function settleWormhole(file: WorldWormholeFile, worldId: string, now: number): boolean {
  let moved = false;
  if (!file.cycle) {
    file.cycle = generateCycle(worldId, 0, now);
    return true;
  }
  for (let guard = 0; guard < 64; guard++) {
    const c = file.cycle;
    if (c.phase === "open" && now >= c.closesAt) {
      c.phase = "dark";
      c.darkUntil = c.closesAt + WORMHOLE_DARK_MS;
      c.capacityLeft = 0;
      moved = true;
      continue;
    }
    if (c.phase === "dark" && now >= c.darkUntil) {
      file.cycle = generateCycle(worldId, c.cycleIndex + 1, c.darkUntil);
      moved = true;
      continue;
    }
    break;
  }
  return moved;
}

// ---- the pass judge --------------------------------------------------------------

/** THE PASS (owner's corrected rule, Nov 21 2026): a pass is
 *  allowed whenever ANY capacity remains — there is no
 *  too-heavy refusal. The pass spends the ship's FULL mass;
 *  when the remainder hits zero or below she closes BEHIND
 *  that ship and the 12 h dark starts from the closing.
 *  Judged inside the world transaction: two ships racing her
 *  last pounds get exactly one verdict each, in order. */
export function judgePass(
  file: WorldWormholeFile,
  worldId: string,
  mass: number,
  now: number,
): { passed: boolean; closedBehind: boolean } {
  settleWormhole(file, worldId, now);
  const c = file.cycle;
  if (!c || c.phase !== "open" || c.capacityLeft <= 0) return { passed: false, closedBehind: false };
  c.capacityLeft -= Math.max(0, Math.round(mass));
  if (c.capacityLeft <= 0) {
    c.capacityLeft = 0;
    c.phase = "dark";
    c.darkUntil = now + WORMHOLE_DARK_MS;
    return { passed: true, closedBehind: true };
  }
  return { passed: true, closedBehind: false };
}

// ---- the pocket's wear -------------------------------------------------------------

/** Merge a pocket session's worked lives into the world file.
 *  MONOTONIC, the belt rule: a derelict's workedUnits only ever
 *  rises. Returns how many rocks moved. */
export function mergePocketLives(file: WorldWormholeFile, lives: Record<string, number>): number {
  let moved = 0;
  for (const [rockId, worked] of Object.entries(lives)) {
    const w = typeof worked === "number" && Number.isFinite(worked) && worked > 0 ? Math.floor(worked) : 0;
    if (w <= 0) continue;
    const cur = file.pocketLives[rockId]?.workedUnits ?? 0;
    if (w > cur) {
      file.pocketLives[rockId] = { workedUnits: w };
      moved++;
    }
  }
  return moved;
}

// ---- the read ------------------------------------------------------------------------

/** The wormhole as a client may read her: her class and her
 *  spots (the scan's allowed facts), the pocket's shared wear,
 *  and NOTHING else — no capacity, no clock. `open` is the
 *  phase's plain face: she is either there or gone. */
export interface WormholeRead {
  open: boolean;
  cls: WormholeClass | null;
  cycleIndex: number;
  outside: WormholeSpot | null;
  inside: { x: number; z: number } | null;
  pocketLives: Record<string, RockLife>;
}

export function wormholeReadFor(file: WorldWormholeFile): WormholeRead {
  const c = file.cycle;
  if (!c) {
    return { open: false, cls: null, cycleIndex: 0, outside: null, inside: null, pocketLives: file.pocketLives };
  }
  const open = c.phase === "open";
  return {
    open,
    cls: open ? c.cls : null,
    cycleIndex: c.cycleIndex,
    outside: open ? c.outside : null,
    inside: open ? c.inside : null,
    pocketLives: file.pocketLives,
  };
}
