// space-belts.test.ts — the belts are geography: the same field for
// every player, deterministic off (worldId, belt); two rock classes
// (mining rocks worked in place, Victor rocks named and never worked
// from a ship); the hold is the manufactured roster's own capacity;
// the wear breathes on the site economy's cycle and floor.
import { describe, expect, test } from "bun:test";
import {
  BELTS_PER_WORLD,
  DEEP_PLASMA_TRACE_SHARE,
  MINING_RANGE_M,
  beltsOfWorld,
  emptyHold,
  holdCapacity,
  landableRock,
  mayCutVictor,
  resolveVictorClaim,
  rockRemaining,
  rockRichnessNow,
  spaceBelt,
  stepMining,
  troopLift,
  unloadHold,
  workableRock,
  type RockLife,
  victorLandingSpots,
  victorRockGround,
  type VictorClaim,
} from "./space-belts";
import { RICHNESS_FLOOR } from "./living-sites";

describe("geography", () => {
  test("the same belt, byte for byte, for every reader", () => {
    expect(JSON.stringify(spaceBelt("grays-world", 1))).toBe(JSON.stringify(spaceBelt("grays-world", 1)));
  });

  test("different worlds and different indices are different fields", () => {
    const a = spaceBelt("grays-world", 0);
    const b = spaceBelt("grays-world", 1);
    const c = spaceBelt("draconians-world", 0);
    expect(a.rocks[0].x === b.rocks[0].x && a.rocks[0].z === b.rocks[0].z).toBe(false);
    expect(a.rocks[0].x === c.rocks[0].x && a.rocks[0].z === c.rocks[0].z).toBe(false);
  });

  test("a world carries its belts, each with mining rocks and Victor rocks", () => {
    const belts = beltsOfWorld("watchers-beta");
    expect(belts.length).toBe(BELTS_PER_WORLD);
    for (const belt of belts) {
      expect(belt.rocks.filter((r) => r.kind === "mining").length).toBeGreaterThan(10);
      const victors = belt.rocks.filter((r) => r.kind === "victor");
      expect(victors.length).toBeGreaterThan(0);
      for (const v of victors) expect(v.name.startsWith("Victor")).toBe(true);
    }
  });
});

describe("the belt leans (wave 3)", () => {
  const worlds = ["grays-world", "draconians-world", "watchers-world", "nephilim-world", "annunaki-world", "ashtar-world", "test-world", "prod-world"];
  const share = (worldId: string, index: number, kind: string) => {
    const rocks = spaceBelt(worldId, index).rocks.filter((r) => r.kind === "mining");
    return rocks.filter((r) => r.yieldKind === kind).length / rocks.length;
  };

  test("the near belt leans embers, the mid belt is the metal feed", () => {
    let nearMetal = 0;
    let midMetal = 0;
    for (const w of worlds) {
      nearMetal += share(w, 0, "alloys");
      midMetal += share(w, 1, "alloys");
    }
    nearMetal /= worlds.length;
    midMetal /= worlds.length;
    // PENCIL targets: near 30% metal, mid 65% metal (hash variance rides along).
    expect(nearMetal).toBeLessThan(0.45);
    expect(midMetal).toBeGreaterThan(0.5);
    expect(midMetal).toBeGreaterThan(nearMetal + 0.15);
  });

  test("plasma traces stand in the deep belt only, thin", () => {
    for (const w of worlds) {
      expect(share(w, 0, "plasma")).toBe(0);
      expect(share(w, 1, "plasma")).toBe(0);
      const deepShare = share(w, BELTS_PER_WORLD - 1, "plasma");
      expect(deepShare <= DEEP_PLASMA_TRACE_SHARE * 3).toBe(true);
    }
  });

  test("Victor rocks never carry the trace — their kinds stand as dealt", () => {
    for (const w of worlds) {
      for (let i = 0; i < BELTS_PER_WORLD; i++) {
        for (const v of spaceBelt(w, i).rocks.filter((r) => r.kind === "victor")) {
          expect(v.yieldKind === "embers" || v.yieldKind === "alloys").toBe(true);
        }
      }
    }
  });

  test("positions, yields and names are untouched by the lean", () => {
    const a = spaceBelt("grays-world", 2);
    const b = spaceBelt("grays-world", 2);
    expect(a.rocks.map((r) => [r.x, r.z, r.yieldTotal, r.name])).toEqual(
      b.rocks.map((r) => [r.x, r.z, r.yieldTotal, r.name]),
    );
  });

  test("cutting a plasma rock fills the hold's plasma, and unload credits it", () => {
    let homeBelt: ReturnType<typeof spaceBelt> | null = null;
    let rock: ReturnType<typeof spaceBelt>["rocks"][number] | null = null;
    for (const w of worlds) {
      const b = spaceBelt(w, BELTS_PER_WORLD - 1);
      const found = b.rocks.find((r) => r.kind === "mining" && r.yieldKind === "plasma") ?? null;
      if (found) {
        homeBelt = b;
        rock = found;
        break;
      }
    }
    expect(rock).not.toBeNull();
    const life: RockLife = { workedUnits: 0 };
    const hold = emptyHold();
    const step = stepMining(homeBelt!, rock!, life, hold, "fatcat", rock!.x, rock!.z, 10, 1_700_000_000_000);
    expect(step.cut).toBeGreaterThan(0);
    expect(hold.plasma ?? 0).toBeCloseTo(step.cut, 6);
    expect(hold.embers).toBe(0);
    expect(hold.alloys).toBe(0);
    const resources = { embers: 0, alloys: 0, plasma: 0 };
    const moved = unloadHold(resources, hold);
    expect(moved.plasma).toBe(Math.floor(step.cut));
    expect(resources.plasma).toBe(Math.floor(step.cut));
    expect(hold.plasma).toBe(0);
  });
});

