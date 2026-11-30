// ============================================================================
// SITE TERRAIN — seeded heightfield FORMS for resource sites
// (owner ruling, Nov 4 2026: "terrain in everything — the resource sites
// have to go in now with terrain topography, with ember fields and
// artifact digs").
//
// WHAT THIS IS. A site (game/zones.ts) is an expedition destination: a
// point on the Circuit island, paid out by timed runs. It has no ground
// of its own — nobody stands on one. This module gives every site a
// GROUND TRUTH: a pure, deterministic heightfield stamp, seeded per
// site, that composes ADDITIVELY on top of the shared height truth the
// ground-topography crew is wiring into the ground judge
// (`groundHeightAt(beachheadId, x, z)`, meters). The composition law is
// one line and lives here:
//
//     site ground height(x, z) = baseHeightAt(x, z) + stamp(x, z)
//
// The base function is INJECTED (see composeSiteHeightAt) so this module
// never forks the shared truth — at train time the caller passes the
// real groundHeightAt; in this crew's base (070f3d4) it does not exist
// yet, so tests compose against stand-in bases and the marriage is one
// import at the call site. (Checkpoint seam S-T1.)
//
// THE ART LAW (owner, Oct 25 2026): a site's art SHOWS ITS YIELD. So the
// forms are not decoration: an ember field's ground is shattered ember
// beds that GLOW out of the land (siteGlowAt is the render's mask, from
// the same seeds as the height carve, so glow and cracks cannot drift
// apart); an artifact dig is worked earth — a pit you can stand in,
// spoil heaps, trench lines — real relief, not a mound icon; a deep
// chipset site is terraced slabs with tech embedded in the raised
// ground. The brown mound is condemned; nothing here draws one.
//
// LOCAL FRAME. Site-local meters: (0, 0) is the site's heart, x east,
// z south (the ground engine's plane). Stamps are full-strength inside
// SITE_FORM_RADIUS and fade to 0 by the patch edge, so a composed field
// never cliffs where the form ends. Relief stays fought-over-ground
// scale (SITE_FORM_BOUNDS): the dig pit is deep enough to stand in
// (≈2.1–2.6 m; a figure stands ≈1.92 m), never a canyon.
//
// DETERMINISM. No Math.random, no clock, no state. Same seed key → same
// ground, every device, every visit — the map read and the ground read
// derive from the same (seedKey, form) pair and cannot disagree.
// ============================================================================

import { hash01 } from "./ground-model";
import type { Zone } from "../types";
import type { SectionDepositKind } from "../site-sections";

/** The terrain form a site's ground takes. */
export type SiteForm = "ember-field" | "artifact-dig" | "chipset-slabs" | "ruin-field";

export const SITE_FORMS: readonly SiteForm[] = [
  "ember-field",
  "artifact-dig",
  "chipset-slabs",
  "ruin-field",
] as const;

/** Full-strength radius of a site form, meters from the site's heart. */
export const SITE_FORM_RADIUS = 95;
/** The stamp is exactly 0 at and beyond this radius (patch edge). */
export const SITE_FORM_EDGE = 130;

/** Height bounds per form, meters (min, max) — the relief budget. The
 *  composer clamps to these so no seed can ever break the scale. */
export const SITE_FORM_BOUNDS: Record<SiteForm, { min: number; max: number }> = {
  "ember-field": { min: -1.4, max: 1.2 },
  "artifact-dig": { min: -3.0, max: 2.2 },
  "chipset-slabs": { min: -0.6, max: 1.9 },
  "ruin-field": { min: -1.2, max: 1.5 },
};

// ---- deterministic noise (terrain-field.ts idiom, local frame) ------------

function hash2i(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 974711) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy, seed);
  const b = hash2i(ix + 1, iy, seed);
  const c = hash2i(ix, iy + 1, seed);
  const d = hash2i(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, octaves: number): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x * freq, y * freq, seed + o * 131);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Integer seed for a string key (the site's id — a living site's full
 *  `<slot>~<gen>` id, so a risen generation gets its own face). */
export function siteSeedOf(seedKey: string): number {
  return Math.floor(hash01(`${seedKey}:site-terrain`) * 0x7fffffff);
}

