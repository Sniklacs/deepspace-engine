// turret-skins.test.ts — the standing-turret geometry pins: a ground
// turret's sprite feet rest on its mount and its crown reaches the
// scene box's own height (the height the game collides and targets),
// the mount tapers like a planted base and stays inside the box's
// footprint, the build clip is an honest 0..1 fraction, and every
// kind the ground can emplace resolves an approved sprite.
import { describe, expect, test } from "bun:test";
import { TEX_TURRET_BY_KIND } from "./ground-model";
import {
  TURRET_PEDESTAL_BASE_HALF_M,
  TURRET_PEDESTAL_H,
  TURRET_PEDESTAL_TOP_HALF_M,
  turretBuildClip,
  turretFigureSpec,
} from "./turret-skins";
import { turretSpriteUrl } from "../turret-art";

describe("turretFigureSpec — the machine stands at the box's own scale", () => {
  test("a standard 2.0 m emplacement: feet on the mount, crown at the crown", () => {
    const s = turretFigureSpec({ height: 2.0 });
    expect(s.baseH).toBe(TURRET_PEDESTAL_H);
    expect(s.topH).toBe(2.0);
    expect(s.spriteH).toBe(2.0 - TURRET_PEDESTAL_H);
  });

  test("a short box never lets the mount swallow the machine", () => {
    const s = turretFigureSpec({ height: 0.5 });
    expect(s.baseH).toBe(0.25);
    expect(s.spriteH).toBe(0.25);
    expect(s.topH).toBe(0.5);
  });
});

describe("the mount — a planted base, inside the footprint", () => {
  test("wider at the ground than at its lip", () => {
    expect(TURRET_PEDESTAL_BASE_HALF_M > TURRET_PEDESTAL_TOP_HALF_M).toBe(true);
  });

  test("both half-widths stay inside the turret box's 0.85 m half-width", () => {
    expect(TURRET_PEDESTAL_BASE_HALF_M < 0.85).toBe(true);
    expect(TURRET_PEDESTAL_TOP_HALF_M < 0.85).toBe(true);
  });

  test("the mount is low against the 2.0 m machine it carries", () => {
    expect(TURRET_PEDESTAL_H < 0.5).toBe(true);
  });
});

describe("turretBuildClip — an honest growth fraction", () => {
  test("an unflagged box stands finished", () => {
    expect(turretBuildClip({})).toBe(1);
  });

  test("progress passes through, clamped to 0..1", () => {
    expect(turretBuildClip({ buildProgress: 0 })).toBe(0);
    expect(turretBuildClip({ buildProgress: 0.5 })).toBe(0.5);
    expect(turretBuildClip({ buildProgress: 1 })).toBe(1);
    expect(turretBuildClip({ buildProgress: 1.4 })).toBe(1);
    expect(turretBuildClip({ buildProgress: -0.2 })).toBe(0);
  });
});

describe("every emplaceable kind carries its approved sprite", () => {
  test("each wall-slot kind resolves a turret sprite path", () => {
    for (const kind of Object.keys(TEX_TURRET_BY_KIND)) {
      const url = turretSpriteUrl(kind);
      expect(typeof url).toBe("string");
      expect(url.startsWith("/art/turrets/sprites/")).toBe(true);
    }
  });
});
