// ground-radar-disc.test.ts — the orientation glass, pinned:
// hero at center, north up, the whole beachhead inside the rim, the
// selected gun's ring in TRUE meters (its rangeM never shrinks; the
// drawn radius rides the glass's sqrt range compression, Nov 8
// 2026), and enemy presence — and only enemy presence — lit inside
// the reach (the in-reach flags are true-meter exact).
import { describe, expect, test } from "bun:test";
import { buildRadarDisc, sceneToNorm, SECTION_M, type RadarDiscInput } from "./ground-radar-disc";
import { FIELD_W, compassDeg } from "./ground-model";
import { TURRETS, type Beachhead } from "../war/beachheads";

const VIEWER = "colony-me";

function beachhead(sectors: number): Beachhead {
  return {
    id: "bh-t",
    sectors: Array.from({ length: sectors }, (_, i) => ({ id: `sec-${i}` })),
    bunkers: [],
  } as unknown as Beachhead;
}

/** Default stage: 3-sector beachhead, hero at the field's center
 *  (norm 0.5/0.5), facing south (yaw π — the spawn facing). */
function input(partial: Partial<RadarDiscInput> = {}): RadarDiscInput {
  return {
    beachhead: beachhead(3),
    viewerColonyId: VIEWER,
    hero: { x: 0, z: 0, yaw: Math.PI },
    bunkers: [],
    turrets: [],
    bases: [],
    contacts: [],
    gun: null,
    ...partial,
  };
}

describe("his own machines + squads (radar detail, Nov 6 2026)", () => {
  test("a vehicle standing where the hero stands plots at the center — the seat test", () => {
    const m = buildRadarDisc(input({ vehicles: [{ id: "buggy", kind: "buggy", x: 0, z: 0 }] }));
    expect(m.vehicles.length).toBe(1);
    expect(m.vehicles[0].kind).toBe("buggy");
    expect(m.vehicles[0].at.x).toBeCloseTo(0, 6);
    expect(m.vehicles[0].at.y).toBeCloseTo(0, 6);
  });

  test("a vehicle east of the hero plots east at the scene's own scale; a squad north plots up", () => {
    // 52 scene meters east = a tenth of the field's width; on the
    // 3-sector grid that is 0.1 × 3 sections of true meters. The
    // glass compresses radius by sqrt (range compression, Nov 8
    // 2026): bearings exact, distance order true, near field open.
    const m = buildRadarDisc(
      input({
        vehicles: [{ id: "buggy", kind: "buggy", x: 52, z: 0 }],
        troops: [{ id: "squad-2", x: 0, z: 32 }],
      }),
    );
    const halfX = (3 * SECTION_M) / 2;
    const rim = Math.hypot(halfX, SECTION_M / 2);
    expect(m.vehicles[0].at.x).toBeCloseTo(Math.sqrt((0.1 * 3 * SECTION_M) / rim), 6);
    expect(m.vehicles[0].at.y).toBeCloseTo(0, 6);
    // 32 scene meters north (z+ = rear = north on this field) =
    // 0.1 of the depth = 0.1 section of true meters, plotted UP (-y).
    expect(m.troops[0].at.x).toBeCloseTo(0, 6);
    expect(m.troops[0].at.y).toBeCloseTo(-Math.sqrt((0.1 * SECTION_M) / rim), 6);
  });

  test("RANGE COMPRESSION (Leg E, Nov 8 2026): the near field opens — 1% of the rim's distance plots at 10% of the radius", () => {
    // A squad 1% of the rim away from the hero used to plot at 0.01
    // — under the hero dot. Under sqrt it plots at 0.1: findable.
    // (Scene x for a true distance d east on a 3-sector grid:
    // d = (x / FIELD_W) × 3 × SECTION_M.)
    const rim = Math.hypot((3 * SECTION_M) / 2, SECTION_M / 2);
    const dTrue = 0.01 * rim;
    const x = (dTrue / (3 * SECTION_M)) * FIELD_W;
    const m = buildRadarDisc(input({ troops: [{ id: "squad-1", x, z: 0 }] }));
    expect(Math.hypot(m.troops[0].at.x, m.troops[0].at.y)).toBeCloseTo(0.1, 3);
  });

  test("the command ship keeps its own kind on the model — the glass draws it its own glyph (Leg E ext, Nov 8 2026)", () => {
    const m = buildRadarDisc(
      input({
        vehicles: [
          { id: "buggy", kind: "buggy", x: 10, z: 0 },
          { id: "ship", kind: "ship", x: -10, z: 0 },
        ],
      }),
    );
    expect(m.vehicles.find((v) => v.id === "ship")!.kind).toBe("ship");
    expect(m.vehicles.find((v) => v.id === "buggy")!.kind).toBe("buggy");
  });

  test("no vehicles or troops handed in — none invented", () => {
    const m = buildRadarDisc(input());
    expect(m.vehicles).toEqual([]);
    expect(m.troops).toEqual([]);
  });
});

