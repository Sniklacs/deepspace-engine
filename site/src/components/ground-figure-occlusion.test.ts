// ground-figure-occlusion.test.ts — THE WHOLE-FIGURE RULE (owner grade,
// 2026-11-02, TEST 4bbbcdf): troops on the beachhead ground view were
// "glitching in and out" — bodies rendered as disjoint dark shards with
// transparent gaps. Root cause (height-blind figure occlusion): the
// raycast depth buffer holds only the nearest box's 2D FOOTPRINT
// distance per column, and drawFigure dropped a figure's ENTIRE
// vertical stripe whenever that footprint was nearer — even when the
// box was a low crate whose drawn span covers only the figure's
// ankles. A troop standing past a crate, a turret pedestal or a
// bunker's edge lost full-height bands, and the bands flickered as he
// shifted. The wall pass knows each column's drawn span
// (wallTop/wallBot); the figure pass must occlude ONLY inside it.
//
// These pins follow the exit-law.test.ts precedent (source pins with
// .includes() + toBe; bun:test's Matchers here has no toContain).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(HERE, "GroundView.tsx"), "utf-8");
const has = (needle: string) => src.includes(needle);

describe("ground figure occlusion — the wall pass records its drawn span", () => {
  test("span arrays are declared beside the depth buffer", () => {
    expect(has("let wallSpanTop = new Float32Array(0);")).toBe(true);
    expect(has("let wallSpanBot = new Float32Array(0);")).toBe(true);
  });

  test("span arrays are allocated with depth on every buffer resize", () => {
    expect(has("wallSpanTop = new Float32Array(w);")).toBe(true);
    expect(has("wallSpanBot = new Float32Array(w);")).toBe(true);
  });

  test("the wall pass writes the span for every column", () => {
    expect(has("wallSpanTop[c] = wallTop;")).toBe(true);
    expect(has("wallSpanBot[c] = wallBot;")).toBe(true);
  });
});

describe("ground figure occlusion — figures hide only inside the span", () => {
  test("drawFigure never drops a whole stripe on the footprint test", () => {
    expect(has("if (depth[col] <= base.dp + 0.05) continue;")).toBe(false);
  });

  test("the hero never drops a whole stripe on the footprint test", () => {
    expect(has("if (depth[col] <= depthPerp + 0.05) continue;")).toBe(false);
  });

  test("drawFigure draws the segments outside the nearer box's span", () => {
    expect(has("const wTop = wallSpanTop[col];")).toBe(true);
    expect(has("const wBot = wallSpanBot[col];")).toBe(true);
    expect(has("drawStripeSeg(sx, srcX, srcW, top.y, Math.min(visBotY, wTop));")).toBe(true);
    expect(has("drawStripeSeg(sx, srcX, srcW, Math.max(top.y, wBot), visBotY);")).toBe(true);
  });

  test("the hero draws the segments outside the nearer box's span", () => {
    expect(has("drawHeroSeg(sx, srcX, srcW, topY, Math.min(figBot, wTop));")).toBe(true);
    expect(has("drawHeroSeg(sx, srcX, srcW, Math.max(topY, wBot), figBot);")).toBe(true);
  });
});
