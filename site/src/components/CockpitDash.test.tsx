// CockpitDash.test.tsx — THE COCKPIT'S MARKUP (owner doctrine,
// Nov 8 2026; built Nov 9 2026). Server markup pins what markup
// can: the dash stands with its wheel, its instruments reading the
// frame record it was handed, its binnacle wearing THE shared
// glass (the same testids the standing disc carries — one radar
// language), and the course line speaking bearing + distance for a
// point — and the no-fix word, never a distance, for a presence.
// The wheel's MOTION is the model's law (game/ground/cockpit-dash
// .test.ts) plus the drive's glass; markup pins its standing start
// (angle 0, the input's rest).
import { describe, expect, test } from "bun:test";
import { createElement, type MutableRefObject } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CockpitDash from "./CockpitDash";
import type { RadarDiscModel } from "../game/ground/ground-radar-disc";
import type { CockpitCourse, CockpitFrame } from "../game/ground/cockpit-dash";

const model: RadarDiscModel = {
  rimM: 4828,
  door: { x: 0.2, y: -0.3 },
  headingDeg: 90,
  heroNorm: { x: 0.5, y: 0.5 },
  frame: [],
  bunkers: [],
  turrets: [],
  vehicles: [{ id: "buggy", kind: "buggy", at: { x: 0, y: 0 }, inRange: false }],
  troops: [],
  avatars: [],
  bases: [],
  contacts: [{ id: "m1", at: { x: 0.3, y: -0.2 }, inRange: false }],
  heroPresence: [],
  waypoints: [],
  ring: null,
};

function frameRef(frame: Partial<CockpitFrame>): MutableRefObject<CockpitFrame> {
  return {
    current: {
      steer: 0,
      throttle: 0,
      aimRelDeg: 0,
      pitch: 0,
      bank: 0,
      speedMps: 0,
      altitudeM: 0,
      shipMode: "",
      latched: false,
      power: null,
      tank: { battery: 4, fuel: 4 },
      hull: null,
      ...frame,
    },
  };
}

const has = (html: string, s: string) => expect(html.includes(s)).toBe(true);
const hasNot = (html: string, s: string) => expect(html.includes(s)).toBe(false);

const dash = (props: Partial<Parameters<typeof CockpitDash>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CockpitDash, {
      seat: "buggy",
      frameRef: frameRef({ speedMps: 16, power: { battery: 2, fuel: 3.5, active: "fuel" } }),
      model,
      course: null,
      onMarkTap: () => {},
      ...props,
    }),
  );

describe("the buggy cockpit stands with wheel, instruments, and the shared glass", () => {
  const html = dash();

  test("the dash and its wheel stand, at rest on the input", () => {
    has(html, 'data-testid="cockpit-dash"');
    has(html, 'data-testid="cockpit-wheel"');
    has(html, 'data-angle="0"');
    has(html, "BUGGY");
  });

  test("speed reads the frame record (16 m/s = 58 km/h, ROLLING)", () => {
    has(html, 'data-testid="cockpit-speed"');
    has(html, "58");
    has(html, "km/h");
    has(html, "ROLLING");
  });

  test("power reads the burn's block: 3 fuel packs, +2 in reserve, no SILENT on fuel", () => {
    has(html, 'data-testid="cockpit-power"');
    has(html, 'data-testid="cockpit-power-count">3<');
    has(html, "PACKS");
    has(html, "Fuel");
    has(html, "+2 reserve");
    hasNot(html, "silent");
  });

  test("the binnacle wears THE glass — the standing disc's own marks and hit areas", () => {
    has(html, 'data-testid="cockpit-radar"');
    has(html, 'data-testid="ground-radar-contact-m1"');
    has(html, 'data-testid="ground-radar-contact-m1-hit"');
    has(html, 'data-testid="ground-radar-door"');
    has(html, "RADAR — RIM 4828 M");
  });

  test("no course stands until a mark is designated", () => {
    hasNot(html, 'data-testid="cockpit-course"');
  });
});

describe("the course line", () => {
  test("a point course speaks word, distance, bearing", () => {
    const course: CockpitCourse = { kind: "point", markKind: "contact", distM: 812.4, absDeg: 120 };
    const html = dash({ course });
    has(html, 'data-testid="cockpit-course"');
    has(html, "Target · 812 m · 120°");
  });

  test("a presence course speaks its sector and the no-fix word — never a distance", () => {
    const course: CockpitCourse = { kind: "presence", markKind: "presence", absDeg: 123 };
    const html = dash({ course });
    has(html, "Enemy presence · ~123° · presence only — no fix");
    hasNot(html, "123 m");
  });
});

describe("the ship's helm and the dead machine", () => {
  test("the helm wears the yoke, the ship's name, mode and altitude", () => {
    const html = dash({
      seat: "ship",
      frameRef: frameRef({
        speedMps: 40,
        altitudeM: 412,
        shipMode: "flying",
        power: { battery: 1, fuel: 6, active: "battery" },
        tank: { battery: 8, fuel: 8 },
      }),
    });
    has(html, "COMMAND SHIP");
    has(html, "FLYING");
    has(html, "ALT 412 M");
    has(html, "CELLS");
    has(html, "silent"); // battery running — the quiet voice, named in the dash
  });

  test("a dry machine's dash says why and what fixes it (Button Law)", () => {
    const html = dash({
      frameRef: frameRef({ power: { battery: 0, fuel: 0, active: "fuel" } }),
    });
    has(html, "She&#x27;s dry — no fuel, no charge. Load packs from the stores, or walk.");
  });

  test("a null model leaves the binnacle standing dark, never absent", () => {
    const html = dash({ model: null });
    has(html, 'data-testid="cockpit-radar"');
    hasNot(html, 'data-testid="ground-radar-contact-m1"');
  });
});
