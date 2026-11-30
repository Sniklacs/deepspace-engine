// GROUND ART — pins for the look's math (the pixels themselves are
// judged by eye in flow-check shots; these tests pin the properties
// the eye can't: lattice determinism, blend continuity, dressing
// determinism and bounds).
import { describe, expect, test } from "bun:test";
import {
  SKY_H,
  SKY_W,
  bakeDetailTile,
  bakeSkyBand,
  buildDressingGrid,
  fbmTile,
  latticeHash,
  materialWeights,
  sampleDressing,
} from "./ground-art";
import { buildGroundScene } from "./ground-model";
import type { Beachhead } from "../war/beachheads";

describe("lattice noise", () => {
  test("deterministic and bounded", () => {
    for (const [x, y, s] of [[0, 0, 1], [17, -4, 101], [-230, 91, 7]] as const) {
      const v = latticeHash(x, y, s);
      expect(v).toBe(latticeHash(x, y, s));
      expect(v >= 0 && v < 1).toBe(true);
    }
  });
  test("fbmTile wraps at its period (tileable)", () => {
    const a = fbmTile(1.25, 3.5, 8, 101);
    const b = fbmTile(1.25 + 8, 3.5, 8, 101);
    const c = fbmTile(1.25, 3.5 + 16, 8, 101);
    expect(Math.abs(a - b) < 1e-9).toBe(true);
    expect(Math.abs(a - c) < 1e-9).toBe(true);
  });
});

