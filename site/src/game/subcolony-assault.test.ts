// subcolony-assault.test.ts — a raid on a sub colony meets its
// garrison LIVE (Nov 4 2026). Pins:
//   - the PUBLIC defense read stays kitty-free at depth with the
//     assault wired, and says so truthfully when the band has gone;
//   - the defender card for a sub target is the PLACE's real defense
//     (garrison, standing guns, kitty as the only stock);
//   - the battery's kitty draw is EXACT per defensive shot in a
//     judged fight, and the verdict debits the defender's real pool
//     by exactly that, itemized per gun;
//   - a kitty that dries mid-fight silences the guns from that shot
//     on — NO FEED, named in the round and in the battle report;
//   - garrison casualties persist to the place's record; the home
//     roster never bleeds for a sub-colony verdict;
//   - loot is supplies out of the kitty and nothing else, and the
//     whole verdict is idempotent on re-delivery;
//   - no card / refusal → the chassis stand-down holds for sub
//     targets too: the attacker's souvenir NEVER self-grounds.
import { describe, expect, test } from "bun:test";
import {
  advance,
  createRaid,
  assignRaidShips,
  deployRaid,
  launchRaid,
  loadRaidTroops,
  newGame,
  quickResolveTacticalRaid,
  setRaidTarget,
} from "./engine";
import { ensureWorldMap, colonyKey } from "./worldmap";
import { EMPTY_RAID_LOOT, RAID_TRAVEL_BACK_MS, RAID_TRAVEL_OUT_MS, subColonyFightFromBattle } from "./raids";
import {
  applyRaidResultToDefender,
  buildDefenderCardForTarget,
  buildSubColonyDefenderCard,
  ownSubColony,
} from "./raid-resolution";
import type { RaidResultPayload } from "./raid-protocol";
import { subColonyDefenseRead, subColonySpotId } from "./subcolony-defense";
import { claimHusk, resolveSubColonies, subColonyTroopCount, SUBCOLONY_SETUP_MS } from "./subcolonies";
import { kittyBalance, kittyCredit } from "./subcolony-kitty";
import { addCohort, emptyRoster, rosterCount } from "./war/troops";
import { startTacticalBattle, quickResolve } from "./war/tactical-combat";
import { emptyTurretPackState } from "./turret-packs";
import { ensureMailbox } from "./mailbox";
import { WORLD_CONFIG_PUBLIC } from "./world-config";
import type { TroopType } from "./war/troops";

const NOW = 1_700_000_000_000;
const DAY = SUBCOLONY_SETUP_MS;
const HOME = WORLD_CONFIG_PUBLIC.worldId;
const CHAINGUN = "chaingun"; // feed 5/shot (the Supply Law's table)
type State = ReturnType<typeof newGame>;

/** A defender whose claimed sub colony carries a real garrison, a
 *  funded kitty, and (optionally) a standing chaingun on its ground. */
function defenderWithSub(opts: {
  garrison?: Partial<Record<TroopType, number>>;
  kitty?: number;
  turret?: boolean;
  defected?: boolean;
}): { s: State; key: string } {
  const s = newGame("Ashkar", "draconians", NOW);
  s.gameId = "def-main"; // the account layer's stamp on every real save
  advance(s, NOW);
  const wm = ensureWorldMap(s, NOW);
  const key = colonyKey(HOME, "husk-1");
  wm.known[key] = {
    id: "husk-1",
    serverId: HOME,
    ownerName: "Old Owner",
    race: "draconians",
    status: "husk",
    lastScouted: NOW - 1000,
  } as never;
  claimHusk(s, key, NOW);
  resolveSubColonies(s, NOW + DAY + 1);
  const colony = wm.known[key];
  colony.subTroops = emptyRoster();
  for (const [t, n] of Object.entries(opts.garrison ?? {})) {
    if ((n ?? 0) > 0) addCohort(colony.subTroops, t as TroopType, n!, NOW);
  }
  if (opts.defected) {
    colony.subDefections = [
      { at: NOW, total: 150, byType: { bulwark: 150 } as Partial<Record<TroopType, number>> },
    ] as never;
  }
  if ((opts.kitty ?? 0) > 0) kittyCredit(colony, opts.kitty!, "shipment", NOW);
  if (opts.turret) {
    s.turretPacks = emptyTurretPackState();
    s.turretPacks.fielded.push({
      id: "ft-1",
      kind: CHAINGUN,
      spotId: subColonySpotId(key),
      chair: "ground",
      status: "live",
      readyAt: NOW,
      groundPos: { x: 5, z: -3 },
    } as never);
  }
  return { s, key };
}

