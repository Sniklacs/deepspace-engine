// pov-projection.test.ts — the command-ship POV pinhole camera (owner
// 2026-10-12 phase 2): project/unproject round-trips, the horizon, depth
// ordering. Pure math — if these break, the view is a lie.
import { describe, expect, test } from "bun:test";
import * as povModule from "./pov-projection";
import {
  clampPovElevation,
  clampPovPan,
  createPovCamera,
  groundEllipse,
  horizonY,
  POV_ALT_MAX_UNITS,
  POV_ALT_MIN_UNITS,
  POV_DEFAULTS,
  POV_FEET_PER_UNIT,
  POV_HOVER_UNITS,
  POV_ORBIT_AZ_PER_PX,
  POV_ORBIT_DIST,
  POV_ORBIT_ELEV_MAX,
  POV_ORBIT_ELEV_MIN,
  POV_ORBIT_EL_PER_PX,
  POV_PAN_MARGIN,
  povAltitudeForZoom,
  povFocal,
  povOrbitCenter,
  povOrbitDrag,
  povOrbitHeight,
  povOrbitReach,
  povOrbitShip,
  povVfovForZoom,
  projectPoint,
  unprojectToGround,
  wrapPovAngle,
  type PovCamera,
} from "./pov-projection";

const W = 800;
const H = 600;

