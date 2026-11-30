// census.ts — THE WORLD CENSUS (cross-world raid infrastructure, step 3:
// target discovery — owner, Nov 3 2026: "probe a world, a planet, and then
// raid that planet" is the game's whole point).
//
// A world answers ONE question about ITSELF: "who is here?" The answer is
// the census — every real colony on the world, at probe grade:
//
//   • gameId        — the colony's real id on its own server (a raid target)
//   • colonyName    — the holder's name (presence)
//   • race, status  — active / abandoned, by the game's own 30-day rule
//   • position      — where the colony stands on its world's globe
//   • defenses      — PUBLIC by owner law: fielded turrets + held bunkers
//   • defenseLevel  — PUBLIC by the same law (Wave 5 wiring, Nov 9 2026):
//     the colony's Defense Systems LEVEL — the number that gates which
//     defenses it may field. Defenses are public; a level is a defense
//     fact, never a store, never a headcount.
//
// The census NEVER carries:
//   • the depot or any stores (the depot is the holder's alone)
//   • troop headcounts or any strength number (satellite honesty:
//     presence yes, headcount never — the owner's standing law)
//
// Transport: POST /api/world-census { secret } → { ok, census }, guarded
// by the same shared-secret seam as the raid posts (server-registry's
// raidSharedSecret on the way out; the endpoint checks it on the way in).
// The probing server fetches it at probe-collect time (raid-delivery's
// fetchWorldCensus) and files the result into the prober's world map
// (worldmap's learnColoniesFromCensus) — that write is what makes a
// probed colony a valid raid target.

import type { GameState, RaceId } from "./types";
import { showcaseOf, type ColonyShowcase } from "./cosmetic-art";
import type { AccountSaves } from "./store";
import { currentHomeGlobePosition, siteTier } from "./globe-layers";
import { isAbandoned } from "./worldmap";
import { defenseSystemsLevel } from "./research";
import { ZONES } from "./zones";

/** Public defense summary of one colony — hardware a satellite may
 *  truthfully report. Counts of DEFENSES (public), never of troops. */
export interface ColonyDefenseSummary {
  /** Fielded player turrets (Armory packs deployed), by kind. */
  turrets: { kind: string; count: number }[];
  /** Total fielded player turrets. */
  turretTotal: number;
  /** Beachhead bunkers this colony holds on its home front. */
  bunkersHeld: number;
  /** Emplaced bunker kit (satellite-visible outside defenses), by kind,
   *  across the bunkers this colony holds. */
  bunkerKit: { kind: string; count: number }[];
}

/** One real colony, as its own world reports it. */
export interface CensusColony {
  /** The colony's real id on its own server (its save's gameId). */
  gameId: string;
  colonyName: string;
  race: RaceId;
  status: "active" | "abandoned";
  /** Where the colony stands on its world's globe. */
  position: { lat: number; lon: number };
  defenses: ColonyDefenseSummary;
  /** Defense Systems level (0–5) — PUBLIC (see header): it gates the
   *  defenses above, and hive template scaling (Q10A) reads it for
   *  allied members. A level only — never stores, never headcounts. */
  defenseLevel: number;
  /** SKIN SHOW (Nov 15 2026): the colony's SHOWCASE — the cosmetic ids
   *  it has EQUIPPED in the three visitor-visible slots (facade,
   *  banner, leader garb), so a visitor's colony card can dress the
   *  face they are looking at. Pure looks by construction: ids of
   *  appearance pieces, no store, no strength, no headcount — the
   *  same public-by-law family as the defenses above. Optional: a
   *  colony showing nothing equipped omits it, and an older world
   *  answering without it still reads clean. */
  showcase?: ColonyShowcase;
}

/** One enterable SITE on the answering world, as its own census
 *  reports it (owner, Nov 13 2026: "that's all gotta be in the probe
 *  information"). A site is a PLACE, not a headcount: its zone id
 *  (the site ground's own key), its name, and its tier (siteTier —
 *  globe-layers' one truth). Nothing about who works it, what its
 *  pool holds, or what remains to mine ever crosses — satellite
 *  honesty: places yes, stores and headcounts never. */
export interface CensusSite {
  zoneId: string;
  name: string;
  tier: 1 | 2 | 3;
}

/** A world's full answer to "who is here?" */
export interface WorldCensus {
  worldId: string;
  takenAt: number;
  /** Distinct holders (accounts) with a founded colony on this world.
   *  A count OF the census list's holders — the only aggregate that
   *  crosses the wire; no per-holder data beyond the colonies listed. */
  holderCount: number;
  colonies: CensusColony[];
  /** The world's enterable sites (Nov 13 2026). Optional on the wire
   *  so an older world answering without them still reads clean —
   *  its prober simply charts no sites. */
  sites?: CensusSite[];
}

/** The answering world's site list: the standing zone catalog read
 *  at census grade — every zone a visitor may enter, tiered by
 *  siteTier, Tier 1 first (the relic-dust ground a visitor flies
 *  for), then by name. Pure and deterministic: the same world
 *  answers the same list until its catalog changes. */
export function censusSites(): CensusSite[] {
  return ZONES
    .map((z) => ({ zoneId: z.id, name: z.name, tier: siteTier(z.risk) as 1 | 2 | 3 }))
    .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
}

/** This server's own world id (same env + default as /api/health). */
export function ownWorldId(): string {
  if (typeof process !== "undefined" && process.env?.WORLD_ID) {
    return process.env.WORLD_ID;
  }
  return "watchers-beta";
}