/** An attacker mid-flow against the sub colony "husk-1" on this world. */
function attackerVsSub(): { s: State; raidId: string; key: string } {
  const s = newGame("Hans", "draconians", NOW);
  advance(s, NOW);
  const wm = ensureWorldMap(s, NOW);
  addCohort(s.troops!.home.roster, "reaver", 5000, NOW);
  s.resources.supplies = 100_000;
  s.resources.gas = 10_000;
  wm.shipyard = {
    queue: [],
    ships: [
      { id: "ship-1", class: "frigate", raceId: "draconians", name: "Ashen Claw", status: "ready" },
      { id: "ship-2", class: "fatcat", raceId: "draconians", name: "Hoard Drake", status: "ready" },
    ],
    seq: 3,
  } as never;
  const key = colonyKey(HOME, "husk-1");
  wm.known[key] = {
    id: "husk-1",
    serverId: HOME,
    ownerName: "Ashkar",
    race: "draconians",
    status: "sub_colony",
    lastScouted: NOW,
    subClaim: { claimedBy: "someone-else", claimedAt: NOW, setupDoneAt: NOW + DAY },
  } as never;
  const { raidId } = createRaid(s, NOW);
  setRaidTarget(s, raidId!, key, NOW);
  assignRaidShips(s, raidId!, ["ship-1", "ship-2"], NOW);
  loadRaidTroops(s, raidId!, "reaver", 1000, NOW);
  launchRaid(s, raidId!, NOW);
  advance(s, NOW + RAID_TRAVEL_OUT_MS + 1000);
  // The touchdown deserter encounter is rolled off a random seed at
  // party creation — a band joining would shift the battle's strength
  // between runs. These pins judge the DEFENSE, so the encounter is
  // normalized away here (it has its own pins in the raid suites).
  const landed = ensureWorldMap(s).raids.find((r) => r.id === raidId);
  if (landed) landed.deserters = null;
  deployRaid(s, raidId!, { MAIN: { reaver: 1000 } }, true, NOW + RAID_TRAVEL_OUT_MS + 2000);
  return { s, raidId: raidId!, key };
}

function resolveBattle(s: State, raidId: string) {
  advance(s, NOW + RAID_TRAVEL_OUT_MS + 3000);
  quickResolveTacticalRaid(s, raidId, NOW + RAID_TRAVEL_OUT_MS + 4000);
  advance(s, NOW + RAID_TRAVEL_OUT_MS + 5000);
  return ensureWorldMap(s).raids.find((r) => r.id === raidId)!;
}

function verdictOf(raid: ReturnType<typeof resolveBattle>): RaidResultPayload {
  return {
    raidId: raid.id,
    attackerWorldId: HOME,
    attackerNames: ["Hans"],
    targetColonyId: "husk-1",
    won: raid.won ?? false,
    attackerLosses: Object.values(raid.attackerLosses ?? {}).reduce((n, c) => n + (c ?? 0), 0),
    defenderLosses: raid.defenderLosses ?? 0,
    lootTaken: { ...EMPTY_RAID_LOOT, ...(raid.lootTaken ?? {}) },
    ...(raid.subColonyFight ? { subColonyFight: raid.subColonyFight } : {}),
    resolvedAt: NOW + RAID_TRAVEL_OUT_MS + 6000,
  };
}

// ============================================================================
// THE PUBLIC READ — defenses public, the kitty never, the truth about
// a defected garrison.
// ============================================================================

describe("the public read, with the assault wired", () => {
  test("kitty-free at ANY depth; the standing gun and garrison read plain", () => {
    const { s, key } = defenderWithSub({ garrison: { bulwark: 40 }, kitty: 4321, turret: true });
    const read = subColonyDefenseRead(s, key)!;
    expect(read).not.toBeNull();
    expect(read.garrisonTotal).toBe(40);
    expect(read.turrets.length).toBe(1);
    expect(read.turrets[0].kind).toBe(CHAINGUN);
    expect(read.garrisonDefected).toBe(false);
    expect(JSON.stringify(read).toLowerCase().includes("kitty")).toBe(false);
    expect(JSON.stringify(read).includes("4321")).toBe(false);
  });

  test("a defected garrison reads as GONE — turrets only, said truthfully", () => {
    const { s, key } = defenderWithSub({ garrison: {}, kitty: 500, turret: true, defected: true });
    const read = subColonyDefenseRead(s, key)!;
    expect(read.garrisonTotal).toBe(0);
    expect(read.garrisonDefected).toBe(true);
    expect(read.turrets.length).toBe(1);
  });
});

