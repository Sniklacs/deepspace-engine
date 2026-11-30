// ground-radar.test.ts — the counting sense, gated on the tower:
// no tower on held ground → no contacts, ever; tower → ground-truth
// contacts from the fight's real member set, nearest first.
import { describe, expect, test } from "bun:test";
import { radarContacts, radarGrade, radarRead, radarTowerHeld, RADAR_EYE_M, SMALL_RADAR_EYE_M } from "./ground-radar";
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

describe("radarRead — no tower: the counting sense stays dark, the fight plots", () => {
  // Hans, Nov 26 2026 (his own first-fight defect): without a tower the
  // disc still plots the enemies in the fight you're in — the sight
  // doctrine the nameplates serve (inside SIGHT_RANGE_M, or engaged).
  // Unengaged contacts beyond sight stay the tower's alone.
  test("a foe inside sight range plots red without a tower", () => {
    const bh = beachhead([bunker({ id: "b1", controller: ME })]);
    const read = radarRead(bh, VIEWER, HERO, [member({ id: "m1", x: 5, z: 5 })]);
    expect(read.tower).toBe(false);
    expect(read.contacts.map((c) => c.id)).toEqual(["m1"]);
  });

  test("a foe beyond sight but ENGAGED (fired within the window) plots", () => {
    const bh = beachhead([bunker({ id: "b1", controller: ME })]);
    const read = radarRead(bh, VIEWER, HERO, [
      member({ id: "shooter", x: 300, z: 0, sinceShot: 0.5 }),
      member({ id: "hit", x: -300, z: 0, sinceHit: 1.0 }),
    ]);
    expect(read.tower).toBe(false);
    expect(read.contacts.map((c) => c.id).sort()).toEqual(["hit", "shooter"]);
  });

  test("a foe beyond sight and unengaged stays dark without the tower", () => {
    const bh = beachhead([bunker({ id: "b1", controller: ME })]);
    const read = radarRead(bh, VIEWER, HERO, [member({ id: "far", x: 300, z: 0 })]);
    expect(read.tower).toBe(false);
    expect(read.contacts).toEqual([]);
  });

  test("no tower and no fight reads no contacts at all", () => {
    const bh = beachhead([bunker({ id: "b1", controller: ME })]);
    const read = radarRead(bh, VIEWER, HERO, []);
    expect(read.tower).toBe(false);
    expect(read.contacts).toEqual([]);
  });

  test("the dead never plot, tower or not", () => {
    const bh = beachhead([bunker({ id: "b1", controller: ME })]);
    const read = radarRead(bh, VIEWER, HERO, [
      member({ id: "dead", x: 5, z: 5, state: "dead", hp01: 0 }),
    ]);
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

describe("radar grades — the Small Radar (Hans, Nov 26 2026)", () => {
  const smallBh = () =>
    beachhead([bunker({ id: "b1", controller: ME, emplaced: [{ kind: "small-radar" } as never] })]);

  test("the small eye is half the tower's (the struck pencil)", () => {
    expect(SMALL_RADAR_EYE_M).toBe(Math.round(RADAR_EYE_M / 2));
  });

  test("small radar held: contacts inside its reach read, beyond it stay dark", () => {
    const read = radarRead(smallBh(), VIEWER, HERO, [
      member({ id: "inside", x: SMALL_RADAR_EYE_M - 100, z: 0 }),
      member({ id: "beyond", x: SMALL_RADAR_EYE_M + 500, z: 0 }),
    ]);
    expect(read.tower).toBe(true);
    expect(read.grade).toBe("small");
    expect(read.contacts.map((c) => c.id)).toEqual(["inside"]);
  });

  test("grade reads: small only → small; tower only → big; none → null", () => {
    expect(radarGrade(smallBh(), VIEWER)).toBe("small");
    const bigBh = beachhead([
      bunker({ id: "b1", controller: ME, emplaced: [{ kind: "radar-tower" } as never] }),
    ]);
    expect(radarGrade(bigBh, VIEWER)).toBe("big");
    expect(radarGrade(beachhead([bunker({ id: "b1", controller: ME })]), VIEWER)).toBeNull();
  });

  test("a small radar on SOMEONE ELSE'S bunker is not my sense", () => {
    const bh = beachhead([
      bunker({ id: "b1", controller: FOE, emplaced: [{ kind: "small-radar" } as never] }),
    ]);
    expect(radarGrade(bh, VIEWER)).toBeNull();
  });

  test("BOTH held: the big tower's reach governs", () => {
    const bh = beachhead([
      bunker({ id: "b1", controller: ME, emplaced: [{ kind: "small-radar" } as never] }),
      bunker({ id: "b2", controller: ME, emplaced: [{ kind: "radar-tower" } as never] }),
    ]);
    const read = radarRead(bh, VIEWER, HERO, [
      member({ id: "far", x: SMALL_RADAR_EYE_M + 500, z: 0 }), // beyond small, inside big
    ]);
    expect(read.grade).toBe("big");
    expect(read.contacts.map((c) => c.id)).toEqual(["far"]);
  });
});
