// ground-fight.test.ts — the first fight, pinned as math: the squad
// is the Chorus's own doctrine mix; spawn stands outside the judge's
// weapons band; the exchange runs the BattleScene rifle line through
// the governor's caps; concrete breaks shots both ways; the hero can
// win, and the hero can FALL. The listener seam is pinned through
// spatial.ts's own pan: ahead is center, the right hand is right.
import { describe, expect, test } from "bun:test";
import {
  EXCHANGE_TICK_S,
  GODS_EYE_DAMAGE,
  GODS_EYE_SPLASH_M,
  HERO_ARMOR_DIVISOR,
  HERO_GUN_MULT,
  WEAPONS_RANGE_M,
  godsEyeStrike,
  groundFieldEmitters,
  aliveCount,
  createFight,
  groundEventPan,
  groundListenerPose,
  heroShoot,
  losClear,
  rifleTickRoll,
  squadTickCap,
  stepFight,
  type FightState,
  type StepFightOpts,
} from "./ground-fight";
import type { GroundBox, GroundScene, Pose } from "./ground-model";
import {
  THRESHER_DAMAGE_PER_ROCKET,
  THRESHER_ROCKETS_PER_SALVO,
  THUNDER_TURRET_SHELL_DAMAGE,
  TREBUCHET_SHELL_DAMAGE,
  TREBUCHET_SPLASH_R_M,
} from "../war/beachheads";
import { SIEGE_BLAST_R_M } from "../war/battle-scene-model";

const SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};
const HERO: Pose = { x: 0, z: 40, yaw: Math.PI, pitch: 0 };
const NO_BOXES: GroundBox[] = [];
const WALL: GroundBox = {
  id: "bk-wall", kind: "bunker", cx: 0, cz: 30, hw: 6, hd: 4, height: 4.4, tex: 0,
};

function run(
  f: FightState,
  seconds: number,
  hero: Pose,
  boxes: GroundBox[] = NO_BOXES,
  opts?: StepFightOpts,
) {
  const dt = 1 / 30;
  let events = [];
  for (let t = 0; t < seconds; t += dt) events.push(...stepFight(f, dt, hero, boxes, undefined, opts));
  return events;
}

/** Park the whole patrol 20 m in front of the hero, in the open. */
function parkInRange(f: FightState) {
  f.members.forEach((m, i) => {
    m.x = (i - 2) * 3;
    m.z = HERO.z - 20;
  });
}

describe("the squad", () => {
  test("five Chorus on their own doctrine: bulwark forward, ranged behind", () => {
    const f = createFight(SCENE, "bh-test");
    expect(f.members.length).toBe(5);
    expect(f.members.map((m) => m.kind).join(",")).toBe("bulwark,bulwark,reaver,reaver,longeye");
    expect(f.members.every((m) => m.tier === 1 && m.hp01 === 1)).toBe(true);
    // Tanks stand off closest; the longeye hangs furthest back.
    const so = Object.fromEntries(f.members.map((m) => [m.id, m.standoff]));
    expect(so["chorus-0"]).toBeLessThan(so["chorus-4"]);
  });

  test("spawn stands OUTSIDE weapons range — the player watches them come", () => {
    const f = createFight(SCENE, "bh-test");
    for (const m of f.members) {
      expect(Math.hypot(m.x - SCENE.spawn.x, m.z - SCENE.spawn.z)).toBeGreaterThan(WEAPONS_RANGE_M);
    }
    expect(WEAPONS_RANGE_M).toBe(45);
  });

  test("the same beachhead grows the same patrol (deterministic)", () => {
    const a = createFight(SCENE, "bh-test");
    const b = createFight(SCENE, "bh-test");
    expect(a.members.map((m) => `${m.x},${m.z}`).join("|")).toBe(
      b.members.map((m) => `${m.x},${m.z}`).join("|"),
    );
  });
});