/** Seeded scalar in [lo, hi) from a keyed sub-stream. */
function seeded(seed: number, stream: string, lo: number, hi: number): number {
  return lo + hash01(`${seed}:${stream}`) * (hi - lo);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
/** Patch falloff: 1 inside SITE_FORM_RADIUS, 0 at SITE_FORM_EDGE. */
function patchFalloff(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= SITE_FORM_RADIUS) return 1;
  if (r >= SITE_FORM_EDGE) return 0;
  return 1 - smooth((r - SITE_FORM_RADIUS) / (SITE_FORM_EDGE - SITE_FORM_RADIUS));
}

// ---- EMBER FIELD — shattered beds, embers glowing out of the cracks -------

/** Ridged crack field, 0..1 (≈1 on a crack line). One field drives BOTH
 *  the height carve and the glow mask — they are the same cracks. */
function emberCrack(x: number, z: number, seed: number): number {
  const n = fbm(x / 11 + 40, z / 11 + 40, seed + 501, 3);
  const r = 1 - Math.abs(2 * n - 1);
  return Math.pow(r, 6);
}

function emberStamp(x: number, z: number, seed: number): number {
  const beds = (fbm(x / 7.5, z / 7.5, seed + 11, 3) - 0.5) * 1.1;
  const grit = (fbm(x / 2.3 + 90, z / 2.3 + 90, seed + 77, 2) - 0.5) * 0.55;
  const carve = emberCrack(x, z, seed) * 0.55;
  return beds + grit - carve;
}

/** Ember glow, 0..1: how strongly the ground itself glows at (x, z).
 *  Embers burn in the cracks, in seeded rich patches — the yield read
 *  in the land. Other forms return their own exposure read (dig: the
 *  pit floor's buried glint; slabs: embedded tech catching light;
 *  ruin: 0 — dead ground glows with nothing). */
export function siteGlowAt(seedKey: string, form: SiteForm, x: number, z: number): number {
  const seed = siteSeedOf(seedKey);
  const fall = patchFalloff(x, z);
  if (fall === 0) return 0;
  switch (form) {
    case "ember-field": {
      const patch = smooth((fbm(x / 26 + 7, z / 26 + 7, seed + 909, 2) - 0.38) / 0.35);
      return clamp(emberCrack(x, z, seed) * patch, 0, 1) * fall;
    }
    case "artifact-dig": {
      const g = digGeometry(seed);
      const dPit = Math.hypot(x - g.pitX, z - g.pitZ);
      if (dPit > g.pitR * 0.72) return 0;
      // Buried things glint where the digging exposed them: seeded
      // points on the pit floor, small and few.
      let best = 0;
      for (let i = 0; i < 4; i++) {
        const gx = g.pitX + seeded(seed, `glint:${i}:x`, -0.55, 0.55) * g.pitR;
        const gz = g.pitZ + seeded(seed, `glint:${i}:z`, -0.55, 0.55) * g.pitR;
        const d = Math.hypot(x - gx, z - gz);
        best = Math.max(best, 1 - smooth(d / 2.2));
      }
      return best * 0.8 * fall;
    }
    case "chipset-slabs": {
      const { mask } = slabField(x, z, seed);
      const sparkle = vnoise(x / 1.4 + 31, z / 1.4 + 31, seed + 313);
      return clamp(mask * smooth((sparkle - 0.55) / 0.3), 0, 1) * fall;
    }
    case "ruin-field":
      return 0;
  }
}

// ---- ARTIFACT DIG — pit, spoil heaps, trench lines -------------------------

interface DigGeometry {
  pitX: number;
  pitZ: number;
  pitR: number;
  pitDepth: number;
  heaps: { x: number; z: number; r: number; h: number }[];
  trenches: { x: number; z: number; dx: number; dz: number; len: number }[];
}

