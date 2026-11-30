// BUILDING ATTRIBUTES — the Now→Next reader for the twelve houses.
//
// Every value here is read from building-tiers.ts's own effect tables
// (CRADLE_TIERS, LAB_TIERS, …) and its own computed readers
// (shipOrderCap) — the same numbers tierFxLine prints in prose and the
// engine charges by. This module adds NO numbers: it only lays the
// table values out as attribute rows (game/now-next.ts) so the card
// can show NOW → NEXT with the delta spelled out, one fact per line.
import {
  ALLIANCE_HALL_TIERS,
  ARENA_TIERS,
  ARMORY_TIERS,
  BARRACKS_TIERS,
  CRADLE_TIERS,
  EXPLORATION_TIERS,
  FORGE_TIERS,
  LAB_TIERS,
  LOGISTICS_BASE_AUTO_PLAYS,
  LOGISTICS_BASE_RESPONSE_PLANS,
  LOGISTICS_TIERS,
  MAX_TIER,
  PROBE_TIERS,
  SANCTUARY_TIERS,
  SHIP_FACTORY_TIERS,
  TIER_CONFIG,
  shipOrderCap,
  type AllianceTierShape,
  type BuildingId,
} from "./building-tiers";
import { ARMORY_BUILD_SLOTS } from "./armory";
import { pairRows, type NowNextFormat, type NowNextReading, type NowNextTone } from "./now-next";

interface AttrDef {
  labelKey: string;
  label: string;
  format: NowNextFormat;
  tone: NowNextTone;
}

const A = (id: string, attr: string, label: string, format: NowNextFormat, tone: NowNextTone): AttrDef => ({
  labelKey: `tiers.attr.${id}.${attr}`,
  label,
  format,
  tone,
});

/** The attribute set per house — exactly the facts the house's fx line
 *  has always printed (building-tiers.ts tables), restructured. */
export const BUILDING_ATTR_DEFS: Record<BuildingId, AttrDef[]> = {
  cradle: [
    A("cradle", "garrison", "Garrison cap", "count", "up"),
    A("cradle", "subs", "Sub-colonies", "count", "up"),
    A("cradle", "buildTime", "Build times", "mult", "down"),
    A("cradle", "buildSlots", "Builds at once", "count", "up"),
    A("cradle", "farm", "Harvest", "mult", "up"),
  ],
  lab: [
    A("lab", "emberBurn", "Ember burn a study", "count", "cost"),
    A("lab", "researchTime", "Research time", "mult", "down"),
    A("lab", "benches", "Benches", "count", "up"),
  ],
  barracks: [
    A("barracks", "musterTime", "Muster time", "mult", "down"),
    A("barracks", "musterLines", "Muster lines a type", "count", "up"),
    A("barracks", "ordersHeld", "Orders held", "count", "up"),
  ],
  forge: [
    A("forge", "meltBonus", "Meltback (Warplate)", "count", "up"),
    A("forge", "bandLean", "Rolls lean to the band's top", "pct", "up"),
    A("forge", "topGrade", "Best grade chance", "mult", "up"),
  ],
  armory: [
    A("armory", "familyTime", "Family build time", "mult", "down"),
    A("armory", "slots", "Forge slots", "count", "up"),
    A("armory", "queueBehind", "Upgrades may queue", "bool", "up"),
  ],
  exploration: [
    A("exploration", "crews", "Expedition crews", "count", "up"),
    A("exploration", "supplyCost", "Expedition supply costs", "mult", "down"),
    A("exploration", "yieldRanges", "Site yields as ranges", "bool", "up"),
    A("exploration", "instantShortage", "Shortages built on the spot (supplies)", "count", "up"),
  ],
  logistics: [
    A("logistics", "responsePlans", "Response plans", "count", "up"),
    A("logistics", "autoPlays", "AUTO plays at once", "count", "up"),
    A("logistics", "klaxonMuster", "Klaxon muster time", "mult", "down"),
  ],
  sanctuary: [
    A("sanctuary", "beds", "Beds base", "count", "up"),
    A("sanctuary", "healTime", "Heal time", "mult", "down"),
  ],
  arena: [
    A("arena", "practiceGrade", "Practice up to grade", "count", "up"),
    A("arena", "practiceFields", "Practice fields", "count", "up"),
    A("arena", "practiceFilm", "Practice film kept", "bool", "up"),
  ],
  probes: [
    A("probes", "ready", "Probes ready", "count", "up"),
    A("probes", "sightRings", "Sight rings", "count", "up"),
    A("probes", "paired", "Paired launches", "bool", "up"),
  ],
  "alliance-hall": [
    A("alliance-hall", "kittyCap", "Kitty capacity", "count", "up"),
    A("alliance-hall", "shipQueue", "Ship queue bonus", "count", "up"),
    A("alliance-hall", "depotMuster", "Depot muster time", "mult", "down"),
    A("alliance-hall", "bandKlaxon", "Band-wide alarm", "bool", "up"),
  ],
  "ship-factory": [
    A("ship-factory", "concurrent", "Ships building at once", "count", "up"),
    A("ship-factory", "orders", "Orders accepted", "count", "up"),
    A("ship-factory", "preloaded", "Hulls launch with stores loaded", "bool", "up"),
  ],
};

