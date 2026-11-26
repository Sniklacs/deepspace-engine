// ground-radar.test.ts — the counting sense, gated on the tower:
// no tower on held ground → no contacts, ever; tower → ground-truth
// contacts from the fight's real member set, nearest first.
import { describe, expect, test } from "bun:test";
import { radarContacts, radarRead, radarTowerHeld, RADAR_EYE_M } from "./ground-radar";
import type { Beachhead, Bunker } from "../war/beachheads";
import type { ChorusMember } from "./ground-fight";

const VIEWER = "colony-me";
const ME = { colonyId: VIEWER, colonyName: "Me", worldId: "home" };
const FOE = { colonyId: "chorus", colonyName: "Chorus", worldId: "chorus" };

function bunker(partial: Partial<Bunker> & { id: string }): Bunker {
  return {
    sectorId: "sec-bh-t-0",
    x: 0.5,
    y: 0.5,
    depth: "mid",
    controller: null,
    garrison: null,
    conversion: null,
    ...partial,
  } as Bunker;
}

function beachhead(bunkers: Bunker[]): Beachhead {
  return { id: "bh-t", bunkers } as unknown as Beachhead;
}

function member(partial: Partial<ChorusMember> & { id: string }): ChorusMember {
  return {
    kind: "reaver",
    tier: 1,
    x: 0,
    z: 0,
    hp01: 1,
    state: "hold",
    standoff: 20,
    sinceShot: 9,
    sinceHit: 9,
    sinceDeath: 0,
    ...partial,
  } as ChorusMember;
}

const HERO = { x: 0, z: 0, yaw: Math.PI }; // facing south (shore, +... yaw π = S)

describe("radarTowerHeld — the gate", () => {
  test("tower on my held bunker → held", () => {
    const bh = beachhead([
      bunker({ id: "b1", controller: ME, emplaced: [{ kind: "radar-tower" } as never] }),
    ]);
    expect(radarTowerHeld(bh, VIEWER)).toBe(true);
  });

  test("tower on SOMEONE ELSE'S bunker → not held (their tower is not my sense)", () => {
    const bh = beachhead([
      bunker({ id: "b1", controller: FOE, emplaced: [{ kind: "radar-tower" } as never] }),
    ]);
    expect(radarTowerHeld(bh, VIEWER)).toBe(false);
  });

  test("my bunker with only a chaingun → no tower", () => {
    const bh = beachhead([
      bunker({ id: "b1", controller: ME, emplaced: [{ kind: "chaingun" } as never] }),
    ]);
    expect(radarTowerHeld(bh, VIEWER)).toBe(false);
  });

  test("garrison-held counts too", () => {
    const bh = beachhead([
      bunker({
        id: "b1",
        garrison: { owner: ME } as never,
        emplaced: [{ kind: "radar-tower" } as never],
      }),
    ]);
    expect(radarTowerHeld(bh, VIEWER)).toBe(true);
  });
});

describe("radarRead — no tower, no counts", () => {
  test("contacts are empty without the tower even with foes on the field", () => {
    const bh = beachhead([bunker({ id: "b1", controller: ME })]);
    const read = radarRead(bh, VIEWER, HERO, [member({ id: "m1", x: 5, z: 5 })]);
    expect(read.tower).toBe(false);
    expect(read.contacts).toEqual([]);
  });

  test("with the tower: living foes read with distance + bearing, dead excluded", () => {
    const bh = beachhead([
      bunker({ id: "b1", controller: ME, emplaced: [{ kind: "radar-tower" } as never] }),
    ]);
    const read = radarRead(bh, VIEWER, HERO, [
      member({ id: "near", x: 0, z: -10 }), // south of the hero — dead ahead (yaw π = S; +z is north)
      member({ id: "far", x: 30, z: -40 }),
      member({ id: "dead", x: 1, z: 1, state: "dead", hp01: 0 }),
    ]);
    expect(read.tower).toBe(true);
    expect(read.contacts.map((c) => c.id)).toEqual(["near", "far"]);
    expect(read.contacts[0].distM).toBeCloseTo(10, 5);
    expect(read.contacts[1].distM).toBeCloseTo(50, 5);
    // near is dead ahead-south of a south-facing hero: bearing ~180, rel ~0.
    expect(read.contacts[0].bearingDeg).toBeCloseTo(180, 0);
    expect(Math.abs(read.contacts[0].relDeg)).toBeLessThan(1);
  });

  test("beyond the eye reads nothing", () => {
    const out = radarContacts(HERO, [member({ id: "m", x: RADAR_EYE_M + 100, z: 0 })]);
    expect(out).toEqual([]);
  });
});
