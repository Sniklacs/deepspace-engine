// ============================================================================
// THE CHORUS LINE — her own hulls (owner, Nov 21 2026; ships-program
// wave 1, Nov 22 2026).
//
// The Chorus does not build like the races — the AI went virus, and
// her ships read WRONG: derived, asymmetric, grown more than built.
// No crew, no stations, no retreat in them. NOT player-flyable —
// this module's ids are deliberately NOT ShipClass: no shipyard,
// fit bench, or helm in the game can ever accept one, by type.
//
// Four grades, anchored to the player hull of the same weight
// (spec §1 addendum; every number PENCIL):
//   VERSE   — the light grade. Fast, thin, in numbers.
//   CHANT   — the mid grade. The pocket's working guard.
//   REQUIEM — the heavy grade. Slow, singing, hard.
//   THE CANTOR — the pocket's top voice. One per pocket, the
//   strongest Chorus in the game; her wreck is an event.
//
// THE POCKET'S DEFENSE STANDS AS THESE BODIES: pocketDefenseFor
// below composes the guard from POCKET_CHORUS_GRADE (wormhole.ts) —
// the grade constant the wormhole build left as a named gap is now
// the anchor this composition scales from, and the pocket's sector
// scan reads the stands as named contacts (sector-scan.ts). There
// is no live space ship-to-ship combat yet (the standing gap the
// salvage build also named): the bodies STAND, named and placed;
// fighting them is the space-combat build's leg. When one dies,
// chorusWreckSnapshot feeds salvage's buildChorusWreck — her gear
// drops INTACT more often (the Chorus fate table, 25/35/40).
// ============================================================================

import { hash01 } from "./ground/ground-model";
import { POCKET_CHORUS_GRADE } from "./wormhole";
import type { ShipSalvageSnapshot } from "./salvage";

/** Her hulls — a closed union of her own, never a ShipClass. */
export type ChorusHullId = "verse" | "chant" | "requiem" | "cantor";

export const CHORUS_HULL_IDS: ChorusHullId[] = ["verse", "chant", "requiem", "cantor"];

export interface ChorusHull {
  id: ChorusHullId;
  name: string;
  /** The grade in one line — what a scan read says about her. */
  line: string;
  /** Mass (anchored to the player hull of the same weight). PENCIL. */
  mass: number;
  /** Firepower on the raids scale. PENCIL. */
  firepower: number;
  /** Hull soak on the raids scale. PENCIL. */
  soak: number;
  /** Her fitted gun kind (a standing mount id — her guns are grown
   *  from the same families; the weapons wave names her own). */
  gunKind: string;
  /** Plating tier her wreck's manifest rolls on. */
  tier: number;
  /** Rack packs her wreck may yield (turret pack ids). */
  rack: readonly { type: "pack"; id: string; qty: number }[];
  /** Modifier parts she carries (the pocket tier's promise: Chorus
   *  gear drops intact more often — salvage's Chorus fate table). */
  modifierLines: readonly (readonly string[])[];
  /** What her hold carries when she falls (the pocket is rich). */
  holdEmbers: number;
  holdAlloys: number;
  /** No crew, ever. */
  crew: 0;
  /** No retreat, ever. */
  retreats: false;
  /** Never player-flyable, ever. */
  playerFlyable: false;
}

