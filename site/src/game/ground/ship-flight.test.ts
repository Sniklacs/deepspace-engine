// ship-flight.test.ts — the Nov 5 ruling, pinned line by line:
// altitude is safety bought with uselessness (fire resolves only at
// or below ground-gun reach, and ground fire reaches the ship only
// there too); ship guns burn Aegis before hull and can NEVER execute
// in one shot (the per-shot fraction cap, against a full Warmonger's
// 3.00 soak and against a wounded one); the landing is telegraphed
// and mass at touchdown crushes through the Aegis — but only inside
// the circle, only at touchdown, and an aborted descent crushes
// nobody. Pilot skill measurably moves handling, gunnery and pace.
import { describe, expect, test } from "bun:test";
import {
  LANDING_WARN_S,
  SHIP_BANK_MAX_RAD,
  SHIP_CRUSH_RADIUS_M,
  SHIP_EFFECTIVE_CEILING_M,
  SHIP_GUN_DMG,
  SHIP_GUN_MAX_SHOT_FRAC,
  SHIP_LIFTOFF_SPEED_MS,
  SHIP_PITCH_MAX_RAD,
  SHIP_TOP_SPEED_MS,
  abortLanding,
  beginLanding,
  clearShipSpot,
  createShip,
  resolveTouchdown,
  shipBlockedAt,
  shipFireAtFigure,
  shipGunRefusal,
  shipInGroundFight,
  shipShadow,
  shipTakeHit,
  stepShip,
  takeOff,
  type ShipState,
} from "./ship-flight";
import { pilotGunneryMul, pilotHandlingMul, pilotSpeedMul } from "../pilot-skills";
import { aegisEntryPool } from "../war/troop-xp";
import { WARMONGER_RANK } from "../war/troop-ranks";
import type { GroundFigure } from "./vehicles";
import type { GroundBox } from "./ground-model";

const L1 = { level: 1, handling: pilotHandlingMul(1), gunnery: pilotGunneryMul(1), speed: pilotSpeedMul(1) };
const L10 = { level: 10, handling: pilotHandlingMul(10), gunnery: pilotGunneryMul(10), speed: pilotSpeedMul(10) };

function flyingAt(altitudeM: number): ShipState {
  const s = createShip(0, 0, 0, "hero-1");
  takeOff(s);
  s.altitudeM = altitudeM;
  return s;
}

function warmonger(entryHp = 1): GroundFigure & { entrySoak: number } {
  const pool = aegisEntryPool(WARMONGER_RANK, entryHp);
  return {
    id: "w",
    x: 0,
    z: 10,
    hp01: entryHp,
    warmonger: true,
    aegis01: pool,
    entrySoak: entryHp + pool,
  };
}

describe("the altitude law", () => {
  test("above ground-gun reach, her fire cannot resolve the ground", () => {
    const s = flyingAt(SHIP_EFFECTIVE_CEILING_M + 30);
    const w = warmonger();
    const r = shipFireAtFigure(s, w, L1, 0.1);
    expect(r.fired).toBe(false);
    expect((r.reason ?? "").includes("Too high")).toBe(true);
    expect(w.hp01).toBe(1);
    expect(w.aegis01).toBe(2);
    expect(shipInGroundFight(s)).toBe(false);
  });

  test("at the ceiling exactly, she is in the fight — both ways", () => {
    const s = flyingAt(SHIP_EFFECTIVE_CEILING_M);
    expect(shipInGroundFight(s)).toBe(true);
    const w = warmonger();
    expect(shipFireAtFigure(s, w, L1, 0.1).fired).toBe(true);
    // And the ground's fire reaches her back.
    expect(shipTakeHit(s, 0.1).down).toBe(false);
    expect(s.hull01).toBeCloseTo(0.9, 6);
  });

  test("ground fire cannot touch her above the ceiling — safety, priced in uselessness", () => {
    const s = flyingAt(90);
    shipTakeHit(s, 0.5);
    expect(s.hull01).toBe(1);
  });

  test("a parked ship is nobody's target and fires nothing", () => {
    const s = createShip(0, 0, 0, "hero-1");
    expect(shipInGroundFight(s)).toBe(false);
    expect(shipFireAtFigure(s, warmonger(), L1, 0.1).fired).toBe(false);
  });
});

