// BEACHHEAD TACTICAL GEOMETRY — the section frame's honest math
// (owner, Nov 1 2026: the bunker tactical map IS the full section —
// "Let's not be skimpy with it. Sometimes you need a place where
// you can run away from the battle and regroup. So — a section").
//
// THE STRIKE (all of it derived, none of it vibes):
//   • A beachhead SECTOR is a SECTION: 25 bunkers in a 5×5 grid
//     (BEACHHEAD_CONFIG.sectorSize / layoutCols) on the site grid,
//     and a section is 1 mile a side (SECTION_SIDE_M = 1609.34 —
//     game/site-sections.ts, the ledger's yardstick). So a sector
//     spans 1609.34 m of front, and the beachhead's full depth
//     [0..1] is one section deep: a bunker cell is ≈321.87 m.
//   • World → meters: x prices by (sectors × 1609.34), y by 1609.34.
//     Every distance this module returns is struck on that grid —
//     the same grid the distances ledger graded (trebuchet 4828 m =
//     3 sections, thresher 2414 m, chaingun 400 m…).
//   • Cross-check, the march clock: BEACHHEAD_CONFIG.columnMsPerUnit
//     walks a column the whole front (2 sections on the first strip
//     = 3218.68 m) in 300 s ≈ 10.7 m/s — the convoy pace the march
//     lines already draw. One bunker cell (0.1 of the strip) prices
//     at the 30 s floor: a flank hop is half a minute on the road.
//
// RANGE TRUTH: a ring drawn from TURRETS[kind].rangeM on this grid
// is the gun's real reach — a trebuchet's arc crosses the whole
// section and most of the beachhead, and the map draws it crossing.
// Nothing is shortened to fit a frame (the owner's standing law:
// neighbors see gun reaches before anyone fires).

import { SECTION_SIDE_M } from "../site-sections";
import { TURRETS, type TurretKind } from "./beachheads";

/** The section, in meters — the ledger's yardstick, re-exported so
 *  the tactical frame speaks one number everywhere. */
export const TACTICAL_SECTION_M = SECTION_SIDE_M;

export interface SectionFrame {
  /** Sector index (0-based, west → east). */
  index: number;
  /** World-x bounds of the section (the sector's x-band). */
  x0: number;
  x1: number;
  /** The frame's size in meters — a section, by ruling. */
  sizeM: number;
}

/** The section a bunker stands in: its sector's x-band, full depth. */
export function sectionFrameOf(
  bh: { sectors: readonly { id: string }[] },
  bunker: { sectorId: string },
): SectionFrame | null {
  const n = Math.max(1, bh.sectors.length);
  const index = bh.sectors.findIndex((s) => s.id === bunker.sectorId);
  if (index < 0) return null;
  return { index, x0: index / n, x1: (index + 1) / n, sizeM: TACTICAL_SECTION_M };
}

/** Meters per 1.0 of world-x on this beachhead (sectors × section). */
export function metersPerWorldX(bh: { sectors: readonly unknown[] }): number {
  return Math.max(1, bh.sectors.length) * TACTICAL_SECTION_M;
}

/** Meters per 1.0 of world-y: the front is one section deep. */
export function metersPerWorldY(): number {
  return TACTICAL_SECTION_M;
}

/** True distance in meters between two world points on the grid. */
export function distanceM(
  bh: { sectors: readonly unknown[] },
  ax: number, ay: number, bx: number, by: number,
): number {
  const dx = (bx - ax) * metersPerWorldX(bh);
  const dy = (by - ay) * metersPerWorldY();
  return Math.hypot(dx, dy);
}

/** A gun's reach as world-unit radii (x, y) — draw the ellipse with
 *  these and the ring is the gun's true circle on the section grid. */
export function rangeRadiiWu(
  bh: { sectors: readonly unknown[] },
  rangeM: number,
): { rx: number; ry: number } {
  return { rx: rangeM / metersPerWorldX(bh), ry: rangeM / metersPerWorldY() };
}

// ---------------------------------------------------------------------------
// Ring focus (owner, Nov 2 2026): "if I clicked on my defenses and
// then I clicked on that turret, it would show its range… just
// seeing a bunch of circles doesn't tell me anything." One gun is
// FOCUSED while its info sheet is open: its ring alone at full
// strength, labeled with its name and range; every other ring dims
// to a ghost (or hides, when the arcs layer itself is off — the
// focus is a question the commander asked on purpose, so the one
// ring he asked for draws even then). Closing the sheet restores
// the prior overlay state untouched — the mode is derived from the
// open sheet, never stored over the layer switch.
// ---------------------------------------------------------------------------

