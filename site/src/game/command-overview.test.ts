// THE COMMAND OVERVIEW derivation (Nov 23 2026) — pinned here:
// every row on the overview is the SAME record the owning system
// settles (never a parallel copy), every queue standing empty is
// reported idle, and the unclaimed balance surfaces with its count.
// Run: bun test site/src/game/command-overview.test.ts
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import { commandOverview } from "./command-overview";
import { emptyBuildingTiers } from "./building-tiers";
import type { GameState } from "./types";
import type { RaidParty } from "./raids";
import type { Battle } from "./war/war-types";

const NOW = 1_760_000_000_000;
const H = 3_600_000;

function stocked(): GameState {
  const s = newGame("Overview Test", "watchers", NOW);
  s.resources.supplies = 100_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.resources.skmech = 100_000;
  s.scientists = 50;
  return s;
}

describe("commandOverview", () => {
  test("a bare colony: nothing out, nothing working, every queue idle, nothing waiting", () => {
    const d = commandOverview(stocked(), NOW);
    expect(d.out).toEqual([]);
    expect(d.landed).toEqual([]);
    expect(d.working).toEqual([]);
    expect(d.idle).toEqual(["research", "armory", "production", "ships", "tiers"]);
    expect(d.waiting).toBeNull();
    expect(d.moving).toEqual([]);
    expect(d.counts).toEqual({ out: 0, landed: 0, working: 0, moving: 0, waiting: false });
  });

  test("OUT rows read the expedition records advance() settles — soonest home first", () => {
    const s = stocked();
    s.expeditions.push(
      { id: "e-late", zoneId: "observatories", label: "Late Team", assignedScientists: 3, suppliesCost: 0, startedAt: NOW, durationMs: 8 * H, status: "out" },
      { id: "e-soon", zoneId: "observatories", label: "Soon Team", assignedScientists: 2, suppliesCost: 0, startedAt: NOW, durationMs: 2 * H, status: "out" },
      { id: "e-done", zoneId: "observatories", label: "Done Team", assignedScientists: 1, suppliesCost: 0, startedAt: NOW - 9 * H, durationMs: H, status: "complete" },
    );
    const d = commandOverview(s, NOW);
    expect(d.out.map((r) => r.id)).toEqual(["e-soon", "e-late"]);
    expect(d.out[0].label).toBe("Soon Team");
    expect(d.out[0].scientists).toBe(2);
    expect(d.out[0].returnsAt).toBe(NOW + 2 * H);
    expect(d.out[0].zoneName.length).toBeGreaterThan(0);
    expect(d.out[0].door).toEqual({ tab: "expeditions" });
  });

  test("LANDED reads the resolver's landing records, newest first", () => {
    const s = stocked();
    const base = {
      zoneName: "Observatories of the Still Dark", embers: 10, suppliesScrap: 2,
      chipset: false, plasma: 0, warplate: 0, relicDust: 0, relic: false,
      relicCore: 0, codices: 0, hazmat: 0, shots: 0, sciLost: 0,
    } as const;
    s.expeditionLandings = [
      { ...base, id: "l-old", label: "Old Run", landedAt: NOW - H, outcome: "clean" },
      { ...base, id: "l-new", label: "New Run", landedAt: NOW, outcome: "mauled", embers: 4, sciLost: 2 },
    ];
    const d = commandOverview(s, NOW);
    expect(d.landed.map((l) => l.id)).toEqual(["l-new", "l-old"]);
    expect(d.landed[0].sciLost).toBe(2);
    expect(d.counts.landed).toBe(2);
  });

  test("WORKING composes every queue's real records, soonest ready first, each with its door", () => {
    const s = stocked();
    s.studies.push({ id: "st1", kind: "ember", startedAt: NOW, durationMs: 5 * H, status: "studying" });
    s.researchJobs.push({ id: "rj1", techId: "w1", leaderId: "l1", startedAt: NOW, durationMs: 6 * H, status: "researching", timeTokenMs: H });
    s.researchJobs.push({ id: "rj-done", techId: "x", leaderId: "l1", startedAt: NOW - 9 * H, durationMs: H, status: "complete" });
    s.armoryBuilds = { fam_a: { targetTier: 2, startedAt: NOW, doneAt: NOW + 4 * H } };
    s.production = { parts: {}, seq: 2, jobs: [{ id: "pj1", kind: "component", ref: "warplate", name: "Warplate Sheet", startedAt: NOW, readyAt: NOW + H }] };
    s.worldMap!.shipyard = {
      queue: [{ id: "sb1", shipClass: "scout", raceId: "watchers", startedAt: NOW, doneAt: NOW + 3 * H, contributors: [], orderedBy: "ov", orderedByName: "Overview Test" }],
      ships: [],
      seq: 2,
    };
    const tiers = emptyBuildingTiers();
    tiers.builds.forge = { toTier: 2, startedAt: NOW, durationMs: 2 * H };
    s.buildingTiers = tiers;
    s.programDeploy = { domain: "industry", startedAt: NOW, durationMs: 7 * H };

    const d = commandOverview(s, NOW);
    const kinds = d.working.map((w) => w.kind);
    expect(kinds).toEqual(["production", "tier", "ship-personal", "armory", "study", "research", "deploy"]);
    expect(d.working[0].name).toBe("Warplate Sheet");
    expect(d.working[0].door).toEqual({ tab: "armory" });
    const tier = d.working.find((w) => w.kind === "tier")!;
    expect(tier.buildingId).toBe("forge");
    expect(tier.toTier).toBe(2);
    expect(tier.door).toEqual({ scroll: "tier-card-forge" });
    const ship = d.working.find((w) => w.kind === "ship-personal")!;
    expect(ship.door).toEqual({ scroll: "cradle-shipyard" });
    const research = d.working.find((w) => w.kind === "research")!;
    // Token time comes off the finish, exactly as the record keeps it.
    expect(research.readyAt).toBe(NOW + 5 * H);
    // Nothing stands idle while every queue works.
    expect(d.idle).toEqual([]);
    expect(d.counts.working).toBe(7);
  });

  test("WAITING surfaces the unclaimed balance and its accrual count", () => {
    const s = stocked();
    s.unclaimedRewards = 350;
    s.unclaimedRewardCount = 3;
    const d = commandOverview(s, NOW);
    expect(d.waiting).toEqual({ embers: 350, count: 3 });
    expect(d.counts.waiting).toBe(true);
  });

  test("MOVING lists raids in flight (done raids excluded) and active battles", () => {
    const s = stocked();
    const raidBase = {
      zoneId: "z1", fromColonyId: "c1", toColonyId: "c2", targetOwnerId: "o2",
      heroId: undefined, troops: 10, departedAt: NOW, travelMs: H,
    } as unknown as RaidParty;
    s.worldMap!.raids = [
      { ...raidBase, id: "r1", status: "in_transit", targetOwnerName: "Rival Prime", purpose: "raid", landsAt: NOW + H },
      { ...raidBase, id: "r2", status: "done", targetOwnerName: "Old News", purpose: "raid" },
      { ...raidBase, id: "r3", status: "returning", targetOwnerName: "Rival Prime", purpose: "glean", returnedAt: NOW + 2 * H },
    ];
    s.battles = [
      { id: "b1", zoneName: "The Dust Lands", status: "active", startedAt: NOW, durationMs: 2 * H, defender: { colonyName: "Rival Prime" } } as unknown as Battle,
      { id: "b2", zoneName: "Settled Ground", status: "resolved", startedAt: NOW - 9 * H, durationMs: H, defender: { colonyName: "X" } } as unknown as Battle,
    ];
    const d = commandOverview(s, NOW);
    expect(d.moving.map((m) => m.id)).toEqual(["r1", "r3", "b1"]);
    expect(d.moving[0].etaAt).toBe(NOW + H);
    expect(d.moving[0].door).toEqual({ tab: "world" });
    expect(d.moving[2].name).toBe("The Dust Lands");
    expect(d.moving[2].door).toEqual({ tab: "battles" });
  });

  test("the derivation changes no value it reads (steady-state reads are pure)", () => {
    const s = stocked();
    s.unclaimedRewards = 12;
    // allianceOf — the alliance system's own reader, also called by
    // the Cradle board on every render — lazily ENSURES the empty
    // alliances record on first touch. That is the game's standing
    // read behavior, not a copy and not a changed value; from the
    // second read on (the state the client lives in) the derivation
    // must be perfectly pure.
    commandOverview(s, NOW);
    const before = JSON.stringify(s);
    commandOverview(s, NOW);
    expect(JSON.stringify(s)).toBe(before);
  });
});