describe("ship guns vs a Warmonger — Aegis-first, never an execution", () => {
  test("the pool burns before the hull, through the game's own absorb", () => {
    const s = flyingAt(30);
    const w = warmonger();
    const r = shipFireAtFigure(s, w, L1, 0.1);
    expect(r.hit).toBe(true);
    expect(w.aegis01).toBeCloseTo(2 - SHIP_GUN_DMG, 6);
    expect(w.hp01).toBe(1);
    expect(r.event?.aegisDmg).toBeCloseTo(SHIP_GUN_DMG, 6);
    expect(r.event?.dmg).toBe(0);
  });

  test("ONE SHOT NEVER KILLS: not a full Warmonger, not a wounded one, not at max gunnery", () => {
    for (const pilot of [L1, L10]) {
      for (const entry of [1, 0.5, 0.2]) {
        const s = flyingAt(20);
        const w = warmonger(entry);
        shipFireAtFigure(s, w, pilot, 0.1);
        expect(w.hp01).toBeGreaterThan(0);
        expect(w.dead ?? false).toBe(false);
        // The cap held: total soak lost is at most the named fraction
        // of ENTRY soak.
        const lost = w.entrySoak - (w.hp01 + (w.aegis01 ?? 0));
        expect(lost <= w.entrySoak * SHIP_GUN_MAX_SHOT_FRAC + 1e-9).toBe(true);
      }
    }
  });

  test("but SUSTAINED fire kills him: the pool spends, then the hull, then he falls", () => {
    const s = flyingAt(25);
    // This pin judges DAMAGE math, not logistics: she flies with a
    // deep feed aboard (the feed's own law is pinned in its suite —
    // since the feed landed, a factory load of 250 honestly runs
    // dry at 50 shots, before this kill completes).
    s.feedSupplies = 100_000;
    const w = warmonger();
    let shots = 0;
    while (!w.dead && shots < 400) {
      s.gunCooldownS = 0;
      shipFireAtFigure(s, w, L1, 0.1);
      shots++;
    }
    expect(w.dead).toBe(true);
    // ~3.00 soak at 0.045/round ≈ 67 rounds — an execution this is not.
    expect(shots).toBeGreaterThan(50);
  });

  test("the ship's guns eat too (owner correction, Nov 9 2026): dry feed → NO FEED, zero shots", () => {
    const s = flyingAt(25);
    s.feedSupplies = 4; // one short of a shot
    const w = warmonger();
    const r = shipFireAtFigure(s, w, L1, 0.1);
    expect(r.fired).toBe(false);
    expect(r.reason).toContain("NO FEED");
    expect(w.hp01).toBe(1);
    expect(s.feedSupplies).toBe(4); // a refusal never debits
    // A landed shot AND a miss both eat — the round left the gun.
    s.feedSupplies = 10;
    expect(shipFireAtFigure(s, w, L1, 0.1).fired).toBe(true);
    expect(s.feedSupplies).toBe(5);
    s.gunCooldownS = 0;
    expect(shipFireAtFigure(s, w, L1, 0.99).hit).toBe(false);
    expect(s.feedSupplies).toBe(0);
  });

  test("press-time refusal: a parked ship's guns cannot bear (shipGunRefusal)", () => {
    const s = createShip(0, 0, 0, "p"); // parked
    expect(shipGunRefusal(s)).toBe("She's not flying.");
    s.mode = "flying";
    s.altitudeM = 25;
    expect(shipGunRefusal(s)).toBeNull();
  });

  test("a miss is a miss: the round flies, nothing lands", () => {
    const s = flyingAt(25);
    const w = warmonger();
    const r = shipFireAtFigure(s, w, L1, 0.99);
    expect(r.fired).toBe(true);
    expect(r.hit).toBe(false);
    expect(w.aegis01).toBe(2);
  });

  test("an ordinary hero takes the spill straight to hull (no pool to burn)", () => {
    const s = flyingAt(25);
    const f: GroundFigure & { entrySoak: number } = { id: "h", x: 0, z: 5, hp01: 1, entrySoak: 1 };
    shipFireAtFigure(s, f, L1, 0.1);
    expect(f.hp01).toBeCloseTo(1 - SHIP_GUN_DMG, 6);
  });
});

