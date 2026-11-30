// site-sections.test.ts — SITE SECTIONS (owner Oct 27 2026): a site's
// ground unit is a TRUE SECTION (1 mi × 1 mi, 640 acres), turreted
// held ground worked by up to five parties at once.
// The proofs:
//   • the size is law and the clocks are the hero's real ones (walk
//     7:53, run 3:50, burst-managed 3:47, party 8:23, patrol 11:11);
//   • deposits are deterministic ground truth, spread at working
//     distance — never a teleport hop;
//   • seats: five parties is a hard count; expiry frees; retired
//     ground refuses;
//   • emplacement gates: held or refused, Defense lock, pack spent
//     only on success, both chairs one verb, guns persist as claim;
//   • the SUPPLY LAW on sections: fed guns fire, unfed guns are
//     SILENT and named; the battery's effect in the real resolution
//     is measured (severity turned, losses suppressed, yield kept);
//   • retired ground sweeps its guns and leaves RUINS — a recorded
//     aftermath, not a silent deletion;
//   • the relief race compresses under attacker strength (no fixed
//     grace timer): heavy hitters finish guns before relief arrives.
// Run: bun test site/src/game/site-sections.test.ts
import { describe, expect, test } from "bun:test";
import {
  deploySectionTurret,
  ensureTurretPacks,
  launchExpedition,
  newGame,
  resolveExpedition,
} from "./engine";
import { ensureWorldSites, snapshotOf, type WorldSitesFile } from "./living-sites";
import {
  SECTION_ACRES,
  SECTION_AREA_M2,
  SECTION_SIDE_M,
  SECTION_WORKER_CAP,
  SPRINT_BURST_REACH_M,
  activeSectionWorkers,
  burstManagedMs,
  claimSectionSeat,
  fmtSectionClock,
  reliefEtaMinutes,
  reliefRace,
  releaseSectionSeat,
  sectionCrossingMinutes,
  sectionPhaseOf,
  sectionSetupUntil,
  sectionCrossings,
  sectionDefense,
  sectionDepositKinds,
  sectionDeposits,
  sectionHeldBy,
  sectionHoldMinutes,
  sectionLayout,
  MIN_GUN_SEPARATION_M,
  sectionRuinFor,
  sectionSeatUntil,
  sectionSeparationRefusal,
  sectionSpotId,
  sectionTurretsOf,
  sectionZoneOfSpot,
  sectionDepositOfSpot,
  shiftSeverity,
  turretCoverageFrac,
  turretDiscSections,
  turretRangeM,
  turretReachSections,
  fmtReachMiles,
} from "./site-sections";
import { TURRETS, TURRET_KINDS } from "./war/beachheads";
import { turretPackStateOf } from "./turret-packs";
import { ZONES, getZone, runTimerMs } from "./zones";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;

function stocked(): GameState {
  const s = newGame("Section Test", "watchers", NOW);
  s.resources.supplies = 10_000_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.resources.skmech = 100_000;
  s.resources.hazmat = 1_000;
  s.resources.shots = 1_000;
  s.resources.alloys = 1_000;
  s.resources.medkit = 1;
  s.resources.mechkit = 1;
  s.resources.armorkit = 1;
  s.scientists = 40;
  s.deployedDomains.logistics = 3;
  (s as { defenseSystemsLevel?: number }).defenseSystemsLevel = 5;
  return s;
}

function givePacks(s: GameState, packs: Record<string, number>): void {
  s.turretPacks = { packs: { ...packs }, building: [], fielded: [] };
}

function fieldLive(s: GameState, kind: string, spotId: string, at = NOW): void {
  const packs = turretPackStateOf(s);
  packs.fielded.push({ id: `pt-test-${kind}-${packs.fielded.length}`, kind, spotId, chair: "bench", status: "live", readyAt: at });
  s.turretPacks = packs;
}

