/**
 * gpu-ground.ts — STAGE 2 of the engine swap (Hans's engine call, Nov 19
 * 2026; Stage 1 slice graded "Yeah definitely looks cleaner", Nov 20).
 *
 * The PixiJS/WebGL scene for the HOME GROUND. It consumes the same
 * per-frame state and the same baked art as the CPU raycaster in
 * GroundView.tsx and paints the standing scene as a real scene graph:
 *
 *   sky (fullscreen shader quad over the production sky/space bakes)
 *   floor (world-space heightfield mesh; the fragment shader is the
 *     raycaster's per-pixel floor math ported to GLSL — floor-map
 *     weights, material tiles, breathing scorch veins, near detail,
 *     worn path, debris, hillshade + contour land light, distance
 *     shade, fog, space blend)
 *   walls (the non-turret ground boxes as textured prisms standing on
 *     the terrain height at their center — the raycaster's own rule —
 *     with door quads on the shore face)
 *   figures (billboards captured at GroundView's drawFigure seam)
 *   screen quads (ship attitude quads, shadows, trim, flags, poles —
 *     captured where the classic path draws them into its buffer)
 *
 * Projection: ONE custom vertex-shader projection implementing
 * GroundView's projectPt exactly (perpendicular depth dp, pitch-shifted
 * horizon), with gl_Position premultiplied by dp so the depth buffer
 * and perspective-correct varyings agree with the raycaster's math.
 *
 * Everything the classic path draws AFTER its figure family (bursts,
 * fields, optics, weather, nameplates) is NOT here: GroundView keeps
 * painting those into its (now transparent) 2D buffer canvas stacked
 * above this canvas — byte-identical code, classic depth[] gates and
 * all. This module owns only the scene itself.
 *
 * Failure contract: createGpuGround resolves null on ANY failure (no
 * WebGL2, init throw). GroundView latches Classic for the session —
 * never a black ground.
 */
import {
  Application,
  Container,
  GlProgram,
  Mesh,
  MeshGeometry,
  Shader,
  Texture,
  TextureSource,
} from "pixi.js";
import type { BakedPixels, GroundBox } from "./ground-model";
import { TEX, doorTexFor } from "./ground-model";
import type { FloorMap, MaterialTiles, SkyBand } from "./ground-art";
import {
  ASH_TILE_M,
  BASALT_TILE_M,
  DETAIL_TILE_M,
  SCORCH_TILE_M,
} from "./ground-art";
import { groundHeightAt } from "./ground-height";

/** Per-frame camera + environment, in GroundView's own terms. */
export interface GpuCamFrame {
  camX: number;
  camZ: number;
  /** Absolute camera height (terrain + altitude already added). */
  camH: number;
  sinYaw: number;
  cosYaw: number;
  /** Focal length in buffer px: (W/2) / tan(fov/2). */
  proj: number;
  /** Principal point x (buffer px). */
  cx: number;
  /** Horizon line y (buffer px, pitch-shifted). */
  hy: number;
  /** 0 on the ground; rises toward 1 as the ship climbs to orbit. */
  spaceMix: number;
  /** Frame timestamp (ms) — drives the scorch-vein breathing. */
  tsMs: number;
}

/** The production bakes, handed over by GroundView's scene setup. */
export interface GpuAssets {
  /** Wall/door texture bakes indexed by TEX.* (post-diplomacy seeds). */
  wallBakes: BakedPixels[];
  floorMap: FloorMap;
  matTiles: MaterialTiles;
  detail: BakedPixels;
  skyBand: SkyBand;
  spaceBand: SkyBand;
  fieldW: number;
  fieldD: number;
  /** World id the heightfield truth is read for (groundHeightAt). */
  worldId: string;
}

/** A figure billboard, captured at the drawFigure seam. */
export interface GpuFigureJob {
  tex: HTMLCanvasElement;
  wx: number;
  wz: number;
  /** Absolute terrain height at the figure's base point. */
  baseH: number;
  /** Camera-right direction in world xz (unit). */
  rightX: number;
  rightZ: number;
  /** Billboard width in world meters. */
  widthM: number;
  /** Local heights (m above the base point) of the billboard's
   *  bottom/top edges. botM may be negative (terrain-cropped figures
   *  sink their bottom edge below the base, exactly like the classic
   *  stripe crop). */
  botM: number;
  topM: number;
  /** Source rect in the skin canvas, as fractions measured from the
   *  canvas's top-left (v grows downward, canvas-style). */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  alpha: number;
  /** Perpendicular depth of the base point — orders the billboard
   *  against its neighbours (the classic flush is far-to-near). */
  dp: number;
}

/** A screen-space textured quad (ship, shadows, trim, flags, poles). */
export interface GpuQuadJob {
  /** null = the shared white texture (tint-only quads). */
  tex: HTMLCanvasElement | null;
  /** Corner positions in buffer px, order TL, TR, BR, BL. */
  pts: [number, number, number, number, number, number, number, number];
  /** Source rect as canvas fractions (v downward). For tex === null
   *  the rect is ignored. */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Perpendicular depth of the quad (drives the depth buffer). */
  dp: number;
  alpha: number;
  /** 0xRRGGBB multiply tint. */
  tint: number;
}

export interface GpuGround {
  readonly canvas: HTMLCanvasElement;
  /** Depth bits of the drawing buffer (drive-asserted: must be > 0). */
  readonly depthBits: number;
  beginFrame(w: number, h: number, cam: GpuCamFrame): void;
  /** Hand over the scene's boxes with their RESOLVED wall-texture
   *  indices (GroundView resolves wreck/diplomacy exactly as its
   *  march does). Rebuilds wall geometry only when the set changes. */
  setBoxes(boxes: readonly { box: GroundBox; texIndex: number }[]): void;
  figure(job: GpuFigureJob): void;
  quad(job: GpuQuadJob): void;
  /** Renders; returns the CPU submission cost in ms. */
  endFrame(): number;
  dispose(): void;
  /** Register the context-loss handler. Mobile drivers drop
   *  WebGL contexts under memory pressure — classically while
   *  the drawing buffer is being reallocated on a resize — and
   *  GL calls on a lost context silently no-op while its
   *  drawing buffer reads 0×0: without this call the session
   *  submits into the void forever and the canvas paints
   *  nothing, with the 2D overlay alive over the void (the
   *  owner's 0.5M walk, Nov 20 2026). The handler fires once,
   *  or immediately if the context is already lost. */
  onContextLost(handler: () => void): void;
}