describe("the roster is the hold", () => {
  test("hold capacity IS the manufactured classes' loot capacity", () => {
    expect(holdCapacity("fatcat")).toBe(25000);
    expect(holdCapacity("scout")).toBe(1000);
    expect(holdCapacity("bulwark")).toBe(8000);
  });
});

describe("the work", () => {
  const belt = spaceBelt("grays-world", 0);
  const rock = belt.rocks.find((r) => r.kind === "mining")!;

  test("a ship in range cuts, the hold fills in the rock's own kind, the rock wears", () => {
    const life: RockLife = { workedUnits: 0 };
    const hold = emptyHold();
    const before = rockRemaining(rock, life);
    const step = stepMining(belt, rock, life, hold, "frigate", rock.x, rock.z, 10, 1_700_000_000_000);
    expect(step.cut).toBeGreaterThan(0);
    expect(hold.units).toBeCloseTo(step.cut, 6);
    expect(rock.yieldKind === "embers" ? hold.embers : hold.alloys).toBeCloseTo(step.cut, 6);
    expect(rockRemaining(rock, life)).toBeCloseTo(before - step.cut, 6);
  });

  test("out of range cuts nothing and says so", () => {
    const life: RockLife = { workedUnits: 0 };
    const hold = emptyHold();
    const step = stepMining(belt, rock, life, hold, "frigate", rock.x + MINING_RANGE_M + 500, rock.z, 10, 0);
    expect(step.cut).toBe(0);
    expect(step.reason).toBe("out-of-range");
  });

  test("a full hold stops the cut — the fatcat stops later than the scout", () => {
    const life: RockLife = { workedUnits: 0 };
    const hold = emptyHold();
    hold.units = holdCapacity("scout");
    const step = stepMining(belt, rock, life, hold, "scout", rock.x, rock.z, 10, 0);
    expect(step.cut).toBe(0);
    expect(step.reason).toBe("hold-full");
  });

  test("a spent rock pays the floor and workableRock passes it by", () => {
    const life: RockLife = { workedUnits: rock.yieldTotal };
    expect(rockRemaining(rock, life)).toBe(0);
    expect(rockRichnessNow(rock, life, 123456)).toBe(RICHNESS_FLOOR);
    const found = workableRock(belt, rock.x, rock.z, { [rock.id]: life });
    expect(found?.id === rock.id).toBe(false);
  });

  test("Victor rocks are never workable from a ship", () => {
    const v = belt.rocks.find((r) => r.kind === "victor")!;
    const life: RockLife = { workedUnits: 0 };
    const hold = emptyHold();
    const step = stepMining(belt, v, life, hold, "bulwark", v.x, v.z, 10, 0);
    expect(step.cut).toBe(0);
    const found = workableRock(belt, v.x, v.z, {});
    expect(found?.kind === "victor").toBe(false);
  });

  test("unload credits the colony's real stores, floored, and empties the hold", () => {
    const hold = emptyHold();
    hold.embers = 120.7;
    hold.alloys = 33.2;
    hold.units = 153.9;
    const resources = { embers: 10, alloys: 5 };
    const moved = unloadHold(resources, hold);
    // Wave 3: the receipt also reports plasma (0 — this hold cut none).
    expect(moved).toEqual({ embers: 120, alloys: 33, plasma: 0 });
    expect(resources.embers).toBe(130);
    expect(resources.alloys).toBe(38);
    expect(hold.units).toBe(0);
    expect(hold.embers).toBe(0);
  });

  test("the claim judge: only a WON landing fight moves the claim", () => {
    const open: VictorClaim = { rockId: "v1", holderId: null, claimedAt: 0 };
    expect(resolveVictorClaim(open, "col-a", "fighting", 100)).toEqual(open);
    expect(resolveVictorClaim(open, "col-a", "fallen", 100)).toEqual(open);
    const taken = resolveVictorClaim(open, "col-a", "won", 100);
    expect(taken.holderId).toBe("col-a");
    expect(taken.claimedAt).toBe(100);
    // the holder re-winning changes nothing; a stranger's win takes it
    expect(resolveVictorClaim(taken, "col-a", "won", 200)).toEqual(taken);
    expect(resolveVictorClaim(taken, "col-b", "won", 200).holderId).toBe("col-b");
  });

  test("mining rights ride the claim; troop lift is the roster's own cap", () => {
    const open: VictorClaim = { rockId: "v1", holderId: null, claimedAt: 0 };
    expect(mayCutVictor(open, "anyone")).toBe(true);
    const held: VictorClaim = { rockId: "v1", holderId: "col-a", claimedAt: 1 };
    expect(mayCutVictor(held, "col-a")).toBe(true);
    expect(mayCutVictor(held, "col-b")).toBe(false);
    expect(troopLift("bulwark")).toBe(2000);
    expect(troopLift("scout")).toBe(200);
  });

  test("richness breathes: the same rock pays differently across the cycle", () => {
    const pays = new Set<number>();
    for (let h = 0; h < 6; h++) {
      const r = rockRichnessNow(rock, null, 1_700_000_000_000 + h * 3600_000);
      pays.add(Math.round(r * 1000));
    }
    expect(pays.size).toBeGreaterThan(1);
  });
});

