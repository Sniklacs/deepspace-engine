// LIVING SITES — the shared ecology (design/living-sites.md; owner,
// BUILD CALLED Oct 24 2026). Pins the doctrine:
//   • every slot is born holding a living site with capacity + velocity;
//   • feeding spends capacity; richness slides with remaining life;
//   • the stability read steps Sound → Thinning → Fading → Critical;
//   • exactly ONE finisher per site — the spend that crosses zero;
//   • a spent site retires (spends refuse) and new ground rises on its
//     slot — different name, same country — so the count stays whole;
//   • spend replays are idempotent (the same expedition never spends
//     twice, and its verdict never changes);
//   • NO regen: nothing in this module ever gives capacity back;
//   • retirement is the dice's work: identical histories raise
//     identical replacements (seeded from the event, steered by no one).
// Run: bun test site/src/game/living-sites.test.ts
import { describe, expect, test } from "bun:test";
import {
  applySpend,
  currentZones,
  ensureWorldSites,
  ghostLives,
  lifeFor,
  richnessFactor,
  slotIdOf,
  stabilityBand,
  RETIRED_GRACE_MS,
  SITE_CAPACITY_RUNS,
  SITE_VELOCITY_BANDS,
  type WorldSitesFile,
} from "./living-sites";
import { ZONES, getZone } from "./zones";
import { scientistYieldFactor } from "./engine";

const NOW = 1_760_000_000_000;

function born(): WorldSitesFile {
  return ensureWorldSites(null, NOW).file;
}

/** Spend a site down with standard 2-scientist runs until it retires. */
function feedToRetirement(file: WorldSitesFile, zoneId: string, tag: string): { runs: number; finishers: number } {
  let runs = 0;
  let finishers = 0;
  while (!lifeFor(file, zoneId)!.retiredAt && runs < 1000) {
    const v = applySpend(file, zoneId, `${tag}-${runs}`, 2, NOW + runs * 1000);
    expect(v).not.toBeNull();
    if (v!.finisher) finishers++;
    runs++;
  }
  return { runs, finishers };
}

describe("birth", () => {
  test("every catalog slot is born holding a living site", () => {
    const file = born();
    expect(Object.keys(file.lives).length).toBe(ZONES.length);
    expect(currentZones(file).length).toBe(ZONES.length);
    for (const z of ZONES) {
      const life = lifeFor(file, z.id)!;
      expect(life.capacityMax > 0).toBe(true);
      expect(life.capacityLeft).toBe(life.capacityMax);
      expect(life.retiredAt).toBeNull();
      expect(stabilityBand(life)).toBe("sound");
      expect(richnessFactor(life)).toBe(1.2);
    }
  });

  test("capacity is sized in standard runs by depth class", () => {
    const file = born();
    const backyard = getZone("outer-ruins");
    const life = lifeFor(file, backyard.id)!;
    const standardRun = backyard.emberYield * scientistYieldFactor(2);
    // velocity may stretch or shrink the count, but the sizing is the
    // class's run count at velocity 1 — assert within the band spread.
    const runsAtMaxVel = Math.ceil(life.capacityMax / (standardRun * 1.4));
    const runsAtMinVel = Math.ceil(life.capacityMax / (standardRun * 0.7));
    expect(runsAtMaxVel <= SITE_CAPACITY_RUNS.near).toBe(true);
    expect(runsAtMinVel >= SITE_CAPACITY_RUNS.near).toBe(true);
    expect(life.capacityMax).toBe(
      Math.round(backyard.emberYield * scientistYieldFactor(2) * SITE_CAPACITY_RUNS.near),
    );
  });

  test("velocities come only from the bands", () => {
    const file = born();
    const bandValues = SITE_VELOCITY_BANDS.map(([v]) => v);
    for (const life of Object.values(file.lives)) {
      expect(bandValues.includes(life.velocity)).toBe(true);
    }
  });

  test("ensure is idempotent — a second pass changes nothing and refills nothing", () => {
    const file = born();
    applySpend(file, "outer-ruins", "exp-a", 2, NOW);
    const leftAfterSpend = lifeFor(file, "outer-ruins")!.capacityLeft;
    const again = ensureWorldSites(file, NOW + 1000);
    expect(again.changed).toBe(false);
    expect(lifeFor(again.file, "outer-ruins")!.capacityLeft).toBe(leftAfterSpend);
  });
});

