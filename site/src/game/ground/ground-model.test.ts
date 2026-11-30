// ground-model.test.ts — the first-person ground, pinned as math:
// scene build reads the player's REAL beachhead layout; movement has
// weight and a ceiling; concrete stops a body and lets it slide;
// both cameras (owner amendment Oct 24 2026) derive from one pose.
import { describe, expect, test } from "bun:test";
import {
  BODY_RADIUS,
  BOOM_DIST,
  BURST_SPEED,
  COMMAND_DOOR_NORM,
  DOOR_RANGE_M,
  DOOR_STEP_MARGIN_M,
  DOOR_Z,
  EDGE_Z,
  EYE_HEIGHT,
  FIELD_D,
  ROCK_STEP_OVER_M,
  RUN_SPEED,
  STAMINA_BURST_SECONDS,
  STAMINA_ENGAGE_FLOOR,
  STAMINA_REFILL_SECONDS,
  TEX,
  WALK_SPEED,
  atDoor,
  doorSegmentDistM,
  doorTapVerdict,
  bakeGroundTile,
  bakeHeroFigure,
  bakeWallTextures,
  buildGroundScene,
  clampToField,
  compassDeg,
  firstPersonCamera,
  forwardVec,
  slideMove,
  speedForMagnitude,
  stepBody,
  thirdPersonCamera,
  type BodyState,
  type BoundaryContact,
  type GroundBox,
} from "./ground-model";
import { bakeGroundTextures } from "./ground-art";
import { worldRimBounds, worldSizeFor } from "../world-grid";
import type { Beachhead, Bunker } from "../war/beachheads";

const VIEWER = "colony-me";

function bunker(partial: Partial<Bunker> & { id: string }): Bunker {
  return {
    sectorId: "sec-bh-t-0",
    x: 0.5,
    y: 0.5,
    depth: "mid",
    controller: null,
    garrison: null,
    conversion: null,
    ...partial,
  };
}

function beachhead(bunkers: Bunker[]): Beachhead {
  return {
    id: "bh-t",
    name: "Test Reach",
    worldId: "draconians-world",
    sectors: [{ id: "sec-bh-t-0", index: 0, label: "Sector I", bunkerIds: bunkers.map((b) => b.id) }],
    bunkers,
    columns: [],
    columnSeq: 0,
    createdAt: 0,
    lastAdvanceAt: 0,
  };
}

function heldBy(colonyId: string) {
  return {
    owner: { colonyId, colonyName: colonyId, worldId: "draconians-world" },
    parts: [{ type: "bulwark" as const, tier: 1 as const, count: 4 }],
    committedAt: 0,
  };
}

describe("buildGroundScene — the real layout, standing", () => {
  test("a fortress reads at fortress scale, at its true position", () => {
    const bh = beachhead([bunker({ id: "bk-bh-t-0", x: 0.5, y: 0.15, depth: "shore", size: "fortress" })]);
    const scene = buildGroundScene(bh, VIEWER);
    const box = scene.boxes.find((b) => b.kind === "bunker");
    expect(box).toBeDefined();
    expect(box!.hw).toBe(13.5);
    expect(box!.height).toBe(5.6);
    expect(box!.cx).toBe(0);
    expect(box!.cz).toBeLessThan(0); // shore side of the field
    expect(scene.bunkerCount).toBe(1);
    expect(scene.demo).toBe(false);
  });

  test("holder kinds pick the wall light: mine / chorus / other / none", () => {
    const bh = beachhead([
      bunker({ id: "bk-bh-t-0", x: 0.2, y: 0.3, garrison: heldBy(VIEWER) }),
      bunker({ id: "bk-bh-t-1", x: 0.4, y: 0.3, garrison: heldBy("chorus") }),
      bunker({ id: "bk-bh-t-2", x: 0.6, y: 0.3, garrison: heldBy("colony-x") }),
      bunker({ id: "bk-bh-t-3", x: 0.8, y: 0.3 }),
    ]);
    const scene = buildGroundScene(bh, VIEWER);
    const texOf = (id: string) => scene.boxes.find((b) => b.bunkerId === id && b.kind === "bunker")!.tex;
    expect(texOf("bk-bh-t-0")).toBe(TEX.bunkerMine);
    expect(texOf("bk-bh-t-1")).toBe(TEX.bunkerChorus);
    expect(texOf("bk-bh-t-2")).toBe(TEX.bunkerOther);
    expect(texOf("bk-bh-t-3")).toBe(TEX.bunkerNone);
  });

  test("emplaced kit stands as turret pedestals on the shore-side front", () => {
    const bh = beachhead([
      bunker({
        id: "bk-bh-t-0", x: 0.5, y: 0.5, size: "bastion",
        emplaced: [{ kind: "chaingun", name: "Chaingun" }, { kind: "supply", name: "Supply" }],
      }),
    ]);
    const scene = buildGroundScene(bh, VIEWER);
    const fort = scene.boxes.find((b) => b.kind === "bunker")!;
    const turrets = scene.boxes.filter((b) => b.kind === "turret");
    expect(scene.turretCount).toBe(2);
    expect(turrets.length).toBe(2);
    for (const t of turrets) {
      expect(t.cz).toBeLessThan(fort.cz - fort.hd); // shore side of the bunker
      expect(t.kitKind === "chaingun" || t.kitKind === "supply").toBe(true);
    }
  });

  test("an empty beachhead grows the deterministic demo ground, flagged", () => {
    const scene = buildGroundScene(beachhead([]), VIEWER);
    expect(scene.demo).toBe(true);
    expect(scene.bunkerCount).toBe(15);
    const again = buildGroundScene(beachhead([]), VIEWER);
    expect(again.boxes.length).toBe(scene.boxes.length);
  });

  test("spawn faces the shore and stands clear of concrete", () => {
    const bh = beachhead([
      bunker({ id: "bk-bh-t-0", x: 0.5, y: 0.9, depth: "rear", size: "fortress" }),
      bunker({ id: "bk-bh-t-1", x: 0.3, y: 0.4, size: "bastion" }),
    ]);
    const scene = buildGroundScene(bh, VIEWER);
    const fwd = forwardVec(scene.spawn.yaw);
    expect(Math.abs(fwd.x)).toBeLessThan(1e-9);
    expect(fwd.z).toBeLessThan(-0.99); // toward the shore (-z)
    for (const b of scene.boxes) {
      const inside =
        Math.abs(scene.spawn.x - b.cx) < b.hw + BODY_RADIUS &&
        Math.abs(scene.spawn.z - b.cz) < b.hd + BODY_RADIUS;
      expect(inside).toBe(false);
    }
  });
});