function digGeometry(seed: number): DigGeometry {
  const pitX = seeded(seed, "pit:x", -16, 16);
  const pitZ = seeded(seed, "pit:z", -16, 16);
  const pitR = seeded(seed, "pit:r", 13, 19);
  const pitDepth = seeded(seed, "pit:d", 2.1, 2.6);
  const heaps: DigGeometry["heaps"] = [];
  const heapCount = 3 + Math.floor(seeded(seed, "heap:n", 0, 2.99));
  for (let i = 0; i < heapCount; i++) {
    const ang = seeded(seed, `heap:${i}:a`, 0, Math.PI * 2);
    const dist = pitR * seeded(seed, `heap:${i}:dist`, 1.3, 1.75);
    heaps.push({
      x: pitX + Math.cos(ang) * dist,
      z: pitZ + Math.sin(ang) * dist,
      r: seeded(seed, `heap:${i}:r`, 4, 7),
      h: seeded(seed, `heap:${i}:h`, 1.1, 1.9),
    });
  }
  const trenches: DigGeometry["trenches"] = [];
  const trenchCount = 2 + Math.floor(seeded(seed, "trench:n", 0, 1.99));
  for (let i = 0; i < trenchCount; i++) {
    const ang = seeded(seed, `trench:${i}:a`, 0, Math.PI * 2);
    const sx = pitX + Math.cos(ang) * pitR * 0.8;
    const sz = pitZ + Math.sin(ang) * pitR * 0.8;
    trenches.push({
      x: sx,
      z: sz,
      dx: Math.cos(ang),
      dz: Math.sin(ang),
      len: seeded(seed, `trench:${i}:len`, 18, 34),
    });
  }
  return { pitX, pitZ, pitR, pitDepth, heaps, trenches };
}

function digStamp(x: number, z: number, seed: number): number {
  const g = digGeometry(seed);
  let h = (fbm(x / 18 + 55, z / 18 + 55, seed + 41, 2) - 0.5) * 0.7;
  // The pit: a cosine bowl with a worked floor — deep enough to stand in.
  const dPit = Math.hypot(x - g.pitX, z - g.pitZ);
  if (dPit < g.pitR) {
    const t = dPit / g.pitR;
    const bowl = 0.72 + 0.28 * Math.cos(t * Math.PI);
    h -= g.pitDepth * bowl * (1 - smooth((t - 0.82) / 0.18) * 0.25);
  } else if (dPit < g.pitR * 1.16) {
    // The lip: dug earth thrown up at the rim.
    h += 0.35 * (1 - smooth((dPit - g.pitR) / (g.pitR * 0.16)));
  }
  // Spoil heaps: what came out of the pit, piled beside it.
  for (const heap of g.heaps) {
    const d = Math.hypot(x - heap.x, z - heap.z);
    if (d < heap.r) h += heap.h * Math.cos((d / heap.r) * (Math.PI / 2)) ** 2;
  }
  // Trenches: straight worked lines running out from the pit.
  for (const tr of g.trenches) {
    const px = x - tr.x;
    const pz = z - tr.z;
    const along = px * tr.dx + pz * tr.dz;
    if (along < 0 || along > tr.len) continue;
    const across = Math.abs(px * -tr.dz + pz * tr.dx);
    if (across < 1.6) h -= 0.75 * (1 - smooth(across / 1.6)) * (1 - smooth(along / tr.len) * 0.4);
  }
  return h;
}

// ---- CHIPSET SLABS — terraced broken ground, tech embedded -----------------

function slabField(x: number, z: number, seed: number): { h: number; mask: number } {
  // Terraces: broad relief quantized into worked steps.
  const broad = fbm(x / 17 + 3, z / 17 + 3, seed + 61, 3);
  const terraced = Math.floor(broad * 3.2) / 3.2;
  let h = (terraced - 0.5) * 1.7;
  // Slabs: seeded rotated rectangles of raised, broken ground.
  let mask = 0;
  for (let i = 0; i < 6; i++) {
    const cx = seeded(seed, `slab:${i}:x`, -58, 58);
    const cz = seeded(seed, `slab:${i}:z`, -58, 58);
    const ang = seeded(seed, `slab:${i}:a`, 0, Math.PI);
    const hw = seeded(seed, `slab:${i}:hw`, 5, 11);
    const hd = seeded(seed, `slab:${i}:hd`, 3.5, 8);
    const lift = seeded(seed, `slab:${i}:lift`, 0.5, 0.9);
    const dx = x - cx;
    const dz = z - cz;
    const lx = dx * Math.cos(ang) + dz * Math.sin(ang);
    const lz = -dx * Math.sin(ang) + dz * Math.cos(ang);
    const ex = Math.abs(lx) - hw;
    const ez = Math.abs(lz) - hd;
    const outside = Math.max(ex, ez);
    if (outside < 0.6) {
      const t = 1 - smooth((outside + 0.6) / 1.2);
      h += lift * t;
      if (outside < 0) mask = Math.max(mask, 1);
      else mask = Math.max(mask, t);
    }
  }
  h += (fbm(x / 2.6 + 71, z / 2.6 + 71, seed + 97, 2) - 0.5) * 0.35;
  return { h, mask };
}

