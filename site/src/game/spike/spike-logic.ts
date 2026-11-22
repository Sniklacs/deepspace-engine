// ============================================================================
// 3D SPIKE — PURE DRIVE LOGIC (Nov 22 2026, 3d-spike crew).
//
// Everything in this module is plain math with no DOM and no Three.js, so
// the unit suite can pin Hans's control laws without a browser:
//   - the WHEEL: a drag turns it, clamped to ±120° (Hans's pencil); the
//     wheel's angle IS the steering — no move-stick anywhere.
//   - the FIRE LAW: tap = fire, hold = fire, double-tap inside 500 ms
//     toggles AUTO (the standing fire-control law, Nov 20 2026); a second
//     double-tap stops auto. Auto also stops when the pack runs dry —
//     the spike's pack is bottomless, so that leg is the caller's.
//   - the DRIVE STEP: throttle/brake integrate speed toward the buggy's
//     80 mph base (bonuses stack in the real game; the spike is the base
//     machine), steering bends the heading in proportion to speed.
//   - the FPS LEDGER: the spike's verdict instrument — average fps,
//     frame-time p95, worst gap, hitch counts, over any window.
// ============================================================================

/** Wheel travel, Hans's pencil: ±120° from center. */
export const WHEEL_MAX_RAD = (120 * Math.PI) / 180;

/** Double-tap window for the auto-fire toggle, the standing 500 ms law. */
export const DOUBLE_TAP_MS = 500;

/** The buggy's base top speed: 80 mph (Hans, Nov 20 2026) in m/s. */
export const BUGGY_TOP_SPEED_MS = 80 * 0.44704;

/** Reverse is a crawl, not a second gearbox. */
export const BUGGY_REVERSE_MS = 6;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Circular-drag wheel math: given the pointer's angle around the wheel
 * center now and at drag start, and the wheel's angle at drag start, the
 * wheel's new angle — clamped to its travel. Angles are radians, screen
 * convention (atan2(dy, dx)); the wrap is handled so crossing the ±π seam
 * mid-drag never snaps the wheel.
 */
export function wheelAngleFromDrag(
  startPointerAngle: number,
  nowPointerAngle: number,
  startWheelAngle: number,
): number {
  let delta = nowPointerAngle - startPointerAngle;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  return clamp(startWheelAngle + delta, -WHEEL_MAX_RAD, WHEEL_MAX_RAD);
}

/**
 * Horizontal-drag fallback (a thumb that slides instead of circling):
 * pixels of travel map linearly onto wheel travel.
 */
export function wheelAngleFromSlide(
  startWheelAngle: number,
  dxPx: number,
  pxForFullTravel = 260,
): number {
  return clamp(
    startWheelAngle + (dxPx / pxForFullTravel) * WHEEL_MAX_RAD,
    -WHEEL_MAX_RAD,
    WHEEL_MAX_RAD,
  );
}

/** The wheel's angle as a steering factor, -1 (full left) .. 1 (full right). */
export function wheelToSteer(wheelAngle: number): number {
  return clamp(wheelAngle / WHEEL_MAX_RAD, -1, 1);
}

/** Pointer angle around a center, screen convention. */
export function pointerAngle(cx: number, cy: number, x: number, y: number): number {
  return Math.atan2(y - cy, x - cx);
}

// ---------------------------------------------------------------------------
// THE FIRE LAW — tap fires, hold fires, double-tap toggles auto.
// ---------------------------------------------------------------------------

export class FireControl {
  /** The trigger is physically down right now. */
  held = false;
  /** Auto-fire latched by a double-tap. */
  auto = false;
  private lastPressAt = -Infinity;
  private pressStartedAt = -Infinity;
  /** True when the current press began as the second half of a double-tap. */
  private pressIsToggle = false;

  /**
   * A press lands at `now` (ms). A press that starts within DOUBLE_TAP_MS
   * of the previous press's start is a double-tap: it toggles auto. The
   * toggle is judged on the press edge, so the shooter's finger never has
   * to wait to learn what mode it is in.
   */
  press(now: number): void {
    this.pressIsToggle = now - this.lastPressAt <= DOUBLE_TAP_MS;
    if (this.pressIsToggle) this.auto = !this.auto;
    this.lastPressAt = now;
    this.pressStartedAt = now;
    this.held = true;
  }

  release(_now: number): void {
    this.held = false;
  }

  /** Is the gun firing at this instant? Held trigger or latched auto. */
  get firing(): boolean {
    return this.held || this.auto;
  }

  /** Was the live press the toggle press? (For the HUD's AUTO lamp.) */
  get lastPressWasToggle(): boolean {
    return this.pressIsToggle;
  }

  get pressAge(): number {
    return this.pressStartedAt;
  }
}

// ---------------------------------------------------------------------------
// THE DRIVE STEP — speed, heading, position, fuel.
// ---------------------------------------------------------------------------

export interface DriveState {
  /** m/s, signed (reverse is negative). */
  speed: number;
  /** Radians, 0 = north (-Z), growing clockwise seen from above. */
  heading: number;
  x: number;
  z: number;
  /** 0..1 — the spike drains it under throttle and never refills. */
  fuel: number;
  /** 0..1 — the spike never takes damage; the gauge must still read. */
  hull: number;
  /** Total metres driven, for the ledger. */
  odometer: number;
}

export interface DriveInput {
  /** 0..1 gas pedal. */
  throttle: number;
  /** 0..1 brake pedal (also the reverse pedal at a standstill). */
  brake: number;
  /** -1..1 steering factor from the wheel. */
  steer: number;
}

