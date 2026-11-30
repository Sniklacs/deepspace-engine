// tracking.test.ts — THE TRACKING LADDER (owner, Nov 12 2026):
// tracking follows the round. Thresher salvos seek (best), the
// Plasma Lance's fast round tracks strongly, ballistic guns
// (Thunder, Trebuchet, chaingun class) track weakest — a dodging
// target beats them most often. Pinned as unit math and as the
// ground judge's own aggregate prices (moving ÷ static, per gun —
// the prey web cancels inside each gun's own ratio).
import { describe, expect, test } from "bun:test";
import {
  trackingClassForKind,
  trackingDisplacementM,
  trackingHitFactor,
} from "./tracking";
import { createFight, turretShoot } from "../ground/ground-fight";
import type { GroundScene } from "../ground/ground-model";
import type { TurretKind } from "./beachheads";

describe("the ladder's classes", () => {
  test("kinds map to their round's class; non-guns map to none", () => {
    expect(trackingClassForKind("rocket-turret")).toBe("seeker");
    expect(trackingClassForKind("plasma-lance")).toBe("fast");
    expect(trackingClassForKind("thunder-turret")).toBe("ballistic");
    expect(trackingClassForKind("trebuchet")).toBe("ballistic");
    expect(trackingClassForKind("chaingun")).toBe("ballistic");
    expect(trackingClassForKind("flak-turret")).toBe("ballistic");
    expect(trackingClassForKind("longeye-post")).toBeNull();
    expect(trackingClassForKind("supply-turret")).toBeNull();
  });

  test("a still target is never taxed: factor 1, displacement 0, every class", () => {
    for (const cls of ["seeker", "fast", "ballistic"] as const) {
      expect(trackingHitFactor(cls, 300, 0)).toBe(1);
      expect(trackingDisplacementM(cls, 300, 0)).toBe(0);
      expect(trackingHitFactor(cls, 300, 0.2)).toBe(1); // posture sway is not a dodge
    }
  });

  test("displacement orders the ladder at fighting range: ballistic walks out farthest", () => {
    const dSeeker = trackingDisplacementM("seeker", 150, 3.5);
    const dFast = trackingDisplacementM("fast", 150, 3.5);
    const dBallistic = trackingDisplacementM("ballistic", 150, 3.5);
    expect(dSeeker).toBeLessThan(dFast);
    expect(dFast).toBeLessThan(dBallistic);
    expect(dBallistic).toBeGreaterThan(4); // a shell at 150 m loses the man by meters
    expect(dSeeker).toBeLessThan(0.5); // a seeking salvo barely loses him at all
  });
});

// ---- the judge's own prices ------------------------------------------------

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};

/** Average hp01 one gun takes off the same man, static vs crossing
 *  at 3.5 m/s, at 400 m — many seeded fights, the judge's own rng.
 *  The lane stands at exactly 400 m (re-pinned Nov 12 2026): the
 *  DEAD ZONE ruling put the Thunder's minimum range at 400 m, so
 *  the old 150 m lane is inside its blind ring and it lawfully
 *  never fires there — and the Chaingun's reach ENDS at 400 m, so
 *  400 is the one distance where the whole ladder lawfully stands. */
function avgDamage(kind: TurretKind, moving: boolean, trials: number): number {
  let total = 0;
  for (let i = 0; i < trials; i++) {
    const f = createFight(SCENE, "ladder-b", i);
    const m = f.members[0];
    for (const o of f.members) if (o !== m) { o.state = "dead"; o.hp01 = 0; }
    m.x = 400; m.z = 0; m.state = "hold"; m.hp01 = 1;
    m.vx = 0; m.vz = moving ? 3.5 : 0; // pure crossing — the dodge itself
    turretShoot(f, { x: 0, z: 0, kind }, m, m.x, m.z, []);
    total += 1 - m.hp01;
  }
  return total / trials;
}

describe("the ladder in the ground judge (turretShoot)", () => {
  test("the lane is honest: standing prices land at full (the control read)", () => {
    expect(avgDamage("plasma-lance", false, 4)).toBeCloseTo(0.72, 5);
    expect(avgDamage("thunder-turret", false, 4)).toBeCloseTo(1.0, 5);
    expect(avgDamage("rocket-turret", false, 4)).toBeCloseTo(0.6, 5);
  });

  test("against a crossing man the ratios order: Thresher > Plasma Lance > Thunder, and > Chaingun", () => {
    const ratio = (kind: TurretKind, trials: number) =>
      avgDamage(kind, true, trials) / avgDamage(kind, false, trials);
    const thresher = ratio("rocket-turret", 12);
    const plasma = ratio("plasma-lance", 300);
    const thunder = ratio("thunder-turret", 12);
    const chaingun = ratio("chaingun", 300);
    // The seeker keeps essentially its whole price against a mover.
    expect(thresher).toBeGreaterThan(0.95);
    // The ladder's order, as ruled.
    expect(thresher).toBeGreaterThan(plasma);
    expect(plasma).toBeGreaterThan(thunder);
    expect(plasma).toBeGreaterThan(chaingun);
    // The ballistic pair really is beaten by the dodge — neither
    // keeps three quarters of its standing price at 400 m.
    expect(thunder).toBeLessThan(0.75);
    expect(chaingun).toBeLessThan(0.75);
  });
});