describe("movement — weight, ceiling, concrete", () => {
  const run = (body: BodyState, fwd: number, strafe: number, yaw: number, secs: number, boxes: import("./ground-model").GroundBox[] = []) => {
    let b = body;
    const steps = Math.round(secs * 60);
    for (let i = 0; i < steps; i++) b = stepBody(b, { fwd, strafe }, yaw, 1 / 60, boxes);
    return b;
  };

  test("speedForMagnitude: dead zone, then PROPORTIONAL to the rim (true analog)", () => {
    expect(speedForMagnitude(0)).toBe(0);
    expect(speedForMagnitude(0.05)).toBe(0);
    // a whisper past the dead zone is a creep, not a full walk — the
    // two-stage curve this replaces paid WALK_SPEED for any push ≥8%
    expect(speedForMagnitude(0.1)).toBeGreaterThan(0);
    expect(speedForMagnitude(0.1)).toBeLessThan(0.3);
    expect(speedForMagnitude(0.3)).toBeCloseTo(RUN_SPEED * (0.22 / 0.92), 9);
    // mid-travel passes through walk pace; the rim is the run
    expect(speedForMagnitude(0.55)).toBeCloseTo(RUN_SPEED * (0.47 / 0.92), 9);
    expect(Math.abs(speedForMagnitude(0.55) - WALK_SPEED)).toBeLessThan(0.2);
    expect(speedForMagnitude(1)).toBe(RUN_SPEED);
    // monotone all the way — no stage, no step
    let prev = 0;
    for (let m = 0.08; m <= 1.001; m += 0.04) {
      const s = speedForMagnitude(m);
      expect(s >= prev).toBe(true);
      prev = s;
    }
  });

  test("from rest, forward input accelerates toward the shore when facing it", () => {
    const b = run({ x: 0, z: 100, vx: 0, vz: 0 }, 1, 0, Math.PI, 2);
    expect(b.z).toBeLessThan(100 - 5); // covered real ground
    expect(Math.hypot(b.vx, b.vz) <= RUN_SPEED + 0.01).toBe(true);
    expect(Math.hypot(b.vx, b.vz)).toBeGreaterThan(RUN_SPEED * 0.9); // reached run
  });

  test("no input decays to a full stop", () => {
    const moving = run({ x: 0, z: 100, vx: 0, vz: 0 }, 1, 0, Math.PI, 1);
    const stopped = run(moving, 0, 0, Math.PI, 1.5);
    expect(Math.hypot(stopped.vx, stopped.vz)).toBeLessThan(0.05);
  });

  test("a bunker stops the body at its face — and the body slides along it", () => {
    const bh = beachhead([bunker({ id: "bk-bh-t-0", x: 0.5, y: 0.5, size: "bastion" })]);
    const scene = buildGroundScene(bh, VIEWER);
    const fort = scene.boxes.find((b) => b.kind === "bunker")!;
    // Stand east of the bunker, walk west into it: x stops at the face.
    const start = { x: fort.cx + fort.hw + 3, z: fort.cz, vx: 0, vz: 0 };
    const hit = run(start, 1, 0, -Math.PI / 2, 2, scene.boxes);
    expect(hit.x).toBeCloseTo(fort.cx + fort.hw + BODY_RADIUS, 0);
    // Diagonal into the same wall: x still stops, z keeps traveling
    // (1.2s — still on the wall; left longer, the slide rounds the
    // corner, which is the slide working, not failing).
    const diag = run(start, 1, -0.8, -Math.PI / 2, 1.2, scene.boxes);
    expect(diag.x).toBeCloseTo(fort.cx + fort.hw + BODY_RADIUS, 0);
    expect(Math.abs(diag.z - start.z)).toBeGreaterThan(2);
  });

  test("the field edge is NOT the end of the world any more (open borders, Nov 9 2026)", () => {
    // The old pin stopped this same 90 s run at z = 159. Under open
    // borders the body sails through the tile's edge at run pace —
    // ~600 m of open country — and the only end of the world left is
    // the rim (pinned at driveable scale in the barrier describe).
    const b = run({ x: 0, z: 0, vx: 0, vz: 0 }, 1, 0, 0, 90);
    expect(b.z).toBeGreaterThan(320 / 2 - 1 + 300);
  });
});

