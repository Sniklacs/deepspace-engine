// ============================================================================
// EXTRACTOR ART — the machine's cutouts on the ground (Site Build
// Phase 2; design: files/extractor-design-2026-11-06 — hero plate
// heart-approved by Hans Nov 6 2026).
//
// THE FEATHERED-PLATE ERA (retired Nov 9 2026, repaint wave 4): the
// design plates were full COMPOSITIONS (machine + painted sky +
// painted ground), not chroma-keyed cutouts like the buggy plates —
// two keying passes against them failed (the painterly background
// floods or starves at every threshold), so the billboard carried the
// machine's plate region with its edges DISSOLVED in a stepped alpha
// feather. The repaint retired the compromise the way this module
// always said it would: the machine was repainted on a solid chroma
// field and keyed (green-dominance alpha + spill suppression + a rim
// despill), and the three state sources are now TRUE-ALPHA cutouts —
// idle/starved stills (1920x1080, machine bottom-anchored) and the
// working sheet (same 6x5 / 480x270 tile contract; the drill bit
// strokes out of its housing across the 30 frames, the motion rebuilt
// from the one keyed master). The skins below therefore draw the
// source whole: no crop, no feather — the machine stands on the real
// ground with its own feet and a contact shadow, like every other
// figure on the ground seam.
//
// STATES (the design's three, plus seized reading as starved-dark):
// working = the spritesheet's 30-frame loop (3.0 s, 10 fps), idle /
// starved = their stills (starved is the same cutout graded cold and
// dark — dead cells, dead embers). All skins are built once, cached,
// at one shared aspect so the silhouette never changes size when the
// state flips.
// ============================================================================

import type { ExtractorStatus } from "../site-extractors";

export interface ExtractorSkin {
  canvas: HTMLCanvasElement;
  aspect: number;
}

/** The one silhouette: every state source is composed at the same
 *  machine scale and padded to this shared aspect, so the machine
 *  never changes size when the state flips. */
const SKIN_ASPECT = 1.9;
/** Draw height on the ground (meters). The keyed machine is composed
 *  a touch wider than the spec's 6 m footprint (legs spread, hopper
 *  and cell bank outboard) — the draw height keeps its stance honest. */
export const EXTRACTOR_DRAW_HEIGHT_M = 5.6;

const SHEET_COLS = 6;
const SHEET_ROWS = 5;
export const EXTRACTOR_FRAME_COUNT = SHEET_COLS * SHEET_ROWS;
export const EXTRACTOR_FRAME_MS = 100; // 10 fps, 3.0 s loop (the spec)

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Build one skin canvas from a source rect: the keyed cutout drawn
 *  whole (its own alpha is the silhouette), centered horizontally and
 *  anchored to the BOTTOM of the shared-aspect canvas — the machine's
 *  feet stand on the canvas floor in every state, so state flips
 *  never move the stance. No crop, no feather: the plate era is over. */
function keyedSkin(img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number): ExtractorSkin {
  const outW = Math.max(sw, Math.round(sh * SKIN_ASPECT));
  const outH = Math.round(outW / SKIN_ASPECT);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { canvas, aspect: SKIN_ASPECT };
  const dx = Math.round((outW - sw) / 2);
  const dy = outH - sh;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh);
  return { canvas, aspect: SKIN_ASPECT };
}

const stillCache = new Map<string, Promise<ExtractorSkin | null>>();
const frameCache: Array<Promise<ExtractorSkin | null> | undefined> = [];

function stillSkin(status: "idle" | "starved"): Promise<ExtractorSkin | null> {
  let p = stillCache.get(status);
  if (!p) {
    p = loadImage(`/art/machines/extractor-${status}.webp`).then((img) =>
      img ? keyedSkin(img, 0, 0, img.naturalWidth, img.naturalHeight) : null,
    );
    stillCache.set(status, p);
  }
  return p;
}

function frameSkin(frame: number): Promise<ExtractorSkin | null> {
  let p = frameCache[frame];
  if (!p) {
    p = loadImage("/art/machines/extractor-sheet.webp").then((img) => {
      if (!img) return null;
      const tw = img.naturalWidth / SHEET_COLS;
      const th = img.naturalHeight / SHEET_ROWS;
      const col = frame % SHEET_COLS;
      const row = Math.floor(frame / SHEET_COLS);
      return keyedSkin(img, col * tw, row * th, tw, th);
    });
    frameCache[frame] = p;
  }
  return p;
}

/** The skin for a machine's state at a moment: working animates
 *  through the sheet; seized reads as the starved plate (dark caps,
 *  cold machine — the spec's stopped read); idle is its own still. */
export function extractorSkinFor(status: ExtractorStatus, nowMs: number): Promise<ExtractorSkin | null> {
  if (status === "working") {
    const frame = Math.floor(nowMs / EXTRACTOR_FRAME_MS) % EXTRACTOR_FRAME_COUNT;
    return frameSkin(frame);
  }
  if (status === "idle") return stillSkin("idle");
  return stillSkin("starved");
}