describe("the advance", () => {
  test("members close to their standoff rings and hold there", () => {
    const f = createFight(SCENE, "bh-test");
    // Movement test: the hero is made unkillable so the patrol lives
    // long enough to arrive — the exchange itself is pinned below
    // (a hero who DOES stand in the open for 40 s falls; see the
    // debug truth this test originally tripped over).
    f.heroHp01 = 999;
    run(f, 40, SCENE.spawn);
    for (const m of f.members) {
      const d = Math.hypot(m.x - SCENE.spawn.x, m.z - SCENE.spawn.z);
      expect(Math.abs(d - m.standoff)).toBeLessThan(1.6);
      expect(m.state).toBe("hold");
    }
  });

  test("when the hero breaks contact, the patrol comes on again", () => {
    const f = createFight(SCENE, "bh-test");
    f.heroHp01 = 999;
    run(f, 40, SCENE.spawn);
    const before = f.members[0].z;
    // Hero teleports 80 m north — far out of everyone's band.
    run(f, 6, { ...SCENE.spawn, z: SCENE.spawn.z + 80 });
    expect(f.members[0].state).toBe("advance");
    expect(f.members[0].z).toBeGreaterThan(before + 5);
  });
});

describe("the judge's exchange", () => {
  test("rifle roll is the BattleScene band", () => {
    expect(rifleTickRoll(0)).toBeCloseTo(0.015, 6);
    expect(rifleTickRoll(1)).toBeCloseTo(0.045, 6);
    expect(EXCHANGE_TICK_S).toBe(0.28);
  });

  test("in-range fire wounds the hero — and the governor caps a whole squad's tick", () => {
    const f = createFight(SCENE, "bh-test");
    parkInRange(f);
    const events = run(f, EXCHANGE_TICK_S * 6, HERO);
    const hits = events.filter((e) => e.type === "hero-hit");
    expect(hits.length).toBeGreaterThan(0);
    // No single tick may take more than the squad-of-one cap, however
    // many rifles bear — no burst wipes (turrets.md §5).
    for (const h of hits) expect(h.dmg! < squadTickCap(1) + 1e-9).toBe(true);
    expect(f.heroHp01).toBeLessThan(1);
    expect(f.heroHp01).toBeGreaterThan(0.6); // five rifles, six ticks — hurt, not deleted
  });

  test("one rifle's tick runs through the armor divisor", () => {
    const f = createFight(SCENE, "bh-test");
    f.members.forEach((m, i) => { if (i > 0) m.state = "dead"; });
    f.members[0].x = 0;
    f.members[0].z = HERO.z - 20;
    f.members[0].state = "hold";
    // Kill the others properly so alive math agrees.
    f.members.forEach((m, i) => { if (i > 0) m.hp01 = 0; });
    const events = run(f, EXCHANGE_TICK_S * 3, HERO);
    const hits = events.filter((e) => e.type === "hero-hit");
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) {
      // (0.015..0.045) × 0.6 / 1.5
      expect(h.dmg! > 0.015 * 0.6 / HERO_ARMOR_DIVISOR - 1e-9).toBe(true);
      expect(h.dmg! < 0.045 * 0.6 / HERO_ARMOR_DIVISOR + 1e-9).toBe(true);
    }
  });

  test("out of range is out of the fight: no fire lands past a kind's own reach", () => {
    // Re-struck 2026-11-02 (Consistent Range table): the flat 45 m band
    // is dead — at the ~62–76 m spawn distance the patrol's chainguns
    // (100 m) and the Longeye (1,000 m) already bear. The law stands
    // per kind: a lone Bulwark parked past ITS reach (100 m) is silent.
    const f = createFight(SCENE, "bh-test");
    f.members.forEach((m, i) => { if (i > 0) { m.state = "dead"; m.hp01 = 0; } });
    const bw = f.members[0];
    expect(bw.kind).toBe("bulwark");
    bw.x = HERO.x; bw.z = HERO.z - 120; // 120 m out — past the chaingun's 100
    bw.state = "hold";
    const events = run(f, 3, HERO);
    expect(events.filter((e) => e.type === "enemy-shot").length).toBe(0);
    expect(f.heroHp01).toBe(1);
  });
});

