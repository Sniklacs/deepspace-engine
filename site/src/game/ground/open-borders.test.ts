// open-borders.test.ts — OPEN BORDERS (owner's report Nov 9 2026
// ~20:16 EST: driving the buggy, the hero and the buggy stopped at an
// invisible wall — the ground was a closed tile, not open country).
//
// The laws under test:
//   · a body on foot and a buggy under power cross the OLD tile lines
//     (x 259 / z 159) and a full SECTION width (1,609.34 m) in a
//     straight drive without stopping and without a boundary contact;
//   · the height under the body is the one seeded truth on BOTH sides
//     of a section line, and the roam sampler reads that same truth
//     after its window follows the body out;
//   · the boundary seam fires only at the WORLD'S RIM (its silence
//     inside the world is pinned in ground-model.test.ts);
//   · the exit door still reaches home from a stand two sections out:
//     the door plots on the radar disc at that range, and the stand
//     and machine records keep far coordinates verbatim.
import { describe, expect, test } from "bun:test";
import {
  buildGroundScene,
  stepBody,
  type BodyState,
  type BoundaryContact,
} from "./ground-model";
import { createBuggy, stepBuggy } from "./vehicles";
import { groundHeightAt, groundHeightFn, createRoamHeightSampler } from "./ground-height";
import { buildRadarDisc } from "./ground-radar-disc";
import { SECTION_M } from "../world-grid";
import { buildHomeGround } from "../home-ground";
import { sanitizePresenceStand } from "../presence";
import { sanitizeVehicleMachines } from "../vehicle-persistence";

const ID = "bh-open-borders";
const heightAt = groundHeightFn(ID);

/** Drive a hero body in a straight line at full stick. dt is the
 *  model's own floored step (1/20), yaw π/2 = due east. */
function runEast(seconds: number): { b: BodyState; sink: BoundaryContact[] } {
  const sink: BoundaryContact[] = [];
  let b: BodyState = { x: 0, z: 0, vx: 0, vz: 0 };
  const steps = Math.round(seconds * 20);
  for (let i = 0; i < steps; i++) {
    b = stepBody(b, { fwd: 1, strafe: 0 }, Math.PI / 2, 1 / 20, [], sink, heightAt);
  }
  return { b, sink };
}

describe("OPEN BORDERS — the drive", () => {
  test("on foot: crosses the old 259 m line and a full section width without stopping", () => {
    const { b, sink } = runEast(400); // ~2.7 km at run pace, slope tax and all
    expect(b.x).toBeGreaterThan(259); // the old wall — gone
    expect(b.x).toBeGreaterThan(SECTION_M + 400); // a section line crossed, and country beyond
    expect(sink.length).toBe(0); // the seam never spoke: no rim was near
  });

  test("in the buggy: crosses the tile, the retired margin, and the section line", () => {
    const buggy = createBuggy(0, 0, 0); // heading 0 = +z (north)
    const dt = 1 / 60;
    for (let t = 0; t < 240; t += dt) {
      stepBuggy(buggy, { throttle: 1, steer: 0 }, dt, [], heightAt);
    }
    expect(buggy.z).toBeGreaterThan(160); // the old foot line
    expect(buggy.z).toBeGreaterThan(240); // the retired buggy margin line (FIELD_D/2 + 80)
    expect(buggy.z).toBeGreaterThan(SECTION_M); // the section line itself
    expect(buggy.speed).toBeGreaterThan(0); // still driving — nothing stopped her
  });
});

