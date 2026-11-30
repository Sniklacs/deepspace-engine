// BEACHHEAD SATELLITE VIEW — the wide picture as recon photography
// (owner ruling Oct 25 2026: "Make it look like you're looking down
// from a satellite, like it's actually real" — the dark-blob schematic
// is dead). This module owns the LOOK: the aerial ground plate, the
// baked terrain, and the top-down structure sprites. BeachheadView
// owns the camera, the orders and the survey overlays; everything
// here is a pure function of the beachhead id + the art on disk, so
// the ground stands in the same place on every visit, for every
// commander (equal access — the map is ground truth).
//
// LAYER MODEL (per frame, cheapest first):
//   1. SURROUND BAKE — the war's outskirts: the plate drawn once
//      over a 3-world span and weathered with seeded detail (only
//      its visible subrect is ever drawn).
//   2. FIELD BAKE — the beachhead itself at 2048px over a 1.4-world
//      span: plate, scorch, craters, worn tracks, the shore and the
//      sea. Baked once per beachhead; a pan is one drawImage.
//   3. GRAIN OVERLAY — a mirrored-tile detail pass that fades IN as
//      the camera closes, so zooming resolves more ground instead
//      of bigger pixels.
//   4. Live passes (cloud shadow, sweep, smoke) + structure sprites —
//      all pre-rendered offscreen; the camera transform is the only
//      per-frame mover.
import type { BunkerSize, TurretKind } from "../game/war/beachheads";
import { turretSpriteUrl, turretWreckSpriteUrl } from "../game/turret-art";
import { towerPalette } from "../game/ground/ground-art";

/** Deterministic 0..1 hash — same FNV family as the view's scatter,
 *  so the baked ground and the live overlays agree on where the
 *  craters and scorch vents stand. */