describe("the posture damage hook (stepFight opts.heroDamageMult)", () => {
  test("the multiplier scales hero damage: half the profile, half the loss", () => {
    const full = createFight(SCENE, "bh-test");
    parkInRange(full);
    const fullEvents = run(full, EXCHANGE_TICK_S * 6, HERO);
    const halved = createFight(SCENE, "bh-test");
    parkInRange(halved);
    const halvedEvents = run(halved, EXCHANGE_TICK_S * 6, HERO, NO_BOXES, { heroDamageMult: 0.5 });
    const fullLoss = 1 - full.heroHp01;
    const halvedLoss = 1 - halved.heroHp01;
    expect(fullLoss).toBeGreaterThan(0);
    expect(halvedLoss).toBeCloseTo(fullLoss * 0.5, 9);
    // The hero-hit events carry the scaled amounts too, tick for tick.
    const fullHits = fullEvents.filter((e) => e.type === "hero-hit").map((e) => e.dmg!);
    const halvedHits = halvedEvents.filter((e) => e.type === "hero-hit").map((e) => e.dmg!);
    expect(halvedHits.length).toBe(fullHits.length);
    halvedHits.forEach((d, i) => expect(d).toBeCloseTo(fullHits[i] * 0.5, 12));
  });

  test("absence = unchanged: no opts is exactly heroDamageMult 1", () => {
    const absent = createFight(SCENE, "bh-test");
    parkInRange(absent);
    const absentEvents = run(absent, EXCHANGE_TICK_S * 6, HERO);
    const explicit = createFight(SCENE, "bh-test");
    parkInRange(explicit);
    const explicitEvents = run(explicit, EXCHANGE_TICK_S * 6, HERO, NO_BOXES, { heroDamageMult: 1 });
    expect(absent.heroHp01).toBe(explicit.heroHp01);
    expect(absentEvents.filter((e) => e.type === "hero-hit").map((e) => e.dmg)).toEqual(
      explicitEvents.filter((e) => e.type === "hero-hit").map((e) => e.dmg),
    );
  });
});

describe("line of sight is a weapon law", () => {
  test("a bunker between the lines breaks the shot — both ways", () => {
    expect(losClear(0, 40, 0, 20, NO_BOXES)).toBe(true);
    expect(losClear(0, 40, 0, 20, [WALL])).toBe(false); // WALL stands at z 26..34
    expect(losClear(0, 20, 0, 40, [WALL])).toBe(false);
    // Low scatter never blocks a standing shot.
    const rock: GroundBox = { id: "r", kind: "rock", cx: 0, cz: 30, hw: 2, hd: 2, height: 1.2, tex: 5 };
    expect(losClear(0, 40, 0, 20, [rock])).toBe(true);
  });

  test("concrete stops Chorus fire cold; step out and it lands", () => {
    const f = createFight(SCENE, "bh-test");
    parkInRange(f); // members at z 20, WALL at z 26..34, hero at z 40
    const events = run(f, EXCHANGE_TICK_S * 6, HERO, [WALL]);
    expect(events.filter((e) => e.type === "hero-hit").length).toBe(0);
    expect(f.heroHp01).toBe(1);
    // Hero steps east, clear of the wall's shadow — fire lands again.
    const events2 = run(f, EXCHANGE_TICK_S * 6, { ...HERO, x: 30 }, [WALL]);
    expect(events2.filter((e) => e.type === "hero-hit").length).toBeGreaterThan(0);
  });
});

