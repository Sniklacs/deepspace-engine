// SHIP JUMP — pure-helper pins (space follow-ons F3): the payload
// gate refuses malformed wires whole; filings dedupe by jumpId;
// arrivals settle only when due; a visiting hull leaves the stand
// only by being taken for her jump home.
import { describe, expect, test as it } from "bun:test";
import {
  fileShipJumpArrival,
  sanitizeShipJump,
  settleShipArrivals,
  takeVisitingShip,
  visitingShipReads,
  type ShipJumpPayload,
} from "./ship-jump";

const jump = (over: Partial<ShipJumpPayload> = {}): ShipJumpPayload => ({
  jumpId: "jump-1",
  originWorldId: "grays-world",
  originWorldName: "The Grays",
  originColonyId: "colony-a",
  pilotAccountName: "sniklacs",
  berthColonyId: "colony-b",
  ship: { shipClass: "scout", name: "Ashen Eye", fitGunKind: null, fitTier: 0, hull01: 1, power: null },
  pilot: { heroId: "hero-1", name: "Vesper", pilotLevel: 2 },
  launchedAt: 1_000,
  arrivesAt: 301_000,
  ...over,
});

describe("sanitizeShipJump — the receiver's gate", () => {
  it("round-trips a well-formed payload", () => {
    expect(sanitizeShipJump(jump())?.jumpId).toBe("jump-1");
  });
  it("refuses malformed payloads whole", () => {
    expect(sanitizeShipJump(null)).toBeNull();
    expect(sanitizeShipJump({ ...jump(), pilotAccountName: "" })).toBeNull();
    expect(sanitizeShipJump({ ...jump(), ship: { name: "x" } })).toBeNull();
    expect(sanitizeShipJump({ ...jump(), arrivesAt: Number.NaN })).toBeNull();
  });
  it("accepts a live power record, refuses a broken one", () => {
    const withPower = jump();
    withPower.ship.power = { battery: 2, fuel: 1, active: "battery" } as ShipJumpPayload["ship"]["power"];
    expect(sanitizeShipJump(withPower)).not.toBeNull();
    const broken = jump();
    broken.ship.power = { battery: "two" } as unknown as ShipJumpPayload["ship"]["power"];
    expect(sanitizeShipJump(broken)).toBeNull();
  });
});

describe("filing + settling", () => {
  it("files once — a re-delivered wire never berths twice", () => {
    const st = { worldMap: {} as { shipArrivals?: ShipJumpPayload[]; visitingShips?: import("./ship-jump").VisitingShipRecord[] } };
    expect(fileShipJumpArrival(st, jump())).toBe(true);
    expect(fileShipJumpArrival(st, jump())).toBe(false);
    expect(st.worldMap.shipArrivals).toHaveLength(1);
  });
  it("settles only when due, exactly once", () => {
    const st = { worldMap: {} as { shipArrivals?: ShipJumpPayload[]; visitingShips?: import("./ship-jump").VisitingShipRecord[] } };
    fileShipJumpArrival(st, jump());
    expect(settleShipArrivals(st, 300_999)).toBe(0);
    expect(settleShipArrivals(st, 301_000)).toBe(1);
    expect(settleShipArrivals(st, 301_000)).toBe(0);
    expect(st.worldMap.visitingShips).toHaveLength(1);
    expect(st.worldMap.shipArrivals).toHaveLength(0);
  });
  it("the stand's read names the hull and her home world", () => {
    const st = { worldMap: {} as { shipArrivals?: ShipJumpPayload[]; visitingShips?: import("./ship-jump").VisitingShipRecord[] } };
    fileShipJumpArrival(st, jump());
    settleShipArrivals(st, 400_000);
    const reads = visitingShipReads(st);
    expect(reads).toHaveLength(1);
    expect(reads[0].name).toBe("Ashen Eye");
    expect(reads[0].originWorldId).toBe("grays-world");
  });
  it("takeVisitingShip removes exactly the named hull", () => {
    const st = { worldMap: {} as { shipArrivals?: ShipJumpPayload[]; visitingShips?: import("./ship-jump").VisitingShipRecord[] } };
    fileShipJumpArrival(st, jump());
    settleShipArrivals(st, 400_000);
    expect(takeVisitingShip(st, "jump-nope")).toBeNull();
    expect(takeVisitingShip(st, "jump-1")?.ship.name).toBe("Ashen Eye");
    expect(st.worldMap.visitingShips).toHaveLength(0);
  });
});