describe("the law — a true section, the hero's real clocks", () => {
  test("one mile a side, 640 acres, 2.59 km²", () => {
    expect(SECTION_SIDE_M).toBe(1609.34);
    expect(SECTION_ACRES).toBe(640);
    expect(Math.round(SECTION_AREA_M2 / 10000)).toBe(259); // hectares ≈ 259 → 2.59 km²
  });

  test("crossings match the owner's scale input to the second", () => {
    const c = sectionCrossings();
    expect(fmtSectionClock(c.heroWalkMs)).toBe("7:53");
    expect(fmtSectionClock(c.heroRunMs)).toBe("3:50");
    expect(fmtSectionClock(c.heroBurstManagedMs)).toBe("3:21");
    expect(fmtSectionClock(c.partyMs)).toBe("8:23");
    expect(fmtSectionClock(c.chorusPatrolMs)).toBe("11:11");
  });

  test("the burst shaves the mile, never erases it: ~60 m a pool, ~30 s over 1,609 m", () => {
    expect(SPRINT_BURST_REACH_M).toBe(60);
    expect(burstManagedMs(60)).toBe(6000); // the pool exactly
    // A 220 m hop = one full burst+refill cycle + a burst and a settle.
    const hop = burstManagedMs(220) / 1000;
    expect(hop).toBeGreaterThan(25);
    expect(hop).toBeLessThan(28);
    const c = sectionCrossings();
    expect(c.heroRunMs - c.heroBurstManagedMs).toBeGreaterThan(25_000);
    expect(c.heroRunMs - c.heroBurstManagedMs).toBeLessThan(35_000);
  });
});

describe("deposits — spread around inside the section", () => {
  test("deterministic: the same site lays out the same dig points for everyone", () => {
    const z = getZone("boneyard");
    expect(sectionDeposits(z)).toEqual(sectionDeposits(z));
  });

  test("kinds follow the ground: embers everywhere, dust seams, warplate past the shallows, a core seam only deep", () => {
    const shallow = getZone("outer-ruins");
    expect(sectionDepositKinds(shallow)).toEqual(["embers", "embers", "relic-dust"]);
    const deep = ZONES.find((z) => z.radiationLevel >= 75)!;
    const kinds = sectionDepositKinds(deep);
    expect(kinds.includes("warplate")).toBe(true);
    expect(kinds.includes("relic-core")).toBe(true);
    expect(sectionDepositKinds(shallow).includes("relic-core")).toBe(false);
  });

  test("every catalog section: deposits inside the mile, never a teleport hop apart", () => {
    for (const z of ZONES) {
      const layout = sectionLayout(z);
      const half = SECTION_SIDE_M / 2;
      for (const d of layout.deposits) {
        expect(Math.abs(d.x)).toBeLessThan(half);
        expect(Math.abs(d.z)).toBeLessThan(half);
      }
      if (layout.deposits.length > 1) {
        // The sampler's floor is 220 m; the accepted-last fallback can
        // shave it on crowded deep layouts — never below a real move.
        expect(layout.minHopM).toBeGreaterThan(179);
      }
    }
    const boneyard = sectionLayout(getZone("boneyard"));
    expect(boneyard.minHopM).toBeGreaterThan(219);
  });
});

describe("spots — the pack machine's section seam", () => {
  test("spot ids round-trip zone and deposit", () => {
    const spot = sectionSpotId("boneyard", 2);
    expect(spot).toBe("section:boneyard:2");
    expect(sectionZoneOfSpot(spot)).toBe("boneyard");
    expect(sectionDepositOfSpot(spot)).toBe(2);
    expect(sectionZoneOfSpot("bk-bh-1-0")).toBeNull();
    expect(sectionZoneOfSpot(sectionSpotId("boneyard~3", 0))).toBe("boneyard~3");
  });
});

