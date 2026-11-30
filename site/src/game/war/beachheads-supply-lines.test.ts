// SUPPLY LINES + FEED SUPPLIES BY HAND (beachhead-build slice 3,
// owner Nov 26 2026). Pins: place/cut/repair/remove discipline,
// the advance haul along standing lines, starvation when every
// line in is cut and the depot runs dry, and the pack → depot
// feed door's NEED / HAVE / SHORT honesty.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  advanceBeachhead,
  assaultBunker,
  bunkerDepot,
  bunkerOnLinePath,
  bunkerStarving,
  captureCutsSupplyLines,
  cutSupplyLine,
  feedDepotFromPack,
  forceCount,
  placeSupplyLine,
  removeSupplyLine,
  repairSupplyLine,
  starvationClock,
  supplyLineCandidates,
  supplyLinesOf,
  type Beachhead,
  type Bunker,
  type ControllerRef,
} from "./beachheads";
import { addCohort, emptyRoster } from "./troops";

const T0 = 1_700_000_000_000;
const HOUR = 3_600_000;

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const ENEMY: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

function heldBunker(id: string, x: number, y: number, depot: number): Bunker {
  return {
    id,
    sectorId: "sec-bh-t-0",
    x,
    y,
    depth: "mid",
    size: "outpost",
    depot,
    controller: ME,
    garrison: { owner: ME, parts: [{ type: "bulwark", count: 2, tier: 1 } as never], committedAt: T0 },
    conversion: null,
  };
}

function freshBh(): Beachhead {
  // Positions re-surveyed to the STRUCK 100 m reach (Nov 26 2026):
  // one sector spans 1609.34 m, so bk-1 → bk-2 at 0.05 of the grid
  // is ≈80 m — inside the reach. (The old 0.1 spacing was ≈161 m:
  // inside the retired 0.22 grid rule, outside the struck meters.)
  const a = heldBunker("bk-bh-t-1", 0.15, 0.5, 40);
  const b = heldBunker("bk-bh-t-2", 0.2, 0.5, 0);
  const far = heldBunker("bk-bh-t-3", 0.9, 0.5, 40);
  return {
    id: "bh-t",
    name: "Line Test",
    worldId: "world-a",
    sectors: [{ id: "sec-bh-t-0", index: 0, label: "S1", bunkerIds: [a.id, b.id, far.id] }],
    bunkers: [a, b, far],
    columns: [],
    columnSeq: 0,
    createdAt: T0,
    lastAdvanceAt: T0,
  };
}

