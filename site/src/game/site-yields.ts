// SITE YIELD LINES (owner 2026-10-24): "In the Exploration Hall I thought
// we had a breakdown right there showing what each exploration was
// yielding… It doesn't have to be as detailed as the circuit detail, but
// it can just state what its yields [are], or chance for yields."
//
// ONE compact statement per site, rendered FROM the same tables and
// helpers `engine.resolveExpedition` pays out with — never hand-typed
// numbers, so the line cannot drift from the loot:
//
//   GUARANTEED (every completed run, before the ±20% loot roll and any
//   radiation/wildcard loss the pre-launch pop-up already governs):
//     · Embers — the engine's NOMINAL yield for this colony and crew
//       (`emberYieldNominal`: zone table × scientists × race × research
//       × economy × corruption), shown with the site's existing "~"
//       convention because the variance roll moves the real figure.
//     · Supplies scrap — `round(embers × suppliesScrapRate(state))`,
//       the exact formula the resolver credits.
//     · Territory material — +1 of the home race's unique material on
//       any race-owned site (the resolver adds it unconditionally).
//
//   CHANCE (each with its real, colony-applicable probability):
//     · Chipset — zone.chipsetChance × the player's race mod, clamped
//       exactly as the resolver clamps it (0..0.9).
//     · Plasma — deep chipset sites only: a chipset find then rolls
//       ARMORY_CONFIG.plasmaSalvageChance for 2–5 plasma; the line
//       states the COMBINED chance (chipset% × salvage%), labelled as
//       riding on the chipset find.
//     · Warplate / Relic Dust — the shared depth tier (forge +
//       relics tables): chance and quantity band per tier.
//     · Mild salvage — rad 20..DEEP-1: MILD_SALVAGE_CHANCE for 1–2
//       hazmat or shots.
//     · A whole Relic — foreign race ground only: RELIC_CONFIG's
//       expedition pull chance for THIS player (never on home/shared/
//       special ground — the resolver checks the same condition).
//     · Codices — NOT a roll: earned on a CLEAN return only, so the
//       line labels the condition instead of quoting a chance.
//
// The wildcard/radiation layers can still cut a real haul (a lost team
// drags out 10%) — that is the risk the launch surfaces already quote;
// this statement is the site's yield, not a promise about a bad day.
import type { GameState, Zone } from "./types";
import type { T } from "./i18n/types";
import {
  DEEP,
  MILD_SALVAGE_CHANCE,
  MILD_SALVAGE_RAD_MIN,
  emberYieldNominal,
  suppliesScrapRate,
} from "./engine";
import { getRace } from "./races";
import { lifeFor, richnessNow } from "./living-sites";
import { FORGE_CONFIG, forgeDepthTier, forgeDropChance } from "./forge";
import { RELIC_CONFIG, coreChanceFor } from "./relics";
import { ARMORY_CONFIG } from "./armory";

const pct = (chance: number) => Math.round(chance * 100);
const qtyBand = (lo: number, hi: number) => (lo === hi ? `${lo}` : `${lo}–${hi}`);

/** The two halves of a site's yield statement (chance is null when a
 *  site truly has nothing chancy — every current site earns Codices on
 *  a clean return, so in practice it is always present). */
export interface SiteYieldLines {
  guaranteed: string;
  chance: string | null;
}