describe("the painted sky band", () => {
  const sky = bakeSkyBand();
  const px = (x: number, y: number) => {
    const i = (y * sky.w + x) * 4;
    return [sky.data[i], sky.data[i + 1], sky.data[i + 2]] as const;
  };
  test("bakes deterministically at the band size", () => {
    expect(sky.w).toBe(SKY_W);
    expect(sky.h).toBe(SKY_H);
    const again = bakeSkyBand();
    expect(again.data[12345]).toBe(sky.data[12345]);
    expect(again.data[again.data.length - 1]).toBe(sky.data[sky.data.length - 1]);
  });
  test("the horizon burns warmer and brighter than the zenith", () => {
    const zen = px(Math.floor(SKY_W / 2), 2);
    const hor = px(Math.floor(SKY_W / 2), SKY_H - 2);
    expect(hor[0] > zen[0] + 60).toBe(true); // red climbs hard to the horizon
    expect(hor[0] > hor[2]).toBe(true); // ember register: red over blue, never Earth blue
    expect(zen[0] < 90).toBe(true); // zenith stays near-black ash
  });
  test("not a flat gradient: cloud decks give it variance at one elevation", () => {
    const y = Math.floor(SKY_H * 0.55);
    let mn = 255;
    let mx = 0;
    for (let x = 0; x < SKY_W; x += 7) {
      const v = px(x, y)[0];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    expect(mx - mn > 18).toBe(true);
  });
  test("the wrap seam is continuous (azimuth is a cylinder)", () => {
    for (const y of [10, 60, 120, SKY_H - 3]) {
      const a = px(0, y);
      const b = px(SKY_W - 1, y);
      expect(Math.abs(a[0] - b[0]) < 26).toBe(true);
      expect(Math.abs(a[1] - b[1]) < 26).toBe(true);
    }
  });
  test("the shore glow sector is the warmest water in the sky", () => {
    const y = SKY_H - 4;
    const glowR = px(Math.floor(SKY_W / 2), y)[0]; // azimuth π = u 0.5
    const awayR = px(Math.floor(SKY_W * 0.02), y)[0];
    expect(glowR > awayR + 25).toBe(true);
  });
});

describe("material blend field", () => {
  test("weights are a partition of 1 everywhere sampled", () => {
    for (let x = -240; x <= 240; x += 23) {
      for (let z = -140; z <= 140; z += 19) {
        const w = materialWeights(x, z);
        expect(Math.abs(w.ash + w.basalt + w.scorch - 1) < 1e-6).toBe(true);
        expect(w.ash >= 0 && w.basalt >= 0 && w.scorch >= 0).toBe(true);
      }
    }
  });
  test("continuous: a 25cm step never jumps the blend", () => {
    let worst = 0;
    for (let x = -200; x < 200; x += 7) {
      const a = materialWeights(x, 33);
      const b = materialWeights(x + 0.25, 33);
      worst = Math.max(worst, Math.abs(a.basalt - b.basalt), Math.abs(a.scorch - b.scorch));
    }
    expect(worst < 0.05).toBe(true);
  });
  test("all three materials actually occur on the field", () => {
    let sawBasalt = false;
    let sawScorch = false;
    for (let x = -250; x <= 250; x += 5) {
      for (let z = -150; z <= 150; z += 5) {
        const w = materialWeights(x, z);
        if (w.basalt > 0.5) sawBasalt = true;
        if (w.scorch > 0.5) sawScorch = true;
      }
    }
    expect(sawBasalt).toBe(true);
    expect(sawScorch).toBe(true);
  });
});

describe("dressing grid", () => {
  const bh = { id: "dress-test", bunkers: [] } as unknown as Beachhead;
  test("deterministic per scene and bounded 0..1", () => {
    const scene = buildGroundScene(bh, "viewer-1");
    const g1 = buildDressingGrid(520, 320, scene.boxes);
    const g2 = buildDressingGrid(520, 320, scene.boxes);
    expect(g1.scorch.length).toBe(g2.scorch.length);
    let same = true;
    let max = 0;
    for (let i = 0; i < g1.scorch.length; i++) {
      if (g1.scorch[i] !== g2.scorch[i] || g1.path[i] !== g2.path[i]) same = false;
      max = Math.max(max, g1.scorch[i], g1.path[i], g1.debris[i]);
    }
    expect(same).toBe(true);
    expect(max <= 1).toBe(true);
  });
  test("the door path exists: worn ground in front of a bunker door", () => {
    const scene = buildGroundScene(bh, "viewer-1");
    const g = buildDressingGrid(520, 320, scene.boxes);
    const b = scene.boxes.find((x) => x.kind === "bunker")!;
    const inFront = sampleDressing(g, 520, 320, b.cx, b.cz - b.hd - 6);
    const farAway = sampleDressing(g, 520, 320, -250, 150);
    expect(inFront.path > 0.3).toBe(true);
    expect(farAway.path).toBe(0);
  });
});

// ---- the art pass: materials, floor map, machinery, effects ---------------

import {
  bakeAshTile,
  bakeBasaltTile,
  bakeBoltSprite,
  bakeConstructionTexture,
  bakeDoorTexture,
  bakeFlashSprite,
  bakeFloorMap,
  bakeGroundTextures,
  bakePlatingTexture,
  bakePuffSprite,
  bakeScorchDecal,
  bakeScorchTile,
  bakeSparkSprite,
  bakeTurretTexture,
  easeInOut,
  easeOutCubic,
  floorWeightsAt,
  texturizeFigure,
} from "./ground-art";
import { FIELD_D, FIELD_W, TEX } from "./ground-model";

function meanRGB(t: { data: Uint8ClampedArray }): [number, number, number] {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < t.data.length; i += 4) {
    r += t.data[i];
    g += t.data[i + 1];
    b += t.data[i + 2];
    n++;
  }
  return [r / n, g / n, b / n];
}
function meanAbsDiff(a: { data: Uint8ClampedArray }, b: { data: Uint8ClampedArray }): number {
  const n = Math.min(a.data.length, b.data.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.abs(a.data[i] - b.data[i]);
  return s / n;
}

describe("material tiles — painted, tileable, distinct", () => {
  const ash = bakeAshTile();
  const basalt = bakeBasaltTile();
  const scorch = bakeScorchTile();

  test("bakes deterministically", () => {
    expect(meanAbsDiff(bakeAshTile(), ash)).toBe(0);
    expect(meanAbsDiff(bakeScorchTile(), scorch)).toBe(0);
  });

  test("the three materials are visibly different grounds", () => {
    expect(meanAbsDiff(ash, basalt)).toBeGreaterThan(6);
    expect(meanAbsDiff(ash, scorch)).toBeGreaterThan(10);
    expect(meanAbsDiff(basalt, scorch)).toBeGreaterThan(8);
    // scorch is the dark one; ash the pale one
    expect(meanRGB(scorch)[0]).toBeLessThan(meanRGB(ash)[0] - 20);
  });

  test("no material is a flat fill (variance is the paint)", () => {
    for (const t of [ash, basalt, scorch]) {
      let mn = 255, mx = 0;
      for (let i = 0; i < t.data.length; i += 4) {
        mn = Math.min(mn, t.data[i]);
        mx = Math.max(mx, t.data[i]);
      }
      expect(mx - mn).toBeGreaterThan(50);
    }
  });

  test("tiles wrap: the seam column pair reads like interior neighbors", () => {
    for (const t of [ash, basalt, scorch]) {
      const s = t.size;
      let seam = 0, inner = 0, n = 0;
      for (let y = 0; y < s; y += 7) {
        seam += Math.abs(t.data[(y * s) * 4] - t.data[(y * s + s - 1) * 4]);
        inner += Math.abs(t.data[(y * s + 40) * 4] - t.data[(y * s + 41) * 4]);
        n++;
      }
      expect(seam / n).toBeLessThan(inner / n + 26);
    }
  });

  test("scorch carries live ember veins (alpha mask, hot color, a minority)", () => {
    let embers = 0, hot = 0, total = 0;
    for (let i = 0; i < scorch.data.length; i += 4) {
      total++;
      if (scorch.data[i + 3] === 255) {
        embers++;
        if (scorch.data[i] > 130 && scorch.data[i + 1] > 40) hot++;
      }
    }
    expect(embers).toBeGreaterThan(40);
    expect(embers / total).toBeLessThan(0.3);
    expect(hot / Math.max(1, embers)).toBeGreaterThan(0.7);
  });
});

describe("the near-field detail tile", () => {
  const detail = bakeDetailTile();
  test("bakes deterministically and stays neutral on average (a multiplier, not a tint)", () => {
    expect(meanAbsDiff(bakeDetailTile(), detail)).toBe(0);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < detail.data.length; i += 4) {
      sum += detail.data[i] / 255;
      n++;
    }
    const mean = sum / n;
    expect(mean > 0.40 && mean < 0.58).toBe(true);
    // grey field: channels ride together
    expect(detail.data[101] - detail.data[100]).toBe(0);
    expect(detail.data[102] - detail.data[100]).toBe(0);
  });
  test("carries real grain (variance is the point) but never swings wild", () => {
    let mn = 255;
    let mx = 0;
    for (let i = 0; i < detail.data.length; i += 4) {
      mn = Math.min(mn, detail.data[i]);
      mx = Math.max(mx, detail.data[i]);
    }
    expect(mx - mn > 45).toBe(true);
    expect(mn >= 40).toBe(true); // clamp floor: detail can darken ×~0.35 at most after the loop's gain
    expect(mx <= 225).toBe(true);
  });
  test("tiles wrap like the materials", () => {
    const s = detail.size;
    let seam = 0;
    let inner = 0;
    let n = 0;
    for (let y = 0; y < s; y += 7) {
      seam += Math.abs(detail.data[(y * s) * 4] - detail.data[(y * s + s - 1) * 4]);
      inner += Math.abs(detail.data[(y * s + 40) * 4] - detail.data[(y * s + 41) * 4]);
      n++;
    }
    expect(seam / n < inner / n + 26).toBe(true);
  });
});

