// Client-side helpers exposing engine-derived values for display.
// engine.ts is pure (no node imports) so it is safe to import on the client.
import type { DomainId, GameState, Leader, Zone } from "./types";
import type { CraftKind } from "./engine";
import {
  suppliesPerMinute,
  suppliesCostForZone,
  maxConcurrentExpeditionsState,
  rungEntryDemand,
  rungEntryDemandInIncomeDays,
  energyCapacity,
  energyDrawForZone,
  ordnanceUnitsForZone,
  ORDNANCE_SUPPLIES_PER_UNIT,
  ORDNANCE_EMBERS_PER_UNIT,
  RUNG_ENTRY_R,
  studyDurationMs,
  studyDurationForBurn,
  studyEmberCost,
  studyInsightGranted,
  STUDY_BATCH_MAX,
  insightFor,
  deployCost,
  domainAtMaxLevel,
  scientistCapacity,
  isDeepZone,
  deepSiteSuitNeed,
  requiredGear,
  convoyNeeds,
  lossPct,
  baseMaxLoss,
  hasStepOutGear,
  gasNeed,
  batteryNeed,
  skmechNeed,
  protectionIndex,
  hasTech,
  techAvailable,
  techInProgress,
  researchDurationMs as researchDur,
  specialtyAligns,
  specialtyBoostLine,
  leaderSlots,
  craftCost,
  marshalCombatMult,
  marshalProtectionMult,
  quartermasterEconomyMult,
  quartermasterCraftMult,
} from "./engine";
import {
  xpToNextLevel,
  levelProgress,
  xpForLevel,
  leaderLevel,
  xpDayKey,
  DAILY_XP_CAP,
  SPECIALIZATION_MILESTONE,
  SPECIALIZATIONS,
  type Specialization,
} from "./leader-xp";
import { runTimerMs } from "./zones";
import { weaponCost } from "./armory";
import { getTech } from "./research";
import { SPECIALTY_LABEL } from "./research";
import type { T } from "./i18n/types";
import { keyifySegment } from "./i18n/keyify";
import { REVELATION_TREE, getRevelation } from "./research";
import { ARMORY_TREE, getArmoryTech } from "./research";
import { MUSTER_TIER_TREE, getMusterTech, isMusterTech } from "./research";
import { DEFENSE_SYSTEMS_TREE, getDefenseTech, isDefenseTech, defenseSystemsLevel } from "./research";
import { turretCapForLevel, turretKindsForLevel } from "./defense-systems";
import { isSatelliteTech, parseSatelliteTech } from "./satellites";
import {
  isRevelationId,
  hasRevelation,
  revelationAvailable,
  revelationInProgress,
  revelationDurationMs as revDur,
  visibleRevelations,
  isArmoryTech,
  armoryTechAvailable,
  armoryTechInProgress,
  armoryResearchDurationMs as armoryDur,
  armoryFamilyState,
  musterTechAvailable,
  musterTechInProgress,
  defenseTechAvailable,
  defenseTechInProgress,
  satelliteTechAvailable,
  satelliteTechInProgress,
} from "./engine";

/** THE BILL — a run's full launch price, itemized exactly the way
 *  `launchExpedition` charges it: operations (gear & crew) + the rung's own
 *  entry demand + ordnance (supplies AND Embers), plus the energy draw.
 *  Owner report 2026-10-16: a Hollow Warrens launch silently took ~6,000 📦
 *  because every launch surface quoted the operations cost alone while the
 *  demand — the bulk on deep rungs — appeared only inside the engine's
 *  insufficient-funds refusal. Every surface that asks a player to commit
 *  now quotes THIS bill, never a partial price. Disclosure only: the
 *  numbers are the engine's own, unchanged. */
export interface ExpeditionBill {
  operations: number;
  demand: number;
  /** the demand's pricing multiple (RUNG_ENTRY_R — the rung's own timer × R). */
  demandMultiple: number;
  /** the demand expressed in days of the colony's supplies income. */
  demandIncomeDays: number;
  ordnanceSupplies: number;
  ordnanceEmbers: number;
  energyDraw: number;
  totalSupplies: number;
  heldSupplies: number;
  afterSupplies: number;
  affordable: boolean;
}