describe("seats — five parties on one section", () => {
  const born = (): WorldSitesFile => ensureWorldSites(null, NOW).file;

  test("five parties is a hard count; the sixth is refused", () => {
    const file = born();
    for (let i = 0; i < SECTION_WORKER_CAP; i++) {
      expect(claimSectionSeat(file, "boneyard", `exp-${i}`, `colony-${i}`, NOW + 60_000, NOW + 30_000, NOW)).toBe(true);
    }
    expect(claimSectionSeat(file, "boneyard", "exp-6th", "colony-6", NOW + 60_000, NOW + 30_000, NOW)).toBe(false);
    expect(sectionWorkersCount(file)).toBe(5);
  });

  test("re-claiming your own seat is idempotent; expiry frees the ground", () => {
    const file = born();
    expect(claimSectionSeat(file, "boneyard", "exp-a", "colony-a", NOW + 1000, NOW + 500, NOW)).toBe(true);
    expect(claimSectionSeat(file, "boneyard", "exp-a", "colony-a", NOW + 1000, NOW + 500, NOW)).toBe(true);
    expect(sectionWorkersCount(file)).toBe(1);
    // After the seat's clock runs out, the ground reads empty.
    expect(activeSectionWorkers(file.lives["boneyard"], NOW + 2000).length).toBe(0);
    expect(claimSectionSeat(file, "boneyard", "exp-b", "colony-b", NOW + 3000, NOW + 2500, NOW + 2000)).toBe(true);
  });

  test("release gives a seat back; retired ground refuses seats", () => {
    const file = born();
    claimSectionSeat(file, "boneyard", "exp-a", "colony-a", NOW + 60_000, NOW + 30_000, NOW);
    expect(releaseSectionSeat(file, "boneyard", "exp-a")).toBe(true);
    expect(sectionWorkersCount(file)).toBe(0);
    file.lives["boneyard"].retiredAt = NOW;
    expect(claimSectionSeat(file, "boneyard", "exp-c", "colony-c", NOW + 60_000, NOW + 30_000, NOW)).toBe(false);
  });

  test("a seat covers travel + the setup allowance + the run's clock (the P8 bridge)", () => {
    const zone = getZone("boneyard");
    const until = sectionSeatUntil(zone, NOW);
    expect(until - NOW).toBeGreaterThan(30 * 60_000 + runTimerMs(zone) + 5 * 60_000 - 1);
  });

  test("the owner's sequence is in the seat: SETUP until the center is up, WORKING after", () => {
    const zone = getZone("boneyard");
    const setupUntil = sectionSetupUntil(zone, NOW);
    // Travel (the run's clock) + the setup ceiling — not a moment less.
    expect(setupUntil - NOW).toBe(runTimerMs(zone) + 30 * 60_000);
    const file = born();
    claimSectionSeat(file, "boneyard", "exp-a", "colony-a", NOW + 3_600_000, setupUntil, NOW);
    const worker = file.lives["boneyard"].section!.workers[0];
    expect(sectionPhaseOf(worker, NOW)).toBe("setup");
    expect(sectionPhaseOf(worker, setupUntil - 1)).toBe("setup");
    expect(sectionPhaseOf(worker, setupUntil)).toBe("working");
  });

  test("NO SHIELDS is structural: a seat record has no protected state to gain", () => {
    const file = born();
    claimSectionSeat(file, "boneyard", "exp-a", "colony-a", NOW + 60_000, NOW + 30_000, NOW);
    const worker = file.lives["boneyard"].section!.workers[0];
    expect(Object.keys(worker).sort()).toEqual(["colonyId", "expeditionId", "setupUntil", "until"]);
  });

  function sectionWorkersCount(file: WorldSitesFile): number {
    return activeSectionWorkers(file.lives["boneyard"], NOW).length;
  }
});

describe("emplacement — gates, both chairs, persistence as claim", () => {
  test("refused when the party isn't holding the section — the pack is NOT spent", () => {
    const s = stocked();
    givePacks(s, { chaingun: 1 });
    const res = deploySectionTurret(s, { kind: "chaingun", zoneId: "boneyard", depositIdx: 0, chair: "bench" }, NOW);
    expect(res.ok).toBe(false);
    expect((res.error ?? "").includes("isn't holding")).toBe(true);
    expect(turretPackStateOf(s).packs["chaingun"]).toBe(1);
  });

  test("Defense Systems still gates: an unresearched colony emplaces nothing", () => {
    const s = stocked();
    (s as { defenseSystemsLevel?: number }).defenseSystemsLevel = 0;
    givePacks(s, { chaingun: 1 });
    launchExpedition(s, "boneyard", 2, NOW);
    const res = deploySectionTurret(s, { kind: "chaingun", zoneId: "boneyard", depositIdx: 0, chair: "bench" }, NOW);
    expect(res.ok).toBe(false);
    expect((res.error ?? "").includes("Defense Systems")).toBe(true);
  });

  test("a working party emplaces from either chair; the gun builds on the kind's clock", () => {
    const s = stocked();
    givePacks(s, { chaingun: 2 });
    const launch = launchExpedition(s, "boneyard", 2, NOW);
    expect(launch.ok).toBe(true);
    const bench = deploySectionTurret(s, { kind: "chaingun", zoneId: "boneyard", depositIdx: 0, chair: "bench" }, NOW);
    expect(bench.ok).toBe(true);
    const ground = deploySectionTurret(s, { kind: "chaingun", zoneId: "boneyard", depositIdx: 1, chair: "ground" }, NOW);
    expect(ground.ok).toBe(true);
    const packs = turretPackStateOf(s);
    expect(packs.packs["chaingun"]).toBeUndefined();
    expect(packs.fielded.length).toBe(2);
    expect(packs.fielded[0].spotId).toBe("section:boneyard:0");
    expect(packs.fielded[1].chair).toBe("ground");
    expect(packs.fielded.every((t) => t.status === "building")).toBe(true);
    // A dig point that doesn't exist refuses.
    const bad = deploySectionTurret(s, { kind: "chaingun", zoneId: "boneyard", depositIdx: 99, chair: "bench" }, NOW);
    expect(bad.ok).toBe(false);
  });

  test("TURRETS PERSIST (owner's amendment): the party leaves, the guns stay, the claim holds", () => {
    const s = stocked();
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    expect(s.expeditions.length).toBe(0); // nobody is out
    expect(sectionHeldBy(s, "boneyard")).toBe(true);
    // And the standing gun is itself the door for a second emplacement
    // — on the NEXT dig point: the spacing law (Nov 2 2026) refuses a
    // second gun on the same spot, so the second gun stands at idx 1.
    givePacksKeepFielded(s, { "rocket-turret": 1 });
    const res = deploySectionTurret(s, { kind: "rocket-turret", zoneId: "boneyard", depositIdx: 1, chair: "bench" }, NOW);
    expect(res.ok).toBe(true);
  });

  function givePacksKeepFielded(s: GameState, packs: Record<string, number>): void {
    const cur = turretPackStateOf(s);
    cur.packs = { ...packs };
    s.turretPacks = cur;
  }
});