describe("burst — the hero's top gear (owner's ruling + swipe amendment + rim failsafe, Oct 27 2026; numbers PENCIL)", () => {
  const DT = 1 / 60;
  const stepN = (b: BodyState, fwd: number, secs: number, burst = false) => {
    let out = b;
    const n = Math.round(secs * 60);
    for (let i = 0; i < n; i++) out = stepBody(out, { fwd, strafe: 0, burst }, 0, DT, []);
    return out;
  };
  const speed = (b: BodyState) => Math.hypot(b.vx, b.vz);
  const hero = (stamina: number): BodyState => ({ x: 0, z: 0, vx: 0, vz: 0, stamina });

  test("a body with no pool never bursts — the legacy movement, untouched, intent or not", () => {
    const legacy: BodyState = { x: 0, z: 0, vx: 0, vz: 0 };
    const b = stepN(legacy, 1, 10, true);
    expect(speed(b) <= RUN_SPEED + 0.01).toBe(true);
    expect(b.stamina).toBeUndefined();
    expect(b.bursting).toBeUndefined();
  });

  test("burst intent with a full pool: the latch engages; speed passes the run and caps at BURST_SPEED", () => {
    let b = stepBody(hero(1), { fwd: 1, strafe: 0, burst: true }, 0, DT, []);
    expect(b.bursting).toBe(true);
    b = stepN(b, 1, 1.5, true);
    expect(speed(b)).toBeGreaterThan(RUN_SPEED + 1);
    expect(speed(b) <= BURST_SPEED + 0.01).toBe(true);
  });

  test("the engagement floor is a gate: one step below it cannot engage, at it can", () => {
    const below = stepBody(hero(STAMINA_ENGAGE_FLOOR - 0.01), { fwd: 1, strafe: 0, burst: true }, 0, DT, []);
    expect(below.bursting).toBe(false);
    const at = stepBody(hero(STAMINA_ENGAGE_FLOOR), { fwd: 1, strafe: 0, burst: true }, 0, DT, []);
    expect(at.bursting).toBe(true);
  });

  test("a full pool buys ≈ STAMINA_BURST_SECONDS of burst travel, then the latch drops on empty", () => {
    let b = hero(1);
    let t = 0;
    let burstSecs = 0;
    while ((b.stamina ?? 0) > 0 && t < 20) {
      b = stepBody(b, { fwd: 1, strafe: 0, burst: true }, 0, DT, []);
      t += DT;
      if (b.bursting) burstSecs += DT;
    }
    expect(b.stamina).toBe(0);
    expect(b.bursting).toBe(false);
    expect(burstSecs).toBeGreaterThan(STAMINA_BURST_SECONDS - 0.25);
    expect(burstSecs).toBeLessThan(STAMINA_BURST_SECONDS + 0.25);
  });

  test("one full pool from a rolling run carries ≈60 m", () => {
    let b: BodyState = { x: 0, z: 0, vx: 0, vz: RUN_SPEED, stamina: 1 };
    let d = 0;
    while ((b.stamina ?? 0) > 0) {
      const pz = b.z;
      b = stepBody(b, { fwd: 1, strafe: 0, burst: true }, 0, DT, []);
      d += Math.abs(b.z - pz);
    }
    expect(d).toBeGreaterThan(55);
    expect(d).toBeLessThan(65);
  });

  test("the pool refills at half the drain rate while not bursting", () => {
    const half = stepN(hero(0), 0.9, STAMINA_REFILL_SECONDS / 2); // travelling, no intent asserted
    expect(half.stamina!).toBeGreaterThan(0.48);
    expect(half.stamina!).toBeLessThan(0.52);
    const full = stepN(hero(0), 0.9, STAMINA_REFILL_SECONDS + 0.5);
    expect(full.stamina).toBe(1);
    // intent asserted below the floor, the pool still only climbs
    const low = stepN(hero(0.1), 1, 1, true);
    expect(low.stamina!).toBeGreaterThan(0.1);
    expect(low.bursting).toBe(false);
  });

  test("no stutter-burst on fumes: after exhaustion the latch waits for the floor", () => {
    const dry = stepN(hero(1), 1, STAMINA_BURST_SECONDS + 0.1, true);
    expect(dry.stamina!).toBeLessThan(0.02);
    expect(dry.bursting).toBe(false);
    const locked = stepN(dry, 1, 2, true); // ≈0.17 refilled — still under the floor
    expect(locked.bursting).toBe(false);
    const again = stepN(dry, 1, 3.2, true); // the floor is crossed at ≈2.9 s of refill
    expect(again.bursting).toBe(true);
  });

  test("no teleport: burst is approached through the accel lambda and left through the decel lambda", () => {
    const early = stepN(hero(1), 1, 0.1, true);
    expect(speed(early)).toBeLessThan(BURST_SPEED * 0.7); // ≈6.3 m/s — weight, not a snap
    // at burst speed on an empty pool, intent held: the wish is the
    // run and the body bleeds down to it — monotone, never a snap
    let b: BodyState = { x: 0, z: 0, vx: 0, vz: BURST_SPEED, stamina: 0 };
    const seq: number[] = [];
    for (let i = 0; i < 30; i++) {
      b = stepBody(b, { fwd: 1, strafe: 0, burst: true }, 0, DT, []);
      if (i % 6 === 0) seq.push(speed(b));
    }
    for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeLessThan(seq[i - 1]);
    expect(seq[0]).toBeGreaterThan(8.5); // 0.1 s in: still fast, bleeding off
    expect(speed(b)).toBeGreaterThan(RUN_SPEED - 0.05);
    expect(speed(b)).toBeLessThan(RUN_SPEED + 0.4); // settled onto the run
  });

  test("with no intent asserted the pool is never spent — the model never derives burst from the stick", () => {
    // The stick slammed to its stop and held there for five seconds
    // is, to THIS model, pure steering: both intents (the swipe
    // latch, the rim failsafe) arrive as inputs from the control
    // layer, and neither is asserted here. The rim the control
    // layer asserts from a real stick at this magnitude is pinned
    // in the failsafe describe below.
    const b = stepN(hero(0.6), 1, 5);
    expect(b.bursting).toBe(false);
    expect(speed(b) <= RUN_SPEED + 0.01).toBe(true);
    expect(b.stamina!).toBeGreaterThan(0.99); // refilled to full, unspent
  });

  test("the 100-yard profile: run-only ≈13.1 s; a full pool on a swipe ≈10.2 s", () => {
    const time100 = (b0: BodyState, burst = false) => {
      let b = b0;
      let d = 0;
      let t = 0;
      while (d < 91.44 && t < 30) {
        const pz = b.z;
        b = stepBody(b, { fwd: 1, strafe: 0, burst }, 0, DT, []);
        d += Math.abs(b.z - pz);
        t += DT;
      }
      return t;
    };
    const runOnly = time100({ x: 0, z: 0, vx: 0, vz: 0 });
    expect(runOnly).toBeGreaterThan(12.9);
    expect(runOnly).toBeLessThan(13.4);
    const bursted = time100(hero(1), true);
    expect(bursted).toBeLessThan(runOnly - 2.5);
    expect(bursted).toBeGreaterThan(9.5); // the ramp and the pool's limit are real — no free 9.14
    expect(bursted).toBeLessThan(11.0);
  });

  test("latched and standing spends nothing — the tank drains only in burst travel (the combat rule)", () => {
    // The swipe fires mid-fight (owner's note): a hero who swipes
    // and then holds a corner, aiming, must not bleed the tank for
    // standing there. The latch is on; the pool REFILLS under him.
    const armed = stepN(hero(0.6), 0, 3, true);
    expect(armed.bursting).toBe(true);
    expect(armed.stamina!).toBeGreaterThan(0.8); // 0.6 + 3 s of refill, nothing drained
    // the moment he travels, he pays at the burst rate
    const moving = stepN(armed, 1, 1, true);
    expect(moving.stamina!).toBeLessThan(armed.stamina! - 0.1);
    expect(speed(moving)).toBeGreaterThan(RUN_SPEED + 1);
  });

  test("the toggle lifecycle: intent off drops the latch to the run; on again re-engages", () => {
    const burning = stepN(hero(1), 1, 0.5, true);
    expect(burning.bursting).toBe(true);
    expect(speed(burning)).toBeGreaterThan(RUN_SPEED + 1);
    // swipe down (or the second Shift tap): intent clears, the
    // latch drops the same step, speed bleeds back to the run
    const eased = stepN(burning, 1, 0.5, false);
    expect(eased.bursting).toBe(false);
    expect(speed(eased) <= RUN_SPEED + 0.4).toBe(true);
    // swipe up again: one fresh command, one fresh burn
    const again = stepN(eased, 1, 0.2, true);
    expect(again.bursting).toBe(true);
  });
});

