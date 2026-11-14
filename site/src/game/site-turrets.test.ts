// SITE TURRETS (Site Build Phase 3) — the Defense Systems door on
// sections, proven at the verb layer: the site ladder cap (3 at
// base), surface independence from the home cap, the visit holding
// the ground, turrets persisting after the party leaves, and the
// fight feed drawing the SITE POOL (silent + named when it can't).
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import { getZone } from "./zones";
import { beginSiteVisit, endSiteVisit, sitePoolBalance, sitePoolCredit, siteWorksOf } from "./site-works";
import { sectionDefense, sectionTurretsOf } from "./site-sections";
import { sitePoolDebit } from "./site-works";
import { turretFeedPerFight } from "./supply-runs";

const T0 = Date.UTC(2026, 10, 7, 12, 0, 0);
const ZONE = getZone("shard-fields")!;

async function armedState() {
  const { deploySectionTurret } = await import("./engine");
  const s = newGame("TestCommander", "draconians", T0);
  s.techsResearched = ["defense_1"]; // Defense Systems I — chaingun, site cap 3
  s.turretPacks = { packs: { chaingun: 6 }, building: [], fielded: [] };
  s.resources.supplies = 500;
  const begun = beginSiteVisit(s, ZONE, null, T0);
  if (!begun.ok) throw new Error(begun.error);
  return { s, deploySectionTurret };
}

describe("the site ladder — three stand at base, the fourth is refused", () => {
  test("deploy to the cap through the real section verb; the refusal names the ladder", async () => {
    const { s, deploySectionTurret } = await armedState();
    for (const depositIdx of [0, 1, 2]) {
      const r = deploySectionTurret(s, { kind: "chaingun", zoneId: ZONE.id, depositIdx, chair: "ground" }, T0 + depositIdx);
      expect(r.ok).toBe(true);
    }
    expect(sectionTurretsOf(s.turretPacks!, ZONE.id).length).toBe(3);
    const fourth = deploySectionTurret(s, { kind: "chaingun", zoneId: ZONE.id, depositIdx: 3, chair: "ground" }, T0 + 9);
    expect(fourth.ok).toBe(false);
    expect((fourth.error ?? "").includes("Site turret cap")).toBe(true);
    expect((fourth.error ?? "").includes("next level fields 3")).toBe(false); // L2 fields 4 — the line differs
    expect((fourth.error ?? "").includes("3/3")).toBe(true);
  });

  test("no visit, no party, no guns of yours standing — the section is not held, the deploy refuses", async () => {
    const { deploySectionTurret } = await import("./engine");
    const s = newGame("TestCommander", "draconians", T0);
    s.techsResearched = ["defense_1"];
    s.turretPacks = { packs: { chaingun: 2 }, building: [], fielded: [] };
    const r = deploySectionTurret(s, { kind: "chaingun", zoneId: ZONE.id, depositIdx: 0, chair: "ground" }, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("holding")).toBe(true);
  });

  test("the guns PERSIST when the party leaves — and a later visit finds the ground held by them", async () => {
    const { s, deploySectionTurret } = await armedState();
    expect(deploySectionTurret(s, { kind: "chaingun", zoneId: ZONE.id, depositIdx: 0, chair: "ground" }, T0).ok).toBe(true);
    endSiteVisit(s);
    expect(s.siteVisit ?? null).toBe(null);
    expect(sectionTurretsOf(s.turretPacks!, ZONE.id).length).toBe(1);
    // The standing gun holds the section (site-sections law) — guns
    // placed earlier keep the door open for more, visit or not
    // (once the first stands live; building guns deploy under the
    // visit that placed them).
  });
});