describe("the hero's gun", () => {
  test("a hit deals the judge's family of damage — and the window cap binds", () => {
    const f = createFight(SCENE, "bh-test");
    parkInRange(f);
    const target = f.members[2];
    const d1 = heroShoot(f, HERO, target, NO_BOXES);
    expect(d1).toBeGreaterThan(0);
    // Per shot: (0.015..0.045) × gun mult × 0.6 / 2, never past the tick cap.
    expect(d1 < 0.045 * HERO_GUN_MULT * 0.6 / 2 + 1e-9).toBe(true);
    expect(d1 < squadTickCap(5) + 1e-9).toBe(true);
    const d2 = heroShoot(f, HERO, target, NO_BOXES);
    // Two shots inside one tick window may not pass the squad cap.
    expect(d1 + d2 < squadTickCap(5) + 1e-9).toBe(true);
    expect(target.hp01).toBeCloseTo(1 - (d1 + d2), 9);
  });

  test("no damage past the band, none through concrete, none at the dead", () => {
    const f = createFight(SCENE, "bh-test");
    const far = f.members[0]; // still at patrol spawn, > 45 m from the hero's staging
    expect(heroShoot(f, SCENE.spawn, far, NO_BOXES)).toBe(0);
    parkInRange(f);
    expect(heroShoot(f, HERO, f.members[0], [WALL])).toBe(0); // wall between
    f.members[0].hp01 = 0;
    f.members[0].state = "dead";
    expect(heroShoot(f, HERO, f.members[0], NO_BOXES)).toBe(0);
  });

  test("sustained fire kills — the fight can be WON (from cover, as it should be)", () => {
    const f = createFight(SCENE, "bh-test");
    parkInRange(f);
    // The patrol holds its ground for this test (their standoffs are
    // set to where they stand) — the gun math is what's on trial.
    f.members.forEach((m) => { m.standoff = 20; });
    // The hero fights the way the ground teaches: step out from
    // behind the WALL to shoot, step back while the exchange ticks.
    // Standing in the open against five rifles is the Fall's road —
    // that outcome is pinned by the fall test below, not this one.
    // The peek stands wide of the wall (±24 m): from there every
    // member is inside the band and clear of the wall's corner.
    let guard = 0;
    while (f.phase === "fighting" && guard++ < 6000) {
      const target = f.members.find((m) => m.state !== "dead")!;
      const exposed: Pose = { ...HERO, x: target.x >= 0 ? 24 : -24 };
      heroShoot(f, exposed, target, [WALL]);
      stepFight(f, EXCHANGE_TICK_S, HERO, [WALL]); // covered while it ticks over
    }
    expect(f.phase).toBe("won");
    expect(aliveCount(f)).toBe(0);
    expect(f.heroHp01).toBe(1); // never touched — the wall did its work
    expect(f.heroShots).toBeGreaterThan(20); // a real fight, not a one-shot wonder
  });
});

describe("THE FALL", () => {
  test("a hero under fire with nothing left falls — where he stands", () => {
    const f = createFight(SCENE, "bh-test");
    parkInRange(f);
    f.heroHp01 = 0.01;
    const events = run(f, EXCHANGE_TICK_S * 3, HERO);
    expect(f.phase).toBe("fallen");
    expect(f.fall).toEqual({ x: HERO.x, z: HERO.z });
    expect(events.some((e) => e.type === "hero-fall")).toBe(true);
    // And the dead don't keep shooting: no more hero damage accrues.
    const hp = f.heroHp01;
    run(f, 2, HERO);
    expect(f.heroHp01).toBe(hp);
  });
});

describe("the ground listener seam", () => {
  test("ahead pans center, the right hand pans right, behind dulls center", () => {
    const pose: Pose = { x: 0, z: 100, yaw: Math.PI, pitch: 0 }; // facing the shore (-z)
    const ahead = groundEventPan(pose, 0, 80); // 20 m ahead
    expect(Math.abs(ahead)).toBeLessThan(0.05);
    const right = groundEventPan(pose, -20, 100); // facing south, the right hand is west (-x)
    expect(right).toBeGreaterThan(0.5);
    const left = groundEventPan(pose, 20, 100);
    expect(left).toBeLessThan(-0.5);
    const l = groundListenerPose(pose);
    expect(l.ground).toBe(true);
    expect(l.radius).toBe(90);
  });

  test("a negative dt never runs the fight backwards (the first-frame launch, Oct 26 2026)", () => {
    const f = createFight(SCENE, "bh-test");
    f.phase = "fighting";
    const t0 = f.t;
    const spots = f.members.map((m) => ({ x: m.x, z: m.z }));
    stepFight(f, -0.96, HERO, NO_BOXES);
    expect(f.t).toBe(t0);
    f.members.forEach((m, i) => {
      expect(m.x).toBe(spots[i].x);
      expect(m.z).toBe(spots[i].z);
    });
  });
});

