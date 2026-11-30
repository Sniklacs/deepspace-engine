import { describe, expect, test } from "bun:test";
import {
  defenseSystemsLevelOf,
  deployGate,
  deployPack,
  destroyFieldedTurret,
  dismantleFieldedTurret,
  emptyTurretPackState,
  fieldedCount,
  packCount,
  packInventory,
  packLedger,
  resolveFieldedTurrets,
  resolvePackBuilds,
  startPackBuild,
  turretBuildProgress,
  turretCanFire,
  turretFeeds,
  turretPackSpec,
  wreckFieldedTurret,
  fieldedWrecked,
  FIELD_TURRET_BUILD_MS,
  TURRET_PACK_KINDS,
} from "./turret-packs";
import { placeTurretCapForLevel, TURRET_PLACE_CEILING } from "./defense-systems";

const rich = () => ({ supplies: 100_000, warplate: 100_000, plasma: 100_000 });
const T0 = 1_700_000_000_000;

function buildPack(level: number, kind: string, now = T0) {
  const st = emptyTurretPackState();
  const stores = rich();
  const r = startPackBuild(st, stores, level, kind, now);
  expect(r.ok).toBe(true);
  resolvePackBuilds(st, now + (turretPackSpec(kind)?.buildMs ?? 0));
  return st;
}

describe("pack cost/time ladder (turrets.md §0 — slowest build 10 minutes, cap is law)", () => {
  test("every pack kind has a spec, a cost, and a build time at or under 10 minutes", () => {
    for (const kind of TURRET_PACK_KINDS) {
      const spec = turretPackSpec(kind);
      expect(spec).not.toBeNull();
      expect(spec!.buildMs).toBeGreaterThan(0);
      expect(spec!.buildMs <= 10 * 60_000).toBe(true);
      expect(spec!.cost.supplies + spec!.cost.warplate + spec!.cost.plasma).toBeGreaterThan(0);
    }
  });
  test("the ladder matches the book: Chaingun 2m, Longeye 3m, Plasma 4m, Thunder 7m, Radar/Graviton/Trebuchet 10m", () => {
    expect(turretPackSpec("chaingun")!.buildMs).toBe(2 * 60_000);
    expect(turretPackSpec("longeye-post")!.buildMs).toBe(3 * 60_000);
    expect(turretPackSpec("supply-turret")!.buildMs).toBe(3 * 60_000);
    expect(turretPackSpec("plasma-lance")!.buildMs).toBe(4 * 60_000);
    expect(turretPackSpec("thunder-turret")!.buildMs).toBe(7 * 60_000);
    expect(turretPackSpec("radar-tower")!.buildMs).toBe(10 * 60_000);
    // The Small Radar's pack (Hans, Nov 26 2026): the quick clock, and
    // its cost reads from its TURRETS spec like the original eight.
    expect(turretPackSpec("small-radar")!.buildMs).toBe(3 * 60_000);
    expect(turretPackSpec("small-radar")!.cost).toEqual({ supplies: 20, warplate: 0, plasma: 0 });
    expect(turretPackSpec("small-radar")!.name).toBe("Small Radar");
    expect(turretPackSpec("graviton-turret")!.buildMs).toBe(10 * 60_000);
    expect(turretPackSpec("trebuchet")!.buildMs).toBe(10 * 60_000);
  });
  test("original-eight pack costs read from the array's own spec table", () => {
    expect(turretPackSpec("chaingun")!.cost).toEqual({ supplies: 40, warplate: 0, plasma: 0 });
    expect(turretPackSpec("plasma-lance")!.cost).toEqual({ supplies: 0, warplate: 30, plasma: 10 });
  });
  test("ledger shows hold / cost / left", () => {
    const led = packLedger({ supplies: 100, warplate: 0, plasma: 0 }, "chaingun");
    expect(led!.hold.supplies).toBe(100);
    expect(led!.cost.supplies).toBe(40);
    expect(led!.left.supplies).toBe(60);
  });
});

