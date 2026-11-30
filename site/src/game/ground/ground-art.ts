// ============================================================================
// GROUND ART — the beachhead's LOOK, as pure pixels + fields
// (owner Oct 24 2026: "the ground is blotchy and dirty and nasty and
// doesn't look good — get your artwork out and make that shit right",
// and "I want real looking mechanical graphics").
//
// This module owns everything the raycaster SAMPLES but does not
// decide: painterly tileable terrain materials, the world-space blend
// field that mixes them, the dressing grid (scorch / worn paths /
// debris, baked per scene from the layout), armored bunker plating +
// door faces, and per-kind turret machinery. All of it is DOM-free
// and deterministic — the suite pins tileability, blend continuity and
// dressing determinism; GroundView only wraps pixels and casts rays.
//
// MATERIALS (tile = 512px over TILE_METERS, shared with the wall set;
// 256px until the graphics re-render, Nov 6 2026):
//   ash    — cracked ash-earth, the Ashen Wastes' walking surface.
//   basalt — dark fractured rock, the high ground of the blend field.
//   scorch — glassy black burn with ember veins, where the field
//            runs hottest (and where dressing says a fight happened).
// ============================================================================
import { hash01, type BakedPixels, type GroundBox, type HolderKind } from "./ground-model";

// ---- fast tileable value noise (integer hash — the floor loop calls
// this per pixel; the string-keyed hash01 of ground-model is far too
// slow for that, so the lattice here hashes integers) ----------------

/** Deterministic integer lattice hash → 0..1. Period-free: callers
 *  wrap lattice coords themselves when they need tiling. */
export function latticeHash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise over a lattice that WRAPS at `period` cells —
 *  tileable by construction. x/y are in lattice cells. */
export function tileNoiseFast(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = (n: number) => ((n % period) + period) % period;
  const a = latticeHash(w(ix), w(iy), seed);
  const b = latticeHash(w(ix + 1), w(iy), seed);
  const c = latticeHash(w(ix), w(iy + 1), seed);
  const d = latticeHash(w(ix + 1), w(iy + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Fractal sum — 3 octaves of the wrapping noise. Still tileable at
 *  `period` cells when every octave's period divides it evenly. */
export function fbmTile(x: number, y: number, period: number, seed: number): number {
  let v = 0;
  let amp = 0.55;
  let p = period;
  let f = 1;
  for (let o = 0; o < 3; o++) {
    v += amp * tileNoiseFast(x * f, y * f, p, seed + o * 7);
    amp *= 0.5;
    p = Math.max(1, Math.round(p / 2));
    f *= 2;
  }
  return v; // ~0..0.96
}

// ---- the blend field --------------------------------------------------
//
// World-space material weights at a ground point, in meters. Two
// slow fields decide: ELEVATION (basalt shoulders up where it runs
// high) and HEAT (scorch where the ridged field spikes — ember-veined
// burns, the same read as the globe's blight ramp). Both fields are
// continuous, so materials melt into each other instead of tiling
// into blotches; the per-tile detail inside each material does the
// close-up work.

export interface MaterialWeights {
  ash: number;
  basalt: number;
  scorch: number;
}

/** Blend cell: the fields repeat every BLEND_PERIOD meters so a long
 *  walk never sees the same shoulder twice within sight. */
export const BLEND_PERIOD_M = 96;

export function materialWeights(wx: number, wz: number): MaterialWeights {
  // fbmTile's empirical range is ~0.05..0.63 (median ~0.36) — the
  // thresholds below are calibrated to that curve, not to 0..1:
  // basalt takes the top decile of the elevation field, scorch only
  // the fierce crests of the heat field (dressing adds the rest,
  // where the fighting actually happened).
  const elev = fbmTile(wx / 12, wz / 12, BLEND_PERIOD_M / 12, 101);
  const heatN = fbmTile(wx / 12 + 31.7, wz / 12 + 11.3, BLEND_PERIOD_M / 12, 202);
  const basalt = Math.min(1, Math.max(0, (elev - 0.4) * 3.4));
  const heatRaw = Math.min(1, Math.max(0, (heatN - 0.46) * 3.8));
  // Scorch sits in the low ground (burns pool); basalt wins the tops.
  const scorch = Math.pow(heatRaw, 1.4) * (1 - basalt * 0.85);
  const ash = Math.max(0, 1 - basalt - scorch);
  const sum = ash + basalt + scorch || 1;
  return { ash: ash / sum, basalt: basalt / sum, scorch: scorch / sum };
}

// ---- the dressing grid ------------------------------------------------
//
// Per-scene ground truth the tiles can't know: scorch decals where
// fighting happened around the bunkers, the worn path from the shore
// to each bunker's door (boots polish ash pale), debris speckle near
// structures. Baked once per scene at CELL meters; the floor loop
// reads the nearest cell and dithers with fine noise so the coarse
// grid never bands.

export const DRESS_CELL_M = 4;

export interface DressingGrid {
  cellM: number;
  gw: number;
  gh: number;
  /** 0..1 scorch decal strength per cell. */
  scorch: Float32Array;
  /** 0..1 worn-path strength per cell. */
  path: Float32Array;
  /** 0..1 debris strength per cell. */
  debris: Float32Array;
}

/** Deterministic per-scene dressing. `fieldW/fieldD` in meters,
 *  `boxes` the scene's solids (bunkers dress hardest). Door = each
 *  bunker's shore-side face center; the path runs door → shore and
 *  door → rear staging lane. */
export function buildDressingGrid(
  fieldW: number,
  fieldD: number,
  boxes: GroundBox[],
): DressingGrid {
  const gw = Math.ceil(fieldW / DRESS_CELL_M);
  const gh = Math.ceil(fieldD / DRESS_CELL_M);
  const scorch = new Float32Array(gw * gh);
  const path = new Float32Array(gw * gh);
  const debris = new Float32Array(gw * gh);
  const at = (arr: Float32Array, gx: number, gz: number, v: number) => {
    if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) return;
    const i = gz * gw + gx;
    if (v > arr[i]) arr[i] = v;
  };
  const splat = (arr: Float32Array, wx: number, wz: number, radiusM: number, peak: number, seedKey: string) => {
    const rCells = Math.ceil(radiusM / DRESS_CELL_M);
    const cgx = Math.floor((wx + fieldW / 2) / DRESS_CELL_M);
    const cgz = Math.floor((wz + fieldD / 2) / DRESS_CELL_M);
    for (let dz = -rCells; dz <= rCells; dz++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        const px = (cgx + dx + 0.5) * DRESS_CELL_M - fieldW / 2;
        const pz = (cgz + dz + 0.5) * DRESS_CELL_M - fieldD / 2;
        const d = Math.hypot(px - wx, pz - wz);
        if (d > radiusM) continue;
        const fall = 1 - d / radiusM;
        const jitter = 0.55 + hash01(`${seedKey}:${cgx + dx}:${cgz + dz}`) * 0.45;
        at(arr, cgx + dx, cgz + dz, Math.min(1, peak * fall * fall * jitter + peak * 0.25 * jitter));
      }
    }
  };
  for (const b of boxes) {
    if (b.kind === "bunker") {
      // Battle scorch crowds the shore face — that's where fire lands.
      const faceZ = b.cz - b.hd - 2.5;
      splat(scorch, b.cx, faceZ, Math.max(b.hw, 7), 0.85, `dress:scorch:${b.id}`);
      splat(scorch, b.cx + b.hw * 0.5, b.cz + b.hd * 0.4, 5, 0.4, `dress:scorch2:${b.id}`);
      // Debris apron all around the structure.
      splat(debris, b.cx, b.cz, Math.max(b.hw, b.hd) + 5, 0.75, `dress:debris:${b.id}`);
      // The worn path: door (shore face center) straight to the shore
      // edge, and a spur to the rear lane. Walked as a series of soft
      // stamps so the strip reads continuous.
      const doorX = b.cx;
      const doorZ = b.cz - b.hd;
      for (let z = doorZ; z > -fieldD / 2 + 4; z -= 3) {
        splat(path, doorX, z, 3.4, 0.8, `dress:path:${b.id}`);
      }
      for (let z = doorZ; z < b.cz + b.hd + 10; z += 3) {
        splat(path, doorX, z, 3.0, 0.55, `dress:pathspur:${b.id}`);
      }
    } else if (b.kind === "rock") {
      splat(debris, b.cx, b.cz, 3.5, 0.5, `dress:rockdebris:${b.id}`);
    }
  }
  return { cellM: DRESS_CELL_M, gw, gh, scorch, path, debris };
}

/** Nearest-cell dressing sample at a world point (meters). */
export function sampleDressing(
  g: DressingGrid,
  fieldW: number,
  fieldD: number,
  wx: number,
  wz: number,
): { scorch: number; path: number; debris: number } {
  const gx = Math.min(g.gw - 1, Math.max(0, Math.floor((wx + fieldW / 2) / g.cellM)));
  const gz = Math.min(g.gh - 1, Math.max(0, Math.floor((wz + fieldD / 2) / g.cellM)));
  const i = gz * g.gw + gx;
  return { scorch: g.scorch[i], path: g.path[i], debris: g.debris[i] };
}

// ---- painterly material tiles ------------------------------------------
//
// The DETAIL half of the floor: three tileable materials, baked once,
// sampled by the raycaster at world-meter scale and blended by the
// floor map (below). Each tile is painted, not filled — grain,
// cracks, flecks and wear inside every material, so boots-close
// ground reads as GROUND, never as a color.

export const ASH_TILE_M = 8;
export const BASALT_TILE_M = 10;
export const SCORCH_TILE_M = 8;

function pxWriter(data: Uint8ClampedArray, size: number) {
  return (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    const i = (y * size + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  };
}
/** Ridged noise: 1 at the field's midline, 0 at its extremes — the
 *  crack/vein profile. */
function ridge(n: number): number {
  return 1 - Math.abs(2 * n - 1);
}

/** ASH — cracked ash-earth: warm grey-brown drifts, a web of darker
 *  cracks, pale ash settling in the lows, stone flecks. */
export function bakeAshTile(): BakedPixels {
  // 512 since the graphics re-render (Nov 6 2026): every pixel-space
  // divisor below doubled with the size, so the painted picture is
  // identical — it just carries 4x the texels (64/m over ASH_TILE_M).
  const size = 512;
  const data = new Uint8ClampedArray(size * size * 4);
  const put = pxWriter(data, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = x / 64; // 8 cells across — fbm period 8 tiles
      const cy = y / 64;
      const broad = fbmTile(cx, cy, 8, 301);
      const drift = fbmTile(cx + 13.7, cy + 5.1, 8, 302);
      const grain = fbmTile(x / 8, y / 8, 64, 303);
      let r = 99 + (broad - 0.36) * 62;
      let g = 86 + (broad - 0.36) * 52;
      let b = 70 + (broad - 0.36) * 40;
      // Pale ash drifts settle where the second field runs high.
      const pale = Math.max(0, (drift - 0.44) * 2.6);
      r += pale * 26;
      g += pale * 24;
      b += pale * 18;
      // The crack web — two scales of ridged field, dark and warm.
      const crack1 = Math.pow(ridge(fbmTile(x / 32, y / 32, 16, 304)), 14);
      const crack2 = Math.pow(ridge(fbmTile(x / 16, y / 16, 32, 305)), 24);
      const crack = Math.min(1, crack1 * 0.85 + crack2 * 0.5);
      r = r * (1 - crack * 0.52) + 22 * crack * 0.52;
      g = g * (1 - crack * 0.52) + 16 * crack * 0.52;
      b = b * (1 - crack * 0.52) + 12 * crack * 0.52;
      // Stone flecks — a hard little glint or a dark pebble.
      const fleck = latticeHash(Math.floor(x / 8), Math.floor(y / 8), 306);
      if (fleck > 0.965) { r *= 1.35; g *= 1.32; b *= 1.3; }
      else if (fleck < 0.03) { r *= 0.72; g *= 0.72; b *= 0.74; }
      const k = 0.92 + grain * 0.17;
      put(x, y, r * k, g * k, b * k);
    }
  }
  return { size, data };
}

/** BASALT — fractured rock: blue-grey strata, fine fracture lines,
 *  crystal glints in the breaks. */
export function bakeBasaltTile(): BakedPixels {
  // 512 since the graphics re-render (Nov 6 2026) — divisors doubled
  // with the size; same picture, 4x the texels.
  const size = 512;
  const data = new Uint8ClampedArray(size * size * 4);
  const put = pxWriter(data, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const broad = fbmTile(x / 128, y / 128, 4, 401);
      const warp = fbmTile(x / 64, y / 64, 8, 402) * 28;
      const strata = 0.5 + 0.5 * Math.sin((y + warp) * ((Math.PI * 2 * 9) / size));
      const grain = fbmTile(x / 8, y / 8, 64, 403);
      let r = 56 + (broad - 0.36) * 40 + strata * 9;
      let g = 59 + (broad - 0.36) * 40 + strata * 9;
      let b = 66 + (broad - 0.36) * 42 + strata * 10;
      const frac = Math.pow(ridge(fbmTile(x / 20, y / 20, 26, 404)), 18);
      r *= 1 - frac * 0.45;
      g *= 1 - frac * 0.45;
      b *= 1 - frac * 0.42;
      const glint = latticeHash(Math.floor(x / 4), Math.floor(y / 4), 405);
      if (glint > 0.978) { r += 62; g += 64; b += 66; }
      const k = 0.93 + grain * 0.15;
      put(x, y, r * k, g * k, b * k);
    }
  }
  return { size, data };
}

/** SCORCH — glassy burn: near-black crust plates with a vitreous
 *  sheen, and EMBER VEINS running hot through the cracks. The ALPHA
 *  channel is the ember mask (255 = live ember) — the raycaster
 *  breathes those texels with a wind-phased pulse (the Animation
 *  Law: glow breathes, never steps). */
export function bakeScorchTile(): BakedPixels {
  // 512 since the graphics re-render (Nov 6 2026) — divisors doubled
  // with the size; same picture, 4x the texels.
  const size = 512;
  const data = new Uint8ClampedArray(size * size * 4);
  const put = pxWriter(data, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const plates = fbmTile(x / 64, y / 64, 8, 501);
      const sheen = fbmTile(x / 32, y / 32, 16, 502);
      const grain = fbmTile(x / 8, y / 8, 64, 503);
      const step = Math.floor(plates * 5) / 5; // crust plate steps
      let r = 16 + step * 16 + sheen * 10;
      let g = 13 + step * 12 + sheen * 7;
      let b = 12 + step * 11 + sheen * 9;
      // Ember veins — ridged field, thin and fierce.
      const veinN = fbmTile(x / 32, y / 32, 16, 504);
      const vein = Math.pow(ridge(veinN), 22);
      const halo = Math.pow(ridge(veinN), 5);
      r += halo * 62 + vein * 205;
      g += halo * 16 + vein * 88;
      b += halo * 3 + vein * 14;
      // Ash dusting blows across the burn in patches.
      const dust = Math.max(0, (fbmTile(x / 64 + 9.4, y / 64 + 3.3, 8, 505) - 0.46) * 2.2);
      r = r * (1 - dust * 0.5) + 92 * dust * 0.5;
      g = g * (1 - dust * 0.5) + 80 * dust * 0.5;
      b = b * (1 - dust * 0.5) + 64 * dust * 0.5;
      const k = 0.93 + grain * 0.14;
      const ember = vein > 0.42 ? 255 : 0;
      put(x, y, r * k, g * k, b * k, ember);
    }
  }
  return { size, data };
}

// ---- the near-field detail tile ----------------------------------------
//
// Boot-level grain (re-pass, Oct 25 2026 — the owner's grade: "the
// ground goes blocky up close"). The material tiles paint at 8–10 m
// across; at first-person distance one texel spans centimeters and
// the eye reads the sampling grid, not the ground. This tile is a
// NEUTRAL multiplier field at DETAIL_TILE_M across — fine ash grain,
// micro-cracks, pebble flecks — stored around mid-grey (128 = ×1.0)
// and multiplied into the floor only within ~20 m of the camera,
// fading out with distance so the far field (and the frame budget)
// never pay for it. It carries no color of its own: the materials
// keep their hues, the detail only gives them grain to hold up
// at boot level.

export const DETAIL_TILE_M = 2;