describe("the rim failsafe — the momentary trigger rides beside the latch (owner, Oct 27 2026; numbers PENCIL)", () => {
  const DT = 1 / 60;
  const hero = (stamina: number): BodyState => ({ x: 0, z: 0, vx: 0, vz: 0, stamina });
  const speed = (b: BodyState) => Math.hypot(b.vx, b.vz);
  const stepI = (
    b: BodyState,
    input: { fwd?: number; burst?: boolean; rim?: boolean },
    secs: number,
  ) => {
    let out = b;
    const n = Math.round(secs * 60);
    for (let i = 0; i < n; i++)
      out = stepBody(out, { fwd: input.fwd ?? 1, strafe: 0, burst: input.burst, rim: input.rim }, 0, DT, []);
    return out;
  };

  test("the rim engages while held and releases with the thumb — momentary, not latched", () => {
    const burning = stepI(hero(1), { rim: true }, 0.5);
    expect(burning.bursting).toBe(true);
    expect(speed(burning)).toBeGreaterThan(RUN_SPEED + 1);
    // the thumb eases off: no latch was ever set, so nothing holds
    // the burst — it drops and the speed bleeds back to the run
    const eased = stepI(burning, {}, 0.5);
    expect(eased.bursting).toBe(false);
    expect(speed(eased) <= RUN_SPEED + 0.4).toBe(true);
  });

  test("the rim answers to the same gate: below the engage floor it cannot engage, at it can", () => {
    const below = stepBody(hero(STAMINA_ENGAGE_FLOOR - 0.01), { fwd: 1, strafe: 0, rim: true }, 0, DT, []);
    expect(below.bursting).toBe(false);
    const at = stepBody(hero(STAMINA_ENGAGE_FLOOR), { fwd: 1, strafe: 0, rim: true }, 0, DT, []);
    expect(at.bursting).toBe(true);
  });

  test("rim release under an active latch keeps the burst — the rim cannot veto the swipe", () => {
    const latched = stepI(hero(1), { burst: true }, 0.3);
    expect(latched.bursting).toBe(true);
    const both = stepI(latched, { burst: true, rim: true }, 0.3);
    expect(both.bursting).toBe(true);
    // the thumb leaves the rim mid-burn: the latch holds the order
    const released = stepI(both, { burst: true, rim: false }, 0.3);
    expect(released.bursting).toBe(true);
    expect(speed(released)).toBeGreaterThan(RUN_SPEED + 1);
  });

  test("swipe-down under a held rim: the latch clears, the rim still bursts — then the rim's release ends it", () => {
    const both = stepI(hero(1), { burst: true, rim: true }, 0.3);
    expect(both.bursting).toBe(true);
    // swipe down: the latch is gone, but the thumb still holds the
    // rim — the burst continues on the momentary trigger alone
    const rimOnly = stepI(both, { burst: false, rim: true }, 0.3);
    expect(rimOnly.bursting).toBe(true);
    expect(speed(rimOnly)).toBeGreaterThan(RUN_SPEED + 1);
    // and when the thumb finally eases off, nothing is left holding it
    const done = stepI(rimOnly, { burst: false, rim: false }, 0.3);
    expect(done.bursting).toBe(false);
  });

  test("an empty pool kills both triggers at once", () => {
    let b = hero(1);
    let t = 0;
    while ((b.stamina ?? 0) > 0 && t < 20) {
      b = stepBody(b, { fwd: 1, strafe: 0, burst: true, rim: true }, 0, DT, []);
      t += DT;
    }
    expect(b.stamina).toBe(0);
    expect(b.bursting).toBe(false);
  });

  test("the rim is a live hold, not a command: held through the dry spell, it re-engages at the floor", () => {
    // Drain the pool dry on the rim alone…
    const dry = stepI(hero(1), { rim: true }, STAMINA_BURST_SECONDS + 0.1);
    expect(dry.stamina!).toBeLessThan(0.02);
    expect(dry.bursting).toBe(false);
    // …and keep the SAME hold down. No new command exists to give —
    // the thumb never lifted — so when the refill crosses the
    // floor, the hold speaks again on its own. (The swipe latch's
    // one-command-one-burn discipline lives in the control layer's
    // drop rule, which consumes the latch; it has no hold over the
    // rim, and that asymmetry is the owner's failsafe design.)
    const locked = stepI(dry, { rim: true }, 2); // ≈0.17 refilled — still under the floor
    expect(locked.bursting).toBe(false);
    const again = stepI(dry, { rim: true }, 3.2); // the floor is crossed at ≈2.9 s of refill
    expect(again.bursting).toBe(true);
  });

  test("the rim drains only in burst travel, like the latch — held at the rim, standing, the pool refills", () => {
    const armed = stepI(hero(0.6), { fwd: 0, rim: true }, 3);
    expect(armed.bursting).toBe(true);
    expect(armed.stamina!).toBeGreaterThan(0.8);
  });

  test("a body with no pool never bursts on the rim either — the legacy movement, untouched", () => {
    const legacy: BodyState = { x: 0, z: 0, vx: 0, vz: 0 };
    const b = stepI(legacy, { rim: true }, 2);
    expect(speed(b) <= RUN_SPEED + 0.01).toBe(true);
    expect(b.stamina).toBeUndefined();
    expect(b.bursting).toBeUndefined();
  });
});

