// WorldGlobe — THE WORLD. Hans (Oct 4 2026): "the globe is the world" — the
// main core workstation. An interactive spinnable globe: touch-drag to spin,
// pinch/wheel to zoom, tap a marker for a beautiful detail sheet.
//
// PHASE 1 = LAYOUT (Hans, Oct 4 2026): the globe, layers, markers, legend and
// detail sheets stand on their own, spaced out and beautiful. Wiring markers
// to destinations (enter colony, launch raid, rally defense) is the linking
// pass — action buttons render per Hans's "nothing without a button" rule and
// explain inline that wiring lands next.
// LINKING PASS LANDED (owner, Oct 13 2026): sheet actions now run the World
// page's real flows (arena, raid, claim, glean, rally, explore) via props;
// kinds with no flow anywhere in the game (chorus launch, satellite details,
// beachhead plans) render intel-only sheets — no fake buttons.
//
// Canvas 2D, 2D Plus style, and per Hans's universal rule it POPS: atmosphere
// glow, terminator shading, city lights, glowing pulse markers, starfield.
// Interaction model mirrors StarMap (drag threshold tap-vs-spin, inertia,
// smoothed pinch/wheel zoom).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameState, Zone } from "../game/types";
import type { CraftKind } from "../game/engine";
import type { KnownColony } from "../game/worldmap";
import type { IncomingRaidAlert } from "../game/raid-protocol";
import {
  buildGlobeMarkers,
  chorusHeartGlobePosition,
  countByLayer,
  currentHomeGlobePosition,
  declutterMarkers,
  DEFAULT_GLOBE_FILTERS,
  GLOBE_LAYERS,
  GLOBE_LAYER_META,
  GLOBE_SITE_TIER_COLOR,
  greatCircleDeg,
  projectGlobe,
  siteMarkerIcon,
  SITE_TIER_LIST,
  unprojectGlobe,
  type GlobeFilters,
  type GlobeIconId,
  type GlobeLayerId,
  type GlobeMarker,
  type ScreenMarker,
} from "../game/globe-layers";
import { createRegionBaker, createWorldTextureBaker, type RegionBaker } from "../game/world/terrain-field";
import { globeSkinFor } from "../game/globe-skins";
import {
  alliedKnownColonies,
  clampHiveCandidate,
  hiveMoveBlockers,
  hiveMoveCost,
  homeSectionOf,
  meanAllyDistanceKm,
  placedColoniesForState,
} from "../game/hive-relocation";
import {
  DEFAULT_WORLD_SIZE,
  judgePlacement,
  sectionCentre,
  sectionId,
  sectionOfPosition,
} from "../game/world-grid";
import { hiveReadFor, type HiveStanding } from "../game/hive-templates";
import { allianceOf } from "../game/war/alliances";
import { crossingsOf } from "../game/crossings";
import { defenseSystemsLevelOf } from "../game/turret-packs";
import { racePortrait } from "./HeroCard";
import SiteArt from "./SiteArt";
import { useT } from "./i18n/I18n";
import { playClick, playDeselect, playSelect, playWhoosh } from "../game/audio/ui-sounds";
// WS5 — real day/night cycle (GLOBE WAVE 3): player-anchored subsolar point
// + view-space night factor. Pure math lives in ../game/solar.
import {
  anchoredSubsolarPoint,
  nightFactor,
  sunViewVector,
} from "../game/solar";
// SOLAR SYSTEM LAYER (Hans, Oct 6 2026): zooming out past the globe backs
// the World page into the solar system — sun, home planet, the other
// worlds as planets — and probes launch from there. Pure kernel (zoom
// band, deterministic orbits, palettes, probe gate) lives in
// ../game/system-view; this file only draws and hit-tests it.
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import {
  buildPlanets,
  isSystemDominant,
  planetScreenPositions,
  SYSTEM_GLOBE_SCALE,
  systemTFromScale,
  type PlanetPalette,
} from "../game/system-view";
// ZOOM-AXIS (Phase 2, slice 1): the seamless-world zoom continuum — band
// thresholds Z0–Z4, octave math, the sphere→plane morph factor, and the
// extended scale clamp (the axis now runs past the old SCALE_MAX=3 down
// to the ground). Stable pure kernel; other agents import it too.
import {
  BAND_Z2,
  BAND_Z4,
  bandCenter,
  bandForScale,
  clampZoomScale,
  morphTFromScale,
  ZOOM_BAND_LABEL,
  type ZoomBand,
} from "../game/world/zoom-bands";
// CINEMATIC FLIGHTS (GEV techniques, Oct 12 2026): eased camera flights
// between poses — slow start, fast middle, gentle landing — instead of the
// old exponential mush. One flight at a time; any manual input cancels it
// (GEV's cancelFlight reflex). Pure kernel in game/world/camera-flights.
import {
  startFlight,
  stepFlight,
  type CameraFlight,
} from "../game/world/camera-flights";
import {
  seedInertia,
  stepInertia,
  type InertiaState,
} from "../game/world/camera-inertia";
import {
  startDescent,
  stepDescent,
  continueDescent,
  type DescentState,
  type DescentDestination,
} from "../game/world/descent";
import {
  cloudCoverAt,
  cloudDeckAlpha,
  cloudPassWash,
  CLOUD_BLOBS,
  WATCHED_CLEARING_DEG,
  type WatchedPoint,
} from "../game/world/cloud-deck";
import {
  publishGlobeDescent,
  readGlobeDescentMode,
} from "../game/globe-descent-store";
import {
  setGlobeWaypoint,
  type GlobeWaypointMode,
} from "../game/globe-waypoint-store";
import { colonyTabFor } from "../game/world/colony-tab";
import { homeGroundOf } from "../game/home-ground";
import { requestReturnToAvatar } from "../game/presence-return";
// FRAME-TIME TELEMETRY (Phase 2, slice 14, spec §9): the world frame loop
// feeds the rolling-window sampler AUTO's rung decisions are driven from.
import { autoLadderTick, recordFrameTime } from "../game/graphics-quality-telemetry";
import { budgetScale, effectiveDpr, resolveGraphicsLevel, subscribeGraphicsMode } from "../game/graphics-quality";
// CRADLE ENTRY (Phase 2, slice 10): the tap→focus→hover→descend→inside→
// ascend state machine (spec §10) — pure kernel; this file wires gestures
// and the camera to it. Slice 11's module ids double as the ?module= URL
// param, so they stay URL-safe by contract.
import {
  CRADLE_ENTRY_INITIAL,
  panBreaksHover,
  recoverFromBackground,
  recordSpreadHint,
  shouldShowSpreadHint,
  spreadHintCount,
  syncWithZoom,
  transition,
  type CradleEntryContext,
  type CradleEntryEvent,
  type CradleModuleId,
} from "../game/world/cradle-entry";
import { SceneHeader } from "./SceneHeader";
import { colonyMarkerName } from "../game/worldmap";
// GLOBE BUILD (owner 2026-10-16): the X/Y coordinate grid + readouts, the
// everything-index pull-down, and the site launch pad in the site sheet.
import { formatCoords } from "../game/globe-coords";
import { globeViewStore } from "../game/globe-view-store";
import GlobeIndex from "./GlobeIndex";
import SiteLaunchPad from "./SiteLaunchPad";
import SiteStabilityRead from "./SiteStabilityRead";
// MODULE OVERLAY (Phase 2, slice 11): buildings open as overlays over the
// live world (spec §10) — the canvas never unmounts; the URL syncs via the
// history API (?module=<id>). See ModuleOverlay.tsx for the pattern.
import {
  ModuleOverlay,
  cradleModuleIds,
  cradleModuleLabel,
  readModuleParam,
  withModuleParam,
} from "./ModuleOverlay";
// ORBIT DUST CLOUDS (Phase 2, slice 3): live battles as dust-cloud markers
// on the surface at Z1 — intensity from existing engine feeds, churn via
// noise-offset drift, warm/ash vs-Chorus vs red-fringe PvP.
import {
  buildOrbitBattleFeeds,
  defaultBattlePosition,
  drawOrbitBattleMarkers,
  type OrbitBattleFeed,
  type OrbitMarkerHit,
} from "../game/world/orbit-battle-markers";
// COLONY SKINS (Hans, Oct 11 2026): LOD settlement art on the flat map —
// the first skin layer on the seamless world. Far → near → ground as the
// camera descends; pre-baked sprites, blitted by the frame loop.
import {
  COLONY_SKIN_DEGREES,
  colonySkinLODForScale,
  colonySkinSprite,
  type ColonySkinStatus,
} from "../game/world/colony-skins";

