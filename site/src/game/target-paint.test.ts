// TARGET PAINTING — PAINTED FIRE CONTROL (Part E, owner Nov 9
// 2026): a friendly paint in range is the turret's priority; the
// Supply Law still gates the shot; and each turret answers its
// NEAREST painter, falling through when the nearer paint is one
// it cannot reach.

import { describe, expect, test } from "bun:test";
import {
  PAINT_DURATION_MS,
  PAINT_REACH_M,
  clearPaint,
  livePaints,
  placePaint,
  winningPaint,
  type PaintRecord,
} from "./target-paint";
import { logisticsBendsOf, type LogisticsSkillHolder } from "./logistics-skills";
import type { Beachhead, Bunker } from "./war/beachheads";
import { createFight, type FightState, type FightTurretSupply } from "./ground/ground-fight";
import type { GroundBox, GroundScene } from "./ground/ground-model";
import { createTurretAutoState, drainTurretAutoEvents, stepTurretAuto, type TurretAutoState } from "./ground/ground-turret-auto";

const NOW = 1_000_000;
const neutral = logisticsBendsOf(null, null);
const paint = (book: PaintRecord[], colony: string, px: number, pz: number, targetId: string, tx: number, tz: number, bends = neutral) =>
  placePaint(book, { painterColonyId: colony, painterPos: { x: px, z: pz }, target: { id: targetId, x: tx, z: tz }, now: NOW, bends });

describe("placement — judged by reach, stretched by the officer's bends", () => {
  test("in reach stands; out of reach refuses with the distances named", () => {
    const book: PaintRecord[] = [];
    expect(paint(book, "me", 0, 0, "t1", PAINT_REACH_M - 1, 0).ok).toBe(true);
    const far = paint(book, "ally", 0, 0, "t2", PAINT_REACH_M + 500, 0);
    expect(far.ok).toBe(false);
    if (!far.ok) {
      expect(far.have).toBe(PAINT_REACH_M);
      expect(far.need).toBe(PAINT_REACH_M + 500);
    }
    expect(book.length).toBe(1); // the refused paint never entered the book
  });

  test("one standing paint per painter — a fresh mark replaces his old one", () => {
    const book: PaintRecord[] = [];
    paint(book, "me", 0, 0, "t1", 100, 0);
    paint(book, "me", 0, 0, "t2", 200, 0);
    expect(book.length).toBe(1);
    expect(book[0].targetId).toBe("t2");
    expect(clearPaint(book, "me")).toBe(true);
    expect(book.length).toBe(0);
  });

  test("a seasoned logistics officer stretches reach and life", () => {
    const holder: LogisticsSkillHolder = { logisticsSkills: { off: { xp: 2450 } } }; // L7
    const bends = logisticsBendsOf(holder, "off");
    const book: PaintRecord[] = [];
    const res = paint(book, "me", 0, 0, "t1", PAINT_REACH_M * 1.05, 0, bends);
    expect(res.ok).toBe(true); // plain reach refuses this; his reach (×1.09) holds it
    if (res.ok) expect(res.paint.expiresAt - res.paint.placedAt).toBeCloseTo(PAINT_DURATION_MS * 1.3, 6);
  });

  test("paints fade on their expiry", () => {
    const book: PaintRecord[] = [];
    paint(book, "me", 0, 0, "t1", 100, 0);
    expect(livePaints(book, NOW + PAINT_DURATION_MS - 1).length).toBe(1);
    expect(livePaints(book, NOW + PAINT_DURATION_MS).length).toBe(0);
  });
});

describe("the arbitration — each turret answers its nearest painter", () => {
  const targets = (map: Record<string, { x: number; z: number }>) => (id: string) => map[id] ?? null;

  test("two painters, both reachable: the nearer painter's mark wins the turret", () => {
    const book: PaintRecord[] = [];
    paint(book, "near", 10, 0, "tgt-near", 0, 100);
    paint(book, "far", 500, 0, "tgt-far", 0, 120);
    const win = winningPaint(book, { x: 0, z: 0, rangeM: 400 }, targets({ "tgt-near": { x: 0, z: 100 }, "tgt-far": { x: 0, z: 120 } }), NOW);
    expect(win?.paint.painterColonyId).toBe("near");
    expect(win?.paint.targetId).toBe("tgt-near");
  });

  test("fall-through: the nearer painter's paint is out of this turret's reach — the farther reachable paint wins", () => {
    const book: PaintRecord[] = [];
    paint(book, "near", 10, 0, "tgt-beyond", 0, 900); // in the NEAR painter's reach of his own ship? his ship sits at 10,0 — target 900 out is beyond PAINT_REACH... place via a ship near the target instead:
    // Rebuild honestly: the near-to-TURRET painter painted a target far from the turret.
    book.length = 0;
    // Painter A stands 10 m from the turret but painted a target 900 m away (his ship was there when he painted — the record carries his CURRENT stand for arbitration at 10,0 via painterPosOf below).
    book.push({ id: "paint:a", painterColonyId: "a", painterX: 800, painterZ: 850, targetId: "tgt-a", placedAt: NOW, expiresAt: NOW + 30_000 });
    paint(book, "b", 300, 0, "tgt-b", 0, 150);
    const win = winningPaint(
      book,
      { x: 0, z: 0, rangeM: 400 },
      targets({ "tgt-a": { x: 800, z: 850 }, "tgt-b": { x: 0, z: 150 } }),
      NOW,
      (p) => (p.painterColonyId === "a" ? { x: 10, z: 0 } : { x: p.painterX, z: p.painterZ }),
    );
    // A is nearest the turret but his target stands 1,204 m off — unreachable; B's paint is answered.
    expect(win?.paint.painterColonyId).toBe("b");
  });

  test("a dead target's paint cannot be answered; an expired paint neither", () => {
    const book: PaintRecord[] = [];
    paint(book, "me", 0, 0, "gone", 0, 100);
    expect(winningPaint(book, { x: 0, z: 0, rangeM: 400 }, targets({}), NOW)).toBeNull();
    expect(winningPaint(book, { x: 0, z: 0, rangeM: 400 }, targets({ gone: { x: 0, z: 100 } }), NOW + PAINT_DURATION_MS + 1)).toBeNull();
  });
});

