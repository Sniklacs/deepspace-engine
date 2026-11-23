// ============================================================================
// BUGGY SKINS — the Doom Buggy's painted body (ART FIRST, owner law:
// artwork leads; programmer shapes are scaffolding, never a finish).
//
// The buggy wears REAL PAINTED ART (public/art/vehicles/), five
// painted masters of the one machine — gunmetal plate, ember lights,
// the cage, the pintle gun, the pack rack astern:
//   · back      — the chase view: what you see driving behind it, and
//                 what your own third-person camera wears all day.
//   · backside  — the rear three-quarter: her tail and one flank.
//   · side      — the profile: the long read across a field.
//   · frontside — the front three-quarter: her nose and one flank.
//   · front     — the oncoming view: the nose, the bull bar, the
//                 lights — what a man on foot sees deciding to move.
// The five masters stand every 45° around the machine; the mirrored
// masters cover the other flank, and the render crossfades between
// neighbours so a turn MELTS instead of snapping (THE SMOOTH TURN,
// owner Nov 10 2026 — vehicles.ts buggyViewBlend owns the bearing
// math; every painted profile in the set points its NOSE LEFT, the
// flip truth lives with that math). This module only owns the art
// and its load, the hero-skins.ts pattern exactly: async, cached,
// null on failure (the caller falls back — a missing skin never
// breaks the ground).
//
// Crew art note (honest): painted for this build and screenshot-graded
// by the crew; the owner's own device grade is the closer, as with
// every skin wave before this one.
// ============================================================================

import type { RaceId } from "../types";

export type BuggyAngle = "back" | "backside" | "side" | "frontside" | "front";

/** Every painted master, in bearing order around the machine. */
export const BUGGY_ANGLES: readonly BuggyAngle[] = ["back", "backside", "side", "frontside", "front"];

export const BUGGY_ART: Readonly<Record<BuggyAngle, string>> = {
  back: "/art/vehicles/buggy-back.webp",
  backside: "/art/vehicles/buggy-backside.webp",
  side: "/art/vehicles/buggy-side.webp",
  frontside: "/art/vehicles/buggy-frontside.webp",
  front: "/art/vehicles/buggy-front.webp",
};

export function buggyArtSrc(angle: BuggyAngle): string {
  return BUGGY_ART[angle];
}

// ---- PER-RACE SKINS (Nov 6 2026 — the owner's approved plates) -------
// One buggy does not fit all: each race's machine carries its own
// painted skin, generated from the race plates Hans approved the night
// of Nov 6 2026 ("I like all of them — those are good skins") and keyed
// by art-src/key_race_skins.py. The race truth is IN the art — gun
// mount and rack placement are each race's fixed visual identity:
//   draconians — blood-red/black scale plate, FORWARD spear gun,
//                spiked nose roller, rack chained in back.
//   grays      — pale alloy/cyan tech, SIDE swivel-arm energy gun,
//                sensor mast, battery cells racked low in back.
//   nephilim   — oversized brute, tractor tires, cannon over the REAR
//                bed, rack loaded FRONT.
//   watchers   — tarnished white/gold, TOP ring-mount gun, wing
//                fairings, rack in back.
//   anunnaki   — black/bronze/gold, ziggurat-stepped flanks, BROADSIDE
//                flank cannon, gold-banded chest on the rear rack.
//   ashtar     — teal/white, shield fenders, LOW nose gun, tall banner
//                rack in back.
// THE RESOLVER: buggyArtSrcFor / buggySkinFor are the ONE race→skin
// truth every surface shares (ground scene, radial wheel, fit window).
// An unknown or absent race falls back to the base skin above — a
// missing race never breaks the ground, exactly like a missing file.
const raceArtSet = (race: RaceId): Readonly<Record<BuggyAngle, string>> => ({
  back: `/art/vehicles/buggy-${race}-back.webp`,
  backside: `/art/vehicles/buggy-${race}-backside.webp`,
  side: `/art/vehicles/buggy-${race}-side.webp`,
  frontside: `/art/vehicles/buggy-${race}-frontside.webp`,
  front: `/art/vehicles/buggy-${race}-front.webp`,
});

export const BUGGY_RACE_ART: Readonly<Record<RaceId, Readonly<Record<BuggyAngle, string>>>> = {
  grays: raceArtSet("grays"),
  nephilim: raceArtSet("nephilim"),
  draconians: raceArtSet("draconians"),
  anunnaki: raceArtSet("anunnaki"),
  ashtar: raceArtSet("ashtar"),
  watchers: raceArtSet("watchers"),
};

/** The full five-master set for a race, or null when the race is
 *  absent/unknown (the caller falls back to the base skin). */
export function buggyRaceArt(
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyAngle, string>> | null {
  if (!race) return null;
  return (BUGGY_RACE_ART as Record<string, Readonly<Record<BuggyAngle, string>>>)[race] ?? null;
}

/** The skin path for a race + angle — the race's own painting, or the
 *  base buggy's when the race carries none. */
export function buggyArtSrcFor(race: RaceId | string | null | undefined, angle: BuggyAngle): string {
  return buggyRaceArt(race)?.[angle] ?? BUGGY_ART[angle];
}

/** A resolved buggy skin: one canvas + its width/height aspect — the
 *  same shape the GroundView figure seam consumes. */
export interface BuggySkin {
  canvas: HTMLCanvasElement;
  aspect: number;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imageCache.set(src, p);
  }
  return p;
}

