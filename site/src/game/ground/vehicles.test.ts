// vehicles.test.ts — the Doom Buggy's pins. The laws under test:
// free roam past the hero's barrier (open borders, Nov 9 2026: the
// world's rim is the only edge, for wheels exactly as for boots),
// the slope law taxing the wheels exactly as it taxes boots, pack
// hauling riding the ONE pack machine (no double-spend, deploy spends
// once through deployPack), run-over splitting by the Warmonger pencil
// (damage for ordinary men, shove-without-breach for the Aegis), and
// the mounted gun burning Aegis before hull.
import { describe, expect, test } from "bun:test";
import {
  BUGGY_GUN_DMG,
  BUGGY_RADIUS_M,
  BUGGY_ROAM_MARGIN_M,
  BUGGY_TOP_SPEED_MS,
  BUGGY_TURN_BLEND_BAND_DEG,
  RUN_OVER_DMG,
  WARMONGER_SHOVE_M,
  buggyDeployCarried,
  buggyGunFire,
  buggyLoadPack,
  buggyStowPack,
  buggyViewAngle,
  buggyViewBlend,
  createBuggy,
  runOverSweep,
  stepBuggy,
  type BuggyViewBlend,
  type GroundFigure,
} from "./vehicles";
import { FIELD_D, slopeSpeedFactor, type HeightAtFn, type WorldRimBounds } from "./ground-model";
import { beachheadHills, groundHeightFn } from "./ground-height";
import { emptyTurretPackState, packCount, type TurretPackState } from "../turret-packs";
import { aegisEntryPool } from "../war/troop-xp";
import { WARMONGER_RANK } from "../war/troop-ranks";

const FLAT: HeightAtFn = () => 0;

function drive(b: ReturnType<typeof createBuggy>, seconds: number, heightAt = FLAT, bounds?: WorldRimBounds) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    stepBuggy(b, { throttle: 1, steer: 0 }, dt, [], heightAt, bounds);
  }
  return b;
}