describe("the spacing law — guns on open ground keep their room (owner, Nov 2 2026)", () => {
  test("the pencil is a real distance, under the deposit norm", () => {
    expect(MIN_GUN_SEPARATION_M).toBe(150);
    expect(MIN_GUN_SEPARATION_M < 220).toBe(true);
  });

  test("a second gun on the SAME dig point is refused — and the pack is NOT spent", () => {
    const s = stocked();
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    givePacksKeepFieldedSpacing(s, { "rocket-turret": 1 });
    const res = deploySectionTurret(s, { kind: "rocket-turret", zoneId: "boneyard", depositIdx: 0, chair: "bench" }, NOW);
    expect(res.ok).toBe(false);
    expect((res.error ?? "").includes("already stands on that dig point")).toBe(true);
    expect(turretPackStateOf(s).packs["rocket-turret"]).toBe(1);
    expect(turretPackStateOf(s).fielded.length).toBe(1);
  });

  test("the neighbouring dig point (a working distance off) takes the gun", () => {
    const s = stocked();
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    givePacksKeepFieldedSpacing(s, { "rocket-turret": 1 });
    const zone = getZone("boneyard")!;
    expect(sectionSeparationRefusal(s, zone, 1)).toBe(null);
    const res = deploySectionTurret(s, { kind: "rocket-turret", zoneId: "boneyard", depositIdx: 1, chair: "bench" }, NOW);
    expect(res.ok).toBe(true);
    expect(turretPackStateOf(s).fielded.length).toBe(2);
  });

  test("the verdict names the standing gun on the refused spot", () => {
    const s = stocked();
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    const zone = getZone("boneyard")!;
    const line = sectionSeparationRefusal(s, zone, 0);
    expect(line !== null && line.includes("Chaingun")).toBe(true);
  });

  function givePacksKeepFieldedSpacing(s: GameState, packs: Record<string, number>): void {
    const cur = turretPackStateOf(s);
    cur.packs = { ...packs };
    s.turretPacks = cur;
  }
});

