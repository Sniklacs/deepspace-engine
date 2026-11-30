// BEACHHEAD PRESENCE — TURRET RING SLOTS (owner's live grade,
// Nov 1 2026: bunker turrets "all stacking on top of each other —
// can't tell what's what when you're clicking on it"). Pins the
// spread law behind BeachheadView's painter: fixed slots whose
// centres never come closer than a sprite width plus a gap (faces
// never cover each other), hit discs that can touch but never
// overlap (a tap always lands on the gun the finger meant), and
// positions that depend only on the slot index — a gun keeps its
// spot when a neighbour is added or dismantled.
import { describe, expect, test } from "bun:test";
import { turretRingSlots } from "./beachhead-presence";

// Representative zooms (glyph size → sprite half-width tw, fortress
// pad): fit, mid, and the Band-3 tap zoom at each crowding step.
const CASES: { tw: number; padW: number; padH: number }[] = [
  { tw: 15, padW: 29.1, padH: 23.7 }, // fit zoom, fortress
  { tw: 15, padW: 20.5, padH: 16.7 }, // fit zoom, outpost
  { tw: 15, padW: 49.9, padH: 40.6 }, // mid zoom, fortress
  { tw: 30, padW: 99.8, padH: 81.1 }, // tap zoom, ≤4 guns
  { tw: 18, padW: 99.8, padH: 81.1 }, // tap zoom, 5–7 guns
  { tw: 15, padW: 99.8, padH: 81.1 }, // tap zoom, 8+ guns
];

function minPairDistance(slots: { dx: number; dy: number }[]): number {
  let min = Infinity;
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      min = Math.min(min, Math.hypot(slots[i].dx - slots[j].dx, slots[i].dy - slots[j].dy));
    }
  }
  return min;
}

describe("turret ring slots — the spread", () => {
  test("centres never closer than a sprite width plus a gap, 1–12 guns, every zoom", () => {
    for (const c of CASES) {
      for (let n = 2; n <= 12; n++) {
        const slots = turretRingSlots(n, c.tw, c.padW, c.padH);
        expect(slots.length).toBe(n);
        // need = 2tw + 4; allow 1px of ellipse-squash grace.
        expect(minPairDistance(slots) >= 2 * c.tw + 3).toBe(true);
      }
    }
  });

  test("hit discs never overlap: each radius stays within half the nearest gap", () => {
    for (const c of CASES) {
      for (let n = 2; n <= 12; n++) {
        const slots = turretRingSlots(n, c.tw, c.padW, c.padH);
        slots.forEach((s, i) => {
          let nearest = Infinity;
          slots.forEach((q, j) => {
            if (j !== i) nearest = Math.min(nearest, Math.hypot(s.dx - q.dx, s.dy - q.dy));
          });
          expect(s.hitR * 2 <= nearest).toBe(true);
          expect(s.hitR >= 10).toBe(true);
          expect(s.hitR <= c.tw + 6).toBe(true);
        });
      }
    }
  });

  test("positions are prefix-stable: adding guns never moves the ones standing", () => {
    for (const c of CASES) {
      const few = turretRingSlots(3, c.tw, c.padW, c.padH);
      const many = turretRingSlots(9, c.tw, c.padW, c.padH);
      for (let i = 0; i < 3; i++) {
        expect(many[i].dx).toBeCloseTo(few[i].dx, 9);
        expect(many[i].dy).toBeCloseTo(few[i].dy, 9);
      }
    }
  });

  test("slot 0 is bottom-centre — the first gun stands at the pad's shore arc", () => {
    const slots = turretRingSlots(4, 15, 29.1, 23.7);
    expect(Math.abs(slots[0].dx)).toBeLessThan(0.001);
    expect(slots[0].dy).toBeGreaterThan(0);
  });

  test("a lone gun still gets a full-size tappable disc", () => {
    const slots = turretRingSlots(1, 15, 29.1, 23.7);
    expect(slots.length).toBe(1);
    expect(slots[0].hitR).toBe(15 + 6);
  });
});