describe("the drive", () => {
  test("it moves, and tops out at its named pace on the flat", () => {
    const b = drive(createBuggy(0, 0, 0), 6);
    expect(b.speed).toBeGreaterThan(BUGGY_TOP_SPEED_MS * 0.95);
    expect(b.z).toBeGreaterThan(50); // heading 0 = +z (forwardVec)
    expect(b.x).toBeCloseTo(0, 5);
  });

  test("free roam: it crosses the tile edge the hero's barrier guards", () => {
    const b = drive(createBuggy(0, 140, 0), 10);
    expect(b.z).toBeGreaterThan(FIELD_D / 2); // past the tile — no wall
  });

  test("the old named edge — tile + margin — is retired: she drives through it", () => {
    const b = drive(createBuggy(0, 0, 0), 60);
    expect(b.z).toBeGreaterThan(FIELD_D / 2 + BUGGY_ROAM_MARGIN_M + 100);
  });

  test("the roam's old edge WRAPS: she drives off one side and in the other (the wrap, Nov 10 2026)", () => {
    // Was: "the roam still has a named edge: the stated rim, no
    // further". The rim is dead — stated bounds are a wrap box now:
    // start 30 m shy of the north line, drive 5 s north at the
    // 80 mph base (Nov 20 2026 speed law — the drive seconds were
    // paced for the old 16 m/s base): she crosses maxZ and comes
    // in from minZ, still driving.
    const rim: WorldRimBounds = { minX: -340, maxX: 340, minZ: -240, maxZ: FIELD_D / 2 + BUGGY_ROAM_MARGIN_M };
    const b = drive(createBuggy(0, rim.maxZ - 30, 0), 5, FLAT, rim);
    expect(b.z).toBeGreaterThan(rim.minZ); // inside the same world…
    expect(b.z).toBeLessThan(rim.minZ + 200); // …standing in the far south, wrapped
    expect(b.speed).toBeGreaterThan(10); // never stopped by any wall
  });

  test("the slope law taxes the wheels: uphill is slower than the flat, by the shared factor", () => {
    // A uniform 0.2 grade along +z — the exact slopeSpeedFactor input.
    const hill = (_x: number, z: number) => z * 0.2;
    const flat = drive(createBuggy(0, -100, 0), 3);
    const climb = drive(createBuggy(0, -100, 0), 3, hill);
    expect(climb.z).toBeLessThan(flat.z);
    const ratio = (climb.z + 100) / (flat.z + 100);
    expect(ratio).toBeCloseTo(slopeSpeedFactor(0.2), 1);
  });

  test("the buggy climbs the beachhead's real hills slower than it crosses its flats", () => {
    const id = "doom-buggy-pin-beachhead";
    const heightAt = groundHeightFn(id);
    const hill = beachheadHills(id).reduce((a, c) => (c.peak > a.peak ? c : a));
    // Start west of the tallest hill, level with its center, drive +x
    // through the summit: the uphill face must tax the step hard.
    const b = createBuggy(hill.cx - hill.rx - 60, hill.cz, Math.PI / 2);
    const dt = 1 / 60;
    let prevX = b.x;
    let minStep = Infinity;
    let maxStep = 0;
    for (let t = 0; t < 20 && b.x < hill.cx + hill.rx; t += dt) {
      stepBuggy(b, { throttle: 1, steer: 0 }, dt, [], heightAt);
      const d = b.x - prevX;
      prevX = b.x;
      if (b.speed > BUGGY_TOP_SPEED_MS * 0.9 && d > 0) {
        minStep = Math.min(minStep, d);
        maxStep = Math.max(maxStep, d);
      }
    }
    expect(maxStep).toBeGreaterThan(0);
    expect(minStep).toBeLessThan(maxStep * 0.8);
  });

  test("a bunker box blocks and slides, never tunnels", () => {
    const b = createBuggy(0, 0, 0);
    const boxes = [{ id: "bk", kind: "bunker" as const, cx: 0, cz: 12, hw: 8, hd: 5, height: 4, tex: 0 }];
    const dt = 1 / 60;
    for (let t = 0; t < 4; t += dt) stepBuggy(b, { throttle: 1, steer: 0 }, dt, boxes, FLAT);
    expect(b.z).toBeLessThan(12 - 5); // never inside the box
    expect(b.speed).toBeGreaterThan(0); // it still drives (pressed to the wall)
  });
});

describe("pack hauling — the one pack machine", () => {
  function stateWith(kind: string, n: number): TurretPackState {
    const s = emptyTurretPackState();
    s.packs[kind] = n;
    return s;
  }

  test("load names the pack; the rack refuses a second; stow clears", () => {
    const s = stateWith("chaingun", 1);
    const b = createBuggy(0, 0, 0);
    expect(buggyLoadPack(b, s, "chaingun").ok).toBe(true);
    expect(b.carriedKind).toBe("chaingun");
    expect(buggyLoadPack(b, s, "chaingun").ok).toBe(false);
    expect(buggyStowPack(b).ok).toBe(true);
    expect(b.carriedKind).toBeNull();
  });

  test("load refuses a pack the inventory doesn't hold", () => {
    const b = createBuggy(0, 0, 0);
    expect(buggyLoadPack(b, emptyTurretPackState(), "chaingun").ok).toBe(false);
  });

  test("loading consumes NOTHING — the pack leaves only at deploy", () => {
    const s = stateWith("chaingun", 1);
    const b = createBuggy(3, -7, 0);
    buggyLoadPack(b, s, "chaingun");
    expect(packCount(s, "chaingun")).toBe(1);
  });

  test("deploy spends the pack once, through deployPack, at the buggy's own position", () => {
    const s = stateWith("chaingun", 1);
    const b = createBuggy(3, -7, 0);
    buggyLoadPack(b, s, "chaingun");
    const res = buggyDeployCarried(b, s, 10, { spotId: "home-plot-1" }, 1_000_000);
    expect(res.ok).toBe(true);
    expect(packCount(s, "chaingun")).toBe(0);
    expect(s.fielded.length).toBe(1);
    expect(s.fielded[0].chair).toBe("ground");
    expect(s.fielded[0].groundPos).toEqual({ x: 3, z: -7 });
    expect(b.carriedKind).toBeNull();
  });

  test("no double-spend: if another chair deploys the pack first, the buggy's deploy refuses at the gate", () => {
    const s = stateWith("chaingun", 1);
    const b = createBuggy(0, 0, 0);
    buggyLoadPack(b, s, "chaingun");
    s.packs["chaingun"] = 0; // the bench spent it while the buggy drove
    const res = buggyDeployCarried(b, s, 10, { spotId: "home-plot-1" }, 1_000_000);
    expect(res.ok).toBe(false);
    expect(s.fielded.length).toBe(0);
    expect(b.carriedKind).toBe("chaingun"); // still on the rack — the refusal is honest
  });

  test("deploy on any ground stands through the shared gate (ownership gate struck, Nov 14 2026)", () => {
    const s = stateWith("chaingun", 1);
    const b = createBuggy(0, 0, 0);
    buggyLoadPack(b, s, "chaingun");
    const res = buggyDeployCarried(b, s, 10, { spotId: "enemy-plot" }, 1_000_000);
    expect(res.ok).toBe(true);
    expect(packCount(s, "chaingun")).toBe(0);
    expect(s.fielded[0].spotId).toBe("enemy-plot");
  });
});

