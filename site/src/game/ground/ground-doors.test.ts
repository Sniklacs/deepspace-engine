import { describe, expect, test } from "bun:test";
import {
  MAX_GROUND_DOORS,
  commandDoorCrossing,
  doorNameFor,
  doorWalkSteer,
  nearestCrossableDoor,
  placeDoor,
  strikeDoor,
  type GroundDoor,
} from "./ground-doors";

const CMD = { x: 0, z: 125 };

describe("ground doors — the four crossings", () => {
  test("placement stands until the cap; the fifth is refused with the list unchanged", () => {
    let doors: GroundDoor[] = [];
    const spots: Array<[number, number]> = [[-40, -40], [40, -40], [-40, 40], [40, 40]];
    spots.forEach(([x, z], i) => {
      const r = placeDoor(doors, `d${i}`, x, z);
      expect(r.ok).toBe(true);
      if (r.ok) doors = r.doors;
    });
    expect(doors.length).toBe(MAX_GROUND_DOORS);
    const fifth = placeDoor(doors, "d5", 0, 0);
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) {
      expect(fifth.reason).toBe("cap");
      expect(fifth.doors).toBe(doors);
    }
  });

  test("doors are named by the side they stand on; a shared side falls back to a number", () => {
    expect(doorNameFor(5, -60, [])).toBe("North door");
    expect(doorNameFor(5, 60, [])).toBe("South door");
    expect(doorNameFor(60, 5, [])).toBe("East door");
    expect(doorNameFor(-60, 5, [])).toBe("West door");
    const north: GroundDoor = { id: "a", name: "North door", x: 0, z: -50 };
    const second = doorNameFor(-8, -70, [north]);
    expect(second === "North door").toBe(false);
    expect(second.startsWith("Door ")).toBe(true);
  });

  test("strike takes a door down and never touches the others", () => {
    const doors: GroundDoor[] = [
      { id: "a", name: "North door", x: 0, z: -50 },
      { id: "b", name: "East door", x: 50, z: 0 },
    ];
    expect(strikeDoor(doors, "a").map((d) => d.id)).toEqual(["b"]);
    expect(strikeDoor(doors, "zzz")).toEqual(doors);
  });

  test("the command door crosses under its own name and never counts as built", () => {
    const c = commandDoorCrossing(CMD);
    expect(c.id).toBe("command");
    expect(c.name).toBe("Command door");
  });

  test("crossing range: the nearest door inside the radius wins; outside, silence", () => {
    const doors: GroundDoor[] = [{ id: "a", name: "North door", x: 0, z: -50 }];
    // Standing on the built door.
    expect(nearestCrossableDoor(doors, CMD, 1, -49)?.id).toBe("a");
    // Standing at the command door.
    expect(nearestCrossableDoor(doors, CMD, 0, 124)?.id).toBe("command");
    // Out in the country, near nothing.
    expect(nearestCrossableDoor(doors, CMD, -100, 0)).toBeNull();
    // Between both, the nearer wins (4 m from built, 6 m from command).
    const mid = nearestCrossableDoor(
      [{ id: "a", name: "South door", x: 0, z: 119 }],
      CMD,
      0,
      123,
    );
    expect(mid?.id).toBe("command");
    expect(mid !== null && mid.distM <= 2.5).toBe(true);
  });
});

describe("door walk-to — the tap's answer is movement", () => {
  test("a door dead ahead walks him straight (fwd only)", () => {
    // yaw 0 faces +z; the door stands 10 m along +z.
    const s = doorWalkSteer(0, 0, 0, 0, 10);
    expect(s.dist).toBe(10);
    expect(s.fwd).toBeCloseTo(1, 5);
    expect(s.strafe).toBeCloseTo(0, 5);
  });
  test("a door to his right reads as strafe (yaw 0, door on +x)", () => {
    const s = doorWalkSteer(0, 0, 0, 10, 0);
    expect(s.fwd).toBeCloseTo(0, 5);
    expect(s.strafe).toBeCloseTo(1, 5);
  });
  test("the steer is view-relative: facing the door is straight at any yaw", () => {
    const yaw = Math.PI / 3;
    const tx = Math.sin(yaw) * 8;
    const tz = Math.cos(yaw) * 8;
    const s = doorWalkSteer(0, 0, yaw, tx, tz);
    expect(s.fwd).toBeCloseTo(1, 5);
    expect(s.strafe).toBeCloseTo(0, 5);
  });
  test("a door behind him walks him backward (he turns by walking, not by camera)", () => {
    const s = doorWalkSteer(0, 0, 0, 0, -10);
    expect(s.fwd).toBeCloseTo(-1, 5);
  });
  test("the pace eases inside 2 m but never stalls above the floor", () => {
    const near = doorWalkSteer(0, 0, 0, 0, 1);
    expect(near.fwd).toBeCloseTo(0.5, 5);
    const step = doorWalkSteer(0, 0, 0, 0, 0.4);
    expect(step.fwd).toBeCloseTo(0.35, 5);
    const on = doorWalkSteer(3, 4, 0, 3, 4);
    expect(on.dist).toBe(0);
    expect(on.fwd).toBe(0);
  });
});