// ---------------------------------------------------------------------
// Shaders. Pixi v8 house style: `in`/`out` varyings, `finalColor`.
// The shared projection implements GroundView.projectPt exactly:
//   dp  = relX*sinYaw + relZ*cosYaw     (perpendicular depth)
//   lat = relX*cosYaw - relZ*sinYaw
//   sx  = cx + lat*proj/dp
//   sy  = hy - (hAbs - camH)*proj/dp
// gl_Position is premultiplied by dp (w = dp) so clip behaviour and
// perspective-correct interpolation follow the same math.
// ---------------------------------------------------------------------

const PROJ_GLSL = /* glsl */ `
uniform vec4 uCam;   // x: camX, y: camZ, z: sinYaw, w: cosYaw
uniform float uCamH;
uniform vec3 uView;  // x: proj, y: horizon cx, z: horizon hy
uniform vec2 uRes;   // buffer W, H (px)
float depthOf(vec3 w) {
  float rx = w.x - uCam.x;
  float rz = w.z - uCam.y;
  return rx * uCam.z + rz * uCam.w;
}
vec4 projectW(vec3 w) {
  float rx = w.x - uCam.x;
  float rz = w.z - uCam.y;
  float dp = rx * uCam.z + rz * uCam.w;
  float lat = rx * uCam.w - rz * uCam.z;
  float dpc = max(dp, 0.35);
  float sx = uView.y + lat * uView.x / dpc;
  float sy = uView.z - (w.y - uCamH) * uView.x / dpc;
  float z = clamp((dp - 0.3) / 359.7, 0.0, 1.0);
  return vec4((sx / uRes.x * 2.0 - 1.0) * dpc, (1.0 - sy / uRes.y * 2.0) * dpc, z * dpc, dpc);
}
`;

const SKY_VERT = /* glsl */ `
in vec3 aPosition;
out vec2 vPx;
uniform vec2 uRes;
void main() {
  vPx = vec2((aPosition.x + 1.0) * 0.5 * uRes.x, (1.0 - (aPosition.y + 1.0) * 0.5) * uRes.y);
  gl_Position = vec4(aPosition.xy, 0.9999, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
in vec2 vPx;
out vec4 finalColor;
uniform sampler2D uSky;
uniform sampler2D uSpace;
uniform vec4 uCam;
uniform vec3 uView;
uniform vec2 uSkySize;
uniform float uSpaceMix;
void main() {
  float off = (vPx.x - uView.y) / uView.x;
  float ang = atan(uCam.z, uCam.w) + atan(off);
  float u = fract(ang / 6.28318530718);
  float sv = clamp(vPx.y / max(uView.z, 1.0), 0.0, 1.0);
  float row = sv * (uSkySize.y - 1.0);
  float v = 1.0 - (row + 0.5) / uSkySize.y;
  vec3 col = mix(texture(uSky, vec2(u, v)).rgb, texture(uSpace, vec2(u, v)).rgb, uSpaceMix);
  // Below the horizon line the classic frame shows ground haze where
  // its floor march gives out; the floor mesh covers nearly all of
  // this — the fog color only shows past the mesh's far edge.
  float below = step(uView.z, vPx.y);
  col = mix(col, vec3(0.17255, 0.13725, 0.11373), below * (1.0 - uSpaceMix * 0.62));
  finalColor = vec4(col, 1.0);
}
`;

const FLOOR_VERT = /* glsl */ `
in vec3 aPosition;
out vec3 vWorld;
out float vDp;
${PROJ_GLSL}
void main() {
  vWorld = aPosition;
  vDp = depthOf(aPosition);
  gl_Position = projectW(aPosition);
}
`;

const FLOOR_FRAG = /* glsl */ `
in vec3 vWorld;
in float vDp;
out vec4 finalColor;
uniform sampler2D uFloorMap;
uniform sampler2D uAsh;
uniform sampler2D uBasalt;
uniform sampler2D uScorch;
uniform sampler2D uDetail;
uniform sampler2D uHeight;
uniform vec2 uFmSize;
uniform vec2 uField;
uniform vec3 uHWin;  // x: minX, y: minZ, z: window extent (m)
uniform float uTs;
uniform float uSpaceMix;
float latticeHash(vec2 p, float seed) {
  int ix = int(floor(p.x));
  int iy = int(floor(p.y));
  int h = ix * 374761393 + iy * 668265263 + int(seed) * 974634211;
  h = (h ^ (h >> 13)) * 1274126177;
  return float(uint(h ^ (h >> 16))) / 4294967296.0;
}
vec2 fmUv(vec2 g) {
  return vec2(g.x / uFmSize.x, 1.0 - g.y / uFmSize.y);
}
vec2 decodeHS(vec4 t) {
  float h = (t.r * 65280.0 + t.g * 255.0) / 65535.0 * 128.0 - 32.0;
  float s = t.b * 0.36 - 0.18;
  return vec2(h, s);
}
vec2 sampleHS(vec2 texel, float n) {
  vec2 c = clamp(texel, vec2(0.0), vec2(n - 1.0));
  return decodeHS(texture(uHeight, vec2((c.x + 0.5) / n, 1.0 - (c.y + 0.5) / n)));
}
void main() {
  vec2 wxz = vWorld.xz;
  vec2 g = wxz + uField * 0.5;
  float inFm = (g.x >= 0.0 && g.x <= uFmSize.x && g.y >= 0.0 && g.y <= uFmSize.y) ? 1.0 : 0.0;
  vec4 fmL = texture(uFloorMap, fmUv(g));
  vec4 fmN = texture(uFloorMap, fmUv(floor(g) + 0.5));
  float wB = fmL.r * inFm;
  float wS = fmL.g * inFm;
  float pathW = fmN.b * inFm;
  float debrisW = fmN.a * inFm;
  float wA = max(0.0, 1.0 - wB - wS);
  vec3 col = vec3(0.0);
  col += texture(uAsh, wxz / ${ASH_TILE_M.toFixed(1)}).rgb * wA;
  col += texture(uBasalt, wxz / ${BASALT_TILE_M.toFixed(1)}).rgb * wB;
  vec4 sc = texture(uScorch, wxz / ${SCORCH_TILE_M.toFixed(1)});
  float vein = smoothstep(0.45, 0.9, sc.a);
  float breathe = 0.84 + 0.34 * (0.5 + 0.5 * sin(uTs * 2.3 + wxz.x * 0.45 + wxz.y * 0.35));
  vec3 scCol = sc.rgb;
  scCol.rg *= mix(1.0, breathe, vein);
  col += scCol * wS;
  float rowPerp = vDp;
  if (rowPerp < 18.0) {
    float dv = texture(uDetail, wxz / ${DETAIL_TILE_M.toFixed(1)}).r;
    float dfr = 1.0 - rowPerp / 18.0;
    float dfade = dfr * dfr * (1.0 - pathW * 0.75);
    col *= 1.0 + (dv - 0.5) * 0.62 * dfade;
  }
  col = mix(col, vec3(0.58039, 0.52549, 0.44706), pathW * 0.4);
  float dh = latticeHash(wxz * 2.6, 77.0);
  if (dh < debrisW * 0.55) {
    col *= vec3(0.55, 0.55, 0.58);
  } else if (dh > 0.986) {
    col *= vec3(1.3, 1.28, 1.24);
  }
  // Land light: height + hillshade read from the height window with a
  // manual bilinear over DECODED values (the RG-packed height must
  // never be GPU-filtered — its bytes interpolate independently).
  float cell = uHWin.z / 192.0;
  vec2 hg = (wxz - uHWin.xy) / cell;
  vec2 hgF = floor(hg);
  vec2 hgT = hg - hgF;
  vec2 h00 = sampleHS(hgF, 193.0);
  vec2 h10 = sampleHS(hgF + vec2(1.0, 0.0), 193.0);
  vec2 h01 = sampleHS(hgF + vec2(0.0, 1.0), 193.0);
  vec2 h11 = sampleHS(hgF + vec2(1.0, 1.0), 193.0);
  vec2 hs = mix(mix(h00, h10, hgT.x), mix(h01, h11, hgT.x), hgT.y);
  float hT = hs.x;
  float sT = hs.y;
  float contour = max(0.0, 1.0 - abs(hT * 0.5 - floor(hT * 0.5 + 0.5)) * 5.0) * 0.09;
  col *= (1.0 + sT * 0.9) * (1.0 - contour);
  float altK = clamp(hT / 12.0, 0.0, 1.0) * 0.1;
  col = mix(col, vec3(0.81569, 0.76863, 0.65882), altK);
  col *= 1.0 / (1.0 + rowPerp * 0.0021);
  col = mix(col, vec3(0.17255, 0.13725, 0.11373), min(1.0, rowPerp / 300.0));
  col = mix(col, vec3(0.03922, 0.05098, 0.11765), uSpaceMix * 0.62);
  finalColor = vec4(col, 1.0);
}
`;