/** Load ANY art path as a fresh canvas + aspect — the shared loader
 *  (the ship's painted art rides it too). Null on any failure. */
export async function artCanvas(src: string): Promise<BuggySkin | null> {
  const img = await loadImage(src);
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.drawImage(img, 0, 0);
  return { canvas, aspect: canvas.width / canvas.height };
}

/** Load the buggy's painted skin for one angle. Resolves null when
 *  the art fails to load — the caller falls back and the ground never
 *  breaks for a picture. Never throws. */
export async function buggySkin(angle: BuggyAngle): Promise<BuggySkin | null> {
  return artCanvas(buggyArtSrc(angle));
}

/** Load a race's painted skin for one angle (the base skin when the
 *  race is absent/unknown). Same never-throws contract as buggySkin. */
export async function buggySkinFor(
  race: RaceId | string | null | undefined,
  angle: BuggyAngle,
): Promise<BuggySkin | null> {
  return artCanvas(buggyArtSrcFor(race, angle));
}

/** One stripe's source x under the mirror — the pure math the
 *  ground's stripe draw (GroundView's drawFigure) consumes for a
 *  flipped painting: unflipped it is the stripe's own source x;
 *  flipped it is the mirrored stripe's, so the painting reads as the
 *  machine's other flank. Factored out of the canvas loop so the
 *  mirror is pinnable without a canvas. */
export function stripeSrcX(srcX: number, srcW: number, canvasW: number, flip: boolean): number {
  return flip ? canvasW - srcX - srcW : srcX;
}

// ---- the ship's GROUND art -------------------------------------------------
// The worldmap's ship art (shipArtUrl) is CARD art — an opaque
// rectangle, painted for panels. Stamped whole into the 3D ground it
// reads as a floating photograph (proven in the doom-buggy drive's
// long-turn frames). The ground needs KEYED art like the buggy's:
// painted elevations on green, chroma-keyed by art-src/key_ship.py.
// Every manufactured class wears its own ground painting (Wave 4
// repaint, Nov 9 2026): the workhorse frigate, the slab lander
// bulwark, the spinal-gun vanguard, the container-bellied fatcat ore
// hauler, and the mast-forest herald — each silhouette-first, painted
// in the scout's own hand (weathered gunmetal, amber glow, nose left).
export const SHIP_GROUND_ART: Readonly<Record<string, string>> = {
  scout: "/art/vehicles/ship-scout-side.webp",
  frigate: "/art/vehicles/ship-frigate-side.webp",
  bulwark: "/art/vehicles/ship-bulwark-side.webp",
  vanguard: "/art/vehicles/ship-vanguard-side.webp",
  fatcat: "/art/vehicles/ship-fatcat-side.webp",
  herald: "/art/vehicles/ship-herald-side.webp",
};

/** The keyed ground sprite for a ship class, or null when that class
 *  has no ground painting yet (the caller falls back to card art). */
export function groundShipArt(shipClass: string): string | null {
  return SHIP_GROUND_ART[shipClass] ?? null;
}

// ---- THE SHIP'S VIEW MASTERS (ship-straight build, Nov 14 2026) ----
// "The ship flew sideways the whole time. I just looked at the side
// of my ship." — the owner's grade on the flight presentation
// (Nov 12 2026, re-raised Nov 13 + Nov 14). The conviction: the
// ground wore ONE ship painting — the side elevation above — at
// EVERY bearing, so the chase seat stared at her flank no matter
// where the camera stood. The buggy has worn five masters chosen
// by bearing since the smooth-turn build; the ship never got hers.
// The SCOUT — the starter command ship, the hull ship-flight.ts's
// model flies — now carries the same five: back (the chase view:
// twin exhaust bells and the stern plate), backside, side (the
// standing master), frontside, front (the oncoming read), painted
// in the side master's own hand (weathered gunmetal, rust, amber
// glow) and keyed by the same key_ship.py. The render picks by
// buggyViewBlend's bearing math, exactly like the buggy — the
// masters point the same way hers do (side master nose-left).
// Classes without a set keep the single side elevation; the render
// flips it by flank so its nose at least runs with the travel.
export const SHIP_GROUND_ART_ANGLES: Readonly<Record<string, Readonly<Record<BuggyAngle, string>>>> = {
  scout: {
    back: "/art/vehicles/ship-scout-back.webp",
    backside: "/art/vehicles/ship-scout-backside.webp",
    side: "/art/vehicles/ship-scout-side.webp",
    frontside: "/art/vehicles/ship-scout-frontside.webp",
    front: "/art/vehicles/ship-scout-front.webp",
  },
};

/** The five view masters for a ship class, or null when the class
 *  wears only its side elevation (the render's legacy path). */
export function groundShipArtAngles(shipClass: string): Readonly<Record<BuggyAngle, string>> | null {
  return SHIP_GROUND_ART_ANGLES[shipClass] ?? null;
}
