// formation-entry.test.ts — GT2 workstream 1, Pieces 1+2+3 pins:
// the saved plan launches, entry is a timer + a march (never teleport),
// and a group not yet live does not fight.
import { describe, expect, test } from "bun:test";
import {
  entryProgress,
  entrySchedule,
  groupLiveAtS,
  groupTravelS,
  placedUnitsFromPlan,
  MUSTER_Y,
} from "./formation-entry";
import type { FormationPlan } from "./formations";
import { buildPlayerScene } from "./war/deploy-loadout";

const plan: FormationPlan = {
  updatedAt: 1,
  groups: [
    { id: "g1", type: "bulwark", count: 4, x: 0.75, y: 1.3, role: "MAIN", enterAtS: 0 },
    { id: "g2", type: "thunder", count: 2, x: 0.75, y: 1.35, role: "REAR", enterAtS: 300 },
    { id: "g3", type: "reaver", count: 3, x: 0.3, y: 0.5, role: "FLANK_LEFT", enterAtS: 10 },
  ],
};

describe("Piece 1 — the saved plan is the launch arrangement", () => {
  test("placed units carry the plan's roles, not doctrine defaults", () => {
    const placed = placedUnitsFromPlan(plan, [
      { type: "bulwark", tier: 1, count: 4 },
      { type: "thunder", tier: 1, count: 2 },
      { type: "reaver", tier: 1, count: 3 },
    ]);
    expect(placed.length).toBe(9);
    expect(placed.filter((u) => u.type === "reaver").every((u) => u.vector === "FLANK_LEFT")).toBe(true);
    expect(placed.filter((u) => u.type === "bulwark").every((u) => u.vector === "MAIN")).toBe(true);
  });

  test("a plan claiming more than the force carries is trimmed, never conjured", () => {
    const placed = placedUnitsFromPlan(plan, [{ type: "bulwark", tier: 1, count: 2 }]);
    expect(placed.length).toBe(2);
  });

  test("units the plan does not claim still field, on doctrine clocks", () => {
    const placed = placedUnitsFromPlan(plan, [
      { type: "bulwark", tier: 1, count: 4 },
      { type: "warden", tier: 1, count: 2 },
    ]);
    const wardens = placed.filter((u) => u.type === "warden");
    expect(wardens.length).toBe(2);
    expect(wardens.every((u) => u.vector === "REAR" && u.enterAtS === 40)).toBe(true);
  });

  test("buildPlayerScene with a plan stages the plan's vectors + clocks", () => {
    const scene = buildPlayerScene(
      [
        { type: "bulwark", tier: 1, count: 4 },
        { type: "thunder", tier: 1, count: 2 },
        { type: "reaver", tier: 1, count: 3 },
      ],
      { attackerName: "Test", nowMs: 1000, plan },
    );
    const mine = scene.units.filter((u) => u.side === "attacker");
    expect(mine.length).toBe(9);
    expect(mine.filter((u) => u.kind === "reaver").every((u) => u.vector === "FLANK_LEFT")).toBe(true);
    const thunder = mine.filter((u) => u.kind === "thunder");
    expect(thunder.every((u) => u.enterAtS === groupLiveAtS(plan.groups[1]))).toBe(true);
    // Every unit starts in staging — nothing is on the field early.
    expect(mine.every((u) => u.state === "staging")).toBe(true);
  });
});

describe("Piece 2+3 — entry timers are travel: nothing teleports in", () => {
  test("travel time grows with depth distance from the muster line", () => {
    const near = groupTravelS({ x: 0.75, y: MUSTER_Y });
    const deep = groupTravelS({ x: 0.75, y: 0.5 });
    expect(near).toBe(0);
    expect(deep).toBeGreaterThan(10);
  });

  test("a deep-laid group on an early timer is live only when its march finishes", () => {
    const g = plan.groups[2]; // reaver laid at y=0.5, timer T+10
    expect(groupLiveAtS(g)).toBeGreaterThan(g.enterAtS);
    expect(groupLiveAtS(g)).toBe(groupTravelS(g));
  });

  test("a late timer dominates a short march", () => {
    const g = plan.groups[1]; // thunder, T+300, short march
    expect(groupLiveAtS(g)).toBe(300);
  });

  test("the entry schedule: first live, fully live, bodies-weighted progress", () => {
    const s = entrySchedule(plan);
    expect(s.totalBodies).toBe(9);
    expect(s.fullyLiveAtS).toBe(300);
    const at0 = entryProgress(plan, 0);
    expect(at0.liveBodies).toBe(0);
    expect(at0.progress01).toBe(0);
    expect(at0.complete).toBe(false);
    const done = entryProgress(plan, 300);
    expect(done.complete).toBe(true);
    expect(done.progress01).toBe(1);
    expect(done.liveBodies).toBe(9);
  });
});