export function newDriveState(): DriveState {
  return { speed: 0, heading: 0, x: 0, z: 0, fuel: 1, hull: 1, odometer: 0 };
}

const ACCEL_MS2 = 9; // brisk buggy, reaches cruise in ~4 s
const BRAKE_MS2 = 16;
const DRAG_MS2 = 1.2; // rolling resistance at a standstill crawl

export function stepDrive(s: DriveState, input: DriveInput, dt: number): DriveState {
  const next = { ...s };
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const steer = clamp(input.steer, -1, 1);

  if (throttle > 0 && next.fuel > 0) {
    // Engine pulls toward the top speed; the pull fades as she nears it.
    const headroom = Math.max(0, BUGGY_TOP_SPEED_MS - next.speed);
    next.speed += ACCEL_MS2 * throttle * Math.min(1, headroom / 8 + 0.15) * dt;
  }
  if (brake > 0) {
    if (next.speed > 0.4) {
      next.speed = Math.max(0, next.speed - BRAKE_MS2 * brake * dt);
    } else {
      // At a standstill the brake pedal is the reverse pedal.
      next.speed = Math.max(-BUGGY_REVERSE_MS, next.speed - ACCEL_MS2 * 0.6 * brake * dt);
    }
  }
  if (throttle === 0 && brake === 0) {
    // Coast down under drag; never creep backwards from drag alone.
    const drag = DRAG_MS2 * dt * Math.sign(next.speed);
    next.speed = Math.abs(drag) >= Math.abs(next.speed) ? 0 : next.speed - drag;
  }
  next.speed = clamp(next.speed, -BUGGY_REVERSE_MS, BUGGY_TOP_SPEED_MS);

  // Steering bends the heading in proportion to speed — a parked buggy
  // does not pivot on its wheel, and the bend tops out at speed.
  const speedFactor = clamp(Math.abs(next.speed) / 10, 0, 1);
  next.heading += steer * speedFactor * 0.9 * dt * Math.sign(next.speed || 1);

  next.x += Math.sin(next.heading) * next.speed * dt;
  next.z += -Math.cos(next.heading) * next.speed * dt;
  next.odometer += Math.abs(next.speed) * dt;

  if (throttle > 0 && next.speed !== 0) {
    // A full tank is ~25 minutes of full-throttle spike driving.
    next.fuel = Math.max(0, next.fuel - (dt / 1500) * throttle);
  }
  return next;
}

/** Speed for the dash gauge, in the drawing's own units (KPH). */
export function speedKph(s: DriveState): number {
  return Math.abs(s.speed) * 3.6;
}

// ---------------------------------------------------------------------------
// THE FPS LEDGER — the verdict instrument.
// ---------------------------------------------------------------------------

export class FpsLedger {
  private dts: number[] = [];
  private contextLosses = 0;

  push(dtMs: number): void {
    if (Number.isFinite(dtMs) && dtMs > 0) this.dts.push(dtMs);
  }

  noteContextLoss(): void {
    this.contextLosses += 1;
  }

  get frames(): number {
    return this.dts.length;
  }

  summary(): {
    frames: number;
    seconds: number;
    fpsAvg: number;
    frameP50Ms: number;
    frameP95Ms: number;
    frameMaxMs: number;
    hitchesOver250Ms: number;
    hitchesOver1000Ms: number;
    contextLosses: number;
  } {
    const n = this.dts.length;
    if (n === 0) {
      return {
        frames: 0, seconds: 0, fpsAvg: 0, frameP50Ms: 0, frameP95Ms: 0, frameMaxMs: 0,
        hitchesOver250Ms: 0, hitchesOver1000Ms: 0, contextLosses: this.contextLosses,
      };
    }
    const sorted = [...this.dts].sort((a, b) => a - b);
    const totalMs = this.dts.reduce((a, b) => a + b, 0);
    const p95 = sorted[Math.min(n - 1, Math.floor(0.95 * n))];
    return {
      frames: n,
      seconds: totalMs / 1000,
      fpsAvg: (n * 1000) / totalMs,
      frameP50Ms: sorted[Math.floor(0.5 * (n - 1))],
      frameP95Ms: p95,
      frameMaxMs: sorted[n - 1],
      hitchesOver250Ms: this.dts.filter((d) => d > 250).length,
      hitchesOver1000Ms: this.dts.filter((d) => d > 1000).length,
      contextLosses: this.contextLosses,
    };
  }
}

/**
 * The renderer's pixel discipline: never above the ratio cap, and never
 * above the total-pixel cap — whichever bites first wins. The 1.4M freeze
 * lesson (Nov 2026) is law: an uncapped renderer is a frozen phone.
 */
export const PIXEL_RATIO_CAP = 1.5;
export const TOTAL_PIXEL_CAP = 1_400_000;

export function cappedPixelRatio(
  devicePixelRatio: number,
  cssWidth: number,
  cssHeight: number,
): { ratio: number; backingWidth: number; backingHeight: number; backingPixels: number } {
  let ratio = Math.min(devicePixelRatio || 1, PIXEL_RATIO_CAP);
  const cssPixels = Math.max(1, cssWidth * cssHeight);
  if (cssPixels * ratio * ratio > TOTAL_PIXEL_CAP) {
    ratio = Math.sqrt(TOTAL_PIXEL_CAP / cssPixels);
  }
  const backingWidth = Math.round(cssWidth * ratio);
  const backingHeight = Math.round(cssHeight * ratio);
  return { ratio, backingWidth, backingHeight, backingPixels: backingWidth * backingHeight };
}