const WALL_VERT = /* glsl */ `
in vec3 aPosition;
in vec2 aUV;
in float aShade;
out vec2 vUv;
out float vShade;
out float vDp;
${PROJ_GLSL}
void main() {
  vUv = aUV;
  vShade = aShade;
  vDp = depthOf(aPosition);
  gl_Position = projectW(aPosition);
}
`;

const WALL_FRAG = /* glsl */ `
in vec2 vUv;
in float vShade;
in float vDp;
out vec4 finalColor;
uniform sampler2D uTex;
void main() {
  vec3 col = texture(uTex, vUv).rgb * abs(vShade);
  float fromTop = 1.0 - vUv.y;
  if (vShade >= 0.0 && fromTop > 0.86) col *= 1.0 - (fromTop - 0.86) * 2.4;
  col = mix(col, vec3(0.17255, 0.13725, 0.11373), min(1.0, vDp / 300.0));
  finalColor = vec4(col, 1.0);
}
`;

const FIG_VERT = /* glsl */ `
in vec3 aPosition;
out vec2 vUv;
${PROJ_GLSL}
uniform vec3 uBase;  // x: wx, y: absolute base height, z: wz
uniform vec2 uRight; // world-space camera right (xz)
uniform vec3 uFig;   // x: widthM, y: botM, z: topM
uniform vec4 uUvR;   // x: uL, y: vBottom(GL), z: uR, w: vTop(GL)
void main() {
  float cx01 = aPosition.x;
  float cy01 = aPosition.y;
  vec3 w = vec3(
    uBase.x + uRight.x * (cx01 - 0.5) * uFig.x,
    uBase.y + mix(uFig.y, uFig.z, cy01),
    uBase.z + uRight.y * (cx01 - 0.5) * uFig.x
  );
  vUv = vec2(mix(uUvR.x, uUvR.z, cx01), mix(uUvR.y, uUvR.w, cy01));
  gl_Position = projectW(w);
}
`;

const FIG_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 finalColor;
uniform sampler2D uTex;
uniform float uAlpha;
void main() {
  vec4 t = texture(uTex, vUv);
  float a = t.a * uAlpha;
  finalColor = vec4(t.rgb * a, a);
}
`;

const QUAD_VERT = /* glsl */ `
in vec3 aPosition; // unit corner: x 0..1 (left..right), y 0..1 (bottom..top)
out vec2 vUv;
uniform vec2 uRes;
uniform vec4 uCA;  // TL (xy), TR (zw) — buffer px
uniform vec4 uCB;  // BR (xy), BL (zw) — buffer px
uniform vec2 uDU;  // x: perpendicular depth
uniform vec4 uUvR; // x: uL, y: vBottom(GL), z: uR, w: vTop(GL)
void main() {
  float cx01 = aPosition.x;
  float cy01 = aPosition.y;
  vec2 top = mix(uCA.xy, uCA.zw, cx01);
  vec2 bot = mix(uCB.zw, uCB.xy, cx01);
  vec2 p = mix(bot, top, cy01);
  vUv = vec2(mix(uUvR.x, uUvR.z, cx01), mix(uUvR.y, uUvR.w, cy01));
  float z = clamp((uDU.x - 0.3) / 359.7, 0.0, 1.0);
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, z, 1.0);
}
`;

const QUAD_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 finalColor;
uniform sampler2D uTex;
uniform float uAlpha;
uniform vec3 uTint;
void main() {
  vec4 t = texture(uTex, vUv);
  float a = t.a * uAlpha;
  finalColor = vec4(t.rgb * uTint * a, a);
}
`;

// ---------------------------------------------------------------------
// Canvas / texture helpers
// ---------------------------------------------------------------------

function pixelsToCanvas(
  w: number,
  h: number,
  data: Uint8ClampedArray,
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
  return c;
}