describe("the telegraphed landing — mass, by choice", () => {
  test("the descent carries its full warning before touchdown can be resolved", () => {
    const s = flyingAt(40);
    expect(beginLanding(s).ok).toBe(true);
    expect(s.mode).toBe("landing");
    expect(s.landingT).toBe(LANDING_WARN_S);
    expect(shipShadow(s)?.landing).toBe(true);
  });

  test("touchdown crushes THROUGH the Aegis — hull and pool spent whole — inside the circle", () => {
    const s = flyingAt(2);
    beginLanding(s);
    s.altitudeM = 0;
    const w = warmonger();
    w.x = s.x + SHIP_CRUSH_RADIUS_M - 1;
    w.z = s.z;
    const events = resolveTouchdown(s, [w]);
    expect(events).toEqual([{ type: "crushed", id: "w" }]);
    expect(w.hp01).toBe(0);
    expect(w.aegis01).toBe(0);
    expect(w.dead).toBe(true);
    expect(s.mode).toBe("parked");
  });

  test("the man who READ THE SHADOW AND MOVED lives: the verdict reads touchdown positions", () => {
    const s = flyingAt(2);
    beginLanding(s);
    const w = warmonger();
    w.x = s.x + 1; // under her when the warning sounded…
    w.z = s.z;
    w.x = s.x + SHIP_CRUSH_RADIUS_M + 5; // …gone before she arrived
    s.altitudeM = 0;
    expect(resolveTouchdown(s, [w]).length).toBe(0);
    expect(w.hp01).toBe(1);
    expect(w.aegis01).toBe(2);
  });

  test("an aborted descent crushes nobody and returns her to flight", () => {
    const s = flyingAt(30);
    beginLanding(s);
    expect(abortLanding(s).ok).toBe(true);
    expect(s.mode).toBe("flying");
    const w = warmonger();
    w.x = s.x;
    w.z = s.z;
    expect(resolveTouchdown(s, [w]).length).toBe(0);
    expect(w.hp01).toBe(1);
  });

  test("the shadow grows as she sinks — the visible half of the warning", () => {
    const high = flyingAt(110);
    const low = flyingAt(10);
    expect(shipShadow(low)!.radiusM).toBeGreaterThan(shipShadow(high)!.radiusM);
    expect(shipShadow(createShip(0, 0, 0, "h"))).toBeNull(); // parked: no shadow owed
  });
});

