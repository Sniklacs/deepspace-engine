// relic-cores.test.ts — THE RELIC CORE FAUCET (owner priority, Oct 27 2026;
// risk-gradient ruling + the ruled 0.01% wandering chance).
// The proofs the faucet lives or dies by:
//   • the geography table is the whole rule — home ground pays ZERO at
//     every depth, the sanctified commons pays exactly the ruled
//     0.01% (one in ten thousand), lawless ground rises by depth tier
//     toward the heart;
//   • through the real engine: a qualifying foreign run lands a core in
//     RelicsState.cores and the run's report NAMES it; a home run with
//     a seed that would have paid stays empty; a lost team brings no
//     core home;
//   • the seeded roll is deterministic — the same run can never re-roll;
//   • a dropped core is Post-liquid (list it, cancel it back);
//   • the destination's yield line states the true chance, fluke
//     included, with honest decimals.
// Run: bun test site/src/game/relic-cores.test.ts
import { describe, expect, test } from "bun:test";
import { launchExpedition, newGame, resolveExpedition } from "./engine";
import {
  RELIC_CONFIG,
  coreChanceFor,
  ensureRelics,
  grantRelicCore,
  dustLandsPays,
  relicHashSeed,
  relicMulberry32,
  rollDustLandsDust,
  rollRelicCore,
} from "./relics";
import { emptyMarket, listItem, cancelListing, settleMarket, sweepMarketFile } from "./market";
import { siteYieldLines } from "./site-yields";
import { makeT } from "./i18n/translate";
import { getZone } from "./zones";
import type { GameState, RaceId, Zone } from "./types";

const NOW = 1_760_000_000_000;

