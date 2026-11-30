// ============================================================================
// GROUND POSTURE — the hero's body learns to move (owner, Oct 24 2026:
// "I want to start working on Avatar and movements now — you should
// have a jump, prone position lying down, lean left, lean right, and
// we have to make a little bit more animation here").
//
// Posture is a STATE over the one body ground-model.ts moves: stand /
// prone as the base, lean as a held overlay, jump as honest vertical
// physics. It is pure math (DOM-free, deterministic) for the same
// reason the rest of the ground is: the suite pins the feel, and the
// FIGHT reads the same numbers the view draws (see targetProfile —
// the profile the judge prices is the silhouette the player sees).
//
// THE RULES:
//   • JUMP — a gravity hop. From the flat it rises ~1.17 m: enough to
//     clear a LOW obstacle (a basalt shard whose top stands within
//     reach of the arc) and to land ON one — never enough to mount a
//     bunker (the lowest bunker top is 3.4 m; feet + step reach
//     ~1.7 m). Concrete keeps its authority at every height.
//   • STEP — the world is climbed in steps of STEP_HEIGHT: a top
//     within a step of the feet is ground you can stand on; anything
//     taller is a wall. The horizontal pass reuses stepBody against
//     only the boxes that actually block at the current feet height.
//   • PRONE — flat on the dirt. Movement slows to a crawl, the eye
//     drops to PRONE_EYE_HEIGHT, and the target profile collapses
//     (targetProfile): a prone body under a low rock is a body the
//     height-aware shot line cannot reach (ground-fight.ts
//     losClearProfile) — posture is cover, not cosmetics.
//   • LEAN — the head and the gun hand travel LEAN_OFFSET sideways
//     from the body root while the root stays put: behind a bunker
//     edge, tucked = the shot line dies on concrete BOTH ways;
//     leaned out = the muzzle clears the edge and the sliver is
//     exposed in return (LEAN_DMG_MULT — there is less of you to
//     hit, but what shows can be hit). One geometry, both directions.
//   • JUMP WHILE PRONE stands the hero up instead (one press = rise);
//     the next press jumps.
//   • KNEEL — the middle stance (ground-fix wave, owner's minimum:
//     kneel + prone + jump). One knee down: the profile drops below
//     standing (KNEEL_DMG_MULT, pencil), the eye sits at
//     KNEEL_EYE_HEIGHT, and movement is capped at walk pace — a
//     kneeling body cannot burst (the cap rides the same post-step
//     clamp as the prone crawl). Toggle edges: kneel press goes
//     stand → kneel → stand; a kneel press WHILE PRONE rises to
//     KNEEL (one press = rise one level, the same rule as the jump
//     press from prone — the next kneel press stands him up). A
//     prone press from kneel drops him flat, as from standing.
// ============================================================================
import {
  EYE_HEIGHT,
  WALK_SPEED,
  stepBody,
  type BodyState,
  type BoundaryContact,
  type GroundBox,
  type HeightAtFn,
  type MoveInput,
  type WorldRimBounds,
} from "./ground-model";

// ---- the numbers (pencils — calibration, owner's red pen) -------------------

/** A top this close to the feet (or closer) is a step, not a wall. */
export const STEP_HEIGHT = 0.55;
/** Takeoff velocity: apex = v² / 2g ≈ 1.17 m. */
export const JUMP_VELOCITY = 4.8;
export const GRAVITY = 9.8;
/** Prone movement ceiling — a crawl, in m/s. */
export const CRAWL_SPEED = 1.15;
/** The prone eye: the world from the dirt. */
export const PRONE_EYE_HEIGHT = 0.42;
/** Weapon heights (where the shot line starts / the tracer leaves). */
export const STAND_MUZZLE_HEIGHT = 1.3;
export const PRONE_MUZZLE_HEIGHT = 0.4;
/** Center-mass heights the enemy's shot line aims at. */
export const STAND_TARGET_HEIGHT = 1.25;
export const PRONE_TARGET_HEIGHT = 0.45;
/** How far the head + gun hand travel sideways on a lean. */
export const LEAN_OFFSET = 0.55;
/** A prone target is a smaller silhouette: the judge's rolled damage
 *  against it scales by this (fewer solid hits per exchange tick). */
export const PRONE_DMG_MULT = 0.55;
/** A leaned-out sliver is likewise less target — but it IS a target. */
export const LEAN_DMG_MULT = 0.5;
/** Kneel movement ceiling — walk pace (ground-model's WALK_SPEED),
 *  in m/s. A kneeling body moves at a walk and cannot burst. */
