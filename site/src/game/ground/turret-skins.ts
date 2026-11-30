// ===========================================================================
// TURRET GROUND SKINS — the approved turret cutouts standing ON the
// beachhead ground as machines, not paintings on a panel (owner grade,
// Nov 2 2026: Hans looked at his freshly emplaced Trebuchet in the
// ground view — a grey slab with the gun's picture pasted on it — and
// asked "is that supposed to be a turret?").
//
// THE GAP THIS CLOSES: an emplaced turret on the ground used to be a
// scene BOX whose wall face was a baked texture — `paintTurretFace`
// composited the kind's cutout onto a steel mounting plate, and the
// raycast wall pass painted that plate across the box's full face.
// Flat, rectangular, ungrounded: a billboard pretending to be a wall.
// The beachhead satellite view and the battle scene already stand
// these same machines as sprites; the ground view now does too — the
// turret leaves the wall pass and stands on the FIGURE SEAM beside
// the troops and the trees: the kind's clean-alpha cutout (turret art
// wave, game/turret-art.ts) stripe-drawn against the wall depth, on a
// low mount, with a contact shadow at its feet.
//
// The scene BOX stays exactly where it was — collision, camera,
// targeting, the optics seats and the feed all read the box in the
// model, untouched. Only the RENDER changes: the box no longer paints.
//
// THE ART IS THE APPROVED ART: the cutouts load raw, unweathered —
// the old face bake never texturized them either, and the paintings
// are the standard (ART FIRST law). A kind whose cutout has not
// landed yet keeps a fallback figure (the caller builds it from the
// baked wall slot) — the same "a stand-in stands until the art lands"
// rule the hero and troop seams document, never a wrong kind's body.
// ===========================================================================

import { turretSpriteUrl } from "../turret-art";
import type { GroundBox } from "./ground-model";

/** One turret kind's standing body: the cutout on a canvas, with its
 *  aspect (w/h) — the same shape the ground figure seam draws. */
export interface TurretBodySkin {
  canvas: HTMLCanvasElement;
  aspect: number;
}

/** The mount a ground turret stands on, meters off the ground. The
 *  machine's sprite feet rest at this height; its crown reaches the
 *  scene box's own height, so the standing machine is exactly as tall
 *  as the box the game already collides and targets. */
export const TURRET_PEDESTAL_H = 0.3;

/** The mount's footprint half-widths, meters: wider at the ground
 *  than at its top — a planted base, not a floating shelf. Drawn
 *  relative to the box's true center, so the mount sits under the
 *  machine it carries. */
export const TURRET_PEDESTAL_BASE_HALF_M = 0.62;
export const TURRET_PEDESTAL_TOP_HALF_M = 0.5;

/** Where a turret's sprite stands, in meters off the ground: feet on
 *  the mount (`baseH`), crown at the box's height (`topH`). Pure
 *  geometry — the renderer projects these two heights and stripe-draws
 *  between them. */
export function turretFigureSpec(box: Pick<GroundBox, "height">): {
  baseH: number;
  topH: number;
  spriteH: number;
} {
  const topH = box.height;
  const baseH = Math.min(TURRET_PEDESTAL_H, topH / 2);
  return { baseH, topH, spriteH: topH - baseH };
}

/** The visible fraction of a still-building turret: the machine grows
 *  out of its mount, so the renderer draws the sprite's bottom
 *  `buildClip` of its height. A finished (or unflagged) box reads 1.
 *  GroundBox.buildProgress is the optics judge's seam — the ground
 *  scene never sets it today; honoring it here means a pour that
 *  starts setting it cannot unbuild this presentation. */
export function turretBuildClip(box: Pick<GroundBox, "buildProgress">): number {
  const p = box.buildProgress;
  if (p === undefined) return 1;
  return Math.min(1, Math.max(0, p));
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

/** Load a turret kind's approved cutout as a fresh standing-body
 *  canvas. Resolves null when the kind has no sprite or the art fails
 *  to load: the caller falls back to the stand-in figure. Never
 *  throws. */
export async function turretBodySkin(
  kind: string | null | undefined,
): Promise<TurretBodySkin | null> {
  if (!kind) return null;
  const src = turretSpriteUrl(kind);
  if (!src) return null;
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
