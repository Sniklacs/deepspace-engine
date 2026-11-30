// The pact gate at the raid doors (engine.setRaidTarget / launchRaid):
// an ALIGNED colony cannot be targeted, and a pact written after the
// targeting still stops the jump. Run: bun test src/game/diplomacy-raid-gate.test.ts
import { describe, expect, test } from "bun:test";
import {
  advance,
  assignRaidShips,
  createRaid,
  launchRaid,
  loadRaidTroops,
  newGame,
  setRaidTarget,
} from "./engine";
import { ensureWorldMap, colonyKey } from "./worldmap";
import { addCohort } from "./war/troops";
import { appointDiplomat, setStance } from "./diplomacy";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;
const WORLD = "draconians-world";
const KEY = colonyKey(WORLD, "col-x");

function testState(): GameState {
  const s = newGame("Hans", "draconians", NOW) as GameState;
  advance(s, NOW);
  const wm = ensureWorldMap(s, NOW);
  addCohort(s.troops!.home.roster, "reaver", 5000, NOW);
  s.resources.supplies = 100_000;
  s.resources.gas = 10_000;
  wm.shipyard = {
    queue: [],
    ships: [
      { id: "ship-1", class: "frigate", raceId: "draconians", name: "Ashen Claw", status: "ready" },
    ],
    seq: 2,
  } as never;
  wm.known[KEY] = {
    id: "col-x",
    serverId: WORLD,
    ownerName: "Ashkar",
    race: "draconians",
    status: "active",
    lastScouted: NOW,
  };
  // A diplomat stands from the start — the book can be written.
  const hero = s.leaders.find((l) => l.status === "active")!;
  expect(appointDiplomat(s, hero.id, NOW).ok).toBe(true);
  return s;
}

function preparedRaid(s: GameState): string {
  const c = createRaid(s, NOW);
  expect(c.ok).toBe(true);
  expect(setRaidTarget(s, c.raidId!, KEY, NOW).ok).toBe(true);
  expect(assignRaidShips(s, c.raidId!, ["ship-1"], NOW).ok).toBe(true);
  expect(loadRaidTroops(s, c.raidId!, "reaver", 100, NOW).ok).toBe(true);
  return c.raidId!;
}

describe("the pact gate — raids", () => {
  test("an ALIGNED colony cannot be targeted at all", () => {
    const s = testState();
    expect(setStance(s, { worldId: WORLD, colonyId: "col-x", colonyName: "Ashkar", stance: "aligned" }, NOW).ok).toBe(true);
    const c = createRaid(s, NOW);
    const r = setRaidTarget(s, c.raidId!, KEY, NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("Ashkar is ALIGNED with you")).toBe(true);
    expect(r.error?.includes("a pact is not a target")).toBe(true);
  });

  test("ENEMY and NEUTRAL targets stand open", () => {
    const s = testState();
    setStance(s, { worldId: WORLD, colonyId: "col-x", colonyName: "Ashkar", stance: "enemy" }, NOW);
    const c = createRaid(s, NOW);
    expect(setRaidTarget(s, c.raidId!, KEY, NOW).ok).toBe(true);
  });

  test("a pact on ANOTHER world does not shield this one", () => {
    const s = testState();
    setStance(s, { worldId: "grays-world", colonyId: "col-x", colonyName: "Ashkar", stance: "aligned" }, NOW);
    const c = createRaid(s, NOW);
    expect(setRaidTarget(s, c.raidId!, KEY, NOW).ok).toBe(true);
  });

  test("a pact written AFTER targeting stops the jump itself", () => {
    const s = testState();
    const raidId = preparedRaid(s);
    setStance(s, { worldId: WORLD, colonyId: "col-x", colonyName: "Ashkar", stance: "aligned" }, NOW);
    const r = launchRaid(s, raidId, NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("a pact is not a target")).toBe(true);
    // Breaking the pact reopens the jump.
    setStance(s, { worldId: WORLD, colonyId: "col-x", colonyName: "Ashkar", stance: "neutral" }, NOW);
    expect(launchRaid(s, raidId, NOW).ok).toBe(true);
  });
});