describe("THE WORLD WRAPS — the rim is dead, the ground continues (owner ruling, Nov 10 2026; was: the true barrier, Oct 26 2026; open borders, Nov 9 2026)", () => {
  // A small stated world so the wrap is driveable: capacity 1 → side 4,
  // anchored on the NW corner section: the wrap box runs x ∈
  // [−804.67, 5,632.69), z ∈ (−5,632.69, 804.67] in bounds terms
  // (world-grid's own derivation); the span is 4 sections = 6,437.36 m
  // on both axes.
  const SMALL = worldRimBounds({ col: 0, row: 0 }, worldSizeFor({ capacity: 1, siteSections: 0, wildSections: 0 }));
  const SPAN = SMALL.maxX - SMALL.minX;

  test("clampToField: the old tile lines pass SILENT now — the wall is gone", () => {
    const sink: BoundaryContact[] = [];
    const inside = clampToField(12, -40, "hero", sink);
    expect(inside).toEqual({ x: 12, z: -40 });
    // 999 m east and the old corner (−259, 159) are open country under
    // the default (working-track) box — no clamp, no contact.
    expect(clampToField(999, 12, "hero", sink)).toEqual({ x: 999, z: 12 });
    expect(clampToField(-999, 999, "chorus", sink)).toEqual({ x: -999, z: 999 });
    expect(sink.length).toBe(0);
  });

  test("clampToField: past the old rim WRAPS to the world's other side — and the seam never speaks", () => {
    const sink: BoundaryContact[] = [];
    // 999 m west of the anchor centre crosses minX (−804.67): the body
    // comes out at maxX − the overshoot, on the same world.
    const hit = clampToField(-999, 12, "hero", sink, SMALL);
    expect(hit.x).toBeCloseTo(SMALL.minX + ((-999 - SMALL.minX) % SPAN + SPAN) % SPAN, 6);
    expect(hit.z).toBe(12);
    // The corner wraps on both axes at once.
    const corner = clampToField(-999, 9999, "chorus", sink, SMALL);
    expect(corner.x).toBeCloseTo(SMALL.minX + ((-999 - SMALL.minX) % SPAN + SPAN) % SPAN, 6);
    expect(corner.z).toBeCloseTo(SMALL.minZ + ((9999 - SMALL.minZ) % SPAN + SPAN) % SPAN, 6);
    // A full extra lap lands back where the lap began.
    const far = clampToField(SMALL.minX + 10 + SPAN, SMALL.minZ + 20 + SPAN, "chorus", sink, SMALL);
    expect(far.x).toBeCloseTo(SMALL.minX + 10, 6);
    expect(far.z).toBeCloseTo(SMALL.minZ + 20, 6);
    // NO boundary contact is ever reported again — there is no
    // boundary. The ripple/ward seam in the render starves, silently.
    expect(sink.length).toBe(0);
  });

  test("the hero running at the old rim line comes out the other side, still running", () => {
    const sink: BoundaryContact[] = [];
    let b: BodyState = { x: 0, z: SMALL.maxZ - 6, vx: 0, vz: 0 };
    let crossed = false;
    let prevZ = b.z;
    for (let i = 0; i < 60 * 4; i++) {
      b = stepBody(b, { fwd: 1, strafe: 0 }, 0, 1 / 60, [], sink, undefined, SMALL);
      if (prevZ > SMALL.maxZ - 100 && b.z < SMALL.minZ + 100) crossed = true; // the wrap jump
      prevZ = b.z;
    }
    expect(crossed).toBe(true); // he crossed the line and kept going
    expect(b.z).toBeLessThan(SMALL.minZ + 200); // he stands on the far side now
    expect(sink.length).toBe(0); // and nothing ever spoke
  });

  test("no contact is reported for movement inside the field", () => {
    const sink: BoundaryContact[] = [];
    let b: BodyState = { x: 0, z: 0, vx: 0, vz: 0 };
    for (let i = 0; i < 120; i++) b = stepBody(b, { fwd: 1, strafe: 0.4 }, 0.7, 1 / 60, [], sink);
    expect(sink.length).toBe(0);
  });

  test("a Chorus body driven past the old rim wraps too (slideMove)", () => {
    const sink: BoundaryContact[] = [];
    // The same drive crosses the old tile line (259) without a word…
    const free = slideMove(250, 0, 40, 0, [], sink, "chorus", SMALL);
    expect(free.x).toBe(290);
    expect(sink.length).toBe(0);
    // …and past the old east rim it does not stop — it wraps west.
    const p = slideMove(SMALL.maxX - 5, 0, 20, 0, [], sink, "chorus", SMALL);
    expect(p.x).toBeCloseTo(SMALL.minX + 15, 6);
    expect(sink.length).toBe(0);
    // and without a sink, slideMove still wraps
    const q = slideMove(0, SMALL.minZ + 5, 0, -10, [], undefined, "chorus", SMALL);
    expect(q.z).toBeCloseTo(SMALL.maxZ - 5, 6);
  });

  test("a negative dt can never launch a body: the step floors at zero (the first-frame launch, Oct 26 2026)", () => {
    // The restored-body case: a hair of residual drift, no input, and
    // a first frame whose clock ran backwards (RAF timestamp behind
    // performance.now() after the boot bake). Before the floor, the
    // exp blend read that as e^{+λ·|dt|} and multiplied the drift by
    // ~97,000 — the hero woke up in a corner at 19,000 m/s.
    const drifting: BodyState = { x: 0.1, z: 122.8, vx: -0.02, vz: 0.2 };
    const after = stepBody(drifting, { fwd: 0, strafe: 0 }, Math.PI, -0.96, []);
    expect(Math.hypot(after.vx, after.vz) <= Math.hypot(drifting.vx, drifting.vz)).toBe(true);
    expect(Math.hypot(after.x - drifting.x, after.z - drifting.z) < 0.001).toBe(true);
    // and with input held, a negative step still moves nothing
    const pushed = stepBody(drifting, { fwd: 1, strafe: 0 }, 0, -1, []);
    expect(Math.hypot(pushed.x - drifting.x, pushed.z - drifting.z) < 0.001).toBe(true);
    expect(Math.hypot(pushed.vx, pushed.vz) <= Math.hypot(drifting.vx, drifting.vz) + 0.001).toBe(true);
  });
});