describe("the pilot clause — skill moves the ship", () => {
  test("gunnery: a master pilot's rounds land harder, inside the same cap", () => {
    const mk = () => warmonger();
    const a = flyingAt(25);
    const wa = mk();
    shipFireAtFigure(a, wa, L1, 0.1);
    const b = flyingAt(25);
    const wb = mk();
    shipFireAtFigure(b, wb, L10, 0.1);
    expect(2 - (wb.aegis01 ?? 0)).toBeGreaterThan(2 - (wa.aegis01 ?? 0));
  });

  test("speed: the master's ship is faster at full throttle", () => {
    const run = (pilot: typeof L1) => {
      const s = flyingAt(60);
      const dt = 1 / 60;
      for (let t = 0; t < 8; t += dt) stepShip(s, { throttle: 1, pitch: 0, roll: 0 }, dt, pilot);
      return s.speed;
    };
    expect(run(L10)).toBeGreaterThan(run(L1));
    expect(run(L1)).toBeGreaterThan(SHIP_TOP_SPEED_MS * 0.9);
  });

  test("handling: the master's ship banks deeper sooner and turns harder (the jet mapping)", () => {
    // Re-derived for the jet model (Nov 10 2026): handling now bends
    // pitch/roll/turn response — a held roll builds the master's
    // bank faster, and the bank is what turns her.
    const turn = (pilot: typeof L1) => {
      const s = flyingAt(60);
      s.speed = SHIP_TOP_SPEED_MS;
      const dt = 1 / 60;
      for (let t = 0; t < 1; t += dt) stepShip(s, { throttle: 1, pitch: 0, roll: 1 }, dt, pilot);
      return s.heading;
    };
    expect(turn(L10)).toBeGreaterThan(turn(L1));
    expect(turn(L1)).toBeGreaterThan(0);
  });

  test("a gentle flown descent parks her — no crush, no telegraph owed", () => {
    const s = flyingAt(6);
    const dt = 1 / 60;
    for (let t = 0; t < 3 && s.mode === "flying"; t += dt) {
      stepShip(s, { throttle: 0, pitch: -1, roll: 0 }, dt, L1);
    }
    expect(s.mode).toBe("parked");
    expect(s.altitudeM).toBe(0);
  });

  test("takeoff refuses a wreck and a flying ship", () => {
    const down = createShip(0, 0, 0, "h");
    down.mode = "down";
    expect(takeOff(down).ok).toBe(false);
    const up = flyingAt(10);
    expect(takeOff(up).ok).toBe(false);
  });
});