export function bakeDetailTile(): BakedPixels {
  const size = 256;
  const data = new Uint8ClampedArray(size * size * 4);
  const put = pxWriter(data, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Fine grain — 2px cells, wrapped: the hand-feel of ash.
      const grain = fbmTile(x / 2, y / 2, 128, 701);
      let v = 0.5 + (grain - 0.34) * 0.62;
      // Micro-cracks — a finer ridged web than any material carries.
      const crack = Math.pow(ridge(fbmTile(x / 8, y / 8, 32, 702)), 16);
      v -= crack * 0.20;
      // Pebble flecks — a glint or a dark stone, sparse.
      const fleck = latticeHash(Math.floor(x / 2), Math.floor(y / 2), 703);
      if (fleck > 0.986) v += 0.17;
      else if (fleck < 0.014) v -= 0.14;
      const g = Math.max(0.22, Math.min(0.86, v)) * 255;
      put(x, y, g, g, g);
    }
  }
  return { size, data };
}

export interface MaterialTiles {
  ash: BakedPixels;
  basalt: BakedPixels;
  scorch: BakedPixels;
}
export function bakeMaterialTiles(): MaterialTiles {
  return { ash: bakeAshTile(), basalt: bakeBasaltTile(), scorch: bakeScorchTile() };
}

// ---- the star fields (hud fix, Nov 22 2026) ------------------------------
//
// Stars are POINTS, not cells. The old sky lit a whole lattice cell
// per star — at a 512×90 lattice over the 1024×160 bake, one "star"
// was a ~2×1.8 px flat rectangle, stretched again by the panorama
// into the white boxes and dashes the owner convicted ("that sky
// does not look like a starry sky, it looks like ass"). A star here
// is a jittered point with a gaussian falloff, a size and a
// brightness of its own, warm or cool, splatted into the band from
// a bucketed grid so the bake stays one pass. The grid only decides
// WHERE a star may sit — at most one per cell, jittered anywhere in
// it, most cells empty — never a pattern the eye can lock onto.
interface SkyStar {
  x: number;
  y: number;
  /** Peak brightness added at the star's heart (0–255 scale). */
  b: number;
  /** Gaussian sigma, px — stars vary in size like real ones read. */
  s: number;
  /** 0 cool blue-white · 0.5 neutral · 1 warm ember-white. */
  warm: number;
}
interface StarField {
  cells: Map<number, SkyStar[]>;
  cols: number;
  rows: number;
  cw: number;
  ch: number;
  w: number;
  /** Vertical sigma factor: the panorama samples the band's rows
   *  NEAREST over a taller screen span than its columns get, which
   *  stretches a round star into a dash. Baking the star squashed
   *  by this factor lands it round on the glass. */
  syK: number;
}

function bakeStarField(
  w: number,
  h: number,
  opts: { cols: number; rows: number; vMax: number; occ: number; bMin: number; bMax: number; fade: number; seed: number; syK?: number },
): StarField {
  const cw = w / opts.cols;
  const ch = h / opts.rows;
  const cells = new Map<number, SkyStar[]>();
  for (let j = 0; j < opts.rows; j++) {
    const vC = (j + 0.5) / opts.rows;
    if (vC > opts.vMax) continue;
    for (let i = 0; i < opts.cols; i++) {
      if (latticeHash(i, j, opts.seed) > opts.occ) continue;
      const bright = Math.pow(latticeHash(i, j, opts.seed + 3), 2.6);
      const fadeK = Math.pow(Math.max(0, 1 - vC / opts.vMax), opts.fade);
      const star: SkyStar = {
        x: (i + latticeHash(i, j, opts.seed + 1)) * cw,
        y: (j + latticeHash(i, j, opts.seed + 2)) * ch,
        b: (opts.bMin + (opts.bMax - opts.bMin) * bright) * fadeK,
        s: 0.8 + 0.9 * latticeHash(i, j, opts.seed + 4),
        warm: latticeHash(i, j, opts.seed + 5),
      };
      const key = j * opts.cols + i;
      const arr = cells.get(key);
      if (arr) arr.push(star);
      else cells.set(key, [star]);
    }
  }
  return { cells, cols: opts.cols, rows: opts.rows, cw, ch, w, syK: opts.syK ?? 1 };
}

/** The starlight landing on one bake pixel, summed over the field's
 *  neighbouring cells (the band wraps in u — a star at the seam
 *  shines on both sides). Returns additive [r, g, b]. */
function starLightAt(f: StarField, x: number, y: number): [number, number, number] {
  const ci = Math.floor(x / f.cw);
  const cj = Math.floor(y / f.ch);
  let r = 0;
  let g = 0;
  let b = 0;
  for (let j = cj - 1; j <= cj + 1; j++) {
    if (j < 0 || j >= f.rows) continue;
    for (let ii = -1; ii <= 1; ii++) {
      const i = (((ci + ii) % f.cols) + f.cols) % f.cols;
      const cell = f.cells.get(j * f.cols + i);
      if (!cell) continue;
      for (const s of cell) {
        let dx = x - s.x;
        if (dx > f.w / 2) dx -= f.w;
        else if (dx < -f.w / 2) dx += f.w;
        const dy = y - s.y;
        const sy = s.s * f.syK;
        const qx = dx / (s.s * 3);
        const qy = dy / (sy * 3);
        if (qx * qx + qy * qy > 1) continue;
        const k = s.b * Math.exp(-(dx * dx / (2 * s.s * s.s) + dy * dy / (2 * sy * sy)));
        r += k;
        g += k * (s.warm > 0.66 ? 0.86 : s.warm > 0.33 ? 0.95 : 1.0);
        b += k * (s.warm > 0.66 ? 0.64 : s.warm > 0.33 ? 1.02 : 1.14);
      }
    }
  }
  return [r, g, b];
}

// ---- the sky band --------------------------------------------------------
//
// THE PAINTED SKY (re-pass, Oct 25 2026 — the owner's grade of the
// first art pass: "the sky is a plain rust gradient"). The sky is
// baked ONCE as a panorama strip — azimuth across (wrapping), elevation
// down (row 0 = zenith, last row = the horizon) — and the raycaster
// samples it per column like any other texture, so the sky costs one
// bilinear tap where the flat two-stop gradient used to be computed.
//
// What's painted in, all in the Shatterlands dusk register (ash
// violet over rust over ember — never Earth blue):
//   · the dusk fall itself: near-black ash-violet zenith melting
//     through rust to a hot ember band at the horizon;
//   · the SHORE GLOW: the south glare (azimuth π, where the frame's
//     old analytic glow lived) baked as a wide warm sector, strongest
//     at the horizon;
//   · CLOUDS, two decks: a high deck of thin streaks and a lower deck
//     of slow fbm banks — dark bellies, and their undersides catch
//     the shore glow near the horizon so the sky has DEPTH, near
//     clouds lit from below against the dark up high;
//   · STARS up high, sparse and dim, veiled where cloud crosses;
//   · one dim SISTER WORLD hanging in the south-east — a pale ringed
//     disc, low-contrast: the sealed system's other worlds are up
//     there, and the sky should say so without shouting.

export const SKY_W = 1024;
export const SKY_H = 160;
/** Azimuth (radians, same convention as the frame's sun glow) where
 *  the shore glare centers in the band: u = az / 2π. */
export const SKY_GLOW_AZ = Math.PI;

export interface SkyBand {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

export function bakeSkyBand(): SkyBand {
  const w = SKY_W;
  const h = SKY_H;
  const data = new Uint8ClampedArray(w * h * 4);
  const put = pxWriter(data, w);
  // Wrap distance in u (the band is a cylinder).
  const uDist = (a: number, b: number) => {
    const d = Math.abs(a - b) % 1;
    return d > 0.5 ? 1 - d : d;
  };
  const glowU = SKY_GLOW_AZ / (Math.PI * 2);
  // THE STARS (hud fix, Nov 22 2026): two point fields — a dim
  // scatter everywhere up high, and a sparse bright set — replacing
  // the lattice-cell blocks that read as boxes and dashes.
  const starsDim = bakeStarField(w, h, { cols: 200, rows: 34, vMax: 0.55, occ: 0.42, bMin: 14, bMax: 120, fade: 0.7, seed: 611, syK: 0.62 });
  const starsBright = bakeStarField(w, h, { cols: 80, rows: 14, vMax: 0.5, occ: 0.16, bMin: 120, bMax: 250, fade: 0.7, seed: 613, syK: 0.62 });
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 zenith → 1 horizon
    // The dusk fall: three melts — violet-black → rust → ember.
    const m1 = Math.pow(v, 1.6);
    const m2 = Math.pow(Math.max(0, (v - 0.62) / 0.38), 2);
    let br = 24 + (86 - 24) * m1 + (176 - 86) * m2;
    let bg = 19 + (46 - 19) * m1 + (92 - 46) * m2;
    let bb = 33 + (34 - 33) * m1 + (44 - 34) * m2;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      // Shore glow sector — wide gaussian in azimuth, rising to the
      // horizon; this replaces the frame's old analytic wash.
      const gd = uDist(u, glowU) / 0.30;
      const glow = Math.exp(-gd * gd) * Math.pow(v, 2.4);
      let r = br + glow * 74;
      let g = bg + glow * 30;
      let b = bb + glow * 8;
      // Cloud decks. Noise sampled in wrapped-u cells so the seam
      // never shows: low deck broad banks (period 24 across the
      // whole sky), high deck thin streaks (stretched ×6 in u).
      const lowN = fbmTile(u * 24, v * 5.5 + 40, 24, 601);
      const low = Math.max(0, (lowN - 0.40) * 2.4) * (0.25 + 0.75 * v);
      const highN = fbmTile(u * 72, v * 22 + 90, 72, 602);
      const high = Math.max(0, (highN - 0.52) * 2.8) * Math.max(0, 1 - Math.abs(v - 0.30) / 0.22);
      const cloud = Math.min(1, low * 0.85 + high * 0.5);
      if (cloud > 0.01) {
        // Bellies go dark ash; near the horizon the underside
        // catches the glow instead — lit from below, not black.
        const lit = cloud * Math.pow(v, 3) * (0.35 + glow * 1.1);
        r = r * (1 - cloud * 0.52) + (30 + lit * 190) * cloud * 0.52;
        g = g * (1 - cloud * 0.52) + (24 + lit * 84) * cloud * 0.52;
        b = b * (1 - cloud * 0.52) + (30 + lit * 30) * cloud * 0.52;
      }
      // Stars — only up high, only where the decks leave gaps:
      // point splats with their own sizes and tints, veiled by the
      // same cloud factor that dims everything else up there.
      if (v < 0.55) {
        const veil = 1 - cloud;
        const [sr1, sg1, sb1] = starLightAt(starsDim, x, y);
        const [sr2, sg2, sb2] = starLightAt(starsBright, x, y);
        r += (sr1 + sr2) * veil;
        g += (sg1 + sg2) * veil;
        b += (sb1 + sb2) * veil;
      }
      // The sister world — a pale ringed disc, south-east, dim.
      {
        const dx = uDist(u, 0.80) * 2 * Math.PI * 1.9; // aspect-corrected
        const dy = (v - 0.30) * 3.4;
        const d2 = dx * dx + dy * dy;
        const disc = Math.max(0, 1 - d2 / (0.30 * 0.30));
        if (disc > 0) {
          const shade = 0.82 + 0.18 * (dx / 0.30); // terminator falloff
          const a = Math.pow(disc, 1.5) * 0.30 * shade;
          r = r * (1 - a) + 168 * a;
          g = g * (1 - a) + 148 * a;
          b = b * (1 - a) + 138 * a;
        }
        // The ring: a thin ellipse tilted around the disc.
        const ry = (v - 0.30) * 3.4 * 2.6;
        const ringD = Math.abs(Math.sqrt(dx * dx + ry * ry) - 0.44);
        if (ringD < 0.035 && Math.abs(dx) < 0.52) {
          const a = (1 - ringD / 0.035) * 0.20;
          r = r * (1 - a) + 190 * a;
          g = g * (1 - a) + 168 * a;
          b = b * (1 - a) + 150 * a;
        }
      }
      put(x, y, r, g, b);
    }
  }
  return { w, h, data };
}

// ---- the space band -----------------------------------------------------
//
// THE SKY ABOVE THE SKY (space chapter, Phase 1 — owner, Nov 8 2026:
// "I want to SEE a command ship in space"). When a command ship climbs
// past the surface ceiling into orbit, the raycaster cross-fades the
// painted dusk band to THIS band, sampled on the same cylinder so the
// turn of the head never tears. Baked once, deterministic, in the
// Shatterlands register — and Earth NEVER appears in it (art law):
// what's up here is the sealed system's own sky.
//
//   · near-black ash-violet, deeper than the dusk zenith — orbit is
//     DARK, and the dark is what makes the hull read;
//   · a dense star field, two densities (a fine grain everywhere, a
//     sparse bright set with warm/cool tints) — space is crowded
//     with light at a distance;
//   · one dim nebula wash, rust and ember at very low alpha — the
//     Shatterlands palette thinned to a breath, never a poster;
//   · the SISTER WORLDS, two of them, small and dim: a pale ringed
//     disc (the same sister the dusk band hangs, nearer now) and a
//     smaller rust point of a world — the other five are out there;
//     two is what this sky shows without shouting.

export const SPACE_W = SKY_W;
export const SPACE_H = SKY_H;

export function bakeSpaceBand(): SkyBand {
  const w = SPACE_W;
  const h = SPACE_H;
  const data = new Uint8ClampedArray(w * h * 4);
  const put = pxWriter(data, w);
  const uDist = (a: number, b: number) => {
    const d = Math.abs(a - b) % 1;
    return d > 0.5 ? 1 - d : d;
  };
  // THE STARS (hud fix, Nov 22 2026): the same point fields as the
  // dusk band, denser and brighter — orbit's sky is crowded with
  // light at a distance. The old grain/bright CELL fills shared
  // the dusk defect: flat rectangles for stars.
  const starsDim = bakeStarField(w, h, { cols: 240, rows: 40, vMax: 1, occ: 0.5, bMin: 10, bMax: 90, fade: 0.25, seed: 811, syK: 0.62 });
  const starsBright = bakeStarField(w, h, { cols: 110, rows: 22, vMax: 1, occ: 0.2, bMin: 110, bMax: 255, fade: 0.25, seed: 813, syK: 0.62 });
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 zenith → 1 toward the world below
    // The deep: near-black violet at the zenith, breathing a little
    // warmer toward the horizon where the world's air still tints.
    let br = 5 + 9 * Math.pow(v, 2);
    let bg = 4 + 6 * Math.pow(v, 2);
    let bb = 10 + 14 * Math.pow(v, 2);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let r = br;
      let g = bg;
      let b = bb;
      // The nebula breath — broad fbm, rust-ember, very low alpha,
      // wrapped in u like every cylinder paint here.
      const neb = fbmTile(u * 9, v * 3.2 + 71, 9, 771);
      const nebA = Math.max(0, neb - 0.52) * 0.30;
      if (nebA > 0.003) {
        r += nebA * 96;
        g += nebA * 34;
        b += nebA * 22;
      }
      // The star fields — point splats, dimmed a little toward
      // the world below where its air still tints the deep.
      {
        const veil = 1 - 0.3 * v * v;
        const [sr1, sg1, sb1] = starLightAt(starsDim, x, y);
        const [sr2, sg2, sb2] = starLightAt(starsBright, x, y);
        r += (sr1 + sr2) * veil;
        g += (sg1 + sg2) * veil;
        b += (sb1 + sb2) * veil;
      }
      // The ringed sister — nearer in orbit than she hangs in dusk,
      // still dim: presence, not poster.
      {
        const dx = uDist(u, 0.80) * 2 * Math.PI * 1.9;
        const dy = (v - 0.34) * 3.4;
        const d2 = dx * dx + dy * dy;
        const disc = Math.max(0, 1 - d2 / (0.34 * 0.34));
        if (disc > 0) {
          const shade = 0.80 + 0.20 * (dx / 0.34);
          const a = Math.pow(disc, 1.5) * 0.42 * shade;
          r = r * (1 - a) + 172 * a;
          g = g * (1 - a) + 152 * a;
          b = b * (1 - a) + 142 * a;
        }
        const ry = (v - 0.34) * 3.4 * 2.6;
        const ringD = Math.abs(Math.sqrt(dx * dx + ry * ry) - 0.50);
        if (ringD < 0.035 && Math.abs(dx) < 0.58) {
          const a = (1 - ringD / 0.035) * 0.26;
          r = r * (1 - a) + 196 * a;
          g = g * (1 - a) + 174 * a;
          b = b * (1 - a) + 156 * a;
        }
      }
      // The rust point — a second world, farther, just a lit coal.
      {
        const dx = uDist(u, 0.22) * 2 * Math.PI * 1.9;
        const dy = (v - 0.22) * 3.4;
        const d2 = dx * dx + dy * dy;
        const disc = Math.max(0, 1 - d2 / (0.10 * 0.10));
        if (disc > 0) {
          const a = Math.pow(disc, 1.5) * 0.5;
          r = r * (1 - a) + 168 * a;
          g = g * (1 - a) + 84 * a;
          b = b * (1 - a) + 52 * a;
        }
      }
      put(x, y, r, g, b);
    }
  }
  return { w, h, data };
}

