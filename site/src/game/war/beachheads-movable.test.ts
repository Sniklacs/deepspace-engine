// MOVABLE BUNKERS + BUILD ANYWHERE (beachhead-build §1G, owner
// Nov 26 2026). Pins: a move keeps depot / mounts / garrison (the
// same bunker, relocated); sector + depth re-derive from the new
// ground; supply lines re-derive against the struck 100 m reach —
// a move that would break one WARNS FIRST, naming the line, and
// only lands on an explicit confirm that takes the line down;
// placement anywhere in your own section up to the struck
// allowance (10), with physical refusals only.
import { describe, expect, test } from "bun:test";
import {
  BEACHHEAD_CONFIG,
  forceCount,
  moveBunker,
  moveBunkerQuote,
  placeBunker,
  placeSupplyLine,
  sectionPlacements,
  supplyLinesOf,
  type Beachhead,
  type Bunker,
  type ControllerRef,
} from "./beachheads";

const T0 = 1_700_000_000_000;

const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const ENEMY: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

function held(id: string, x: number, y: number, owner: ControllerRef, depot = 0): Bunker {
  return {
    id,
    sectorId: x < 0.5 ? "sec-bh-t-0" : "sec-bh-t-1",
    x,
    y,
    depth: "mid",
    size: "outpost",
    depot,
    controller: owner,
    garrison: { owner, parts: [{ type: "bulwark", count: 4, tier: 1 } as never], committedAt: T0 },
    conversion: null,
  };
}

/** Two sectors (spanX = 2 × 1609.34 m, so 0.025 of x ≈ 80 m):
 *  my A (0.10) and B (0.125) in sector 1; an enemy bunker in sector 2. */
function freshBh(): Beachhead {
  const a = held("bk-bh-t-1", 0.1, 0.5, ME, 30);
  a.emplaced = [{ kind: "chaingun", name: "Chaingun" }];
  const b = held("bk-bh-t-2", 0.125, 0.5, ME, 5);
  const e = held("bk-bh-t-3", 0.7, 0.5, ENEMY, 10);
  return {
    id: "bh-t",
    name: "Movable Test",
    worldId: "world-a",
    sectors: [
      { id: "sec-bh-t-0", index: 0, label: "Sector 1", bunkerIds: [a.id, b.id] },
      { id: "sec-bh-t-1", index: 1, label: "Sector 2", bunkerIds: [e.id] },
    ],
    bunkers: [a, b, e],
    columns: [],
    columnSeq: 0,
    createdAt: T0,
    lastAdvanceAt: T0,
  };
}

describe("move a bunker (§1G — Nov 26 2026)", () => {
  test("the same bunker relocated: depot, mounts, and garrison ride with it", () => {
    const bh = freshBh();
    placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    const r = moveBunker(bh, "bk-bh-t-1", ME, 0.11, 0.55);
    expect(r.ok).toBe(true);
    const a = bh.bunkers[0];
    expect(a.x).toBeCloseTo(0.11, 6);
    expect(a.y).toBeCloseTo(0.55, 6);
    expect(a.depot).toBe(30);
    expect(a.emplaced).toHaveLength(1);
    expect(forceCount(a.garrison)).toBe(4);
    // The line still reaches from the new spot (≈48 m) — it stands.
    expect(supplyLinesOf(bh)).toHaveLength(1);
    expect(supplyLinesOf(bh)[0].cutAt).toBeUndefined();
  });

  test("refusals: not yours, mid-conversion, off the field, ground taken", () => {
    const bh = freshBh();
    expect(moveBunker(bh, "bk-bh-t-1", ENEMY, 0.11, 0.5).ok).toBe(false);
    expect(moveBunker(bh, "bk-bh-t-1", ME, 1.5, 0.5).ok).toBe(false);
    const onto = moveBunker(bh, "bk-bh-t-1", ME, 0.125, 0.5); // B's exact spot
    expect(onto.ok).toBe(false);
    expect(onto.error).toContain("bk-bh-t-2");
    const a = bh.bunkers[0];
    a.conversion = {
      by: ME,
      defender: ENEMY,
      startedAt: T0,
      progressMs: 0,
      durationMs: 600_000,
      crew: { owner: ME, parts: [], committedAt: T0 },
      defenderForce: null,
    };
    const mid = moveBunker(bh, "bk-bh-t-1", ME, 0.11, 0.5);
    expect(mid.ok).toBe(false);
    expect(mid.error).toContain("mid-conversion");
  });

  test("sector and depth re-derive from the new ground; the sector lists follow", () => {
    const bh = freshBh();
    placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    const r = moveBunker(bh, "bk-bh-t-1", ME, 0.6, 0.95, { takeDownLines: true });
    expect(r.ok).toBe(true);
    const a = bh.bunkers[0];
    expect(a.sectorId).toBe("sec-bh-t-1");
    expect(a.depth).toBe("rear");
    expect(bh.sectors[0].bunkerIds).not.toContain("bk-bh-t-1");
    expect(bh.sectors[1].bunkerIds).toContain("bk-bh-t-1");
    expect(a.size).toBe("outpost"); // what it IS does not change
  });

  test("an over-reach move warns FIRST — names the line and its new length — and lands only on confirm", () => {
    const bh = freshBh();
    placeSupplyLine(bh, ME, "bk-bh-t-1", "bk-bh-t-2", T0);
    const quote = moveBunkerQuote(bh, "bk-bh-t-1", ME, 0.3, 0.5);
    expect(quote.ok).toBe(true);
    expect(quote.breaks).toHaveLength(1);
    expect(quote.breakMeters[quote.breaks[0].id]).toBeCloseTo(0.175 * 2 * 1609.34, 0); // ≈563 m
    const refused = moveBunker(bh, "bk-bh-t-1", ME, 0.3, 0.5);
    expect(refused.ok).toBe(false);
    expect(refused.error).toContain("bk-bh-t-1 → bk-bh-t-2");
    expect(refused.error).toContain("563 m");
    // Nothing moved, nothing came down silently.
    expect(bh.bunkers[0].x).toBeCloseTo(0.1, 6);
    expect(supplyLinesOf(bh)).toHaveLength(1);
    const landed = moveBunker(bh, "bk-bh-t-1", ME, 0.3, 0.5, { takeDownLines: true });
    expect(landed.ok).toBe(true);
    expect(landed.tookDown).toHaveLength(1);
    expect(supplyLinesOf(bh)).toHaveLength(0);
    expect(bh.bunkers[0].x).toBeCloseTo(0.3, 6);
    expect(landed.note).toContain("Took down bk-bh-t-1 → bk-bh-t-2");
  });
});

