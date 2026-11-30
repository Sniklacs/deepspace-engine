// OPS PLANET PALETTE (owner, Nov 30 2026 — Amendment #1, the headline
// of the Operations reshape): "for every planet is their different
// colors when it's torn open. That's the main thing."
//
// The Operations Rip used to wear ONE shared painting for all six
// worlds. Now the torn stage is graded per planet: the colony ground,
// the peeled planet-skin slabs, the tear's glow and the traces all take
// the palette of the world the room stands on. The palette itself is
// NOT invented here — it is the system view's own per-race planet
// palette (game/system-view.ts RACE_PALETTES: core / mid / dark / rim),
// read through the established planetDefById call, so the torn planet
// in Operations is the same planet the system map draws, in the same
// colors. Per-planet Operations PAINTINGS remain an owed art item —
// this module is the grade that stands until they are drawn.
//
// Pure: no I/O, no clock. The world is the deployment's own
// (WORLD_CONFIG_PUBLIC.worldId — each world build is baked for its
// planet), exactly as the room's atlas already keys off it.
import { planetDefById, type PlanetPalette } from "./system-view";
import { WORLD_CONFIG_PUBLIC } from "./world-config";

export type { PlanetPalette };

/** The torn-stage colors for one world: the planet's own palette plus
 *  the derived rgba strings the stage's blends and glows paint with. */
export interface OpsPlanetColors {
  palette: PlanetPalette;
  /** rgba() of the palette color at the given alpha (0..1). */
  rgba: (hex: string, alpha: number) => string;
  /** The mid-tone as a translucent wash — the ground grade. */
  groundWash: string;
  /** The dark tone as a translucent wash — the tear's depth grade. */
  depthWash: string;
  /** The rim tone as a soft glow — the light leaking from the tear. */
  tearGlow: string;
  /** The core tone at trace alpha — the roads in the planet's light. */
  traceStroke: string;
  /** The rim tone in the coverage sweep that washes the tear. */
  sweepWash: string;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(v, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbaOf(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

const FALLBACK: PlanetPalette = { core: "#e2e8f0", mid: "#64748b", dark: "#1e293b", rim: "#94a3b8" };

/** The palette of the world this room stands on (the deployment's own
 *  world by default). Falls back to slate for an unknown world id —
 *  the same fallback the system view keeps. */
export function opsPlanetColors(worldId: string = WORLD_CONFIG_PUBLIC.worldId): OpsPlanetColors {
  const palette = planetDefById(worldId, worldId)?.palette ?? FALLBACK;
  return {
    palette,
    rgba: rgbaOf,
    groundWash: rgbaOf(palette.mid, 0.3),
    depthWash: rgbaOf(palette.dark, 0.42),
    tearGlow: rgbaOf(palette.rim, 0.16),
    traceStroke: rgbaOf(palette.core, 0.55),
    sweepWash: rgbaOf(palette.rim, 0.1),
  };
}