describe("the floor map — blend field + dressing, baked per scene", () => {
  const bh = { id: "art-test", bunkers: [] } as unknown as Beachhead;
  const scene = buildGroundScene(bh, "viewer-art");
  const map = bakeFloorMap(FIELD_W, FIELD_D, scene.boxes);
  const b0 = scene.boxes.find((x) => x.kind === "bunker")!;
  const doorZ = b0.cz - b0.hd; // the door lives on the shore face

  test("bakes deterministically at one texel per meter", () => {
    const again = bakeFloorMap(FIELD_W, FIELD_D, scene.boxes);
    expect(meanAbsDiff(map, again)).toBe(0);
    expect(map.w).toBe(FIELD_W);
    expect(map.h).toBe(FIELD_D);
  });

  test("weights partition (ash is the remainder)", () => {
    for (const [x, z] of [[0, 0], [40, -60], [-120, 30], [180, 100], [-30, -80]] as const) {
      const w = floorWeightsAt(map, FIELD_W, FIELD_D, x, z);
      expect(Math.abs(w.basalt + w.scorch + w.ash - 1)).toBeLessThan(0.04);
      expect(w.basalt >= 0).toBe(true);
      expect(w.scorch >= 0).toBe(true);
    }
  });

  test("the worn path stands at the door and nowhere in the waste", () => {
    const atDoor = floorWeightsAt(map, FIELD_W, FIELD_D, b0.cx, doorZ - 6);
    const waste = floorWeightsAt(map, FIELD_W, FIELD_D, -190, -110);
    expect(atDoor.path).toBeGreaterThan(0.25);
    expect(waste.path).toBeLessThan(0.05);
  });

  test("fight scorch from the dressing reaches the map at the shore face", () => {
    const region = (cx: number, cz: number) => {
      let m = 0;
      for (let x = cx - 6; x <= cx + 6; x += 2) {
        for (let z = cz - 4; z <= cz + 4; z += 2) {
          const w = floorWeightsAt(map, FIELD_W, FIELD_D, x, z);
          m = Math.max(m, w.scorch + w.debris);
        }
      }
      return m;
    };
    expect(region(b0.cx, doorZ - 5)).toBeGreaterThan(region(-190, -110) + 0.1);
  });
});