describe("the command center and THE DOOR (owner's Ground Door Law)", () => {
  const scene = buildGroundScene(
    beachhead([bunker({ id: "bk-bh-t-0", x: 0.3, y: 0.4 })]),
    VIEWER,
  );

  test("the command center stands at rear-center, door face ON z = +125", () => {
    const cc = scene.boxes.find((b) => b.kind === "command");
    expect(cc).toBeDefined();
    expect(cc!.cx).toBe(0);
    expect(cc!.cz - cc!.hd).toBe(DOOR_Z); // the shore face IS the threshold plane
    expect(cc!.tex).toBe(TEX.command);
    expect(scene.door).toEqual({ x: 0, z: DOOR_Z });
  });

  test("the 100-ft rule is certified by construction, not luck", () => {
    // Door at +125, the playable edge (the barrier itself) at +159:
    // 34 m of rear clearance — over the owner's 100 ft (30.48 m) on
    // every beachhead, for every player.
    expect(EDGE_Z - DOOR_Z).toBe(34);
    expect(EDGE_Z - DOOR_Z).toBeGreaterThan(30.48);
  });

  test("spawn anchors at the door threshold, facing the shore, inside exit range", () => {
    expect(Math.abs(scene.spawn.x)).toBeLessThan(0.01);
    expect(Math.abs(scene.spawn.z - (DOOR_Z - 2.4))).toBeLessThan(0.01);
    expect(scene.spawn.yaw).toBe(Math.PI);
    expect(atDoor(scene, scene.spawn.x, scene.spawn.z)).toBe(true);
  });

  test("atDoor: the face segment counts; mid-field is nowhere near", () => {
    expect(atDoor(scene, 0, DOOR_Z - 2)).toBe(true); // in front of the doors
    expect(atDoor(scene, 4.5, DOOR_Z)).toBe(true); // beside the door post
    // THE WIDE RANGE (owner ruling, Nov 20 2026 — 3 m → 7 m: "so I
    // don't have to be right on top of it"): a stand that was out
    // of range yesterday is AT the door today.
    expect(atDoor(scene, 0, DOOR_Z - 3.2)).toBe(true); // past the OLD range, inside the new
    expect(atDoor(scene, 0, DOOR_Z - 6.9)).toBe(true); // just inside the new range
    expect(atDoor(scene, 0, DOOR_Z - 7.2)).toBe(false); // just past the new range
    expect(atDoor(scene, 0, 0)).toBe(false); // mid-field
    expect(atDoor(scene, 0, -100)).toBe(false); // down at the shore
  });

  // THE DOOR TAP ALWAYS ANSWERS (door-fix, Nov 19 2026): the tap
  // judge is a pace wider than the offer — a standing prompt can
  // never be flickered out of its own step — and past the margin
  // the tap is answered with the distance, never swallowed.
  test("doorTapVerdict: in range steps — the offer's own radius, exactly", () => {
    expect(doorTapVerdict(scene, 0, DOOR_Z - 2.9, false)).toEqual({ kind: "step" });
    expect(doorTapVerdict(scene, 0, DOOR_Z - DOOR_RANGE_M, false)).toEqual({ kind: "step" });
    expect(doorTapVerdict(scene, 4.5, DOOR_Z, false)).toEqual({ kind: "step" }); // beside the post
  });

  test("doorTapVerdict: the boundary margin steps — a standing prompt is honored", () => {
    // Past atDoor's strict radius, inside DOOR_RANGE_M + margin:
    // the offer has hidden, but a tap that left the player's hand
    // while it stood still completes.
    expect(atDoor(scene, 0, DOOR_Z - 7.1)).toBe(false);
    expect(doorTapVerdict(scene, 0, DOOR_Z - 7.1, false)).toEqual({ kind: "step" });
    expect(doorTapVerdict(scene, 0, DOOR_Z - 8.4, false)).toEqual({ kind: "step" });
    expect(doorTapVerdict(scene, 0, DOOR_Z - (DOOR_RANGE_M + DOOR_STEP_MARGIN_M), false)).toEqual({ kind: "step" });
  });

  test("doorTapVerdict: out of range answers with the distance — and does NOT step", () => {
    const v = doorTapVerdict(scene, 0, DOOR_Z - 10, false);
    expect(v.kind).toBe("answer");
    if (v.kind === "answer") expect(v.distM).toBe(10); // the guide arrow's own number
    expect(doorTapVerdict(scene, 0, DOOR_Z - (DOOR_RANGE_M + DOOR_STEP_MARGIN_M + 0.1), false).kind).toBe("answer");
    expect(doorTapVerdict(scene, 0, 0, false).kind).toBe("answer"); // mid-field
  });

  test("doorTapVerdict: the fallen are offered nothing and answered nothing", () => {
    expect(doorTapVerdict(scene, 0, DOOR_Z - 2, true)).toEqual({ kind: "silent" }); // on the doorstep itself
    expect(doorTapVerdict(scene, 0, DOOR_Z - 4, true)).toEqual({ kind: "silent" });
    expect(doorTapVerdict(scene, 0, 0, true)).toEqual({ kind: "silent" });
  });

  test("doorSegmentDistM: atDoor's measure, unclamped", () => {
    expect(doorSegmentDistM(scene, 0, DOOR_Z)).toBe(0); // on the face
    expect(doorSegmentDistM(scene, 0, DOOR_Z - 3.2)).toBeCloseTo(3.2);
    expect(doorSegmentDistM(scene, 4.5, DOOR_Z)).toBeCloseTo(2.9); // width counts
  });

  test("the door's apron stays clear — no rock inside 7 m of door or spawn", () => {
    for (const b of scene.boxes) {
      if (b.kind !== "rock") continue;
      expect(Math.hypot(b.cx - scene.door.x, b.cz - scene.door.z) >= 7).toBe(true);
      expect(Math.hypot(b.cx - scene.spawn.x, b.cz - scene.spawn.z) >= 7).toBe(true);
    }
  });

  test("the wide view's marker reads the same door (normalized coords)", () => {
    expect(COMMAND_DOOR_NORM.x).toBe(0.5);
    expect(COMMAND_DOOR_NORM.y).toBeCloseTo(DOOR_Z / FIELD_D + 0.5, 6);
  });

  test("the texture set carries the command pair at TEX.command / TEX.commandDoor", () => {
    const set = bakeGroundTextures();
    expect(set.length).toBe(20);
    expect(set[TEX.command].size).toBe(128);
    expect(set[TEX.commandDoor].size).toBe(128);
  });
});