describe("the spend", () => {
  test("richness slides and the stability read steps down as capacity spends", () => {
    const file = born();
    const zone = getZone("outer-ruins");
    const life = lifeFor(file, zone.id)!;
    const seen: string[] = [stabilityBand(life)];
    let guard = 0;
    while (!life.retiredAt && guard++ < 1000) {
      applySpend(file, zone.id, `step-${guard}`, 2, NOW + guard);
      const band = stabilityBand(life);
      if (seen[seen.length - 1] !== band) seen.push(band);
      // richness is monotone non-increasing — the ground only thins.
      expect(richnessFactor(life) <= 1.2).toBe(true);
    }
    expect(seen).toEqual(["sound", "thinning", "fading", "critical", "spent"]);
    expect(richnessFactor(life)).toBe(0.6);
  });

  test("exactly one finisher — the spend that crosses zero", () => {
    const file = born();
    const { runs, finishers } = feedToRetirement(file, "outer-ruins", "fin");
    expect(finishers).toBe(1);
    expect(runs > 10).toBe(true); // days of feeding, not a couple of runs
    const life = lifeFor(file, "outer-ruins")!;
    expect(life.capacityLeft).toBe(0);
    expect(life.finisherExpeditionId!.includes("fin-")).toBe(true);
  });

  test("a replayed spend returns the recorded verdict and spends nothing twice", () => {
    const file = born();
    const zone = getZone("outer-ruins");
    const first = applySpend(file, zone.id, "exp-replay", 2, NOW)!;
    const leftAfterFirst = lifeFor(file, zone.id)!.capacityLeft;
    const replay = applySpend(file, zone.id, "exp-replay", 2, NOW + 5000)!;
    expect(replay.finisher).toBe(first.finisher);
    expect(replay.richness).toBe(first.richness);
    expect(lifeFor(file, zone.id)!.capacityLeft).toBe(leftAfterFirst);
  });

  test("spends against a retired site refuse as retired", () => {
    const file = born();
    feedToRetirement(file, "outer-ruins", "ret");
    const v = applySpend(file, "outer-ruins", "too-late", 2, NOW + 999_999)!;
    expect(v.retired).toBe(true);
    expect(v.finisher).toBe(false);
  });

  test("an unknown site id spends nothing", () => {
    const file = born();
    expect(applySpend(file, "no-such-site", "exp-x", 2, NOW)).toBeNull();
  });
});

describe("retirement and replacement", () => {
  test("new ground rises on the slot — different name, same country, count whole", () => {
    const file = born();
    const slot = getZone("outer-ruins");
    feedToRetirement(file, slot.id, "rise");
    const currents = currentZones(file);
    expect(currents.length).toBe(ZONES.length);
    const risen = currents.find((z) => slotIdOf(z.id) === slot.id)!;
    expect(risen.id === slot.id).toBe(false);
    expect(risen.name === slot.name).toBe(false);
    expect(risen.id.includes("~")).toBe(true);
    // same country: a mild backyard slot raises mild backyard ground
    expect(risen.radiationLevel < 35).toBe(true);
    const risenLife = lifeFor(file, risen.id)!;
    expect(risenLife.retiredAt).toBeNull();
    expect(risenLife.capacityLeft).toBe(risenLife.capacityMax);
    expect(stabilityBand(risenLife)).toBe("sound");
  });

  test("the retired site is a grace ghost, then gone", () => {
    const file = born();
    feedToRetirement(file, "outer-ruins", "ghost");
    const retiredAt = lifeFor(file, "outer-ruins")!.retiredAt!;
    expect(ghostLives(file, retiredAt + 60_000).length).toBe(1);
    const later = ensureWorldSites(file, retiredAt + RETIRED_GRACE_MS + 1);
    expect(ghostLives(later.file, retiredAt + RETIRED_GRACE_MS + 1).length).toBe(0);
    expect(lifeFor(later.file, "outer-ruins")).toBeNull();
    // and the slot still holds its risen site — the count stays whole.
    expect(currentZones(later.file).length).toBe(ZONES.length);
  });

  test("impartiality: identical histories raise identical replacements", () => {
    const a = born();
    const b = born();
    feedToRetirement(a, "outer-ruins", "same");
    feedToRetirement(b, "outer-ruins", "same");
    const risenA = currentZones(a).find((z) => slotIdOf(z.id) === "outer-ruins")!;
    const risenB = currentZones(b).find((z) => slotIdOf(z.id) === "outer-ruins")!;
    expect(risenA.id).toBe(risenB.id);
    expect(risenA.name).toBe(risenB.name);
    expect(risenA.emberYield).toBe(risenB.emberYield);
    expect(risenA.owner).toBe(risenB.owner);
  });

  test("a second generation can retire too — the country keeps turning over", () => {
    const file = born();
    feedToRetirement(file, "outer-ruins", "gen1");
    const gen1 = currentZones(file).find((z) => slotIdOf(z.id) === "outer-ruins")!;
    expect(gen1.id).toBe("outer-ruins~1");
    feedToRetirement(file, gen1.id, "gen2");
    const gen2 = currentZones(file).find((z) => slotIdOf(z.id) === "outer-ruins")!;
    expect(gen2.id).toBe("outer-ruins~2");
    expect(currentZones(file).length).toBe(ZONES.length);
  });
});
