// SHIP FIRE CONTROL (owner, Nov 26 2026): Logistics opens the
// rundown of red targets — who's who — the commander paints targets
// down, and at the Gunner station the painted targets stand as the
// priority list; a click swings the gun onto that target and locks
// him. These pins hold the judged state: the rundown's filter and
// order, the shipboard book's plurality (the designation book's
// one-paint turret law is target-paint.test.ts's business and is
// NOT loosened here), the priority order, and the lock order's
// refusals.

import { describe, expect, test } from "bun:test";
import {
  GUN_ON_TARGET_DEG,
  GUN_TRAVERSE_DEG_PER_S,
  gunBearingTo,
  gunnerPriority,
  liveShipPaints,
  orderGunLock,
  paintShipTarget,
  rundownOf,
  stepGunSwing,
  unpaintShipTarget,
  type RundownContact,
} from "./ship-fire-control";
import { PAINT_DURATION_MS, PAINT_REACH_M, type PaintRecord } from "./target-paint";
import { logisticsBendsOf } from "./logistics-skills";

const NOW = 1_000_000;
const neutral = logisticsBendsOf(null, null);
const SHIP = { x: 0, z: 0 };

const contact = (id: string, x: number, z: number, over: Partial<RundownContact> = {}): RundownContact => ({
  id,
  name: id,
  kind: "warden",
  standing: "hostile",
  x,
  z,
  ...over,
});

const paint = (book: PaintRecord[], targetId: string, tx: number, tz: number, now = NOW, hero: string | null = "off-1") =>
  paintShipTarget(book, {
    painterColonyId: "me",
    paintedByHeroId: hero,
    painterPos: SHIP,
    target: { id: targetId, x: tx, z: tz },
    now,
    bends: neutral,
  });

describe("the rundown — red targets only, who's who, nearest first", () => {
  test("neutrals, the aligned and the dead never stand in it", () => {
    const rows = rundownOf(SHIP, [
      contact("red-1", 100, 0),
      contact("neu-1", 50, 0, { standing: "neutral" }),
      contact("al-1", 40, 0, { standing: "aligned" }),
      contact("dead-1", 30, 0, { dead: true }),
    ], [], NOW);
    expect(rows.map((r) => r.contact.id)).toEqual(["red-1"]);
  });

  test("rows carry distance, bearing and identity; nearest first", () => {
    const rows = rundownOf(SHIP, [
      contact("far", 0, 900),
      contact("near", 300, 0),
      contact("mid", 0, -600),
    ], [], NOW);
    expect(rows.map((r) => r.contact.id)).toEqual(["near", "mid", "far"]);
    expect(rows[0].distM).toBe(300);
    expect(rows[0].bearingDeg).toBe(90); // east of the ship
    expect(rows[1].bearingDeg).toBe(180); // south
    expect(rows[0].contact.kind).toBe("warden");
  });

  test("a painted row reads painted, with its life left", () => {
    const book: PaintRecord[] = [];
    paint(book, "red-1", 100, 0);
    const rows = rundownOf(SHIP, [contact("red-1", 100, 0), contact("red-2", 200, 0)], book, NOW + 5_000);
    expect(rows[0].painted).toBe(true);
    expect(rows[0].paintLeftMs).toBe(PAINT_DURATION_MS - 5_000);
    expect(rows[1].painted).toBe(false);
    expect(rows[1].paintLeftMs).toBe(0);
  });

  test("a faded paint reads unpainted", () => {
    const book: PaintRecord[] = [];
    paint(book, "red-1", 100, 0);
    const rows = rundownOf(SHIP, [contact("red-1", 100, 0)], book, NOW + PAINT_DURATION_MS + 1);
    expect(rows[0].painted).toBe(false);
  });
});

describe("the shipboard book — plural paints, the designation law untouched", () => {
  test("several targets stand painted at once, each stamped with who painted", () => {
    const book: PaintRecord[] = [];
    expect(paint(book, "t1", 100, 0).ok).toBe(true);
    expect(paint(book, "t2", 200, 0).ok).toBe(true);
    expect(paint(book, "t3", 300, 0).ok).toBe(true);
    expect(book.length).toBe(3);
    expect(book.map((p) => p.targetId)).toEqual(["t1", "t2", "t3"]);
    expect(book[0].paintedByHeroId).toBe("off-1");
    expect(book[0].painterColonyId).toBe("me");
  });

  test("re-painting a target refreshes his mark instead of doubling it", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 100, 0, NOW);
    paint(book, "t1", 120, 0, NOW + 10_000);
    expect(book.length).toBe(1);
    expect(book[0].placedAt).toBe(NOW + 10_000);
    expect(book[0].expiresAt).toBe(NOW + 10_000 + PAINT_DURATION_MS);
  });

  test("reach is judged on target-paint's own constants; a refusal names both numbers", () => {
    const book: PaintRecord[] = [];
    expect(paint(book, "near", PAINT_REACH_M - 1, 0).ok).toBe(true);
    const far = paint(book, "far", PAINT_REACH_M + 500, 0);
    expect(far.ok).toBe(false);
    if (!far.ok) {
      expect(far.have).toBe(PAINT_REACH_M);
      expect(far.need).toBe(PAINT_REACH_M + 500);
      expect(far.error).toContain("Too far to paint");
    }
    expect(book.length).toBe(1);
  });

  test("expired marks are pruned on the next paint; unpaint lifts a standing mark", () => {
    const book: PaintRecord[] = [];
    paint(book, "old", 100, 0, NOW);
    paint(book, "new", 100, 0, NOW + PAINT_DURATION_MS + 1);
    expect(book.map((p) => p.targetId)).toEqual(["new"]);
    expect(unpaintShipTarget(book, "me", "new", NOW + PAINT_DURATION_MS + 2)).toBe(true);
    expect(book.length).toBe(0);
    expect(unpaintShipTarget(book, "me", "new", NOW)).toBe(false);
  });

  test("liveShipPaints tolerates a malformed stored entry", () => {
    const junk = [{ targetId: 7 }, null, { targetId: "ok", placedAt: 0, expiresAt: NOW + 1 }] as unknown as PaintRecord[];
    expect(liveShipPaints(junk, NOW).map((p) => p.targetId)).toEqual(["ok"]);
  });
});