describe("rocks — height-aware blocking (the boundary hunt's second stopper)", () => {
  const rock = (height: number): GroundBox => ({
    id: "gr-test", kind: "rock", cx: 0, cz: 5, hw: 1, hd: 1, height, tex: TEX.rock,
  });
  const walk = (boxes: GroundBox[], secs: number) => {
    let b: BodyState = { x: 0, z: 12, vx: 0, vz: 0 };
    const steps = Math.round(secs * 60);
    for (let i = 0; i < steps; i++) b = stepBody(b, { fwd: 1, strafe: 0 }, Math.PI, 1 / 60, boxes);
    return b;
  };

  test("the scatter straddles the threshold by design (0.5–1.6 m vs 0.9)", () => {
    expect(ROCK_STEP_OVER_M).toBe(0.9);
    expect(ROCK_STEP_OVER_M).toBeGreaterThan(0.5);
    expect(ROCK_STEP_OVER_M).toBeLessThan(1.6);
  });

  test("a low shard (0.6 m) is stepped over — the body crosses its ground", () => {
    const b = walk([rock(0.6)], 3);
    expect(b.z).toBeLessThan(4); // through the footprint and beyond
  });

  test("a tall boulder (1.4 m) still blocks at its face", () => {
    const b = walk([rock(1.4)], 3);
    expect(b.z).toBeCloseTo(5 + 1 + BODY_RADIUS, 1);
  });

  test("the threshold itself: 0.89 steps over, 0.90 blocks", () => {
    expect(walk([rock(0.89)], 3).z).toBeLessThan(4);
    expect(walk([rock(0.9)], 3).z).toBeGreaterThan(6);
  });

  test("slideMove (Chorus bodies) shares the same rule", () => {
    const p = slideMove(0, 8, 0, -6, [rock(0.5)]);
    expect(p.z).toBeCloseTo(2, 5); // straight through the low shard's ground
    const q = slideMove(0, 8, 0, -1.6, [rock(1.5)]);
    expect(q.z).toBeCloseTo(5 + 1 + BODY_RADIUS, 5); // stopped at the boulder's face
  });

  test("bunkers are never stepped over, whatever their height says", () => {
    const low: GroundBox = {
      id: "bk-low", kind: "bunker", cx: 0, cz: 5, hw: 3, hd: 2, height: 0.5, tex: TEX.bunkerNone,
    };
    const b = walk([low], 3);
    expect(b.z).toBeCloseTo(5 + 2 + BODY_RADIUS, 1);
  });
});

