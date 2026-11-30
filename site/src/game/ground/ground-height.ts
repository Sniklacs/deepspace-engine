// ============================================================================
// GROUND HEIGHT — one land, read three ways (owner, Nov 4 2026, off the
// Project Visitor films: "terrain... it really makes a difference").
//
// THE LAW: the hill you see from orbit IS the hill under your boots.
//
// The beachhead satellite (beachhead-satellite.ts fieldBake) shades five
// seeded hills per beachhead from `${id}:hill:${k}:x|y|r` rolls. This module
// takes THE SAME rolls — same hash, same placement law — and gives them
// height: `groundHeightAt(beachheadId, x, z)` in METERS over the ground
// tile (the 520 × 320 m field ground-model.ts fights on, which is the same
// normalized space the satellite bakes: FIELD_BAKE maps norm linearly in
// both axes, and the tile maps norm → meters through normToMeters).
//
// Consumers:
//   • the ground JUDGE (ground-fight.ts) — a crest blocks a shot line like
//     a wall does; climbing costs speed. The judge reads the EXACT function.
//   • the GroundView RENDER — reads a bilinear grid SAMPLER of this same
//     function (createHeightSampler), so what the player sees is what the
//     judge rules, to within centimeters of interpolation.
//   • any other ground (Cradle home section, resource sites) keys the same
//     function by its own id — one truth, many fields.
//
// Between the hills the land is never billiard-flat: two octaves of seeded
// value noise roll ±0.75 m under everything. Total relief across a tile:
// roughly 3–12 m — rises a man can crest, fought-over ground, not mountains.
// Hills SUM: where two seeded hills overlap they merge into one massif and
// the higher summit rules the shoulder — the satellite's glows overlap the
// same way. Every hill center still carries its own peak height; a center
// on a bigger neighbor's skirt stands on a slope, not a false summit.
//
// Pure, deterministic, seeded — the same ground on every device, forever.
// Heights are always DERIVED from (beachheadId, x, z); nothing stores a y.
// ============================================================================

import { FIELD_D, FIELD_W, hash01, normToMeters } from "./ground-model";
import { siteGroundHeightSampler } from "../site-ground";
import { rockGroundHeightSampler } from "../rock-ground";

/** Hills per beachhead — the satellite's count, not a new choice. */
export const GROUND_HILL_COUNT = 5;

/** Peak band, meters: the satellite rolls position and radius; the height
 *  roll is a fourth draw on the same hash family (`:h`), so the orbit
 *  picture and the ground truth can never disagree about WHICH hill. */
export const HILL_PEAK_MIN_M = 4.5;
export const HILL_PEAK_SPAN_M = 7.0;

export interface GroundHill {
  /** Center, ground meters. */
  cx: number;
  cz: number;
  /** Elliptical radii, ground meters (the satellite's norm circle read
   *  through the tile's two scales: hr·FIELD_W by hr·FIELD_D). */
  rx: number;
  rz: number;
  /** Summit height above the undulation datum, meters. */
  peak: number;
}

const hillCache = new Map<string, GroundHill[]>();

/** The beachhead's five hills — the satellite's seeds, in ground meters.
 *  Mirrors beachhead-satellite.ts fieldBake's hill loop parameter for
 *  parameter; a test pins the agreement so the two can never drift. */
export function beachheadHills(beachheadId: string): GroundHill[] {
  const hit = hillCache.get(beachheadId);
  if (hit) return hit;
  const hills: GroundHill[] = [];
  for (let k = 0; k < GROUND_HILL_COUNT; k++) {
    const hx = 0.08 + 0.84 * hash01(`${beachheadId}:hill:${k}:x`);
    const hy = 0.48 + 0.44 * hash01(`${beachheadId}:hill:${k}:y`);
    const hr = 0.07 + 0.06 * hash01(`${beachheadId}:hill:${k}:r`);
    const peak = HILL_PEAK_MIN_M + HILL_PEAK_SPAN_M * hash01(`${beachheadId}:hill:${k}:h`);
    const c = normToMeters(hx, hy);
    hills.push({ cx: c.x, cz: c.z, rx: hr * FIELD_W, rz: hr * FIELD_D, peak });
  }
  hillCache.set(beachheadId, hills);
  return hills;
}

// ---- the rolling ground between hills --------------------------------------
//
// Integer-lattice value noise (the terrain-field.ts pattern): fast enough
// to sample per shot-line step, deterministic on every device. The seed is
// the beachhead id folded to an int once — the hills carry the identity
// that must match the satellite; the undulation only has to be stable.