describe("run-over — the Warmonger pencil split", () => {
  function figure(partial: Partial<GroundFigure>): GroundFigure {
    return { id: "f1", x: 0, z: 1, hp01: 1, ...partial };
  }

  test("an ordinary figure at full pace takes the speed-scaled damage", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = BUGGY_TOP_SPEED_MS;
    const f = figure({});
    const events = runOverSweep(b, [f]);
    expect(events.length).toBe(1);
    expect(events[0].type).toBe("runover-hit");
    expect(f.hp01).toBeCloseTo(1 - RUN_OVER_DMG, 6);
  });

  test("a crawl is a nudge, not a run-over", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = 1;
    const f = figure({});
    expect(runOverSweep(b, [f]).length).toBe(0);
    expect(f.hp01).toBe(1);
  });

  test("two full-speed passes put a whole troop down", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = BUGGY_TOP_SPEED_MS;
    const f = figure({});
    runOverSweep(b, [f]);
    b.t += 2; // past the rehit window
    const events = runOverSweep(b, [f]);
    expect(events[0].type).toBe("runover-down");
    expect(f.dead).toBe(true);
  });

  test("the rehit window: one pass wounds once, not per frame", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = BUGGY_TOP_SPEED_MS;
    const f = figure({});
    runOverSweep(b, [f]);
    const hp = f.hp01;
    expect(runOverSweep(b, [f]).length).toBe(0);
    expect(f.hp01).toBe(hp);
  });

  test("A WARMONGER IS SHOVED, NEVER BREACHED: Aegis and hull untouched, displacement + stagger out", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = BUGGY_TOP_SPEED_MS;
    const pool = aegisEntryPool(WARMONGER_RANK, 1); // a Warmonger's entry pool: 2.00
    expect(pool).toBe(2);
    const f = figure({ warmonger: true, aegis01: pool });
    const events = runOverSweep(b, [f]);
    expect(events.length).toBe(1);
    const ev = events[0];
    expect(ev.type).toBe("warmonger-shove");
    if (ev.type === "warmonger-shove") {
      expect(Math.hypot(ev.dx, ev.dz)).toBeCloseTo(WARMONGER_SHOVE_M, 6);
      expect(ev.staggerS).toBeGreaterThan(0);
    }
    expect(f.hp01).toBe(1);
    expect(f.aegis01).toBe(2);
    expect(f.dead ?? false).toBe(false);
  });

  test("a figure outside the contact radius is untouched", () => {
    const b = createBuggy(0, 0, 0);
    b.speed = BUGGY_TOP_SPEED_MS;
    const f = figure({ x: BUGGY_RADIUS_M + 5, z: 0 });
    expect(runOverSweep(b, [f]).length).toBe(0);
  });
});