function bakeToCanvas(b: BakedPixels): HTMLCanvasElement {
  return pixelsToCanvas(b.size, b.size, b.data);
}

/** Texture cache keyed by canvas + variant (each canvas has one role,
 *  so one filter/wrap setup per canvas in practice). */
class TexCache {
  private map = new Map<string, Texture>();
  private byCanvas = new Map<HTMLCanvasElement, string>();

  get(
    canvas: HTMLCanvasElement,
    variant: string,
    apply?: (s: TextureSource) => void,
  ): Texture {
    const key = `${variant}:${this.keyOf(canvas)}`;
    let t = this.map.get(key);
    if (!t) {
      const source = new TextureSource({ resource: canvas });
      if (apply) apply(source);
      t = new Texture({ source });
      this.map.set(key, t);
    }
    return t;
  }

  private keyOf(canvas: HTMLCanvasElement): string {
    let k = this.byCanvas.get(canvas);
    if (k === undefined) {
      k = `c${this.byCanvas.size}`;
      this.byCanvas.set(canvas, k);
    }
    return k;
  }
}

const repeat = (s: TextureSource) => {
  s.addressMode = "repeat";
};
const nearest = (s: TextureSource) => {
  s.magFilter = "nearest";
  s.minFilter = "nearest";
};
const repeatNearest = (s: TextureSource) => {
  s.addressMode = "repeat";
  s.magFilter = "nearest";
  s.minFilter = "nearest";
};

function makeWhiteCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 1, 1);
  return c;
}

// ---------------------------------------------------------------------
// Shared programs + uniform plumbing. All uniform writes go through
// setU so the Pixi v8 uniform-group access pattern lives in ONE place.
// ---------------------------------------------------------------------

interface Programs {
  sky: GlProgram;
  floor: GlProgram;
  wall: GlProgram;
  fig: GlProgram;
  quad: GlProgram;
}

let programsCache: Programs | null = null;
function getPrograms(): Programs {
  if (!programsCache) {
    programsCache = {
      sky: GlProgram.from({ vertex: SKY_VERT, fragment: SKY_FRAG, name: "gpu-sky" }),
      floor: GlProgram.from({ vertex: FLOOR_VERT, fragment: FLOOR_FRAG, name: "gpu-floor" }),
      wall: GlProgram.from({ vertex: WALL_VERT, fragment: WALL_FRAG, name: "gpu-wall" }),
      fig: GlProgram.from({ vertex: FIG_VERT, fragment: FIG_FRAG, name: "gpu-fig" }),
      quad: GlProgram.from({ vertex: QUAD_VERT, fragment: QUAD_FRAG, name: "gpu-quad" }),
    };
  }
  return programsCache;
}

type UniformsObj = Record<string, unknown>;

function viewUGroup(): Record<string, { value: unknown; type: string }> {
  return {
    uCam: { value: [0, 0, 0, 1], type: "vec4<f32>" },
    uCamH: { value: 0, type: "f32" },
    uView: { value: [1, 0, 0], type: "vec3<f32>" },
    uRes: { value: [1, 1], type: "vec2<f32>" },
  };
}

function uniformsOf(shader: Shader, group: string): UniformsObj | null {
  const g = (shader.resources as Record<string, { uniforms?: UniformsObj }>)[
    group
  ];
  return g && g.uniforms ? g.uniforms : null;
}

function setU(shader: Shader, group: string, name: string, value: unknown): void {
  const u = uniformsOf(shader, group);
  if (u) u[name] = value;
}

// ---------------------------------------------------------------------
// The height window: a 193×193 grid of groundHeightAt at the roam
// sampler's own 2.5 m cell, baked to an RGBA canvas (RG = height
// packed 16-bit over [-32, 96), B = hillshade byte). The floor mesh
// displaces from the same grid array, so mesh, texture and the CPU
// sampler all read one truth.
// ---------------------------------------------------------------------

const HN = 193;
const HCELL = 2.5;
const HEXTENT = (HN - 1) * HCELL; // 480 m

interface HeightWindow {
  cx: number;
  cz: number;
  heights: Float32Array;
}

/**
 * A height-window bake in flight (engine-hardening, Nov 21 2026).
 *
 * The old bake ran all 37,249 groundHeightAt calls plus the packing
 * loop in ONE frame, every time the camera strayed 40 m — a rhythmic
 * hitch while driving (measured in-page: 18 ms of height calls alone
 * on a throttled CPU, packing and upload on top). It also returned a
 * FRESH canvas per bake while the height texture stayed bound to the
 * first bake's canvas, so after the first 40 m of travel the floor
 * shader sampled window #1's heights against the live window origin
 * forever — the land light lied and never healed.
 *
 * Now: the bake is a two-phase row machine (heights, then packing —
 * packing reads neighbours, so it starts only once heights are
 * whole), advanced a few milliseconds per frame from beginFrame,
 * and it commits into ONE persistent canvas the texture is bound to,
 * so the source's update() re-uploads the pixels the bake just drew.
 * The standing window keeps serving until the new one commits whole.
 */
interface HeightBake {
  cx: number;
  cz: number;
  heights: Float32Array;
  img: ImageData;
  row: number;
  phase: "heights" | "pack";
}

/** Per-frame budget for bake work (ms) — a slice, never a stall. */
const HEIGHT_BAKE_BUDGET_MS = 3;

function startHeightBake(
  scratch: CanvasRenderingContext2D,
  cx: number,
  cz: number,
): HeightBake {
  return {
    cx,
    cz,
    heights: new Float32Array(HN * HN),
    img: scratch.createImageData(HN, HN),
    row: 0,
    phase: "heights",
  };
}

/** Advance the bake by whole rows until the frame budget is spent
 *  (checked every few rows; at least one row always lands so the
 *  bake progresses even on a starved device). Returns true when the
 *  bake is complete and ready to commit. */