describe("pack build (Armory) — building deploys nothing", () => {
  test("paying starts a build; the pack lands in inventory only when the clock finishes", () => {
    const st = emptyTurretPackState();
    const stores = { supplies: 100, warplate: 0, plasma: 0 };
    const r = startPackBuild(st, stores, 1, "chaingun", T0);
    expect(r.ok).toBe(true);
    expect(stores.supplies).toBe(60); // debited at start
    expect(packCount(st, "chaingun")).toBe(0); // not yet a pack
    expect(fieldedCount(st)).toBe(0); // and certainly not a turret
    resolvePackBuilds(st, T0 + 2 * 60_000 - 1);
    expect(packCount(st, "chaingun")).toBe(0);
    resolvePackBuilds(st, T0 + 2 * 60_000);
    expect(packCount(st, "chaingun")).toBe(1);
    expect(packInventory(st)).toEqual([{ kind: "chaingun", count: 1 }]);
    expect(fieldedCount(st)).toBe(0); // a pack in inventory is NOT deployed
  });
  test("a kind locked at the player's level refuses, naming the unlock level", () => {
    const st = emptyTurretPackState();
    const r = startPackBuild(st, rich(), 1, "plasma-lance", T0); // plasma unlocks L3 in both spreads
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("level 3")).toBe(true);
    expect(st.building.length).toBe(0);
  });
  test("short stores refuse with the shortfall, debiting nothing", () => {
    const st = emptyTurretPackState();
    const stores = { supplies: 10, warplate: 0, plasma: 0 };
    const r = startPackBuild(st, stores, 1, "chaingun", T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("short 30 supplies")).toBe(true);
    expect(stores.supplies).toBe(10);
  });
});

describe("deploy gates — every refusal is one line, nothing consumed", () => {
  test("ANY ground takes a pack — the ownership gate is struck (owner ruling, Nov 14 2026)", () => {
    // The old law refused a spot the player did not hold ("Turrets
    // deploy only on ground you hold"). Struck by the owner's word:
    // a spot is a spot — held, foreign, or nobody's — and the pack
    // deploys, spends, and stands on its build clock.
    const st = buildPack(1, "chaingun");
    const r = deployPack(st, 1, { kind: "chaingun", spotId: "b1", chair: "bench" }, T0);
    expect(r.ok).toBe(true);
    expect(packCount(st, "chaingun")).toBe(0);
    expect(st.fielded.length).toBe(1);
    expect(st.fielded[0].spotId).toBe("b1");
  });
  test("free placement on foreign ground writes its groundPos (the arrival case)", () => {
    const st = buildPack(1, "chaingun");
    const r = deployPack(st, 1, { kind: "chaingun", spotId: "bk-foreign-0", chair: "ground", groundPos: { x: 42, z: -17 } }, T0);
    expect(r.ok).toBe(true);
    expect(st.fielded[0].groundPos).toEqual({ x: 42, z: -17 });
  });
  test("locked kind refuses even with a pack somehow in hand", () => {
    const st = emptyTurretPackState();
    st.packs["plasma-lance"] = 1;
    const r = deployGate(st, 1, { kind: "plasma-lance", spotId: "b1", chair: "ground" });
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("level 3")).toBe(true);
  });
  test("no pack in inventory refuses, naming the Armory", () => {
    const st = emptyTurretPackState();
    const r = deployPack(st, 1, { kind: "chaingun", spotId: "b1", chair: "bench" }, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("build one in the Armory")).toBe(true);
  });
  test("level 0 fields nothing — cap 0 refuses", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 1;
    const r = deployGate(st, 0, { kind: "chaingun", spotId: "b1", chair: "bench" });
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("Defense Systems")).toBe(true);
  });
});

