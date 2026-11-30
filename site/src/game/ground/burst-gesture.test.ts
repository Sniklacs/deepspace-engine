// burst-gesture.test.ts — the swipe discriminator, proven against
// the traces it must NEVER misread (owner's honesty gate, Oct 27
// 2026): a burst that triggers while a man is steering or aiming
// is a defect, because the pool it spends is a combat resource.
//
// The battery is parameterized families, not anecdotes:
//   STEERING — throws that stay down, wanders, creeps, nudges.
//   COMBAT   — aim snaps that end in a hold, aim tracking, strafe
//              flicks, diagonal throws, tap storms, panic slams
//              that end held. (The look pointer and the FIRE pad
//              never reach the classifier in the live view — these
//              traces prove the classifier would refuse their
//              shapes even if it were fed them.)
//   NEAR-MISS — flicks that fail exactly one gate: too slow, too
//              short, too diagonal, or thrown stale.
//   FLICKS   — the real command, clean and after long steering.
// And a randomized sweep across the same envelopes (deterministic
// LCG, so a failure reproduces to the trace).
//
// Where a family is bounded (aim tracking amplitude), the bound is
// the realistic envelope for that motion ON THE STICK — aiming
// itself lives on the other pointer. One honest limit, recorded:
// a flick thrown seamlessly out of a long same-direction drift is
// read as steering. The zero-misfire bar chooses that failure mode
// deliberately — a missed burst costs a second swipe; a misfired
// burst spends a combat resource uninvited.
import { describe, expect, test } from "bun:test";
import {
  BurstFlickTracker,
  classifyFlick,
  type FlickSample,
} from "./burst-gesture";

// ---------- trace building ------------------------------------------------

let lcgState = 123456789;
function rnd(): number {
  lcgState = (Math.imul(lcgState, 1103515245) + 12345) & 0x7fffffff;
  return lcgState / 0x7fffffff;
}
function rr(lo: number, hi: number): number {
  return lo + rnd() * (hi - lo);
}

class Trace {
  pts: FlickSample[] = [];
  private t = 0;
  private x: number;
  private y: number;
  constructor(x = 200, y = 400) {
    this.x = x;
    this.y = y;
    this.pts.push({ t: 0, x, y });
  }
  /** Straight-line travel over durMs, sampled every ~16 ms. */
  move(dx: number, dy: number, durMs: number, stepMs = 16): this {
    const steps = Math.max(1, Math.round(durMs / stepMs));
    for (let i = 1; i <= steps; i++) {
      this.t += durMs / steps;
      this.pts.push({
        t: this.t,
        x: this.x + (dx * i) / steps,
        y: this.y + (dy * i) / steps,
      });
    }
    this.x += dx;
    this.y += dy;
    return this;
  }
  /** Stillness with thumb-on-glass jitter (≤ amp px per sample). */
  hold(durMs: number, amp = 2): this {
    const step = 33;
    for (let t = step; t <= durMs; t += step) {
      this.pts.push({
        t: this.t + t,
        x: this.x + (rnd() * 2 - 1) * amp,
        y: this.y + (rnd() * 2 - 1) * amp,
      });
    }
    this.t += durMs;
    return this;
  }
  /** Sinusoidal vertical tracking (the aim family), with drift. */
  track(durMs: number, ampPx: number, hz: number, driftX = 30): this {
    const step = 16;
    const y0 = this.y;
    const x0 = this.x;
    for (let t = step; t <= durMs; t += step) {
      this.pts.push({
        t: this.t + t,
        x: x0 + (driftX * t) / durMs,
        y: y0 + Math.sin((2 * Math.PI * hz * t) / 1000) * ampPx,
      });
    }
    this.t += durMs;
    return this;
  }
  build(): FlickSample[] {
    return this.pts;
  }
}

// ---------- the families ---------------------------------------------------

