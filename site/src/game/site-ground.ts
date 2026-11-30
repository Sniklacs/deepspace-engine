// ============================================================================
// SITE GROUND — a resource site as a PLACE (The Site Build, Nov 7 2026).
//
// THE GAP THIS CLOSES (audit, Nov 6 2026): a site was a point on the
// Circuit island + a text sheet + a launch timer — rendered 0 m × 0 m
// against its ruled size, a true SECTION of 1,609.34 m (game/
// site-sections.ts, owner Oct 27 2026). This module is the frame
// bridge between that section and the ground a hero stands on.
//
// THE FRAME BRIDGE (crew decision, named in the checkpoint): the
// ground TILE every scene fights on is 520 × 320 m (ground/
// ground-model.ts FIELD_W × FIELD_D) — it is not, and never was, the
// full section. The site ground shows the section through ONE uniform
// survey scale:
//
//     SITE_SURVEY_SCALE = 150 / 804.67 ≈ 0.1864          (PENCIL)
//
// · DEPOSITS: kinds + order come from `sectionDeposits(zone)` — the
//   section's own deterministic layout, unchanged. Positions map by
//   the scale: the 220 m section separation reads ≈ 41 m on the
//   ground; every deposit lands inside the tile with margin.
// · HEIGHTS: one truth, two samplings. The broad undulation samples
//   the section's own field at the inverse-mapped coordinates (the
//   tile is a window into the section's rolling ground). Each
//   deposit's FORM stamp (site-terrain.ts — ember field / artifact
//   dig / chipset slabs) samples at GROUND scale around the deposit's
//   ground position, at the stamp's designed size — a dig you can
//   stand in, per the terrain module's own art law. The abstract
//   layer (expeditions, the section judge) keeps section-frame truth
//   untouched; nothing there samples heights today.
// · THE SCENE: the site's Beachhead-shaped record carries
//   `bareGround: true` — no demo bunkers stand on a site. The command
//   center the scene builder already raises on every ground IS the
//   section's command post (the P10 setup sequence made concrete),
//   and its door at (0, DOOR_Z) is the site's way in and out: the
//   landing / pickup point, the exit-door pattern's honest shape for
//   a site (checkpoint: exit-door §§1–12).
//
// DETERMINISM: every function here is pure — same zone, same ground,
// every device, every visit.
// ============================================================================

import type { Zone } from "./types";
import type { Beachhead } from "./war/beachheads";
import { ZONES } from "./zones";
import {
  sectionDeposits,
  type SectionDeposit,
} from "./site-sections";
import {
  SITE_SECTION_BOUNDS,
  siteBroadHeightAt,
  siteDepositForm,
  siteGlowAt,
  siteStampHeightAt,
} from "./ground/site-terrain";

/** The ground tile's true size (ground/ground-model.ts FIELD_W ×
 *  FIELD_D, restated so this module stays a leaf — a test pins the
 *  pair equal). */
export const SITE_TILE_W = 520;
export const SITE_TILE_D = 320;

/** Section half-side: deposits live within ±(this − margin). The
 *  literal is SECTION_SIDE_M / 2 — restated, not imported at module
 *  top level: site-sections' import graph loops back here (through
 *  ground-height), and a top-level read hits the uninitialized
 *  binding. A test pins the pair equal. */
const SECTION_HALF = 804.67;

/** THE SURVEY SCALE (PENCIL): the section's half-side maps to 150 m
 *  of ground, so the whole deposit field (±714.67 m) lands within
 *  ±133.2 m — inside the tile on both axes with margin to walk. */
export const SITE_SURVEY_SCALE = 150 / SECTION_HALF;

/** Ground ids for site scenes: `site:<zoneId>` — the height sampler
 *  (ground/ground-height.ts) branches on this prefix. */
export const SITE_GROUND_PREFIX = "site:";

export function siteGroundId(zoneId: string): string {
  return SITE_GROUND_PREFIX + zoneId;
}

export function zoneIdFromSiteGroundId(groundId: string): string | null {
  return groundId.startsWith(SITE_GROUND_PREFIX)
    ? groundId.slice(SITE_GROUND_PREFIX.length)
    : null;
}