export function satHash01(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Seeded PRNG for sprite wear — the same scratch on every visit. */
export function satRand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------
// Palettes — the plate is swappable per world. Draconia burns ash and
// basalt; another world points its entry at its own aerial art and
// re-tints the sea and shore without touching the painter.
// ---------------------------------------------------------------------
export interface SatellitePalette {
  plate: string;
  grain: string;
  waterDeep: string;
  waterShallow: string;
  foam: string;
  wetSand: string;
  drySand: string;
}

const ASH_PALETTE: SatellitePalette = {
  plate: "/art/satellite/terrain-ash-plate.webp",
  grain: "/art/satellite/terrain-ash-grain.webp",
  waterDeep: "#0a1e2a",
  waterShallow: "#17394c",
  foam: "rgba(168,216,234,0.55)",
  wetSand: "#3d352b",
  drySand: "#6f6046",
};

export const SATELLITE_PALETTES: Record<string, SatellitePalette> = {
  default: ASH_PALETTE,
  "draconians-world": ASH_PALETTE,
  "watchers-beta": ASH_PALETTE,
};

export function satellitePalette(worldId?: string | null): SatellitePalette {
  return (worldId && SATELLITE_PALETTES[worldId]) || SATELLITE_PALETTES.default;
}

// ---------------------------------------------------------------------
// Art loading — lazy, shared, honest about failure (the painter falls
// back to its shaded bake until the plate lands, then repaints).
// ---------------------------------------------------------------------
export interface TerrainArt {
  plate: HTMLImageElement;
  grain: HTMLImageElement;
}

const artCache = new Map<string, Promise<TerrainArt | null>>();
export function loadTerrainArt(palette: SatellitePalette): Promise<TerrainArt | null> {
  const key = palette.plate;
  const hit = artCache.get(key);
  if (hit) return hit;
  const p = new Promise<TerrainArt | null>((resolve) => {
    const plate = new Image();
    const grain = new Image();
    let done = 0;
    const tick = () => {
      if (++done === 2) resolve({ plate, grain });
    };
    plate.onload = tick;
    grain.onload = tick;
    plate.onerror = () => resolve(null);
    grain.onerror = () => resolve(null);
    plate.src = palette.plate;
    grain.src = palette.grain;
  });
  artCache.set(key, p);
  return p;
}

// ---------------------------------------------------------------------
// Bake geometry. FIELD: world [-0.2, 1.2]² on a 2048 canvas.
// SURROUND: world [-1.0, 2.0]² on a 1024 canvas. Both store world-y
// UP (bake row 0 = the highest world-y), matching the camera.
// ---------------------------------------------------------------------
export const FIELD_BAKE = { min: -0.2, span: 1.4, size: 2048 };
export const SURROUND_BAKE = { min: -1.0, span: 3.0, size: 2048 };

export interface WorldView {
  wx0: number; wy0: number; wx1: number; wy1: number; // visible world rect (wy1 = top)
  W: number; H: number; // canvas css size
}

/** Draw the visible subrect of a world-aligned bake onto the canvas.
 *  Intersects the view rect with the bake's world rect and maps the
 *  intersection proportionally — the only draw the terrain needs. */
export function drawBakeRegion(
  ctx: CanvasRenderingContext2D,
  bake: HTMLCanvasElement,
  geo: { min: number; span: number; size: number },
  view: WorldView,
) {
  const ix0 = Math.max(view.wx0, geo.min);
  const ix1 = Math.min(view.wx1, geo.min + geo.span);
  const iy0 = Math.max(view.wy0, geo.min);
  const iy1 = Math.min(view.wy1, geo.min + geo.span);
  if (ix1 <= ix0 || iy1 <= iy0) return;
  const ppw = geo.size / geo.span;
  const sx = (ix0 - geo.min) * ppw;
  const sw = (ix1 - ix0) * ppw;
  const sy = (geo.min + geo.span - iy1) * ppw;
  const sh = (iy1 - iy0) * ppw;
  const vw = view.wx1 - view.wx0;
  const vh = view.wy1 - view.wy0;
  const dx = ((ix0 - view.wx0) / vw) * view.W;
  const dw = ((ix1 - ix0) / vw) * view.W;
  const dy = ((view.wy1 - iy1) / vh) * view.H;
  const dh = ((iy1 - iy0) / vh) * view.H;
  ctx.drawImage(bake, sx, sy, sw, sh, dx, dy, dw, dh);
}

// ---------------------------------------------------------------------
// The shore — one meander, shared by the bake and the live shimmer so
// the waterline never disagrees with itself.
// ---------------------------------------------------------------------
export function shoreYAt(wx: number): number {
  return 0.055 + 0.016 * Math.sin(wx * 21 + 1.3) + 0.01 * Math.sin(wx * 53 + 4.2);
}

// ---------------------------------------------------------------------
// Scorch vents — seeded burn points where the ground still smoulders.
// The bake scars them; the live pass breathes ember glow + smoke off
// the same coordinates.
// ---------------------------------------------------------------------
export function scorchVents(bhId: string): { x: number; y: number; r: number; ember: boolean }[] {
  const out: { x: number; y: number; r: number; ember: boolean }[] = [];
  for (let k = 0; k < 26; k++) {
    out.push({
      x: satHash01(`${bhId}:scorch:${k}:x`),
      y: 0.13 + 0.82 * satHash01(`${bhId}:scorch:${k}:y`),
      r: 0.02 + 0.045 * satHash01(`${bhId}:scorch:${k}:r`),
      ember: satHash01(`${bhId}:scorch:${k}:e`) > 0.62,
    });
  }
  return out;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

/** The water + shore + surround treatment shared by both bakes:
 *  land art first, then the sea cut along the meander, a wet band, a
 *  dry band, and the foam line. `toBake` maps world → bake px. */
function paintSeaAndShore(
  ctx: CanvasRenderingContext2D,
  geo: { min: number; span: number; size: number },
  palette: SatellitePalette,
  rand: () => number,
) {
  const ppw = geo.size / geo.span;
  const bx = (wx: number) => (wx - geo.min) * ppw;
  const by = (wy: number) => (geo.min + geo.span - wy) * ppw;
  const shorePath = (lift: number) => {
    ctx.beginPath();
    for (let wx = geo.min - 0.05; wx <= geo.min + geo.span + 0.05; wx += 0.02) {
      const px = bx(wx);
      const py = by(shoreYAt(wx) + lift);
      if (wx === geo.min - 0.05) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  };
  // Dry sand band (above the waterline, under the land art's edge).
  shorePath(0.028);
  ctx.lineTo(bx(geo.min + geo.span + 0.05), by(shoreYAt(geo.min + geo.span) - 0.06));
  ctx.lineTo(bx(geo.min - 0.05), by(shoreYAt(geo.min) - 0.06));
  ctx.closePath();
  ctx.fillStyle = palette.drySand;
  ctx.globalAlpha = 0.5;
  ctx.fill();
  ctx.globalAlpha = 1;
  // The sea.
  shorePath(0);
  ctx.lineTo(bx(geo.min + geo.span + 0.05), geo.size + 4);
  ctx.lineTo(bx(geo.min - 0.05), geo.size + 4);
  ctx.closePath();
  const wg = ctx.createLinearGradient(0, by(0.09), 0, geo.size);
  wg.addColorStop(0, palette.waterShallow);
  wg.addColorStop(1, palette.waterDeep);
  ctx.fillStyle = wg;
  ctx.fill();
  // Depth mottling in the shallows — darker patches, never a flat fill.
  for (let k = 0; k < 90; k++) {
    const wx = geo.min + rand() * geo.span;
    const wy = shoreYAt(wx) - 0.01 - rand() * 0.16;
    if (wy < geo.min) continue;
    const r = (0.02 + rand() * 0.07) * ppw;
    const g = ctx.createRadialGradient(bx(wx), by(wy), 0, bx(wx), by(wy), r);
    g.addColorStop(0, "rgba(0,0,0,0.16)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx(wx), by(wy), r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wet band hugging the waterline + the foam edge itself.
  shorePath(0.006);
  ctx.lineTo(bx(geo.min + geo.span + 0.05), by(shoreYAt(geo.min + geo.span) - 0.012));
  ctx.lineTo(bx(geo.min - 0.05), by(shoreYAt(geo.min) - 0.012));
  ctx.closePath();
  ctx.fillStyle = palette.wetSand;
  ctx.globalAlpha = 0.65;
  ctx.fill();
  ctx.globalAlpha = 1;
  shorePath(0);
  ctx.strokeStyle = palette.foam;
  ctx.lineWidth = Math.max(1.2, ppw * 0.0022);
  ctx.stroke();
}

// ---------------------------------------------------------------------
// FIELD BAKE — the beachhead's ground truth, painted once.
// ---------------------------------------------------------------------
export interface BunkerSpot { x: number; y: number }

const bakeCache = new Map<string, HTMLCanvasElement>();
export function fieldBake(
  bhId: string,
  palette: SatellitePalette,
  art: TerrainArt | null,
  bunkers: BunkerSpot[],
): HTMLCanvasElement {
  const key = `${bhId}|${art ? "art" : "bare"}|${palette.plate}`;
  const hit = bakeCache.get(key);
  if (hit) return hit;
  const { size } = FIELD_BAKE;
  const [canvas, ctx] = makeCanvas(size, size);
  const ppw = size / FIELD_BAKE.span;
  const bx = (wx: number) => (wx - FIELD_BAKE.min) * ppw;
  const by = (wy: number) => (FIELD_BAKE.min + FIELD_BAKE.span - wy) * ppw;
  const rand = satRand(0x5eed ^ bhId.length * 7919);

  // Fallback ground (pre-art / art failed): shaded ash, never a blob.
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, "#232028");
  bg.addColorStop(0.55, "#2b2521");
  bg.addColorStop(1, "#38302a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // The aerial plate — the whole field is one photograph.
  if (art) {
    ctx.drawImage(art.plate, 0, 0, size, size);
    // Marry the photo to the world's light: a whisper of top shade so
    // structures sit IN the ground instead of on a poster.
    const shade = ctx.createLinearGradient(0, 0, 0, size);
    shade.addColorStop(0, "rgba(10,10,18,0.14)");
    shade.addColorStop(0.4, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,0.10)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);
  }

  // Hill shading — elevation read as light, not contour clip-art.
  for (let k = 0; k < 5; k++) {
    const hx = 0.08 + 0.84 * satHash01(`${bhId}:hill:${k}:x`);
    const hy = 0.48 + 0.44 * satHash01(`${bhId}:hill:${k}:y`);
    const hr = (0.07 + 0.06 * satHash01(`${bhId}:hill:${k}:r`)) * ppw;
    const g = ctx.createRadialGradient(bx(hx), by(hy), 0, bx(hx), by(hy), hr);
    g.addColorStop(0, "rgba(255,240,210,0.055)");
    g.addColorStop(0.75, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.07)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx(hx), by(hy), hr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scorch — the war written into the dirt before any of today's
  // bunkers mattered: soft black burns with rust rims and ember flecks.
  for (const v of scorchVents(bhId)) {
    const cxp = bx(v.x);
    const cyp = by(v.y);
    const r = v.r * ppw;
    const g = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, r);
    g.addColorStop(0, "rgba(8,5,4,0.55)");
    g.addColorStop(0.62, "rgba(12,8,6,0.34)");
    g.addColorStop(0.85, "rgba(94,48,26,0.13)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cxp, cyp, r, 0, Math.PI * 2);
    ctx.fill();
    if (v.ember) {
      for (let d = 0; d < 9; d++) {
        const a = rand() * Math.PI * 2;
        const rr = rand() * r * 0.55;
        ctx.fillStyle = `rgba(255,${110 + Math.floor(rand() * 60)},40,${0.25 + rand() * 0.3})`;
        ctx.beginPath();
        ctx.arc(cxp + Math.cos(a) * rr, cyp + Math.sin(a) * rr * 0.8, 1.4 + rand() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Shell craters — bowl shadow, lit rim, ejecta fan. The same seeds
  // the old schematic used, so the war's scars don't move.
  for (let k = 0; k < 22; k++) {
    const wx = satHash01(`${bhId}:crater:${k}:x`);
    const wy = 0.14 + 0.8 * satHash01(`${bhId}:crater:${k}:y`);
    const wr = (0.008 + 0.012 * satHash01(`${bhId}:crater:${k}:r`)) * ppw;
    const cxp = bx(wx);
    const cyp = by(wy);
    // Ejecta — a pale fan of thrown dirt.
    ctx.fillStyle = "rgba(214,198,168,0.07)";
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, wr * 1.7, wr * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // The bowl — dark heart offset toward the light's far side.
    const g = ctx.createRadialGradient(cxp - wr * 0.18, cyp - wr * 0.18, wr * 0.1, cxp, cyp, wr);
    g.addColorStop(0, "rgba(5,4,3,0.62)");
    g.addColorStop(0.7, "rgba(10,8,6,0.38)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, wr, wr * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    // Lit rim on the sun side.
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, wr * 0.98, wr * 0.84, 0, Math.PI * 1.08, Math.PI * 1.72);
    ctx.strokeStyle = "rgba(255,244,214,0.20)";
    ctx.lineWidth = Math.max(1.4, wr * 0.09);
    ctx.stroke();
  }

  // Worn tracks — the roads the war actually walks: shore landings up
  // to the bunker line, then laterals between neighbours. Drawn into
  // the dirt: a pale worn bed with a darker driven centre.
  const track = (pts: [number, number][], wMul: number) => {
    if (pts.length < 2) return;
    for (const [w, a] of [[7.5 * wMul, 0.10], [3.4 * wMul, 0.10]] as const) {
      ctx.beginPath();
      ctx.moveTo(bx(pts[0][0]), by(pts[0][1]));
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (bx(pts[i][0]) + bx(pts[i + 1][0])) / 2;
        const my = (by(pts[i][1]) + by(pts[i + 1][1])) / 2;
        ctx.quadraticCurveTo(bx(pts[i][0]), by(pts[i][1]), mx, my);
      }
      ctx.lineTo(bx(pts[pts.length - 1][0]), by(pts[pts.length - 1][1]));
      ctx.strokeStyle = w > 5 ? "rgba(168,146,106,0.13)" : "rgba(30,24,18,0.13)";
      ctx.globalAlpha = a > 0 ? 1 : 1;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  };
  const sorted = [...bunkers].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sorted.length; i += 3) {
    const b = sorted[i];
    const mid: [number, number] = [
      b.x + (satHash01(`${bhId}:trk:${i}`) - 0.5) * 0.05,
      shoreYAt(b.x) + (b.y - shoreYAt(b.x)) * 0.5,
    ];
    track([[b.x, shoreYAt(b.x) + 0.012], mid, [b.x, b.y]], 1);
  }
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (Math.abs(a.y - b.y) < 0.09 && b.x - a.x < 0.09) track([[a.x, a.y], [b.x, b.y]], 0.7);
  }

  paintSeaAndShore(ctx, FIELD_BAKE, palette, rand);

  // EDGE MELT — the bake's alpha feathers out at its borders, so
  // where the field canvas ends the surround shows through gradually
  // instead of the ground changing tone along a straight ruler line
  // (owner 2026-10-25: at full zoom-out the field read as a pasted
  // rectangle, sea included). The feather lives entirely in the
  // bake's outer margin (world −0.2…1.2) — the [0,1]² heart every
  // structure stands on is untouched, and the radar miniature, which
  // crops that heart, never sees it.
  {
    const feather = Math.round(size * 0.07);
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, 0, feather, 0, 0, size, feather); // north rim (bake row 0 = high world-y)
    edge(0, size, 0, size - feather, 0, size - feather, size, feather); // south rim
    edge(0, 0, feather, 0, 0, 0, feather, size); // west rim
    edge(size, 0, size - feather, 0, size - feather, 0, feather, size); // east rim
    ctx.restore();
  }

  if (bakeCache.size > 3) bakeCache.clear();
  bakeCache.set(key, canvas);
  return canvas;
}

/** SURROUND BAKE — beyond the war: the outskirts under the same sea
 *  line, darker toward the edge of the world. The plate is drawn ONCE
 *  over the whole span and then weathered with seeded detail — the
 *  old bake mirrored the plate into a 2×2 kaleidoscope, and at full
 *  zoom-out the same flows and rock fields repeated flipped around
 *  the field: the owner read it as tiling, because it was
 *  (owner 2026-10-25). Nothing here repeats: one wash, one weather. */
export function surroundBake(palette: SatellitePalette, art: TerrainArt | null): HTMLCanvasElement {
  const key = `surround2|${art ? "art" : "bare"}|${palette.plate}`;
  const hit = bakeCache.get(key);
  if (hit) return hit;
  const { size } = SURROUND_BAKE;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = satRand(0x0dd5);
  ctx.fillStyle = "#141118";
  ctx.fillRect(0, 0, size, size);
  if (art) {
    // One photograph, drawn once — soft at this span by design: the
    // outskirts are distance, and the weather below gives them their
    // own grain so the softness never reads as a repeated picture.
    ctx.globalAlpha = 0.88;
    ctx.drawImage(art.plate, 0, 0, size, size);
    ctx.globalAlpha = 1;
  }
  // Large tonal weather — huge soft blotches, the same vocabulary as
  // the battle bake, so no acre of outskirts holds one flat tone and
  // the wash's own features stop reading as a picture at all.
  for (let k = 0; k < 12; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = (0.16 + rand() * 0.3) * size;
    const dark = rand() > 0.45;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, dark ? "rgba(30,24,17,0.13)" : "rgba(216,196,150,0.09)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  // Ash drifts — pale, elongated, lying where the wind left them.
  for (let k = 0; k < 60; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = (0.02 + rand() * 0.07) * size;
    const ry = rx * (0.35 + rand() * 0.3);
    const rot = rand() * Math.PI;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const a = 0.04 + rand() * 0.07;
    g.addColorStop(0, `rgba(208,200,180,${a})`);
    g.addColorStop(1, "rgba(208,200,180,0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Scrub + rock scatter — small dark life, denser than the wash can
  // fake, never in rows.
  for (let k = 0; k < 900; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 0.6 + rand() * 2.4;
    ctx.fillStyle = rand() > 0.4 ? "rgba(24,20,14,0.20)" : "rgba(190,170,135,0.13)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  paintSeaAndShore(ctx, SURROUND_BAKE, palette, rand);
  // The world dims toward its rim — orbit falls off, the war glows.
  const vg = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(2,2,8,0.5)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, size, size);
  bakeCache.set(key, canvas);
  return canvas;
}

// ---------------------------------------------------------------------
// STRUCTURE SPRITES — painted once, cached, drawn by the thousand.
// Every sprite carries its own ground shadow: from orbit, a thing is
// real when the sun argues with it.
// ---------------------------------------------------------------------
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function dirtFill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const rand = satRand(seed);
  ctx.fillStyle = "#3b322a";
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 130; i++) {
    const tones = ["#4a3f32", "#2e2822", "#57493a", "#66573f", "#241f1a"];
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    ctx.globalAlpha = 0.16 + rand() * 0.22;
    ctx.beginPath();
    ctx.arc(x + rand() * w, y + rand() * h, 1.5 + rand() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function metalPlate(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
  light = "#7c838f", dark = "#41464f",
) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, light);
  g.addColorStop(0.5, "#596069");
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  // Bevel: the sun catches the north-west edge, the south-east falls off.
  ctx.strokeStyle = "rgba(255,246,224,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1.5);
  ctx.lineTo(x + w - r, y + 1.5);
  ctx.moveTo(x + 1.5, y + r);
  ctx.lineTo(x + 1.5, y + h - r);
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.moveTo(x + r, y + h - 1.5);
  ctx.lineTo(x + w - r, y + h - 1.5);
  ctx.moveTo(x + w - 1.5, y + r);
  ctx.lineTo(x + w - 1.5, y + h - r);
  ctx.stroke();
}

function panelSeams(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const rand = satRand(seed);
  ctx.lineWidth = 2;
  for (const fx of [1 / 3, 2 / 3]) {
    ctx.strokeStyle = "rgba(0,0,0,0.30)";
    ctx.beginPath(); ctx.moveTo(x + w * fx, y + 5); ctx.lineTo(x + w * fx, y + h - 5); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath(); ctx.moveTo(x + w * fx + 2, y + 5); ctx.lineTo(x + w * fx + 2, y + h - 5); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath(); ctx.moveTo(x + 5, y + h / 2); ctx.lineTo(x + w - 5, y + h / 2); ctx.stroke();
  // Rivets at the seam crossings.
  ctx.fillStyle = "rgba(12,12,16,0.55)";
  for (const fx of [1 / 3, 2 / 3]) for (const fy of [0.18, 0.5, 0.82]) {
    ctx.beginPath(); ctx.arc(x + w * fx, y + h * fy, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  // Wear: scratches and one honest scorch smudge.
  ctx.strokeStyle = "rgba(230,236,244,0.10)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const sx = x + rand() * w * 0.8;
    const sy = y + rand() * h * 0.8;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 8 + rand() * 22, sy + (rand() - 0.5) * 6); ctx.stroke();
  }
  const gx = x + w * (0.68 + rand() * 0.2);
  const gy = y + h * (0.62 + rand() * 0.25);
  const sg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 26 + rand() * 20);
  sg.addColorStop(0, "rgba(10,6,4,0.28)");
  sg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sg;
  ctx.fillRect(gx - 50, gy - 50, 100, 100);
}

// ----- bunkers --------------------------------------------------------
/** Sprite metrics: the view scales by pad width and anchors on
 *  (cx, cy) — the pad's true centre inside the sprite. */
export const BUNKER_SPRITE = { w: 384, h: 312, padW: 300, padH: 244, cx: 186, cy: 148 };

export type BunkerSpriteState = "roof" | "open" | "scaffold";
const bunkerSpriteCache = new Map<string, HTMLCanvasElement>();

export function bunkerSprite(
  size: BunkerSize,
  state: BunkerSpriteState,
  color: string,
  /** SPIDER TOWERS (Nov 23 2026): the world's race — when known, the
   *  roof wears the tower's CROWN from above (leg pads at the
   *  corners, magnetic arcs, the lit crown ring), so the tower the
   *  ground view stands reads on the map too (Reuse Law). Absent =
   *  the standing roof + hatch, unchanged. */
  race?: string | null,
): HTMLCanvasElement {
  const key = `${size}|${state}|${color}|${race ?? ""}`;
  const hit = bunkerSpriteCache.get(key);
  if (hit) return hit;
  const { w, h, padW, padH } = BUNKER_SPRITE;
  const [canvas, ctx] = makeCanvas(w, h);
  const px = 36; // pad origin (shadow room to the south-east)
  const py = 26;
  const seedBase = size === "fortress" ? 31 : size === "bastion" ? 17 : 7;

  // Ground shadow — soft, offset toward the south-east.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 9;
  ctx.shadowOffsetY = 13;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  rr(ctx, px, py, padW, padH, 30);
  ctx.fill();
  ctx.restore();

  // The earthwork berm — dirt first, always: a bunker is a hill that
  // learned to shoot.
  rr(ctx, px, py, padW, padH, 30);
  dirtFill(ctx, px, py, padW, padH, seedBase * 131);
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 3;
  rr(ctx, px + 1, py + 1, padW - 2, padH - 2, 29);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,240,210,0.10)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 3);
  ctx.lineTo(px + padW - 30, py + 3);
  ctx.stroke();

  if (state === "open") {
    // The dug pit: dark heart, sandbag lip, the way down.
    const ix = px + 34, iy = py + 30, iw = padW - 68, ih = padH - 60;
    const g = ctx.createRadialGradient(ix + iw / 2, iy + ih / 2, 8, ix + iw / 2, iy + ih / 2, iw * 0.62);
    g.addColorStop(0, "#060505");
    g.addColorStop(0.75, "#100d0a");
    g.addColorStop(1, "#1d1712");
    ctx.fillStyle = g;
    rr(ctx, ix, iy, iw, ih, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.lineWidth = 4;
    rr(ctx, ix, iy, iw, ih, 18);
    ctx.stroke();
    // Sandbags around the lip.
    const rand = satRand(seedBase * 977);
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const a = t * Math.PI * 2;
      const bagX = ix + iw / 2 + Math.cos(a) * (iw / 2 - 2);
      const bagY = iy + ih / 2 + Math.sin(a) * (ih / 2 - 2);
      ctx.fillStyle = ["#4c4133", "#5a4c39", "#3d342a"][Math.floor(rand() * 3)];
      ctx.beginPath();
      ctx.ellipse(bagX, bagY, 9 + rand() * 3, 6.5 + rand() * 2, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // The descent — a black slot on the north wall with step lines.
    ctx.fillStyle = "#000";
    ctx.fillRect(ix + iw / 2 - 13, iy + 2, 26, 15);
    ctx.strokeStyle = "rgba(230,220,190,0.25)";
    ctx.lineWidth = 1.5;
    for (let s = 0; s < 3; s++) {
      ctx.beginPath();
      ctx.moveTo(ix + iw / 2 - 10, iy + 6 + s * 4);
      ctx.lineTo(ix + iw / 2 + 10, iy + 6 + s * 4);
      ctx.stroke();
    }
  } else {
    // The armored roof.
    const rx = px + 28, ry = py + 26, rw = padW - 56, rh = padH - 52;
    metalPlate(ctx, rx, ry, rw, rh, 20);
    panelSeams(ctx, rx, ry, rw, rh, seedBase * 613);
    // SPIDER TOWER, FROM ABOVE (Nov 23 2026): the tower's feet stand
    // at the roof's corners and its crown rides the center — leg pads
    // first, then the magnetic arcs sweeping the roof.
    const pal = towerPalette(race);
    const ccx = px + padW / 2, ccy = py + padH / 2;
    if (pal) {
      const rgb = (c: readonly number[], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
      for (const [lx, ly] of [[rx + 17, ry + 17], [rx + rw - 17, ry + 17], [rx + 17, ry + rh - 17], [rx + rw - 17, ry + rh - 17]]) {
        ctx.fillStyle = rgb([pal.base[0] * 0.7, pal.base[1] * 0.7, pal.base[2] * 0.7]);
        ctx.beginPath(); ctx.arc(lx, ly, 15, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgb(pal.sheen);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(lx, ly, 15, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = rgb(pal.light);
        ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = rgb(pal.light, 0.5);
      ctx.lineWidth = 3;
      for (const [r0, a0, a1] of [[56, 0.4, 1.5], [56, 2.2, 3.3], [56, 4.0, 5.1], [70, 1.2, 2.0], [70, 3.8, 4.6], [70, 5.6, 6.2]] as const) {
        ctx.beginPath(); ctx.arc(ccx, ccy, r0, a0, a1); ctx.stroke();
      }
    }
    // Painted holder band across the north edge — a MARKING, not a
    // flood fill. The holder reads; the roof stays a roof.
    ctx.save();
    rr(ctx, rx, ry, rw, rh, 20);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(rx, ry, rw, 13);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(rx, ry + rh - 8, rw, 8);
    ctx.restore();
    // Emissive corner pips in the holder's colour.
    ctx.fillStyle = color;
    for (const [cxp, cyp] of [[rx + 14, ry + 24], [rx + rw - 14, ry + 24]]) {
      ctx.beginPath(); ctx.arc(cxp, cyp, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    if (pal) {
      // THE CROWN, from above: a lit ring riding the roof's center,
      // its heart glowing — the top of the same tower the ground
      // view stands under. (The hatch it replaces is the tower's
      // crown housing; the gun slit below still reads the function.)
      const rgb = (c: readonly number[], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
      const glow = ctx.createRadialGradient(ccx, ccy, 4, ccx, ccy, 54);
      glow.addColorStop(0, rgb(pal.light, 0.4));
      glow.addColorStop(1, rgb(pal.light, 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(ccx, ccy, 54, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(pal.base);
      ctx.beginPath(); ctx.arc(ccx, ccy, 38, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgb(pal.sheen);
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(ccx, ccy, 38, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgb(pal.light);
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(ccx, ccy, 28, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = rgb(pal.light);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(ccx + Math.cos(a) * 28, ccy + Math.sin(a) * 28, 3, 0, Math.PI * 2); ctx.fill();
      }
      const core = ctx.createRadialGradient(ccx, ccy, 1, ccx, ccy, 15);
      core.addColorStop(0, "rgba(255,255,255,0.95)");
      core.addColorStop(1, rgb(pal.light, 0.85));
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(ccx, ccy, 15, 0, Math.PI * 2); ctx.fill();
    } else {
      // Central hatch with its ring handle.
      const hx = rx + rw / 2 - 27, hy = ry + rh / 2 - 22;
      ctx.fillStyle = "#33373f";
      rr(ctx, hx, hy, 54, 44, 9);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 2;
      rr(ctx, hx, hy, 54, 44, 9);
      ctx.stroke();
      ctx.strokeStyle = "rgba(226,232,240,0.5)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hx + 27, hy + 22, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The gun slit faces the sea (south, down-sprite): a dark slot
    // and the barrel that lives in it.
    const gx = rx + rw / 2;
    ctx.fillStyle = "#0b0b0e";
    rr(ctx, gx - 21, ry + rh - 15, 42, 11, 4);
    ctx.fill();
    ctx.fillStyle = "#22252b";
    ctx.fillRect(gx - 4.5, ry + rh - 6, 9, 17);
    ctx.fillStyle = "#101216";
    ctx.fillRect(gx - 6.5, ry + rh + 7, 13, 4.5);
    if (state === "scaffold") {
      // Conversion works: poles, braces, a tarp over one corner.
      ctx.strokeStyle = "rgba(203,213,225,0.55)";
      ctx.lineWidth = 3.4;
      for (const [cxp, cyp] of [[px + 14, py + 12], [px + padW - 14, py + 12], [px + 14, py + padH - 12], [px + padW - 14, py + padH - 12]]) {
        ctx.beginPath(); ctx.arc(cxp, cyp, 5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "rgba(203,213,225,0.4)";
      ctx.beginPath();
      ctx.moveTo(px + 14, py + 12); ctx.lineTo(px + padW - 14, py + padH - 12);
      ctx.moveTo(px + padW - 14, py + 12); ctx.lineTo(px + 14, py + padH - 12);
      ctx.stroke();
      ctx.fillStyle = "rgba(217,164,65,0.4)";
      rr(ctx, rx + rw * 0.55, ry + 4, rw * 0.42, rh * 0.4, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(120,84,20,0.5)";
      ctx.lineWidth = 1.6;
      for (let f = 1; f < 4; f++) {
        ctx.beginPath();
        ctx.moveTo(rx + rw * 0.55, ry + 4 + (rh * 0.4 * f) / 4);
        ctx.lineTo(rx + rw * 0.97, ry + 4 + (rh * 0.4 * f) / 4);
        ctx.stroke();
      }
    }
  }
  if (bunkerSpriteCache.size > 90) bunkerSpriteCache.clear();
  bunkerSpriteCache.set(key, canvas);
  return canvas;
}

// ----- turrets ---------------------------------------------------------
export const TURRET_SPRITE = { size: 192, c: 96 };
const turretSpriteCache = new Map<string, HTMLCanvasElement>();

// PAINTED TURRET SPRITES (turret art wave, Oct 27 2026): every kind now
// has a real painting, and a clean-alpha cutout of it stands on this
// map where the turret is emplaced. The cutouts load lazily; while one
// is in flight — or if it ever fails — the drawn sprite below stands
// in, so the map never waits on art and never shows a hole. When a
// cutout lands, the cached drawn version is dropped and the next
// frame picks the painting up.
const turretArtImages = new Map<string, HTMLImageElement>();
const turretArtReady = new Set<string>();
function turretArtImage(kind: TurretKind): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = turretArtImages.get(kind);
  if (!img) {
    img = new Image();
    img.onload = () => {
      turretArtReady.add(kind);
      turretSpriteCache.delete(`t|${kind}`);
    };
    img.src = turretSpriteUrl(kind);
    turretArtImages.set(kind, img);
  }
  return turretArtReady.has(kind) ? img : null;
}

// TURRET DEATH (Nov 3 2026): the kind's WRECK cutout, on the same
// load seam — a wrecked gun on the wide view reads as its own ruin.
const turretWreckImages = new Map<string, HTMLImageElement>();
const turretWreckReady = new Set<string>();

function turretWreckImage(kind: TurretKind): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = turretWreckImages.get(kind);
  if (!img) {
    img = new Image();
    img.onload = () => {
      turretWreckReady.add(kind);
      turretSpriteCache.delete(`w|${kind}`);
    };
    img.src = turretWreckSpriteUrl(kind);
    turretWreckImages.set(kind, img);
  }
  return turretWreckReady.has(kind) ? img : null;
}

function turretBase(ctx: CanvasRenderingContext2D, seed: number) {
  const c = TURRET_SPRITE.c;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 5;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#2c2f36";
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = c + Math.cos(a) * 56;
    const y = c + Math.sin(a) * 56;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,246,224,0.16)";
  ctx.lineWidth = 2;
  ctx.stroke();
  const rand = satRand(seed);
  ctx.fillStyle = "rgba(10,10,14,0.6)";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * 48, c + Math.sin(a) * 48, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  void rand;
}

function barrel(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, wdt: number, tone = "#1d2026") {
  // Barrels point SOUTH (toward the sea, down-sprite) — the guns face
  // the landing, whoever holds them.
  ctx.fillStyle = tone;
  ctx.fillRect(x - wdt / 2, y, wdt, len);
  ctx.fillStyle = "#0c0d10";
  ctx.fillRect(x - wdt / 2 - 1.6, y + len - 5, wdt + 3.2, 5);
}

export function turretSprite(kind: TurretKind): HTMLCanvasElement {
  const key = `t|${kind}`;
  const hit = turretSpriteCache.get(key);
  if (hit) return hit;
  const { size, c } = TURRET_SPRITE;
  const [canvas, ctx] = makeCanvas(size, size);
  // The kind's own painting, cut out — a placed turret shows ITS kind
  // (turret art wave). The drawn sprite below is the stand-in until
  // the cutout loads, and the fallback if it ever fails.
  const art = turretArtImage(kind);
  if (art && art.naturalWidth > 0) {
    const s = Math.min(size / art.naturalWidth, size / art.naturalHeight);
    const w = art.naturalWidth * s;
    const h = art.naturalHeight * s;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 5;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(art, (size - w) / 2, (size - h) / 2, w, h);
    ctx.restore();
    turretSpriteCache.set(key, canvas);
    return canvas;
  }
  turretBase(ctx, kind.length * 331);
  const hub = (r: number, light = "#767d89", dark = "#3a3f47") => {
    const g = ctx.createRadialGradient(c - r * 0.3, c - r * 0.35, r * 0.15, c, c, r);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  switch (kind) {
    case "chaingun":
      hub(34);
      ctx.fillStyle = "#26292f";
      rr(ctx, c - 13, c - 8, 26, 34, 6); ctx.fill();
      barrel(ctx, c - 6, c + 14, 34, 6.5);
      barrel(ctx, c + 6, c + 14, 34, 6.5);
      break;
    case "plasma-lance":
      hub(32);
      ctx.fillStyle = "#22262d";
      rr(ctx, c - 7, c - 26, 14, 62, 6); ctx.fill();
      ctx.strokeStyle = "rgba(103,232,249,0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(c, c - 20); ctx.lineTo(c, c + 44); ctx.stroke();
      ctx.fillStyle = "#39404a";
      rr(ctx, c - 24, c - 18, 9, 30, 4); ctx.fill();
      rr(ctx, c + 15, c - 18, 9, 30, 4); ctx.fill();
      break;
    case "supply-turret": {
      ctx.fillStyle = "#3a3f47";
      rr(ctx, c - 36, c - 32, 72, 64, 8); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.lineWidth = 2; ctx.stroke();
      // Crates, a drum, and the little crane that feeds the line.
      ctx.fillStyle = "#6d5a35"; rr(ctx, c - 30, c - 26, 24, 20, 3); ctx.fill();
      ctx.fillStyle = "#7d683f"; rr(ctx, c - 28, c - 2, 20, 18, 3); ctx.fill();
      ctx.fillStyle = "#4c5866";
      ctx.beginPath(); ctx.arc(c + 20, c + 14, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#22262d"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(c + 26, c - 28); ctx.lineTo(c + 4, c + 8); ctx.stroke();
      ctx.fillStyle = "#d9a441";
      ctx.beginPath(); ctx.arc(c + 2, c + 10, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "longeye-post": {
      // The mast reads from orbit by its shadow: a long thin blade
      // thrown north-east of the dish.
      ctx.fillStyle = "rgba(0,0,0,0.30)";
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(-0.7);
      ctx.fillRect(-2.5, -86, 5, 84);
      ctx.restore();
      hub(30);
      ctx.strokeStyle = "rgba(190,200,214,0.5)";
      ctx.lineWidth = 2;
      for (const r of [12, 20, 27]) {
        ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#aeb8c4";
      ctx.beginPath(); ctx.arc(c, c, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "thunder-turret":
      hub(38, "#6e6250", "#38312a");
      for (const [r, tone] of [[30, "#8a6b35"], [21.5, "#a5813f"], [13, "#c39a4a"]] as const) {
        ctx.strokeStyle = tone;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#1d2026";
      ctx.beginPath(); ctx.arc(c, c, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f5c66b";
      ctx.beginPath(); ctx.arc(c, c, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case "emp-turret": {
      const g = ctx.createRadialGradient(c - 10, c - 12, 4, c, c, 36);
      g.addColorStop(0, "#9fb4c8");
      g.addColorStop(0.55, "#5b7186");
      g.addColorStop(1, "#33424f");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c, c, 35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(125,211,252,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c, c, 35, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#223140";
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        ctx.beginPath(); ctx.arc(c + Math.cos(a) * 27, c + Math.sin(a) * 27, 5, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "flak-turret":
      hub(33);
      for (const dx of [-11, 11]) for (const dy of [-4, 10]) barrel(ctx, c + dx, c + dy, 26, 5, "#23262c");
      ctx.fillStyle = "#39404a";
      rr(ctx, c - 20, c - 26, 40, 8, 3); ctx.fill();
      break;
    case "aegis-interceptor":
      ctx.fillStyle = "#46505c";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = c + Math.cos(a) * 40;
        const y = c + Math.sin(a) * 40;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(103,232,249,0.65)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = c + Math.cos(a) * 27;
        const y = c + Math.sin(a) * 27;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
      hub(11, "#8fa8bd", "#42566a");
      break;
    case "beam-turret": {
      // Coils + a glowing lens (the kind's drawn face, top-down):
      // copper rings in a row feeding the bright lens at the south.
      hub(36, "#5b6470", "#33383f");
      for (const dy of [-22, -8, 6]) {
        ctx.strokeStyle = "#b0723f";
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(c, c + dy, 17, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(125,211,252,0.55)";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(c, c + dy, 21, 0, Math.PI * 2); ctx.stroke();
      }
      const lens = ctx.createRadialGradient(c, c + 24, 1, c, c + 24, 11);
      lens.addColorStop(0, "#f2fdff");
      lens.addColorStop(0.5, "#7dd3fc");
      lens.addColorStop(1, "rgba(56,150,220,0.15)");
      ctx.fillStyle = lens;
      ctx.beginPath(); ctx.arc(c, c + 24, 11, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
  turretSpriteCache.set(key, canvas);
  return canvas;
}

/** TURRET DEATH (Nov 3 2026): a wrecked turret's wide-view face —
 *  the kind's own ruin cutout once it lands; until then the intact
 *  sprite under a scorch wash, so a dead gun never reads alive. */
export function turretWreckSprite(kind: TurretKind): HTMLCanvasElement {
  const key = `w|${kind}`;
  const hit = turretSpriteCache.get(key);
  if (hit) return hit;
  const { size } = TURRET_SPRITE;
  const [canvas, ctx] = makeCanvas(size, size);
  const art = turretWreckImage(kind);
  if (art && art.naturalWidth > 0) {
    const s = Math.min(size / art.naturalWidth, size / art.naturalHeight);
    const w = art.naturalWidth * s;
    const h = art.naturalHeight * s;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 5;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(art, (size - w) / 2, (size - h) / 2, w, h);
    ctx.restore();
  } else {
    ctx.drawImage(turretSprite(kind), 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(12,10,8,0.52)";
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }
  turretSpriteCache.set(key, canvas);
  return canvas;
}

/** The rising frame of a turret still on the crane: base ring,
 *  struts, and the ghost of the machine it will become. The view
 *  reveals the finished sprite upward through it as work lands. */
export function turretFrameSprite(kind: TurretKind): HTMLCanvasElement {
  const key = `f|${kind}`;
  const hit = turretSpriteCache.get(key);
  if (hit) return hit;
  const { size, c } = TURRET_SPRITE;
  const [canvas, ctx] = makeCanvas(size, size);
  void kind;
  ctx.strokeStyle = "rgba(203,213,225,0.6)";
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 5]);
  ctx.beginPath(); ctx.arc(c, c, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(c, c, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30);
    ctx.lineTo(c + Math.cos(a) * 56, c + Math.sin(a) * 56);
    ctx.stroke();
  }
  // Corner posts stand taller than the work — the frame reads first.
  ctx.fillStyle = "rgba(226,232,240,0.75)";
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ctx.fillRect(c + Math.cos(a) * 52 - 2.5, c + Math.sin(a) * 52 - 2.5, 5, 5);
  }
  turretSpriteCache.set(key, canvas);
  return canvas;
}

// ----- columns, smoke, cloud -------------------------------------------
const miscCache = new Map<string, HTMLCanvasElement>();

/** A marching column's lead carrier, nose along +x (the view rotates
 *  it onto the road). The holder's colour rides as a painted stripe —
 *  a body on the ground, never a bare dot. */
export function convoySprite(color: string): HTMLCanvasElement {
  const key = `convoy|${color}`;
  const hit = miscCache.get(key);
  if (hit) return hit;
  const [canvas, ctx] = makeCanvas(168, 116);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetX = 5;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  rr(ctx, 26, 26, 116, 62, 15);
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(26, 26, 26, 88);
  g.addColorStop(0, "#78808c");
  g.addColorStop(0.5, "#4c525c");
  g.addColorStop(1, "#33373f");
  ctx.fillStyle = g;
  rr(ctx, 26, 26, 116, 62, 15);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose wedge + headlights.
  ctx.fillStyle = "#3d424b";
  ctx.beginPath();
  ctx.moveTo(142, 38); ctx.lineTo(156, 57); ctx.lineTo(142, 76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath(); ctx.arc(150, 46, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(150, 68, 3, 0, Math.PI * 2); ctx.fill();
  // Holder stripe along both flanks.
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(38, 28.5, 84, 5);
  ctx.fillRect(38, 80.5, 84, 5);
  ctx.globalAlpha = 1;
  // Turret dome + stub gun.
  ctx.fillStyle = "#2c3037";
  ctx.beginPath(); ctx.arc(88, 57, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#191c21";
  ctx.fillRect(100, 54, 22, 6);
  // Tread shadows fore and aft.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  rr(ctx, 32, 22, 30, 7, 3); ctx.fill();
  rr(ctx, 106, 22, 30, 7, 3); ctx.fill();
  rr(ctx, 32, 85, 30, 7, 3); ctx.fill();
  rr(ctx, 106, 85, 30, 7, 3); ctx.fill();
  miscCache.set(key, canvas);
  return canvas;
}

/** One trailing element of a column — a smaller hull in the dust of
 *  the one ahead. */
export function convoySpeckSprite(): HTMLCanvasElement {
  const key = "speck";
  const hit = miscCache.get(key);
  if (hit) return hit;
  const [canvas, ctx] = makeCanvas(84, 56);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  rr(ctx, 10, 10, 64, 36, 10);
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(10, 10, 10, 46);
  g.addColorStop(0, "#5f666f");
  g.addColorStop(1, "#31353d");
  ctx.fillStyle = g;
  rr(ctx, 10, 10, 64, 36, 10);
  ctx.fill();
  ctx.fillStyle = "#23262c";
  ctx.beginPath(); ctx.arc(44, 28, 9, 0, Math.PI * 2); ctx.fill();
  miscCache.set(key, canvas);
  return canvas;
}

/** A soft irregular puff — smoke when grey, dust when tan. */
export function puffSprite(tone: "smoke" | "dust"): HTMLCanvasElement {
  const key = `puff|${tone}`;
  const hit = miscCache.get(key);
  if (hit) return hit;
  const [canvas, ctx] = makeCanvas(160, 160);
  const rand = satRand(tone === "smoke" ? 4242 : 777);
  for (let i = 0; i < 8; i++) {
    const x = 80 + (rand() - 0.5) * 56;
    const y = 80 + (rand() - 0.5) * 56;
    const r = 22 + rand() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const toneCss = tone === "smoke" ? "196,200,208" : "186,164,124";
    g.addColorStop(0, `rgba(${toneCss},0.16)`);
    g.addColorStop(1, `rgba(${toneCss},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  miscCache.set(key, canvas);
  return canvas;
}

/** Cloud shadow — one huge soft dark, drawn over the terrain so the
 *  light itself moves across the war. */
export function cloudSprite(): HTMLCanvasElement {
  const key = "cloud";
  const hit = miscCache.get(key);
  if (hit) return hit;
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, "rgba(6,6,14,0.62)");
  g.addColorStop(0.6, "rgba(6,6,14,0.30)");
  g.addColorStop(1, "rgba(6,6,14,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  miscCache.set(key, canvas);
  return canvas;
}