describe("the defense — the Supply Law on sections", () => {
  test("fed guns turn the severity; feed is eaten per fight, in order", () => {
    const s = stocked();
    s.resources.supplies = 100;
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 1));
    const def = sectionDefense(s, "boneyard", "lost", NOW);
    expect(def.engaged).toBe(true);
    expect(def.fedPower).toBe(12); // 2 × 6
    expect(def.steps).toBe(1);
    expect(def.shiftedFrom).toBe("lost");
    expect(def.shiftedTo).toBe("mauled");
    expect(def.feedPaid).toBe(10); // 2 × turretFeedPerFight("chaingun") 5 — damage-derived per-shot grain
    expect(s.resources.supplies).toBe(90);
  });

  test("an unfed gun is SILENT and NAMED — and a building gun never fires", () => {
    const s = stocked();
    s.resources.supplies = 5; // feeds the first chaingun (5), starves the second
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 1));
    const packs = turretPackStateOf(s);
    packs.fielded.push({ id: "pt-building", kind: "trebuchet", spotId: sectionSpotId("boneyard", 0), chair: "bench", status: "building", readyAt: NOW + 600_000 });
    s.turretPacks = packs;
    const def = sectionDefense(s, "boneyard", "lost", NOW);
    expect(def.fedNames).toEqual(["Double Chaingun Turret"]);
    expect(def.silentNames).toEqual(["Double Chaingun Turret"]);
    expect(def.fedPower).toBe(6);
    expect(def.steps).toBe(0); // suppression only — the turn needs 8
    expect(def.shiftedTo).toBe("lost");
    // No stores at all: nothing engages, nothing is eaten.
    const broke = stocked();
    broke.resources.supplies = 0;
    fieldLive(broke, "chaingun", sectionSpotId("boneyard", 0));
    const def2 = sectionDefense(broke, "boneyard", "mauled", NOW);
    expect(def2.engaged).toBe(false);
    expect(def2.silentNames).toEqual(["Double Chaingun Turret"]);
    expect(def2.shiftedTo).toBe("mauled");
  });

  test("a heavy battery dissolves a bump and caps at two steps", () => {
    const s = stocked();
    fieldLive(s, "trebuchet", sectionSpotId("boneyard", 0)); // power 12
    fieldLive(s, "rocket-turret", sectionSpotId("boneyard", 0)); // power 8
    const def = sectionDefense(s, "boneyard", "bumped", NOW);
    expect(def.steps).toBe(2);
    expect(def.shiftedTo).toBeNull();
    expect(shiftSeverity("lost", 2)).toBe("bumped");
    expect(shiftSeverity("mauled", 5)).toBeNull();
  });

  test("guns on ANOTHER section never fire for this run", () => {
    const s = stocked();
    fieldLive(s, "trebuchet", sectionSpotId("outer-ruins", 0));
    const def = sectionDefense(s, "boneyard", "lost", NOW);
    expect(def.engaged).toBe(false);
    expect(def.feedPaid).toBe(0);
  });

  test("THROUGH THE ENGINE: the same catastrophe, with guns and without", () => {
    const run = (withGuns: boolean): GameState => {
      const s = stocked();
      if (withGuns) {
        fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
        fieldLive(s, "chaingun", sectionSpotId("boneyard", 1));
      }
      const res = launchExpedition(s, "boneyard", 10, NOW);
      expect(res.ok).toBe(true);
      const e = s.expeditions.find((x) => x.status === "out")!;
      const base = getZone("boneyard");
      e.zoneDef = { ...base, risk: 82, radiationLevel: 80 };
      const orig = Math.random;
      Math.random = () => 0; // the wildcard fires; the catastrophe roll lands
      try {
        resolveExpedition(s, e, NOW + 1000);
      } finally {
        Math.random = orig;
      }
      return s;
    };
    const bare = run(false);
    const gunned = run(true);
    // Without guns, the team is lost (10 scientists → 6 lost, 10% yield).
    // With two fed chainguns the rout becomes a mauling: fewer lost,
    // four times the yield factor, and the report NAMES the guns.
    expect(gunned.scientists).toBeGreaterThan(bare.scientists);
    expect(gunned.resources.embers).toBeGreaterThan(bare.resources.embers);
    expect(gunned.log.some((m) => m.includes("section's guns") && m.includes("turned a rout into a mauling"))).toBe(true);
    expect(bare.log.some((m) => m.includes("section's guns"))).toBe(false);
  });
});

describe("ruins — the aftermath is a record, not a deletion", () => {
  test("retired ground sweeps its section guns and leaves RUINS the owner can arrive at", () => {
    const s = stocked();
    fieldLive(s, "chaingun", sectionSpotId("boneyard", 0));
    fieldLive(s, "rocket-turret", sectionSpotId("boneyard", 1));
    const file = ensureWorldSites(null, NOW).file;
    file.lives["boneyard"].retiredAt = NOW;
    s.siteEcology = snapshotOf(file);
    ensureTurretPacks(s, NOW);
    expect(sectionTurretsOf(turretPackStateOf(s), "boneyard").length).toBe(0);
    const ruin = sectionRuinFor(s, "boneyard");
    expect(ruin).not.toBeNull();
    expect(ruin!.cause).toBe("retired");
    expect(ruin!.lostGuns).toEqual(["Double Chaingun Turret", "Rocket Turret — The Thresher"]);
    expect(s.log.some((m) => m.includes("went down with it"))).toBe(true);
    // The sweep is one-time: a second ensure doesn't double-record.
    ensureTurretPacks(s, NOW);
    expect((s.sectionRuins ?? []).length).toBe(1);
  });
});