describe("the gunner — priority in paint order, standing targets only", () => {
  const contacts = new Map<string, RundownContact>([
    ["t1", contact("t1", 500, 0)],
    ["t2", contact("t2", 100, 0)],
    ["t3", contact("t3", 300, 0)],
  ]);
  const of = (id: string) => contacts.get(id) ?? null;

  test("the list follows the order the commander painted, not distance", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 500, 0, NOW);
    paint(book, "t2", 100, 0, NOW + 1_000);
    paint(book, "t3", 300, 0, NOW + 2_000);
    const rows = gunnerPriority(SHIP, book, of, NOW + 3_000);
    expect(rows.map((r) => r.contact.id)).toEqual(["t1", "t2", "t3"]);
    expect(rows[0].bearingDeg).toBe(90);
  });

  test("a down or vanished target falls off the list", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 500, 0);
    paint(book, "t2", 100, 0);
    contacts.set("t2", contact("t2", 100, 0, { dead: true }));
    const rows = gunnerPriority(SHIP, book, of, NOW);
    expect(rows.map((r) => r.contact.id)).toEqual(["t1"]);
    contacts.set("t2", contact("t2", 100, 0));
    expect(gunnerPriority(SHIP, book, () => null, NOW)).toEqual([]);
  });

  test("a faded paint falls off the list", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 500, 0, NOW);
    expect(gunnerPriority(SHIP, book, of, NOW + PAINT_DURATION_MS + 1)).toEqual([]);
  });
});

describe("the swing-and-lock order — judged, never faked", () => {
  test("a painted, standing target: the order carries the lock and the bearing", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 300, 400);
    const order = orderGunLock(book, "t1", SHIP, { x: 300, z: 400 }, NOW);
    expect(order.ok).toBe(true);
    if (order.ok) {
      expect(order.lock.targetId).toBe("t1");
      expect(order.bearingDeg).toBe(gunBearingTo(SHIP, { x: 300, z: 400 }));
    }
  });

  test("an unpainted target is refused — the gunner works the painted list", () => {
    const order = orderGunLock([], "t1", SHIP, { x: 100, z: 0 }, NOW);
    expect(order.ok).toBe(false);
    if (!order.ok) expect(order.error).toContain("not painted");
  });

  test("a faded paint is refused as faded, not as unpainted", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 100, 0, NOW);
    const order = orderGunLock(book, "t1", SHIP, { x: 100, z: 0 }, NOW + PAINT_DURATION_MS + 1);
    expect(order.ok).toBe(false);
    if (!order.ok) expect(order.error).toContain("faded");
  });

  test("a gone target is refused", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 100, 0, NOW);
    const order = orderGunLock(book, "t1", SHIP, null, NOW);
    expect(order.ok).toBe(false);
    if (!order.ok) expect(order.error).toContain("gone");
  });

  test("a scrambled target refuses the lock whole", () => {
    const book: PaintRecord[] = [];
    paint(book, "t1", 100, 0, NOW);
    const order = orderGunLock(book, "t1", SHIP, { x: 100, z: 0 }, NOW, { scrambled: true });
    expect(order.ok).toBe(false);
    if (!order.ok) expect(order.error).toContain("Scrambled");
  });
});

describe("the swing — traverse law, shortest arc", () => {
  test("the bearing walks at the traverse rate and lands on target", () => {
    const step = stepGunSwing(0, 90, 0.25);
    expect(step.bearingDeg).toBe(GUN_TRAVERSE_DEG_PER_S * 0.25);
    expect(step.onTarget).toBe(false);
    const landed = stepGunSwing(80, 90, 1);
    expect(landed.bearingDeg).toBe(90);
    expect(landed.onTarget).toBe(true);
  });

  test("the swing takes the shortest arc across north", () => {
    const step = stepGunSwing(350, 10, 0.05);
    expect(step.bearingDeg).toBe(350 + GUN_TRAVERSE_DEG_PER_S * 0.05);
    const back = stepGunSwing(10, 350, 0.05);
    expect(back.bearingDeg).toBe(10 - GUN_TRAVERSE_DEG_PER_S * 0.05);
  });

  test("standing on the order reads on target", () => {
    const step = stepGunSwing(42, 42 + GUN_ON_TARGET_DEG / 2, 0);
    expect(step.onTarget).toBe(true);
    expect(gunBearingTo({ x: 0, z: 0 }, { x: 0, z: -5 })).toBe(180);
  });
});
