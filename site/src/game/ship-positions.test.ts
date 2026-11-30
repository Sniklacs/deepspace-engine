import { describe, expect, test as it } from "bun:test";
import {
  emptyWorldShips,
  normalizeWorldShips,
  presenceGradeFor,
  pruneShipPositions,
  shipBandOf,
  SHIP_POSITION_TTL_MS,
  type ShipPositionEntry,
  type WorldShipsFile,
} from "./ship-positions";

const NOW = 1_700_000_000_000;

function entry(partial: Partial<ShipPositionEntry>): ShipPositionEntry {
  return {
    colonyId: "other",
    frame: "planet",
    beltIndex: null,
    x: 0,
    z: 1000,
    altitudeM: 500,
    cloaked: false,
    updatedAt: NOW,
    ...partial,
  };
}

function fileOf(...entries: ShipPositionEntry[]): WorldShipsFile {
  const f = emptyWorldShips();
  for (const e of entries) f.ships[e.colonyId] = e;
  return f;
}

const READER = { colonyId: "me", frame: "planet" as const, beltIndex: null, x: 0, z: 0, rangeM: 2414 };

describe("ship positions — the presence-grade read (the scan intel law)", () => {
  it("bands: close under 500, near under 1500, far beyond", () => {
    expect(shipBandOf(100)).toBe("close");
    expect(shipBandOf(499)).toBe("close");
    expect(shipBandOf(500)).toBe("near");
    expect(shipBandOf(1499)).toBe("near");
    expect(shipBandOf(1500)).toBe("far");
  });

  it("a foreign hull reads as bearing point + band — and NOTHING else", () => {
    const f = fileOf(entry({ x: 300, z: 400 })); // 500 m NE-ish
    const grades = presenceGradeFor(f, READER, NOW);
    expect(grades.length).toBe(1);
    expect(grades[0].bearingPoint).toBe("NE");
    expect(grades[0].band).toBe("near"); // exactly 500 → near
    // The shape carries no coordinates, no name, no colony — ever.
    expect(Object.keys(grades[0]).sort()).toEqual(["band", "bearingIdx", "bearingPoint"]);
  });

  it("a CLOAKED hull gives not even the contact", () => {
    const f = fileOf(entry({ cloaked: true }));
    expect(presenceGradeFor(f, READER, NOW)).toEqual([]);
  });

  it("own hull, stale posts, out-of-range and other frames all read empty", () => {
    expect(presenceGradeFor(fileOf(entry({ colonyId: "me" })), READER, NOW)).toEqual([]);
    expect(presenceGradeFor(fileOf(entry({ updatedAt: NOW - SHIP_POSITION_TTL_MS - 1 })), READER, NOW)).toEqual([]);
    expect(presenceGradeFor(fileOf(entry({ z: 3000 })), READER, NOW)).toEqual([]);
    expect(presenceGradeFor(fileOf(entry({ frame: "pocket" })), READER, NOW)).toEqual([]);
    expect(presenceGradeFor(fileOf(entry({ frame: "belt", beltIndex: 1 })), READER, NOW)).toEqual([]);
  });

  it("belts read their own field only; the pocket reads the pocket", () => {
    const beltReader = { colonyId: "me", frame: "belt" as const, beltIndex: 1, x: 0, z: 0, rangeM: 2600 };
    const f = fileOf(
      entry({ colonyId: "a", frame: "belt", beltIndex: 1, x: 100, z: 0 }),
      entry({ colonyId: "b", frame: "belt", beltIndex: 2, x: 100, z: 0 }),
    );
    const grades = presenceGradeFor(f, beltReader, NOW);
    expect(grades.length).toBe(1);
    expect(grades[0].bearingPoint).toBe("E");
    const pocketReader = { colonyId: "me", frame: "pocket" as const, beltIndex: null, x: 0, z: 0, rangeM: 2600 };
    const pf = fileOf(entry({ frame: "pocket", x: 0, z: -800 }));
    expect(presenceGradeFor(pf, pocketReader, NOW)[0].bearingPoint).toBe("S");
  });

  it("prune drops the silent; normalize tolerates junk", () => {
    const f = fileOf(entry({ updatedAt: NOW - SHIP_POSITION_TTL_MS - 5 }), entry({ colonyId: "fresh" }));
    pruneShipPositions(f, NOW);
    expect(Object.keys(f.ships)).toEqual(["fresh"]);
    const n = normalizeWorldShips({ version: 1, ships: { x: { frame: "belt", x: "junk" } as never, y: null as never } });
    expect(n.ships.x.frame).toBe("belt");
    expect(n.ships.x.x).toBe(0);
    expect(n.ships.y).toBeUndefined();
  });
});
