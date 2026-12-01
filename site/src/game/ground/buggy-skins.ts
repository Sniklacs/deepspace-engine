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

/** THE FINE HALF-STEPS (skin sweep, Nov 23 2026): the paintings that
 *  stand BETWEEN the five masters, one at each 22.5° half-step —
 *  backquarter between back and backside, and so on around. A set
 *  carrying them doubles its turn sweep (vehicles' buggyViewBlend
 *  fine read: sixteen bearings instead of eight). */
export type BuggyFineAngle = "backquarter" | "backsidequarter" | "sidequarter" | "frontsidequarter";

/** Every fine master, in bearing order around the machine. */
export const BUGGY_FINE_ANGLES: readonly BuggyFineAngle[] = ["backquarter", "backsidequarter", "sidequarter", "frontsidequarter"];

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
//   draconians — deep blue-grey plate, black cage, ember seams,
//                dragon sigil, single amber lamp, bull bar, spare
//                and jerry can racked in back (REBUILT Nov 23 2026
//                on the approved Doom Buggy — the red spear-gun
//                design this line once described is retired).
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

// ---- THE DOUBLED SETS (skin sweep, Nov 23 2026) ---------------------
// The owner ruled the turn sets too coarse: five masters, eight
// bearings, a visible jump at every step. The DRACONIAN set — the
// Doom Buggy herself, rebuilt whole on the approved design the same
// night — carries the four fine half-steps, so her sweep runs
// sixteen bearings. Every other race's set keeps the coarse sweep
// until its own fine masters are painted; a race with no entry here
// simply never doubles (buggyRaceFineArt reads null and the render
// keeps the five-master read).
const raceFineArtSet = (race: RaceId): Readonly<Record<BuggyFineAngle, string>> => ({
  backquarter: `/art/vehicles/buggy-${race}-backquarter.webp`,
  backsidequarter: `/art/vehicles/buggy-${race}-backsidequarter.webp`,
  sidequarter: `/art/vehicles/buggy-${race}-sidequarter.webp`,
  frontsidequarter: `/art/vehicles/buggy-${race}-frontsidequarter.webp`,
});

export const BUGGY_RACE_FINE_ART: Readonly<Partial<Record<RaceId, Readonly<Record<BuggyFineAngle, string>>>>> = {
  draconians: raceFineArtSet("draconians"),
};

/** The fine half-step set for a race, or null when the race's buggy
 *  carries none (the coarse five-master sweep stands). */
