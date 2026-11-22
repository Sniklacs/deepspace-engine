// ============================================================================
// THE TURNTABLE STAGE — pure math + art resolution (loadout-stage
// build, Nov 22 2026). Hans: "a ship loadout where you can spin the
// ship around and look at it and watch the module being put into it
// and the weapons and everything else" — EVE's fitting window is the
// named model.
//
// THE HONESTY RULE (the build's own law): the stage turns the art
// that EXISTS and names what is owed — it never fakes a view. The
// art inventory (LOADOUT-STAGE-CHECKPOINT.md) is thin: only the
// scout owns a five-angle cutout set, and hers is the GENERIC skin;
// every other standing role owns a side cutout; the Tender owns
// nothing at all. So the turntable works like the buggy's own
// renderer works (buggy-skins.ts / vehicles.ts buggyViewBlend — the
// standing pattern): real angle masters where they stand, the
// mirrored master for the far flank, a crossfade between neighbours
// as she turns. Where no cutout stands at all, her painted CARD
// (shipArtUrl) turns mirrored; where not even a card stands (the
// Tender, most races), the stage says so in words — art debt, named,
// never papered over with a programmer shape.
// ============================================================================

import { shipArtUrl, type ShipClass } from "./worldmap";

export type StageAngle = "front" | "frontside" | "side" | "backside" | "back";

/** Each angle master's bearing: 0 = facing the viewer, turning
 *  clockwise (her port side comes round first). Bearings past 180
 *  read the mirrored master of (360 − bearing) — the buggy's trick. */
export const STAGE_ANGLE_BEARING: Record<StageAngle, number> = {
  front: 0,
  frontside: 45,
  side: 90,
  backside: 135,
  back: 180,
};

const ANGLE_ORDER: readonly StageAngle[] = ["front", "frontside", "side", "backside", "back"];

/** Roles that own a vehicles/ angle set on disk today (surveyed
 *  Nov 22 2026): the scout owns all five angles; the other standing
 *  roles own side only; the tender owns none. */
const VEHICLE_ANGLES: Record<ShipClass, readonly StageAngle[]> = {
  scout: ["front", "frontside", "side", "backside", "back"],
  herald: ["side"],
  frigate: ["side"],
  vanguard: ["side"],
  bulwark: ["side"],
  fatcat: ["side"],
  tender: [],
};

export interface StageArtSet {
  /** Unmirrored angle masters that exist for this hull. */
  angles: Partial<Record<StageAngle, string>>;
  /** Her painted card (opaque portrait), when a set exists. */
  card: string | null;
  /** The generic card, the last painted fallback. */
  genericCard: string | null;
  /** True when NO painted view of her exists at all — the stage
   *  names the debt instead of drawing a shape. */
  noArt: boolean;
}

/** Resolve every painted view of one hull that exists on disk. */
export function stageArtFor(race: string | null, cls: ShipClass): StageArtSet {
  const angles: Partial<Record<StageAngle, string>> = {};
  for (const a of VEHICLE_ANGLES[cls] ?? []) {
    angles[a] = `/art/vehicles/ship-${cls}-${a}.webp`;
  }
  const card = race ? shipArtUrl(race, cls) : null;
  const genericCard = cls !== "tender" ? `/art/ships/${cls}-v3.webp` : null;
  const noArt = Object.keys(angles).length === 0 && !card && !genericCard;
  return { angles, card, genericCard, noArt };
}

export interface StageLayer {
  src: string;
  /** 0..1 — the crossfade weight (layers sum to 1 when art stands). */
  opacity: number;
  /** The mirrored master (her other flank). */
  flip: boolean;
  /** Which angle master this layer is (mount anchors key off it). */
  angle: StageAngle | "card";
}

function normBearing(deg: number): number {
  const b = deg % 360;
  return b < 0 ? b + 360 : b;
}

/** The layers the stage shows at a bearing: one or two angle masters
 *  crossfaded by proximity, mirrored past the stern. With a single
 *  master (most roles), she turns on it — flipped on the far half.
 *  With none, the card turns the same way. Empty = no art stands. */