function stocked(race: RaceId = "watchers"): GameState {
  const s = newGame("Core Test", race, NOW);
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

/** The first roll the engine will make for an expedition id. */
function seededRoll(id: string): number {
  return relicMulberry32(relicHashSeed(`reliccore:${id}`))();
}

/** Find an expedition id whose seeded roll pays (or refuses) at a chance. */
function findId(chance: number, pay: boolean): string {
  for (let i = 0; i < 2_000_000; i++) {
    const id = `core-test-${i}`;
    const roll = seededRoll(id);
    if (pay && roll < chance) return id;
    if (!pay && roll >= chance) return id;
  }
  throw new Error(`no expedition id found for chance ${chance} pay=${pay}`);
}

/** Launch at the Boneyard, override the ground the run actually walks,
 *  and resolve it under a scripted Math.random (0.5 = a quiet run home:
 *  no wildcard, no surprises — only the seeded doors speak). */
function runAt(s: GameState, zoneOver: Partial<Zone>, expId: string, rand: () => number = () => 0.5): void {
  const base = getZone("boneyard");
  const res = launchExpedition(s, "boneyard", 2, NOW);
  expect(res.ok).toBe(true);
  const e = s.expeditions.find((x) => x.status === "out")!;
  e.id = expId;
  e.zoneDef = { ...base, ...zoneOver };
  const orig = Math.random;
  Math.random = rand;
  try {
    resolveExpedition(s, e, NOW + 1000);
  } finally {
    Math.random = orig;
  }
}

const coresOf = (s: GameState) => ensureRelics(s).cores ?? 0;
const dustOf = (s: GameState) => ensureRelics(s).dust;

describe("the geography table — the gradient is the whole rule", () => {
  const foreign = { owner: "nephilim" } as Pick<Zone, "owner">;
  const home = { owner: "watchers" } as Pick<Zone, "owner">;
  const shared = { owner: "shared" } as Pick<Zone, "owner">;
  const deep = { owner: "special" } as Pick<Zone, "owner">;

  test("home ground pays ZERO at every depth — no exceptions", () => {
    for (const tier of [0, 1, 2, 3]) {
      expect(coreChanceFor(home, tier, "watchers")).toBe(0);
    }
    expect(coreChanceFor(foreign, 3, null)).toBe(0); // no race, no faucet
    expect(RELIC_CONFIG.coreLawlessChanceByTier.length).toBe(4);
  });

  test("the sanctified commons pays exactly the RULED wandering chance: 0.01%", () => {
    expect(RELIC_CONFIG.coreWanderingChance).toBe(0.0001);
    for (const tier of [0, 1, 2, 3]) {
      expect(coreChanceFor(shared, tier, "watchers")).toBe(0.0001);
    }
  });

  test("lawless ground rises by depth tier toward the heart", () => {
    expect(coreChanceFor(foreign, 0, "watchers")).toBe(0.0001); // the rim pays the fluke too
    expect(coreChanceFor(foreign, 1, "watchers")).toBe(0.08);
    expect(coreChanceFor(foreign, 2, "watchers")).toBe(0.16);
    expect(coreChanceFor(foreign, 3, "watchers")).toBe(0.28);
    // the unowned deep is heart country — the truest rates in the build
    expect(coreChanceFor(deep, 2, "watchers")).toBe(0.16);
    expect(coreChanceFor(deep, 3, "watchers")).toBe(0.28);
  });

  test("the roll door: one core on a find, none otherwise, clamped inputs", () => {
    expect(rollRelicCore(foreign, 1, "watchers", () => 0)).toBe(1);
    expect(rollRelicCore(foreign, 1, "watchers", () => 0.999)).toBe(0);
    expect(rollRelicCore(home, 3, "watchers", () => 0)).toBe(0); // even a perfect roll finds nothing at home
    expect(rollRelicCore(foreign, 99, "watchers", () => 0)).toBe(1); // tier clamps to 3
    expect(rollRelicCore(shared, 0, "watchers", () => 0.00009)).toBe(1); // inside one-in-ten-thousand
    expect(rollRelicCore(shared, 0, "watchers", () => 0.00011)).toBe(0); // just outside it
  });

  test("grantRelicCore lands in RelicsState.cores and accumulates", () => {
    const s = stocked();
    expect(grantRelicCore(s, 1)).toBe(1);
    expect(grantRelicCore(s, 2)).toBe(3);
    expect(grantRelicCore(s, -5)).toBe(3); // no negative grants
    expect(coresOf(s)).toBe(3);
  });
});

describe("through the engine — the faucet flows", () => {
  test("a qualifying foreign run lands a core, and the report NAMES it", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreLawlessChanceByTier[1], true);
    runAt(s, { owner: "nephilim", radiationLevel: 30, risk: 55 }, id);
    expect(coresOf(s)).toBe(1);
    expect(s.log.some((m) => m.includes("Relic Core") && m.includes("heart pays in cores"))).toBe(true);
  });

  test("the same foreign run with a refusing seed lands nothing", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreLawlessChanceByTier[1], false);
    runAt(s, { owner: "nephilim", radiationLevel: 30, risk: 55 }, id);
    expect(coresOf(s)).toBe(0);
  });

  test("HOME ground never drops — even the deepest, even on a paying seed", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreLawlessChanceByTier[3], true);
    runAt(s, { owner: "watchers", radiationLevel: 80, risk: 82 }, id);
    expect(coresOf(s)).toBe(0);
    expect(s.log.some((m) => m.includes("Relic Core"))).toBe(false);
  });

  test("the unowned deep — the heart — pays at the top rate", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreLawlessChanceByTier[3], true);
    runAt(s, { owner: "special", radiationLevel: 80, risk: 82 }, id);
    expect(coresOf(s)).toBe(1);
  });

  test("shallow foreign ground pays only the wandering chance — and the fluke lands when the seed says so", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreWanderingChance, true);
    runAt(s, { owner: "nephilim", radiationLevel: 0, risk: 10 }, id);
    expect(coresOf(s)).toBe(1);
    expect(s.log.some((m) => m.includes("wandering chance") && m.includes("Relic Core"))).toBe(true);
  });

  test("a shared-commons run can fluke a core at one in ten thousand", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreWanderingChance, true);
    runAt(s, { owner: "shared", radiationLevel: 0, risk: 10 }, id);
    expect(coresOf(s)).toBe(1);
  });

  test("a LOST team brings no core home, whatever the seed promised", () => {
    const s = stocked();
    const id = findId(RELIC_CONFIG.coreLawlessChanceByTier[3], true);
    // Math.random = 0: the wildcard fires and the catastrophe roll lands.
    runAt(s, { owner: "nephilim", radiationLevel: 80, risk: 82 }, id, () => 0);
    expect(coresOf(s)).toBe(0);
  });

  test("the seeded roll is deterministic — the same run id always reads the same", () => {
    const id = findId(RELIC_CONFIG.coreLawlessChanceByTier[1], true);
    expect(seededRoll(id)).toBeLessThan(RELIC_CONFIG.coreLawlessChanceByTier[1]);
    expect(seededRoll(id)).toBe(seededRoll(id));
    const s = stocked();
    runAt(s, { owner: "nephilim", radiationLevel: 30, risk: 55 }, id);
    expect(coresOf(s)).toBe(1);
    expect(s.expeditions.length).toBe(0); // the run is spent — it cannot resolve twice
  });
});