export function expeditionBill(state: GameState, zone: Zone): ExpeditionBill {
  const operations = suppliesCostForZone(state, zone);
  const demand = rungEntryDemand(state, zone);
  const ordUnits = ordnanceUnitsForZone(zone.id);
  const ordnanceSupplies = ordUnits * ORDNANCE_SUPPLIES_PER_UNIT;
  const totalSupplies = operations + demand + ordnanceSupplies;
  const heldSupplies = Math.floor(state.resources.supplies);
  return {
    operations,
    demand,
    demandMultiple: RUNG_ENTRY_R,
    demandIncomeDays: rungEntryDemandInIncomeDays(zone),
    ordnanceSupplies,
    ordnanceEmbers: ordUnits * ORDNANCE_EMBERS_PER_UNIT,
    energyDraw: energyDrawForZone(zone.id),
    totalSupplies,
    heldSupplies,
    afterSupplies: heldSupplies - totalSupplies,
    affordable: state.resources.supplies >= totalSupplies,
  };
}

/** THE LEDGER RULE (owner, 2026-10-16): before ANY action, the player sees
 *  at the point of the tap what they HOLD, what it COSTS, and what REMAINS.
 *  These helpers are the one computation behind the Lab's ledger lines — the
 *  same disclosure pattern as THE BILL for expedition launches. Disclosure
 *  only: every number is the engine's own, unchanged. */
export interface SpendLedger {
  held: number;
  cost: number;
  /** held − cost (negative when the tap cannot be afforded). */
  after: number;
  affordable: boolean;
}

export function spendLedger(held: number, cost: number): SpendLedger {
  return { held, cost, after: held - cost, affordable: held >= cost };
}

/** The 📜 Codices ledger for a research node priced at `cost`. */
export function codicesLedger(state: GameState, cost: number): SpendLedger {
  return spendLedger(state.codices, cost);
}

export interface StudyLedger extends SpendLedger {
  kind: "ember" | "chipset";
  /** whether beginning the study CONSUMES the resource. An Ember study
   *  burns its batch (the tier's burn, or the player's chosen batch up
   *  to 100). A Chipset study does NOT consume:
   *  `beginStudy` requires one Chipset in hand and deducts nothing (a filed
   *  engine defect, priced around by the valuation). The ledger states the
   *  truth the engine will actually do. */
  consumes: boolean;
}

export function studyLedger(state: GameState, kind: "ember" | "chipset", burn?: number): StudyLedger {
  if (kind === "ember") {
    const held = Math.floor(state.resources.embers);
    // BUILDING TIERS (§5): the burn is the Lab tier's throughput
    // (2 → 4 → 6 → 10 → 14) — the engine's studyEmberCost is the
    // one source, so the Ledger always matches the charge.
    // LAB BATCH BURN (owner Nov 19 2026): with a batch chosen, the
    // ledger prices THAT batch — the same number beginStudy charges.
    return { kind, ...spendLedger(held, burn ?? studyEmberCost(state)), consumes: true };
  }
  const held = state.resources.chipsets;
  return { kind, held, cost: 1, after: held, affordable: held >= 1, consumes: false };
}

/** A researching job's progress, clamped the way every research surface
 *  renders it. The ONE computation, deliberately independent of any leader
 *  lookup: a job whose leader record no longer resolves still runs, and its
 *  progress still shows (owner 2026-10-16 — the dead-button bar). */
export function researchProgress(
  job: { startedAt: number; durationMs: number },
  now: number,
): { pct: number; remainingMs: number } {
  const pct =
    job.durationMs > 0
      ? Math.min(100, Math.max(0, Math.floor(((now - job.startedAt) / job.durationMs) * 100)))
      : 100;
  return { pct, remainingMs: Math.max(0, job.startedAt + job.durationMs - now) };
}

/** A program deploy's progress (owner 2026-10-17: the Lab showed NOTHING
 *  while a deploy ran — the bar existed only on the Cradle overview). The
 *  effective finish is the engine's own convention (time-tokens.ts, the
 *  Cradle TimerRow): startedAt + durationMs − timeTokenMs already applied.
 *  Percent is measured against the full duration, the same arithmetic the
 *  overview's TimerRow draws, so Lab and Cradle never disagree. */
export function deployProgress(
  job: { startedAt: number; durationMs: number; timeTokenMs?: number },
  now: number,
): { pct: number; remainingMs: number } {
  const finish = job.startedAt + job.durationMs - (job.timeTokenMs ?? 0);
  const remainingMs = Math.max(0, finish - now);
  const pct =
    job.durationMs > 0
      ? Math.min(100, Math.max(0, Math.floor(((job.durationMs - remainingMs) / job.durationMs) * 100)))
      : 100;
  return { pct, remainingMs };
}

/** A launch refusal, in the engine's own refusal order — the FIRST gate
 *  `launchExpedition` would trip. `null` reason = the run can go. */
export type ExpeditionRefusal =
  | "noRace"
  | "slots"
  | "supplies"
  | "embers"
  | "energy"
  | "stepOut"
  | "fuel"
  | "battery"
  | "mechanics";

