// raid-resolution.test.ts — defender-judged fights + honest loot
// (Nov 3 2026). Pins: the fight is judged on the DEFENDER's real numbers;
// loot is one symmetric transfer capped at real stores; the invented
// defender (mock loot / scout-memory headcount) is dead; an ungroundable
// raid refuses honestly instead of fighting a fiction.
import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  advance,
  assignRaidShips,
  createRaid,
  deployRaid,
  launchRaid,
  loadRaidTroops,
  newGame,
  quickResolveTacticalRaid,
  setRaidTarget,
} from "./engine";
import { ensureWorldMap, colonyKey } from "./worldmap";
import { EMPTY_RAID_LOOT, RAID_TRAVEL_BACK_MS, RAID_TRAVEL_OUT_MS } from "./raids";
import { buildDefenderCard, applyRaidResultToDefender } from "./raid-resolution";
import type { RaidResultPayload } from "./raid-protocol";
import { addCohort, rosterCount } from "./war/troops";
import { ensureMailbox } from "./mailbox";

const NOW = 1_700_000_000_000;
type State = ReturnType<typeof newGame>;

function defenderWith(
  byType: Partial<Record<"bulwark" | "reaver" | "longeye" | "warden" | "thunder", number>>,
  stores?: Partial<{ supplies: number; embers: number; gas: number }>,
): State {
  const def = newGame("Ashkar", "draconians", NOW);
  advance(def, NOW);
  for (const [t, n] of Object.entries(byType)) {
    if ((n ?? 0) > 0) addCohort(def.troops!.home.roster, t as never, n!, NOW);
  }
  if (stores?.supplies != null) def.resources.supplies = stores.supplies;
  if (stores?.embers != null) def.resources.embers = stores.embers;
  if (stores?.gas != null) def.resources.gas = stores.gas;
  return def;
}

/** An attacker mid-flow: party formed, targeted, shipped, loaded, landed,
 *  deployed — everything but the battle. */
function attackerDeployed(): { s: State; raidId: string; key: string } {
  const s = newGame("Hans", "draconians", NOW);
  advance(s, NOW);
  const wm = ensureWorldMap(s, NOW);
  addCohort(s.troops!.home.roster, "reaver", 5000, NOW);
  s.resources.supplies = 100_000;
  s.resources.gas = 10_000;
  wm.shipyard = { queue: [], ships: [
    { id: "ship-1", class: "frigate", raceId: "draconians", name: "Ashen Claw", status: "ready" },
    { id: "ship-2", class: "fatcat", raceId: "draconians", name: "Hoard Drake", status: "ready" },
  ], seq: 3 } as never;
  const key = colonyKey("draconians-world", "col-x");
  wm.known[key] = {
    id: "col-x", serverId: "draconians-world", ownerName: "Ashkar",
    race: "draconians", status: "active", lastScouted: NOW,
  } as never;
  const { raidId } = createRaid(s, NOW);
  setRaidTarget(s, raidId!, key, NOW);
  assignRaidShips(s, raidId!, ["ship-1", "ship-2"], NOW);
  loadRaidTroops(s, raidId!, "reaver", 1000, NOW);
  launchRaid(s, raidId!, NOW);
  advance(s, NOW + RAID_TRAVEL_OUT_MS + 1000);
  deployRaid(s, raidId!, { MAIN: { reaver: 1000 } }, true, NOW + RAID_TRAVEL_OUT_MS + 2000);
  return { s, raidId: raidId!, key };
}

function resolveBattle(s: State, raidId: string) {
  advance(s, NOW + RAID_TRAVEL_OUT_MS + 3000);
  quickResolveTacticalRaid(s, raidId, NOW + RAID_TRAVEL_OUT_MS + 4000);
  advance(s, NOW + RAID_TRAVEL_OUT_MS + 5000);
  return ensureWorldMap(s).raids.find((r) => r.id === raidId)!;
}