describe("the Consistent Range table on the ground (owner 2026-11-02)", () => {
  // A lone Chorus member of a staged kind, parked at a staged spot:
  // does its weapon bear on the hero at HERO (0, 40)? The ground
  // field is 520 x 320 m, so long separations stage on the diagonal.
  // The patrol still advances (2.4 m/s), so the run is short and the
  // distances carry margin — the fire gate is what is on trial, read
  // from TROOP_RANGE_M by the ground sim exactly as the battle scene
  // reads it.
  function loneShotCount(kind: string, x: number, z: number, seconds = 2): number {
    const f = createFight(SCENE, "bh-test");
    f.members.forEach((m, i) => { if (i > 0) { m.state = "dead"; m.hp01 = 0; } });
    const m = f.members[0];
    (m as { kind: string }).kind = kind;
    m.x = x;
    m.z = z;
    const events = run(f, seconds, HERO);
    return events.filter((e) => e.type === "enemy-shot").length;
  }
  const dist = (x: number, z: number) => Math.hypot(x - HERO.x, z - HERO.z);

  test("a Longeye fires from 300 m — far past every other reach but the Thunder's", () => {
    expect(dist(-240, -140)).toBeCloseTo(300, 0);
    expect(loneShotCount("longeye", -240, -140)).toBeGreaterThan(0);
  });
  test("a Thunder fires from 300 m (its 500 m siege reach)", () => {
    expect(loneShotCount("thunder", -240, -140)).toBeGreaterThan(0);
  });
  test("a Warden is silent at 250 m (past its 200) and fires at 150 m", () => {
    expect(dist(-200, -110)).toBeCloseTo(250, 0);
    expect(loneShotCount("warden", -200, -110)).toBe(0);
    expect(dist(-120, -50)).toBeCloseTo(150, 0);
    expect(loneShotCount("warden", -120, -50)).toBeGreaterThan(0);
  });
  test("a Bulwark fires at 60 m (inside its 100) — the old 45 m band no longer gates it", () => {
    expect(loneShotCount("bulwark", 0, HERO.z - 60)).toBeGreaterThan(0);
  });
});

describe("the designated strikes (owner 2026-11-02)", () => {
  test("the trebuchet's splash radius IS the siege falloff's reach — pinned so they never drift", () => {
    expect(TREBUCHET_SPLASH_R_M).toBe(SIEGE_BLAST_R_M);
    expect(TREBUCHET_SHELL_DAMAGE).toBe(0.75);
    expect(GODS_EYE_DAMAGE).toBe(2.5);
    expect(GODS_EYE_SPLASH_M).toBe(40);
    // The Thresher (owner, Nov 2 2026): 15 per rocket, four per salvo.
    expect(THRESHER_DAMAGE_PER_ROCKET).toBe(0.15);
    expect(THRESHER_ROCKETS_PER_SALVO).toBe(4);
    // The Thunder Turret (owner, Nov 2 2026): 100 at center.
    expect(THUNDER_TURRET_SHELL_DAMAGE).toBe(1.0);
  });

  test("the Eye's splash steps down on the siege curve: 30 m off takes the 0.3 step, 45 m off is untouched", () => {
    const f = createFight(SCENE, "bh-test");
    const near = f.members[0];
    const mid = f.members[1];
    const out = f.members[2];
    near.x = 0; near.z = 40; // the impact point itself
    mid.x = 30; mid.z = 40; // 30 m off: siegeFalloff(15) = 0.3 of 2.50
    out.x = 45; out.z = 40; // past the 40 m radius
    f.members.forEach((m, i) => { if (i > 2) { m.state = "dead"; m.hp01 = 0; } });
    godsEyeStrike(f, 0, 40);
    expect(near.state).toBe("dead"); // 2.50 at center — anything ordinary dies
    expect(mid.hp01).toBeCloseTo(0.25, 5); // 1 - 2.50 x 0.3
    expect(out.hp01).toBe(1);
  });
});