export interface ExpeditionEligibility {
  /** True when every hard gate passes — the server will accept the launch
   *  (deep zones still detour through the risk confirmation, see below). */
  ok: boolean;
  /** The first refusal, mirroring launchExpedition's check order. */
  reason: ExpeditionRefusal | null;
  /** The numbers behind the refusal, for the plain-words line. */
  need: number;
  have: number;
  /** The full bill for this run (expeditionBill) — always computed. */
  bill: ExpeditionBill;
  /** Deep radiation: launching detours through the pre-launch risk
   *  pop-up (the RiskModal-with-bill), exactly as the hangar flow does. */
  needsRiskConfirm: boolean;
  /** Field slots in use / the colony's cap (the "slots" line). */
  activeCount: number;
  maxSlots: number;
}

/**
 * EXPEDITION ELIGIBILITY — can this colony explore this site NOW, and if
 * not, why not, in the engine's own terms (owner 2026-10-16, REDUNDANCY
 * BY DESIGN: every surface where a site appears must answer this in
 * place, not send the player to the hangar to find out). Mirrors
 * `launchExpedition`'s refusal order gate for gate — race, field slots,
 * the full bill in supplies, ordnance Embers, the energy pool, Tier 0
 * stepping-out gear, then the convoy stores (fuel / battery / mechanics,
 * with the same researched-tech easings the engine applies). Disclosure
 * only: nothing here changes a price or a rule.
 */
export function expeditionEligibility(state: GameState, zone: Zone): ExpeditionEligibility {
  const activeCount = state.expeditions.filter((e) => e.status === "out").length;
  const maxSlots = maxConcurrentExpeditionsState(state);
  const base: ExpeditionEligibility = {
    ok: false,
    reason: null,
    need: 0,
    have: 0,
    // A race-less state cannot be priced at all (suppliesCostForZone reads
    // the race's own modifiers — the ENGINE checks race before it ever
    // prices, and so must the mirror): the noRace refusal carries a zeroed
    // bill rather than a crash. Caught by launch-pad.test.ts.
    bill: {
      operations: 0,
      demand: 0,
      demandMultiple: RUNG_ENTRY_R,
      demandIncomeDays: rungEntryDemandInIncomeDays(zone),
      ordnanceSupplies: 0,
      ordnanceEmbers: 0,
      energyDraw: energyDrawForZone(zone.id),
      totalSupplies: 0,
      heldSupplies: Math.floor(state.resources.supplies),
      afterSupplies: Math.floor(state.resources.supplies),
      affordable: false,
    },
    needsRiskConfirm: isDeepZone(zone.radiationLevel),
    activeCount,
    maxSlots,
  };
  const refuse = (reason: ExpeditionRefusal, need: number, have: number): ExpeditionEligibility => ({
    ...base,
    reason,
    need,
    have,
  });
  if (!state.race) return refuse("noRace", 0, 0);
  const bill = expeditionBill(state, zone);
  base.bill = bill;
  if (activeCount >= maxSlots) return refuse("slots", maxSlots, activeCount);
  if (state.resources.supplies < bill.totalSupplies) {
    return refuse("supplies", bill.totalSupplies, Math.floor(state.resources.supplies));
  }
  if (bill.ordnanceEmbers > 0 && state.resources.embers < bill.ordnanceEmbers) {
    return refuse("embers", bill.ordnanceEmbers, Math.floor(state.resources.embers));
  }
  const energyHeld = state.energy ?? energyCapacity(state);
  if (energyHeld < bill.energyDraw) return refuse("energy", bill.energyDraw, Math.floor(energyHeld));
  if (!hasStepOutGear(state)) return refuse("stepOut", 0, 0);
  const gNeed = Math.ceil(gasNeed(zone) * (hasTech(state, "l1") ? 0.5 : 1));
  if (state.resources.gas < gNeed) return refuse("fuel", gNeed, state.resources.gas);
  const bNeed = Math.ceil(
    batteryNeed(zone) * (hasTech(state, "i3") ? 0.5 : 1) * (hasTech(state, "l2") ? 0.6 : 1),
  );
  if (state.resources.battery < bNeed) return refuse("battery", bNeed, state.resources.battery);
  const sNeed = Math.ceil(skmechNeed(zone) * (hasTech(state, "i2") ? 0.5 : 1));
  if (state.resources.skmech < sNeed) return refuse("mechanics", sNeed, state.resources.skmech);
  return { ...base, ok: true };
}

/** The refusals whose remedy is the Workshop bench: the missing thing
 *  is bench-made (Tier-0 kits, convoy fuel / battery / mechanics).
 *  Raw supplies are NOT bench-made — their remedy is the store (or
 *  income), a different door. */
export const EXPEDITION_BENCH_REASONS: ReadonlySet<ExpeditionRefusal> = new Set(["stepOut", "fuel", "battery", "mechanics"]);