describe("buildDefenderCard — the card is the defender's real state", () => {
  test("real garrison by type; stockpile gas reads as loot fuel", () => {
    const def = defenderWith({ reaver: 100, warden: 50 }, { supplies: 1234, gas: 77, embers: 9 });
    const card = buildDefenderCard(def, NOW);
    expect(card.garrisonCount).toBe(150);
    expect(card.garrisonByType.reaver).toBe(100);
    expect(card.garrisonByType.warden).toBe(50);
    expect(card.stores.supplies).toBe(1234);
    expect(card.stores.fuel).toBe(77); // stockpile "gas" is the loot field "fuel"
    expect(card.stores.embers).toBe(9);
    expect(card.composition).toBeDefined();
  });

  test("an empty colony grounds as real zeros — never an invented garrison", () => {
    const def = defenderWith({});
    const card = buildDefenderCard(def, NOW);
    expect(card.garrisonCount).toBe(0);
    expect(card.composition).toBeUndefined();
  });
});

describe("the verdict follows the defender's REAL garrison", () => {
  test("same attacker: beats a real 200, breaks on a real 5,000", () => {
    const weak = attackerDeployed();
    const weakRaid = ensureWorldMap(weak.s).raids[0];
    weakRaid.defenderGrounding = buildDefenderCard(
      defenderWith({ bulwark: 70, reaver: 70, longeye: 30, warden: 20, thunder: 10 }), NOW);
    expect(resolveBattle(weak.s, weak.raidId).won).toBe(true);

    const strong = attackerDeployed();
    const strongRaid = ensureWorldMap(strong.s).raids[0];
    strongRaid.defenderGrounding = buildDefenderCard(
      defenderWith({ bulwark: 1750, reaver: 1750, longeye: 750, warden: 500, thunder: 250 }), NOW);
    expect(resolveBattle(strong.s, strong.raidId).won).toBe(false);
  });

  test("loot is drawn from the card's real stores, never more", () => {
    const { s, raidId } = attackerDeployed();
    const raid = ensureWorldMap(s).raids[0];
    raid.defenderGrounding = buildDefenderCard(
      defenderWith({ reaver: 10 }, { supplies: 10, embers: 3, gas: 0 }), NOW);
    const done = resolveBattle(s, raidId);
    expect(done.won).toBe(true);
    expect(done.lootTaken!.supplies <= 10).toBe(true);
    expect(done.lootTaken!.embers <= 3).toBe(true);
    expect(done.lootTaken!.fuel).toBe(0);
  });
});

describe("applyRaidResultToDefender — one symmetric transfer", () => {
  function result(over: Partial<RaidResultPayload>): RaidResultPayload {
    return {
      raidId: "raid-1",
      attackerWorldId: "grays-world",
      attackerNames: ["Pell"],
      targetColonyId: "col-x",
      won: true,
      attackerLosses: 10,
      defenderLosses: 25,
      lootTaken: { ...EMPTY_RAID_LOOT, supplies: 300, embers: 40, fuel: 50 },
      resolvedAt: NOW,
      ...over,
    } as RaidResultPayload;
  }

  test("balances suffice: deduction == claim, field for field; garrison bleeds", () => {
    const def = defenderWith({ reaver: 100 }, { supplies: 1000, embers: 100, gas: 50 });
    def.gameId = "col-x";
    const before = { ...def.resources };
    const app = applyRaidResultToDefender(def, result({}), NOW);
    expect(app.alreadyApplied).toBe(false);
    expect(app.appliedLoot.supplies).toBe(300);
    expect(app.appliedLoot.embers).toBe(40);
    expect(app.appliedLoot.fuel).toBe(50);
    expect(def.resources.supplies).toBe(before.supplies - 300);
    expect(def.resources.embers).toBe(before.embers - 40);
    expect(def.resources.gas).toBe(before.gas - 50);
    expect(app.defenderLossesApplied).toBe(25);
    expect(rosterCount(def.troops!.home.roster)).toBe(75);
    // The transaction record sits on the defender's books.
    const wm = ensureWorldMap(def);
    const alert = wm.incomingRaids.find((r) => r.raidId === "raid-1")!;
    expect(alert.resolved).toBe(true);
    expect(alert.lootTaken).toEqual(app.appliedLoot);
    expect(alert.verdictAppliedAt).toBe(NOW);
  });

  test("balances short: the take caps at what the colony actually holds", () => {
    const def = defenderWith({ reaver: 100 }, { supplies: 120, embers: 100, gas: 50 });
    def.gameId = "col-x";
    const app = applyRaidResultToDefender(def, result({}), NOW);
    expect(app.appliedLoot.supplies).toBe(120); // claimed 300, held 120
    expect(def.resources.supplies).toBe(0);
  });

  test("the bleed never takes troops the colony does not have", () => {
    const def = defenderWith({ reaver: 40 });
    def.gameId = "col-x";
    const app = applyRaidResultToDefender(def, result({ defenderLosses: 9999 }), NOW);
    expect(app.defenderLossesApplied).toBe(40);
    expect(rosterCount(def.troops!.home.roster)).toBe(0);
  });

  test("re-delivery is idempotent: the stored record returns, nothing taken twice", () => {
    const def = defenderWith({ reaver: 100 }, { supplies: 1000, embers: 100, gas: 50 });
    def.gameId = "col-x";
    const first = applyRaidResultToDefender(def, result({}), NOW);
    const snapshot = JSON.stringify(def.resources) + rosterCount(def.troops!.home.roster);
    const second = applyRaidResultToDefender(def, result({}), NOW + 1000);
    expect(second.alreadyApplied).toBe(true);
    expect(second.appliedLoot).toEqual(first.appliedLoot);
    expect(JSON.stringify(def.resources) + rosterCount(def.troops!.home.roster)).toBe(snapshot);
  });

  test("a stand-down takes nothing, bleeds nobody, and still lands on the books + in the mail", () => {
    const def = defenderWith({ reaver: 100 }, { supplies: 1000, embers: 100, gas: 50 });
    def.gameId = "col-x";
    const app = applyRaidResultToDefender(def, result({ won: false, stoodDown: true, defenderLosses: 0 }), NOW);
    expect(Object.values(app.appliedLoot).every((n) => n === 0)).toBe(true);
    expect(app.defenderLossesApplied).toBe(0);
    expect(def.resources.supplies).toBe(1000);
    expect(rosterCount(def.troops!.home.roster)).toBe(100);
    const box = ensureMailbox(def);
    expect(box.some((m) => /turned back/i.test(m.subject))).toBe(true);
  });
});

