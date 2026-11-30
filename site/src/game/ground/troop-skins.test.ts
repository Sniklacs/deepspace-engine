import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TROOP_TYPES } from "../war/troops";
import {
  pickTroopAnimClip,
  TROOP_ANIM_ART,
  TROOP_ANIM_CLIPS,
  TROOP_ANIM_RUN_MIN_MPS,
  TROOP_ANIM_WALK_MIN_MPS,
  TROOP_BODY_ART,
  troopAnimFrameAt,
  troopAnimFrameRect,
  troopAnimSheetDef,
  troopBodyArtSrc,
} from "./troop-skins";

describe("troop body skin registry", () => {
  test("every shipped race carries EVERY troop kind — no kind left in the procedural figure", () => {
    for (const race of Object.keys(TROOP_BODY_ART)) {
      for (const kind of TROOP_TYPES) {
        expect(troopBodyArtSrc(race, kind, "back")).not.toBeNull();
        expect(troopBodyArtSrc(race, kind, "front")).not.toBeNull();
      }
    }
  });
  test("every registered kind carries BOTH views — a skin is front and back (owner law)", () => {
    for (const kinds of Object.values(TROOP_BODY_ART)) {
      for (const art of Object.values(kinds)) {
        if (!art) continue;
        expect(typeof art.back).toBe("string");
        expect(art.back.length).toBeGreaterThan(0);
        expect(typeof art.front).toBe("string");
        expect((art.front ?? "").length).toBeGreaterThan(0);
        expect(art.front).not.toBe(art.back);
      }
    }
  });
  test("every registered path lives in the troop body-art home and the file exists", () => {
    for (const [race, kinds] of Object.entries(TROOP_BODY_ART)) {
      for (const [kind, art] of Object.entries(kinds)) {
        if (!art) continue;
        for (const src of [art.back, art.front]) {
          if (src === undefined) continue;
          expect(src).toBe(`/art/troops/bodies/${race}/${kind}-${src === art.back ? "back" : "front"}.webp`);
          // Anchor to THIS file, never the process cwd — other suites
          // chdir, and a cwd-relative path made this test fail only in
          // full-suite runs (field-logged 2026-11-01).
          expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
        }
      }
    }
  });
  test("the back is the default facing — the view the ground has always worn", () => {
    expect(troopBodyArtSrc("draconians", "bulwark")).toBe("/art/troops/bodies/draconians/bulwark-back.webp");
    expect(troopBodyArtSrc("draconians", "bulwark", "front")).toBe("/art/troops/bodies/draconians/bulwark-front.webp");
  });
  test("races without shipped art resolve null — the procedural figure stands, never a wrong race", () => {
    expect(troopBodyArtSrc("watchers", "bulwark")).toBeNull();
    expect(troopBodyArtSrc("grays", "reaver", "front")).toBeNull();
    expect(troopBodyArtSrc("no-such-race", "bulwark")).toBeNull();
  });
  test("missing race or kind resolves null", () => {
    expect(troopBodyArtSrc(null, "bulwark")).toBeNull();
    expect(troopBodyArtSrc(undefined, "bulwark")).toBeNull();
    expect(troopBodyArtSrc("draconians", null)).toBeNull();
    expect(troopBodyArtSrc("draconians", "")).toBeNull();
    expect(troopBodyArtSrc("", "")).toBeNull();
  });
});

describe("troop animated sheet registry", () => {
  test("every shipped race carries EVERY kind × facing × clip — no troop left standing still", () => {
    for (const [race, kinds] of Object.entries(TROOP_ANIM_ART)) {
      for (const kind of TROOP_TYPES) {
        for (const facing of ["front", "back"] as const) {
          for (const clip of TROOP_ANIM_CLIPS) {
            const def = troopAnimSheetDef(race, kind, facing, clip);
            expect(def).not.toBeNull();
            expect(def!.frames).toBeGreaterThan(0);
            expect(def!.fps).toBeGreaterThan(0);
            expect(def!.cols * def!.rows).toBeGreaterThanOrEqual(def!.frames);
          }
        }
      }
    }
  });
  test("every registered sheet lives in the anim home, follows the name law, and the file exists", () => {
    for (const [race, kinds] of Object.entries(TROOP_ANIM_ART)) {
      for (const [kind, facings] of Object.entries(kinds)) {
        if (!facings) continue;
        for (const [facing, clips] of Object.entries(facings)) {
          for (const [clip, def] of Object.entries(clips)) {
            if (!def) continue;
            expect(def.src).toBe(`/art/troops/anim/${race}/${kind}-${clip}-${facing}.webp`);
            expect(
              existsSync(fileURLToPath(new URL(`../../../public${def.src}`, import.meta.url))),
            ).toBe(true);
          }
        }
      }
    }
  });
  test("unshipped races and missing inputs resolve null — the still seam stands", () => {
    expect(troopAnimSheetDef("draconians", "warden", "front", "idle")).toBeNull();
    expect(troopAnimSheetDef("watchers", "warden", "front", "idle")).toBeNull();
    expect(troopAnimSheetDef("no-such-race", "warden", "front", "idle")).toBeNull();
    expect(troopAnimSheetDef(null, "warden", "front", "idle")).toBeNull();
    expect(troopAnimSheetDef("grays", null, "front", "idle")).toBeNull();
    expect(troopAnimSheetDef("grays", "", "front", "idle")).toBeNull();
  });
});