function advanceHeightBake(worldId: string, bake: HeightBake): boolean {
  const t0 = performance.now();
  const minX = bake.cx - HEXTENT / 2;
  const minZ = bake.cz - HEXTENT / 2;
  let rows = 0;
  while (bake.row < HN) {
    const j = bake.row;
    if (bake.phase === "heights") {
      for (let i = 0; i < HN; i++) {
        bake.heights[j * HN + i] = groundHeightAt(worldId, minX + i * HCELL, minZ + j * HCELL);
      }
    } else {
      const at = (i: number, jj: number): number => {
        const ci = Math.max(0, Math.min(HN - 1, i));
        const cj = Math.max(0, Math.min(HN - 1, jj));
        return bake.heights[cj * HN + ci];
      };
      const data = bake.img.data;
      for (let i = 0; i < HN; i++) {
        const h = bake.heights[j * HN + i];
        const o = (j * HN + i) * 4;
        const t = Math.max(0, Math.min(1, (h + 32) / 128));
        const packed = Math.round(t * 65535);
        data[o] = packed >> 8;
        data[o + 1] = packed & 255;
        // The roam sampler's shade, verbatim (ground-height.ts):
        // central differences over one cell, light (0.62, 0.62) * 0.55.
        const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * HCELL);
        const gz = (at(i, j + 1) - at(i, j - 1)) / (2 * HCELL);
        const s = Math.max(-0.18, Math.min(0.18, (gx * 0.62 + gz * 0.62) * 0.55));
        data[o + 2] = Math.round(((s + 0.18) / 0.36) * 255);
        data[o + 3] = 255;
      }
    }
    bake.row++;
    rows++;
    if (bake.row >= HN) {
      if (bake.phase === "heights") {
        bake.phase = "pack";
        bake.row = 0;
      } else {
        return true;
      }
    }
    if (rows >= 4 && performance.now() - t0 >= HEIGHT_BAKE_BUDGET_MS) return false;
  }
  return true;
}

// ---------------------------------------------------------------------
// Mesh pools: texture-keyed, so a pooled mesh keeps its texture for
// life and only its uniforms change per frame — no resource swapping.
// ---------------------------------------------------------------------

type GpuMesh = Mesh<MeshGeometry, Shader>;

class MeshPool {
  private entries = new Map<unknown, { meshes: GpuMesh[]; used: number }>();

  constructor(
    private make: (key: unknown) => GpuMesh,
    private parent: Container,
  ) {}

  begin(): void {
    for (const e of this.entries.values()) e.used = 0;
  }

  obtain(key: unknown): GpuMesh {
    let e = this.entries.get(key);
    if (!e) {
      e = { meshes: [], used: 0 };
      this.entries.set(key, e);
    }
    if (e.used < e.meshes.length) {
      const m = e.meshes[e.used++];
      m.visible = true;
      return m;
    }
    const m = this.make(key);
    e.meshes.push(m);
    e.used++;
    this.parent.addChild(m);
    return m;
  }

  end(): void {
    for (const e of this.entries.values()) {
      for (let i = e.used; i < e.meshes.length; i++) {
        e.meshes[i].visible = false;
      }
    }
  }
}

// ---------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------

const SKIRT_SEG = 96;
const SKIRT_IN = 330;
const SKIRT_OUT = 1500;

class GpuGroundImpl implements GpuGround {
  readonly canvas: HTMLCanvasElement;
  readonly depthBits: number;

  private app: Application;
  private assets: GpuAssets;
  private texCache = new TexCache();
  private whiteCanvas: HTMLCanvasElement;

  private viewGroups = new Set<UniformsObj>();
  private skyShader: Shader;
  private floorShader: Shader;
  private floorMesh: GpuMesh;
  private floorPositions: Float32Array;
  private heightWin: HeightWindow | null = null;
  private heightTex: Texture | null = null;
  private heightBake: HeightBake | null = null;
  private heightCanvas: HTMLCanvasElement | null = null;
  private heightCtx: CanvasRenderingContext2D | null = null;
  private heightScratch: CanvasRenderingContext2D | null = null;

  private wallLayer = new Container();
  private boxSignature = "";
  private wallCanvasByIndex = new Map<number, HTMLCanvasElement>();

  private figPool: MeshPool;
  private quadPool: MeshPool;

  private w = 0;
  private h = 0;
  private cam: GpuCamFrame | null = null;

  private contextLost = false;
  private contextLostHandler: (() => void) | null = null;
  private handleContextLost = (e: Event) => {
    // preventDefault keeps the browser's own restore door open;
    // the session still latches to Classic through the handler —
    // a restored context's GL objects are invalid regardless,
    // and the latch doctrine never trusts this canvas again.
    e.preventDefault();
    if (this.contextLost) return;
    this.contextLost = true;
    this.contextLostHandler?.();
  };