describe("supply lines (slice 3 — Nov 26 2026)", () => {
  test("place: neighbours you hold; a line joins feeder → fed", () => {
    const bh = freshBh();
    const r = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    expect(r.ok).toBe(true);
    expect(supplyLinesOf(bh)).toHaveLength(1);
    expect(supplyLinesOf(bh)[0].fromBunkerId).toBe("bk-bh-t-1");
  });

  test("place refuses: too far, self-line, ground you don't hold, duplicate", () => {
    const bh = freshBh();
    expect(placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-3", T0).ok).toBe(false); // beyond range
    expect(placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-1", T0).ok).toBe(false); // self
    expect(placeSupplyLine(bh, ENEMY, "bk-bh-t-1", "bk-bh-t-2", T0).ok).toBe(false); // not held
    expect(placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0).ok).toBe(true);
    expect(placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0).ok).toBe(false); // duplicate
  });

  test("candidates: the prompt's picker — held, in range, never self", () => {
    const bh = freshBh();
    const c = supplyLineCandidates(bh, ME, "bk-bh-t-2");
    expect(c.map((x) => x.bunker.id)).toEqual(["bk-bh-t-1"]);
    expect(supplyLineCandidates(bh, ENEMY, "bk-bh-t-2")).toEqual([]);
  });

  test("the advance hauls along a standing line, feeder pays, cap respected", () => {
    const bh = freshBh();
    placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    advanceBeachhead(bh, T0 + HOUR);
    const fed = bh.bunkers[1];
    const feeder = bh.bunkers[0];
    // 1h: rear refill +6 to both (held), then the line hauls 12 feeder → fed.
    expect(bunkerDepot(fed)).toBeCloseTo(6 + BEACHHEAD_CONFIG.supplyLineFlowPerHour, 5);
    expect(bunkerDepot(feeder)).toBeCloseTo(40 + 6 - BEACHHEAD_CONFIG.supplyLineFlowPerHour, 5);
  });

  test("a cut line hauls nothing; your own side cannot cut; the enemy can", () => {
    const bh = freshBh();
    const placed = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    expect(cutSupplyLine(bh, ME, placed.lineId!, T0).ok).toBe(false);
    expect(cutSupplyLine(bh, ENEMY, placed.lineId!, T0).ok).toBe(true);
    advanceBeachhead(bh, T0 + HOUR);
    expect(bunkerDepot(bh.bunkers[1])).toBeCloseTo(6, 5); // rear refill only
  });

  test("repair by the holder of both ends restarts the haul; remove takes it down", () => {
    const bh = freshBh();
    const placed = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    cutSupplyLine(bh, ENEMY, placed.lineId!, T0);
    expect(repairSupplyLine(bh, ENEMY, placed.lineId!, T0).ok).toBe(false);
    expect(repairSupplyLine(bh, ME, placed.lineId!, T0).ok).toBe(true);
    advanceBeachhead(bh, T0 + HOUR);
    expect(bunkerDepot(bh.bunkers[1])).toBeGreaterThan(6);
    expect(removeSupplyLine(bh, ENEMY, placed.lineId!).ok).toBe(false);
    expect(removeSupplyLine(bh, ME, placed.lineId!).ok).toBe(true);
    expect(supplyLinesOf(bh)).toHaveLength(0);
  });

  test("starving: guns standing, depot dry, every line in cut", () => {
    const bh = freshBh();
    const fed = bh.bunkers[1];
    fed.emplaced = [{ kind: "chaingun", name: "Chaingun" }];
    expect(bunkerStarving(bh, fed)).toBe(false); // no line yet — unfed, not starved
    const placed = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    cutSupplyLine(bh, ENEMY, placed.lineId!, T0);
    expect(bunkerStarving(bh, fed)).toBe(true);
    repairSupplyLine(bh, ME, placed.lineId!, T0);
    expect(bunkerStarving(bh, fed)).toBe(false);
  });
});

describe("FEED SUPPLIES — pack → depot, by hand", () => {
  test("feeds from the pack, states the depot after", () => {
    const bh = freshBh();
    const pack = { supplies: 30 };
    const r = feedDepotFromPack(bh, "bk-bh-t-2", ME, 20, pack, T0);
    expect(r.ok).toBe(true);
    expect(pack.supplies).toBe(10);
    expect(bunkerDepot(bh.bunkers[1])).toBe(20);
  });

  test("a short pack feeds what it has and says SHORT in the note", () => {
    const bh = freshBh();
    const pack = { supplies: 5 };
    const r = feedDepotFromPack(bh, "bk-bh-t-2", ME, 20, pack, T0);
    expect(r.ok).toBe(true);
    expect(r.note).toContain("SHORT 15");
    expect(pack.supplies).toBe(0);
  });

  test("an empty pack refuses with NEED / HAVE / SHORT; a full depot refuses plainly", () => {
    const bh = freshBh();
    const r = feedDepotFromPack(bh, "bk-bh-t-2", ME, 20, { supplies: 0 }, T0);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("NEED 20 · HAVE 0 · SHORT 20");
    const full = feedDepotFromPack(bh, "bk-bh-t-1", ME, 20, { supplies: 9 }, T0);
    // bk-bh-t-1 depot 40, cap 48 (outpost): room 8 — feeds 8, not a refusal.
    expect(full.ok).toBe(true);
    bh.bunkers[0].depot = 48;
    const r2 = feedDepotFromPack(bh, "bk-bh-t-1", ME, 20, { supplies: 9 }, T0);
    expect(r2.ok).toBe(false);
    expect(r2.error).toContain("full");
  });

  test("only the holder feeds", () => {
    const bh = freshBh();
    expect(feedDepotFromPack(bh, "bk-bh-t-2", ENEMY, 10, { supplies: 10 }, T0).ok).toBe(false);
  });
});