export const KNEEL_SPEED = WALK_SPEED;
/** The kneeling eye: below standing, well above the dirt. */
export const KNEEL_EYE_HEIGHT = 0.95;
/** Weapon height while kneeling (the shot line starts lower). */
export const KNEEL_MUZZLE_HEIGHT = 0.9;
/** Center-mass height the enemy's shot line aims at, kneeling. */
export const KNEEL_TARGET_HEIGHT = 0.85;
/** PENCIL — a kneeling target is a smaller silhouette than a
 *  standing one (but a bigger one than prone): the judge's rolled
 *  damage against it scales by this. Calibration, owner's red pen. */
export const KNEEL_DMG_MULT = 0.75;

// ---- state --------------------------------------------------------------------

export type BasePosture = "stand" | "kneel" | "prone";
export type LeanDir = -1 | 0 | 1;

export interface PostureState {
  base: BasePosture;
  lean: LeanDir;
  /** Height of the feet above the ground plane (standing on a low
   *  top, or mid-jump). */
  feetY: number;
  /** Vertical velocity while airborne. */
  vy: number;
  grounded: boolean;
}

export function createPosture(): PostureState {
  return { base: "stand", lean: 0, feetY: 0, vy: 0, grounded: true };
}

export interface PostureInput {
  /** Edge-triggered: the jump control was pressed this step. */
  jumpPressed: boolean;
  /** Edge-triggered: the prone control was pressed this step. */
  pronePressed: boolean;
  /** Edge-triggered: the kneel control was pressed this step.
   *  Toggle: stand ↔ kneel; from prone it rises to kneel. */
  kneelPressed: boolean;
  /** The lean the controls currently hold (toggle state). */
  lean: LeanDir;
}

// ---- the ground under the feet -------------------------------------------------

/** The boxes that block horizontal movement for feet at `feetY`:
 *  a box whose top is within a step of the feet does not block —
 *  it is a floor you may stand on. Everything taller is a wall. */
export function blockingBoxes(boxes: GroundBox[], feetY: number): GroundBox[] {
  return boxes.filter((b) => b.height > feetY + STEP_HEIGHT);
}

/** The highest standable top under the body's center point, for feet
 *  at `refFeetY`: tops within a step above the feet count (you can
 *  step or land onto them); the ground plane itself is always 0. */
export function supportHeightAt(
  x: number,
  z: number,
  boxes: GroundBox[],
  refFeetY: number,
): number {
  let s = 0;
  for (const b of boxes) {
    if (Math.abs(x - b.cx) > b.hw || Math.abs(z - b.cz) > b.hd) continue;
    if (b.height <= refFeetY + STEP_HEIGHT && b.height > s) s = b.height;
  }
  return s;
}

// ---- the step -------------------------------------------------------------------

/** One posture step: toggles and the jump edge land first, the body
 *  moves horizontally through stepBody against the boxes that block
 *  at the current feet height (prone crawls), then gravity/support
 *  settle the vertical. Pure — same inputs, same body, every time. */