describe("machinery textures — plating, doors, per-kind turrets", () => {
  const all = bakeGroundTextures();

  test("bakes the full TEX set in order", () => {
    expect(all.length).toBe(20);
    expect(all[TEX.bunkerMine].size).toBe(128);
    expect(all[TEX.construction].size).toBe(96);
    // The command center's own pair closes the set (the Ground Door wave).
    expect(all[TEX.command].size).toBe(128);
    expect(all[TEX.commandDoor].size).toBe(128);
  });

  test("every turret kind is its own machine (pairwise distinct)", () => {
    const kinds = ["chaingun", "plasma-lance", "thunder-turret", "emp-turret", "flak-turret", "aegis-interceptor", "longeye-post", "supply-turret"];
    const bakes = kinds.map((k) => bakeTurretTexture(k));
    for (let i = 0; i < bakes.length; i++) {
      for (let j = i + 1; j < bakes.length; j++) {
        expect(meanAbsDiff(bakes[i], bakes[j])).toBeGreaterThan(2.5);
      }
    }
  });

  test("signatures are present: plasma glows cyan, aegis carries emerald, flak has dark bores", () => {
    const plasma = bakeTurretTexture("plasma-lance");
    let cyan = 0;
    for (let i = 0; i < plasma.data.length; i += 4) {
      if (plasma.data[i + 2] > 180 && plasma.data[i] > 120) cyan++;
    }
    expect(cyan).toBeGreaterThan(60);
    const aegis = bakeTurretTexture("aegis-interceptor");
    let emerald = 0;
    for (let i = 0; i < aegis.data.length; i += 4) {
      if (aegis.data[i + 1] > 150 && aegis.data[i] < 110) emerald++;
    }
    expect(emerald).toBeGreaterThan(40);
    const flak = bakeTurretTexture("flak-turret");
    let bores = 0;
    for (let i = 0; i < flak.data.length; i += 4) {
      if (flak.data[i] < 26 && flak.data[i + 1] < 26 && flak.data[i + 2] < 30) bores++;
    }
    expect(bores).toBeGreaterThan(120);
  });

  test("the door is LIT and distinct from its own plating", () => {
    const door = bakeDoorTexture("mine");
    const plate = bakePlatingTexture("mine");
    expect(meanAbsDiff(door, plate)).toBeGreaterThan(4);
    // the lintel: near-white pixels in the door's top band
    let lit = 0;
    for (let y = 8; y < 16; y++) {
      for (let x = 0; x < 128; x++) {
        const i = (y * 128 + x) * 4;
        if (door.data[i] > 225 && door.data[i + 1] > 225) lit++;
      }
    }
    expect(lit).toBeGreaterThan(40);
    // light under the seal: the bottom rows carry the holder's green
    let leak = 0;
    for (let x = 30; x < 98; x++) {
      const i = (125 * 128 + x) * 4;
      if (door.data[i + 1] > door.data[i] + 30) leak++;
    }
    expect(leak).toBeGreaterThan(30);
  });

  test("construction reads as scaffold: safety-yellow frame present", () => {
    const c = bakeConstructionTexture();
    let yellow = 0;
    for (let i = 0; i < c.data.length; i += 4) {
      if (c.data[i] > 120 && c.data[i + 1] > 95 && c.data[i + 2] < 105) yellow++;
    }
    expect(yellow).toBeGreaterThan(200);
  });
});

