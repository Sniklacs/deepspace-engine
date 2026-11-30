// ground-posture.test.ts — the hero's body, pinned as math: the jump
// clears low ground and cannot mount concrete; a step is a floor and
// a wall is a wall; prone crawls and collapses the target profile;
// the lean moves the exposed point, not the root. The fight-side
// pricing of these numbers is pinned in ground-fight.test.ts.
import { describe, expect, test } from "bun:test";
import {
  CRAWL_SPEED,
  JUMP_VELOCITY,
  KNEEL_DMG_MULT,
  KNEEL_EYE_HEIGHT,
  KNEEL_MUZZLE_HEIGHT,
  KNEEL_SPEED,
  KNEEL_TARGET_HEIGHT,
  LEAN_DMG_MULT,
  LEAN_OFFSET,
  PRONE_DMG_MULT,
  PRONE_EYE_HEIGHT,
  STAND_MUZZLE_HEIGHT,
  STEP_HEIGHT,
  blockingBoxes,
  createPosture,
  lateralPoint,
  stepPosture,
  supportHeightAt,
  targetProfile,
  type PostureInput,
  type PostureState,
} from "./ground-posture";
import {
  EYE_HEIGHT,
  WALK_SPEED,
  type BodyState,
  type GroundBox,
  type MoveInput,
} from "./ground-model";

const DT = 1 / 60;
const STILL: MoveInput = { fwd: 0, strafe: 0 };
const FWD: MoveInput = { fwd: 1, strafe: 0 };

function box(partial: Partial<GroundBox> & { height: number }): GroundBox {
  return { id: "b", kind: "rock", cx: 0, cz: 0, hw: 2, hd: 2, tex: 5, ...partial };
}

/** Run the posture sim for `seconds` at 60 Hz. `presses` maps a step
 *  index to the edge inputs that land on it. */
function run(
  seconds: number,
  opts: {
    body?: BodyState;
    posture?: PostureState;
    move?: MoveInput;
    yaw?: number;
    boxes?: GroundBox[];
    presses?: Map<number, Partial<PostureInput>>;
    lean?: -1 | 0 | 1;
  } = {},
) {
  let posture = opts.posture ?? createPosture();
  let body = opts.body ?? { x: 0, z: 0, vx: 0, vz: 0 };
  const steps = Math.round(seconds * 60);
  let peakFeet = 0;
  for (let i = 0; i < steps; i++) {
    const press = opts.presses?.get(i) ?? {};
    const out = stepPosture(
      posture,
      body,
      { jumpPressed: false, pronePressed: false, kneelPressed: false, lean: opts.lean ?? 0, ...press },
      opts.move ?? STILL,
      opts.yaw ?? 0,
      DT,
      opts.boxes ?? [],
    );
    posture = out.posture;
    body = out.body;
    peakFeet = Math.max(peakFeet, posture.feetY);
  }
  return { posture, body, peakFeet };
}

describe("the jump — a hop with gravity, not a jetpack", () => {
  test("from the flat: rises over a meter, comes back, lands grounded", () => {
    const { posture, peakFeet } = run(1.6, { presses: new Map([[0, { jumpPressed: true }]]) });
    expect(peakFeet).toBeGreaterThan(1.0);
    expect(peakFeet).toBeLessThan(JUMP_VELOCITY); // an arc, not a launch
    expect(posture.feetY).toBe(0);
    expect(posture.grounded).toBe(true);
    expect(posture.vy).toBe(0);
  });

  test("no double jump: a press mid-air does nothing", () => {
    const once = run(0.5, { presses: new Map([[0, { jumpPressed: true }]]) });
    const twice = run(0.5, {
      presses: new Map([
        [0, { jumpPressed: true }],
        [15, { jumpPressed: true }],
      ]),
    });
    expect(twice.posture.feetY).toBeCloseTo(once.posture.feetY, 9);
  });

  test("the jump clears a LOW obstacle the feet alone cannot pass", () => {
    const low = box({ height: 0.9, cz: 0 }); // a tall basalt shard
    const start: BodyState = { x: 0, z: -6, vx: 0, vz: 0 };
    // Walking: stopped at the face (0.9 > STEP_HEIGHT — a wall to feet at 0).
    const walked = run(2, { body: start, move: FWD, boxes: [low] });
    expect(walked.body.z).toBeCloseTo(-(2 + 0.45), 1);
    expect(walked.posture.feetY).toBe(0);
    // Jumping at the run: the arc lifts the feet until the shard is a
    // floor — the body crosses its footprint (lands on it or beyond).
    const jumped = run(2, { body: start, move: FWD, boxes: [low], presses: new Map([[0, { jumpPressed: true }]]) });
    expect(jumped.body.z).toBeGreaterThan(-2.0);
    expect(jumped.peakFeet).toBeGreaterThan(0.35); // feet rose past 0.9 − STEP
  });

  test("the jump CANNOT mount a bunker — concrete keeps its authority", () => {
    const bunker = box({ kind: "bunker", height: 3.4, hw: 6.5, hd: 4.5 }); // outpost
    const start: BodyState = { x: 0, z: -9, vx: 0, vz: 0 };
    const { body, posture, peakFeet } = run(2.5, {
      body: start,
      move: FWD,
      boxes: [bunker],
      presses: new Map([[30, { jumpPressed: true }]]),
    });
    expect(body.z).toBeCloseTo(-(4.5 + 0.45), 1); // still at the face
    expect(peakFeet).toBeLessThan(1.3); // the arc, never the roof
    expect(posture.feetY).toBe(0); // landed back on the ground plane
    expect(posture.grounded).toBe(true);
  });
});