// ---- the floor map ------------------------------------------------------
//
// The WORLD half of the floor, baked once per scene at one texel per
// meter: the blend field's material weights with the dressing baked
// in (fight scorch where the fighting happened, the worn path, the
// debris aprons). Packed RGBA per texel:
//   R = basalt weight · G = scorch weight (field ∪ dressing)
//   B = worn-path strength · A = debris strength
// Ash is the remainder. The raycaster bilinear-samples R/G (weights
// must melt, never step) and nearest-samples B/A.

export const FLOOR_MAP_SCALE = 1; // texels per meter

export interface FloorMap {
  w: number;
  h: number;
  scale: number;
  data: Uint8ClampedArray;
}

export function bakeFloorMap(fieldW: number, fieldD: number, boxes: GroundBox[]): FloorMap {
  const scale = FLOOR_MAP_SCALE;
  const w = Math.ceil(fieldW * scale);
  const h = Math.ceil(fieldD * scale);
  const data = new Uint8ClampedArray(w * h * 4);
  const dress = buildDressingGrid(fieldW, fieldD, boxes);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const wx = (i + 0.5) / scale - fieldW / 2;
      const wz = (j + 0.5) / scale - fieldD / 2;
      const mw = materialWeights(wx, wz);
      const d = sampleDressing(dress, fieldW, fieldD, wx, wz);
      const scorch = Math.min(1, Math.max(mw.scorch, d.scorch * 0.92));
      const basalt = Math.min(mw.basalt, 1 - scorch * 0.6);
      const o = (j * w + i) * 4;
      data[o] = Math.round(basalt * 255);
      data[o + 1] = Math.round(scorch * 255);
      data[o + 2] = Math.round(d.path * 255);
      data[o + 3] = Math.round(d.debris * 255);
    }
  }
  return { w, h, scale, data };
}

/** Reference sampler (the raycaster inlines this same math for
 *  speed; tests pin the layout through here). Returns weights and
 *  dressing strengths at a world point. */
export function floorWeightsAt(
  map: FloorMap,
  fieldW: number,
  fieldD: number,
  wx: number,
  wz: number,
): { basalt: number; scorch: number; ash: number; path: number; debris: number } {
  const gx = (wx + fieldW / 2) * map.scale - 0.5;
  const gz = (wz + fieldD / 2) * map.scale - 0.5;
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const fx = gx - x0;
  const fz = gz - z0;
  const cl = (v: number, m: number) => Math.min(m - 1, Math.max(0, v));
  const read = (xx: number, zz: number, ch: number) =>
    map.data[(cl(zz, map.h) * map.w + cl(xx, map.w)) * 4 + ch] / 255;
  const bilin = (ch: number) =>
    read(x0, z0, ch) * (1 - fx) * (1 - fz) +
    read(x0 + 1, z0, ch) * fx * (1 - fz) +
    read(x0, z0 + 1, ch) * (1 - fx) * fz +
    read(x0 + 1, z0 + 1, ch) * fx * fz;
  const basalt = bilin(0);
  const scorch = bilin(1);
  const xi = Math.round(gx);
  const zi = Math.round(gz);
  return {
    basalt,
    scorch,
    ash: Math.max(0, 1 - basalt - scorch),
    path: read(xi, zi, 2),
    debris: read(xi, zi, 3),
  };
}

// ---- wall + machinery textures -------------------------------------------
//
// The MECHANICAL half (owner: "I want real looking mechanical
// graphics"): armored plating with rivets, bevels and hazard wear;
// a DOOR face that is a door — framed, ribbed, wheeled, lit; and
// emplaced kit painted PER KIND, so a Chaingun reads as a Chaingun
// and a Thunder as a Thunder at twenty meters. Baked in TEX order.

type RGB = [number, number, number];

class Painter {
  data: Uint8ClampedArray;
  size: number;
  constructor(size: number) {
    this.size = size;
    this.data = new Uint8ClampedArray(size * size * 4);
  }
  set(x: number, y: number, [r, g, b]: RGB, a = 255) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    const i = (y * this.size + x) * 4;
    this.data[i] = r;
    this.data[i + 1] = g;
    this.data[i + 2] = b;
    this.data[i + 3] = a;
  }
  mul(x: number, y: number, k: number) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    const i = (y * this.size + x) * 4;
    this.data[i] *= k;
    this.data[i + 1] *= k;
    this.data[i + 2] *= k;
  }
  add(x: number, y: number, [r, g, b]: RGB) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    const i = (y * this.size + x) * 4;
    this.data[i] = Math.min(255, this.data[i] + r);
    this.data[i + 1] = Math.min(255, this.data[i + 1] + g);
    this.data[i + 2] = Math.min(255, this.data[i + 2] + b);
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 255) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.set(x, y, c, a);
  }
  disc(cx: number, cy: number, r: number, fn: (t: number) => RGB) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d <= 1) this.set(x, y, fn(d));
      }
    }
  }
  ring(cx: number, cy: number, r0: number, r1: number, c: RGB) {
    for (let y = Math.floor(cy - r1); y <= cy + r1; y++) {
      for (let x = Math.floor(cx - r1); x <= cx + r1; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d >= r0 && d <= r1) this.set(x, y, c);
      }
    }
  }
  /** A thick segment from (x0,y0) to (x1,y1), stamped as discs. */
  seg(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(len / (w * 0.4)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      this.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w / 2, () => c);
    }
  }
  bake(): BakedPixels {
    return { size: this.size, data: this.data };
  }
}

const HOLDER_BASE: Record<HolderKind, RGB> = {
  mine: [88, 84, 86],
  chorus: [78, 68, 68],
  other: [84, 82, 74],
  none: [74, 74, 78],
  aligned: [86, 78, 94], // a violet-grey steel under the purple trim
  enemy: [90, 74, 74], // a rusted steel under the red trim
};
export const HOLDER_TRIM_RGB: Record<HolderKind, RGB> = {
  mine: [52, 211, 153],
  chorus: [248, 113, 113],
  other: [251, 191, 36],
  none: [140, 146, 155],
  aligned: [192, 132, 252], // PURPLE — the pact (THE COLOR LAW)
  enemy: [239, 68, 68], // RED — war status (THE COLOR LAW)
};

/** Shared metal skin: plate grid with bevels, grain, grime. The
 *  caller paints its machinery over this. */
function metalBase(p: Painter, base: RGB, seed: number, cols: number, rows: number) {
  const s = p.size;
  const pw = s / cols;
  const ph = s / rows;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const plateId = Math.floor(x / pw) + Math.floor(y / ph) * cols;
      const pv = 0.9 + latticeHash(plateId, 7, seed) * 0.2;
      const grain = fbmTile(x / 4, y / 4, Math.max(8, s / 2), seed + 1);
      const lx = (x % pw) / pw;
      const ly = (y % ph) / ph;
      const edge = Math.min(lx, ly, 1 - lx, 1 - ly);
      let k = pv * (0.9 + grain * 0.2);
      if (edge < 0.045) k *= 0.5; // the seam itself
      else if (edge < 0.1) k *= 1.13; // the bevel's lit lip
      const grime = 1 - Math.max(0, (y / s - 0.82)) * 1.1; // ground grime
      p.set(x, y, [base[0] * k * grime, base[1] * k * grime, base[2] * k * grime]);
    }
  }
  // Rivets at every plate corner, inset — a lit dome on a dark seat.
  for (let cy = 0; cy <= rows; cy++) {
    for (let cx = 0; cx <= cols; cx++) {
      const rx = Math.min(s - 4, Math.max(3, cx * pw + (cx === 0 ? 4 : cx === cols ? -4 : 0)));
      const ry = Math.min(s - 4, Math.max(3, cy * ph + (cy === 0 ? 4 : cy === rows ? -4 : 0)));
      p.disc(rx, ry, 2.1, (t) => {
        const v = 150 - t * 70;
        return [v, v, v * 1.04];
      });
    }
  }
}

function hazardBand(p: Painter, y0: number, y1: number, wearSeed: number, fresh = false) {
  const s = p.size;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < s; x++) {
      const on = ((x + (y - y0) * 2) % 26) < 13;
      const wear = fresh ? 0.92 : 0.45 + fbmTile(x / 8, y / 8, 16, wearSeed) * 0.75;
      const c: RGB = on ? [196 * wear + 30, 148 * wear + 22, 34 * wear + 8] : [26, 24, 24];
      p.set(x, y, c);
    }
  }
}

function lightStrip(p: Painter, trim: RGB, seed: number, y = 6) {
  const s = p.size;
  for (let x = 0; x < s; x++) {
    const seg = Math.floor(x / 16);
    const lit = latticeHash(seg, 3, seed) > 0.2;
    for (let dy = 0; dy < 4; dy++) {
      const core = dy === 1 || dy === 2;
      const c: RGB = lit
        ? [trim[0] * (core ? 1 : 0.4), trim[1] * (core ? 1 : 0.4), trim[2] * (core ? 1 : 0.4)]
        : [trim[0] * 0.16, trim[1] * 0.16, trim[2] * 0.16];
      p.set(x, y + dy, c);
    }
    if (lit) for (let dy = 4; dy < 8; dy++) p.add(x, y + dy, [trim[0] * 0.05, trim[1] * 0.05, trim[2] * 0.05]);
  }
}

function scorchStreaks(p: Painter, seed: number, strength = 1) {
  const s = p.size;
  for (let x = 0; x < s; x++) {
    const streak = latticeHash(x, 11, seed);
    if (streak < 0.8) continue;
    const len = s * (0.25 + (streak - 0.8) * 1.8);
    for (let y = 0; y < len; y++) {
      const k = 1 - (streak - 0.8) * 2.4 * strength * (1 - y / len);
      p.mul(x, y, Math.max(0.35, k));
    }
  }
}

/** BUNKER PLATING — armored courses, rivets, hazard wear, the
 *  holder light-strip, a stencil plate in the holder's color. */
export function bakePlatingTexture(holder: HolderKind): BakedPixels {
  const p = new Painter(128);
  metalBase(p, HOLDER_BASE[holder], 601 + holder.length * 13, 2, 3);
  scorchStreaks(p, 611 + holder.length, 0.9);
  lightStrip(p, HOLDER_TRIM_RGB[holder], 621 + holder.length);
  hazardBand(p, 106, 119, 631 + holder.length);
  // The stencil plate: holder-color ID bars, mid-left.
  const trim = HOLDER_TRIM_RGB[holder];
  p.rect(12, 52, 44, 56, [trim[0] * 0.75, trim[1] * 0.75, trim[2] * 0.75]);
  p.rect(12, 60, 32, 64, [trim[0] * 0.55, trim[1] * 0.55, trim[2] * 0.55]);
  p.rect(12, 68, 38, 71, [trim[0] * 0.4, trim[1] * 0.4, trim[2] * 0.4]);
  return p.bake();
}

/** THE DOOR FACE — framed double doors: ribbed panels, lit window
 *  slits, the locking wheel, chevrons at boot height, light leaking
 *  under the seal. Distinct from every angle the plating is not. */
export function bakeDoorTexture(holder: HolderKind): BakedPixels {
  const p = new Painter(128);
  const trim = HOLDER_TRIM_RGB[holder];
  metalBase(p, HOLDER_BASE[holder], 701 + holder.length * 17, 1, 1);
  // The frame: a recessed border with a lit inner lip.
  for (let y = 4; y < 124; y++) {
    for (let x = 4; x < 124; x++) {
      const d = Math.min(x - 4, y - 4, 123 - x, 123 - y);
      if (d < 4) p.mul(x, y, 0.55);
      else if (d < 6) p.mul(x, y, 1.18);
    }
  }
  // Lintel light: a white-core bar in the holder's color + spill.
  for (let x = 14; x < 114; x++) {
    for (let dy = 0; dy < 4; dy++) {
      const core = dy === 1 || dy === 2;
      p.set(x, 10 + dy, core ? [245, 246, 240] : [trim[0] * 0.85, trim[1] * 0.85, trim[2] * 0.85]);
    }
    for (let dy = 4; dy < 20; dy++) p.add(x, 10 + dy, [30 * (1 - dy / 20), 24 * (1 - dy / 20), 12 * (1 - dy / 20)]);
  }
  // The two door panels: recessed, ribbed, center seam between.
  for (const px0 of [14, 66]) {
    const px1 = px0 + 48;
    for (let y = 22; y < 112; y++) {
      for (let x = px0; x < px1; x++) {
        const inner = x > px0 + 5 && x < px1 - 6 && y > 27 && y < 107;
        p.mul(x, y, inner ? 0.82 : 0.62);
        if ((y - 22) % 22 < 2 && y > 24) p.mul(x, y, 1.22); // rib lips
      }
    }
    // Window slit: dark glass, holder light inside, one mullion.
    for (let y = 30; y < 40; y++) {
      for (let x = px0 + 9; x < px1 - 9; x++) {
        const mid = Math.abs(x - (px0 + 24)) < 1.5;
        p.set(x, y, mid ? [20, 20, 22] : [trim[0] * 0.32 + 12, trim[1] * 0.32 + 12, trim[2] * 0.32 + 12]);
      }
    }
  }
  for (let y = 22; y < 112; y++) p.mul(64, y, 0.4); // the meeting seam
  // The locking wheel at the seam: torus + spokes + hub.
  p.ring(64, 72, 8.5, 11.5, [168, 164, 158]);
  p.ring(64, 72, 7.5, 8.5, [70, 68, 66]);
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    p.seg(64 - Math.cos(a) * 8, 72 - Math.sin(a) * 8, 64 + Math.cos(a) * 8, 72 + Math.sin(a) * 8, 2.6, [140, 136, 130]);
  }
  p.disc(64, 72, 3.2, (t) => [120 - t * 50, 116 - t * 48, 110 - t * 44]);
  // Chevrons at boot height + scuffs.
  for (let y = 112; y < 124; y++) {
    for (let x = 10; x < 118; x++) {
      const ph = (x % 24) / 24;
      const on = Math.abs(ph - 0.5) * 12 < y - 111 && y - 111 < 9;
      if (on) p.set(x, y, [150, 112, 30]);
    }
  }
  scorchStreaks(p, 719 + holder.length, 0.5);
  // Light leaking under the seal — the door is LIT from inside.
  for (let x = 30; x < 98; x++) {
    const fall = 1 - Math.abs(x - 64) / 36;
    p.set(x, 125, [trim[0] * fall + 60 * fall, trim[1] * fall + 48 * fall, trim[2] * fall + 20 * fall]);
    p.set(x, 126, [trim[0] * fall * 0.6, trim[1] * fall * 0.6, trim[2] * fall * 0.6]);
  }
  return p.bake();
}

/** THE COMMAND CENTER — the headquarters' own skin (beside the bunker
 *  door family, but NOT a bunker): deeper slate plate, an amber
 *  command light-strip, and the HQ chevron struck big on the wall —
 *  the building a commander reads as HOME from anywhere on the field. */
