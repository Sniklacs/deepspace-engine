import { describe, expect, test } from "bun:test";
import { expeditionStands, standsByZone } from "./ops-expedition-stands";
import type { Expedition } from "./types";

const NOW = 1_000_000_000_000;

function exp(partial: Partial<Expedition> & { id: string }): Expedition {
  return {
    zoneId: "z1",
    label: "Survey team",
    assignedScientists: 3,
    suppliesCost: 10,
    startedAt: NOW - 500_000,
    durationMs: 1_000_000,
    status: "out",
    ...partial,
  };
}

describe("expedition stands — teams at their sites", () => {
  test("an expedition out reads its progress and time home", () => {
    const [s] = expeditionStands([exp({ id: "e1" })], NOW);
    expect(s.zoneId).toBe("z1");
    expect(s.progress01).toBeCloseTo(0.5, 5);
    expect(s.leftMs).toBe(500_000);
    expect(s.scientists).toBe(3);
  });

  test("completed expeditions do not stand; overdue progress clamps at full", () => {
    const stands = expeditionStands(
      [
        exp({ id: "done", status: "complete" }),
        exp({ id: "late", startedAt: NOW - 5_000_000, durationMs: 1_000_000 }),
      ],
      NOW,
    );
    expect(stands.map((s) => s.id)).toEqual(["late"]);
    expect(stands[0].progress01).toBe(1);
    expect(stands[0].leftMs).toBe(0);
  });

  test("stands sort by soonest home and group at their zones", () => {
    const stands = expeditionStands(
      [
        exp({ id: "a", zoneId: "z1", startedAt: NOW - 100_000 }),
        exp({ id: "b", zoneId: "z2", startedAt: NOW - 900_000 }),
        exp({ id: "c", zoneId: "z1", startedAt: NOW - 500_000 }),
      ],
      NOW,
    );
    expect(stands.map((s) => s.id)).toEqual(["b", "c", "a"]);
    const byZone = standsByZone(stands);
    expect(byZone.get("z1")?.map((s) => s.id)).toEqual(["c", "a"]);
    expect(byZone.get("z2")?.map((s) => s.id)).toEqual(["b"]);
    expect(byZone.get("nowhere")).toBeUndefined();
  });
});