// ---- RUIN FIELD — generic relief for the remaining kinds -------------------

function ruinStamp(x: number, z: number, seed: number): number {
  let h = (fbm(x / 9 + 21, z / 9 + 21, seed + 21, 3) - 0.5) * 1.3;
  for (let i = 0; i < 8; i++) {
    const cx = seeded(seed, `rubble:${i}:x`, -64, 64);
    const cz = seeded(seed, `rubble:${i}:z`, -64, 64);
    const r = seeded(seed, `rubble:${i}:r`, 2.5, 5);
    const mH = seeded(seed, `rubble:${i}:h`, 0.4, 1.1);
    const d = Math.hypot(x - cx, z - cz);
    if (d < r) h += mH * Math.cos((d / r) * (Math.PI / 2)) ** 2;
  }
  const craterX = seeded(seed, "crater:x", -30, 30);
  const craterZ = seeded(seed, "crater:z", -30, 30);
  const craterR = seeded(seed, "crater:r", 8, 12);
  const dC = Math.hypot(x - craterX, z - craterZ);
  if (dC < craterR) h -= 0.8 * Math.cos((dC / craterR) * (Math.PI / 2)) ** 2;
  return h;
}

// ---- the stamp + the composer ----------------------------------------------

/** The form's height stamp at (x, z), meters. Pure and deterministic;
 *  exactly 0 beyond SITE_FORM_EDGE; clamped to SITE_FORM_BOUNDS. */
export function siteStampHeightAt(seedKey: string, form: SiteForm, x: number, z: number): number {
  const fall = patchFalloff(x, z);
  if (fall === 0) return 0;
  const seed = siteSeedOf(seedKey);
  let h: number;
  switch (form) {
    case "ember-field":
      h = emberStamp(x, z, seed);
      break;
    case "artifact-dig":
      h = digStamp(x, z, seed);
      break;
    case "chipset-slabs":
      h = slabField(x, z, seed).h;
      break;
    case "ruin-field":
      h = ruinStamp(x, z, seed);
      break;
  }
  const b = SITE_FORM_BOUNDS[form];
  return clamp(h * fall, b.min, b.max);
}

/** The composed site ground: the shared height truth PLUS the site's
 *  form. `baseHeightAt` is injected — pass the ground-topography crew's
 *  `groundHeightAt` (curried with the site's ground id) at the call
 *  site; this module never re-implements the base field. */
export function composeSiteHeightAt(
  baseHeightAt: (x: number, z: number) => number,
  seedKey: string,
  form: SiteForm,
  x: number,
  z: number,
): number {
  return baseHeightAt(x, z) + siteStampHeightAt(seedKey, form, x, z);
}

// ---- which form a site takes ------------------------------------------------

/** The artifact-dig line, restated from the game's own depth reading
 *  (forge.ts `forgeDepthTier` tier ≥ 1: radiation ≥ FORGE_CONFIG.depth
 *  .direct = 35, or risk ≥ 50 — the ground where warplate and Relic
 *  Dust drop, i.e. the ground you DIG). Restated rather than imported
 *  so this module stays dependency-light; the picker pins lock the
 *  named-zone outcomes, so a drift in either place shows as a red pin. */
export const SITE_FORM_DIG_RAD = 35;
export const SITE_FORM_DIG_RISK = 50;

/** A site's form, from the zone's OWN data (the same fields the yield
 *  tables read) — one derivation for map and ground, so they cannot
 *  disagree:
 *   · deep scientific ground (chipsets live there, chipsetChance ≥ 0.25)
 *     → terraced slabs with the tech embedded;
 *   · depth-tier ground (warplate / Relic Dust country) → artifact dig;
 *   · ember-rich ground (emberYield ≥ 40) → ember field;
 *   · everything else → ruin field. */
export function siteFormForZone(
  zone: Pick<Zone, "chipsetChance" | "radiationLevel" | "risk" | "emberYield">,
): SiteForm {
  if (zone.chipsetChance >= 0.25) return "chipset-slabs";
  if (zone.radiationLevel >= SITE_FORM_DIG_RAD || zone.risk >= SITE_FORM_DIG_RISK) return "artifact-dig";
  if (zone.emberYield >= 40) return "ember-field";
  return "ruin-field";
}

/** A site's seed key: its id. A living site's id is `<slot>~<gen>` — the
 *  risen generation gets its own face; the SLOT's map node is unchanged. */