export function bakeCommandTexture(): BakedPixels {
  const p = new Painter(128);
  const amber: RGB = [255, 176, 84];
  metalBase(p, [66, 68, 78], 901, 3, 2);
  scorchStreaks(p, 911, 0.6);
  lightStrip(p, amber, 921);
  hazardBand(p, 108, 120, 931);
  // The HQ chevron: a broad amber caret struck mid-wall, worn.
  for (const s of [-1, 1]) {
    p.seg(64, 40, 64 + s * 26, 66, 7, [amber[0] * 0.8, amber[1] * 0.8, amber[2] * 0.8]);
    p.seg(64, 58, 64 + s * 26, 84, 7, [amber[0] * 0.55, amber[1] * 0.55, amber[2] * 0.55]);
  }
  p.disc(64, 62, 4.5, (t) => [255 - t * 60, 226 - t * 60, 150 - t * 50]);
  // ID bars under the chevron, stencil-style.
  p.rect(46, 92, 82, 95, [amber[0] * 0.7, amber[1] * 0.7, amber[2] * 0.7]);
  p.rect(54, 98, 74, 101, [amber[0] * 0.45, amber[1] * 0.45, amber[2] * 0.45]);
  return p.bake();
}

/** THE DOOR — the command center's one door, and the game's one way
 *  out: grander than any bunker door, lit warm-white from inside, the
 *  light leaking under the seal. Framed, ribbed, wheeled — a door a
 *  commander can find his way home by. */
export function bakeCommandDoorTexture(): BakedPixels {
  const p = new Painter(128);
  const amber: RGB = [255, 176, 84];
  metalBase(p, [60, 62, 72], 951, 1, 1);
  // The frame: a recessed border with a lit inner lip.
  for (let y = 3; y < 125; y++) {
    for (let x = 3; x < 125; x++) {
      const d = Math.min(x - 3, y - 3, 124 - x, 124 - y);
      if (d < 4) p.mul(x, y, 0.5);
      else if (d < 7) p.mul(x, y, 1.22);
    }
  }
  // Lintel light: warm white core, amber spill down the face.
  for (let x = 12; x < 116; x++) {
    for (let dy = 0; dy < 5; dy++) {
      const core = dy >= 1 && dy <= 3;
      p.set(x, 9 + dy, core ? [250, 244, 228] : [amber[0] * 0.9, amber[1] * 0.9, amber[2] * 0.9]);
    }
    for (let dy = 5; dy < 24; dy++) p.add(x, 9 + dy, [36 * (1 - dy / 24), 26 * (1 - dy / 24), 10 * (1 - dy / 24)]);
  }
  // The two door panels: recessed, ribbed, center seam between.
  for (const px0 of [13, 67]) {
    const px1 = px0 + 48;
    for (let y = 22; y < 114; y++) {
      for (let x = px0; x < px1; x++) {
        const inner = x > px0 + 5 && x < px1 - 6 && y > 27 && y < 109;
        p.mul(x, y, inner ? 0.84 : 0.6);
        if ((y - 22) % 22 < 2 && y > 24) p.mul(x, y, 1.24); // rib lips
      }
    }
    // The window band: warm glass, lit from inside, one mullion.
    for (let y = 32; y < 44; y++) {
      for (let x = px0 + 8; x < px1 - 8; x++) {
        const mid = Math.abs(x - (px0 + 24)) < 1.5;
        p.set(x, y, mid ? [22, 20, 18] : [232, 186, 110]);
      }
    }
  }
  for (let y = 22; y < 114; y++) p.mul(64, y, 0.38); // the meeting seam
  // The locking wheel at the seam — bigger than a bunker's: this is
  // THE wheel, the one everybody turns.
  p.ring(64, 74, 10.5, 14, [178, 172, 164]);
  p.ring(64, 74, 9, 10.5, [74, 72, 70]);
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    p.seg(64 - Math.cos(a) * 9.5, 74 - Math.sin(a) * 9.5, 64 + Math.cos(a) * 9.5, 74 + Math.sin(a) * 9.5, 3, [150, 146, 140]);
  }
  p.disc(64, 74, 3.8, (t) => [130 - t * 55, 126 - t * 52, 118 - t * 48]);
  // Chevrons at boot height + scuffs.
  for (let y = 114; y < 125; y++) {
    for (let x = 10; x < 118; x++) {
      const ph = (x % 24) / 24;
      const on = Math.abs(ph - 0.5) * 12 < y - 113 && y - 113 < 9;
      if (on) p.set(x, y, [170, 128, 36]);
    }
  }
  scorchStreaks(p, 961, 0.4);
  // Light leaking under the seal — home is lit.
  for (let x = 26; x < 102; x++) {
    const fall = 1 - Math.abs(x - 64) / 40;
    p.set(x, 125, [255 * fall, 214 * fall, 120 * fall]);
    p.set(x, 126, [200 * fall, 150 * fall, 70 * fall]);
    p.set(x, 127, [110 * fall, 76 * fall, 30 * fall]);
  }
  return p.bake();
}

// ---- SPIDER TOWERS (Nov 23 2026 — the black-slab structures, drawn in) ---
//
// The owner's ruling: the colony's standing structures — bunkers and
// the command center — stood as flat plating bakes whose faces carry
// no light of their own, so at dawn, dusk, fog and distance they read
// as bare BLACK SLABS (field log, three times over: the pure-black
// Chorus bunker; the Home Ground door monolith, Exhibit 1376; the home
// door again on the Nov 21 walk). The structures are redrawn as what
// the owner ordered: TALL SPIDER TOWERS — a levitating crown held over
// the body on visible MAGNETIC ARCS, a race-themed tower mass, and a
// splayed SPIDER stance of legs with deep shadow bays between them,
// so the building stands ON LEGS and never on a slab edge.
//
// The race seam is the world's: GroundView wires these bakes into the
// standing holder slots (the diplomacy-override pattern) keyed by
// WORLD_CONFIG_PUBLIC.raceLock — the same read the buggy and troop
// skins take. The BODY wears the world's race; the holder light law
// (HOLDER_TRIM_RGB strip + stencil) rides on top, so whose tower it
// is still reads at a glance. Chorus-held structures wear the Chorus
// body whatever the world. The bakes below are the whole skin: the
// positional set (bakePlatingTexture & friends) is untouched, and an
// unlocked world simply never overrides it.

/** The races a tower set is drawn for (the world's raceLock ids). */
export type TowerRace = "draconians" | "watchers" | "grays" | "nephilim" | "anunnaki" | "ashtar";

export function isTowerRace(x: string | null | undefined): x is TowerRace {
  return x === "draconians" || x === "watchers" || x === "grays" || x === "nephilim" || x === "anunnaki" || x === "ashtar";
}

type TowerMotif = "scales" | "fins" | "lens" | "bands" | "steps" | "spines";
type TowerCrown = "spines" | "halo" | "orb" | "horns" | "sunstep" | "sundisc" | "claw";

interface TowerTheme {
  /** The plate the tower is built from. */
  base: RGB;
  /** The lit edge of that plate — bevels, leg edges, fin faces. */
  sheen: RGB;
  /** The race's own light (canon accents, races.ts). */
  light: RGB;
  /** A second metal for blades and crown work, where the race has
   *  one (the gold races); defaults to the sheen. */
  accent2?: RGB;
  motif: TowerMotif;
  crown: TowerCrown;
}

/** Race families, from the races' established art (alliance hall
 *  paintings + canon accents): Draconians black plate / blue scale /
 *  ember seams under an emerald race-light; Watchers white marble and
 *  gold under violet; Grays clinical silver under cyan; Nephilim rust
 *  and bone under burnt orange; Anunnaki aged bronze-gold, stepped;
 *  Ashtar bright white-gold, sleek (shape disambiguates the golds). */
const TOWER_THEMES: Record<TowerRace, TowerTheme> = {
  draconians: { base: [20, 24, 34], sheen: [52, 82, 118], light: [58, 210, 155], motif: "scales", crown: "spines" },
  watchers: { base: [186, 178, 158], sheen: [236, 230, 212], light: [180, 140, 255], accent2: [216, 182, 92], motif: "fins", crown: "halo" },
  grays: { base: [138, 148, 156], sheen: [198, 210, 216], light: [154, 215, 230], motif: "lens", crown: "orb" },
  nephilim: { base: [96, 60, 40], sheen: [158, 102, 60], light: [220, 130, 70], motif: "bands", crown: "horns" },
  anunnaki: { base: [120, 96, 50], sheen: [182, 152, 88], light: [232, 217, 178], motif: "steps", crown: "sunstep" },
  ashtar: { base: [206, 192, 152], sheen: [246, 238, 212], light: [255, 209, 102], accent2: [240, 196, 92], motif: "fins", crown: "sundisc" },
};

/** The Chorus body — near-black, red-lit, jagged. Not a race: the
 *  enemy's towers wear it on any world. */
const CHORUS_TOWER_THEME: TowerTheme = {
  base: [20, 16, 21], sheen: [52, 34, 40], light: [248, 113, 113], motif: "spines", crown: "claw",
};

const EMBER: RGB = [255, 106, 28];

/** A stroke along a circular arc, stamped as discs (the Painter has
 *  no arc primitive; its seg/disc stamps are the house brushes). */
function arcStroke(p: Painter, cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: RGB) {
  const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r / (w * 0.4)));
  for (let s = 0; s <= steps; s++) {
    const a = a0 + (a1 - a0) * (s / steps);
    p.disc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, w / 2, () => c);
  }
}

/** A segment that tapers from w0 to w1 — a leg, a fin, a spike. */
function taperSeg(p: Painter, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: RGB) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len / (Math.min(w0, w1) * 0.35)));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    p.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, (w0 + (w1 - w0) * t) / 2, () => c);
  }
}

/** A disc of light: hot core falling to the plate at its rim. */
function glowDisc(p: Painter, cx: number, cy: number, r: number, core: RGB, rim: RGB) {
  p.disc(cx, cy, r, (t) => [
    core[0] + (rim[0] - core[0]) * t,
    core[1] + (rim[1] - core[1]) * t,
    core[2] + (rim[2] - core[2]) * t,
  ]);
}

/** The levitating crown, per race — floating ABOVE the body, the gap
 *  beneath it bridged only by the magnetic arcs (painted by the
 *  caller). This separation is the magnetism the owner ordered. */
function paintCrown(p: Painter, theme: TowerTheme, cx: number, cy: number, scale: number, seed: number) {
  const L = theme.light;
  switch (theme.crown) {
    case "halo": {
      // The Watchers' ring: a gold halo with a violet heart of light.
      p.ring(cx, cy, 13 * scale, 16.5 * scale, [216, 182, 92]);
      p.ring(cx, cy, 16.5 * scale, 18 * scale, [150, 122, 60]);
      glowDisc(p, cx, cy, 9 * scale, [246, 240, 255], [150, 110, 220]);
      taperSeg(p, cx, cy - 18 * scale, cx, cy - 30 * scale, 3.4 * scale, 0.8, [216, 182, 92]);
      break;
    }
    case "spines": {
      // The Draconian spire crown: a heavy bar, three thick spines,
      // ember burning at the tips and along the bar's heart-line.
      const bar: RGB = [theme.base[0] * 0.6 + theme.sheen[0] * 0.55, theme.base[1] * 0.6 + theme.sheen[1] * 0.55, theme.base[2] * 0.6 + theme.sheen[2] * 0.55];
      p.rect(cx - 40 * scale, cy + 9 * scale, cx + 40 * scale, cy + 17 * scale, bar);
      p.rect(cx - 40 * scale, cy + 9 * scale, cx + 40 * scale, cy + 11.4 * scale, theme.sheen);
      for (const dx of [-27, 0, 27]) {
        const tipY = cy - (dx === 0 ? 26 : 19) * scale;
        taperSeg(p, cx + dx * scale, cy + 11 * scale, cx + dx * 1.22 * scale, tipY, 8.4 * scale, 0.9, theme.sheen);
        taperSeg(p, cx + dx * scale, cy + 11 * scale, cx + dx * 1.22 * scale, tipY, 3 * scale, 0.5, [16, 18, 24]);
        glowDisc(p, cx + dx * 1.22 * scale, tipY, 3.2 * scale, [255, 196, 128], EMBER);
      }
      for (let i = -4; i <= 4; i++) glowDisc(p, cx + i * 8.4 * scale, cy + 15 * scale, 1.9 * scale, [255, 176, 104], EMBER);
      break;
    }
    case "orb": {
      // The Grays' lens: a levitating eye, cyan heart in a silver ring.
      p.ring(cx, cy, 12 * scale, 15 * scale, theme.sheen);
      glowDisc(p, cx, cy, 11 * scale, [225, 250, 255], [70, 150, 175]);
      glowDisc(p, cx, cy, 4 * scale, [255, 255, 255], [160, 225, 240]);
      break;
    }
    case "horns": {
      // The Nephilim crown: two bone horns curving up and out.
      arcStroke(p, cx - 26 * scale, cy + 16 * scale, 20 * scale, -0.4, -2.2, 5 * scale, [196, 178, 152]);
      arcStroke(p, cx + 26 * scale, cy + 16 * scale, 20 * scale, Math.PI + 2.2, Math.PI + 0.4, 5 * scale, [196, 178, 152]);
      p.rect(cx - 30 * scale, cy + 12 * scale, cx + 30 * scale, cy + 18 * scale, theme.base);
      glowDisc(p, cx, cy + 15 * scale, 3.4 * scale, [255, 200, 140], L);
      break;
    }
    case "sunstep": {
      // The Anunnaki crown: a stepped pyramid carrying a pale sun.
      for (let i = 0; i < 3; i++) {
        const wHalf = (30 - i * 8) * scale;
        p.rect(cx - wHalf, cy + (12 - i * 7) * scale, cx + wHalf, cy + (17 - i * 7) * scale, i === 2 ? theme.sheen : theme.base);
      }
      glowDisc(p, cx, cy - 14 * scale, 7.5 * scale, [255, 248, 225], [205, 180, 120]);
      break;
    }
    case "sundisc": {
      // The Ashtar crown: a bright sun disc with short rays.
      glowDisc(p, cx, cy, 11 * scale, [255, 246, 214], [240, 196, 92]);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.39;
        taperSeg(p, cx + Math.cos(a) * 14 * scale, cy + Math.sin(a) * 14 * scale, cx + Math.cos(a) * 20 * scale, cy + Math.sin(a) * 20 * scale, 2.6 * scale, 0.7, [240, 196, 92]);
      }
      break;
    }
    case "claw": {
      // The Chorus crown: three jagged claws, red-lit tips.
      for (const dx of [-22, 0, 22]) {
        taperSeg(p, cx + dx * scale, cy + 14 * scale, cx + dx * 1.5 * scale, cy - (dx === 0 ? 26 : 18) * scale, 6 * scale, 0.6, [30, 22, 28]);
        glowDisc(p, cx + dx * 1.5 * scale, cy - (dx === 0 ? 26 : 18) * scale, 2.4 * scale, [255, 170, 160], L);
      }
      break;
    }
  }
  void seed;
}

/** The tower body motif, per race — painted inside the body mass the
 *  caller has laid down (x0..x1, y0..y1 in bake space). */