describe("the engine's grounding gates", () => {
  test("ungrounded: no battle ever starts against an invented defender", () => {
    const { s, raidId } = attackerDeployed();
    const raid = ensureWorldMap(s).raids[0];
    advance(s, NOW + RAID_TRAVEL_OUT_MS + 3000);
    advance(s, NOW + RAID_TRAVEL_OUT_MS + 60_000);
    expect(raid.status).toBe("tactical"); // still waiting for the defender's numbers
    expect(raid.tacticalBattle == null).toBe(true); // no battle object exists
    expect(raid.won).toBeUndefined();
    expect(raidId).toBe(raid.id);
  });

  test("refused: the party stands down, flies home intact, zero verdict pending delivery", () => {
    const { s } = attackerDeployed();
    const wm = ensureWorldMap(s);
    const raid = wm.raids[0];
    raid.groundingRefused = "That colony no longer stands on its world.";
    advance(s, NOW + RAID_TRAVEL_OUT_MS + 3000);
    expect(raid.stoodDown).toBe(true);
    expect(raid.won).toBe(false);
    expect(raid.defenderLosses).toBe(0);
    expect(Object.values(raid.lootTaken!).every((n) => n === 0)).toBe(true);
    expect(raid.status).toBe("returning");
    expect(raid.resultPendingDelivery).toBe(true);
    advance(s, NOW + RAID_TRAVEL_OUT_MS + RAID_TRAVEL_BACK_MS + 10_000);
    expect(raid.status).toBe("done");
    // All 5,000 reavers are home: 4,000 never left, the 1,000 came back whole.
    expect(rosterCount(s.troops!.home.roster)).toBe(5000);
  });
});

describe("the dead stay dead", () => {
  test("no code path references the invented defender", () => {
    const srcDir = path.dirname(fileURLToPath(import.meta.url));
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")) {
          const text = fs.readFileSync(p, "utf8");
          if (text.includes("mockDefenderLoot")) offenders.push(`mockDefenderLoot: ${path.relative(srcDir, p)}`);
          if (e.name === "engine.ts" && text.includes("approxTroops")) offenders.push("approxTroops: engine.ts");
        }
      }
    };
    walk(srcDir);
    expect(offenders).toEqual([]);
  });

  test("travel legs: one named constant each, owner-ruled five minutes flat both ways (Nov 3 2026)", () => {
    // Equal BY RULING today — each leg is pinned on its own line so the
    // two can only drift apart by deliberately changing one pin.
    expect(RAID_TRAVEL_OUT_MS).toBe(300_000);
    expect(RAID_TRAVEL_BACK_MS).toBe(300_000);
  });
});