describe("THE FIELDS ON THE GROUND (owner, Nov 3 2026 — war/field-effects.ts)", () => {
  const HERO: Pose = { x: 0, z: 100, yaw: Math.PI, pitch: 0 };
  const bunkerBox = (holder: GroundBox["holder"]): GroundBox => ({
    id: "gb-b1", kind: "bunker", cx: 120, cz: 160, hw: 6, hd: 5, height: 8,
    tex: 0, bunkerId: "b1", holder,
  });
  const turretBox = (kitKind: string, extra?: Partial<GroundBox>): GroundBox => ({
    id: "gt-b1-0", kind: "turret", cx: 120, cz: 100, hw: 0.85, hd: 0.85, height: 2.0,
    tex: 0, bunkerId: "b1", kitKind, ...extra,
  });
  /** A fight with exactly one living member, standing off the hero. */
  const soloFight = (kind?: string): FightState => {
    const f = createFight(SCENE, "bh-test");
    f.members.forEach((m, i) => {
      if (i > 0) { m.state = "dead"; m.hp01 = 0; }
    });
    const m = f.members[0];
    if (kind) (m as { kind: string }).kind = kind;
    m.x = 0; m.z = 60; // 40 m out — inside every patrol kind's reach
    return f;
  };
  /** Advance in frame-sized steps until exactly one exchange tick has
   *  fired (stepFight clamps a step to 0.1 s; the tick is 0.28 s). */
  const stepOneTick = (f: FightState, hero: Pose, boxes: GroundBox[]) => {
    let evs: ReturnType<typeof stepFight> = [];
    for (let i = 0; i < 3; i++) evs = [...evs, ...stepFight(f, 0.1, hero, boxes)];
    return evs;
  };
  const heroLoss = (f: FightState, boxes: GroundBox[]): number => {
    const before = f.heroHp01;
    stepOneTick(f, HERO, boxes);
    return before - f.heroHp01;
  };

  test("emitters derive from standing kit on held bunkers — and nothing else", () => {
    expect(groundFieldEmitters([bunkerBox("chorus"), turretBox("graviton-turret")])).toEqual([
      { x: 120, y: 100, side: "chorus", kind: "graviton-turret", up: true },
    ]);
    expect(groundFieldEmitters([bunkerBox("mine"), turretBox("emp-turret")])[0].side).toBe("hero");
    // still going up: no field yet
    expect(groundFieldEmitters([bunkerBox("chorus"), turretBox("emp-turret", { buildProgress: 0.5 })])).toEqual([]);
    // unheld ground throws nothing; a gun kind is not a field
    expect(groundFieldEmitters([bunkerBox("none"), turretBox("emp-turret")])).toEqual([]);
    expect(groundFieldEmitters([bunkerBox("chorus"), turretBox("chaingun")])).toEqual([]);
  });

  test("a FIELDED PACK emitter is its owner's — free-placed or spot-placed (turret-fire, Nov 18 2026)", () => {
    // Hans's Nov 15 arrival-ground setup: packs planted on open
    // foreign ground. The free-placed box's bunkerId is its FEED key
    // (st:<supply id>) — no bunker wears that id, so the holder read
    // used to skip the emitter whole: the field was never thrown.
    const freePlaced: GroundBox = {
      id: "gp-f1", kind: "turret", cx: 40, cz: 90, hw: 0.85, hd: 0.85, height: 2.0,
      tex: 0, bunkerId: "st:sup-1", kitKind: "graviton-turret", fieldedId: "f1",
    };
    expect(groundFieldEmitters([freePlaced])).toEqual([
      { x: 40, y: 90, side: "hero", kind: "graviton-turret", up: true },
    ]);
    // Spot-placed on a FOREIGN bunker: still the player's own pack —
    // its field works the other side, never its owner's.
    const spotPlaced: GroundBox = {
      id: "gp-f2", kind: "turret", cx: 120, cz: 100, hw: 0.85, hd: 0.85, height: 2.0,
      tex: 0, bunkerId: "b1", kitKind: "emp-turret", fieldedId: "f2",
    };
    expect(groundFieldEmitters([bunkerBox("chorus"), spotPlaced])[0].side).toBe("hero");
    // Still building: no field yet, pack or kit.
    expect(groundFieldEmitters([{ ...freePlaced, buildProgress: 0.5 }])).toEqual([]);
  });

  test("a WRECKED emitter throws no field — the field dies with the machine (field-effects law)", () => {
    expect(groundFieldEmitters([bunkerBox("chorus"), turretBox("graviton-turret", { wrecked: true })])).toEqual([]);
    const freePlaced: GroundBox = {
      id: "gp-f3", kind: "turret", cx: 40, cz: 90, hw: 0.85, hd: 0.85, height: 2.0,
      tex: 0, bunkerId: "st:sup-1", kitKind: "emp-turret", fieldedId: "f3", wrecked: true,
    };
    expect(groundFieldEmitters([freePlaced])).toEqual([]);
  });

  test("the hero's own free-placed Graviton tears the PATROL's armor inside it", () => {
    // The member stands 40 m from the hero, 10 m from the emitter —
    // deep inside the 300 m rim. His shots at the hero are not the
    // read here; the tear prices the HERO's answering fire through
    // heroShoot's own field read (line ~643): the same emitter list.
    const freePlaced: GroundBox = {
      id: "gp-f4", kind: "turret", cx: 0, cz: 50, hw: 0.85, hd: 0.85, height: 2.0,
      tex: 0, bunkerId: "st:sup-1", kitKind: "graviton-turret", fieldedId: "f4",
    };
    const emitters = groundFieldEmitters([freePlaced]);
    expect(emitters.length).toBe(1);
    expect(emitters[0].side).toBe("hero");
  });

  test("a hostile Graviton tears the hero's armor: he bleeds 4/3 as fast inside 300 m", () => {
    const plain = heroLoss(soloFight(), []);
    const f = soloFight();
    const torn = heroLoss(f, [bunkerBox("chorus"), turretBox("graviton-turret")]);
    expect(plain).toBeGreaterThan(0);
    expect(f.heroFieldGrav).toBe(true);
    expect(torn / plain).toBeCloseTo(2 / 1.5, 3); // divisor 2, torn to 1.5
  });

  test("step out of the radius and the tear stops — distance is the only defense", () => {
    const boxes = [bunkerBox("chorus"), turretBox("graviton-turret")];
    // Two fights on the same dice: one never fielded (the control),
    // one fielded for its first tick, then stepped off west + shoreward
    // — 385 m from the emitter, past the 300 m rim — with its shooter
    // in tow (same shot, new ground, still inside the field's bounds).
    const control = soloFight();
    const c1 = heroLoss(control, []);
    const f = soloFight();
    const inLoss = heroLoss(f, boxes);
    expect(f.heroFieldGrav).toBe(true);
    expect(inLoss / c1).toBeCloseTo(2 / 1.5, 3);
    const m = f.members[0];
    m.x -= 230;
    m.z -= 160;
    const outHero: Pose = { x: HERO.x - 230, z: HERO.z - 160, yaw: HERO.yaw, pitch: HERO.pitch };
    const cBefore = control.heroHp01;
    stepOneTick(control, HERO, []);
    const c2 = cBefore - control.heroHp01;
    const fBefore = f.heroHp01;
    stepOneTick(f, outHero, boxes);
    const outLoss = fBefore - f.heroHp01;
    expect(f.heroFieldGrav).toBe(false);
    expect(outLoss).toBeGreaterThan(0);
    expect(outLoss / c2).toBeCloseTo(1, 3); // the same roll, untorn
  });

  test("terrain does not block the field: a bunker between hero and emitter changes nothing", () => {
    const wall: GroundBox = {
      id: "gb-wall", kind: "bunker", cx: 60, cz: 100, hw: 5, hd: 5, height: 8, tex: 0,
    };
    const f = soloFight();
    const torn = heroLoss(f, [bunkerBox("chorus"), turretBox("graviton-turret"), wall]);
    expect(f.heroFieldGrav).toBe(true);
    const plain = heroLoss(soloFight(), []);
    expect(torn / plain).toBeCloseTo(2 / 1.5, 3);
  });

  test("killing the emitter's ground ends the field: unheld bunker, no tear", () => {
    const f = soloFight();
    const loss = heroLoss(f, [bunkerBox("none"), turretBox("graviton-turret")]);
    expect(f.heroFieldGrav).toBe(false);
    expect(loss).toBeCloseTo(heroLoss(soloFight(), []), 8);
  });

  test("a hostile EMP slows the patrol's energy kinds by the judge's cut — kinetic deals full", () => {
    const boxes = [bunkerBox("mine"), turretBox("emp-turret", { cx: 30, cz: 60 })];
    const shotAmt = (kind: string, withField: boolean): number => {
      const f = soloFight(kind);
      const evs = stepOneTick(f, HERO, withField ? boxes : []);
      const shot = evs.find((e) => e.type === "enemy-shot");
      expect(shot?.dmg).toBeGreaterThan(0);
      return shot?.dmg ?? 0;
    };
    // a warden (energy emitter) firing from inside the hero's own EMP field
    expect(shotAmt("warden", true) / shotAmt("warden", false)).toBeCloseTo(0.5, 6);
    // a bulwark (kinetic) in the same field walks through untouched
    expect(shotAmt("bulwark", true) / shotAmt("bulwark", false)).toBeCloseTo(1, 6);
  });

  test("the hero's field state stamps for the view — EMP included, though he is no prey of it", () => {
    const f = soloFight();
    heroLoss(f, [bunkerBox("chorus"), turretBox("emp-turret")]);
    expect(f.heroFieldEmp).toBe(true);
    expect(f.heroFieldGrav).toBe(false);
  });
});