export function siteYieldLines(
  t: T,
  state: GameState,
  zone: Zone,
  scientists: number,
): SiteYieldLines {
  const sci = Math.max(1, Math.trunc(scientists) || 1);
  const race = state.race ? getRace(state.race) : null;
  const tier = forgeDepthTier(zone);

  // ---- guaranteed ----
  const guaranteed: string[] = [];
  // LIVING SITES (owner Oct 24 2026): the line reads the site's CURRENT
  // truth — the nominal tables scaled by the ground's remaining-life
  // richness, the same factor resolveExpedition pays a run launched
  // right now — the remaining-life factor riding its FLUCTUATION
  // cycle (Site Build Phase 5, living-sites richnessNow: one read for
  // quote, spend, bench and machine alike). Full ground quotes rich,
  // dying ground quotes thin; the line never quotes a stale flat
  // number. No ecology attached (tests, pre-build saves) = neutral.
  const embersNominal = emberYieldNominal(state, zone, sci) * richnessNow(lifeFor(state.siteEcology, zone.id), zone.id, Date.now());
  guaranteed.push(t("play.zones.embers", "~{n} Embers", { n: Math.round(embersNominal) }));
  const scrap = Math.round(embersNominal * suppliesScrapRate(state));
  if (scrap > 0) {
    guaranteed.push(t("play.zones.yieldSupplies", "~{n} supplies scrap", { n: scrap }));
  }
  const ownerRace =
    zone.owner !== "shared" && zone.owner !== "special" ? getRace(zone.owner) : null;
  if (ownerRace) {
    guaranteed.push(
      t("play.zones.yieldMaterial", "+1 {race} material", {
        race: ownerRace.name.replace("The ", ""),
      }),
    );
  }
  // THE DUST LANDS (owner naming + ruling 2026-10-27): depth tier 0 on
  // FOREIGN ground is the sanctified outer land, and it pays Relic Dust
  // on EVERY completed run — quoted here as what it is, a guarantee,
  // not a chance. Home ground quotes no dust line at all (MAXIMUM
  // INTEGRATION: home pays neither dust nor cores).
  if (tier === 0 && state.race && zone.owner !== state.race) {
    const [lo, hi] = RELIC_CONFIG.dustLandsQtyByRun;
    guaranteed.push(
      t("play.zones.yieldDustLands", "{name} {qty} (the Dust Lands)", {
        name: RELIC_CONFIG.dustName,
        qty: qtyBand(lo, hi),
      }),
    );
  }

  // ---- chance ----
  const chance: string[] = [];
  const chipsetChance = Math.min(
    0.9,
    Math.max(0, zone.chipsetChance * (race ? race.mods.chipsetChance : 1)),
  );
  if (chipsetChance > 0) {
    chance.push(t("play.zones.chipset", "Chipset {pct}%", { pct: pct(chipsetChance) }));
    if (zone.radiationLevel >= DEEP) {
      chance.push(
        t("play.zones.yieldPlasma", "Plasma {qty} · {pct}% (on a chipset find)", {
          qty: qtyBand(ARMORY_CONFIG.plasmaSalvageMin, ARMORY_CONFIG.plasmaSalvageMax),
          pct: pct(chipsetChance * ARMORY_CONFIG.plasmaSalvageChance),
        }),
      );
    }
  }
  if (
    zone.radiationLevel >= MILD_SALVAGE_RAD_MIN &&
    zone.radiationLevel < DEEP
  ) {
    chance.push(
      t("play.zones.yieldSalvage", "Hazmat/Shots 1–2 · {pct}%", {
        pct: pct(MILD_SALVAGE_CHANCE),
      }),
    );
  }
  if (tier > 0) {
    const [wlo, whi] = FORGE_CONFIG.dropQtyByTier[tier] ?? [0, 0];
    chance.push(
      t("play.zones.yieldWarplate", "Warplate {qty} · {pct}%", {
        qty: qtyBand(wlo, whi),
        pct: pct(forgeDropChance(tier)),
      }),
    );
    const [dlo, dhi] = RELIC_CONFIG.dustDeepQtyByTier[tier] ?? [0, 0];
    chance.push(
      t("play.zones.yieldDust", "{name} {qty} · {pct}%", {
        name: RELIC_CONFIG.dustName,
        qty: qtyBand(dlo, dhi),
        pct: pct(RELIC_CONFIG.dustDeepChanceByTier[tier] ?? 0),
      }),
    );
  }
  if (ownerRace && state.race && zone.owner !== state.race) {
    chance.push(
      t("play.zones.yieldRelic", "Relic · {pct}%", {
        pct: pct(RELIC_CONFIG.pullChanceExpeditionRaid),
      }),
    );
  }
  // RELIC CORES (gradient ruling 2026-10-27): the destination states its
  // true core chance — nothing on home ground (no line at all), the
  // wandering chance on the commons, the real faucet in lawless country.
  // Sub-1% chances print exact decimals — the ruled fluke is 0.01%, and
  // a whole-percent rounding would print it as 0% or inflate it a
  // hundredfold; neither lie is allowed on the line.
  const coreChance = coreChanceFor(zone, tier, state.race);
  if (coreChance > 0) {
    chance.push(
      t("play.zones.yieldCore", "Relic Core · {pct}%", {
        pct: coreChance < 0.01 ? Math.round(coreChance * 10000) / 100 : pct(coreChance),
      }),
    );
  }
  // Codices are earned on a clean return (no radiation hit, no wildcard),
  // never rolled as loot — the resolver's own formula, condition labelled.
  const codices =
    (Math.max(1, Math.round(1 + zone.risk / 45)) + (zone.radiationLevel >= DEEP ? 1 : 0)) * 2;
  chance.push(t("play.zones.yieldCodices", "Clean return: +{n} Codices", { n: codices }));

  return {
    guaranteed: `${t("play.zones.yieldGuaranteed", "Yields")} ${guaranteed.join(" · ")}`,
    chance:
      chance.length > 0
        ? `${t("play.zones.yieldChance", "Chance")} ${chance.join(" · ")}`
        : null,
  };
}