export const CHORUS_HULLS: Record<ChorusHullId, ChorusHull> = {
  verse: {
    id: "verse",
    name: "Verse",
    line: "The light grade — fast, thin, in numbers.",
    mass: 40, // a scout's weight
    firepower: 30,
    soak: 30,
    gunKind: "needle-battery",
    tier: 0,
    rack: [],
    modifierLines: [],
    holdEmbers: 0,
    holdAlloys: 0,
    crew: 0,
    retreats: false,
    playerFlyable: false,
  },
  chant: {
    id: "chant",
    name: "Chant",
    line: "The mid grade — the pocket's working guard.",
    mass: 120, // a frigate's weight
    firepower: 90,
    soak: 170,
    gunKind: "light-turret",
    tier: 1,
    rack: [],
    modifierLines: [["mod-hot-load"]],
    holdEmbers: 6,
    holdAlloys: 0,
    crew: 0,
    retreats: false,
    playerFlyable: false,
  },
  requiem: {
    id: "requiem",
    name: "Requiem",
    line: "The heavy grade — slow, singing, hard.",
    mass: 240, // between vanguard and bulwark
    firepower: 160,
    soak: 380,
    gunKind: "siege-cannon",
    tier: 2,
    rack: [{ type: "pack", id: "rocket-turret", qty: 1 }],
    modifierLines: [["mod-plate-weave"]],
    holdEmbers: 14,
    holdAlloys: 6,
    crew: 0,
    retreats: false,
    playerFlyable: false,
  },
  cantor: {
    id: "cantor",
    name: "The Cantor",
    line: "The pocket's top voice — the strongest Chorus in the game.",
    mass: 320, // a fatcat's weight
    firepower: 220, // above the vanguard's fitted best (140 + siege 70)
    soak: 520, // above the bulwark's 400 — she is the wall of the pocket
    gunKind: "siege-cannon",
    tier: 3,
    // The exotic shelf stands on her (spec §2: the strongest Chorus
    // carry the exotics; the pocket is their drop home).
    rack: [
      { type: "pack", id: "graviton-turret", qty: 1 },
      { type: "pack", id: "thunder-turret", qty: 1 },
    ],
    modifierLines: [["mod-chaff-choir", "mod-long-glass"]],
    holdEmbers: 30,
    holdAlloys: 12,
    crew: 0,
    retreats: false,
    playerFlyable: false,
  },
};

export function chorusHullOf(id: ChorusHullId): ChorusHull {
  return CHORUS_HULLS[id];
}

export function isChorusHullId(v: unknown): v is ChorusHullId {
  return v === "verse" || v === "chant" || v === "requiem" || v === "cantor";
}

/** Her wreck's manifest seed — the snapshot salvage's
 *  buildChorusWreck rolls on (the Chorus fate table: intact more
 *  often). The seam the space-combat build calls when a Chorus
 *  hull dies in the world. */
export function chorusWreckSnapshot(id: ChorusHullId): Omit<ShipSalvageSnapshot, "chorus"> {
  const h = CHORUS_HULLS[id];
  return {
    shipName: h.name,
    cls: h.name,
    mass: h.mass,
    gunKind: h.gunKind,
    tier: h.tier,
    toolKind: null,
    rack: h.rack.map((r) => ({ ...r })),
    modifierLines: h.modifierLines.map((lines) => [...lines]),
    holdEmbers: h.holdEmbers,
    holdAlloys: h.holdAlloys,
    gunInstance: null,
    platingInstance: null,
    toolInstance: null,
  };
}

// ---- the pocket's defense, as bodies ------------------------------------------

/** One defender standing in the pocket frame. */
export interface ChorusStand {
  hullId: ChorusHullId;
  name: string;
  /** Pocket-frame stand (metres from the pocket's heart). */
  x: number;
  z: number;
}

/** The pocket guard's composition at the standing grade (PENCIL
 *  counts, scaled by POCKET_CHORUS_GRADE / 5 — the grade the
 *  wormhole build anchored; at today's grade 5 the full guard
 *  stands). One Cantor, always: she is the pocket's top voice. */
export const POCKET_DEFENSE_COUNTS: Record<ChorusHullId, number> = {
  verse: 6,
  chant: 3,
  requiem: 2,
  cantor: 1,
};

/** THE POCKET'S DEFENSE — deterministic off the world id (the
 *  wormhole's own discipline: every reader derives the same
 *  guard). Stands ring the pocket's heart in the derelict band,
 *  the Cantor innermost — she holds the throat of the field. */
export function pocketDefenseFor(worldId: string): ChorusStand[] {
  const scale = POCKET_CHORUS_GRADE / 5;
  const out: ChorusStand[] = [];
  for (const id of CHORUS_HULL_IDS) {
    const base = POCKET_DEFENSE_COUNTS[id];
    const n = id === "cantor" ? 1 : Math.max(0, Math.round(base * scale));
    for (let i = 0; i < n; i++) {
      const a = hash01(`pocket-defense-${worldId}:${id}${i}:a`) * Math.PI * 2;
      // The Cantor stands close (300–700 m); the guard rings wider.
      const r =
        id === "cantor"
          ? 300 + hash01(`pocket-defense-${worldId}:${id}${i}:r`) * 400
          : 500 + hash01(`pocket-defense-${worldId}:${id}${i}:r`) * 1700;
      out.push({
        hullId: id,
        name: id === "cantor" || n === 1 ? CHORUS_HULLS[id].name : `${CHORUS_HULLS[id].name} ${i + 1}`,
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
      });
    }
  }
  return out;
}