describe("AVATARS (owner, Nov 8 2026 — heroes on the radar, marked)", () => {
  test("an avatar plots at his own stand, carrying his relationship — mine, aligned, neutral", () => {
    const m = buildRadarDisc(
      input({
        avatars: [
          { id: "own", x: 0, z: 0, relation: "mine" },
          { id: "ally", x: 10, z: 0, relation: "aligned" },
          { id: "stranger", x: -10, z: 0, relation: "neutral" },
        ],
      }),
    );
    expect(m.avatars.length).toBe(3);
    expect(m.avatars.find((a) => a.id === "own")!.relation).toBe("mine");
    expect(m.avatars.find((a) => a.id === "own")!.at.x).toBeCloseTo(0, 6);
    expect(m.avatars.find((a) => a.id === "ally")!.relation).toBe("aligned");
    expect(m.avatars.find((a) => a.id === "stranger")!.relation).toBe("neutral");
    // individuals plot as individuals: three stands, not one unit mark
    expect(new Set(m.avatars.map((a) => `${a.at.x.toFixed(3)},${a.at.y.toFixed(3)}`)).size).toBe(3);
  });

  test("no avatars handed in — none invented (and the enemy is never an avatar: he arrives as a contact or not at all)", () => {
    const m = buildRadarDisc(input({ contacts: [{ id: "foe-1", x: 5, z: 5 }] }));
    expect(m.avatars).toEqual([]);
    expect(m.contacts.map((c) => c.id)).toEqual(["foe-1"]);
  });

  test("ONE COMMANDER PER MACHINE (owner, Nov 8 2026): a hero seated in a standing vehicle draws no avatar of his own — the machine's mark carries him", () => {
    const m = buildRadarDisc(
      input({
        vehicles: [{ id: "buggy", kind: "buggy", x: 10, z: 0 }],
        avatars: [
          { id: "driver", x: 10, z: 0, relation: "mine", seatedIn: "buggy" },
          { id: "walker", x: -10, z: 0, relation: "mine" },
        ],
      }),
    );
    expect(m.avatars.map((a) => a.id)).toEqual(["walker"]);
    expect(m.vehicles.length).toBe(1);
  });

  test("a seated hero whose machine does NOT stand keeps his avatar — the drop needs the machine on the glass", () => {
    const m = buildRadarDisc(
      input({ avatars: [{ id: "driver", x: 10, z: 0, relation: "mine", seatedIn: "buggy" }] }),
    );
    expect(m.avatars.map((a) => a.id)).toEqual(["driver"]);
  });
});

describe("SHIPS — the pentagon and the crown slot (owner refinement, Nov 8 2026)", () => {
  test("the command ship's flag rides the blip; an ordinary ship carries no flag", () => {
    const m = buildRadarDisc(
      input({
        vehicles: [
          { id: "ship", kind: "ship", x: 0, z: 0, commandShip: true },
          { id: "buggy", kind: "buggy", x: 5, z: 0 },
        ],
      }),
    );
    expect(m.vehicles.find((v) => v.id === "ship")!.commandShip).toBe(true);
    expect(m.vehicles.find((v) => v.id === "buggy")!.commandShip).toBe(false);
  });
});