describe("cameras — one body, two skins (owner amendment)", () => {
  test("first person is the hero's own eyes", () => {
    const cam = firstPersonCamera({ x: 3, z: 4, yaw: 1, pitch: 0.1 });
    expect(cam.x).toBe(3);
    expect(cam.height).toBe(EYE_HEIGHT);
    expect(cam.yaw).toBe(1);
  });

  test("third person stands behind and above, looking over the shoulder point", () => {
    const pose = { x: 0, z: 100, yaw: Math.PI, pitch: 0 };
    const cam = thirdPersonCamera(pose, []);
    // Facing the shore (-z): the camera waits north of the hero (+z).
    expect(cam.z).toBeCloseTo(100 + BOOM_DIST, 5);
    expect(cam.x).toBeCloseTo(0, 5);
    expect(cam.height).toBeGreaterThan(4);
    expect(cam.pitch).toBeLessThan(0); // reading down at the ground
  });

  test("the boom shortens rather than sit inside a bunker", () => {
    const bh = beachhead([bunker({ id: "bk-bh-t-0", x: 0.5, y: 0.5, size: "fortress" })]);
    const scene = buildGroundScene(bh, VIEWER);
    const fort = scene.boxes.find((b) => b.kind === "bunker")!;
    // Hero 3m south of the fortress, facing it (north, yaw 0): the boom
    // wants to end inside the fortress; the camera must stop short.
    const pose = { x: fort.cx, z: fort.cz - fort.hd - 3, yaw: 0, pitch: 0 };
    const cam = thirdPersonCamera(pose, scene.boxes);
    const inside =
      Math.abs(cam.x - fort.cx) < fort.hw && Math.abs(cam.z - fort.cz) < fort.hd && cam.height < fort.height;
    expect(inside).toBe(false);
    expect(cam.z).toBeLessThan(fort.cz - fort.hd);
  });

  test("the player's zoom: an absolute boom length stands where it is told (camera build)", () => {
    const pose = { x: 0, z: 100, yaw: Math.PI, pitch: 0 };
    // Default: the shipped 6.5 m stand.
    expect(thirdPersonCamera(pose, []).z).toBeCloseTo(100 + BOOM_DIST, 5);
    // Zoomed out to the band's wide end: the camera stands 60 m back.
    const wide = thirdPersonCamera(pose, [], 1, 60);
    expect(wide.z).toBeCloseTo(160, 5);
    // Zoomed in: 4 m back — and the read still looks down at the figure.
    const near = thirdPersonCamera(pose, [], 1, 4);
    expect(near.z).toBeCloseTo(104, 5);
    expect(near.pitch).toBeLessThan(0);
    // boomScale keeps its shoulder job when a length is passed: the
    // ship's orbit scale raises the read-over point, not the length.
    const orbit = thirdPersonCamera(pose, [], 3.2, 20.8);
    expect(orbit.z).toBeCloseTo(120.8, 5);
    expect(orbit.height).toBeGreaterThan(wide.height);
  });

  test("compass: spawn faces S (the shore)", () => {
    expect(compassDeg(Math.PI)).toBeCloseTo(180, 5);
    expect(compassDeg(0)).toBe(0);
  });
});

describe("bakes — the Ashen Wastes underfoot", () => {
  test("the ground tile is dark basalt, never blue-dominant", () => {
    const tile = bakeGroundTile();
    expect(tile.size).toBe(512);
    expect(tile.data.length).toBe(512 * 512 * 4);
    let rSum = 0, bSum = 0;
    for (let i = 0; i < tile.data.length; i += 4) {
      rSum += tile.data[i];
      bSum += tile.data[i + 2];
    }
    const n = tile.data.length / 4;
    expect(rSum / n).toBeLessThan(115);
    expect(bSum / n <= rSum / n + 8).toBe(true);
  });

  test("six wall textures bake; the hero figure carries alpha", () => {
    const walls = bakeWallTextures();
    expect(walls.length).toBe(6);
    for (const w of walls) expect(w.data.length).toBe(64 * 64 * 4);
    const fig = bakeHeroFigure();
    expect(fig.h).toBe(144);
    let transparent = 0, opaque = 0;
    for (let i = 3; i < fig.data.length; i += 4) {
      if (fig.data[i] === 0) transparent++;
      if (fig.data[i] === 255) opaque++;
    }
    expect(transparent).toBeGreaterThan(1000);
    expect(opaque).toBeGreaterThan(1000);
  });
});
