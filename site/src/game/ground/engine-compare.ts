// ============================================================================
// ENGINE COMPARE — Stage 1 proof slice for the GPU renderer swap
// (Hans's engine ruling, Nov 19 2026: the CPU per-pixel software renderer
// mangles the painted vehicle skins and crashes phones; the ART is not
// the convict — the rendering pass is. Drop in a GPU engine — PixiJS /
// WebGL — that draws the SAME scene from the SAME art.)
//
// DEV ONLY. This module is imported solely by src/routes/engine-compare.tsx
// behind an explicit ?on=1 flag. Nothing in the shipped player path
// imports it; the default ground renders exactly as before.
//
// THE SCENE CONTRACT (read out of GroundView.tsx + the game modules —
// the GPU side draws the same scene the software raycaster draws):
//   · Camera: thirdPersonCamera() (ground-model.ts) — boom 6.5 m behind
//     the hero, rise 2.6 m, reading over a 1.5 m shoulder point. POV
//     view scale 0.5 → viewFov(0.5) ≈ 110.4° (view-projection.ts).
//     Projection is the game's own projectPt: dp = relX·sinYaw +
//     relZ·cosYaw (culled ≤ 0.3), x = cx + lat·proj/dp, y = hy −
//     (h − cam.height)·proj/dp, hy = H/2 + cam.pitch·proj.
//   · Layers, back to front: (1) the baked sky band (bakeSkyBand — one
//     standing dusk grade; the ground has NO day/night cycle), (2) the
//     floor — bakeFloorMap
//     weights (basalt/scorch/path/debris; ash = 1 − basalt − scorch)
//     blending the three painterly material tiles (bakeMaterialTiles,
//     world-meter scales ASH 8 m / BASALT 10 m / SCORCH 8 m), the worn
//     path lerped toward (148,134,114), debris speckle by latticeHash,
//     distance shade 1/(1+d·0.0021) and fog toward (44,35,29) over
//     FAR = 300 m, (3) figures far → near with contact shadows
//     (ellipse, rgba(0,0,0,0.42)). (The frame's sky fill also carries
//     a ridge-silhouette branch that never reaches the shipped
//     frame — probed live; see the note at the ground build below.)
//   · Figures: hero 1.92 m tall wearing the figureSkinCanvas body
//     texturized (seed 501, grime 0.75, fleck [216,110,40]); the Doom
//     Buggy 2.6 m tall and the command ship (Scout) 7 m tall, both
//     painted five-master sets chosen by buggyViewBlend(heading,
//     cameraYaw) with its crossfade band + flank flips. Vehicles are
//     drawn from their RAW masters — no texturize — so this slice
//     renders the identical pixels the game loads.
//   · Terrain: the drive reads the game's own sampler (the probe's
//     terrain() door) at each subject's feet and hands the heights
//     in; figures stand on their measured heights and the camera's
//     height is made absolute with the hero's, exactly as the frame
//     does. The ground MESH rides the hero's height (the apron is
//     gentle; per-vertex heightfield displacement is Stage-2 work).
//     The production floor's hillshade/contour light and near-field
//     detail-tile grain are distance/terrain shading ON TOP of the
//     same materials — also Stage-2, named in the checkpoint; they
//     do not touch the vehicle skins this slice exists to judge.
//     Distance shade + fog ARE applied, baked per texel from the
//     slice's one fixed camera (in the full swap they are uniforms).
// ============================================================================

import {
  Application,
  Container,
  Graphics,
  Mesh,
  MeshGeometry,
  Sprite,
  Texture,
} from "pixi.js";
import {
  ASH_TILE_M,
  BASALT_TILE_M,
  SCORCH_TILE_M,
  bakeFloorMap,
  bakeMaterialTiles,
  bakeSkyBand,
  latticeHash,
  texturizeFigure,
  type FloorMap,
} from "./ground-art";
import {
  FIGURE_HEIGHT,
  thirdPersonCamera,
  type GroundBox,
  type Pose,
} from "./ground-model";
import { viewFov, VIEW_SCALE_DEFAULT } from "./view-projection";
import {
  artCanvas,
  buggySkinFor,
  groundShipArtAngles,
  type BuggyAngle,
  type BuggySkin,
} from "./buggy-skins";
import { buggyViewBlend } from "./vehicles";

// GroundView.tsx scene constants (the home field the slice stands on).
const FIELD_W = 520;
const FIELD_D = 320;
const FAR_M = 300;
const FOG_RGB: readonly [number, number, number] = [44, 35, 29];
const BUGGY_HEIGHT_M = 2.6; // GroundView's vehicle figure height
const SHIP_HEIGHT_M = 7; // the Scout's drawn height (altitude → +7)

