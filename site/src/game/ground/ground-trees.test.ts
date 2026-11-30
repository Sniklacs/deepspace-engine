// GROUND TREES — pins for the dressing's two halves (ground fix
// wave item 11): the bakes (charred, ember-veined, mineral — never
// green, never a flat shape) and the placements (deterministic,
// clear of every structure, door, spawn sightline and worn path,
// sparse), plus the sway curve's smoothness (the Animation Law:
// eased or still — a bounded derivative, never a step).
import { describe, expect, test } from "bun:test";
import {
  TREE_SPRITE_ASPECT,
  TREE_SPRITE_H,
  TREE_SPRITE_W,
  bakeTreeSprite,
  bakeTreeSprites,
} from "./ground-art";
import {
  TREE_COUNT_MAX,
  TREE_COUNT_MIN,
  TREE_DOOR_CLEAR_M,
  TREE_EDGE_INSET_M,
  TREE_HEIGHT_M,
  TREE_MIN_SEPARATION_M,
  TREE_SPAWN_CLEAR_M,
  TREE_SPAWN_CORRIDOR_HALF_W_M,
  TREE_SPAWN_CORRIDOR_LEN_M,
  TREE_SWAY_PERIOD_S,
  isTreeSpotClear,
  placeTrees,
  swayOffset,
  treeMarginForBox,
} from "./ground-trees";
import { FIELD_D, FIELD_W, buildGroundScene } from "./ground-model";
import type { Beachhead } from "../war/beachheads";

const bh = { id: "tree-test", bunkers: [] } as unknown as Beachhead;
const scene = buildGroundScene(bh, "viewer-trees");
const trees = placeTrees(scene);

describe("ashen tree bakes — painted, in this world's palette", () => {
  const sprites = bakeTreeSprites();

  test("bakes every variant at the sprite size, deterministically", () => {
    for (const v of ["spine", "canopy", "snag"] as const) {
      expect(sprites[v].w).toBe(TREE_SPRITE_W);
      expect(sprites[v].h).toBe(TREE_SPRITE_H);
      expect(sprites[v].data.length).toBe(TREE_SPRITE_W * TREE_SPRITE_H * 4);
      const again = bakeTreeSprite(v);
      let diff = 0;
      for (let i = 0; i < sprites[v].data.length; i += 97) diff += Math.abs(sprites[v].data[i] - again.data[i]);
      expect(diff).toBe(0);
    }
  });

  test("the three variants are distinct silhouettes", () => {
    const names = ["spine", "canopy", "snag"] as const;
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        let diff = 0;
        const a = sprites[names[i]].data;
        const b = sprites[names[j]].data;
        for (let k = 0; k < a.length; k += 4) diff += Math.abs(a[k + 3] - b[k + 3]);
        expect(diff / (TREE_SPRITE_W * TREE_SPRITE_H)).toBeGreaterThan(6);
      }
    }
  });

  test("a real silhouette: transparent sky, a rooted base, sparse body", () => {
    for (const v of ["spine", "canopy", "snag"] as const) {
      const s = sprites[v];
      expect(s.data[3]).toBe(0); // top-left corner is sky
      let opaque = 0;
      let base = 0;
      for (let y = 0; y < s.h; y++) {
        for (let x = 0; x < s.w; x++) {
          if (s.data[(y * s.w + x) * 4 + 3] > 200) {
            opaque++;
            if (y >= s.h - 6) base++;
          }
        }
      }
      const frac = opaque / (s.w * s.h);
      expect(frac > 0.04 && frac < 0.45).toBe(true); // a tree, not a billboard slab
      expect(base).toBeGreaterThan(24); // the bole stands on the ground row
    }
  });

  test("NO green-earth foliage anywhere in any variant", () => {
    for (const v of ["spine", "canopy", "snag"] as const) {
      const s = sprites[v];
      let green = 0;
      for (let i = 0; i < s.data.length; i += 4) {
        if (s.data[i + 3] > 200 && s.data[i + 1] > s.data[i] + 12 && s.data[i + 1] > s.data[i + 2] + 12) green++;
      }
      expect(green).toBe(0);
    }
  });

  test("ember veins burn in the bark of every variant", () => {
    for (const v of ["spine", "canopy", "snag"] as const) {
      const s = sprites[v];
      let ember = 0;
      for (let i = 0; i < s.data.length; i += 4) {
        if (s.data[i + 3] > 200 && s.data[i] > 180 && s.data[i + 1] > 60 && s.data[i + 1] < 175 && s.data[i + 2] < 120) ember++;
      }
      expect(ember).toBeGreaterThan(40);
    }
  });

  test("the canopy is mineral (pale plates); the snag carries none", () => {
    const pale = (s: { data: Uint8ClampedArray }) => {
      let n = 0;
      for (let i = 0; i < s.data.length; i += 4) {
        if (s.data[i + 3] > 200 && s.data[i] > 108 && s.data[i + 1] > 100 && !(s.data[i] > 180 && s.data[i + 1] < 175)) n++;
      }
      return n;
    };
    expect(pale(sprites.canopy)).toBeGreaterThan(400);
    expect(pale(sprites.snag)).toBeLessThan(pale(sprites.canopy) / 4);
    // The snag's crown is broken air: nothing stands in its top rows.
    let top = 0;
    for (let y = 0; y < 36; y++) {
      for (let x = 0; x < sprites.snag.w; x++) {
        if (sprites.snag.data[(y * sprites.snag.w + x) * 4 + 3] > 200) top++;
      }
    }
    expect(top).toBe(0);
  });
});