function paintMotif(p: Painter, theme: TowerTheme, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const L = theme.light;
  switch (theme.motif) {
    case "scales": {
      // Scale COURSES: overlapping half-disc shingles, each course
      // lapping the one above — a scaled hide, not a tray of eggs.
      const cols = 7, rows = 6;
      const cw = (x1 - x0) / cols, ch = (y1 - y0) / (rows + 0.6);
      // Bottom course first: each higher course laps over the tops
      // of the one below, the way a hide actually overlaps.
      for (let r = rows - 1; r >= 0; r--) {
        for (let c = -1; c < cols + 1; c++) {
          const cxp = x0 + cw * (c + 0.5) + (r % 2 ? cw * 0.5 : 0);
          const cyp = y0 + ch * (r + 0.4);
          // The shingle: a disc whose top half is covered by the
          // course above (painted later rows over earlier ones).
          p.disc(cxp, cyp, cw * 0.54, (t) => {
            const k = 0.62 + (1 - t) * 0.45;
            return [theme.sheen[0] * k * 0.66, theme.sheen[1] * k * 0.66, theme.sheen[2] * k * 0.72];
          });
          // The ember heart at the shingle's exposed lip.
          glowDisc(p, cxp, cyp + cw * 0.3, 1.7, [255, 176, 104], EMBER);
        }
        // The course shadow: a dark line under each row of lips.
        p.rect(x0, y0 + ch * (r + 0.4) + cw * 0.34, x1, y0 + ch * (r + 0.4) + cw * 0.42, [8, 9, 13]);
      }
      break;
    }
    case "fins": {
      // Wing fins: tall tapered blades rising through the body —
      // each with its shadow twin first, so the blade has relief
      // even on the pale races' plate.
      const blade = theme.accent2 ?? theme.sheen;
      for (const fx of [0.18, 0.38, 0.62, 0.82]) {
        const x = x0 + (x1 - x0) * fx;
        taperSeg(p, x + 3.6, y1 - 4, x + 3.6, y0 + 8, 5.2, 1.2, [theme.base[0] * 0.5, theme.base[1] * 0.5, theme.base[2] * 0.5]);
        taperSeg(p, x, y1 - 4, x, y0 + 8, 7, 1.2, blade);
        taperSeg(p, x, y1 - 4, x, y0 + 8, 2.4, 0.5, [255, 250, 238]);
      }
      break;
    }
    case "lens": {
      // One great lens in the body: the Grays watch through their walls.
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = (x1 - x0) * 0.21;
      p.ring(cx, cy, r * 0.92, r * 1.08, theme.sheen);
      glowDisc(p, cx, cy, r * 0.92, [205, 240, 248], [52, 96, 116]);
      glowDisc(p, cx - r * 0.25, cy - r * 0.25, r * 0.3, [255, 255, 255], [170, 225, 238]);
      break;
    }
    case "bands": {
      // Heavy horizontal bands with rivet rows — built to stand.
      for (let i = 0; i < 4; i++) {
        const y = y0 + ((y1 - y0) * (i + 0.5)) / 4;
        p.rect(x0 + 3, y - 5, x1 - 3, y + 5, theme.sheen);
        p.rect(x0 + 3, y - 5, x1 - 3, y - 2.6, [216, 198, 168]);
        for (let rx = x0 + 12; rx < x1 - 8; rx += 16) glowDisc(p, rx, y + 1, 1.9, [230, 214, 180], [90, 70, 52]);
      }
      break;
    }
    case "steps": {
      // Stepped tiers with glyph ticks — the Architects' hand.
      for (let i = 0; i < 4; i++) {
        const y = y0 + ((y1 - y0) * i) / 4;
        const inset = i * 5;
        p.rect(x0 + inset, y, x1 - inset, y + 3.4, theme.sheen);
        for (let gx = x0 + inset + 9; gx < x1 - inset - 6; gx += 13) {
          if (latticeHash(gx, i * 3, seed) > 0.35) p.rect(gx, y + 8, gx + 3.4, y + 15, [L[0] * 0.75, L[1] * 0.75, L[2] * 0.75]);
        }
      }
      break;
    }
    case "spines": {
      // Chorus jag: dark spines raking down the body's edges, and a
      // dim red heart smoldering at the center of the mass.
      glowDisc(p, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * 0.16, [128, 34, 28], [30, 14, 16]);
      for (const side of [0, 1]) {
        const xEdge = side === 0 ? x0 + 6 : x1 - 6;
        for (let i = 0; i < 4; i++) {
          const y = y0 + 12 + i * ((y1 - y0 - 20) / 3.4);
          taperSeg(p, xEdge, y, xEdge + (side === 0 ? -11 : 11), y + 15, 4.6, 0.6, [12, 9, 13]);
          glowDisc(p, xEdge + (side === 0 ? -11 : 11), y + 15, 1.7, [255, 160, 150], L);
        }
      }
      break;
    }
  }
}

/** One spider-tower facade. The composition, top to bottom (bake
 *  space: row 0 is the wall's top): the levitating crown; the magnetic
 *  tethers; the tower body with its race motif, emissive seams and lit
 *  windows; the holder's light law; and the spider stance — splayed
 *  legs over deep shadow bays. `command` grandens the crown and adds
 *  the HQ chevron. The masses are BIG and few: the silhouette must
 *  survive at fighting distance and at thumbnail size alike. */
function paintSpiderTower(p: Painter, theme: TowerTheme, holder: HolderKind, seed: number, command: boolean) {
  const s = p.size;
  const u = s / 256; // layout unit: the facade is composed on a 256 grid
  const X = (v: number) => v * u;
  const L = theme.light;
  const trim = HOLDER_TRIM_RGB[holder];

  metalBase(p, theme.base, seed, 3, 3);
  // The surround recedes: the tower's own masses carry the light.
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) p.mul(x, y, 0.66);

  // --- the spider stance (the body stands on it) --------------------
  // Legs: [top x, foot x, top width] — outer pair splaying wide to
  // the corners, inner pair to mid-feet. Thick, sheen-edged, with a
  // race-light seam down the shin.
  const legPairs: ReadonlyArray<readonly [number, number, number]> = command
    ? [[56, 16, 21], [94, 80, 15], [162, 176, 15], [200, 240, 21]]
    : [[60, 26, 19], [96, 84, 14], [160, 172, 14], [196, 230, 19]];
  // Deep shadow bays between the legs: wedges that follow the splay,
  // near-black, so the stance reads as VOID between lit legs.
  const bay = (tx0: number, tx1: number, fx0: number, fx1: number) => {
    for (let y = X(176); y < X(246); y++) {
      const t = (y - X(176)) / X(70);
      const x0 = X(tx0 + (fx0 - tx0) * t), x1 = X(tx1 + (fx1 - tx1) * t);
      for (let x = x0; x < x1; x++) p.set(x, y, [5, 5, 7]);
    }
  };
  bay(legPairs[0][0] + 12, legPairs[1][0] - 8, legPairs[0][1] + 15, legPairs[1][1] - 13);
  bay(legPairs[1][0] + 9, legPairs[2][0] - 9, legPairs[1][1] + 12, legPairs[2][1] - 12);
  bay(legPairs[2][0] + 8, legPairs[3][0] - 12, legPairs[2][1] + 13, legPairs[3][1] - 15);
  for (const [topX, footX, wTop] of legPairs) {
    taperSeg(p, X(topX), X(168), X(footX), X(240), X(wTop), X(wTop * 0.6), theme.base);
    taperSeg(p, X(topX) - X(wTop * 0.32), X(168), X(footX) - X(wTop * 0.32), X(240), X(3.2), X(2.2), theme.sheen);
    taperSeg(p, X(topX) + X(wTop * 0.2), X(176), X(footX) + X(wTop * 0.2), X(236), X(2), X(1.4), [L[0] * 0.8, L[1] * 0.8, L[2] * 0.8]);
    // The foot: a wide pad, and a race-light pip where it lands.
    p.rect(X(footX) - X(17), X(238), X(footX) + X(17), X(246), theme.sheen);
    p.rect(X(footX) - X(17), X(238), X(footX) + X(17), X(240.6), [L[0] * 0.85, L[1] * 0.85, L[2] * 0.85]);
    glowDisc(p, X(footX), X(235), X(3.2), [255, 255, 255], L);
  }

  // --- the tower body ------------------------------------------------
  const bx0 = X(34), bx1 = X(222), by0 = X(70), by1 = X(180);
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      const edge = Math.min(x - bx0, bx1 - x) / X(8);
      const k = edge < 1 ? 0.7 + edge * 0.3 : 1;
      const g = fbmTile(x / 4, y / 4, 64, seed + 31) * 0.16 + 0.92;
      p.set(x, y, [theme.base[0] * 1.45 * k * g, theme.base[1] * 1.45 * k * g, theme.base[2] * 1.45 * k * g]);
    }
  }
  // The body's lit rim: sheen down both edges, a thick race-light
  // crown line across the top — the line the eye catches at range.
  p.rect(bx0, by0, bx0 + X(4), by1, theme.sheen);
  p.rect(bx1 - X(4), by0, bx1, by1, theme.sheen);
  p.rect(bx0, by0, bx1, by0 + X(5), L);
  p.rect(bx0, by0 + X(5), bx1, by0 + X(7.4), [L[0] * 0.4, L[1] * 0.4, L[2] * 0.4]);
  // The body's foot shade: the mass darkens toward the legs, so the
  // tower reads as weight standing, not a sticker floating.
  for (let y = by1 - X(30); y < by1; y++) {
    const t = (y - (by1 - X(30))) / X(30);
    for (let x = bx0; x < bx1; x++) p.mul(x, y, 1 - t * 0.22);
  }
  // The upper tier: a narrower mass stepped up from the body toward
  // the crown — the tower's taper, the step the tethers land on.
  const tx0 = X(command ? 64 : 76), tx1 = X(command ? 192 : 180), ty0 = X(52), ty1 = by0;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      const g = fbmTile(x / 4, y / 4, 64, seed + 41) * 0.14 + 0.93;
      p.set(x, y, [theme.base[0] * 1.6 * g, theme.base[1] * 1.6 * g, theme.base[2] * 1.6 * g]);
    }
  }
  p.rect(tx0, ty0, tx1, ty0 + X(3.4), L);
  p.rect(tx0, ty0, tx0 + X(3.4), ty1, theme.sheen);
  p.rect(tx1 - X(3.4), ty0, tx1, ty1, theme.sheen);
  paintMotif(p, theme, bx0 + X(9), by0 + X(16), bx1 - X(9), by1 - X(34), seed + 7);
  // Lit windows: one clear row of slits low on the body, some dark by
  // hash — a lived-in tower, and a scale cue a man reads instantly.
  for (let wx = 52; wx <= 196; wx += 18) {
    const lit = latticeHash(wx, 7, seed + 3) > 0.28;
    const c: RGB = lit ? [Math.min(255, L[0] + 50), Math.min(255, L[1] + 50), Math.min(255, L[2] + 50)] : [13, 13, 16];
    p.rect(X(wx), X(158), X(wx + 10), X(164), c);
  }
  // The holder law on the body: a segmented light-strip in the
  // holder's colour across the body's waist, and the stencil ID
  // bars — whose tower this is, in the standing colors.
  for (let x = bx0 + X(6); x < bx1 - X(6); x += X(16)) {
    const litSeg = latticeHash(Math.floor(x / X(16)), 3, seed + 51) > 0.2;
    const c: RGB = litSeg ? trim : [trim[0] * 0.16, trim[1] * 0.16, trim[2] * 0.16];
    p.rect(x, X(146), Math.min(x + X(13), bx1 - X(6)), X(150), c);
  }
  p.rect(X(46), X(118), X(46 + 30), X(121.6), [trim[0] * 0.75, trim[1] * 0.75, trim[2] * 0.75]);
  p.rect(X(46), X(125), X(46 + 21), X(128.2), [trim[0] * 0.5, trim[1] * 0.5, trim[2] * 0.5]);

  if (command) {
    // The HQ chevron struck over the motif, in command amber.
    const amber: RGB = [255, 176, 84];
    for (const sgn of [-1, 1]) {
      p.seg(X(128), X(98), X(128 + sgn * 25), X(122), X(7), [amber[0] * 0.85, amber[1] * 0.85, amber[2] * 0.85]);
      p.seg(X(128), X(114), X(128 + sgn * 25), X(138), X(7), [amber[0] * 0.6, amber[1] * 0.6, amber[2] * 0.6]);
    }
    glowDisc(p, X(128), X(116), X(4.6), [255, 232, 170], amber);
  }

  // --- the magnetic tethers: crown to body, drawn light -------------
  // Two-segment energy tethers bowing outward, bright race light,
  // with levitation sparks along their length. The crown FLOATS;
  // these are the only things that touch it.
  for (const [cxp, sxp] of [[92, 84], [128, 128], [164, 172]] as const) {
    const midX = (cxp + sxp) / 2 + (cxp === 128 ? 0 : cxp < 128 ? -5 : 5);
    taperSeg(p, X(cxp), X(46), X(midX), X(49.4), X(3.4), X(3), [L[0] * 0.85, L[1] * 0.85, L[2] * 0.85]);
    taperSeg(p, X(midX), X(49.4), X(sxp), X(52.6), X(3), X(3.4), [L[0] * 0.85, L[1] * 0.85, L[2] * 0.85]);
    glowDisc(p, X(midX), X(49.4), X(2.4), [255, 255, 255], L);
    glowDisc(p, X(cxp), X(46), X(2), [255, 255, 255], L);
  }

  // --- the crown, floating over the gap ------------------------------
  paintCrown(p, theme, X(128), X(28), u * (command ? 1.22 : 1.08), seed);

  // Wear last, lightly — and the ground shadow at the very feet.
  scorchStreaks(p, seed + 91, 0.35);
  for (let y = X(248); y < s; y++) for (let x = 0; x < s; x++) p.mul(x, y, 0.45);
}

/** A race's tower palette (plate / sheen / light), for the surfaces
 *  that draw the tower in their own medium — the beachhead map's
 *  top-down crown reads these. Null for an unknown race. */
export function towerPalette(race: string | null | undefined): { base: RGB; sheen: RGB; light: RGB } | null {
  if (!isTowerRace(race)) return null;
  const t = TOWER_THEMES[race];
  return { base: t.base, sheen: t.sheen, light: t.light };
}

/** A BUNKER as a spider tower, in the world's race, under the
 *  holder's light law. Chorus-held → the Chorus body. */
export function bakeSpiderTowerTexture(holder: HolderKind, race: TowerRace): BakedPixels {
  const theme = holder === "chorus" ? CHORUS_TOWER_THEME : TOWER_THEMES[race];
  const p = new Painter(256);
  // The seed keys off the THEME, not the race argument: a Chorus
  // tower is the same tower on every world, wear included.
  const seed = 3101 + holder.length * 37 + (holder === "chorus" ? 999 : race.length * 11);
  paintSpiderTower(p, theme, holder, seed, false);
  return p.bake();
}

/** THE COMMAND CENTER as the grand spider tower of the world's race:
 *  the HQ chevron and amber command light over the race's crown. */
export function bakeSpiderCommandTexture(race: TowerRace): BakedPixels {
  const p = new Painter(256);
  paintSpiderTower(p, TOWER_THEMES[race], "mine", 3901 + race.length * 13, true);
  return p.bake();
}

/** THE DOOR in its tower frame: the standing command door — panels,
 *  the wheel, lit windows, light under the seal — preserved whole and
 *  set between two tower pilasters under a crown-light header in the
 *  race's light, so the way out reads as part of the tower, and the
 *  tower's door still reads as a DOOR first. */