export function stageLayersFor(bearingDeg: number, art: StageArtSet): StageLayer[] {
  const bearing = normBearing(bearingDeg);
  const flip = bearing > 180;
  const half = flip ? 360 - bearing : bearing; // 0..180 — the masters' half
  const present = ANGLE_ORDER.filter((a) => art.angles[a]);
  if (present.length === 0) {
    const src = art.card ?? art.genericCard;
    return src ? [{ src, opacity: 1, flip, angle: "card" }] : [];
  }
  if (present.length === 1) {
    const a = present[0];
    return [{ src: art.angles[a]!, opacity: 1, flip, angle: a }];
  }
  // The two neighbouring masters around the half-bearing, weighted
  // by proximity (the buggy's blend, in stage words).
  let lo = present[0];
  let hi = present[present.length - 1];
  for (let i = 0; i < present.length - 1; i++) {
    const b0 = STAGE_ANGLE_BEARING[present[i]];
    const b1 = STAGE_ANGLE_BEARING[present[i + 1]];
    if (half >= b0 && half <= b1) {
      lo = present[i];
      hi = present[i + 1];
      break;
    }
  }
  const bLo = STAGE_ANGLE_BEARING[lo];
  const bHi = STAGE_ANGLE_BEARING[hi];
  const span = Math.max(1, bHi - bLo);
  const wHi = Math.max(0, Math.min(1, (half - bLo) / span));
  const layers: StageLayer[] = [];
  if (wHi < 1) layers.push({ src: art.angles[lo]!, opacity: 1 - wHi, flip, angle: lo });
  if (wHi > 0) layers.push({ src: art.angles[hi]!, opacity: wHi, flip, angle: hi });
  return layers;
}

/** The angle the stage is NEAREST at a bearing (mount anchors and
 *  the angle word read off it). */
export function stageAngleAt(bearingDeg: number, art: StageArtSet): StageAngle | "card" {
  const layers = stageLayersFor(bearingDeg, art);
  if (layers.length === 0) return "card";
  return layers.reduce((best, l) => (l.opacity > best.opacity ? l : best), layers[0]).angle;
}

/** Mount anchors on the stage, as fractions of the stage box
 *  (x: 0 = left, y: 0 = top), per angle family. The gun rides the
 *  fore mount, the tool module her dorsal works, the generator
 *  amidships. On a flipped layer, x mirrors (the component does
 *  1 − x). PENCILS — struck to the scout's real cutouts; other
 *  hulls read approximately until per-hull art lands. */
export const STAGE_MOUNTS: Record<StageAngle | "card", { gun: { x: number; y: number }; tool: { x: number; y: number }; shield: { x: number; y: number } }> = {
  front: { gun: { x: 0.5, y: 0.34 }, tool: { x: 0.68, y: 0.46 }, shield: { x: 0.5, y: 0.62 } },
  frontside: { gun: { x: 0.36, y: 0.3 }, tool: { x: 0.62, y: 0.38 }, shield: { x: 0.52, y: 0.58 } },
  side: { gun: { x: 0.28, y: 0.28 }, tool: { x: 0.6, y: 0.32 }, shield: { x: 0.52, y: 0.6 } },
  backside: { gun: { x: 0.62, y: 0.3 }, tool: { x: 0.4, y: 0.38 }, shield: { x: 0.48, y: 0.58 } },
  back: { gun: { x: 0.5, y: 0.36 }, tool: { x: 0.34, y: 0.46 }, shield: { x: 0.5, y: 0.6 } },
  card: { gun: { x: 0.3, y: 0.3 }, tool: { x: 0.62, y: 0.34 }, shield: { x: 0.52, y: 0.58 } },
};

/** The fitted turret's own art, in her race's skin (the battle
 *  units' turret cutouts — a fitted turret reads as a turret). */
export function stageTurretArt(race: string | null, angle: StageAngle | "card"): string {
  const r = race ?? "draconians";
  const view = angle === "front" ? "front" : angle === "back" ? "back" : "side";
  return `/art/battle/units/${r}/turret-${view}.webp`;
}

/** The armor kind's read on the hull: a tint wash + the plain word.
 *  Plate is the bare skin — no wash, no word beyond her name. */
export function stageArmorTint(kind: string): { wash: string | null } {
  switch (kind) {
    case "ablative":
      return { wash: "rgba(251, 146, 60, 0.20)" };
    case "reactive":
      return { wash: "rgba(250, 204, 21, 0.16)" };
    default:
      return { wash: null };
  }
}