describe("the struck 100 m reach (Nov 26 2026)", () => {
  test("place refuses beyond 100 m in NEED / HAVE / SHORT words", () => {
    const bh = freshBh();
    // bk-1 moved out to 0.1: bk-1 → bk-2 is 0.1 of a 1609.34 m sector ≈ 161 m.
    bh.bunkers[0].x = 0.1;
    const r = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("NEED ≤ 100 m · HAVE 161 m · SHORT 61 m");
    expect(supplyLinesOf(bh)).toHaveLength(0);
  });

  test("candidates offer only bunkers inside 100 m, distances in meters", () => {
    const bh = freshBh();
    const c = supplyLineCandidates(bh, ME, "bk-bh-t-2");
    expect(c.map((x) => x.bunker.id)).toEqual(["bk-bh-t-1"]);
    expect(c[0].dist).toBeCloseTo(0.05 * 1609.34, 1); // ≈80 m, not grid units
    bh.bunkers[0].x = 0.1; // now ≈161 m away — outside the reach
    expect(supplyLineCandidates(bh, ME, "bk-bh-t-2")).toEqual([]);
  });
});

/** A three-bunker line: feeder A (0.10) → fed B (0.16) ≈ 97 m, with
 *  M (0.13) standing exactly in between on the path. */
function lineBh(): Beachhead {
  const a = heldBunker("bk-bh-t-1", 0.1, 0.5, 40);
  const m = heldBunker("bk-bh-t-2", 0.13, 0.5, 10);
  const b = heldBunker("bk-bh-t-3", 0.16, 0.5, 0);
  return {
    id: "bh-t",
    name: "Capture Test",
    worldId: "world-a",
    sectors: [{ id: "sec-bh-t-0", index: 0, label: "S1", bunkerIds: [a.id, m.id, b.id] }],
    bunkers: [a, m, b],
    columns: [],
    columnSeq: 0,
    createdAt: T0,
    lastAdvanceAt: T0,
  };
}

describe("capture cuts the line (Nov 26 2026)", () => {
  test("path geometry: in-between only — endpoints and off-line ground do not count", () => {
    const bh = lineBh();
    const placed = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-3", T0);
    expect(placed.ok).toBe(true);
    const line = supplyLinesOf(bh)[0];
    const [a, m, b] = bh.bunkers;
    expect(bunkerOnLinePath(bh, line, m)).toBe(true);
    expect(bunkerOnLinePath(bh, line, a)).toBe(false); // the feeder end
    expect(bunkerOnLinePath(bh, line, b)).toBe(false); // the fed end
    const off: Bunker = { ...m, id: "bk-bh-t-9", x: 0.13, y: 0.56 }; // ≈97 m off the line
    expect(bunkerOnLinePath(bh, line, off)).toBe(false);
    const beyond: Bunker = { ...m, id: "bk-bh-t-8", x: 0.19, y: 0.5 }; // past the fed end
    expect(bunkerOnLinePath(bh, line, beyond)).toBe(false);
  });

  test("an opponent's take of the in-between bunker cuts the line; the layer's own take does not", () => {
    const bh = lineBh();
    placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-3", T0);
    const m = bh.bunkers[1];
    expect(captureCutsSupplyLines(bh, m, ME, T0)).toHaveLength(0); // own side
    expect(supplyLinesOf(bh)[0].cutAt).toBeUndefined();
    const cut = captureCutsSupplyLines(bh, m, ENEMY, T0 + 1000);
    expect(cut).toHaveLength(1);
    expect(cut[0].cutAt).toBe(T0 + 1000);
    expect(cut[0].cutBy?.colonyId).toBe(ENEMY.colonyId);
    expect(cut[0].cutCause).toBe("capture");
    // Already cut: a second take changes nothing.
    expect(captureCutsSupplyLines(bh, m, ENEMY, T0 + 2000)).toHaveLength(0);
  });

  test("an assault that takes the in-between bunker severs the line in the same act", () => {
    const bh = lineBh();
    placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-3", T0);
    const roster = emptyRoster();
    addCohort(roster, "bulwark" as never, 40, T0);
    const r = assaultBunker(bh, "bk-bh-t-2", ENEMY, roster, { bulwark: 40 }, T0);
    expect(r.ok).toBe(true);
    expect(r.note).toContain("severs 1 supply line");
    const line = supplyLinesOf(bh)[0];
    expect(line.cutAt).toBe(T0);
    expect(line.cutCause).toBe("capture");
  });

  test("the cut verb reads as severed, distinct from a capture cut", () => {
    const bh = lineBh();
    const placed = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-3", T0);
    expect(cutSupplyLine(bh, ENEMY, placed.lineId!, T0).ok).toBe(true);
    expect(supplyLinesOf(bh)[0].cutCause).toBe("severed");
  });
});