export function siteSeedKeyForZone(zone: Pick<Zone, "id">): string {
  return zone.id;
}

/** The map-level signature a form carries (Circuit island map): the
 *  site's signature feature, drawn around its pin, from the SAME form
 *  the ground is built from — the map read and the ground truth are
 *  one derivation and cannot disagree. */
export type SiteFormGlyph = "ember-halo" | "dig-ring" | "chip-glint" | "ruin-dust";

export function siteFormGlyph(form: SiteForm): SiteFormGlyph {
  switch (form) {
    case "ember-field":
      return "ember-halo";
    case "artifact-dig":
      return "dig-ring";
    case "chipset-slabs":
      return "chip-glint";
    case "ruin-field":
      return "ruin-dust";
  }
}

// ---- THE SECTION — the site's real frame ------------------------------------
//
// A site's ground unit is a true section (game/site-sections.ts, owner
// Oct 27 2026): 1,609.34 m square, deposits laid out in meters in the
// section frame (x east, z north of center — the section frame's own
// convention, carried through unchanged), turret spots standing AT
// deposits. The section's height truth is composed here:
//
//   section height(x, z) = broad undulation (the section's own rolling
//                          ground, seeded by the zone)
//                        + one form stamp per deposit, centered on it,
//                          the stamp's form taken from the deposit's
//                          kind, seeded per deposit so no two dig
//                          points share a face.
//
// Deposits stand ≥ 220 m apart (DEPOSIT_MIN_SEP_M) and a stamp's
// full-strength radius is 95 m, so each deposit's ground is its own;
// faint falloff tails can meet between neighbours, and the sum is
// clamped to SITE_SECTION_BOUNDS. The deposit list is PASSED IN (the
// caller reads `sectionDeposits(zone)`) so this module stays a leaf —
// no import chain back into the section/judge machinery it will feed.

/** The form a deposit's ground takes, from what the deposit IS:
 *  embers are dug out of glowing broken ground; chipsets sit in
 *  terraced slabs; warplate, relic dust and relic cores are DUG —
 *  an artifact dig at the dig point. */
export function siteDepositForm(kind: SectionDepositKind): SiteForm {
  switch (kind) {
    case "embers":
      return "ember-field";
    case "chipsets":
      return "chipset-slabs";
    case "warplate":
    case "relic-dust":
    case "relic-core":
      return "artifact-dig";
  }
}

/** Composed section relief budget (broad undulation + stamps). */
export const SITE_SECTION_BOUNDS = { min: -5.2, max: 4.4 } as const;

/** The section's own rolling ground between deposits: gentle, broad
 *  (∼400 m wavelength, ±2.2 m) — land, not a billiard table, and never
 *  steep. Seeded by the zone id. */
export function siteBroadHeightAt(seedKey: string, x: number, z: number): number {
  const seed = siteSeedOf(seedKey);
  return (fbm(x / 390 + 13, z / 390 + 13, seed + 733, 3) - 0.5) * 4.4;
}

export interface SiteDepositPoint {
  kind: SectionDepositKind;
  x: number;
  z: number;
}

const depositSeed = (seedKey: string, idx: number) => `${seedKey}:dep:${idx}`;

/** Height over the site's whole section, in the section frame. Pure:
 *  same zone + same deposits + same point → same height. */
export function siteSectionHeightAt(
  zone: Pick<Zone, "id">,
  deposits: readonly SiteDepositPoint[],
  x: number,
  z: number,
): number {
  let h = siteBroadHeightAt(zone.id, x, z);
  for (let i = 0; i < deposits.length; i++) {
    const d = deposits[i];
    h += siteStampHeightAt(depositSeed(zone.id, i), siteDepositForm(d.kind), x - d.x, z - d.z);
  }
  return clamp(h, SITE_SECTION_BOUNDS.min, SITE_SECTION_BOUNDS.max);
}

/** The section's glow/exposure read: the strongest deposit read at the
 *  point (glows do not add — the brightest ground wins the eye). */
export function siteSectionGlowAt(
  zone: Pick<Zone, "id">,
  deposits: readonly SiteDepositPoint[],
  x: number,
  z: number,
): number {
  let g = 0;
  for (let i = 0; i < deposits.length; i++) {
    const d = deposits[i];
    g = Math.max(g, siteGlowAt(depositSeed(zone.id, i), siteDepositForm(d.kind), x - d.x, z - d.z));
  }
  return g;
}
