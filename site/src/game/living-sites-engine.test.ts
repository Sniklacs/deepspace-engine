// LIVING SITES × ENGINE — the launch/resolve seam (design/living-sites.md).
// The engine never touches the world file: the server computes the
// spend verdict inside its transaction and hands it in as an
// ExpeditionEcology. These tests pin what the engine does with it:
//   • a launch against retired ground refuses, honestly;
//   • the run carries the site's richness + the finisher flag;
//   • a risen (generated) site's definition rides on the run, so its
//     resolve works even though it is not in the static catalog;
//   • resolve pays the richness it was quoted, and the finisher's run
//     pays the GUARANTEED warplate prize with the one line in its
//     report: "You finished <site> — its last plate is yours.";
//   • with no ecology at all, launches behave exactly as before.
// Run: bun test site/src/game/living-sites-engine.test.ts
import { describe, expect, test } from "bun:test";
import { advance, launchExpedition, newGame, type ExpeditionEcology } from "./engine";
import { getZone, ZONES, rungOfZone } from "./zones";
import { applySpend, ensureWorldSites, snapshotOf } from "./living-sites";
import { buildGlobeMarkers } from "./globe-layers";
import { FORGE_CONFIG, forgeDepthTier, forgeDropAmount } from "./forge";
import type { GameState, Zone } from "./types";

const NOW = 1_760_000_000_000;

function stocked(): GameState {
  const s = newGame("Living Test", "watchers", NOW);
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
  s.deployedDomains.logistics = 3;
  return s;
}

function ecoWith(verdict: { finisher: boolean; richness: number; retired: boolean } | null, zones: Record<string, Zone> = {}, retired: string[] = []): ExpeditionEcology {
  return {
    zoneFor: (id) => zones[id] ?? getZone(id),
    isRetired: (id) => retired.includes(id),
    spend: () => verdict,
    expeditionId: "exp-living-test",
  };
}

function resolveOut(state: GameState) {
  const e = state.expeditions.find((x) => x.status === "out")!;
  advance(state, e.startedAt + e.durationMs + 1000);
}

describe("launch with ecology", () => {
  test("retired ground refuses with the honest line", () => {
    const s = stocked();
    const eco = ecoWith(null, {}, ["outer-ruins"]);
    const res = launchExpedition(s, "outer-ruins", 2, NOW, eco);
    expect(res.ok).toBe(false);
    expect(res.error!.includes("is spent")).toBe(true);
    expect(s.expeditions.length).toBe(0);
  });

  test("the run carries richness and the finisher flag from the verdict", () => {
    const s = stocked();
    const eco = ecoWith({ finisher: true, richness: 0.8, retired: false });
    const res = launchExpedition(s, "outer-ruins", 2, NOW, eco);
    expect(res.ok).toBe(true);
    const e = s.expeditions.find((x) => x.status === "out")!;
    expect(e.id).toBe("exp-living-test");
    expect(e.richness).toBe(0.8);
    expect(e.finisherPrize).toBe(true);
    // a catalog site needs no definition snapshot
    expect(e.zoneDef).toBeUndefined();
  });

  test("no ecology — the launch is the old launch, untouched", () => {
    const s = stocked();
    const res = launchExpedition(s, "outer-ruins", 2, NOW);
    expect(res.ok).toBe(true);
    const e = s.expeditions.find((x) => x.status === "out")!;
    expect(e.richness).toBeUndefined();
    expect(e.finisherPrize).toBeUndefined();
    expect(e.zoneDef).toBeUndefined();
  });

  test("a risen site's rung is its slot's rung — no shallow pricing for deep ground", () => {
    expect(rungOfZone("outer-ruins~1")).toBe(rungOfZone("outer-ruins"));
    expect(rungOfZone("crown-of-the-verge~3")).toBe(rungOfZone("crown-of-the-verge"));
    // and a risen twin bills exactly what its slot bills on the same colony
    const a = stocked();
    const b = stocked();
    const base = getZone("outer-ruins");
    const risen: Zone = { ...base, id: "outer-ruins~1", name: "The Hollow Marsh" };
    const ecoA = ecoWith({ finisher: false, richness: 1, retired: false });
    const ecoB = ecoWith({ finisher: false, richness: 1, retired: false }, { [risen.id]: risen });
    expect(launchExpedition(a, base.id, 2, NOW, ecoA).ok).toBe(true);
    expect(launchExpedition(b, risen.id, 2, NOW, ecoB).ok).toBe(true);
    const ea = a.expeditions.find((x) => x.status === "out")!;
    const eb = b.expeditions.find((x) => x.status === "out")!;
    expect(eb.suppliesCost).toBe(ea.suppliesCost);
  });

  test("a risen site launches on its own definition, which rides home", () => {
    const s = stocked();
    const base = getZone("outer-ruins");
    const risen: Zone = { ...base, id: "outer-ruins~1", name: "The Hollow Marsh", emberYield: 14 };
    const eco = ecoWith({ finisher: false, richness: 1.1, retired: false }, { [risen.id]: risen });
    const res = launchExpedition(s, risen.id, 2, NOW, eco);
    expect(res.ok).toBe(true);
    const e = s.expeditions.find((x) => x.status === "out")!;
    expect(e.zoneDef!.name).toBe("The Hollow Marsh");
    expect(e.label).toBe("The Hollow Marsh");
    // and it resolves cleanly against its carried definition
    const embersBefore = s.resources.embers;
    resolveOut(s);
    expect(s.expeditions.length).toBe(0);
    expect(s.resources.embers > embersBefore).toBe(true);
    expect(s.log.some((m) => m.includes("The Hollow Marsh"))).toBe(true);
  });
});