describe("the destination states its true chance", () => {
  const t = makeT("en");

  test("a foreign deep site quotes its core chance; a home site quotes none", () => {
    const s = stocked();
    const foreign = { ...getZone("boneyard"), owner: "nephilim" } as Zone;
    const lines = siteYieldLines(t, s, foreign, 2);
    expect((lines.chance ?? "").includes("Relic Core · 8%")).toBe(true);
    const home = { ...getZone("boneyard"), owner: "watchers" } as Zone;
    const homeLines = siteYieldLines(t, s, home, 2);
    expect((homeLines.chance ?? "").includes("Relic Core")).toBe(false);
  });

  test("the commons quote the fluke honestly: 0.01%, not 0% and not 1%", () => {
    const s = stocked();
    const shared = { ...getZone("outer-ruins"), owner: "shared" } as Zone;
    const lines = siteYieldLines(t, s, shared, 2);
    expect((lines.chance ?? "").includes("Relic Core · 0.01%")).toBe(true);
  });
});

describe("THE DUST LANDS — dust's dependable home (owner ruling 2026-10-27)", () => {
  test("the lands pay a guaranteed band on the door — no chance gate", () => {
    expect(RELIC_CONFIG.dustLandsName).toBe("The Dust Lands"); // Hans's naming
    expect(rollDustLandsDust(() => 0)).toBe(2);
    expect(rollDustLandsDust(() => 0.5)).toBe(3);
    expect(rollDustLandsDust(() => 0.999)).toBe(4);
    // the lands are foreign ground — never the runner's own race
    expect(dustLandsPays({ owner: "watchers" }, "watchers")).toBe(false);
    expect(dustLandsPays({ owner: "nephilim" }, "watchers")).toBe(true);
    expect(dustLandsPays({ owner: "shared" }, "watchers")).toBe(true);
    expect(dustLandsPays({ owner: "special" }, "watchers")).toBe(true);
    expect(dustLandsPays({ owner: "nephilim" }, null)).toBe(false);
  });

  test("a quiet outer run sifts dust and the report names the Lands", () => {
    const s = stocked();
    runAt(s, { owner: "shared", radiationLevel: 10, risk: 10 }, "dustlands-run-1");
    expect(dustOf(s)).toBe(3); // Math.random 0.5 → mid-band, every time
    expect(s.log.some((m) => m.includes("Dust Lands") && m.includes("feeding the cause"))).toBe(true);
  });

  test("MAXIMUM INTEGRATION: home shallow ground pays NEITHER dust nor cores", () => {
    const s = stocked();
    runAt(s, { owner: "watchers", radiationLevel: 5, risk: 5 }, "dustlands-home-1");
    expect(dustOf(s)).toBe(0);
    expect(coresOf(s)).toBe(0);
    expect(s.log.some((m) => m.includes("Dust Lands"))).toBe(false);
  });

  test("foreign shallow ground IS the Dust Lands — the sift pays off-world", () => {
    const s = stocked();
    runAt(s, { owner: "nephilim", radiationLevel: 10, risk: 10 }, "dustlands-foreign-1");
    expect(dustOf(s)).toBe(3);
  });

  test("a team that never comes home sifts nothing", () => {
    const s = stocked();
    runAt(s, { owner: "shared", radiationLevel: 10, risk: 10 }, "dustlands-lost-1", () => 0);
    expect(dustOf(s)).toBe(0);
  });

  test("the destination quotes the Dust Lands dust as a guarantee", () => {
    const s = stocked();
    const zone = { ...getZone("outer-ruins"), owner: "shared" } as Zone;
    const lines = siteYieldLines(makeT("en"), s, zone, 1);
    expect(lines.guaranteed.includes("Relic Dust 2–4 (the Dust Lands)")).toBe(true);
  });
});

describe("Post-tradability is untouched", () => {
  test("a core is listable at the Post and cancels back whole", () => {
    const s = stocked();
    (s as unknown as { colonyId?: string }).colonyId = "col-core";
    s.seasonId = "season-test";
    grantRelicCore(s, 1);
    const file = emptyMarket();
    const res = listItem(s, file, { kind: "relic-core", amount: 1, priceEmbers: 25 }, "core-list-1", NOW);
    expect(res.ok).toBe(true);
    expect(coresOf(s)).toBe(0); // escrow holds it
    const back = cancelListing(s, file, res.listing!.id, "core-cancel-1", NOW);
    expect(back.ok).toBe(true);
    sweepMarketFile(file, s.seasonId ?? "", NOW);
    settleMarket(s, file, NOW); // returns land on the settle touch, as the Post's own tests pin
    expect(coresOf(s)).toBe(1); // and it comes home whole
  });
});