describe("ENEMY HERO PRESENCE on the model (presence, not precision)", () => {
  test("a reading becomes a SECTOR: bearing carried, band widened around his distance — rOut strictly beyond rIn at every firmness", () => {
    const vague = buildRadarDisc(
      input({ heroPresence: [{ id: "h1", bearingDeg: 90, distM: 60, firmness: 0.1, halfWidthDeg: 53, distSpread: 0.55 }] }),
    );
    const s = vague.heroPresence[0];
    expect(s.midDeg).toBe(90);
    expect(s.rOut).toBeGreaterThan(s.rIn);
    expect(s.rIn).toBeGreaterThan(0);
    const firm = buildRadarDisc(
      input({ heroPresence: [{ id: "h1", bearingDeg: 90, distM: 60, firmness: 0.95, halfWidthDeg: 10.5, distSpread: 0.11 }] }),
    );
    // firmer = a NARROWER band around the same distance, never a point
    expect(firm.heroPresence[0].rOut - firm.heroPresence[0].rIn).toBeLessThan(s.rOut - s.rIn);
    expect(firm.heroPresence[0].rOut).toBeGreaterThan(firm.heroPresence[0].rIn);
  });

  test("no readings handed in — no sectors invented", () => {
    expect(buildRadarDisc(input()).heroPresence).toEqual([]);
  });
});

describe("THE DOOR (no death-dodge, Nov 6 2026)", () => {
  test("the door plots on the shared projection — rear of the hero, up the glass, exact distance", () => {
    // The command center's door stands at scene (0, 125); the hero
    // at the field's center. 125 scene meters of depth = 125/320 of
    // the section's true depth, plotted UP (-y: the rear reads as
    // north on this field, the same truth every blip rides).
    const m = buildRadarDisc(input({ door: { x: 0, z: 125 } }));
    const rim = Math.hypot(1.5 * SECTION_M, 0.5 * SECTION_M);
    expect(m.door).not.toBeNull();
    expect(m.door!.x).toBeCloseTo(0, 6);
    expect(m.door!.y).toBeCloseTo(-Math.sqrt(((125 / 320) * SECTION_M) / rim), 6);
    // Inside the rim — the whole-front scale always holds the door.
    expect(Math.hypot(m.door!.x, m.door!.y)).toBeLessThan(1);
  });

  test("a hero standing at the door plots it at the center — the step-through stand", () => {
    const m = buildRadarDisc(input({ hero: { x: 0, z: 125, yaw: 0 }, door: { x: 0, z: 125 } }));
    expect(m.door!.x).toBeCloseTo(0, 6);
    expect(m.door!.y).toBeCloseTo(0, 6);
  });

  test("no door handed in — none invented", () => {
    const m = buildRadarDisc(input());
    expect(m.door).toBeNull();
  });
});

describe("the disc's frame", () => {
  test("the hero stands at the center; his stand reads back in normalized coords", () => {
    const m = buildRadarDisc(input());
    expect(m.heroNorm).toEqual({ x: 0.5, y: 0.5 });
    // Facing rides the header compass's own truth.
    expect(m.headingDeg).toBe(compassDeg(Math.PI));
  });

  test("the rim is the farthest beachhead corner — the whole front fits", () => {
    const m = buildRadarDisc(input());
    // 3 sectors across (3 × 1609.34), one deep; hero dead center.
    const halfX = (3 * SECTION_M) / 2;
    const halfY = SECTION_M / 2;
    expect(m.rimM).toBeCloseTo(Math.hypot(halfX, halfY), 6);
  });

  test("every bunker on the front plots inside the rim, from any stand", () => {
    const spots: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [0.5, 0.5],
      [0.13, 0.87],
    ];
    for (const [hx, hz] of [
      [0, 0],
      [-FIELD_W / 2, -160],
      [FIELD_W / 2, 160],
    ] as const) {
      const m = buildRadarDisc(
        input({
          hero: { x: hx, z: hz, yaw: 0 },
          bunkers: spots.map(([nx, ny], i) => ({ id: `b${i}`, nx, ny, holder: "none" as const })),
        }),
      );
      for (const b of m.bunkers) {
        expect(Math.hypot(b.at.x, b.at.y) <= 1.000001).toBe(true);
      }
    }
  });

  test("north is up, east is right — the shore (norm y 0) falls BELOW the hero", () => {
    const m = buildRadarDisc(
      input({
        bunkers: [
          { id: "rear", nx: 0.5, ny: 1, holder: "none" },
          { id: "shore", nx: 0.5, ny: 0, holder: "none" },
          { id: "east", nx: 1, ny: 0.5, holder: "none" },
        ],
      }),
    );
    const rear = m.bunkers.find((b) => b.id === "rear")!;
    const shore = m.bunkers.find((b) => b.id === "shore")!;
    const east = m.bunkers.find((b) => b.id === "east")!;
    expect(rear.at.y).toBeLessThan(0); // up the glass
    expect(shore.at.y).toBeGreaterThan(0); // down the glass
    expect(east.at.x).toBeGreaterThan(0);
    expect(east.at.y).toBeCloseTo(0, 9);
  });

  test("the frame is the beachhead's own rectangle, corners inside the rim", () => {
    const m = buildRadarDisc(input({ hero: { x: 130, z: -80, yaw: 0 } }));
    expect(m.frame).toHaveLength(4);
    for (const c of m.frame) expect(Math.hypot(c.x, c.y) <= 1.000001).toBe(true);
    // Shore corners (norm y 0) sit below the hero's stand; rear above.
    expect(m.frame[0].y).toBeGreaterThan(0);
    expect(m.frame[2].y).toBeLessThan(0);
  });

  test("bases and own turrets plot on the same grid", () => {
    const m = buildRadarDisc(
      input({
        bases: [{ id: "fb", nx: 1, ny: 0.5 }],
        turrets: [{ id: "gt", x: FIELD_W / 2, z: 0 }],
      }),
    );
    // Both stand at norm (1, 0.5) — one given in normalized coords,
    // one in scene meters — and must land on the same point.
    expect(m.bases[0].at.x).toBeCloseTo(m.turrets[0].at.x, 9);
    expect(m.bases[0].at.y).toBeCloseTo(m.turrets[0].at.y, 9);
    expect(sceneToNorm(FIELD_W / 2, 0)).toEqual({ nx: 1, ny: 0.5 });
  });
});