export function buggyRaceFineArt(
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyFineAngle, string>> | null {
  if (!race) return null;
  return (BUGGY_RACE_FINE_ART as Record<string, Readonly<Record<BuggyFineAngle, string>>>)[race] ?? null;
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

/** THE SCOUT'S FINE HALF-STEPS (skin sweep, Nov 23 2026): the same
 *  doubling the Doom Buggy got — four paintings at the 22.5°
 *  half-steps between her five masters, painted in the side
 *  master's own hand (weathered gunmetal, rust, amber glow) and
 *  keyed with the house recipe (art-src/key_ship_fine.py). Only
 *  the scout carries a view-master set, so only she doubles; a
 *  class with no entry here keeps the coarse sweep. */
export const SHIP_FINE_ART_ANGLES: Readonly<Partial<Record<string, Readonly<Record<BuggyFineAngle, string>>>>> = {
  scout: {
    backquarter: "/art/vehicles/ship-scout-backquarter.webp",
    backsidequarter: "/art/vehicles/ship-scout-backsidequarter.webp",
    sidequarter: "/art/vehicles/ship-scout-sidequarter.webp",
    frontsidequarter: "/art/vehicles/ship-scout-frontsidequarter.webp",
  },
};

/** The fine half-step set for a ship class, or null when the class
 *  carries none (the coarse five-master sweep stands). */
export function shipFineArtAngles(shipClass: string): Readonly<Record<BuggyFineAngle, string>> | null {
  return SHIP_FINE_ART_ANGLES[shipClass] ?? null;
}

// ---- THE MODEL LAYER (buggy/ships ground bake, Nov 29 2026) --------
// The ground machines now wear their race's REAL 3D MODEL, baked
// into this seam's nine bearing masters through the vehicle bake
// (workspace/grays-ground-anim: server-veh.mjs + bake-vehicle.html).
// The source of every bake is the race's own painted GLB — the very
// file the Buggy Cockpit and the Shipyard frigate stand wear (byte-
// identical, md5-verified) — rendered at the nine bearings
// buggyViewBlend consumes, nose LEFT, the other flank carried by
// the seam's mirror exactly as the paintings mirror today. Every
// race carries the full nine (the coarse five + the fine four), so
// a model-wearing buggy always turns on the doubled sweep.
//
// THE PAINTINGS REMAIN THE FALLBACK at every step, never a
// placeholder: a model master that fails to load leaves the race's
// painting standing in its place (buggySkinModelFirst), and a race
// with no model entry resolves through the painting resolvers
// untouched. The scout's sets above are NOT displaced — she has no
// per-race hull; the frigate set below is keyed by RACE because a
// frigate hull is her race's own (the class-keyed scout seam is
// preserved byte-identical beside it).
const raceModelBuggySet = (race: RaceId): Readonly<Record<BuggyAngle, string>> => ({
  back: `/art/vehicles/model/buggy-${race}-back.webp`,
  backside: `/art/vehicles/model/buggy-${race}-backside.webp`,
  side: `/art/vehicles/model/buggy-${race}-side.webp`,
  frontside: `/art/vehicles/model/buggy-${race}-frontside.webp`,
  front: `/art/vehicles/model/buggy-${race}-front.webp`,
});

const raceModelBuggyFineSet = (race: RaceId): Readonly<Record<BuggyFineAngle, string>> => ({
  backquarter: `/art/vehicles/model/buggy-${race}-backquarter.webp`,
  backsidequarter: `/art/vehicles/model/buggy-${race}-backsidequarter.webp`,
  sidequarter: `/art/vehicles/model/buggy-${race}-sidequarter.webp`,
  frontsidequarter: `/art/vehicles/model/buggy-${race}-frontsidequarter.webp`,
});

export const BUGGY_MODEL_ART: Readonly<Record<RaceId, Readonly<Record<BuggyAngle, string>>>> = {
  grays: raceModelBuggySet("grays"),
  nephilim: raceModelBuggySet("nephilim"),
  draconians: raceModelBuggySet("draconians"),
  anunnaki: raceModelBuggySet("anunnaki"),
  ashtar: raceModelBuggySet("ashtar"),
  watchers: raceModelBuggySet("watchers"),
};

export const BUGGY_MODEL_FINE_ART: Readonly<Record<RaceId, Readonly<Record<BuggyFineAngle, string>>>> = {
  grays: raceModelBuggyFineSet("grays"),
  nephilim: raceModelBuggyFineSet("nephilim"),
  draconians: raceModelBuggyFineSet("draconians"),
  anunnaki: raceModelBuggyFineSet("anunnaki"),
  ashtar: raceModelBuggyFineSet("ashtar"),
  watchers: raceModelBuggyFineSet("watchers"),
};

/** The baked model masters for a race's buggy, or null when the
 *  race is absent/unknown (the paintings stand). */
export function buggyModelArt(
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyAngle, string>> | null {
  if (!race) return null;
  return (BUGGY_MODEL_ART as Record<string, Readonly<Record<BuggyAngle, string>>>)[race] ?? null;
}

/** The baked model fine half-steps for a race's buggy, or null
 *  when the race is absent/unknown. */
export function buggyModelFineArt(
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyFineAngle, string>> | null {
  if (!race) return null;
  return (BUGGY_MODEL_FINE_ART as Record<string, Readonly<Record<BuggyFineAngle, string>>>)[race] ?? null;
}

/** Load a race's buggy skin for one angle, MODEL FIRST: the baked
 *  model master when the race carries one and it loads, the race's
 *  painting when it does not — the ground's standing rule (a missing
 *  picture never breaks the ground) with the model standing in
 *  front of the painting, never instead of a fallback. */
export async function buggySkinModelFirst(
  race: RaceId | string | null | undefined,
  angle: BuggyAngle,
): Promise<BuggySkin | null> {
  const model = buggyModelArt(race);
  if (model) {
    const skin = await artCanvas(model[angle]);
    if (skin) return skin;
  }
  return buggySkinFor(race, angle);
}

// ---- THE FRIGATE'S RACE MASTERS (buggy/ships ground bake) ----------
// The frigate on the ground wore her class SIDE painting at every
// bearing — the "ship flew sideways" pattern the scout's set fixed
// for scouts only (ship-straight, Nov 14 2026). She now carries the
// same nine bearings, baked from her race's own frigate model (the
// Shipyard stand's GLB; the Watchers bake from their command ship,
// the hull their frigate stand wears). Keyed by race, resolved
// through groundShipArtAnglesFor so the scout's class seam and the
// other classes' single-elevation legacy stand byte-identical.
const raceFrigateSet = (race: RaceId): Readonly<Record<BuggyAngle, string>> => ({
  back: `/art/vehicles/model/ship-frigate-${race}-back.webp`,
  backside: `/art/vehicles/model/ship-frigate-${race}-backside.webp`,
  side: `/art/vehicles/model/ship-frigate-${race}-side.webp`,
  frontside: `/art/vehicles/model/ship-frigate-${race}-frontside.webp`,
  front: `/art/vehicles/model/ship-frigate-${race}-front.webp`,
});

const raceFrigateFineSet = (race: RaceId): Readonly<Record<BuggyFineAngle, string>> => ({
  backquarter: `/art/vehicles/model/ship-frigate-${race}-backquarter.webp`,
  backsidequarter: `/art/vehicles/model/ship-frigate-${race}-backsidequarter.webp`,
  sidequarter: `/art/vehicles/model/ship-frigate-${race}-sidequarter.webp`,
  frontsidequarter: `/art/vehicles/model/ship-frigate-${race}-frontsidequarter.webp`,
});

export const SHIP_FRIGATE_RACE_ART: Readonly<Record<RaceId, Readonly<Record<BuggyAngle, string>>>> = {
  grays: raceFrigateSet("grays"),
  nephilim: raceFrigateSet("nephilim"),
  draconians: raceFrigateSet("draconians"),
  anunnaki: raceFrigateSet("anunnaki"),
  ashtar: raceFrigateSet("ashtar"),
  watchers: raceFrigateSet("watchers"),
};

export const SHIP_FRIGATE_RACE_FINE_ART: Readonly<Record<RaceId, Readonly<Record<BuggyFineAngle, string>>>> = {
  grays: raceFrigateFineSet("grays"),
  nephilim: raceFrigateFineSet("nephilim"),
  draconians: raceFrigateFineSet("draconians"),
  anunnaki: raceFrigateFineSet("anunnaki"),
  ashtar: raceFrigateFineSet("ashtar"),
  watchers: raceFrigateFineSet("watchers"),
};

/** The baked frigate masters for a race, or null when the race is
 *  absent/unknown (the class elevation stands). */
export function frigateRaceArt(
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyAngle, string>> | null {
  if (!race) return null;
  return (SHIP_FRIGATE_RACE_ART as Record<string, Readonly<Record<BuggyAngle, string>>>)[race] ?? null;
}

/** The baked frigate fine half-steps for a race, or null when the
 *  race is absent/unknown. */
export function frigateRaceFineArt(
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyFineAngle, string>> | null {
  if (!race) return null;
  return (SHIP_FRIGATE_RACE_FINE_ART as Record<string, Readonly<Record<BuggyFineAngle, string>>>)[race] ?? null;
}

/** The view-master set the ground ship wears: a FRIGATE with a
 *  known race wears her race's baked masters; every other class —
 *  and a frigate whose race is absent — reads the class seam
 *  (groundShipArtAngles) exactly as before. (The frigate special
 *  case below is now the SHIP MODEL TABLE's first entry — the read
 *  is generalized, the frigate's objects are the same objects.) */
export function groundShipArtAnglesFor(
  shipClass: string,
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyAngle, string>> | null {
  const model = shipModelArt(shipClass, race);
  if (model) return model;
  return groundShipArtAngles(shipClass);
}

/** The fine half-step companion of groundShipArtAnglesFor: a
 *  frigate with a known race doubles on her race's baked fine set;
 *  every other read is shipFineArtAngles untouched. */
export function shipFineArtAnglesFor(
  shipClass: string,
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyFineAngle, string>> | null {
  const model = shipModelFineArt(shipClass, race);
  if (model) return model;
  return shipFineArtAngles(shipClass);
}

// ---- THE SHIP MODEL TABLE (ship-models build, Nov 29 2026) --------
// Hans's order: the ship MODELS go in — every class, every surface.
// The audit that opened this build found the honest state of the
// fleet: the vehicle 3D program cooked exactly ONE ship hull per
// race — the frigate. Bulwark, vanguard, fatcat, herald and tender
// have no painted GLB anywhere on disk (never cooked), so there is
// nothing to bake for them yet. What stands ready for them is this
// ONE table: class → race → her baked masters (coarse + fine). The
// frigate's entries ARE the frigate sets above (the same objects —
// SHIP_FRIGATE_RACE_ART stays the single source of her paths), and
// every resolver and flat surface reads model-first through here.
// The day another hull is cooked and baked, ONE entry in this table
// lights her up on the ground, in the lists, and on the yard's flat
// face at once — no surface keeps a private copy of the truth.
export interface ShipModelSet {
  coarse: Readonly<Record<BuggyAngle, string>>;
  fine: Readonly<Record<BuggyFineAngle, string>>;
}

const frigateModelSets: Readonly<Record<RaceId, ShipModelSet>> = {
  grays: { coarse: SHIP_FRIGATE_RACE_ART.grays, fine: SHIP_FRIGATE_RACE_FINE_ART.grays },
  nephilim: { coarse: SHIP_FRIGATE_RACE_ART.nephilim, fine: SHIP_FRIGATE_RACE_FINE_ART.nephilim },
  draconians: { coarse: SHIP_FRIGATE_RACE_ART.draconians, fine: SHIP_FRIGATE_RACE_FINE_ART.draconians },
  anunnaki: { coarse: SHIP_FRIGATE_RACE_ART.anunnaki, fine: SHIP_FRIGATE_RACE_FINE_ART.anunnaki },
  ashtar: { coarse: SHIP_FRIGATE_RACE_ART.ashtar, fine: SHIP_FRIGATE_RACE_FINE_ART.ashtar },
  watchers: { coarse: SHIP_FRIGATE_RACE_ART.watchers, fine: SHIP_FRIGATE_RACE_FINE_ART.watchers },
};

export const SHIP_MODEL_ART: Readonly<
  Partial<Record<string, Readonly<Partial<Record<RaceId, ShipModelSet>>>>>
> = {
  frigate: frigateModelSets,
};

/** The baked model set for ANY ship class + race, or null when that
 *  hull has no model baked yet (today: every class but the frigate,
 *  whose hull is the only one ever cooked). */
export function shipModelSet(
  shipClass: string,
  race: RaceId | string | null | undefined,
): ShipModelSet | null {
  if (!race) return null;
  return SHIP_MODEL_ART[shipClass]?.[race as RaceId] ?? null;
}

/** The baked coarse masters for a class + race, or null. */
export function shipModelArt(
  shipClass: string,
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyAngle, string>> | null {
  return shipModelSet(shipClass, race)?.coarse ?? null;
}

/** The baked fine half-steps for a class + race, or null. */
export function shipModelFineArt(
  shipClass: string,
  race: RaceId | string | null | undefined,
): Readonly<Record<BuggyFineAngle, string>> | null {
  return shipModelSet(shipClass, race)?.fine ?? null;
}

/** The baked SIDE master for a class + race — the flat read the
 *  panel surfaces (landed-ship prop, list thumbs, the yard's flat
 *  face) stand on when they show one still of the hull. Null when
 *  the class carries no model for that race. */
export function shipModelSideArt(
  shipClass: string,
  race: RaceId | string | null | undefined,
): string | null {
  return shipModelArt(shipClass, race)?.side ?? null;
}

/** THE LANDED READ — the one flat picture of a ship standing on a
 *  ground: her race's baked model side when she carries one, the
 *  class's keyed ground painting when she does not. Never card art
 *  (an opaque rectangle stamped on a ground reads as a floating
 *  photograph — the conviction at the head of SHIP_GROUND_ART) and
 *  never a placeholder: a class with neither (the tender, today)
 *  resolves null and the caller falls back as it always has. */
export function landedShipArt(
  shipClass: string,
  race: RaceId | string | null | undefined,
): string | null {
  return shipModelSideArt(shipClass, race) ?? groundShipArt(shipClass);
}