// ---- the fire judge itself: priority + the Supply Law above it --------------

const ME = "me-colony";
const ctrl = (colonyId: string) => ({ colonyId, colonyName: colonyId, worldId: "w" });
function bunker(id: string, colonyId: string | null, depot: number): Bunker {
  return { id, sectorId: "sec", x: 0.5, y: 0.5, depth: "front", size: "bastion", controller: colonyId ? ctrl(colonyId) : null, emplaced: [], depot } as unknown as Bunker;
}
function sceneOf(boxes: GroundBox[]): GroundScene {
  return { boxes, spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 }, door: { x: 0, z: 125 }, bunkerCount: 1, turretCount: boxes.length, rockCount: 0, demo: false };
}
function beachheadOf(bunkers: Bunker[]): Beachhead {
  return { id: "bh-paint", name: "Paint", worldId: "w", sectors: [], columns: [], columnSeq: 0, createdAt: 0, lastAdvanceAt: 0, bunkers } as unknown as Beachhead;
}

interface Rig { auto: TurretAutoState; supply: Map<string, FightTurretSupply>; fight: FightState; scene: GroundScene }
function rig(depot: number): Rig {
  const boxes: GroundBox[] = [{ id: "gt-bk1-0", kind: "turret", cx: 0, cz: 0, hw: 0.85, hd: 0.85, height: 2, tex: 0, bunkerId: "bk-1", kitKind: "chaingun" }];
  const scene = sceneOf(boxes);
  const supply = new Map<string, FightTurretSupply>();
  const auto = createTurretAutoState(scene, beachheadOf([bunker("bk-1", ME, depot)]), ME, supply);
  const fight = createFight(scene, "paint-test");
  return { auto, supply, fight, scene };
}

/** Two living members: near at (0,-30), far at (0,-60); the rest dead. */
function twoMembers(f: FightState): { near: string; far: string } {
  let near = "", far = "";
  f.members.forEach((m, i) => {
    if (i === 0) { m.x = 0; m.z = -30; near = m.id; }
    else if (i === 1) { m.x = 0; m.z = -60; far = m.id; }
    else { m.state = "dead"; m.hp01 = 0; }
  });
  return { near, far };
}

function runPainted(r: Rig, seconds: number, paints: PaintRecord[]): string[] {
  const hit: string[] = [];
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    r.fight.t += 0.05;
    stepTurretAuto(r.auto, r.supply, r.fight, r.scene.boxes, { records: paints, now: NOW, friendlyPainter: (c) => c === ME || c === "ally" });
    for (const ev of drainTurretAutoEvents(r.auto)) if (ev.type === "fired" && ev.memberId) hit.push(ev.memberId);
    if (hit.length > 0) break;
  }
  return hit;
}

describe("painted fire control in the ground judge", () => {
  test("a friendly paint outranks the nearer enemy: the gun takes the painted member first", () => {
    const r = rig(40);
    const { near, far } = twoMembers(r.fight);
    const book: PaintRecord[] = [];
    paint(book, ME, 0, 50, far, 0, -60);
    const hit = runPainted(r, 5, book);
    expect(hit[0]).toBe(far);
    expect(hit[0]).not.toBe(near);
  });

  test("an enemy's paint is not answered — friendliness is judged", () => {
    const r = rig(40);
    const { near, far } = twoMembers(r.fight);
    const book: PaintRecord[] = [];
    paint(book, "enemy-co", 0, 50, far, 0, -60);
    const hit = runPainted(r, 5, book);
    expect(hit[0]).toBe(near); // falls back to the plain nearest read
  });

  test("THE SUPPLY LAW stands above the paint: an unfed gun never answers", () => {
    const r = rig(0);
    const { far } = twoMembers(r.fight);
    const book: PaintRecord[] = [];
    paint(book, ME, 0, 50, far, 0, -60);
    const hit = runPainted(r, 5, book);
    expect(hit.length).toBe(0);
    const silent = r.auto.turrets[0];
    expect(silent.dry).toBe(true);
  });
});
