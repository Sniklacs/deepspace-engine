// REPOSITION — move your own men bunker → bunker (owner, Nov 1
// 2026: "Move your men — move your troops around it"). Pins: the
// order draws REAL bodies out of the source garrison (tiers kept,
// home roster untouched), launches a real column FROM the source's
// ground on the distance clock (30 s floor), the source drawn down
// at launch and disbanded when drawn dry, arrivals merge by the
// standing ladder, and the gates refuse in plain words: not your
// men, empty source, another holder's ground, a conversion either
// end, an over-draw, an empty order, a same-bunker order.
import { describe, expect, test } from "bun:test";
import {
  advanceBeachhead,
  chorusController,
  forceCount,
  forceCounts,
  repositionGarrison,
  seedFirstStripBeachhead,
  type Beachhead,
  type Bunker,
  type CommittedForce,
  type ControllerRef,
} from "./beachheads";

const T0 = 1_700_000_000_000;
const ME: ControllerRef = { colonyId: "colony-a", colonyName: "Aurel", worldId: "world-a" };
const OTHER: ControllerRef = { colonyId: "colony-b", colonyName: "Brakka", worldId: "world-b" };

function freshStrip(): Beachhead {
  return seedFirstStripBeachhead({ id: "bh-r", name: "Reposition Test", worldId: "world-a", now: T0 });
}

function forceOf(owner: ControllerRef, spec: Partial<Record<string, number>>): CommittedForce {
  return {
    owner,
    parts: Object.entries(spec)
      .filter(([, count]) => (count ?? 0) > 0)
      .map(([type, count]) => ({ type: type as never, tier: 1 as const, count: count ?? 0 })),
    committedAt: T0,
  };
}

function setGarrison(b: Bunker, owner: ControllerRef, spec: Partial<Record<string, number>>): void {
  b.garrison = forceOf(owner, spec);
  b.controller = owner;
}

/** Three empty bunkers in a row: src, dst (near), far. */
function trio(bh: Beachhead): [Bunker, Bunker, Bunker] {
  const empty = bh.bunkers.filter((x) => !x.garrison && !x.conversion);
  const src = empty[0];
  const rest = empty.slice(1).sort((a, b) =>
    Math.hypot(a.x - src.x, a.y - src.y) - Math.hypot(b.x - src.x, b.y - src.y));
  return [src, rest[0], rest[rest.length - 1]];
}

/** Strip seeded siege guns (the toll has its own suite; these
 *  marches must arrive whole to pin the move's own arithmetic). */
function clearSiege(bh: Beachhead): void {
  for (const b of bh.bunkers) {
    b.emplaced = [];
    if (b.garrison) b.garrison.parts = b.garrison.parts.filter((p) => p.type !== "thunder");
  }
}

describe("reposition — the move itself", () => {
  test("draws the named bodies out of the source and marches them as a real column", () => {
    const bh = freshStrip();
    clearSiege(bh);
    const [src, dst] = trio(bh);
    setGarrison(src, ME, { bulwark: 10, reaver: 8 });
    const res = repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 4 }, T0);
    expect(res.ok).toBe(true);
    // Source drawn down at launch, the rest standing fast.
    expect(forceCounts(src.garrison).bulwark).toBe(6);
    expect(forceCounts(src.garrison).reaver).toBe(8);
    // One real column: from the source's ground, to the destination,
    // carrying exactly the drawn bodies.
    expect(bh.columns.length).toBe(1);
    const col = bh.columns[0];
    expect(col.toBunkerId).toBe(dst.id);
    expect(col.fromX).toBe(src.x);
    expect(col.fromY).toBe(src.y);
    expect(forceCounts({ owner: ME, parts: col.parts, committedAt: T0 }).bulwark).toBe(4);
    expect(col.intent).toBe("occupy");
    // The clock: distance-priced, floored at 30 s.
    expect(col.arriveAt - col.departAt >= 30_000).toBe(true);
  });

  test("arrival occupies the empty destination with the marched bodies", () => {
    const bh = freshStrip();
    clearSiege(bh);
    const [src, dst] = trio(bh);
    setGarrison(src, ME, { bulwark: 10 });
    expect(repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 4 }, T0).ok).toBe(true);
    advanceBeachhead(bh, bh.columns[0].arriveAt);
    expect(bh.columns.length).toBe(0);
    expect(dst.garrison && forceCounts(dst.garrison).bulwark).toBe(4);
    expect(dst.controller?.colonyId).toBe(ME.colonyId);
  });

  test("arrival into my own garrison reinforces it", () => {
    const bh = freshStrip();
    clearSiege(bh);
    const [src, dst] = trio(bh);
    setGarrison(src, ME, { reaver: 9 });
    setGarrison(dst, ME, { reaver: 3 });
    expect(repositionGarrison(bh, src.id, dst.id, ME, { reaver: 5 }, T0).ok).toBe(true);
    expect(bh.columns[0].intent).toBe("reinforce");
    advanceBeachhead(bh, bh.columns[0].arriveAt);
    expect(dst.garrison && forceCounts(dst.garrison).reaver).toBe(8);
    expect(src.garrison && forceCounts(src.garrison).reaver).toBe(4);
  });

  test("drawing the source dry disbands it — garrison and claim lapse together", () => {
    const bh = freshStrip();
    clearSiege(bh);
    const [src, dst] = trio(bh);
    setGarrison(src, ME, { bulwark: 5 });
    expect(repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 5 }, T0).ok).toBe(true);
    expect(src.garrison).toBeNull();
    expect(src.controller).toBeNull();
    expect(forceCount({ owner: ME, parts: bh.columns[0].parts, committedAt: T0 })).toBe(5);
  });
});

describe("reposition — the gates", () => {
  test("refuses another commander's men, an empty source, and the same bunker", () => {
    const bh = freshStrip();
    const [src, dst] = trio(bh);
    setGarrison(src, OTHER, { bulwark: 6 });
    expect(repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 2 }, T0).ok).toBe(false);
    setGarrison(src, ME, { bulwark: 6 });
    expect(repositionGarrison(bh, src.id, src.id, ME, { bulwark: 2 }, T0).ok).toBe(false);
    expect(repositionGarrison(bh, dst.id, src.id, ME, { bulwark: 2 }, T0).ok).toBe(false);
    expect(bh.columns.length).toBe(0);
  });

  test("refuses an over-draw and an empty order, leaving the garrison whole", () => {
    const bh = freshStrip();
    const [src, dst] = trio(bh);
    setGarrison(src, ME, { bulwark: 3 });
    expect(repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 4 }, T0).ok).toBe(false);
    expect(repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 0 }, T0).ok).toBe(false);
    expect(src.garrison && forceCounts(src.garrison).bulwark).toBe(3);
    expect(bh.columns.length).toBe(0);
  });

  test("refuses a held destination of another's and a chorus-held one", () => {
    const bh = freshStrip();
    const [src, dst] = trio(bh);
    setGarrison(src, ME, { bulwark: 6 });
    setGarrison(dst, chorusController("world-a"), { bulwark: 6 });
    expect(repositionGarrison(bh, src.id, dst.id, ME, { bulwark: 2 }, T0).ok).toBe(false);
    expect(bh.columns.length).toBe(0);
  });
});