describe("the mounted gun", () => {
  test("an ordinary target takes the hit on the chaingun tick", () => {
    const b = createBuggy(0, 0, 0);
    const f: GroundFigure = { id: "t", x: 10, z: 0, hp01: 1 };
    const r = buggyGunFire(b, f);
    expect(r.fired).toBe(true);
    expect(f.hp01).toBeCloseTo(1 - BUGGY_GUN_DMG, 6);
    // The tick gates the next round.
    expect(buggyGunFire(b, f).fired).toBe(false);
  });

  test("against a Warmonger the burn is Aegis-first: pool spends, hull waits", () => {
    const b = createBuggy(0, 0, 0);
    const f: GroundFigure = { id: "w", x: 10, z: 0, hp01: 1, warmonger: true, aegis01: 2 };
    const r = buggyGunFire(b, f);
    expect(r.fired).toBe(true);
    expect(f.aegis01).toBeCloseTo(2 - BUGGY_GUN_DMG, 6);
    expect(f.hp01).toBe(1);
    expect(r.event?.aegisDmg).toBeCloseTo(BUGGY_GUN_DMG, 6);
    expect(r.event?.dmg).toBe(0);
  });

  test("beyond the mount's reach the gun refuses", () => {
    const b = createBuggy(0, 0, 0);
    const f: GroundFigure = { id: "t", x: 500, z: 0, hp01: 1 };
    expect(buggyGunFire(b, f).fired).toBe(false);
  });

  test("THE LADDER ON THE MOUNT (raid kit, Nov 12 2026): hitFactor prices the target's motion into the roll", () => {
    // Factor 1 (a still target): the standing price — roll 0 lands.
    const b1 = createBuggy(0, 0, 0);
    const f1: GroundFigure = { id: "t", x: 10, z: 0, hp01: 1 };
    expect(buggyGunFire(b1, f1, { roll: 0, hitFactor: 1 }).hit).toBe(true);
    // Factor 0 (a mover who beat the ballistic mount cold): the same
    // gun FIRES — the feed is spent — and misses on any real roll.
    const b2 = createBuggy(0, 0, 0);
    const f2: GroundFigure = { id: "t", x: 10, z: 0, hp01: 1 };
    const r = buggyGunFire(b2, f2, { roll: 0.5, hitFactor: 0 });
    expect(r.fired).toBe(true);
    expect(r.hit).toBe(false);
    expect(f2.hp01).toBe(1);
  });
});

describe("the render's angle", () => {
  test("away is back, oncoming is front, across is side", () => {
    expect(buggyViewAngle(0, 0)).toBe("back");
    expect(buggyViewAngle(Math.PI, 0)).toBe("front");
    expect(buggyViewAngle(Math.PI / 2, 0)).toBe("side");
  });
});

// ============================================================================
// THE SMOOTH TURN (owner, Nov 10 2026) — buggyViewBlend's sweep pins.
// The blend is judged as BEHAVIOUR: sweep the bearing degree by
// degree and watch each direction's alpha rise, stand, and fall like
// a trapezoid — never a step. The eight slots, bearing k × 45°:
// ============================================================================

const SLOT_TABLE: ReadonlyArray<{ angle: string; flip: boolean }> = [
  { angle: "back", flip: false },
  { angle: "backside", flip: true },
  { angle: "side", flip: true },
  { angle: "frontside", flip: true },
  { angle: "front", flip: false },
  { angle: "frontside", flip: false },
  { angle: "side", flip: false },
  { angle: "backside", flip: false },
];

const blendAt = (deg: number): BuggyViewBlend => buggyViewBlend((deg * Math.PI) / 180, 0);

/** The total alpha one (angle, flip) direction receives in a blend. */
function alphaOf(view: BuggyViewBlend, angle: string, flip: boolean): number {
  let a = 0;
  if (view.under.angle === angle && view.under.flip === flip) a += view.under.alpha;
  if (view.over && view.over.angle === angle && view.over.flip === flip) a += view.over.alpha;
  return a;
}