/** THE REFUSAL, IN PLAIN WORDS — one wording for every surface that
 *  states why a run cannot go (the launch pad, the Operations Room's
 *  launch face, the site-box shortage pop-up). Moved here from
 *  SiteLaunchPad (Nov 25 2026) so the pop-up speaks the pad's exact
 *  words instead of growing a second dialect; SiteLaunchPad re-exports
 *  it as padReasonLine for its standing importers. */
export function expeditionReasonLine(
  t: T,
  reason: ExpeditionRefusal,
  need: number,
  have: number,
  active: number,
  max: number,
): string {
  switch (reason) {
    case "noRace":
      return t("pad.reason.noRace", "Choose a race first — no colony, no expeditions.");
    case "slots":
      return t("pad.reason.slots", "All field teams are out ({active}/{max} exploring). Deploy Logistics AI for more slots.", { active, max });
    case "supplies":
      return t("pad.reason.supplies", "Not enough supplies — this run needs {need} 📦, you hold {have} 📦.", { need: need.toLocaleString(), have: have.toLocaleString() });
    case "embers":
      return t("pad.reason.embers", "The ordnance this rung needs costs {need} 🧯 Embers — you hold {have} 🧯.", { need, have });
    case "energy":
      return t("pad.reason.energy", "Not enough energy — this run draws {need} ⚡ and the pool holds {have}. It refills daily.", { need, have });
    case "stepOut":
      return t("pad.reason.stepOut", "The Cradle hasn't stepped out yet — forge a Medical kit, a Mechanics kit and an Armor kit in the Workshop before any team leaves.");
    case "fuel":
      return t("pad.reason.fuel", "The convoy can't carry that run far enough with what's in the depot — pack more vehicle fuel ({have}/{need} ⛽).", { have, need });
    case "battery":
      return t("pad.reason.battery", "The engines won't run silent out there with what's charged — pack more battery packs ({have}/{need} 🔋).", { have, need });
    case "mechanics":
      return t("pad.reason.mechanics", "The machinery out there outranks your mechanics — forge Skilled Mechanics first ({have}/{need} 👷).", { have, need });
  }
}

/** One bench-made shortfall for a planned run: the Workshop craft kind
 *  and how many more the colony needs. */
export interface BenchShort {
  kind: CraftKind;
  short: number;
}

/**
 * THE BENCH SHORTFALLS — everything the Workshop bench makes that this
 * run is short of, in walking order: the Tier-0 step-out kits (they gate
 * fielding ANY team), the radiation gear (requiredGear — the RiskModal's
 * own table), then the convoy stores (convoyNeeds, with the same tech
 * easings eligibility applies). Supplies, Embers and energy are NOT
 * bench-made and never appear here. This is the one computation behind
 * every "what do I need to build?" answer: the pad's Prepare walk, the
 * hangar's prepare flash, and the trip brief's bench line all read it,
 * so the words a player is sent to the bench with can never disagree
 * with the gates that refused him. Disclosure only.
 */
export function expeditionBenchShorts(state: GameState, zone: Zone, scientists: number): BenchShort[] {
  const r = state.resources;
  const out: BenchShort[] = [];
  const push = (kind: CraftKind, have: number, need: number) => {
    if (need > have) out.push({ kind, short: need - Math.floor(have) });
  };
  if (!hasStepOutGear(state)) {
    push("medkit", r.medkit, 1);
    push("mechkit", r.mechkit, 1);
    push("armorkit", r.armorkit, 1);
  }
  const gear = requiredGear(zone, scientists);
  push("hazmat", r.hazmat, gear.hazmat);
  push("shots", r.shots, gear.shots);
  push("alloy", r.alloys, gear.alloys);
  const convoy = convoyNeeds(state, zone);
  push("gas", r.gas, convoy.gas);
  push("battery", r.battery, convoy.battery);
  push("skmech", r.skmech, convoy.skmech);
  return out;
}

/** THE DEEP-SITE SUIT GATE — how many hazmat suits a deep site's
 *  hangar lock is short: the suit set a recon team needs standing in
 *  colony stores (deepSiteSuitNeed), against what's held. Zero for
 *  mild ground and for a deep site whose set is complete. Launch
 *  eligibility never counts the suits (an under-geared run is legal
 *  and pays in radiation) — this gate is the HANGAR's, and it is the
 *  one count behind the locked boxes' ledgers and the commit flow's
 *  build-the-missing-suits door, so the two can never disagree about
 *  why the site is shut or what opens it. */
export function expeditionDeepSuitShort(state: GameState, zone: Zone): number {
  if (!isDeepZone(zone.radiationLevel)) return 0;
  return Math.max(0, deepSiteSuitNeed(zone) - Math.floor(state.resources.hazmat));
}