describe("effect sprites — bodies, not lines", () => {
  test("the bolt has a hot core and a transparent fringe", () => {
    const bolt = bakeBoltSprite();
    const mid = (12 * bolt.w + 120) * 4;
    const corner = 0;
    expect(bolt.data[mid + 3]).toBeGreaterThan(200);
    expect(bolt.data[mid]).toBeGreaterThan(230);
    expect(bolt.data[corner + 3]).toBeLessThan(30);
    // the head (+x) burns hotter than the tail
    const head = (12 * bolt.w + 150) * 4;
    const tail = (12 * bolt.w + 8) * 4;
    expect(bolt.data[head] >= bolt.data[tail]).toBe(true);
  });

  test("flash and spark peak bright at the center and die at the rim", () => {
    for (const spr of [bakeFlashSprite(), bakeSparkSprite()]) {
      const c = ((spr.h / 2) * spr.w + spr.w / 2) * 4;
      expect(spr.data[c + 3]).toBeGreaterThan(200);
      expect(spr.data[c]).toBeGreaterThan(220);
      expect(spr.data[3]).toBeLessThan(30);
    }
  });

  test("puffs are textured weather: ragged alpha, empty corners", () => {
    for (const kind of ["dust", "smoke"] as const) {
      const puff = bakePuffSprite(kind);
      let max = 0, sum = 0;
      for (let i = 3; i < puff.data.length; i += 4) {
        max = Math.max(max, puff.data[i]);
        sum += puff.data[i];
      }
      expect(max).toBeGreaterThan(110);
      expect(sum / (puff.w * puff.h)).toBeGreaterThan(18); // real body
      expect(puff.data[3]).toBe(0); // corner empty
    }
    // smoke is darker than dust (mean over covered texels)
    const coveredMean = (t: { data: Uint8ClampedArray }) => {
      let s = 0, n = 0;
      for (let i = 0; i < t.data.length; i += 4) {
        if (t.data[i + 3] > 100) { s += t.data[i]; n++; }
      }
      return s / Math.max(1, n);
    };
    expect(coveredMean(bakePuffSprite("smoke"))).toBeLessThan(coveredMean(bakePuffSprite("dust")) - 40);
  });

  test("the scorch decal leaves lit ember flecks in a dark blot", () => {
    const d = bakeScorchDecal();
    let flecks = 0, dark = 0;
    for (let i = 0; i < d.data.length; i += 4) {
      if (d.data[i] > 180 && d.data[i + 1] > 80 && d.data[i + 3] > 100) flecks++;
      if (d.data[i] < 30 && d.data[i + 3] > 120) dark++;
    }
    expect(flecks).toBeGreaterThan(20);
    expect(dark).toBeGreaterThan(600);
  });
});

describe("figure texturizer + motion curves", () => {
  test("a flat vector figure comes out grained, rim-lit, grime-footed", () => {
    const w = 32, h = 48;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 8; y < 44; y++) {
      for (let x = 10; x < 22; x++) {
        const i = (y * w + x) * 4;
        data[i] = 120;
        data[i + 1] = 110;
        data[i + 2] = 100;
        data[i + 3] = 255;
      }
    }
    texturizeFigure(data, w, h, { seed: 42, grime: 0.8 });
    const at = (x: number, y: number) => data[(y * w + x) * 4];
    const values = new Set<number>();
    for (let y = 12; y < 40; y += 3) for (let x = 12; x < 20; x += 2) values.add(at(x, y));
    expect(values.size).toBeGreaterThan(4); // grain broke the flat fill
    expect(at(16, 8)).toBeGreaterThan(at(16, 24)); // sky rim brighter than the core
    expect(at(16, 43)).toBeLessThan(at(16, 24)); // grime + contact at the boots
  });

  test("eases pin their endpoints and never step backwards", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    let prev = 0;
    for (let t = 0; t <= 1.001; t += 0.1) {
      const v = easeOutCubic(t);
      expect(v >= prev).toBe(true);
      prev = v;
    }
  });
});