/** #rrggbb + alpha → rgba() string for canvas gradients/strokes. */
function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r},${g},${b},${a})`;
}

const LAYER_STORE_KEY = "worldglobe.layers.v1";
const FILTER_STORE_KEY = "worldglobe.filters.v1";
const MIN_DIST_PX = 26;
const TILT_MAX = 55;

type ViewState = { spin: number; tilt: number; scale: number; targetScale: number };

/** Snap-to-site request (owner 2026-10-04): center the globe on (lat, lon).
 *  `nonce` re-triggers the ease even for the same target (fresh tap).
 *  `layer` (Nov 24 2026): the caller may name the layer its destination
 *  lives on — the landing forces that layer standing (persisted like any
 *  toggle) so the flown-to place is actually in view, never hidden behind
 *  a layer the player had toggled off. */
export type GlobeFocusTarget = { lat: number; lon: number; nonce: number; layer?: GlobeLayerId };

/** Spin/tilt that centers (lat, lon) on screen. From projectGlobe's math,
 *  spin = −lon centers the meridian; tilt = lat centers the latitude,
 *  clamped to the drag range. Pure — tested in WorldGlobe.test.ts. */
export function focusViewTarget(lat: number, lon: number): { spin: number; tilt: number } {
  return {
    spin: (((-lon % 360) + 360) % 360),
    tilt: Math.max(-TILT_MAX, Math.min(TILT_MAX, lat)),
  };
}

/** Shortest signed spin delta (degrees) — the ease never takes the long way. */
export function shortestSpinDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

// ---------------------------------------------------------------------------
// WS5 — real day/night terminator (GLOBE WAVE 3). The visible night cap is
// the disk region {z ≥ 0, dot(p, sun) ≤ 0} in view space (x right, y down on
// screen, z toward the viewer — projectGlobe's convention). Its boundary is
// two arcs: the terminator half-circle (z ≥ 0) and the night-side limb arc.
// Sampled into a canvas path; exact for every spin/tilt, no per-pixel cost.
// ---------------------------------------------------------------------------
function traceNightPath(
  ctx: CanvasRenderingContext2D,
  sun: { x: number; y: number; z: number },
  cx: number, cy: number, R: number,
): "none" | "full" | "partial" {
  const sz = sun.z;
  if (sz >= 0.999) return "none"; // sun dead ahead — no night anywhere visible
  if (sz <= -0.999) return "full"; // sun dead behind — the whole disk is night
  const sxy = Math.hypot(sun.x, sun.y); // > 0 here (unit vector)
  // Limb ∩ terminator: the two points with x²+y²=1, z=0, dot(p,sun)=0.
  const qx = -sun.y / sxy, qy = sun.x / sxy; // P1; P2 = −P1
  // Terminator-plane basis: e1 = P1, e2 = normalize(sun × P1).
  let e2x = -sz * qy, e2y = sz * qx, e2z = sun.x * qy - sun.y * qx;
  const e2l = Math.hypot(e2x, e2y, e2z) || 1;
  e2x /= e2l; e2y /= e2l; e2z /= e2l;
  const dir = e2z > 0 ? 1 : -1; // the half-circle with z ≥ 0
  const N = 72;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const t = dir * (i / N) * Math.PI;
    const px = Math.cos(t) * qx + Math.sin(t) * e2x;
    const py = Math.cos(t) * qy + Math.sin(t) * e2y;
    const sx = cx + px * R, sy = cy + py * R;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  // Limb arc from P2 back to P1 through the night-side midpoint
  // m = −sun.xy/|sun.xy| (the limb point farthest from the sun).
  const TAU = Math.PI * 2;
  const norm = (a: number) => ((a % TAU) + TAU) % TAU;
  const n2 = norm(Math.atan2(-qy, -qx)); // P2's angle
  const n1 = norm(Math.atan2(qy, qx));   // P1's angle
  const nm = norm(Math.atan2(-sun.y / sxy, -sun.x / sxy)); // night midpoint
  const ccw = (from: number, to: number) => norm(to - from);
  const d = ccw(n2, nm) < ccw(n2, n1) ? 1 : -1; // direction via the night side
  const total = d === 1 ? ccw(n2, n1) : TAU - ccw(n2, n1);
  const M = 72;
  for (let i = 1; i <= M; i++) {
    const a = n2 + d * (total * i) / M;
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
  }
  ctx.closePath();
  return "partial";
}

// Seeded RNG — stable procedural detail across sessions.
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Light { lat: number; lon: number }
interface Star { x: number; y: number; r: number; tw: number; ph: number }

// ONE WORLD TEXTURE (Hans Oct 11 2026): no ocean, no stacked blob cutouts —
// the planet is a single continuous landmass baked once from the seeded
// terrain field (game/world/terrain-field.ts). The globe draws patches of
// this one map; the zoom tiles bake their own layers from the same field.
// Same field everywhere → the morph never pops.
// Resolution: 2048×1024, matching the race globe masters (2240×1120 /
// 2048×1024). It was 1024×512 until Oct 13 2026 — the masters were
// downscaled 2.2× per axis into the bake and then stretched back out on
// zoom, one of the named links in Hans's zoom-blur chain.
const WORLD_TEX_W = 2048;
const WORLD_TEX_H = 1024;
/** Per-slice budget for the incremental world-texture bake — the bake
 *  runs from a timer chain in slices this small, so globe entry never
 *  eats a multi-second main-thread block (the old monolithic 1024×512
 *  bake already cost ~2s at 4× CPU throttle; 2048×1024 monolithic would
 *  have cost ~4× that). */
export const WORLD_TEX_BAKE_SLICE_MS = 12;
/** Patch grid over the texture — one map, drawn as projected patches.
 *  Small enough that the flat-rectangle projection stays honest, drawn at
 *  exactly 1.0x their projected size: oversizing stretches each patch's
 *  content and shifts it, telegraphing every boundary as a hard edge. */
const WORLD_PATCH_COLS = 32;
const WORLD_PATCH_ROWS = 16;
// Offscreen disc for the patch composite (Hans Oct 11 2026): per-patch
// alpha telegraphed the patch grid as block seams. Patches now draw at
// alpha 1 into this disc — same-texture overdraw is invisible — and a
// radial limb mask softens the edge. Recreated when the disc size changes.
//
// FREEZE FIX (Hans, Oct 13 2026 — tablet hard freeze on zoom): the disc
// diameter is 2R and R grows with zoom, so at tablet size a deep zoom
// wanted a ~3500px disc — and because the zoom ease changes R a little
// EVERY frame, this allocated a brand-new multi-megabyte canvas nearly
// every frame while every frame's composite cost grew with the disc's
// AREA. The main thread saturated for ~100s (measured, 4x-throttled
// tablet profile) and the renderer then died outright during the next
// pan — the "walking dead" tab, browser back included. Two bounds fix
// it: the backing is quantized into 128px buckets (a zoom sweep crosses
// ~a dozen buckets, not thousands of sizes) and capped outright; the
// composite draws in virtual disc units through discScale, so the patch
// math and the screen blit are untouched — past the cap the disc is
// simply a bounded texture the (screen-sized) tile layer replaces as
// the morph completes anyway.
export const DISC_BACKING_CAP = 2048;
export const DISC_BACKING_BUCKET = 128;
/** Backing-store size for a virtual disc diameter: bucketed + capped. */
export function discBackingFor(diameterPx: number): number {
  const d = Math.max(2, Math.round(diameterPx));
  const bucketed = Math.ceil(d / DISC_BACKING_BUCKET) * DISC_BACKING_BUCKET;
  return Math.max(DISC_BACKING_BUCKET, Math.min(DISC_BACKING_CAP, bucketed));
}
let discCanvas: HTMLCanvasElement | null = null;
let discCtx: CanvasRenderingContext2D | null = null;
let discKey = "";
/** Cache key of the disc content currently composited in discCanvas
 *  (paint diet, Oct 24 2026 — see discCacheKeyFor). The composite is
 *  ~250 texture-patch blits; it only needs to run when its inputs
 *  actually changed, not on every rAF frame. */
let discCacheKey = "";
/** Sub-pixel pose quantum, in degrees, for the disc cache: at the
 *  globe's limb, one quantum of spin/tilt moves the texture by at most
 *  ~0.75 CSS px, so a cache hit at a nearby pose is visually identical
 *  to a fresh composite. Clamped so tiny globes still cache and huge
 *  ones still step smoothly. */
export function discPoseQuantumDeg(radiusPx: number): number {
  const r = Math.max(16, radiusPx);
  return Math.min(0.5, Math.max(0.05, (0.75 / r) * (180 / Math.PI)));
}
/** The pose the disc is composited at for a given live pose — the
 *  live pose snapped to the cache quantum, so cached content always
 *  matches the key it is stored under. */
export function discQuantizedPose(spinDeg: number, tiltDeg: number, radiusPx: number): { spin: number; tilt: number } {
  const q = discPoseQuantumDeg(radiusPx);
  return { spin: Math.round(spinDeg / q) * q, tilt: Math.round(tiltDeg / q) * q };
}
/** Identity of a composited disc: texture serial (content), backing
 *  size (resolution), and the quantized pose cell. Same key = the disc
 *  already in discCanvas is pixel-for-pixel what a recomposite would
 *  produce (within the sub-pixel quantum), so the frame just blits it. */
export function discCacheKeyFor(serial: number, backing: number, spinDeg: number, tiltDeg: number, radiusPx: number): string {
  const q = discPoseQuantumDeg(radiusPx);
  return `${serial}|${backing}|${Math.round(spinDeg / q)}|${Math.round(tiltDeg / q)}`;
}
/** backingPx / virtualPx for the current disc — the composite applies
 *  it as the disc context's transform so all disc math stays virtual. */
let discScale = 1;
function ensureDiscCtx(diameterPx: number): CanvasRenderingContext2D | null {
  const virtual = Math.max(2, Math.round(diameterPx));
  const backing = discBackingFor(virtual);
  const key = `${backing}`;
  if (!discCanvas || !discCtx || discKey !== key) {
    discCanvas = document.createElement("canvas");
    discCanvas.width = discCanvas.height = backing;
    discCtx = discCanvas.getContext("2d");
    discKey = key;
  }
  discScale = backing / virtual;
  return discCtx;
}

let worldTexture: HTMLCanvasElement | null = null;
let worldTextureBaking = false;
let worldTextureSkinKey = "";
/** Monotonic serial of the world texture's CONTENT — bumped on every
 *  assignment/reset so the disc cache (discCacheKeyFor) never serves a
 *  disc composited from a stale texture. The race skin loads INTO the
 *  same canvas after the procedural finish, so that onload assignment
 *  bumps too. */
let worldTextureSerial = 0;
/** The world texture, baked off the frame loop on first need. Null until
 *  the bake lands — the render loop holds a land-colored disc meanwhile.
 *
 *  RACE SKIN (Hans, Oct 11 2026): when a race globe skin is available
 *  (`/art/globe/{raceId}-globe.webp`), it composites UNDER the procedural
 *  bake — the skin owns the planet's color (Ashen Wastes volcanic for
 *  Draconians), the procedural bake adds elevation hillshade + corruption
 *  tinting on top at reduced alpha. Races without a skin file get the pure
 *  procedural bake, as before. Keyed by skin URL so a race switch rebakes.
 */
function ensureWorldTexture(skinUrl: string | null): HTMLCanvasElement | null {
  const key = skinUrl ?? "";
  if (worldTexture && worldTextureSkinKey === key) return worldTexture;
  if (worldTextureBaking && worldTextureSkinKey === key) return worldTexture;
  worldTexture = null;
  worldTextureSerial++;
  worldTextureSkinKey = key;
  worldTextureBaking = true;
  // SLICED BAKE (Oct 13 2026): the texture bakes incrementally from a
  // timer chain, ≤ WORLD_TEX_BAKE_SLICE_MS per slice — never one
  // monolithic block on the main thread. The globe holds its
  // land-colored disc until the texture lands, exactly as before.
  const baker = createWorldTextureBaker(WORLD_TEX_W, WORLD_TEX_H, chorusHeartGlobePosition());
  const pump = () => {
    // A race switch mid-bake supersedes this chain (the newer call owns
    // the baking flag now) — stop quietly.
    if (worldTextureSkinKey !== key) return;
    try {
      if (!baker.step(WORLD_TEX_BAKE_SLICE_MS)) {
        setTimeout(pump, 0);
        return;
      }
      const baked = baker.result();
      const c = document.createElement("canvas");
      c.width = WORLD_TEX_W;
      c.height = WORLD_TEX_H;
      const g = c.getContext("2d")!;
      const finish = () => {
        g.putImageData(new ImageData(baked.data, baked.width, baked.height), 0, 0);
        worldTexture = c;
        worldTextureSerial++;
        tileDebugStatus.texture = "ready";
      };
      if (key) {
        const img = new Image();
        img.onload = () => {
          try {
            // Skin first (equirectangular stretch), procedural bake over it
            // at reduced alpha so the skin's color dominates and the bake
            // contributes relief + corruption shading. (putImageData ignores
            // globalAlpha, so the bake goes through a temp canvas.)
            g.drawImage(img, 0, 0, WORLD_TEX_W, WORLD_TEX_H);
            const tmp = document.createElement("canvas");
            tmp.width = WORLD_TEX_W;
            tmp.height = WORLD_TEX_H;
            tmp.getContext("2d")!.putImageData(new ImageData(baked.data, baked.width, baked.height), 0, 0);
            g.globalAlpha = 0.45;
            g.drawImage(tmp, 0, 0);
            g.globalAlpha = 1;
            worldTexture = c;
            worldTextureSerial++;
            tileDebugStatus.texture = "ready";
          } catch {
            finish();
          }
        };
        img.onerror = () => finish(); // no skin file yet — procedural only
        img.src = key;
      } else {
        finish();
      }
    } catch {
      worldTextureBaking = false; // retry next call
    }
  };
  setTimeout(pump, 0);
  return worldTexture;
}

const CITY_LIGHTS: Light[] = (() => {
  const rng = mulberry32(777);
  const out: Light[] = [];
  for (let i = 0; i < 110; i++) {
    out.push({ lat: (rng() * 2 - 1) * 60, lon: rng() * 360 - 180 });
  }
  return out;
})();

const STARS: Star[] = (() => {
  const rng = mulberry32(4242);
  const out: Star[] = [];
  for (let i = 0; i < 150; i++) {
    out.push({ x: rng(), y: rng(), r: 0.4 + rng() * 1.3, tw: 0.4 + rng() * 0.6, ph: rng() * Math.PI * 2 });
  }
  return out;
})();

// ---------------------------------------------------------------------------
// WS2 icon sprites (Hans, Oct 4 2026): shape carries meaning, not color.
// One pre-baked offscreen canvas per (kind, color); the render loop blits
// it — no per-frame path drawing (phone performance). Silhouettes are
// deliberately simple: they must read at ~16px on the globe.
// ---------------------------------------------------------------------------

/** Draw one icon glyph centered on `g`, filling a box of side `s`. */
export function drawGlobeIconGlyph(g: CanvasRenderingContext2D, kind: GlobeIconId, s: number) {
  const h = s / 2;
  g.lineJoin = "round";
  g.lineCap = "round";
  switch (kind) {
    case "hut":
      // square + triangle roof
      g.fillRect(-h * 0.55, -h * 0.1, h * 1.1, h * 0.85);
      g.beginPath();
      g.moveTo(-h * 0.8, -h * 0.1);
      g.lineTo(0, -h * 0.85);
      g.lineTo(h * 0.8, -h * 0.1);
      g.closePath();
      g.fill();
      break;
    case "home": {
      // bigger settlement: hut + watchtower + flag (unmistakable, Hans's)
      g.fillRect(-h * 0.85, -h * 0.05, h * 1.1, h * 0.8);
      g.beginPath();
      g.moveTo(-h * 1.05, -h * 0.05);
      g.lineTo(-h * 0.3, -h * 0.7);
      g.lineTo(h * 0.45, -h * 0.05);
      g.closePath();
      g.fill();
      g.fillRect(h * 0.5, -h * 0.95, h * 0.22, h * 1.7);
      g.beginPath();
      g.moveTo(h * 0.72, -h * 0.95);
      g.lineTo(h * 1.25, -h * 0.78);
      g.lineTo(h * 0.72, -h * 0.58);
      g.closePath();
      g.fill();
      break;
    }
    case "husk":
      // broken hut: hut + dark crack
      g.fillRect(-h * 0.55, -h * 0.1, h * 1.1, h * 0.85);
      g.beginPath();
      g.moveTo(-h * 0.8, -h * 0.1);
      g.lineTo(0, -h * 0.85);
      g.lineTo(h * 0.8, -h * 0.1);
      g.closePath();
      g.fill();
      g.save();
      g.globalCompositeOperation = "destination-out";
      g.lineWidth = Math.max(2, s * 0.07);
      g.beginPath();
      g.moveTo(-h * 0.25, -h * 0.8);
      g.lineTo(h * 0.1, -h * 0.2);
      g.lineTo(-h * 0.15, h * 0.35);
      g.lineTo(h * 0.3, h * 0.75);
      g.stroke();
      g.restore();
      break;
    case "raid":
      // crossed swords
      g.lineWidth = Math.max(3, s * 0.13);
      g.beginPath();
      g.moveTo(-h * 0.7, h * 0.7);
      g.lineTo(h * 0.7, -h * 0.7);
      g.moveTo(h * 0.7, h * 0.7);
      g.lineTo(-h * 0.7, -h * 0.7);
      g.stroke();
      break;
    case "chorus":
      // The Chorus sigil: bold ring + three strong spokes + large filled core.
      // Read at ~20px on the globe, so everything here is deliberately
      // chunky — the sigil must be unmistakable, never a dot.
      g.lineWidth = Math.max(3.5, s * 0.14);
      g.beginPath();
      g.arc(0, 0, h * 0.72, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = Math.max(3, s * 0.12);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * h * 0.28, Math.sin(a) * h * 0.28);
        g.lineTo(Math.cos(a) * h * 0.72, Math.sin(a) * h * 0.72);
        g.stroke();
      }
      g.beginPath();
      g.arc(0, 0, h * 0.32, 0, Math.PI * 2);
      g.fill();
      break;
    case "ember":
      // flame teardrop
      g.beginPath();
      g.moveTo(0, -h * 0.9);
      g.quadraticCurveTo(h * 0.65, -h * 0.15, h * 0.42, h * 0.35);
      g.quadraticCurveTo(h * 0.3, h * 0.75, 0, h * 0.75);
      g.quadraticCurveTo(-h * 0.55, h * 0.75, -h * 0.42, h * 0.15);
      g.quadraticCurveTo(-h * 0.35, -h * 0.3, 0, -h * 0.9);
      g.closePath();
      g.fill();
      break;
    case "chipset":
      // square with pins on all four sides
      g.fillRect(-h * 0.45, -h * 0.45, h * 0.9, h * 0.9);
      g.lineWidth = Math.max(2, s * 0.08);
      for (const q of [-0.25, 0, 0.25]) {
        g.beginPath();
        g.moveTo(q * h * 2, -h * 0.45);
        g.lineTo(q * h * 2, -h * 0.85);
        g.moveTo(q * h * 2, h * 0.45);
        g.lineTo(q * h * 2, h * 0.85);
        g.moveTo(-h * 0.45, q * h * 2);
        g.lineTo(-h * 0.85, q * h * 2);
        g.moveTo(h * 0.45, q * h * 2);
        g.lineTo(h * 0.85, q * h * 2);
        g.stroke();
      }
      break;
    case "monument":
      // obelisk plaque on a base
      g.beginPath();
      g.moveTo(-h * 0.3, -h * 0.85);
      g.lineTo(h * 0.3, -h * 0.85);
      g.lineTo(h * 0.2, h * 0.45);
      g.lineTo(-h * 0.2, h * 0.45);
      g.closePath();
      g.fill();
      g.fillRect(-h * 0.5, h * 0.45, h * 1.0, h * 0.3);
      break;
    case "satellite": {
      // Bold dish silhouette built for 16–24px: a thick crescent bowl
      // (annular sector — the dish cup, opening skyward) + a stub mast +
      // a base foot. NO sub-pixel details: the previous pass's thin feed
      // arm (~2px) and feed dot (~1.5px) vanished at blit size and the
      // bowl read as a plain dot. The crescent profile reads as a dish
      // at 16px. Same glyph serves the globe, the orbit riders and the
      // legend row (shape, not color).
      const satCy = -h * 0.12;
      const rOut = h * 0.82;
      const rIn = h * 0.4;
      // bowl — filled annular sector (∪ crescent, opening up)
      g.beginPath();
      g.arc(0, satCy, rOut, Math.PI * 0.06, Math.PI * 0.94, false);
      g.arc(0, satCy, rIn, Math.PI * 0.94, Math.PI * 0.06, true);
      g.closePath();
      g.fill();
      // stub mast + base foot
      g.lineWidth = Math.max(3, s * 0.15);
      g.beginPath();
      g.moveTo(0, satCy + rIn * 0.9);
      g.lineTo(0, h * 0.74);
      g.stroke();
      g.fillRect(-h * 0.27, h * 0.68, h * 0.54, h * 0.15);
      break;
    }
    case "beachhead":
      // banner on a pole — the open invasion mark
      g.lineWidth = Math.max(2.5, s * 0.09);
      g.beginPath();
      g.moveTo(-h * 0.35, h * 0.9);
      g.lineTo(-h * 0.35, -h * 0.9);
      g.stroke();
      g.beginPath();
      g.moveTo(-h * 0.35, -h * 0.9);
      g.lineTo(h * 0.85, -h * 0.55);
      g.lineTo(-h * 0.35, -h * 0.2);
      g.closePath();
      g.fill();
      break;
    case "shield":
      // alliance standard — a bold heater shield: flat top, sides
      // curving down to the bottom point. One filled silhouette with a
      // chunky inner cross-bar cut in the underlay color pass — reads as
      // "held ground, defended" at 16px, distinct from hut and banner.
      g.beginPath();
      g.moveTo(-h * 0.8, -h * 0.85);
      g.lineTo(h * 0.8, -h * 0.85);
      g.lineTo(h * 0.8, -h * 0.05);
      g.quadraticCurveTo(h * 0.78, h * 0.55, 0, h * 0.95);
      g.quadraticCurveTo(-h * 0.78, h * 0.55, -h * 0.8, -h * 0.05);
      g.closePath();
      g.fill();
      break;
    case "arena":
      // stadium silhouette for the legend — oval bowl ring + inner field.
      // (The globe itself renders the full stadium sprite, not this glyph.)
      g.lineWidth = Math.max(3, s * 0.16);
      g.beginPath();
      g.ellipse(0, 0, h * 0.85, h * 0.5, 0, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.ellipse(0, 0, h * 0.5, h * 0.28, 0, 0, Math.PI * 2);
      g.fill();
      break;
  }
}

/** Bake-size overrides: the satellite dish glyph needs a bigger bake so it
 *  reads at 16–24px blits — the standard s=24 bake renders any glyph at
 *  half the blit size, which reduced the dish to a dot. Legend rows use
 *  the same bake (globeIconURL), so they stay in sync automatically. */
const BAKE_SIZE: Partial<Record<GlobeIconId, { under: number; over: number }>> =
  {
    satellite: { under: 40, over: 34 },
  };

/** Bake the (kind, color) sprite: dark outline for contrast + color fill. */
function bakeIconSprite(kind: GlobeIconId, color: string): HTMLCanvasElement {
  const S = 48;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.translate(S / 2, S / 2);
  const { under, over } = BAKE_SIZE[kind] ?? { under: 30, over: 24 };
  // dark underlay → glyph pops on bright terrain and dark ocean alike
  g.fillStyle = "rgba(2,6,14,0.92)";
  g.strokeStyle = "rgba(2,6,14,0.92)";
  drawGlobeIconGlyph(g, kind, under);
  g.fillStyle = color;
  g.strokeStyle = color;
  drawGlobeIconGlyph(g, kind, over);
  return c;
}

const iconCache = new Map<string, HTMLCanvasElement>();
function iconSprite(kind: GlobeIconId, color: string): HTMLCanvasElement {
  const key = `${kind}|${color}`;
  let c = iconCache.get(key);
  if (!c) {
    c = bakeIconSprite(kind, color);
    iconCache.set(key, c);
  }
  return c;
}

/** Same glyph as a data URL for HTML legend rows (same silhouette as the
 *  globe blit). Cached per (kind, color). */
const iconURLCache = new Map<string, string>();
export function globeIconURL(kind: GlobeIconId, color: string): string {
  const key = `${kind}|${color}`;
  let u = iconURLCache.get(key);
  if (!u) {
    u = bakeIconSprite(kind, color).toDataURL();
    iconURLCache.set(key, u);
  }
  return u;
}

// ---------------------------------------------------------------------------
// WS-A stadium (Hans, Oct 4 2026): the arena is NOT a flat icon — it's an
// actual little STADIUM sitting on the globe, ~2–3× icon size, readable at
// small size on phones. Oval ring walls, glowing field, four floodlight
// towers, a beacon beam, and energy dazzle per Hans's art rule
// ("everything pops" — skin, not quickly). One pre-baked offscreen canvas
// per color; the render loop blits it like any other sprite, so phone
// performance is unchanged. 2D sprite = inherently billboarded.
// ---------------------------------------------------------------------------

/** On-globe billboarded size of the arena stadium (px). */
export const ARENA_MARKER_SIZE = { normal: 52, selected: 68 };

function bakeArenaStadiumSprite(color: string): HTMLCanvasElement {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.translate(S / 2, S / 2);
  const u = S / 128; // design units; sprite spans ±64u
  g.lineJoin = "round";
  g.lineCap = "round";

  // --- ground plate: seats the stadium on the globe surface ---
  g.fillStyle = "rgba(2,6,14,0.55)";
  g.beginPath();
  g.ellipse(0, 16 * u, 56 * u, 30 * u, 0, 0, Math.PI * 2);
  g.fill();

  // --- floodlight towers: four pylons behind the bowl, glowing heads ---
  const towers: Array<[number, number]> = [
    [-52 * u, -30 * u],
    [52 * u, -30 * u],
    [-56 * u, 18 * u],
    [56 * u, 18 * u],
  ];
  for (const [tx, ty] of towers) {
    g.strokeStyle = "rgba(226,232,240,0.9)";
    g.lineWidth = Math.max(3, 5 * u);
    g.beginPath();
    g.moveTo(tx, ty + 16 * u);
    g.lineTo(tx, ty - 22 * u);
    g.stroke();
    // head glow — the dazzle
    const hg = g.createRadialGradient(tx, ty - 24 * u, 0, tx, ty - 24 * u, 15 * u);
    hg.addColorStop(0, "#ffffff");
    hg.addColorStop(0.4, color);
    hg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = hg;
    g.beginPath();
    g.arc(tx, ty - 24 * u, 15 * u, 0, Math.PI * 2);
    g.fill();
  }

  // --- beacon beam: shoots skyward so the arena reads across the globe ---
  const beam = g.createLinearGradient(0, -62 * u, 0, -10 * u);
  beam.addColorStop(0, color + "00");
  beam.addColorStop(1, color + "88");
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(-10 * u, -10 * u);
  g.lineTo(10 * u, -10 * u);
  g.lineTo(3.5 * u, -60 * u);
  g.lineTo(-3.5 * u, -60 * u);
  g.closePath();
  g.fill();

  // --- bowl: back rim (distant stands) ---
  g.fillStyle = "rgba(100,116,139,0.95)";
  g.beginPath();
  g.ellipse(0, -8 * u, 48 * u, 22 * u, 0, 0, Math.PI * 2);
  g.fill();

  // --- glowing field ---
  const fg = g.createRadialGradient(0, -8 * u, 0, 0, -8 * u, 34 * u);
  fg.addColorStop(0, "#d9f99d");
  fg.addColorStop(0.55, "#4ade80");
  fg.addColorStop(1, "#166534");
  g.fillStyle = fg;
  g.beginPath();
  g.ellipse(0, -8 * u, 36 * u, 16 * u, 0, 0, Math.PI * 2);
  g.fill();

  // --- field energy line — the POP ---
  g.strokeStyle = color;
  g.lineWidth = Math.max(2, 3 * u);
  g.shadowColor = color;
  g.shadowBlur = 10 * u;
  g.beginPath();
  g.ellipse(0, -8 * u, 30 * u, 13 * u, 0, 0, Math.PI * 2);
  g.stroke();
  g.shadowBlur = 0;

  // --- front wall (near stands): occludes the field's lower half so the
  //     bowl reads 3D instead of flat ---
  g.fillStyle = "#1e293b";
  g.strokeStyle = "rgba(255,255,255,0.35)";
  g.lineWidth = Math.max(2, 3 * u);
  g.beginPath();
  g.ellipse(0, 4 * u, 48 * u, 22 * u, 0, 0, Math.PI);
  g.fill();
  g.stroke();

  // --- crowd lights: bright dots along the near rim ---
  g.fillStyle = "rgba(254,240,138,0.95)";
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    const sx = Math.cos(a) * 44 * u;
    const sy = 4 * u + Math.sin(a) * 19 * u;
    g.beginPath();
    g.arc(sx, sy, 2.2 * u, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

const arenaSpriteCache = new Map<string, HTMLCanvasElement>();
function arenaSprite(color: string): HTMLCanvasElement {
  const key = `arena|${color}`;
  let c = arenaSpriteCache.get(key);
  if (!c) {
    c = bakeArenaStadiumSprite(color);
    arenaSpriteCache.set(key, c);
  }
  return c;
}
/** On-globe billboarded size of the beachhead stronghold (px) — arena
 *  scale, per the owner's Oct 15 2026 ruling: presence on the globe is a
 *  lit structure everybody sees, never "just a little flag." */
export const BEACHHEAD_MARKER_SIZE = { normal: 52, selected: 68 };

function bakeBeachheadStrongholdSprite(color: string): HTMLCanvasElement {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.translate(S / 2, S / 2);
  const u = S / 128; // design units; sprite spans ±64u
  g.lineJoin = "round";
  g.lineCap = "round";

  // --- ground plate: the landing ground, seated on the surface ---
  g.fillStyle = "rgba(2,6,14,0.55)";
  g.beginPath();
  g.ellipse(0, 18 * u, 56 * u, 28 * u, 0, 0, Math.PI * 2);
  g.fill();
  // --- energy ring: the perimeter light — the POP ---
  g.strokeStyle = color;
  g.lineWidth = Math.max(2, 3 * u);
  g.shadowColor = color;
  g.shadowBlur = 10 * u;
  g.beginPath();
  g.ellipse(0, 18 * u, 48 * u, 23 * u, 0, 0, Math.PI * 2);
  g.stroke();
  g.shadowBlur = 0;

  // --- beacon beam: skyward, so the landing reads across the globe ---
  const beam = g.createLinearGradient(0, -62 * u, 0, -6 * u);
  beam.addColorStop(0, color + "00");
  beam.addColorStop(1, color + "88");
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(-9 * u, -6 * u);
  g.lineTo(9 * u, -6 * u);
  g.lineTo(3 * u, -60 * u);
  g.lineTo(-3 * u, -60 * u);
  g.closePath();
  g.fill();

  // --- banner poles: two standards flying the landing's colors ---
  for (const bx of [-34 * u, 34 * u]) {
    g.strokeStyle = "rgba(226,232,240,0.9)";
    g.lineWidth = Math.max(2.5, 4 * u);
    g.beginPath();
    g.moveTo(bx, 14 * u);
    g.lineTo(bx, -34 * u);
    g.stroke();
    g.fillStyle = color;
    g.shadowColor = color;
    g.shadowBlur = 8 * u;
    g.beginPath();
    g.moveTo(bx, -34 * u);
    g.lineTo(bx + 15 * u, -34 * u);
    g.lineTo(bx + 11 * u, -27.5 * u);
    g.lineTo(bx + 15 * u, -21 * u);
    g.lineTo(bx, -21 * u);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    // pole-head light
    const hg = g.createRadialGradient(bx, -38 * u, 0, bx, -38 * u, 11 * u);
    hg.addColorStop(0, "#ffffff");
    hg.addColorStop(0.4, color);
    hg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = hg;
    g.beginPath();
    g.arc(bx, -38 * u, 11 * u, 0, Math.PI * 2);
    g.fill();
  }

  // --- the keep: an angular stronghold block with a lit gate ---
  g.fillStyle = "#1e293b";
  g.strokeStyle = "rgba(255,255,255,0.4)";
  g.lineWidth = Math.max(2, 2.5 * u);
  g.beginPath();
  g.moveTo(-26 * u, 16 * u);
  g.lineTo(-26 * u, -8 * u);
  g.lineTo(-13 * u, -18 * u);
  g.lineTo(13 * u, -18 * u);
  g.lineTo(26 * u, -8 * u);
  g.lineTo(26 * u, 16 * u);
  g.closePath();
  g.fill();
  g.stroke();
  // crenellations
  g.fillStyle = "#334155";
  for (const mx of [-20 * u, -7 * u, 6 * u, 19 * u]) {
    g.fillRect(mx - 3.5 * u, -24 * u, 7 * u, 7 * u);
  }
  // the gate — lit amber, the door everybody lands through
  const gate = g.createRadialGradient(0, 8 * u, 0, 0, 8 * u, 13 * u);
  gate.addColorStop(0, "#fef3c7");
  gate.addColorStop(0.5, color);
  gate.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gate;
  g.beginPath();
  g.arc(0, 8 * u, 13 * u, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#0f172a";
  g.beginPath();
  g.moveTo(-5 * u, 16 * u);
  g.lineTo(-5 * u, 4 * u);
  g.arc(0, 4 * u, 5 * u, Math.PI, 0);
  g.lineTo(5 * u, 16 * u);
  g.closePath();
  g.fill();

  // --- landing lights: bright dots along the perimeter ring ---
  g.fillStyle = "rgba(254,240,138,0.95)";
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const sx = Math.cos(a) * 48 * u;
    const sy = 18 * u + Math.sin(a) * 23 * u;
    g.beginPath();
    g.arc(sx, sy, 2 * u, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

const beachheadSpriteCache = new Map<string, HTMLCanvasElement>();
function beachheadSprite(color: string): HTMLCanvasElement {
  const key = `beachhead|${color}`;
  let c = beachheadSpriteCache.get(key);
  if (!c) {
    c = bakeBeachheadStrongholdSprite(color);
    beachheadSpriteCache.set(key, c);
  }
  return c;
}

// CHORUS HEART fortress (Hans Oct 11 2026): like the arena, the Heart is
// globally used — everyone fights it — so it gets a real skin, not a dot.
// A dark spire-fortress with a bleeding red core, seated on the globe.
const chorusHeartSpriteCache = new Map<string, HTMLCanvasElement>();
function chorusHeartSprite(): HTMLCanvasElement {
  const key = "chorus-heart";
  let c = chorusHeartSpriteCache.get(key);
  if (c) return c;
  const S = 128;
  c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.translate(S / 2, S / 2);
  const u = S / 128;
  g.lineJoin = "round";
  g.lineCap = "round";
  // Ground plate — scorched earth.
  g.fillStyle = "rgba(20,8,8,0.6)";
  g.beginPath();
  g.ellipse(0, 18 * u, 54 * u, 28 * u, 0, 0, Math.PI * 2);
  g.fill();
  // Outer wall ring — jagged dark stone.
  g.strokeStyle = "rgba(40,20,24,0.95)";
  g.lineWidth = 8 * u;
  g.beginPath();
  g.ellipse(0, 10 * u, 44 * u, 24 * u, 0, 0, Math.PI * 2);
  g.stroke();
  // Wall spikes.
  g.strokeStyle = "rgba(60,28,32,0.95)";
  g.lineWidth = 4 * u;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const x1 = Math.cos(a) * 44 * u, y1 = 10 * u + Math.sin(a) * 24 * u;
    const x2 = Math.cos(a) * 52 * u, y2 = 10 * u + Math.sin(a) * 30 * u - 8 * u;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }
  // Central spire — the Heart's tower.
  const grad = g.createLinearGradient(0, 20 * u, 0, -50 * u);
  grad.addColorStop(0, "#2a1216");
  grad.addColorStop(1, "#0d0608");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-14 * u, 12 * u);
  g.lineTo(-8 * u, -44 * u);
  g.lineTo(8 * u, -44 * u);
  g.lineTo(14 * u, 12 * u);
  g.closePath();
  g.fill();
  // The bleeding core — pulsing red eye at the spire's peak.
  const core = g.createRadialGradient(0, -36 * u, 0, 0, -36 * u, 14 * u);
  core.addColorStop(0, "rgba(255,60,60,0.95)");
  core.addColorStop(0.5, "rgba(200,30,30,0.7)");
  core.addColorStop(1, "rgba(120,10,10,0)");
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, -36 * u, 14 * u, 0, Math.PI * 2);
  g.fill();
  // Red glow rising.
  g.fillStyle = "rgba(255,40,40,0.12)";
  g.fillRect(-20 * u, -64 * u, 40 * u, 30 * u);
  chorusHeartSpriteCache.set(key, c);
  return c;
}
// Glow sprite cache — one radial-gradient canvas per color, reused for every
// marker so the POP stays cheap.
const glowCache = new Map<string, HTMLCanvasElement>();
function glowSprite(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color + "b0");
    grad.addColorStop(1, color + "00");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
  }
  return c;
}

function roundRectPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// (Sprite-per-landmass rendering is gone — Hans Oct 11 2026: one continuous
// land map. The globe draws patches of the single world texture above; the
// tiles below bake their own layers from the same terrain field.)

// ---------------------------------------------------------------------------
// ZOOM-MORPH region tiles (Phase 2, slice 2): the sphere→plane crossfade.
//
// The planar region view is a tile baked from the SAME landmass sprites the
// globe blits (the baked-terrain pattern from game/globe-layers.ts) —
// composited equirectangularly around a quantized focus cell. The frame loop
// crossfades the globe group out and this tile in over morphT (zoom-bands).
// Tiles bake INCREMENTALLY (createRegionBaker + pumpBakeQueue below): a few
// ms of field math per frame, never one synchronous ~1s chunk — the chunked
// bake WAS the mid-dive chop on phones (Hans, Oct 12 2026). While a tile
// bakes, the coarser layer (or the globe itself) keeps drawing, and when the
// finer tile lands it CROSSFADES in over LOD_FADE_MS — no pop, no hole.
// Fallback: bake failure → null → the globe keeps drawing. ALWAYS something
// on screen, never a black frame.
// ---------------------------------------------------------------------------

interface TileLevel {
  tilePx: number;
  /** The tile spans ±halfDeg around its cell center. */
  halfDeg: number;
  /** Focus quantization — panning rebakes only at cell crossings. */
  cellDeg: number;
  cacheMax: number;
}
// LOD LEVELS (Hans Oct 11 2026): every level bakes its OWN layer fresh from
// the terrain field at its own px/deg — the JPEG-within-a-JPEG. Level 0
// carries the morph; level 1 takes over at LOW ALT and deeper; level 2 owns
// the GROUND band. Bake resolution per level: L0 1024/120° ≈ 8.5 px/deg,
// L1 1024/30° ≈ 34 px/deg, L2 1024/10° ≈ 102 px/deg. Until Oct 13 2026 the
// ladder STOPPED at L1's 768px/30° ≈ 25.6 px/deg while the screen at
// ground zoom (scale 14–24) demands 46–78 CSS px/deg — the deepest zoom
// stretched the finest tile ~4.6× on a DPR-1.5 tablet: Hans's "zooming in
// is real blurry, no detail at all." L2 + the L0/L1 doubling close that.
const TILE_LEVELS: TileLevel[] = [
  { tilePx: 1024, halfDeg: 60, cellDeg: 20, cacheMax: 6 },
  { tilePx: 1024, halfDeg: 15, cellDeg: 5, cacheMax: 8 },
  { tilePx: 1024, halfDeg: 5, cellDeg: 2, cacheMax: 8 },
];
/** Deep-zoom detail tiles take over at LOW ALT and deeper. */
export const TILE_DETAIL_SCALE = 6;

/** CLOUD SPRITES (Hans Nov 29 2026): soft radial puffs for the fog-of-war
 *  cloud deck, pre-rendered once at module level — the deck draws hundreds
 *  per frame and must stay allocation-free. Four shades, picked by the
 *  blob's seeded shade (cloud-deck.ts). */
const cloudSprites: HTMLCanvasElement[] = [];
function cloudSprite(shade: number): HTMLCanvasElement {
  if (cloudSprites.length === 0 && typeof document !== "undefined") {
    for (let s = 0; s < 4; s++) {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const cg = c.getContext("2d")!;
      const light = 198 + s * 13;
      const puff = (x: number, y: number, r: number, a: number) => {
        const grad = cg.createRadialGradient(x, y, r * 0.12, x, y, r);
        grad.addColorStop(0, `rgba(${light},${light + 5},${light + 12},${a})`);
        grad.addColorStop(0.55, `rgba(${light - 14},${light - 9},${light - 2},${a * 0.6})`);
        grad.addColorStop(1, "rgba(186,196,210,0)");
        cg.fillStyle = grad;
        cg.fillRect(x - r, y - r, r * 2, r * 2);
      };
      puff(64, 64, 60, 0.85);
      puff(38, 52, 34, 0.6);
      puff(90, 50, 30, 0.55);
      puff(58, 86, 32, 0.5);
      cloudSprites.push(c);
    }
  }
  const idx = Math.min(3, Math.max(0, Math.floor(shade * 4)));
  return cloudSprites[idx];
}
/** Ground tiles (L2) take over at the Z4 GROUND band edge. */
export const TILE_GROUND_SCALE = 14;

/**
 * Sticky LOD selection with per-boundary hysteresis: a level is ENTERED at
 * its band edge but only EXITED 10% below it, so a pinch hovering on the
 * boundary never thrashes bakes. Multi-band jumps settle in one call (the
 * falling checks cascade). Pure — unit-tested.
 */
export function tileLevelForScale(prev: number, scale: number): number {
  let lvl = Math.max(0, Math.min(TILE_LEVELS.length - 1, prev));
  if (lvl < 1 && scale >= TILE_DETAIL_SCALE) lvl = 1;
  if (lvl < 2 && scale >= TILE_GROUND_SCALE) lvl = 2;
  if (lvl > 1 && scale < TILE_GROUND_SCALE * 0.9) lvl = 1;
  if (lvl > 0 && scale < TILE_DETAIL_SCALE * 0.9) lvl = 0;
  return lvl;
}

/** The LOD level the frame loop currently requests — sticky across the
 *  band boundaries (hysteresis in tileLevelForScale) so a pinch hovering
 *  at a threshold can't flap levels frame-to-frame. */
let stickyTileLevel = 0;

interface RegionTile {
  key: string;
  canvas: HTMLCanvasElement;
  qLat: number;
  qLon: number;
  /** Bake-space px per degree — the draw path scales by ppdDraw / ppd. */
  ppd: number;
  tilePx: number;
}

let regionTileCache: RegionTile[] = [];

/** Wrap degrees to [-180, 180). Pure. */
export function wrapLon180(lon: number): number {
  let l = lon % 360;
  if (l > 180) l -= 360;
  if (l < -180) l += 360;
  return l;
}

/** The globe point currently screen-centered: tilt IS latitude, and
 *  focusViewTarget's inverse gives longitude from spin. Pure. */
export function focusLatLon(spin: number, tilt: number): { lat: number; lon: number } {
  return { lat: tilt, lon: wrapLon180(-spin) };
}

function regionTileKey(lat: number, lon: number, level: number): { key: string; qLat: number; qLon: number } {
  const cell = TILE_LEVELS[level].cellDeg;
  const qLat = Math.max(-80, Math.min(80, Math.round(lat / cell) * cell));
  const qLon = wrapLon180(Math.round(lon / cell) * cell);
  return { key: `L${level}:${qLat}:${qLon}`, qLat, qLon };
}

/** Turn a finished incremental bake into a drawable tile canvas. */
function finishBakedTile(baker: RegionBaker): HTMLCanvasElement {
  const baked = baker.result();
  const c = document.createElement("canvas");
  c.width = c.height = baker.width;
  c.getContext("2d")!.putImageData(new ImageData(baked.data, baked.width, baked.height), 0, 0);
  return c;
}

/** ?tiledebug overlay — remote eyes on the tile pipeline. */
function TileDebugOverlay() {
  const [snap, setSnap] = useState(() => ({ ...tileDebugStatus, cache: "" }));
  useEffect(() => {
    if (typeof window === "undefined" || !window.location.search.includes("tiledebug")) return;
    const id = window.setInterval(() => {
      setSnap({
        ...tileDebugStatus,
        cache: tileDebugStatus.cacheKeys.join(" "),
      });
    }, 600);
    return () => window.clearInterval(id);
  }, []);
  if (typeof window === "undefined" || !window.location.search.includes("tiledebug")) return null;
  return (
    <div
      style={{
        position: "absolute", left: 8, bottom: 8, zIndex: 50,
        background: "rgba(0,0,0,0.82)", color: "#a7f3d0",
        font: "10px/1.5 monospace", padding: "8px 10px", borderRadius: 8,
        maxWidth: "92%", pointerEvents: "none", whiteSpace: "pre-wrap",
      }}
    >
      {`scale ${snap.scale.toFixed(2)} · want L${snap.tileLevel} · served ${snap.served} ${snap.servedKey}\ntexture ${snap.texture} · queued ${snap.queued} · cache [${snap.cache}]\nerr: ${snap.lastError || "—"}`}
    </div>
  );
}

/** Tile pipeline telemetry — surfaced by the ?tiledebug overlay. */
export const tileDebugStatus = {
  scale: 0,
  tileLevel: -1,
  served: "none",
  servedKey: "",
  cacheKeys: [] as string[],
  queued: 0,
  lastError: "",
  texture: "baking",
};

// ---------------------------------------------------------------------------
// BAKE SCHEDULER (Hans, Oct 12 2026 — the chop fix). One bake job at a time,
// advanced a few ms per frame by pumpBakeQueue (called from the frame loop).
// Jobs are cheap until activated (the baker's buffers allocate on first
// step), so requests can queue freely; priorities decide who bakes first:
//   0 = the tile the camera needs NOW (ensureRegionTile miss)
//   1 = a flight's destination (pre-baked mid-flight, ready on landing)
//   2 = neighbor prefetch (fills the pan path while the camera is calm)
// Nothing ever bakes synchronously inside the frame loop beyond the pump's
// budget — while a tile bakes, the coarser layer keeps drawing.
// ---------------------------------------------------------------------------

type BakePriority = 0 | 1 | 2;

interface BakeJob {
  key: string;
  qLat: number;
  qLon: number;
  level: number;
  priority: BakePriority;
  /** Created lazily when the job becomes active — allocation off the request path. */
  baker: RegionBaker | null;
}

const bakeJobs = new Map<string, BakeJob>();
let activeBake: BakeJob | null = null;
/** Pending + active jobs are capped: fast pans must not stack up seconds of
 *  field math for cells the camera already left behind. */
const MAX_BAKE_JOBS = 6;
/** Per-frame bake budgets: tight while the camera moves (frames are spoken
 *  for), looser when it sits still (tiles land fast, nothing else to do). */
export const TILE_BAKE_BUSY_MS = 3;
export const TILE_BAKE_IDLE_MS = 8;

/**
 * Queue a tile bake at a priority. Returns true if the tile is cached,
 * already queued, or now queued; false only when the queue is saturated
 * with strictly-more-urgent work (caller serves the coarser layer / globe).
 */
function requestTileBake(lat: number, lon: number, level: number, priority: BakePriority): boolean {
  const { key, qLat, qLon } = regionTileKey(lat, lon, level);
  if (regionTileCache.some((t) => t.key === key)) return true;
  const existing = bakeJobs.get(key);
  if (existing) {
    if (priority < existing.priority) existing.priority = priority;
    return true;
  }
  if (bakeJobs.size >= MAX_BAKE_JOBS) {
    // Evict the least-urgent PENDING job (never the active one) if the new
    // request is at least as urgent; otherwise decline to queue.
    let worst: BakeJob | null = null;
    for (const j of bakeJobs.values()) {
      if (j === activeBake) continue;
      if (!worst || j.priority >= worst.priority) worst = j;
    }
    if (!worst || worst.priority < priority) return false;
    bakeJobs.delete(worst.key);
  }
  bakeJobs.set(key, { key, qLat, qLon, level, priority, baker: null });
  tileDebugStatus.queued = bakeJobs.size;
  return true;
}

/**
 * Advance the bake queue by at most ~budgetMs. Called once per frame from
 * the render loop — this is the ONLY place tile pixels are made, so the
 * frame budget is a hard guarantee: no multi-tile bakes, no big chunks.
 * A finished tile enters the cache and (via the frame loop's served-tile
 * tracking) crossfades in over the coarser layer it replaces.
 */
export function pumpBakeQueue(budgetMs: number): void {
  // Highest priority first (lowest number); FIFO within a priority —
  // Map iteration is insertion-ordered, so the first minimum wins.
  // PREEMPTION (Oct 13 2026): the pick runs every pump, not only when the
  // active bake finishes — if a strictly more urgent job is waiting (the
  // tile the player is looking at, priority 0, vs a neighbor prefetch),
  // the active bake yields. Bakers are incremental and live on their
  // jobs, so the preempted job resumes later with its progress intact.
  // Without this, the wanted tile sat behind a full 1024² prefetch bake
  // — at low frame rates that is the difference between "sharpens when
  // you stop" and "still baking half a minute later".
  let next: BakeJob | null = null;
  for (const j of bakeJobs.values()) {
    if (!next || j.priority < next.priority) next = j;
  }
  if (!next) return;
  if (next !== activeBake) {
    if (!next.baker) {
      try {
        const L = TILE_LEVELS[next.level];
        const ppd = L.tilePx / (L.halfDeg * 2);
        // One continuous landmass: bake this layer fresh from the terrain
        // field at the level's own px/deg — the JPEG-within-a-JPEG. No
        // ocean, no sprites; the corruption field colors the land around
        // the Chorus heart. Deep layers resolve the fine-grain relief.
        next.baker = createRegionBaker(
          L.tilePx, L.tilePx, next.qLat, next.qLon, ppd,
          chorusHeartGlobePosition(), next.level >= 1,
        );
      } catch (err) {
        tileDebugStatus.lastError = `bake-init L${next.level} ${next.key}: ${String(err)}`.slice(0, 160);
        bakeJobs.delete(next.key);
        if (activeBake === next) activeBake = null;
        tileDebugStatus.queued = bakeJobs.size;
        return;
      }
    }
    activeBake = next;
  }
  const job = activeBake;
  try {
    if (!job.baker!.step(budgetMs)) return; // still baking — more next frame
    const L = TILE_LEVELS[job.level];
    const tile: RegionTile = {
      key: job.key, canvas: finishBakedTile(job.baker!), qLat: job.qLat, qLon: job.qLon,
      ppd: L.tilePx / (L.halfDeg * 2), tilePx: L.tilePx,
    };
    regionTileCache = [tile, ...regionTileCache.filter((t) => t.key !== tile.key)].slice(0, L.cacheMax + 6);
    tileDebugStatus.cacheKeys = regionTileCache.map((t) => t.key);
  } catch (err) {
    // Keep serving the coarser layer; retry on the next visit.
    tileDebugStatus.lastError = `L${job.level} ${job.key}: ${String(err)}`.slice(0, 160);
  }
  bakeJobs.delete(job.key);
  activeBake = null;
  tileDebugStatus.queued = bakeJobs.size;
}

/**
 * Prefetch the 4 cardinal neighbors of a served tile, so panning finds
 * sharp tiles instead of waiting on bakes. Lowest priority, and only when
 * no urgent (visible / flight) bake is queued — the camera always wins.
 * Safe to run again now that bakes are chunked (the Oct 11 freeze was the
 * synchronous bake, not the prefetch itself).
 */
function prefetchNeighbors(qLat: number, qLon: number, level: number): void {
  for (const j of bakeJobs.values()) if (j.priority <= 1) return;
  const L = TILE_LEVELS[level];
  if (regionTileCache.length >= L.cacheMax + 6) return;
  const cell = L.cellDeg;
  const neighbors: Array<[number, number]> = [
    [qLat + cell, qLon],
    [qLat - cell, qLon],
    [qLat, qLon + cell],
    [qLat, qLon - cell],
  ];
  for (const [nLat, nLon] of neighbors) {
    requestTileBake(nLat, nLon, level, 2);
  }
}
/** The region tile for the focus point — or the best coarser layer while the
 *  requested one bakes. Bakes run incrementally via pumpBakeQueue (a detail
 *  tile is real field math, ~1s of it, spread a few ms per frame); the globe
 *  reads the SAME field, so the screen never blacks out or pops — the ground
 *  just resolves, layer by layer, as you descend. Small per-level LRU. */
function ensureRegionTile(lat: number, lon: number, level: number): RegionTile | null {
  const { key, qLat, qLon } = regionTileKey(lat, lon, level);
  const hit = regionTileCache.find((t) => t.key === key);
  if (hit) {
    regionTileCache = [hit, ...regionTileCache.filter((t) => t !== hit)];
    tileDebugStatus.served = `L${level}-hit`;
    tileDebugStatus.servedKey = key;
    prefetchNeighbors(qLat, qLon, level);
    return hit;
  }
  // Miss: queue the bake at top priority. Even when the queue is saturated
  // the coarser layer holds — scrolling fast across many tiles never stacks
  // up seconds of main-thread work.
  if (!requestTileBake(lat, lon, level, 0)) {
    tileDebugStatus.served = `L${level}-wait`;
    tileDebugStatus.servedKey = key;
  }
  // Progressive: serve the coarser layer stretched while this one bakes.
  // Level 0 → null: the globe (same field) keeps drawing. Never a black frame.
  if (level > 0) return ensureRegionTile(lat, lon, level - 1);
  return null;
}

// ---------------------------------------------------------------------------
// LOD CROSSFADE (Hans, Oct 12 2026): when the served tile changes — a finer
// layer landing, or a pan crossing into a fresh cell — the new tile fades in
// over the old one across LOD_FADE_MS instead of hard-cutting. Both tiles
// draw positioned by their own cell centers at the same ppdDraw, so they
// align geographically and the blend reads as the ground SHARPENING.
// ---------------------------------------------------------------------------

export const LOD_FADE_MS = 240;
let lodFadeFrom: RegionTile | null = null;
let lodFadeStartMs = 0;
let lodServedTile: RegionTile | null = null;

/** Frame-loop bookkeeping: call once per frame with the tile about to be
 *  drawn (or null). Starts/continues/completes the LOD crossfade. */
function trackServedTile(tile: RegionTile | null, ms: number): void {
  if (!tile) {
    lodServedTile = null;
    lodFadeFrom = null;
    return;
  }
  if (lodServedTile && tile.key !== lodServedTile.key) {
    // The freshest complete tile besides the new one becomes the underlay
    // (mid-fade switch: the tile that was fading IN takes over as the base).
    lodFadeFrom = lodServedTile;
    lodFadeStartMs = ms;
  }
  lodServedTile = tile;
  if (lodFadeFrom && ms - lodFadeStartMs >= LOD_FADE_MS) lodFadeFrom = null;
}

/** The tile fading in under `tile`, and its blend factor 0..1, if a
 *  crossfade is in flight; otherwise null. */
function lodFadeUnderlay(
  tile: RegionTile,
  ms: number,
): { under: RegionTile; fadeT: number } | null {
  if (!lodFadeFrom || lodFadeFrom.key === tile.key) return null;
  const fadeT = Math.min(1, Math.max(0, (ms - lodFadeStartMs) / LOD_FADE_MS));
  return fadeT < 1 ? { under: lodFadeFrom, fadeT } : null;
}

// Offscreen canvas for the morph composite: while 0 < morphT < 1 the globe
// group (steps 2–11) renders here so its many inner globalAlpha assignments
// survive the fade — the frame loop then blits it at (1 − morphT) over the
// region tile. Reused across frames; recreated on resize.
let morphCanvas: HTMLCanvasElement | null = null;
let morphCtx: CanvasRenderingContext2D | null = null;
let morphCanvasKey = "";

function ensureMorphCtx(w: number, h: number, dpr: number): CanvasRenderingContext2D {
  const key = `${w}x${h}x${dpr}`;
  if (!morphCanvas || !morphCtx || morphCanvasKey !== key) {
    morphCanvas = document.createElement("canvas");
    morphCanvas.width = Math.max(1, Math.round(w * dpr));
    morphCanvas.height = Math.max(1, Math.round(h * dpr));
    morphCtx = morphCanvas.getContext("2d")!;
    morphCanvasKey = key;
  }
  return morphCtx;
}

// ---------------------------------------------------------------------------
// SYSTEM-VIEW PLANET SKINS (owner 2026-10-13): zoomed all the way out, the
// foreign planets wear the SAME race globe skins as the StarMap landing
// (/art/globe/{raceId}-globe.webp via globeSkinFor) — Hans: "thought we said
// we were going to put skins in." Same discipline as StarMap's bake: each
// skin is center-cropped ONCE into a small (256px) disc sprite; the frame
// loop only blits sprites, and the decoded full-size image is released as
// soon as its disc is baked (never a fleet of full-size images held).
// ---------------------------------------------------------------------------

/** Baked disc diameter for system-view planets (they draw at ≤ ~90px). */
export const SYSTEM_PLANET_DISC_PX = 256;

const systemDiscCache = new Map<string, HTMLCanvasElement>();
const systemDiscPending = new Set<string>();
const systemDiscFailed = new Set<string>();

/** Center-crop a 2:1 equirectangular race skin into a round planet face —
 *  the same crop StarMap's makePlanetTexture applies, so a world reads
 *  identically on the landing map and inside the World page's sky. Pure
 *  canvas work; the caller owns loading. */
export function bakeSystemPlanetDisc(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = SYSTEM_PLANET_DISC_PX;
  c.height = SYSTEM_PLANET_DISC_PX;
  const g = c.getContext("2d");
  if (!g) return c;
  const sw = img.naturalWidth, sh = img.naturalHeight;
  if (sw > 0 && sh > 0) {
    const side = Math.min(sw, sh);
    const sx = (sw - side) / 2, sy = (sh - side) / 2;
    g.save();
    g.beginPath();
    g.arc(SYSTEM_PLANET_DISC_PX / 2, SYSTEM_PLANET_DISC_PX / 2, SYSTEM_PLANET_DISC_PX / 2, 0, Math.PI * 2);
    g.clip();
    g.drawImage(img, sx, sy, side, side, 0, 0, SYSTEM_PLANET_DISC_PX, SYSTEM_PLANET_DISC_PX);
    g.restore();
  }
  return c;
}

/** The baked skin disc for a race, or null while it loads / when the race
 *  has no skin (caller falls back to the palette sphere). Kicks off the
 *  load on first ask; the full-size image is dropped the moment its disc
 *  is baked, so the steady-state cost is one 256px canvas per race. */
export function ensureSystemPlanetDisc(raceId: string): HTMLCanvasElement | null {
  const url = globeSkinFor(raceId);
  if (!url) return null;
  const hit = systemDiscCache.get(url);
  if (hit) return hit;
  if (systemDiscPending.has(url) || systemDiscFailed.has(url)) return null;
  systemDiscPending.add(url);
  const img = new Image();
  img.onload = () => {
    systemDiscPending.delete(url);
    try {
      systemDiscCache.set(url, bakeSystemPlanetDisc(img));
    } catch {
      /* bake failed — the palette sphere stays; never a broken frame */
    }
    // Release the decoded full-size skin: only the 256px disc is kept.
    img.src = "";
  };
  img.onerror = () => {
    systemDiscPending.delete(url);
    systemDiscFailed.add(url); // no skin file for this race — stop asking
  };
  img.src = url;
  return null;
}

/** One foreign planet of the solar system, drawn 2D Plus: atmosphere
 *  glow, a sphere lit from the sun's actual direction, sunlit rim. When a
 *  race skin disc has baked, the artwork IS the surface (shaded toward
 *  the sun per frame); otherwise the palette gradient sphere stands in. */
function drawSystemPlanet(
  g: CanvasRenderingContext2D,
  x: number, y: number, r: number,
  pal: PlanetPalette,
  sunX: number, sunY: number,
  alpha: number,
  disc?: HTMLCanvasElement | null,
) {
  const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1);
  glow.addColorStop(0, hexA(pal.rim, 0.20 * alpha));
  glow.addColorStop(1, hexA(pal.rim, 0));
  g.fillStyle = glow;
  g.beginPath();
  g.arc(x, y, r * 2.1, 0, Math.PI * 2);
  g.fill();
  const dx = sunX - x, dy = sunY - y;
  const dl = Math.hypot(dx, dy) || 1;
  const ux = dx / dl, uy = dy / dl;
  g.globalAlpha = alpha;
  if (disc && disc.width > 0) {
    // RACE SKIN: the baked artwork disc is the surface. A sun-side shade
    // (same light geometry as the palette sphere) keeps it reading as a
    // lit ball as it orbits — bright toward the sun, dark at the limb
    // away from it. The disc itself is pre-clipped round at bake time.
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.clip();
    g.drawImage(disc, x - r, y - r, r * 2, r * 2);
    const shade = g.createRadialGradient(
      x + ux * r * 0.55, y + uy * r * 0.55, r * 0.1,
      x, y, r * 1.25,
    );
    shade.addColorStop(0, "rgba(255,250,230,0.16)");
    shade.addColorStop(0.45, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,10,0.52)");
    g.fillStyle = shade;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  } else {
    const body = g.createRadialGradient(
      x + ux * r * 0.5, y + uy * r * 0.5, r * 0.15,
      x, y, r * 1.12,
    );
    body.addColorStop(0, pal.core);
    body.addColorStop(0.52, pal.mid);
    body.addColorStop(1, pal.dark);
    g.fillStyle = body;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.save();
  g.strokeStyle = hexA(pal.rim, 0.85 * alpha);
  g.lineWidth = Math.max(1, r * 0.07);
  g.shadowBlur = 8;
  g.shadowColor = pal.rim;
  const a0 = Math.atan2(uy, ux);
  g.beginPath();
  g.arc(x, y, r - 0.5, a0 - 1.05, a0 + 1.05);
  g.stroke();
  g.restore();
}

export default function WorldGlobe({
  state,
  now,
  focusTarget,
  onRelocateColony,
  selectedPlanetId,
  onSelectPlanet,
  enterHomeNonce,
  waypointNonce,
  onEnterArena,
  onOpenWarRoom,
  onOpenTradingPost,
  onEnterBeachhead,
  onRaidColony,
  onClaimHuskColony,
  onGleanColony,
  onRallyRaid,
  onExploreSite,
  onLaunchExpedition,
  onQueueExpedition,
  onDropQueuedRun,
  onClearExplorationQueue,
  onCraftSite,
  onPrepareSite,
  onOpenCircuitSite,
  fill,
}: {
  state: GameState;
  now: number;
  focusTarget?: GlobeFocusTarget;
  /** SHEET ACTIONS (owner 2026-10-13): the detail sheet's buttons do real
   *  work or don't exist. Each callback is owned by the World page, which
   *  already runs these flows from its own panels. Unwired = the button
   *  falls back to the honest "wires up in the linking pass" note. */
  onEnterArena?: () => void;
  /** WAR ROOM SEARCH DOOR (owner's locked room, Oct 24 2026): the
   *  everything-index gains a War Room row when the search names the
   *  room; tapping it files the open request and switches to the
   *  Arena host. Threaded from the World page. */
  onOpenWarRoom?: () => void;
  /** TRADING POST SEARCH DOOR: the everything-index gains a Trading
   *  Post row when the search names it; threaded from the World page. */
  onOpenTradingPost?: () => void;
  /** BEACHHEAD DOOR (Slice 1): the beachhead marker's sheet Enter goes to
   *  the full-screen Beachhead page (its own tab in play.tsx). */
  onEnterBeachhead?: () => void;
  onRaidColony?: (colony: KnownColony, key: string) => void;
  onClaimHuskColony?: (colony: KnownColony, key: string) => void;
  onGleanColony?: (colony: KnownColony) => void;
  onRallyRaid?: (raid: IncomingRaidAlert) => void;
  onExploreSite?: (zone: Zone, tier: 1 | 2 | 3) => void;
  /** SITE LAUNCH PAD (owner 2026-10-16, REDUNDANCY BY DESIGN): the site
   *  sheet's pad commits a launch through the EXISTING expedition path
   *  (the World page's launchFn) — explore from right there, no detour
   *  to the hangar. Unwired = the pad doesn't render (the Explore door
   *  above it keeps its linking-pass behavior). */
  onLaunchExpedition?: (zoneId: string, scientists: number) => void;
  onQueueExpedition?: (zoneId: string, scientists: number) => void;
  onDropQueuedRun?: (itemId: string) => void;
  onClearExplorationQueue?: () => void;
  /** The shortage pop-up's BUILD step on the site sheet's pad — the
   *  page's craft verb. Unwired = the pop-up offers the bench door. */
  onCraftSite?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
  /** PREPARE WALKS (owner 2026-10-24): the pad's Prepare door — the host
   *  walks the player to the Exploration Workshop bench for this site.
   *  Unwired = the pad falls back to naming the shortfall in place. */
  onPrepareSite?: (zoneId: string, scientists: number) => void;
  /** CIRCUIT SIGNPOST (owner 2026-10-24): the site sheet's pad points to
   *  the site's full description on the Circuit Map — one tap routes
   *  there with the site's id carried along. Unwired = no button. */
  onOpenCircuitSite?: (zoneId: string) => void;
  /** Hive relocation (owner 2026-10-04, WS-E): called with the picked
   *  lat/lon on confirm. Resolves with an inline error message, or null on
   *  success (Hans's UI rule — the button stays tappable and explains).
   *  Unwired = the sheet says the linking pass lands next. */
  onRelocateColony?: (lat: number, lon: number) => Promise<string | null>;
  /** SOLAR SYSTEM: the selected planet (controlled by the parent, which
   *  renders PlanetSheet). Omit both for an uncontrolled globe. */
  selectedPlanetId?: string | null;
  onSelectPlanet?: (serverId: string | null) => void;
  /** SOLAR SYSTEM: bump the nonce to ease the zoom back into the home
   *  globe (the home planet sheet's "Enter" button). */
  enterHomeNonce?: number;
  /** WAYPOINT MODE (Hans Nov 29 2026): bump the nonce to put the Globe
   *  into waypoint-picking — the wire (play.tsx) raises it when a cockpit
   *  asks for the floating world; a tap then sets the waypoint and the
   *  host closes the Globe back to the seat the player left. */
  waypointNonce?: number;
  /** THE WORLD STAGE (owner 2026-10-14): fill the parent stage edge to
   *  edge instead of the old 62dvh column height. The canvas already
   *  sizes itself from the wrap (ResizeObserver + the graphics ladder's
   *  DPR caps), and the map's own fullscreen toggle renders at exactly
   *  this size today — fill changes the box, not the render path. */
  fill?: boolean;
}) {
  const t = useT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // THE ORIGIN LAW (owner 2026-10-24): the camera pose is the globe
  // view store's own object, borrowed by identity — the frame loop
  // mutates it in place, so the pose survives this component's unmount
  // (every tab switch) and a return to the World finds the globe as it
  // was left, never a reset globe. First-ever mount reads the store's
  // default pose — the pose a first mount has always opened at.
  const view = useRef<ViewState>(globeViewStore.view);
  const drag = useRef<{
    x: number; y: number; startX: number; startY: number; moved: boolean;
    lastT: number; velSpin: number; velTilt: number;
    /** True once a second finger joins: the gesture can no longer end as a
     *  tap or launch a fling, whatever its single-finger phase looked like. */
    pinched: boolean;
  } | null>(null);
  // PINCH STATE (regression fix, Hans Oct 14 2026 — "the globe spins crazily"
  // when he stretches his fingers). Pinch used to be tracked ONLY in
  // onTouchMove, but browsers dispatch pointermove BEFORE the matching
  // touchmove: the first move batch of every pinch reached onPointerMove
  // unguarded, computed against an anchor the second finger's pointerdown had
  // just replaced, and the garbage velocity launched the post-pinch fling.
  // Pinch is now declared synchronously in the pointer stream itself: every
  // active pointer lives in this map, and the second pointerdown starts the
  // pinch — no touch-event round trip, no unguarded window.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number } | null>(null);
  const lastInteract = useRef(0);
  const screenPos = useRef(new Map<string, { x: number; y: number; r: number }>());
  // Colony skin hit positions (Hans Oct 11 2026): skins must be tappable at
  // every altitude, not just when the globe markers are visible.
  const skinScreenPos = useRef(new Map<string, { x: number; y: number; r: number }>());
  const markersRef = useRef<GlobeMarker[]>([]);
  const reduceMotion = useRef(false);
  // ZOOM-MORPH (slice 2): the frame loop's current sphere→plane factor,
  // mirrored here so tap handling knows when the globe markers are gone.
  const morphTRef = useRef(0);
  // ORBIT DUST CLOUDS (slice 3): live-battle feeds + their screen hit
  // rects, refreshed by the frame loop. Same render-time ref pattern as
  // markersRef — the tap handler reads the latest.
  const battleFeedsRef = useRef<OrbitBattleFeed[]>([]);
  const dustHitsRef = useRef<OrbitMarkerHit[]>([]);
  // BAND INDICATOR (Phase 2, slice 14, spec §3): the live zoom band on the
  // ORBIT → GROUND continuum. React state flips only on band change, so the
  // frame loop never re-renders per frame. Display only — never a band menu.
  const [zoomBand, setZoomBand] = useState<ZoomBand>("Z1");
  const zoomBandRef = useRef<ZoomBand>("Z1");
  // WS5 — real day/night cycle (GLOBE WAVE 3): the player-anchored subsolar
  // point, refreshed on a 60s tick + visibility regain (see render loop).
  // homePosRef tracks hive relocation so the phase re-anchors when home moves.
  const sunRef = useRef({ lat: 0, lon: 180 });
  const homePosRef = useRef({ lat: 0, lon: 0 });

  // ---- snap-to-site (owner 2026-10-04): a new focusTarget nonce computes the
  // spin/tilt that centers (lat, lon); the render loop eases to it below.
  // Same render-time ref pattern as markersRef/layersOnRef above.
  const focusAnim = useRef<{ spin: number; tilt: number; nonce: number } | null>(null);
  // THE ORIGIN LAW guard: a focus already consumed (its nonce is in
  // the globe view store) must not re-fly when this component remounts
  // — play.tsx / WorldMapView keep the last target alive across the
  // World's unmount, and replaying it would throw away the restored
  // pose. A genuinely new focus always carries a fresh nonce.
  if (
    focusTarget &&
    focusTarget.nonce !== focusAnim.current?.nonce &&
    focusTarget.nonce !== globeViewStore.focusNonce
  ) {
    const target = focusViewTarget(focusTarget.lat, focusTarget.lon);
    focusAnim.current = { ...target, nonce: focusTarget.nonce };
    globeViewStore.focusNonce = focusTarget.nonce;
  }

  // ---- CINEMATIC FLIGHTS (GEV) ----
  // Active eased camera flight. One at a time; manual input cancels it.
  const flightRef = useRef<CameraFlight | null>(null);
  /**
   * Begin a cinematic flight to a pose. The flight owns the camera until
   * it lands or the player grabs it. Replaces any in-progress flight and
   * clears the legacy focusAnim ease (the flight IS the ease now).
   */
  const flyToPose = useCallback(
    (spin: number, tilt: number, scale: number, opts?: { durationS?: number }) => {
      const v = view.current;
      flightRef.current = startFlight(
        { spin: v.spin, tilt: v.tilt, scale: v.scale },
        { spin, tilt, scale },
        opts,
      );
      focusAnim.current = null;
      // PRE-BAKE THE DESTINATION (Oct 12 2026): while the flight is
      // airborne, the bake pump works the destination's tiles at flight
      // priority, so the ground is already sharp when the camera lands
      // instead of baking on arrival (the old on-arrival bake WAS the
      // hitch at the bottom of every dive). L0 always (it carries the
      // morph); L1 too when the flight ends at LOW ALT or deeper.
      if (scale >= BAND_Z2) {
        const dest = focusLatLon(spin, tilt);
        requestTileBake(dest.lat, dest.lon, 0, 1);
        if (scale >= TILE_DETAIL_SCALE) requestTileBake(dest.lat, dest.lon, 1, 1);
        if (scale >= TILE_GROUND_SCALE) requestTileBake(dest.lat, dest.lon, 2, 1);
      }
    },
    [],
  );

  // ---- MOMENTUM (Hans Nov 29 2026) ----
  // Post-flick inertia, stepped in the frame loop with the real frame dt —
  // the shipped side-rAF fling (fixed 16 ms step, fixed per-frame decay)
  // ran at different speeds on different displays; camera-inertia.ts
  // carries the exact-integral kernel with the same feel at any rate.
  const inertiaRef = useRef<InertiaState | null>(null);

  // ---- STAGED DESCENT (Hans Nov 29 2026) ----
  // The fall to a fight's door: FAST cruise in space, a DELIBERATELY SLOW
  // descent, a low-orbit REST (the readout shows; the player chooses),
  // then the cloud pass to the door. descent.ts carries the pure machine;
  // this block drives it and publishes the destination + mode to
  // globe-descent-store for the JOIN-crossing build to consume.
  const descentRef = useRef<DescentState | null>(null);
  const descentNonceRef = useRef(0);
  const [descentUi, setDescentUi] = useState<DescentState | null>(null);
  const descentControlRef = useRef<{ continue: () => void; abort: () => void } | null>(null);
  const publishDescent = (d: DescentState | null) => {
    publishGlobeDescent(
      d ? { destination: d.destination, stage: d.stage, nonce: ++descentNonceRef.current } : null,
    );
  };
  const startDescentTo = (destination: DescentDestination) => {
    const v = view.current;
    const target = focusViewTarget(destination.lat, destination.lon);
    const d = startDescent(
      { spin: v.spin, tilt: v.tilt, scale: v.scale },
      { spin: target.spin, tilt: target.tilt },
      destination,
      readGlobeDescentMode(),
    );
    descentRef.current = d;
    flightRef.current = null;
    focusAnim.current = null;
    inertiaRef.current = null;
    setDescentUi(null);
    // Pre-bake the destination's tiles like flyToPose does — L0 always,
    // L1 for the low-orbit rest, L2 for the door at the bottom.
    requestTileBake(destination.lat, destination.lon, 0, 1);
    requestTileBake(destination.lat, destination.lon, 1, 1);
    requestTileBake(destination.lat, destination.lon, 2, 1);
    publishDescent(d);
  };
  const continueDescentNow = () => {
    const d = descentRef.current;
    if (!d) return;
    const next = continueDescent(d);
    if (next === d) return;
    descentRef.current = next;
    setDescentUi(null);
    publishDescent(next);
  };
  const abortDescent = () => {
    if (!descentRef.current) return;
    descentRef.current = null;
    setDescentUi(null);
    publishGlobeDescent(null);
  };
  descentControlRef.current = { continue: continueDescentNow, abort: abortDescent };

  // ---- WAYPOINT MODE (Hans Nov 29 2026) ----
  // The Globe as the vehicles' big waypoint map. Entered through the ONE
  // wire (the Command Center opening) when the wire raises waypointNonce;
  // a tap sets the waypoint in globe-waypoint-store and the host closes
  // the Globe back to the seat the player left. Modes: go-now /
  // on-command (staged, holds for the go) picked on the banner;
  // come-to-me is the banner's MY WAYPOINT action.
  const [waypointMode, setWaypointMode] = useState(false);
  const waypointModeRef = useRef(false);
  const [waypointPick, setWaypointPick] = useState<GlobeWaypointMode>("go-now");
  // The tap handler is a stable useCallback — it reads the pick from this
  // mirror, never from the state it can't see fresh.
  const waypointPickRef = useRef<GlobeWaypointMode>("go-now");
  const chooseWaypointPick = (m: GlobeWaypointMode) => {
    waypointPickRef.current = m;
    setWaypointPick(m);
  };
  const exitWaypointMode = () => {
    waypointModeRef.current = false;
    setWaypointMode(false);
  };
  useEffect(() => {
    if (waypointNonce === undefined) return;
    waypointModeRef.current = true;
    setWaypointMode(true);
    setSelectedId(null);
  }, [waypointNonce]);

  // CLOUD DECK cover cache: cloudCoverAt is O(blobs) per blob, so the 240
  // covers recompute only when the watched set changes (held ground,
  // watched battles, the descent destination — those read CLEAR).
  const cloudCoverCacheRef = useRef<{ key: string; covers: Float32Array } | null>(null);
  const cloudCoversNow = (): Float32Array => {
    const watched: WatchedPoint[] = [];
    for (const m of markersRef.current) {
      if (m.id === "home" || m.ref.kind === "colony") {
        watched.push({ lat: m.lat, lon: m.lon, rDeg: WATCHED_CLEARING_DEG });
      }
    }
    for (const f of battleFeedsRef.current) {
      watched.push({ lat: f.lat, lon: f.lon, rDeg: WATCHED_CLEARING_DEG });
    }
    const d = descentRef.current;
    if (d) watched.push({ lat: d.destination.lat, lon: d.destination.lon, rDeg: WATCHED_CLEARING_DEG });
    const key = watched.map((w) => `${w.lat.toFixed(1)},${w.lon.toFixed(1)}`).join("|");
    const cache = cloudCoverCacheRef.current;
    if (cache && cache.key === key) return cache.covers;
    const covers = new Float32Array(CLOUD_BLOBS.length);
    for (let i = 0; i < CLOUD_BLOBS.length; i++) {
      covers[i] = cloudCoverAt(CLOUD_BLOBS[i].lat, CLOUD_BLOBS[i].lon, watched);
    }
    cloudCoverCacheRef.current = { key, covers };
    return covers;
  };

  const [layersOn, setLayersOn] = useState<Record<GlobeLayerId, boolean>>(() => {
    const init = Object.fromEntries(GLOBE_LAYERS.map((l) => [l.id, l.defaultOn])) as Record<GlobeLayerId, boolean>;
    try {
      const raw = localStorage.getItem(LAYER_STORE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Record<GlobeLayerId, boolean>>;
        for (const l of GLOBE_LAYERS) if (typeof saved[l.id] === "boolean") init[l.id] = saved[l.id]!;
      }
    } catch { /* corrupted prefs → defaults */ }
    return init;
  });
  // THE ORIGIN LAW (owner 2026-10-24): the selection and the legend's
  // openness are borrowed from the globe view store — initialised from
  // it and written through on every change — so leaving the World for
  // a module and coming back reopens the same site's sheet, with the
  // legend as it was left. (The legend's layer toggles themselves
  // already persist in localStorage below and are not duplicated.)
  const [selectedId, setSelectedId] = useState<string | null>(() => globeViewStore.selectedId);
  useEffect(() => {
    globeViewStore.selectedId = selectedId;
  }, [selectedId]);
  const [linkHint, setLinkHint] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState<boolean>(() => globeViewStore.legendOpen);
  useEffect(() => {
    globeViewStore.legendOpen = legendOpen;
  }, [legendOpen]);
  // COORDINATE GRID (owner 2026-10-16): the X/Y graticule rides the globe
  // as its own furniture toggle (not a marker layer), default ON — the
  // grid is how places get names in chat. Persisted like the layers.
  const [gridOn, setGridOn] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("deepspace-globe-grid");
      if (raw !== null) return raw === "1";
    } catch { /* private mode → default */ }
    return true;
  });
  const toggleGrid = useCallback(() => {
    setGridOn((prev) => {
      const next = !prev;
      try { localStorage.setItem("deepspace-globe-grid", next ? "1" : "0"); } catch { /* private mode */ }
      return next;
    });
  }, []);
  // EVERYTHING-INDEX (owner 2026-10-16): the pull-down directory.
  const [indexOpen, setIndexOpen] = useState(false);
  // The globe's own search bar shares the index's query (2026-10-19):
  // one query, two fields (the bar on the globe, the field in the panel).
  const [indexQuery, setIndexQuery] = useState("");
  // FOCUS PING: a raw-coordinate flight (chat chip / typed coords) has no
  // marker to select — the frame loop draws an expanding ring at the
  // landing point for a few seconds so the eye lands with the camera.
  const pingRef = useRef<{ lat: number; lon: number; startedAt: number } | null>(null);
  // Fullscreen map (Hans Oct 11 2026): just the world, no surrounding UI.
  // Toggle back to return to the windowed view with legend and panels.
  const [mapFullscreen, setMapFullscreen] = useState(false);
  // Altitude dropdown (Hans Oct 11 2026): tap the ALT badge to jump bands.
  const [altMenuOpen, setAltMenuOpen] = useState(false);
  // Jump gate sheet (Hans Oct 11 2026): the next saga's door.
  const [gateOpen, setGateOpen] = useState(false);
  const [gateInspected, setGateInspected] = useState(false);

  // ---- WS7 layer filters (Hans, Oct 4 2026): tier filtering for sites,
  // persisted like the layer toggles. Pure filter logic in globe-layers.ts.
  const [filters, setFilters] = useState<GlobeFilters>(() => {
    const init: GlobeFilters = { siteTiers: { ...DEFAULT_GLOBE_FILTERS.siteTiers } };
    try {
      const raw = localStorage.getItem(FILTER_STORE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<GlobeFilters>;
        for (const t of SITE_TIER_LIST) {
          if (typeof saved.siteTiers?.[t] === "boolean") init.siteTiers[t] = saved.siteTiers[t]!;
        }
      }
    } catch { /* corrupted prefs → defaults */ }
    return init;
  });
  const toggleTier = useCallback((tier: 1 | 2 | 3) => {
    setFilters((prev) => {
      const next: GlobeFilters = { siteTiers: { ...prev.siteTiers, [tier]: !prev.siteTiers[tier] } };
      try { localStorage.setItem(FILTER_STORE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
    playClick();
  }, []);

  // ---- HIVE RELOCATION pick-mode (Hans, Oct 4 2026, WS-E) ----
  // Pick-mode is modal: the globe shows a banner, taps set a candidate
  // point, and the confirmation panel shows distance / war-band response
  // delta / cost before the player commits.
  const [hivePick, setHivePick] = useState(false);
  const [hiveCandidate, setHiveCandidate] = useState<{ lat: number; lon: number } | null>(null);
  const [hiveError, setHiveError] = useState<string | null>(null);
  const [hiveDone, setHiveDone] = useState<string | null>(null);
  const [hiveBusy, setHiveBusy] = useState(false);
  /** HIVE TEMPLATE OVERLAY (Wave 5, Q5): the stamped formation drawn as
   *  ghost standards on the globe — advice made visible, toggled by
   *  the player from the home sheet. */
  const [templateShown, setTemplateShown] = useState(false);
  const hivePickRef = useRef(hivePick);
  hivePickRef.current = hivePick;

  /** State-level relocation blockers (cooldown / under attack / party away)
   *  — shown inline on the home sheet, never a dead button. */
  const hiveBlockers = useMemo(() => hiveMoveBlockers(state, now), [state, now]);

  /** THE HIVE READ (Wave 5): the alliance's stamped template against
   *  the standings this map knows. Standings come from the placement
   *  read (own home + own sub-colonies + known colonies at their map
   *  sections). Loadout scaling uses each standing's Defense Systems
   *  level where it is a PUBLIC read (Wave 5 wiring, Nov 9 2026):
   *  the viewer's own real level, and foreign colonies' levels as
   *  their last census reported them (defenses are public). A colony
   *  whose level no probe ever reported carries null — the read
   *  names it unknown and scales nothing for it, never a guess. */
  const templateRead = useMemo(() => {
    const alliance = allianceOf(state, state.gameId ?? "");
    if (!alliance?.hiveStamp) return null;
    const myLevel = defenseSystemsLevelOf(state);
    const standings: HiveStanding[] = placedColoniesForState(state).map((c) => ({
      colonyId: c.id,
      ownerName: c.ownerName,
      section: c.section,
      defenseLevel: c.own ? myLevel : (c.defenseLevel ?? null),
      // the placement read flags home AND own sub-colonies as `own`;
      // a standing that is own but not the home colony IS a sub (Q8B)
      isSubColony: !!c.own && c.id !== (state.gameId ?? ""),
    }));
    return hiveReadFor(alliance, standings);
  }, [state]);

  /** My own line for the home sheet: the stamped formation + my slot
   *  and job when I stand in the geometry; the honest outside line
   *  when I don't (free roam is legal — the sheet says so). */
  const templateSummary = (() => {
    if (!templateRead) return null;
    const mine = templateRead.members.find((m) => m.colonyId === (state.gameId ?? ""));
    if (mine?.slot) {
      return t(
        "worldglobe.hiveTemplateLine",
        "{formation} — your slot: {job} ({section}). The template is advice; your ground is yours.",
        {
          formation: templateRead.formation.name,
          job: mine.slot.jobName,
          section: sectionId(mine.slot.section),
        },
      );
    }
    return t(
      "worldglobe.hiveTemplateOutside",
      "{formation} is stamped for your band — you stand outside its geometry. Free roam: legal, always.",
      { formation: templateRead.formation.name },
    );
  })();

  const markers = useMemo(() => {
    const base = buildGlobeMarkers(state, now);
    // THE TEMPLATE OVERLAY (Wave 5, Q5): ghost standards on the stamped
    // formation's slots — a filled slot names its job + holder, an
    // empty slot is an open invitation (never a claim on the ground).
    if (templateShown && templateRead) {
      for (const slot of templateRead.slots) {
        const centre = sectionCentre(slot.section, DEFAULT_WORLD_SIZE);
        base.push({
          id: `hive-slot-${slot.section.col}x${slot.section.row}`,
          layer: "alliance",
          lat: centre.lat,
          lon: centre.lon,
          label: slot.standing
            ? t("worldglobe.hiveSlotFilled", "{job} — {name}", { job: slot.jobName, name: slot.standing.ownerName })
            : t("worldglobe.hiveSlotOpen", "Open slot — {job}", { job: slot.jobName }),
          sublabel: sectionId(slot.section),
          color: slot.job === "CORE" ? "#fbbf24" : "#94a3b8",
          icon: "shield",
          priority: 40,
          pulse: false,
          ref: { kind: "hiveSlot" },
        });
      }
    }
    // The picked hive point rides the globe as a pulsing gold marker while
    // the confirmation panel is open.
    if (hiveCandidate) {
      base.push({
        id: "hive-candidate",
        layer: "home",
        lat: hiveCandidate.lat,
        lon: hiveCandidate.lon,
        label: "Hive point",
        sublabel: "Candidate — confirm below",
        color: "#fbbf24",
        icon: "home",
        priority: 101,
        pulse: true,
        ref: { kind: "home" },
      });
    }
    return base;
  }, [state, now, hiveCandidate, templateShown, templateRead]);
  const counts = useMemo(() => countByLayer(markers), [markers]);
  markersRef.current = markers;
  // ORBIT DUST CLOUDS (slice 3): live battles → orbit feeds. Chorus-site
  // battles resolve to their site's globe position; anything else (home
  // defense, PvP) falls back to the home colony position for now.
  const battleFeeds = useMemo(
    () =>
      buildOrbitBattleFeeds(
        state.battles,
        now,
        (b) => defaultBattlePosition(b) ?? currentHomeGlobePosition(state),
      ),
    [state, now],
  );
  battleFeedsRef.current = battleFeeds;
  // WS5: keep the day/night anchor on the CURRENT home position — hive
  // relocation re-anchors the phase on the next sun tick.
  homePosRef.current = currentHomeGlobePosition(state);
  const selected = useMemo(() => markers.find((m) => m.id === selectedId) ?? null, [markers, selectedId]);
  // LOW-ORBIT READOUT data (Hans Nov 29 2026): the panel reads ONLY what
  // the globe's data already carries — the battle feed for the descent's
  // destination, or its marker. No health field exists on either today;
  // the panel omits the row and the seam is flagged in the checkpoint.
  const descentFeed = descentUi?.destination.kind === "battle"
    ? battleFeeds.find((f) => f.id === descentUi.destination.id) ?? null
    : null;
  const descentMarker = descentUi && descentUi.destination.kind !== "battle"
    ? markers.find((m) => m.id === descentUi.destination.id) ?? null
    : null;

  // TAP-TO-FLY LANDING (owner 2026-10-16): an external focus request
  // (chat coordinate chip, typed coordinates) drops a ping at the point;
  // when a marker stands on that ground, its sheet opens — the fly-to
  // landing IS a place, with its actions (launch pad included) in reach.
  // THE ORIGIN LAW guard: this landing is part of consuming a focus —
  // a remount must not replay an already-consumed target's ping or
  // overwrite the restored selection with the old flight's landing.
  const focusLandedNonce = useRef(globeViewStore.focusNonce);
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.nonce === focusLandedNonce.current) return;
    focusLandedNonce.current = focusTarget.nonce;
    // A caller that names its layer (the Chorus alert chip names
    // "chorus") gets that layer standing on landing — the same force-on
    // + persist as openHomeSheet — so the destination is in view even
    // when the player had toggled the layer off.
    if (focusTarget.layer) {
      const layer = focusTarget.layer;
      setLayersOn((prev) => {
        if (prev[layer]) return prev;
        const next = { ...prev, [layer]: true };
        try { localStorage.setItem(LAYER_STORE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
        return next;
      });
    }
    pingRef.current = { lat: focusTarget.lat, lon: focusTarget.lon, startedAt: Date.now() };
    let best: GlobeMarker | null = null;
    let bestD = 2.5; // degrees — a marker "on" the flown-to ground
    for (const m of markers) {
      const d = greatCircleDeg(focusTarget.lat, focusTarget.lon, m.lat, m.lon);
      if (d < bestD) { bestD = d; best = m; }
    }
    if (best) setSelectedId(best.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget?.nonce]);

  const toggleLayer = useCallback((id: GlobeLayerId) => {
    setLayersOn((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try { localStorage.setItem(LAYER_STORE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
    playClick();
  }, []);

  // "Tap to enter" (owner 2026-10-04): the legend's home row promises the
  // colony sheet, so tapping it opens the home detail sheet instead of just
  // toggling. The layer is forced visible so the marker is there to see.
  const openHomeSheet = useCallback(() => {
    setLayersOn((prev) => {
      if (prev.home) return prev;
      const next = { ...prev, home: true };
      try { localStorage.setItem(LAYER_STORE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
    playSelect();
    setSelectedId("home");
    setLinkHint(null);
  }, []);

  // layersOn/selectedId/filters refs for the render loop (avoid re-subscribing)
  const layersOnRef = useRef(layersOn);
  layersOnRef.current = layersOn;
  const gridOnRef = useRef(gridOn);
  gridOnRef.current = gridOn;
  const tiersOnRef = useRef(filters.siteTiers);
  tiersOnRef.current = filters.siteTiers;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  // ---- SOLAR SYSTEM state (Hans, Oct 6 2026) ----
  // The frame loop reads the freshest GameState (probe flights draw as
  // arcs in the system view) and the selected planet; DOM overlays key
  // off `inSystem`, flipped only when the blend crosses dominance.
  const stateRef = useRef(state);
  stateRef.current = state;
  const [selPlanetInternal, setSelPlanetInternal] = useState<string | null>(null);
  const selectedPlanet = onSelectPlanet ? (selectedPlanetId ?? null) : selPlanetInternal;
  const selectedPlanetRef = useRef<string | null>(null);
  selectedPlanetRef.current = selectedPlanet;
  const selectPlanetRef = useRef<(id: string | null) => void>(() => {});
  selectPlanetRef.current = (id: string | null) => {
    if (onSelectPlanet) onSelectPlanet(id);
    else setSelPlanetInternal(id);
  };
  const planetPosRef = useRef(new Map<string, { x: number; y: number; r: number }>());
  const orbitPhaseRef = useRef(0);
  // System fling velocity (Hans Oct 11 2026): a nudge keeps the orbits
  // gliding briefly after the finger lifts.
  const orbitVelRef = useRef(0);
  const sysOpenRef = useRef(false);
  const [inSystem, setInSystem] = useState(false);

  // "Enter <home world>" from the planet sheet: ease the zoom back into
  // the globe. Same render-time nonce pattern as focusTarget.
  const enterAnim = useRef(0);
  if (enterHomeNonce !== undefined && enterHomeNonce !== enterAnim.current) {
    enterAnim.current = enterHomeNonce;
    view.current.targetScale = 1.05;
    lastInteract.current = performance.now();
  }

  // ---- CRADLE ENTRY (Phase 2, slice 10) ----
  // The tap→focus→hover→descend→inside→ascend machine (spec §10). The
  // machine is the decider; the frame loop + gesture handlers feed it
  // events and z-observations. The world canvas never unmounts for any of
  // it — that is the one hard rule of the whole spec.
  const [cradle, setCradle] = useState<CradleEntryContext>(CRADLE_ENTRY_INITIAL);
  const cradleRef = useRef(cradle);
  cradleRef.current = cradle;
  // True while the centering ease belongs to the entry flow (the shared
  // focusAnim also serves dust-cloud + snap-to-site eases — only the
  // cradle's own ease may complete into EASE_DONE).
  const cradleEaseRef = useRef(false);
  // HOVERING hold anchor: pan-away detection measures drift from the
  // centered spin/tilt captured when the ease starts.
  const hoverAnchorRef = useRef<{ spin: number; tilt: number } | null>(null);
  // The one-time "spread to enter" hint pill (max 3 lifetime shows, then
  // never — persisted in localStorage, see cradle-entry.ts).
  const [spreadHint, setSpreadHint] = useState(false);
  // MODULE OVERLAY (slice 11): true while the ?module= URL entry was
  // pushed by us — Close then history.back()s instead of stranding a
  // forward entry, so the back button always means "close the overlay".
  const modulePushedRef = useRef(false);

  // ---- render loop ----
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    reduceMotion.current = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      // GRAPHICS LADDER (spec §9): the DPR read still comes through
      // the ladder, but since the FULL RENDERING ruling (owner,
      // Nov 8 2026) every rung's cap is the device-truth ceiling
      // (2.625) — the ladder trades fx load, never resolution.
      // THE PIXEL BUDGET (owner, Nov 9 2026) binds beneath the
      // ladder: no rung can raise this canvas above the budget, and
      // the top rung spends the full budget.
      dpr = Math.min(
        effectiveDpr(window.devicePixelRatio || 1, resolveGraphicsLevel()),
        budgetScale(w, h),
      );
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    // A quality change in Settings re-caps the canvas immediately.
    const unsubQuality = subscribeGraphicsMode(() => resize());

    // Native non-passive wheel listener so globe zoom doesn't fight page scroll.
    const wheelHandler = (e: WheelEvent) => {
      e.preventDefault();
      lastInteract.current = performance.now();
      // GEV cancelFlight reflex: wheeling kills any cinematic flight.
      flightRef.current = null;
      const v = view.current;
      const zoomingIn = e.deltaY < 0;
      // CRADLE ENTRY: wheel direction feeds the machine like a pinch
      // (desktop gesture-equivalent of spread / pinch-out).
      const ce = cradleRef.current.entry;
      if (ce === "HOVERING" || ce === "FOCUSING") {
        sendCradleRef.current({ type: zoomingIn ? "SPREAD" : "PINCH_OUT" });
      } else if (!zoomingIn && (ce === "INSIDE" || ce === "DESCENDING")) {
        sendCradleRef.current({ type: "PINCH_OUT" });
      } else if (zoomingIn && ce === "ASCENDING") {
        sendCradleRef.current({ type: "SPREAD" });
      }
      // DESCENT DWELL (Hans Nov 29 2026): at the low-orbit rest the wheel
      // speaks to the descent, not the zoom — in = go down through the
      // fog, out = pull back to a free camera.
      if (descentRef.current?.stage === "low-orbit") {
        if (e.deltaY < 0) descentControlRef.current?.continue();
        else if (e.deltaY > 0) descentControlRef.current?.abort();
        return;
      }
      v.targetScale = clampZoomScale(v.targetScale * (e.deltaY < 0 ? 1.12 : 0.89));
    };
    canvas.addEventListener("wheel", wheelHandler, { passive: false });

    // Start baking the single world texture — the frame loop draws patches
    // of it (one land map); it lands a beat after mount, off the frame loop.
    // Race skin: the globe wears the race's homeworld skin (Draconians =
    // the Ashen Wastes volcanic). Null = pure procedural bake.
    ensureWorldTexture(globeSkinFor(state.race));

    // WS5 — the server's first real clock: refresh the player-anchored
    // subsolar point every 60s and whenever the tab regains visibility
    // (a backgrounded PWA can sit on a stale phase for hours). The frame
    // loop reads sunRef each frame — spin/zoom/tilt stay in sync for free.
    const updateSun = () => {
      sunRef.current = anchoredSubsolarPoint(homePosRef.current.lon, new Date());
    };
    updateSun();
    const sunTimer = window.setInterval(updateSun, 60_000);
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      updateSun();
      // CRADLE ENTRY: background/foreground mid-transition → nearest
      // stable band (spec §10: state is recoverable, never stuck).
      const settled = recoverFromBackground(cradleRef.current, view.current.scale);
      if (settled !== cradleRef.current) applyCradleRef.current(settled);
    };
    document.addEventListener("visibilitychange", onVis);

    let raf = 0;
    let last = performance.now();
    let lastLadderTickMs = 0;
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      // FRAME-TIME TELEMETRY (slice 14, spec §9): feed the rolling-window
      // sampler AUTO's rung decisions are driven from — one cheap write.
      recordFrameTime(ms - last);
      // AUTO QUALITY (spec §9, wired 2026-10-13): the sampler was fed for
      // a full day of builds but NOTHING ever called the ladder — a
      // struggling tablet got zero relief, the loop saturated, and taps
      // starved behind seconds-long frames (Hans's globe freeze). The
      // tick is TIME-based (every ~2.5s), never frame-count-based: a
      // frame-counted window stretches exactly when the device is
      // drowning (90 frames at 2fps = 45s per window, relief minutes
      // away — measured in the throttled freeze repro). Three sustained
      // over-budget ticks ≈ 7.5s to the first rung drop at ANY frame
      // rate; a dropped rung re-caps the DPR and the canvas shrinks —
      // graceful degradation, and the loop (rescheduled first, above)
      // can never be killed by a slow frame or a failed bake.
      if (ms - lastLadderTickMs >= 2500) {
        lastLadderTickMs = ms;
        if (autoLadderTick(ms - lastInteract.current)) resize();
      }
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      const v = view.current;

      // smooth zoom
      v.scale += (v.targetScale - v.scale) * Math.min(1, dt * 8);
      // Gentle ambient drift when idle (never while dragging) — ORBIT
      // ONLY. Past TILE_DETAIL_SCALE the player is studying the ground:
      // drift slides the focus across tile cells (L2 cells are 2° wide —
      // a crossing every ~1.25s) faster than bakes can land, so the
      // ground never finishes sharpening under a hands-off reader
      // (measured Oct 13 2026 in the tiledebug watch). A living planet
      // at orbit; a steady map at inspection depth.
      if (!drag.current && !reduceMotion.current && v.scale < TILE_DETAIL_SCALE && ms - lastInteract.current > 5000) {
        v.spin += dt * 1.6;
      }

      // CINEMATIC FLIGHT (GEV): an active flight drives the camera with
      // proper easing — slow start, fast middle, gentle landing. It owns
      // spin, tilt AND scale together (one motion). Never fights a grab:
      // pointerdown/wheel cancels the flight (cancelFlight reflex).
      const flight = flightRef.current;
      if (flight && !drag.current) {
        const step = stepFlight(flight, dt);
        // FLIGHT CLOCK (found defect, Nov 29 2026): stepFlight reads
        // flight.elapsedS but nothing advanced it — every cinematic
        // flight sat at ~0% of its path forever and `done` never fired.
        // The kernel's contract is caller-managed elapsed; manage it.
        flight.elapsedS = Math.min(flight.durationS, flight.elapsedS + dt);
        v.spin = step.pose.spin;
        v.tilt = step.pose.tilt;
        v.scale = step.pose.scale;
        v.targetScale = step.pose.scale;
        lastInteract.current = ms; // keep ambient drift from fighting the flight
        if (step.done) {
          flightRef.current = null;
          // Same completion contract as the legacy focusAnim ease.
          if (cradleEaseRef.current) {
            cradleEaseRef.current = false;
            sendCradleRef.current({ type: "EASE_DONE" });
          }
        }
      }

      // snap-to-site: ease rotation to the focused target (shortest spin
      // path). Never fights a grab — pan/spin/zoom always win.
      // (Skipped while a cinematic flight owns the camera.)
      const f = !flightRef.current ? focusAnim.current : null;
      if (f && !drag.current) {
        const k = Math.min(1, dt * 4);
        v.spin += shortestSpinDelta(v.spin, f.spin) * k;
        v.tilt += (f.tilt - v.tilt) * k;
        lastInteract.current = ms; // keep ambient drift from fighting the ease
        if (Math.abs(shortestSpinDelta(v.spin, f.spin)) < 0.2 && Math.abs(f.tilt - v.tilt) < 0.2) {
          focusAnim.current = null;
          // CRADLE ENTRY: only the entry flow's own ease completes into
          // EASE_DONE (dust-cloud + snap-to-site eases are not ours).
          if (cradleEaseRef.current) {
            cradleEaseRef.current = false;
            sendCradleRef.current({ type: "EASE_DONE" });
          }
        }
      }

      // STAGED DESCENT (Hans Nov 29 2026): while a descent owns the
      // camera it writes the pose outright — cruise fast, descent slow
      // on purpose, low-orbit RESTS (the machine holds the pose until
      // the player speaks), then the cloud pass to the door. A drag
      // breaks the hold (pointer handlers); wheel/pinch speak to it at
      // the rest (continue / pull back).
      const dsc = descentRef.current;
      if (dsc && !drag.current) {
        const step = stepDescent(dsc, dt);
        descentRef.current = step.state;
        v.spin = step.pose.spin;
        v.tilt = step.pose.tilt;
        v.scale = step.pose.scale;
        v.targetScale = step.pose.scale;
        lastInteract.current = ms; // ambient drift never fights the fall
        if (step.stageChanged) publishDescent(step.state);
        if (step.atLowOrbit) setDescentUi(step.state);
        else if (step.state.stage === "door") setDescentUi((u) => (u ? null : u));
      }

      // MOMENTUM (Hans Nov 29 2026): a flicked globe keeps its spin and
      // settles by exact exponential damping — the same feel at any
      // frame rate (camera-inertia.ts). Guards are the shipped fling's:
      // no inertia in the solar system, none once tile detail owns the
      // view, and never while a flight / ease / descent owns the camera.
      const inr = inertiaRef.current;
      if (inr && !drag.current && !flightRef.current && !focusAnim.current && !descentRef.current) {
        if (isSystemDominant(v.scale) || v.scale >= TILE_DETAIL_SCALE) {
          inertiaRef.current = null;
        } else {
          const step = stepInertia(inr, dt);
          inertiaRef.current = step.active ? step.next : null;
          v.spin += step.dSpin;
          v.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, v.tilt + step.dTilt));
          lastInteract.current = ms;
        }
      }

      // CRADLE ENTRY (slice 10): the machine follows the camera.
      // HOVERING holds at the Z1/Z2 boundary — the camera parks, waiting
      // for the spread (or the pan-away / pinch-out that cancels it).
      const ceNow = cradleRef.current.entry;
      if (ceNow === "HOVERING") {
        v.targetScale = Math.min(BAND_Z2 + 0.1, Math.max(BAND_Z2 - 0.1, v.targetScale));
      }
      // z-coherence: programmatic zooms (zoom buttons, recenter) move the
      // camera without gestures — the guards keep machine and camera
      // agreeing so nobody strands between bands.
      const synced = syncWithZoom(cradleRef.current, v.scale);
      if (synced !== cradleRef.current) applyCradleRef.current(synced);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      let cx = w / 2, cy = h / 2;
      let R = Math.min(w, h) * 0.40 * v.scale;
      const time = ms / 1000;

      // BAND INDICATOR (slice 14, spec §3): flip React state only when the
      // band actually changes — the frame loop never re-renders per frame.
      const band = bandForScale(v.scale);
      if (band !== zoomBandRef.current) {
        zoomBandRef.current = band;
        setZoomBand(band);
      }

      // SOLAR SYSTEM LAYER (Hans, Oct 6 2026): one continuous zoom — as
      // scale crosses the back-out band, sysT blends 0→1 and the home
      // planet (this very globe) flies to its orbit slot and shrinks
      // while the sun, orbits and the other worlds fade in around it.
      // System fling: when the finger's off, let the last nudge glide out.
      if (!drag.current && Math.abs(orbitVelRef.current) > 0.00001 && isSystemDominant(v.scale)) {
        orbitPhaseRef.current += orbitVelRef.current;
        orbitVelRef.current *= 0.94;
      }
      // planetScreenPositions is deterministic per instant (system-view.ts).
      const sysT = systemTFromScale(v.scale);
      const sysPositions = sysT > 0
        ? planetScreenPositions({
            homeWorldId: WORLD_CONFIG_PUBLIC.worldId,
            cx, cy,
            maxOrbit: Math.min(w, h) * 0.47,
            minDim: Math.min(w, h),
            nowMs: Date.now(),
            phaseOffset: orbitPhaseRef.current,
          })
        : [];
      if (sysT > 0) {
        const homePt = sysPositions.find((p) => p.isHome);
        if (homePt) {
          cx += (homePt.x - cx) * sysT;
          cy += (homePt.y - cy) * sysT;
          R += (homePt.r - R) * sysT;
        }
        planetPosRef.current.clear();
        for (const p of sysPositions) {
          planetPosRef.current.set(p.serverId, { x: p.x, y: p.y, r: p.r });
        }
        // JUMP GATE (Hans Oct 11 2026): a dead ring at the system's edge —
        // not functional, but tappable. Its sheet is the next saga's door.
        // Fixed angle so it doesn't drift with the planets.
        {
          const w = wrapRef.current?.clientWidth ?? 800;
          const h = wrapRef.current?.clientHeight ?? 600;
          const sunX = w / 2, sunY = h / 2;
          const maxOrbitPx = Math.min(w, h) * 0.47;
          const gateAngle = 2.4; // radians — out past the far planets
          const gateR = maxOrbitPx * 1.18;
          const gx = sunX + Math.cos(gateAngle) * gateR;
          const gy = sunY + Math.sin(gateAngle) * gateR * 0.86;
          planetPosRef.current.set("jump-gate", { x: gx, y: gy, r: 18 });
        }
      }
      // DOM overlays key off system dominance; flip only on the crossing.
      // A globe marker sheet has no meaning out here — close it.
      const sysOpen = sysT > 0.55;
      if (sysOpen !== sysOpenRef.current) {
        sysOpenRef.current = sysOpen;
        setInSystem(sysOpen);
        if (sysOpen && selectedIdRef.current) setSelectedId(null);
        // CRADLE ENTRY: the entry flow is a globe-side affair — backing out
        // to the solar system cancels a pending focus/hover. (The z-driven
        // states can't be out here: pinch-out already walked them to FREE.)
        if (sysOpen) {
          const ce = cradleRef.current.entry;
          if (ce === "FOCUSING" || ce === "HOVERING") {
            sendCradleRef.current({ type: "TAP_ELSEWHERE" });
          }
        }
      }
      // WS5 — real day/night: the sun in view space from the cached
      // player-anchored subsolar point. Per-frame so the terminator tracks
      // spin/zoom/tilt exactly; the subsolar point itself ticks every 60s.
      const sun = sunViewVector(sunRef.current.lat, sunRef.current.lon, v.spin, v.tilt);

      // 1 — starfield (parallax drift with spin)
      ctx.fillStyle = "#02040a";
      ctx.fillRect(0, 0, w, h);
      for (const s of STARS) {
        const sx = (((s.x * w - v.spin * 1.5) % w) + w) % w;
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * s.tw + s.ph));
        ctx.globalAlpha = a * 0.8;
        ctx.fillStyle = "#cfe4ff";
        ctx.beginPath();
        ctx.arc(sx, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // ZOOM-MORPH (Phase 2, slice 2): sphere→plane crossfade over the focus
      // point as z crosses Z1→Z2. morphT 0→1 across the first half-octave
      // of Z2 (zoom-bands). While morphing, the globe group (steps 2–11)
      // renders into a reused offscreen canvas — its many inner
      // globalAlpha assignments can't survive an outer fade, so the frame
      // loop blits it at (1 − morphT) over the planar region tile (baked
      // from the same landmass sprites, first tile LOD). Past the morph
      // the globe group is skipped entirely and the tile IS the world.
      // Fallback: tile bake failure → null → today's direct path at full
      // alpha. ALWAYS something on screen — never a cut, never a black
      // frame.
      // BAKE PUMP (Oct 12 2026): advance the tile bake queue BEFORE the
      // tile need below is evaluated, so a tile requested last frame has
      // had a frame of baking already. Budget is small while the camera
      // moves (flight/drag/easing — frames are spoken for) and larger
      // when it sits still. This pump is the only bake work in the frame:
      // ≤ budgetMs, one tile at a time — never a synchronous chunk.
      const camBusy =
        flightRef.current !== null ||
        drag.current !== null ||
        Math.abs(v.targetScale - v.scale) > 0.002;
      pumpBakeQueue(camBusy ? TILE_BAKE_BUSY_MS : TILE_BAKE_IDLE_MS);

      const morphT = morphTFromScale(v.scale);
      const focusLL = focusLatLon(v.spin, v.tilt);
      let regionTile: RegionTile | null = null;
      if (morphT > 0) {
        // LOD: finer tile levels take over as you descend (L1 at LOW ALT,
        // L2 at GROUND), so the ground keeps resolving instead of
        // stretching one tile forever. HYSTERESIS: tileLevelForScale is
        // sticky — a level is entered at its band edge but only exited
        // 10% below it — so a pinch hovering on a boundary can't flap
        // levels (and restart the crossfade) every frame.
        stickyTileLevel = tileLevelForScale(stickyTileLevel, v.scale);
        const tileLevel = stickyTileLevel;
        tileDebugStatus.scale = v.scale;
        tileDebugStatus.tileLevel = tileLevel;
        try {
          regionTile = ensureRegionTile(focusLL.lat, focusLL.lon, tileLevel);
        } catch {
          regionTile = null;
        }
        if (!regionTile) {
          tileDebugStatus.served = "none";
          tileDebugStatus.servedKey = "";
        }
      }
      trackServedTile(regionTile, ms);
      morphTRef.current = morphT;
      const pastMorph = morphT >= 1 && regionTile !== null;
      const morphing = morphT > 0 && morphT < 1 && regionTile !== null;
      const g: CanvasRenderingContext2D = morphing ? ensureMorphCtx(w, h, dpr) : ctx;
      if (morphing) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
      }
      if (!pastMorph) {
      // 2 — atmosphere glow (behind the sphere)
      const atm = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.32);
      atm.addColorStop(0, "rgba(56,189,248,0.30)");
      atm.addColorStop(0.75, "rgba(56,189,248,0.10)");
      atm.addColorStop(1, "rgba(56,189,248,0)");
      g.fillStyle = atm;
      g.beginPath();
      g.arc(cx, cy, R * 1.32, 0, Math.PI * 2);
      g.fill();

      // 3 — the world disc: ONE continuous landmass (Hans Oct 11 2026 — no
      // ocean, no stacked cutouts). The single world texture, composited as
      // projected patches into an offscreen disc at alpha 1 (same-texture
      // overdraw is invisible), then limb-masked and blitted. Per-patch
      // alpha telegraphed the patch grid as block seams — never again.
      const tex = ensureWorldTexture(globeSkinFor(state.race));
      if (tex) {
        const D = Math.ceil(R * 2);
        const dg = ensureDiscCtx(D);
        if (dg && discCanvas) {
          const dc = D / 2;
          // PAINT DIET (Oct 24 2026, freeze-hunt census): the composite
          // below is ~250 texture-patch blits + a full-disc mask, and it
          // re-ran on EVERY rAF frame — the census keyed it at 88% of
          // all canvas blits on an idle World page (~7,500 blits/s,
          // ~35 Mpx/s, main thread longtask-blocked ~20-40% at desktop
          // scale; on a phone budget this is the hard-freeze class).
          // The composite's inputs change slowly: texture content
          // (serial), backing size, and pose. Cache the composited disc
          // and recomposite only when the pose crosses a sub-pixel
          // quantum cell (discPoseQuantumDeg) or the content/backing
          // changes; every other frame just blits the cached disc.
          // The composite is drawn at the QUANTIZED pose so the cache
          // content matches its key; every overlay below (ice caps,
          // graticule, night, lights, rim, markers) still draws with
          // the live pose each frame — the player sees the same art
          // and the same motion, the disc texture stepping by less
          // than a pixel at a time under the idle drift.
          const cacheKey = discCacheKeyFor(worldTextureSerial, discCanvas.width, v.spin, v.tilt, R);
          if (cacheKey !== discCacheKey) {
            discCacheKey = cacheKey;
            const qp = discQuantizedPose(v.spin, v.tilt, R);
            // Virtual disc units -> bounded backing (see ensureDiscCtx):
            // every draw below (clear, patches, limb mask) is in D units.
            dg.setTransform(discScale, 0, 0, discScale, 0, 0);
            dg.clearRect(0, 0, D, D);
            dg.fillStyle = "#3d5a3f"; // land-colored base under the patches
            dg.fillRect(0, 0, D, D);
            const cols = WORLD_PATCH_COLS, rows = WORLD_PATCH_ROWS;
            const pw = tex.width / cols, ph = tex.height / rows;
            const patchAng = (360 / cols) * (Math.PI / 180);
            for (let r = 0; r < rows; r++) {
              const lat = 90 - (r + 0.5) * (180 / rows);
              for (let c = 0; c < cols; c++) {
                const lon = -180 + (c + 0.5) * (360 / cols);
                const p = projectGlobe(lat, lon, qp.spin, qp.tilt);
                if (!p.visible) continue;
                // Exactly 1.0x the projected size, width corrected by cos(lat)
                // for uniform texel density. Oversizing stretches content and
                // shifts it, drawing a hard edge at every patch boundary.
                const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
                const sPxW = patchAng * R * cosLat;
                const sPxH = patchAng * R;
                dg.drawImage(
                  tex, c * pw, r * ph, pw, ph,
                  dc + p.x * R - sPxW / 2,
                  dc + p.y * R - sPxH / 2,
                  sPxW,
                  sPxH,
                );
              }
            }
            // Limb mask — soft planetary edge.
            dg.globalCompositeOperation = "destination-in";
            const mask = dg.createRadialGradient(dc, dc, dc * 0.7, dc, dc, dc);
            mask.addColorStop(0, "rgba(0,0,0,1)");
            mask.addColorStop(0.8, "rgba(0,0,0,1)");
            mask.addColorStop(1, "rgba(0,0,0,0)");
            dg.fillStyle = mask;
            dg.fillRect(0, 0, D, D);
            dg.globalCompositeOperation = "source-over";
          }
          g.drawImage(discCanvas, cx - dc, cy - dc, D, D);
        }
      } else {
        // Texture still baking — land-colored disc holds the frame.
        g.save();
        g.beginPath();
        g.arc(cx, cy, R, 0, Math.PI * 2);
        g.fillStyle = "#3d5a3f";
        g.fill();
        g.restore();
      }

      // 5 — ice caps
      for (const capLat of [78, -78]) {
        const p = projectGlobe(capLat, 0, v.spin, v.tilt);
        if (!p.visible) continue;
        const rPx = (15 * Math.PI) / 180 * R;
        const g2 = g.createRadialGradient(cx + p.x * R, cy + p.y * R, 0, cx + p.x * R, cy + p.y * R, rPx);
        g2.addColorStop(0, `rgba(226,240,250,${0.85 * p.z})`);
        g2.addColorStop(1, "rgba(226,240,250,0)");
        g.fillStyle = g2;
        g.beginPath();
        g.arc(cx + p.x * R, cy + p.y * R, rPx, 0, Math.PI * 2);
        g.fill();
      }

      // 6 — graticule
      g.strokeStyle = "rgba(148,163,184,0.10)";
      g.lineWidth = 1;
      for (let lon = -180; lon < 180; lon += 30) {
        g.beginPath();
        let pen = false;
        for (let lat = -90; lat <= 90; lat += 6) {
          const p = projectGlobe(lat, lon, v.spin, v.tilt);
          if (!p.visible) { pen = false; continue; }
          const x = cx + p.x * R, y = cy + p.y * R;
          if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y);
        }
        g.stroke();
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        g.beginPath();
        let pen = false;
        for (let lon = -180; lon <= 180; lon += 6) {
          const p = projectGlobe(lat, lon, v.spin, v.tilt);
          if (!p.visible) { pen = false; continue; }
          const x = cx + p.x * R, y = cy + p.y * R;
          if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y);
        }
        g.stroke();
      }

      // 7 — REAL terminator shading (WS5, GLOBE WAVE 3): the night cap is the
      // disk region on the far side of the subsolar point, traced exactly in
      // view space so it survives spin/zoom/tilt. Two fills: a soft twilight
      // band (slightly expanded, low alpha) + the full night (same peak
      // darkness as the old static gradient: rgba(2,6,14,0.55)).
      const nightKind = traceNightPath(g, sun, cx, cy, R);
      if (nightKind === "full") {
        g.fillStyle = "rgba(2,6,14,0.55)";
        g.fillRect(cx - R, cy - R, R * 2, R * 2);
      } else if (nightKind === "partial") {
        g.save();
        g.translate(cx, cy);
        g.scale(1.045, 1.045);
        g.translate(-cx, -cy);
        g.fillStyle = "rgba(2,6,14,0.20)";
        g.fill();
        g.restore();
        g.fillStyle = "rgba(2,6,14,0.55)";
        g.fill();
      }
      g.restore();

      // 8 — city lights, drawn AFTER the night shading so they shine through
      // the dark (WS5). Invisible by day, brighter the deeper the night —
      // the cheap win the night side deserves. Re-clips to the disk.
      g.save();
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.clip();
      g.globalCompositeOperation = "lighter";
      for (const L of CITY_LIGHTS) {
        const p = projectGlobe(L.lat, L.lon, v.spin, v.tilt);
        if (!p.visible) continue;
        const nf = nightFactor(p.x, p.y, p.z, sun.x, sun.y, sun.z);
        if (nf < 0.03) continue;
        g.globalAlpha = 0.25 + 0.75 * nf;
        g.fillStyle = "#fcd34d";
        const s = 1.2 + 1.4 * nf;
        g.fillRect(cx + p.x * R - s / 2, cy + p.y * R - s / 2, s, s);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.restore();

      // 9 — rim light (the POP)
      g.save();
      g.strokeStyle = "rgba(125,211,252,0.55)";
      g.lineWidth = 2.5;
      g.shadowBlur = 14;
      g.shadowColor = "#38bdf8";
      g.beginPath();
      g.arc(cx, cy, R - 1, Math.PI * 0.55, Math.PI * 1.45);
      g.stroke();
      g.restore();

      // 10 — satellite orbit ring (globe furniture — parks once the sky opens)
      if (layersOnRef.current.satellites && sysT < 0.5) {
        g.save();
        g.translate(cx, cy);
        g.rotate(-0.32);
        g.strokeStyle = "rgba(56,189,248,0.25)";
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(0, 0, R * 1.5, R * 1.5 * 0.36, 0, 0, Math.PI * 2);
        g.stroke();
        for (let i = 0; i < 4; i++) {
          const a = time * 0.12 + (i * Math.PI) / 2;
          const ex = Math.cos(a) * R * 1.5;
          const ey = Math.sin(a) * R * 1.5 * 0.36;
          const blink = 0.5 + 0.5 * Math.sin(time * 3 + i * 2);
          // Zero-dots audit (WS3): orbit riders are SATELLITES — the dish
          // glyph, not plain dots. Same silhouette as the satellites-layer
          // markers and the legend row (shape, not color).
          const satSpr = iconSprite("satellite", "#7dd3fc");
          const satSize = 16;
          g.globalAlpha = 0.5 + 0.5 * blink;
          g.drawImage(satSpr, ex - satSize / 2, ey - satSize / 2, satSize, satSize);
        }
        g.globalAlpha = 1;
        g.restore();
      }

      // 10b — COORDINATE GRID (owner 2026-10-16): the X/Y graticule over
      // the disc, under the markers. X lines every 30° of longitude,
      // Y lines every 30° of latitude; the equator (Y 90) and the prime
      // meridian (X 180) ride brighter — the two axes every coordinate
      // in chat is read against. Fades out with the sphere→plane morph
      // like the dust markers do.
      if (gridOnRef.current && morphT < 0.5) {
        const gridAlpha = 1 - morphT * 2;
        const drawPath = (pts: Array<{ x: number; y: number; visible: boolean }>, alpha: number) => {
          g.save();
          g.globalAlpha = alpha * gridAlpha;
          g.strokeStyle = "#93c5fd";
          g.lineWidth = 1;
          g.beginPath();
          let pen = false;
          for (const p of pts) {
            if (!p.visible) { pen = false; continue; }
            const sx = cx + p.x * R, sy = cy + p.y * R;
            if (!pen) { g.moveTo(sx, sy); pen = true; } else g.lineTo(sx, sy);
          }
          g.stroke();
          g.restore();
        };
        const lonLine = (lon: number, alpha: number) => {
          const pts = [];
          for (let lat = -84; lat <= 84; lat += 3) pts.push(projectGlobe(lat, lon, v.spin, v.tilt));
          drawPath(pts, alpha);
        };
        const latLine = (lat: number, alpha: number) => {
          const pts = [];
          for (let lon = -180; lon <= 180; lon += 3) pts.push(projectGlobe(lat, lon, v.spin, v.tilt));
          drawPath(pts, alpha);
        };
        for (let gx = 0; gx < 360; gx += 30) lonLine(gx - 180, gx === 180 ? 0.3 : 0.13);
        for (let gy = 30; gy < 180; gy += 30) latLine(90 - gy, gy === 90 ? 0.3 : 0.13);
        // Axis labels: X values where their meridian crosses the equator,
        // Y values where their parallel crosses the facing meridian.
        const facing = focusLatLon(v.spin, v.tilt);
        g.save();
        g.globalAlpha = 0.75 * gridAlpha;
        g.font = "600 9px system-ui, sans-serif";
        g.fillStyle = "#bfdbfe";
        g.textAlign = "center";
        for (let gx = 0; gx < 360; gx += 30) {
          const p = projectGlobe(0, gx - 180, v.spin, v.tilt);
          if (p.visible) g.fillText(String(gx), cx + p.x * R, cy + p.y * R - 3);
        }
        for (let gy = 30; gy < 180; gy += 30) {
          if (gy === 90) continue; // the equator carries the X labels
          const p = projectGlobe(90 - gy, facing.lon, v.spin, v.tilt);
          if (p.visible) g.fillText(String(gy), cx + p.x * R + 10, cy + p.y * R + 3);
        }
        // View-center readout — where the camera is looking, in the
        // numbers chat speaks.
        const center = formatCoords(facing.lat, facing.lon);
        g.font = "600 11px system-ui, sans-serif";
        const tw = g.measureText(center).width;
        roundRectPath(g, cx - tw / 2 - 7, h - 30, tw + 14, 20, 10);
        g.fillStyle = "rgba(2,6,14,0.72)";
        g.fill();
        g.fillStyle = "#bfdbfe";
        g.textBaseline = "middle";
        g.fillText(center, cx, h - 19);
        g.restore();
      }

      // 10b — CLOUD DECK (Hans Nov 29 2026): the fog of war's face. Cloud
      // cover sits over ground the player can't see into; watched/held
      // ground reads clear (cloud-deck.ts carries the law, cloudCoversNow
      // the watched set). Drawn UNDER the markers: markers are what the
      // commander knows — the clouds hide the ground itself, not his
      // knowledge of it.
      {
        const deckA = cloudDeckAlpha(v.scale);
        if (deckA > 0.003) {
          const covers = cloudCoversNow();
          for (let i = 0; i < CLOUD_BLOBS.length; i++) {
            const b = CLOUD_BLOBS[i];
            const a = deckA * covers[i] * 0.85;
            if (a < 0.01) continue;
            const p = projectGlobe(b.lat, b.lon, v.spin, v.tilt);
            if (!p.visible) continue;
            const r = Math.max(6, R * Math.sin((b.rDeg * Math.PI) / 180) * (0.55 + 0.45 * p.z));
            g.globalAlpha = a;
            g.drawImage(cloudSprite(b.shade), cx + p.x * R - r, cy + p.y * R - r, r * 2, r * 2);
          }
          g.globalAlpha = 1;
        }
      }

      // 11 — markers
      const projected: ScreenMarker[] = [];
      // WS5: night factor in view space per marker, keyed by marker object
      // (declutter keeps the same references, so this survives it). The
      // markers sit IN the world, so the night side dims them slightly —
      // they stay readable; they're UI. Hit-testing untouched.
      const nightByMarker = new Map<GlobeMarker, number>();
      for (const m of markersRef.current) {
        if (!layersOnRef.current[m.layer]) continue;
        // WS7: tier filter — T1/T2/T3 world-site markers gate independently
        // of the layer toggle.
        if (m.layer === "sites" && m.ref.kind === "site" && !tiersOnRef.current[m.ref.tier]) continue;
        const p = projectGlobe(m.lat, m.lon, v.spin, v.tilt);
        if (!p.visible) continue;
        nightByMarker.set(m, nightFactor(p.x, p.y, p.z, sun.x, sun.y, sun.z));
        projected.push({ marker: m, sx: cx + p.x * R, sy: cy + p.y * R });
      }
      // SATELLITE COVERAGE (owner 2026-10-14 — "our satellites are not even
      // being seen anymore"): satellites park 5–9° from their sites at the
      // LOWEST declutter priority in the set (30), so in the shared pool
      // their own sites (55+) culled them wherever projection squeezed the
      // gap under MIN_DIST_PX — most of the disc, most of the time. The
      // coverage layer is a FIELD, not competing pins: satellites declutter
      // only against each other (tighter radius) and draw first, under the
      // pins they watch.
      const shown = [
        ...declutterMarkers(projected.filter((p) => p.marker.ref.kind === "satellite"), 14),
        ...declutterMarkers(projected.filter((p) => p.marker.ref.kind !== "satellite"), MIN_DIST_PX),
      ];
      screenPos.current.clear();
      // SOLAR SYSTEM: globe markers fade as the sky opens and are gone
      // (and untappable — screenPos stays empty) once the system rules.
      const markerVis = sysT <= 0.25 ? 1 : sysT >= 0.8 ? 0 : 1 - (sysT - 0.25) / 0.55;
      for (const s of shown) {
        if (markerVis <= 0) break;
        const m = s.marker;
        const isSel = m.id === selectedIdRef.current;
        const base = isSel ? 15 : 10;
        // WS5: night-side dim (subtle — readability wins).
        g.globalAlpha = (1 - 0.3 * (nightByMarker.get(m) ?? 0)) * markerVis;
        const isSatellite = m.ref.kind === "satellite";
        // Satellite dishes carry their own dark underlay in the baked
        // sprite — the soft glow halo swamped the dish into a plain dot,
        // so satellites skip it (zero-dots rule).
        if (!isSatellite) {
          const spr = glowSprite(m.color);
          const sprSize = base * 3.2;
          g.drawImage(spr, s.sx - sprSize / 2, s.sy - sprSize / 2, sprSize, sprSize);
        }
        // WS2: the marker ICON — shape carries the meaning, not the color.
        // One pre-baked sprite blit; 20px+ hit targets preserved below.
        // WS-A: the arena renders as the full stadium sprite, not a dot-icon.
        // CHORUS HEART (Hans Oct 11 2026): same treatment — a fortress skin,
        // not a dot. Globally used, globally visible.
        // BEACHHEAD (owner Oct 15 2026): arena scale too — a lit stronghold
        // sprite with a permanent pulse and nameplate, never the old
        // 20px banner chip ("just a little flag" is banned).
        const isArena = m.ref.kind === "arena";
        const isHeart = m.ref.kind === "chorus";
        const isBeachhead = m.ref.kind === "beachhead";
        const icon = isArena ? arenaSprite(m.color)
          : isHeart ? chorusHeartSprite()
          : isBeachhead ? beachheadSprite(m.color)
          : iconSprite(m.icon, m.color);
        const iconSize = isArena
          ? (isSel ? ARENA_MARKER_SIZE.selected : ARENA_MARKER_SIZE.normal)
          : isHeart
            ? (isSel ? 68 : 52)
          : isBeachhead
            ? (isSel ? BEACHHEAD_MARKER_SIZE.selected : BEACHHEAD_MARKER_SIZE.normal)
          : isSatellite
            ? (isSel ? 30 : 24)
            : (isSel ? 26 : 20);
        g.drawImage(icon, s.sx - iconSize / 2, s.sy - iconSize / 2, iconSize, iconSize);
        g.globalAlpha = markerVis; // pulse ring + label fade with the markers
        // pulse ring for raids, the selected marker — and the beachhead,
        // which pulses permanently: the landing is alive, everybody sees it.
        if (m.pulse || isSel || isBeachhead) {
          const pr = base + 5 + 4 * Math.sin(time * 4);
          g.strokeStyle = m.color + "cc";
          g.lineWidth = 1.6;
          g.beginPath();
          g.arc(s.sx, s.sy, Math.max(4, pr), 0, Math.PI * 2);
          g.stroke();
        }
        // TOUCH FLOOR (Button Law): every marker's hit disc is at least
        // 44px across — home set the precedent (spec §10), the dust clouds
        // and planets already floored at 22px radius, and plain site
        // markers sat at 40px across until the 2026-10-19 sweep.
        // GLYPH COVER (flow red 2.8, 2026-10-22): the disc must also cover
        // the DRAWN sprite — the arena and the Chorus heart blit at
        // 52–68px across, so a 22px disc left the sprite's outer half
        // dead to taps a player could see land. Disc = max(44px floor,
        // glyph half-size + slack, the beachhead's standing 32).
        const floorR = Math.max(22, base + 8);
        const hitR = Math.max(floorR, iconSize / 2 + 4, isBeachhead ? 32 : 0);
        screenPos.current.set(m.id, { x: s.sx, y: s.sy, r: hitR });
        // label pill for the selected marker
        if (isSel) {
          g.font = "600 11px system-ui, sans-serif";
          const tw = g.measureText(m.label).width;
          const px = Math.min(Math.max(s.sx, tw / 2 + 12), w - tw / 2 - 12);
          const py = Math.max(26, s.sy - 34);
          roundRectPath(g, px - tw / 2 - 8, py - 14, tw + 16, 24, 12);
          g.fillStyle = "rgba(2,6,14,0.85)";
          g.fill();
          g.strokeStyle = m.color;
          g.lineWidth = 1;
          g.stroke();
          g.fillStyle = "#fff";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(m.label, px, py - 1);
        }
        // The beachhead's nameplate is permanent (not selection-only):
        // the landing is a named place on the world, readable at a glance.
        if (isBeachhead && !isSel) {
          g.font = "600 11px system-ui, sans-serif";
          const tw = g.measureText(m.label).width;
          const px = Math.min(Math.max(s.sx, tw / 2 + 12), w - tw / 2 - 12);
          const py = Math.min(h - 16, s.sy + iconSize / 2 + 16);
          roundRectPath(g, px - tw / 2 - 8, py - 11, tw + 16, 20, 10);
          g.fillStyle = "rgba(2,6,14,0.82)";
          g.fill();
          g.strokeStyle = m.color + "aa";
          g.lineWidth = 1;
          g.stroke();
          g.fillStyle = "#fde68a";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(m.label, px, py);
        }
      }

      // TEST HOOK (StarMap __planets precedent): the live marker hit
      // positions ride the canvas element so driven checks can aim at a
      // marker the way a player's eye does, instead of sampling blind
      // fractions of the disc. Read-only; no behavior change.
      (canvas as unknown as { __markers?: typeof screenPos.current }).__markers = screenPos.current;

      // FOCUS PING (owner 2026-10-16): a raw-coordinate landing (chat
      // chip / typed coords) draws an expanding ring + crosshair for a
      // few seconds — the visual half of tap-to-fly; the camera flight
      // is the other half, and each carries the arrival alone.
      const ping = pingRef.current;
      if (ping && markerVis > 0) {
        const ageMs = Date.now() - ping.startedAt;
        if (ageMs > 3200) {
          pingRef.current = null;
        } else {
          const pp = projectGlobe(ping.lat, ping.lon, v.spin, v.tilt);
          if (pp.visible) {
            const px = cx + pp.x * R, py = cy + pp.y * R;
            const frac = (ageMs % 1100) / 1100;
            g.save();
            g.globalAlpha = (1 - frac) * 0.9 * markerVis;
            g.strokeStyle = "#7dd3fc";
            g.lineWidth = 2.5;
            g.beginPath();
            g.arc(px, py, 8 + frac * 30, 0, Math.PI * 2);
            g.stroke();
            g.globalAlpha = 0.9 * markerVis;
            g.beginPath();
            g.arc(px, py, 3.5, 0, Math.PI * 2);
            g.fillStyle = "#7dd3fc";
            g.fill();
            g.restore();
          }
        }
      }

      // 11b — ORBIT DUST-CLOUD MARKERS (Phase 2, slice 3): live battles as
      // dust clouds on the surface at Z1. View-space, over the globe, under
      // nothing — they ARE the orbit read. Intensity from existing engine
      // feeds; churn via noise-offset drift (no sprite frames). They thin
      // as the sphere→plane morph runs (alpha → 0 by morphT 0.5) and are
      // gone past it — the Z2 sigils take over in a later slice.
      if (morphT < 0.5) {
        dustHitsRef.current = drawOrbitBattleMarkers(
          g,
          battleFeedsRef.current,
          (lat, lon) => {
            const p = projectGlobe(lat, lon, v.spin, v.tilt);
            return p.visible
              ? { x: cx + p.x * R, y: cy + p.y * R, visible: true }
              : { x: 0, y: 0, visible: false };
          },
          { globeR: R, time, alpha: 1 - morphT * 2 },
        );
      } else {
        dustHitsRef.current = [];
      }
      } // end if (!pastMorph) — the globe group is skipped past the morph

      // ZOOM-MORPH composite (slice 2): the planar region tile under the
      // fading globe. Tile alpha = morphT; the offscreen globe group blits
      // at (1 − morphT) over it. At morphT = 0 regionTile is null and this
      // block never runs — today's path is untouched. The starfield behind
      // stays put, so there is never an empty or black frame.
      // LOD CROSSFADE (Oct 12 2026): while a fresher tile is still fading
      // in, the previous tile draws UNDER it at full base alpha — the
      // screen never shows a hole, a half-baked tile, or a hard cut; it
      // shows the ground sharpening.
      if (regionTile) {
        const baseAlpha = morphT >= 1 ? 1 : morphT;
        const drawTile = (tile: RegionTile, alpha: number) => {
          const ppdDraw = R / 90; // screen px per degree at the focus point
          const s = ppdDraw / tile.ppd;
          const size = tile.tilePx * s;
          const cosLat = Math.cos((focusLL.lat * Math.PI) / 180);
          const dLon = wrapLon180(tile.qLon - focusLL.lon);
          const tcx = cx + dLon * cosLat * ppdDraw;
          const tcy = cy + (tile.qLat - focusLL.lat) * ppdDraw;
          ctx.globalAlpha = alpha;
          ctx.drawImage(tile.canvas, tcx - size / 2, tcy - size / 2, size, size);
        };
        ctx.save();
        const fade = lodFadeUnderlay(regionTile, ms);
        if (fade) {
          drawTile(fade.under, baseAlpha);
          drawTile(regionTile, baseAlpha * fade.fadeT);
        } else {
          drawTile(regionTile, baseAlpha);
        }
        ctx.restore();
        if (morphing && morphCanvas) {
          ctx.save();
          ctx.globalAlpha = 1 - morphT;
          ctx.drawImage(morphCanvas, 0, 0, w, h);
          ctx.restore();
        }
      }

      // 11c-pre — CLOUD DECK, region face (Hans Nov 29 2026): the same
      // fog-of-war deck on the flat map, crossfading with the morph. The
      // descent's low-orbit rest and the whole cloud pass live at these
      // scales — the deck the player falls through is THIS one.
      if (morphT > 0) {
        const deckA = cloudDeckAlpha(v.scale) * morphT;
        if (deckA > 0.003) {
          const covers = cloudCoversNow();
          const ppdDeck = R / 90;
          const cosLatDeck = Math.cos((focusLL.lat * Math.PI) / 180);
          ctx.save();
          for (let i = 0; i < CLOUD_BLOBS.length; i++) {
            const b = CLOUD_BLOBS[i];
            const a = deckA * covers[i] * 0.85;
            if (a < 0.01) continue;
            const dx = wrapLon180(b.lon - focusLL.lon) * cosLatDeck * ppdDeck;
            const dy = (b.lat - focusLL.lat) * ppdDeck;
            const r = Math.max(8, b.rDeg * ppdDeck);
            if (dx < -r || dx > w + r || dy < -r || dy > h + r) continue;
            ctx.globalAlpha = a;
            ctx.drawImage(cloudSprite(b.shade), cx + dx - r, cy + dy - r, r * 2, r * 2);
          }
          ctx.restore();
        }
      }

      // 11c — COLONY SKINS (Hans, Oct 11 2026): LOD settlement art on the
      // flat map. The globe icon markers fade with the morph; these fade in
      // to replace them — far (Z2) → near (Z3) → ground (Z4). Each skin is a
      // pre-baked sprite drawn at a constant WORLD size (3°) so it scales
      // with the zoom like the terrain does. Culled to the viewport.
      const skinLOD = colonySkinLODForScale(v.scale);
      if (skinLOD && morphT >= 0.4 && sysT < 0.5) {
        const skinAlpha = Math.min(1, Math.max(0, (morphT - 0.4) / 0.3));
        const ppdDraw = R / 90;
        const cosLat = Math.max(0.2, Math.cos((focusLL.lat * Math.PI) / 180));
        const homeRace = stateRef.current.race ?? "unknown";
        // Home on top: draw others first.
        const colonyMarkers = markersRef.current.filter(
          (m) =>
            (m.ref.kind === "colony" || m.ref.kind === "home") &&
            layersOnRef.current[m.layer],
        );
        colonyMarkers.sort((a, b) =>
          a.ref.kind === "home" ? 1 : b.ref.kind === "home" ? -1 : 0,
        );
        for (const m of colonyMarkers) {
          const dx = wrapLon180(m.lon - focusLL.lon) * cosLat * ppdDraw;
          const dy = (m.lat - focusLL.lat) * ppdDraw;
          const sx = cx + dx;
          const sy = cy + dy;
          const size = Math.max(30, Math.min(420, COLONY_SKIN_DEGREES * ppdDraw));
          if (sx < -size || sx > w + size || sy < -size || sy > h + size) continue;
          const isHome = m.ref.kind === "home";
          const race =
            m.ref.kind === "colony" ? (m.ref.colony.race ?? "unknown") : homeRace;
          let status: ColonySkinStatus = "active";
          if (m.ref.kind === "colony") {
            const st = m.ref.colony.status;
            status = st === "husk" ? "husk" : st === "abandoned" ? "abandoned" : "active";
          }
          const spr = colonySkinSprite({ race, status, isHome, lod: skinLOD });
          ctx.save();
          ctx.globalAlpha = skinAlpha;
          ctx.drawImage(spr, sx - size / 2, sy - size / 2, size, size);
          ctx.restore();
          // Record for tap hit-testing — skins are clickable at any altitude.
          skinScreenPos.current.set(m.id, { x: sx, y: sy, r: size / 2 });
          // Selected colony: name pill (mirrors the globe marker label).
          if (m.id === selectedIdRef.current) {
            ctx.save();
            ctx.globalAlpha = skinAlpha;
            ctx.font = "600 11px system-ui, sans-serif";
            const tw = ctx.measureText(m.label).width;
            const px = Math.min(Math.max(sx, tw / 2 + 12), w - tw / 2 - 12);
            const py = Math.max(26, sy - size / 2 - 22);
            roundRectPath(ctx, px - tw / 2 - 8, py - 14, tw + 16, 24, 12);
            ctx.fillStyle = "rgba(2,6,14,0.85)";
            ctx.fill();
            ctx.strokeStyle = m.color;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = "#fff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(m.label, px, py - 1);
            ctx.restore();
          }
        }
      }

      // 11d — CLOUD PASS WASH (Hans Nov 29 2026): inside the deck the
      // whole frame fogs over — the handoff at the bottom of the fall
      // happens in this white, so the eye never catches the seam where
      // the ground view takes over. cloudPassWash is 0 outside the deck
      // band (scales 9.5–14), so this costs nothing elsewhere.
      {
        const wash = cloudPassWash(v.scale);
        if (wash > 0.003) {
          ctx.fillStyle = `rgba(228,233,240,${wash.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // 12 — SOLAR SYSTEM layer (Hans, Oct 6 2026): sun, orbit rings,
      // foreign planets, probe flights. Alpha = sysT throughout, so the
      // sky cross-fades in as you back out. Labels declutter like the
      // globe's: names ride only when the system is mostly present; the
      // selected planet always speaks. The home globe itself was drawn
      // above (steps 2–11) at its interpolated orbit position.
      if (sysT > 0.001) {
        const sunX = w / 2, sunY = h / 2;
        const maxOrbitPx = Math.min(w, h) * 0.47;
        const defById = new Map(
          buildPlanets(WORLD_CONFIG_PUBLIC.worldId).map((d) => [d.id, d]),
        );
        const selId = selectedPlanetRef.current;

        // Orbit rings (home's ring runs warm).
        ctx.save();
        for (const p of sysPositions) {
          ctx.strokeStyle = p.isHome
            ? `rgba(251,191,36,${0.32 * sysT})`
            : `rgba(148,163,184,${0.15 * sysT})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(
            sunX, sunY,
            p.orbitFactor * maxOrbitPx, p.orbitFactor * maxOrbitPx * 0.86,
            0, 0, Math.PI * 2,
          );
          ctx.stroke();
        }
        ctx.restore();

        // The sun — layered light, gentle pulse. Core, corona, halo:
        // never a flat yellow circle.
        const sunR = Math.min(w, h) * 0.045 * (1 + 0.03 * Math.sin(time * 0.8));
        const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 5.2);
        halo.addColorStop(0, `rgba(255,214,120,${0.50 * sysT})`);
        halo.addColorStop(0.35, `rgba(255,160,60,${0.15 * sysT})`);
        halo.addColorStop(1, "rgba(255,140,40,0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 5.2, 0, Math.PI * 2);
        ctx.fill();
        const corona = ctx.createRadialGradient(
          sunX - sunR * 0.2, sunY - sunR * 0.2, sunR * 0.1, sunX, sunY, sunR * 1.7,
        );
        corona.addColorStop(0, `rgba(255,246,214,${0.95 * sysT})`);
        corona.addColorStop(0.55, `rgba(255,196,86,${0.72 * sysT})`);
        corona.addColorStop(1, `rgba(255,140,40,${0.22 * sysT})`);
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255,252,240,${sysT})`;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 0.72, 0, Math.PI * 2);
        ctx.fill();

        // Probe flights — dashed arcs from home to their target, a lit
        // dot riding the curve; at the target it pulses until collected.
        const homePos = sysPositions.find((p) => p.isHome);
        const flights = stateRef.current.worldMap?.inflight ?? [];
        if (homePos) {
          for (const pr of flights) {
            if (pr.status !== "inflight") continue;
            const tp = sysPositions.find((p) => p.serverId === pr.targetServerId);
            if (!tp) continue;
            const span = Math.max(1, pr.returnsAt - pr.launchedAt);
            const prog = Math.min(1, Math.max(0, (Date.now() - pr.launchedAt) / span));
            const mx = (homePos.x + tp.x) / 2, my = (homePos.y + tp.y) / 2;
            const ox = mx - sunX, oy = my - sunY;
            const ol = Math.hypot(ox, oy) || 1;
            const bow = Math.hypot(tp.x - homePos.x, tp.y - homePos.y) * 0.22;
            const qx = mx + (ox / ol) * bow, qy = my + (oy / ol) * bow;
            ctx.save();
            ctx.strokeStyle = `rgba(103,232,249,${0.6 * sysT})`;
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.moveTo(homePos.x, homePos.y);
            ctx.quadraticCurveTo(qx, qy, tp.x, tp.y);
            ctx.stroke();
            ctx.setLineDash([]);
            const u = 1 - prog;
            const ix = u * u * homePos.x + 2 * u * prog * qx + prog * prog * tp.x;
            const iy = u * u * homePos.y + 2 * u * prog * qy + prog * prog * tp.y;
            const pulse = prog >= 1 ? 1 + 0.35 * Math.sin(time * 5) : 1;
            ctx.fillStyle = `rgba(165,243,252,${sysT})`;
            ctx.shadowBlur = 8;
            ctx.shadowColor = "#22d3ee";
            ctx.beginPath();
            ctx.arc(ix, iy, 2.6 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // MY CROSSINGS (owner, Nov 13 2026 — "I don't see my ship
        // crossing over to the Nephilim planet — like a probe does"):
        // the probe's own visual language, in amber — the same dashed
        // arc, ridden not by a survey dot but by a ship mark on the
        // curve's tangent. One shared read (game/crossings.ts) feeds
        // this and the shell's transit line: solo flight, raid
        // parties out and home, rally jumps.
        for (const cx of crossingsOf(stateRef.current, Date.now())) {
          const fp = sysPositions.find((p) => p.serverId === cx.fromWorldId);
          const tp2 = sysPositions.find((p) => p.serverId === cx.toWorldId);
          if (!fp || !tp2 || fp === tp2) continue;
          const prog = cx.progress;
          const mx = (fp.x + tp2.x) / 2, my = (fp.y + tp2.y) / 2;
          const ox = mx - sunX, oy = my - sunY;
          const ol = Math.hypot(ox, oy) || 1;
          const bow = Math.hypot(tp2.x - fp.x, tp2.y - fp.y) * 0.22;
          const qx = mx + (ox / ol) * bow, qy = my + (oy / ol) * bow;
          ctx.save();
          ctx.strokeStyle = `rgba(251,191,36,${0.65 * sysT})`;
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.moveTo(fp.x, fp.y);
          ctx.quadraticCurveTo(qx, qy, tp2.x, tp2.y);
          ctx.stroke();
          ctx.setLineDash([]);
          const u = 1 - prog;
          const ix = u * u * fp.x + 2 * u * prog * qx + prog * prog * tp2.x;
          const iy = u * u * fp.y + 2 * u * prog * qy + prog * prog * tp2.y;
          // The curve's tangent at prog — the ship's nose rides it.
          const txv = 2 * u * (qx - fp.x) + 2 * prog * (tp2.x - qx);
          const tyv = 2 * u * (qy - fp.y) + 2 * prog * (tp2.y - qy);
          const ang = Math.atan2(tyv, txv);
          const pulse = prog >= 1 ? 1 + 0.35 * Math.sin(time * 5) : 1;
          ctx.translate(ix, iy);
          ctx.rotate(ang);
          ctx.shadowBlur = 8;
          ctx.shadowColor = "#f59e0b";
          ctx.fillStyle = `rgba(251,191,36,${sysT})`;
          ctx.beginPath();
          ctx.moveTo(6.5 * pulse, 0);
          ctx.lineTo(-4.5 * pulse, 3.4 * pulse);
          ctx.lineTo(-2.6 * pulse, 0);
          ctx.lineTo(-4.5 * pulse, -3.4 * pulse);
          ctx.closePath();
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = `rgba(255,251,235,${sysT})`;
          ctx.beginPath();
          ctx.arc(0.6, 0, 1.5 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Foreign planets + selection rings + labels.
        ctx.textAlign = "center";
        for (const p of sysPositions) {
          const def = defById.get(p.serverId);
          if (!def) continue;
          const selected = p.serverId === selId;
          if (!p.isHome) {
            // SYSTEM SKINS (owner 2026-10-13): foreign planets wear their
            // race's globe skin once its disc has baked; palette sphere
            // until then (and for any race without a skin file).
            const disc = def.raceId ? ensureSystemPlanetDisc(def.raceId) : null;
            drawSystemPlanet(ctx, p.x, p.y, p.r, def.palette, sunX, sunY, sysT, disc);
          }
          if (selected) {
            ctx.strokeStyle = hexA(def.palette.rim, 0.9 * sysT);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r + 6 + 2 * Math.sin(time * 4), 0, Math.PI * 2);
            ctx.stroke();
          }
          if (sysT > 0.55 || selected) {
            const fs = Math.max(10, Math.min(13, p.r * 0.62));
            ctx.font = `600 ${fs}px system-ui, sans-serif`;
            ctx.textBaseline = "top";
            ctx.fillStyle = `rgba(255,255,255,${(selected ? 1 : 0.85) * sysT})`;
            ctx.fillText(def.name, p.x, p.y + p.r + 5);
            if (p.isHome) {
              ctx.font = `700 ${Math.max(8, fs - 2.5)}px system-ui, sans-serif`;
              ctx.textBaseline = "bottom";
              ctx.fillStyle = `rgba(251,191,36,${0.95 * sysT})`;
              ctx.fillText("⌂ HOME", p.x, p.y - p.r - 4);
            }
          }
        }
        ctx.textBaseline = "alphabetic";

        // JUMP GATE (Hans Oct 11 2026): a dead ring at the system's edge.
        // Dark, wrong-looking, humming with nothing. Tappable — its sheet
        // is the next saga's door.
        const gate = planetPosRef.current.get("jump-gate");
        if (gate) {
          const gr = 16;
          const pulse = 1 + 0.08 * Math.sin(time * 1.3);
          ctx.save();
          // Faint wrongness — a sickly violet halo that breathes.
          const gh = ctx.createRadialGradient(gate.x, gate.y, gr * 0.3, gate.x, gate.y, gr * 3);
          gh.addColorStop(0, `rgba(139,92,246,${0.18 * sysT})`);
          gh.addColorStop(1, "rgba(139,92,246,0)");
          ctx.fillStyle = gh;
          ctx.beginPath();
          ctx.arc(gate.x, gate.y, gr * 3, 0, Math.PI * 2);
          ctx.fill();
          // The ring itself — dark metal, violet seams.
          ctx.strokeStyle = `rgba(30,27,45,${sysT})`;
          ctx.lineWidth = 7 * pulse;
          ctx.beginPath();
          ctx.arc(gate.x, gate.y, gr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = `rgba(167,139,250,${0.75 * sysT})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([10, 14]);
          ctx.lineDashOffset = -time * 12;
          ctx.beginPath();
          ctx.arc(gate.x, gate.y, gr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          // Dead center — nothing comes through. Yet.
          ctx.fillStyle = `rgba(8,6,16,${sysT})`;
          ctx.beginPath();
          ctx.arc(gate.x, gate.y, gr * 0.72, 0, Math.PI * 2);
          ctx.fill();
          // Label — only when the system is mostly present.
          if (sysT > 0.55) {
            ctx.font = "600 11px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillStyle = `rgba(196,181,253,${0.9 * sysT})`;
            ctx.fillText("JUMP GATE", gate.x, gate.y + gr + 6);
          }
          ctx.restore();
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(sunTimer); // WS5
      document.removeEventListener("visibilitychange", onVis); // WS5
      canvas.removeEventListener("wheel", wheelHandler);
      ro.disconnect();
      unsubQuality();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- HIVE RELOCATION flow (Hans, Oct 4 2026, WS-E) ----
  /** Tap coords → globe lat/lon under the current view. Null when the tap
   *  misses the sphere (beyond the limb). */
  const tapToGlobe = useCallback((clientX: number, clientY: number): { lat: number; lon: number } | null => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const v = view.current;
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const R = Math.min(w, h) * 0.40 * v.scale; // same R the render loop uses
    const sx = (clientX - rect.left - w / 2) / R;
    const sy = (clientY - rect.top - h / 2) / R;
    const g = unprojectGlobe(sx, sy, v.spin, v.tilt);
    return g ? clampHiveCandidate(g) : null;
  }, []);

  /** "Relocate to hive" from the home sheet → pick-mode. Blockers are shown
   *  inline per Hans's UI rule — the button never just sits dead. */
  const startHivePick = useCallback(() => {
    setHiveDone(null);
    // Blocked: the first blocker is already shown inline under the button —
    // the tap is acknowledged, never dead.
    if (hiveBlockers.length > 0) {
      playClick();
      return;
    }
    setHiveCandidate(null);
    setHiveError(null);
    setSelectedId(null);
    setLinkHint(null);
    setHivePick(true);
    playSelect();
  }, [hiveBlockers]);

  const cancelHivePick = useCallback(() => {
    setHivePick(false);
    setHiveCandidate(null);
    setHiveError(null);
    setHiveBusy(false);
    playDeselect();
  }, []);

  /** Confirm: the server re-validates everything (cooldown, raids, distance,
   *  cost) — the panel's numbers are the estimate, the fn is the truth. */
  const confirmHiveMove = useCallback(async () => {
    if (!hiveCandidate || hiveBusy) return;
    if (!onRelocateColony) {
      setHiveError(
        t("worldglobe.hiveUnwired", "Relocation isn't wired up yet — the server side lands in the linking pass."),
      );
      return;
    }
    setHiveBusy(true);
    setHiveError(null);
    try {
      const err = await onRelocateColony(hiveCandidate.lat, hiveCandidate.lon);
      if (err) {
        setHiveError(err);
      } else {
        setHivePick(false);
        setHiveCandidate(null);
        setHiveDone(
          t("worldglobe.hiveDone", "Your colony is on the move — the hive point is set. Welcome home."),
        );
      }
    } catch {
      setHiveError(t("worldglobe.hiveFailed", "The relocation didn't go through — try again."));
    } finally {
      setHiveBusy(false);
    }
  }, [hiveCandidate, hiveBusy, onRelocateColony, t]);

  // ---- interaction ----
  const hitTest = useCallback((x: number, y: number): string | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const lx = x - rect.left, ly = y - rect.top;
    // highest priority first
    const entries = [...screenPos.current.entries()].sort((a, b) => {
      const ma = markersRef.current.find((m) => m.id === a[0]);
      const mb = markersRef.current.find((m) => m.id === b[0]);
      return (mb?.priority ?? 0) - (ma?.priority ?? 0);
    });
    for (const [id, p] of entries) {
      const dx = lx - p.x, dy = ly - p.y;
      if (dx * dx + dy * dy <= p.r * p.r) return id;
    }
    return null;
  }, []);

  /** ORBIT DUST CLOUDS (slice 3) tap target: nearest live-battle cloud
   *  within its churn radius (+ thumb slack). Hit rects refresh every
   *  frame from the render loop. */
  const hitTestDust = useCallback((x: number, y: number): OrbitMarkerHit | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const lx = x - rect.left, ly = y - rect.top;
    let best: OrbitMarkerHit | null = null;
    let bestD = Infinity;
    for (const hit of dustHitsRef.current) {
      const rr = Math.max(22, hit.r + 6);
      const d = (lx - hit.x) * (lx - hit.x) + (ly - hit.y) * (ly - hit.y);
      if (d <= rr * rr && d < bestD) {
        best = hit;
        bestD = d;
      }
    }
    return best;
  }, []);

  /** SOLAR SYSTEM tap target: nearest planet within its disc (+ thumb
   *  slack). Positions refresh every frame from the render loop. */
  const hitTestPlanet = useCallback((x: number, y: number): string | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const lx = x - rect.left, ly = y - rect.top;
    let best: string | null = null;
    let bestD = Infinity;
    for (const [id, p] of planetPosRef.current) {
      const rr = Math.max(22, p.r + 6);
      const d = (lx - p.x) * (lx - p.x) + (ly - p.y) * (ly - p.y);
      if (d <= rr * rr && d < bestD) {
        best = id;
        bestD = d;
      }
    }
    return best;
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    lastInteract.current = performance.now();
    // GEV cancelFlight reflex: grabbing the camera kills any cinematic flight.
    flightRef.current = null;
    // MOMENTUM + DESCENT (Hans Nov 29 2026): a grab kills leftover
    // inertia, and kills a descent still MOVING (cruise / descent /
    // cloud-pass — same reflex as flights). At the low-orbit REST or the
    // door a tap alone doesn't break the hold; a real drag does
    // (onPointerMove's pan-away rule).
    inertiaRef.current = null;
    const dscDown = descentRef.current;
    if (dscDown && dscDown.stage !== "low-orbit" && dscDown.stage !== "door") {
      descentRef.current = null;
      publishGlobeDescent(null);
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // PINCH BEGINS — right here, in the pointer stream. Seed the distance
      // from both fingers' real positions and disarm the single-finger drag:
      // velocities built so far are zeroed (a pinch never launches a fling),
      // the gesture is marked moved+pinched (never a tap), and the anchor is
      // pinned to the newest finger so the survivor's moves stay continuous
      // when the pinch ends.
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      if (drag.current) {
        drag.current.pinched = true;
        drag.current.moved = true;
        drag.current.velSpin = 0;
        drag.current.velTilt = 0;
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
        drag.current.lastT = performance.now();
      }
      return;
    }
    if (pointers.current.size > 2) return; // extra fingers: tracked, inert
    drag.current = {
      x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY,
      moved: false, lastT: performance.now(), velSpin: 0, velTilt: 0,
      pinched: false,
    };
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    // Track every active pointer's latest position first — the pinch math
    // reads both fingers from the map, never from a single event's deltas.
    const tracked = pointers.current.get(e.pointerId);
    if (tracked) { tracked.x = e.clientX; tracked.y = e.clientY; }
    // PINCH ZOOM (Hans Oct 11 2026; regression fix Oct 14 2026): while two
    // fingers are down the gesture is a pinch, full stop — handled here,
    // before the system-orbit and globe-drag branches, so neither finger's
    // motion can inject spin, swing orbits, or feed fling velocity. The zoom
    // math that used to live in onTouchMove lives here now (pointer events
    // arrive first; touch was always one batch late). The drag anchor stays
    // synced to the moving finger so there's no jump when the pinch ends.
    if (pinch.current && pointers.current.size >= 2) {
      lastInteract.current = performance.now();
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > 0 && pinch.current.d > 0) {
        const v = view.current;
        const zoomingIn = dist > pinch.current.d;
        // CRADLE ENTRY: pinch direction feeds the machine (spread = toward
        // the ground, pinch-out = away) — same semantics the touch handler
        // had, now driven by true distance change.
        const ce = cradleRef.current.entry;
        if (ce === "HOVERING" || ce === "FOCUSING") {
          sendCradleRef.current({ type: zoomingIn ? "SPREAD" : "PINCH_OUT" });
        } else if (!zoomingIn && (ce === "INSIDE" || ce === "DESCENDING")) {
          sendCradleRef.current({ type: "PINCH_OUT" });
        } else if (zoomingIn && ce === "ASCENDING") {
          sendCradleRef.current({ type: "SPREAD" });
        }
        // DESCENT DWELL (Hans Nov 29 2026): at the low-orbit rest a
        // spread goes down through the fog and a pinch-in pulls back —
        // the cradle's own gestures, spoken to the descent. While any
        // descent stage owns the camera the pinch never writes zoom.
        const dscPinch = descentRef.current;
        if (dscPinch?.stage === "low-orbit") {
          if (dist > pinch.current.d + 3) descentControlRef.current?.continue();
          else if (dist < pinch.current.d - 3) descentControlRef.current?.abort();
        } else if (!dscPinch) {
          v.targetScale = clampZoomScale(v.targetScale * (dist / pinch.current.d));
        }
      }
      pinch.current = { d: dist };
      const pd = drag.current;
      if (pd) {
        pd.x = e.clientX; pd.y = e.clientY; pd.lastT = performance.now();
        pd.velSpin = 0; pd.velTilt = 0;
      }
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) > 6) d.moved = true;
    // DESCENT DWELL: a real drag at the low-orbit rest pans away — the
    // hold breaks, the same rule as the cradle's HOVERING pan-away.
    if (d.moved && descentRef.current?.stage === "low-orbit") descentControlRef.current?.abort();
    if (!d.moved) return;
    lastInteract.current = performance.now();
    const v = view.current;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    // SOLAR SYSTEM: dragging out here swings the orbits themselves.
    // Sensitive — a light nudge spins it (Hans Oct 11 2026).
    if (isSystemDominant(v.scale)) {
      orbitPhaseRef.current += dx * 0.006;
      orbitVelRef.current = dx * 0.006 / Math.max(1, dt / 16.7);
      d.x = e.clientX;
      d.y = e.clientY;
      d.lastT = now;
      return;
    }
    // FLAT MAP MODE (Hans Oct 11 2026): at LOW ALT and deeper the spinning
    // globe is gone — the view is a 2D scrollable map. Dragging pans it 1:1
    // with the finger (standard map scroll); the spin interaction and its
    // fling do not exist down here. The camera stays (spin, tilt) under the
    // hood, so crossing the boundary is seamless — only the mapping changes.
    if (v.scale >= TILE_DETAIL_SCALE) {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) {
        const Rflat = Math.min(Math.max(1, rect.width), Math.max(1, rect.height)) * 0.4 * v.scale;
        const ppd = Rflat / 90; // screen px per degree at the focus point
        const cosLat = Math.max(0.2, Math.cos((v.tilt * Math.PI) / 180));
        v.spin += dx / (cosLat * ppd);
        v.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, v.tilt - dy / ppd));
      }
      d.velSpin = 0;
      d.velTilt = 0;
    } else {
      // DEEP-ZOOM DRAG DAMPING (Hans Oct 11 2026): approaching the ground the
      // same finger travel covers far fewer degrees on screen, so raw
      // dx-driven spin felt hyper-sensitive and kept flinging. Damp the
      // spin/tilt — and the fling velocity built from them — on the way down.
      const zoomDamp = Math.max(0.12, Math.min(1, 2.5 / v.scale));
      const dSpin = dx * 0.22 * zoomDamp;
      const dTilt = dy * 0.15 * zoomDamp;
      v.spin += dSpin;
      v.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, v.tilt + dTilt));
      d.velSpin = d.velSpin * 0.8 + (dSpin / dt) * 1000 * 0.2;
      d.velTilt = d.velTilt * 0.8 + (dTilt / dt) * 1000 * 0.2;
    }
    // CRADLE ENTRY: a real drag during FOCUSING cancels the centering ease;
    // during HOVERING, drifting off the hover anchor past the threshold pans
    // away (→ FREE). A committed DESCENDING is never cancelled by a pan.
    const ce = cradleRef.current.entry;
    if (ce === "FOCUSING") {
      sendCradleRef.current({ type: "PAN_AWAY" });
    } else if (ce === "HOVERING") {
      const a = hoverAnchorRef.current;
      if (a && panBreaksHover(a.spin, a.tilt, v.spin, v.tilt)) {
        sendCradleRef.current({ type: "PAN_AWAY" });
      }
    }
    d.x = e.clientX;
    d.y = e.clientY;
    d.lastT = now;
  }, []);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current) {
      // A finger lifting OUT of a pinch never taps and never flings. When
      // one finger remains, the gesture continues as a drag re-anchored to
      // that finger's tracked position (velocities stay zeroed — inertia is
      // rebuilt only from real post-pinch drag movement); when none remain,
      // the gesture is simply over.
      if (pointers.current.size < 2) {
        pinch.current = null;
        const remain = [...pointers.current.values()][0];
        const pd = drag.current;
        if (remain && pd) {
          pd.x = remain.x; pd.y = remain.y; pd.lastT = performance.now();
          pd.velSpin = 0; pd.velTilt = 0;
        } else if (!remain) {
          drag.current = null;
        }
      }
      lastInteract.current = performance.now();
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    lastInteract.current = performance.now();
    if (!d.moved) {
      // HIVE PICK-MODE: any tap on the globe sets the candidate point —
      // markers aren't selectable while the banner is up.
      if (hivePickRef.current) {
        const pt = tapToGlobe(e.clientX, e.clientY);
        if (pt) {
          playSelect();
          setHiveCandidate(pt);
          setHiveError(null);
        }
        return;
      }
      // WAYPOINT MODE (Hans Nov 29 2026): while the banner is up a tap
      // PLACES the waypoint — a dust cloud, a marker, or bare ground —
      // and nothing else. Setting it publishes to globe-waypoint-store;
      // the wire (play.tsx) hears the set and closes the Globe back to
      // the seat the player left. A missed tap (open space) keeps the
      // mode up for another try.
      if (waypointModeRef.current) {
        let placed: { lat: number; lon: number; siteId: string | null } | null = null;
        const cloud = bandForScale(view.current.scale) === "Z1" ? hitTestDust(e.clientX, e.clientY) : null;
        if (cloud) {
          placed = { lat: cloud.lat, lon: cloud.lon, siteId: cloud.id };
        } else {
          const hitId = hitTest(e.clientX, e.clientY);
          const m = hitId ? markersRef.current.find((mk) => mk.id === hitId) : undefined;
          if (m) placed = { lat: m.lat, lon: m.lon, siteId: m.id };
          else {
            const pt = tapToGlobe(e.clientX, e.clientY);
            if (pt) placed = { lat: pt.lat, lon: pt.lon, siteId: null };
          }
        }
        if (placed) {
          setGlobeWaypoint({ ...placed, mode: waypointPickRef.current });
          exitWaypointMode();
          playSelect();
        }
        return;
      }
      // SOLAR SYSTEM: out here, taps choose planets — never globe markers.
      // The jump gate gets its own sheet (the next saga's door).
      if (isSystemDominant(view.current.scale)) {
        const pid = hitTestPlanet(e.clientX, e.clientY);
        if (pid === "jump-gate") {
          playSelect();
          setGateOpen(true);
          return;
        }
        if (pid && pid !== selectedPlanetRef.current) {
          playSelect();
          selectPlanetRef.current(pid);
        } else {
          playDeselect();
          selectPlanetRef.current(null);
        }
        return;
      }
      // ORBIT DUST CLOUDS (slice 3): at Z1, tapping a live battle's dust
      // cloud sets a focus target and eases z toward Z3. The globe's own
      // focus ease (focusViewTarget + shortestSpinDelta — the snap-to-site
      // flow) centers it; the smoothed targetScale ease descends. The ease
      // math already exists — reused, not rewritten.
      if (bandForScale(view.current.scale) === "Z1") {
        const cloud = hitTestDust(e.clientX, e.clientY);
        if (cloud) {
          // CRADLE ENTRY: choosing a battle cancels a pending Cradle focus.
          const ceDust = cradleRef.current.entry;
          if (ceDust === "FOCUSING" || ceDust === "HOVERING") {
            sendCradleRef.current({ type: "TAP_ELSEWHERE" });
          }
          playSelect();
          // STAGED DESCENT (Hans Nov 29 2026): a tapped battle is a fall,
          // not a flight — fast cruise, slow weighty descent, the
          // low-orbit REST with its readout, then (on the player's word)
          // the cloud pass to the fight's door. The destination publishes
          // to globe-descent-store for the JOIN crossing to consume.
          startDescentTo({ id: cloud.id, kind: "battle", lat: cloud.lat, lon: cloud.lon });
          return;
        }
      }
      // ZOOM-MORPH: past the morph the globe markers have faded out — but the
      // colony SKINS are tappable up here (Hans Oct 11 2026: everything
      // clickable at every altitude). Hit-test skins instead of markers.
      if (morphTRef.current > 0.5) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const lx = e.clientX - rect.left, ly = e.clientY - rect.top;
          for (const [id, p] of skinScreenPos.current.entries()) {
            const dx = lx - p.x, dy = ly - p.y;
            if (dx * dx + dy * dy <= p.r * p.r) {
              setSelectedId(id);
              playSelect();
              return;
            }
          }
        }
        return;
      }
      const id = hitTest(e.clientX, e.clientY);
      // CRADLE ENTRY (slice 10): tapping the Cradle's home-layer marker
      // starts the tap→focus→hover→descend chain (spec §10). The Z1 detail
      // sheet still opens — it is the fallback path for players who never
      // spread; the gesture is the fast path.
      // GEV HUB PASS (Hans, Oct 12 2026): the approach is ONE CONTINUOUS
      // CINEMATIC FLIGHT — orbit → hover pose in a single eased motion
      // (spin, tilt and zoom arriving together), and the second tap dives
      // hover → ground in a single flight through Z2→Z3→Z4. The legacy
      // focusAnim ease + separate targetScale drive are retired here.
      if (id === "home") {
        const ceHome = cradleRef.current.entry;
        if (ceHome === "FREE" || ceHome === "FOCUSING" || ceHome === "HOVERING") {
          const home = markersRef.current.find((m) => m.id === "home");
          if (home) {
            const target = focusViewTarget(home.lat, home.lon);
            hoverAnchorRef.current = { spin: target.spin, tilt: target.tilt };
            playSelect();
            setSelectedId("home");
            setLinkHint(null);
            if (ceHome === "HOVERING") {
              // Second tap at the hover pose = the enter gesture: one
              // continuous dive to the ground. The z-guard walks the
              // machine DESCENDING → INSIDE as the flight crosses bands;
              // a grab or pinch cancels the flight (cancelFlight reflex)
              // and the player's own fingers drive the descent from there.
              sendCradleRef.current({ type: "TAP_CRADLE" });
              flyToPose(target.spin, target.tilt, BAND_Z4);
            } else {
              // Approach flight: center home AND sink to the Z1/Z2 hover
              // boundary in one motion. Flight completion fires EASE_DONE
              // (cradleEaseRef) → HOVERING.
              cradleEaseRef.current = true;
              flyToPose(target.spin, target.tilt, BAND_Z2);
              sendCradleRef.current({ type: "TAP_CRADLE" });
            }
            return;
          }
        }
        // Committed to the flow (DESCENDING/INSIDE/ASCENDING): the home
        // marker is not a sheet target right now — swallow the tap.
        return;
      } else {
        // Tapping anything (or nothing) else abandons a pending focus/hover.
        const ceOther = cradleRef.current.entry;
        if (ceOther === "FOCUSING" || ceOther === "HOVERING") {
          sendCradleRef.current({ type: "TAP_ELSEWHERE" });
        }
      }
      if (id) {
        if (id === selectedIdRef.current) {
          playDeselect();
          setSelectedId(null);
        } else {
          playSelect();
          setSelectedId(id);
          // GEV HUB PASS (Hans, Oct 12 2026): tapping a marker at orbit
          // flies the camera to it — center + sink toward the surface in
          // ONE continuous flight (orbit → site approach), while the
          // detail sheet opens below. Only from Z1: deeper bands are
          // already surface work, so selection alone changes there. The
          // cradle-entry machine owns the camera unless it's FREE.
          if (
            cradleRef.current.entry === "FREE" &&
            bandForScale(view.current.scale) === "Z1"
          ) {
            const m = markersRef.current.find((mk) => mk.id === id);
            if (m) {
              const target = focusViewTarget(m.lat, m.lon);
              flyToPose(target.spin, target.tilt, bandCenter("Z2"));
            }
          }
        }
        setLinkHint(null);
      } else if (selectedIdRef.current) {
        playDeselect();
        setSelectedId(null);
        setLinkHint(null);
      }
      return;
    }
    // fling → inertia (the globe only — the system view keeps its sky, and
    // the flat map stops with the finger: no spin-up fling down there)
    if (isSystemDominant(view.current.scale)) return;
    if (view.current.scale >= TILE_DETAIL_SCALE) return;
    if (Math.abs(d.velSpin) > 30 || Math.abs(d.velTilt) > 30) playWhoosh();
    // MOMENTUM (Hans Nov 29 2026): the flick seeds the inertia state and
    // the FRAME LOOP steps it with the real dt (camera-inertia.ts). This
    // replaces the old side-rAF fling (fixed 16 ms step, fixed 0.94/frame
    // decay), which ran at different speeds on different displays. The
    // feel is preserved exactly — the kernel's damping IS the shipped
    // 0.94/frame at 60 Hz, integrated exactly — and seedInertia keeps the
    // Oct 14 FLING CEILING (900°/s) so gesture noise can never explode.
    // The frame loop also enforces the flat-map death (scale guard).
    inertiaRef.current = seedInertia(d.velSpin, d.velTilt);
  }, [hitTest, hitTestDust, hitTestPlanet, tapToGlobe]);

  // Pointer CANCEL (browser steals the gesture — notification shade, edge
  // swipe, a third finger): unwind the same bookkeeping as a lift, but never
  // tap or fling. The old inline cancel only nulled the drag and left a stale
  // pinch behind, which then swallowed every later single-finger drag.
  const onPointerCancel = useCallback((e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
    else if (drag.current) {
      const remain = [...pointers.current.values()][0];
      if (remain) {
        drag.current.x = remain.x;
        drag.current.y = remain.y;
        drag.current.velSpin = 0;
        drag.current.velTilt = 0;
      }
    }
  }, []);

  const zoomBy = useCallback((f: number) => {
    lastInteract.current = performance.now();
    // DESCENT DWELL (Hans Nov 29 2026): at the low-orbit rest the zoom
    // buttons speak to the descent like the wheel and pinch do — + goes
    // down through the fog, − pulls back.
    if (descentRef.current?.stage === "low-orbit") {
      if (f > 1) descentControlRef.current?.continue();
      else if (f < 1) descentControlRef.current?.abort();
      return;
    }
    const v = view.current;
    // CRADLE ENTRY: the zoom buttons are gesture-equivalents — + is a
    // spread, − is a pinch-out (spec §10: every gesture has a button).
    const ce = cradleRef.current.entry;
    if (f > 1 && (ce === "HOVERING" || ce === "FOCUSING" || ce === "ASCENDING")) {
      sendCradleRef.current({ type: "SPREAD" });
    } else if (f < 1 && ce !== "FREE") {
      sendCradleRef.current({ type: "PINCH_OUT" });
    }
    // Deeper steps inside the back-out band, so a few minus taps cross
    // from globe to solar system (and a few plus taps dive back).
    const eff = f < 1 && v.targetScale <= SYSTEM_GLOBE_SCALE ? 0.66
      : f > 1 && v.targetScale < SYSTEM_GLOBE_SCALE ? 1.5
      : f;
    v.targetScale = clampZoomScale(v.targetScale * eff);
    playClick();
  }, []);

  // Jump directly to an altitude band (Hans Oct 11 2026): the ALT badge is a
  // dropdown — tap it and pick ORBIT / HIGH ALT / LOW ALT / GROUND.
  const zoomToBand = useCallback((band: ZoomBand) => {
    lastInteract.current = performance.now();
    const v = view.current;
    const target: Record<ZoomBand, number> = {
      Z0: 0.4,  // SYSTEM
      Z1: 1,    // ORBIT
      Z2: 4,    // HIGH ALT
      Z3: 10,   // LOW ALT
      Z4: 20,   // GROUND
    };
    v.targetScale = clampZoomScale(target[band] ?? 1);
    playClick();
  }, []);

  const recenter = useCallback(() => {
    lastInteract.current = performance.now();
    const v = view.current;
    // CRADLE ENTRY: recentering abandons the entry flow — walk the machine
    // out through its own transitions first, so the z-guards never fight
    // the camera on the way home.
    const ce = cradleRef.current.entry;
    if (ce === "FOCUSING" || ce === "HOVERING") {
      sendCradleRef.current({ type: "TAP_ELSEWHERE" });
    } else if (ce !== "FREE") {
      sendCradleRef.current({ type: "PINCH_OUT" });
    }
    v.spin = 24;
    v.tilt = 14;
    v.targetScale = 1;
    playClick();
  }, []);

  /** "Center on home" (slice 14, spec §3 gesture≡button audit): the
   *  button-equivalent of tapping the home marker — a pure camera focus
   *  ease. It never touches the cradle-entry machine (a no-op while the
   *  machine is running — the Enter/Leave buttons own the camera there).
   *  POV REACH (Nov 30 2026): the equivalence is now complete — a tap
   *  on the home marker SELECTS it (the tap handler below), and the
   *  own-colony tab (game/world/colony-tab) stands on that selection.
   *  Centering on his colony without selecting it left the tab — and
   *  its GO TO POV door — unpresented on the very act that was
   *  supposed to summon it; the button now selects as it centers, so
   *  the tab stands as the camera glides home. */
  const centerOnHome = useCallback(() => {
    if (cradleRef.current.entry !== "FREE") return;
    const home = markersRef.current.find((m) => m.id === "home");
    if (!home) return;
    const target = focusViewTarget(home.lat, home.lon);
    // CINEMATIC FLIGHT: eased glide home (GEV flyTo feel).
    flyToPose(target.spin, target.tilt, view.current.scale);
    setSelectedId("home");
    setLinkHint(null);
    playSelect();
  }, [flyToPose]);

  // EVERYTHING-INDEX flights (owner 2026-10-16): a directory pick flies
  // the camera to the place and opens its sheet; a raw-coordinate pick
  // flies + pings (and the focus effect opens any sheet standing there).
  const flyToMarker = useCallback((m: GlobeMarker) => {
    setIndexOpen(false);
    setSelectedId(m.id);
    const target = focusViewTarget(m.lat, m.lon);
    flyToPose(target.spin, target.tilt, bandCenter("Z2"));
    playSelect();
  }, [flyToPose]);
  const flyToCoords = useCallback((lat: number, lon: number) => {
    setIndexOpen(false);
    setSelectedId(null);
    pingRef.current = { lat, lon, startedAt: Date.now() };
    const target = focusViewTarget(lat, lon);
    flyToPose(target.spin, target.tilt, bandCenter("Z2"));
    playSelect();
  }, [flyToPose]);

  const closeSheet = useCallback(() => {
    setSelectedId(null);
    setLinkHint(null);
    playDeselect();
  }, []);

  const soonHint = useCallback((label: string) => {
    setLinkHint(
      t("worldglobe.linkingSoon", "{label} wires up in the linking pass — this is the layout preview.", { label }),
    );
    playClick();
  }, [t]);

  // ---- CRADLE ENTRY plumbing (slice 10) ----
  /** The single funnel for entry-flow state: applies a machine transition
   *  plus its side effects (hint pill, sheet lifecycle). The machine itself
   *  stays pure — this is where the component reacts to it. */
  const applyCradleNext = useCallback((next: CradleEntryContext) => {
    const prev = cradleRef.current;
    if (next === prev) return;
    cradleRef.current = next;
    setCradle(next);
    // FOCUSING/HOVERING → FREE abandons the approach (its ease/flight
    // belongs to the flow). GEV hub pass: the approach is a cinematic
    // flight now — abandon it too, or it would land a stale EASE_DONE.
    if (next.entry === "FREE" && (prev.entry === "FOCUSING" || prev.entry === "HOVERING")) {
      focusAnim.current = null;
      flightRef.current = null;
      cradleEaseRef.current = false;
    }
    // The one-time "spread to enter" hint: entering HOVERING, max 3
    // lifetime shows, then never (Hans: no tutorial needed).
    if (next.entry === "HOVERING" && prev.entry !== "HOVERING") {
      try {
        if (shouldShowSpreadHint(spreadHintCount(localStorage))) {
          recordSpreadHint(localStorage);
          setSpreadHint(true);
        }
      } catch {
        /* private mode — no hint, no crash */
      }
    } else if (next.entry !== "HOVERING") {
      setSpreadHint(false);
    }
    // The Z1 detail sheet is the fallback path — once the descent is
    // committed (or we're inside), it has no meaning; close it.
    if (
      (next.entry === "DESCENDING" || next.entry === "INSIDE") &&
      selectedIdRef.current === "home"
    ) {
      setSelectedId(null);
    }
    // MODULE OVERLAY (slice 11): the open module mirrors to the URL as
    // ?module=<id> via the history API — the router is never involved, so
    // the canvas (and the route) never unmounts. Opening pushes exactly
    // one entry (back button = close); switching modules replaces; the
    // sync is idempotent so forward-navigation re-opens never double-push.
    if (next.module !== prev.module) {
      try {
        const want = next.module;
        const have = readModuleParam(window.location.href);
        if (want !== have) {
          const url = withModuleParam(window.location.href, want);
          if (!want) {
            // Closed without the back button (camera left the ground, or a
            // direct dispatch) — strip the param without adding history.
            window.history.replaceState(null, "", url);
          } else if (prev.module) {
            window.history.replaceState({ module: want }, "", url);
          } else {
            window.history.pushState({ module: want }, "", url);
            modulePushedRef.current = true;
          }
        }
        if (!want) modulePushedRef.current = false;
      } catch {
        /* history API unavailable — the overlay still works, the URL just
           doesn't mirror (private mode / odd embeds) */
      }
    }
  }, []);

  const sendCradleEvent = useCallback(
    (event: CradleEntryEvent) => {
      applyCradleNext(transition(cradleRef.current, event));
    },
    [applyCradleNext],
  );
  // Render-time ref mirrors (the frame loop + native wheel handler run
  // outside React's render cycle — same pattern as selectPlanetRef).
  const sendCradleRef = useRef(sendCradleEvent);
  sendCradleRef.current = sendCradleEvent;
  const applyCradleRef = useRef(applyCradleNext);
  applyCradleRef.current = applyCradleNext;

  /** "Enter Cradle" — the button-equivalent of the tap→spread gesture chain
   *  (spec §10: every gesture transition has a button equivalent). Each tap
   *  advances the machine one step, exactly like the gesture does. */
  const enterCradle = useCallback(() => {
    const prevEntry = cradleRef.current.entry;
    if (prevEntry === "FREE") {
      // Button-equivalent of tapping the home marker: the home layer must
      // be visible, then ONE cinematic flight centers home and sinks to
      // the hover pose (GEV hub pass — the legacy focus ease is retired).
      const home = markersRef.current.find((m) => m.id === "home");
      if (!home) return;
      setLayersOn((pl) => {
        if (pl.home) return pl;
        const nx = { ...pl, home: true };
        try {
          localStorage.setItem(LAYER_STORE_KEY, JSON.stringify(nx));
        } catch {
          /* private mode */
        }
        return nx;
      });
      const target = focusViewTarget(home.lat, home.lon);
      cradleEaseRef.current = true;
      hoverAnchorRef.current = { spin: target.spin, tilt: target.tilt };
      playSelect();
      flyToPose(target.spin, target.tilt, BAND_Z2);
      sendCradleEvent({ type: "TAP_CRADLE" });
      return;
    }
    playSelect();
    sendCradleEvent({ type: "TAP_CRADLE" });
    // HOVERING → DESCENDING: one continuous flight to the ground; the
    // z-guard lands INSIDE on arrival. A grab cancels the flight and the
    // player's fingers take over the descent (cancelFlight reflex).
    if (cradleRef.current.entry === "DESCENDING") {
      const home = markersRef.current.find((m) => m.id === "home");
      const target = home ? focusViewTarget(home.lat, home.lon) : view.current;
      flyToPose(target.spin, target.tilt, BAND_Z4);
    }
  }, [sendCradleEvent, flyToPose]);

  /** "Leave" — the button-equivalent of pinch-out (spec §10). The camera
   *  flies back out to orbit in one motion; the z-guard walks the machine
   *  home to FREE as the flight crosses the bands. */
  const leaveCradle = useCallback(() => {
    playDeselect();
    sendCradleEvent({ type: "PINCH_OUT" });
    if (cradleRef.current.entry !== "FREE") {
      flyToPose(view.current.spin, view.current.tilt, 1);
    }
  }, [sendCradleEvent, flyToPose]);

  // OWN-COLONY TAB (Hans, Nov 29 2026): the doors the tab offers when
  // the globe centers on the player's own colony. ENTER COLONY rides
  // enterCradle above. The two ground doors ride THE PRESENCE RETURN
  // (game/presence-return): the request names the home ground, the
  // shell routes to the colony tab, and the Cradle screen opens the
  // ground — the same path the Operations desk's home-ground door
  // and the shell's Return to Avatar already walk. GO TO POV names
  // the same ground: the survey stand is DOOR-GATED (owner, Nov 26
  // 2026 — game/ground/ground-doors), reached only by crossing a
  // door standing on that ground, so the globe's leg of its existing
  // entry path is this same return; the crossing itself stays at
  // the door. No direct globe→stand path exists in the game today,
  // and none is faked here.
  const [colonyTabGate, setColonyTabGate] = useState<"founding" | null>(null);
  useEffect(() => {
    setColonyTabGate(null);
  }, [selectedId]);
  const goHomeGround = useCallback(() => {
    const hg = homeGroundOf(state);
    if (!hg) {
      // Still founding: the door stays visible and explains itself
      // (the Button Law) instead of flying nowhere.
      setColonyTabGate("founding");
      return;
    }
    setColonyTabGate(null);
    playSelect();
    requestReturnToAvatar(hg.id);
  }, [state]);
  const colonyTab = colonyTabFor({
    selectedId,
    inSystem,
    homeGroundId: homeGroundOf(state)?.id ?? null,
  });

  // ---- MODULE OVERLAY (Phase 2, slice 11) ----
  /** Tap a building inside INSIDE → its module opens as an overlay over the
   *  live world (spec §10). The URL mirrors via ?module= (push on open,
   *  replace on switch — see applyCradleNext); the canvas never unmounts. */
  const openModule = useCallback(
    (id: CradleModuleId) => {
      playSelect();
      sendCradleEvent({ type: "ENTER_MODULE", module: id });
    },
    [sendCradleEvent],
  );

  /** Close the module overlay. When the ?module= entry is ours, the back
   *  stack pops it — the popstate handler then closes the overlay, so the
   *  browser back button and this button always agree. */
  const closeModule = useCallback(() => {
    playDeselect();
    if (modulePushedRef.current) {
      modulePushedRef.current = false;
      try {
        window.history.back();
        return;
      } catch {
        /* fall through to the direct close */
      }
    }
    sendCradleEvent({ type: "CLOSE_MODULE" });
  }, [sendCradleEvent]);

  // Back/forward-button sanity for the overlay: the URL is the truth on
  // popstate — back with no ?module= closes, forward with one re-opens
  // (only while INSIDE; a stale param anywhere else is inert and stripped).
  // Unmounting the world view never leaves a stale ?module= behind.
  useEffect(() => {
    const onPopState = () => {
      const m = readModuleParam(window.location.href);
      const cur = cradleRef.current;
      if (!m && cur.module) {
        modulePushedRef.current = false;
        applyCradleRef.current(transition(cur, { type: "CLOSE_MODULE" }));
      } else if (m && !cur.module && cur.entry === "INSIDE") {
        applyCradleRef.current(transition(cur, { type: "ENTER_MODULE", module: m }));
      } else if (m && cur.entry !== "INSIDE" && !cur.module) {
        try {
          window.history.replaceState(null, "", withModuleParam(window.location.href, null));
        } catch {
          /* noop */
        }
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      try {
        if (readModuleParam(window.location.href)) {
          window.history.replaceState(null, "", withModuleParam(window.location.href, null));
        }
      } catch {
        /* noop */
      }
    };
  }, []);


  return (
    <section aria-label={t("worldglobe.title", "The World")} className={fill ? "relative h-full" : "relative"}>
      <div
        ref={wrapRef}
        className={
          mapFullscreen
            ? "fixed inset-0 z-[60] touch-pan-y select-none overflow-hidden bg-[#02040a]"
            : fill
              ? "relative h-full w-full touch-pan-y select-none overflow-hidden bg-[#02040a]"
              : "relative w-full touch-pan-y select-none overflow-hidden rounded-2xl border border-white/10 bg-[#02040a]"
        }
        style={mapFullscreen || fill ? undefined : { height: "62dvh", minHeight: 400 }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t("worldglobe.canvasLabel", "Interactive globe of the world. Drag to spin, pinch or scroll to zoom, tap a marker for details. Zoom all the way out to reach the solar system and its planets.")}
          className="absolute inset-0 h-full w-full"
          style={{ touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        />

        <TileDebugOverlay />

        {/* Legend — every layer toggleable (globe furniture; parks in the system view) */}
        {!inSystem && !mapFullscreen && (
        <div className="absolute left-2 top-2 z-10 max-h-[70%] w-48 max-w-[54vw] overflow-y-auto rounded-xl border border-white/10 bg-black/55 p-1.5 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setLegendOpen((o) => !o)}
            className="flex min-h-[2.75rem] w-full items-center justify-between gap-2 px-2 py-2 text-[12px] font-bold uppercase tracking-wider text-gray-200"
            aria-expanded={legendOpen}
          >
            {t("worldglobe.legend", "Legend")}
            <span aria-hidden>{legendOpen ? "▾" : "▸"}</span>
          </button>
          {legendOpen && (
            <ul className="mt-0.5 space-y-0.5">
              {GLOBE_LAYERS.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => (l.id === "home" ? openHomeSheet() : toggleLayer(l.id))}
                    aria-pressed={layersOn[l.id]}
                    title={l.blurb}
                    className={`flex min-h-[2.75rem] w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] transition-opacity ${
                      layersOn[l.id] ? "text-gray-100" : "text-gray-500 opacity-60"
                    }`}
                  >
                    {/* WS2: the same icon that rides the globe marker, so
                        legend and world read identically (shape, not color). */}
                    <img
                      src={globeIconURL(l.icon, l.color)}
                      alt=""
                      aria-hidden
                      className="h-5 w-5 shrink-0"
                      style={{ filter: layersOn[l.id] ? `drop-shadow(0 0 4px ${l.color})` : "none" }}
                    />
                    <span className="flex-1">{t(`worldglobe.layer.${l.id}`, l.label)}</span>
                    <span className="rounded-full bg-white/10 px-1.5 text-[10px] text-gray-300">{counts[l.id]}</span>
                  </button>
                  {/* WS7: tier filters for world sites — T1/T2/T3 gate
                      independently of the layer toggle. */}
                  {l.id === "sites" && (
                    <div className="mb-0.5 ml-7 flex gap-1" role="group" aria-label={t("worldglobe.siteTiers", "Site tiers")}>
                      {SITE_TIER_LIST.map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => toggleTier(tier)}
                          aria-pressed={filters.siteTiers[tier]}
                          title={t(`worldglobe.tier.${tier}`, tier === 3 ? "T3 — hard sites (chipsets)" : `T${tier} sites`)}
                          className={`flex min-h-[2.75rem] items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-bold ${
                            filters.siteTiers[tier]
                              ? "border-white/20 bg-white/10 text-gray-100"
                              : "border-white/5 bg-transparent text-gray-500 opacity-50"
                          }`}
                        >
                          <img
                            src={globeIconURL(siteMarkerIcon(tier), GLOBE_SITE_TIER_COLOR[tier])}
                            alt=""
                            aria-hidden
                            className="h-3.5 w-3.5"
                          />
                          T{tier}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {/* COORDINATE GRID toggle (owner 2026-10-16): globe furniture,
              not a marker layer — the X/Y graticule + view-center readout. */}
          <div className="mt-1 border-t border-white/10 pt-1">
            <button
              type="button"
              onClick={toggleGrid}
              aria-pressed={gridOn}
              className={`flex min-h-[2.75rem] w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] transition-opacity ${
                gridOn ? "text-gray-100" : "text-gray-500 opacity-60"
              }`}
            >
              <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center text-[14px] text-sky-300">⊞</span>
              <span className="flex-1">{t("worldglobe.grid", "Coordinate grid")}</span>
              <span dir="ltr" className="rounded-full bg-white/10 px-1.5 text-[10px] text-gray-300">X·Y</span>
            </button>
          </div>
        </div>
        )}

        {/* SOLAR SYSTEM chip (Hans, Oct 6 2026) */}
        {inSystem && (
          <div className="absolute left-1/2 top-2 z-10 w-max max-w-[92%] -translate-x-1/2">
            <div className="rounded-2xl border border-sky-300/40 bg-black/70 px-3 py-1.5 text-center backdrop-blur-sm">
              <p className="text-[12px] font-bold text-sky-100">✦ {t("worldglobe.systemTitle", "Solar system")}</p>
              <p className="text-[10px] text-gray-300">
                {t("worldglobe.systemHint", "Tap a planet — send a probe, or zoom + to dive back in")}
              </p>
            </div>
          </div>
        )}

        {/* JUMP GATE sheet (Hans Oct 11 2026): the next saga's door. Not
            functional — but it was put here for a reason. */}
        {gateOpen && (
          <div className="absolute inset-x-3 bottom-20 z-30 mx-auto max-w-md">
            <div className="rounded-2xl border border-violet-400/40 bg-[#0d0a1a]/95 p-4 backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14px] font-bold text-violet-200">◈ Jump Gate</p>
                  <p className="text-[11px] text-violet-300/70">Unknown origin · dormant</p>
                </div>
                <button
                  type="button"
                  onClick={() => setGateOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-[12px] text-zinc-400"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              {!gateInspected ? (
                <button
                  type="button"
                  onClick={() => { setGateInspected(true); playSelect(); }}
                  className="mt-3 w-full rounded-xl border border-violet-400/50 bg-violet-900/40 px-3 py-2.5 text-[13px] font-semibold text-violet-100"
                >
                  🔍 Inspect the gate
                </button>
              ) : (
                <div className="mt-3 space-y-2 text-[12px] leading-relaxed text-zinc-300">
                  <p>
                    Up close, the hull reads wrong. The alloy doesn't match anything
                    the resistance foundries have ever poured — no known forge leaves
                    a grain like this.
                  </p>
                  <p>
                    Markings run the length of the ring. They're not in any database,
                    any language, any wreck we've ever pulled apart.
                  </p>
                  <p className="text-violet-200">
                    Whatever built this had tools we don't have. And it didn't drift
                    here. It was <em>placed</em>.
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    The gate is dormant. For now.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* HIVE PICK-MODE banner (Hans, Oct 4 2026, WS-E) */}
        {hivePick && (
          <div className="absolute left-1/2 top-2 z-10 w-max max-w-[92%] -translate-x-1/2">
            <div className="flex items-center gap-2 rounded-full border border-amber-300/40 bg-black/70 px-3 py-1.5 backdrop-blur-sm">
              <span aria-hidden>📍</span>
              <p className="text-[12px] font-semibold text-amber-100">
                {t("worldglobe.hiveBanner", "Tap the globe to choose your hive point")}
              </p>
              <button
                type="button"
                onClick={cancelHivePick}
                className="flex min-h-[44px] items-center rounded-full border border-white/20 bg-white/10 px-3 text-[11px] font-bold text-white"
              >
                {t("worldglobe.cancel", "Cancel")}
              </button>
            </div>
          </div>
        )}

        {/* Relocation confirmation (Hans's UI rule: tap explain inline) */}
        {hiveDone && (
          <div className="absolute left-1/2 top-14 z-10 w-max max-w-[92%] -translate-x-1/2">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-950/80 px-3 py-2 backdrop-blur-sm">
              <p role="status" className="text-[12px] font-semibold text-emerald-100">{hiveDone}</p>
              <button
                type="button"
                onClick={() => setHiveDone(null)}
                aria-label={t("worldglobe.close", "Close")}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[11px] text-white"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* BAND INDICATOR (Phase 2, slice 14, spec §3): the live altitude
            readout on the ORBIT → GROUND continuum — minimal, unobtrusive,
            display only (never a band menu). Replaces slice 1's temporary
            dev readout. Top-right stays clear of the legend (left), the
            system/spread hints (top-center), and the zoom controls (bottom). */}
        <div className="absolute right-2 top-2 z-20">
          <button
            type="button"
            onClick={() => setAltMenuOpen((o) => !o)}
            className="flex min-h-[44px] items-center rounded-full border border-white/15 bg-black/55 px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-300 backdrop-blur-sm"
            title="Altitude — tap to jump"
            aria-label={`Altitude: ${ZOOM_BAND_LABEL[zoomBand]} — tap to change`}
            aria-expanded={altMenuOpen}
          >
            {`ALT · ${ZOOM_BAND_LABEL[zoomBand]} ▾`}
          </button>
          {altMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 min-w-[140px] overflow-hidden rounded-xl border border-white/15 bg-black/85 backdrop-blur-md"
            >
              {(["Z0", "Z1", "Z2", "Z3", "Z4"] as ZoomBand[]).map((b) => (
                <button
                  key={b}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAltMenuOpen(false);
                    zoomToBand(b);
                  }}
                  className={`flex min-h-[44px] w-full items-center px-4 text-left text-[12px] font-semibold uppercase tracking-wider ${
                    b === zoomBand
                      ? "bg-amber-500/20 text-amber-200"
                      : "text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  {ZOOM_BAND_LABEL[b]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* SEARCH + EVERYTHING-INDEX (owner 2026-10-16; search bar on the
            globe itself 2026-10-19): the navigation doctrine gives every
            page a search bar at the top — here it rides the globe's own
            everything-index. Typing filters the index (which flies to the
            place and opens its sheet); the 🗂️ segment opens the full
            directory. Both controls meet the 44px touch floor. */}
        {!inSystem && (
          <div className="absolute right-2 top-14 z-20 flex h-11 w-[11rem] max-w-[52vw] items-center gap-1 rounded-full border border-white/15 bg-black/55 pl-3 backdrop-blur-sm">
            <span aria-hidden className="flex-none text-[13px] text-zinc-400">🔍</span>
            <input
              type="search"
              value={indexQuery}
              onChange={(e) => { setIndexQuery(e.target.value); setIndexOpen(true); }}
              placeholder={t("worldglobe.index.searchHint", "Search places — or type X 214 · Y 63")}
              aria-label={t("worldglobe.index.searchHint", "Search places — or type X 214 · Y 63")}
              className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-gray-500"
            />
            <button
              type="button"
              onClick={() => { setIndexOpen((o) => !o); playClick(); }}
              aria-expanded={indexOpen}
              aria-haspopup="dialog"
              aria-label={t("worldglobe.index.title", "Everything on the globe")}
              title={t("worldglobe.index.open", "Index")}
              className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-[15px] text-gray-100"
            >
              <span aria-hidden>🗂️</span>
              <span aria-hidden className="text-[10px]">{indexOpen ? "▾" : "▸"}</span>
            </button>
          </div>
        )}
        {indexOpen && !inSystem && (
          <GlobeIndex
            markers={markers}
            query={indexQuery}
            onQueryChange={setIndexQuery}
            onPick={flyToMarker}
            onPickCoords={flyToCoords}
            onOpenWarRoom={onOpenWarRoom}
            onOpenTradingPost={onOpenTradingPost}
            onClose={() => setIndexOpen(false)}
          />
        )}

        {/* Zoom controls */}
        <div className="absolute bottom-2 right-2 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
            aria-label={t("worldglobe.zoomIn", "Zoom in")}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-lg text-white backdrop-blur-sm"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => zoomBy(0.8)}
            aria-label={t("worldglobe.zoomOut", "Zoom out")}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-lg text-white backdrop-blur-sm"
          >
            −
          </button>
          <button
            type="button"
            onClick={recenter}
            aria-label={t("worldglobe.recenter", "Recenter the globe")}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-base text-white backdrop-blur-sm"
          >
            ⌂
          </button>
          {/* "Center on home" (slice 14, spec §3 gesture≡button audit):
              the button-equivalent of tapping the home marker. Hidden in
              the solar-system view, where the home world is a planet tile. */}
          {!inSystem && (
            <button
              type="button"
              onClick={centerOnHome}
              aria-label={t("worldglobe.centerHome", "Center on home")}
              title={t("worldglobe.centerHome", "Center on home")}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-base text-white backdrop-blur-sm"
            >
              ⌖
            </button>
          )}
          {/* Fullscreen map toggle (Hans Oct 11 2026): just the world. */}
          <button
            type="button"
            onClick={() => setMapFullscreen((f) => !f)}
            aria-label={mapFullscreen ? t("worldglobe.exitFullscreen", "Exit fullscreen map") : t("worldglobe.fullscreen", "Fullscreen map")}
            title={mapFullscreen ? t("worldglobe.exitFullscreen", "Exit fullscreen map") : t("worldglobe.fullscreen", "Fullscreen map")}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-base text-white backdrop-blur-sm"
          >
            {mapFullscreen ? "✕" : "⤢"}
          </button>
        </div>

        {/* CRADLE ENTRY (slice 10): gesture≡button (spec §10). "Enter
            Cradle" advances the tap→focus→hover→descend chain one step per
            tap, exactly like the gesture; "Leave" is the pinch-out
            equivalent. The canvas never unmounts for either. */}
        {!inSystem && (
          <div className="absolute bottom-2 left-2 z-10 flex flex-col gap-1.5">
            {(cradle.entry === "FREE" || cradle.entry === "FOCUSING" || cradle.entry === "HOVERING") && (
              <button
                type="button"
                onClick={enterCradle}
                className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-950/70 px-4 text-[13px] font-bold text-amber-100 backdrop-blur-sm"
              >
                <span aria-hidden>🏰</span>
                {t("worldglobe.enterCradle", "Enter Cradle")}
              </button>
            )}
            {cradle.entry !== "FREE" && (
              <button
                type="button"
                onClick={leaveCradle}
                aria-label={t("worldglobe.leaveCradle", "Leave the Cradle")}
                className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-4 text-[13px] font-bold text-gray-200 backdrop-blur-sm"
              >
                <span aria-hidden>↩</span>
                {t("worldglobe.leave", "Leave")}
              </button>
            )}
          </div>
        )}

        {/* The one-time "spread to enter" hint (slice 10): pulses while
            HOVERING, max 3 lifetime shows, then never. */}
        {spreadHint && cradle.entry === "HOVERING" && !inSystem && (
          <div className="pointer-events-none absolute left-1/2 top-2 z-10 -translate-x-1/2">
            <div className="animate-pulse rounded-full border border-amber-300/50 bg-black/70 px-4 py-1.5 text-[12px] font-semibold text-amber-100 backdrop-blur-sm">
              {t("worldglobe.spreadHint", "Spread your fingers to enter ✌")}
            </div>
          </div>
        )}

        {/* WAYPOINT BANNER (Hans Nov 29 2026): the Globe as the vehicles'
            big waypoint map. Pick the order, then tap the world — the
            wire closes the Globe back to the cockpit on the set. MY
            WAYPOINT is the come-to-me order: the vehicle comes to where
            the player stands (his home ground). */}
        {waypointMode && !inSystem && (
          <div className="absolute left-1/2 top-2 z-30 w-max max-w-[94%] -translate-x-1/2">
            <div className="rounded-2xl border border-amber-300/40 bg-black/75 px-3 py-2 backdrop-blur-md">
              <p className="text-center text-[12px] font-semibold text-amber-100">
                {t("worldglobe.waypoint.title", "SET WAYPOINT — tap the world")}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => chooseWaypointPick("go-now")}
                  className={`flex min-h-[44px] items-center rounded-full border px-3 text-[11px] font-bold tracking-wider ${waypointPick === "go-now" ? "border-amber-300/60 bg-amber-500/25 text-amber-100" : "border-white/15 bg-white/10 text-zinc-300"}`}
                >
                  {t("worldglobe.waypoint.goNow", "GO NOW")}
                </button>
                <button
                  type="button"
                  onClick={() => chooseWaypointPick("on-command")}
                  className={`flex min-h-[44px] items-center rounded-full border px-3 text-[11px] font-bold tracking-wider ${waypointPick === "on-command" ? "border-amber-300/60 bg-amber-500/25 text-amber-100" : "border-white/15 bg-white/10 text-zinc-300"}`}
                >
                  {t("worldglobe.waypoint.onCommand", "ON MY COMMAND")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const home = markersRef.current.find((m) => m.id === "home");
                    const pos = home ?? currentHomeGlobePosition(state);
                    setGlobeWaypoint({ lat: pos.lat, lon: pos.lon, siteId: "home", mode: "come-to-me" });
                    exitWaypointMode();
                    playSelect();
                  }}
                  className="flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/10 px-3 text-[11px] font-bold tracking-wider text-zinc-100"
                >
                  {t("worldglobe.waypoint.comeToMe", "MY WAYPOINT · COME TO ME")}
                </button>
                <button
                  type="button"
                  onClick={() => { exitWaypointMode(); playDeselect(); }}
                  className="flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-bold tracking-wider text-zinc-400"
                >
                  {t("worldglobe.waypoint.cancel", "CANCEL")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* OWN-COLONY TAB (Hans, Nov 29 2026): when the globe centers
            on the player's OWN colony, the tab offers all three
            doors — ENTER COLONY · GO TO GROUND · GO TO POV — the
            commander's choice, never a forced path past his colony.
            Enter rides the cradle chain; Ground rides the presence
            return to the home ground; POV rides the same return —
            the survey stand is crossed into through a door on that
            ground (the door-gated law), and the tab says so on its
            face. The waypoint banner yields the top while it stands:
            setting a waypoint is the job of that moment. */}
        {colonyTab && !waypointMode && (
          <div className="absolute left-1/2 top-14 z-20 w-max max-w-[94%] -translate-x-1/2">
            <div
              data-testid="globe-colony-tab"
              className="rounded-2xl border border-amber-300/40 bg-black/75 px-3 py-2 backdrop-blur-md"
            >
              <p className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200/90">
                {t("worldglobe.colonyTab.title", "Your colony — choose your door")}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                {cradle.entry !== "INSIDE" && (
                  <button
                    type="button"
                    data-testid="globe-colony-tab-enter"
                    onClick={enterCradle}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-400 px-4 text-[12px] font-black tracking-wider text-zinc-950 hover:bg-amber-300"
                  >
                    <span aria-hidden>🏰</span>
                    {t("worldglobe.colonyTab.enter", "ENTER COLONY")}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="globe-colony-tab-ground"
                  onClick={goHomeGround}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 text-[12px] font-bold tracking-wider text-zinc-100"
                >
                  <span aria-hidden>🥾</span>
                  {t("worldglobe.colonyTab.ground", "GO TO GROUND")}
                </button>
                <button
                  type="button"
                  data-testid="globe-colony-tab-pov"
                  onClick={goHomeGround}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 text-[12px] font-bold tracking-wider text-zinc-100"
                >
                  <span aria-hidden>🔭</span>
                  {t("worldglobe.colonyTab.pov", "GO TO POV")}
                </button>
              </div>
              <p className="mt-1.5 text-center text-[11px] text-gray-300">
                {t("worldglobe.colonyTab.povNote", "The survey stand is entered through a door on your ground.")}
              </p>
              {colonyTabGate === "founding" && (
                <p
                  role="status"
                  data-testid="globe-colony-tab-gate"
                  className="mt-1.5 rounded-lg border border-amber-300/25 bg-amber-950/40 px-3 py-2 text-center text-[12px] leading-relaxed text-amber-100"
                >
                  {t("worldglobe.colonyTab.founding", "Your home ground is still being surveyed — the ground doors open once it stands.")}
                </p>
              )}
            </div>
          </div>
        )}

        {/* LOW-ORBIT READOUT (Hans Nov 29 2026): the commander's scan at
            the low-orbit rest — what's down there, in plain words, fed
            only by data the globe already carries. Going down is the
            player's choice; staying and watching is the other one. */}
        {descentUi && !inSystem && (
          <div className="absolute bottom-24 left-1/2 z-20 w-[21rem] max-w-[92%] -translate-x-1/2">
            <div className="rounded-2xl border border-white/15 bg-black/70 p-3 backdrop-blur-md">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200/90">
                {t("worldglobe.descent.kicker", "Low orbit — over the ground")}
              </p>
              <p className="mt-1 text-sm font-semibold text-white">
                {descentFeed
                  ? descentFeed.kind === "chorus"
                    ? t("worldglobe.descent.chorus", "Chorus battle")
                    : t("worldglobe.descent.fleet", "Fleet battle")
                  : descentMarker
                    ? descentMarker.label
                    : t("worldglobe.descent.destination", "Destination")}
              </p>
              {descentMarker?.sublabel ? (
                <p className="mt-0.5 text-xs text-zinc-300">{descentMarker.sublabel}</p>
              ) : null}
              <div className="mt-2 space-y-1 text-xs text-zinc-200">
                {descentFeed ? (
                  <>
                    <p>{t("worldglobe.descent.troops", "Troops committed:")} {descentFeed.troops}</p>
                    <p>
                      {t("worldglobe.descent.pressure", "Pressure:")}{" "}
                      {descentFeed.intensity >= 0.75
                        ? t("worldglobe.descent.pressureStorm", "Full storm")
                        : descentFeed.intensity >= 0.5
                          ? t("worldglobe.descent.pressureHeavy", "Heavy")
                          : descentFeed.intensity >= 0.25
                            ? t("worldglobe.descent.pressureSteady", "Steady")
                            : t("worldglobe.descent.pressureLight", "Light")}
                    </p>
                  </>
                ) : null}
                {descentUi.destination.kind === "battle" && !descentFeed ? (
                  <p className="text-amber-200">{t("worldglobe.descent.ended", "The fight below has ended.")}</p>
                ) : null}
                <p>{formatCoords(descentUi.destination.lat, descentUi.destination.lon)}</p>
                <p>
                  {descentUi.mode.kind === "ship"
                    ? t("worldglobe.descent.inShip", "Descent: in your ship")
                    : t("worldglobe.descent.onFoot", "Descent: on foot")}
                </p>
              </div>
              <div className="mt-3 flex gap-2">
                {!(descentUi.destination.kind === "battle" && !descentFeed) ? (
                  <button
                    type="button"
                    onClick={continueDescentNow}
                    className="flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-amber-400 px-3 text-[12px] font-black tracking-wider text-zinc-950 hover:bg-amber-300"
                  >
                    {t("worldglobe.descent.goDown", "GO DOWN — THROUGH THE FOG")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={abortDescent}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-white/20 bg-white/10 px-3 text-[12px] font-bold tracking-wider text-zinc-100"
                >
                  {t("worldglobe.descent.pullBack", "PULL BACK")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Detail sheet */}
        {selected && (
          <DetailSheet
            marker={selected}
            onClose={closeSheet}
            onAction={soonHint}
            hint={linkHint}
            onHivePick={selected.ref.kind === "home" ? startHivePick : undefined}
            hiveNote={selected.ref.kind === "home" ? (hiveBlockers[0] ?? null) : null}
            hiveSection={selected.ref.kind === "home" ? sectionId(homeSectionOf(state)) : undefined}
            hiveTemplateLine={selected.ref.kind === "home" ? templateSummary : undefined}
            templateShown={templateShown}
            onToggleTemplate={() => setTemplateShown((v) => !v)}
            // CRADLE ENTRY (slice 10): the home sheet's Enter button starts
            // the tap→focus→hover→descend chain (spec §10) instead of the
            // linking-pass note — the sheet is the fallback path.
            onEnterColony={selected.ref.kind === "home" ? enterCradle : undefined}
            // SHEET ACTIONS (owner 2026-10-13): real flows owned by the
            // World page — arena tab, raid party, husk claim, glean,
            // defense rally, site exploration.
            onEnterArena={onEnterArena}
            onEnterBeachhead={onEnterBeachhead}
            onRaidColony={onRaidColony}
            onClaimHuskColony={onClaimHuskColony}
            onGleanColony={onGleanColony}
            onRallyRaid={onRallyRaid}
            onExploreSite={onExploreSite}
            globeState={state}
            onLaunchExpedition={onLaunchExpedition}
            onQueueExpedition={onQueueExpedition}
            onDropQueuedRun={onDropQueuedRun}
            onClearExplorationQueue={onClearExplorationQueue}
            onCraftSite={onCraftSite}
            onPrepareSite={onPrepareSite}
            onOpenCircuitSite={onOpenCircuitSite}
          />
        )}

        {/* CRADLE ENTRY (slice 10): INSIDE renders the Cradle interior as
            the Z4 band — the world canvas stays live behind it. Placeholder
            panel reusing existing colony data for this slice (the
            illustrated 2D Plus art scene lands later); module logic is not
            rewritten. Buildings open as overlays in slice 11. */}
        {cradle.entry === "INSIDE" && !inSystem && (
          <CradleInteriorPanel state={state} onOpenModule={openModule} />
        )}

        {/* MODULE OVERLAY (slice 11): the open module rides OVER the live
            world — the canvas is a sibling and never unmounts. The URL
            mirrors as ?module=<id>; the back button closes the overlay. */}
        {cradle.module && cradle.entry === "INSIDE" && !inSystem && (
          <ModuleOverlay module={cradle.module} state={state} onClose={closeModule} />
        )}

        {/* Hive relocation confirmation (Hans, Oct 4 2026, WS-E) */}
        {hivePick && hiveCandidate && (
          <HiveConfirmPanel
            state={state}
            candidate={hiveCandidate}
            busy={hiveBusy}
            error={hiveError}
            onConfirm={confirmHiveMove}
            onCancel={cancelHivePick}
          />
        )}
      </div>
      <p className="mt-1.5 text-center text-[11px] text-gray-500">
        {inSystem
          ? t("worldglobe.hintSystem", "Drag to swing the orbits — tap a planet for its sheet. Zoom back in to return to your world.")
          : t("worldglobe.hint", "Drag to spin the world — tap a glowing marker for its story.")}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Detail sheet — beautiful, never an ugly popup
// ---------------------------------------------------------------------------

function DetailSheet({
  marker,
  onClose,
  onAction,
  hint,
  onHivePick,
  hiveNote,
  hiveSection,
  hiveTemplateLine,
  templateShown,
  onToggleTemplate,
  onEnterColony,
  onEnterArena,
  onEnterBeachhead,
  onRaidColony,
  onClaimHuskColony,
  onGleanColony,
  onRallyRaid,
  onExploreSite,
  globeState,
  onLaunchExpedition,
  onQueueExpedition,
  onDropQueuedRun,
  onClearExplorationQueue,
  onCraftSite,
  onPrepareSite,
  onOpenCircuitSite,
}: {
  marker: GlobeMarker;
  onClose: () => void;
  onAction: (label: string) => void;
  hint: string | null;
  /** SITE LAUNCH PAD (owner 2026-10-16): the colony state + the existing
   *  launch path, so a site sheet can explore in place. */
  globeState?: GameState;
  onLaunchExpedition?: (zoneId: string, scientists: number) => void;
  onQueueExpedition?: (zoneId: string, scientists: number) => void;
  onDropQueuedRun?: (itemId: string) => void;
  onClearExplorationQueue?: () => void;
  /** The shortage pop-up's BUILD step: passed through to the pad. */
  onCraftSite?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
  /** PREPARE WALKS (owner 2026-10-24): passed through to the pad. */
  onPrepareSite?: (zoneId: string, scientists: number) => void;
  /** CIRCUIT SIGNPOST (owner 2026-10-24): passed through to the pad. */
  onOpenCircuitSite?: (zoneId: string) => void;
  /** Hive relocation (WS-E): opens globe pick-mode from the home sheet. */
  onHivePick?: () => void;
  /** Inline blocker note shown under the relocate button (Hans's UI rule). */
  hiveNote?: string | null;
  /** THE SECTION (Wave 5): the home colony's grid section id, named on
   *  the home sheet (the world map reads the new truth). */
  hiveSection?: string;
  /** The stamped template's one-line read for this player, or null. */
  hiveTemplateLine?: string | null;
  /** Template overlay toggle state + flipper (Wave 5, Q5). */
  templateShown?: boolean;
  onToggleTemplate?: () => void;
  /** CRADLE ENTRY (slice 10): the home sheet's Enter button starts the
   *  tap→focus→hover→descend chain instead of the linking-pass note. */
  onEnterColony?: () => void;
  /** SHEET ACTIONS (owner 2026-10-13): real flows, threaded from the
   *  World page. A kind whose handler is missing keeps the linking-pass
   *  note; kinds with no flow anywhere in the game render no button. */
  onEnterArena?: () => void;
  onEnterBeachhead?: () => void;
  onRaidColony?: (colony: KnownColony, key: string) => void;
  onClaimHuskColony?: (colony: KnownColony, key: string) => void;
  onGleanColony?: (colony: KnownColony) => void;
  onRallyRaid?: (raid: IncomingRaidAlert) => void;
  onExploreSite?: (zone: Zone, tier: 1 | 2 | 3) => void;
}) {
  const t = useT();
  const meta = GLOBE_LAYER_META[marker.layer];

  return (
    <div
      role="dialog"
      aria-label={marker.label}
      className="absolute inset-x-0 bottom-0 z-20 max-h-[58%] overflow-y-auto rounded-t-2xl border-t bg-[#0a0d18]/95 backdrop-blur-md"
      style={{ borderTopColor: `${marker.color}66`, boxShadow: `0 -12px 48px ${marker.color}33` }}
    >
      <div className="flex justify-center pt-2">
        <div className="h-1 w-10 rounded-full bg-white/25" />
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("worldglobe.close", "Close")}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-base text-white"
      >
        ✕
      </button>

      <div className="flex gap-3 px-4 pb-5 pt-1">
        <SheetArt marker={marker} playerRace={globeState?.race} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: marker.color }}>
            {t(`worldglobe.layer.${marker.layer}`, meta.label)}
          </p>
          <h3 className="mt-0.5 text-[17px] font-bold leading-tight text-white">{marker.label}</h3>
          <p className="mt-0.5 text-[12px] text-gray-400">{marker.sublabel}</p>
          {/* COORDINATES (owner 2026-10-16): every place carries its pair —
              the same numbers chat linkifies and the index searches. */}
          <p dir="ltr" className="mt-0.5 text-[12px] font-bold tracking-wide text-sky-300">
            {formatCoords(marker.lat, marker.lon)}
          </p>
          <SheetStats marker={marker} />
        </div>
      </div>

      <div className="px-4 pb-4">
        <SheetActions
          marker={marker}
          hiveSection={hiveSection}
          hiveTemplateLine={hiveTemplateLine}
          templateShown={templateShown}
          onToggleTemplate={onToggleTemplate}
          onAction={onAction}
          onHivePick={onHivePick}
          hiveNote={hiveNote}
          onEnterColony={onEnterColony}
          onEnterArena={onEnterArena}
          onEnterBeachhead={onEnterBeachhead}
          onRaidColony={onRaidColony}
          onClaimHuskColony={onClaimHuskColony}
          onGleanColony={onGleanColony}
          onRallyRaid={onRallyRaid}
          onExploreSite={onExploreSite}
        />
        {/* SITE LAUNCH PAD (owner 2026-10-16, REDUNDANCY BY DESIGN): a
            world site's sheet answers "can I explore it?" in place and
            commits the launch right here — the hangar stays as the
            other door for players who prefer it. */}
        {marker.ref.kind === "site" && globeState && onLaunchExpedition && (
          marker.ref.spent ? (
            // LIVING SITES: a retired site inside its grace window —
            // the sheet says so honestly and offers no launch. After
            // grace the marker is simply gone.
            <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-3" data-testid="site-spent-note">
              <SiteStabilityRead state={globeState} zoneId={marker.ref.zone.id} />
            </div>
          ) : (
            <SiteLaunchPad state={globeState} zone={marker.ref.zone} onLaunch={onLaunchExpedition} onCraft={onCraftSite} onOpenCircuit={onOpenCircuitSite} onPrepare={onPrepareSite ? (zone, sci) => onPrepareSite(zone.id, sci) : undefined} onQueueRun={onQueueExpedition} onDropQueuedRun={onDropQueuedRun} onClearExplorationQueue={onClearExplorationQueue} />
          )
        )}
        {hint && (
          <p role="status" className="mt-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[12px] text-gray-300">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

function SheetArt({ marker, playerRace }: { marker: GlobeMarker; playerRace?: GameState["race"] }) {
  const r = marker.ref;
  // SITE ARTWORK (owner 2026-10-25): a world site's sheet wears the
  // site's own painted ground — the yield in the ground, alive — never
  // the canvas glyph the zero-dots fallback below still gives kinds
  // that carry no ground of their own.
  if (r.kind === "site") {
    return (
      <SiteArt
        zone={r.zone}
        playerRace={playerRace}
        variant="sheet"
        spent={!!r.spent}
        className="h-24 w-36 shrink-0 rounded-lg border border-white/15"
      />
    );
  }
  let src: string | null = null;
  let alt = "";
  if (r.kind === "chorus") {
    src = "/" + r.site.art;
    alt = `Grade ${r.site.gradeLabel} Chorus site`;
  } else if (r.kind === "colony" || r.kind === "home") {
    const raceId = r.kind === "colony" ? r.colony.race : undefined;
    if (raceId) {
      try { src = racePortrait(raceId); } catch { src = null; }
      alt = "Colony";
    }
  }
  if (!src) {
    // Zero-dots audit (WS3): no plain-circle gradient placeholder — the
    // marker's own globe icon rides here, so sheet and world read
    // identically (shape, not color).
    return (
      <img
        src={globeIconURL(marker.icon, marker.color)}
        alt=""
        aria-hidden
        className="h-20 w-16 shrink-0 rounded-lg border object-contain p-2"
        style={{
          borderColor: `${marker.color}55`,
          background: "rgba(0,0,0,0.4)",
          boxShadow: `0 0 18px ${marker.color}33`,
        }}
        loading="lazy"
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="h-24 w-20 shrink-0 rounded-lg border object-cover"
      style={{ borderColor: `${marker.color}55`, boxShadow: `0 0 18px ${marker.color}44` }}
      loading="lazy"
    />
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-white/5 px-2 py-1.5">
      <div className="text-[9px] font-bold uppercase tracking-wider text-gray-500">{k}</div>
      <div className="text-[13px] font-semibold text-gray-100">{v}</div>
    </div>
  );
}

function SheetStats({ marker }: { marker: GlobeMarker }) {
  const t = useT();
  const r = marker.ref;
  if (r.kind === "chorus") {
    const s = r.site;
    return (
      <div className="mt-2">
        {s.isHeart && (
          <p className="mb-1.5 rounded-lg border border-red-400/40 bg-red-950/50 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-red-200">
            {t(
              "worldglobe.chorusHeart",
              "❖ The Chorus Heart — endgame. Bring a full rally at max reverb."
            )}
          </p>
        )}
        <div className="grid grid-cols-2 gap-1.5">
          <Stat k={t("worldglobe.strength", "Strength")} v={s.strength.toLocaleString()} />
          <Stat k={t("worldglobe.garrison", "Garrison")} v={s.garrisonTroops.toLocaleString()} />
          <Stat k={t("worldglobe.recTroops", "Rec. troops")} v={s.recommendedTroops.toLocaleString()} />
          <Stat k={t("worldglobe.recReverb", "Rec. reverb")} v={s.recommendedReverb.toLocaleString()} />
        </div>
      </div>
    );
  }
  if (r.kind === "site") {
    return (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat k={t("worldglobe.tier", "Tier")} v={`T${r.tier}`} />
        <Stat k={t("worldglobe.risk", "Risk")} v={`${r.zone.risk}/100`} />
        <Stat k={t("worldglobe.embers", "Embers")} v={`${r.zone.emberYield}`} />
        <Stat k={t("worldglobe.chorusRisk", "Chorus risk")} v={`${Math.round(r.zone.chorusRisk * 100)}%`} />
      </div>
    );
  }
  if (r.kind === "colony") {
    const c = r.colony;
    return (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat k={t("worldglobe.status", "Status")} v={c.status} />
        {typeof c.reverb === "number" && (
          <Stat k={t("worldglobe.reverb", "Reverb")} v={c.reverb.toLocaleString()} />
        )}
        {typeof c.approxTroops === "number" && (
          <Stat k={t("worldglobe.troops", "Troops")} v={`~${c.approxTroops.toLocaleString()}`} />
        )}
      </div>
    );
  }
  if (r.kind === "raid") {
    const rd = r.raid;
    return (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat k={t("worldglobe.from", "From")} v={rd.attackerWorldName || "?"} />
        <Stat k={t("worldglobe.ships", "Ships")} v={`${rd.shipCount}`} />
      </div>
    );
  }
  if (r.kind === "satellite") {
    return (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat k={t("worldglobe.watches", "Watches")} v={r.zoneName} />
        <Stat k={t("worldglobe.coverage", "Coverage")} v={t("worldglobe.coverageVisual", "Visual map only")} />
      </div>
    );
  }
  if (r.kind === "beachhead") {
    return (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat k={t("worldglobe.beachhead", "Beachhead")} v={t("worldglobe.beachheadOpen", "Open ground")} />
        <Stat k={t("worldglobe.knownTo", "Known to")} v={t("worldglobe.knownToAll", "Everyone")} />
      </div>
    );
  }
  if (r.kind === "arena") {
    return (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat k={t("worldglobe.arenaOpen", "Open to")} v={t("worldglobe.arenaOpenAll", "Everybody")} />
        <Stat k={t("worldglobe.arenaFights", "Fights")} v={t("worldglobe.arenaModes", "Practice · duels")} />
      </div>
    );
  }
  return null;
}

function ActionButton({ label, primary, onClick }: { label: string; primary?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      // BUTTON LAW (44px floor): py-2.5 + 13px text rendered 39.5px tall —
      // measured by the Oct 22 fix wave on the site sheet's Explore button.
      // min-h-[44px] is this file's floor utility (globe chrome, red 2.2).
      className={`flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-[13px] font-bold ${
        primary
          ? "bg-red-500/80 text-white shadow-[0_0_16px_rgba(239,68,68,0.45)]"
          : "border border-white/15 bg-white/5 text-gray-100"
      }`}
    >
      {label}
    </button>
  );
}

function SheetActions({
  marker,
  onAction,
  onHivePick,
  hiveNote,
  hiveSection,
  hiveTemplateLine,
  templateShown,
  onToggleTemplate,
  onEnterColony,
  onEnterArena,
  onEnterBeachhead,
  onRaidColony,
  onClaimHuskColony,
  onGleanColony,
  onRallyRaid,
  onExploreSite,
}: {
  marker: GlobeMarker;
  onAction: (label: string) => void;
  onHivePick?: () => void;
  hiveNote?: string | null;
  /** THE SECTION + TEMPLATE (Wave 5): the home sheet names the
   *  colony's grid section and the stamped template's advice line,
   *  with the overlay toggle. Home sheets only. */
  hiveSection?: string;
  hiveTemplateLine?: string | null;
  templateShown?: boolean;
  onToggleTemplate?: () => void;
  /** CRADLE ENTRY (slice 10): the home sheet's Enter button starts the
   *  entry chain — the sheet is the fallback path, the gesture the fast one. */
  onEnterColony?: () => void;
  /** SHEET ACTIONS (owner 2026-10-13): real flows owned by the World
   *  page. Wired = the button DOES it. Unwired = the linking-pass note
   *  (standalone/test usage). No flow anywhere in the game = no button. */
  onEnterArena?: () => void;
  onEnterBeachhead?: () => void;
  onRaidColony?: (colony: KnownColony, key: string) => void;
  onClaimHuskColony?: (colony: KnownColony, key: string) => void;
  onGleanColony?: (colony: KnownColony) => void;
  onRallyRaid?: (raid: IncomingRaidAlert) => void;
  onExploreSite?: (zone: Zone, tier: 1 | 2 | 3) => void;
}) {
  const t = useT();
  const r = marker.ref;
  const go = (label: string) => () => onAction(label);

  if (r.kind === "chorus") {
    // INTEL ONLY (owner 2026-10-13): the raid engine targets colonies —
    // no "launch raid at a Chorus site" flow exists anywhere in the game
    // yet, so the sheet carries its intel (strength / garrison / rec.
    // force above) and NO fake launch button. Hans's rule: a button
    // that does nothing is worse than no button.
    return null;
  }
  if (r.kind === "home") {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {/* CRADLE ENTRY (slice 10): when the entry flow is wired, Enter
              starts the tap→focus→hover→descend chain; otherwise it keeps
              the honest linking-pass note (Hans's UI rule — never a dead
              button). */}
          <ActionButton
            primary
            label={t("worldglobe.enterColony", "Enter colony")}
            onClick={onEnterColony ?? go(t("worldglobe.enterColony", "Enter colony"))}
          />
          {/* HIVE RELOCATION (Hans, Oct 4 2026, WS-E): always tappable — a
              tap while blocked shows the blocker inline (Hans's UI rule). */}
          {onHivePick && (
            <ActionButton label={t("worldglobe.relocateHive", "📍 Relocate to hive")} onClick={onHivePick} />
          )}
        </div>
        {hiveNote && (
          <p role="status" className="rounded-lg border border-amber-300/25 bg-amber-950/40 px-3 py-2 text-[12px] leading-relaxed text-amber-100">
            {hiveNote}
          </p>
        )}
        {/* THE SECTION + THE TEMPLATE (Wave 5 — the world map reads
            the new truth): the home sheet names the colony's grid
            section, carries the stamped template's advice line for
            this player, and flips the overlay that draws the slots. */}
        {hiveSection && (
          <div className="rounded-lg bg-white/5 px-3 py-2">
            <div className="text-[9px] font-bold uppercase tracking-wider text-gray-500">
              {t("worldglobe.hiveYourGround", "Your ground")}
            </div>
            <div className="text-[13px] font-semibold text-gray-100">
              {t("worldglobe.hiveYourSection", "Your section: {section}", { section: hiveSection })}
            </div>
            {hiveTemplateLine && (
              <p className="mt-0.5 text-[12px] leading-relaxed text-gray-300">{hiveTemplateLine}</p>
            )}
            {hiveTemplateLine && onToggleTemplate && (
              <button
                type="button"
                onClick={onToggleTemplate}
                className="mt-1.5 flex min-h-[44px] items-center rounded-full border border-white/20 bg-white/10 px-3 text-[11px] font-bold text-white"
              >
                {templateShown
                  ? t("worldglobe.hiveTemplateHide", "Hide template")
                  : t("worldglobe.hiveTemplateShow", "Show template on the globe")}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  if (r.kind === "colony") {
    const c = r.colony;
    return (
      <div className="flex flex-wrap gap-2">
        {c.status === "husk" ? (
          <ActionButton
            primary
            label={t("worldglobe.claimHusk", "Claim as sub colony")}
            onClick={onClaimHuskColony ? () => onClaimHuskColony(c, r.key) : go(t("worldglobe.claimHusk", "Husk claim"))}
          />
        ) : (
          <>
            <ActionButton
              primary
              label={t("worldglobe.raid", "Raid")}
              onClick={onRaidColony ? () => onRaidColony(c, r.key) : go(t("worldglobe.raid", "Raid"))}
            />
            {c.status === "abandoned" && (
              <ActionButton
                label={t("worldglobe.glean", "Glean")}
                onClick={onGleanColony ? () => onGleanColony(c) : go(t("worldglobe.glean", "Glean"))}
              />
            )}
          </>
        )}
      </div>
    );
  }
  if (r.kind === "site") {
    // LIVING SITES: spent ground offers no Explore — the sheet's spent
    // note below is its whole story.
    if (r.spent) return null;
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          primary
          label={t("worldglobe.explore", "Explore")}
          onClick={onExploreSite ? () => onExploreSite(r.zone, r.tier) : go(t("worldglobe.explore", "Explore"))}
        />
      </div>
    );
  }
  if (r.kind === "raid") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          primary
          label={t("worldglobe.rallyDefense", "🛡️ Rally the defense")}
          onClick={onRallyRaid ? () => onRallyRaid(r.raid) : go(t("worldglobe.rallyDefense", "Defense rally"))}
        />
      </div>
    );
  }
  if (r.kind === "satellite") {
    // INTEL ONLY: coverage is a map read (the stats above say what the
    // satellite watches) — there is no coverage-details flow to open.
    return null;
  }
  if (r.kind === "beachhead") {
    // WIRED (layout Slice 1, Oct 15 2026): the beachhead is a place of
    // its own now — a full-screen page — so the marker's sheet launches
    // it, the arena pattern. Unwired (standalone use) keeps the honest
    // linking-pass note; never a dead button.
    const enter = onEnterBeachhead ?? go(t("worldglobe.enterBeachhead", "Beachhead entry"));
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton primary label={t("worldglobe.enterBeachhead", "⚔️ ENTER BEACHHEAD")} onClick={enter} />
      </div>
    );
  }
  if (r.kind === "arena") {
    // WIRED (owner 2026-10-13): the arena is a real place — its own tab
    // with practice, duels, AND the public ladder. Both buttons go
    // there; this was the owner's headline dead tap ("enter arena,
    // nothing happens").
    const enter = onEnterArena ?? go(t("worldglobe.enterArena", "Arena entry"));
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton primary label={t("worldglobe.enterArena", "🏟️ ENTER ARENA")} onClick={enter} />
        <ActionButton label={t("worldglobe.arenaLadder", "View the ladder")} onClick={onEnterArena ?? go(t("worldglobe.arenaLadder", "Arena ladder"))} />
      </div>
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// Hive relocation confirmation (Hans, Oct 4 2026, WS-E)
// ---------------------------------------------------------------------------

function HiveConfirmPanel({
  state,
  candidate,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  state: GameState;
  candidate: { lat: number; lon: number };
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const from = currentHomeGlobePosition(state);
  const cost = hiveMoveCost(from, candidate);
  // THE SECTION + THE Q1 WARNING (Wave 5): the pick resolves to its
  // grid section — the panel names it — and the placement judge's
  // clearance warnings ride along (a stranger's Trebuchet reach is
  // named, never a refusal: free roam).
  const destSection = sectionOfPosition(clampHiveCandidate(candidate), DEFAULT_WORLD_SIZE);
  const placementWarnings = judgePlacement(
    DEFAULT_WORLD_SIZE,
    placedColoniesForState(state),
    destSection,
    state.gameId ?? "",
  ).warnings;
  const allies = alliedKnownColonies(state);
  const meanNow = meanAllyDistanceKm(allies, from);
  const meanNew = meanAllyDistanceKm(allies, candidate);
  const delta = meanNew - meanNow;
  const fmtKm = (km: number) => `${Math.round(km).toLocaleString()} km`;
  const closer = delta <= 0;

  return (
    <div
      role="dialog"
      aria-label={t("worldglobe.hiveConfirmTitle", "Confirm hive relocation")}
      className="absolute inset-x-0 bottom-0 z-20 max-h-[62%] overflow-y-auto rounded-t-2xl border-t border-amber-300/40 bg-[#0a0d18]/95 backdrop-blur-md"
      style={{ boxShadow: "0 -12px 48px rgba(251,191,36,0.25)" }}
    >
      <div className="flex justify-center pt-2">
        <div className="h-1 w-10 rounded-full bg-white/25" />
      </div>
      <div className="px-4 pb-5 pt-1">
        <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
          {t("worldglobe.hiveConfirmKicker", "Hive relocation")}
        </p>
        <h3 className="mt-0.5 text-[17px] font-bold leading-tight text-white">
          {t("worldglobe.hiveConfirmTitle", "Move your colony here?")}
        </h3>
        <p className="mt-0.5 text-[12px] text-gray-400">
          {t("worldglobe.hivePoint", "Hive point: {lat}°, {lon}°", {
            lat: candidate.lat.toFixed(1),
            lon: candidate.lon.toFixed(1),
          })}
        </p>
        <p className="mt-0.5 text-[12px] font-semibold text-amber-200/90">
          {t("worldglobe.hiveSection", "Section {section} — your colony will stand at its centre.", {
            section: sectionId(destSection),
          })}
        </p>
        {placementWarnings.map((w) => (
          <p
            key={w}
            role="status"
            className="mt-1.5 rounded-lg border border-amber-300/25 bg-amber-950/40 px-3 py-2 text-[12px] leading-relaxed text-amber-100"
          >
            {w}
          </p>
        ))}

        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Stat
            k={t("worldglobe.hiveDistance", "Distance")}
            v={`${cost.distanceDeg.toFixed(1)}° · ${fmtKm(cost.distanceKm)}`}
          />
          <Stat
            k={t("worldglobe.hiveCost", "Cost")}
            v={t("worldglobe.hiveCostValue", "{supplies} supplies + {fuel} fuel", {
              supplies: cost.supplies.toLocaleString(),
              fuel: cost.fuel.toLocaleString(),
            })}
          />
          <div className="col-span-2 rounded-lg bg-white/5 px-2 py-1.5">
            <div className="text-[9px] font-bold uppercase tracking-wider text-gray-500">
              {t("worldglobe.hiveResponse", "War-band response")}
            </div>
            <div className="text-[13px] font-semibold text-gray-100">
              {allies.length === 0
                ? t(
                    "worldglobe.hiveNoAllies",
                    "No allied colonies on your map yet — your hive sets the rally point alone.",
                  )
                : t(
                    "worldglobe.hiveResponseValue",
                    "{n} allied {word}: mean {now} → {next} ({dir} by {delta})",
                    {
                      n: allies.length,
                      word:
                        allies.length === 1
                          ? t("worldglobe.hiveColonyOne", "colony")
                          : t("worldglobe.hiveColonyMany", "colonies"),
                      now: fmtKm(meanNow),
                      next: fmtKm(meanNew),
                      dir: closer
                        ? t("worldglobe.hiveCloser", "closer")
                        : t("worldglobe.hiveFarther", "farther"),
                      delta: fmtKm(Math.abs(delta)),
                    },
                  )}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton
            primary
            label={busy ? t("worldglobe.hiveMoving", "Moving…") : t("worldglobe.hiveConfirm", "✅ Confirm relocation")}
            onClick={onConfirm}
          />
          <ActionButton label={t("worldglobe.cancel", "Cancel")} onClick={onCancel} />
        </div>
        {error && (
          <p role="status" className="mt-2 rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 text-[12px] leading-relaxed text-red-100">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cradle interior — the INSIDE band (slice 10)
// ---------------------------------------------------------------------------

/** INSIDE renders the Cradle interior as the Z4 band — the world canvas stays
 *  live behind it (the one hard rule). PLACEHOLDER for this slice: reuses
 *  existing colony data (name, supplies, embers, energy) and the game-wide
 *  SceneHeader (location name + live UTC clock, Hans Oct 5). The
 *  illustrated 2D Plus art scene — buildings as clickable links — lands in
 *  a later slice; no module logic is rewritten here. Buildings open as
 *  overlays (slice 11). */
function CradleInteriorPanel({
  state,
  onOpenModule,
}: {
  state: GameState;
  /** Slice 11: tap a building → its module opens as an overlay. */
  onOpenModule: (id: CradleModuleId) => void;
}) {
  const t = useT();
  const colonyLabel = state.playerName
    ? colonyMarkerName(state.playerName)
    : t("worldglobe.yourColony", "Your colony");
  const supplies = state.resources?.supplies ?? 0;
  const embers = state.resources?.embers ?? 0;
  const energy = state.energy ?? 0;

  return (
    <div
      role="dialog"
      aria-label={t("worldglobe.cradleInteriorTitle", "Cradle interior")}
      className="absolute inset-x-0 bottom-0 z-20 max-h-[62%] overflow-y-auto rounded-t-2xl border-t border-amber-300/40 bg-[#0a0d18]/95 backdrop-blur-md"
      style={{ boxShadow: "0 -12px 48px rgba(251,191,36,0.25)" }}
    >
      <div className="flex justify-center pt-2">
        <div className="h-1 w-10 rounded-full bg-white/25" />
      </div>
      <div className="px-4 pb-5 pt-1">
        <SceneHeader
          name={colonyLabel}
          sub={t("worldglobe.cradleInteriorSub", "Cradle interior — preview")}
          band="Z4"
        />
        <p className="mt-1.5 text-[11px] leading-relaxed text-gray-500">
          {t(
            "worldglobe.cradleInteriorNote",
            "PREVIEW — the illustrated Cradle art scene lands in a later slice. The world stays live behind this panel; pinch out (or Leave) to ascend.",
          )}
        </p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <Stat k={t("worldglobe.supplies", "Supplies")} v={supplies.toLocaleString()} />
          <Stat k={t("worldglobe.embers", "Embers")} v={embers.toLocaleString()} />
          <Stat k={t("worldglobe.energy", "Energy")} v={`${energy}`} />
        </div>
        {/* Slice 11: the buildings. Each opens its module as an overlay
            over the live world — the URL mirrors (?module=), the back
            button closes, the canvas never unmounts. */}
        <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label={t("worldglobe.buildings", "Buildings")}>
          {cradleModuleIds().map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenModule(id)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-[13px] font-bold text-gray-100"
            >
              <span aria-hidden>🏛️</span>
              {cradleModuleLabel(id)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