describe("pickTroopAnimClip — the state → clip law", () => {
  test("firing beats everything — a man shooting mid-run wears his attack", () => {
    expect(pickTroopAnimClip({ firing: true, speedMps: 3.2 })).toBe("attack");
    expect(pickTroopAnimClip({ firing: true, speedMps: 1.0 })).toBe("attack");
    expect(pickTroopAnimClip({ firing: true, speedMps: 0 })).toBe("attack");
  });
  test("past the run threshold he runs; at it he runs; under it he walks", () => {
    expect(pickTroopAnimClip({ firing: false, speedMps: 3.2 })).toBe("run");
    expect(pickTroopAnimClip({ firing: false, speedMps: TROOP_ANIM_RUN_MIN_MPS })).toBe("run");
    expect(pickTroopAnimClip({ firing: false, speedMps: TROOP_ANIM_RUN_MIN_MPS - 0.01 })).toBe("walk");
  });
  test("moving at all he walks; at or under the walk floor he idles", () => {
    expect(pickTroopAnimClip({ firing: false, speedMps: 1.0 })).toBe("walk");
    expect(pickTroopAnimClip({ firing: false, speedMps: TROOP_ANIM_WALK_MIN_MPS + 0.01 })).toBe("walk");
    expect(pickTroopAnimClip({ firing: false, speedMps: TROOP_ANIM_WALK_MIN_MPS })).toBe("idle");
    expect(pickTroopAnimClip({ firing: false, speedMps: 0 })).toBe("idle");
  });
});

describe("troopAnimFrameAt — the sheet clock", () => {
  const def = { frames: 10, fps: 10 };
  test("looping clips wrap at the sheet's own fps", () => {
    expect(troopAnimFrameAt(def, 0, true)).toBe(0);
    expect(troopAnimFrameAt(def, 950, true)).toBe(9);
    expect(troopAnimFrameAt(def, 1000, true)).toBe(0);
    expect(troopAnimFrameAt(def, 2150, true)).toBe(1);
  });
  test("one-shot clips play through and hold the last frame", () => {
    expect(troopAnimFrameAt(def, 0, false)).toBe(0);
    expect(troopAnimFrameAt(def, 950, false)).toBe(9);
    expect(troopAnimFrameAt(def, 60_000, false)).toBe(9);
  });
  test("a negative elapsed reads frame 0, never a crash", () => {
    expect(troopAnimFrameAt(def, -500, true)).toBe(0);
    expect(troopAnimFrameAt(def, -500, false)).toBe(0);
  });
});

describe("troopAnimFrameRect — one frame out of the grid", () => {
  const def = { src: "", frames: 17, cols: 8, rows: 3, fps: 10, frameW: 288, frameH: 432 };
  test("frames address the grid row-major", () => {
    expect(troopAnimFrameRect(def, 0)).toEqual({ x: 0, y: 0, w: 288, h: 432 });
    expect(troopAnimFrameRect(def, 7)).toEqual({ x: 7 * 288, y: 0, w: 288, h: 432 });
    expect(troopAnimFrameRect(def, 8)).toEqual({ x: 0, y: 432, w: 288, h: 432 });
    expect(troopAnimFrameRect(def, 16)).toEqual({ x: 0, y: 2 * 432, w: 288, h: 432 });
  });
  test("out-of-range frames clamp into the sheet", () => {
    expect(troopAnimFrameRect(def, 99)).toEqual({ x: 0, y: 2 * 432, w: 288, h: 432 });
    expect(troopAnimFrameRect(def, -3)).toEqual({ x: 0, y: 0, w: 288, h: 432 });
  });
});