describe("OPEN BORDERS — one height truth, both sides of the line", () => {
  test("the seeded truth is continuous across the section line (x = ±804.67)", () => {
    for (const z of [-300, -40, 0, 120, 900]) {
      const west = groundHeightAt(ID, 795, z);
      const east = groundHeightAt(ID, 815, z);
      expect(Math.abs(east - west)).toBeLessThan(1.2); // rolling country, never a cliff or a seam
    }
    for (const x of [-2000, 2000]) {
      const south = groundHeightAt(ID, x, -815);
      const north = groundHeightAt(ID, x, -795);
      expect(Math.abs(north - south)).toBeLessThan(1.2);
    }
  });

  test("the roam sampler follows the body and reads the same truth out there", () => {
    const s = createRoamHeightSampler(ID);
    // At home the window sits on the tile, as the fixed sampler's did.
    expect(Math.abs(s.at(60, -30) - groundHeightAt(ID, 60, -30))).toBeLessThan(0.35);
    // The body walks two sections east; the view hands in its focus…
    s.focus?.(2 * SECTION_M, 0);
    // …and the sampler now reads the exact truth THERE, not the tile
    // edge's frozen values the fixed grid would have clamped to.
    expect(Math.abs(s.at(2 * SECTION_M, 0) - groundHeightAt(ID, 2 * SECTION_M, 0))).toBeLessThan(0.35);
    expect(Math.abs(s.at(2 * SECTION_M + 120, 60) - groundHeightAt(ID, 2 * SECTION_M + 120, 60))).toBeLessThan(0.35);
    // The frozen-edge failure this replaces: the truth out there is
    // NOT the tile edge's height read flat.
    const edgeValue = groundHeightAt(ID, 272, 0);
    expect(Math.abs(groundHeightAt(ID, 2 * SECTION_M, 0) - edgeValue)).toBeGreaterThan(0.001);
  });
});

describe("OPEN BORDERS — home stays reachable from two sections out", () => {
  const home = buildHomeGround({ colonyId: "c-open", colonyName: "Open Home", worldId: "w-open", now: 0 });
  const scene = buildGroundScene(home, "c-open");

  test("the door stands at home (inside the settled tile)…", () => {
    expect(Math.abs(scene.door.x) <= 260).toBe(true);
    expect(Math.abs(scene.door.z) <= 160).toBe(true);
  });

  test("…and plots on the radar disc from a stand two sections east", () => {
    const model = buildRadarDisc({
      beachhead: home,
      viewerColonyId: "c-open",
      hero: { x: 2 * SECTION_M, z: 0, yaw: 0 },
      bunkers: [],
      turrets: [],
      bases: [],
      contacts: [],
      gun: null,
      door: scene.door,
    });
    expect(model.door).not.toBeNull();
    // Inside the glass: the sqrt compression keeps any true distance
    // within the rim — the way home is always on the disc.
    expect(Math.hypot(model.door!.x, model.door!.y) <= 1).toBe(true);
    // And it reads WEST of him (negative disc x = home behind-west) —
    // the bearing home is true, not just present.
    expect(model.door!.x).toBeLessThan(0);
  });

  test("the stand record keeps a far stand verbatim (return lands on the spot)", () => {
    const stand = sanitizePresenceStand({
      groundId: "bh-home",
      groundLabel: "Open Home",
      x: 2 * SECTION_M,
      z: -SECTION_M,
      yaw: 1.25,
    });
    expect(stand).not.toBeNull();
    expect(stand!.x).toBe(2 * SECTION_M);
    expect(stand!.z).toBe(-SECTION_M);
  });

  test("parked machine records keep far positions verbatim (no sanitize teleport)", () => {
    const m = sanitizeVehicleMachines({
      buggy: { groundId: "bh-home", x: 2500, z: -2500, heading: 0.5, hull01: 1, destroyed: false },
      ship: { groundId: "bh-home", x: -4000, z: 3000, heading: 0, hull01: 1 },
    });
    expect(m.buggy).not.toBeNull();
    expect(m.buggy!.x).toBe(2500);
    expect(m.buggy!.z).toBe(-2500);
    expect(m.ship).not.toBeNull();
    expect(m.ship!.x).toBe(-4000);
    expect(m.ship!.z).toBe(3000);
  });
});