export function bakeSpiderCommandDoorTexture(race: TowerRace): BakedPixels {
  const theme = TOWER_THEMES[race];
  const L = theme.light;
  const p = new Painter(256);
  metalBase(p, theme.base, 3951, 2, 2);
  const s = p.size;
  // Pilasters: tower legs framing the door, sheen-edged, foot pads.
  for (const px0 of [6, s - 26]) {
    for (let y = 26; y < s - 8; y++) {
      for (let x = px0; x < px0 + 20; x++) {
        const edge = Math.min(x - px0, px0 + 19 - x) / 5;
        const k = 0.7 + Math.min(1, edge) * 0.3;
        p.set(x, y, [theme.base[0] * 1.3 * k, theme.base[1] * 1.3 * k, theme.base[2] * 1.3 * k]);
      }
    }
    p.rect(px0, 26, px0 + 3, s - 8, theme.sheen);
    p.rect(px0 + 17, 26, px0 + 20, s - 8, theme.sheen);
    p.rect(px0 - 3, s - 12, px0 + 23, s - 6, theme.sheen);
    glowDisc(p, px0 + 10, s - 16, 3.2, [255, 255, 255], L);
  }
  // Crown-light header: a race-light bar over the lintel, with the
  // crown's own glyph floating at its center.
  for (let x = 30; x < s - 30; x++) {
    for (let dy = 0; dy < 5; dy++) {
      const core = dy >= 1 && dy <= 3;
      p.set(x, 8 + dy, core ? [L[0], L[1], L[2]] : [L[0] * 0.4, L[1] * 0.4, L[2] * 0.4]);
    }
    for (let dy = 5; dy < 22; dy++) p.add(x, 8 + dy, [L[0] * 0.1 * (1 - dy / 22), L[1] * 0.1 * (1 - dy / 22), L[2] * 0.1 * (1 - dy / 22)]);
  }
  glowDisc(p, s / 2, 30, 5, [255, 255, 255], L);
  // The door itself — the standing composition, at double scale:
  // recessed frame with a lit inner lip.
  for (let y = 40; y < 248; y++) {
    for (let x = 36; x < 220; x++) {
      const d = Math.min(x - 36, y - 40, 219 - x, 247 - y);
      if (d < 7) p.mul(x, y, 0.5);
      else if (d < 12) p.mul(x, y, 1.22);
    }
  }
  // Lintel light: warm white core, amber spill (home is lit warm).
  const amber: RGB = [255, 176, 84];
  for (let x = 48; x < 208; x++) {
    for (let dy = 0; dy < 8; dy++) {
      const core = dy >= 2 && dy <= 5;
      p.set(x, 46 + dy, core ? [250, 244, 228] : [amber[0] * 0.9, amber[1] * 0.9, amber[2] * 0.9]);
    }
    for (let dy = 8; dy < 40; dy++) p.add(x, 46 + dy, [34 * (1 - dy / 40), 24 * (1 - dy / 40), 9 * (1 - dy / 40)]);
  }
  // The two panels: recessed, ribbed, the meeting seam between.
  for (const px0 of [48, 132]) {
    const px1 = px0 + 76;
    for (let y = 66; y < 232; y++) {
      for (let x = px0; x < px1; x++) {
        const inner = x > px0 + 9 && x < px1 - 10 && y > 74 && y < 224;
        p.mul(x, y, inner ? 0.84 : 0.6);
        if ((y - 66) % 36 < 3 && y > 70) p.mul(x, y, 1.24);
      }
    }
    // The window band: warm glass, lit from inside, one mullion.
    for (let y = 82; y < 102; y++) {
      for (let x = px0 + 13; x < px1 - 13; x++) {
        const mid = Math.abs(x - (px0 + 38)) < 2.4;
        p.set(x, y, mid ? [22, 20, 18] : [232, 186, 110]);
      }
    }
  }
  for (let y = 66; y < 232; y++) { p.mul(127, y, 0.38); p.mul(128, y, 0.38); }
  // THE wheel — bigger than any bunker's: everybody turns this one.
  p.ring(128, 156, 21, 27.5, [178, 172, 164]);
  p.ring(128, 156, 17.5, 21, [74, 72, 70]);
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    p.seg(128 - Math.cos(a) * 19, 156 - Math.sin(a) * 19, 128 + Math.cos(a) * 19, 156 + Math.sin(a) * 19, 5.6, [150, 146, 140]);
  }
  p.disc(128, 156, 7.4, (t) => [130 - t * 55, 126 - t * 52, 118 - t * 48]);
  // Chevrons at boot height.
  for (let y = 234; y < 248; y++) {
    for (let x = 44; x < 212; x++) {
      const ph = (x % 40) / 40;
      const on = Math.abs(ph - 0.5) * 20 < y - 232 && y - 232 < 15;
      if (on) p.set(x, y, [170, 128, 36]);
    }
  }
  scorchStreaks(p, 3961, 0.4);
  // Light leaking under the seal.
  for (let x = 62; x < 194; x++) {
    const fall = 1 - Math.abs(x - 128) / 70;
    p.set(x, 250, [255 * fall, 214 * fall, 120 * fall]);
    p.set(x, 251, [200 * fall, 150 * fall, 70 * fall]);
    p.set(x, 252, [110 * fall, 76 * fall, 30 * fall]);
  }
  return p.bake();
}

/** Emplaced housing base — the shared gunmetal every kind wears,
 *  then each kind's machinery painted over it. */
function turretBase(seed: number): Painter {
  const p = new Painter(96);
  metalBase(p, [52, 54, 60], seed, 2, 2);
  // Vent slits, low on the housing.
  for (let x = 8; x < 88; x += 9) p.rect(x, 72, x + 3, 88, [16, 16, 19]);
  scorchStreaks(p, seed + 5, 0.55);
  return p;
}

/** PER-KIND MACHINERY — the signature is the silhouette's story,
 *  painted big enough to read at fighting distance. */
export function bakeTurretTexture(kind: string): BakedPixels {
  const seed = 801 + kind.length * 31 + (kind.charCodeAt(0) || 0);
  const p = turretBase(seed);
  const steel: RGB = [122, 126, 134];
  const darkSteel: RGB = [38, 39, 44];
  switch (kind) {
    case "chaingun": {
      for (const by of [28, 41]) {
        p.rect(6, by, 90, by + 7, darkSteel);
        p.rect(6, by, 90, by + 2, steel);
        for (const rx of [70, 78, 86]) p.rect(rx, by - 1, rx + 3, by + 8, [88, 90, 96]);
        p.disc(90, by + 3, 3.4, (t) => [10 + t * 22, 10 + t * 22, 12 + t * 24]);
      }
      p.disc(24, 66, 13, (t) => (t > 0.82 ? [96, 98, 104] : [58, 58, 62]));
      p.disc(24, 66, 5, () => [30, 30, 33]);
      for (let i = 0; i < 7; i++) p.disc(30 + i * 3.4, 56 - Math.sin(i * 0.5) * 6, 1.8, () => [150, 128, 70]);
      break;
    }
    case "plasma-lance": {
      p.rect(4, 32, 92, 46, darkSteel);
      p.rect(4, 32, 92, 35, steel);
      for (const rx of [26, 42, 58, 74]) {
        for (let dy = -3; dy < 17; dy++) p.add(rx, 32 + dy, [26 * (1 - Math.abs(dy - 7) / 10), 40 * (1 - Math.abs(dy - 7) / 10), 44 * (1 - Math.abs(dy - 7) / 10)]);
        p.rect(rx, 30, rx + 3, 48, [196, 240, 252]);
      }
      p.rect(8, 38, 88, 41, [178, 238, 252]);
      for (let x = 58; x < 90; x += 6) p.rect(x, 58, x + 2, 86, [18, 20, 24]);
      break;
    }
    case "beam-turret": {
      // THE BEAM TURRET (Nov 23 2026): the drawing's own signature —
      // a horizontal coil stack (copper rings, blue arc glow between
      // them) feeding the glowing lens at the right. No barrel: the
      // coils ARE the weapon, the lens is its mouth.
      p.rect(6, 34, 62, 62, darkSteel);
      p.rect(6, 34, 62, 38, steel);
      for (const rx of [16, 28, 40, 52]) {
        p.ring(rx + 3, 48, 12, 15, [150, 92, 52]); // copper coil
        p.ring(rx + 3, 48, 9, 12, [104, 60, 34]);
        for (let dy = -11; dy < 12; dy++) p.add(rx + 9, 48 + dy, [10, 26 * (1 - Math.abs(dy) / 12), 40 * (1 - Math.abs(dy) / 12)]); // arc spill
      }
      // The lens: concentric glass, white-hot at the heart.
      p.disc(76, 48, 15, (t) => [30 + t * 40, 60 + t * 80, 90 + t * 110]);
      p.ring(76, 48, 13, 15, [196, 240, 252]);
      p.disc(76, 48, 6, () => [235, 252, 255]);
      for (let x = 58; x < 90; x += 6) p.rect(x, 78, x + 2, 88, [18, 20, 24]);
      break;
    }
    case "thunder-turret": {
      p.seg(8, 46, 88, 28, 15, darkSteel);
      p.seg(8, 42, 88, 24, 13, [66, 66, 72]);
      for (const t of [0.3, 0.55, 0.8]) {
        const bx = 8 + 80 * t;
        const by = 46 - 18 * t;
        p.seg(bx, by - 8, bx, by + 8, 3.4, [30, 30, 34]);
      }
      p.disc(90, 24, 9, (t) => [8 + t * 14, 8 + t * 12, 8 + t * 12]);
      p.seg(10, 58, 84, 44, 7, [44, 44, 48]);
      hazardBand(p, 84, 92, seed + 9);
      break;
    }
    case "emp-turret": {
      for (let y = 4; y < 48; y++) {
        for (let x = 8; x < 88; x++) {
          const d = Math.hypot(x - 48, (y - 34) * 1.7);
          if (d > 27 && d < 31) p.set(x, y, [140, 148, 158]);
          else if (d >= 31 && d < 33) p.set(x, y, [70, 74, 82]);
        }
      }
      for (const a of [-0.7, 0, 0.7]) p.seg(48, 34, 48 + Math.sin(a) * 27, 34 - Math.cos(a) * 16, 2, [96, 100, 108]);
      p.disc(48, 34, 5.5, (t) => [190 - t * 60, 232 - t * 60, 246 - t * 40]);
      for (let ry = 0; ry < 2; ry++) {
        for (let rx = 0; rx < 3; rx++) {
          p.rect(16 + rx * 24, 58 + ry * 14, 34 + rx * 24, 68 + ry * 14, [40, 46, 54]);
          p.disc(25 + rx * 24, 63 + ry * 14, 2, () => [150, 220, 238]);
        }
      }
      break;
    }
    case "flak-turret": {
      for (const [bx, by] of [[30, 28], [66, 28], [30, 56], [66, 56]] as const) {
        p.disc(bx, by, 11.5, (t) => (t > 0.78 ? [128, 130, 138] : [70, 70, 76]));
        p.disc(bx, by, 7.2, (t) => [12 + t * 16, 12 + t * 16, 14 + t * 18]);
      }
      p.rect(44, 38, 52, 46, [88, 88, 94]);
      for (let i = 0; i < 5; i++) p.rect(90, 14 + i * 8, 93, 18 + i * 8, [150, 150, 156]);
      break;
    }
    case "aegis-interceptor": {
      p.disc(48, 46, 35, (t) => {
        const v = 96 - t * 42;
        return [v * 0.96, v, v * 1.1];
      });
      p.ring(48, 40, 11, 14.5, [40, 190, 140]);
      p.ring(48, 40, 14.5, 17, [22, 96, 72]);
      p.disc(48, 40, 4, () => [190, 250, 224]);
      for (const fx of [22, 48, 74]) p.rect(fx - 2, 78, fx + 2, 90, [60, 64, 70]);
      break;
    }
    case "longeye-post": {
      p.rect(39, 4, 57, 92, [58, 60, 66]);
      p.rect(39, 4, 42, 92, [92, 94, 100]);
      p.disc(48, 28, 13.5, (t) => (t > 0.85 ? [140, 144, 152] : [24, 30, 38]));
      p.disc(48, 28, 8.5, () => [16, 34, 44]);
      p.disc(45.5, 25, 3.2, () => [196, 244, 252]);
      p.seg(35, 28, 61, 28, 1.4, [120, 200, 214]);
      p.seg(48, 15, 48, 41, 1.4, [120, 200, 214]);
      for (let i = 0; i < 6; i++) p.rect(59, 48 + i * 7, 64, 50 + i * 7, [148, 150, 156]);
      p.seg(57, 12, 85, 3, 1.6, [110, 112, 118]);
      p.disc(86, 3, 1.8, () => [248, 113, 113]);
      break;
    }
    case "supply-turret": {
      for (const [rx, ry] of [[10, 34], [10, 56], [32, 56]] as const) {
        p.rect(rx, ry, rx + 20, ry + 18, [86, 88, 74]);
        p.rect(rx + 2, ry + 2, rx + 18, ry + 5, [120, 122, 104]);
        p.rect(rx + 3, ry + 9, rx + 13, ry + 11, [140, 142, 124]);
      }
      for (let y = 26; y < 82; y++) {
        for (let x = 62; x < 90; x++) {
          const band = (y % 14) < 3;
          p.set(x, y, band ? [52, 54, 50] : [76, 78, 70]);
        }
      }
      p.disc(76, 20, 5.5, (t) => (t > 0.7 ? [130, 132, 124] : [84, 86, 78]));
      for (let a = 0; a < Math.PI * 2; a += 0.35) {
        const hx = 58 + Math.cos(a) * 11;
        const hy = 84 + Math.sin(a) * 6;
        if (hy > 76) p.disc(hx, hy, 2.2, () => [30, 30, 28]);
      }
      break;
    }
    case "rocket-turret": {
      // The rack: two banks of launch tubes, rims hot from the last
      // salvo, angled up over the housing — saturation, not marksmanship.
      for (const bankY of [16, 48]) {
        p.rect(8, bankY, 88, bankY + 26, [44, 44, 50]);
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 4; c++) {
            const cx = 18 + c * 19;
            const cy = bankY + 7 + r * 13;
            p.disc(cx, cy, 6.4, (t) => (t > 0.8 ? [168, 120, 70] : [52, 52, 58]));
            p.disc(cx, cy, 4.2, () => [10, 10, 12]);
          }
        }
      }
      break;
    }
    case "targeting-array": {
      // Fire-control: a reticle eye over a link board — it aims nothing
      // itself and sharpens everything; the crosshair IS the signature.
      p.disc(48, 36, 24, (t) => (t > 0.86 ? [128, 132, 140] : [30, 36, 44]));
      p.disc(48, 36, 15, () => [14, 26, 32]);
      p.seg(24, 36, 72, 36, 1.6, [120, 220, 200]);
      p.seg(48, 12, 48, 60, 1.6, [120, 220, 200]);
      p.disc(48, 36, 3.4, () => [190, 250, 230]);
      for (let i = 0; i < 4; i++) {
        p.rect(14 + i * 20, 70, 28 + i * 20, 84, [38, 44, 52]);
        p.disc(21 + i * 20, 77, 2, () => [140, 230, 210]);
      }
      break;
    }
    case "small-radar":
    case "radar-tower": {
      // The local ear: a tall mast, a sweep bar, and the ghost arcs of
      // its own ping walking off the panel — it announces itself.
      // (The Small Radar shares the bake until its own art is drawn —
      // art gap named in turret-art.ts, Hans Nov 26 2026.)
      p.rect(44, 6, 52, 92, [62, 64, 70]);
      p.rect(44, 6, 46, 92, [96, 98, 106]);
      p.seg(20, 88, 48, 40, 2.2, [84, 86, 94]);
      p.seg(76, 88, 48, 40, 2.2, [84, 86, 94]);
      p.rect(14, 10, 82, 17, [104, 106, 114]);
      p.rect(14, 10, 82, 12, [150, 152, 160]);
      p.disc(48, 13, 3, () => [248, 113, 113]);
      for (const rr of [16, 26, 36]) p.ring(76, 62, rr - 4, rr, [52, 110, 96]);
      p.disc(76, 62, 3.4, () => [150, 240, 200]);
      break;
    }
    case "graviton-turret": {
      // The protection-eater: two projector prongs reaching at a field
      // that bends the panel's own light — violet tear rings, no muzzle.
      for (const px of [24, 66]) {
        p.seg(px, 88, px + (px < 48 ? 8 : -8), 34, 5, [58, 50, 74]);
        p.disc(px + (px < 48 ? 8 : -8), 32, 4.4, () => [216, 190, 255]);
      }
      for (const rr of [10, 17, 24]) p.ring(48, 30, rr - 2.4, rr, [128, 96, 196]);
      p.disc(48, 30, 5, (t) => [226 - t * 60, 200 - t * 50, 255 - t * 30]);
      for (let i = 0; i < 5; i++) p.rect(12 + i * 16, 66, 22 + i * 16, 84, [44, 38, 58]);
      break;
    }
    case "trebuchet": {
      // THE TREBUCHET — the long arm. A massive A-frame, the throwing
      // arm cocked up at full draw, its counterweight block slung low,
      // and a pile of volley shells waiting their arc. The silhouette
      // is the longest reach on the roster and reads at a glance.
      const timber: RGB = [96, 74, 48];
      const timberDark: RGB = [62, 46, 30];
      // A-frame legs + cross brace.
      p.seg(26, 92, 46, 30, 6, timber);
      p.seg(70, 92, 50, 30, 6, timber);
      p.seg(28, 74, 68, 74, 3.4, timberDark);
      p.seg(32, 58, 64, 88, 2.6, timberDark);
      p.seg(64, 58, 32, 88, 2.6, timberDark);
      // The arm, cocked up past the frame's peak, sling at its tip.
      p.seg(48, 34, 84, 6, 5, timber);
      p.seg(48, 34, 84, 6, 2, [150, 122, 82]);
      p.seg(84, 6, 90, 14, 1.8, [40, 36, 30]);
      p.disc(90, 16, 3.4, () => [30, 28, 26]);
      // Pivot + counterweight block slung under the short end.
      p.disc(48, 32, 5.4, (t) => (t > 0.7 ? [150, 150, 158] : [84, 84, 92]));
      p.seg(46, 36, 38, 52, 2.4, [52, 52, 58]);
      p.rect(28, 52, 48, 72, [66, 66, 74]);
      p.rect(28, 52, 48, 55, [104, 104, 114]);
      // Volley shells waiting: dark rounds with hot bands.
      for (const [sx, sy] of [[58, 84], [70, 84], [64, 74]] as const) {
        p.disc(sx, sy, 5.4, (t) => (t > 0.75 ? [168, 120, 70] : [44, 42, 40]));
      }
      hazardBand(p, 88, 94, seed + 13);
      break;
    }
    default: {
      // An unlisted kind still reads as machinery, never a blank box.
      p.rect(10, 26, 86, 40, darkSteel);
      p.rect(10, 26, 86, 29, steel);
      p.disc(48, 62, 10, (t) => [70 - t * 30, 70 - t * 30, 76 - t * 30]);
      break;
    }
  }
  return p.bake();
}