describe("THE JET STICK (owner, Nov 10 2026) — flight through the nose", () => {
  const dt = 1 / 60;
  const hold = (s: ShipState, input: { throttle: number; pitch: number; roll: number; powered?: boolean }, seconds: number, pilot = L1) => {
    for (let t = 0; t < seconds; t += dt) stepShip(s, input, dt, pilot);
  };

  test("takeoff is a ROLL, not a pop: she stays on the ground until airspeed + nose say go", () => {
    const s = createShip(0, 0, 0, "hero-1");
    takeOff(s);
    // Pull with no throttle: the fans do NOT lift her off the ground.
    hold(s, { throttle: 0, pitch: 1, roll: 0 }, 1.5);
    expect(s.altitudeM).toBe(0);
    // Throttle up, nose up: she rolls, then leaves the ground.
    let rolledBelowLiftoff = false;
    for (let t = 0; t < 3 && s.altitudeM === 0; t += dt) {
      stepShip(s, { throttle: 1, pitch: 1, roll: 0 }, dt, L1);
      if (s.speed > 2 && s.speed < SHIP_LIFTOFF_SPEED_MS) rolledBelowLiftoff = true;
    }
    expect(rolledBelowLiftoff).toBe(true);
    expect(s.altitudeM).toBeGreaterThan(0);
    hold(s, { throttle: 1, pitch: 1, roll: 0 }, 2);
    expect(s.altitudeM).toBeGreaterThan(5);
    expect(s.speed).toBeGreaterThan(20);
  });

  test("the stick flies the attitude: pull raises the nose toward max pitch, roll banks her", () => {
    const s = flyingAt(80);
    hold(s, { throttle: 0, pitch: 1, roll: 0 }, 1);
    expect(s.pitch ?? 0).toBeGreaterThan(SHIP_PITCH_MAX_RAD * 0.6);
    hold(s, { throttle: 0, pitch: 0, roll: 1 }, 1);
    expect(s.bank ?? 0).toBeGreaterThan(SHIP_BANK_MAX_RAD * 0.6);
    // Release the stick and she settles back toward level.
    const p = s.pitch ?? 0;
    const b = s.bank ?? 0;
    hold(s, { throttle: 0, pitch: 0, roll: 0 }, 1);
    expect(Math.abs(s.pitch ?? 0)).toBeLessThan(Math.abs(p));
    expect(Math.abs(s.bank ?? 0)).toBeLessThan(Math.abs(b));
  });

  test("level pitch at speed is level flight; nose down at speed is a dive", () => {
    const s = flyingAt(100);
    s.speed = SHIP_TOP_SPEED_MS;
    hold(s, { throttle: 1, pitch: 0, roll: 0 }, 2);
    expect(Math.abs(s.altitudeM - 100)).toBeLessThan(0.5);
    hold(s, { throttle: 1, pitch: -1, roll: 0 }, 1);
    expect(s.altitudeM).toBeLessThan(95);
  });

  test("THE BANKED TURN: a held bank swings the heading, and the other bank swings her back", () => {
    const s = flyingAt(80);
    s.speed = SHIP_TOP_SPEED_MS;
    const h0 = s.heading;
    hold(s, { throttle: 1, pitch: 0, roll: 1 }, 1);
    const turned = s.heading - h0;
    expect(turned).toBeGreaterThan(0.8); // a real turn, measured — not a nudge
    hold(s, { throttle: 1, pitch: 0, roll: -1 }, 2);
    expect(s.heading - h0).toBeLessThan(turned - 0.8);
  });

  test("VTOL work at a standstill: she hovers hands-off, and the stick alone raises and lowers her", () => {
    const s = flyingAt(120);
    hold(s, { throttle: 0, pitch: 0, roll: 0 }, 2);
    expect(Math.abs(s.altitudeM - 120)).toBeLessThan(0.5); // hover — mining can be worked
    hold(s, { throttle: 0, pitch: 1, roll: 0 }, 1);
    expect(s.altitudeM).toBeGreaterThan(125); // the fans answer the pull
    hold(s, { throttle: 0, pitch: -1, roll: 0 }, 1.5);
    expect(s.altitudeM).toBeLessThan(120); // and the push lowers her again
  });

  test("stick X yaws her at VTOL speeds — slow work can still point the nose", () => {
    const s = flyingAt(120);
    hold(s, { throttle: 0, pitch: 0, roll: 1 }, 0.5);
    expect(Math.abs(s.heading)).toBeGreaterThan(0.2);
  });

  test("THE DRY SHIP comes down: no fans, fading authority, the standing descent", () => {
    const s = flyingAt(100);
    s.speed = 30;
    hold(s, { throttle: 0, pitch: 1, roll: 0, powered: false }, 3);
    expect(s.altitudeM).toBeLessThan(85);
    expect(s.pitch ?? 0).toBeLessThan(0.1); // the nose gave up and settled down
    // And she reaches the ground parked, not wrecked — a powerless
    // set-down is still a set-down (the crush belongs to the
    // landing procedure alone).
    hold(s, { throttle: 0, pitch: 0, roll: 0, powered: false }, 30);
    expect(s.mode).toBe("parked");
    expect(s.altitudeM).toBe(0);
  });

  test("landing mode kills the stick: attitude settles, the committed sink rules", () => {
    const s = flyingAt(40);
    s.pitch = 0.8;
    s.bank = 1.0;
    beginLanding(s);
    hold(s, { throttle: 1, pitch: 1, roll: 1 }, 1);
    expect(Math.abs(s.pitch ?? 0)).toBeLessThan(0.2);
    expect(Math.abs(s.bank ?? 0)).toBeLessThan(0.25);
    expect(s.altitudeM).toBeLessThan(40); // she sank on the contract, stick or no stick
    expect(s.mode).toBe("landing");
  });
});

