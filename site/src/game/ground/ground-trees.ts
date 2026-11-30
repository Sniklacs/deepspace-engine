// ============================================================================
// GROUND TREES — where the ashen trees stand (ground fix wave item
// 11, Oct 27 2026 — the owner's walk: "my trees have no skin").
//
// THE AUDIT THIS MODULE ANSWERS: the ground scene (buildGroundScene)
// placed NO tree class at all. Its free-standing dressing was the
// basalt rock scatter (textured, but the darkest bake in the set —
// at range it reads as bare black slabs) and the far ridge ring,
// which GroundView still paints as a FLAT silhouette color. The
// "trees" the owner saw were most plausibly those rock shards
// standing in the field. The skin half lives in ground-art.ts
// (bakeTreeSprites — charred boles, ember veins, mineral canopies);
// this module is the placement half: pure, deterministic, DOM-free,
// in the ground-model pattern.
//
// THE RULES A TREE OBEYS:
//   · never inside a structure footprint (+ a margin per kind — a
//     canopy does not grow through a bunker, a turret, or a rock);
//   · never on THE DOOR's apron, never in the spawn sightline — the
//     hero enters facing the shore and that view stays open;
//   · never on a bunker's door apron or its worn shore path (the
//     dressing grid walks those lines; a tree would stand in the
//     doorway's road);
//   · sparse — these are lone survivors of a burned world, held
//     apart by TREE_MIN_SEPARATION_M, never a forest;
//   · deterministic — the same scene grows the same trees, every
//     entry, every device (seeded off a fingerprint of the scene
//     itself: box ids + positions, the door, the spawn).
// ============================================================================
import { FIELD_D, FIELD_W, hash01, type GroundBox, type GroundScene } from "./ground-model";
import { TREE_SPRITE_ASPECT, TREE_VARIANTS, type TreeVariant } from "./ground-art";

export type { TreeVariant };
export { TREE_VARIANTS };

export interface TreePlacement {
  id: string;
  /** Trunk base, world meters (same frame as GroundScene boxes). */
  x: number;
  z: number;
  variant: TreeVariant;
  /** Sprite height in meters — the tree's standing height. */
  heightM: number;
  /** Sprite width in meters (heightM × the bake's aspect). */
  widthM: number;
  /** heightM relative to the variant's nominal height (1 = nominal). */
  scale: number;
  /** Sway phase, radians — feed swayOffset(phase, t, swayAmpM). */
  swayPhase: number;
  /** Crown sway amplitude, meters — deliberately small: a charred
   *  tree creaks, it does not wave. */
  swayAmpM: number;
  /** Mirror the sprite horizontally (variety from one bake). */
  flip: boolean;
}

// ---- placement tuning (all meters) -------------------------------------------

/** How many trees the waste carries: a band, not a forest. */
export const TREE_COUNT_MIN = 6;
export const TREE_COUNT_MAX = 18;
export const TREE_TARGET = 14;
/** Lone survivors stand apart. */
export const TREE_MIN_SEPARATION_M = 13;
/** Candidates stop this far inside the field's edge. */
export const TREE_EDGE_INSET_M = 12;
/** Nothing grows on the door's apron. */
export const TREE_DOOR_CLEAR_M = 10;
/** Nothing grows within this radius of the spawn point itself. */
export const TREE_SPAWN_CLEAR_M = 9;
/** The spawn sightline: a shore-facing corridor out of the spawn,
 *  kept clear so the entry view (and the walk to the shore) is open. */
export const TREE_SPAWN_CORRIDOR_HALF_W_M = 5;
export const TREE_SPAWN_CORRIDOR_LEN_M = 85;
/** A bunker's door apron + the head of its worn shore path. */
export const TREE_BUNKER_DOOR_CLEAR_M = 7;
export const TREE_PATH_HALF_W_M = 4;

/** Clearance added around a box footprint before a tree may stand,
 *  by box kind: structures get room for their canopies and their
 *  crews; a rock only asks that the tree not grow through it. */
export function treeMarginForBox(box: GroundBox): number {
  switch (box.kind) {
    case "command":
      return 5;
    case "bunker":
      return 4;
    case "turret":
      return 3;
    case "rock":
      return 1.5;
  }
}

/** Nominal standing height per variant (meters) — the spine towers,
 *  the snag is a stump of its former self. Placement scales ±25%. */
export const TREE_HEIGHT_M: Record<TreeVariant, number> = {
  spine: 9.5,
  canopy: 7,
  snag: 4.5,
};

const MAX_ATTEMPTS = 700;

/** The seed fingerprint: the scene's own facts, so the same scene
 *  grows the same trees and a different layout grows different ones. */
