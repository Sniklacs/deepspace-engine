// ground-stick.test.ts — the visible stick's geometry contract
// (owner's ruling, Nov 2 2026): a fixed, findable instrument — the
// math that decides where it stands, what counts as touching it,
// and how a placement becomes a home.
import { describe, expect, test } from "bun:test";
import {
  STICK_BASE_PX,
  STICK_GRAB_PAD_PX,
  STICK_TRAVEL_PX,
  clampStickCenter,
  defaultStickCenterPx,
  isStickColorKey,
  stickCenterPx,
  stickDiameterPx,
  stickHit,
  stickHomeFromCenter,
  stickTravelPx,
  type StickSettings,
} from "./ground-stick";

const PHONE = { w: 390, h: 844 };
const TABLET = { w: 800, h: 1280 };
const PLAIN: StickSettings = { size: 1, opacity: 1, color: "ember", home: null };

describe("the default home", () => {
  test("stands low-left, fully on the glass, clear of the posture stack's foot", () => {
    const c = defaultStickCenterPx(1, PHONE.w, PHONE.h);
    // the stack's foot is 160px off the bottom; the stick's top edge
    // (center 108 off the floor, radius 56) reaches only 164 — and
    // its center sits BELOW the stack's lowest button band.
    expect(c.x).toBe(92);
    expect(c.y).toBe(PHONE.h - 108);
    expect(c.x - STICK_BASE_PX / 2 >= 0).toBe(true);
    expect(c.y + STICK_BASE_PX / 2 <= PHONE.h).toBe(true);
  });

  test("a giant stick on a small ground centers instead of overflowing", () => {
    const c = defaultStickCenterPx(1.6, 150, 150);
    expect(c).toEqual({ x: 75, y: 75 });
  });
});

describe("the saved home", () => {
  test("fractions resolve against the ground's size and round-trip", () => {
    const home = stickHomeFromCenter(300, 900, TABLET.w, TABLET.h);
    const s: StickSettings = { ...PLAIN, home };
    const c = stickCenterPx(s, TABLET.w, TABLET.h);
    expect(Math.abs(c.x - 300)).toBeLessThan(1);
    expect(Math.abs(c.y - 900)).toBeLessThan(1);
    // the same home on the phone lands proportionally, still on-glass
    const p = stickCenterPx(s, PHONE.w, PHONE.h);
    expect(p.x >= STICK_BASE_PX / 2).toBe(true);
    expect(p.x <= PHONE.w - STICK_BASE_PX / 2).toBe(true);
  });

  test("a home pushed to the very corner is clamped so the base fits", () => {
    const c = clampStickCenter(0, 0, 1, PHONE.w, PHONE.h);
    expect(c.x).toBe(STICK_BASE_PX / 2 + 4);
    expect(c.y).toBe(STICK_BASE_PX / 2 + 4);
  });
});

describe("the hit test — movement's only door", () => {
  test("a press on the base (and its thumb grace) takes the stick", () => {
    const c = stickCenterPx(PLAIN, PHONE.w, PHONE.h);
    expect(stickHit(PLAIN, PHONE.w, PHONE.h, c.x, c.y)).toBe(true);
    const rim = STICK_BASE_PX / 2 + STICK_GRAB_PAD_PX - 1;
    expect(stickHit(PLAIN, PHONE.w, PHONE.h, c.x + rim, c.y)).toBe(true);
  });

  test("a press anywhere else — even the same half of the screen — does not", () => {
    const c = stickCenterPx(PLAIN, PHONE.w, PHONE.h);
    // old scheme: anywhere in the left 52% moved him. Now: only the stick.
    expect(stickHit(PLAIN, PHONE.w, PHONE.h, c.x, 200)).toBe(false);
    expect(stickHit(PLAIN, PHONE.w, PHONE.h, PHONE.w * 0.4, PHONE.h * 0.5)).toBe(false);
    const past = STICK_BASE_PX / 2 + STICK_GRAB_PAD_PX + 2;
    expect(stickHit(PLAIN, PHONE.w, PHONE.h, c.x + past, c.y)).toBe(false);
  });
});

describe("scaling", () => {
  test("diameter and travel scale together — the rim is the same fraction at every size", () => {
    expect(stickDiameterPx(1)).toBe(STICK_BASE_PX);
    expect(stickDiameterPx(1.6)).toBeCloseTo(STICK_BASE_PX * 1.6);
    expect(stickTravelPx(1)).toBe(STICK_TRAVEL_PX);
    expect(stickTravelPx(0.7) / stickDiameterPx(0.7)).toBeCloseTo(
      STICK_TRAVEL_PX / STICK_BASE_PX,
    );
    expect(stickTravelPx(1.6) / stickDiameterPx(1.6)).toBeCloseTo(
      STICK_TRAVEL_PX / STICK_BASE_PX,
    );
  });

  test("color keys validate against the shelf", () => {
    expect(isStickColorKey("ember")).toBe(true);
    expect(isStickColorKey("bone")).toBe(true);
    expect(isStickColorKey("plaid")).toBe(false);
    expect(isStickColorKey(undefined)).toBe(false);
  });
});