export function stepPosture(
  p: PostureState,
  body: BodyState,
  input: PostureInput,
  move: MoveInput,
  yaw: number,
  dt: number,
  boxes: GroundBox[],
  contacts?: BoundaryContact[],
  heightAt?: HeightAtFn,
  bounds?: WorldRimBounds,
): { posture: PostureState; body: BodyState } {
  const step = Math.min(dt, 1 / 20);
  let base = p.base;
  let feetY = p.feetY;
  let vy = p.vy;
  let grounded = p.grounded;

  if (input.pronePressed) base = base === "prone" ? "stand" : "prone";
  if (input.kneelPressed) {
    // The kneel toggle: stand → kneel → stand; from prone the press
    // rises ONE level to kneel (the next press stands him up).
    base = base === "stand" ? "kneel" : base === "kneel" ? "stand" : "kneel";
  }
  if (input.jumpPressed && grounded) {
    if (base === "prone") {
      base = "stand"; // rising is the prone body's jump press
    } else {
      vy = JUMP_VELOCITY;
      grounded = false;
    }
  }

  // Horizontal — through the ground's own body step, against the
  // solids that block at THIS feet height.
  let nb = stepBody(body, move, yaw, dt, blockingBoxes(boxes, feetY), contacts, heightAt, bounds);
  if (base === "prone") {
    const sp = Math.hypot(nb.vx, nb.vz);
    if (sp > CRAWL_SPEED) {
      nb = { ...nb, vx: (nb.vx / sp) * CRAWL_SPEED, vz: (nb.vz / sp) * CRAWL_SPEED };
    }
  }
  if (base === "kneel") {
    // Walk pace is the kneeling ceiling — the same post-step clamp
    // as the crawl, so run and BURST pace alike are capped: a
    // kneeling body cannot burst.
    const sp = Math.hypot(nb.vx, nb.vz);
    if (sp > KNEEL_SPEED) {
      nb = { ...nb, vx: (nb.vx / sp) * KNEEL_SPEED, vz: (nb.vz / sp) * KNEEL_SPEED };
    }
  }

  // Vertical — support, steps, ledges, gravity, landing.
  if (grounded) {
    const support = supportHeightAt(nb.x, nb.z, boxes, feetY);
    if (support > feetY) {
      feetY = support; // stepped up onto a low top
    } else if (support < feetY - 1e-6) {
      grounded = false; // walked off the edge
      vy = 0;
    }
  }
  if (!grounded) {
    const refFeet = feetY;
    vy -= GRAVITY * step;
    feetY += vy * step;
    const support = supportHeightAt(nb.x, nb.z, boxes, refFeet);
    if (vy <= 0 && feetY <= support) {
      feetY = support;
      vy = 0;
      grounded = true;
    }
  }

  return {
    posture: { base, lean: input.lean, feetY, vy, grounded },
    body: nb,
  };
}

// ---- the target profile (what the judge prices) ---------------------------------

/** The hero as a target and a shooter, priced from the posture: the
 *  height the enemy's shot line aims at, the damage scale that
 *  profile earns, how far the exposed point (head + gun hand) sits
 *  sideways from the body root, and the eye/muzzle heights the
 *  hero's own shot line starts from. One posture, one profile — the
 *  view draws exactly this silhouette. */
export interface TargetProfile {
  /** Center-mass height ABOVE THE FEET (add feetY for world height). */
  heightM: number;
  /** The judge's damage scale against this profile. */
  dmgMult: number;
  /** Signed lateral offset of the exposed point, meters (+ = right). */
  lateralM: number;
  /** Eye height above the feet (first-person camera, before bob). */
  eyeHeightM: number;
  /** Muzzle height above the feet (the hero's shot-line origin). */
  muzzleHeightM: number;
}

export function targetProfile(p: PostureState): TargetProfile {
  if (p.base === "prone") {
    return {
      heightM: PRONE_TARGET_HEIGHT,
      dmgMult: PRONE_DMG_MULT,
      lateralM: p.lean * LEAN_OFFSET * 0.7,
      eyeHeightM: PRONE_EYE_HEIGHT,
      muzzleHeightM: PRONE_MUZZLE_HEIGHT,
    };
  }
  if (p.base === "kneel") {
    return {
      heightM: KNEEL_TARGET_HEIGHT,
      // A lean while kneeling prices as a lean (the sliver is the
      // smaller target either way); untucked, the kneel price.
      dmgMult: p.lean !== 0 ? LEAN_DMG_MULT : KNEEL_DMG_MULT,
      lateralM: p.lean * LEAN_OFFSET,
      eyeHeightM: KNEEL_EYE_HEIGHT,
      muzzleHeightM: KNEEL_MUZZLE_HEIGHT,
    };
  }
  return {
    heightM: STAND_TARGET_HEIGHT,
    dmgMult: p.lean !== 0 ? LEAN_DMG_MULT : 1,
    lateralM: p.lean * LEAN_OFFSET,
    eyeHeightM: EYE_HEIGHT,
    muzzleHeightM: STAND_MUZZLE_HEIGHT,
  };
}

/** The right-hand unit vector for a yaw — the direction lean travels
 *  (ground-model's own reading: right of forward (sin, cos) is
 *  (cos, −sin)). */
export function rightVec(yaw: number): { x: number; z: number } {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

/** A point offset laterally from the body root — the exposed point
 *  (and the muzzle) when leaned, the root itself when tucked. */
export function lateralPoint(
  x: number,
  z: number,
  yaw: number,
  lateralM: number,
): { x: number; z: number } {
  const r = rightVec(yaw);
  return { x: x + r.x * lateralM, z: z + r.z * lateralM };
}