/** A starving setup: feeder A (depot 40) → fed B (depot 0, a standing
 *  chaingun, 6 bulwarks), the line in cut by the enemy. */
function starvingBh(): Beachhead {
  const bh = freshBh();
  const fed = bh.bunkers[1];
  fed.emplaced = [{ kind: "chaingun", name: "Chaingun" }];
  fed.garrison = { owner: ME, parts: [{ type: "bulwark", count: 6, tier: 1 } as never], committedAt: T0 };
  const placed = placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
  cutSupplyLine(bh, ENEMY, placed.lineId!, T0);
  return bh;
}

describe("the desertion countdown (Nov 26 2026)", () => {
  test("the clock opens on the verdict: grace first, nobody walks yet", () => {
    const bh = starvingBh();
    const fed = bh.bunkers[1];
    const before = starvationClock(bh, fed, T0);
    expect(before.starving).toBe(true);
    expect(before.sinceMs).toBeNull(); // no advance has opened the episode
    advanceBeachhead(bh, T0 + HOUR);
    expect(fed.starvingSince).toBe(T0); // credited with the elapsed window
    expect(fed.desertedThisEpisode).toBe(0);
    expect(forceCount(fed.garrison)).toBe(6); // the 2 h grace covers hour one
  });

  test("past the grace, men desert at the pencil rate — and are gone", () => {
    const bh = starvingBh();
    const fed = bh.bunkers[1];
    advanceBeachhead(bh, T0 + HOUR);
    fed.depot = 0; // the guns ate the refill in a fight between ticks
    const events = advanceBeachhead(bh, T0 + 5 * HOUR);
    // 5 h cut off, 2 h grace → 3 due at 1/hour.
    expect(fed.desertedThisEpisode).toBe(3);
    expect(forceCount(fed.garrison)).toBe(3);
    expect(events.some((e) => e.kind === "desertion")).toBe(true);
    // No double charge: a half hour more owes nothing new.
    fed.depot = 0;
    advanceBeachhead(bh, T0 + 5 * HOUR + 30 * 60000);
    expect(forceCount(fed.garrison)).toBe(3);
    expect(fed.desertedThisEpisode).toBe(3);
  });

  test("the sheet's clock reads the countdown while it runs", () => {
    const bh = starvingBh();
    const fed = bh.bunkers[1];
    advanceBeachhead(bh, T0 + HOUR);
    fed.depot = 0;
    const clock = starvationClock(bh, fed, T0 + 3 * HOUR);
    expect(clock.starving).toBe(true);
    expect(clock.hoursCutOff).toBeCloseTo(3, 5);
    expect(clock.graceLeftMs).toBe(0);
    expect(clock.deserted).toBe(0); // the toll lands at advances, not on the read
    expect(clock.nextDesertionInMs).toBe(0); // the 3 h mark is exactly due
    expect(clock.standing).toBe(6);
  });

  test("repairing the line stops the countdown; the losses stand", () => {
    const bh = starvingBh();
    const fed = bh.bunkers[1];
    advanceBeachhead(bh, T0 + HOUR);
    fed.depot = 0;
    advanceBeachhead(bh, T0 + 5 * HOUR);
    expect(forceCount(fed.garrison)).toBe(3);
    const line = supplyLinesOf(bh)[0];
    expect(repairSupplyLine(bh, ME, line.id, T0 + 5 * HOUR).ok).toBe(true);
    fed.depot = 0;
    advanceBeachhead(bh, T0 + 9 * HOUR);
    expect(fed.starvingSince).toBeUndefined(); // episode closed
    expect(forceCount(fed.garrison)).toBe(3); // nobody came back
  });

  test("feed arriving by hand stops the countdown too", () => {
    const bh = starvingBh();
    const fed = bh.bunkers[1];
    advanceBeachhead(bh, T0 + HOUR);
    expect(fed.starvingSince).toBe(T0);
    expect(feedDepotFromPack(bh, "bk-bh-t-2", ME, 10, { supplies: 10 }, T0 + HOUR).ok).toBe(true);
    advanceBeachhead(bh, T0 + 5 * HOUR);
    expect(fed.starvingSince).toBeUndefined();
    expect(forceCount(fed.garrison)).toBe(6); // still inside the grace when fed
  });
});