// ============================================================================
// THE CARD — the place's real defense, nothing invented.
// ============================================================================

describe("the sub-colony defender card", () => {
  test("garrison by kind, the standing gun at its ground, the kitty as the only stock", () => {
    const { s, key } = defenderWithSub({ garrison: { bulwark: 30, reaver: 10 }, kitty: 777, turret: true });
    const card = buildSubColonyDefenderCard(s, key, NOW + DAY + 2)!;
    expect(card).not.toBeNull();
    expect(card.targetColonyId).toBe("husk-1");
    expect(card.garrisonCount).toBe(40);
    expect(card.garrisonByType.bulwark).toBe(30);
    expect(card.stores.supplies).toBe(777); // the kitty IS the place's stock
    expect(card.stores.embers).toBe(0);
    expect(card.stores.fuel).toBe(0);
    expect(card.subColony!.kittyFeed).toBe(777);
    expect(card.subColony!.turrets).toEqual([
      { id: "ft-1", kind: CHAINGUN, status: "live", x: 5, z: -3 },
    ]);
    // The target resolver routes sub ids to the place, main ids home.
    expect(buildDefenderCardForTarget(s, "husk-1", NOW + DAY + 2)!.subColony).toBeDefined();
    expect(buildDefenderCardForTarget(s, s.gameId!, NOW + DAY + 2)!.subColony).toBeUndefined();
    expect(buildDefenderCardForTarget(s, "no-such-place", NOW + DAY + 2)).toBeNull();
    expect(ownSubColony(s, "husk-1", NOW + DAY + 2)!.key).toBe(key);
  });
});

// ============================================================================
// THE BATTERY — exact per-shot draw; dry means silent, named.
// ============================================================================

describe("the battery judges shots against the feed stock", () => {
  function directBattle(feed: number) {
    const battle = startTacticalBattle({
      battleId: "tb-pin",
      raidId: "raid-pin",
      deployment: { MAIN: { reaver: 2000 } },
      defenderTroops: 800,
      defenderComposition: { bulwark: 1 },
      shipsHoldOrbit: true,
      shipFirepower: 0,
      defenderTurrets: [{ id: "ft-1", kind: CHAINGUN }],
      defenderFeedStock: feed,
      now: NOW,
    });
    quickResolve(battle, NOW);
    return battle;
  }

  test("every shot is paid exactly once: drawn == shots × the per-shot price", () => {
    const battle = directBattle(500);
    const battery = battle.turretBattery!;
    const gun = battery.guns[0];
    expect(gun.shotsFired >= 3).toBe(true);
    expect(battery.totalDrawn).toBe(gun.shotsFired * 5);
    expect(battery.feedLeft).toBe(500 - battery.totalDrawn);
    const rec = subColonyFightFromBattle(battle)!;
    expect(rec.kittyDrawn).toBe(battery.totalDrawn);
    expect(rec.shotsByGun).toEqual([
      { turretId: "ft-1", kind: CHAINGUN, shots: gun.shotsFired, drawn: gun.shotsFired * 5 },
    ]);
  });

  test("a kitty that dries mid-fight silences the gun from that shot on — NO FEED", () => {
    const battle = directBattle(7); // one shot (5), then 2 left < 5
    const battery = battle.turretBattery!;
    const gun = battery.guns[0];
    expect(gun.shotsFired).toBe(1);
    expect(battery.totalDrawn).toBe(5);
    expect(gun.shotsSilenced >= 1).toBe(true);
    expect(battery.driedAtRound).toBe(2);
    const logText = battle.log.map((e) => e.events.join(" ")).join("\n");
    expect(logText.includes("NO FEED")).toBe(true);
    const rec = subColonyFightFromBattle(battle)!;
    expect(rec.kittyDriedAtRound).toBe(2);
  });

  test("no battery, no change: a place with no firing guns fights as battles always have", () => {
    const battle = startTacticalBattle({
      battleId: "tb-plain",
      raidId: "raid-plain",
      deployment: { MAIN: { reaver: 100 } },
      defenderTroops: 50,
      defenderComposition: { bulwark: 1 },
      shipsHoldOrbit: true,
      shipFirepower: 0,
      now: NOW,
    });
    expect(battle.turretBattery).toBeUndefined();
  });
});

// ============================================================================
// THE FULL CHAIN — card → judged fight → verdict on the defender's book.
// ============================================================================