describe("the globe reads the same living country", () => {
  test("markers: risen ground stands, the retired site shows spent, count whole + ghost", () => {
    const s = stocked();
    const { file } = ensureWorldSites(null, NOW);
    // spend outer-ruins to retirement through the ecology itself
    let guard = 0;
    while (!file.lives["outer-ruins"].retiredAt && guard++ < 100) {
      applySpend(file, "outer-ruins", `globe-${guard}`, 2, NOW + guard);
    }
    expect(file.lives["outer-ruins"].retiredAt !== null).toBe(true);
    s.siteEcology = snapshotOf(file);
    const sites = buildGlobeMarkers(s, NOW + 5000).filter((m) => m.layer === "sites");
    const currents = sites.filter((m) => m.ref.kind === "site" && !m.ref.spent);
    const ghosts = sites.filter((m) => m.ref.kind === "site" && m.ref.spent);
    expect(currents.length).toBe(ZONES.length);
    expect(currents.some((m) => m.id === "site:outer-ruins~1")).toBe(true);
    expect(ghosts.length).toBe(1);
    expect(ghosts[0].id).toBe("site:outer-ruins");
  });
});

describe("the finisher's prize at resolve", () => {
  test("the finishing run pays guaranteed warplate and says so in one line", () => {
    const s = stocked();
    const zone = getZone("outer-ruins");
    const eco = ecoWith({ finisher: true, richness: 1, retired: false });
    const res = launchExpedition(s, zone.id, 2, NOW, eco);
    expect(res.ok).toBe(true);
    const plateBefore = s.resources.warplate;
    resolveOut(s);
    const prize = forgeDropAmount(Math.max(1, forgeDepthTier(zone)));
    expect(prize >= 1).toBe(true);
    // the normal tier-0 roll pays nothing here (tier 0 has no table
    // row), so any plate above the starting stock is the prize itself
    expect(FORGE_CONFIG.dropQtyByTier[0]).toEqual([0, 0]);
    expect(s.resources.warplate).toBe(plateBefore + prize);
    const line = s.log.find((m) => m.includes("You finished"));
    expect(line !== undefined).toBe(true);
    expect(line!.includes(`You finished ${zone.name} — its last plate is yours.`)).toBe(true);
  });

  test("an ordinary run earns no prize and no line", () => {
    const s = stocked();
    const eco = ecoWith({ finisher: false, richness: 1, retired: false });
    launchExpedition(s, "outer-ruins", 2, NOW, eco);
    const plateBefore = s.resources.warplate;
    resolveOut(s);
    expect(s.resources.warplate).toBe(plateBefore);
    expect(s.log.some((m) => m.includes("You finished"))).toBe(false);
  });
});