/** THE BLOCKING BENCH CRAFTS — the bench-made items whose absence is
 *  the CURRENT first refusal (the build half of BUILD-AND-COMMIT):
 *  step-out kits for the stepOut gate, convoy stores for the fuel /
 *  battery / mechanics gates. Radiation gear (hazmat/shots/alloy)
 *  never gates a launch — an under-geared run is allowed and pays in
 *  radiation — so it is never force-built here. Supplies, Embers,
 *  energy and field slots are not bench-made: no crafts. */
export function expeditionBlockingBenchCrafts(state: GameState, zone: Zone, scientists: number): BenchShort[] {
  const elig = expeditionEligibility(state, zone);
  if (elig.ok || !elig.reason) return [];
  const kinds: CraftKind[] =
    elig.reason === "stepOut" ? ["medkit", "mechkit", "armorkit"]
    : elig.reason === "fuel" ? ["gas"]
    : elig.reason === "battery" ? ["battery"]
    : elig.reason === "mechanics" ? ["skmech"]
    : [];
  if (kinds.length === 0) return [];
  return expeditionBenchShorts(state, zone, scientists).filter((s) => kinds.includes(s.kind));
}

/** A bench craft kind's player-facing label (the gear/kit names every
 *  surface already uses), resolved at render time like domainEffectT. */
export function benchShortLabel(t: T, kind: CraftKind): string {
  switch (kind) {
    case "medkit": return t("play.exp.kitMedical", "Medical kit");
    case "mechkit": return t("play.exp.kitMech", "Mechanics kit");
    case "armorkit": return t("play.exp.kitArmor", "Armor kit");
    case "hazmat": return t("play.gear.hazmatLabel", "Hazmat suits");
    case "shots": return t("play.gear.shotsLabel", "Radiation shots");
    case "alloy": return t("play.gear.alloyArmedLabel", "Alloy-armed diggers");
    case "gas": return t("play.gear.fuelLabel", "Vehicle fuel");
    case "battery": return t("play.gear.batteryLabel", "Battery packs");
    case "skmech": return t("play.gear.skmechLabel", "Skilled mechanics");
  }
}

/** The shortfall list as one line of items — "Alloy-armed diggers ×2 ·
 *  Radiation shots ×1" — for remedy lines and flashes. */
export function benchShortItems(t: T, shorts: BenchShort[]): string {
  return shorts.map((s) => `${benchShortLabel(t, s.kind)} ×${s.short}`).join(" · ");
}