export interface EngineCompareVehicle {
  x: number;
  z: number;
  heading: number;
}

export interface EngineCompareOpts {
  pose: Pose;
  buggy: EngineCompareVehicle | null;
  ship: (EngineCompareVehicle & { altitudeM: number }) | null;
  race: string;
  shipClass: string;
  /** The boom length the game itself used (the device record's
   *  boomZoomM, read by the drive) — fed through thirdPersonCamera
   *  against the command-center box, so the march shortens it
   *  exactly as the game's own frame shortened it at the door. */
  boomLenM?: number;
  /** Resolution scale for the frame-cost probe (1 = full device
   *  resolution; the drive also samples 0.5 to show how the cost
   *  scales with pixels). */
  resolutionScale?: number;
  /** Terrain heights (the game's own sampler, read by the drive off
   *  the probe's terrain() door) at the hero's, buggy's and ship's
   *  ground. The frame's cam.height is absolute (rig + terrain at
   *  the hero) and every figure stands on its own terrain height. */
  groundH?: { hero: number; buggy: number; ship: number };
}

export interface EngineCompareStats {
  frames: number;
  medianFrameMs: number;
  meanFrameMs: number;
  fps: number;
  over25MsPct: number;
  meanRenderMs: number;
}

export interface EngineCompareHandle {
  stats: () => EngineCompareStats & { error?: string };
  destroy: () => void;
}

// ---- the game's projection, restated (GroundView.tsx projectPt) ------
// Same math, same constants; terrain height is the flat apron datum (0)
// for every point in the slice — see the header note.

interface Projector {
  proj: number;
  cam: { x: number; z: number; height: number; yaw: number; pitch: number };
  project: (wx: number, wz: number, h: number) => { x: number; y: number; dp: number } | null;
}

function makeProjector(w: number, h: number, cam: { x: number; z: number; height: number; yaw: number; pitch: number }): Projector {
  const fov = viewFov(VIEW_SCALE_DEFAULT);
  const proj = w / 2 / Math.tan(fov / 2);
  const cx = w / 2;
  const hy = h / 2 + cam.pitch * proj;
  const sY = Math.sin(cam.yaw);
  const cY = Math.cos(cam.yaw);
  return {
    proj,
    cam,
    project: (wx, wz, hh) => {
      const relX = wx - cam.x;
      const relZ = wz - cam.z;
      const dp = relX * sY + relZ * cY;
      if (dp <= 0.3) return null;
      const lat = relX * cY - relZ * sY;
      return { x: cx + (lat * proj) / dp, y: hy - ((hh - cam.height) * proj) / dp, dp };
    },
  };
}

// ---- small canvas helpers ----------------------------------------------

function bakedToCanvas(b: { w: number; h: number; data: Uint8ClampedArray }): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = b.w;
  c.height = b.h;
  const g = c.getContext("2d")!;
  const img = g.createImageData(b.w, b.h);
  img.data.set(b.data);
  g.putImageData(img, 0, 0);
  return c;
}

/** The baked tiles' shape (ground-art's BakedPixels, restated —
 *  that type is module-local there). */
interface BakedTile {
  size: number;
  data: Uint8ClampedArray;
}

/** Bilinear sample of a periodic baked tile at texel-space coords. */
function sampleTile(t: BakedTile, u: number, v: number, out: number[]): void {
  const s = t.size;
  const wrap = (n: number) => ((n % s) + s) % s;
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const fx = u - x0;
  const fy = v - y0;
  const i00 = (wrap(y0) * s + wrap(x0)) * 4;
  const i10 = (wrap(y0) * s + wrap(x0 + 1)) * 4;
  const i01 = (wrap(y0 + 1) * s + wrap(x0)) * 4;
  const i11 = (wrap(y0 + 1) * s + wrap(x0 + 1)) * 4;
  for (let ch = 0; ch < 3; ch++) {
    out[ch] =
      (t.data[i00 + ch] * (1 - fx) + t.data[i10 + ch] * fx) * (1 - fy) +
      (t.data[i01 + ch] * (1 - fx) + t.data[i11 + ch] * fx) * fy;
  }
}

// ---- the floor, baked to an RGB texture ---------------------------------
// The frame's floor pass, texel for texel in spirit: floor-map weights
// (bilinear; path/debris nearest; outside the bake = open ash) blending
// the three material tiles at their world-meter scales, the path lerp,
// the debris speckle, then distance shade + fog measured from the
// slice's fixed camera. Skipped (Stage-2 shading, see header): the
// hillshade/contour light, the near-field detail grain, the ember
// breathe phase (baked at phase 1.0).

