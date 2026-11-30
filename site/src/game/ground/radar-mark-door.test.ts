// radar-mark-door.test.ts — THE RADAR MARK'S DOOR (owner defect,
// Nov 30 2026): every mark kind the standing glass can name routes
// to the ground's own door for it, with the target's identity
// carried through unchanged — or honestly routes nowhere, where
// the designation itself is the answer (enemy kinds, waypoints,
// bunkers, site guns). The ids below are the ids the disc tick
// actually builds (GroundView's disc tick + ground-radar-disc's
// tapCandidates), not invented shapes.
import { describe, expect, test } from "bun:test";
import { radarMarkDoor } from "./radar-mark-door";

describe("radarMarkDoor — his own marks open their ground doors", () => {
  test("a squad mark opens that squad's wheel, by number", () => {
    expect(radarMarkDoor({ kind: "squad", id: "squad-2" })).toEqual({ door: "squad-wheel", squadN: 2 });
    expect(radarMarkDoor({ kind: "squad", id: "squad-12" })).toEqual({ door: "squad-wheel", squadN: 12 });
  });

  test("an avatar mark opens ITS squad's wheel (avatar-<n>-<member>)" , () => {
    expect(radarMarkDoor({ kind: "avatar", id: "avatar-3-1" })).toEqual({ door: "squad-wheel", squadN: 3 });
    expect(radarMarkDoor({ kind: "avatar", id: "avatar-1-0" })).toEqual({ door: "squad-wheel", squadN: 1 });
  });

  test("his machines open the machine wheel, by kind", () => {
    expect(radarMarkDoor({ kind: "buggy", id: "buggy" })).toEqual({ door: "vehicle-wheel", vehicle: "buggy" });
    expect(radarMarkDoor({ kind: "ship", id: "ship" })).toEqual({ door: "vehicle-wheel", vehicle: "ship" });
  });

  test("a fielded pack turret (gp-<id>) opens the turret card under the FIELDED id", () => {
    expect(radarMarkDoor({ kind: "turret", id: "gp-t-417" })).toEqual({ door: "turret-card", fieldedId: "t-417" });
  });

  test("a forward base mark fires the base's own door, by site id", () => {
    expect(radarMarkDoor({ kind: "base", id: "fb-site-9" })).toEqual({ door: "forward-base", siteId: "fb-site-9" });
  });

  test("the command door's mark lights the guide — the way home", () => {
    expect(radarMarkDoor({ kind: "door", id: "door" })).toEqual({ door: "guide" });
  });
});

describe("radarMarkDoor — the designation-only kinds stay designation-only", () => {
  test("enemy kinds route nowhere here (their wheel rides the designation)", () => {
    expect(radarMarkDoor({ kind: "contact", id: "m-1" })).toBeNull();
    expect(radarMarkDoor({ kind: "presence", id: "hero-9" })).toBeNull();
  });

  test("a waypoint routes nowhere here (its tap seats it active)", () => {
    expect(radarMarkDoor({ kind: "waypoint", id: "wp-1" })).toBeNull();
  });

  test("a bunker routes nowhere here (no bunker door stands in the ground surface)", () => {
    expect(radarMarkDoor({ kind: "bunker", id: "bk-1" })).toBeNull();
  });

  test("a site turret (not a gp- fielded gun) routes nowhere here", () => {
    expect(radarMarkDoor({ kind: "turret", id: "sp-box-22" })).toBeNull();
    expect(radarMarkDoor({ kind: "turret", id: "gp-" })).toBeNull();
  });

  test("malformed ids route nowhere instead of misfiring a door", () => {
    expect(radarMarkDoor({ kind: "squad", id: "squad-x" })).toBeNull();
    expect(radarMarkDoor({ kind: "avatar", id: "avatar-1" })).toBeNull();
    expect(radarMarkDoor({ kind: "nonsense", id: "squad-1" })).toBeNull();
  });
});