function steerHold(): FlickSample[] {
  // throw the stick hard — then KEEP STEERING (the thumb stays down)
  return new Trace()
    .move(rr(-15, 15), -rr(70, 100), rr(90, 160))
    .hold(rr(400, 3000))
    .build();
}
function steerHoldBack(): FlickSample[] {
  return new Trace()
    .move(rr(-15, 15), rr(70, 100), rr(90, 160))
    .hold(rr(400, 3000))
    .build();
}
function steerWander(): FlickSample[] {
  const tr = new Trace();
  const legs = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < legs; i++) {
    // steering legs: real travel, human speed (≤ ~300 px/s)
    tr.move(rr(-60, 60), rr(-55, 55), rr(300, 700));
  }
  return tr.hold(rr(50, 400)).build();
}
function steerCreep(): FlickSample[] {
  return new Trace().move(rr(-20, 20), rr(60, 120) * (rnd() < 0.5 ? -1 : 1), rr(700, 2000)).build();
}
function nudgeTap(): FlickSample[] {
  return new Trace().move(rr(-12, 12), rr(-12, 12), rr(40, 120)).build();
}
function aimSnapHold(): FlickSample[] {
  // a look-shaped snap: fast vertical travel, then the aim HELD
  return new Trace(600, 300)
    .move(rr(-10, 10), -rr(70, 110), rr(60, 120))
    .hold(rr(300, 1200))
    .build();
}
function aimTrack(): FlickSample[] {
  return new Trace(600, 300).track(rr(1500, 3000), rr(10, 28), rr(0.5, 1.25)).build();
}
function strafeFlick(): FlickSample[] {
  const dir = rnd() < 0.5 ? -1 : 1;
  return new Trace()
    .move(dir * rr(70, 130), rr(-12, 12), rr(70, 180))
    .build();
}
function diagonalThrow(): FlickSample[] {
  const d = rr(80, 120);
  const s = rnd() < 0.5 ? -1 : 1;
  return new Trace().move(d * 0.707 * s, d * 0.707 * (rnd() < 0.5 ? -1 : 1), rr(100, 160)).build();
}
function tapStorm(): FlickSample[] {
  return new Trace().move(rr(-16, 16), rr(-16, 16), rr(40, 90)).build();
}
function panicSlamsHeld(): FlickSample[] {
  return new Trace()
    .move(0, -90, 110)
    .move(0, 120, 130)
    .move(0, -100, 120)
    .hold(rr(350, 900))
    .build();
}

// near-misses: exactly one gate fails
function missSlow(): FlickSample[] {
  // 90 px of clean vertical — at walking-thumb speed (281 px/s)
  return new Trace().move(0, -90, 320).build();
}
function missShort(): FlickSample[] {
  // sprinter speed — 40 px of it (under the distance floor)
  return new Trace().move(0, -40, 80).build();
}
function missDiagonal(): FlickSample[] {
  // fast and far, but 80:50 — a throw, not a swipe
  return new Trace().move(50, -80, 130).build();
}
function missStale(): FlickSample[] {
  // a perfect flick — thrown 250 ms before the thumb lifts
  return new Trace().move(0, -80, 120).hold(250, 0).build();
}