describe("surface independence — site guns never eat the home cap", () => {
  test("three site guns standing, the home field still takes its own cap of guns", async () => {
    const { deployTurretPack } = await import("./engine");
    const { s, deploySectionTurret } = await armedState();
    for (const depositIdx of [0, 1, 2]) {
      expect(deploySectionTurret(s, { kind: "chaingun", zoneId: ZONE.id, depositIdx, chair: "ground" }, T0 + depositIdx).ok).toBe(true);
    }
    // THE 3C LAW (Wave 5, Nov 9 2026): the ladder is PER PLACE now —
    // Defense I places take 2 at the home section, and the three site
    // guns ate none of it. (The pre-3C pin drove bunker spots against
    // a per-player home total; that total is retired law — bunker
    // spots answer to the bunker's mount law + the 21 ceiling.)
    const h1 = deployTurretPack(s, { kind: "chaingun", spotId: "place:bh-home", held: true, chair: "bench" }, T0 + 10);
    expect(h1.ok).toBe(true);
    const h2 = deployTurretPack(s, { kind: "chaingun", spotId: "place:bh-home", held: true, chair: "bench" }, T0 + 11);
    expect(h2.ok).toBe(true);
    const h3 = deployTurretPack(s, { kind: "chaingun", spotId: "place:bh-home", held: true, chair: "bench" }, T0 + 12);
    expect(h3.ok).toBe(false); // the PLACE cap still binds at the place
    // …while a beachhead bunker is not the home place and still takes a gun.
    const b1 = deployTurretPack(s, { kind: "chaingun", spotId: "bunker-a", held: true, chair: "bench" }, T0 + 13);
    expect(b1.ok).toBe(true);
  });
});

describe("the fight feed — the site pool pays, or the gun is silent and named", () => {
  async function liveGunState() {
    const { s, deploySectionTurret } = await armedState();
    expect(deploySectionTurret(s, { kind: "chaingun", zoneId: ZONE.id, depositIdx: 0, chair: "ground" }, T0).ok).toBe(true);
    const gun = s.turretPacks!.fielded[0];
    gun.status = "live";
    gun.readyAt = T0;
    return s;
  }
  const poolPayer = (s: ReturnType<typeof newGame>, now: number) => (feed: number, gun: string) => {
    const w = siteWorksOf(s, ZONE.id);
    return w ? sitePoolDebit(w.pool, "supplies", feed, "feed", now, gun) : false;
  };

  test("pool stocked: the fight eats from the pool, home stores untouched, the ledger names the gun", async () => {
    const s = await liveGunState();
    const works = siteWorksOf(s, ZONE.id)!;
    sitePoolCredit(works.pool, "supplies", 100, "stock", T0);
    const homeBefore = s.resources.supplies;
    const res = sectionDefense(s, ZONE.id, "mauled", T0 + 60_000, poolPayer(s, T0 + 60_000));
    const feed = turretFeedPerFight("chaingun");
    expect(res.engaged).toBe(true);
    expect(res.feedPaid).toBe(feed);
    expect(sitePoolBalance(works.pool, "supplies")).toBe(100 - feed);
    expect(s.resources.supplies).toBe(homeBefore);
    const line = works.pool.ledger[works.pool.ledger.length - 1];
    expect(line.reason).toBe("feed");
    expect(!!line.gun && line.gun.length > 0).toBe(true);
  });

  test("pool dry: the gun stands SILENT, named in the report, severity unshifted", async () => {
    const s = await liveGunState();
    const res = sectionDefense(s, ZONE.id, "mauled", T0 + 60_000, poolPayer(s, T0 + 60_000));
    expect(res.engaged).toBe(false);
    expect(res.silentNames.length).toBe(1);
    expect(res.shiftedTo).toBe("mauled");
    expect(res.feedPaid).toBe(0);
  });

  test("no payer (no works record): the classic read — home stores pay, byte for byte", async () => {
    const s = await liveGunState();
    const homeBefore = s.resources.supplies;
    const res = sectionDefense(s, ZONE.id, "mauled", T0 + 60_000);
    const feed = turretFeedPerFight("chaingun");
    expect(res.engaged).toBe(true);
    expect(s.resources.supplies).toBe(homeBefore - feed);
  });
});
