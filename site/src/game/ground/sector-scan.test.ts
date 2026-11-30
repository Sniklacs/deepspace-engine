// SECTOR SCAN — the model's pins: belt rocks become classified mass
// anomalies with honest read lines; berthed hulls become ship
// contacts standing MINE; the compass math reads the planet frame's
// own directions. No faked contacts anywhere: an empty berth book
// is an empty read.
import { describe, expect, test } from "bun:test";
import { beltsOfWorld, spaceBelt } from "../space-belts";
import {
  BELT_RIM_FRACTION,
  bearingOf,
  beltScanContacts,
  berthedShipContacts,
  contactDistance,
  contactsInRange,
  distanceLine,
  massClassOf,
  orbitBeltContacts,
} from "./sector-scan";

describe("sector scan — belt anomalies", () => {
  const belt = spaceBelt("draconians-world", 0);

  test("every rock in the field is a contact, all anomalies, no stance", () => {
    const cs = beltScanContacts(belt, {}, []);
    expect(cs.length).toBe(belt.rocks.length);
    expect(cs.every((c) => c.cls === "anomaly")).toBe(true);
    expect(cs.every((c) => c.standing === "system")).toBe(true);
  });

  test("mass classes split the field: Victors read Great, mining bodies split light/heavy", () => {
    const cs = beltScanContacts(belt, {}, []);
    const victors = cs.filter((c) => c.classLine.includes("Victor rock"));
    expect(victors.length).toBe(3);
    expect(victors.every((c) => c.classLine.startsWith("Great mass"))).toBe(true);
    const mining = cs.filter((c) => c.classLine.includes("mining rock"));
    expect(mining.length).toBe(24);
    expect(mining.some((c) => c.classLine.startsWith("Light mass"))).toBe(true);
    expect(massClassOf(900)).toBe("Light mass");
    expect(massClassOf(3000)).toBe("Heavy mass");
    expect(massClassOf(9000)).toBe("Great mass");
  });

  test("the LEFT line prices the wear from the lives read", () => {
    const rock = belt.rocks[0];
    const cs = beltScanContacts(belt, { [rock.id]: { workedUnits: 100 } }, []);
    const c = cs.find((x) => x.id === rock.id)!;
    const left = c.lines.find((l) => l.label === "Left")!;
    expect(left.value).toBe(`${Math.floor(rock.yieldTotal - 100).toLocaleString("en-US")} units`);
  });

  test("a Victor's claim line names the holding honestly", () => {
    const victor = belt.rocks.find((r) => r.kind === "victor")!;
    const open = beltScanContacts(belt, {}, []).find((c) => c.id === victor.id)!;
    expect(open.lines.find((l) => l.label === "Claim")?.value).toContain("Unclaimed");
    const yours = beltScanContacts(belt, {}, [{ rockId: victor.id, holderId: "me", claimedAt: 1, yours: true }])
      .find((c) => c.id === victor.id)!;
    expect(yours.lines.find((l) => l.label === "Claim")?.value).toContain("your colony");
    const other = beltScanContacts(belt, {}, [{ rockId: victor.id, holderId: "them", claimedAt: 1, yours: false }])
      .find((c) => c.id === victor.id)!;
    expect(other.lines.find((l) => l.label === "Claim")?.value).toContain("another colony");
    // Mining rocks carry no claim line — claims are a Victor thing.
    const mining = beltScanContacts(belt, {}, []).find((c) => c.classLine.includes("mining rock"))!;
    expect(mining.lines.some((l) => l.label === "Claim")).toBe(false);
  });
});