describe("the optics ring", () => {
  test("no selected gun → no ring, nothing lit", () => {
    const m = buildRadarDisc(
      input({ bunkers: [{ id: "foe", nx: 0.5, ny: 0.5, holder: "chorus" }] }),
    );
    expect(m.ring).toBeNull();
    expect(m.bunkers[0].inRange).toBe(false);
  });

  test("the Trebuchet's ring: rangeM in true meters — bigger than the glass, clipped not shrunk", () => {
    const m = buildRadarDisc(input({ gun: { kind: "trebuchet", x: 0, z: 0 } }));
    expect(m.ring).not.toBeNull();
    expect(m.ring!.kind).toBe("trebuchet");
    expect(m.ring!.rangeM).toBe(4828);
    // The ring rides the disc's own (compressed) scale: 4,828 true
    // meters against a ~2,545 m rim overflows — and that overflow
    // IS the truth. The gun stands at the hero: r = sqrt(range/rim).
    expect(m.ring!.r).toBeCloseTo(Math.sqrt(4828 / m.rimM), 6);
    expect(m.ring!.r).toBeGreaterThan(1);
    expect(m.ring!.cx).toBeCloseTo(0, 9);
    expect(m.ring!.cy).toBeCloseTo(0, 9);
  });

  test("enemy presence inside the reach lights; outside stays dark; his own ground never lights", () => {
    // The Thresher (2,414 m on the roster) stands at norm (0.5, 0.5)
    // → scene (0,0). One section = 1,609.34 m: norm x 0.6 is ~483 m
    // east (well inside), the far corner (1, 1) is ~2,545 m out
    // (beyond the reach).
    const m = buildRadarDisc(
      input({
        gun: { kind: "rocket-turret", x: 0, z: 0 },
        bunkers: [
          { id: "near-foe", nx: 0.6, ny: 0.5, holder: "chorus" },
          { id: "far-foe", nx: 1, ny: 1, holder: "other" },
          { id: "near-mine", nx: 0.6, ny: 0.5, holder: "mine" },
          { id: "near-empty", nx: 0.6, ny: 0.5, holder: "none" },
        ],
        contacts: [{ id: "c1", x: 26, z: 0 }], // scene 26 m east of center ≈ norm 0.55 — inside
      }),
    );
    const by = (id: string) => m.bunkers.find((b) => b.id === id)!;
    expect(by("near-foe").inRange).toBe(true);
    expect(by("far-foe").inRange).toBe(false);
    expect(by("near-mine").inRange).toBe(false);
    expect(by("near-empty").inRange).toBe(false);
    expect(m.contacts[0].inRange).toBe(true);
    expect(m.ring!.rangeM).toBe(TURRETS["rocket-turret"].rangeM);
  });
});