describe("the rock ground (Phase 4)", () => {
  test("a Victor rock stands as bare ground seeded by its own id", () => {
    const belt = spaceBelt("watchers-beta", 0);
    const victor = belt.rocks.find((r) => r.kind === "victor")!;
    const ground = victorRockGround(victor);
    expect(ground.id).toBe(`victor-${victor.id}`);
    expect(ground.bareGround).toBe(true);
    expect(ground.bunkers).toHaveLength(0);
  });
  test("landableRock finds only Victor rocks, in reach", () => {
    const belt = spaceBelt("watchers-beta", 0);
    const victor = belt.rocks.find((r) => r.kind === "victor")!;
    expect(landableRock(belt, victor.x, victor.z)?.id).toBe(victor.id);
    expect(landableRock(belt, victor.x + 5000, victor.z)).toBeNull();
    const mining = belt.rocks.find((r) => r.kind === "mining")!;
    expect(landableRock(belt, mining.x, mining.z)).toBeNull();
  });
  test("landing spots are two shores, near and far", () => {
    const belt = spaceBelt("watchers-beta", 0);
    const victor = belt.rocks.find((r) => r.kind === "victor")!;
    const spots = victorLandingSpots(victor);
    expect(spots.near.z > victor.z).toBe(true);
    expect(spots.far.z < victor.z).toBe(true);
    expect(spots.near.x).toBe(victor.x);
  });
});