export type RingMode = "full" | "normal" | "ghost" | "hidden";

export function ringModeFor(overlaysOn: boolean, focusActive: boolean, isFocused: boolean): RingMode {
  if (isFocused) return "full";
  if (!focusActive) return overlaysOn ? "normal" : "hidden";
  return overlaysOn ? "ghost" : "hidden";
}

/** What the painter actually drew for one ring this frame — the
 *  flow-check probe reads it back, so a drive measures the drawn
 *  ring, never a second computation of it. */
export interface RingPaint {
  kind: string;
  spotId: string;
  cx: number;
  cy: number;
  rxPx: number;
  ryPx: number;
  /** Stroke hex (the class slate). */
  color: string;
  alpha: number;
  mode: RingMode;
  /** The focused ring's spoken label ("Trebuchet — 4,828 m"). */
  label?: string;
}

// ---------------------------------------------------------------------------
// Coverage — who can hit a point, and what answers them.
// ---------------------------------------------------------------------------

export type GunAllegiance = "mine" | "chorus" | "other";

/** One gun the map may honestly draw: a position, a kind, an
 *  allegiance. Assembled by the view from satellite-honest sources
 *  only — emplaced defenses ride the public read for every holder;
 *  fielded packs ride it only for the viewer's own. */
export interface GunSite {
  x: number;
  y: number;
  kind: TurretKind;
  allegiance: GunAllegiance;
  /** The bunker/spot the gun stands on (receipts, labels). */
  spotId: string;
}

export function gunRangeM(kind: TurretKind): number {
  return TURRETS[kind]?.rangeM ?? 0;
}

/** Does this gun's true reach cover the point? */
export function gunCoversPoint(
  bh: { sectors: readonly unknown[] },
  gun: GunSite,
  px: number, py: number,
): boolean {
  const r = gunRangeM(gun.kind);
  if (r <= 0) return false;
  return distanceM(bh, gun.x, gun.y, px, py) <= r;
}

/** Every gun whose reach covers the point, nearest first. */
export function coverageAtPoint(
  bh: { sectors: readonly unknown[] },
  guns: readonly GunSite[],
  px: number, py: number,
): GunSite[] {
  return guns
    .filter((g) => gunCoversPoint(bh, g, px, py))
    .sort((a, b) => distanceM(bh, a.x, a.y, px, py) - distanceM(bh, b.x, b.y, px, py));
}

/** The Aegis's prey: arcing siege — shells lobbed in on an arc
 *  (thunder, thresher rockets, trebuchet stones). Direct fire and
 *  fields are not shells and the umbrella does not pretend to
 *  answer them. */
export function isArcingSiege(kind: TurretKind): boolean {
  return TURRETS[kind]?.sight === "arcing";
}

export interface PlacementCoverage {
  /** Enemy guns (chorus + other players) whose reach covers the spot. */
  incoming: GunSite[];
  /** Of those, the arcing-siege guns an Aegis umbrella would answer. */
  incomingArcing: GunSite[];
  /** True when the gun being placed is an Aegis and at least one
   *  incoming arcing gun's reach it would stand under. */
  aegisAnswersHere: boolean;
}

/**
 * The placement read (owner, Nov 1 2026: "an enemy Thresher's reach
 * lying over your bunker is WHERE YOU PLANT THE AEGIS") — computed
 * BEFORE commit, from the same public guns the overlay draws: which
 * enemy reaches lie over this spot, and whether the gun in hand
 * answers them.
 */
export function placementCoverage(
  bh: { sectors: readonly unknown[] },
  guns: readonly GunSite[],
  px: number, py: number,
  placingKind: TurretKind,
): PlacementCoverage {
  const incoming = coverageAtPoint(bh, guns, px, py).filter((g) => g.allegiance !== "mine");
  const incomingArcing = incoming.filter((g) => isArcingSiege(g.kind));
  return {
    incoming,
    incomingArcing,
    aegisAnswersHere: placingKind === "aegis-interceptor" && incomingArcing.length > 0,
  };
}

/** The zoom ratio at which the camera is looking at about a
 *  section — the tactical frame's floor. Visible world width =
 *  front ÷ ratio; the frame engages when that reaches 1.35
 *  sections (the section plus its breathing room). */
export function tacticalMinZoomRatio(sectorCount: number): number {
  return Math.max(1.2, sectorCount / 1.35);
}