// the command itself — a flick is thrown at flick speed: the
// generator picks a velocity (480–1150 px/s, the band a thumb
// actually throws in) and derives the duration from the distance,
// so every trace in the family is a genuine member of it.
function flickTrace(dySigned: number): FlickSample[] {
  const vy = rr(480, 1150);
  const dur = (Math.abs(dySigned) / vy) * 1000;
  return new Trace().move(rr(-15, 15), dySigned, dur).build();
}
function flickUp(): FlickSample[] {
  return flickTrace(-rr(60, 130));
}
function flickDown(): FlickSample[] {
  return flickTrace(rr(60, 130));
}
function flickAfterSteer(up: boolean): FlickSample[] {
  const tr = new Trace();
  const legs = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < legs; i++) tr.move(rr(-50, 50), rr(-45, 45), rr(250, 500));
  // the thumb re-grips (a breath of settle), then throws and lifts
  tr.move(0, up ? 6 : -6, 40);
  const dy = (up ? -1 : 1) * rr(60, 110);
  return tr.move(rr(-12, 12), dy, (Math.abs(dy) / rr(480, 1150)) * 1000).build();
}
function flickEdgeMin(): FlickSample[] {
  // just over every gate: 58 px at 414 px/s, dead vertical
  return new Trace().move(0, -58, 140).build();
}
function flickWobble(): FlickSample[] {
  // a real thumb: the run stutters inside the noise band on the way
  const tr = new Trace();
  tr.move(4, -22, 50).move(-3, -2, 30).move(5, -38, 70).move(-4, -18, 40);
  return tr.build();
}

// ---------- the battery ------------------------------------------------------

const HOSTILE: Array<[string, () => FlickSample[]]> = [
  ["steering throw, held", steerHold],
  ["steering throw back, held", steerHoldBack],
  ["steering wander", steerWander],
  ["slow steering creep", steerCreep],
  ["nudge tap", nudgeTap],
  ["aim snap, held", aimSnapHold],
  ["aim tracking", aimTrack],
  ["strafe flick (horizontal)", strafeFlick],
  ["diagonal throw", diagonalThrow],
  ["tap storm (fire-pad shaped)", tapStorm],
  ["panic slams ending held", panicSlamsHeld],
  ["near-miss: too slow", missSlow],
  ["near-miss: too short", missShort],
  ["near-miss: too diagonal", missDiagonal],
  ["near-miss: stale tail", missStale],
];

describe("burst-gesture — the discriminator (owner's honesty gate)", () => {
  test("zero misfires: no steering or combat trace reads as a command", () => {
    let total = 0;
    for (const [name, gen] of HOSTILE) {
      for (let i = 0; i < 40; i++) {
        const verdict = classifyFlick(gen());
        total++;
        if (verdict !== null) {
          throw new Error(`${name} trace #${i} misfired as ${verdict}`);
        }
      }
    }
    expect(total).toBe(HOSTILE.length * 40);
  });

  test("the command reads: clean flicks, up and down", () => {
    for (let i = 0; i < 40; i++) {
      expect(classifyFlick(flickUp())).toBe("burst-on");
      expect(classifyFlick(flickDown())).toBe("burst-off");
    }
    expect(classifyFlick(flickEdgeMin())).toBe("burst-on");
    expect(classifyFlick(flickWobble())).toBe("burst-on");
  });

  test("a flick thrown at the end of long steering still reads", () => {
    for (let i = 0; i < 40; i++) {
      expect(classifyFlick(flickAfterSteer(true))).toBe("burst-on");
      expect(classifyFlick(flickAfterSteer(false))).toBe("burst-off");
    }
  });

  test("the tracker carries one gesture and forgets it", () => {
    const tr = new BurstFlickTracker();
    // a steering hold through the live tracker: no verdict
    const steer = steerHold();
    tr.down(steer[0].t, steer[0].x, steer[0].y);
    for (const s of steer.slice(1)) tr.move(s.t, s.x, s.y);
    const last = steer[steer.length - 1];
    expect(tr.up(last.t + 16, last.x, last.y)).toBe(null);
    // a flick through the live tracker: the command
    const flick = flickUp();
    tr.down(flick[0].t, flick[0].x, flick[0].y);
    for (const s of flick.slice(1)) tr.move(s.t, s.x, s.y);
    const fl = flick[flick.length - 1];
    expect(tr.up(fl.t + 8, fl.x, fl.y)).toBe("burst-on");
    // a cancelled gesture can never speak
    tr.down(0, 100, 100);
    tr.move(50, 100, 30);
    tr.cancel();
    expect(tr.up(60, 100, 20)).toBe(null);
  });
});