  constructor(app: Application, assets: GpuAssets) {
    this.app = app;
    this.assets = assets;
    this.canvas = app.canvas as HTMLCanvasElement;
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    this.whiteCanvas = makeWhiteCanvas();
    const progs = getPrograms();
    const stage = app.stage;

    // Depth bits of the real drawing buffer (the drives assert > 0).
    let depthBits = -1;
    try {
      const gl = (app.renderer as unknown as { gl?: WebGL2RenderingContext }).gl;
      if (gl) depthBits = gl.getParameter(gl.DEPTH_BITS) as number;
    } catch {
      depthBits = -1;
    }
    this.depthBits = depthBits;

    // --- sky ---------------------------------------------------------
    const skyTex = this.texCache.get(pixelsToCanvas(assets.skyBand.w, assets.skyBand.h, assets.skyBand.data), "sky");
    const spaceTex = this.texCache.get(pixelsToCanvas(assets.spaceBand.w, assets.spaceBand.h, assets.spaceBand.data), "sky");
    this.skyShader = new Shader({
      glProgram: progs.sky,
      resources: {
        uSky: skyTex.source,
        uSpace: spaceTex.source,
        viewU: viewUGroup(),
        skyU: {
          uSkySize: { value: [assets.skyBand.w, assets.skyBand.h], type: "vec2<f32>" },
          uSpaceMix: { value: 0, type: "f32" },
        },
      },
    });
    this.registerView(this.skyShader);
    const skyGeo = new MeshGeometry({
      positions: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
      uvs: new Float32Array([0, 0, 0, 0, 0, 0]),
      indices: new Uint32Array([0, 1, 2]),
    });
    const skyMesh = new Mesh({ geometry: skyGeo, shader: this.skyShader });
    skyMesh.state.depthTest = false;
    skyMesh.state.depthMask = false;
    stage.addChild(skyMesh);

    // --- floor -------------------------------------------------------
    const floorMapTex = this.texCache.get(
      pixelsToCanvas(assets.floorMap.w, assets.floorMap.h, assets.floorMap.data),
      "fm",
    );
    const ashTex = this.texCache.get(bakeToCanvas(assets.matTiles.ash), "tile", repeat);
    const basaltTex = this.texCache.get(bakeToCanvas(assets.matTiles.basalt), "tile", repeat);
    const scorchTex = this.texCache.get(bakeToCanvas(assets.matTiles.scorch), "tile", repeat);
    const detailTex = this.texCache.get(bakeToCanvas(assets.detail), "detail", repeatNearest);
    this.floorShader = new Shader({
      glProgram: progs.floor,
      resources: {
        uFloorMap: floorMapTex.source,
        uAsh: ashTex.source,
        uBasalt: basaltTex.source,
        uScorch: scorchTex.source,
        uDetail: detailTex.source,
        // uHeight is bound on the first height bake (beginFrame).
        viewU: viewUGroup(),
        floorU: {
          uFmSize: { value: [assets.floorMap.w, assets.floorMap.h], type: "vec2<f32>" },
          uField: { value: [assets.fieldW, assets.fieldD], type: "vec2<f32>" },
          uHWin: { value: [0, 0, HEXTENT], type: "vec3<f32>" },
          uTs: { value: 0, type: "f32" },
          uSpaceMix: { value: 0, type: "f32" },
        },
      },
    });
    this.registerView(this.floorShader);
    const vertCount = HN * HN + (SKIRT_SEG + 1) * 2;
    this.floorPositions = new Float32Array(vertCount * 3);
    const floorIndices = new Uint32Array((HN - 1) * (HN - 1) * 6 + SKIRT_SEG * 6);
    {
      let ii = 0;
      for (let j = 0; j < HN - 1; j++) {
        for (let i = 0; i < HN - 1; i++) {
          const a = j * HN + i;
          const b = a + 1;
          const c = a + HN;
          const d = c + 1;
          floorIndices[ii++] = a; floorIndices[ii++] = c; floorIndices[ii++] = b;
          floorIndices[ii++] = b; floorIndices[ii++] = c; floorIndices[ii++] = d;
        }
      }
      const skirtBase = HN * HN;
      for (let k = 0; k < SKIRT_SEG; k++) {
        const a = skirtBase + k * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        floorIndices[ii++] = a; floorIndices[ii++] = b; floorIndices[ii++] = c;
        floorIndices[ii++] = b; floorIndices[ii++] = d; floorIndices[ii++] = c;
      }
    }
    const floorGeo = new MeshGeometry({
      positions: this.floorPositions,
      uvs: new Float32Array(vertCount * 2),
      indices: floorIndices,
    });
    this.floorMesh = new Mesh({ geometry: floorGeo, shader: this.floorShader });
    this.floorMesh.state.depthTest = true;
    this.floorMesh.state.depthMask = true;
    stage.addChild(this.floorMesh);

    // --- walls -------------------------------------------------------
    stage.addChild(this.wallLayer);

    // --- figure + quad pools -----------------------------------------
    // One shared sprite layer: figures and quads interleave by depth
    // (zIndex = -dp, quads a hair above their own figure), the same
    // far-to-near painter the classic flush obeys.
    const figLayer = new Container();
    figLayer.sortableChildren = true;
    stage.addChild(figLayer);
    const quadLayer = figLayer;
    const unitGeo = new MeshGeometry({
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.figPool = new MeshPool((key) => {
      const tex = this.texCache.get(key as HTMLCanvasElement, "fig");
      const shader = new Shader({
        glProgram: progs.fig,
        resources: {
          uTex: tex.source,
          viewU: viewUGroup(),
          figU: {
            uBase: { value: [0, 0, 0], type: "vec3<f32>" },
            uRight: { value: [1, 0], type: "vec2<f32>" },
            uFig: { value: [1, 0, 1], type: "vec3<f32>" },
            uUvR: { value: [0, 0, 1, 1], type: "vec4<f32>" },
            uAlpha: { value: 1, type: "f32" },
          },
        },
      });
      this.registerView(shader);
      const mesh = new Mesh({ geometry: unitGeo, shader });
      mesh.state.depthTest = true;
      mesh.state.depthMask = false;
      return mesh;
    }, figLayer);
    this.quadPool = new MeshPool((key) => {
      const canvas = (key as HTMLCanvasElement | null) ?? this.whiteCanvas;
      const tex = this.texCache.get(canvas, "quad");
      const shader = new Shader({
        glProgram: progs.quad,
        resources: {
          uTex: tex.source,
          viewU: viewUGroup(),
          quadU: {
            uCA: { value: [0, 0, 0, 0], type: "vec4<f32>" },
            uCB: { value: [0, 0, 0, 0], type: "vec4<f32>" },
            uDU: { value: [1, 0], type: "vec2<f32>" },
            uUvR: { value: [0, 0, 1, 1], type: "vec4<f32>" },
            uAlpha: { value: 1, type: "f32" },
            uTint: { value: [1, 1, 1], type: "vec3<f32>" },
          },
        },
      });
      this.registerView(shader);
      const mesh = new Mesh({ geometry: unitGeo, shader });
      mesh.state.depthTest = true;
      mesh.state.depthMask = false;
      return mesh;
    }, quadLayer);
  }

  private registerView(shader: Shader): void {
    const u = uniformsOf(shader, "viewU");
    if (u) {
      this.viewGroups.add(u);
      if (this.cam) this.applyView(u, this.cam, this.w, this.h);
    }
  }

  private applyView(u: UniformsObj, cam: GpuCamFrame, w: number, h: number): void {
    // Mutate the standing arrays in place (engine-hardening, Nov 21
    // 2026): Pixi's uniform sync reads the record's current values
    // per draw, so a replaced array and a mutated one land the same
    // numbers in GL — but the replaced one cost four fresh arrays per
    // group per frame, and the groups grow with every pooled mesh.
    const c = u.uCam as number[];
    c[0] = cam.camX; c[1] = cam.camZ; c[2] = cam.sinYaw; c[3] = cam.cosYaw;
    u.uCamH = cam.camH;
    const v = u.uView as number[];
    v[0] = cam.proj; v[1] = cam.cx; v[2] = cam.hy;
    const r = u.uRes as number[];
    r[0] = Math.max(1, w); r[1] = Math.max(1, h);
  }

  beginFrame(w: number, h: number, cam: GpuCamFrame): void {
    if (this.contextLost) return; // a dead context: submit nothing
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.app.renderer.resize(w, h);
      this.canvas.style.width = "100%";
      this.canvas.style.height = "100%";
    }
    this.cam = cam;
    for (const u of this.viewGroups) this.applyView(u, cam, w, h);
    setU(this.skyShader, "skyU", "uSpaceMix", cam.spaceMix);
    setU(this.floorShader, "floorU", "uSpaceMix", cam.spaceMix);
    setU(this.floorShader, "floorU", "uTs", cam.tsMs / 1000);
    // Height window follow (the roam sampler's dead-zone spirit: only
    // rebake once the camera strays 40 m from the window center). The
    // FIRST window bakes whole on the spot — the floor needs its
    // heights this frame; follows are sliced across frames by
    // advanceHeightBake while the standing window keeps serving, and
    // commit swaps heights, geometry, origin and texture together.
    if (!this.heightWin) {
      const cx = Math.round(cam.camX / HCELL) * HCELL;
      const cz = Math.round(cam.camZ / HCELL) * HCELL;
      const bake = startHeightBake(this.heightScratchCtx(), cx, cz);
      while (!advanceHeightBake(this.assets.worldId, bake)) {
        // First bake: finish now, however many slices it takes.
      }
      this.commitHeightBake(bake);
    } else {
      if (
        !this.heightBake &&
        (Math.abs(cam.camX - this.heightWin.cx) > 40 ||
          Math.abs(cam.camZ - this.heightWin.cz) > 40)
      ) {
        const cx = Math.round(cam.camX / HCELL) * HCELL;
        const cz = Math.round(cam.camZ / HCELL) * HCELL;
        this.heightBake = startHeightBake(this.heightScratchCtx(), cx, cz);
      }
      if (this.heightBake && advanceHeightBake(this.assets.worldId, this.heightBake)) {
        this.commitHeightBake(this.heightBake);
        this.heightBake = null;
      }
    }
    this.figPool.begin();
    this.quadPool.begin();
  }

  private heightScratchCtx(): CanvasRenderingContext2D {
    if (!this.heightScratch) {
      const c = document.createElement("canvas");
      c.width = HN;
      c.height = HN;
      this.heightScratch = c.getContext("2d")!;
    }
    return this.heightScratch;
  }

  private commitHeightBake(bake: HeightBake): void {
    if (!this.heightCanvas || !this.heightCtx) {
      this.heightCanvas = document.createElement("canvas");
      this.heightCanvas.width = HN;
      this.heightCanvas.height = HN;
      this.heightCtx = this.heightCanvas.getContext("2d")!;
    }
    this.heightCtx.putImageData(bake.img, 0, 0);
    this.heightWin = { cx: bake.cx, cz: bake.cz, heights: bake.heights };
    this.fillFloorPositions();
    this.floorMesh.geometry.positions = this.floorPositions;
    const hw = uniformsOf(this.floorShader, "floorU")?.uHWin as number[] | undefined;
    if (hw) {
      hw[0] = bake.cx - HEXTENT / 2;
      hw[1] = bake.cz - HEXTENT / 2;
      hw[2] = HEXTENT;
    } else {
      setU(this.floorShader, "floorU", "uHWin", [
        bake.cx - HEXTENT / 2,
        bake.cz - HEXTENT / 2,
        HEXTENT,
      ]);
    }
    if (!this.heightTex) {
      this.heightTex = this.texCache.get(this.heightCanvas, "height", nearest);
      (this.floorShader.resources as Record<string, unknown>).uHeight =
        this.heightTex.source;
    } else {
      // The persistent canvas holds the new pixels: flag the source
      // for re-upload — it is bound to this very canvas, so the
      // upload carries the bake that just landed.
      const src = this.heightTex.source as TextureSource & { update?: () => void };
      if (src.update) src.update();
    }
  }

  private fillFloorPositions(): void {
    const win = this.heightWin!;
    const pos = this.floorPositions;
    const minX = win.cx - HEXTENT / 2;
    const minZ = win.cz - HEXTENT / 2;
    let p = 0;
    for (let j = 0; j < HN; j++) {
      for (let i = 0; i < HN; i++) {
        pos[p++] = minX + i * HCELL;
        pos[p++] = win.heights[j * HN + i];
        pos[p++] = minZ + j * HCELL;
      }
    }
    const edgeH = (wx: number, wz: number): number => {
      const i = Math.max(0, Math.min(HN - 1, Math.round((wx - minX) / HCELL)));
      const j = Math.max(0, Math.min(HN - 1, Math.round((wz - minZ) / HCELL)));
      return win.heights[j * HN + i];
    };
    for (let k = 0; k <= SKIRT_SEG; k++) {
      const th = (k / SKIRT_SEG) * Math.PI * 2;
      const dx = Math.cos(th);
      const dz = Math.sin(th);
      const ix = win.cx + dx * SKIRT_IN;
      const iz = win.cz + dz * SKIRT_IN;
      const eh = edgeH(ix, iz);
      pos[p++] = ix;
      pos[p++] = eh - 0.3;
      pos[p++] = iz;
      pos[p++] = win.cx + dx * SKIRT_OUT;
      pos[p++] = eh - 3;
      pos[p++] = win.cz + dz * SKIRT_OUT;
    }
  }

  setBoxes(boxes: readonly { box: GroundBox; texIndex: number }[]): void {
    const sig = boxes
      .map(
        (b) =>
          `${b.box.id}:${b.texIndex}:${b.box.wrecked ? 1 : 0}:${Math.round((b.box.buildProgress ?? 1) * 20)}`,
      )
      .join("|");
    if (sig === this.boxSignature) return;
    this.boxSignature = sig;
    // Clear the old wall build.
    for (const child of [...this.wallLayer.children]) {
      this.wallLayer.removeChild(child);
      (child as Mesh).geometry?.destroy();
      child.destroy();
    }
    const progs = getPrograms();
    const byTex = new Map<
      number,
      { pos: number[]; uv: number[]; shade: number[]; idx: number[] }
    >();
    const pushQuad = (
      texIndex: number,
      corners: [number, number, number][],
      uvs: [number, number][],
      shade: number,
    ) => {
      let g = byTex.get(texIndex);
      if (!g) {
        g = { pos: [], uv: [], shade: [], idx: [] };
        byTex.set(texIndex, g);
      }
      const base = g.pos.length / 3;
      for (let i = 0; i < 4; i++) {
        g.pos.push(corners[i][0], corners[i][1], corners[i][2]);
        g.uv.push(uvs[i][0], uvs[i][1]);
        g.shade.push(shade);
      }
      g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const wallUv: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (const { box: b, texIndex } of boxes) {
      if (b.kind === "turret") continue;
      const baseH = groundHeightAt(this.assets.worldId, b.cx, b.cz);
      const y0 = baseH - 1.5;
      const y1 = baseH + b.height;
      const x0 = b.cx - b.hw;
      const x1 = b.cx + b.hw;
      const z0 = b.cz - b.hd;
      const z1 = b.cz + b.hd;
      // South (shore) face, shade 1.0 — axis-2 in the raycaster.
      pushQuad(texIndex, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], wallUv, 1.0);
      // North face, shade 1.0.
      pushQuad(texIndex, [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], wallUv, 1.0);
      // West + east faces, shade 0.78 — axis-1 in the raycaster.
      pushQuad(texIndex, [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], wallUv, 0.78);
      pushQuad(texIndex, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], wallUv, 0.78);
      // Roof: negative shade = "no ground-line AO" in the wall shader.
      pushQuad(texIndex, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], wallUv, -0.62);
      // The door, on the shore face, as its own inset quad.
      if (b.kind === "bunker" || b.kind === "command") {
        const isCmd = b.kind === "command";
        const faceW = 2 * b.hw;
        const doorW = Math.min(isCmd ? 3.2 : 2.7, faceW * 0.8);
        const doorHm = isCmd
          ? Math.min(3.3, b.height * 0.78)
          : Math.min(2.9, b.height * 0.88);
        const doorTex = isCmd ? TEX.commandDoor : doorTexFor(b.tex);
        pushQuad(
          doorTex,
          [
            [b.cx - doorW / 2, baseH, z0 - 0.03],
            [b.cx + doorW / 2, baseH, z0 - 0.03],
            [b.cx + doorW / 2, baseH + doorHm, z0 - 0.03],
            [b.cx - doorW / 2, baseH + doorHm, z0 - 0.03],
          ],
          wallUv,
          1.0,
        );
      }
    }
    for (const [texIndex, g] of byTex) {
      let canvas = this.wallCanvasByIndex.get(texIndex);
      if (!canvas) {
        const bake = this.assets.wallBakes[texIndex];
        if (!bake) continue;
        canvas = bakeToCanvas(bake);
        this.wallCanvasByIndex.set(texIndex, canvas);
      }
      const tex = this.texCache.get(canvas, "wall");
      const geo = new MeshGeometry({
        positions: new Float32Array(g.pos),
        uvs: new Float32Array(g.uv),
        indices: new Uint32Array(g.idx),
      });
      geo.addAttribute(
        "aShade",
        new Float32Array(g.shade),
      );
      const shader = new Shader({
        glProgram: progs.wall,
        resources: { uTex: tex.source, viewU: viewUGroup() },
      });
      this.registerView(shader);
      const mesh = new Mesh({ geometry: geo, shader });
      mesh.state.depthTest = true;
      mesh.state.depthMask = true;
      this.wallLayer.addChild(mesh);
    }
  }

  figure(job: GpuFigureJob): void {
    const mesh = this.figPool.obtain(job.tex);
    mesh.zIndex = -job.dp;
    const shader = mesh.shader as Shader;
    // In-place uniform writes (see applyView): the arrays are the
    // shader's own, created once in the pool's make() — zero
    // per-frame allocation on the hot path.
    const u = uniformsOf(shader, "figU");
    if (!u) return;
    const base = u.uBase as number[];
    base[0] = job.wx; base[1] = job.baseH; base[2] = job.wz;
    const right = u.uRight as number[];
    right[0] = job.rightX; right[1] = job.rightZ;
    const fig = u.uFig as number[];
    fig[0] = job.widthM; fig[1] = job.botM; fig[2] = job.topM;
    const uv = u.uUvR as number[];
    uv[0] = job.u0; uv[1] = 1 - job.v1; uv[2] = job.u1; uv[3] = 1 - job.v0;
    u.uAlpha = job.alpha;
  }

  quad(job: GpuQuadJob): void {
    const mesh = this.quadPool.obtain(job.tex);
    mesh.zIndex = -job.dp + 0.5;
    const shader = mesh.shader as Shader;
    const u = uniformsOf(shader, "quadU");
    if (!u) return;
    const p = job.pts;
    const ca = u.uCA as number[];
    ca[0] = p[0]; ca[1] = p[1]; ca[2] = p[2]; ca[3] = p[3];
    const cb = u.uCB as number[];
    cb[0] = p[4]; cb[1] = p[5]; cb[2] = p[6]; cb[3] = p[7];
    const du = u.uDU as number[];
    du[0] = job.dp; du[1] = 0;
    const uv = u.uUvR as number[];
    uv[0] = job.u0; uv[1] = 1 - job.v1; uv[2] = job.u1; uv[3] = 1 - job.v0;
    u.uAlpha = job.alpha;
    const tint = u.uTint as number[];
    tint[0] = ((job.tint >> 16) & 255) / 255;
    tint[1] = ((job.tint >> 8) & 255) / 255;
    tint[2] = (job.tint & 255) / 255;
  }

  endFrame(): number {
    if (this.contextLost) return 0;
    this.figPool.end();
    this.quadPool.end();
    const t0 = performance.now();
    this.app.render();
    return performance.now() - t0;
  }

  onContextLost(handler: () => void): void {
    this.contextLostHandler = handler;
    if (this.contextLost) handler();
  }

  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    try {
      this.app.destroy(false, { children: true });
    } catch {
      // Best-effort teardown; the latch path only needs the canvas gone.
    }
  }
}

// ---------------------------------------------------------------------
// Factory — the fallback contract lives here: ANY failure resolves
// null and GroundView paints Classic instead.
// ---------------------------------------------------------------------

export async function createGpuGround(assets: GpuAssets): Promise<GpuGround | null> {
  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2");
    if (!gl) return null;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    const app = new Application();
    await app.init({
      width: 390,
      height: 844,
      resolution: 1,
      // MSAA off (engine-hardening, Nov 21 2026): the buffer already
      // runs ~1.9× the CSS size under the 0.8M cap — supersampled —
      // so 4× multisampling buys almost nothing at phone size while
      // a tile GPU pays a full resolve of every pixel, every frame.
      antialias: false,
      background: 0x000000,
      backgroundAlpha: 1,
      autoStart: false,
    });
    return new GpuGroundImpl(app, assets);
  } catch {
    return null;
  }
}