export function treeSceneSeed(scene: GroundScene): string {
  let key = `trees:${scene.boxes.length}:${scene.door.x.toFixed(2)},${scene.door.z.toFixed(2)}:${scene.spawn.x.toFixed(2)},${scene.spawn.z.toFixed(2)}`;
  for (const b of scene.boxes) key += `|${b.id}:${b.cx.toFixed(1)},${b.cz.toFixed(1)}`;
  return key;
}

/** Is (x, z) clear for a tree against the scene's structures, the
 *  door, the spawn and every bunker's door/path? Exported so the
 *  coordinator (and the tests) judge a spot by the same law the
 *  placer used. */
export function isTreeSpotClear(scene: GroundScene, x: number, z: number): boolean {
  if (Math.abs(x) > FIELD_W / 2 - TREE_EDGE_INSET_M) return false;
  if (Math.abs(z) > FIELD_D / 2 - TREE_EDGE_INSET_M) return false;
  for (const b of scene.boxes) {
    const m = treeMarginForBox(b);
    if (Math.abs(x - b.cx) < b.hw + m && Math.abs(z - b.cz) < b.hd + m) return false;
    if (b.kind === "bunker") {
      // The door apron (shore face center) and the worn path that
      // runs from it to the shore stay open.
      const doorZ = b.cz - b.hd;
      if (Math.hypot(x - b.cx, z - doorZ) < TREE_BUNKER_DOOR_CLEAR_M) return false;
      if (Math.abs(x - b.cx) < TREE_PATH_HALF_W_M && z < doorZ && z > -FIELD_D / 2) return false;
    }
  }
  if (Math.hypot(x - scene.door.x, z - scene.door.z) < TREE_DOOR_CLEAR_M) return false;
  if (Math.hypot(x - scene.spawn.x, z - scene.spawn.z) < TREE_SPAWN_CLEAR_M) return false;
  // The spawn sightline: spawn faces the shore (yaw π, -z). The
  // corridor runs shoreward from the spawn, the length of a first
  // good look down the field.
  if (
    Math.abs(x - scene.spawn.x) < TREE_SPAWN_CORRIDOR_HALF_W_M &&
    z < scene.spawn.z &&
    z > scene.spawn.z - TREE_SPAWN_CORRIDOR_LEN_M
  ) {
    return false;
  }
  return true;
}

/** Deterministic tree placements for a scene. Same scene → same
 *  trees (positions, variants, scales, sway phases), always. */
export function placeTrees(scene: GroundScene, seedKey?: string): TreePlacement[] {
  const seed = seedKey ?? treeSceneSeed(scene);
  const out: TreePlacement[] = [];
  for (let k = 0; k < MAX_ATTEMPTS && out.length < TREE_TARGET; k++) {
    const x = (hash01(`${seed}:cand:${k}:x`) - 0.5) * (FIELD_W - TREE_EDGE_INSET_M * 2);
    const z = (hash01(`${seed}:cand:${k}:z`) - 0.5) * (FIELD_D - TREE_EDGE_INSET_M * 2);
    if (!isTreeSpotClear(scene, x, z)) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < TREE_MIN_SEPARATION_M)) continue;
    const variant = TREE_VARIANTS[Math.floor(hash01(`${seed}:tree:${out.length}:v`) * TREE_VARIANTS.length) % TREE_VARIANTS.length];
    const scale = 0.78 + hash01(`${seed}:tree:${out.length}:s`) * 0.48;
    const heightM = TREE_HEIGHT_M[variant] * scale;
    out.push({
      id: `tree-${out.length}`,
      x,
      z,
      variant,
      heightM,
      widthM: heightM * TREE_SPRITE_ASPECT,
      scale,
      swayPhase: hash01(`${seed}:tree:${out.length}:p`) * Math.PI * 2,
      swayAmpM: 0.05 + hash01(`${seed}:tree:${out.length}:a`) * 0.09,
      flip: hash01(`${seed}:tree:${out.length}:f`) > 0.5,
    });
  }
  return out;
}

// ---- sway (the Animation Law: eased, never stepped) --------------------------
//
// The crown's lateral offset is a shaped sine — a fundamental with a
// whisper of second harmonic, so the motion breathes instead of
// metronoming. It is smooth everywhere (bounded derivative, pinned
// by the tests), periodic, and zero-mean: the tree leans neither
// way on average. Multiply by nothing else — `ampM` is the whole
// amplitude, in meters, applied at the crown (the coordinator shears
// or offsets the sprite's top by this; the root never moves).

/** One full sway cycle, seconds — a slow creak, not a flutter. */
export const TREE_SWAY_PERIOD_S = 7;

export function swayOffset(phase: number, t: number, ampM = 1): number {
  const u = phase + (t * Math.PI * 2) / TREE_SWAY_PERIOD_S;
  return ampM * (Math.sin(u) * 0.9 + Math.sin(2 * u + 1.3) * 0.1);
}