describe("pov camera", () => {
  test("hovers at 140ft in world units (GROUND STANDARD, owner 2026-11-01)", () => {
    const cam = createPovCamera(0.75, 1.35);
    expect(cam.h).toBeCloseTo(POV_HOVER_UNITS, 6);
    expect(cam.h).toBeCloseTo(0.28, 6);
  });

  test("CAMERA FREEDOM (owner 2026-11-02; telescope ends Nov 10 2026): the travel curve — zoom 1 is the 140ft standard; the equivalence band runs 50ft–1000ft", () => {
    // The default never moved: zoom 1 = the Ground Standard seat.
    expect(povAltitudeForZoom(1)).toBeCloseTo(POV_HOVER_UNITS, 6);
    // Full zoom-in travel (store cap 4) lands on the 50ft floor — a
    // close-in the player may choose, never the default.
    expect(povAltitudeForZoom(4)).toBeCloseTo(POV_ALT_MIN_UNITS, 6);
    expect(POV_ALT_MIN_UNITS * POV_FEET_PER_UNIT).toBe(50);
    // LEGITIMATE CHANGE (owner 2026-11-10, the telescope ruling): full
    // zoom-out travel (store floor now 0.25) lands on the 1,000 ft
    // telescope ceiling — the old 500 ft end is a mid stop on the way.
    expect(povAltitudeForZoom(0.25)).toBeCloseTo(POV_ALT_MAX_UNITS, 6);
    expect(POV_ALT_MAX_UNITS * POV_FEET_PER_UNIT).toBe(1000);
    expect(povAltitudeForZoom(0.6)).toBeLessThan(POV_ALT_MAX_UNITS);
    expect(povAltitudeForZoom(0.6) * POV_FEET_PER_UNIT).toBeGreaterThan(280); // well past the standard, on the way up
    // Nothing escapes the band, whatever the input claims.
    expect(povAltitudeForZoom(99)).toBe(POV_ALT_MIN_UNITS);
    expect(povAltitudeForZoom(0.01)).toBeCloseTo(POV_ALT_MAX_UNITS, 9);
    // Monotonic: zooming in only ever sinks, zooming out only ever rises,
    // and the mid zone is a real place between the ends.
    const mid = povAltitudeForZoom(0.8);
    expect(mid).toBeGreaterThan(POV_HOVER_UNITS);
    expect(mid).toBeLessThan(POV_ALT_MAX_UNITS);
    let prev = Infinity;
    for (const z of [0.25, 0.6, 0.8, 1, 1.5, 2, 3, 4]) {
      const alt = povAltitudeForZoom(z);
      expect(alt < prev || Math.abs(alt - prev) < 1e-9).toBe(true); // non-increasing (this repo's Matchers lack the OrEqual forms)
      prev = alt;
    }
  });

  test("THE TELESCOPE (owner 2026-11-12): zoom is magnification — the struck altitude ride's pitch follow is GONE", () => {
    // LEGITIMATE CHANGE (owner 2026-11-12, his third word on this
    // camera): the Nov 10 2026 pins here asserted the pitch LEVELED
    // toward overhead as the ship rose (povPitchForAltitude). He
    // rejected the whole mechanism — "I don't want it to zoom in like
    // and come down like that… Why am I fixed to some kind of hidden
    // line?" The pitch follow and the altitude ride are deleted; what
    // the zoom owns now is the field of view alone.
    expect((povModule as Record<string, unknown>).povPitchForAltitude).toBeUndefined();
    expect((povModule as Record<string, unknown>).telescopeLevel).toBeUndefined();
    // Zoom 1 is the graded seat, bit for bit: the standard vfov.
    expect(povVfovForZoom(1)).toBeCloseTo(POV_DEFAULTS.vfov, 9);
    // The travel is the old travel re-expressed: the magnification at
    // the center ground point equals POV_HOVER / the struck altitude.
    for (const z of [0.25, 0.4, 0.6, 0.8, 1, 1.5, 2, 3, 4]) {
      const mag = Math.tan(POV_DEFAULTS.vfov / 2) / Math.tan(povVfovForZoom(z) / 2);
      expect(mag).toBeCloseTo(POV_HOVER_UNITS / povAltitudeForZoom(z), 6);
    }
    // The ends: full zoom-in reads at the 50 ft close-in's scale,
    // full zoom-out at the 1,000 ft ceiling's scale.
    expect(povVfovForZoom(4)).toBeLessThan(0.4); // ≈0.382 rad — a true telescope's narrow eye
    expect(povVfovForZoom(0.25)).toBeGreaterThan(2.6); // ≈2.638 rad — the wide vista
    // Monotonic: zooming in only ever narrows the eye.
    let prev = Infinity;
    for (const z of [0.25, 0.6, 0.8, 1, 1.5, 2, 3, 4]) {
      const v = povVfovForZoom(z);
      expect(v < prev).toBe(true);
      prev = v;
    }
    // Inputs past the store's travel clamp onto the ends.
    expect(povVfovForZoom(99)).toBeCloseTo(povVfovForZoom(4), 9);
    expect(povVfovForZoom(0.01)).toBeCloseTo(povVfovForZoom(0.25), 9);
  });

  test("THE TELESCOPE, MEASURED: the center ground point stays AT the center at every zoom; the look never swings", () => {
    const seat = createPovCamera(0.75, 1.79); // the graded seat, h = hover, pitch = standard
    const center = unprojectToGround(seat, 390, 844, 390 / 2, 844 / 2);
    expect(center).not.toBeNull();
    for (const z of [0.25, 0.5, 1, 2, 4]) {
      const cam: PovCamera = { ...seat, vfov: povVfovForZoom(z) };
      // The point under the center is under the center — exactly —
      // however far the telescope travels. It grows in place or not
      // at all; it never slides, sinks, or swings.
      const p = projectPoint(cam, 390, 844, center!.x, center!.y);
      expect(p.visible).toBe(true);
      expect(p.sx).toBeCloseTo(390 / 2, 6);
      expect(p.sy).toBeCloseTo(844 / 2, 6);
      // The horizon's ANGLE is the pitch and only the pitch, at every
      // zoom: the look does not level, dive, or swing as he zooms.
      // (Its pixel row moves only because magnification rescales the
      // frame — tan geometry, stated plainly.)
      const hz = horizonY(cam, 844);
      expect(Math.atan((844 / 2 - hz) / povFocal(844, cam.vfov))).toBeCloseTo(cam.pitch, 6);
    }
    // And scale around the center is pure magnification: an
    // off-center point's offset from the center scales by exactly the
    // focal ratio between two zooms — nothing translates.
    const off = { x: center!.x + 0.2, y: center!.y - 0.3 };
    const pIn = projectPoint({ ...seat, vfov: povVfovForZoom(2) }, 390, 844, off.x, off.y);
    const pOut = projectPoint({ ...seat, vfov: povVfovForZoom(0.5) }, 390, 844, off.x, off.y);
    expect(pIn.visible && pOut.visible).toBe(true);
    const ratio = povFocal(844, povVfovForZoom(2)) / povFocal(844, povVfovForZoom(0.5));
    expect((pIn.sx - 195) / (pOut.sx - 195)).toBeCloseTo(ratio, 4);
    expect((pIn.sy - 422) / (pOut.sy - 422)).toBeCloseTo(ratio, 4);
  });

  test("a point straight ahead at camera height lands on the horizon", () => {
    const cam = createPovCamera(0.75, 1.35);
    const p = projectPoint(cam, W, H, 0.75, 0.35, cam.h); // 1 unit north, level
    expect(p.visible).toBe(true);
    expect(p.sx).toBeCloseTo(W / 2, 4);
    expect(p.sy).toBeCloseTo(horizonY(cam, H), 4);
  });

  test("ground points rise toward the horizon with distance", () => {
    const cam = createPovCamera(0.75, 1.35);
    const near = projectPoint(cam, W, H, 0.75, 1.15); // 0.2 ahead
    const mid = projectPoint(cam, W, H, 0.75, 0.75); // 0.6 ahead
    const far = projectPoint(cam, W, H, 0.75, -0.6); // 1.95 ahead
    expect(near.visible && mid.visible && far.visible).toBe(true);
    // nearer = lower on screen (bigger sy), farther = closer to horizon
    expect(near.sy).toBeGreaterThan(mid.sy);
    expect(mid.sy).toBeGreaterThan(far.sy);
    expect(far.sy).toBeGreaterThan(horizonY(cam, H));
  });

  test("near troops are LARGE, far troops small — perspective scale", () => {
    const cam = createPovCamera(0.75, 1.35);
    const near = projectPoint(cam, W, H, 0.75, 1.15);
    const far = projectPoint(cam, W, H, 0.75, 0.35);
    expect(near.scale).toBeGreaterThan(far.scale * 3);
  });

  test("points behind the camera are not visible", () => {
    const cam = createPovCamera(0.75, 1.35);
    const behind = projectPoint(cam, W, H, 0.75, 1.6); // south = behind
    expect(behind.visible).toBe(false);
  });

  test("heading turns the view: east is to the right when facing north", () => {
    const cam = createPovCamera(0.75, 1.35);
    const east = projectPoint(cam, W, H, 1.35, 0.75);
    const west = projectPoint(cam, W, H, 0.15, 0.75);
    expect(east.sx).toBeGreaterThan(W / 2);
    expect(west.sx).toBeLessThan(W / 2);
    // turn east: the eastern point centers
    const camE = { ...cam, heading: Math.PI / 2 };
    const ahead = projectPoint(camE, W, H, 1.35, 1.35);
    expect(ahead.sx).toBeCloseTo(W / 2, 4);
  });

  test("project → unproject round-trips on the ground plane", () => {
    const cam = { ...createPovCamera(0.6, 1.3), heading: 0.3, pitch: 0.26 };
    for (const [wx, wy] of [
      [0.6, 0.9],
      [0.2, 0.4],
      [1.1, 0.2],
      [0.75, 1.05],
    ] as const) {
      const p = projectPoint(cam, W, H, wx, wy, 0);
      expect(p.visible).toBe(true);
      const back = unprojectToGround(cam, W, H, p.sx, p.sy);
      expect(back).not.toBeNull();
      expect(back!.x).toBeCloseTo(wx, 5);
      expect(back!.y).toBeCloseTo(wy, 5);
    }
  });

  test("unproject above the horizon returns null (sky taps)", () => {
    const cam = createPovCamera(0.75, 1.35);
    expect(unprojectToGround(cam, W, H, W / 2, 10)).toBeNull();
    expect(unprojectToGround(cam, W, H, W / 2, H - 10)).not.toBeNull();
  });

  test("NO HAZE (owner 2026-11-09: 'get rid of this fog of war') — the depth-haze factor stays retired", () => {
    // LEGITIMATE CHANGE (owner 2026-11-09): the old pin asserted haze
    // growing with depth to the fog wall. The owner struck the fog; the
    // helper is gone and the battle field renders at full clarity.
    expect((povModule as Record<string, unknown>).hazeFactor).toBeUndefined();
  });

  test("FREE CAMERA clamp (owner 2026-11-02; re-ruled 2026-11-12): the fence follows the VIEW — the center of his screen roams the whole battle area, one fence at every zoom", () => {
    // LEGITIMATE CHANGE (owner 2026-11-12): the old pins fenced the
    // SHIP with altitude-banded margins (south room growing with h,
    // a north fence that moved as the telescope leveled) — the "hidden
    // line" he struck. The fence now sits on the ground point at the
    // CENTER of his view: it may roam the whole field plus
    // POV_PAN_MARGIN, and the ship's position is derived from it.
    const FW = 1.5;
    const FH = 1.5;
    const cam = createPovCamera(0.75, 1.35); // h = hover, pitch = standard, heading north
    const reach = cam.h / Math.tan(cam.pitch); // ship → center ground point
    const centerOf = (s: { x: number; y: number }) => ({ x: s.x, y: s.y - reach });
    // EVERY point of the battle area is reachable at the center of
    // his view, and a position whose center is in bounds passes
    // through untouched.
    for (const px of [0, 0.4, 0.75, 1.1, 1.5]) {
      for (const py of [0, 0.4, 0.75, 1.1, 1.5]) {
        const ship = { x: px, y: py + reach };
        const out = clampPovPan(ship.x, ship.y, cam, FW, FH);
        expect(out.x).toBeCloseTo(ship.x, 9);
        expect(out.y).toBeCloseTo(ship.y, 9);
      }
    }
    // Drag the center past any edge: it stops exactly at the field's
    // edge + the margin — north, south, east, west alike.
    expect(centerOf(clampPovPan(0.75, -99 + reach, cam, FW, FH)).y).toBeCloseTo(-POV_PAN_MARGIN, 6);
    expect(centerOf(clampPovPan(0.75, 99 + reach, cam, FW, FH)).y).toBeCloseTo(FH + POV_PAN_MARGIN, 6);
    expect(centerOf(clampPovPan(-99, 0.75 + reach, cam, FW, FH)).x).toBeCloseTo(-POV_PAN_MARGIN, 6);
    expect(centerOf(clampPovPan(99, 0.75 + reach, cam, FW, FH)).x).toBeCloseTo(FW + POV_PAN_MARGIN, 6);
    // ONE fence at every zoom: the clamp never reads the vfov, so a
    // wide eye and a narrow eye are fenced identically — no banded
    // lines that move as he zooms.
    const wide: PovCamera = { ...cam, vfov: povVfovForZoom(0.25) };
    const narrow: PovCamera = { ...cam, vfov: povVfovForZoom(4) };
    for (const [sx, sy] of [[0.75, 0.9], [0.2, 2.2], [1.4, -0.5], [99, 99]] as const) {
      expect(clampPovPan(sx, sy, wide, FW, FH)).toEqual(clampPovPan(sx, sy, narrow, FW, FH));
    }
    // The heading is honored: facing east, the reach runs east.
    const camE: PovCamera = { ...cam, heading: Math.PI / 2 };
    const shipE = { x: 0.75 - reach, y: 0.75 }; // center exactly mid-field
    const outE = clampPovPan(shipE.x, shipE.y, camE, FW, FH);
    expect(outE.x).toBeCloseTo(shipE.x, 9);
    expect(outE.y).toBeCloseTo(shipE.y, 9);
    // The opening seat passes the fence untouched (no snap on the
    // first drag): seat center sits mid-field.
    const seatShip = { x: 0.75, y: 1.79 };
    const outSeat = clampPovPan(seatShip.x, seatShip.y, cam, FW, FH);
    expect(outSeat.x).toBeCloseTo(seatShip.x, 9);
    expect(outSeat.y).toBeCloseTo(seatShip.y, 9);
  });

  test("ground ellipse foreshortens: wider than tall at grazing range", () => {
    const cam = createPovCamera(0.75, 1.35);
    const e = groundEllipse(cam, W, H, 0.75, 0.75, 0.05);
    expect(e).not.toBeNull();
    expect(e!.rx).toBeGreaterThan(e!.ry);
    // behind the camera → null
    expect(groundEllipse(cam, W, H, 0.75, 1.6, 0.05)).toBeNull();
  });
});

