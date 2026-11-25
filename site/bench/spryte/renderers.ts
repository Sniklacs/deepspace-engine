// renderers.ts — the two rasterizers over field.ts's ONE shared draw list.
// (A) "current": Canvas 2D calls as BattleScene makes them — per-frame
//     radial gradient for warden domes, ellipse strokes for rings, rects
//     for bars, drawImage per sprite.
// (B) "spryte": spryte WebGL2 — batched sprites; the dome fill is ONE
//     cached radial-gradient sprite (the sane port; the parity diff
//     shows it and the report states it raw), shadow/scorch/glow are
//     cached sprites, rings are ellipse polylines (spryte's ring() is
//     circular only), the dome outline uses ring() (it IS a circle).

import { VIEW_W, VIEW_H, type FrameList, type ImageStore } from "./field";
// @ts-ignore — vendored ESM dist, no bundled types wiring in the bench
import { createRenderer, polyline, ring } from "./vendor/spryte-dist/index.js";

export interface BenchRenderer {
  name: string;
  backend: string;
  canvas: HTMLCanvasElement;
  draw(frame: FrameList): void;
}

// --- cached sprite art (shared sources, drawn by both renderers) ----------

function makeCanvas(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  paint(cv.getContext("2d")!);
  return cv;
}

/** Soft black ellipse for ground shadows (128×64). */
export const shadowSprite = () => makeCanvas(128, 64, (c) => {
  c.fillStyle = "#000";
  c.beginPath(); c.ellipse(64, 32, 62, 30, 0, 0, Math.PI * 2); c.fill();
});

/** Warden dome fill: BattleScene's exact radial stops, baked once. */
export const domeSprite = () => makeCanvas(256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 128 * 0.55, 128, 128, 128);
  g.addColorStop(0, "rgba(125,211,252,0)");
  g.addColorStop(0.82, "rgba(125,211,252,0.12)");
  g.addColorStop(1, "rgba(147,197,253,0.55)");
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
});