describe("tree placements — deterministic, clear, sparse", () => {
  test("same scene → same trees, twice over", () => {
    const again = placeTrees(buildGroundScene(bh, "viewer-trees"));
    expect(JSON.stringify(again)).toBe(JSON.stringify(trees));
    expect(JSON.stringify(placeTrees(scene))).toBe(JSON.stringify(trees));
  });

  test("a different beachhead grows different trees", () => {
    const other = { id: "tree-test-other", bunkers: [] } as unknown as Beachhead;
    const theirs = placeTrees(buildGroundScene(other, "viewer-trees"));
    expect(JSON.stringify(theirs)).not.toBe(JSON.stringify(trees));
  });

  test("count stays inside the band", () => {
    expect(trees.length >= TREE_COUNT_MIN).toBe(true);
    expect(trees.length <= TREE_COUNT_MAX).toBe(true);
  });

  test("no tree inside any scene box footprint + its margin", () => {
    for (const t of trees) {
      for (const b of scene.boxes) {
        const m = treeMarginForBox(b);
        const inside = Math.abs(t.x - b.cx) < b.hw + m && Math.abs(t.z - b.cz) < b.hd + m;
        expect(inside).toBe(false);
      }
    }
  });

  test("the door apron, the spawn, and the spawn sightline stay clear", () => {
    for (const t of trees) {
      expect(Math.hypot(t.x - scene.door.x, t.z - scene.door.z) >= TREE_DOOR_CLEAR_M).toBe(true);
      expect(Math.hypot(t.x - scene.spawn.x, t.z - scene.spawn.z) >= TREE_SPAWN_CLEAR_M).toBe(true);
      const inCorridor =
        Math.abs(t.x - scene.spawn.x) < TREE_SPAWN_CORRIDOR_HALF_W_M &&
        t.z < scene.spawn.z &&
        t.z > scene.spawn.z - TREE_SPAWN_CORRIDOR_LEN_M;
      expect(inCorridor).toBe(false);
      // …and the placer's own law agrees on every placed tree.
      expect(isTreeSpotClear(scene, t.x, t.z)).toBe(true);
    }
  });

  test("no tree on a bunker's door apron or its worn shore path", () => {
    for (const t of trees) {
      for (const b of scene.boxes) {
        if (b.kind !== "bunker") continue;
        const doorZ = b.cz - b.hd;
        expect(Math.hypot(t.x - b.cx, t.z - doorZ) >= 7).toBe(true);
        const onPath = Math.abs(t.x - b.cx) < 4 && t.z < doorZ;
        expect(onPath).toBe(false);
      }
    }
  });

  test("lone survivors: pairwise separation and field bounds", () => {
    for (let i = 0; i < trees.length; i++) {
      expect(Math.abs(trees[i].x) <= FIELD_W / 2 - TREE_EDGE_INSET_M).toBe(true);
      expect(Math.abs(trees[i].z) <= FIELD_D / 2 - TREE_EDGE_INSET_M).toBe(true);
      for (let j = i + 1; j < trees.length; j++) {
        expect(Math.hypot(trees[i].x - trees[j].x, trees[i].z - trees[j].z) >= TREE_MIN_SEPARATION_M - 1e-9).toBe(true);
      }
    }
  });

  test("placement shape: variant heights, sprite width, sway ranges", () => {
    for (const t of trees) {
      const nominal = TREE_HEIGHT_M[t.variant];
      expect(t.heightM >= nominal * 0.78 - 1e-9).toBe(true);
      expect(t.heightM <= nominal * 1.26 + 1e-9).toBe(true);
      expect(Math.abs(t.widthM - t.heightM * TREE_SPRITE_ASPECT)).toBeLessThan(1e-9);
      expect(t.swayPhase >= 0 && t.swayPhase < Math.PI * 2).toBe(true);
      expect(t.swayAmpM >= 0.05 && t.swayAmpM <= 0.14).toBe(true);
      expect(t.scale).toBeCloseTo(t.heightM / nominal, 9);
    }
  });
});

describe("sway — eased, bounded, periodic (the Animation Law)", () => {
  test("never exceeds its amplitude and repeats every period", () => {
    for (const phase of [0, 1.3, 4.2]) {
      for (let t = 0; t < 40; t += 0.37) {
        expect(Math.abs(swayOffset(phase, t, 0.12)) <= 0.12 + 1e-9).toBe(true);
        expect(Math.abs(swayOffset(phase, t) - swayOffset(phase, t + TREE_SWAY_PERIOD_S))).toBeLessThan(1e-9);
      }
    }
  });

  test("smooth: the finite-difference derivative stays bounded (no steps)", () => {
    const dt = 0.01;
    let worst = 0;
    for (let t = 0; t < 60; t += dt) {
      const d = Math.abs(swayOffset(0.7, t + dt, 1) - swayOffset(0.7, t, 1)) / dt;
      if (d > worst) worst = d;
    }
    // The shaped sine's true bound is (2π/period)·(0.9 + 2·0.1) ≈ 0.99 /s.
    expect(worst).toBeLessThan(1.15);
    expect(worst).toBeGreaterThan(0.5); // it actually moves
  });

  test("zero-mean over a full period: the tree leans neither way", () => {
    let sum = 0;
    const n = 700;
    for (let i = 0; i < n; i++) sum += swayOffset(2.1, (i / n) * TREE_SWAY_PERIOD_S, 1);
    expect(Math.abs(sum / n)).toBeLessThan(0.02);
  });
});