describe("the judged fight settles on the defender's real place", () => {
  test("kitty debits exact per shot, casualties persist to the place, loot is kitty supplies only", () => {
    // 900 bulwark: the raid wins the field but NOT decisively — the
    // place stands, so its books stay open for exact accounting.
    const def = defenderWithSub({ garrison: { bulwark: 900 }, kitty: 900, turret: true });
    const atk = attackerVsSub();
    const raid0 = ensureWorldMap(atk.s).raids[0];
    raid0.defenderGrounding = buildSubColonyDefenderCard(def.s, def.key, NOW + DAY + 2);
    const raid = resolveBattle(atk.s, atk.raidId);

    // The fight record rode the raid.
    const fight = raid.subColonyFight!;
    expect(fight).not.toBeNull();
    expect(fight.kittyDrawn).toBeGreaterThan(0);
    expect(fight.attackerLeaderId).toBe(raid.leaderId);

    const colonyBefore = ensureWorldMap(def.s, NOW).known[def.key];
    const homeBefore = rosterCount(def.s.troops!.home.roster);
    const kittyBefore = kittyBalance(colonyBefore);
    expect(kittyBefore).toBe(900);

    const applied = applyRaidResultToDefender(def.s, verdictOf(raid), NOW + DAY + 3);
    expect(applied.alreadyApplied).toBe(false);
    expect(applied.kittyFireApplied).toBe(fight.kittyDrawn);

    const colony = ensureWorldMap(def.s, NOW).known[def.key];
    // The kitty paid the guns' draw and the loot — nothing else moved.
    expect(kittyBalance(colony)).toBe(900 - fight.kittyDrawn - applied.appliedLoot.supplies);
    const shotLines = colony.subKitty!.ledger.filter((l) => l.reason === "turret-shot");
    expect(shotLines.reduce((n, l) => n - l.delta, 0)).toBe(fight.kittyDrawn);
    expect(shotLines.every((l) => l.gun === CHAINGUN)).toBe(true);
    if (applied.appliedLoot.supplies > 0) {
      const lootLines = colony.subKitty!.ledger.filter((l) => l.reason === "loot");
      expect(lootLines.reduce((n, l) => n - l.delta, 0)).toBe(applied.appliedLoot.supplies);
    }
    expect(applied.appliedLoot.embers).toBe(0);
    expect(applied.appliedLoot.fuel).toBe(0);
    // Casualties persist to the PLACE; the home roster never bleeds.
    expect(applied.defenderLossesApplied).toBe(raid.defenderLosses);
    expect(subColonyTroopCount(colony)).toBe(900 - (raid.defenderLosses ?? 0));
    expect(rosterCount(def.s.troops!.home.roster)).toBe(homeBefore);
    // Not decisive: the place still stands as the defender's own, gun and all.
    expect(fight.decisive).toBe(false);
    expect(applied.seized).toBe(false);
    expect(colony.subClaim!.claimedBy).toBe("def-main");
    expect(
      (def.s.turretPacks?.fielded ?? []).filter((f) => f.spotId === subColonySpotId(def.key)).length,
    ).toBe(1);
  });

  test("a decisive fall runs the EXISTING seizure on the defender's record — feed settled first, guns destroyed in the overrun", () => {
    const def = defenderWithSub({ garrison: { bulwark: 120 }, kitty: 900, turret: true });
    const atk = attackerVsSub();
    ensureWorldMap(atk.s).raids[0].defenderGrounding = buildSubColonyDefenderCard(
      def.s, def.key, NOW + DAY + 2,
    );
    const raid = resolveBattle(atk.s, atk.raidId);
    expect(raid.won).toBe(true);
    expect(raid.subColonyFight!.decisive).toBe(true);

    const applied = applyRaidResultToDefender(def.s, verdictOf(raid), NOW + DAY + 3);
    // The guns' draw settled against the real kitty BEFORE the fall.
    expect(applied.kittyFireApplied).toBe(raid.subColonyFight!.kittyDrawn);
    expect(applied.kittyFireApplied).toBeGreaterThan(0);
    expect(applied.seized).toBe(true);
    const colony = ensureWorldMap(def.s, NOW).known[def.key];
    // The existing seizure's terms: the taker holds it, bare.
    expect(colony.subClaim!.claimedBy).toBe(raid.leaderId);
    expect(subColonyTroopCount(colony)).toBe(0);
    // The standing gun was destroyed in the overrun (this tree's
    // fielded record carries no wreck state — checkpoint seam).
    expect(
      (def.s.turretPacks?.fielded ?? []).filter((f) => f.spotId === subColonySpotId(def.key)).length,
    ).toBe(0);
  });

  test("re-delivery is idempotent: the stored record returns, the kitty is not drawn twice", () => {
    const def = defenderWithSub({ garrison: { bulwark: 900 }, kitty: 900, turret: true });
    const atk = attackerVsSub();
    ensureWorldMap(atk.s).raids[0].defenderGrounding = buildSubColonyDefenderCard(
      def.s, def.key, NOW + DAY + 2,
    );
    const raid = resolveBattle(atk.s, atk.raidId);
    const payload = verdictOf(raid);
    const first = applyRaidResultToDefender(def.s, payload, NOW + DAY + 3);
    const colony = ensureWorldMap(def.s, NOW).known[def.key];
    const balanceAfter = kittyBalance(colony);
    const ledgerAfter = colony.subKitty!.ledger.length;
    const second = applyRaidResultToDefender(def.s, payload, NOW + DAY + 4);
    expect(second.alreadyApplied).toBe(true);
    expect(second.appliedLoot).toEqual(first.appliedLoot);
    expect(kittyBalance(colony)).toBe(balanceAfter);
    expect(colony.subKitty!.ledger.length).toBe(ledgerAfter);
  });

  test("the report says NO FEED in plain words when the kitty dried in the fight", () => {
    const def = defenderWithSub({ garrison: { bulwark: 300 }, kitty: 12, turret: true });
    const atk = attackerVsSub();
    ensureWorldMap(atk.s).raids[0].defenderGrounding = buildSubColonyDefenderCard(
      def.s, def.key, NOW + DAY + 2,
    );
    const raid = resolveBattle(atk.s, atk.raidId);
    expect(raid.subColonyFight!.kittyDriedAtRound).toBeDefined();
    applyRaidResultToDefender(def.s, verdictOf(raid), NOW + DAY + 3);
    const box = ensureMailbox(def.s);
    expect(box.some((m) => /NO FEED/.test(m.body))).toBe(true);
  });

  test("a defected place is met by its guns alone — the battery still answers", () => {
    const def = defenderWithSub({ garrison: {}, kitty: 500, turret: true, defected: true });
    const card = buildSubColonyDefenderCard(def.s, def.key, NOW + DAY + 2)!;
    expect(card.garrisonCount).toBe(0);
    expect(card.subColony!.garrisonDefected).toBe(true);
    const atk = attackerVsSub();
    ensureWorldMap(atk.s).raids[0].defenderGrounding = card;
    const raid = resolveBattle(atk.s, atk.raidId);
    expect(raid.won).toBe(true);
    expect(raid.subColonyFight!.garrisonDefected).toBe(true);
    expect(raid.subColonyFight!.kittyDrawn).toBeGreaterThan(0);
  });
});