/** UNDER CONSTRUCTION — scaffold over a ghost: frame poles, cross
 *  braces, planks, a tarp corner, work lights, fresh hazard tape.
 *  The raycaster grows the finished machine up through this. */
export function bakeConstructionTexture(): BakedPixels {
  const p = new Painter(96);
  // The ghost of the machine to come.
  metalBase(p, [34, 34, 38], 901, 2, 2);
  p.rect(12, 30, 84, 62, [26, 26, 30]);
  // Tarp corner (top right): olive folds.
  for (let y = 0; y < 42; y++) {
    for (let x = 54; x < 96; x++) {
      const fold = 0.82 + 0.3 * (0.5 + 0.5 * Math.sin(x * 0.42 + y * 0.12));
      p.set(x, y, [86 * fold, 92 * fold, 56 * fold]);
    }
  }
  for (const [gx, gy] of [[58, 6], [76, 6], [92, 22], [92, 38]] as const) p.disc(gx, gy, 1.7, () => [30, 30, 26]);
  // Scaffold: poles, ledgers, braces, joints.
  const pole: RGB = [158, 134, 62];
  const poleDark: RGB = [104, 88, 40];
  for (const px of [8, 84]) {
    p.rect(px, 4, px + 5, 92, pole);
    p.rect(px, 4, px + 2, 92, poleDark);
  }
  for (const py of [12, 50]) p.rect(8, py, 89, py + 4, pole);
  p.seg(11, 50, 85, 14, 3.4, poleDark);
  p.seg(85, 50, 11, 14, 3.4, poleDark);
  for (const [jx, jy] of [[10, 12], [86, 12], [10, 50], [86, 50]] as const) p.disc(jx, jy, 3.6, () => [178, 152, 72]);
  // Planks on the upper ledger.
  for (let x = 12; x < 84; x++) {
    const grain = 0.85 + latticeHash(Math.floor(x / 6), 2, 907) * 0.3;
    p.set(x, 46, [122 * grain, 96 * grain, 58 * grain]);
    p.set(x, 47, [110 * grain, 86 * grain, 50 * grain]);
  }
  // Cable + hook from the top ledger.
  p.seg(48, 14, 48, 32, 1.6, [24, 24, 24]);
  p.seg(48, 32, 44, 38, 1.8, [150, 150, 154]);
  // Work lights — lit, with a glow.
  for (const [lx, ly] of [[20, 22], [72, 66]] as const) {
    p.disc(lx, ly, 6.5, (t) => [120 * (1 - t), 84 * (1 - t), 20 * (1 - t)]);
    p.disc(lx, ly, 2.6, () => [255, 214, 130]);
  }
  hazardBand(p, 88, 96, 911, true);
  return p.bake();
}

/** BASALT SHARD — strata, ash-filled cracks, an ember fleck or two
 *  where the burn reached. */
export function bakeRockTextureArt(): BakedPixels {
  const p = new Painter(64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const grain = fbmTile(x / 8, y / 8, 8, 1001);
      const warp = fbmTile(x / 16, y / 16, 4, 1002) * 9;
      const strata = 0.5 + 0.5 * Math.sin((y + warp) * ((Math.PI * 2 * 7) / 64));
      let v = 26 + grain * 26 + strata * 8;
      const crack = Math.pow(ridge(fbmTile(x / 8 + 5.5, y / 8 + 2.2, 8, 1003)), 16);
      v = v * (1 - crack * 0.5) + 30 * crack;
      p.set(x, y, [v, v * 0.95, v * 1.02]);
      const fleck = latticeHash(Math.floor(x / 2), Math.floor(y / 2), 1004);
      if (fleck > 0.986) p.set(x, y, [214, 96, 30]);
    }
  }
  return p.bake();
}

/** The whole wall set in TEX order (ground-model.ts) — plating,
 *  doors, per-kind turrets, rock, construction, and the command
 *  center's own pair (plating + THE door) at the end. */
export function bakeGroundTextures(): BakedPixels[] {
  const holders: HolderKind[] = ["mine", "chorus", "other", "none"];
  const kinds = [
    "chaingun", "plasma-lance", "thunder-turret", "emp-turret",
    "flak-turret", "aegis-interceptor", "longeye-post", "supply-turret",
  ];
  return [
    ...holders.map((h) => bakePlatingTexture(h)),
    ...holders.map((h) => bakeDoorTexture(h)),
    ...kinds.map((k) => bakeTurretTexture(k)),
    bakeRockTextureArt(),
    bakeConstructionTexture(),
    bakeCommandTexture(),
    bakeCommandDoorTexture(),
    // Wave 2 roster slots (TEX 20..24, appended so no slot moves):
    // rocket rack, targeting array, radar tower, graviton, trebuchet.
    bakeTurretTexture("rocket-turret"),
    bakeTurretTexture("targeting-array"),
    bakeTurretTexture("radar-tower"),
    bakeTurretTexture("graviton-turret"),
    bakeTurretTexture("trebuchet"),
  ];
}

// ---- effect sprites -------------------------------------------------------
//
// Combat light and weather, as BODIES (owner hardening, Oct 25 2026:
// "we don't need that pew pew bullshit with god damn lines"). Every
// effect the raycaster draws is one of these sprites — a bolt with
// volume and a hot head, a muzzle flash with spikes and glow, an
// impact burst, dust and smoke with ragged textured edges — never a
// stroked line. Alpha is real; the view draws them additively (light)
// or normally (smoke), depth-tested like the figures.

export interface SpritePixels {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}
function sprite(w: number, h: number): SpritePixels {
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
}
function spx(s: SpritePixels, x: number, y: number, r: number, g: number, b: number, a: number) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
  const i = (y * s.w + x) * 4;
  s.data[i] = r;
  s.data[i + 1] = g;
  s.data[i + 2] = b;
  s.data[i + 3] = Math.max(s.data[i + 3], Math.min(255, a));
  // color follows the strongest deposit so overlaps stay hot
  if (a >= s.data[i + 3] - 1) {
    s.data[i] = r;
    s.data[i + 1] = g;
    s.data[i + 2] = b;
  }
}

/** THE BOLT — a capsule of light, tail cool, head hot (the head is
 *  at +x; the view rotates the sprite onto the shot's screen line).
 *  Drawn stretched between muzzle and target — volume at any range. */
export function bakeBoltSprite(): SpritePixels {
  const s = sprite(160, 24);
  const cy = 12;
  for (let x = 0; x < s.w; x++) {
    const u = x / (s.w - 1); // 0 tail → 1 head
    const headBoost = 0.72 + u * 0.5;
    for (let y = 0; y < s.h; y++) {
      const d = Math.abs(y - cy) / (s.h / 2);
      const body = Math.exp(-d * d * 5.2) * headBoost;
      const core = Math.exp(-d * d * 22) * headBoost;
      const r = Math.min(255, core * 255 + body * 205);
      const g = Math.min(255, core * 246 + body * 118);
      const b = Math.min(255, core * 224 + body * 34);
      const a = Math.min(255, body * 235 + core * 20);
      if (a > 4) spx(s, x, y, r, g, b, a);
    }
  }
  return s;
}

/** MUZZLE FLASH — a star with body: white core, four long spikes,
 *  four short, amber glow under all of it. */
export function bakeFlashSprite(): SpritePixels {
  const s = sprite(128, 128);
  const cx = 64;
  const cy = 64;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      let spike = 0;
      for (let k = 0; k < 4; k++) {
        const sa = (k * Math.PI) / 2 + 0.35;
        let da = Math.abs(((ang - sa + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        spike = Math.max(spike, Math.exp(-da * da * 260) * Math.exp(-dist * 0.028));
        const sb = sa + Math.PI / 4;
        da = Math.abs(((ang - sb + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        spike = Math.max(spike, Math.exp(-da * da * 340) * Math.exp(-dist * 0.055) * 0.7);
      }
      const glow = Math.exp(-dist * 0.055);
      const core = Math.exp(-dist * dist * 0.012);
      const v = Math.min(1, spike + glow * 0.55 + core);
      if (v < 0.02) continue;
      const r = Math.min(255, core * 255 + v * 250);
      const g = Math.min(255, core * 250 + v * 168);
      const b = Math.min(255, core * 232 + v * 66);
      spx(s, x, y, r, g, b, v * 255);
    }
  }
  return s;
}

/** IMPACT BURST — the round ARRIVES: a hot core, sparks thrown on
 *  hash-chosen bearings, glow under. */
export function bakeSparkSprite(): SpritePixels {
  const s = sprite(96, 96);
  const cx = 48;
  const cy = 48;
  const bearings: number[] = [];
  for (let k = 0; k < 12; k++) bearings.push(latticeHash(k, 3, 1101) * Math.PI * 2);
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      let spark = 0;
      for (let k = 0; k < bearings.length; k++) {
        const len = 16 + latticeHash(k, 9, 1102) * 30;
        if (dist > len) continue;
        let da = Math.abs(((ang - bearings[k] + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        spark = Math.max(spark, Math.exp(-da * da * 420) * (1 - dist / len));
      }
      const glow = Math.exp(-dist * 0.09);
      const core = Math.exp(-dist * dist * 0.03);
      const v = Math.min(1, spark * 0.95 + glow * 0.5 + core);
      if (v < 0.02) continue;
      const r = Math.min(255, core * 255 + v * 252);
      const g = Math.min(255, core * 246 + v * 150);
      const b = Math.min(255, core * 220 + v * 52);
      spx(s, x, y, r, g, b, v * 255);
    }
  }
  return s;
}

/** FIELD GLOW — a soft body of colored light: white-hot heart
 *  melting into the family's color, gone at the edge. The EMP +
 *  Graviton throw no shot; their fire IS the field, and this is the
 *  light the view stamps along the field's rim and over the emitter
 *  while it works (turret-fire, Nov 18 2026) — a glow, never a line,
 *  in the same sprite doctrine as every other combat light here. */
export function bakeGlowSprite(r: number, g: number, b: number): SpritePixels {
  const s = sprite(96, 96);
  const cx = 48;
  const cy = 48;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const d = Math.hypot(x - cx, y - cy) / 48; // 0 heart → 1 edge
      if (d >= 1) continue;
      const body = Math.exp(-d * d * 3.4);
      const core = Math.exp(-d * d * 16);
      const rr = Math.min(255, core * 255 + body * r);
      const gg = Math.min(255, core * 250 + body * g);
      const bb = Math.min(255, core * 242 + body * b);
      const a = Math.min(255, body * 235 + core * 20);
      if (a > 4) spx(s, x, y, rr, gg, bb, a);
    }
  }
  return s;
}

/** DUST + SMOKE — one cloud bake, two weathers: dust is warm and
 *  thin (a round striking ground), smoke is dark and heavy (a
 *  machine cooking off). Blobs sum into a ragged, eroded edge — the
 *  puff ROLLS when the view scales and drifts it (Animation Law). */
export function bakePuffSprite(kind: "dust" | "smoke"): SpritePixels {
  const s = sprite(128, 128);
  const cx = 64;
  const cy = 64;
  const blobs: Array<{ x: number; y: number; r: number; w: number }> = [];
  const n = kind === "smoke" ? 20 : 15;
  for (let k = 0; k < n; k++) {
    const a = latticeHash(k, 1, 1201) * Math.PI * 2;
    const d = latticeHash(k, 2, 1202) * 30;
    blobs.push({
      x: cx + Math.cos(a) * d,
      y: cy + Math.sin(a) * d * 0.82,
      r: 13 + latticeHash(k, 3, 1203) * 22,
      w: 0.5 + latticeHash(k, 4, 1204) * 0.6,
    });
  }
  const base: RGB = kind === "smoke" ? [64, 58, 56] : [172, 150, 122];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      let field = 0;
      for (const b of blobs) {
        const d = Math.hypot(x - b.x, y - b.y) / b.r;
        if (d < 1) field += b.w * (1 - d * d) * (1 - d * d);
      }
      if (field < 0.12) continue;
      const erosion = 0.72 + fbmTile(x / 16, y / 16, 8, 1205) * 0.55;
      const a = Math.min(kind === "smoke" ? 225 : 165, field * 200 * erosion);
      const shade = 0.82 + Math.min(0.3, field * 0.24) - Math.max(0, (y - cy) / s.h) * 0.18;
      spx(s, x, y, base[0] * shade, base[1] * shade, base[2] * shade, a);
    }
  }
  return s;
}

/** SCORCH DECAL — where a machine fell: an irregular burn blot with
 *  ember flecks still lit at its heart. */
export function bakeScorchDecal(): SpritePixels {
  const s = sprite(128, 128);
  const cx = 64;
  const cy = 64;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const dx = x - cx;
      const dy = (y - cy) * 1.25; // the view flattens it further
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const sector = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 14);
      const edge = 40 * (0.66 + latticeHash(sector, 5, 1301) * 0.6);
      if (dist > edge) continue;
      const k = 1 - dist / edge;
      const a = Math.min(215, k * 300);
      spx(s, x, y, 13, 11, 10, a);
    }
  }
  for (let k = 0; k < 30; k++) {
    const a = latticeHash(k, 1, 1302) * Math.PI * 2;
    const d = latticeHash(k, 2, 1303) * 26;
    const fx = cx + Math.cos(a) * d;
    const fy = cy + Math.sin(a) * d * 0.8;
    const hot = 1 - d / 30;
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        if (Math.abs(x) + Math.abs(y) > 1) continue;
        spx(s, fx + x, fy + y, 232, 104 + hot * 60, 26, 120 + hot * 120);
      }
    }
  }
  return s;
}

// ---- figure texturizer ----------------------------------------------------
//
// The skins are drawn as vector shapes on canvas (the seam delivers
// silhouette + flat color). This pass makes them read as RENDERED
// bodies: fine grain so no surface is a flat fill, a lit rim where
// the silhouette meets the sky, contact darkening at the ground
// line, honest grime on the lower body, and flecks of the world's
// weather (ember dust on the hero, corrosion on the Chorus).

export interface TexturizeOpts {
  seed: number;
  /** 0..1 — how much ground grime climbs the legs. */
  grime: number;
  /** Fleck color laid sparsely over the plate (ember / rust). */
  fleck?: RGB;
}

export function texturizeFigure(data: Uint8ClampedArray, w: number, h: number, opts: TexturizeOpts): void {
  const alphaAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return data[(y * w + x) * 4 + 3];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] === 0) continue;
      // Grain — two scales, never a flat fill.
      const g1 = latticeHash(Math.floor(x / 3), Math.floor(y / 3), opts.seed);
      const g2 = latticeHash(x, y, opts.seed + 1);
      let k = 0.9 + g1 * 0.14 + g2 * 0.08;
      // Rim light: sky-side edges catch the ashen light.
      if (alphaAt(x, y - 1) === 0) k *= 1.22;
      else if (alphaAt(x - 1, y) === 0) k *= 1.1;
      // Contact shade where the body meets the ground.
      if (alphaAt(x, y + 1) === 0) k *= 0.86;
      // Grime climbs from the boots.
      const climb = Math.max(0, (y / h - 0.62) / 0.38) * opts.grime;
      k *= 1 - climb * 0.34;
      if (climb > 0.1 && g1 > 0.72) k *= 0.8; // mud clumps
      data[i] = Math.min(255, data[i] * k);
      data[i + 1] = Math.min(255, data[i + 1] * k);
      data[i + 2] = Math.min(255, data[i + 2] * k);
      // Weather flecks.
      if (opts.fleck && g1 > 0.955 && y > h * 0.2) {
        data[i] = data[i] * 0.45 + opts.fleck[0] * 0.55;
        data[i + 1] = data[i + 1] * 0.45 + opts.fleck[1] * 0.55;
        data[i + 2] = data[i + 2] * 0.45 + opts.fleck[2] * 0.55;
      }
    }
  }
}

