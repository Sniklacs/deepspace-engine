// server-info.test.ts — the server information page's pure read (Nov 26 2026).
// Run: bun test site/src/game/server-info.test.ts
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  attackerNames,
  daysOnline,
  deriveStability,
  isHomeServer,
  nextDayTurnoverMs,
  oracleForServer,
  seasonClock,
  standingForRace,
} from "./server-info";
import { KNOWN_SERVERS } from "./servers";
import { unboundStanding } from "./race-pick";
import type { GameState } from "./types";

const DAY = 86_400_000;

describe("deriveStability — the one word, from the health read alone", () => {
  test("down is down, fresh or not", () => {
    expect(deriveStability({ status: "down", fresh: true })).toBe("down");
    expect(deriveStability({ status: "down", fresh: false })).toBe("down");
  });
  test("up + fresh + open + at peace = excellent", () => {
    expect(deriveStability({ status: "up", fresh: true, accepting: true, war: null })).toBe("excellent");
    expect(deriveStability({ status: "up", fresh: true, accepting: true, war: { attackers: [], raids: 0 } })).toBe("excellent");
  });
  test("up + fresh but closed to new players = stable", () => {
    expect(deriveStability({ status: "up", fresh: true, accepting: false, war: null })).toBe("stable");
  });
  test("up + fresh but under attack = stable", () => {
    expect(
      deriveStability({ status: "up", fresh: true, accepting: true, war: { attackers: ["grays-world"], raids: 2 } }),
    ).toBe("stable");
  });
  test("up but stale (last-known) = good, never excellent", () => {
    expect(deriveStability({ status: "up", fresh: false, accepting: true, war: null })).toBe("good");
  });
});

describe("daysOnline — the world's age, honestly derived", () => {
  const now = Date.UTC(2026, 10, 26, 12, 0, 0);
  test("whole days since the first account", () => {
    expect(daysOnline(now - 10 * DAY - 1000, now)).toBe(10);
    expect(daysOnline(now - 1, now)).toBe(0);
  });
  test("no worldSince (older build) = no number, never a guess", () => {
    expect(daysOnline(undefined, now)).toBeNull();
    expect(daysOnline(0, now)).toBeNull();
    expect(daysOnline(Number.NaN, now)).toBeNull();
  });
  test("a stamp in the future reads 0, never negative", () => {
    expect(daysOnline(now + DAY, now)).toBe(0);
  });
});

describe("the day clock — the turnover is the game's own reset hour", () => {
  test("next turnover is after now and within a day", () => {
    const now = Date.UTC(2026, 10, 26, 14, 28, 0);
    const next = nextDayTurnoverMs(now);
    expect(next).toBeGreaterThan(now);
    expect(next - now).toBeLessThanOrEqual(DAY);
  });
  test("the turnover lands on 10:00 UTC (05:00 EST / 06:00 EDT)", () => {
    const next = new Date(nextDayTurnoverMs(Date.UTC(2026, 10, 26, 14, 28, 0)));
    expect(next.getUTCHours()).toBe(10);
    expect(next.getUTCMinutes()).toBe(0);
  });
});

describe("the season clock", () => {
  test("season 1 runs from its struck start", () => {
    const s = seasonClock(Date.UTC(2026, 8, 2));
    expect(s.number).toBe(1);
    expect(s.name).toContain("Season 1");
  });
});

describe("oracleForServer / isHomeServer / standing", () => {
  test("each world's Oracle is its own race's Oracle", () => {
    const watchers = KNOWN_SERVERS.find((s) => s.id === "watchers-beta")!;
    expect(oracleForServer(watchers)?.name).toBe("Iris");
    const grays = KNOWN_SERVERS.find((s) => s.id === "grays-world")!;
    expect(oracleForServer(grays)?.name).toBe("Quill");
    const draconians = KNOWN_SERVERS.find((s) => s.id === "draconians-world")!;
    expect(oracleForServer(draconians)?.name).toBe("Cinder");
  });
  test("home is the deployment's own world (default build = watchers-beta)", () => {
    const watchers = KNOWN_SERVERS.find((s) => s.id === "watchers-beta")!;
    const grays = KNOWN_SERVERS.find((s) => s.id === "grays-world")!;
    expect(isHomeServer(watchers)).toBe(true);
    expect(isHomeServer(grays)).toBe(false);
  });
  test("standing reads unmet for a fresh book, by race", () => {
    const standing = unboundStanding({} as GameState);
    const row = standingForRace(standing, "watchers");
    expect(row?.oracleName).toBe("Iris");
    expect(row?.trust).toBe("unmet");
    expect(row?.favorToTrust).toBe(60);
  });
});

describe("the page's law, pinned in source (Nov 26 2026)", () => {
  const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
  const page = readFileSync(join(SRC, "components", "ServerInfoPage.tsx"), "utf-8");

  test("the page never reads or renders a player total (probe information)", () => {
    // The word may appear only in the header comment that states the law.
    const body = page.slice(page.indexOf("export default function ServerInfoPage"));
    expect(body).not.toMatch(/playerCount/);
    expect(body).not.toMatch(/inhabitants/);
  });

  test("no claim framing stands on the page", () => {
    const body = page.slice(page.indexOf("export default function ServerInfoPage"));
    expect(body).not.toMatch(/claim/i);
  });

  test("the unrendered second claim surface (ServerSelect) is retired", () => {
    expect(existsSync(join(SRC, "components", "ServerSelect.tsx"))).toBe(false);
  });
});

describe("attackerNames — war reads in world names", () => {
  test("ids resolve to names; unknown ids stay honest ids", () => {
    expect(attackerNames({ attackers: ["grays-world"], raids: 1 }, KNOWN_SERVERS)).toEqual(["The Gray Enclaves"]);
    expect(attackerNames(null, KNOWN_SERVERS)).toEqual([]);
    expect(attackerNames(undefined, KNOWN_SERVERS)).toEqual([]);
  });
});