/** The freshest activity stamp a save carries. `worldMap.lastActive` is
 *  the design's abandonment clock, but nothing stamps it after world-map
 *  creation (field-logged Nov 3 2026) — `lastTick` advances every time
 *  the colony's own engine runs, so the honest read is the max of both. */
export function lastActivityOf(state: GameState): number {
  const wmActive = state.worldMap?.lastActive ?? 0;
  return Math.max(wmActive, state.lastTick ?? 0, state.createdAt ?? 0);
}

/** Public defenses of one colony, read from its own save. */
export function defenseSummaryOf(state: GameState, gameId: string): ColonyDefenseSummary {
  const byKind = new Map<string, number>();
  let turretTotal = 0;
  for (const t of state.turretPacks?.fielded ?? []) {
    byKind.set(t.kind, (byKind.get(t.kind) ?? 0) + 1);
    turretTotal += 1;
  }
  let bunkersHeld = 0;
  const kitByKind = new Map<string, number>();
  for (const bh of state.beachheads ?? []) {
    for (const b of bh.bunkers ?? []) {
      if (b.controller?.colonyId !== gameId) continue;
      bunkersHeld += 1;
      for (const kit of b.emplaced ?? []) {
        kitByKind.set(kit.kind, (kitByKind.get(kit.kind) ?? 0) + 1);
      }
    }
  }
  const list = (m: Map<string, number>) =>
    [...m.entries()]
      .map(([kind, count]) => ({ kind, count }))
      .sort((a, b) => a.kind.localeCompare(b.kind));
  return {
    turrets: list(byKind),
    turretTotal,
    bunkersHeld,
    bunkerKit: list(kitByKind),
  };
}

/** One colony's census entry, or null when the save is not a founded
 *  colony yet (no race chosen — nothing stands on the world to find). */
export function censusColonyOf(gameId: string, state: GameState, now: number): CensusColony | null {
  if (!state || typeof state !== "object") return null;
  if (!state.race) return null;
  return {
    gameId,
    colonyName: state.playerName,
    race: state.race,
    status: isAbandoned(lastActivityOf(state), now) ? "abandoned" : "active",
    position: currentHomeGlobePosition(state),
    defenses: defenseSummaryOf(state, gameId),
    defenseLevel: defenseSystemsLevel(state.techsResearched ?? []),
    // SKIN SHOW: the showcase key stands ONLY when the colony shows
    // something — an undressed colony's entry carries exactly the
    // fields it always carried (the honesty pin below holds).
    ...(showcaseOf(state.entitlements) ? { showcase: showcaseOf(state.entitlements) } : {}),
  };
}

/** Build a world's census from all of its saves. Pure over the saves —
 *  the endpoint and the same-world probe path both call this. */
export function buildWorldCensus(
  all: Array<{ accountId: string; saves: AccountSaves }>,
  worldId: string,
  now: number,
): WorldCensus {
  const colonies: CensusColony[] = [];
  const holders = new Set<string>();
  for (const { accountId, saves } of all) {
    const games = (saves as AccountSaves)?.games ?? {};
    for (const [key, st] of Object.entries(games)) {
      const state = st as GameState;
      const gameId = state?.gameId || key;
      const entry = censusColonyOf(gameId, state, now);
      if (!entry) continue;
      colonies.push(entry);
      holders.add(accountId);
    }
  }
  colonies.sort((a, b) => a.gameId.localeCompare(b.gameId));
  return { worldId, takenAt: now, holderCount: holders.size, colonies, sites: censusSites() };
}

/** Keys that must NEVER appear anywhere in a census payload: stores,
 *  depot-adjacent fields, loot, and every strength/headcount signal.
 *  The endpoint builds clean by construction; the fetching side runs
 *  this check too and treats a dirty answer as no answer (fail closed). */
const FORBIDDEN_CENSUS_KEYS = new Set([
  "resources", "supplies", "embers", "chipsets", "alloys", "mats",
  "plasma", "warplate", "gas", "battery", "medkit", "mechkit",
  "armorkit", "skmech", "hazmat", "shots", "insight", "codices",
  "loot", "lootObserved", "depot", "approxTroops", "reverb",
  "troops", "roster", "garrison",
]);

export function censusIsClean(payload: unknown): boolean {
  if (Array.isArray(payload)) return payload.every(censusIsClean);
  if (payload && typeof payload === "object") {
    for (const [k, v] of Object.entries(payload)) {
      if (FORBIDDEN_CENSUS_KEYS.has(k)) return false;
      if (!censusIsClean(v)) return false;
    }
  }
  return true;
}

/** Minimal shape check for a census answer crossing the wire. */
export function isWorldCensus(x: unknown): x is WorldCensus {
  if (!x || typeof x !== "object") return false;
  const c = x as WorldCensus;
  return (
    typeof c.worldId === "string" &&
    typeof c.takenAt === "number" &&
    typeof c.holderCount === "number" &&
    Array.isArray(c.colonies) &&
    c.colonies.every(
      (col) =>
        col &&
        typeof col.gameId === "string" &&
        typeof col.colonyName === "string" &&
        typeof col.status === "string" &&
        !!col.position &&
        typeof col.position.lat === "number" &&
        typeof col.position.lon === "number" &&
        !!col.defenses,
    ) &&
    (c.sites === undefined ||
      (Array.isArray(c.sites) &&
        c.sites.every(
          (s) =>
            s &&
            typeof s.zoneId === "string" &&
            typeof s.name === "string" &&
            (s.tier === 1 || s.tier === 2 || s.tier === 3),
        )))
  );
}