describe("sector scan — berthed ship contacts", () => {
  test("a visiting hull reads as a ship, its class, standing MINE", () => {
    const cs = berthedShipContacts([
      { shipId: "s1", name: "Far Tithe", shipClass: "fatcat", originWorldId: "w2", originWorldName: "The Pale Choir", arrivedAt: Date.UTC(2026, 10, 9) },
    ]);
    expect(cs.length).toBe(1);
    expect(cs[0].cls).toBe("ship");
    expect(cs[0].standing).toBe("mine");
    expect(cs[0].name).toBe("Far Tithe");
    expect(cs[0].classLine).toContain("fatcat");
    expect(cs[0].lines.find((l) => l.label === "From")?.value).toBe("The Pale Choir");
  });

  test("no berth book, no contacts — never invented", () => {
    expect(berthedShipContacts(null)).toEqual([]);
    expect(berthedShipContacts([])).toEqual([]);
    expect(berthedShipContacts(undefined)).toEqual([]);
  });
});

describe("sector scan — the read math", () => {
  test("bearing reads the planet frame's compass (+x east, +z north)", () => {
    expect(bearingOf(0, 100)).toEqual({ deg: 0, point: "N" });
    expect(bearingOf(100, 0)).toEqual({ deg: 90, point: "E" });
    expect(bearingOf(0, -100)).toEqual({ deg: 180, point: "S" });
    expect(bearingOf(-100, 0)).toEqual({ deg: 270, point: "W" });
    expect(bearingOf(100, 100)?.point).toBe("NE");
    expect(bearingOf(0, 0)).toBeNull();
  });

  test("distance + range clip, nearest first", () => {
    const belt = spaceBelt("draconians-world", 1);
    const cs = beltScanContacts(belt, {}, []);
    const near = contactsInRange(cs, 0, 0, 400);
    expect(near.every((c) => contactDistance(0, 0, c) <= 400)).toBe(true);
    for (let i = 1; i < near.length; i++) {
      expect(contactDistance(0, 0, near[i]) >= contactDistance(0, 0, near[i - 1])).toBe(true);
    }
    expect(distanceLine(250)).toBe("250 m");
    expect(distanceLine(2600)).toBe("2.60 km");
  });
});

describe("sector scan — the orbit read's belt fields (scan-flight)", () => {
  const belts = beltsOfWorld("draconians-world");

  test("every belt of the world stands as a rim anomaly carrying its jump index", () => {
    const cs = orbitBeltContacts(belts, 100, -50, 2400);
    expect(cs.length).toBe(3);
    expect(cs.every((c) => c.cls === "anomaly" && c.standing === "system")).toBe(true);
    expect(cs.every((c) => c.rim === true)).toBe(true);
    expect(cs.map((c) => c.beltIndex)).toEqual([0, 1, 2]);
    expect(cs.every((c) => c.classLine.endsWith("asteroid belt"))).toBe(true);
    expect(cs.every((c) => c.name.length > 0)).toBe(true);
  });

  test("rim placement: on the rim circle around the reader, bearings by index", () => {
    const cs = orbitBeltContacts(belts, 100, -50, 2400);
    const rim = 2400 * BELT_RIM_FRACTION;
    for (const c of cs) {
      expect(contactDistance(100, -50, c)).toBeCloseTo(rim, 6);
    }
    // Index 0 reads due north of the reader; the three stand apart.
    expect(cs[0].x).toBeCloseTo(100, 6);
    expect(cs[0].z).toBeCloseTo(-50 + rim, 6);
    expect(contactDistance(cs[0].x, cs[0].z, cs[1])).toBeGreaterThan(rim);
    expect(contactDistance(cs[0].x, cs[0].z, cs[2])).toBeGreaterThan(rim);
  });

  test("the read names the field and the band — the stitch's facts (the crossing is retired)", () => {
    const cs = orbitBeltContacts(belts, 0, 0, 2400);
    const field = cs[0].lines.find((l) => l.label === "Field");
    expect(field?.value).toContain("24 mining rocks");
    expect(field?.value).toContain("3 Victor rocks");
    // SPACE STITCH (Nov 21 2026): there is no crossing and no
    // timer — the read names the band and the way in: fly the
    // bearing, straight in.
    expect(cs[0].lines.find((l) => l.label === "Crossing")).toBeUndefined();
    const band = cs[0].lines.find((l) => l.label === "Band");
    expect(band?.value).toContain("Orbit");
  });
});
