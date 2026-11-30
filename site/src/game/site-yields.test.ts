// SITE YIELD LINES — regression for the owner's Exploration Hall ask
// (Oct 24 2026): "a breakdown right there showing what each exploration
// was yielding… just state what its yields [are], or chance for yields."
// The line must be rendered FROM the loot tables: every expectation
// below is recomputed from the same tables/helpers the resolver pays
// with (ZONES, emberYieldNominal, FORGE_CONFIG, RELIC_CONFIG,
// ARMORY_CONFIG), so a table edit that desyncs the line fails here —
// and a helper that stops reading the tables fails here too.
import { describe, expect, test } from "bun:test";
import { makeT } from "./i18n/translate";
import { newGame, emberYieldNominal, suppliesScrapRate, MILD_SALVAGE_CHANCE } from "./engine";
import { getZone } from "./zones";
import { getRace } from "./races";
import { FORGE_CONFIG, forgeDepthTier, forgeDropChance } from "./forge";
import { RELIC_CONFIG } from "./relics";
import { ARMORY_CONFIG } from "./armory";
import { siteYieldLines } from "./site-yields";

const t = makeT("en");
const fresh = () => newGame("Yield Cradle", "draconians", 1_700_000_000_000);
const pct = (c: number) => Math.round(c * 100);

describe("siteYieldLines — the deep scientific site (quantum-facility)", () => {
  const state = fresh();
  const zone = getZone("quantum-facility");
  const lines = siteYieldLines(t, state, zone, 1);
  const race = getRace(state.race!);

  test("guaranteed: nominal embers + scrap, from the engine's own model", () => {
    const embers = Math.round(emberYieldNominal(state, zone, 1));
    expect(lines.guaranteed.includes(`~${embers} Embers`)).toBe(true);
    const scrap = Math.round(emberYieldNominal(state, zone, 1) * suppliesScrapRate(state));
    expect(lines.guaranteed.includes(`~${scrap} supplies scrap`)).toBe(true);
    // special ground: no race's territory material
    expect(lines.guaranteed.includes("material")).toBe(false);
  });

  test("chance: chipset at the race-adjusted, resolver-clamped chance", () => {
    const cc = Math.min(0.9, Math.max(0, zone.chipsetChance * race.mods.chipsetChance));
    expect(lines.chance!.includes(`Chipset ${pct(cc)}%`)).toBe(true);
    // plasma rides on the chipset find: combined chance, table band 2–5
    const plasmaPct = pct(cc * ARMORY_CONFIG.plasmaSalvageChance);
    expect(
      lines.chance!.includes(
        `Plasma ${ARMORY_CONFIG.plasmaSalvageMin}–${ARMORY_CONFIG.plasmaSalvageMax} · ${plasmaPct}%`,
      ),
    ).toBe(true);
  });

  test("chance: warplate + relic dust at the shared depth tier's table values", () => {
    const tier = forgeDepthTier(zone);
    expect(tier).toBe(2); // rad 60 — the pin: if the tier math moves, this says so
    const [wlo, whi] = FORGE_CONFIG.dropQtyByTier[tier];
    expect(lines.chance!.includes(`Warplate ${wlo}–${whi} · ${pct(forgeDropChance(tier))}%`)).toBe(
      true,
    );
    const [dlo, dhi] = RELIC_CONFIG.dustDeepQtyByTier[tier];
    expect(
      lines.chance!.includes(
        `${RELIC_CONFIG.dustName} ${dlo}–${dhi} · ${pct(RELIC_CONFIG.dustDeepChanceByTier[tier])}%`,
      ),
    ).toBe(true);
  });

  test("chance: codices labelled as the clean-return earn, resolver formula", () => {
    const codices = Math.max(1, Math.round(1 + zone.risk / 45)) + 1; // +1: deep site
    expect(lines.chance!.includes(`Clean return: +${codices} Codices`)).toBe(true);
    // special ground is nobody's foreign home: no relic pull line
    expect(lines.chance!.includes("Relic ·")).toBe(false);
  });

  test("crew size moves the quoted yield (the pad's stepper is honest)", () => {
    const two = siteYieldLines(t, state, zone, 2);
    const embers2 = Math.round(emberYieldNominal(state, zone, 2));
    expect(two.guaranteed.includes(`~${embers2} Embers`)).toBe(true);
    expect(two.guaranteed).not.toBe(lines.guaranteed);
  });
});

describe("siteYieldLines — the rim (outer-ruins) and foreign ground (observatories)", () => {
  const state = fresh();

  test("outer-ruins: embers + scrap + guaranteed Dust Lands dust; chance is the ruled core fluke + the clean-return codices", () => {
    const zone = getZone("outer-ruins");
    const lines = siteYieldLines(t, state, zone, 1);
    expect(lines.guaranteed.includes("Embers")).toBe(true);
    expect(lines.guaranteed.includes("material")).toBe(false);
    // THE DUST LANDS (owner ruling Oct 27 2026): the rim pays dust on
    // every completed run — a guarantee, quoted with the yields.
    expect(lines.guaranteed.includes("Relic Dust 2–4 (the Dust Lands)")).toBe(true);
    // The sanctified commons carry the wandering chance (owner ruling
    // Oct 27 2026: 0.01% — one in ten thousand), quoted honestly.
    expect(lines.chance).toBe("Chance Relic Core · 0.01% · Clean return: +1 Codices");
  });

  test("observatories (Grays ground, Draconian player): +1 material, salvage, relic pull", () => {
    const zone = getZone("observatories");
    const lines = siteYieldLines(t, state, zone, 1);
    expect(lines.guaranteed.includes("+1 Grays material")).toBe(true);
    // mild salvage band (rad 25): the engine's own chance constant
    expect(lines.chance!.includes(`Hazmat/Shots 1–2 · ${pct(MILD_SALVAGE_CHANCE)}%`)).toBe(true);
    // foreign ground: the whole-relic pull at the config's chance
    expect(
      lines.chance!.includes(`Relic · ${pct(RELIC_CONFIG.pullChanceExpeditionRaid)}%`),
    ).toBe(true);
    // rad 25 is below the forge depth tier: no warplate/dust lines
    expect(lines.chance!.includes("Warplate")).toBe(false);
    expect(lines.chance!.includes(RELIC_CONFIG.dustName)).toBe(false);
  });

  test("home ground (hollow-warrens for a Draconian): material yes, relic pull no", () => {
    const zone = getZone("hollow-warrens");
    const lines = siteYieldLines(t, state, zone, 1);
    expect(lines.guaranteed.includes("+1 Draconians material")).toBe(true);
    expect(lines.chance!.includes("Relic ·")).toBe(false);
  });
});