describe("steps and ledges", () => {
  test("a top within a step is a floor: walk on, walk off, fall the step", () => {
    const stepBox = box({ height: 0.5, cz: 0 });
    const start: BodyState = { x: 0, z: -5, vx: 0, vz: 0 };
    const on = run(0.8, { body: start, move: FWD, boxes: [stepBox] });
    expect(on.posture.feetY).toBeCloseTo(0.5, 6);
    expect(on.posture.grounded).toBe(true);
    const off = run(2.4, { body: start, move: FWD, boxes: [stepBox] });
    expect(off.body.z).toBeGreaterThan(2.5); // past the far edge
    expect(off.posture.feetY).toBe(0); // and back on the plane
  });

  test("support/blocking read the same step line", () => {
    const low = box({ height: 0.5 });
    const tall = box({ height: 0.9 });
    expect(supportHeightAt(0, 0, [low], 0)).toBeCloseTo(0.5, 9);
    expect(supportHeightAt(0, 0, [tall], 0)).toBe(0); // too tall to stand on from 0
    expect(supportHeightAt(0, 0, [tall], 0.4)).toBeCloseTo(0.9, 9); // …but not from a hop
    expect(supportHeightAt(10, 10, [low], 0)).toBe(0); // off the footprint
    expect(blockingBoxes([low], 0).length).toBe(0);
    expect(blockingBoxes([tall], 0).length).toBe(1);
    expect(blockingBoxes([tall], 0.4).length).toBe(0);
    expect(STEP_HEIGHT).toBeGreaterThan(0.5);
  });
});

describe("prone — flat on the dirt", () => {
  test("the toggle flips both ways; prone movement is a crawl", () => {
    const down = run(0.1, { presses: new Map([[0, { pronePressed: true }]]) });
    expect(down.posture.base).toBe("prone");
    const up = run(0.1, { posture: down.posture, presses: new Map([[0, { pronePressed: true }]]) });
    expect(up.posture.base).toBe("stand");
    const crawled = run(2.5, {
      posture: down.posture,
      move: FWD,
      presses: new Map(),
    });
    // (House matcher note, graphics-quality.test.ts: this tree's bun
    // Matchers stubs don't declare toBeLessThanOrEqual — same bound,
    // asserted as a boolean so the typecheck stays clean.)
    expect(Math.hypot(crawled.body.vx, crawled.body.vz) <= CRAWL_SPEED + 1e-9).toBe(true);
  });

  test("a jump press while prone stands the hero up — it does not jump", () => {
    const prone = run(0.1, { presses: new Map([[0, { pronePressed: true }]]) }).posture;
    const { posture, peakFeet } = run(0.6, {
      posture: prone,
      presses: new Map([[0, { jumpPressed: true }]]),
    });
    expect(posture.base).toBe("stand");
    expect(peakFeet).toBe(0);
  });
});