describe("cap enforcement — THE 3C LAW (Wave 5, Nov 9 2026): per place + the 21 ceiling", () => {
  // The old law (one per-player total, max 7) is retired: the ladder
  // is now PER PLACE and the per-player ceiling is 21. These pins
  // replaced the old "MAX 7 ever" pins when 3C reworked the gate.
  test("L1 place cap is 2 AT A PLACE: the third deploy AT THAT PLACE refuses", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 5;
    expect(placeTurretCapForLevel(1)).toBe(2);
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0).ok).toBe(true);
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "ground" }, T0).ok).toBe(true);
    const third = deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0);
    expect(third.ok).toBe(false);
    expect((third.error ?? "").includes("at its turret cap")).toBe(true);
    expect(packCount(st, "chaingun")).toBe(3); // refused deploy consumed nothing
    // …but ANOTHER place still has its own room (per-place, not per-player)
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "sub:k1", chair: "bench" }, T0).ok).toBe(true);
  });
  test("at L5 three full places stand 21 — the ceiling refuses the 22nd anywhere", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 30;
    for (const spot of ["place:bh-home", "sub:a", "sub:b"]) {
      for (let i = 0; i < 7; i++) {
        expect(deployPack(st, 5, { kind: "chaingun", spotId: spot, chair: "bench" }, T0).ok).toBe(true);
      }
    }
    expect(fieldedCount(st)).toBe(TURRET_PLACE_CEILING);
    expect(TURRET_PLACE_CEILING).toBe(21);
    const over = deployPack(st, 5, { kind: "chaingun", spotId: "bk-beach-1", chair: "bench" }, T0);
    expect(over.ok).toBe(false);
    expect((over.error ?? "").includes("ceiling")).toBe(true);
  });
  test("beachhead bunker spots carry no per-place cap but count toward the ceiling", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 30;
    // 8 guns across two bunkers at L1 — the old total (2) is gone;
    // the bunker's mount law, not a place cap, rules a bunker.
    for (let i = 0; i < 8; i++) {
      expect(deployPack(st, 1, { kind: "chaingun", spotId: `bk-${i % 2}`, chair: "bench" }, T0).ok).toBe(true);
    }
    expect(fieldedCount(st)).toBe(8);
  });
  test("site section guns eat NEITHER the place cap NOR the ceiling (surface independence)", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 30;
    // the site ladder at L1 allows 3 on one section
    for (let i = 0; i < 3; i++) {
      expect(deployPack(st, 1, { kind: "chaingun", spotId: "section:zone-1:0", chair: "bench" }, T0).ok).toBe(true);
    }
    // home place still takes its full L1 pair afterwards
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0).ok).toBe(true);
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0).ok).toBe(true);
  });
  test("under-construction turrets count against the place cap", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 3;
    deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0);
    deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0);
    expect(st.fielded.every((t) => t.status === "building")).toBe(true);
    expect(deployGate(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }).ok).toBe(false);
  });
});

describe("construction → live — silent and non-feeding while building", () => {
  test("deploy consumes exactly one pack and starts construction on the FIELD clock — 30 seconds flat (raid kit law, Nov 12 2026)", () => {
    const st = buildPack(1, "chaingun");
    const r = deployPack(st, 1, { kind: "chaingun", spotId: "bunker-1", chair: "ground" }, T0);
    expect(r.ok).toBe(true);
    expect(packCount(st, "chaingun")).toBe(0);
    const t = r.turret!;
    expect(t.status).toBe("building");
    expect(t.chair).toBe("ground");
    // The raid kit law: field construction is 30 s flat for every
    // kind — NOT the kind's 2-minute fabrication clock.
    expect(t.readyAt).toBe(T0 + FIELD_TURRET_BUILD_MS);
    expect(t.readyAt).toBe(T0 + 30_000);
    expect(t.deployedAt).toBe(T0);
    expect(turretCanFire(t, T0 + 15_000)).toBe(false);
    expect(turretBuildProgress(t, T0 + 15_000)).toBeCloseTo(0.5);
    resolveFieldedTurrets(st, T0 + 30_000);
    expect(t.status).toBe("live");
    expect(turretCanFire(t, T0 + 30_000)).toBe(true);
    expect(turretBuildProgress(t, T0 + 30_000)).toBe(1);
  });
  test("the 30-second field clock is the same for the slowest kind (trebuchet fabricates in 10 minutes, bolts down in 30 seconds)", () => {
    const st = buildPack(10, "trebuchet");
    const r = deployPack(st, 10, { kind: "trebuchet", spotId: "b1", chair: "bench" }, T0);
    expect(r.ok).toBe(true);
    expect(r.turret!.readyAt).toBe(T0 + 30_000);
    expect(turretPackSpec("trebuchet")!.buildMs).toBe(10 * 60_000); // fabrication unchanged
  });
  test("a wrecked build never stands live, however long you wait (two-hit junk is forever)", () => {
    const st = buildPack(1, "chaingun");
    const r = deployPack(st, 1, { kind: "chaingun", spotId: "b1", chair: "ground" }, T0);
    const t = r.turret!;
    wreckFieldedTurret(st, t.id);
    resolveFieldedTurrets(st, T0 + 10 * 60_000);
    expect(t.status).toBe("building");
    expect(fieldedWrecked(t)).toBe(true);
    expect(turretCanFire(t, T0 + 10 * 60_000)).toBe(false);
  });
  test("a Supply Turret does not feed while building, and feeds when live", () => {
    const st = buildPack(2, "supply-turret");
    const r = deployPack(st, 2, { kind: "supply-turret", spotId: "b1", chair: "bench" }, T0);
    const t = r.turret!;
    expect(turretFeeds(t, T0 + 60_000)).toBe(false);
    resolveFieldedTurrets(st, T0 + 3 * 60_000);
    expect(turretFeeds(t, T0 + 3 * 60_000)).toBe(true);
  });
  test("both chairs produce the same record — bench and ground differ only in the chair stamp", () => {
    const a = buildPack(1, "chaingun");
    const b = buildPack(1, "chaingun");
    const ra = deployPack(a, 1, { kind: "chaingun", spotId: "x", chair: "bench" }, T0);
    const rb = deployPack(b, 1, { kind: "chaingun", spotId: "x", chair: "ground" }, T0);
    expect(ra.turret!.readyAt).toBe(rb.turret!.readyAt);
    expect(ra.turret!.kind).toBe(rb.turret!.kind);
    expect(ra.turret!.chair).toBe("bench");
    expect(rb.turret!.chair).toBe("ground");
  });
  test("a destroyed turret frees cap space and does NOT refund the pack", () => {
    const st = emptyTurretPackState();
    st.packs["chaingun"] = 2;
    const r1 = deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0);
    deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0);
    expect(deployGate(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }).ok).toBe(false);
    expect(destroyFieldedTurret(st, r1.turret!.id)).toBe(true);
    expect(fieldedCount(st)).toBe(1);
    expect(packCount(st, "chaingun")).toBe(0); // no refund
    st.packs["chaingun"] = 1;
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "place:bh-home", chair: "bench" }, T0).ok).toBe(true);
  });
});