describe("the park — honest ground (Nov 6 2026 mop-up)", () => {
  // The command center the home ground stands around — the same
  // rect that hard-pinned the buggy's old door park.
  const HQ: GroundBox = { id: "hq", kind: "command", cx: 0, cz: 130, hw: 8, hd: 5, height: 6, tex: 0 };
  const boxes = [HQ];

  test("the footprint read: the rect is blocked, open ground is not", () => {
    expect(shipBlockedAt(0, 130, boxes)).toBe(true); // dead center
    expect(shipBlockedAt(-9, 128.6, boxes)).toBe(true); // the ship's old door park
    expect(shipBlockedAt(13.9, 130, boxes)).toBe(true); // just inside hw + footprint
    expect(shipBlockedAt(14.1, 130, boxes)).toBe(false); // just outside it
    expect(shipBlockedAt(40, 90, boxes)).toBe(false);
  });

  test("clear ground returns EXACTLY itself", () => {
    expect(clearShipSpot(40, 90, boxes)).toEqual({ x: 40, z: 90 });
    expect(clearShipSpot(-30, 128.6, boxes)).toEqual({ x: -30, z: 128.6 });
    expect(clearShipSpot(0, 130, [])).toEqual({ x: 0, z: 130 }); // no boxes, no opinion
  });

  test("a blocked spot settles at the nearest clear ground", () => {
    const c = clearShipSpot(0, 130, boxes);
    expect(shipBlockedAt(c.x, c.z, boxes)).toBe(false);
    // The blocked band runs |x| < 14, |z − 130| < 11 — the nearest
    // honest ground is one short hop out, never across the field.
    expect(Math.hypot(c.x, c.z - 130) <= 14).toBe(true);
  });

  test("low rock is settled over; a tall rock blocks — the buggy's own read", () => {
    const low: GroundBox = { id: "r", kind: "rock", cx: 0, cz: 0, hw: 2, hd: 2, height: 0.4, tex: 5 };
    expect(shipBlockedAt(0, 0, [low])).toBe(false); // under ROCK_STEP_OVER_M
    const tall: GroundBox = { ...low, height: 3 };
    expect(shipBlockedAt(0, 0, [tall])).toBe(true);
  });

  /** The view's exact landing sequence: clear at the commitment,
   *  step the descent, clear again at the settle, then the verdict. */
  function landLikeTheView(s: ShipState) {
    const c = clearShipSpot(s.x, s.z, boxes);
    s.x = c.x;
    s.z = c.z;
    expect(beginLanding(s).ok).toBe(true);
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 10 && s.altitudeM > 0; i++) {
      stepShip(s, { throttle: 0, pitch: 0, roll: 0 }, dt, L1);
    }
    const t = clearShipSpot(s.x, s.z, boxes);
    s.x = t.x;
    s.z = t.z;
  }

  test("a landing aimed into the rect settles clear — and the crush reads the settled spot", () => {
    const s = createShip(2, 128, 0, "hero-1");
    takeOff(s);
    s.altitudeM = 12;
    landLikeTheView(s);
    expect(shipBlockedAt(s.x, s.z, boxes)).toBe(false);
    const onSpot: GroundFigure = { id: "a", x: s.x, z: s.z, hp01: 1, dead: false };
    const evs = resolveTouchdown(s, [onSpot]);
    expect(s.mode).toBe("parked");
    expect(evs).toEqual([{ type: "crushed", id: "a" }]);
  });

  test("a landing aimed at clear ground settles EXACTLY there", () => {
    const s = createShip(40, 90, 0, "hero-1");
    takeOff(s);
    s.altitudeM = 12;
    landLikeTheView(s);
    resolveTouchdown(s, []);
    expect(s.mode).toBe("parked");
    expect(s.x).toBe(40);
    expect(s.z).toBe(90);
  });
});

describe("THE LADDER AT THE HELM (raid kit, Nov 12 2026)", () => {
  test("hitFactor scales the ship gun's hit line: the same roll lands still, misses priced", () => {
    // Roll 0.5 beats the flat 0.8 line — a hit at factor 1.
    const s1 = flyingAt(30);
    const w1 = warmonger();
    expect(shipFireAtFigure(s1, w1, L1, 0.5).hit).toBe(true);
    // At factor 0.5 the line drops to 0.4 — the same roll misses.
    // The shot still FIRES (the feed is spent); the mover beat it.
    const s2 = flyingAt(30);
    const w2 = warmonger();
    const r = shipFireAtFigure(s2, w2, L1, 0.5, 0.5);
    expect(r.fired).toBe(true);
    expect(r.hit).toBe(false);
    expect(w2.hp01).toBe(1);
    expect(w2.aegis01).toBe(2);
  });
});