describe("the relief race — measured, compressed, no teleport", () => {
  test("the crossing is the floor: ~11.2 minutes of ground", () => {
    expect(sectionCrossingMinutes()).toBeGreaterThan(11);
    expect(sectionCrossingMinutes()).toBeLessThan(11.4);
  });

  test("attacker strength COMPRESSES the hold — it is not a grace timer", () => {
    const even = sectionHoldMinutes(12, 12);
    const heavy = sectionHoldMinutes(12, 120);
    const hopeless = sectionHoldMinutes(12, 1200);
    expect(even.holds).toBe(false);
    expect(even.minutes).toBeGreaterThan(22);
    expect(even.minutes).toBeLessThan(23);
    expect(heavy.minutes).toBeLessThan(13);
    expect(hopeless.minutes).toBeLessThan(11.5); // squeezed to the bare crossing
    expect(sectionHoldMinutes(0, 12).minutes).toBeCloseTo(sectionCrossingMinutes(), 5);
    expect(sectionHoldMinutes(24, 12).holds).toBe(true);
  });

  test("relief travels at formed speed: 5 km ≈ 26 minutes on the road", () => {
    expect(reliefEtaMinutes(1000)).toBeGreaterThan(5);
    expect(reliefEtaMinutes(1000)).toBeLessThan(5.4);
    expect(reliefEtaMinutes(5000)).toBeGreaterThan(25);
    expect(reliefEtaMinutes(5000)).toBeLessThan(27);
  });

  test("the race, judged: near relief beats an even fight; far relief loses to a heavy hitter", () => {
    const near = reliefRace(12, 12, 2000); // 2 km out, even force
    expect(near.reliefInTime).toBe(true);
    expect(near.slackMinutes).toBeGreaterThan(0);
    const far = reliefRace(12, 120, 5000); // 5 km out, 10× force
    expect(far.reliefInTime).toBe(false);
    expect(far.slackMinutes).toBeLessThan(0);
  });

  test("fields of fire are honest geometry on the re-based grid (§12)", () => {
    // THE ANCHOR (owner, Oct 27 ~04:50): the Trebuchet is RULED at
    // 3 miles — 4,828 m, three sections across. Its disc is
    // π·4828² / 1609.34² ≈ 28.3 sections, so its own-section
    // coverage caps at the whole section and the DISC is the
    // neighbour's fact.
    expect(turretRangeM("trebuchet")).toBe(4828);
    expect(turretReachSections("trebuchet")).toBeCloseTo(3, 2);
    expect(fmtReachMiles(turretRangeM("trebuchet"))).toBe("3");
    expect(turretDiscSections("trebuchet")).toBeGreaterThan(28);
    expect(turretDiscSections("trebuchet")).toBeLessThan(28.6);
    expect(turretCoverageFrac("trebuchet")).toBe(1); // the whole of its own section
    // No GUN out-ranges the Trebuchet; the Radar Tower's eye is
    // longer (5 mi) — detection, not fire, a different fact.
    for (const k of TURRET_KINDS) {
      if (TURRETS[k].weapon) expect(turretRangeM(k) <= 4828).toBe(true);
    }
    expect(turretRangeM("radar-tower")).toBe(8047);
    expect(turretRangeM("radar-tower")).toBeGreaterThan(turretRangeM("trebuchet"));
    // The jobs read in the geometry: POINT guns still guard a dig
    // point (the Chaingun's disc is ~19% of the section — π·400²
    // over the true section), AREA guns cover their own section,
    // and the spotter's sight is struck to the Thunder's reach so
    // the paint holds at the siege gun's full range.
    const chain = turretDiscSections("chaingun");
    expect(chain).toBeGreaterThan(0.19);
    expect(chain).toBeLessThan(0.2);
    expect(turretCoverageFrac("chaingun")).toBeLessThan(1);
    expect(turretCoverageFrac("plasma-lance")).toBe(1);
    expect(turretRangeM("longeye-post")).toBe(turretRangeM("thunder-turret"));
    expect(turretCoverageFrac("supply-turret")).toBe(0);
    expect(fmtReachMiles(turretRangeM("chaingun"))).toBe("0.25");
  });
});