describe("defenseSystemsLevelOf — the research seam adapter", () => {
  test("explicit field wins; techs are the fallback; absent data defaults honestly to 0", () => {
    expect(defenseSystemsLevelOf({ defenseSystemsLevel: 3 })).toBe(3);
    expect(defenseSystemsLevelOf({ techsResearched: ["defense_systems_2", "other"] })).toBe(2);
    expect(defenseSystemsLevelOf({ techsResearched: ["defense-systems-4", "defense_systems_2"] })).toBe(4);
    expect(defenseSystemsLevelOf({})).toBe(0);
    expect(defenseSystemsLevelOf(null)).toBe(0);
    expect(defenseSystemsLevelOf({ race: "watchers" })).toBe(0);
  });
});

describe("dismantle — the repositioning verb (owner's walk, Oct 31 2026)", () => {
  test("a BUILDING turret comes down whole: fielded clears, the pack returns, the cap frees", () => {
    const st = buildPack(1, "chaingun");
    const dep = deployPack(st, 1, { kind: "chaingun", spotId: "b1", chair: "bench" }, T0);
    expect(dep.ok).toBe(true);
    expect(packCount(st, "chaingun")).toBe(0);
    const res = dismantleFieldedTurret(st, dep.turret!.id);
    expect(res.ok).toBe(true);
    expect(res.kind).toBe("chaingun");
    expect(fieldedCount(st)).toBe(0);
    expect(packCount(st, "chaingun")).toBe(1); // the pack is back, deployable elsewhere
    // …and it really does deploy elsewhere:
    expect(deployPack(st, 1, { kind: "chaingun", spotId: "b2", chair: "bench" }, T0).ok).toBe(true);
  });

  test("a LIVE turret dismantles the same way", () => {
    const st = buildPack(1, "chaingun");
    const dep = deployPack(st, 1, { kind: "chaingun", spotId: "b1", chair: "bench" }, T0);
    resolveFieldedTurrets(st, T0 + (turretPackSpec("chaingun")?.buildMs ?? 0));
    expect(st.fielded[0].status).toBe("live");
    const res = dismantleFieldedTurret(st, dep.turret!.id);
    expect(res.ok).toBe(true);
    expect(packCount(st, "chaingun")).toBe(1);
  });

  test("an unknown turret refuses and mutates nothing; destruction still refunds NOTHING (the contrast is the law)", () => {
    const st = buildPack(1, "chaingun");
    const bad = dismantleFieldedTurret(st, "pt-nope-0");
    expect(bad.ok).toBe(false);
    expect(packCount(st, "chaingun")).toBe(1);
    const dep = deployPack(st, 1, { kind: "chaingun", spotId: "b1", chair: "bench" }, T0);
    expect(destroyFieldedTurret(st, dep.turret!.id)).toBe(true);
    expect(packCount(st, "chaingun")).toBe(0); // battle loss is loss — only the deliberate verb returns the pack
  });
});