describe("the target profile — one posture, one price", () => {
  test("standing: full height, full price, the eye at eye height", () => {
    const pr = targetProfile(createPosture());
    expect(pr.heightM).toBeGreaterThan(1.2);
    expect(pr.dmgMult).toBe(1);
    expect(pr.lateralM).toBe(0);
    expect(pr.eyeHeightM).toBe(EYE_HEIGHT);
    expect(pr.muzzleHeightM).toBe(STAND_MUZZLE_HEIGHT);
  });

  test("prone: the profile collapses and the price falls with it", () => {
    const p = { ...createPosture(), base: "prone" as const };
    const pr = targetProfile(p);
    expect(pr.heightM).toBeLessThan(0.5);
    expect(pr.eyeHeightM).toBe(PRONE_EYE_HEIGHT);
    expect(pr.dmgMult).toBe(PRONE_DMG_MULT);
    expect(PRONE_DMG_MULT).toBeLessThan(0.7); // materially harder to hurt
  });

  test("kneel: the middle profile — eye 0.95, target 0.85, muzzle 0.9, price 0.75", () => {
    const p = { ...createPosture(), base: "kneel" as const };
    const pr = targetProfile(p);
    expect(pr.heightM).toBe(KNEEL_TARGET_HEIGHT);
    expect(pr.heightM).toBe(0.85);
    expect(pr.eyeHeightM).toBe(KNEEL_EYE_HEIGHT);
    expect(pr.eyeHeightM).toBe(0.95);
    expect(pr.muzzleHeightM).toBe(KNEEL_MUZZLE_HEIGHT);
    expect(pr.muzzleHeightM).toBe(0.9);
    expect(pr.dmgMult).toBe(KNEEL_DMG_MULT);
    expect(pr.dmgMult).toBe(0.75); // the pencil, pinned
    expect(pr.lateralM).toBe(0);
    // Between the two: lower and cheaper than standing, neither as
    // low nor as cheap as prone.
    expect(pr.heightM).toBeLessThan(targetProfile(createPosture()).heightM);
    expect(pr.heightM).toBeGreaterThan(targetProfile({ ...p, base: "prone" as const }).heightM);
  });

  test("lean: the exposed point travels, the price halves, the root stays", () => {
    const p = { ...createPosture(), lean: 1 as const };
    const pr = targetProfile(p);
    expect(pr.lateralM).toBe(LEAN_OFFSET);
    expect(pr.dmgMult).toBe(LEAN_DMG_MULT);
    // Facing the shore (yaw π), the right hand is west (−x).
    const pt = lateralPoint(10, 40, Math.PI, pr.lateralM);
    expect(pt.x).toBeCloseTo(10 - LEAN_OFFSET, 9);
    expect(pt.z).toBeCloseTo(40, 9);
    // Facing north (yaw 0), the right hand is east (+x).
    const pt2 = lateralPoint(10, 40, 0, -LEAN_OFFSET);
    expect(pt2.x).toBeCloseTo(10 - LEAN_OFFSET, 9);
  });
});

describe("kneel — the middle stance", () => {
  test("the toggle edges: stand → kneel → stand", () => {
    const down = run(0.1, { presses: new Map([[0, { kneelPressed: true }]]) });
    expect(down.posture.base).toBe("kneel");
    const up = run(0.1, { posture: down.posture, presses: new Map([[0, { kneelPressed: true }]]) });
    expect(up.posture.base).toBe("stand");
  });

  test("a kneel press while prone rises to KNEEL — one press, one level", () => {
    const prone = run(0.1, { presses: new Map([[0, { pronePressed: true }]]) }).posture;
    expect(prone.base).toBe("prone");
    const risen = run(0.1, { posture: prone, presses: new Map([[0, { kneelPressed: true }]]) });
    expect(risen.posture.base).toBe("kneel");
    // …and the next kneel press completes the rise to standing.
    const stood = run(0.1, { posture: risen.posture, presses: new Map([[0, { kneelPressed: true }]]) });
    expect(stood.posture.base).toBe("stand");
  });

  test("a prone press from kneel drops flat, as from standing", () => {
    const kneeling = run(0.1, { presses: new Map([[0, { kneelPressed: true }]]) }).posture;
    const flat = run(0.1, { posture: kneeling, presses: new Map([[0, { pronePressed: true }]]) });
    expect(flat.posture.base).toBe("prone");
  });

  test("movement is capped at walk pace — and burst cannot break the cap", () => {
    expect(KNEEL_SPEED).toBe(WALK_SPEED);
    expect(KNEEL_SPEED).toBe(3.4);
    const kneeling = run(0.1, { presses: new Map([[0, { kneelPressed: true }]]) }).posture;
    // Full stick is run pace (7 m/s) standing; kneeling it walks.
    const walked = run(2.5, { posture: kneeling, move: FWD });
    // (House matcher note: boolean form, as in the prone crawl pin.)
    expect(Math.hypot(walked.body.vx, walked.body.vz) <= KNEEL_SPEED + 1e-9).toBe(true);
    expect(Math.hypot(walked.body.vx, walked.body.vz)).toBeGreaterThan(3);
    // Burst intent on a stamina body changes nothing: no burst
    // while kneeling.
    const bursted = run(2.5, {
      posture: kneeling,
      body: { x: 0, z: 0, vx: 0, vz: 0, stamina: 1 },
      move: { ...FWD, burst: true },
    });
    expect(Math.hypot(bursted.body.vx, bursted.body.vz) <= KNEEL_SPEED + 1e-9).toBe(true);
  });
});