describe("build anywhere (§1G — Nov 26 2026)", () => {
  test("place in your own section: a claim where you set it, stamped yours", () => {
    const bh = freshBh();
    const r = placeBunker(bh, ME, 0.2, 0.5);
    expect(r.ok).toBe(true);
    const b = bh.bunkers.find((x) => x.id === r.bunkerId)!;
    expect(b.controller?.colonyId).toBe(ME.colonyId);
    expect(b.placedBy?.colonyId).toBe(ME.colonyId);
    expect(b.garrison).toBeNull();
    expect(b.sectorId).toBe("sec-bh-t-0");
    expect(bh.sectors[0].bunkerIds).toContain(b.id);
    expect(sectionPlacements(bh, ME, "sec-bh-t-0")).toBe(1);
  });

  test("refusals: not your section, ground taken, off the field", () => {
    const bh = freshBh();
    const foreign = placeBunker(bh, ME, 0.75, 0.5); // sector 2 — I hold nothing there
    expect(foreign.ok).toBe(false);
    expect(foreign.error).toContain("Not your section");
    const taken = placeBunker(bh, ME, 0.1, 0.5); // A's exact spot
    expect(taken.ok).toBe(false);
    expect(taken.error).toContain("bk-bh-t-1");
    expect(placeBunker(bh, ME, -0.2, 0.5).ok).toBe(false);
  });

  test("the section allowance is the struck 10 — the eleventh placement refuses", () => {
    const bh = freshBh();
    expect(BEACHHEAD_CONFIG.sectionBunkerAllowance).toBe(10);
    for (let i = 0; i < 10; i++) {
      const r = placeBunker(bh, ME, 0.2 + i * 0.01, i % 2 === 0 ? 0.4 : 0.6);
      expect(r.ok).toBe(true);
    }
    expect(sectionPlacements(bh, ME, "sec-bh-t-0")).toBe(10);
    const eleventh = placeBunker(bh, ME, 0.35, 0.5);
    expect(eleventh.ok).toBe(false);
    expect(eleventh.error).toContain("HAVE 10 placed");
    // The allowance is per section: sector 2 is the enemy's — still refused as not mine.
    expect(placeBunker(bh, ME, 0.8, 0.5).ok).toBe(false);
  });

  test("a placed bunker can be moved by its builder before it is garrisoned", () => {
    const bh = freshBh();
    const r = placeBunker(bh, ME, 0.2, 0.5);
    expect(r.ok).toBe(true);
    const moved = moveBunker(bh, r.bunkerId!, ME, 0.21, 0.5);
    expect(moved.ok).toBe(true);
    expect(moveBunker(bh, r.bunkerId!, ENEMY, 0.22, 0.5).ok).toBe(false);
  });
});