describe("pov orbit (owner 2026-11-12: X, Y and Z — rotate up around)", () => {
  // A camera assembled from an orbit state, exactly as the scene's
  // frame loop derives it: ship hung on the sphere about the center,
  // height off the elevation, the standard vfov unless stated.
  const orbitCam = (cx: number, cy: number, az: number, el: number, vfov = POV_DEFAULTS.vfov): PovCamera => {
    const ship = povOrbitShip(cx, cy, az, el);
    return { x: ship.x, y: ship.y, h: povOrbitHeight(el), heading: az, pitch: el, vfov };
  };
  const CXW = 390;
  const CYH = 844;

  test("the sphere passes through the graded seat: at the standard elevation the derivation IS the Ground Standard", () => {
    // Height at the standard elevation is the 140 ft hover, exactly,
    // and the reach is the reach the seat always had (h / tan(pitch)).
    expect(povOrbitHeight(POV_DEFAULTS.pitch)).toBeCloseTo(POV_HOVER_UNITS, 9);
    expect(povOrbitReach(POV_DEFAULTS.pitch)).toBeCloseTo(POV_HOVER_UNITS / Math.tan(POV_DEFAULTS.pitch), 9);
    expect(POV_ORBIT_DIST).toBeCloseTo(Math.hypot(POV_HOVER_UNITS, POV_HOVER_UNITS / Math.tan(POV_DEFAULTS.pitch)), 9);
    // The seat's own camera, read for its center and re-derived,
    // returns the same ship — the opening frame of a battle is
    // bit-identical under the orbit.
    const seat = createPovCamera(0.75, 1.79);
    const c = povOrbitCenter(seat);
    const ship = povOrbitShip(c.x, c.y, seat.heading, seat.pitch);
    expect(ship.x).toBeCloseTo(seat.x, 9);
    expect(ship.y).toBeCloseTo(seat.y, 9);
    expect(c.x).toBeCloseTo(0.75, 9);
    expect(c.y).toBeCloseTo(1.79 - POV_HOVER_UNITS / Math.tan(POV_DEFAULTS.pitch), 9);
  });

  test("the center is the center at EVERY azimuth and elevation — and the telescope still magnifies it in place", () => {
    const cx = 0.72;
    const cy = 0.66;
    for (const az of [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (-3 * Math.PI) / 4, -Math.PI / 2, -Math.PI / 4, 2.35]) {
      for (const el of [POV_ORBIT_ELEV_MIN, POV_DEFAULTS.pitch, 0.9, POV_ORBIT_ELEV_MAX]) {
        const cam = orbitCam(cx, cy, az, el);
        // The orbit state round-trips: the camera built from the
        // center reads the same center back.
        const back = povOrbitCenter(cam);
        expect(back.x).toBeCloseTo(cx, 9);
        expect(back.y).toBeCloseTo(cy, 9);
        // …and the center point projects to the screen's exact center
        // at every zoom — the telescope law, at every compass point.
        for (const z of [0.25, 1, 4]) {
          const p = projectPoint({ ...cam, vfov: povVfovForZoom(z) }, CXW, CYH, cx, cy);
          expect(p.visible).toBe(true);
          expect(p.sx).toBeCloseTo(CXW / 2, 6);
          expect(p.sy).toBeCloseTo(CYH / 2, 6);
        }
      }
    }
  });

  test("azimuth swings the ship AROUND the center: opposite headings put her on opposite sides, same sphere", () => {
    const cx = 0.75;
    const cy = 0.75;
    const el = POV_DEFAULTS.pitch;
    const n = povOrbitShip(cx, cy, 0, el); // looking north: she hangs south
    const s = povOrbitShip(cx, cy, Math.PI, el); // looking south: she hangs north
    const e = povOrbitShip(cx, cy, Math.PI / 2, el); // looking east: she hangs west
    expect(n.y).toBeGreaterThan(cy);
    expect(s.y).toBeLessThan(cy);
    expect(e.x).toBeLessThan(cx);
    for (const ship of [n, s, e]) {
      expect(Math.hypot(ship.x - cx, ship.y - cy)).toBeCloseTo(povOrbitReach(el), 9);
    }
    // Own line astern, closed: with the center read on the north of
    // the field (the zoom drive's seat), azimuth 0 leaves the own
    // line (y ≈ 1.35) BEHIND the ship — invisible — while azimuth π
    // puts the ship north of the field looking south and the own
    // line stands in front of her, face-on.
    const camS = orbitCam(0.75, 0.3, Math.PI, el);
    const camN = orbitCam(0.75, 0.3, 0, el);
    expect(projectPoint(camS, CXW, CYH, 0.75, 1.35).visible).toBe(true);
    expect(projectPoint(camN, CXW, CYH, 0.75, 1.35).visible).toBe(false);
  });

  test("elevation clamps: grazing and near-top-down are hard ends, and the fence guards hold at both", () => {
    expect(clampPovElevation(-1)).toBe(POV_ORBIT_ELEV_MIN);
    expect(clampPovElevation(9)).toBe(POV_ORBIT_ELEV_MAX);
    expect(clampPovElevation(POV_DEFAULTS.pitch)).toBe(POV_DEFAULTS.pitch);
    // At the grazing end the ship sinks and slides back; at the top
    // end she climbs and closes in over the center — the sphere, both
    // ways. Height + reach always recompose the radius.
    for (const el of [POV_ORBIT_ELEV_MIN, 0.5, POV_ORBIT_ELEV_MAX]) {
      expect(Math.hypot(povOrbitHeight(el), povOrbitReach(el))).toBeCloseTo(POV_ORBIT_DIST, 9);
    }
    expect(povOrbitHeight(POV_ORBIT_ELEV_MIN)).toBeLessThan(POV_HOVER_UNITS);
    expect(povOrbitHeight(POV_ORBIT_ELEV_MAX)).toBeGreaterThan(POV_HOVER_UNITS * 3);
  });

  test("the pan fence holds at azimuth PI: facing south, the center still stops at the field edge + margin", () => {
    const FW = 1.5;
    const FH = 1.5;
    const cam = orbitCam(0.75, 0.75, Math.PI, POV_DEFAULTS.pitch);
    // A ship whose center sits mid-field passes untouched…
    const out = clampPovPan(cam.x, cam.y, cam, FW, FH);
    expect(out.x).toBeCloseTo(cam.x, 9);
    expect(out.y).toBeCloseTo(cam.y, 9);
    // …and dragging the center past the south edge (the edge that was
    // ASTERN at azimuth 0) stops it at edge + margin, same fence.
    // Facing south, the center sits +reach SOUTH of the ship, so the
    // ship dragged far SOUTH is what pushes the center past the edge.
    const dragged = clampPovPan(cam.x, cam.y + 99, cam, FW, FH);
    const center = povOrbitCenter({ ...cam, x: dragged.x, y: dragged.y });
    expect(center.y).toBeCloseTo(FH + POV_PAN_MARGIN, 6);
    // Same at the grazing elevation — the fence never reads the tilt.
    const low = orbitCam(0.75, 0.75, Math.PI, POV_ORBIT_ELEV_MIN);
    const draggedLow = clampPovPan(low.x, low.y + 99, low, FW, FH);
    const centerLow = povOrbitCenter({ ...low, x: draggedLow.x, y: draggedLow.y });
    expect(centerLow.y).toBeCloseTo(FH + POV_PAN_MARGIN, 6);
  });

  test("gesture separation at the state level: horizontal travel turns ONLY azimuth, vertical ONLY elevation", () => {
    const s0 = { az: 0.4, el: POV_DEFAULTS.pitch };
    const horiz = povOrbitDrag(s0, 120, 0);
    expect(horiz.az).toBeCloseTo(0.4 + 120 * POV_ORBIT_AZ_PER_PX, 9);
    expect(horiz.el).toBe(s0.el); // untouched, bit for bit
    const vert = povOrbitDrag(s0, 0, -90); // fingers move UP: the camera climbs
    expect(vert.el).toBeCloseTo(POV_DEFAULTS.pitch + 90 * POV_ORBIT_EL_PER_PX, 9);
    expect(vert.az).toBe(s0.az);
    const still = povOrbitDrag(s0, 0, 0);
    expect(still).toEqual(s0);
    // Elevation travel ends at the fence, however hard the drag.
    expect(povOrbitDrag(s0, 0, -100000).el).toBe(POV_ORBIT_ELEV_MAX);
    expect(povOrbitDrag(s0, 0, 100000).el).toBe(POV_ORBIT_ELEV_MIN);
    // Azimuth wraps through ±π instead of accumulating: state stays
    // in (−π, π] and the swing is continuous across the seam.
    const wrapped = povOrbitDrag({ az: 3.1, el: s0.el }, 100, 0);
    expect(wrapped.az).toBeCloseTo(3.1 + 100 * POV_ORBIT_AZ_PER_PX - Math.PI * 2, 9);
    expect(wrapped.az).toBeLessThan(-2.0);
    expect(wrapped.az).toBeGreaterThan(-Math.PI);
    expect(wrapPovAngle(Math.PI + 0.25)).toBeCloseTo(-Math.PI + 0.25, 9);
    expect(wrapPovAngle(-Math.PI - 0.25)).toBeCloseTo(Math.PI - 0.25, 9);
    expect(wrapPovAngle(0.5)).toBe(0.5);
  });
});