function bakeGroundRGB(
  cxM: number,
  czM: number,
  sizeM: number,
  texPerM: number,
  camX: number,
  camZ: number,
  tiles: ReturnType<typeof bakeMaterialTiles>,
  fmap: FloorMap,
): HTMLCanvasElement {
  const S = Math.max(2, Math.round(sizeM * texPerM));
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const smp = [0, 0, 0];
  for (let row = 0; row < S; row++) {
    const wz = czM - sizeM / 2 + (row + 0.5) / texPerM;
    for (let col = 0; col < S; col++) {
      const wx = cxM - sizeM / 2 + (col + 0.5) / texPerM;
      // floor-map weights, exactly as the frame reads them
      const gx = (wx + FIELD_W / 2) * fmap.scale - 0.5;
      const gz = (wz + FIELD_D / 2) * fmap.scale - 0.5;
      const outside = gx < 0 || gz < 0 || gx > fmap.w - 1 || gz > fmap.h - 1;
      let wB = 0;
      let wS = 0;
      let pathW = 0;
      let debrisW = 0;
      if (!outside) {
        let ix = Math.floor(gx);
        let iz = Math.floor(gz);
        const fx = gx - ix;
        const fz = gz - iz;
        ix = Math.min(fmap.w - 2, Math.max(0, ix));
        iz = Math.min(fmap.h - 2, Math.max(0, iz));
        const fmD = fmap.data;
        const fmW = fmap.w;
        const o00 = (iz * fmW + ix) * 4;
        const o10 = o00 + 4;
        const o01 = o00 + fmW * 4;
        const o11 = o01 + 4;
        wB = ((fmD[o00] * (1 - fx) + fmD[o10] * fx) * (1 - fz) + (fmD[o01] * (1 - fx) + fmD[o11] * fx) * fz) / 255;
        wS = ((fmD[o00 + 1] * (1 - fx) + fmD[o10 + 1] * fx) * (1 - fz) + (fmD[o01 + 1] * (1 - fx) + fmD[o11 + 1] * fx) * fz) / 255;
        const nxi = Math.min(fmW - 1, Math.max(0, Math.round(gx)));
        const nzi = Math.min(fmap.h - 1, Math.max(0, Math.round(gz)));
        const no = (nzi * fmW + nxi) * 4;
        pathW = fmD[no + 2] / 255;
        debrisW = fmD[no + 3] / 255;
      }
      const wA = Math.max(0, 1 - wB - wS);
      let r = 0;
      let g = 0;
      let b = 0;
      if (wA > 0.03) {
        sampleTile(tiles.ash, wx * (tiles.ash.size / ASH_TILE_M) - 0.5, wz * (tiles.ash.size / ASH_TILE_M) - 0.5, smp);
        r += smp[0] * wA;
        g += smp[1] * wA;
        b += smp[2] * wA;
      }
      if (wB > 0.03) {
        sampleTile(tiles.basalt, wx * (tiles.basalt.size / BASALT_TILE_M) - 0.5, wz * (tiles.basalt.size / BASALT_TILE_M) - 0.5, smp);
        r += smp[0] * wB;
        g += smp[1] * wB;
        b += smp[2] * wB;
      }
      if (wS > 0.03) {
        sampleTile(tiles.scorch, wx * (tiles.scorch.size / SCORCH_TILE_M) - 0.5, wz * (tiles.scorch.size / SCORCH_TILE_M) - 0.5, smp);
        r += smp[0] * wS;
        g += smp[1] * wS;
        b += smp[2] * wS;
      }
      if (pathW > 0.02) {
        const k = pathW * 0.4;
        r = r * (1 - k) + 148 * k;
        g = g * (1 - k) + 134 * k;
        b = b * (1 - k) + 114 * k;
      }
      if (debrisW > 0.04) {
        const dh = latticeHash(Math.floor(wx * 2.6), Math.floor(wz * 2.6), 77);
        if (dh < debrisW * 0.55) {
          r *= 0.55;
          g *= 0.55;
          b *= 0.58;
        } else if (dh > 0.986) {
          r *= 1.3;
          g *= 1.28;
          b *= 1.24;
        }
      }
      // distance shade + the ashen haze, from the slice's one camera
      const dist = Math.hypot(wx - camX, wz - camZ);
      const dshade = 1 / (1 + dist * 0.0021);
      r *= dshade;
      g *= dshade;
      b *= dshade;
      const fog = Math.min(1, dist / FAR_M);
      if (fog > 0.02) {
        r = r * (1 - fog) + FOG_RGB[0] * fog;
        g = g * (1 - fog) + FOG_RGB[1] * fog;
        b = b * (1 - fog) + FOG_RGB[2] * fog;
      }
      const o = (row * S + col) * 4;
      d[o] = r > 255 ? 255 : r;
      d[o + 1] = g > 255 ? 255 : g;
      d[o + 2] = b > 255 ? 255 : b;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---- projected mesh helper ----------------------------------------------
// Every vertex runs through the game's own projection; a triangle with
// any culled vertex is dropped (it stands at or behind the camera
// plane, outside the frame the slice must fill).

function projectedMesh(
  texture: Texture,
  verts: Array<{ x: number; y: number; u: number; v: number } | null>,
  indices: number[],
) {
  const pos: number[] = [];
  const uv: number[] = [];
  const remap = new Map<number, number>();
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    if (!v) continue;
    remap.set(i, pos.length / 2);
    pos.push(v.x, v.y);
    uv.push(v.u, v.v);
  }
  const idx: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = remap.get(indices[t]);
    const b = remap.get(indices[t + 1]);
    const c = remap.get(indices[t + 2]);
    if (a === undefined || b === undefined || c === undefined) continue;
    idx.push(a, b, c);
  }
  if (idx.length === 0) return null;
  const geometry = new MeshGeometry({
    positions: new Float32Array(pos),
    uvs: new Float32Array(uv),
    indices: new Uint32Array(idx),
  });
  return new Mesh({ geometry, texture });
}

// ---- the hero's body -------------------------------------------------
// GroundView's own FigureSkin shape, restated for the copy below.
interface FigureSkin {
  canvas: HTMLCanvasElement;
  aspect: number; // w/h of the art
}

// VERBATIM copy of figureSkinCanvas() from GroundView.tsx (the Ashen
// Host: basalt plate, ember trim, horned helm, emerald race-light),
// renamed only. The shipped file is untouched by this dev slice; if
// the seam is ever exported, this copy goes away. The caller applies
// the game's own texturizeFigure with the hero's standing values
// (seed 501, grime 0.75, fleck [216, 110, 40] — GroundView's seam).
function heroFigureCanvas(armed = false): FigureSkin {
  const w = 256;
  const h = 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const cx = w / 2;
  // Cloak — a dark fall from shoulders to knees, ember hem.
  const cloak = g.createLinearGradient(0, 120, 0, 330);
  cloak.addColorStop(0, "#3a2d26");
  cloak.addColorStop(0.8, "#2a201b");
  cloak.addColorStop(1, "#572a16");
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(cx - 34, 118);
  g.lineTo(cx + 34, 118);
  g.lineTo(cx + 52, 322);
  g.lineTo(cx + 20, 332);
  g.lineTo(cx, 322);
  g.lineTo(cx - 20, 332);
  g.lineTo(cx - 52, 322);
  g.closePath();
  g.fill();
  g.fillStyle = "#d85a28";
  g.fillRect(cx - 50, 318, 100, 5);
  // Legs — armored columns below the cloak, boots at the ground.
  g.fillStyle = "#232025";
  g.fillRect(cx - 24, 322, 17, 56);
  g.fillRect(cx + 7, 322, 17, 56);
  g.fillStyle = "#17151a";
  g.fillRect(cx - 26, 372, 21, 8);
  g.fillRect(cx + 5, 372, 21, 8);
  // Torso plate.
  const plate = g.createLinearGradient(0, 84, 0, 190);
  plate.addColorStop(0, "#4a444e");
  plate.addColorStop(1, "#2c2830");
  g.fillStyle = plate;
  g.beginPath();
  g.moveTo(cx - 40, 96);
  g.lineTo(cx + 40, 96);
  g.lineTo(cx + 30, 196);
  g.lineTo(cx - 30, 196);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(216,90,40,0.55)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx, 100);
  g.lineTo(cx, 192);
  g.stroke();
  // Pauldrons.
  for (const s of [-1, 1]) {
    const pg = g.createRadialGradient(cx + s * 46, 96, 4, cx + s * 46, 96, 30);
    pg.addColorStop(0, "#5a545e");
    pg.addColorStop(1, "#2a262e");
    g.fillStyle = pg;
    g.beginPath();
    g.ellipse(cx + s * 46, 98, 27, 20, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Arms at rest.
  g.fillStyle = "#2e2a32";
  g.fillRect(cx - 62, 108, 13, 78);
  g.fillRect(cx + 49, 108, 13, 78);
  // Helm — a dark dome; horns sweep up and out (the Ashen Host sign).
  const helm = g.createRadialGradient(cx - 6, 34, 4, cx, 48, 30);
  helm.addColorStop(0, "#57505c");
  helm.addColorStop(1, "#26222a");
  g.fillStyle = helm;
  g.beginPath();
  g.ellipse(cx, 50, 25, 29, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#8a7c6a";
  g.lineWidth = 6;
  g.lineCap = "round";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * 20, 34);
    g.quadraticCurveTo(cx + s * 40, 16, cx + s * 47, 2);
    g.stroke();
  }
  // The race-light: an emerald sigil on the back plate.
  g.fillStyle = "rgba(52,211,153,0.25)";
  g.beginPath();
  g.ellipse(cx, 138, 11, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#34d399";
  g.beginPath();
  g.ellipse(cx, 138, 5, 9, 0, 0, Math.PI * 2);
  g.fill();
  // THE WEAPON IN HAND (the first fight): the Assault-pattern piece
  // carried across the body, barrel past the right shoulder — in
  // third person the commander SEES his hero is armed.
  if (armed) {
    g.save();
    g.translate(cx + 6, 128);
    g.rotate(0.5);
    g.fillStyle = "#17181c";
    g.fillRect(-8, -70, 15, 118); // receiver + barrel run
    g.fillStyle = "#23242a";
    g.fillRect(-5, -96, 8, 30); // barrel tip
    g.fillStyle = "#0e0f12";
    g.fillRect(-13, 8, 9, 44); // grip hand down
    g.fillStyle = "#d85a28";
    g.fillRect(-8, -64, 15, 4); // ember sight-line, the armory's mark
    g.restore();
    // The carrying arm over the grip.
    g.fillStyle = "#2e2a32";
    g.fillRect(cx + 44, 112, 13, 66);
  }
  return { canvas: c, aspect: w / h };
}

// ---- the mount ------------------------------------------------------------

interface FigureJob {
  dp: number;
  build: (layer: Container) => void;
}

export async function mountEngineCompare(
  host: HTMLElement,
  opts: EngineCompareOpts,
): Promise<EngineCompareHandle> {
  const W = host.clientWidth;
  const H = host.clientHeight;
  // The camera is the game's own rig (GroundView's frame call):
  // thirdPersonCamera(pose, scene.boxes, 1, boomZoom), then height
  // made absolute with the terrain at the hero's feet. The one box
  // that can stand in the boom's way at the door parks is the command
  // center itself — its collision rect on the home ground is
  // x ±9.19, z 123.8–136.2 (measured by the door-fix crew, Nov 19
  // 2026); any height above the boom's ~2.4 m crossing gives the
  // march's true answer, so the box carries a nominal 8 m. The hero
  // enters facing away from it, the boom reaches back into it, and
  // the real camera rides SHORT (~1.2 m) — proven against the old
  // frame: the ship's span matches the short-boom projection
  // (16.6% of frame height), not the open-field boom's (9.6%).
  const groundH = opts.groundH ?? { hero: 0, buggy: 0, ship: 0 };
  const boomBoxes: GroundBox[] = [
    { id: "command-center", kind: "command", cx: 0, cz: 130, hw: 9.19, hd: 6.2, height: 8, tex: 0 },
  ];
  const rig = thirdPersonCamera(opts.pose, boomBoxes, 1, opts.boomLenM);
  const cam = { ...rig, height: rig.height + groundH.hero };
  const P = makeProjector(W, H, cam);
  const world = new Container();

  // -- sky: the game's baked band on a cylinder around the camera.
  //    v = 1 (the horizon row) stands exactly at eye height, so the
  //    painted horizon lands on the frame's own horizon line; u wraps
  //    the azimuth (the shore glow's sector sits at the bake's own
  //    azimuth π, u = 0.5, as in the raycaster's sampling).
  {
    const band = bakeSkyBand();
    const tex = Texture.from(bakedToCanvas(band));
    const R = 285;
    // The raycaster samples the band with v = screenY / horizonY —
    // linear in screen space. So the cylinder's rows stand at screen
    // fractions of the horizon height, their world heights solved
    // back out of the projection (the top row pushed 1.35× past the
    // screen top so the corners stay covered).
    const hyPx = H / 2 + cam.pitch * P.proj;
    const rows: Array<[number, number]> = [0, 0.2, 0.4, 0.6, 0.8, 0.92, 1].map(
      (f) => [((hyPx * (1 - f)) * R) / P.proj * (f === 0 ? 1.35 : 1), f],
    );
    const SEG = 96;
    const verts: Array<{ x: number; y: number; u: number; v: number } | null> = [];
    const idx: number[] = [];
    for (let r = 0; r < rows.length; r++) {
      for (let i = 0; i <= SEG; i++) {
        const az = (i / SEG) * Math.PI * 2;
        const wx = cam.x + Math.sin(az) * R;
        const wz = cam.z + Math.cos(az) * R;
        const p = P.project(wx, wz, cam.height + rows[r][0]);
        verts.push(p ? { x: p.x, y: p.y, u: i / SEG, v: rows[r][1] } : null);
        if (r > 0 && i > 0) {
          const a = (r - 1) * (SEG + 1) + (i - 1);
          const b = a + 1;
          const c = a + SEG + 1;
          const dd = c + 1;
          idx.push(a, c, b, b, c, dd);
        }
      }
    }
    const sky = projectedMesh(tex, verts, idx);
    if (sky) world.addChild(sky);
  }

  // -- the ridge that ISN'T there -----------------------------------
  //    The frame's sky fill carries a ridge-silhouette branch
  //    (bakeRidgeLine; rows [ridgeTopY, hy) in dark basalt) — but the
  //    SHIPPED frame shows no such band: probed live Nov 19 2026 at
  //    pitch 0 and pitch +0.78 (sky filling most of the frame), the
  //    sky is the painted gradient alone, zenith to horizon. The
  //    slice matches the shipped frame, not the branch: no ridge
  //    geometry. The divergence is field-logged for the game crew
  //    (candidate: the frame closure's ridge capture reads zeros,
  //    making the band [hy, hy) — empty by construction).

  // -- the ground: a coarse full-field mesh under a fine near wedge.
  {
    const tiles = bakeMaterialTiles();
    const fmap = bakeFloorMap(FIELD_W, FIELD_D, []);
    // coarse — the whole field at 1 texel/m
    const coarseCanvas = bakeGroundRGB(0, 0, FIELD_W, FIELD_W / FIELD_W, cam.x, cam.z, tiles, fmap);
    // (bakeGroundRGB bakes a square; the field is 520×320 — the coarse
    // texture covers the field's square extent and the mesh UVs pick
    // the field's own rectangle out of it.)
    const coarseTex = Texture.from(coarseCanvas);
    {
      const verts: Array<{ x: number; y: number; u: number; v: number } | null> = [];
      const idx: number[] = [];
      const STEP = 8;
      const NX = Math.floor(FIELD_W / STEP);
      const NZ = Math.floor(FIELD_D / STEP);
      for (let j = 0; j <= NZ; j++) {
        for (let i = 0; i <= NX; i++) {
          const wx = -FIELD_W / 2 + i * STEP;
          const wz = -FIELD_D / 2 + j * STEP;
          const p = P.project(wx, wz, groundH.hero);
          // Vertices within 3 m of the camera plane are culled with
          // their triangles: a cell straddling the plane would streak
          // across the frame. The fine wedge (drawn over) owns the
          // near field in front; behind the plane is never visible.
          verts.push(
            p && p.dp >= 3
              ? { x: p.x, y: p.y, u: (wx + FIELD_W / 2) / FIELD_W, v: (wz + FIELD_W / 2) / FIELD_W }
              : null,
          );
          if (j > 0 && i > 0) {
            const a = (j - 1) * (NX + 1) + (i - 1);
            const b = a + 1;
            const c = a + NX + 1;
            const dd = c + 1;
            idx.push(a, c, b, b, c, dd);
          }
        }
      }
      const m = projectedMesh(coarseTex, verts, idx);
      if (m) world.addChild(m);
    }
    // fine — a camera-space wedge to 60 m, textured from a 200 m
    // patch at 2.5 texels/m centered 25 m ahead of the camera.
    const fwdX = Math.sin(cam.yaw);
    const fwdZ = Math.cos(cam.yaw);
    const pcX = cam.x + fwdX * 25;
    const pcZ = cam.z + fwdZ * 25;
    const PATCH = 200;
    const fineCanvas = bakeGroundRGB(pcX, pcZ, PATCH, 2.5, cam.x, cam.z, tiles, fmap);
    const fineTex = Texture.from(fineCanvas);
    {
      const depths = [0.5, 0.8, 1.1, 1.5, 2, 2.5, 3.5, 4.5, 5.5, 7, 8.5, 10, 12, 14, 16, 18, 20, 23, 26, 29, 32, 36, 40, 44, 48, 52, 56, 60];
      const COLS = 16;
      const rightX = Math.cos(cam.yaw);
      const rightZ = -Math.sin(cam.yaw);
      const verts: Array<{ x: number; y: number; u: number; v: number } | null> = [];
      const idx: number[] = [];
      for (let r = 0; r < depths.length; r++) {
        const dep = depths[r];
        const halfW = ((dep * (W / 2)) / P.proj) * 1.35;
        for (let i = 0; i <= COLS; i++) {
          const lat = -halfW + (i / COLS) * halfW * 2;
          const wx = cam.x + fwdX * dep + rightX * lat;
          const wz = cam.z + fwdZ * dep + rightZ * lat;
          const p = P.project(wx, wz, groundH.hero);
          verts.push(
            p
              ? {
                  x: p.x,
                  y: p.y,
                  u: (wx - (pcX - PATCH / 2)) / PATCH,
                  v: (wz - (pcZ - PATCH / 2)) / PATCH,
                }
              : null,
          );
          if (r > 0 && i > 0) {
            const a = (r - 1) * (COLS + 1) + (i - 1);
            const b = a + 1;
            const c = a + COLS + 1;
            const dd = c + 1;
            idx.push(a, c, b, b, c, dd);
          }
        }
      }
      const m = projectedMesh(fineTex, verts, idx);
      if (m) world.addChild(m);
    }
  }

  // -- figures, far → near (the frame's own painter order)
  const jobs: FigureJob[] = [];
  const addFigure = (
    skin: BuggySkin,
    x: number,
    z: number,
    hBase: number,
    heightM: number,
    flip: boolean,
    alpha: number,
    layer: Container,
  ) => {
    const base = P.project(x, z, hBase);
    const top = P.project(x, z, hBase + heightM);
    if (!base || !top) return;
    const figH = base.y - top.y;
    const figW = figH * skin.aspect;
    const spr = new Sprite(Texture.from(skin.canvas));
    spr.anchor.set(0.5, 0);
    spr.position.set(base.x, top.y);
    spr.width = figW;
    spr.height = figH;
    if (flip) spr.scale.x = -Math.abs(spr.scale.x);
    spr.alpha = alpha;
    layer.addChild(spr);
  };
  const addShadow = (x: number, z: number, ground: number, rx: number, ry: number, layer: Container) => {
    const p = P.project(x, z, ground);
    if (!p) return;
    const g = new Graphics();
    g.ellipse(p.x, p.y, Math.max(1, rx), Math.max(1, ry));
    g.fill({ color: 0x000000, alpha: 0.42 });
    layer.addChild(g);
  };
  const dpOf = (x: number, z: number) => {
    const p = P.project(x, z, 0);
    return p ? p.dp : -1;
  };

  // the ship (Scout masters by bearing, exactly the buggy's blend)
  if (opts.ship) {
    const ship = opts.ship;
    const angles = groundShipArtAngles(opts.shipClass);
    const skins = new Map<BuggyAngle, BuggySkin | null>();
    if (angles) {
      await Promise.all(
        (Object.keys(angles) as BuggyAngle[]).map(async (a) => {
          skins.set(a, await artCanvas(angles[a]));
        }),
      );
    }
    jobs.push({
      dp: dpOf(ship.x, ship.z),
      build: (layer) => {
        const base = P.project(ship.x, ship.z, groundH.ship);
        if (base) addShadow(ship.x, ship.z, groundH.ship, (5 * P.proj) / base.dp, ((5 * P.proj) / base.dp) * 0.32, layer);
        const blend = buggyViewBlend(ship.heading, cam.yaw);
        for (const pass of [blend.under, blend.over]) {
          if (!pass) continue;
          const skin = skins.get(pass.angle);
          if (skin) addFigure(skin, ship.x, ship.z, ship.altitudeM + groundH.ship, SHIP_HEIGHT_M, pass.flip, pass.alpha, layer);
        }
      },
    });
  }

  // the Doom Buggy (her race's five masters, the same blend)
  if (opts.buggy) {
    const buggy = opts.buggy;
    const blend = buggyViewBlend(buggy.heading, cam.yaw);
    const needed = new Set<BuggyAngle>([blend.under.angle]);
    if (blend.over) needed.add(blend.over.angle);
    const skins = new Map<BuggyAngle, BuggySkin | null>();
    await Promise.all(
      [...needed].map(async (a) => {
        skins.set(a, await buggySkinFor(opts.race, a));
      }),
    );
    jobs.push({
      dp: dpOf(buggy.x, buggy.z),
      build: (layer) => {
        const under = skins.get(blend.under.angle);
        if (under) {
          const base = P.project(buggy.x, buggy.z, groundH.buggy);
          const top = P.project(buggy.x, buggy.z, groundH.buggy + BUGGY_HEIGHT_M);
          if (base && top) {
            const figH = base.y - top.y;
            const figW = figH * under.aspect;
            addShadow(buggy.x, buggy.z, groundH.buggy, figW * 0.42, figH * 0.045, layer);
          }
        }
        for (const pass of [blend.under, blend.over]) {
          if (!pass) continue;
          const skin = skins.get(pass.angle);
          if (skin) addFigure(skin, buggy.x, buggy.z, groundH.buggy, BUGGY_HEIGHT_M, pass.flip, pass.alpha, layer);
        }
      },
    });
  }

  // the hero — the game's own figure canvas + texturize values
  {
    const skin = heroFigureCanvas();
    const g = skin.canvas.getContext("2d");
    if (g) {
      const id = g.getImageData(0, 0, skin.canvas.width, skin.canvas.height);
      texturizeFigure(id.data, skin.canvas.width, skin.canvas.height, {
        seed: 501,
        grime: 0.75,
        fleck: [216, 110, 40],
      });
      g.putImageData(id, 0, 0);
    }
    jobs.push({
      dp: dpOf(opts.pose.x, opts.pose.z),
      build: (layer) => {
        const base = P.project(opts.pose.x, opts.pose.z, groundH.hero);
        const top = P.project(opts.pose.x, opts.pose.z, groundH.hero + FIGURE_HEIGHT);
        if (base && top) {
          const figH = base.y - top.y;
          const figW = figH * skin.aspect;
          addShadow(opts.pose.x, opts.pose.z, groundH.hero, figW * 0.42, figH * 0.045, layer);
        }
        addFigure(skin, opts.pose.x, opts.pose.z, groundH.hero, FIGURE_HEIGHT, false, 1, layer);
      },
    });
  }

  jobs.sort((a, b) => b.dp - a.dp);
  for (const job of jobs) {
    const layer = new Container();
    world.addChild(layer);
    job.build(layer);
  }

  // -- the Pixi application: full device resolution, antialiased.
  //    This is the whole point of the swap — the software renderer
  //    crushes the frame into a ~300k-pixel CPU buffer and upscales it
  //    twice; here the GPU draws at the display's own resolution.
  const app = new Application();
  await app.init({
    width: W,
    height: H,
    resolution: (window.devicePixelRatio || 1) * (opts.resolutionScale ?? 1),
    autoDensity: true,
    antialias: true,
    background: 0x0a0705,
    autoStart: false,
  });
  host.appendChild(app.canvas);
  app.stage.addChild(world);

  // -- frame-cost sampling: the same standing scene, re-rendered every
  //    rAF (the software renderer redraws every frame too). Delivered
  //    frame deltas + the render call's own cost, kept honestly.
  const frameDeltas: number[] = [];
  const renderCosts: number[] = [];
  let raf = 0;
  let last = -1;
  let destroyed = false;
  let firstError: string | undefined;
  const loop = (now: number) => {
    if (destroyed) return;
    // re-register FIRST: a throwing render must never kill the loop
    raf = requestAnimationFrame(loop);
    if (last >= 0) {
      frameDeltas.push(now - last);
      if (frameDeltas.length > 1800) frameDeltas.shift();
    }
    last = now;
    try {
      const t0 = performance.now();
      app.render();
      renderCosts.push(performance.now() - t0);
      if (renderCosts.length > 1800) renderCosts.shift();
    } catch (e) {
      if (!firstError) firstError = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    }
  };
  raf = requestAnimationFrame(loop);

  return {
    stats: () => {
      const sorted = [...frameDeltas].sort((a, b) => a - b);
      const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
      const mean = frameDeltas.length
        ? frameDeltas.reduce((s, v) => s + v, 0) / frameDeltas.length
        : 0;
      const over = frameDeltas.length
        ? (frameDeltas.filter((v) => v > 25).length / frameDeltas.length) * 100
        : 0;
      const renderMean = renderCosts.length
        ? renderCosts.reduce((s, v) => s + v, 0) / renderCosts.length
        : 0;
      return {
        frames: frameDeltas.length,
        medianFrameMs: median,
        meanFrameMs: mean,
        fps: median > 0 ? 1000 / median : 0,
        over25MsPct: over,
        meanRenderMs: renderMean,
        error: firstError,
      };
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      app.destroy(true, { children: true });
    },
  };
}
