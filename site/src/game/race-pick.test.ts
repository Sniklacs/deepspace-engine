import { describe, expect, test } from "bun:test";
import {
  HUB_STATIONS,
  PENTAGON_AXES,
  RACE_PICK,
  TRUST_LIGHT,
  frontRace,
  hubTrust,
  raceCarpetSrc,
  raceFigureSrc,
  rotationForRace,
  stationDepth,
  unboundStanding,
} from "./race-pick";
import { RACES } from "./races";
import type { GameState } from "./types";

describe("race-pick data", () => {
  test("every race has a full pick record and a scored pentagon", () => {
    for (const r of RACES) {
      const info = RACE_PICK[r.id];
      expect(info).toBeDefined();
      expect(info.lean.length).toBeGreaterThan(0);
      expect(info.isLine.length).toBeGreaterThan(0);
      expect(info.feedsLine.length).toBeGreaterThan(0);
      expect(info.fightsLine.length).toBeGreaterThan(0);
      expect(info.weakLine.length).toBeGreaterThan(0);
      for (const axis of PENTAGON_AXES) {
        const v = info.pentagon[axis.key];
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  test("the graded Draconians pentagon stands as the owner struck it", () => {
    expect(RACE_PICK.draconians.pentagon).toEqual({
      power: 95,
      guard: 70,
      craft: 45,
      build: 40,
      fleet: 30,
    });
  });

  test("the hub ring holds all six races exactly once", () => {
    const seen = HUB_STATIONS.map((s) => s.race).sort();
    expect(seen).toEqual(RACES.map((r) => r.id).sort());
  });

  test("art paths resolve to the layered family", () => {
    expect(raceFigureSrc("grays")).toBe("/art/battle/units/grays/warden-front.webp");
    expect(raceFigureSrc("unbound", "thunder")).toBe("/art/battle/units/unbound/thunder-front.webp");
    expect(raceCarpetSrc("ashtar")).toBe("/art/hub/ground-ashtar.webp");
  });
});

describe("trust by light", () => {
  test("trusted at the Oracle's own Trusted line (60 favor)", () => {
    expect(hubTrust(60, true)).toBe("trusted");
    expect(hubTrust(150, true)).toBe("trusted");
  });
  test("earning once met or holding any favor", () => {
    expect(hubTrust(59, true)).toBe("earning");
    expect(hubTrust(0, true)).toBe("earning");
    expect(hubTrust(5, false)).toBe("earning");
  });
  test("unmet when never met and no favor", () => {
    expect(hubTrust(0, false)).toBe("unmet");
  });
  test("the light table is the graded mock's", () => {
    expect(TRUST_LIGHT.trusted.figBright).toBe(1.12);
    expect(TRUST_LIGHT.trusted.goldGlow).toBe(true);
    expect(TRUST_LIGHT.earning.groundBright).toBe(0.6);
    expect(TRUST_LIGHT.unmet.groundBright).toBe(0.32);
    expect(TRUST_LIGHT.unmet.figSat).toBe(0.5);
  });
});

describe("the turning hub", () => {
  test("front race at rotation 0 is the bottom station (Ashtar, angle 90)", () => {
    expect(frontRace(0)).toBe("ashtar");
  });
  test("depth is 1 at the front and 0 at the back", () => {
    expect(stationDepth(90)).toBe(1);
    expect(stationDepth(-90)).toBe(0);
  });
  test("rotationForRace brings each race to the front by the shortest turn", () => {
    for (const s of HUB_STATIONS) {
      const rot = rotationForRace(s.race, 0);
      expect(Math.abs(rot)).toBeLessThanOrEqual(180);
      expect(frontRace(rot)).toBe(s.race);
    }
  });
});

describe("unbound standing (live read)", () => {
  function stateWith(oracles: Record<string, { met: boolean; favor: number }>): GameState {
    const book: Record<string, unknown> = {};
    for (const [id, f] of Object.entries(oracles)) {
      book[id] = { met: f.met, favor: f.favor, lifetimeFavor: f.favor, codicesDonated: 0, cleansings: 0, betrayals: 0, riddlesAsked: 0, audienceAsks: [], audiencesHeld: 0, audienceDings: 0 };
    }
    return {
      completedExpeditions: 3,
      deedsCompleted: ["a", "b"],
      totalCodicesEarned: 40,
      techsResearched: ["x"],
      oracles: { oracles: book, crossServerBattles: 0, dents: [], contribution: 0, dings: [], surrenders: [] },
    } as unknown as GameState;
  }

  test("a fresh colony reads all unmet, contribution from the game's formula", () => {
    const s = unboundStanding(stateWith({}));
    expect(s.trustedCount).toBe(0);
    expect(s.allTrusted).toBe(false);
    expect(s.races.every((r) => r.trust === "unmet")).toBe(true);
    // 3 expeditions ×2 + 2 deeds ×10 + 40 codices + 1 research ×5 = 71
    expect(s.contribution).toBe(71);
  });

  test("favor reads as influence with the trust line named", () => {
    const s = unboundStanding(stateWith({ watchers: { met: true, favor: 62 }, grays: { met: true, favor: 25 } }));
    const w = s.races.find((r) => r.race === "watchers")!;
    expect(w.trust).toBe("trusted");
    expect(w.oracleName).toBe("Iris");
    expect(w.favorToTrust).toBe(0);
    const g = s.races.find((r) => r.race === "grays")!;
    expect(g.trust).toBe("earning");
    expect(g.favorToTrust).toBe(35);
    expect(g.levelTitle).toBe("Noticed");
  });

  test("six trusts fill the book", () => {
    const all: Record<string, { met: boolean; favor: number }> = {};
    for (const r of ["watchers", "nephilim", "anunnaki", "ashtar", "grays", "draconians"]) {
      all[r] = { met: true, favor: 60 };
    }
    const s = unboundStanding(stateWith(all));
    expect(s.trustedCount).toBe(6);
    expect(s.allTrusted).toBe(true);
  });
});