// ============================================================================
// THE GATES — no card, no battle; refusal stands the party down intact.
// ============================================================================

describe("the grounding gates hold for sub-colony targets", () => {
  test("ungrounded: the attacker's souvenir of the place NEVER self-grounds a battle", () => {
    const { s, raidId } = attackerVsSub();
    const raid = ensureWorldMap(s).raids[0];
    advance(s, NOW + RAID_TRAVEL_OUT_MS + 3000);
    advance(s, NOW + RAID_TRAVEL_OUT_MS + 60_000);
    expect(raid.status).toBe("tactical"); // still waiting for the defender's numbers
    expect(raid.tacticalBattle == null).toBe(true);
    expect(raid.subColonyFight ?? null).toBeNull();
    expect(raidId).toBe(raid.id);
  });

  test("refused: the party stands down, flies home intact, zero verdict pending delivery", () => {
    const { s } = attackerVsSub();
    const raid = ensureWorldMap(s).raids[0];
    raid.groundingRefused = "That colony no longer stands on this world.";
    advance(s, NOW + RAID_TRAVEL_OUT_MS + 3000);
    expect(raid.stoodDown).toBe(true);
    expect(raid.won).toBe(false);
    expect(raid.defenderLosses).toBe(0);
    expect(Object.values(raid.lootTaken!).every((n) => n === 0)).toBe(true);
    expect(raid.status).toBe("returning");
    expect(raid.resultPendingDelivery).toBe(true);
    advance(s, NOW + RAID_TRAVEL_OUT_MS + RAID_TRAVEL_BACK_MS + 10_000);
    expect(raid.status).toBe("done");
    expect(rosterCount(s.troops!.home.roster)).toBe(5000);
  });
});