function fnvInt(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

function hash2i(ix: number, iz: number, seed: number): number {
  let h = seed ^ Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function valueNoise(x: number, z: number, cell: number, seed: number): number {
  const ix = Math.floor(x / cell);
  const iz = Math.floor(z / cell);
  const fx = x / cell - ix;
  const fz = z / cell - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2i(ix, iz, seed);
  const b = hash2i(ix + 1, iz, seed);
  const c = hash2i(ix, iz + 1, seed);
  const d = hash2i(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

const seedCache = new Map<string, number>();
function undulationAt(beachheadId: string, x: number, z: number): number {
  let seed = seedCache.get(beachheadId);
  if (seed === undefined) {
    seed = fnvInt(`${beachheadId}:undulation`);
    seedCache.set(beachheadId, seed);
  }
  // ±0.55 m of broad swell (56 m cells) + ±0.20 m of grain (23 m cells).
  return (valueNoise(x, z, 56, seed) - 0.5) * 1.1
    + (valueNoise(x, z, 23, seed ^ 0x9e3779b9) - 0.5) * 0.4;
}

// ---- the one height truth ---------------------------------------------------

/** Ground height in meters at (x, z) on the beachhead's tile. The hills
 *  ride a (1−d²)² profile — zero gradient at the summit, so a hill center
 *  is a true local maximum: stand on the seed point and every step is down. */
export function groundHeightAt(beachheadId: string, x: number, z: number): number {
  // SITE GROUND (The Site Build, Nov 7 2026): a `site:` id samples the
  // section's own terrain through the survey window (game/site-ground
  // .ts) — the site's ground is its section's ground, never the
  // generic five-hill field. createHeightSampler below builds from
  // this function, so render and judge stay one truth here too.
  const site = siteGroundHeightSampler(beachheadId);
  if (site) return site(x, z);
  // A Victor Rock's own ground (space follow-ons, Nov 9 2026): the
  // rock's seeded field with its landing aprons carved flat
  // (game/rock-ground.ts) — same registry seam as the sites.
  const rock = rockGroundHeightSampler(beachheadId);
  if (rock) return rock(x, z);
  let h = undulationAt(beachheadId, x, z);
  for (const hill of beachheadHills(beachheadId)) {
    const dx = (x - hill.cx) / hill.rx;
    const dz = (z - hill.cz) / hill.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= 1) continue;
    const p = 1 - d2;
    h += hill.peak * p * p;
  }
  return h;
}

/** A height function bound to one beachhead — the shape the judge and the
 *  movement code carry around. Same truth as groundHeightAt. */
export type GroundHeightFn = (x: number, z: number) => number;

export function groundHeightFn(beachheadId: string): GroundHeightFn {
  return (x, z) => groundHeightAt(beachheadId, x, z);
}

// ---- the render's read: a bilinear grid over the same truth -----------------

export interface HeightSampler {
  /** Bilinear height at (x, z); clamps to the grid edge outside. */
  at(x: number, z: number): number;
  /** Hillshade delta in [−0.18, +0.18] from the grid gradient — light from
   *  the north-west (the shore side), the satellite's little brother. */
  shade(x: number, z: number): number;
  /** OPEN BORDERS (Nov 9 2026): tell the sampler where the eye stands
   *  this frame. The roam sampler re-centres its window on the focus;
   *  the fixed tile sampler needs no focus and omits it. Optional by
   *  design — every other reader keeps the two-method contract. */
  focus?(x: number, z: number): void;
}

const SAMPLER_CELL_M = 2.5;
const samplerCache = new Map<string, HeightSampler>();

/** Build (once per beachhead) a 2.5 m grid of groundHeightAt over the tile
 *  plus a margin, for per-frame reads: floor shading, projection, figure
 *  occlusion. The judge never reads this — it reads the exact function —
 *  but the two agree to interpolation error (centimeters). */
export function createHeightSampler(beachheadId: string): HeightSampler {
  const hit = samplerCache.get(beachheadId);
  if (hit) return hit;
  const x0 = -FIELD_W / 2 - 12;
  const z0 = -FIELD_D / 2 - 12;
  const nx = Math.ceil((FIELD_W + 24) / SAMPLER_CELL_M) + 1;
  const nz = Math.ceil((FIELD_D + 24) / SAMPLER_CELL_M) + 1;
  const grid = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      grid[j * nx + i] = groundHeightAt(beachheadId, x0 + i * SAMPLER_CELL_M, z0 + j * SAMPLER_CELL_M);
    }
  }
  const at = (x: number, z: number): number => {
    const fx = Math.min(Math.max((x - x0) / SAMPLER_CELL_M, 0), nx - 1.001);
    const fz = Math.min(Math.max((z - z0) / SAMPLER_CELL_M, 0), nz - 1.001);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const a = grid[iz * nx + ix];
    const b = grid[iz * nx + ix + 1];
    const c = grid[(iz + 1) * nx + ix];
    const d = grid[(iz + 1) * nx + ix + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  };
  const shade = (x: number, z: number): number => {
    const e = SAMPLER_CELL_M;
    const gx = (at(x + e, z) - at(x - e, z)) / (2 * e);
    const gz = (at(x, z + e) - at(x, z - e)) / (2 * e);
    // Light from the north-west: a slope facing −x/−z catches it.
    const s = (gx * 0.62 + gz * 0.62) * 0.55;
    return Math.max(-0.18, Math.min(0.18, s));
  };
  const sampler: HeightSampler = { at, shade };
  samplerCache.set(beachheadId, sampler);
  return sampler;
}

// ---- the roam sampler: the same window, following the body ---------------
//
// OPEN BORDERS (Nov 9 2026): bodies roam sections now, and the fixed
// sampler's grid (the tile + 12 m) clamps flat beyond it — the judge's
// truth keeps rolling while the eye's copy froze at the edge values.
// This sampler keeps the SAME window (same extent, same 2.5 m cells,
// same bilinear read) but re-bakes it around the FOCUS the view hands
// in once per frame: when the eye wanders past the window's heart, the
// window re-centres on it (quantized to the cell, so the grid never
// shimmers between frames). Reads never re-centre — a far read clamps
// at the window's edge exactly as the fixed sampler clamps at the
// tile's, and the window is ~544 × 344 m, far beyond the drawn horizon
// at the standing pixel budget. One window per ground id; the values
// are the exact truth to interpolation error wherever the window sits,
// because every bake samples groundHeightAt itself.

/** How far the focus may wander inside the window before it re-bakes. */
const ROAM_FOCUS_DEAD_M = 48;

const roamSamplerCache = new Map<string, HeightSampler>();

export function createRoamHeightSampler(beachheadId: string): HeightSampler {
  const hit = roamSamplerCache.get(beachheadId);
  if (hit) return hit;
  const winW = FIELD_W + 24;
  const winD = FIELD_D + 24;
  const nx = Math.ceil(winW / SAMPLER_CELL_M) + 1;
  const nz = Math.ceil(winD / SAMPLER_CELL_M) + 1;
  let grid = new Float32Array(nx * nz);
  let cx = 0;
  let cz = 0;
  const bake = (ncx: number, ncz: number): void => {
    const x0 = ncx - winW / 2;
    const z0 = ncz - winD / 2;
    const next = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        next[j * nx + i] = groundHeightAt(beachheadId, x0 + i * SAMPLER_CELL_M, z0 + j * SAMPLER_CELL_M);
      }
    }
    grid = next;
    cx = ncx;
    cz = ncz;
  };
  bake(0, 0);
  const at = (x: number, z: number): number => {
    const x0 = cx - winW / 2;
    const z0 = cz - winD / 2;
    const fx = Math.min(Math.max((x - x0) / SAMPLER_CELL_M, 0), nx - 1.001);
    const fz = Math.min(Math.max((z - z0) / SAMPLER_CELL_M, 0), nz - 1.001);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const a = grid[iz * nx + ix];
    const b = grid[iz * nx + ix + 1];
    const c = grid[(iz + 1) * nx + ix];
    const d = grid[(iz + 1) * nx + ix + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  };
  const shade = (x: number, z: number): number => {
    const e = SAMPLER_CELL_M;
    const gx = (at(x + e, z) - at(x - e, z)) / (2 * e);
    const gz = (at(x, z + e) - at(x, z - e)) / (2 * e);
    const s = (gx * 0.62 + gz * 0.62) * 0.55;
    return Math.max(-0.18, Math.min(0.18, s));
  };
  const focus = (x: number, z: number): void => {
    if (
      Math.abs(x - cx) > winW / 2 - ROAM_FOCUS_DEAD_M ||
      Math.abs(z - cz) > winD / 2 - ROAM_FOCUS_DEAD_M
    ) {
      bake(
        Math.round(x / SAMPLER_CELL_M) * SAMPLER_CELL_M,
        Math.round(z / SAMPLER_CELL_M) * SAMPLER_CELL_M,
      );
    }
  };
  const sampler: HeightSampler = { at, shade, focus };
  roamSamplerCache.set(beachheadId, sampler);
  return sampler;
}