// ---- motion curves ----------------------------------------------------------
// The Animation Law in two functions: effects bloom and settle on
// eased curves, never linear steps.

export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3);
}
export function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

// ---- the ashen trees --------------------------------------------------------
//
// GROUND DRESSING, SKINNED (ground fix wave item 11, Oct 27 2026 —
// the owner's walk: "my trees have no skin"). The ground scene had
// NO tree class at all — the only free-standing dressing was the
// basalt rock scatter and the flat ridge ring (see ground-trees.ts
// for placements). These bakes give the waste its trees IN THIS
// WORLD'S LANGUAGE: nothing here grew green. A tree of the Ashen
// Wastes is a charred bole that split along ember veins and kept
// standing, its canopy not leaves but MINERAL — pale ash plates and
// basalt shards accreted where foliage would be, dusted with ember.
// Painted like the rest of the ground-art family: per-pixel fields
// (grain, crack webs, ridged ember veins), deterministic per
// variant, alpha-carrying SpritePixels in the effect-sprite shape —
// GroundView wraps them with the same spriteCanvas seam it uses for
// bolts and puffs, and ground-trees.ts places them.
//
// THREE VARIANTS, three silhouettes a commander tells apart at range:
//   spine  — tall lean char, branches swept UP, a sparse mineral
//            crown; the tallest thing on the field after the ridge.
//   canopy — a squat bole splitting into a wide flat mineral parasol.
//   snag   — a dead broken trunk, no canopy at all, the ember veins
//            still lit in the split — the waste's gravestones.

export type TreeVariant = "spine" | "canopy" | "snag";
export const TREE_VARIANTS: readonly TreeVariant[] = ["spine", "canopy", "snag"];

export const TREE_SPRITE_W = 160;
export const TREE_SPRITE_H = 192;
/** Sprite width per meter of tree height (w/h of the bake). */
export const TREE_SPRITE_ASPECT = TREE_SPRITE_W / TREE_SPRITE_H;

const TREE_SEED: Record<TreeVariant, number> = { spine: 2101, canopy: 2201, snag: 2301 };

interface TreeSeg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Half-widths (px) at the two ends — branches taper to a point. */
  w0: number;
  w1: number;
}

function treeSegDist(px: number, py: number, s: TreeSeg): { d: number; t: number; hw: number } {
  const dx = s.x1 - s.x0;
  const dy = s.y1 - s.y0;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.min(1, Math.max(0, ((px - s.x0) * dx + (py - s.y0) * dy) / len2));
  const cx = s.x0 + dx * t;
  const cy = s.y0 + dy * t;
  return { d: Math.hypot(px - cx, py - cy), t, hw: s.w0 + (s.w1 - s.w0) * t };
}

interface TreeBlob {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Facet shade id — the canopy reads as accreted plates, not fuzz. */
  facet: number;
}

/** The variant's skeleton, in sprite px (y down, ground at H-1):
 *  trunk top, lean, branch segments, canopy blobs — all hashed off
 *  the variant seed, so every spine is THE spine (one bake, shared
 *  by every scene, like every other texture in this module). */
function treeSkeleton(variant: TreeVariant): {
  baseX: number;
  topY: number;
  lean: number;
  branches: TreeSeg[];
  blobs: TreeBlob[];
} {
  const seed = TREE_SEED[variant];
  const W = TREE_SPRITE_W;
  const H = TREE_SPRITE_H;
  const baseX = W / 2 + (latticeHash(1, 1, seed) - 0.5) * 10;
  const lean = (latticeHash(2, 1, seed) - 0.5) * 22 * (variant === "snag" ? 1.6 : 1);
  const branches: TreeSeg[] = [];
  const blobs: TreeBlob[] = [];
  const branch = (vAt: number, side: number, len: number, rise: number, w: number) => {
    // Start on the trunk (its centerline leans with height), run
    // out and up in two chained segments — a slight elbow, no ruler
    // lines. v = 0 at the crown, 1 at the ground.
    const y0 = H - 2 - vAt * (H - 2);
    const x0 = baseX + lean * vAt;
    const mx = x0 + side * len * 0.55;
    const my = y0 - rise * 0.45;
    const x1 = x0 + side * len;
    const y1 = y0 - rise;
    branches.push({ x0, y0, x1: mx, y1: my, w0: w, w1: w * 0.55 });
    branches.push({ x0: mx, y0: my, x1, y1, w0: w * 0.55, w1: 1.1 });
    return { x: x1, y: y1 };
  };
  if (variant === "spine") {
    const topY = 16;
    for (let i = 0; i < 5; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const vAt = 0.58 + i * 0.075;
      const len = 22 + latticeHash(i, 3, seed) * 22;
      const tip = branch(vAt, side, len, len * (0.85 + latticeHash(i, 4, seed) * 0.4), 3.4);
      // A mineral tuft accretes at the branch tips + crown.
      blobs.push({ x: tip.x, y: tip.y, rx: 11 + latticeHash(i, 5, seed) * 8, ry: 8 + latticeHash(i, 6, seed) * 6, facet: latticeHash(i, 7, seed) });
    }
    blobs.push({ x: baseX + lean, y: topY + 8, rx: 15, ry: 11, facet: latticeHash(9, 7, seed) });
    blobs.push({ x: baseX + lean - 13, y: topY + 16, rx: 10, ry: 8, facet: latticeHash(10, 7, seed) });
    return { baseX, topY, lean, branches, blobs };
  }
  if (variant === "canopy") {
    // The bole stops UNDER the parasol and the branches climb to
    // meet its underside — the canopy is carried, never pierced.
    const topY = 56;
    const crownY = 58;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const vAt = 0.4 + (i >> 1) * 0.09;
      branch(vAt, side, 36 + latticeHash(i, 3, seed) * 18, 38 + latticeHash(i, 4, seed) * 12, 4.2);
    }
    // The parasol: a wide flat arc of plates over the crown.
    for (let i = 0; i < 9; i++) {
      const fx = (i / 8 - 0.5) * 2; // -1..1 across the arc
      blobs.push({
        x: baseX + lean * 0.9 + fx * 56 + (latticeHash(i, 8, seed) - 0.5) * 12,
        y: crownY - Math.abs(fx) * 7 + (latticeHash(i, 9, seed) - 0.5) * 10,
        rx: 14 + latticeHash(i, 10, seed) * 10,
        ry: 8 + latticeHash(i, 11, seed) * 5,
        facet: latticeHash(i, 12, seed),
      });
    }
    return { baseX, topY, lean, branches, blobs };
  }
  // snag — two broken stubs, no canopy, the top itself snapped.
  branch(0.52, -1, 13, 5, 4.4);
  branch(0.66, 1, 10, 3, 3.8);
  return { baseX, topY: 58, lean, branches, blobs };
}

/** Bark, painted per pixel: charred umber grain, a dark crack web,
 *  and EMBER VEINS running in the splits (the same ridged-field
 *  recipe as the scorch tile — the tree and the ground it stands on
 *  are one weather). `emberGain` scales the veins (branches burn
 *  dimmer than the bole; the snag's split burns hottest). */
function treeBark(px: number, py: number, seed: number, emberGain: number): RGB {
  const grain = fbmTile(px / 5, py / 5, 32, seed);
  const broad = fbmTile(px / 22, py / 22, 7, seed + 9);
  let r = 47 + (broad - 0.36) * 27;
  let g = 38 + (broad - 0.36) * 21;
  let b = 31 + (broad - 0.36) * 16;
  // The crack web — dark splits running mostly vertical (the grain
  // field is stretched in y, so the ridges run down the bole).
  const crack = Math.pow(ridge(fbmTile(px / 7, py / 26, 12, seed + 3)), 10);
  r = r * (1 - crack * 0.55) + 14 * crack * 0.55;
  g = g * (1 - crack * 0.55) + 11 * crack * 0.55;
  b = b * (1 - crack * 0.55) + 9 * crack * 0.55;
  // Ember veins in the cracks — thin, fierce, breathing room left
  // to the view (the bake is the vein at mid-glow).
  const veinN = fbmTile(px / 9 + 7.3, py / 30 + 2.9, 10, seed + 5);
  const vein = Math.pow(ridge(veinN), 30) * emberGain;
  const halo = Math.pow(ridge(veinN), 8) * emberGain;
  r += halo * 40 + vein * 178;
  g += halo * 10 + vein * 66;
  b += halo * 2 + vein * 8;
  // Ash dust settled on the bole in patches — pale, never green.
  const dust = Math.max(0, (fbmTile(px / 18 + 31.7, py / 18 + 5.1, 9, seed + 7) - 0.5) * 2.0);
  r = r * (1 - dust * 0.3) + 112 * dust * 0.3;
  g = g * (1 - dust * 0.3) + 102 * dust * 0.3;
  b = b * (1 - dust * 0.3) + 88 * dust * 0.3;
  const k = 0.9 + grain * 0.22;
  return [r * k, g * k, b * k];
}

/** ONE ASHEN TREE, baked — an alpha-carrying sprite (SpritePixels,
 *  the figure/effect shape): transparent sky, a painted bole and
 *  branches, a sparse mineral canopy, a soft contact shade at the
 *  root so the tree stands ON the ground, and a baked rim light on
 *  the sky-side edges (the texturizeFigure recipe, in the bake). */
export function bakeTreeSprite(variant: TreeVariant): SpritePixels {
  const seed = TREE_SEED[variant];
  const W = TREE_SPRITE_W;
  const H = TREE_SPRITE_H;
  const s = sprite(W, H);
  const sk = treeSkeleton(variant);
  // Trunk profile: half-width by height (v: 0 at the ground → 1 at
  // the crown, per the paint loop below), flaring hard at the root;
  // the snag's bole is thickest (it is mostly bole). The snapped
  // top of the snag jags per column.
  const trunkTopW = variant === "snag" ? 6.5 : variant === "canopy" ? 4.6 : 3.4;
  const trunkBaseW = variant === "snag" ? 13 : variant === "canopy" ? 11.5 : 9.5;
  const trunkHalfW = (v: number) =>
    (trunkTopW + (trunkBaseW - trunkTopW) * Math.pow(1 - v, 1.5) + Math.max(0, 0.07 - v) * 60) *
    // The crown tip tapers to a point (the snag keeps its snapped
    // flat — the jag does its talking).
    (variant === "snag" || v < 0.9 ? 1 : 1 - ((v - 0.9) / 0.1) * 0.78);
  const trunkCx = (v: number) => sk.baseX + sk.lean * v + (fbmTile(v * 6, 1.7, 6, seed + 21) - 0.34) * 7 * Math.sin(Math.PI * Math.min(1, v));
  const jag = (x: number) => (latticeHash(Math.floor(x / 3), 4, seed + 31) - 0.5) * 26;
  for (let y = 0; y < H; y++) {
    const v = 1 - (y - sk.topY) / Math.max(1, H - 2 - sk.topY); // 0 at the ground → 1 at the crown
    for (let x = 0; x < W; x++) {
      // — canopy (behind the wood): eroded mineral plates —
      let canopyFacet = -1;
      let canopyDn = Infinity;
      for (const b of sk.blobs) {
        const dn = Math.hypot((x - b.x) / b.rx, (y - b.y) / b.ry);
        if (dn < canopyDn) {
          canopyDn = dn;
          canopyFacet = b.facet;
        }
      }
      const inCanopy =
        canopyFacet >= 0 &&
        canopyDn < 1 &&
        fbmTile(x / 9, y / 9, 18, seed + 41) > 0.16 + canopyDn * canopyDn * 0.5;
      // — wood: trunk, then branches over it —
      let wood: RGB | null = null;
      if (y >= sk.topY && v >= 0 && v <= 1) {
        const topJag = variant === "snag" ? jag(x) : 0;
        if (y >= sk.topY + topJag) {
          const dx = Math.abs(x - trunkCx(v));
          if (dx < trunkHalfW(v)) {
            // Ember gain climbs toward a fresh split (the snag) and
            // toward the root flare (v → 0), where the ground's
            // heat lives.
            const gain = (variant === "snag" ? 1.05 : 0.7) + Math.max(0, 0.25 - v) * 1.6;
            wood = treeBark(x, y, seed, gain);
            // The snapped heart of the snag: pale split wood at the tip.
            if (variant === "snag" && y < sk.topY + 16 && dx < trunkHalfW(v) * 0.7) {
              const pale = 1 - (y - sk.topY) / 16;
              wood = [wood[0] * (1 - pale * 0.5) + 148 * pale * 0.5, wood[1] * (1 - pale * 0.5) + 128 * pale * 0.5, wood[2] * (1 - pale * 0.5) + 102 * pale * 0.5];
            }
          }
        }
      }
      if (!wood) {
        for (const seg of sk.branches) {
          const { d, hw } = treeSegDist(x, y, seg);
          if (d < hw) {
            wood = treeBark(x, y, seed + 13, variant === "snag" ? 0.8 : 0.42);
            break;
          }
        }
      }
      if (wood) {
        spx(s, x, y, wood[0], wood[1], wood[2], 255);
        continue;
      }
      if (inCanopy) {
        // Mineral plates: pale ash / basalt / ember-dusted, faceted
        // per blob, grained per pixel, glinted and ember-flecked.
        const f = canopyFacet;
        const base: RGB = f < 0.6 ? [129, 121, 109] : f < 0.85 ? [96, 103, 113] : [142, 106, 74];
        const grain = fbmTile(x / 4, y / 4, 40, seed + 43);
        const plate = 0.82 + Math.floor(f * 5) * 0.07;
        let r = base[0] * plate * (0.86 + grain * 0.3);
        let g = base[1] * plate * (0.86 + grain * 0.3);
        let b = base[2] * plate * (0.86 + grain * 0.3);
        // The underside of the parasol sits in shade.
        const under = Math.max(0, (y - (sk.blobs[0]?.y ?? 0)) / 60);
        const shade = variant === "canopy" ? 1 - Math.min(0.3, under * 0.3) : 1;
        const fleck = latticeHash(Math.floor(x / 3), Math.floor(y / 3), seed + 47);
        if (fleck > 0.975) { r = 232; g = 112; b = 34; } // ember dust caught in the plates
        else if (fleck < 0.018) { r = 208; g = 203; b = 188; } // a crystal glint
        spx(s, x, y, r * shade, g * shade, b * shade, 246);
      }
    }
  }
  // Contact shade at the root — a soft dark pool the bole stands in
  // (drawn under the wood: only still-transparent texels take it).
  for (let y = H - 6; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x - sk.baseX) / 20, (y - (H - 3)) / 4.5);
      if (d < 1) {
        const i = (y * W + x) * 4;
        if (s.data[i + 3] === 0) spx(s, x, y, 12, 10, 9, (1 - d) * 120);
      }
    }
  }
  // Rim light, baked (the texturizeFigure recipe): sky-side edges
  // catch the ashen light — top edges most, side edges less.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (s.data[i + 3] < 200) continue;
      const above = y > 0 ? s.data[i - W * 4 + 3] : 0;
      const left = x > 0 ? s.data[i - 4 + 3] : 0;
      let k = 1;
      if (above < 200) k *= 1.26;
      else if (left < 200) k *= 1.12;
      if (k > 1) {
        s.data[i] = Math.min(255, s.data[i] * k);
        s.data[i + 1] = Math.min(255, s.data[i + 1] * k);
        s.data[i + 2] = Math.min(255, s.data[i + 2] * k);
      }
    }
  }
  return s;
}

/** Every variant's bake, keyed by variant — the coordinator's one
 *  call (wrap each in a canvas via the spriteCanvas seam, draw by
 *  placement.variant). */
export function bakeTreeSprites(): Record<TreeVariant, SpritePixels> {
  return {
    spine: bakeTreeSprite("spine"),
    canopy: bakeTreeSprite("canopy"),
    snag: bakeTreeSprite("snag"),
  };
}