/** The slot index a pass belongs to (angle + flip name a slot once). */
function slotOf(pass: { angle: string; flip: boolean }): number {
  return SLOT_TABLE.findIndex((s) => s.angle === pass.angle && s.flip === pass.flip);
}

describe("the smooth turn", () => {
  test("at every direction's own bearing it stands alone at alpha 1, in its slot", () => {
    for (let k = 0; k < 8; k++) {
      const v = blendAt(k * 45);
      expect(v.over).toBeNull();
      expect(v.under.alpha).toBe(1);
      expect(v.under.angle).toBe(SLOT_TABLE[k].angle);
      expect(v.under.flip).toBe(SLOT_TABLE[k].flip);
    }
  });

  test("at every boundary midpoint the neighbours meet at exactly half and half", () => {
    for (let k = 0; k < 8; k++) {
      const v = blendAt(22.5 + k * 45);
      if (!v.over) throw new Error(`no blend at boundary ${k}`);
      expect(v.over.alpha).toBeCloseTo(0.5, 9);
      expect(v.under.alpha).toBeCloseTo(0.5, 9);
      expect(slotOf(v.under)).toBe(k);
      expect(slotOf(v.over)).toBe((k + 1) % 8);
    }
  });

  test("the sweep: every direction's alpha is a trapezoid — no step larger than the band's slope", () => {
    const slope = 1 / BUGGY_TURN_BLEND_BAND_DEG; // alpha gained per degree inside a band
    for (let k = 0; k < 8; k++) {
      const { angle, flip } = SLOT_TABLE[k];
      let prev = alphaOf(blendAt(359), angle, flip);
      for (let deg = 0; deg < 360; deg++) {
        const cur = alphaOf(blendAt(deg), angle, flip);
        expect(Math.abs(cur - prev) <= slope + 1e-9).toBe(true);
        prev = cur;
      }
      // ...and each direction owns its own bearing outright.
      expect(alphaOf(blendAt(k * 45), angle, flip)).toBe(1);
    }
  });

  test("the shares always sum to one light, and never more than two adjacent paintings stand", () => {
    for (let deg = 0; deg < 360; deg++) {
      const v = blendAt(deg);
      const total = v.under.alpha + (v.over?.alpha ?? 0);
      expect(total).toBeCloseTo(1, 9);
      if (v.over) {
        const gap = (slotOf(v.over) - slotOf(v.under) + 8) % 8;
        expect(gap).toBe(1); // neighbours only — a melt, never a jump across the compass
      }
    }
  });

  test("outside the bands a single painting stands — the plateaus are pure", () => {
    for (let deg = 0; deg < 360; deg++) {
      // Distance to the nearest boundary (boundaries at 22.5 + 45k).
      const toBoundary = Math.abs(((deg - 22.5) % 45 + 45) % 45 - 22.5);
      const dist = 22.5 - toBoundary;
      if (dist > BUGGY_TURN_BLEND_BAND_DEG / 2) {
        expect(blendAt(deg).over).toBeNull();
      }
    }
  });

  test("the mirror turns on the nose/tail line and nowhere else", () => {
    // The dominant pass on each flank plateau: flipped on the
    // left-flank half (45/90/135), un-flipped on the right (225/270/315),
    // and the dead-ahead / dead-astern masters never flip.
    expect(blendAt(45).under.flip).toBe(true);
    expect(blendAt(90).under.flip).toBe(true);
    expect(blendAt(135).under.flip).toBe(true);
    expect(blendAt(225).under.flip).toBe(false);
    expect(blendAt(270).under.flip).toBe(false);
    expect(blendAt(315).under.flip).toBe(false);
    expect(blendAt(0).under.flip).toBe(false);
    expect(blendAt(180).under.flip).toBe(false);
  });

  test("the camera's own yaw is honoured — the blend rides the RELATIVE bearing", () => {
    const cam = Math.PI / 3;
    const v = buggyViewBlend(cam + Math.PI / 2, cam); // machine across the camera's left
    expect(v.under.angle).toBe("side");
    expect(v.under.flip).toBe(true);
    const behind = buggyViewBlend(cam, cam + Math.PI); // machine facing the camera dead on
    expect(behind.under.angle).toBe("front");
  });
});