/** Section frame → ground (tile) frame. */
export function sectionToGround(v: number): number {
  return v * SITE_SURVEY_SCALE;
}
/** Ground (tile) frame → section frame (the height window). */
export function groundToSection(v: number): number {
  return v / SITE_SURVEY_SCALE;
}

export interface SiteGroundDeposit {
  /** Index into the section's deposit list (the spot key's idx). */
  idx: number;
  kind: SectionDeposit["kind"];
  /** Ground-frame position (what a hero walks to). */
  x: number;
  z: number;
  /** Section-frame position (the abstract layer's truth). */
  sectionX: number;
  sectionZ: number;
}

const depositsCache = new Map<string, SiteGroundDeposit[]>();

/** The site's deposits ON THE GROUND: the section layout's kinds and
 *  order, positions carried through the survey scale. */
export function siteGroundDeposits(zone: Zone): SiteGroundDeposit[] {
  const hit = depositsCache.get(zone.id);
  if (hit) return hit;
  const out = sectionDeposits(zone).map((d, idx) => ({
    idx,
    kind: d.kind,
    x: sectionToGround(d.x),
    z: sectionToGround(d.z),
    sectionX: d.x,
    sectionZ: d.z,
  }));
  depositsCache.set(zone.id, out);
  return out;
}

// ---- the zone-def registry -------------------------------------------------
// Catalog zones resolve from ZONES. RISEN sites are generated ground —
// their defs live in the world ecology, not the catalog — so a host
// page registers the def it read from the colony's ecology snapshot
// before mounting the ground (the same snapshot the launch pad reads).

const zoneRegistry = new Map<string, Zone>();

export function registerSiteGroundZone(zone: Zone): void {
  zoneRegistry.set(zone.id, zone);
}

export function siteGroundZone(zoneId: string): Zone | undefined {
  return zoneRegistry.get(zoneId) ?? ZONES.find((z) => z.id === zoneId);
}

// ---- heights + glow ----------------------------------------------------------

/** Height on site ground at ground-frame (x, z): the section's broad
 *  undulation through the window + one ground-scale form stamp per
 *  deposit, clamped to the section relief budget. */
export function siteGroundHeightAt(zone: Zone, x: number, z: number): number {
  const deposits = siteGroundDeposits(zone);
  let h = siteBroadHeightAt(zone.id, groundToSection(x), groundToSection(z));
  for (const d of deposits) {
    h += siteStampHeightAt(`${zone.id}:dep:${d.idx}`, siteDepositForm(d.kind), x - d.x, z - d.z);
  }
  return Math.min(SITE_SECTION_BOUNDS.max, Math.max(SITE_SECTION_BOUNDS.min, h));
}

/** The ground's glow read at (x, z) — the brightest deposit wins. */
export function siteGroundGlowAt(zone: Zone, x: number, z: number): number {
  const deposits = siteGroundDeposits(zone);
  let g = 0;
  for (const d of deposits) {
    g = Math.max(g, siteGlowAt(`${zone.id}:dep:${d.idx}`, siteDepositForm(d.kind), x - d.x, z - d.z));
  }
  return g;
}

/** The height sampler ground-height.ts serves for a `site:` ground
 *  id — null when the id is not a site ground or the zone is unknown
 *  (the caller falls back to the generic field, never a crash). */
export function siteGroundHeightSampler(
  groundId: string,
): ((x: number, z: number) => number) | null {
  const zoneId = zoneIdFromSiteGroundId(groundId);
  if (!zoneId) return null;
  const zone = siteGroundZone(zoneId);
  if (!zone) return null;
  return (x, z) => siteGroundHeightAt(zone, x, z);
}

// ---- the scene record ---------------------------------------------------------

/** The Beachhead-shaped record GroundView stands on for a site: no
 *  bunkers (bareGround), no columns, no war — a worked section with
 *  its command post. The record is synthesized from the zone def, so
 *  it is identical on every device and needs no save slot. */
export function siteBeachheadRecord(zone: Zone): Beachhead {
  return {
    id: siteGroundId(zone.id),
    name: zone.name,
    worldId: "site",
    sectors: [],
    bunkers: [],
    columns: [],
    columnSeq: 0,
    createdAt: 0,
    lastAdvanceAt: 0,
    bareGround: true,
  };
}