/** The house's attribute values at one tier, in BUILDING_ATTR_DEFS
 *  order — the tables' own numbers, nothing recomputed differently.
 *  `alliance` is read only by the two band houses (kitty capacity and
 *  the ship-order cap read the Hall's standing, as tierFxLine does). */
export function buildingAttrValues(
  id: BuildingId,
  tier: number,
  alliance?: AllianceTierShape | null,
): (number | boolean)[] {
  const i = Math.min(MAX_TIER, Math.max(1, Math.trunc(tier))) - 1;
  switch (id) {
    case "cradle":
      return [
        CRADLE_TIERS.garrisonCap[i],
        CRADLE_TIERS.subColonies[i],
        CRADLE_TIERS.buildTimeMult[i],
        CRADLE_TIERS.buildSlots[i],
        CRADLE_TIERS.farmMult[i],
      ];
    case "lab":
      return [LAB_TIERS.emberBurn[i], LAB_TIERS.researchTimeMult[i], LAB_TIERS.benches[i]];
    case "barracks":
      return [BARRACKS_TIERS.musterTimeMult[i], BARRACKS_TIERS.musterLines[i], BARRACKS_TIERS.ordersHeld[i]];
    case "forge":
      return [
        FORGE_TIERS.meltBonusWarplate[i],
        Math.round(FORGE_TIERS.bandLean[i] * 100),
        FORGE_TIERS.topGradeMult[i],
      ];
    case "armory":
      return [
        ARMORY_TIERS.familyTimeMult[i],
        ARMORY_BUILD_SLOTS + ARMORY_TIERS.extraSlots[i],
        ARMORY_TIERS.queueBehind[i],
      ];
    case "exploration":
      return [
        EXPLORATION_TIERS.slotBonus[i],
        EXPLORATION_TIERS.supplyCostMult[i],
        EXPLORATION_TIERS.yieldRanges[i],
        EXPLORATION_TIERS.instantShortageSupplies[i],
      ];
    case "logistics":
      return [
        LOGISTICS_BASE_RESPONSE_PLANS + LOGISTICS_TIERS.extraResponsePlans[i],
        LOGISTICS_BASE_AUTO_PLAYS + LOGISTICS_TIERS.extraAutoPlays[i],
        LOGISTICS_TIERS.klaxonMusterMult[i],
      ];
    case "sanctuary":
      return [SANCTUARY_TIERS.bedsBase[i], SANCTUARY_TIERS.healTimeMult[i]];
    case "arena":
      return [ARENA_TIERS.practiceMaxGrade[i], ARENA_TIERS.practiceFields[i], ARENA_TIERS.practiceFilm[i]];
    case "probes":
      return [
        TIER_CONFIG.probeReadyBase + PROBE_TIERS.readyBonus[i],
        PROBE_TIERS.sightRings[i],
        PROBE_TIERS.paired[i],
      ];
    case "alliance-hall":
      return [
        TIER_CONFIG.kittyBaseCapacity * ALLIANCE_HALL_TIERS.kittyCapMult[i],
        ALLIANCE_HALL_TIERS.shipQueueBonus[i],
        ALLIANCE_HALL_TIERS.depotMusterMult[i],
        ALLIANCE_HALL_TIERS.bandKlaxon[i],
      ];
    case "ship-factory": {
      const shape: AllianceTierShape = alliance
        ? { ...alliance, shipyard: { level: tier } }
        : { shipyard: { level: tier } };
      return [
        TIER_CONFIG.shipBaseConcurrent + SHIP_FACTORY_TIERS.concurrentBonus[i],
        shipOrderCap(shape),
        SHIP_FACTORY_TIERS.preloadedStores[i],
      ];
    }
  }
}

/** The house's Now→Next reading at its current tier. At MAX_TIER the
 *  rows carry next = null (the honest top of the ladder). */
export function buildingNowNext(
  id: BuildingId,
  tier: number,
  alliance?: AllianceTierShape | null,
): NowNextReading {
  const t = Math.min(MAX_TIER, Math.max(1, Math.trunc(tier)));
  const now = buildingAttrValues(id, t, alliance);
  const maxed = t >= MAX_TIER;
  const next = maxed ? null : buildingAttrValues(id, t + 1, alliance);
  return { rows: pairRows(BUILDING_ATTR_DEFS[id], now, next), maxed };
}