// ============================================================================
// THE DOUBLED TURN (skin sweep, Nov 23 2026) — buggyViewBlend's fine
// read: sixteen slots, one per 22.5°. The coarse eight stand at their
// own bearings in both reads; the fine eight fill the half-steps.
// ============================================================================

const FINE_SLOT_TABLE: ReadonlyArray<{ angle: string; flip: boolean }> = [
  { angle: "back", flip: false },
  { angle: "backquarter", flip: true },
  { angle: "backside", flip: true },
  { angle: "backsidequarter", flip: true },
  { angle: "side", flip: true },
  { angle: "sidequarter", flip: true },
  { angle: "frontside", flip: true },
  { angle: "frontsidequarter", flip: true },
  { angle: "front", flip: false },
  { angle: "frontsidequarter", flip: false },
  { angle: "frontside", flip: false },
  { angle: "sidequarter", flip: false },
  { angle: "side", flip: false },
  { angle: "backsidequarter", flip: false },
  { angle: "backside", flip: false },
  { angle: "backquarter", flip: false },
];

const fineBlendAt = (deg: number): BuggyViewBlend => buggyViewBlend((deg * Math.PI) / 180, 0, true);

function fineSlotOf(pass: { angle: string; flip: boolean }): number {
  return FINE_SLOT_TABLE.findIndex((s) => s.angle === pass.angle && s.flip === pass.flip);
}

describe("the doubled turn (fine masters)", () => {
  test("at every one of the sixteen bearings the slot stands alone at alpha 1", () => {
    for (let k = 0; k < 16; k++) {
      const v = fineBlendAt(k * 22.5);
      expect(v.over).toBeNull();
      expect(v.under.alpha).toBe(1);
      expect(v.under.angle).toBe(FINE_SLOT_TABLE[k].angle);
      expect(v.under.flip).toBe(FINE_SLOT_TABLE[k].flip);
    }
  });

  test("the coarse eight stand at their own bearings in the fine read too — same painting, same flip", () => {
    for (let k = 0; k < 8; k++) {
      const v = fineBlendAt(k * 45);
      expect(v.over).toBeNull();
      expect(v.under.angle).toBe(SLOT_TABLE[k].angle);
      expect(v.under.flip).toBe(SLOT_TABLE[k].flip);
    }
  });

  test("at every fine boundary midpoint the neighbours meet at exactly half and half", () => {
    for (let k = 0; k < 16; k++) {
      const v = fineBlendAt(11.25 + k * 22.5);
      if (!v.over) throw new Error(`no blend at fine boundary ${k}`);
      expect(v.over.alpha).toBeCloseTo(0.5, 9);
      expect(v.under.alpha).toBeCloseTo(0.5, 9);
      expect(fineSlotOf(v.under)).toBe(k);
      expect(fineSlotOf(v.over)).toBe((k + 1) % 16);
    }
  });

  test("the fine sweep is continuous — alpha sums to 1 and no degree steps harder than the band's slope", () => {
    const slope = 1 / BUGGY_TURN_BLEND_BAND_DEG;
    for (let deg = 0; deg < 360; deg++) {
      const v = fineBlendAt(deg);
      const total = v.under.alpha + (v.over?.alpha ?? 0);
      expect(total).toBeCloseTo(1, 9);
    }
    for (let k = 0; k < 16; k++) {
      const { angle, flip } = FINE_SLOT_TABLE[k];
      let prev = alphaOf(fineBlendAt(359), angle, flip);
      for (let deg = 0; deg < 360; deg++) {
        const a = alphaOf(fineBlendAt(deg), angle, flip);
        // (House matcher note, graphics-quality.test.ts: this tree's
        // bun Matchers stubs don't declare toBeLessThanOrEqual — the
        // same bound, asserted as a boolean.)
        expect(Math.abs(a - prev) <= slope + 1e-9).toBe(true);
        prev = a;
      }
    }
  });
});
