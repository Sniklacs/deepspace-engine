// ROCK GROUND — a Victor Rock is a small ground (space follow-ons,
// Nov 9 2026). The space chapter gave Victor Rocks a claim judge and
// near/far landing spots in the BELT frame; this module gives the
// rock its own ground scene on the standing GroundView patterns:
//
//   - the ground id is `victor-<rockId>` — the same id the chapter's
//     victorRockGround() record carries, so state, presence stands,
//     and the exit door all read one ground;
//   - the terrain is a deterministic seeded field composed here (the
//     site's sampler pattern in site-ground.ts), FLATTENED at the two
//     landing aprons — the ship sets down on the near apron, by the
//     door shore, exactly where the belt-frame landing spots say she
//     lands (near = the +z apron, far = the −z apron, mirrored);
//   - a module registry, keyed by ground id, so groundHeightAt can
//     resolve a rock's sampler without the height module knowing the
//     belt tables (the site-ground registry pattern, same seam).
//
// The registry is populated by whoever stands the rock up (the rock
// page registers on mount; tests register directly). An unregistered
// victor id falls back to the generic field — the height never
// throws, the aprons just aren't carved.

import { hash01 } from "./ground/ground-model";
import type { SpaceRock } from "./space-belts";

export const VICTOR_GROUND_PREFIX = "victor-";

/** The ground id of a rock — must equal victorRockGround(rock).id. */
export function groundIdForRock(rock: Pick<SpaceRock, "id">): string {
  return `${VICTOR_GROUND_PREFIX}${rock.id}`;
}

export function isVictorRockGroundId(groundId: string): boolean {
  return groundId.startsWith(VICTOR_GROUND_PREFIX);
}

export function rockIdFromGroundId(groundId: string): string | null {
  return isVictorRockGroundId(groundId)
    ? groundId.slice(VICTOR_GROUND_PREFIX.length)
    : null;
}

// ---------------------------------------------------------------------
// The landing aprons, in the GROUND frame. The GroundView tile is
// FIELD_W × FIELD_D centred on (0,0); the rock's heart stands at the
// tile centre, and the two aprons mirror the belt frame's landing
// spots (victorLandingSpots: near +z, far −z, 120 m off the heart).
// The near apron is the door shore: the command post + exit door
// stand at the tile's +z edge, the hero spawns beside the door — the
// near apron is the ground you arrive on.
// ---------------------------------------------------------------------

export const ROCK_APRON_NEAR = { x: 0, z: 120 } as const;
export const ROCK_APRON_FAR = { x: 0, z: -120 } as const;
/** The flat disc carved around each apron, metres. */
export const ROCK_APRON_RADIUS_M = 36;

const APRONS = [ROCK_APRON_NEAR, ROCK_APRON_FAR] as const;

// ---------------------------------------------------------------------
// The registry (site-ground pattern).
// ---------------------------------------------------------------------

const rockByGroundId = new Map<string, SpaceRock>();

export function registerVictorRock(rock: SpaceRock): void {
  rockByGroundId.set(groundIdForRock(rock), rock);
}

export function victorRockByGroundId(groundId: string): SpaceRock | undefined {
  return rockByGroundId.get(groundId);
}

// ---------------------------------------------------------------------
// The terrain. A rolling seeded field in the ground-height family's
// shape — broad undulation plus five soft hills keyed by the rock id
// — with the aprons carved flat: inside an apron's radius the height
// IS the apron's height; the rim blends over the outer third so no
// cliff stands where a ship sets down. Deterministic in (rock.id,
// x, z): the renderer and every judge sample the same function.
// ---------------------------------------------------------------------

function rockBaseHeight(rock: SpaceRock, x: number, z: number): number {
  const seedKey = `victor:${rock.id}`;
  // Broad undulation off the rock's own seed (the ground-model
  // hash01, discriminator baked into the key — space-belts' pattern).
  const und =
    Math.sin(x * 0.011 + hash01(`${seedKey}:u1`) * 40) * 1.1 +
    Math.cos(z * 0.013 + hash01(`${seedKey}:u2`) * 40) * 0.9 +
    Math.sin((x + z) * 0.021 + hash01(`${seedKey}:u3`) * 40) * 0.5;
  // Five soft hills, nowhere near the aprons (kept off the centre
  // column so the landing ground stays honest).
  let hills = 0;
  for (let i = 0; i < 5; i++) {
    const hx = (hash01(`${seedKey}:h${i}x`) - 0.5) * 420;
    const hz = (hash01(`${seedKey}:h${i}z`) - 0.5) * 220 + (i % 2 === 0 ? 60 : -60);
    const peak = 3 + hash01(`${seedKey}:h${i}p`) * 7;
    const d2 = (x - hx) * (x - hx) + (z - hz) * (z - hz);
    const fall = Math.max(0, 1 - d2 / (95 * 95));
    hills += peak * fall * fall;
  }
  return und + hills;
}

export function rockGroundHeightAt(rock: SpaceRock, x: number, z: number): number {
  const base = rockBaseHeight(rock, x, z);
  let h = base;
  for (const apron of APRONS) {
    const apronH = rockBaseHeight(rock, apron.x, apron.z);
    const d = Math.hypot(x - apron.x, z - apron.z);
    if (d >= ROCK_APRON_RADIUS_M) continue;
    // Flat inside 60% of the radius, blending to the field at the rim.
    const t = Math.min(1, Math.max(0, (d - ROCK_APRON_RADIUS_M * 0.6) / (ROCK_APRON_RADIUS_M * 0.4)));
    const flat = apronH + (base - apronH) * (t * t * (3 - 2 * t));
    h = d <= ROCK_APRON_RADIUS_M * 0.6 ? apronH : flat;
  }
  return h;
}

/** The sampler groundHeightAt calls: null for a non-victor id or an
 *  unregistered rock (the caller falls back to the generic field). */
export function rockGroundHeightSampler(
  groundId: string,
): ((x: number, z: number) => number) | null {
  if (!isVictorRockGroundId(groundId)) return null;
  const rock = rockByGroundId.get(groundId);
  if (!rock) return null;
  return (x, z) => rockGroundHeightAt(rock, x, z);
}