export const engineHelpers = {
  suppliesPerMinute,
  spendLedger(held: number, cost: number) {
    return spendLedger(held, cost);
  },
  codicesLedger(state: GameState, cost: number) {
    return codicesLedger(state, cost);
  },
  studyLedger(state: GameState, kind: "ember" | "chipset", burn?: number) {
    return studyLedger(state, kind, burn);
  },
  /** LAB BATCH BURN (owner Nov 19 2026): the picker's numbers, all read
   *  from the engine — the tier's base burn (the minimum batch), the
   *  batch ceiling, and for any chosen batch its real duration and its
   *  expected yield, so the card's TIME and YIELD lines are the same
   *  numbers the engine will keep. */
  studyBaseBurn(state: GameState) {
    return studyEmberCost(state);
  },
  studyBatchMax() {
    return STUDY_BATCH_MAX;
  },
  studySecsForBurn(state: GameState, burn: number) {
    return Math.round(studyDurationForBurn(state, burn) / 1000);
  },
  studyYieldForBurn(state: GameState, burn: number) {
    return studyInsightGranted(state, "ember", burn);
  },
  researchProgress(job: { startedAt: number; durationMs: number }, now: number) {
    return researchProgress(job, now);
  },
  deployProgress(job: { startedAt: number; durationMs: number; timeTokenMs?: number }, now: number) {
    return deployProgress(job, now);
  },
  studySecs(state: GameState, kind: "ember" | "chipset") {
    return Math.round(studyDurationMs(state, kind) / 1000);
  },
  insightFor,
  deployCost,
  // ONE source for "can this domain advance?" (game-ui-shell-spec §11.1): the
  // Lab's Deploy button, the Cradle plate's ready dot, the advance bar and the
  // nav's Lab badge all read this. No new state, no second rule.
  domainAffordable(state: GameState, domain: DomainId): boolean {
    // A topped-out line is not "affordable" — it is FINISHED. Reading the cap
    // here means the Lab button, the Cradle plate's ready dot, the advance bar
    // and the nav's Lab badge all stop offering an advance the server refuses.
    if (domainAtMaxLevel(state, domain)) return false;
    const cost = deployCost(state, domain);
    return state.resources.embers >= cost.embers && state.insight >= cost.insight;
  },
  // The cap itself, for the surfaces that must SAY so rather than show a price.
  domainAtMax(state: GameState, domain: DomainId): boolean {
    return domainAtMaxLevel(state, domain);
  },
  // The advance shortfall in the owner's ledger form (Nov 3 2026): one
  // segment per purse that is actually short — "Embers NEED n · HAVE n ·
  // SHORT n" — shared by the Cradle advance bar and the slot sheet so the
  // two surfaces can never disagree about what is missing. `null` when the
  // stores cover the advance (nothing is short). HAVE reads floored: the
  // gate compares raw balances, and a fraction of an Ember buys nothing, so
  // NEED − HAVE = SHORT exactly as printed.
  advanceShortfall(t: T, state: GameState, domain: DomainId): string | null {
    const cost = deployCost(state, domain);
    const parts: string[] = [];
    const haveEmbers = Math.floor(state.resources.embers);
    if (haveEmbers < cost.embers) {
      parts.push(
        t("cradle.advanceShortEmbers", {
          need: cost.embers.toLocaleString(),
          have: haveEmbers.toLocaleString(),
          short: (cost.embers - haveEmbers).toLocaleString(),
        }),
      );
    }
    const haveInsight = Math.floor(state.insight);
    if (haveInsight < cost.insight) {
      parts.push(
        t("cradle.advanceShortInsight", {
          need: cost.insight.toLocaleString(),
          have: haveInsight.toLocaleString(),
          short: (cost.insight - haveInsight).toLocaleString(),
        }),
      );
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  },
  // ONE source for "can this family be built/upgraded?" (§11.1, same reason):
  // the Armory's Build/Upgrade button and the nav's Armory badge share it.
  armoryFamilyAffordable(state: GameState, familyId: string): boolean {
    const { tier } = armoryFamilyState(state, familyId);
    if (tier >= 4) return false;
    const cost = weaponCost(Math.min(4, tier + 1) as 1 | 2 | 3 | 4);
    const r = state.resources;
    return (
      r.supplies >= cost.supplies && r.embers >= cost.embers &&
      r.gas >= cost.fuel && r.plasma >= cost.plasma
    );
  },
  scientistCap(state: GameState) {
    return scientistCapacity(state);
  },
  studying(state: GameState) {
    return state.studies.filter((s) => s.status === "studying");
  },
  suppliesCost(state: GameState, zone: Zone) {
    return suppliesCostForZone(state, zone);
  },
  /** RE-TIME: the rung's own demand and the run's total supplies price — the
   *  client must never quote the operations cost alone, or the launch button
   *  reads affordable on a run the server will refuse. */
  rungDemand(state: GameState, zone: Zone) {
    return rungEntryDemand(state, zone);
  },
  runPrice(state: GameState, zone: Zone) {
    return suppliesCostForZone(state, zone) + rungEntryDemand(state, zone) + ordnanceUnitsForZone(zone.id) * ORDNANCE_SUPPLIES_PER_UNIT;
  },
  /** THE BILL, itemized — see `expeditionBill`. Its totalSupplies IS runPrice. */
  runBill(state: GameState, zone: Zone) {
    return expeditionBill(state, zone);
  },
  /** REDUNDANCY BY DESIGN: can this site be explored NOW — and if not,
   *  the engine's own first refusal. See `expeditionEligibility`. */
  eligibility(state: GameState, zone: Zone) {
    return expeditionEligibility(state, zone);
  },
  /** THE BENCH SHORTFALLS: what the Workshop makes that this run lacks.
   *  See `expeditionBenchShorts`. */
  benchShorts(state: GameState, zone: Zone, scientists: number) {
    return expeditionBenchShorts(state, zone, scientists);
  },
  /** THE BLOCKING BENCH CRAFTS: the bench items behind the current
   *  first refusal — what BUILD-AND-COMMIT builds. See
   *  `expeditionBlockingBenchCrafts`. */
  blockingBenchCrafts(state: GameState, zone: Zone, scientists: number) {
    return expeditionBlockingBenchCrafts(state, zone, scientists);
  },
  /** RE-TIME: the energy pool, charges held vs capacity per day. */
  energy(state: GameState) {
    const cap = energyCapacity(state);
    return { charges: Math.min(cap, state.energy ?? cap), capacity: cap };
  },
  energyDraw(_state: GameState, zone: Zone) {
    return energyDrawForZone(zone.id);
  },
  /** RE-TIME: the rung's own timer and its demand as a multiple of daily income. */
  rung(_state: GameState, zone: Zone) {
    return { timerMs: runTimerMs(zone), demandIncomeDays: rungEntryDemandInIncomeDays(zone) };
  },
  stepOut(state: GameState) {
    return hasStepOutGear(state);
  },
  fuel(state: GameState, zone: Zone) {
    return { gas: gasNeed(zone), battery: batteryNeed(zone), skmech: skmechNeed(zone) };
  },
  protection(state: GameState, zone: Zone, scientists: number) {
    return Math.round(protectionIndex(state, zone, scientists) * 100);
  },
  // Research tree / leaders display helpers (knowledge track).
  hasTech(state: GameState, id: string) { return hasTech(state, id); },
  techAvailable(state: GameState, techId: string) { return techAvailable(state, techId); },
  techInProgress(state: GameState, techId: string) { return techInProgress(state, techId); },
  researching(state: GameState) { return state.researchJobs.filter((j) => j.status === "researching"); },
  techName(techId: string) {
    if (isRevelationId(techId)) return getRevelation(techId).name;
    if (isArmoryTech(techId)) return getArmoryTech(techId).name;
    if (isMusterTech(techId)) return getMusterTech(techId).name;
    if (isDefenseTech(techId)) return getDefenseTech(techId).name;
    if (isSatelliteTech(techId)) {
      const p = parseSatelliteTech(techId)!;
      return `🛰️ ${p.nodeId} satellite — stage ${p.stage}`;
    }
    return getTech(techId).name;
  },
  researchSecs(state: GameState, techId: string, leader: Leader) {
    return Math.round(researchDur(state, techId, leader) / 1000);
  },
  aligns(leader: Leader, techId: string) { return specialtyAligns(leader, techId); },
  boostLine(leader: Leader) { return specialtyBoostLine(leader); },
  specialtyLabel(leader: Leader) { return SPECIALTY_LABEL[leader.specialty]; },
  leaderSlots(state: GameState) { return leaderSlots(state); },
  // ---- Hidden revelation chain (Lab glyph row; public state only — the client
  // never sees raw counters, only the visible ids the server chose to ship) ----
  revelationTree: REVELATION_TREE,
  revelationName(revId: string) { return getRevelation(revId).name; },
  isRevelation(techId: string) { return isRevelationId(techId); },
  hasRevelation(state: GameState, revId: string) { return hasRevelation(state, revId); },
  revelationAvailable(state: GameState, revId: string) { return revelationAvailable(state, revId); },
  revelationInProgress(state: GameState, revId: string) { return revelationInProgress(state, revId); },
  visibleRevelations(state: GameState) { return visibleRevelations(state); },
  revelationSecs(state: GameState, revId: string, leader: Leader) {
    return Math.round(revDur(state, revId, leader) / 1000);
  },
  // ---- V6 Armory research line (Lab tree + Armory tab surfaces) ----
  armoryTree: ARMORY_TREE,
  isArmory(techId: string) { return isArmoryTech(techId); },
  armoryName(techId: string) { return getArmoryTech(techId).name; },
  armoryAvailable(state: GameState, techId: string) { return armoryTechAvailable(state, techId); },
  armoryInProgress(state: GameState, techId: string) { return armoryTechInProgress(state, techId); },
  // ---- Muster tier line (Lab tree surface; owner 2026-10-05) ----
  musterTree: MUSTER_TIER_TREE,
  isMuster(techId: string) { return isMusterTech(techId); },
  musterName(techId: string) { return getMusterTech(techId).name; },
  musterAvailable(state: GameState, techId: string) { return musterTechAvailable(state, techId); },
  musterInProgress(state: GameState, techId: string) { return musterTechInProgress(state, techId); },
  // ---- Defense Systems line (Lab tree surface; Wave 2, Hans Oct 26 2026) ----
  defenseTree: DEFENSE_SYSTEMS_TREE,
  isDefense(techId: string) { return isDefenseTech(techId); },
  defenseName(techId: string) { return getDefenseTech(techId).name; },
  defenseAvailable(state: GameState, techId: string) { return defenseTechAvailable(state, techId); },
  defenseInProgress(state: GameState, techId: string) { return defenseTechInProgress(state, techId); },
  /** The colony's Defense Systems level (0..5) — THE state the packs /
   *  deploy gate reads; cap + kinds come off the contract helpers. */
  defenseLevel(state: GameState) { return defenseSystemsLevel(state.techsResearched); },
  defenseCap(state: GameState) { return turretCapForLevel(defenseSystemsLevel(state.techsResearched)); },
  defenseKinds(state: GameState) { return turretKindsForLevel(defenseSystemsLevel(state.techsResearched)); },
  // ORBITAL WATCH: single-source satellite availability / in-progress checks
  // for the Lab's Orbital Watch section.
  satelliteAvailable(state: GameState, techId: string) { return satelliteTechAvailable(state, techId); },
  satelliteInProgress(state: GameState, techId: string) { return satelliteTechInProgress(state, techId); },
  armorySecs(state: GameState, techId: string, leader: Leader) {
    return Math.round(armoryDur(state, techId, leader) / 1000);
  },
  armoryState(state: GameState, familyId: string) {
    return armoryFamilyState(state, familyId);
  },
  craftCost(state: GameState, kind: Parameters<typeof craftCost>[1]) {
    return craftCost(state, kind);
  },
  // ---- Leader XP / leveling / specialization (V3) ----
  leaderLevel(leader: Leader) {
    return leaderLevel(leader);
  },
  xpToNext(leader: Leader) {
    return xpToNextLevel(typeof leader.xp === "number" ? leader.xp : 0);
  },
  xpProgress(leader: Leader) {
    return levelProgress(typeof leader.xp === "number" ? leader.xp : 0);
  },
  xpForLevel(level: number) {
    return xpForLevel(level);
  },
  todayXp(leader: Leader) {
    return typeof leader.dayXp === "number" ? leader.dayXp : 0;
  },
  dayKey(now: number) {
    return xpDayKey(now);
  },
  dailyCap: DAILY_XP_CAP,
  milestone: SPECIALIZATION_MILESTONE,
  specs: SPECIALIZATIONS,
  isSpecialization(v: unknown): v is Specialization {
    return v === "scholar" || v === "marshal" || v === "quartermaster";
  },
  marshalCombatMult(state: GameState) { return marshalCombatMult(state); },
  marshalProtectionMult(state: GameState) { return marshalProtectionMult(state); },
  quartermasterEconomyMult(state: GameState) { return quartermasterEconomyMult(state); },
  quartermasterCraftMult(state: GameState) { return quartermasterCraftMult(state); },
  zoneProspects(_state: GameState, zone: Zone) {
    // Rough expected ember yield for display.
    return {
      embers: Math.round(zone.emberYield * 0.7 + 5),
      chipsetChance: zone.chipsetChance,
    };
  },
  // Radiation gear helpers (DEEP threshold + risk pop-up math).
  isDeep(zone: Zone) {
    return isDeepZone(zone.radiationLevel);
  },
  gear(_state: GameState, zone: Zone, scientists: number) {
    return requiredGear(zone, scientists);
  },
  loss(state: GameState, zone: Zone, scientists: number) {
    return lossPct(state, zone, scientists);
  },
  success(state: GameState, zone: Zone, scientists: number) {
    return 100 - lossPct(state, zone, scientists);
  },
  baseLoss(zone: Zone) {
    return baseMaxLoss(zone);
  },
  domainEffect(state: GameState, domain: DomainId): string {
    switch (domain) {
      case "weaponry":
        return `Shields: Chorus/Corruption gain ${Math.round((1 - Math.pow(0.85, state.deployedDomains.weaponry)) * 100)}% reduced`;
      case "agriculture":
        return `+${state.deployedDomains.agriculture * 3}/min supplies`;
      case "economy":
        return `+${state.deployedDomains.economy * 6}% ember yield · +${state.deployedDomains.economy * 2}/min supplies`;
      case "industry":
        return `Exploration ${Math.round((1 - Math.pow(0.94, state.deployedDomains.industry)) * 100)}% faster & cheaper`;
      case "logistics":
        return `+${Math.floor(state.deployedDomains.logistics / 2)} scientist cap · +${state.deployedDomains.logistics} field slot`;
    }
  },
  /** Translated twin of domainEffect: same numbers, key resolves at RENDER time. */
  domainEffectT(t: T, state: GameState, domain: DomainId): string {
    const key = `cfg.zones.domain.${keyifySegment(domain)}.effect`;
    switch (domain) {
      case "weaponry":
        return t(key, "Shields: Chorus/Corruption gain {n}% reduced", { n: Math.round((1 - Math.pow(0.85, state.deployedDomains.weaponry)) * 100) });
      case "agriculture":
        return t(key, "+{n}/min supplies", { n: state.deployedDomains.agriculture * 3 });
      case "economy":
        return t(key, "+{a}% ember yield · +{b}/min supplies", { a: state.deployedDomains.economy * 6, b: state.deployedDomains.economy * 2 });
      case "industry":
        return t(key, "Exploration {n}% faster & cheaper", { n: Math.round((1 - Math.pow(0.94, state.deployedDomains.industry)) * 100) });
      case "logistics":
        return t(key, "+{a} scientist cap · +{b} field slot", { a: Math.floor(state.deployedDomains.logistics / 2), b: state.deployedDomains.logistics });
    }
  },
};