/** Additive glow puff for shells / flashes / blooms. */
export const glowSprite = () => makeCanvas(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,240,200,1)");
  g.addColorStop(0.35, "rgba(255,180,80,0.55)");
  g.addColorStop(1, "rgba(255,140,40,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});

/** Scorch decal: dark radial blob. */
export const scorchSprite = () => makeCanvas(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.7, "rgba(0,0,0,0.38)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});

export interface CachedArt { shadow: HTMLCanvasElement; dome: HTMLCanvasElement; glow: HTMLCanvasElement; scorch: HTMLCanvasElement }
export function makeCachedArt(): CachedArt {
  return { shadow: shadowSprite(), dome: domeSprite(), glow: glowSprite(), scorch: scorchSprite() };
}

const ellipsePts = (sx: number, sy: number, rx: number, ry: number, segs = 28): number[] => {
  const pts: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(sx + Math.cos(a) * rx, sy + Math.sin(a) * ry);
  }
  return pts;
};

// ---------------------------------------------------------------------------
// (A) Canvas 2D — BattleScene's own calls
// ---------------------------------------------------------------------------

export function makeCanvasRenderer(canvas: HTMLCanvasElement, bg: HTMLCanvasElement, store: ImageStore, art: CachedArt): BenchRenderer {
  const c = canvas.getContext("2d")!;
  return {
    name: "current",
    backend: "canvas2d",
    canvas,
    draw(frame: FrameList): void {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.drawImage(bg, 0, 0);
      for (const sc of frame.scorches) {
        c.save();
        c.globalAlpha = 0.8;
        c.drawImage(art.scorch, sc.sx - sc.rx, sc.sy - sc.ry, sc.rx * 2, sc.ry * 2);
        c.restore();
      }
      for (const e of frame.entities) {
        if (e.shadow) {
          c.save();
          c.fillStyle = "rgba(0,0,0,0.4)";
          c.beginPath(); c.ellipse(e.shadow.sx, e.shadow.sy, e.shadow.rx, e.shadow.ry, 0, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        if (e.sprite) {
          const img = store.img(e.sprite.key);
          if (img) {
            c.save();
            c.globalAlpha = e.sprite.alpha;
            if (e.sprite.flip) {
              c.translate(e.sprite.sx, 0);
              c.scale(-1, 1);
              c.drawImage(img, -e.sprite.w / 2, e.sprite.topY, e.sprite.w, e.sprite.h);
            } else {
              c.drawImage(img, e.sprite.sx - e.sprite.w / 2, e.sprite.topY, e.sprite.w, e.sprite.h);
            }
            c.restore();
          }
        } else if (e.glyph) {
          c.save();
          c.globalAlpha = 0.95;
          c.fillStyle = e.glyph.color;
          c.beginPath(); c.arc(e.glyph.sx, e.glyph.sy, e.glyph.r, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        if (e.dome) {
          const d = e.dome;
          c.save();
          c.globalAlpha = d.fillAlpha;
          const sg = c.createRadialGradient(d.cx, d.cy, d.r * 0.55, d.cx, d.cy, d.r);
          sg.addColorStop(0, "rgba(125,211,252,0)");
          sg.addColorStop(0.82, "rgba(125,211,252,0.12)");
          sg.addColorStop(1, "rgba(147,197,253,0.55)");
          c.fillStyle = sg;
          c.beginPath(); c.arc(d.cx, d.cy, d.r, 0, Math.PI * 2); c.fill();
          c.globalAlpha = d.strokeAlpha;
          c.strokeStyle = "#7dd3fc";
          c.lineWidth = 1.6;
          c.beginPath(); c.arc(d.cx, d.cy, d.r, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
        if (e.ring) {
          c.save();
          c.globalAlpha = e.ring.alpha;
          c.strokeStyle = e.ring.color;
          c.lineWidth = e.ring.width;
          if (e.ring.dashed) c.setLineDash([4, 4]);
          c.beginPath(); c.ellipse(e.ring.sx, e.ring.sy, e.ring.rx, e.ring.ry, 0, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
        for (const b of e.bars) {
          c.fillStyle = "rgba(0,0,0,0.6)";
          c.fillRect(b.x, b.y, b.w, 3);
          c.fillStyle = b.color;
          c.fillRect(b.x, b.y, b.w * b.frac, 3);
        }
      }
      // FX — additive, as the scene draws them
      c.save();
      c.globalCompositeOperation = "lighter";
      for (const tr of frame.tracers) {
        if (tr.kind === "slug") {
          c.save();
          c.strokeStyle = tr.color;
          c.globalAlpha = tr.alpha;
          c.lineWidth = Math.max(1, 1.5 * 1.4 * tr.lwF);
          c.lineCap = "round";
          c.beginPath(); c.moveTo(tr.x1, tr.y1); c.lineTo(tr.x2, tr.y2); c.stroke();
          c.restore();
        } else {
          for (const [wd, al, col] of [[3.4, 0.25, tr.color], [1.8, 0.75, tr.color], [0.8, 0.95, "#ffffff"]] as const) {
            c.save();
            c.strokeStyle = col;
            c.globalAlpha = tr.alpha * al;
            c.lineWidth = Math.max(0.6, 1.5 * wd * 0.5 * tr.lwF);
            c.beginPath(); c.moveTo(tr.x1, tr.y1); c.lineTo(tr.x2, tr.y2); c.stroke();
            c.restore();
          }
        }
      }
      for (const sh of frame.shells) {
        c.save();
        c.globalAlpha = sh.alpha;
        c.drawImage(art.glow, sh.sx - sh.r * 3, sh.sy - sh.r * 3, sh.r * 6, sh.r * 6);
        c.globalAlpha = 1;
        c.fillStyle = "#fff3d6";
        c.beginPath(); c.arc(sh.sx, sh.sy, sh.r, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      for (const fl of frame.flashes) {
        c.save();
        c.globalAlpha = fl.alpha;
        c.drawImage(art.glow, fl.sx - fl.r, fl.sy - fl.r, fl.r * 2, fl.r * 2);
        c.restore();
      }
      for (const bl of frame.blooms) {
        c.save();
        c.globalAlpha = bl.alpha;
        c.drawImage(art.glow, bl.sx - bl.r, bl.sy - bl.r, bl.r * 2, bl.r * 2);
        c.restore();
      }
      c.restore();
    },
  };
}

// ---------------------------------------------------------------------------
// (B) spryte WebGL2 — the same list, batched
// ---------------------------------------------------------------------------

export async function makeSpryteRenderer(canvas: HTMLCanvasElement, bg: HTMLCanvasElement, store: ImageStore, art: CachedArt): Promise<BenchRenderer> {
  const draw = createRenderer(canvas, { smooth: true });
  draw.resize(VIEW_W, VIEW_H);
  await draw.ready;
  const backend = draw.kind as string;
  return {
    name: "spryte",
    backend,
    canvas,
    draw(frame: FrameList): void {
      draw.begin(null, VIEW_W, VIEW_H, 1);
      draw.alpha = 1;
      draw.sprite(bg, 0, 0, { origin: [0, 0] });
      for (const sc of frame.scorches) {
        draw.sprite(art.scorch, sc.sx, sc.sy, {
          origin: [0.5, 0.5], scaleX: (sc.rx * 2) / 128, scaleY: (sc.ry * 2) / 128, alpha: 0.8,
        });
      }
      for (const e of frame.entities) {
        if (e.shadow) {
          draw.sprite(art.shadow, e.shadow.sx, e.shadow.sy, {
            origin: [0.5, 0.5], scaleX: (e.shadow.rx * 2) / 128, scaleY: (e.shadow.ry * 2) / 64, alpha: 0.4,
          });
        }
        if (e.sprite) {
          const img = store.img(e.sprite.key);
          if (img) {
            draw.sprite(img, e.sprite.sx, e.sprite.topY, {
              origin: [0.5, 0],
              scaleX: e.sprite.w / img.naturalWidth,
              scaleY: e.sprite.h / img.naturalHeight,
              flipX: e.sprite.flip,
              alpha: e.sprite.alpha,
            });
          }
        } else if (e.glyph) {
          draw.alpha = 0.95;
          draw.circle(e.glyph.sx, e.glyph.sy, e.glyph.r, e.glyph.color);
          draw.alpha = 1;
        }
        if (e.dome) {
          const d = e.dome;
          draw.sprite(art.dome, d.cx, d.cy, {
            origin: [0.5, 0.5], scaleX: (d.r * 2) / 256, scaleY: (d.r * 2) / 256, alpha: d.fillAlpha,
          });
          draw.alpha = d.strokeAlpha;
          ring(draw, d.cx, d.cy, d.r, 1.6, "#7dd3fc");
          draw.alpha = 1;
        }
        if (e.ring) {
          draw.alpha = e.ring.alpha;
          if (e.ring.dashed) {
            // dashed ring = 4 arc polylines with gaps (spryte has no dash)
            const segs = 28;
            for (let arc = 0; arc < 4; arc++) {
              const pts: number[] = [];
              for (let i = 0; i <= segs / 4; i++) {
                const a = ((arc * (segs / 4 + 2) + i) / segs) * Math.PI * 2;
                pts.push(e.ring.sx + Math.cos(a) * e.ring.rx, e.ring.sy + Math.sin(a) * e.ring.ry);
              }
              polyline(draw, pts, e.ring.width, e.ring.color, false);
            }
          } else {
            polyline(draw, ellipsePts(e.ring.sx, e.ring.sy, e.ring.rx, e.ring.ry), e.ring.width, e.ring.color, true);
          }
          draw.alpha = 1;
        }
        for (const b of e.bars) {
          draw.rect(b.x, b.y, b.w, 3, "rgba(0,0,0,0.6)");
          draw.rect(b.x, b.y, b.w * b.frac, 3, b.color);
        }
      }
      draw.blend("add");
      for (const tr of frame.tracers) {
        if (tr.kind === "slug") {
          draw.alpha = tr.alpha;
          draw.line(tr.x1, tr.y1, tr.x2, tr.y2, Math.max(1, 1.5 * 1.4 * tr.lwF), tr.color);
        } else {
          for (const [wd, al, col] of [[3.4, 0.25, tr.color], [1.8, 0.75, tr.color], [0.8, 0.95, "#ffffff"]] as const) {
            draw.alpha = tr.alpha * al;
            draw.line(tr.x1, tr.y1, tr.x2, tr.y2, Math.max(0.6, 1.5 * wd * 0.5 * tr.lwF), col);
          }
        }
      }
      draw.alpha = 1;
      for (const sh of frame.shells) {
        draw.sprite(art.glow, sh.sx, sh.sy, { origin: [0.5, 0.5], scaleX: (sh.r * 6) / 128, scaleY: (sh.r * 6) / 128, alpha: sh.alpha });
        draw.circle(sh.sx, sh.sy, sh.r, "#fff3d6");
      }
      for (const fl of frame.flashes) {
        draw.sprite(art.glow, fl.sx, fl.sy, { origin: [0.5, 0.5], scaleX: (fl.r * 2) / 128, scaleY: (fl.r * 2) / 128, alpha: fl.alpha });
      }
      for (const bl of frame.blooms) {
        draw.sprite(art.glow, bl.sx, bl.sy, { origin: [0.5, 0.5], scaleX: (bl.r * 2) / 128, scaleY: (bl.r * 2) / 128, alpha: bl.alpha });
      }
      draw.blend("normal");
      draw.end();
    },
  };
}
