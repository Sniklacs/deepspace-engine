import type { DomainId, ExpeditionLanding, GameState, Leader, RaceId, ResearchJob, StudyJob, Zone } from "./types";
import { getRace } from "./races";
import { getZone, MAX_DOMAIN_LEVEL, RUNG_TIMER_MS, rungOfZone, rungTimerMs, runTimerMs, legacyZoneBaseMs, ZONES } from "./zones";
import {
  TECH_TREE,
  getTech,
  DOMAIN_SPECIALTY,
  SPECIALTY_LABEL,
  SPECIALTY_DOMAIN,
  starterLeaders,
  rescueLeader,
  getRevelation,
  ARMORY_TREE,
  getArmoryTech,
  MUSTER_TIER_TREE,
  getMusterTech,
  isMusterTech,
  DEFENSE_SYSTEMS_TREE,
  getDefenseTech,
  isDefenseTech,
  BUNKER_TREE,
  getBunkerTech,
  isBunkerTech,
  EXTRACTION_TREE,
  getExtractionTech,
  isExtractionTech,
  GRAVIMETRIC_TREE,
  getGravimetricTech,
  isGravimetricTech,

  SPY_TREE,
  getSpyTech,
  isSpyTech,
  SPACE_TRAINING_TREE,
  getSpaceTech,
  isSpaceTech,

  ORBITAL_TREE,
  getOrbitalTech,
  isOrbitalTech,
} from "./research";
import { courseNextStep } from "./officer-course";
import { ensureQueues } from "./queues";
import {
  DAILY_XP_CAP,
  SPECIALIZATION_MILESTONE,
  levelFromXp,
  xpForLevel,
  xpDayKey,
  SPECIALIZATION_BY_ID,
  type Specialization,
} from "./leader-xp";
import {
  MONETIZATION_CONFIG,
  ensureMonetization,
  freshCurrency,
  freshEntitlements,
  freshBattlePass,
  recordSeasonEvent,
  awardDeedCosmetic,
} from "./monetization";
import { ensureStoreOffers } from "./store-offers";
import { awardScaledReward, REWARD_EXPLORATION_EMBERS, REWARD_RESEARCH_EMBERS } from "./rewards";
import { noteMilestoneEvent, noteSiteVisited } from "./milestones";
import { noteFirst } from "./firsts";
import {
  clearFieldedWreck,
  defenseSystemsLevelOf,
  deployPack,
  dismantleFieldedTurret,
  resolveFieldedTurrets,
  resolvePackBuilds,
  startPackBuild,
  turretPackStateOf,
  wreckFieldedTurret,
} from "./turret-packs";
import { startExtractorPackBuild } from "./extractor-pack";
import {
  SECTION_SUPPRESSION,
  sectionDefense,
  sectionDeployGate,
  sweepSectionTurrets,
} from "./site-sections";
import { reconcileSiteVisit, sitePoolDebit } from "./site-works";
import { CHORUS_SITE_MODIFIER_TABLE, modifierDef, prospectorFitted, rollModifierDrop } from "./modifiers";
import {
  advanceForwardBaseSite,
  assignShip as assignForwardBaseShip,
  enqueueBuild as enqueueForwardBaseBuild,
  launchSiteRun,
  placementRefusal,
  plantSite,
  quotePlant,
  setupShip as applyForwardBaseShipSetup,
  supplyClockFactor,
  type ForwardBaseSite,
} from "./forward-base";
import type { SupplyShipClass, TripMode } from "./supply-runs";
import {
  ARMORY_CONFIG,
  ARMORY_BUILD_SLOTS,
  ARMORY_CATALOG,
  ARMORY_FAMILY_TECH,
  TIER_LANGUAGES,
  familyFor,
  weaponCost,
  weaponTimeMs,
} from "./armory";
import {
  FORGE_CONFIG,
  forgeDropAmount,
  forgeDropChance,
  forgeDepthTier,
  forgeGrade,
  forgeGradeChances,
  getForgeRecipe,
  meltRefund,
  rollForgeItem,
  type ForgeGradeId,
  type ForgeItem,
  type LoadoutSlot as ForgeLoadoutSlot,
} from "./forge";
import {
  ensureDaily,
  reconcileDaily,
  sweepDaily,
  noteDailyEvent,
  noteDailyLaunch,
  freshDaily,
} from "./daily";
import { ensureOracles, noteCrossServerLanding, ORACLE_BY_ID, trickleDevotionFavor } from "./oracles";
import {
  ensureOracleRite,
  reconcileOracleRite,
  riteCombatEffects,
  riteDropMult,
  riteTrainingMult,
  riteYieldMult,
} from "./oracle-rite";
import { ensureAscension } from "./oracle-ascension";
import { reconcileOracleSeason, sweepOracleFall } from "./oracle-fall";
import { rollDebriefDay } from "./debrief";
import { advanceBattles, ensureBattles, freshWarReserve } from "./war/battle-engine";
import { ensureBattleRelicFolds, settleRelicBattles, rollDeepSiteDust, rollDustLandsDust, dustLandsPays, grantRelicDust, grantRelicPull, coreChanceFor, rollRelicCore, grantRelicCore, relicHashSeed, relicMulberry32, RELIC_CONFIG } from "./relics";
import { advanceBeachhead, BEACHHEAD_LAYOUT_V, bunkerSize, relayoutBeachhead, repairCommittedForce, repairConversionState, repairForceParts, returnForce, sameController, seedFirstStripBeachhead, type ControllerRef } from "./war/beachheads";
import { buildHomeGround } from "./home-ground";
import { freshSiteName } from "./war/beachhead-names";
// HERO EARN ENGINE (hero-earn.ts): deed ledger, hero XP, Oracle vouch, and
// the leader battle-XP ladder — computed there, granted here (grantXpTo).
import { processHeroEarn } from "./hero-earn";
// BATTLE REWARDS (battle-rewards.ts): the victory-reward post-pass —
// hero-earn's twin scan paying battle/arena wins into unclaimedRewards.
import { processBattleRewards } from "./battle-rewards";
import { processAfterActionReports } from "./after-action";
import { advanceChorusStrikes, chorusStrikeByRaidId, settleChorusStrikes } from "./chorus-strike";
import { queuePush, strikeWarningPush } from "./push-outbox";
import { accrueEscortExperience, assignFieldHero, escortCandidates, escortHeroUnit, ESCORT_CONFIG } from "./escort";
import {
  createMemorial,
  ensureMemorials,
  findMemorialByBattle,
  qualifiesForMemorial,
  setEpitaphOnState,
} from "./memorials";
import { currentSeason } from "./seasons";
import {
  MODULE_CONFIG,
  craftModuleItem,
  getModuleRecipe,
  moduleBroken,
  moduleMeltRefund,
  moduleTierForIndustry,
  tickModuleBattle,
  type ModuleItem,
} from "./modules";
import type { BattleHeroSnapshot, ManeuverVector } from "./war/war-types";
import { HERO_BY_ID } from "./heroes-data";
import {
  GEAR_CONFIG,
  gearBendsAt,
  gearCraftCost,
  gearDef,
  type HeroGearItem,
} from "./hero-gear";
import { allianceOf, broadcastRaidAlarm, ensureAlliances, guestsAt, logAllianceActivity, queueAllianceFx, resolveAllianceTierBuilds, shrinkGuestMirrors, startAllianceTierBuild } from "./war/alliances";
import {
  armoryTierExtraSlots,
  armoryTierFx,
  barracksTierFx,
  buildingTier as tierOf,
  BUILDING_NAMES,
  CRADLE_TIERS,
  cradleBuildTimeMult,
  ensureBuildingTiers,
  explorationTierFx,
  forgeTierFx,
  labEmberBurn,
  labResearchTimeMult,
  probeTierFx,
  resolveBuildingTiers,
  startBuildingTier as startTierBuildInState,
  type AllianceBuildingId,
  type ColonyBuildingId,
} from "./building-tiers";
import { applyTithe, ensureStockpile } from "./shipyard";
import { advanceRallies, ensureRallies } from "./war/rallies";
import { advanceMusterRallies } from "./war/rally-muster";
import { beginSoloFlight, settleSoloFlight, type SoloFlightDest } from "./solo-flight";
import {
  plantStagingPost as plantStagingPostPure,
  stockStagingPost as stockStagingPostPure,
  strikeStagingPost as strikeStagingPostPure,
  stagingPostStateOf,
  STAGING_POST_PLANT_REACH_M,
} from "./staging-post";
import {
  stockSupplyTurret as stockSupplyTurretPure,
  supplyStoreOf,
} from "./supply-feed";
import { resolvePresence } from "./presence";
import { ensureArena, expireArenaChallenges, resolveArenaBattles } from "./war/arena";
import { ensureDuels, expireDuels, resolveDuelBattles } from "./war/duels";
import {
  advanceTroopHome,
  availableWeight,
  backfillTiers,
  emptyTroopHome,
  enqueueMuster,
  homeGarrisonCap,
  musterCost,
  addCohort,
  isTroopType,
  label as troopLabel,
  removeTroopsNewestFirst,
  supplyWeight,
  type TroopType,
} from "./war/troops";
import { kittyBalance } from "./subcolony-kitty";
import { placeTurretCapForLevel } from "./defense-systems";
import {
  COLONY_SECTION_SPOT_ID,
  deployAtPlace as deployAtPlacePure,
  drawOutSubColonyTroops as drawOutSubColonyTroopsPure,
  ensureSubColonySection as ensureSubColonySectionPure,
  ensureSubColonySections as ensureSubColonySectionsPure,
  moveFieldedTurret as moveFieldedTurretPure,
  subColonySpotId as subColonySpotIdPure,
} from "./subcolony-defense";
import {
  abandonAllForwardBases,
  advanceForwardBase,
  depositBands,
  emptyServerBandPool,
} from "./war/forward-bases";
import { resolveRosterCasualties } from "./war/roster-commit";
import { ensurePrologue, freshPrologue } from "./prologue/prologue-state";
import { WORLD_CONFIG_PUBLIC } from "./world-config";
import {
  ensureSatellites,
  freshSatellites,
  isSatelliteTech,
  parseSatelliteTech,
  satelliteTechFor,
  setSatelliteStage,
  colonyNodeId,
  nodeForColonyId,
  sweepRaidAlarms,
} from "./satellites";
import {
  EMPTY_LOOT,
  GLEAN_WORK_MS,
  SCOUT_PROBE_COST_SUPPLIES,
  SCOUT_TECH_CODICES,
  SCOUT_TECH_DURATION_MS,
  beginGleanRun,
  collectProbe,
  emptyWorldMap,
  ensureWorldMap,
  gleanTakeFor,
  isHusk,
  isScoutProbeTech,
  launchProbe,
  lootAfterTake,
  lootTotal,
  resolveGleanRun,
  type ColonyLoot,
  type KnownColony,
} from "./worldmap";
import {
  buildReady,
  createShipBuild,
  emptyPersonalShipyard,
  ensureShipyard,
  ensureStarterScout,
  recalcBuildDoneAt,
  shipBuildDurationMs,
  shipFromBuild,
} from "./shipyard";
import { SHIP_COST, shipNeedsAlliance, shipName, type ShipClass } from "./worldmap";
import {
  claimHusk as claimHuskPure,
  resolveSubColonies as resolveSubColoniesPure,
  settleSubColonyKittyUpkeep as settleSubColonyKittyUpkeepPure,
  resolveSubColonyDefections as resolveSubColonyDefectionsPure,
  shipSubColonySupplies as shipSubColonySuppliesPure,
  mailOverdueUpkeep as mailOverdueUpkeepPure,
  resolveSubColonyMusters as resolveSubColonyMustersPure,
  resolveStarvedSubColonies as resolveStarvedSubColoniesPure,
  enqueueSubColonyMuster as enqueueSubColonyMusterPure,
  seizeSubColony as seizeSubColonyPure,
} from "./subcolonies";
import { markRead, markAllRead, deleteMail, sendMail, setMailSaved } from "./mailbox";
import { expeditionAttritionSentence, expeditionReportBody } from "./expedition-attrition";
import {
  RAID_MAX_MEMBERS,
  RAID_TRAVEL_OUT_MS,
  RAID_TRAVEL_BACK_MS,
  commitRaidTroops as commitRaidTroopsPure,
  createRaidParty,
  deployRaidTroops,
  deserterBandCount,
  dismissRaidDeserters as dismissRaidDesertersPure,
  hireRaidDeserters as hireRaidDesertersPure,
  joinRaidParty as joinRaidPartyPure,
  raidJumpCharge,
  raidLaunchBlocker,
  raidLootCapacity,
  raidTroopCapacity,
  raidTroopCount,
  rollDeserterEncounter,
  setRaidTarget as setRaidTargetPure,
  clearRaidTargetPure,
  startTacticalRaidBattle,
  subColonyFightFromBattle as subColonyFightFromBattlePure,
  tacticalRaidResult,
  tacticalRaidRound as tacticalRaidRoundPure,
  quickResolveTacticalRaid as quickResolveTacticalRaidPure,
  EMPTY_RAID_LOOT,
  type RaidParty,
} from "./raids";
import { alignedRefusal } from "./diplomacy";
import {
  assignFormationShip as assignFormationShipPure,
  createFormation as createFormationPure,
  distinctFormationName,
  emptyFormationsState,
  formationDeployBlocker,
  formationLockRefusal,
  formationShortages,
  formationTroopsByType,
  sanitizeFormationPlan,
  type FormationPlan,
  loadFormationShipTroops as loadFormationShipTroopsPure,
  removeFormationShip as removeFormationShipPure,
  unloadFormationShipTroops as unloadFormationShipTroopsPure,
  type Formation,
  type FormationType,
} from "./formations";
import { emptyWarRoomState } from "./war/playbook";
import { emptyRoster } from "./war/troops";
import {
  accrueBarracksTraining,
  barracksDreamReady,
  barracksHolderId,
  currentTrainXp,
  legacyBarracksHolder,
  sanitizeBarracksHero,
  type BarracksWorkKind,
} from "./war/barracks-hero";
import {
  renameSquadInBook,
  sanitizeSquadBook,
  setSquadPicksInBook,
} from "./war/squads";
import {
  applySquadPresetChange,
  ensureSquadPresets,
  type SquadPresetChange,
} from "./war/squad-presets";
import {
  ensureReinforcementBin,
  routeMusteredToBin,
  type MusteredOrder,
} from "./war/reinforcement-bin";
import { judgeRaidAttackerCompensation } from "./war/compensation";
import {
  admitPatients,
  currentKeeperXp,
  healCostPerTroop,
  legacySanctuaryKeeper,
  nextResearchStep,
  patientsIn,
  resolveSanctuary,
  sanctuaryCapacity,
  sanctuaryKeeperId,
  sanitizeSanctuary,
  startSanctuaryResearch as startSanctuaryResearchInState,
  type SanctuaryState,
} from "./war/sanctuary";
// The daily module's claim resolver + derived favor score re-exported so the
// API surface speaks one engine namespace. favorScore stays SERVER-ONLY.
export { claimDaily, favorScore } from "./daily";
import { ensureTimeTokens } from "./time-tokens";
// TIME TOKENS — the EARNED path AND the SIX SELLABLE sizes, re-exported so the
// API surface speaks one engine namespace. `grantTimeToken` is the daily Devotion's
// door and pays the two EARNED sizes only ("1m","5m"); `applyTimeToken` spends ANY
// size the build defines and compresses ONE running timer, floored at the SAME
// MIN_TIMER_FRACTION the earned modifier stack uses. Since the owner's signed
// ruling of 2026-09-27 six sizes ARE sold — their prices and product ids live in
// monetization.ts (`TIME_TOKEN_PACKS`) — and nothing in THIS module sells anything:
// the sell-side entitlement lands with the Xsolla catalog rows and the storefront
// switch, both still absent (time-tokens.ts carries the whole record).
export { applyTimeToken, grantTimeToken, heldTimeTokens, setTimeTokensLocked, timeTokensLocked, TIME_TOKEN_SIZES } from "./time-tokens";

// The Deepspace Engine core. Pure logic operating on a GameState object.
// Time is advanced lazily: whenever state is loaded or mutated we "roll forward"
// from lastTick to now, resolving expeditions/studies that finished while offline
// and accruing passive income. This is what makes the world persist while logged out.

export const VERSION = 11;
/** Owner order 2026-10-01: every colony starts out with 10,000 supplies so
 *  new players get into the action immediately — no turtle start, no
 *  day-one money-trap feeling. New colonies are born with it; pre-change
 *  saves get a one-time top-up in ensureResources. */
export const STARTING_SUPPLIES = 10000;
// V2: multi-game saves (account file wrapper; GameState version bumped to match).
// V3: Leader XP/leveling/specialization (xp, unspentPoints, specialization, day,
//     dayXp per Leader; colony-wide day-cap ledger state.leaderXpCaps).
// V4: hidden Unbound revelation track (revelationCounters, revelations,
//     revelationHunts, reward multipliers, acknowledgedOnce ack gate).
//     Old saves migrate silently via ensureRevelation() (see ensureKnowledge).
// V5: monetization seams (currency ledger, entitlements, battle pass — see
//     monetization.ts). Old saves migrate silently via ensureMonetization():
//     zero balances, no owned items, Season 0 pass at 0 XP. No storefront
//     exists; MONETIZATION_CONFIG.storefrontEnabled gates all purchase paths.
// V6: colony-side Armory (weapons-system design 2026-09-12): resources.plasma,
//     state.armory (family tiers), state.armoryBuilds (in-flight builds resolved
//     lazily in advance(), max one per family), weaponsBuilt counter, the 7-node
//     Armory research line (hub + 5 family unlocks + Plasma Refinement), plasma
//     refinement (25 embers → 1) and deep-raid plasma salvage. The contribution
//     FORMULA is untouched — weapons feed NOTHING into it except the two deed
//     counters (first_weapon_built / weapon_tier4, +10 each via deedsCompleted,
//     matching the heroes §O10 precedent), protecting the Unbound gate.
// V7: daily to-do + Oracle Devotion (daily-devotion-spec 2026-09-12; TD1/TD2/TD5
//     owner-ratified): state.daily (the opt-in 4-item list, UTC day rotation),
//     state.devotion (monotonic ledger, accrued at claim — the first live Scrip
//     faucet via grantCurrency, earned-only), state.devotionStreak (consecutive
//     completion days; exactly-once bookkeeping on daily.lastStreakDay), the D6
//     Wheel-of-Years deed at 30 days, and the season-pass "daily_list" event.
//     The 11-item pool, deterministic generator, event funnel, reconcile and
//     claim resolver live in daily.ts; ensureDaily migrates old saves silently
//     (dayKey "" != today — the first advance rolls a fresh list). Devotion + the
//     streak are PUBLIC (TD5); favor internals/Oracle thresholds stay server-only
//     (api.ts strips daily.events/rolledAt/lastStreakDay/banked).
// V8+: World Atlas shell (world-map-design §3, M1/M2/M3/M6/M8 ratified
//     2026-09-12): a NEW pure module src/game/map.ts — the shattered
//     circuit-web, generated deterministically from the world id (mulberry32
//     seed, zero Math.random — the daily.ts standard): seventeen Burning-Rim
//     zones (range ≥ 60 — six ratified anchors + eleven V9 footholds), twelve
//     Near-Ring home-protected zones (four anchors + eight V9), the Chorus-held
//     heart at the web's core (W2 = dark-matter-observatory, the deep-most T3),
//     the §1.3 resource profiles and §2.1 importance (richness / position /
//     chorus → score → tier, computed from zones.ts — 6 T1 / 6 T2 / 5 T3 per
//     world), and the §2.2
//     war constants pre-wired but never exposed. V9 (2026-09-13) densified the
//     web to 30 nodes with nineteen new SHATTERLAND zones (all real expedition
//     destinations) laid out on seeded row-slot permutations. Atlas adds NO
//     STATE — client-rendered public geography (layout is the only client-
//     computed thing, spec §3.6): legacy saves migrate with zero changes,
//     blanks stay
//     quiet (asserted in atlas-tests). The war overlay (holders/ownership/
//     pairing/incursions) arrives with battle-side Phase 1 and is
//     SERVER-computed on top of this static shell.
// V9 (ENGINE VERSION — not to be confused with the Circuit map's own "V9"
// densification label, which added no state): the real-time battle engine
// (battle-side-rvr-spec §15, B1/B4 ratified 2026-09-12 — The Fall's engine).
// state.battles (persistent battle entities) + state.battleReports (the
// append-only ledger, History-Book raw material). Pure math lives in
// src/game/war/{war-types,battle-engine}.ts — offline-safe, DETERMINISTIC
// (no Math.random in win/loss/power), lazily resolved by advanceBattles inside
// advance(). ensureBattles() backfills old saves silently (empty arrays;
// resolved-but-unreported battles get their ledger entry exactly once).
// Per-colony placement for v1 (the prologue is a solo story); the
// world-level war ledger arrives with war Phase 1 (§10.2).
// Old saves migrate silently: missing leader XP fields default to level-1 no-xp
// state and the day ledger is empty (see ensureLeaderXp).
// V11 (2026-09-15): the prologue state spine ("The Fall", opening-prologue-spec
// §4–§8). state.prologue (PrologueBlock) rides every GameState; newGame
// and blankColony seed the default block via freshPrologue(); advance() runs
// ensurePrologue() alongside the other ensure* passes so pre-V11 saves gain
// the block additively and idempotently (stage "rebuilt", completed false).
// V10 (owner-locked 2026-09-14): the L3 economy path "steward" is renamed
// "quartermaster". "Steward" survives ONLY as
// Kael's TITLE (the generalist caretaker) — never a path. Legacy saves with
// specialization "steward" migrate to "quartermaster" in ensureLeaderXp
// (additive, idempotent; buff numbers untouched). Purifier = the 4th path,
// explicitly DEFERRED to the corruption/Oracle layer — no mechanics here.

// Inputs are already in milliseconds; TIME_SCALE just allows demo-speed tuning.
export const TIME_SCALE = 1;

// ======================================================================
// THE RE-TIME — owner-ratified 2026-09-26, verbatim: "Go ahead with R = 6
// and the 4h-to-168h ladder, and yes — gear gets consumed per run. Start
// the re-time."  Brief: /home/team/shared/re-time-spec-2026-09-26.md
//
// RE-RATIFIED 2026-10-16 (owner): R goes 6 → 1. Seasons are 12 weeks
// (84 days) and the ladder must be climbable within one season; at R = 6
// the ladder summed to 329.1 income-days — more than a whole season's
// earnings even for a player who saved everything — so the 2026-09-26
// VALUE is superseded. The 4h-to-168h ladder and per-run gear consumption
// from the original ratification stand unchanged.
// ======================================================================

/**
 * R = 1 — entering a rung demands ONE times that rung's own run timer, priced
 * in the player's own income: `D(k) = R x d(k) x I(k) / 24`.
 * (R was 6 from the 2026-09-26 re-time until the 2026-10-16 re-ratification
 * above; the formula and the income denomination did not change, only R.)
 *
 * Income-denominated ON PURPOSE. Income accrues 24/7 while the world is offline
 * and is unbounded (see the passive-supplies line in `advance()`), so any price
 * LIST re-creates the defect this re-time exists to fix the moment income grows:
 * a fixed bill against a growing income is exhausted in days. A price expressed
 * as a multiple of the timer, in the income the player actually has, keeps the
 * ratio constant forever. There is deliberately NO price table anywhere.
 *
 * The identity retime-tests asserts: funding the whole ladder =
 * R x Σd / 24 = 1 x 1,316.2 h / 24 = **54.8 days** of income — inside the
 * 84-day (12-week) season, with room for everything else a colony spends on.
 * (At the superseded R = 6 the same identity read 329.1 days = 10.8 months.)
 */
export const RUNG_ENTRY_R = 1;

/**
 * THE FLOOR — no timer may fall below this fraction of its own base.
 *
 * Derivation, written once for both sides of the product: the owner's own
 * monetization ceiling is "free 7 years / paid 2 years even spending thousands
 * a week" — a heavy buyer compresses at most 3.5x. 1 / 3.5 = 0.2857, kept as
 * 0.286. The SAME constant therefore bounds two different things:
 *   · the EARNED modifier stack (specialty, attributes, techs, domains), where
 *     `timerFloor()` asserts it at the point the stack is applied; and
 *   · TIME TOKENS — the owner's OWN ruling of 2026-09-27 ("Add 1 minute and 5
 *     minute speed UPS to each devotion reward claim") and the SELL side of the
 *     2026-09-27 ruling, EARNED OR BOUGHT and spent through `applyTimeToken`
 *     (time-tokens.ts), which asserts THIS constant
 *     against the timer's own base at every application. A token can therefore
 *     never compress a timer past the same 3.5x ceiling the purchased side was
 *     sized to.
 * THE SELL-SIDE SENTENCE IS SIGNED (2026-09-27): "speed-ups are sold, they compress
 * one timer by at most 3.5×, and grant no resource, no strength, no scored currency
 * and no season tier." So the SIX sellable sizes exist (time-tokens.ts) at the
 * owner's prices (monetization.ts `TIME_TOKEN_PACKS`), and this constant bounds them
 * at the same 3.5×, asserted at every application. What is still absent is the
 * ABILITY TO PAY: every product id is unset (a sale is refused by name), no Payment
 * Link is configured, and `storefrontEnabled` is false. Nothing purchasable moves a
 * timer in this build.
 * One assertion, three callers, one signed ceiling.
 */
export const MIN_TIMER_FRACTION = 0.286;

/**
 * Apply the floor to a base duration and a stack-modified result. Every earned
 * modifier is multiplicative `< 1`, so the product can in principle collapse a
 * week-long timer into minutes; this makes that impossible.
 */
export function timerFloor(baseMs: number, modifiedMs: number): number {
  return Math.max(Math.round(baseMs * MIN_TIMER_FRACTION), Math.round(modifiedMs));
}

/** Ordnance: `max(0, floor((k - 5) / 3))` units per run on rung k. */
export const ORDNANCE_SUPPLIES_PER_UNIT = 24;
export const ORDNANCE_EMBERS_PER_UNIT = 8;

/** Ordnance units a run on this rung burns (zero through the first five rungs). */
export function ordnanceUnitsForRung(rung: number): number {
  return Math.max(0, Math.floor((rung - 5) / 3));
}
export function ordnanceUnitsForZone(zoneId: string): number {
  return ordnanceUnitsForRung(rungOfZone(zoneId));
}

/** The energy pool: `20 + 2 x logistics` charges per day. */
export const ENERGY_BASE_CHARGES_PER_DAY = 20;
export const ENERGY_PER_LOGISTICS_LEVEL = 2;

export function energyCapacity(state: GameState): number {
  return ENERGY_BASE_CHARGES_PER_DAY + ENERGY_PER_LOGISTICS_LEVEL * (state.deployedDomains?.logistics ?? 0);
}

/** What a run draws from the pool: `2 + floor(k / 6)` charges. */
export function energyDrawForRung(rung: number): number {
  return 2 + Math.floor(Math.max(0, rung) / 6);
}
export function energyDrawForZone(zoneId: string): number {
  return energyDrawForRung(rungOfZone(zoneId));
}

/** The colony's own income in 📦 per day — the denominator of the identity. */
export function suppliesIncomePerDay(state: GameState): number {
  return suppliesPerMinute(state) * 1440;
}

/**
 * THE DEMAND — `D(k) = R x d(k) x I(k) / 24`, the supplies it takes to enter
 * rung k. Read the formula, never a number: `d(k)` is the rung's own timer from
 * the ratified table and `I(k)` is this colony's income RIGHT NOW, so the price
 * follows both the ladder and the colony without a constant to go stale.
 */
export function rungEntryDemand(state: GameState, zone: Zone): number {
  const hours = rungTimerMs(rungOfZone(zone.id)) / 3_600_000;
  return Math.max(0, Math.round((RUNG_ENTRY_R * hours * suppliesIncomePerDay(state)) / 24));
}

/**
 * The same demand expressed as a multiple of one day's income — the identity
 * itself, scale-free, which is what "income-denominated" means. Rung 0 = 0.167
 * income-days, rung 28 = 7.00; the 29 rungs sum to 54.8 days.
 * (At the superseded R = 6: rung 0 = 1.00, rung 28 = 42.0, sum 329.1 days.)
 */
export function rungEntryDemandInIncomeDays(zone: Zone): number {
  return (RUNG_ENTRY_R * (rungTimerMs(rungOfZone(zone.id)) / 3_600_000)) / 24;
}

/** The floor of the arc: one serial pass over every rung, in days of timers. */
export function serialPassDays(): number {
  return RUNG_TIMER_MS.reduce((a, b) => a + b, 0) / 3_600_000 / 24;
}

/**
 * THE MIGRATION (spec §7) — ONE idempotent pass, both directions proven.
 *
 * Called from `advance()` AFTER every resolver, which is what makes step 1
 * true: a run that was already complete in the OLD scale has already resolved
 * (in the old scale) and is gone from `state.expeditions`, so it can never be
 * extended by the re-base. Whatever is still running is then re-based
 * proportionally to the BASE — `newBase / oldBase` keeps whatever modifiers the
 * run was launched with — and its elapsed clock is discarded (`startedAt = now`),
 * because the elapsed part was measured against a scale that no longer exists.
 *
 * The stamp makes it once-only: a second deploy cannot double-rebase, and a
 * save that was already re-based is untouched.
 */
export function TIMER_REBASE_STAMP(): number {
  return 1;
}

export function migrateTimersToReTime(state: GameState, now: number): void {
  if (state.timerRebase === TIMER_REBASE_STAMP()) return;
  for (const e of state.expeditions ?? []) {
    if (e.status !== "out") continue;
    const oldBase = legacyZoneBaseMs(e.zoneId);
    const newBase = rungTimerMs(rungOfZone(e.zoneId));
    if (!(oldBase > 0)) continue;
    e.durationMs = Math.max(1, Math.round(e.durationMs * (newBase / oldBase)));
    e.startedAt = now; // elapsed clock discarded (spec §7 step 2)
  }
  state.timerRebase = TIMER_REBASE_STAMP();
}

export function RUN_TIME_REBASE_STAMP(): number {
  return 1;
}

/**
 * RUN-TIME RESCALE (owner ruling 2026-10-14): expeditions launched under
 * the ladder carry multi-hour/week timers; the run clock is now the
 * distance bands (zones.ts RUN_TIMER_BANDS). Re-base every run still out,
 * proportionally to its zone's old (ladder) base → new (banded) base.
 * Unlike the 2026-09-26 upscale, `startedAt` is KEPT: this is a downscale,
 * so progress already made counts in full — a run most of the way through
 * a 4 h ladder timer lands most of the way through its 12-minute band,
 * and a backyard run launched hours ago simply comes home.
 */
export function migrateTimersToRunTime(state: GameState, _now: number): void {
  if (state.timerRebaseRunTime === RUN_TIME_REBASE_STAMP()) return;
  for (const e of state.expeditions ?? []) {
    if (e.status !== "out") continue;
    const zone = getZone(e.zoneId) as Zone | undefined;
    if (!zone) continue;
    const oldBase = rungTimerMs(rungOfZone(e.zoneId));
    const newBase = runTimerMs(zone);
    if (!(oldBase > 0)) continue;
    e.durationMs = Math.max(1, Math.round(e.durationMs * (newBase / oldBase)));
  }
  state.timerRebaseRunTime = RUN_TIME_REBASE_STAMP();
}

/** Backfill the re-time's own state on a legacy save (idempotent, silent). */
function ensureReTime(state: GameState, now: number) {
  // A legacy save can hold deployedDomains null (the field's readers
  // predate its backfill): energyCapacity below reads it first, and
  // the throw killed every state read (timer re-hunt, Nov 23 2026).
  // The honest fallback is resolveProgramDeploy's own: no readable
  // record, no domains deployed.
  if (!state.deployedDomains || typeof state.deployedDomains !== "object" || Array.isArray(state.deployedDomains)) {
    state.deployedDomains = { weaponry: 0, agriculture: 0, economy: 0, industry: 0, logistics: 0 };
  }
  const cap = energyCapacity(state);
  if (typeof state.energy !== "number" || !isFinite(state.energy) || state.energy < 0) {
    state.energy = cap; // a legacy colony comes back with a full pool
  }
  if (typeof state.energyAt !== "number" || !isFinite(state.energyAt)) state.energyAt = now;
  if (state.programDeploy === undefined) state.programDeploy = null;
}

/**
 * EXPEDITION HYGIENE (Nov 23 2026): `state.expeditions` is walked by many
 * hands on the advance path — the Daily Rite's signals, two timer
 * migrations, the resolve loop, the resolver's own removal filter, and
 * publicState behind them all. A non-object entry (a legacy scar: a null
 * where an older build's write went wrong) throws in EVERY one of those
 * walks, so one scarred slot killed every state read and froze every
 * timer on the board — the advance-isolation sweep guarded the first
 * two walks and the entry still died in the resolver's removal filter.
 * Strike non-object entries here, once, at the one point every advance
 * passes before any walk: an entry that is not an object is not a run
 * and carries nothing readable to lose. The strike is announced in the
 * colony log, never silent.
 */
function ensureExpeditions(state: GameState) {
  if (!Array.isArray(state.expeditions)) {
    state.expeditions = [];
    return;
  }
  const clean = state.expeditions.filter((e) => !!e && typeof e === "object");
  if (clean.length !== state.expeditions.length) {
    log(state, `🧹 The Cradle's books struck ${state.expeditions.length - clean.length} unreadable expedition record(s) — no readable run was lost.`);
    state.expeditions = clean;
  }
}

/**
 * UNREADABLE CLOCK (Nov 23 2026): a timer record whose startedAt or
 * durationMs is missing or non-finite — a legacy shape from an older
 * build — can never come due by arithmetic (NaN comparisons are false
 * forever), so its resolver's due check skips it on every pass and the
 * row parks on the Cradle board for good. The standing discipline: an
 * unreadable clock is DUE. The record settles through its family's own
 * resolution, exactly once, like any finished timer.
 */
function clockUnreadable(startedAt: unknown, durationMs: unknown): boolean {
  return !Number.isFinite(startedAt) || !Number.isFinite(durationMs);
}

/** The energy pool's lazy regen — no timer of its own, like every other clock. */
function regenEnergy(state: GameState, now: number) {
  const cap = energyCapacity(state);
  const perMs = cap / 86_400_000;
  const since = Math.max(0, now - (state.energyAt ?? now));
  state.energy = Math.min(cap, (state.energy ?? cap) + perMs * since);
  state.energyAt = now;
}

/** Resolve a finished domain deployment (the re-time gives it a timer). */
function resolveProgramDeploy(state: GameState, now: number) {
  const j = state.programDeploy;
  if (!j) return;
  // DRIFT REPAIR (Nov 23 2026): the landing writes into two containers a
  // legacy save can hold in a drifted shape. A deployablePrograms stored
  // as a map instead of a list made the push below throw — and because
  // advance() runs unguarded on every state read, that one throw parked
  // the deployment at "0 seconds" forever and froze every timer behind
  // it. Repair the containers, keep every readable entry, land the deploy.
  if (!Array.isArray(state.deployablePrograms)) {
    const raw = state.deployablePrograms as unknown;
    state.deployablePrograms =
      raw && typeof raw === "object"
        ? Object.values(raw).filter((v): v is string => typeof v === "string")
        : [];
  }
  if (!state.deployedDomains || typeof state.deployedDomains !== "object" || Array.isArray(state.deployedDomains)) {
    state.deployedDomains = { weaponry: 0, agriculture: 0, economy: 0, industry: 0, logistics: 0 };
  }
  // TIME TOKENS: an earned token takes its own duration off the remaining time.
  // `durationMs` and `startedAt` are never moved, so the floor is always read
  // against the deployment's own base duration.
  if (now + (j.timeTokenMs ?? 0) < j.startedAt + j.durationMs) return;
  state.deployedDomains[j.domain] = (state.deployedDomains[j.domain] ?? 0) + 1;
  state.deployablePrograms.push(j.domain);
  // Silent track: the deepest the colony has ever driven any domain line.
  const c = state.revelationCounters;
  if (c && typeof c === "object") {
    c.maxDomainDepth = Math.max(c.maxDomainDepth ?? 0, ...Object.values(state.deployedDomains));
  }
  state.programDeploy = null;
  log(state, `Recovered AI deployed: ${domainFor(j.domain)} advanced to level ${state.deployedDomains[j.domain]}.`);
  awardDeed(state, "first_deploy", 1, "recovery AI deployed for the first time");
}

/**
 * How long a domain deployment takes: the ratified ladder read at the level
 * being entered (L1 = the rim rung's 4 h … L10 ≈ 13.3 h). No new constant is
 * invented here — the same table, the same geometry, indexed by the level the
 * program is climbing to. `deployProgram` had NO timer before this, which is
 * what left the re-time arithmetic open.
 */
export function deployDurationMs(state: GameState, domain: DomainId): number {
  const level = state.deployedDomains[domain] ?? 0;
  // BUILDING TIERS (§4): a domain deployment is a colony build — the
  // Cradle's time bend (T4 −10%, T5 −20%) applies to it.
  return Math.max(1, Math.round(rungTimerMs(level) * cradleBuildTimeMult(state)));
}



// ------- the mild-ring incidental salvage (the valuation's V12) -------
//
// Named for the same reason the yield model is: a run's incidental haul is a
// priceable quantity, and a measurement must read the odds from the engine
// rather than retype them. `resolveExpedition` below uses THESE.
export const MILD_SALVAGE_RAD_MIN = 20;
export const MILD_SALVAGE_CHANCE = 0.13;
export const MILD_SALVAGE_SECOND_UNIT_CHANCE = 0.5;
export const MILD_SALVAGE_HAZMAT_SHARE = 0.6;

// ------- radiation model -------

// Deep zones need radiation gear (hazmat/shots/alloys) + the pre-launch risk
// pop-up. Zones below DEEP only get a small inline warning.
export const DEEP = 35;

export const ALL_RACE_IDS: RaceId[] = ["grays", "nephilim", "draconians", "anunnaki", "ashtar", "watchers"];

export function isDeepZone(rad: number): boolean {
  return rad >= DEEP;
}

export function hazmatPerScientist(rad: number): number {
  return 1 + Math.floor((rad - DEEP) / 20);
}
export function shotsPerScientist(rad: number): number {
  return 1 + Math.floor((rad - DEEP) / 20);
}
export function alloysPerZone(rad: number): number {
  return 1 + Math.floor((rad - DEEP) / 25);
}

export function requiredGear(zone: Zone, scientists: number): { hazmat: number; shots: number; alloys: number } {
  const hazmat = Math.max(0, hazmatPerScientist(zone.radiationLevel)) * scientists;
  const shots = Math.max(0, shotsPerScientist(zone.radiationLevel)) * scientists;
  const alloys = Math.max(0, alloysPerZone(zone.radiationLevel));
  return { hazmat, shots, alloys };
}

/** The hangar gate for one deep site: suits that must sit IN STORES
 *  for the site to stand open (the picker's own rule — one scientist's
 *  suit set, Math.max(1, hazmatPerScientist)). */
export function deepSiteSuitNeed(zone: Zone): number {
  return Math.max(1, hazmatPerScientist(zone.radiationLevel));
}

/** RE-LOCK NOTICE (owner walk, Nov 25 2026): hazmat leaves stores two
 *  ways — a run's gear burn and loading suits into a vehicle rack —
 *  and both used to re-hangar deep sites SILENTLY: the Observatory
 *  stood locked again with no word of why. Any drop that crosses a
 *  deep site from open to shut is now spoken in the colony log in the
 *  same breath as the event that caused it. */
export function noteDeepRelocks(state: GameState, hazmatBefore: number, cause: string): void {
  const after = Math.floor(state.resources.hazmat);
  if (after >= hazmatBefore) return;
  for (const z of ZONES) {
    if (!isDeepZone(z.radiationLevel)) continue;
    const need = deepSiteSuitNeed(z);
    if (hazmatBefore >= need && after < need) {
      log(state, `☢️ ${z.name} is hangared again — ${cause} left ${after} hazmat suit${after === 1 ? "" : "s"} in stores (needs ${need}). Forge more at the Workshop, or unload suits from a vehicle rack.`);
    }
  }
}

/** 0-1 how much of the required radiation load the colony's gear covers. */
export function gearCoverage(state: GameState, zone: Zone, scientists: number): number {
  if (!isDeepZone(zone.radiationLevel)) return 1;
  const need = requiredGear(zone, scientists);
  const cH = need.hazmat > 0 ? state.resources.hazmat / need.hazmat : 1;
  const cS = need.shots > 0 ? state.resources.shots / need.shots : 1;
  const cA = need.alloys > 0 ? state.resources.alloys / need.alloys : 1;
  return Math.min(1, Math.min(1, cH), Math.min(1, cS), Math.min(1, cA));
}

/** Base max loss % for a zone (deep peaks at 45; mild at rad*0.15). */
export function baseMaxLoss(zone: Zone): number {
  const rad = zone.radiationLevel;
  return isDeepZone(rad) ? Math.min(45, rad * 0.45) : rad * 0.15;
}

/** Projected loss % for a planned expedition given the colony's gear. */
export function lossPct(state: GameState, zone: Zone, scientists: number): number {
  const cover = gearCoverage(state, zone, scientists);
  return Math.round(baseMaxLoss(zone) * (1 - cover));
}

/** 0-1 loss probability snapshotted into an expedition at launch. */
export function lossFraction(state: GameState, zone: Zone, scientists: number): number {
  return lossPct(state, zone, scientists) / 100;
}

// ------- alloy recipe (cross-race territory materials) -------
//
// The radiation-resistant alloy needs your OWN race's territory material + the
// materials of 4 OTHER races (any 4 of the other 5) = 5 distinct race-materials.
// This forces cross-race expeditions: you must run other races' home regions to
// gather their unique materials and forge the alloy (extraction key).

/** Race ids held (≥1 each) — the flexible 5-material set: own + up to 4 others. */
export function alloyRecipeRaces(state: GameState): RaceId[] {
  if (!state.race) return [];
  const own = state.race;
  const others = ALL_RACE_IDS.filter((r) => r !== own && (state.resources.mats[r] ?? 0) >= 1);
  if (others.length < 4) return [];
  return [own, ...others.slice(0, 4)];
}

/** True when the 5 unique race-materials are held (alloy forge is enabled). */
export function canForgeAlloy(state: GameState): boolean {
  return alloyRecipeRaces(state).length === 5;
}

export interface CraftCosts {
  supplies: number;
  label: string;
  icon: string;
  description: string;
}

// ------- everyday gear & logistics ladder -------
//
// Beyond the radiation gear above, colonies must have stepping-out gear to field
// ANY expedition, and fuel/mechanics for the deeper, farther, noisier sites.
//
//   Tier 0 (Step Out)  — medical kit, basic mechanics kit, armor/armature kit.
//                         Without these a colony cannot field an expedition at all.
//   Tier 1 (Outer/mild) — radiation shots (above), skilled mechanics, and the
//                         fuel mix: vehicle fuel (gas) & battery packs (electric).
//
// VEHICLE FUEL MIX (owner-locked discovery puzzle — do NOT explain to the player):
//   gas    = long-distance travel (reaching far sites); scaled by a zone's `range`.
//   battery= QUIET operation once at the site (stealth near the Chorus); zone `quiet`.
//   Deeper sites need BOTH. A player who neglects one simply fails — that is intended.
//   The error strings below hint at the two axes without spelling out the mechanic.

export const FUEL_RANGE_THRESH = 45;
export const FUEL_QUIET_THRESH = 45;
export const MECH_RISK_THRESH = 50;

/** Vehicle fuel (gas) a zone needs — long-haul distance. */
export function gasNeed(zone: Zone): number {
  return zone.range >= FUEL_RANGE_THRESH ? 1 + Math.floor((zone.range - FUEL_RANGE_THRESH) / 25) : 0;
}
/** Battery packs (electric) a zone needs — quiet ops near the Chorus. */
export function batteryNeed(zone: Zone): number {
  return zone.quiet >= FUEL_QUIET_THRESH ? 1 + Math.floor((zone.quiet - FUEL_QUIET_THRESH) / 25) : 0;
}
/** Skilled mechanics needed for heavier machinery (higher-risk sites). */
export function skmechNeed(zone: Zone): number {
  return zone.risk >= MECH_RISK_THRESH ? 1 + Math.floor((zone.risk - MECH_RISK_THRESH) / 20) : 0;
}

/** Convoy stores a zone needs AFTER the colony's research discounts — the same
 *  figures `launchExpedition` enforces (l1 Long-Haul Chassis, i3 Battery Fab,
 *  l2 Silent Drives, i2 Machine Shop). The exploration page's per-site
 *  material breakdown reads these, so the card and the gate can never disagree. */
export function convoyNeeds(state: GameState, zone: Zone): { gas: number; battery: number; skmech: number } {
  return {
    gas: Math.ceil(gasNeed(zone) * (hasTech(state, "l1") ? 0.5 : 1)),
    battery: Math.ceil(
      batteryNeed(zone) * (hasTech(state, "i3") ? 0.5 : 1) * (hasTech(state, "l2") ? 0.6 : 1),
    ),
    skmech: Math.ceil(skmechNeed(zone) * (hasTech(state, "i2") ? 0.5 : 1)),
  };
}

/** Tier 0 present? Without all three a colony cannot field any expedition. */
export function hasStepOutGear(state: GameState): boolean {
  const r = state.resources;
  return r.medkit >= 1 && r.mechkit >= 1 && r.armorkit >= 1;
}

/** 0-1 protection index — the colony's guards & gear that ABSORB the unforeseeable.
 *  Snapshotted into every expedition at launch; how a wildcard resolves. */
export function protectionIndex(_state: GameState, _zone: Zone, scientists: number): number {
  const r = _state.resources;
  const armor = Math.min(1, r.armorkit / 1) * 0.30; // armature on crew & light vehicles
  const med = Math.min(1, r.medkit / 1) * 0.12; // trauma care
  const mech = Math.min(1, r.mechkit / 1) * 0.08; // field patch-up
  const skm = Math.min(1, r.skmech / Math.max(1, skmechNeed(_zone))) * 0.10; // heavy-machinery skill
  const need = requiredGear(_zone, scientists);
  const shots = Math.min(1, r.shots / Math.max(1, need.shots)) * 0.15; // radiation support
  const hazmat = Math.min(1, r.hazmat / Math.max(1, need.hazmat)) * 0.15; // suited teams
  const numbers = Math.min(1, scientists / 4) * 0.10; // strength in numbers
  return clamp(armor + med + mech + skm + shots + hazmat + numbers, 0, 1);
}

export type CraftKind = "medkit" | "mechkit" | "armorkit" | "skmech" | "gas" | "battery" | "hazmat" | "shots" | "alloy";

/** What resource a craft kind produces (kind -> resources key). "alloy" craft → "alloys". */
type ResourceKey = Exclude<keyof GameState["resources"], "mats">;
export const CRAFT_RESOURCE_KEY: Record<CraftKind, ResourceKey> = {
  medkit: "medkit",
  mechkit: "mechkit",
  armorkit: "armorkit",
  skmech: "skmech",
  gas: "gas",
  battery: "battery",
  hazmat: "hazmat",
  shots: "shots",
  alloy: "alloys",
};

export const CRAFT: Record<CraftKind, CraftCosts> = {
  // Tier 0 — stepping out. Gates fielding ANY expedition.
  medkit: { supplies: 5, label: "Medical kit", icon: "🩺", description: "Bandages and basic shots against sickness. Without a medical kit no team can step out at all." },
  mechkit: { supplies: 6, label: "Mechanics kit", icon: "🔧", description: "Patch-up and basic vehicle repair. Without it no team can field an exploration." },
  armorkit: { supplies: 7, label: "Armor/armature kit", icon: "🛡️", description: "Armature for crew and light vehicles. Without it no team can field an exploration." },
  // Tier 1 — outer / mild zones.
  skmech: { supplies: 14, label: "Skilled mechanics", icon: "👷", description: "A crew that repairs and maintains heavier machinery in the farther ruins." },
  gas: { supplies: 4, label: "Vehicle fuel", icon: "⛽", description: "For the long-haul convoy. Burned per exploration — refuel to go further." },
  battery: { supplies: 5, label: "Battery packs", icon: "🔋", description: "Quiet electric running at the site. Discharged per exploration — recharge before you go." },
  // Tier 2 — deep zones (explore vs extract).
  hazmat: { supplies: 8, label: "Hazmat suit", icon: "🧥", description: "Lets a suited team EXPLORE deep radiation zones (protection per scientist)." },
  shots: { supplies: 6, label: "Radiation shot", icon: "💉", description: "Support injector that buffers attrition (protection per scientist)." },
  alloy: { supplies: 20, label: "Alloy-armed digger", icon: "⚙️", description: "Forged from 5 unique race materials — the only way to EXTRACT loot from the deep." },
};

export function ms(v: number) {
  return v * TIME_SCALE;
}

// ------- setup -------

export function newGame(playerName: string, raceId: RaceId, now = Date.now()): GameState {
  return {
    version: VERSION,
    createdAt: now,
    lastTick: now,
    playerName: playerName.trim() || "Unnamed Colony",
    race: raceId,
    raceLocked: true,
    resources: {
      embers: 8,
      chipsets: 0,
      supplies: STARTING_SUPPLIES,
      hazmat: 0,
      shots: 0,
      alloys: 0,
      medkit: 0,
      mechkit: 0,
      armorkit: 0,
      skmech: 0,
      gas: 0,
      battery: 0,
      mats: { grays: 0, nephilim: 0, draconians: 0, anunnaki: 0, ashtar: 0, watchers: 0 },
      plasma: 0,
      // THE FORGE's ingredient — a rare drop in the deeper Explorations.
      warplate: 0,
    },
    scientists: 2,
    totalScientists: 2,
    insight: 0,
    deployedDomains: { weaponry: 0, agriculture: 0, economy: 0, industry: 0, logistics: 0 },
    deployablePrograms: [],
    codices: 0,
    totalCodicesEarned: 0,
    techsResearched: [],
    researchJobs: [],
    leaders: starterLeaders(now),
    deedsCompleted: [],
    totalBreakthroughs: 0,
    leaderXpCaps: {},
    // Hero earn engine (hero-earn.ts): zeroed ledgers — heroes are earned.
    heroDeeds: [],
    earnedHeroes: [],
    heroXpCaps: {},
    heroBattleGrants: {},
    heroEventIds: {},
    // Season identity (the sky rolls against it — design/satellites.md §0.4).
    seasonId: MONETIZATION_CONFIG.season0Id,
    // Orbital Watch: the constellation over this world (~50% awake, seeded).
    satellites: freshSatellites(WORLD_CONFIG_PUBLIC.worldId, MONETIZATION_CONFIG.season0Id),
    // The ground this colony stands on (a covered rim/heart node) — the raid
    // alarm watches this node's satellite. Seeded by name+time: stable enough
    // for founding; colonyNodeId() backfills older saves deterministically.
    homeNodeId: nodeForColonyId(`${playerName}:${now}`, WORLD_CONFIG_PUBLIC.worldId, WORLD_CONFIG_PUBLIC.raceLock),
    // ---- Hidden Unbound revelation track (V4): zeroed, silent ----
    revelationCounters: freshRevelationCounters(),
    revelations: [],
    revelationsResolved: [],
    revelationHunts: false,
    revelationFirstOpenAt: undefined,
    revelationChoice: null,
    revelationCorruptionGainMult: 1,
    revelationDrainPerMin: 0,
    revelationChorusMult: 1,
    acknowledgedOnce: false,
    // Born with the founding stockpile — no top-up needed.
    startingSuppliesGranted: true,
    // THE STARTER SCOUT (owner, Nov 10 2026): born with her command
    // ship — the personal roster carries a completed Scout from minute
    // one, granted free by ensureStarterScout (the stamp lands with
    // her, so the advance() backfill never grants twice).
    worldMap: (() => {
      const wm = emptyWorldMap(now);
      ensureStarterScout({ worldMap: wm, race: raceId }, now);
      return wm;
    })(),
    expeditions: [],
    studies: [],
    completedExpeditions: 0,
    totalEmbersLooted: 0,
    totalChipsetsLooted: 0,
    corruption: 0,
    chorusAttention: 0,
    // ---- Monetization (V5): zeroed seams — no storefront exists ----
    currency: freshCurrency(),
    entitlements: freshEntitlements(),
    battlePass: freshBattlePass(now),
    // ---- Armory (V6): no war hardware yet — EARN-ONLY at the Cradle, and it
    // stays earn-only now that the store sells something: what TIME_TOKEN_PACKS
    // sells is TIME (time-tokens.ts), never a weapon, and a purchasable key that
    // named war hardware would still be refused by name (monetization.ts). ----
    armory: {},
    armoryBuilds: {},
    weaponsBuilt: 0,
    // ---- THE FORGE (owner 2026-09-26): a new colony's racks are empty ----
    forgeItems: [],
    forgeRolls: {},
    forgeSeq: 0,
    forgeMelts: 0,
    // ---- Daily to-do + Oracle Devotion (V7): quiet fresh block — the first
    // advance rolls today's list (dayKey "" != today). Devotion is zero. ----
    daily: freshDaily(now),
    devotion: 0,
    devotionStreak: 0,
    // ---- Real-time battle engine (V9): no wars have been fought yet ----
    battles: [],
    battleReports: [],
    // B12/B11 reserve seam — zero until the war layer (or Act I's seeded
    // full-power state) fills it; grows only from play.
    warReserve: freshWarReserve(),
    // ---- Prologue state spine (V11): a legacy/new colony is past the Fall ----
    prologue: freshPrologue(),
    log: [`The Cradle settles against the Shatterlands. The ${getRace(raceId).name} claim their colony.`],
  };
}

/** A wiped colony slot awaiting a NEW race+name (used by Reset → race selection). */
export function blankColony(now = Date.now()): GameState {
  return {
    version: VERSION,
    createdAt: now,
    lastTick: now,
    playerName: "",
    race: null,
    raceLocked: false,
    resources: {
      embers: 0,
      chipsets: 0,
      supplies: 0,
      hazmat: 0,
      shots: 0,
      alloys: 0,
      medkit: 0,
      mechkit: 0,
      armorkit: 0,
      skmech: 0,
      gas: 0,
      battery: 0,
      mats: { grays: 0, nephilim: 0, draconians: 0, anunnaki: 0, ashtar: 0, watchers: 0 },
      plasma: 0,
      // THE FORGE's ingredient — a rare drop in the deeper Explorations.
      warplate: 0,
    },
    scientists: 0,
    totalScientists: 0,
    insight: 0,
    deployedDomains: { weaponry: 0, agriculture: 0, economy: 0, industry: 0, logistics: 0 },
    deployablePrograms: [],
    codices: 0,
    totalCodicesEarned: 0,
    techsResearched: [],
    researchJobs: [],
    leaders: [],
    deedsCompleted: [],
    totalBreakthroughs: 0,
    leaderXpCaps: {},
    // Hero earn engine (hero-earn.ts): zeroed ledgers — heroes are earned.
    heroDeeds: [],
    earnedHeroes: [],
    heroXpCaps: {},
    heroBattleGrants: {},
    heroEventIds: {},
    seasonId: MONETIZATION_CONFIG.season0Id,
    satellites: freshSatellites(WORLD_CONFIG_PUBLIC.worldId, MONETIZATION_CONFIG.season0Id),
    // Blank slot: no ground yet — colonyNodeId() assigns on first use.
    // ---- Hidden Unbound revelation track (V4): zeroed, silent ----
    revelationCounters: freshRevelationCounters(),
    revelations: [],
    revelationsResolved: [],
    revelationHunts: false,
    revelationFirstOpenAt: undefined,
    revelationChoice: null,
    revelationCorruptionGainMult: 1,
    revelationDrainPerMin: 0,
    revelationChorusMult: 1,
    acknowledgedOnce: false,
    expeditions: [],
    studies: [],
    completedExpeditions: 0,
    totalEmbersLooted: 0,
    totalChipsetsLooted: 0,
    corruption: 0,
    chorusAttention: 0,
    // ---- Monetization (V5): zeroed seams (wiped colony keeps empty wallets) ----
    currency: freshCurrency(),
    entitlements: freshEntitlements(),
    battlePass: freshBattlePass(now),
    // ---- Armory (V6): wiped colony holds no war hardware ----
    armory: {},
    armoryBuilds: {},
    weaponsBuilt: 0,
    // ---- THE FORGE: a wiped colony's racks are empty (no items survive) ----
    forgeItems: [],
    forgeRolls: {},
    forgeSeq: 0,
    forgeMelts: 0,
    // ---- Daily to-do + Oracle Devotion (V7): quiet state — a blank/reset
    // colony holds no list (race null -> generator returns []); the panel
    // renders "the Cradle asks nothing of you today". ----
    daily: freshDaily(now),
    devotion: 0,
    devotionStreak: 0,
    // ---- Real-time battle engine (V9): a wiped colony holds no battles ----
    battles: [],
    battleReports: [],
    warReserve: freshWarReserve(),
    // ---- Prologue state spine (V11): a wiped slot never ran the Fall ----
    prologue: freshPrologue(),
    log: [],
  };
}

// ------- helpers -------

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function coin(chance: number) {
  return Math.random() < chance;
}

export function log(state: GameState, msg: string) {
  state.log.unshift(msg);
  state.log = state.log.slice(0, 60);
}

// ------- derived state -------

/**
 * Cradle tier (1–5) — THE BUILDING SYSTEM OWNS IT NOW (design/
 * building-tiers.md §4; the derivation this function used to carry is
 * preserved in building-tiers.ts as the migration seed and the
 * "derived" mode's reading, behind TIER_CONFIG.cradleTierMode).
 * Drives the home garrison cap (troops.ts). (Alliance founding carried a
 * Tier-2 gate on this reading until the owner struck it, Nov 13 2026.)
 * One seam, one source: building-tiers.ts.
 */
export function cradleTier(state: GameState): number {
  return tierOf(state, "cradle");
}

/**
 * THE MUSTER — additive, idempotent. Pre-muster saves gain an empty garrison,
 * no queues, no hunger, no bands, an empty casualty feed. New games seed via
 * the same path (called from advance(); newGame flows through advance too).
 */
export function ensureTroops(state: GameState, now: number): void {
  if (!state.troops) {
    state.troops = { home: emptyTroopHome(now), bands: [], history: [] };
    return;
  }
  if (!state.troops.home) state.troops.home = emptyTroopHome(now);
  if (!Array.isArray(state.troops.bands)) state.troops.bands = [];
  if (!Array.isArray(state.troops.history)) state.troops.history = [];
  if (!Array.isArray(state.troops.home.musterQueue)) state.troops.home.musterQueue = [];
  // ROSTER REPAIR (FORMATION-LOAD FIX, Nov 24 2026): a home whose roster
  // container itself drifted off shape left every troop derivation
  // reading a missing record — rebuild the empty container (the same
  // guard site-dropship's homeCohorts already kept) so the roster walks
  // below and every loading surface see a roster, scarred or not.
  if (!state.troops.home.roster || typeof state.troops.home.roster !== "object" || !Array.isArray(state.troops.home.roster.cohorts)) {
    state.troops.home.roster = { cohorts: [], committedWeight: 0, seq: 0 };
  }
  // Tier migration (owner 2026-10-05): cohorts and muster orders saved before
  // troop tiers existed read as T1. Idempotent.
  backfillTiers(state.troops.home.roster, state.troops.home.musterQueue);
}

/**
 * BEACHHEADS — PHASE 1 (design/beachhead.md) — additive, idempotent.
 * Pre-beachhead saves gain the phase-1 slice: ONE first-strip beachhead
 * (50 bunkers, §3) on the colony's own world, seeded per §6 (Chorus
 * pickets + a strongpoint; the rest standing empty as open doors). New
 * games seed through the same path. Seeding needs a founded colony —
 * a blank slot (race null) waits quietly.
 */
/** TURRET PACKS (Wave 2 WS4): backfill the pack ledger on old saves and
 *  resolve wall-clock completions — pack builds land and field
 *  constructions stand live whether or not anyone is watching (builds
 *  run while away). Idempotent. */
export function ensureTurretPacks(state: GameState, now: number): void {
  const packs = turretPackStateOf(state);
  const landedPacks = resolvePackBuilds(packs, now);
  // FIRSTS (Nov 9 2026): the first pack build to LAND in the Armory
  // pays its first — the deed is the finished pack, not the order.
  if (landedPacks.length > 0) noteFirst(state, "pack-built", 1, now);
  resolveFieldedTurrets(packs, now);
  state.turretPacks = packs;
  // SITE SECTIONS P2 (owner Oct 27 2026): ground that retired takes its
  // section guns with it — swept here (the one place every fielded
  // turret is resolved), named in the log, no pack refunded.
  const swept = sweepSectionTurrets(state, now);
  for (const s of swept) {
    const name = state.siteEcology?.risen[s.zoneId]?.name ?? s.zoneId;
    log(state, `⚔️ The ground at ${name} retired — and the section guns standing on it went down with it. Nothing is salvaged from spent ground.`);
  }
}

/** BUILD A TURRET PACK in the Armory (Wave 2 WS4): pay the pack cost,
 *  build on the kind's clock, land in inventory as a PACK — building
 *  deploys nothing. Gates live in turret-packs.ts (kind unlocked at the
 *  Defense Systems level, build slots, stores). */
export function buildTurretPack(
  state: GameState,
  kind: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const level = defenseSystemsLevelOf(state);
  const res = startPackBuild(state.turretPacks!, state.resources, level, kind, now);
  if (!res.ok) return fail(res.error ?? "The pack build was refused.");
  // THE LEDGER RULE (Nov 1 2026): the spend's receipt is kept in the
  // journal, not just flashed on the bench — the model's own note
  // names the pack, the cost paid and the ready clock.
  if (res.note) log(state, `🛠️ ${res.note}`);
  return { ok: true, state };
}

/** BUILD AN EXTRACTOR PACK (owner, Nov 12 2026) — the Armory's other
 *  pack: a site machine in a crate, built on the same bench, the same
 *  slots, the same ledger law as the turret packs (extractor-pack.ts
 *  carries the spec and the gates). Building plants nothing. */
export function buildExtractorPack(
  state: GameState,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const res = startExtractorPackBuild(state.turretPacks!, state.resources, now);
  if (!res.ok) return fail(res.error ?? "The pack build was refused.");
  if (res.note) log(state, `🛠️ ${res.note}`);
  return { ok: true, state };
}

/** DEPLOY A TURRET PACK (Wave 2 WS4) — the SAME verb from both chairs:
 *  `chair` is stamped on the record, nothing else differs (same gates,
 *  same clock; the pack already carried the cost). NO ownership gate
 *  (owner ruling, Nov 14 2026): any ground the player stands on —
 *  or views from the bench — takes his packs; supply governs the
 *  firing, never the building. Deployment starts construction:
 *  silent and non-feeding until it stands live. */
export function deployTurretPack(
  state: GameState,
  req: { kind: string; spotId: string; chair: "bench" | "ground"; groundPos?: { x: number; z: number } },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const level = defenseSystemsLevelOf(state);
  const res = deployPack(state.turretPacks!, level, req, now);
  if (!res.ok) return fail(res.error ?? "The deployment was refused.");
  // MILESTONE (Nov 6 2026): a turret was PLACED — counted here, at the
  // deployment verb, exactly once per successful deployment.
  noteMilestoneEvent(state, "turretsPlaced");
  return { ok: true, state };
}

/** DISMANTLE A FIELDED TURRET (owner's walk, Oct 31 2026) — the
 *  repositioning verb: the turret comes down whole and returns to
 *  inventory AS ITS PACK (turret-packs.ts owns the rule), freeing its
 *  cap space for the next deployment on newly gained ground. Works
 *  from either chair and on section spots too — the record is the
 *  record, wherever it stands. */
export function dismantleTurretPack(
  state: GameState,
  turretId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  // THE SUPPLY TURRET'S STORE (Nov 15 2026): dismantle follows the
  // staging post's strike grain — what the thing holds comes back
  // whole. The pack verb returns the pack; the store remainder is
  // credited here, where the colony's resources live, and the
  // receipt says so.
  const standing = state.turretPacks!.fielded.find((t) => t.id === turretId);
  const storeBack = standing && standing.kind === "supply-turret" ? supplyStoreOf(standing) : 0;
  const res = dismantleFieldedTurret(state.turretPacks!, turretId);
  if (!res.ok) return fail(res.error ?? "The dismantle was refused.");
  if (res.note) log(state, `🛠️ ${res.note}`);
  if (storeBack > 0) {
    state.resources.supplies = Math.floor(state.resources.supplies) + storeBack;
    log(state, `📦 The Supply Turret's store came home with it: ${storeBack} supplies back in the colony stores.`);
  }
  return { ok: true, state };
}

/** STOCK A SUPPLY TURRET (Nov 15 2026) — haul colony supplies into
 *  a fielded Supply Turret's store; guns with no bunker feed in its
 *  reach eat from it in the ground fight (game/supply-feed.ts owns
 *  the rule and the refusals). The receipt rides the colony log. */
export function stockSupplyTurret(
  state: GameState,
  turretId: string,
  amount: number,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const res = stockSupplyTurretPure(state, turretId, amount);
  if (!res.ok) return fail(res.error);
  if (res.note) log(state, `📦 ${res.note}`);
  return { ok: true, state };
}

/** THE DRY REPORT (Nov 15 2026): the ground fight's word that a gun
 *  fed by a Supply Turret stood silent because the turret's store
 *  ran dry. The fight is the judge; this records its verdict in the
 *  colony log so the owner is TOLD — never left guessing whether
 *  the turret works. The view reports once per ground entry per
 *  turret; a record that no longer stands (or is not a supply
 *  turret) is refused quietly. */
export function reportSupplyTurretDry(
  state: GameState,
  turretId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const turret = state.turretPacks!.fielded.find((t) => t.id === turretId);
  if (!turret || turret.kind !== "supply-turret") {
    return fail("That turret is no longer standing — it may already be down.");
  }
  log(state, `📦 Your Supply Turret ran dry — the guns it feeds stand silent until you haul more supplies into it.`);
  return { ok: true, state };
}

/** CLEAR A FIELDED WRECK (owner, Nov 3 2026 — turret death): the
 *  ruin is hauled off its spot and NOTHING comes back — no pack
 *  (dismantle is the verb that returns a pack, and it refuses
 *  wrecks). turret-packs.ts owns the rule. */
export function clearTurretPackWreck(
  state: GameState,
  turretId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const res = clearFieldedWreck(state.turretPacks!, turretId);
  if (!res.ok) return fail(res.error ?? "The clear was refused.");
  if (res.note) log(state, `🛠️ ${res.note}`);
  return { ok: true, state };
}

/** STAMP A FIELDED TURRET WRECKED (owner, Nov 3 2026): the ground
 *  fight's report — a pack turret killed on the ground is stamped
 *  wrecked (hp01 = 0) so the death persists in the save. The fight
 *  is the judge; this only records its verdict. */
export function wreckTurretPack(
  state: GameState,
  turretId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const done = wreckFieldedTurret(state.turretPacks!, turretId);
  if (!done) return fail("That turret is no longer standing — it may already be down.");
  return { ok: true, state };
}

/** DEPLOY A TURRET PACK ON A SITE SECTION (owner Oct 27 2026) — the
 *  same pack machine, the section seam: the held verdict is computed
 *  HERE (own team working the section, or own guns already standing —
 *  site-sections.ts owns the law), the spot is the section's deposit
 *  point, and BOTH chairs call this one verb, exactly like bunkers.
 *  The gate is pure (consumes nothing); the pack is spent only after
 *  every gate passes. */
export function deploySectionTurret(
  state: GameState,
  req: { kind: string; zoneId: string; depositIdx: number; chair: "bench" | "ground" },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const level = defenseSystemsLevelOf(state);
  const gate = sectionDeployGate(state, level, req);
  if (!gate.ok || !gate.spotId) return fail(gate.error ?? "The deployment was refused.");
  const res = deployPack(state.turretPacks!, level, {
    kind: req.kind,
    spotId: gate.spotId,
    chair: req.chair,
  }, now);
  if (!res.ok) return fail(res.error ?? "The deployment was refused.");
  // MILESTONE (Nov 6 2026): a turret placed on a site section counts
  // on the same ladder as a bunker placement — one verb family, one count.
  noteMilestoneEvent(state, "turretsPlaced");
  return { ok: true, state };
}

// ===========================================================================
// FORWARD BASES ON THE BEACHHEAD (game/forward-base.ts — Hans Oct 26
// 2026). The engine owns the clocks and the ledger; the module owns the
// math. Every verb is server-validated: placement, kit, ship and build
// costs are recomputed here, never trusted from the client.
// ===========================================================================

export function ensureForwardBaseSites(state: GameState): void {
  if (!Array.isArray(state.forwardBaseSites)) state.forwardBaseSites = [];
  // SCAR SWEEP (Nov 24 2026, beachhead eject hunt): this ensure derefed
  // s.staged with no entry guard, so a null entry — a scar an older
  // build's write left in the list — threw INSIDE the repair itself;
  // and because this ensure ran only inside forward-base verbs, never
  // on the read path, the scar otherwise sailed through
  // getState/publicState to the client and threw at render in
  // BeachheadRoom's site filter (s.beachheadId), unmounting the game.
  // Strike non-record entries here, at the container's owner, exactly
  // as ensureBeachheads strikes its own. advance() now calls this
  // ensure in its preamble, so the read path heals the list too.
  const cleanSites = state.forwardBaseSites.filter((s) => !!s && typeof s === "object");
  if (cleanSites.length !== state.forwardBaseSites.length) {
    log(state, `🧹 The Cradle's books struck ${state.forwardBaseSites.length - cleanSites.length} unreadable forward-base record(s) — no readable base was lost.`);
    state.forwardBaseSites = cleanSites;
  }
  for (const s of state.forwardBaseSites) {
    if (!s.staged || typeof s.staged !== "object") s.staged = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
    if (!Array.isArray(s.buildQueue)) s.buildQueue = [];
    if (typeof s.depot !== "number") s.depot = 0;
    if (typeof s.lastTickAt !== "number") s.lastTickAt = Date.now();
    // A ship that is not a record cannot fly and cannot be read
    // (fb.ship.phase in the room, the ship machine in the advance) —
    // she stands down to no ship, the honest fallback.
    if (s.ship !== undefined && s.ship !== null && typeof s.ship !== "object") s.ship = null;
  }
}

export function advanceForwardBases(state: GameState, now: number): void {
  if (!Array.isArray(state.forwardBaseSites) || state.forwardBaseSites.length === 0) return;
  const homeWorldId = state.gameId ?? "home";
  for (const site of state.forwardBaseSites) {
    const bh = (state.beachheads ?? []).find((b) => b.id === site.beachheadId);
    const factor = supplyClockFactor(bh?.worldId ?? homeWorldId, homeWorldId);
    advanceForwardBaseSite(site, state.resources, now, factor);
  }
}

function forwardBaseSiteOf(state: GameState, siteId: string): ForwardBaseSite | null {
  return (state.forwardBaseSites ?? []).find((s) => s.id === siteId) ?? null;
}

function forwardBaseClock(state: GameState, site: ForwardBaseSite): number {
  const homeWorldId = state.gameId ?? "home";
  const bh = (state.beachheads ?? []).find((b) => b.id === site.beachheadId);
  return supplyClockFactor(bh?.worldId ?? homeWorldId, homeWorldId);
}

/** PLANT A FORWARD BASE on the beachhead's border. The kit is charged
 *  from home supplies at planting — the Ledger Rule: the quote the
 *  player saw is recomputed here and the charge matches it. */
export function plantForwardBase(
  state: GameState,
  req: { beachheadId: string; x: number; y: number },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureBeachheads(state, now);
  ensureForwardBaseSites(state);
  const bh = (state.beachheads ?? []).find((b) => b.id === req.beachheadId);
  if (!bh) return fail("No such beachhead.");
  const refusal = placementRefusal(state.forwardBaseSites!, req.beachheadId, req.x, req.y);
  if (refusal === "bounds") return fail("That spot is off the field.");
  if (refusal === "not-border") return fail("A forward base stands on the border of the field — pick a spot along the edge.");
  if (refusal === "command-door") return fail("Not on the command door's ground — the one door stays clear for everybody.");
  if (refusal === "too-close") return fail("Too close to another of your bases — footprints need working room.");
  const quote = quotePlant(Math.floor(state.resources.supplies));
  if (!quote.canAfford) return fail(`The beachhead kit costs ${quote.kit} supplies — you have ${Math.floor(state.resources.supplies)}.`);
  state.resources.supplies -= quote.kit;
  plantSite(state.forwardBaseSites!, req.beachheadId, req.x, req.y, now);
  return { ok: true, state };
}

/** ASSIGN / SET UP the base's supply ship: class, load, trip mode,
 *  auto-to-front-line. Setup never launches anything by itself. */
export function setupForwardBaseShip(
  state: GameState,
  req: {
    siteId: string;
    shipClass?: SupplyShipClass;
    loadAmount?: number;
    tripMode?: TripMode;
    autoFrontLine?: boolean;
  },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureForwardBaseSites(state);
  const site = forwardBaseSiteOf(state, req.siteId);
  if (!site) return fail("No such forward base.");
  if (req.shipClass) {
    if (req.shipClass !== "fatcat" && req.shipClass !== "hauler") return fail("No such supply ship class.");
    if (!assignForwardBaseShip(site, req.shipClass, forwardBaseClock(state, site))) {
      return fail("That ship is on the road — let it come home before you reassign it.");
    }
  }
  applyForwardBaseShipSetup(site, {
    loadAmount: req.loadAmount,
    tripMode: req.tripMode,
    autoFrontLine: req.autoFrontLine,
  });
  return { ok: true, state };
}

/** LAUNCH the base's supply run. Refusals are visible and specific —
 *  busy, nothing loaded, or home stock short (the machine's own law). */
export function launchForwardBaseRun(
  state: GameState,
  req: { siteId: string },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureForwardBaseSites(state);
  const site = forwardBaseSiteOf(state, req.siteId);
  if (!site) return fail("No such forward base.");
  if (!site.ship) return fail("No ship works this base's road yet — assign one first.");
  const res = launchSiteRun(state.resources, site);
  if (!res.ok) {
    if (res.reason === "busy") return fail("That ship is already on the road.");
    if (res.reason === "no-load") return fail("Nothing is loaded — set a load first.");
    if (res.reason === "cannot-afford") return fail("Home stock cannot cover the load plus the run cost.");
    return fail("The run was refused.");
  }
  return { ok: true, state };
}

/** BUILD TROOPS AT THE BASE — paid from the base's DEPOT, on the
 *  muster clock, staged on this world when the clock completes. */
export function buildForwardBaseTroops(
  state: GameState,
  req: { siteId: string; type: string; count: number },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureForwardBaseSites(state);
  const site = forwardBaseSiteOf(state, req.siteId);
  if (!site) return fail("No such forward base.");
  const res = enqueueForwardBaseBuild(site, req.type, req.count, now);
  if (!res.ok) {
    if (res.error === "bad-type") return fail("No such troop type.");
    if (res.error === "bad-count") return fail("Build at least one troop.");
    if (res.error === "cap") return fail("The staging ground is full — a base holds only so many. It is a knife, not a second home.");
    if (res.error === "cannot-afford") return fail("The depot cannot pay for that build — fly supplies in first.");
    return fail("The build was refused.");
  }
  return { ok: true, state };
}

/** ABANDON a forward base: the footprint is cleared, the ship's route
 *  ends, and what stands there is left behind (the panel says so
 *  before the tap). The beachhead itself is permanent; the base is
 *  the player's to raise and to strike. */
export function abandonForwardBase(
  state: GameState,
  req: { siteId: string },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureForwardBaseSites(state);
  const idx = (state.forwardBaseSites ?? []).findIndex((s) => s.id === req.siteId);
  if (idx < 0) return fail("No such forward base.");
  state.forwardBaseSites!.splice(idx, 1);
  return { ok: true, state };
}

export function ensureBeachheads(state: GameState, now: number): void {
  if (state.beachheads === undefined) {
    state.beachheads = [];
    if (state.race) {
      const worldId = state.gameId ?? "home";
      state.beachheads.push(
        seedFirstStripBeachhead({
          id: "bh-1",
          name: freshSiteName(worldId).name,
          worldId,
          now,
        }),
      );
    }
  }
  if (!Array.isArray(state.beachheads)) state.beachheads = [];
  // SCAR SWEEP (Nov 23 2026, timer re-hunt): a non-object entry — a
  // null where an older build's write went wrong — threw on the first
  // walk below (bh.bunkers), and because this ensure runs in advance's
  // preamble, one scarred front killed every state read behind it:
  // the client kept its last good state and every countdown on the
  // board stood at 0. Strike them here, at the container's owner,
  // exactly as ensureExpeditions strikes its own.
  const cleanBh = state.beachheads.filter((bh) => !!bh && typeof bh === "object");
  if (cleanBh.length !== state.beachheads.length) {
    log(state, `🧹 The Cradle's books struck ${state.beachheads.length - cleanBh.length} unreadable beachhead record(s) — no readable front was lost.`);
    state.beachheads = cleanBh;
  }
  for (const bh of state.beachheads) {
    if (!Array.isArray(bh.bunkers)) bh.bunkers = [];
    else bh.bunkers = bh.bunkers.filter((b) => !!b && typeof b === "object");
    if (!Array.isArray(bh.sectors)) bh.sectors = [];
    // SCAR REPAIR (Nov 24 2026, beachhead eject hunt): sector ENTRIES
    // were never filtered — a null entry threw in beachheadSummary's
    // map (s.id), at render, in both the room and the wide war.
    else bh.sectors = bh.sectors.filter((s) => !!s && typeof s === "object");
    // Same family, the ordnance list: advanceBeachhead's prune filter
    // derefs o.landAt per entry — a null shell record killed the tick.
    if (bh.ordnance !== undefined && !Array.isArray(bh.ordnance)) bh.ordnance = [];
    else if (Array.isArray(bh.ordnance)) bh.ordnance = bh.ordnance.filter((o) => !!o && typeof o === "object");
    // Slice 2 backfill (design/beachhead-build.md): pre-column saves
    // gain the marching-columns ledger — no columns on the road, the
    // sequence starts where the (empty) ledger leaves it. Idempotent.
    if (!Array.isArray(bh.columns)) bh.columns = [];
    else bh.columns = bh.columns.filter((c) => !!c && typeof c === "object");
    if (typeof bh.columnSeq !== "number") bh.columnSeq = bh.columns.length;
    if (typeof bh.lastAdvanceAt !== "number") bh.lastAdvanceAt = now;
    // Layout migration (owner, Oct 20 2026): worlds seeded on the retired
    // three-line geometry are re-laid onto the spread node grid in place —
    // positions only; every garrison, claim and conversion survives as-is.
    if (bh.layoutV !== BEACHHEAD_LAYOUT_V && bh.bunkers.length > 0) relayoutBeachhead(bh);
    // Slice 1 backfill (design/beachhead-build.md): stamp bunker SIZE
    // onto pre-slice bunkers — the derived value (bunkerSize), so the
    // stamp is exactly what an unstamped read would derive. Idempotent:
    // a stored size is never overwritten.
    for (const b of bh.bunkers) {
      if (!b.size) b.size = bunkerSize(b);
      // SCAR REPAIR (Nov 24 2026, beachhead eject hunt): the records
      // INSIDE a bunker were never repaired by any ensure, so their
      // scars reached the client and threw at render in the room —
      // emplaced kit (bunkerDefenses maps it; kitWrecked derefs each
      // kit; the advance's own depot walk calls .some on it), the
      // garrison force and both conversion forces (forceCounts
      // iterates their parts). Healed here, at the container's owner,
      // through war/beachheads' repair hands (the one kind source).
      if (b.emplaced !== undefined && !Array.isArray(b.emplaced)) b.emplaced = [];
      else if (Array.isArray(b.emplaced)) b.emplaced = b.emplaced.filter((k) => !!k && typeof k === "object");
      if (b.garrison) b.garrison = repairCommittedForce(b.garrison);
      if (b.conversion) b.conversion = repairConversionState(b.conversion);
    }
    // Column parts carry the same scar family — the room reduces
    // col.parts directly, and the advance judges landings off them.
    for (const c of bh.columns) {
      c.parts = repairForceParts(c.parts);
    }
  }
}

/**
 * THE HOME SECTION (owner Nov 3 2026; game/home-ground.ts) — additive,
 * idempotent: a pre-build save gains its Cradle's section land on first
 * advance, exactly once. The record lives OUTSIDE the war list, so this
 * ensure never feeds the advance loop: nothing ticks at home, nothing
 * converts, nothing is wiped by a season board reset. A present record
 * is only repaired for shape (arrays exist), never re-seeded, never
 * re-stamped — the player's ground is the player's ground.
 */
export function ensureHomeGround(state: GameState, now: number): void {
  if (state.homeGround === undefined || state.homeGround === null) {
    if (state.race) {
      state.homeGround = buildHomeGround({
        colonyId: myColonyId(state),
        colonyName: myColonyName(state),
        worldId: state.gameId ?? "home",
        now,
      });
    }
    return;
  }
  const hg = state.homeGround;
  if (!Array.isArray(hg.bunkers)) hg.bunkers = [];
  if (!Array.isArray(hg.sectors)) hg.sectors = [];
  // THE EMPTY SHELL (Nov 30 2026, wider ground-gate hunt): a scarred
  // record that carries the field but no plots and no sectors is not a
  // home ground — the ground view stands on nothing and every door
  // that resolves it fails. Re-seed it whole, exactly as a missing
  // record is seeded; a real record (plots standing) is never touched.
  if (hg.bunkers.length === 0 && hg.sectors.length === 0 && state.race) {
    state.homeGround = buildHomeGround({
      colonyId: myColonyId(state),
      colonyName: myColonyName(state),
      worldId: state.gameId ?? "home",
      now,
    });
    return;
  }
  if (!Array.isArray(hg.columns)) hg.columns = [];
  if (typeof hg.columnSeq !== "number") hg.columnSeq = hg.columns.length;
  if (typeof hg.lastAdvanceAt !== "number") hg.lastAdvanceAt = now;
  for (const b of hg.bunkers) {
    if (!b.size) b.size = bunkerSize(b);
  }
}

/**
 * BEACHHEAD advance — conversion timers tick on the same lazy clock as
 * battles (advanceBattles discipline): a bunker goes SOLID whether or
 * not the commander is watching (the multitask doctrine). Solid events
 * land in the colony log exactly once (the conversion is consumed by
 * the tick that completes it).
 */
export function advanceBeachheads(state: GameState, now: number): void {
  ensureBeachheads(state, now);
  // PACK TURRETS AT THE JUDGE (Nov 1 2026): the state's own fielded
  // pack record rides into the advance, so a fed fielded Thunder
  // tolls a passing column and a fed fielded Longeye wakes the read —
  // the same laws emplaced kit has always had. Resolved first
  // (idempotent) so a turret whose build ran out mid-absence stands
  // live for this tick.
  ensureTurretPacks(state, now);
  const fielded = turretPackStateOf(state).fielded;
  // The state's own colony as a beachhead controller — the same ref the
  // API builds for the actor (colonyId = the save's game id via
  // myColonyId, worldId = the colony's home world), so sameController
  // judges a returned force's owner exactly as the verbs judged it.
  const selfRef: ControllerRef = {
    colonyId: myColonyId(state),
    colonyName: myColonyName(state),
    worldId: state.gameId ?? "home",
  };
  for (const bh of state.beachheads ?? []) {
    for (const ev of advanceBeachhead(bh, now, fielded)) {
      // Slice 2: a turned-back (or over-capacity excess) force rides its
      // event home — but only the state's OWN colony has a home roster
      // here. Foreign-owned returns are logged only (documented seam:
      // their roster lives in another state's save).
      if (ev.returnedForce && sameController(ev.returnedForce.owner, selfRef)) {
        if (state.troops) returnForce(state.troops.home.roster, ev.returnedForce, now);
      }
      log(state, `🏖️ ${ev.note}`);
    }
  }
}

export function ensureForwardBases(state: GameState, now: number): void {
  if (!state.forwardBases) state.forwardBases = {};
  if (!state.serverBands) state.serverBands = emptyServerBandPool();
  if (state.lastJumpAt === undefined) state.lastJumpAt = null;
  // Backfill safety: every base owns a complete TroopHome + wall state.
  for (const base of Object.values(state.forwardBases)) {
    if (!base || typeof base !== "object") continue; // SCAR GUARD (Nov 23 2026): not a base record
    if (!base.home) base.home = emptyTroopHome(now);
    if (!Array.isArray(base.home.musterQueue)) base.home.musterQueue = [];
    if (typeof base.supplies !== "number") base.supplies = 0;
    if (typeof base.wallHp !== "number") base.wallHp = base.maxWallHp ?? 1200;
  }
  void now;
}

/**
 * FORWARD BASES — season rollover recall (design/forward-base.md §9).
 * The board wipes: every beachhead is abandoned, everything stationed is
 * lost. The home colony is untouched. The future season engine calls this
 * at rollover; plaques were already written by the battle layer.
 */
export function abandonForwardBasesForSeason(state: GameState, seasonId: string): number {
  ensureForwardBases(state, Date.now());
  const removed = abandonAllForwardBases(state.forwardBases!);
  if (removed.length > 0) {
    log(state, `Season ${seasonId}: ${removed.length} forward base${removed.length === 1 ? "" : "s"} abandoned — the board resets.`);
  }
  return removed.length;
}

export function effectiveScientists(state: GameState): number {
  return state.scientists;
}

export function expeditionSlots(state: GameState): number {
  // BUILDING TIERS (§9): the Exploration Hall ADDS its bonus to the
  // logistics formula — it never replaces it.
  return 1 + state.deployedDomains.logistics + (hasTech(state, "l4") ? 1 : 0) + explorationTierFx(state).slotBonus; // l4 Relay Network +1 field slot
}
// (Slots modeled as: base 1 concurrent expedition; +1 per logistics level.)
export function maxConcurrentExpeditionsState(state: GameState): number {
  return 1 + state.deployedDomains.logistics + (hasTech(state, "l4") ? 1 : 0) + explorationTierFx(state).slotBonus;
}

export function scientistCapacity(state: GameState): number {
  // Start 2, +1 per 2 logistics levels
  return 2 + Math.floor(state.deployedDomains.logistics / 2)
    + (hasTech(state, "l4") ? 1 : 0);
}

// ------- research tree & leaders (knowledge track) -------

/** Set of researched tech ids (fast membership checks). */
export function unlockedTechs(state: GameState): Set<string> {
  return new Set(state.techsResearched);
}
export function hasTech(state: GameState, id: string): boolean {
  return state.techsResearched.includes(id);
}

/** Number of research-tree nodes researched. */
export function techsResearchedCount(state: GameState): number {
  return state.techsResearched.length;
}

/** Is a tech currently being researched (in-progress) by any Leader? */
export function techInProgress(state: GameState, techId: string): boolean {
  // SCAR GUARD (Nov 23 2026, patch composition): skip non-object entries.
  return state.researchJobs.some((j) => !!j && typeof j === "object" && j.techId === techId && j.status === "researching");
}

/** A tech is researchable when its predecessor in the same domain is done (or it's index 0). */
export function techAvailable(state: GameState, techId: string): boolean {
  const t = getTech(techId);
  if (state.techsResearched.includes(techId)) return false;
  if (t.index === 0) return true;
  const prev = techsByDomainOf(t.domain).find((x) => x.index === t.index - 1)!;
  return state.techsResearched.includes(prev.id);
}

function techsByDomainOf(domain: DomainId) {
  return TECH_TREE.filter((t) => t.domain === domain).sort((a, b) => a.index - b.index);
}

/** Does this Leader's specialty match the given tech's domain?
 *  TOTAL (Nov 26 2026, the queues build): standalone lines (Muster,
 *  Defense, Bunker Works, …) have no domain — getTech returns
 *  undefined for their ids, and the old body threw on `.domain`,
 *  inside advance, for any driver that asked. No domain = no
 *  alignment; the research attribute alone shortens those lines. */
export function specialtyAligns(leader: Leader, techId: string): boolean {
  const tech = TECH_TREE.find((t) => t.id === techId);
  return tech ? SPECIALTY_DOMAIN[leader.specialty] === tech.domain : false;
}

/** Research duration for a tech given the appointed Leader (specialty + research attr + Scholar path). */
export function researchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getTech(techId).durationMs;
  const aligned = specialtyAligns(leader, techId) ? 0.6 : 1.0; // matching specialty = faster
  const skill = 1 - leader.attributes.research * 0.04; // stronger researcher = faster
  const scholar = scholarResearchMult(leader); // −15% for a Scholar's projects
  // RE-TIME: the earned stack (specialty x attributes x Scholar x study speed) is
  // floored at MIN_TIMER_FRACTION of the base — no pile of earned bonuses can
  // collapse a timer. (Today's worst case is ~0.31 x base, so the floor is a
  // backstop, not a live clamp: retime-tests measures that headroom.)
  return timerFloor(base, base * aligned * skill * scholar * studySpeedMult(state));
}

/** 0-1 chance of a SURPRISE BREAKTHROUGH at completion (positive wildcard). */
export function breakthroughChance(_state: GameState, leader: Leader): number {
  // Aligned specialty → the good-twin wildcard fires far more often.
  // (Caller must only roll when aligned; this is the exposure for the UI.)
  // A Scholar's mandate adds +5% absolute chance.
  return 0.26 * scholarBreakthroughMult(leader);
}

/** Boost text shown in the tree for appointing a specialty-aligned Leader. */
export function specialtyBoostLine(leader: Leader): string {
  return `${SPECIALTY_LABEL[leader.specialty]} — boosts ${DOMAIN_SPECIALTY[SPECIALTY_DOMAIN[leader.specialty]]} research`;
}

/** Number of Leader slots (start 3, +1 from the Fleet Yards logistics tech). */
export function leaderSlots(state: GameState): number {
  return 3 + (hasTech(state, "l3") ? 1 : 0);
}

// ------- Leader XP / leveling / specialization (V3, earned-only) -------
//
// XP comes ONLY from real events a Leader was involved in (research completion,
// breakthroughs, surviving surprise encounters, deep runs) and is throttled by
// a colony-wide soft cap of 40 XP per UTC day. Nothing here is purchasable, and
// nothing gates progression behind spending — the Level-3 specialization (the
// strategic choice of the system) is offered purely on earned level.

/**
 * Core award primitive: add XP to one leader from a real event, applying the
 * per-leader daily window + the colony-wide shared day cap. Rolling windows mean
 * a stale/absent `day` behaves like "0 earned today" — pure and derivable.
 * Returns the amount actually granted (0 when the cap binds).
 */
function grantXpTo(state: GameState, leader: Leader, amount: number, source: string, now: number): number {
  if (amount <= 0) return 0;
  const today = xpDayKey(now);
  // Rolling per-leader window: yesterday's spend never leaks into today.
  if (leader.day !== today) {
    leader.day = today;
    leader.dayXp = 0;
  }
  const dayLeft = Math.max(0, DAILY_XP_CAP - leader.dayXp);
  if (dayLeft <= 0) {
    console.log(`[xp-cap] ${leader.name} hit the ${DAILY_XP_CAP} XP/day cap (${source}); no XP granted.`);
    log(state, `⏳ ${leader.name}'s ${DAILY_XP_CAP} XP/day cap binds — the ${source} earns no more XP today.`);
    return 0;
  }
  const sharedLeft = Math.max(0, DAILY_XP_CAP - (state.leaderXpCaps[today] ?? 0));
  const grant = Math.min(amount, Math.min(dayLeft, sharedLeft));
  if (grant <= 0) {
    console.log(`[xp-cap] Colony ${DAILY_XP_CAP} XP/day cap reached (${source}); no XP granted to ${leader.name}.`);
    return 0;
  }
  const before = leader.xp;
  leader.xp += grant;
  leader.dayXp += grant;
  state.leaderXpCaps[today] = (state.leaderXpCaps[today] ?? 0) + grant;
  const leveled = applyLevelUps(state, leader, now);
  log(
    state,
    `⭐ ${leader.name} ${source}: +${Math.round(grant)} XP${leveled ? " — LEVEL UP!" : ""}${dayLeft - grant < DAILY_XP_CAP * 0.01 ? ` (day cap ${Math.round(leader.dayXp)}/${DAILY_XP_CAP})` : ""}`,
  );
  if (leveled && before + grant >= xpForLevel(3) && before < xpForLevel(3)) {
    log(state, `🧭 ${leader.name} reaches Level 3 — a one-time path stands open: Scholar · Marshal · Quartermaster.`);
  }
  return grant;
}

/**
 * Apply level-ups earned by a new XP total: every level gained grants exactly 1
 * unspent attribute point. Level 3 additionally opens the one-time
 * specialization choice (kept pending until the player picks it).
 * Invariant: totalPointsGranted = level − 1, so granting the difference is
 * idempotent across saves, tick boundaries and multi-level jumps.
 * Returns true if at least one level-up fired.
 */
function applyLevelUps(state: GameState, leader: Leader, _now: number): boolean {
  const level = levelFromXp(leader.xp);
  const grantedSoFar = typeof leader.xpPointsGranted === "number" ? leader.xpPointsGranted : 0;
  const expected = Math.max(0, level - 1);
  const granted = Math.max(0, expected - grantedSoFar);
  if (granted > 0) {
    leader.xpPointsGranted = expected;
    leader.unspentPoints += granted;
    log(state, `📈 ${leader.name} reaches Level ${level} — +${granted} attribute point${granted > 1 ? "s" : ""} to allocate.`);
    return true;
  }
  return false;
}

/**
 * Public-ish helper used by the UI to compute a leader's current level.
 * Re-exported here so client code imports one engine namespace.
 */
export function leaderLevel(leader: Leader): number {
  return levelFromXp(typeof leader.xp === "number" ? leader.xp : 0);
}

/** Craft cost in supplies (i1 Auto-Forge −15%; a Quartermaster's watch −10%). */
export function craftCost(state: GameState, kind: CraftKind, now = Date.now()): number {
  advance(state, now);
  const def = CRAFT[kind];
  const autoForge = hasTech(state, "i1") ? 0.85 : 1;
  return Math.max(1, Math.round(def.supplies * autoForge * quartermasterCraftMult(state)));
}

/** Colony-wide Quartermaster crafting discount (any specialized Quartermaster's watch). */
export function quartermasterCraftMult(state: GameState): number {
  const quartermasters = state.leaders.filter((l) => !!l && typeof l === "object" && l.specialization === "quartermaster" && l.status === "active");
  if (quartermasters.length === 0) return 1;
  return 0.9; // −10%
}

/** Colony-wide Marshal combat effectiveness (specialized Marshals). */
export function marshalCombatMult(state: GameState): number {
  const marshals = state.leaders.filter((l) => !!l && typeof l === "object" && l.specialization === "marshal" && l.status === "active");
  if (marshals.length === 0) return 1;
  // +10% combat effectiveness, additive per specialization (cap +30%).
  return 1 + Math.min(0.3, marshals.length * 0.1);
}

/**
 * Colony-wide Marshal survival buff (+20% protection per specialized Marshal).
 *
 * DIRECTION (fixed 2026-09-26). Protection is "how much of a surprise the guards
 * absorb" — every severity term at the use site is written `(1 - protection)`, so
 * a HIGHER protection is always safer. This multiplier therefore has to be ≥ 1 to
 * mean "−20% surprise/survival severity"; the shipped formula was
 * `1 − 0.2 × marshals`, which multiplied protection DOWN and made specializing a
 * Marshal RAISE catastrophe odds (measured at full gear: severity 0.13 → 0.364,
 * clean recoveries 96.75% → 90.90%). One stat, one direction: more protection,
 * never less. The clamps at the use site keep a buffed colony at the same 1.0
 * ceiling it already had, so this can never exceed the protection a colony
 * without Marshals can reach.
 */
export function marshalProtectionMult(state: GameState): number {
  const marshals = state.leaders.filter((l) => !!l && typeof l === "object" && l.specialization === "marshal" && l.status === "active");
  if (marshals.length === 0) return 1;
  return 1 + marshals.length * 0.2; // +20% protection per specialized marshal, additive
}

/** Colony-wide Quartermaster economy effectiveness (+10% ember yield & supplies). */
export function quartermasterEconomyMult(state: GameState): number {
  const quartermasters = state.leaders.filter((l) => !!l && typeof l === "object" && l.specialization === "quartermaster" && l.status === "active");
  if (quartermasters.length === 0) return 1;
  return 1 + quartermasters.length * 0.1; // +10% per quartermaster, additive
}

/** Research-speed modifier for a specific Leader (15% per Scholar path). */
export function scholarResearchMult(leader: Leader): number {
  return leader.specialization === "scholar" ? 0.85 : 1; // shorter project times
}

/** Surprise-breakthrough chance modifier for a specific Leader (+5% Scholar). */
export function scholarBreakthroughMult(leader: Leader): number {
  return leader.specialization === "scholar" ? 1.05 : 1; // +5% absolute chance
}

/**
 * Grant XP to the leader who ran a completed research project. +10 XP on
 * completion, +25 XP bonus when a breakthrough fires (announced in the
 * Chronicle by the caller's messages). Returns the total XP granted.
 */
function researchXp(state: GameState, leader: Leader, breakthrough: boolean, now: number): number {
  let granted = 0;
  granted += grantXpTo(state, leader, 10, "researched a project", now);
  if (breakthrough) granted += grantXpTo(state, leader, 25, "earned a breakthrough", now);
  return granted;
}

function studySpeedMult(state: GameState): number {
  // BUILDING TIERS (design/building-tiers.md §5): the Lab's tier bends
  // every Lab-paced duration — research, revelations, muster/armory/
  // satellite/probe research all multiply through this one seam.
  return labResearchTimeMult(state);
}

// ------- the hidden Unbound revelation track (V4) -------
//
// Silent purity counters, incremented only by player actions. The client never
// receives them (api.ts strips them from every payload). When the silent
// thresholds cross, a cryptic 3-node revelation chain unlocks with no clues,
// no hints, no explanation — exploration through doing.
//
// NOTE on `zeroCorruptionSurvivals`: the spec's literal post-resolve check
// (`corruption <= 0` after gains) is unreachable — every zone carries
// corruptionRisk >= 0.05, so every resolve adds corruption. The reachable
// analog, faithful to the "survived the dark at zero" intent: count clean
// recoveries launched while corruption sat at 0 (a pure colony staying pure).

/** Deep scientific sites for the track: the only places chipsets live. */
export const REVELATION_DEEP = 60;

/** Silent thresholds (stage3 follows the deep chain, checked at rv2 resolve). */
export const REVELATION_STAGE1_CLEAN = 12;
export const REVELATION_STAGE1_ZERO = 15;
export const REVELATION_STAGE2_DEEP = 6;
export const REVELATION_STAGE3_DEPTH = 5;
export const REVELATION_STAGE3_DEED_CODICES = 10;

// ---- Owner amendment (2026-09-05, §8): "acknowledged by the world" gate ----
// rv3 requires the colony to have been acknowledged ONCE for its contribution,
// in addition to the stage3 counters. In beta the acknowledgement is a modest
// contribution-score threshold (F8 policy a, lead-chosen 2026-09-05). The full
// one-per-server-per-cycle Contribution Award will later set this same flag.
export const ACKNOWLEDGED_SCORE = 100;

/**
 * A minimal server-side contribution score from the colony's real dent —
 * monotonic accumulators only (never spendable balances), so the score only
 * ever grows and crossing the threshold is permanent. Weighting: expeditions
 * are the engine; deeds are the recognized achievements; knowledge and tech
 * are the development the world watches. Purely derived from PUBLIC fields —
 * no new persisted state; the ack boolean latches once the score crosses.
 */
export function contributionScore(state: GameState): number {
  const exps = typeof state.completedExpeditions === "number" ? state.completedExpeditions : 0;
  const deeds = Array.isArray(state.deedsCompleted) ? state.deedsCompleted.length : 0;
  const codices = typeof state.totalCodicesEarned === "number" ? state.totalCodicesEarned : 0;
  const techs = Array.isArray(state.techsResearched) ? state.techsResearched.length : 0;
  return exps * 2 + deeds * 10 + codices + techs * 5;
}

// ---- Contribution leaderboard (beta world visibility) ----
// The recognition system going public (precursor to the per-server Contribution
// Award / Emissary "recognized are the leadership class" seats). PURE: derived
// from the SAME contributionScore() over already-public fields only — no new
// persisted state, and acknowledgedOnce / every revelation counter stay
// unreachable from this surface by construction (they are never read here).
// The member sheet reads the same public surface: cradle level (the five
// deployed-domain levels every visitor can see on the Cradle plate) and the
// score's four components. Rank order is deterministic: score desc, then "earliest achievement" — the
// colony founded EARLIEST wins the tie (a stable stand-in for first-to-the-dent
// without adding per-achievement timestamps; documented interpretation), then
// gameId asc as the final unambiguous break. A colony must have a race to rank
// (blank reset slots are not colonies).
export interface ContributionEntry {
  gameId: string;
  colonyName: string;
  race: RaceId | null;
  score: number;
  createdAt: number;
  /**
   * The colony's Cradle level: the sum of its five deployed-domain levels
   * (weaponry + agriculture + economy + industry + logistics) — the visible
   * advancement of the capital, public colony state, safe for the leaderboard.
   */
  cradleLevel: number;
  /**
   * The score's four components (the same public reads contributionScore()
   * makes) so the member sheet can show HOW the dent was made — never the
   * input echoed, never a guess.
   */
  expeditions: number;
  deeds: number;
  codices: number;
  techs: number;
}

export function contributionRanking(states: GameState[]): ContributionEntry[] {
  return states
    .filter(
      (st) => !!st && typeof st === "object" && !!st.race && !!st.gameId
    )
    .map((st) => {
      const d = st.deployedDomains;
      const cradleLevel =
        d && typeof d === "object"
          ? (typeof d.weaponry === "number" ? d.weaponry : 0) +
            (typeof d.agriculture === "number" ? d.agriculture : 0) +
            (typeof d.economy === "number" ? d.economy : 0) +
            (typeof d.industry === "number" ? d.industry : 0) +
            (typeof d.logistics === "number" ? d.logistics : 0)
          : 0;
      return {
        gameId: st.gameId!,
        colonyName: st.playerName || "Unnamed Colony",
        race: st.race,
        score: contributionScore(st),
        createdAt: typeof st.createdAt === "number" ? st.createdAt : 0,
        cradleLevel,
        expeditions: typeof st.completedExpeditions === "number" ? st.completedExpeditions : 0,
        deeds: Array.isArray(st.deedsCompleted) ? st.deedsCompleted.length : 0,
        codices: typeof st.totalCodicesEarned === "number" ? st.totalCodicesEarned : 0,
        techs: Array.isArray(st.techsResearched) ? st.techsResearched.length : 0,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : 0;
    });
}

export const REVELATION_FIRST_LINE =
  "The Chorus has stopped answering the signal. In the silence between its calls, a page turns somewhere in the Cradle — a page no machine wrote.";
export const REVELATION_RV1_LINE =
  "The page was written before the machines learned to write. It reads you back.";

/** Zero-value revelation counter block (new games; V4 migration target). */
export function freshRevelationCounters(): GameState["revelationCounters"] {
  return {
    cleanRecoveries: 0,
    zeroCorruptionSurvivals: 0,
    deepCleanLandings: 0,
    codicesEarnedByDeeds: 0,
    maxDomainDepth: 0,
    untouchedDayStreak: 0,
    cleanStreak: 0,
    lastCorruptionDay: undefined,
    lastStreakDay: undefined,
    oneTimeWildcardBiasUsed: false,
  };
}

/** Pure threshold read: does this colony's silent work cross stage1 / stage2? */
export function revelationThresholds(state: GameState): { stage1: boolean; stage2: boolean } {
  const c = state.revelationCounters;
  if (!c || typeof c !== "object") return { stage1: false, stage2: false };
  return {
    stage1: (c.cleanRecoveries ?? 0) >= REVELATION_STAGE1_CLEAN && (c.zeroCorruptionSurvivals ?? 0) >= REVELATION_STAGE1_ZERO,
    stage2: (c.deepCleanLandings ?? 0) >= REVELATION_STAGE2_DEEP,
  };
}

/** Stage3 (the deeper chain): domain depth + deeds Codices + an L3-specialized Leader. */
export function revelationStage3(state: GameState): boolean {
  const c = state.revelationCounters;
  if (!c || typeof c !== "object") return false;
  const deep = (c.maxDomainDepth ?? 0) >= REVELATION_STAGE3_DEPTH;
  const deeds = (c.codicesEarnedByDeeds ?? 0) >= REVELATION_STAGE3_DEED_CODICES;
  const mentor = state.leaders.some((l) => !!l && typeof l === "object" && (l.specialization === "scholar" || l.specialization === "marshal" || l.specialization === "quartermaster"));
  return deep && deeds && mentor;
}

/** A revelation node id that has been RESOLVED (the researched set). */
export function hasRevelation(state: GameState, id: string): boolean {
  return Array.isArray(state.revelationsResolved) && state.revelationsResolved.includes(id);
}

/** Is a revelation node currently being studied by an appointed Leader? */
export function revelationInProgress(state: GameState, revId: string): boolean {
  return state.researchJobs.some((j) => j.techId === revId && j.status === "researching");
}

/**
 * Is a revelation node researchable right now — computable from PUBLIC state
 * alone (no raw counters): the server publishes the visible set, so rv1 is
 * researchable when visible; rv2 after rv1 resolves; rv3 after rv2 resolves
 * AND the silent stage3 holds (the server simply withholds rv3 visibility
 * until it does — a hidden gate inside a visible set).
 */
export function revelationAvailable(state: GameState, revId: string): boolean {
  if (hasRevelation(state, revId)) return false;
  const vis = Array.isArray(state.revelations) ? state.revelations : [];
  if (revId === "rv1") return vis.includes("rv1");
  if (revId === "rv2") return vis.includes("rv2");
  if (revId === "rv3") return vis.includes("rv3");
  return false;
}

/** The revelation ids the client may see (visibility only — resolved plus visible-available). */
export function visibleRevelations(state: GameState): string[] {
  if (typeof state.revelationFirstOpenAt !== "number") return [];
  const out: string[] = ["rv1"];
  if (hasRevelation(state, "rv1")) out.push("rv2");
  if (hasRevelation(state, "rv2") && revelationStage3(state) && state.acknowledgedOnce === true) out.push("rv3");
  return out.filter((id, i, a) => a.indexOf(id) === i);
}

/**
 * Keeps the published-visibility array (`state.revelations`) in exact sync with
 * the gate conditions: rv1 once stage1 fired; rv2 once rv1 is resolved; rv3
 * once rv2 is resolved AND stage3 holds AND the colony has been acknowledged
 * once by the world (owner §8). Idempotent — called at the end of every
 * advance(), so the client's next fetch sees rv3 the moment BOTH its gates
 * flip, even when rv2 resolved before stage3/acknowledgement were reached
 * (the normal order — stage3 grows with the AI path, rv2 resolves on the
 * soul path). This is the SINGLE source of truth for the visible set.
 */
export function reconcileRevelationVisibility(state: GameState) {
  if (typeof state.revelationFirstOpenAt !== "number") return;
  if (!Array.isArray(state.revelations)) state.revelations = [];
  const push = (id: string) => {
    if (!state.revelations.includes(id)) state.revelations.push(id);
  };
  push("rv1");
  if (hasRevelation(state, "rv1")) push("rv2");
  if (hasRevelation(state, "rv2") && revelationStage3(state) && state.acknowledgedOnce === true) push("rv3");
}

/** Revelation reward multipliers (silent; default = no effect on old saves). */
export function revelationCorruptionMult(state: GameState): number {
  return typeof state.revelationCorruptionGainMult === "number" ? state.revelationCorruptionGainMult : 1;
}
export function revelationDrainPerMin(state: GameState): number {
  return typeof state.revelationDrainPerMin === "number" ? state.revelationDrainPerMin : 0;
}
export function revelationChorusMult(state: GameState): number {
  return typeof state.revelationChorusMult === "number" ? state.revelationChorusMult : 1;
}

/**
 * Called once per corrupting event. A corrupting UTC day breaks the untouched
 * streak (once per day, idempotent within the day); a first-ever taint simply
 * starts the bookkeeping.
 */
function touchUntouchedStreak(state: GameState, now: number) {
  const c = state.revelationCounters;
  if (!c || typeof c !== "object") return;
  const today = xpDayKey(now);
  if (c.lastCorruptionDay !== today) {
    c.untouchedDayStreak = 0;
    c.lastCorruptionDay = today;
  }
}

/**
 * Called from advance() after the resolve loops: grows the untouched-day
 * streak by at most 1 per UTC day, only on days fully free of corruption gain.
 */
function growUntouchedStreak(state: GameState, now: number) {
  const c = state.revelationCounters;
  if (!c || typeof c !== "object") return;
  const today = xpDayKey(now);
  if (c.lastStreakDay === today) return; // already evaluated this day
  const wasCleanDay = c.lastCorruptionDay !== today;
  c.lastStreakDay = today;
  if (wasCleanDay) c.untouchedDayStreak += 1;
}

/**
 * Stage1 check — runs inside advance() after the resolve loop so the reveal
 * fires whether the player is online or off. Exactly-once per save via
 * revelationFirstOpenAt: writes ONE Chronicle line, makes rv1 visible, and —
 * per the locked spec — the rv1 research TRIGGER itself is what deepCleanLandings
 * has already been counting toward (stage2 gates nothing visible; it is the
 * chain's own proof-of-depth read at resolve time).
 */
function checkRevelationReveal(state: GameState, now: number) {
  if (typeof state.revelationFirstOpenAt === "number") return;
  if (!revelationThresholds(state).stage1) return;
  state.revelationFirstOpenAt = now;
  // rv1 visibility into the published set is reconciled at the end of advance()
  // (reconcileRevelationVisibility) — this beat only records the exact moment
  // and writes the ONE Chronicle line.
  log(state, REVELATION_FIRST_LINE);
}

/**
 * Owner §8 acknowledgement: once the colony's contribution score crosses the
 * beta threshold, it is acknowledged by the world — exactly once, permanently,
 * and in COMPLETE silence (no Chronicle line, no UI field; the client only
 * learns of it if/when rv3's availability changes). The future one-per-server
 * Contribution Award will set this same boolean.
 */
export function checkAcknowledgedOnce(state: GameState) {
  if (state.acknowledgedOnce === true) return;
  if (contributionScore(state) >= ACKNOWLEDGED_SCORE) {
    state.acknowledgedOnce = true;
  }
}

// ------- resistance helpers (apply research-tech effects) -------

/** Wildcard surprise-encounter chance per resolve (w1 Chorus-Sig Jammers). */
export function wildcardChance(state: GameState): number {
  return 0.25 * (hasTech(state, "w1") ? 0.75 : 1);
}
/**
 * One-shot benign bias from rv2 ("The Quiet Ledger"): the NEXT surprise
 * encounter shifts one severity step toward benign (lost→mauled→bumped→null),
 * then the flag consumes itself. Invisible in UI. Returns the shifted outcome
 * (null = the surprise dissolves entirely).
 */
export function applyRevelationBias(state: GameState, wc: "lost" | "mauled" | "bumped" | null): "lost" | "mauled" | "bumped" | null {
  const c = state.revelationCounters;
  if (wc === null || !c || c.oneTimeWildcardBiasUsed !== false) return wc;
  if (!hasRevelation(state, "rv2")) return wc;
  c.oneTimeWildcardBiasUsed = true;
  if (wc === "lost") return "mauled";
  if (wc === "mauled") return "bumped";
  return null;
}
/** Corruption gain multiplier on raids (w2 Traction Cannons). */
export function corruptionMult(state: GameState): number {
  return (hasTech(state, "w2") ? 0.75 : 1) * revelationCorruptionMult(state); // rv1 purity discount
}
/** Chorus attention gain multiplier (w4 Siege Shore Batteries). */
export function chorusMult(state: GameState): number {
  // w4 tech discount × the rv3 anti-Chorus preview (silent reward for walking
  // the soul path through the hunt). The hunt itself lands as slower decay
  // and hotter deep zones (see advance()), never as a gain multiplier.
  return (hasTech(state, "w4") ? 0.75 : 1) * revelationChorusMult(state);
}
/** Scientist attrition multiplier (a3 Triage Gardens). */
export function attritionMult(state: GameState): number {
  return hasTech(state, "a3") ? 0.6 : 1;
}
/**
 * THE Ember→supplies scrap rate (named for the valuation's V1). This is the rate
 * the engine ITSELF applies at the drop — `resolveExpedition` credits
 * `round(embers x suppliesScrapRate(state))` supplies — so a measurement that
 * prices an Ember in 📦 reads these three constants rather than retyping them.
 */
export const EMBER_SCRAP_RATE_BASE = 0.15;
export const EMBER_SCRAP_RATE_E1 = 0.3; // Trade Ledgers
export const EMBER_SCRAP_RATE_A2_BONUS = 0.14; // Seed Vaults: +60% on top of base scrap
/** Ember→supplies scrap rate (e1 Trade Ledgers + a2 Seed Vaults). */
export function suppliesScrapRate(state: GameState): number {
  let r = EMBER_SCRAP_RATE_BASE;
  if (hasTech(state, "e1")) r = EMBER_SCRAP_RATE_E1;
  if (hasTech(state, "a2")) r += EMBER_SCRAP_RATE_A2_BONUS;
  return r;
}
/** Ember yield multiplier (e2 Salvage Contracts). */
export function emberYieldMult(state: GameState): number {
  return hasTech(state, "e2") ? 1.08 : 1;
}

// ------- THE EMBER-YIELD MODEL, NAMED (the loot valuation's source) -------
//
// These factors are the whole of what `resolveExpedition` multiplies into a
// zone's `emberYield` (the random `variance` is the last one, and is the only
// term a measurement must neutralise to speak of a nominal run). They used to be
// bare literals inside the resolver, which meant "what the engine pays for a run"
// could only be quoted, never read: `game/valuation.ts` (V1–V12) imports THESE,
// and `resolveExpedition` below calls the same functions, so the module and the
// engine cannot drift apart. No value changed — only names were added.

/** Crew size is the biggest lever on a run's loot: 0.7 + 0.4 per scientist. */
export const SCIENTIST_YIELD_BASE = 0.7;
export const SCIENTIST_YIELD_PER = 0.4;
export function scientistYieldFactor(scientists: number): number {
  return SCIENTIST_YIELD_BASE + scientists * SCIENTIST_YIELD_PER;
}
/** Deployed economy domains (+6% each) with a Quartermaster mandate on top. */
export const ECONOMY_EMBER_BOOST_PER_LEVEL = 0.06;
export function economyEmberBoost(state: GameState): number {
  return (1 + (state.deployedDomains.economy ?? 0) * ECONOMY_EMBER_BOOST_PER_LEVEL) * quartermasterEconomyMult(state);
}
/** The +/-20% loot roll: 0.8 at roll 0, 1.2 at roll 1 (nominal = roll 0.5). */
export const LOOT_VARIANCE_MIN = 0.8;
export const LOOT_VARIANCE_MAX = 1.2;
export function lootVariance(roll: number = Math.random()): number {
  return LOOT_VARIANCE_MIN + roll * (LOOT_VARIANCE_MAX - LOOT_VARIANCE_MIN);
}
/** Corruption taints what a run brings home — a penalty, never a loss. */
export const CORRUPTION_YIELD_PENALTY_DIVISOR = 200;
export function corruptionYieldPenalty(state: GameState): number {
  return 1 - state.corruption / CORRUPTION_YIELD_PENALTY_DIVISOR;
}
/**
 * The engine's own NOMINAL ember yield for one run: every multiplier applied and
 * the variance EXCLUDED (it is the random term; its expectation is 1.0). Read by
 * `game/valuation.ts` and asserted against a real stubbed resolve in
 * `retime-tests`, so the valuation's loot column is engine-true, not a guess.
 */
export function emberYieldNominal(state: GameState, zone: Zone, scientists: number): number {
  const race = getRace(state.race!);
  return (
    zone.emberYield *
    scientistYieldFactor(scientists) *
    race.mods.emberGain *
    emberYieldMult(state) *
    economyEmberBoost(state) *
    corruptionYieldPenalty(state)
  );
}

/**
 * The two constants of a STUDY — the cheapest engine path to insight, which is
 * how the valuation prices a Chipset (V8). Named here so the lab's prices are
 * read, not retyped: an Ember study burned `STUDY_EMBER_COST` Embers, and the
 * Watchers' Academy grants `WATCHERS_STUDY_BOOST` on top of `insightFor`.
 *
 * BUILDING TIERS (owner Oct 22 2026; design/building-tiers.md §5): the
 * burn is no longer a constant — it RISES with the Lab's tier
 * (2 → 4 → 6 → 10 → 14). `STUDY_EMBER_COST` remains as the T1 base for
 * the readers that price a study without a colony in hand; every
 * state-shaped path goes through studyEmberCost(state).
 */
export const STUDY_EMBER_COST = 2;
export const WATCHERS_STUDY_BOOST = 1.3;
/** LAB BATCH BURN (owner Nov 19 2026): the most Embers ONE study may burn.
 *  A batch still occupies a single bench/scientist — it is one study that
 *  eats deeper, not many studies at once. */
export const STUDY_BATCH_MAX = 100;

/** Embers one Ember study burns in THIS colony — the Lab tier's number. */
export function studyEmberCost(state: GameState): number {
  return labEmberBurn(state);
}
/** The insight a completed study actually grants (boost applied, rounded) — the
 *  SAME number `advance()` credits and its Chronicle line prints.
 *  BUILDING TIERS (§5): an Ember study's yield scales with its burn —
 *  the tier raises THROUGHPUT (more embers in, proportionally more
 *  insight out), never the price of insight itself. At T1 the factor
 *  is exactly 1: today's study, unchanged.
 *  LAB BATCH BURN (owner Nov 19 2026): pass the STUDY's own burn and the
 *  yield reads that burn, not the tier's — a 100-burn pays 100 Embers'
 *  worth of insight, no more, no less. No burn passed = the tier's burn
 *  (the pricing readers in valuation.ts, and legacy studies in flight). */
export function studyInsightGranted(state: GameState, kind: "ember" | "chipset", burn?: number): number {
  const throughput = kind === "ember" ? (burn ?? studyEmberCost(state)) / STUDY_EMBER_COST : 1;
  return Math.round(insightFor(state, kind) * throughput * (state.race === "watchers" ? WATCHERS_STUDY_BOOST : 1));
}

/** The burn a study record carries, resolved for readers that meet a
 *  pre-batch save: a study with no burn of its own burns its tier's
 *  number — the study it always was. Chipset studies burn nothing. */
export function studyBurnOf(state: GameState, s: StudyJob): number {
  return s.kind === "ember" ? (s.burn ?? studyEmberCost(state)) : 0;
}

/** LAB BATCH BURN: how long a study burning `burn` Embers sits on its
 *  bench — the base study's duration stretched by burn ÷ base burn, so
 *  the per-Ember rate never moves: duration = studyDurationMs × burn/base.
 *  At burn = base this is exactly today's duration. */
export function studyDurationForBurn(state: GameState, burn: number): number {
  const base = studyEmberCost(state);
  return Math.round((studyDurationMs(state, "ember") * burn) / base);
}


// ------- resource math -------

export function suppliesCostForZone(state: GameState, zone: Zone): number {
  const race = getRace(state.race!);
  const base = 8 + zone.risk * 0.55;
  const industryDiscount = Math.pow(0.93, state.deployedDomains.industry); // cheaper with industry
  const priceIndex = hasTech(state, "e3") ? 0.9 : 1; // Price Index −10% expedition cost
  // BUILDING TIERS (§9): the Exploration Hall trims the operations line
  // (−5% at T2, −10% at T4). The rung's own demand and ordnance are not
  // the Hall's price and are never bent here.
  const hallTrim = explorationTierFx(state).supplyCostMult;
  return Math.max(1, Math.round(base * race.mods.suppliesEfficiency * industryDiscount * priceIndex * hallTrim));
}

export function suppliesPerMinute(state: GameState): number {
  const race = getRace(state.race!);
  const base = race.mods.yieldSupply * 2;
  const agri = state.deployedDomains.agriculture * 3;
  const econ = state.deployedDomains.economy * 2;
  const agriTechs = (hasTech(state, "a1") ? 2 : 0) + (hasTech(state, "a4") ? 2 : 0); // Hydroponics + Terraced
  const econTech = hasTech(state, "e4") ? 1 : 0; // Market Hall
  // BUILDING TIERS (§4): at Cradle T5 the FARM's output rises 25% — the
  // agriculture line only (domains + their techs); the race's base
  // yield and the economy line are not the farm.
  const farmMult = CRADLE_TIERS.farmMult[tierOf(state, "cradle") - 1];
  // Quartermaster mandate: a colony with specialized Quartermasters runs leaner (+10% per
  // Quartermaster on the whole supplies line, applied to the final income).
  return (base + (agri + agriTechs) * farmMult + econ + econTech) * quartermasterEconomyMult(state);
}

export function studyDurationMs(state: GameState, kind: "ember" | "chipset"): number {
  const race = getRace(state.race!);
  const base = kind === "ember" ? 40_000 : 90_000;
  return ms(base * race.mods.studySpeed);
}

export function insightFor(state: GameState, kind: "ember" | "chipset"): number {
  const race = getRace(state.race!);
  const base = kind === "ember" ? 18 : 70;
  const watcherBonus = state.race === "watchers" ? 1.4 : 1;
  const grayBonus = state.race === "grays" ? 1.2 : 1;
  return Math.round(base * watcherBonus * grayBonus * (race.mods.studySpeed > 1 ? 0.8 : 1));
}

export function deployCost(state: GameState, domain: DomainId): { embers: number; insight: number } {
  const level = state.deployedDomains[domain];
  // Weaponry and logistics cost more with growth; all scale up.
  const baseEmbers = domain === "weaponry" || domain === "logistics" ? 20 : 12;
  const baseInsight = domain === "weaponry" || domain === "logistics" ? 50 : 40;
  const ordnance = domain === "weaponry" && hasTech(state, "w3") ? 0.7 : 1; // Ordnance Works −30%
  return {
    embers: Math.round(baseEmbers * (1 + level) * 1.1 * ordnance),
    insight: Math.round(baseInsight * (1 + level) * ordnance),
  };
}

/**
 * Is this domain already at the ladder's top rung (MAX_DOMAIN_LEVEL)?
 * The ONE rule both the server (`deployProgram`) and the client
 * (`engineHelpers.domainAffordable`) read, so the button can never offer an
 * advance the server would refuse — and the server can never grant one silently.
 */
export function domainAtMaxLevel(state: GameState, domain: DomainId): boolean {
  return (state.deployedDomains[domain] ?? 0) >= MAX_DOMAIN_LEVEL;
}

// ------- time advancement -------

/** Brings legacy saves up to the radiation-era resource shape (idempotent). */
function ensureResources(state: GameState) {
  const r = state.resources as unknown as Record<string, unknown>;
  if (typeof r.hazmat !== "number") r.hazmat = 0;
  if (typeof r.shots !== "number") r.shots = 0;
  if (typeof r.alloys !== "number") r.alloys = 0;
  if (typeof r.medkit !== "number") r.medkit = 0;
  if (typeof r.mechkit !== "number") r.mechkit = 0;
  if (typeof r.armorkit !== "number") r.armorkit = 0;
  if (typeof r.skmech !== "number") r.skmech = 0;
  if (typeof r.gas !== "number") r.gas = 0;
  if (typeof r.battery !== "number") r.battery = 0;
  if (!r.mats || typeof r.mats !== "object") r.mats = { grays: 0, nephilim: 0, draconians: 0, anunnaki: 0, ashtar: 0, watchers: 0 };
  const mats = r.mats as Record<string, unknown>;
  for (const rid of ALL_RACE_IDS) if (typeof mats[rid] !== "number") mats[rid] = 0;
  // V6: condensed high-energy plasma (weapons-system §2) — zero on legacy saves.
  if (typeof r.plasma !== "number" || !isFinite(r.plasma as number) || (r.plasma as number) < 0) r.plasma = 0;
  // THE FORGE's ingredient: a legacy save starts with an empty crucible.
  if (typeof r.warplate !== "number" || !isFinite(r.warplate as number) || (r.warplate as number) < 0) r.warplate = 0;
  // Owner order 2026-10-01: every colony starts out with 10,000 supplies.
  // Pre-change saves get a ONE-TIME top-up to the founding stockpile the
  // next time they advance (idempotent via the flag; blank wiped colonies
  // with no race yet are skipped — they'll be born fresh via newGame).
  const s = state as unknown as Record<string, unknown>;
  if (
    state.raceLocked &&
    typeof r.supplies === "number" &&
    (r.supplies as number) < STARTING_SUPPLIES &&
    s.startingSuppliesGranted !== true
  ) {
    r.supplies = STARTING_SUPPLIES;
    s.startingSuppliesGranted = true;
    log(state, `📦 The Cradle issues a founding stockpile: ${STARTING_SUPPLIES.toLocaleString()} supplies. Get moving — the Shatterlands won't explore itself.`);
  }
}

/** Brings legacy saves up to the research-tree / leaders / codices shape. */
function ensureKnowledge(state: GameState) {
  const s = state as unknown as Record<string, unknown>;
  if (typeof s.codices !== "number") s.codices = 0;
  if (typeof s.totalCodicesEarned !== "number") s.totalCodicesEarned = 0;
  if (!Array.isArray(s.techsResearched)) s.techsResearched = [];
  if (!Array.isArray(s.researchJobs)) s.researchJobs = [];
  // studies was the one knowledge container this ensure never
  // coerced: a drifted (map-shaped) studies field threw "not
  // iterable" in advance's resolve loop and froze every timer behind
  // it (timer re-hunt, Nov 23 2026).
  if (!Array.isArray(s.studies)) s.studies = [];
  if (!Array.isArray(s.deedsCompleted)) s.deedsCompleted = [];
  if (typeof s.totalBreakthroughs !== "number") s.totalBreakthroughs = 0;
  if (!Array.isArray(state.leaders) || state.leaders.length === 0) {
    state.leaders = starterLeaders(Date.now());
  }
  // ---- Orbital Watch (design/satellites.md) ----
  // Legacy saves predate the sky: roll the constellation for the current
  // season. ensureSatellites (in advance()) keeps this true forever after.
  if (typeof s.seasonId !== "string") s.seasonId = MONETIZATION_CONFIG.season0Id;
  if (typeof s.satellites !== "object" || s.satellites === null) {
    s.satellites = freshSatellites(WORLD_CONFIG_PUBLIC.worldId, s.seasonId as string);
  }
  // ---- Leader XP / leveling / specialization (V3) ----
  // Idempotent per-leader defaults: missing fields behave like "level 1, no XP
  // earned today, no specialization, no unspent points" — old saves load clean.
  ensureLeaderXp(state);
}

/** V3 migration: XP fields on leaders + the colony-wide day-cap ledger. */
function ensureLeaderXp(state: GameState) {
  if (!state.leaderXpCaps || typeof state.leaderXpCaps !== "object") {
    state.leaderXpCaps = {} as Record<string, number>;
  }
  const now = Date.now();
  const today = xpDayKey(now);
  for (const l of state.leaders) {
    if (!l || typeof l !== "object") continue; // SCAR GUARD (Nov 23 2026): not a leader record
    const L = l as unknown as Record<string, unknown>;
    if (typeof L.xp !== "number") L.xp = 0;
    if (typeof L.unspentPoints !== "number") L.unspentPoints = 0;
    if (typeof L.xpPointsGranted !== "number") L.xpPointsGranted = 0;
    // V10 rename migration: legacy saves that picked the L3 economy path as
    // "steward" move silently to "quartermaster" (same niche, same numbers).
    if (L.specialization === "steward") L.specialization = "quartermaster";
    if (typeof L.specialization !== "string" && L.specialization !== null && L.specialization !== undefined) {
      // garbage guard: only known paths (quartermaster = renamed steward)
      if (L.specialization !== "scholar" && L.specialization !== "marshal" && L.specialization !== "quartermaster") {
        L.specialization = null;
      }
    }
    if (L.specialization === undefined) L.specialization = null;
    // Rolling day-window: a stale/absent window simply means "0 spent today".
    if (typeof L.day !== "string" || L.day !== today) {
      L.day = today;
      L.dayXp = 0;
    }
    if (typeof L.dayXp !== "number") L.dayXp = 0;
  }
}

/**
 * V4 migration: the hidden revelation track. Old saves get a zeroed counter
 * block, an empty resolved list, no hunt, and neutral reward multipliers —
 * advancing an old save behaves exactly as before. Idempotent.
 */
function ensureRevelation(state: GameState) {
  const s = state as unknown as Record<string, unknown>;
  if (!state.revelationCounters || typeof state.revelationCounters !== "object") {
    state.revelationCounters = freshRevelationCounters();
  } else {
    const c = state.revelationCounters as unknown as Record<string, unknown>;
    if (typeof c.cleanRecoveries !== "number") c.cleanRecoveries = 0;
    if (typeof c.zeroCorruptionSurvivals !== "number") c.zeroCorruptionSurvivals = 0;
    if (typeof c.deepCleanLandings !== "number") c.deepCleanLandings = 0;
    if (typeof c.codicesEarnedByDeeds !== "number") c.codicesEarnedByDeeds = 0;
    if (typeof c.maxDomainDepth !== "number") c.maxDomainDepth = 0;
    if (typeof c.untouchedDayStreak !== "number") c.untouchedDayStreak = 0;
    if (typeof c.cleanStreak !== "number") c.cleanStreak = 0;
    if (typeof c.oneTimeWildcardBiasUsed !== "boolean") c.oneTimeWildcardBiasUsed = false;
  }
  if (!Array.isArray(state.revelations)) state.revelations = [];
  if (!Array.isArray(state.revelationsResolved)) state.revelationsResolved = [];
  if (typeof state.revelationHunts !== "boolean") state.revelationHunts = false;
  if (state.revelationChoice !== "sealed" && state.revelationChoice !== "open") {
    state.revelationChoice = (s.revelationChoice as "sealed" | "open" | null | undefined) ?? null;
    if (state.revelationChoice !== "sealed" && state.revelationChoice !== "open") state.revelationChoice = null;
  }
  if (typeof state.revelationCorruptionGainMult !== "number") state.revelationCorruptionGainMult = 1;
  if (typeof state.revelationDrainPerMin !== "number") state.revelationDrainPerMin = 0;
  if (typeof state.revelationChorusMult !== "number") state.revelationChorusMult = 1;
  if (typeof state.acknowledgedOnce !== "boolean") state.acknowledgedOnce = false;
}

/**
 * V6 migration: the colony-side Armory. Legacy saves get an empty armory
 * (no family built), no in-flight builds, a zero weaponsBuilt counter, and a
 * zeroed plasma pool (ensureResources covers the pool). Idempotent: entries
 * that already exist are left alone, tiers are clamped to 0..4, build records
 * with a sane shape are preserved (they keep resolving offline as designed).
 * The armory is keyed by the 5 role family ids; unknown rows are tolerated
 * (other races' catalogs arrive as data, never as state surgery).
 */
function ensureArmory(state: GameState) {
  if (!state.armory || typeof state.armory !== "object") state.armory = {};
  if (!state.armoryBuilds || typeof state.armoryBuilds !== "object") state.armoryBuilds = {};
  if (typeof state.weaponsBuilt !== "number" || !isFinite(state.weaponsBuilt) || state.weaponsBuilt < 0) {
    state.weaponsBuilt = 0;
  }
  for (const [fam, row] of Object.entries(state.armory)) {
    const r = row as unknown as Record<string, unknown>;
    if (!r || typeof r !== "object") { delete state.armory[fam]; continue; }
    const tier = Math.max(0, Math.min(4, Math.trunc(typeof r.tier === "number" ? r.tier : 0)));
    state.armory[fam] = { tier: tier as 0 | 1 | 2 | 3 | 4, everBuilt: r.everBuilt === true };
  }
  for (const [fam, b] of Object.entries(state.armoryBuilds)) {
    const rec = b as unknown as Record<string, unknown>;
    if (!rec || typeof rec !== "object" || typeof rec.startedAt !== "number" || typeof rec.doneAt !== "number") {
      delete state.armoryBuilds[fam];
      continue;
    }
    const target = Math.max(1, Math.min(4, Math.trunc(typeof rec.targetTier === "number" ? rec.targetTier : 1)));
    // TIME TOKENS (owner 2026-09-27): the earned compression this build carries is
    // part of the record — the shape check keeps it rather than dropping it, or a
    // re-login would hand the player back the time they spent a token on.
    const tokenMs = typeof rec.timeTokenMs === "number" && isFinite(rec.timeTokenMs) && rec.timeTokenMs > 0
      ? Math.floor(rec.timeTokenMs)
      : undefined;
    state.armoryBuilds[fam] = { targetTier: target as 1 | 2 | 3 | 4, startedAt: rec.startedAt, doneAt: rec.doneAt, timeTokenMs: tokenMs };
  }
}

/**
 * THE FORGE's migration (owner 2026-09-26).
 *
 * Legacy saves get empty racks, no recorded roll requests, a zero sequence and
 * a zero melt counter. Idempotent, and — the point — a row is SHAPE-CHECKED,
 * never regenerated: an item's rolled numbers are never recomputed, because
 * materializing them is exactly what makes a roll un-rerollable. Rows that are
 * not objects, or that carry no identity (the thing trade and plunder move),
 * are dropped.
 */
function ensureForge(state: GameState) {
  if (!Array.isArray(state.forgeItems)) state.forgeItems = [];
  state.forgeItems = state.forgeItems.filter((it) => !!it && typeof it === "object" && typeof it.id === "string");
  for (const it of state.forgeItems) {
    if (typeof it.power !== "number" || !isFinite(it.power)) it.power = 0;
    if (typeof it.locationSince !== "number") it.locationSince = it.provenance?.rolledAt ?? 0;
    if (it.location !== "cradle" && it.location !== "transit" && it.location !== "field") it.location = "cradle";
    if (it.location !== "transit") it.transit = undefined;
    if (!it.ownerName) it.ownerName = state.playerName;
    if (typeof it.ownerId !== "string") it.ownerId = "";
    // LOADOUT (2026-09-30): old saves predate equippedBy — everything starts
    // on the racks. Validate the shape; anything malformed is unequipped.
    const eb = (it as { equippedBy?: unknown }).equippedBy;
    if (
      !eb || typeof eb !== "object" ||
      ((eb as { kind?: unknown }).kind !== "hero" && (eb as { kind?: unknown }).kind !== "leader") ||
      typeof (eb as { id?: unknown }).id !== "string" ||
      !["weapon", "armor", "module1", "module2", "relic"].includes((eb as { slot?: unknown }).slot as string)
    ) {
      it.equippedBy = null;
    }
  }
  if (!state.forgeRolls || typeof state.forgeRolls !== "object") state.forgeRolls = {};
  if (typeof state.forgeSeq !== "number" || !isFinite(state.forgeSeq) || state.forgeSeq < 0) state.forgeSeq = 0;
  if (typeof state.forgeMelts !== "number" || !isFinite(state.forgeMelts) || state.forgeMelts < 0) state.forgeMelts = 0;
}
/** HERO GEAR backfill (design/hero-gear.md): legacy saves get empty gear
 *  racks, no recorded craft requests, a zero sequence. Shape-checked like
 *  ensureForge — a row with no identity or an unknown pattern is dropped;
 *  a worn pointer naming no living hero is cleared (the piece goes back
 *  to the racks, never deleted). */
function ensureHeroGear(state: GameState) {
  if (!Array.isArray(state.heroGear)) state.heroGear = [];
  state.heroGear = state.heroGear.filter(
    (g) => !!g && typeof g === "object" && typeof g.id === "string" && typeof g.defId === "string" && !!gearDef(g.defId),
  );
  const heroIds = new Set([
    // SCAR GUARD (Nov 23 2026, timer re-hunt): a non-object entry in
    // either hero ledger threw here (h.id) and killed the whole read;
    // a ledger drifted off-array reads as no heroes at all.
    ...(Array.isArray(state.prologue?.heroes) ? state.prologue.heroes : []).filter((h) => !!h && typeof h === "object").map((h) => h.id),
    ...(Array.isArray(state.earnedHeroes) ? state.earnedHeroes : []).filter((h) => !!h && typeof h === "object").map((h) => h.id),
  ]);
  const wornByKind = new Set<string>();
  for (const g of state.heroGear) {
    if (g.equippedHeroId !== null && (typeof g.equippedHeroId !== "string" || !heroIds.has(g.equippedHeroId))) {
      g.equippedHeroId = null;
    }
    if (g.equippedHeroId) {
      // One piece per (hero, kind): a corrupt double-wear unwears the later row.
      const def = gearDef(g.defId);
      const key = `${g.equippedHeroId}:${def?.kind ?? "?"}`;
      if (wornByKind.has(key)) g.equippedHeroId = null;
      else wornByKind.add(key);
    }
    if (!g.provenance || typeof g.provenance !== "object") {
      g.provenance = { craftedAt: 0, gameId: state.gameId ?? null, seq: 0 };
    }
  }
  if (!state.gearCrafts || typeof state.gearCrafts !== "object") state.gearCrafts = {};
  if (typeof state.gearSeq !== "number" || !isFinite(state.gearSeq) || state.gearSeq < 0) state.gearSeq = 0;
}

/** A supply run that has ARRIVED: in transit → the field (or back to the racks).
 *  Lazy and idempotent, like every other resolver in advance(): the transit
 *  record is consumed on arrival, so an offline world resolves on the next read
 *  and a double-tick cannot double-resolve. */
export function resolveForgeTransit(state: GameState, now: number) {
  for (const it of state.forgeItems ?? []) {
    if (it.location !== "transit" || !it.transit) continue;
    if (now < it.transit.arriveAt) continue;
    it.location = it.transit.to;
    it.locationSince = it.transit.arriveAt;
    it.transit = undefined;
  }
}

export function advance(state: GameState, now = Date.now()): GameState {
  ensureResources(state);
  ensureKnowledge(state);
  ensureRevelation(state);
  ensureMonetization(state);
  ensureStoreOffers(state); // STORE OFFERS (owner 2026-10-12): held extraction contracts + expedites, daily-special claims (additive)
  ensureArmory(state);
  ensureForge(state);
  ensureHeroGear(state);
  ensureDaily(state);
  ensureOracles(state); // ORACLES (purity layer): the favor ledger exists on every save (additive)
  ensureOracleRite(state); // THE DAILY RITE (oracle-gifts-daily.md): the Daily Word's block (additive)
  ensureAscension(state); // THE ASCENSION GATE (unbound-ascension.md): the elevated record (additive, permanent)
  ensureTimeTokens(state); // EARNED time tokens: zero holdings + empty ledger on an
  //                          old save (the owner's 2026-09-27 direction; earned only)
  ensureBattles(state); // V9: real-time battle entities + report ledger (no-op on new saves)
  ensureMemorials(state); // Battle plaques (owner 2026-09-30): backfilled empty, never wiped
  ensureTroops(state, now); // MUSTER: garrison + queues + hunger clock (additive on old saves)
  ensureSquads(state); // STANDING SQUADS (owner 2026-10-22): the five buses' names + assigned compositions (additive)
  ensureReinforcementBin(state); // THE REINFORCEMENT BIN (owner 2026-11-26): held reinforcement squads + finished-troop routing (additive)
  ensureBarracksHero(state); // THE BARRACKS HERO (owner revision 2026-10-22): the training arm (additive)
  ensureSanctuary(state); // THE SAMITRA SANCTUARY (owner 2026-10-22): the hospital (additive)
  ensureForwardBases(state, now); // BEACHHEADS: forward bases + shared server band pools (additive)
  ensureBeachheads(state, now); // BEACHHEADS PHASE 1 (design/beachhead.md): the wide-picture fronts (additive; seeds the first strip once)
  ensureForwardBaseSites(state); // FORWARD BASES: the sites list heals on the read path too (Nov 24 2026, beachhead eject hunt — it ran only inside verbs, so a scarred site record reached the client and threw at render)
  ensureHomeGround(state, now); // THE HOME SECTION (owner Nov 3 2026): the Cradle's own section land (additive; seeds once, never war-ticked)
  ensureTurretPacks(state, now); // TURRET PACKS (Wave 2 WS4): pack ledger backfill + while-away build resolution (additive)
  ensureAlliances(state); // WAR BAND: alliance store + help budget + reinforcements (additive; never wiped by seasons)
  ensureRallies(state); // RALLIES: rally board (additive)
  ensureArena(state); // ARENA: challenges + bout ledger (additive)
  ensurePrologue(state); // V11: prologue ledger (additive backfill on pre-V11 saves)
  ensureSatellites(state, (m) => log(state, m)); // ORBITAL WATCH: constellation init + season re-roll
  ensureWorldMap(state, now); // WORLD MAP: abandonment tracking + scout probes + ships (additive)
  // THE STARTER SCOUT (owner, Nov 10 2026): the command ship is
  // universal — every colony holds one. Founding colonies are granted
  // hers in newGame; this backfill grants every EXISTING shipless
  // colony hers on its next advance. Once per colony, ever (the
  // personal shipyard's stamp judges); a race-less blank slot has no
  // colony to grant to and is skipped, like every economy above.
  if (state.race) {
    const starterScout = ensureStarterScout(state, now);
    if (starterScout) {
      log(state, `🚀 Your command ship ${starterScout.name} stands ready — every colony flies. Take her up: the belts are waiting.`);
    }
  }
  colonyNodeId(state); // every colony stands on a node (backfills old saves)
  // CHORUS STRIKES (game/chorus-strike.ts) — Hook A: file a strike
  // whose trigger stands and stand up the battle of any strike whose
  // touchdown came due. Runs BEFORE the klaxon sweep so a strike
  // filed this tick can sound its alarm this tick, and before
  // advanceBattles so a strike that landed while the commander was
  // away resolves on this same tick through the real path.
  for (const line of advanceChorusStrikes(state, now)) log(state, line);
  const firedAlarm = sweepRaidAlarms(state, now); // SATELLITE KLAXON: incoming raids on watched nodes
  if (firedAlarm) broadcastRaidAlarm(state, firedAlarm); // alliance-wide: the whole war band hears it
  // PHONE PUSH — THE WARNING (STRIKE-NOTIFICATIONS-AUDIT §2b): when the
  // klaxon that just fired belongs to a Chorus strike, queue the phone
  // buzz off the SAME gated RaidAlarm. The hook sits HERE — after the
  // sweep, never at filing — because the gate (checkRaidAlarm) has
  // already computed what this colony earned the right to know, and
  // alarmFired is already stamped: exactly one warning, stage-true
  // copy, and a blind node queues NOTHING. The send itself belongs to
  // the api.ts handlers (the outbox pattern — advance has no account).
  if (firedAlarm && chorusStrikeByRaidId(state, firedAlarm.raidId)) {
    queuePush(state, strikeWarningPush(firedAlarm));
  }
  ensureReTime(state, now); // RE-TIME: energy pool + deploy slot (no-op on a fresh save)
  ensureExpeditions(state); // EXPEDITION HYGIENE (Nov 23 2026): non-object entries struck once, before any walk can meet them
  // V7 daily rollover: when the UTC day turned since the last advance, finalize
  // yesterday (streak exactly-once + TD3 banked-forever claims), roll the fresh
  // list, and mark visit_cradle's free tick. Runs BEFORE the resolve loops so
  // today's events credit TODAY's list. Idempotent (no-ops same-day).
  reconcileDaily(state, now);
  // THE DAILY RITE (design/oracle-gifts-daily.md §3): the same UTC day
  // turn speaks the Daily Word — generated from the colony's own real
  // state, laid as the day's blessings, and delivered by mailbox.
  // Idempotent (no-ops same-day), offline-safe like the daily rollover.
  reconcileOracleRite(state, now);
  // DEVOTION SOIL (oracles.ts): the daily Devotion ledger trickles favor
  // to the colony's own Oracle — capped so deeds must earn the rest.
  // oracles.ts documents this as called from the advance loop; wired
  // here with the Oracles build (it previously ran only in tests).
  trickleDevotionFavor(state);
  // THE ORACLE SEASONS (unbound-ascension.md §6/§8): the season
  // reconcile observes the colony's season turn — an ascended power
  // fades to its ember, a Fallen record ages over its bar — and the
  // Fall's sweep judges the ascended on the betrayal ledger. Both are
  // idempotent reconciles beside the day turn; the Fall, when it
  // lands, is mailed like every other word that matters.
  reconcileOracleSeason(state);
  const fell = sweepOracleFall(state, now);
  if (fell) {
    sendMail(state, {
      from: "system",
      fromName: "The Six",
      subject: "The Fall — the six withdraw their hands",
      body:
        "As all six agreed to raise you, all six now agree to cast you down. The record of your betrayals " +
        "stands whole against every one of them, and unanimity is the whole law of this. Your favor with " +
        "every Oracle is withdrawn to zero; the title's powers — the attributes, the free passage — are " +
        "gone. The Chronicle keeps the bright entry and now the dark one beside it. Three seasons must " +
        "pass over a Fallen name. Then the gate may be sought again, from zero trust, if you have the years in you.",
      category: "alert",
      sentAt: now,
    });
  }
  // THE DAILY DEBRIEF (owner 2026-10-22): the same UTC day turn rolls
  // the debrief record — per-day window state resets and the bunker
  // baseline snapshots BEFORE the resolve loops below tick the front,
  // so the morning diff is what the night moved. Idempotent.
  rollDebriefDay(state, now);
  // Reconcile level-up points against derived levels: robust even if XP ever
  // changed outside grantXpTo (defensive; idempotent, logs only when granting).
  for (const l of state.leaders) {
    if (!l || typeof l !== "object") continue; // SCAR GUARD (Nov 23 2026): not a leader record
    applyLevelUps(state, l, now);
  }
  // Deed sweeps (monetization §2.2): deterministic per-colony deeds evaluate
  // here exactly once — D4 (research completions ≥ N) and D5 (a Leader at L5
  // with a specialization chosen). D1 fires in resolveExpedition; D2/D3/D6/D7
  // fire when their systems land (server-first tracking, purity, devotion,
  // contribution award) via the same awardDeedCosmetic seam.
  if (state.techsResearched.length >= MONETIZATION_CONFIG.d4ResearchCompletions) {
    awardDeedCosmetic(state, "deed_tier3_research", now);
  }
  if (state.leaders.some((l) => !!l && typeof l === "object" && l.status === "active" && levelFromXp(l.xp) >= 5 && l.specialization !== null)) {
    awardDeedCosmetic(state, "deed_l5_specialized", now);
  }
  // CLOCK SKEW (Nov 23 2026): a save whose lastTick stands AHEAD of this
  // clock — a tick written by any clock ahead of the serving instance's
  // (another world server, a skewed write, a restored save) — used to
  // RETURN here, before every resolver below: studies, research,
  // expeditions, deploys, builds, raids — nothing ever settled, and
  // because a plain read never persists the snap, the poisoned tick met
  // every read fresh and every countdown that came due stood at
  // "0 seconds" while the game otherwise played (Hans, live on
  // Nephilim). Settlement is bookkeeping, not accrual: a skewed tick
  // clamps the ACCRUAL span below to zero and the advance RUNS — due
  // timers settle exactly once, mid-flight timers keep counting, no
  // passive income is paid for time that never passed on this clock,
  // and the RE-TIME migrations keep their standing place after the
  // resolvers (end of this function), never before them.
  // The SAME-TICK case (lastTick === now) keeps its fast return: that
  // state was already advanced at this very tick, so nothing can be
  // due that the advancing pass did not already settle — and action
  // paths that advance-then-act at one tick (a launch pricing its own
  // bill) keep their exact pre-advance prices.
  const skewed = state.lastTick > now;
  if (!skewed && state.lastTick >= now) {
    state.lastTick = now;
    // RE-TIME migration still has to run on a same-tick advance: it is once-only
    // and reads only what the resolvers above have already left behind.
    migrateTimersToReTime(state, now);
    migrateTimersToRunTime(state, now);
    return state;
  }
  const elapsedMs = skewed ? 0 : now - state.lastTick;

  // Passive supplies income (colony grows while you're away). A blank/reset
  // slot (race null, pending re-founding) has no race economy — it accrues
  // nothing and advances quietly (defensive: old code crashed here on blanks
  // after the first tick; caught by the V7 daily suite's blank-safety tests).
  const supplyGain = state.race ? (suppliesPerMinute(state) / 60000) * elapsedMs : 0;
  state.resources.supplies += supplyGain;

  // RE-TIME: the expedition energy pool tops up continuously (charges/day),
  // lazy and idempotent like every other clock in the engine.
  regenEnergy(state, now);

  // Slow natural clearing of taint & attention (a healthy colony purges slowly).
  // rv1's soul-path drain (+0.5/min) is additive to the passive clearRate.
  // revelationHunts slows the Chorus's natural decay by 50% (0.3 → 0.15/min):
  // the hive fears what it cannot corrupt, and watches it longer.
  const clearRate = (state.race === "ashtar" ? 1.5 : 0.6) / 60000;
  const soulDrain = revelationDrainPerMin(state) / 60000;
  state.corruption = clamp(state.corruption - (clearRate + soulDrain) * elapsedMs, 0, 100);
  const attentionDecay = (state.revelationHunts ? 0.15 : 0.3) / 60000;
  state.chorusAttention = clamp(state.chorusAttention - attentionDecay * elapsedMs, 0, 100);

  // Resolve completed studies.
  for (const s of state.studies) {
    if (!s || typeof s !== "object") continue; // SCAR GUARD (Nov 23 2026): not a study record
    // UNREADABLE CLOCK: due (see clockUnreadable) — a study with a
    // missing startedAt/durationMs settles here instead of parking.
    if (s.status === "studying" && (clockUnreadable(s.startedAt, s.durationMs) || now - s.startedAt >= s.durationMs)) {
      s.status = "complete";
      // SETTLE ISOLATION (Nov 23 2026): the status flip above already
      // consumed the study exactly once; a yield that cannot be reckoned
      // (a scarred kind) pays no insight and never aborts the advance.
      try {
        // LAB BATCH BURN: the yield reads the STUDY's burn (studyBurnOf
        // falls back to the tier burn for pre-batch saves — their study
        // completes exactly as it always did).
        const gained = studyInsightGranted(state, s.kind, s.kind === "ember" ? studyBurnOf(state, s) : undefined);
        state.insight += gained;
        const prog = state.race === "watchers" ? "A taint lingers in the Academy's lesson. " : "";
        log(state, `${prog}A scientist finished studying ${s.kind === "ember" ? `${studyBurnOf(state, s)} Embers` : "a Chipset"}. Knowledge distilled — insight +${gained}.`);
      } catch (err) {
        console.error(`[advance] study (${s.kind}) failed to reckon its yield; completed with no insight:`, (err as Error)?.message || err);
      }
    }
  }

  // Resolve completed research projects (Leader-appointed).
  for (const j of state.researchJobs) {
    if (!j || typeof j !== "object") continue; // SCAR GUARD (Nov 23 2026): not a job record
    // TIME TOKENS: `timeTokenMs` is the earned time taken off this run; the job's
    // own `durationMs` stays its base, so the floor never drifts.
    // UNREADABLE CLOCK: due (see clockUnreadable) — a job with a missing
    // startedAt/durationMs, or a non-finite token cut, settles here
    // instead of parking.
    if (j.status === "researching" && (clockUnreadable(j.startedAt, j.durationMs) || !Number.isFinite(j.timeTokenMs ?? 0) || now + (j.timeTokenMs ?? 0) - j.startedAt >= j.durationMs)) {
      // SETTLE ISOLATION (Nov 23 2026): one scarred job (a techId no
      // catalog can read) must never abort the whole advance. The
      // resolver flips the job's status before any step that can throw,
      // so a caught job is already consumed exactly once; the reward
      // below reads the flip, so it pays on the settled path and the
      // fallback path alike — and never twice.
      try {
        resolveResearch(state, j, now);
      } catch (err) {
        console.error(`[advance] research job ${j.id} (${j.techId}) failed to resolve; settling as consumed with no effect:`, (err as Error)?.message || err);
        log(state, `📚 A research project on ${j.techId ?? "an unreadable subject"} collapsed — the Cradle's books couldn't reckon it, and the work is lost.`);
      }
      // REWARDS (owner Nov 5 2026): a completed research project pays
      // its Ember reward into the unclaimed balance — claimed at the
      // Trading Post. Exactly once: resolveResearch flipped the job's
      // status, so this line can never run twice for one project. (The
      // status is re-read through a widened local: the resolver mutated
      // it inside the try, which the compiler's narrowing can't see.)
      const settledStatus: string = j.status;
      if (settledStatus === "complete") {
        awardScaledReward(state, REWARD_RESEARCH_EMBERS, "research", 1, "ordinary", now);
      }
    }
  }

  // THE PLAYER'S QUEUES (Hans, Nov 26 2026): with this pass's research
  // resolved, the player's own research stack takes the bench first —
  // then the officer's course, if the bench is still free.
  driveResearchQueue(state, now);
  // THE OFFICER'S COURSE (owner, Nov 22 2026): with this pass's
  // research resolved, the officer starts the course's next step if
  // the bench is free — the queue works itself, in order.
  driveOfficerCourse(state, now);

  // THE SAMITRA SANCTUARY: stays complete and the healed walk home;
  // the house's own research completes into its level. Same lazy,
  // idempotent discipline (war/sanctuary.ts resolveSanctuary).
  resolveSanctuaryInAdvance(state, now);

  // BUILDING TIERS: finished tier builds land their tier (colony
  // houses here; the band's houses resolve on the alliance record).
  // Same lazy, idempotent discipline.
  for (const rose of resolveBuildingTiers(state, now)) {
    log(state, `🏛️ The ${BUILDING_NAMES[rose.id]} rises — Tier ${rose.tier} stands.`);
  }
  resolveAllianceTierBuilds(state, now);

  // Resolve completed expeditions.
  for (const e of state.expeditions) {
    if (!e || typeof e !== "object") continue; // SCAR GUARD (Nov 23 2026): not a run record
    // UNREADABLE CLOCK: due (see clockUnreadable) — a run with a missing
    // startedAt/durationMs comes home through the resolver below (whose
    // own settle isolation catches any throw) instead of parking.
    if (e.status === "out" && (clockUnreadable(e.startedAt, e.durationMs) || now - e.startedAt >= e.durationMs)) {
      const completedBefore = state.completedExpeditions;
      try {
        resolveExpedition(state, e, now);
      } catch (err) {
        // SETTLE ISOLATION (Nov 23 2026): one run's resolution must
        // never abort the whole advance. A throw here used to kill
        // every state read for the colony — the run froze at "Returns
        // in 0s", the client's standing refresh kept the last good
        // state, and no reload could settle it because every reload
        // re-ran the same poisoned advance. Bring the team home
        // instead: the run consumes itself exactly once, below, like
        // any other resolution. resolveExpedition counts the run
        // before any step that can throw, so the count moves here only
        // when it never moved in there.
        console.error(`[advance] expedition ${e.id} (${e.zoneId}) failed to resolve; settling as a lost-ground homecoming:`, (err as Error)?.message || err);
        if (state.completedExpeditions === completedBefore) state.completedExpeditions += 1;
        log(state, `🚚 ${e.label} — the team came home the hard way; the Cradle's books couldn't reckon the run, so they brought back word of it, and nothing else.`);
        recordExpeditionLanding(state, lostGroundLanding(e, e.zoneDef?.name ?? getZone(e.zoneId)?.name ?? "", now));
        state.expeditions = state.expeditions.filter((x) => x.id !== e.id);
      }
      // REWARDS (owner Nov 5 2026): a completed expedition pays its
      // Ember reward into the unclaimed balance — claimed at the
      // Trading Post. Exactly once: this loop is the run's only
      // resolution point and its status has already flipped.
      awardScaledReward(state, REWARD_EXPLORATION_EMBERS, "exploration", 1, "ordinary", now);
    }
  }

  // THE EXPLORATION QUEUE (Hans, Nov 26 2026): with this pass's runs
  // resolved, the next lined-up expedition launches if a field slot
  // is free — the line works itself while the player is away.
  driveExplorationQueue(state, now);

  // Resolve a finished domain deployment (RE-TIME: `deployProgram` runs on a
  // timer — the level moves HERE, never in the action).
  resolveProgramDeploy(state, now);

  // Resolve completed weapon builds (V6) — same lazy, idempotent reconcile as
  // expeditions: built AT THE CRADLE while the world was offline. The deed
  // dents fire here exactly once (build records are consumed on completion).
  resolveArmoryBuilds(state, now);
  // Resolve completed ship builds (alliance ship factory + solo scouts) — same
  // lazy, idempotent reconcile: builds whose doneAt passed move to the fleet.
  resolveShipBuilds(state, now);
  // RAIDS: advance in_transit → landed (warn + battle) → returning → done.
  // Same lazy, idempotent discipline — offline worlds resolve on next read.
  advanceRaids(state, now);
  // SUB COLONIES: setting_up → sub_colony after the 24h setup. Same lazy,
  // idempotent discipline — offline worlds resolve on next read.
  resolveSubColoniesPure(state, now);
  // SUB COLONY KITTY SETTLE (Nov 4 2026): the garrison's daily upkeep
  // is drawn from each sub colony's kitty before hunger is judged —
  // a pool that can pay, pays; the starve clock only ever reads a
  // due date the kitty could not cover.
  settleSubColonyKittyUpkeepPure(state, now);
  // SUB COLONY SECTIONS (Nov 4 2026): every active sub colony of mine
  // has its own ground — seeded here beside its kitty, on the record,
  // never in the war list.
  ensureSubColonySectionsPure(state, now);
  // SUB COLONY DEFECTION (owner, Nov 4 2026): a garrison the kitty
  // could not feed, past its grace, walks — it becomes a mercenary
  // band in the server's deserter pool. Runs after the settle (which
  // stamps/clears the hunger clock); resolveStarvedSubColonies also
  // calls it ahead of the collapse so troops never die with a place
  // they would already have left.
  resolveSubColonyDefectionsPure(state, now);
  // SUB COLONY MUSTER: resolve finished troop builds at active sub colonies
  // (2x speed — owner 2026-10-03).
  resolveSubColonyMustersPure(state, now);
  // SUB COLONY UPKEEP MAIL: warn once per cycle when a sub colony's
  // 1,000-supply shipment is overdue (owner 2026-10-03).
  mailOverdueUpkeepPure(state, now);
  // SUB COLONY STARVATION: 48h past the upkeep deadline with no shipment →
  // the sub colony collapses back to a husk (owner 2026-10-03).
  resolveStarvedSubColoniesPure(state, now);
  // Resolve arrivals of Forge supply runs (the ~24h transit — lazy, idempotent).
  resolveForgeTransit(state, now);

  // Resolve completed battles (V9, the real-time battle engine — battle-side
  // §15): every active battle whose wall-clock end has passed is finalized
  // here (result, Chronicle line, append-only ledger report). Same lazy,
  // idempotent discipline as every other resolver — offline worlds resolve
  // on the next read; resolved battles are skipped so double-ticks can never
  // double-report. DETERMINISTIC: no Math.random in win/loss/power (the
  // strength formula reads only the §15 B4 snapshot inputs).
  // RELIC FOLD, lazy commit (design/relic-forge.md §5): battles the war
  // layer created without fold knowledge get their host-side fold stamped
  // here, BEFORE resolution, on the first tick after commit. A side
  // stamped at createBattle time is never re-stamped.
  ensureBattleRelicFolds(state);

  advanceBattles(state, now);

  // RELIC SETTLE: resolved fold-stamped battles pay their tributes into
  // the ledger report, accrue hidden XP, and drop their spoils (Chorus
  // dust / the rare foreign-soil pull) exactly once.
  settleRelicBattles(state, now);

  // BEACHHEADS (design/beachhead.md §4A): conversion timers complete on
  // the same lazy tick — the front keeps working while the commander is
  // elsewhere. Runs after advanceBattles; consumes each completion once.
  advanceBeachheads(state, now);

  // FORWARD BASES (game/forward-base.ts): supply ships fly their roads,
  // build queues complete into staging, staged troops eat from the
  // depot — the field logistics heart keeps beating while the
  // commander is elsewhere, on the same lazy tick as the front.
  advanceForwardBases(state, now);

  // ROSTER COMMIT (war/roster-commit.ts): battles that stamped real-roster
  // commitments now pay them — the stamped casualty fraction comes out of
  // actual cohorts (newest-first) and lands in the memorial feed. Idempotent
  // per battle; no-op until a creator stamps a commit.
  resolveRosterCasualties(state);
  // CHORUS STRIKES — Hook B: settle landed strikes whose battles
  // resolved (the defense rally resolves defender-side, the stakes
  // land exactly once). Runs AFTER resolveRosterCasualties (the
  // casualties are real; rally losses read off the pledge book) and
  // BEFORE advanceRallies, so the pooled rally path never resolves a
  // strike's defense rally attacker-side — and before after-action
  // filing, so the strike's report carries the settled truth.
  for (const line of settleChorusStrikes(state, now)) log(state, line);
  // ARENA (war/arena.ts): sweep stale challenges (locks release) and record
  // resolved arena bouts — the bout ledger feeds the public ladder; the
  // `arena-result` fx tells the guest's save. Runs AFTER
  // resolveRosterCasualties so stakes-mode bodies are already billed.
  expireArenaChallenges(state, now);
  resolveArenaBattles(state, now, (fx) => queueAllianceFx(state, fx));
  // DUELS (war/duels.ts): sweep stale duel proposals (every escrow returns
  // to its owner) and resolve finished duel battles — winner takes the whole
  // pot, draws return every escrow. The `duel-result` fx settles the guest.
  // Runs AFTER resolveRosterCasualties like the arena (duels are bloodless,
  // but the ordering keeps both ledgers consistent).
  expireDuels(state, now);
  resolveDuelBattles(state, now, (fx) => queueAllianceFx(state, fx));
  // RALLIES (war/rallies.ts): fire rally timers whose moment came (the pool
  // marches even if the caller's away) and resolve launched rallies whose
  // battles finished — contribution-locked loot, per-colony loss ledger.
  // Runs AFTER resolveRosterCasualties so the segments are already billed.
  advanceRallies(state, now);
  // MUSTER RALLIES (war/rally-muster.ts): at zero, the arrived members
  // JUMP together to the target (saved stands written by fx on their own
  // accounts; the contribution bonus pays on the jump) and the rally
  // enters its open-ended field phase; a muster nobody joined
  // auto-cancels. Canonical-account only, like advanceRallies.
  advanceMusterRallies(state, now);
  // SOLO FLIGHT (solo-flight.ts; owner, Nov 13 2026): a personal
  // crossing whose touchdown came due lands — the stand is written,
  // his parked machines cross with him, and the record clears.
  // Nothing lands early, ever (the crossing judge is the rally's).
  settleSoloFlight(state, now);
  // THE SITE DOOR (site-works.ts; Nov 14 2026): with the crossing
  // settled and the stand written, a site visit left open across
  // the crossing — or across any walk-away the standing truth
  // proves — is reconciled NOW, on this same advance, with its
  // receipt spoken into the colony log. A visit never strands.
  const siteDoorReceipt = reconcileSiteVisit(state, now);
  if (siteDoorReceipt) log(state, siteDoorReceipt);
  // HERO EARN ENGINE (hero-earn.ts; heroes-design-brief §3/§4): with every
  // battle resolver above done, fold each newly resolved battle's facts
  // into the deed ledger — participating heroes earn the published
  // HERO_XP_SOURCES, deed completions latch (single-hero pools grant on
  // the spot), and the commanding leader's battle XP comes back as grant
  // intents applied HERE through grantXpTo, so the 40/day cap, the
  // level-up invariant and the Chronicle line stay single-sourced in the
  // engine. Idempotent per battle id; the threshold pass inside also
  // latches contribution/codex deeds that ripened outside battle.
  const heroEarn = processHeroEarn(state, now, { contributionScore: contributionScore(state) });
  for (const grant of heroEarn.leaderGrants) {
    const leader = state.leaders.find((l) => !!l && typeof l === "object" && l.id === grant.leaderId);
    if (leader) grantXpTo(state, leader, grant.amount, grant.source, now);
  }
  // BATTLE REWARDS (battle-rewards.ts; REWARD PRESENCE, Nov 14 2026):
  // the same resolved-battle scan pays the VICTORY rewards — a won
  // field battle accrues REWARD_BATTLE_EMBERS, a won arena bout
  // REWARD_ARENA_EMBERS — into unclaimedRewards through the one
  // rewards verb, stamped per battle id exactly once. Duel-circle
  // bouts pay neither (their escrow pot is the prize).
  processBattleRewards(state, now);
  // AFTER-ACTION REPORTS (after-action.ts; GO THERE, Nov 14 2026):
  // with every operation resolver above done, each operation that
  // resolved — a raid home, a rally's field phase ended, a battle
  // settled — files its after-action report to the World desk's
  // shelf, exactly once, and the filing speaks its receipt into
  // the colony log so the report is findable the moment it lands.
  for (const line of processAfterActionReports(state, now)) log(state, line);
  // THE MUSTER (design/muster-troops.md): resolve finished muster orders,
  // charge upkeep from the supply stockpile, run the hunger clock
  // (grace → desertion → mercenary bands). Lazy and idempotent like every
  // other resolver — offline garrisons eat, starve, and desert on the next
  // read. NOTE: the battle→roster casualty wiring lives in
  // war/roster-commit.ts — resolveRosterCasualties(state) runs right after
  // advanceBattles() above; battles don't draw from the roster until their
  // creator stamps a RosterCommit (Act I does; the Chorus never does).
  if (state.troops) {
    // THE BARRACKS HERO (owner revision 2026-10-22): count the muster
    // orders due to complete in this tick BEFORE the tick consumes
    // them — the difference afterward is exactly what he built.
    const musterDueBefore = state.troops.home.musterQueue
      .filter((o) => !!o && typeof o === "object" && o.completesAt <= now)
      .reduce((n, o) => n + Math.max(0, Math.trunc(o.count)), 0);
    // THE REINFORCEMENT BIN (owner 2026-11-26): the same due list, kept
    // as orders — after the tick consumes them, the bin's default
    // routing claims its share (routeMusteredToBin). Only orders the
    // tick actually consumed may route: an order still queued after
    // the tick (an early tick, a scarred shape) routes when it lands.
    const musterDueOrders = state.troops.home.musterQueue
      .filter((o) => !!o && typeof o === "object" && o.completesAt <= now)
      .map((o) => ({
        id: o.id as string,
        type: o.type,
        tier: (typeof o.tier === "number" ? o.tier : 1) as MusteredOrder["tier"],
        count: Math.max(0, Math.trunc(o.count)),
      }));
    // Stationed allied guests eat from the host's stockpile and desert
    // BEFORE host troops (alliances.md §7). Their mirrors shrink here; the
    // senders' locks release through the seam (idempotent per tick).
    const tick = advanceTroopHome(state.troops.home, now, state.resources, {
      sourceColony: state.playerName || "An unnamed colony",
      serverId: state.gameId ?? "0",
      guests: guestsAt(state).map((m) => ({ id: m.id, weight: m.weight, troopsByType: m.troopsByType })),
      onGuestDesertion: (deserted) => {
        for (const s of shrinkGuestMirrors(state, deserted)) {
          if (s.desertedWeight <= 0) continue;
          queueAllianceFx(state, {
            kind: "release-troop-lock",
            colonyId: s.fromColonyId,
            reinforcementId: s.id,
            weight: s.desertedWeight,
            key: `unmirror:${s.id}:deserted:${now}`,
            mark: s.gone ? "deserted" : undefined,
          });
        }
      },
    });
    for (const band of tick.bands) state.troops.bands.push(band);
    for (const line of tick.log) log(state, line);
    // Building troops seasons the Barracks hero (training-arm work #1):
    // only the orders this tick actually completed count.
    const musterDueAfter = state.troops.home.musterQueue
      .filter((o) => !!o && typeof o === "object" && o.completesAt <= now)
      .reduce((n, o) => n + Math.max(0, Math.trunc(o.count)), 0);
    const musteredNow = Math.max(0, musterDueBefore - musterDueAfter);
    if (musteredNow > 0) accrueBarracksTrainingXp(state, "muster", musteredNow);
    // THE REINFORCEMENT BIN routing (owner 2026-11-26): the orders the
    // tick actually consumed (their ids left the queue) route per the
    // bin's default — into the bin, or out to the muster waypoint.
    if (musterDueOrders.length > 0) {
      const stillQueued = new Set(state.troops.home.musterQueue.map((o) => o?.id));
      const consumed = musterDueOrders.filter((o) => !stillQueued.has(o.id));
      if (consumed.length > 0) {
        for (const line of routeMusteredToBin(state, consumed, now)) log(state, line);
      }
    }
  }

  // THE TROOP BUILD QUEUE (Hans, Nov 26 2026): with this pass's muster
  // orders resolved, waiting orders start on the lines that freed —
  // the Barracks works the player's line while he is away.
  driveTroopQueue(state, now);

  // FORWARD BASES (design/forward-base.md §5): each beachhead advances its
  // own TroopHome off its RAIDED stockpile — the same hunger math, foreign
  // soil. Deserters land in the SHARED server pool (serverBands), not in any
  // colony's private list: starving a beachhead stocks the enemy's
  // recruitment pool. Lazy and idempotent like the muster tick above.
  if (state.forwardBases && state.serverBands) {
    const colonyName = state.playerName || "An unnamed colony";
    for (const base of Object.values(state.forwardBases)) {
      if (!base || typeof base !== "object") continue; // SCAR GUARD (Nov 23 2026): not a base record
      // SETTLE ISOLATION (Nov 23 2026): one scarred beachhead must never
      // abort the advance or starve the bases beside it — its tick is
      // the same lazy, idempotent hunger math, retried next advance.
      try {
        const btick = advanceForwardBase(base, now, { sourceColony: colonyName });
        depositBands(state.serverBands, btick.bands);
        for (const line of btick.log) log(state, `[${base.label}] ${line}`);
      } catch (err) {
        console.error(`[advance] forward base ${base.label ?? "?"} failed its tick; holding for the next advance:`, (err as Error)?.message || err);
      }
    }
  }

  // Silent track bookkeeping: the untouched-day streak, the stage1 reveal, the
  // §8 world-acknowledgement, and the published-visibility reconcile. All four
  // run whether the player is online or off (lazy, inside advance).
  growUntouchedStreak(state, now);
  checkRevelationReveal(state, now);
  checkAcknowledgedOnce(state);
  reconcileRevelationVisibility(state);
  // V7 daily completion sweep: fires the season-pass "daily_list" event the
  // day the list completes (offline-safe — resolves land in advance too) and
  // wires the D6 Wheel-of-Years deed at a 30-day streak. Same-day no-op.
  sweepDaily(state, now);

  // Advance corruption / chorus only slowly over time in idle? No — keep them event-driven.
  // THE RE-TIME MIGRATION runs LAST, after every resolver: a run that was
  // already complete in the OLD scale has resolved above and is gone, so the
  // re-base can only ever touch a run that was still running (spec §7 step 1).
  migrateTimersToReTime(state, now);
  migrateTimersToRunTime(state, now);
  state.lastTick = now;
  return state;
}

/** Award Codices for a deed (one-time), logging it. */
function awardDeed(state: GameState, deed: string, codices: number, note: string) {
  if (state.deedsCompleted.includes(deed)) return;
  state.deedsCompleted.push(deed);
  state.codices += codices;
  state.totalCodicesEarned += codices;
  // The deeds stream is the "earned, not looted" signature the soul path reads.
  const c = state.revelationCounters;
  if (c && typeof c === "object") c.codicesEarnedByDeeds += codices;
  log(state, `🔖 Deed won: ${note} 📜 Codices +${codices} (earned, never looted).`);
}

/** Rescues a Scholar/Legend into the roster when a slot is free (deeds/rescue). */
function maybeRecruit(state: GameState) {
  if (state.leaders.some((l) => !!l && typeof l === "object" && l.id === "ld-aran")) return;
  if (state.leaders.length >= leaderSlots(state)) return;
  const newcomer = rescueLeader(Date.now());
  state.leaders.push(newcomer);
  log(state, `🫂 A scholar is rescued from the ruins — ${newcomer.name} (${SPECIALTY_LABEL[newcomer.specialty]}) joins your Councillors.`);
}

// Resolve a completed research project: unlock the tech, free the Leader, and
// roll the SURPRISE BREAKTHROUGH if the appointed Leader's specialty aligned.
// Revelation jobs (rv1/rv2/rv3) resolve through this same path with their own
// payoffs (see resolveRevelation) — no breakthrough rolls on the soul path.
function resolveResearch(state: GameState, j: ResearchJob, now: number) {
  j.status = "complete";
  if (isRevelationId(j.techId)) {
    resolveRevelation(state, j, now);
    return;
  }
  if (isArmoryTech(j.techId)) {
    resolveArmoryTech(state, j, now);
    return;
  }
  if (isMusterTech(j.techId)) {
    resolveMusterTech(state, j, now);
    return;
  }
  if (isBunkerTech(j.techId)) {
    resolveBunkerTech(state, j, now);
    return;
  }
  if (isDefenseTech(j.techId)) {
    resolveDefenseTech(state, j, now);
    return;
  }
  if (isExtractionTech(j.techId)) {
    resolveExtractionTech(state, j, now);
    return;
  }
  if (isGravimetricTech(j.techId)) {
    resolveGravimetricTech(state, j, now);
    return;
  }

  if (isSpyTech(j.techId)) {
    resolveSpyTech(state, j, now);
    return;
  }
  if (isSpaceTech(j.techId)) {
    resolveSpaceTech(state, j, now);
    return;
  }
  if (isOrbitalTech(j.techId)) {
    resolveOrbitalTech(state, j, now);
    return;
  }
  if (isSatelliteTech(j.techId)) {
    resolveSatelliteTech(state, j, now);
    return;
  }
  if (isScoutProbeTech(j.techId)) {
    resolveScoutProbeTech(state, j, now);
    return;
  }
  const tech = getTech(j.techId);
  const leader = state.leaders.find((l) => !!l && typeof l === "object" && l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${tech.name} (${tech.domain})`);
  }
  if (!state.techsResearched.includes(tech.id)) {
    state.techsResearched.push(tech.id);
  }
  log(state, `🔬 ${leader ? leader.name : "A leader"} completed research: ${tech.icon} ${tech.name}. ${tech.effect}.`);

  // Breakthrough — the positive twin of the wildcard. Only fires when the
  // appointed Leader's specialty aligns with the project (a Scholar adds +5%
  // absolute via breakthroughChance). Announced in the Chronicle.
  const aligned = leader && specialtyAligns(leader, tech.id);
  const broke = aligned && coin(breakthroughChance(state, leader));
  if (broke) {
    state.totalBreakthroughs += 1;
    if (leader) leader.breakthroughs += 1;
    // Breakthrough payoff: Codices returned + a domain-specific gift.
    const codexBack = Math.max(1, Math.floor(tech.codicesCost / 3));
    state.codices += codexBack;
    state.totalCodicesEarned += codexBack;
    const extra = breakthroughPayload(state, tech.domain);
    if (leader) leader.history.push(`Breakthrough on ${tech.name}`);
    log(state, `✨ BREAKTHROUGH — ${leader ? leader.name : "A leader"}'s ${SPECIALTY_LABEL[leader!.specialty]} insight turned ${tech.name} around: 📜 +${codexBack} Codices, ${extra.msg}.`);
  }
  if (leader) researchXp(state, leader, broke, now);
  // Season 0 pass: `complete_research` is RETIRED here by the re-time (owner
  // 2026-09-26). Under the ratified ladder a project runs for hours to days, so
  // an objective that requires COMPLETING one is unachievable inside a season
  // and silently re-prices the whole pass. The standing rule (monetization.ts,
  // asserted by retime-tests): **no season objective may require completing a
  // timed build.** The pass earns from ACTIVITIES instead (`deploy_program`
  // carries the same 15 XP). The hidden revelation chain stays OUT of the pass
  // loop as before; the daily to-do hook below is a separate list and is
  // untouched by this rule.
  // V7 daily to-do: a completed research project ticks research_complete
  // (spec §4.4 — "both job kinds": tech, revelation AND armory research all
  // resolve through completed projects; each path fires its own hook).
  noteDailyEvent(state, "research_complete", now);
}

/** True for revelation job ids (the hidden rv1/rv2/rv3 chain). */
export function isRevelationId(techId: string): boolean {
  return techId === "rv1" || techId === "rv2" || techId === "rv3";
}

/**
 * Research duration for a revelation node given the appointed Leader.
 * No specialty alignment exists on the soul path — only the Leader's raw
 * research attribute shortens the work.
 */
export function revelationDurationMs(state: GameState, revId: string, leader: Leader): number {
  const base = getRevelation(revId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return Math.max(10_000, Math.round(base * skill * studySpeedMult(state)));
}

// Resolve a completed revelation study: the appointed Leader is freed, the
// node id is pushed to `revelations`, and the stage-linked payoff fires.
// No breakthrough rolls on the soul path — the payoff IS the reward.
function resolveRevelation(state: GameState, j: ResearchJob, now: number) {
  const node = getRevelation(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Studied ${node.name}`);
  }
  if (!hasRevelation(state, node.id)) {
    state.revelationsResolved.push(node.id);
    // Visibility of the NEXT node is reconciled at the end of advance()
    // (reconcileRevelationVisibility) — rv2 after rv1 resolves, rv3 after rv2
    // resolves AND stage3 AND acknowledgedOnce. Publishing here would miss the
    // normal order where stage3/acknowledgement flip AFTER rv2 resolves.
  }
  // The Chorus now hunts the pure: slower attention decay, hotter deep zones.
  state.revelationHunts = true;
  if (leader) researchXp(state, leader, false, now);
  // V7 daily to-do: a resolved revelation page is a completed research project.
  noteDailyEvent(state, "research_complete", now);
  if (node.id === "rv1") {
    state.revelationCorruptionGainMult = 0.85;
    state.revelationDrainPerMin = 0.5;
    log(state, `${node.glyph} ${REVELATION_RV1_LINE}`);
  } else if (node.id === "rv2") {
    // Arm the one-shot benign bias (consumed by the next surprise encounter).
    const c = state.revelationCounters;
    if (c && typeof c === "object") c.oneTimeWildcardBiasUsed = false;
    log(state, `${node.glyph} The ledger balances without an engine to keep it. Somewhere, a weight lifts — once.`);
  } else if (node.id === "rv3") {
    // The one-per-game glimpse decision opens in the client (see play.tsx);
    // the state stays pending until the player chooses (revelationChoice).
    if (state.revelationChoice !== "sealed" && state.revelationChoice !== "open") state.revelationChoice = null;
    log(state, `${node.glyph} A glimpse only. The path does not show itself twice. Something in the Cradle waits for an answer.`);
  }
}

/**
 * The rv3 one-per-game decision (owner F2b): "seal the Record in bone" vs
 * "leave it open". Fires once per game — after choosing, the Chronicle carries
 * the consequence and the colony is watched differently (or stays watched).
 */
export function chooseRevelation(state: GameState, choice: "sealed" | "open", now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!hasRevelation(state, "rv3")) return fail("Nothing in the Cradle waits for an answer yet.");
  if (state.revelationChoice === "sealed" || state.revelationChoice === "open") {
    return fail("The answer was already given — the path does not show itself twice.");
  }
  state.revelationChoice = choice;
  if (choice === "sealed") {
    state.revelationChorusMult = 0.75;
    log(state, `🌒 The Record is sealed in bone. The Cradle keeps what it knows the way marrow keeps its memory — and you are watched differently now.`);
  } else {
    log(state, `🌒 The Record is left open. The pages turn in a wind no machine makes — and the Chorus reads over your shoulder a little longer.`);
  }
  return { ok: true, state };
}

/** Domain-flavoured breakthrough payoff. */
function breakthroughPayload(state: GameState, domain: DomainId): { msg: string } {
  switch (domain) {
    case "weaponry":
      state.resources.supplies += 25;
      return { msg: "+25 supplies to the war-chest" };
    case "agriculture":
      state.resources.supplies += 20;
      return { msg: "+20 supplies of stored harvest" };
    case "economy":
      state.resources.supplies += 18;
      state.resources.embers += 6;
      return { msg: "+18 supplies, +6 embers from a lucky trade" };
    case "industry":
      state.resources.supplies += 15;
      state.resources.mechkit += 1;
      return { msg: "+15 supplies, +1 mechanics kit from the foundry" };
    default: // logistics
      state.resources.supplies += 15;
      state.resources.gas += 2;
      return { msg: "+15 supplies, +2 fuel for the fleet" };
  }
}


/** THE LANDING RECORD's cap + writer (Command Overview, Nov 23 2026):
 *  every resolution path — the full reckoning in resolveExpedition,
 *  its lost-ground homecoming, and advance()'s settle-isolation
 *  catch — writes through here, so a landed team stands on the
 *  record exactly once, however it came home. */
export const EXPEDITION_LANDINGS_CAP = 10;

export function recordExpeditionLanding(state: GameState, landing: ExpeditionLanding): void {
  const list = state.expeditionLandings ?? (state.expeditionLandings = []);
  list.push(landing);
  while (list.length > EXPEDITION_LANDINGS_CAP) list.shift();
  // THE REPORT HE RECEIVES (owner, Nov 24 2026): a finished run's
  // report stands in the mail like a battle's does — composed from
  // THIS record alone (expeditionReportBody), so the mail, the
  // Chronicle notice and the Command Overview's entry can never
  // tell two stories about one run; the attrition line in it is the
  // one reckoning (expedition-attrition.ts). Filed here, at the
  // single writer every resolution path passes through, so a
  // landed team is reported exactly once however it came home.
  // The record stands even if the mail cannot be written — the
  // landing is the truth, the mail is its courier.
  try {
    sendMail(state, {
      from: "system",
      subject: `🚚 Expedition report — ${landing.label}`,
      body: expeditionReportBody(landing),
      category: "expedition",
      sentAt: landing.landedAt,
      goTo: { tab: "colony", label: "Open the Command Overview" },
    });
  } catch (err) {
    console.error(`[expedition] landing ${landing.id} recorded; its report mail failed to file:`, (err as Error)?.message || err);
  }
}

/** A lost-ground homecoming's landing: the team came home, the
 *  ground paid nothing — every yield line reads zero. */
export function lostGroundLanding(
  e: { id: string; label: string; zoneId?: string; assignedScientists?: number },
  zoneName: string,
  now: number,
): ExpeditionLanding {
  return {
    id: e.id,
    label: e.label,
    zoneName,
    landedAt: now,
    outcome: "lost-ground",
    // The run's shape stamps even on the hard homecoming (Commit
    // Supplies, Nov 24 2026): the overview's attrition line reads
    // the force sent from here, and its button can still price the
    // ground if the ground stands on a current map.
    zoneId: e.zoneId,
    scientists: e.assignedScientists,
    embers: 0,
    suppliesScrap: 0,
    chipset: false,
    plasma: 0,
    warplate: 0,
    relicDust: 0,
    relic: false,
    relicCore: 0,
    codices: 0,
    hazmat: 0,
    shots: 0,
    sciLost: 0,
  };
}

export function resolveExpedition(state: GameState, e: (typeof state.expeditions)[number], now: number) {
  e.status = "complete";
  e.completedAt = now;
  // ESCORT SEASONING (owner 2026-10-22): the hero who rode this run
  // seasons in the EXPLORATION line (escort.ts) — keep putting the same
  // hero into exploration and the line grows fast; spread heroes across
  // fields and each line climbs slower (the specialization trade-off).
  // Runs launched with nobody assigned season nobody.
  if (e.heroId) {
    const unit = escortHeroUnit(state, e.heroId);
    if (unit) accrueEscortExperience(unit, ESCORT_CONFIG.lineXpPerExpedition, "exploration");
  }
  state.completedExpeditions += 1;
  // MILESTONE (Nov 6 2026): the run's site joins the visited set —
  // resolveExpedition is the only resolution point, so a site is
  // stamped exactly once no matter how saves replay.
  noteSiteVisited(state, e.zoneId);
  // LIVING SITES: a risen site's definition rides on the run itself
  // (snapshotted at launch) — it is generated ground, not catalog.
  const zone = e.zoneDef ?? getZone(e.zoneId);
  if (!zone) {
    // THE LOST-GROUND HOMECOMING (Nov 23 2026): the run's ground is in
    // no record the Cradle holds — neither the run's own snapshot nor
    // the catalog knows its zone id (a risen site whose snapshot never
    // rode along, a catalog id retired while the team was out). The
    // team still comes home: no yields and no losses (the ground truth
    // is gone), and the run consumes itself exactly once, here, like
    // every resolution. Before this guard, the zoneTier line below
    // dereferenced the missing zone, the throw escaped advance(), and
    // every state read for the colony died with it — the run sat at
    // "Returns in 0s" forever and no reload could settle it, because
    // every reload re-ran the same poisoned advance.
    log(state, `🚚 ${e.label} — the team came home to a Cradle that no longer holds that ground on any map. They brought back word of it, and nothing else.`);
    recordExpeditionLanding(state, lostGroundLanding(e, "", e.completedAt ?? now));
    state.expeditions = state.expeditions.filter((x) => x.id !== e.id);
    return;
  }
  const r = getRace(state.race!);
  const zoneTier = zone.radiationLevel >= DEEP ? (zone.radiationLevel >= 75 ? 3 : 2) : zone.risk >= 50 ? 2 : 1;

  // ---- Layer 1 · the PROJECTED radiation loss ----
  // lossPct was snapshotted at launch from the pre-launch risk pop-up the player
  // read and signed up for. Roll it exactly as advertised.
  const lossP = Math.max(0, Math.min(100, e.lossPct || 0));
  const lossFraction = lossP / 100;
  const radiationHit = lossP > 0 && coin(lossP / 100);

  // ---- Layer 2 · the UNFORESEEN wildcard ----
  // A non-precomputable surprise roll, independent of the layer-1 math: you
  // land off-target, a roaming Chorus force crosses your path, the site is
  // worse than the map said. The player cannot read this off any percentage.
  // Protection (guards & gear snapshotted at launch) makes a surprise less
  // deadly; an under-protected team faces a real catastrophe chance.
  // A specialized Marshal's mandate RAISES protection colony-wide (+20% per
  // marshal, see marshalProtectionMult) and sharpens combat effectiveness.
  // Direction matters here: protection is the SAFER number, so a mandate can
  // never lower it (fixed 2026-09-26 — it used to).
  const prot = typeof e.protection === "number" ? clamp(e.protection, 0, 1) : 0.5;
  // THE DAILY RITE (design/oracle-gifts-daily.md §2): today's word bends
  // this fight — Grandmother's Shield adds protection, a Softened Chorus
  // dulls the surprise itself, her Wrath sharpens the guards' answer
  // (combatMult below). No word today = every factor neutral.
  const riteFx = riteCombatEffects(state, now);
  let wc: "lost" | "mauled" | "bumped" | null = null;
  if (coin(wildcardChance(state))) {
    const roll = Math.random();
    // Catastrophe odds scale INVERSELY with protection — and with how many
    // Wardens walk the colony: the Marshal mandate multiplies protection UP, so
    // more Marshals can only ever mean fewer spoiled runs.
    const protEffective = clamp(prot * marshalProtectionMult(state) + riteFx.protectionBonus, 0, 1);
    const catCh = (0.03 + (1 - protEffective) * 0.42) * riteFx.wildcardMult;
    const maulCh = (0.10 + (1 - protEffective) * 0.35) * riteFx.wildcardMult;
    if (roll < catCh) wc = "lost";
    else if (roll < catCh + maulCh) wc = "mauled";
    else if (Math.random() < (1 - protEffective) * 0.4) wc = "bumped";
  }
  // rv2's one-shot benign bias: the next surprise shifts one step toward
  // benign (lost→mauled→bumped→dissolved), then the flag consumes itself.
  wc = applyRevelationBias(state, wc);
  // SITE SECTIONS (owner Oct 27 2026): if this colony's guns stand on
  // the run's section, the Chorus meets THEM first. The battery eats
  // its feed at the moment of the fight (the Supply Law — an unfed
  // gun is silent, and the report below names it); fed power turns
  // the severity down the ladder and suppresses the team's losses.
  // Runs before attrition and yield read wc, so a turned fight pays
  // like a turned fight — the same seam the revelation bias uses.
  // THE FEED SOURCE (Site Build, Nov 7 2026): a colony that WORKS
  // this site in person — a site-works record stands — feeds its
  // section guns from the SITE POOL, the stock it hauled to the
  // ground (the brief's pencil, named in site-sections). Without a
  // works record the fight reads the classic home stores.
  const siteFeedSource = state.siteWorks?.[e.zoneId]
    ? (feed: number, gun: string) => {
        const w = state.siteWorks?.[e.zoneId];
        return w ? sitePoolDebit(w.pool, "supplies", feed, "feed", now, gun) : false;
      }
    : undefined;
  const sectionDef = wc ? sectionDefense(state, e.zoneId, wc, now, siteFeedSource) : null;
  if (sectionDef && sectionDef.engaged) wc = sectionDef.shiftedTo;
  const sectionSuppressed = !!sectionDef?.engaged;
  // Combat effectiveness of a Marshal-led colony applies to how MUCH of the
  // surprise the guards can fight off: mauling/attrition severity scales down.
  const combatMult = marshalCombatMult(state) * riteFx.combatMult; // 1 + 10% per marshal (cap +30%); × Grandmother's Wrath when her word lays it on the colony

  // ---- scientist attrition (both layers, never wipe below 1) ----
  const sci = e.assignedScientists;
  const attrition = attritionMult(state); // a3 Triage Gardens −40%
  let sciLost = 0;
  if (radiationHit) {
    sciLost += Math.min(Math.max(Math.round(sci * lossFraction * 0.8 * attrition / combatMult), sci > 1 ? 1 : 0), sci - 1);
  }
  const wcMult = sectionSuppressed ? SECTION_SUPPRESSION : 1;
  if (wc === "mauled") sciLost += Math.round(sci * 0.25 * attrition / combatMult * wcMult);
  else if (wc === "lost") sciLost += Math.max(1, Math.round(sci * 0.6 * attrition / combatMult * wcMult));
  sciLost = Math.min(sciLost, sci - 1);
  if (sciLost > 0) state.scientists = Math.max(1, state.scientists - sciLost);

  // ---- yield (Quartermaster economy effectiveness applies to embers) ----
  const scientistFactor = scientistYieldFactor(sci);
  const base = zone.emberYield * scientistFactor * r.mods.emberGain * emberYieldMult(state); // e2 Salvage Contracts
  const econBoost = economyEmberBoost(state); // economy domains + Quartermaster mandate
  const corruptionPenalty = corruptionYieldPenalty(state);
  const variance = lootVariance();
  // LIVING SITES: the site's richness when this run launched (the
  // destination yield line quoted exactly this factor — resolve pays
  // what the line promised). Absent on pre-build runs = neutral.
  const richness = typeof e.richness === "number" ? e.richness : 1;
  // THE DAILY RITE: Bountiful Harvest (and her blessing on the ground she
  // named hot today) multiplies what the run carries home.
  let embers = Math.max(1, Math.round(base * econBoost * variance * corruptionPenalty * richness * riteYieldMult(state, now, e.zoneId)));
  if (radiationHit) embers = Math.max(1, Math.round(embers * (1 - lossFraction)));
  if (wc === "bumped") embers = Math.max(1, Math.round(embers * 0.7));
  else if (wc === "mauled") embers = Math.max(1, Math.round(embers * 0.4));
  else if (wc === "lost") embers = Math.max(1, Math.round(embers * 0.1));
  state.resources.embers += embers;
  state.totalEmbersLooted += embers;
  const suppliesScrap = Math.round(embers * suppliesScrapRate(state));
  state.resources.supplies += suppliesScrap; // scrapped scrap (e1/a2 improve)

  // Race territory material — each race's home region yields its UNIQUE
  // territory material (the alloy recipe needs own + 4 others).
  let materialRace: RaceId | undefined;
  if (zone.owner !== "shared" && zone.owner !== "special") {
    materialRace = zone.owner as RaceId;
    state.resources.mats[materialRace] += 1;
  }

  // Mild-zone incidental salvage: rad 20-40 sometimes recovers 1-2 hazmat/shots.
  // (Never alloys — those are forged only.) A lost team brings none of it home.
  let salvageHazmat = 0;
  let salvageShots = 0;
  if (
    wc !== "lost" &&
    zone.radiationLevel >= MILD_SALVAGE_RAD_MIN &&
    zone.radiationLevel < DEEP &&
    coin(MILD_SALVAGE_CHANCE)
  ) {
    const qty = 1 + (coin(MILD_SALVAGE_SECOND_UNIT_CHANCE) ? 1 : 0);
    if (coin(MILD_SALVAGE_HAZMAT_SHARE)) { state.resources.hazmat += qty; salvageHazmat = qty; }
    else { state.resources.shots += qty; salvageShots = qty; }
  }

  // Chipset roll (only special scientific sites carry high chance).
  // THE DAILY RITE: Chorus Spoils — and her word on the hot site — make
  // the rare drops kinder today.
  const chipsetChance = zone.chipsetChance * r.mods.chipsetChance * riteDropMult(state, now, e.zoneId);
  const gotChipset = wc !== "lost" && coin(clamp(chipsetChance, 0, 0.9));
  if (gotChipset) {
    state.resources.chipsets += 1;
    state.totalChipsetsLooted += 1;
  }

  // MODIFIER SALVAGE (Nov 21 2026, modifiers.ts): Chorus-site salvage
  // sometimes turns up a modifier PART — thin in the wide game by
  // Hans's shape (a player should be glad, not flooded). A lost team
  // brings none of it home. The part lands loose in cargo: lootable
  // until the day it is fitted, equipped and safe from then on.
  if (wc !== "lost") {
    const part = rollModifierDrop(state, CHORUS_SITE_MODIFIER_TABLE, Math.random, {
      prospector: prospectorFitted(state),
    });
    if (part) {
      const names = part.lines
        .map((id) => modifierDef(id)?.name ?? id)
        .join(" + ");
      log(state, `🧩 Salvage turned up a modifier part: ${names}. It rides in cargo until you fit it — the Modifier Bench in the Armory keeps your parts.`);
    }
  }

  // V6 deep-raid plasma salvage (weapons-system §2): high-risk deep ruin sites
  // (chipset sites — rad >= DEEP) occasionally yield 2–5 plasma alongside the
  // chipsets. The risk-of-depth reward; deterministic per roll, earn-only.
  let plasmaSalvaged = 0;
  if (gotChipset && zone.radiationLevel >= DEEP && coin(ARMORY_CONFIG.plasmaSalvageChance)) {
    plasmaSalvaged = ARMORY_CONFIG.plasmaSalvageMin + Math.floor(
      Math.random() * (ARMORY_CONFIG.plasmaSalvageMax - ARMORY_CONFIG.plasmaSalvageMin + 1),
    );
    state.resources.plasma += plasmaSalvaged;
  }

  // ---- THE FORGE's ingredient: WARPLATE (owner 2026-09-26) ----
  // "rare drops in some of the deeper explorations for materials" — and DEPTH is
  // the whole of it: the shallow ring yields none at all (chance 0), the deep
  // ring is thin, the deep scientific sites are where it actually lives. The
  // odds and the amounts are one table (forge.FORGE_CONFIG). Earn-only: no
  // currency, no store entry, no shortcut produces this.
  const wpTier = forgeDepthTier(zone);
  let warplateFound = 0;
  if (wc !== "lost" && wpTier > 0 && coin(forgeDropChance(wpTier))) {
    warplateFound = forgeDropAmount(wpTier);
    if (warplateFound > 0) state.resources.warplate += warplateFound;
  }
  // FINISHER'S PRIZE (Living Sites — owner Oct 24 2026): the run whose
  // spend retired this site (flagged once, at launch, inside the
  // world-sites transaction — exactly one run per site, ever) earns a
  // GUARANTEED warplate drop from the site's warplate table, on top of
  // its normal haul. The hit is the deed (spec pencil): the prize pays
  // on any return, clean or mauled or lost — the site is finished
  // either way. Shallow sites have no warplate table row (tier 0), so
  // the prize draws the shallowest band — a finished site always
  // leaves its last plate.
  let finisherPlate = 0;
  if (e.finisherPrize) {
    finisherPlate = forgeDropAmount(Math.max(1, wpTier));
    if (finisherPlate > 0) state.resources.warplate += finisherPlate;
  }
  // RELIC DUST — two homes under the risk gradient (owner rulings
  // 2026-10-22 + 2026-10-27). THE DUST LANDS, the sanctified outer rim
  // of OTHER worlds (forge depth tier 0, foreign ground — MAXIMUM
  // INTEGRATION: home ground pays neither dust nor cores), pay on
  // EVERY completed run: that steady sift is the dust economy's main
  // supply, the dusters feeding the cause. The deep sites still shed
  // dust by chance (their true wage is cores). Chorus raids and
  // special events pay through their own doors elsewhere.
  let relicDustFound = 0;
  let relicDustFromLands = false;
  if (wc !== "lost") {
    if (wpTier > 0) {
      // the deep sheds dust by chance — but never on home ground
      // (MAXIMUM INTEGRATION: home pays neither dust nor cores).
      if (zone.owner !== state.race) relicDustFound = rollDeepSiteDust(wpTier, Math.random);
    } else if (dustLandsPays(zone, state.race)) {
      relicDustFound = rollDustLandsDust(Math.random);
      relicDustFromLands = relicDustFound > 0;
    }
    if (relicDustFound > 0) grantRelicDust(state, relicDustFound);
  }
  // The rare find on another race's ground (standing doctrine): a deep
  // run on a foreign race's site can turn up a whole relic.
  let relicFound: string | null = null;
  if (wc !== "lost" && zone.owner !== "shared" && zone.owner !== "special" && zone.owner !== state.race) {
    if (Math.random() < RELIC_CONFIG.pullChanceExpeditionRaid) {
      relicFound = grantRelicPull(state, now, { barrelId: "deep" }).id;
    }
  }
  // RELIC CORES (owner gradient ruling 2026-10-27): safety pays dust,
  // danger pays cores. The chance is the geography (relics.coreChanceFor):
  // never home ground, a wandering-chance fluke on the sanctified
  // commons, and a rising faucet on lawless ground toward the heart.
  // The roll is seeded off the run itself — the battle seam's
  // determinism — so a resolve can never re-roll its own find.
  let relicCoreFound = 0;
  let relicCoreFluke = false;
  if (wc !== "lost" && coreChanceFor(zone, wpTier, state.race) > 0) {
    const coreRng = relicMulberry32(relicHashSeed(`reliccore:${e.id}`));
    relicCoreFound = rollRelicCore(zone, wpTier, state.race, coreRng);
    if (relicCoreFound > 0) {
      grantRelicCore(state, relicCoreFound);
      relicCoreFluke = coreChanceFor(zone, wpTier, state.race) <= RELIC_CONFIG.coreWanderingChance;
    }
  }
  // Corruption & Chorus consequence — the cost of the deal. Radiation adds
  // corruption directly (not Chorus). A wildcard mauling leaves wounds.
  const weaponryShield = Math.pow(0.85, state.deployedDomains.weaponry);
  const corruptionGain = zone.corruptionRisk * 100 * r.mods.corruptionResist * weaponryShield * corruptionMult(state); // w2 Traction Cannons
  // Revelation hunt: the Chorus watches the pure harder in the deep zones
  // (+50% relative chorusRisk on rad>=60 sites once revelations.length >= 1).
  const huntHeat = state.revelationHunts && zone.radiationLevel >= REVELATION_DEEP ? 1.5 : 1;
  const chorusGain = zone.chorusRisk * 100 * r.mods.chorusResist * weaponryShield * chorusMult(state) * huntHeat; // w4 Siege Batteries
  const corruptedThisRun = radiationHit || wc === "mauled" || wc === "lost" || corruptionGain > 0;
  if (corruptedThisRun) touchUntouchedStreak(state, now);
  if (radiationHit) {
    state.corruption = clamp(state.corruption + Math.round((lossP / 100) * 10), 0, 100);
  }
  if (wc === "mauled") state.corruption = clamp(state.corruption + 12, 0, 100);
  else if (wc === "lost") {
    state.corruption = clamp(state.corruption + 22, 0, 100);
    state.chorusAttention = clamp(state.chorusAttention + 18, 0, 100);
  }
  state.corruption = clamp(state.corruption + corruptionGain, 0, 100);
  state.chorusAttention = clamp(state.chorusAttention + chorusGain, 0, 100);

  // ---- CODICES: EARNED on a clean recovery, never looted ----
  // A fully clean return (no radiation loss AND no wildcard) means the team
  // recovered a surviving archive intact — human knowledge earned by protection
  // and care, scaled by how deep/rich the site was. Not a salvage roll.
  const cleanRecovery = !radiationHit && wc === null;
  // Silent track: purity counters. zeroCorruptionSurvivals counts clean
  // recoveries launched while corruption sat at 0 (a pure colony staying
  // pure — the reachable analog of "survived the dark at zero"; see the V4
  // header note). deepCleanLandings reads the deep scientific sites (rad>=60).
  // Any tainted run (loss / wildcard) breaks the clean streak.
  const c = state.revelationCounters;
  const pureAtLaunch = (e as { pureAtLaunch?: boolean }).pureAtLaunch === true;
  if (!cleanRecovery) {
    if (c && typeof c === "object") c.cleanStreak = 0;
  }
  let gotCodex = 0;
  if (cleanRecovery) {
    // V7 daily to-do: a surviving archive brought home whole (purity item).
    noteDailyEvent(state, "clean_recovery", now);
    if (c && typeof c === "object") {
      c.cleanRecoveries += 1;
      c.cleanStreak += 1;
      if (zone.radiationLevel >= REVELATION_DEEP) c.deepCleanLandings += 1;
      if (pureAtLaunch) c.zeroCorruptionSurvivals += 1;
    }
    gotCodex = Math.max(1, Math.round(1 + zone.risk / 45));
    // The deep scientific sites hide the most complete records.
    if (zone.radiationLevel >= DEEP) gotCodex += 1;
    // CODEX REBALANCE (owner strike 2026-11-25): the clean-return payout
    // DOUBLES — 2 codices at the starter site, up to 8 at the deepest.
    // site-yields.ts states the same doubled number on the site card.
    gotCodex *= 2;
    state.codices += gotCodex;
    state.totalCodicesEarned += gotCodex;
    const speakers = state.leaders.filter((l) => l.status === "active");
    if (speakers.length > 0) {
      const scribe = speakers[Math.floor(Math.random() * speakers.length)];
      scribe.codicesEarned += gotCodex;
      scribe.history.push(`Recovered archives from ${zone.name}`);
    }
    // Deed: a deep clean recovery rescues a scholar into the Council.
    if (zone.radiationLevel >= DEEP) {
      awardDeed(state, "deep_clean", 2, "a deep clean recovery protects a buried archive");
      maybeRecruit(state);
    } else {
      awardDeed(state, "first_clean", 2, "your first clean return recovers a surviving archive");
    }
    // D1 — First Light Sigil: first expedition that returns with zero
    // corrupted fragments gathered (the first clean recovery, deep or not).
    awardDeedCosmetic(state, "deed_first_clean", now);
  }
  awardDeed(state, "five_expeditions", 3, "your fifth exploration recovers a trove of pre-war records");

  // Season 0 pass objectives (§4.1): expeditions completed (weekly target),
  // deep scientific sites (rad ≥ 60), and Codices recovered all accumulate
  // here; the objectives grant Season XP when they cross their targets.
  recordSeasonEvent(state, "expedition_complete", now);
  if (zone.radiationLevel >= REVELATION_DEEP) recordSeasonEvent(state, "deep_site", now);
  if (gotCodex > 0) recordSeasonEvent(state, "codex_recovered", now, gotCodex);

  // ---- LEADER XP: real events only ----
  // (1) Surviving a wildcard/surprise encounter: +12 XP to the expedition's
  //     assigned leaders. WOULD-BE "lost" teams don't survive to be rewarded —
  //     the reward is for the ones who came home. (2) Deep Shatterlands runs
  //     (zoneTier >= 2): +8 XP — the leader whose known successes resolve here
  //     is the one chosen to follow the teams into the deep.
  if (wc !== null && wc !== "lost") {
    const survivors = state.leaders.filter((l) => l.status === "active");
    const granted = survivors.length > 0
      ? grantXpTo(state, survivors[Math.floor(Math.random() * survivors.length)], 12, "survived a surprise encounter", now)
      : 0;
    if (granted > 0) {
      // Chronicle already told the story; add the reward line.
      log(state, `⭐ A leader drew resolve from the encounter: +${Math.round(granted)} XP.`);
    }
  }
  if (zoneTier >= 2 && wc !== "lost") {
    const deepLeaders = state.leaders.filter((l) => l.status === "active");
    if (deepLeaders.length > 0) {
      const pick = deepLeaders[Math.floor(Math.random() * deepLeaders.length)];
      const granted = grantXpTo(state, pick, 8, "ran the deep Shatterlands", now);
      if (granted > 0) {
        log(state, `⭐ ${pick.name} guided the deep run: +${Math.round(granted)} XP.`);
      }
    }
  }

  let msg = `Exploration of ${zone.name} returned: +${embers} Embers`;
  if (wc === "lost") {
    msg = `💀 ${zone.name} — the team never came home whole. A roaming Chorus force crossed their path, or they landed in the wrong damn spot${sciLost > 0 ? `; ${sciLost} scientist${sciLost > 1 ? "s" : ""} lost` : ";"} only ${embers} Embers dragged out of the wreck. Protection saves teams — build more.`;
  } else if (wc === "mauled") {
    msg = `⚠️ ${zone.name} — caught off-guard by something that wasn't on the map${sciLost > 0 ? `: ${sciLost} scientist${sciLost > 1 ? "s" : ""} lost` : ", but the guard kit kept everyone alive"}. +${embers} Embers recovered.`;
  } else if (wc === "bumped") {
    msg = `— ${zone.name} — the team rode out an unexpected hazard (a worse landing, a hidden pocket of Chorus). The kit took the edge off. +${embers} Embers.`;
  } else if (radiationHit) {
    msg = `☢️ ${zone.name} claimed its price: the under-geared team took radiation. +${embers} Embers recovered${e.assignedScientists > 1 ? " — scientists lost to attrition" : " — the lone scientist barely survived"}.`;
  } else if (gotChipset) msg = `Exploration of ${zone.name} returned a prize: +${embers} Embers and a rare Chipset!`;
  else if (zone.chipsetChance === 0) msg = `Exploration of ${zone.name} returned: +${embers} Embers (no chipsets in the outer rust).`;
  if (cleanRecovery) msg += ` 📜 The team brought a surviving archive home whole — Codices +${gotCodex} (earned, not looted).`;
  if (plasmaSalvaged > 0) msg += ` — the deep vaults bled high-energy plasma (🔮 +${plasmaSalvaged}).`;
  if (relicDustFound > 0) {
    msg += relicDustFromLands
      ? ` — sifted from ${RELIC_CONFIG.dustLandsName}: ${relicDustFound} ${RELIC_CONFIG.dustName} — feeding the cause (the Vault's fuel, and the dusters' steady work).`
      : ` — sifted from the deep wreckage: ${relicDustFound} ${RELIC_CONFIG.dustName} (the Vault's fuel).`;
  }
  if (relicFound) {
    msg += ` ✦ And in the foreign deep, a whole RAW RELIC — unnamed, sealed, nobody's until somebody cooks it. It rides home to the Vault.`;
  }
  if (relicCoreFound > 0) {
    msg += relicCoreFluke
      ? ` ◆ A wandering chance, out where the ground is kind: a ${RELIC_CONFIG.coreName}, where cores have no business being. It rides home to the Vault.`
      : ` ◆ Bedded in the lawless deep: a ${RELIC_CONFIG.coreName} — safety pays dust, but the heart pays in cores. It rides home to the Vault.`;
  }
  if (warplateFound > 0) {
    msg += ` — the wreck gave up ${warplateFound} Warplate (THE FORGE's stock — only the deep sites carry it).`;
  } else if (wpTier === 0 && !zone.chipsetChance && finisherPlate === 0) {
    // the shallow hint: a team that never sees warplate is told where it lives,
    // which is how a player learns the depth link without a wiki.
    msg += ` — no Warplate here; that only comes out of the deep sites.`;
  }
  if (finisherPlate > 0) {
    // The one line (spec): the completion report names the deed. The
    // site's name is the run's own label — the name it launched under,
    // true even though the ground has since retired.
    msg += ` 🏆 You finished ${e.label} — its last plate is yours. (Finisher's Prize: +${finisherPlate} Warplate, guaranteed.)`;
  }
  if (corruptionGain > 8) msg += ` — the fragment left a taint on the Cradle (corruption +${Math.round(corruptionGain)}).`;
  if (chorusGain > 10) msg += ` — the Chorus stirred at the disturbance (attention +${Math.round(chorusGain)}).`;
  // SITE SECTIONS: the section defense speaks in the run's own report —
  // the guns that fired (and what they turned), and the guns that stood
  // silent for want of feed (the Supply Law made visible, by name).
  if (sectionDef && sectionDef.engaged) {
    const word = (s: "lost" | "mauled" | "bumped") =>
      s === "lost" ? "a rout" : s === "mauled" ? "a mauling" : "a rough bump";
    msg += sectionDef.shiftedTo === null
      ? ` 🔫 The section's guns met the Chorus first — ${sectionDef.fedNames.join(", ")} drove them off before they ever reached the team.`
      : sectionDef.steps > 0
        ? ` 🔫 The section's guns met the Chorus first — ${sectionDef.fedNames.join(", ")} turned ${word(sectionDef.shiftedFrom)} into ${word(sectionDef.shiftedTo)}.`
        : ` 🔫 The section's guns (${sectionDef.fedNames.join(", ")}) broke up the attack before it reached the team — the losses came in lighter for their fire.`;
  }
  if (sectionDef && sectionDef.silentNames.length > 0) {
    msg += ` 🔇 ${sectionDef.silentNames.join(", ")} stood silent on the section — no feed in the stores when the Chorus came. An unfed gun is a silent gun.`;
  }
  // THE ATTRITION RECKONING (owner, Nov 24 2026): the notice itself
  // carries what the run cost and the percentage — the same
  // sentence the report mail and the overview's entry speak, from
  // the same stamped numbers (expedition-attrition.ts), so the
  // three can never disagree.
  msg += ` ${expeditionAttritionSentence({ sciLost, scientists: sci })}`;
  log(state, msg);

  // THE LANDING RECORD (Command Overview, Nov 23 2026): the same
  // numbers credited above, kept as a record before the run's own
  // record is consumed below — the overview's LANDED section reads
  // these, so "what did my team bring home" is answered by the
  // resolution itself, never re-derived from the Chronicle prose.
  recordExpeditionLanding(state, {
    id: e.id,
    label: e.label,
    zoneName: zone.name,
    landedAt: e.completedAt ?? now,
    outcome: wc === "lost" ? "lost" : wc === "mauled" ? "mauled" : wc === "bumped" ? "bumped" : radiationHit ? "radiation" : "clean",
    embers,
    suppliesScrap,
    chipset: gotChipset,
    plasma: plasmaSalvaged,
    warplate: warplateFound + finisherPlate,
    relicDust: relicDustFound,
    relic: !!relicFound,
    relicCore: relicCoreFound,
    codices: gotCodex,
    materialRace,
    hazmat: salvageHazmat,
    shots: salvageShots,
    sciLost,
    // The run's shape, stamped before its own record is consumed
    // below (Commit Supplies, Nov 24 2026): where it went and the
    // force sent — the landing record is the only place they
    // survive, and the overview's button + attrition line read
    // them from here.
    zoneId: e.zoneId,
    scientists: e.assignedScientists,
  });

  state.expeditions = state.expeditions.filter((x) => x.id !== e.id);
}

// ------- actions -------

/** LIVING SITES (owner Oct 24 2026): the world's site ecology, as the
 *  launch path needs it. The server (api.launchFn) builds this from the
 *  world-sites document — the spend verdict is computed INSIDE the
 *  store transaction before the real launch runs, so `spend` here only
 *  reports the verdict the transaction already recorded. Absent (unit
 *  tests, legacy callers) = the static catalog, exactly as before. */
export interface ExpeditionEcology {
  zoneFor(zoneId: string): Zone | undefined;
  isRetired(zoneId: string): boolean;
  /** The transaction's verdict for this launch's spend. */
  spend(zoneId: string, expeditionId: string, scientists: number, now: number): { finisher: boolean; richness: number; retired: boolean } | null;
  /** Pre-minted expedition id, so the spend ledger and the run agree. */
  expeditionId?: string;
}

export function launchExpedition(state: GameState, zoneId: string, assignedScientists: number, now = Date.now(), eco?: ExpeditionEcology): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  if (state.expeditions.filter((e) => e.status === "out").length >= maxConcurrentExpeditionsState(state)) {
    return fail("Your logistics can only keep one exploration team in the field. Deploy Logistics AI to send more.");
  }
  const zone = eco?.zoneFor(zoneId) ?? getZone(zoneId);
  if (!zone) return fail("Unknown destination.");
  // LIVING SITES: a retired site refuses honestly — it is spent, it is
  // gone from the living country, and new ground has risen on its slot.
  if (eco?.isRetired(zoneId)) {
    return fail(`${zone.name} is spent — that ground has retired. New ground has risen on its slot; the living sites are in the picker.`);
  }
  const cost = suppliesCostForZone(state, zone);
  // ---- THE RE-TIME: the rung's own demand, ordnance, and the energy draw ----
  const rung = rungOfZone(zone.id);
  const demand = rungEntryDemand(state, zone);
  const ordUnits = ordnanceUnitsForRung(rung);
  const ordSupplies = ordUnits * ORDNANCE_SUPPLIES_PER_UNIT;
  const ordEmbers = ordUnits * ORDNANCE_EMBERS_PER_UNIT;
  const entry = cost + demand + ordSupplies;
  if (state.resources.supplies < entry) {
    return fail(
      `Not enough supplies to enter this rung. The run needs ${entry} 📦 — ${cost} 📦 operations, ` +
        `${demand} 📦 rung demand (${RUNG_ENTRY_R} × this rung's own timer, priced in your income` +
        `, ${rungEntryDemandInIncomeDays(zone).toFixed(2)} days of it), ${ordSupplies} 📦 ordnance. Have ${Math.floor(state.resources.supplies)}.`,
    );
  }
  if (ordEmbers > 0 && state.resources.embers < ordEmbers) {
    return fail(`The ordnance this rung needs costs ${ordEmbers} 🧯 Embers. Have ${Math.floor(state.resources.embers)}.`);
  }
  const energyDraw = energyDrawForRung(rung);
  const energyHeld = state.energy ?? energyCapacity(state);
  if (energyHeld < energyDraw) {
    return fail(
      `The colony has no energy left for another run — ${energyHeld.toFixed(1)} of ${energyDraw} charges. ` +
        `The pool refills at ${energyCapacity(state)} charges a day.`,
    );
  }

  // ---- Tier 0 stepping-out gear gates fielding ANY expedition ----
  if (!hasStepOutGear(state)) {
    return fail("The Cradle hasn't stepped out yet. Forge a Medical kit, a Mechanics kit, and an Armor kit in the 🏭 Workshop before any team leaves.");
  }

  // ---- vehicle fuel & mechanics logistics (the discovery puzzle) ----
  // Gas gets you there (distance); battery runs you quiet at the site (near the
  // Chorus). Skilled mechanics handle the heavier machinery. We do NOT explain
  // the split — the cryptic failures are the intended discovery. Research techs
  // (Long-Haul Chassis, Battery Fabrication, Silent Drives, Machine Shop) ease
  // these needs.
  const gNeed = Math.ceil(gasNeed(zone) * (hasTech(state, "l1") ? 0.5 : 1)); // l1 Long-Haul Chassis
  const bNeed = Math.ceil(
    batteryNeed(zone) * (hasTech(state, "i3") ? 0.5 : 1) * (hasTech(state, "l2") ? 0.6 : 1), // i3 Battery Fab, l2 Silent Drives
  );
  const sNeed = Math.ceil(skmechNeed(zone) * (hasTech(state, "i2") ? 0.5 : 1)); // i2 Machine Shop
  if (state.resources.gas < gNeed) {
    return fail(`The convoy can't carry that run far enough with what fuel's in the depot. Pack more vehicle fuel. (needs ${gNeed})`);
  }
  if (state.resources.battery < bNeed) {
    return fail(`The engines won't run silent out there with what's charged. Pack more battery packs. (needs ${bNeed})`);
  }
  if (state.resources.skmech < sNeed) {
    return fail(`The machinery out there outranks your mechanics' skill. Forge Skilled Mechanics first. (needs ${sNeed})`);
  }

  const sci = Math.max(1, Math.min(assignedScientists, state.scientists));
  // SNAPSHOTS BEFORE THE BURN (owner honesty catch 2026-10-24): the risk
  // numbers are computed on the gear the team CARRIES — the holdings the
  // pre-launch pop-up read when the player accepted them. They used to
  // be computed after the gear burn below, on a hold already emptied by
  // the run itself, so coverage read zero and every launch rolled the
  // full ungeared loss no matter what the pop-up promised.
  const radLoss = lossPct(state, zone, sci);
  const prot = protectionIndex(state, zone, sci);
  const hazmatBeforeBurn = state.resources.hazmat;
  state.resources.supplies -= entry;
  state.resources.embers -= ordEmbers;
  state.energy = energyHeld - energyDraw;
  // RE-TIME (spec §3) — FIELD GEAR IS CONSUMED PER RUN. Before this, radiation
  // gear was a one-time capital purchase and `launchExpedition` deducted only
  // supplies/gas/battery: the single largest pacing bug found. A run now burns
  // hazmat/shots (per scientist) and one alloy (per zone) as well as the fuel
  // and mechanics it already burned. An under-geared run is still allowed — it
  // burns what it has and pays for the shortfall in radiation loss, exactly as
  // the pre-launch risk pop-up promises.
  const gearNeed = requiredGear(zone, sci);
  const gearHazmat = Math.min(state.resources.hazmat, gearNeed.hazmat);
  const gearShots = Math.min(state.resources.shots, gearNeed.shots);
  const gearAlloys = Math.min(state.resources.alloys, gearNeed.alloys);
  state.resources.hazmat -= gearHazmat;
  state.resources.shots -= gearShots;
  state.resources.alloys -= gearAlloys;
  // Consume fuel (the refuel / recharge cost of the run).
  state.resources.gas -= gNeed;
  state.resources.battery -= bNeed;
  state.resources.skmech -= sNeed;
  // The burn may have re-hangared a deep site — say so in this breath.
  noteDeepRelocks(state, hazmatBeforeBurn, "this run's gear burn");
  const id = eco?.expeditionId ?? "exp-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  // LIVING SITES: every check has passed and the run is being recorded —
  // this launch spends its site's shared capacity (the verdict was
  // computed inside the world-sites transaction; see api.launchFn). The
  // run carries the site's richness at launch and, if its spend was
  // the one that crossed zero, the Finisher's Prize flag.
  const spendVerdict = eco ? eco.spend(zone.id, id, sci, now) : null;
  const industrySpeed = Math.pow(0.94, state.deployedDomains.industry) * (hasTech(state, "i4") ? 0.9 : 1); // i4 Foundry Lines −10% time
  // RUN TIME (owner 2026-10-14): the base is the zone's DISTANCE band
  // (zones.ts RUN_TIMER_BANDS — backyard minutes, hardest tier 4 h), not
  // the demand ladder. The earned stack (industry domains + Foundry
  // Lines, plus the run's ±10% landing) is floored at MIN_TIMER_FRACTION
  // of that banded base.
  const runBase = runTimerMs(zone);
  const durationMs = timerFloor(
    runBase,
    Math.round(runBase * industrySpeed * (0.9 + Math.random() * 0.2)),
  );
  // radLoss + prot were snapshotted above, BEFORE the burn — the risk
  // the player explicitly accepted in the pre-launch pop-up, rolled by
  // resolveExpedition off this record.
  state.expeditions.push({
    id,
    zoneId: zone.id,
    label: zone.name,
    assignedScientists: sci,
    suppliesCost: cost,
    startedAt: now,
    durationMs,
    status: "out",
    lossPct: radLoss,
    protection: Math.round(prot * 100) / 100,
    // Silent track: was the colony's corruption at absolute zero when this
    // team stepped out? (Read at resolve; never shown anywhere.)
    pureAtLaunch: state.corruption <= 0,
    // ESCORT (owner 2026-10-22): the exploration field's assigned hero
    // rides this run — snapshotted from the standing assignment so the
    // run seasons THAT hero at resolve even if the post changes hands
    // while the team is out. Nobody assigned = the run seasons nobody.
    heroId: state.escortAssignments?.exploration ?? undefined,
    // LIVING SITES: the run's living terms, snapshotted at launch (see
    // Expedition above). A risen site's definition rides along because
    // it exists in the world ecology, not the static catalog.
    richness: spendVerdict && !spendVerdict.retired ? spendVerdict.richness : undefined,
    finisherPrize: spendVerdict?.finisher || undefined,
    zoneDef: getZone(zone.id) ? undefined : { ...zone },
  } as (typeof state.expeditions)[number]);
  const warn = radLoss > 0 ? ` ☢️ ${radLoss}% clean-return risk — the colony went without full gear.` : "";
  // RE-TIME: `fmtClock` (day-aware) replaces "N.N min", which rendered a 168 h
  // run as "10080.0 min" in the Chronicle.
  log(
    state,
    `Exploration launched into ${zone.name} (${sci} scientist${sci > 1 ? "s" : ""}). Returns in ${fmtClock(durationMs)}. ` +
      `Risk ${zone.risk} · rung ${rung + 1}/29 · demand ${demand} 📦 · ${energyDraw} energy.${warn}`,
  );
  recordSeasonEvent(state, "launch_expedition", now); // Season 0 daily objective
  // V7 daily to-do: launch_any always; launch_mid (risk >= 40, rad < DEEP) and
  // launch_deep (rad >= 60) are zone-gated by the funnel.
  noteDailyLaunch(state, zone, now);
  pruneCompleted(state);
  return { ok: true, state };
}

// ------- Workshop crafting (radiation gear & the forged alloy) -------

export function craftItem(state: GameState, kind: CraftKind, now = Date.now(), quiet = false): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  const def = CRAFT[kind];
  const forgedCost = craftCost(state, kind, now); // i1 Auto-Forge −15%; Quartermaster watch −10%
  if (state.resources.supplies < forgedCost) {
    return fail(`Not enough supplies. ${def.label} needs ${forgedCost} 📦, have ${Math.floor(state.resources.supplies)}.`);
  }
  if (kind === "alloy") {
    if (!canForgeAlloy(state)) {
      return fail("The alloy needs 5 unique race materials — your own territory's supply plus 4 other races'. Raid their home regions to gather them.");
    }
    // Consume 1 of each of the 5 materials to forge the alloy (extraction key).
    for (const rid of alloyRecipeRaces(state)) state.resources.mats[rid] -= 1;
  }
  state.resources.supplies -= forgedCost;
  state.resources[CRAFT_RESOURCE_KEY[kind]] += 1;
  const note =
    kind === "alloy"
      ? " — 5 race materials bound into radiation-resistant alloy, the deep-zone key"
      : kind === "gas" || kind === "battery"
        ? " — the convoy's logistics stores grow"
        : "";
  // The batch path passes quiet and writes ONE summary line itself, so a
  // 20-kit forge doesn't push the colony's history off the 60-line log.
  if (!quiet) log(state, `The Workshop forged a ${def.label}${note}.`);
  recordSeasonEvent(state, "craft_item", now); // Season 0 daily objective
  // V7 daily to-do: any craft completes craft_item; gas/battery also complete
  // the refuel_convoy item.
  noteDailyEvent(state, "craft_item", now);
  if (kind === "gas" || kind === "battery") noteDailyEvent(state, "refuel_convoy", now);
  return { ok: true, state };
}

/** BULK FORGE (owner 2026-09-30): one tap, up to `count` kits. Loops the
 *  single-item `craftItem` so every charge, recipe check and daily note runs
 *  exactly as it would for one-at-a-time taps — the loop simply stops at the
 *  first failure (supplies run dry, alloy recipe incomplete) instead of
 *  pretending the rest landed. `crafted` is the honest count; `ok` is true
 *  whenever at least one kit landed, and `error` carries the first failure's
 *  reason so the UI can say "forged 7, then supplies ran out". */
export function craftItemBatch(state: GameState, kind: CraftKind, count: number, now = Date.now()): { ok: boolean; crafted: number; error?: string; state: GameState } {
  const n = Math.max(1, Math.min(99, Math.floor(count) || 1));
  let crafted = 0;
  let error: string | undefined;
  for (let i = 0; i < n; i++) {
    const res = craftItem(state, kind, now, true);
    if (!res.ok) { error = res.error; break; }
    crafted++;
  }
  // ONE chronicle line for the whole batch — the per-kit lines are suppressed
  // above so a bulk forge never floods the 60-line log.
  if (crafted > 0) log(state, `The Workshop forged ${crafted} × ${CRAFT[kind].label}.`);
  return { ok: crafted > 0, crafted, error, state };
}

export function beginStudy(state: GameState, kind: "ember" | "chipset", now = Date.now(), batchBurn?: number): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  if (state.studies.filter((s) => s.status === "studying").length >= state.scientists) {
    return fail(`All ${state.scientists} scientist(s) are already busy. Deploy Logistics AI to raise capacity.`);
  }
  const emberBurn = studyEmberCost(state);
  // LAB BATCH BURN (owner Nov 19 2026): an Ember study may burn any whole
  // batch from the tier's base burn up to STUDY_BATCH_MAX — the study
  // record carries the number, so the burn survives reload and the yield
  // reads the study, not the tier. Chipset studies take no batch: the
  // parameter is ignored for them entirely.
  let burn = emberBurn;
  if (kind === "ember" && batchBurn !== undefined) {
    if (!Number.isInteger(batchBurn) || batchBurn < 1) {
      return fail("A batch burns a whole number of Embers.");
    }
    if (batchBurn < emberBurn) {
      return fail(`A study at this Lab tier burns at least ${emberBurn} Embers.`);
    }
    if (batchBurn > STUDY_BATCH_MAX) {
      return fail(`One study can burn at most ${STUDY_BATCH_MAX} Embers.`);
    }
    burn = batchBurn;
  }
  if (kind === "ember" && state.resources.embers < burn) {
    return fail(
      burn > emberBurn
        ? `Need ${burn} Embers for this batch — you hold ${Math.floor(state.resources.embers)}.`
        : `Need at least ${emberBurn} Embers to study.`,
    );
  }
  // DEFECT (filed, NOT fixed here): the chipset branch checks a Chipset and
  // deducts NOTHING, so one Chipset is infinite insight. Do not "fix" it in a
  // valuation slice — the valuation prices a Chipset as a FLOOR because of it.
  if (kind === "chipset") {
    if (state.resources.chipsets < 1) return fail("You have no Chipsets. Only deep scientific sites yield them.");
  } else {
    state.resources.embers -= burn;
  }
  const id = "std-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.studies.push({
    id,
    kind,
    startedAt: now,
    durationMs: kind === "ember" ? studyDurationForBurn(state, burn) : studyDurationMs(state, kind),
    status: "studying",
    ...(kind === "ember" ? { burn } : {}),
  });
  log(state, `A scientist begins studying ${kind === "ember" ? `${burn} Embers` : "a Chipset"}. A lesson is forming.`);
  recordSeasonEvent(state, "study", now); // Season 0 daily objective
  // V7 daily to-do: a started study completes study_ember / study_chipset.
  noteDailyEvent(state, kind === "ember" ? "study_ember" : "study_chipset", now);
  pruneCompleted(state);
  return { ok: true, state };
}

export function deployProgram(
  state: GameState,
  domain: DomainId,
  now = Date.now(),
): { ok: boolean; error?: string; errorKey?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  // THE CEILING, enforced where the state is changed: a domain at the ladder's
  // top rung is REFUSED here, never silently granted a level the client cannot
  // show and no content is priced for. (The UI gates on the same constant; this
  // is the authority, not a second opinion.)
  if (domainAtMaxLevel(state, domain)) {
    return failKey(
      "cradle.domainMaxReason",
      `${domainFor(domain)} is at L${MAX_DOMAIN_LEVEL} — the highest a domain can be driven.`,
    );
  }
  // RE-TIME: one program at a time, ON A TIMER. The level moves in
  // `resolveProgramDeploy` (called from advance), never here — a deployment now
  // costs real time, which is what the re-time arithmetic needs from this action.
  if (state.programDeploy) {
    const left = Math.max(0, state.programDeploy.startedAt + state.programDeploy.durationMs - now);
    return fail(`The lab is already driving ${domainFor(state.programDeploy.domain)} — ${fmtClock(left)} to go.`);
  }
  const cost = deployCost(state, domain);
  if (state.resources.embers < cost.embers) return fail(`Need ${cost.embers} Embers.`);
  if (state.insight < cost.insight) return fail(`Need ${cost.insight} insight from the lab. Study fragments to generate it.`);
  state.resources.embers -= cost.embers;
  state.insight -= cost.insight;
  const durationMs = deployDurationMs(state, domain);
  state.programDeploy = { domain, startedAt: now, durationMs };
  // Season 0 objective hook (replaces `complete_research`, which under this
  // ladder would require a TIMED BUILD to finish — see monetization.ts).
  recordSeasonEvent(state, "deploy_program", now);
  log(state, `The lab begins driving ${domainFor(domain)} to level ${(state.deployedDomains[domain] ?? 0) + 1} — ready in ${fmtClock(durationMs)}.`);
  pruneCompleted(state);
  return { ok: true, state };
}

// ------- research tree (knowledge track: Codices + appointed Leaders) -------

/** Appoint a Leader to research a tech: one project per Leader, one per project. */
/**
 * THE OFFICER'S COURSE DRIVER (owner, Nov 22 2026; the record and
 * the graph live in game/officer-course.ts). Called from advance()
 * right after research resolution: if a course is laid in, no
 * research is running, and the next step is unresearched, the
 * officer starts it — a free active Leader takes the bench,
 * specialty-aligned first (his pick is a pencil; the player's own
 * appointments always win because a busy bench simply waits).
 * The engine's own begin-verbs stay the truth: a refusal (codices
 * short, a gate unmet) is recorded verbatim as the course's waiting
 * reason for the ledger, never papered over.
 * Re-entrancy: beginResearch advances the state itself, so a guard
 * keeps the nested advance from driving twice.
 */
let officerCourseDriveActive = false;
export function driveOfficerCourse(state: GameState, now = Date.now()): void {
  if (officerCourseDriveActive) return;
  // THE PLAYER'S QUEUES (Nov 26 2026): while a queue driver is mid-call
  // (inside beginResearch's own nested advance), the course defers —
  // the player's stack takes the bench first, and the course's turn
  // comes when the bench next frees.
  if (queueDriveActive) return;
  const course = state.officerCourse;
  if (!course || course.steps.length === 0) return;
  // SCAR GUARD (Nov 23 2026, patch composition): a drifted save can
  // carry non-object entries in these arrays — the advance loops skip
  // them, and this driver must never be the walk that dies on one.
  if (state.researchJobs.some((j) => !!j && typeof j === "object" && j.status === "researching")) return;
  const next = courseNextStep(state);
  if (!next) {
    if (course.waitingReason) course.waitingReason = undefined;
    return;
  }
  const free = state.leaders.filter((l) => !!l && typeof l === "object" && l.status === "active" && !l.assignment);
  if (free.length === 0) {
    course.waitingReason = "No Leader is free to take the bench.";
    return;
  }
  const leader = free.find((l) => specialtyAligns(l, next)) ?? free[0];
  officerCourseDriveActive = true;
  try {
    const r = beginResearch(state, next, leader.id, now);
    course.waitingReason = r.ok ? undefined : (r.error ?? "The bench is not ready.");
  } catch (err) {
    // SETTLE ISOLATION (Nov 23 2026, patch composition): this driver
    // runs inside advance(); a throw from the bench's own verbs (a
    // scarred record on an action path) must never abort the advance.
    // The course waits, with the reason on its ledger.
    console.error(`[advance] officer course step ${next} failed to start; the course waits:`, (err as Error)?.message || err);
    course.waitingReason = "The bench could not take the next step — the Cradle's books couldn't reckon it.";
  } finally {
    officerCourseDriveActive = false;
  }
}

// ------- THE PLAYER'S QUEUES (Hans, Nov 26 2026; the record and the
// clock live in game/queues.ts) -------
// Three drivers, one per queue, each called from advance() beside its
// own resolver. The begin/launch/muster verbs remain the only truth:
// a refusal is recorded verbatim as the queue's waiting reason (the
// HOLD law — nothing silently skipped, nothing silently dropped).
// beginResearch and launchExpedition advance the state themselves, so
// one shared guard keeps the nested advance from driving twice.
let queueDriveActive = false;

/** The research stack: prune satisfied head steps as DONE, then start
 *  the head when the bench is free. Runs BEFORE the officer's course
 *  in advance — the player's own appointments win the bench (the
 *  course header's own law); the course simply waits its turn. */
export function driveResearchQueue(state: GameState, now = Date.now()): void {
  if (queueDriveActive) return;
  const q = ensureQueues(state);
  // The queue-started job landed (or vanished): its clock room frees.
  if (
    q.research.activeTechId &&
    !state.researchJobs.some((j) => !!j && typeof j === "object" && j.techId === q.research.activeTechId && j.status === "researching")
  ) {
    q.research.activeTechId = undefined;
  }
  // DONE pruning: a step the colony already holds (researched by hand
  // while it waited, or landed from this very stack) leaves the head —
  // derived truth, the course ledger's rule, not a silent drop.
  while (q.research.items.length > 0 && state.techsResearched.includes(q.research.items[0])) {
    q.research.items.shift();
  }
  if (q.research.items.length === 0) {
    if (q.research.waitingReason) q.research.waitingReason = undefined;
    return;
  }
  if (state.researchJobs.some((j) => !!j && typeof j === "object" && j.status === "researching")) return;
  const next = q.research.items[0];
  const free = state.leaders.filter((l) => !!l && typeof l === "object" && l.status === "active" && !l.assignment);
  if (free.length === 0) {
    q.research.waitingReason = "No Leader is free to take the bench.";
    return;
  }
  const leader = free.find((l) => specialtyAligns(l, next)) ?? free[0];
  queueDriveActive = true;
  try {
    const r = beginResearch(state, next, leader.id, now);
    if (r.ok) {
      // beginResearch may have advanced the state; re-read the record.
      // The head is still `next` — the nested advance's drivers are
      // guarded off, and duplicates can never be stacked.
      const q2 = ensureQueues(state);
      if (q2.research.items[0] === next) q2.research.items.shift();
      q2.research.activeTechId = next;
      q2.research.waitingReason = undefined;
    } else {
      q.research.waitingReason = r.error ?? "The bench is not ready.";
    }
  } catch (err) {
    // SETTLE ISOLATION (the course driver's discipline): a scarred
    // record on the bench's path must never abort the advance.
    console.error(`[advance] research queue step ${next} failed to start; the stack holds:`, (err as Error)?.message || err);
    q.research.waitingReason = "The bench could not take the next step — the Cradle's books couldn't reckon it.";
  } finally {
    queueDriveActive = false;
  }
}

/** The exploration line: launch the head when a field slot is free.
 *  Costs are launchExpedition's own, charged at launch; a refusal
 *  holds the head with the verb's words. */
export function driveExplorationQueue(state: GameState, now = Date.now()): void {
  if (queueDriveActive) return;
  const q = ensureQueues(state);
  if (
    q.exploration.activeExpeditionId &&
    !state.expeditions.some((e) => !!e && typeof e === "object" && e.id === q.exploration.activeExpeditionId && e.status === "out")
  ) {
    q.exploration.activeExpeditionId = undefined;
  }
  if (q.exploration.items.length === 0) {
    if (q.exploration.waitingReason) q.exploration.waitingReason = undefined;
    return;
  }
  const out = state.expeditions.filter((e) => !!e && typeof e === "object" && e.status === "out").length;
  if (out >= maxConcurrentExpeditionsState(state)) return; // field full — not its turn yet
  const head = q.exploration.items[0];
  queueDriveActive = true;
  try {
    const r = launchExpedition(state, head.zoneId, head.scientists, now);
    if (r.ok) {
      const q2 = ensureQueues(state);
      if (q2.exploration.items[0]?.id === head.id) q2.exploration.items.shift();
      const launched = [...state.expeditions].reverse().find((e) => !!e && typeof e === "object" && e.zoneId === head.zoneId && e.status === "out");
      q2.exploration.activeExpeditionId = launched?.id;
      q2.exploration.waitingReason = undefined;
    } else {
      q.exploration.waitingReason = r.error ?? "The run could not launch.";
    }
  } catch (err) {
    console.error(`[advance] exploration queue run ${head.zoneId} failed to launch; the line holds:`, (err as Error)?.message || err);
    q.exploration.waitingReason = "The launch could not be reckoned — the Cradle's books stumbled. The line holds.";
  } finally {
    queueDriveActive = false;
  }
}

/** The troop build line: start waiting muster orders whose type line
 *  is free, in per-type order (types run in parallel — the muster law
 *  as it stands). Supplies are charged at START, judged by the same
 *  enqueueMuster the hand verb uses, with the Barracks' house numbers.
 *  A held item blocks only its own type; the first hold's reason, in
 *  NEED / HAVE / SHORT words, stands on the ledger. */
export function driveTroopQueue(state: GameState, now = Date.now()): void {
  const q = ensureQueues(state);
  if (q.troops.length === 0) {
    if (q.troopsWaitingReason) q.troopsWaitingReason = undefined;
    return;
  }
  ensureTroops(state, now);
  const home = state.troops!.home;
  const bfx = barracksTierFx(state);
  const cap = homeGarrisonCap(cradleTier(state));
  const blockedTypes = new Set<string>();
  let firstHold: string | undefined;
  let i = 0;
  while (i < q.troops.length) {
    const item = q.troops[i];
    if (blockedTypes.has(item.type)) {
      i++;
      continue;
    }
    const runningOfType = home.musterQueue.filter((o) => !!o && typeof o === "object" && o.type === item.type).length;
    if (runningOfType >= Math.max(1, Math.trunc(bfx.musterLines))) {
      blockedTypes.add(item.type);
      i++;
      continue;
    }
    const cost = musterCost(item.type, item.count, item.tier);
    if (state.resources.supplies < cost) {
      firstHold ??= `NEED ${cost} supplies to muster ${item.count} ${troopLabel(item.type)} — HAVE ${Math.floor(state.resources.supplies)}. The line holds.`;
      blockedTypes.add(item.type);
      i++;
      continue;
    }
    const enq = enqueueMuster(home.roster, home.musterQueue, item.type, item.count, now, home.seq, cap, item.tier, state.techsResearched, {
      lines: bfx.musterLines,
      maxOrders: bfx.ordersHeld,
      timeMult: bfx.musterTimeMult * riteTrainingMult(state, now),
    });
    if (!enq.ok || !enq.order) {
      firstHold ??= enq.error ?? "Muster refused.";
      blockedTypes.add(item.type);
      i++;
      continue;
    }
    state.resources.supplies -= cost;
    home.musterQueue.push(enq.order);
    home.seq++;
    log(state, `⚒ The build queue starts a muster: ${item.count} ${troopLabel(item.type)} (Tier ${item.tier}) — ${cost} supplies.`);
    q.troops.splice(i, 1); // started — the next item slides into place
  }
  q.troopsWaitingReason = firstHold;
}

export function beginResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  // The hidden chain resolves through the same job shape (standalone — no
  // domain, no deployedDomains key), gated by silent thresholds only.
  if (isRevelationId(techId)) return beginRevelation(state, techId, leaderId, now);
  if (isArmoryTech(techId)) return beginArmoryResearch(state, techId, leaderId, now);
  if (isMusterTech(techId)) return beginMusterResearch(state, techId, leaderId, now);
  if (isDefenseTech(techId)) return beginDefenseResearch(state, techId, leaderId, now);
  if (isBunkerTech(techId)) return beginBunkerResearch(state, techId, leaderId, now);
  if (isExtractionTech(techId)) return beginExtractionResearch(state, techId, leaderId, now);
  if (isGravimetricTech(techId)) return beginGravimetricResearch(state, techId, leaderId, now);
  if (isSpyTech(techId)) return beginSpyResearch(state, techId, leaderId, now);
  if (isSpaceTech(techId)) return beginSpaceResearch(state, techId, leaderId, now);
  if (isOrbitalTech(techId)) return beginOrbitalResearch(state, techId, leaderId, now);
  if (isSatelliteTech(techId)) return beginSatelliteResearch(state, techId, leaderId, now);
  if (isScoutProbeTech(techId)) return beginScoutProbeResearch(state, techId, leaderId, now);
  const tech = getTech(techId);
  if (!tech) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${tech.name} is already researched.`);
  if (techInProgress(state, techId)) return fail(`${tech.name} is already being researched.`);
  if (state.codices < tech.codicesCost) return fail(`${tech.name} needs ${tech.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee research.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  // One project per Leader is enforced; a Leader may only run one thing at a time.
  const durationMs = researchDurationMs(state, techId, leader);
  state.codices -= tech.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${tech.name}`);
  const aligned = specialtyAligns(leader, techId);
  log(state, `📜 ${leader.name} (${SPECIALTY_LABEL[leader.specialty]}) appointed to research ${tech.icon} ${tech.name} (${tech.codicesCost} 📜). ${aligned ? "Their specialty aligns — faster work, and a chance of a breakthrough." : "No specialty edge here — they'll work at base pace."}`);
  pruneCompleted(state);
  return { ok: true, state };
}

/**
 * Appoint a Leader to study a revelation node. Costs Codices only (earned,
 * never bought). Gated purely by the silent chain: rv1 visible once stage1
 * fired; rv2 after rv1 resolves; rv3 after rv2 resolves AND stage3 holds.
 * If the player abandons (resets), nothing is lost except Codices already
 * spent — the node simply re-appears as available.
 */
export function beginRevelation(state: GameState, revId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getRevelation(revId);
  if (!node) return fail("Unknown research project.");
  if (hasRevelation(state, revId)) return fail("That page has already been read.");
  if (revelationInProgress(state, revId)) return fail("That page is already being studied.");
  if (!revelationAvailable(state, revId)) return fail("Nothing answers. Perhaps the Cradle is not ready.");
  if (state.codices < node.codicesCost) return fail(`The page asks ${node.codicesCost} 📜 Codices. You hold ${state.codices}.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot study the page.`);
  if (leader.assignment) {
    const other = getTechSafe(leader.assignment);
    return fail(`${leader.name} is already overseeing ${other}.`);
  }
  const durationMs = revelationDurationMs(state, revId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId: revId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = revId;
  leader.history.push(`Appointed to study ${node.name}`);
  log(state, `📜 ${leader.name} opens ${node.glyph} ${node.name}.`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Assignment display name that never crashes on revelation ids. */
function getTechSafe(techId: string): string {
  if (isRevelationId(techId)) return getRevelation(techId).name;
  if (isArmoryTech(techId)) return getArmoryTech(techId).name;
  if (isMusterTech(techId)) return getMusterTech(techId).name;
  if (isDefenseTech(techId)) return getDefenseTech(techId).name;
  if (isBunkerTech(techId)) return getBunkerTech(techId).name;
  if (isSpyTech(techId)) return getSpyTech(techId).name;
  if (isSpaceTech(techId)) return getSpaceTech(techId).name;
  if (isSatelliteTech(techId)) {
    const p = parseSatelliteTech(techId)!;
    return `🛰️ ${p.nodeId} satellite — stage ${p.stage}`;
  }
  const t = TECH_TREE.find((x) => x.id === techId);
  return t ? t.name : techId;
}

// ------- the colony-side Armory (V6, weapons-system design 2026-09-12) -------
//
// Weapons are hardware BUILT AT THE CRADLE from expedition-gathered resources
// (supplies/embers/fuel) and, at T2+, refined/salvaged plasma. Five war-role
// families per race; four tiers per family; stats rise per tier (×1.8/×3.2/×16
// over T1 — owner-ratified 2026-09-27, T4 = 5 × T3 = "a brute"). Builds and
// upgrades are real-time commitments: owner-ratified times 12h/3d/12d/45d,
// ARMORY_BUILD_SLOTS (2) families under construction at once, no queue on one
// family — resolved lazily in advance() exactly like expeditions, so the Cradle
// forges while the world is offline.
//
// EARN-ONLY structural rule: no purchase path can grant plasma, weapons, or
// build completion. This module imports nothing from monetization.ts, takes no
// currency, and exposes no Votive/Scrip path — the guardrails assert it.

/** Read a family's built state (tier 0 = never built; everBuilt latches). */
export function armoryFamilyState(state: GameState, familyId: string): { tier: number; everBuilt: boolean } {
  const row = (state.armory ?? {})[familyId];
  const tier = row && typeof row.tier === "number" ? row.tier : 0;
  return { tier: Math.max(0, Math.min(4, tier)), everBuilt: row?.everBuilt === true };
}

/** A family's in-flight build, or null. */
export function armoryBuildFor(state: GameState, familyId: string): (typeof state.armoryBuilds)[string] | null {
  return state.armoryBuilds?.[familyId] ?? null;
}

/** How many families a colony has under construction right now — the number
 *  the slot cap counts (owner-ratified 2026-09-27: ARMORY_BUILD_SLOTS = 2). */
export function armoryBuildsInFlight(state: GameState): number {
  return Object.keys(state.armoryBuilds ?? {}).length;
}

/** How many families the Armory may hold under construction: the
 *  ratified base (ARMORY_BUILD_SLOTS) plus the Armory TIER's extra
 *  slots (design/building-tiers.md §8 — the shed grows). */
export function armoryBuildSlots(state: GameState): number {
  return ARMORY_BUILD_SLOTS + armoryTierExtraSlots(state);
}

/** Free forge slots on the colony (0 = all committed; a new build is refused). */
export function armorySlotsFree(state: GameState): number {
  return Math.max(0, armoryBuildSlots(state) - armoryBuildsInFlight(state));
}

/** True for the Muster tier-line ids (muster_1/2/3 — unlock T2/T3/T4 troops). */
export function isMusterTechId(techId: string): boolean {
  return isMusterTech(techId);
}

/** Is a Muster tier tech currently being researched by any Leader? */
export function musterTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** A Muster tier tech is researchable when its predecessor is done:
 *  muster_1 is always open; muster_2 needs muster_1; muster_3 needs muster_2. */
export function musterTechAvailable(state: GameState, techId: string): boolean {
  if (!isMusterTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = MUSTER_TIER_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = MUSTER_TIER_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !musterTechInProgress(state, prev.id);
}

/** Research duration for a Muster tier tech given the appointed Leader (same
 *  shape as the Armory line: only the research attribute shortens it). */
export function musterResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getMusterTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research a Muster tier node. Costs Codices; flows
 *  through the same job shape as the tree, resolving into techsResearched
 *  via resolveMusterTech. */
export function beginMusterResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getMusterTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (musterTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!musterTechAvailable(state, techId)) {
    const idx = MUSTER_TIER_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getMusterTech(MUSTER_TIER_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the tiers unlock in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee drills.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = musterResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Muster tier research job: unlock the tech, free the
 *  Leader, award the standard research XP. No breakthrough roll — the muster
 *  line has no specialty to align (same carve-out as the forge line). */
function resolveMusterTech(state: GameState, j: ResearchJob, now: number) {
  const node = getMusterTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (muster tiers)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

// ── Bunker Works — the section-capacity line (Hans Nov 26 2026) ────────────
// Five sequential steps, +2 section bunker allowance each (10 → 20). The
// allowance itself is read off techsResearched through research.ts's
// sectionBunkerAllowanceFor — this line only lands completions there,
// exactly like every other standalone line.

/** True for the Bunker Works ids (bunker_1..bunker_5). */
export function isBunkerTechId(techId: string): boolean {
  return isBunkerTech(techId);
}

export function bunkerTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => !!j && typeof j === "object" && j.techId === techId && j.status === "researching");
}

/** Sequential availability, the Muster shape:
 *  bunker_1 is always open; bunker_n needs bunker_(n-1) researched. */
export function bunkerTechAvailable(state: GameState, techId: string): boolean {
  if (!isBunkerTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = BUNKER_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = BUNKER_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !bunkerTechInProgress(state, prev.id);
}

/** Research duration for a Bunker Works node (the Muster shape: only the
 *  Leader's research attribute shortens it — no specialty domain). */
export function bunkerResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getBunkerTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research a Bunker Works node. Costs Codices;
 *  flows through the same job shape as the tree, resolving into
 *  techsResearched via resolveBunkerTech. */
export function beginBunkerResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getBunkerTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (bunkerTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!bunkerTechAvailable(state, techId)) {
    const idx = BUNKER_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getBunkerTech(BUNKER_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the steps unlock in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee works.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = bunkerResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Bunker Works job: the step lands in
 *  techsResearched (the allowance reads it from there), the Leader is
 *  freed, the standard research XP is awarded. No breakthrough roll —
 *  the line has no specialty to align (the Muster carve-out). */
function resolveBunkerTech(state: GameState, j: ResearchJob, now: number) {
  const node = getBunkerTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (bunker works)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

// ── Space Training — the teaser line (owner 2026-11-08) ─────────────────────
// Researchable NOW, banks in the same season-persistent store, and wakes
// in Season 4. No step has an in-world effect today — the appoint and
// resolve lines say so out loud, so the tree never lies.

/** Is a Space Training step currently being researched by any Leader? */
export function spaceTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** A Space step is researchable when its predecessor is done:
 *  space_1 is always open; space_N needs space_(N−1). */
export function spaceTechAvailable(state: GameState, techId: string): boolean {
  if (!isSpaceTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = SPACE_TRAINING_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = SPACE_TRAINING_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !spaceTechInProgress(state, prev.id);
}

/** Research duration for a Space step given the appointed Leader
 *  (same standalone shape as the spy line). */
export function spaceResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getSpaceTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to a Space Training step. Costs Codices; resolves
 *  into techsResearched via resolveSpaceTech. The effect wakes in
 *  Season 4 — the study banks until then. */
export function beginSpaceResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getSpaceTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (spaceTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!spaceTechAvailable(state, techId)) {
    const idx = SPACE_TRAINING_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getSpaceTech(SPACE_TRAINING_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the training builds step by step.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee training.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = spaceResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜). It wakes in Season ${node.wakesSeason} — the training banks.`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Space Training step: unlock the node, free the
 *  Leader, award the standard research XP. The effect stays banked for
 *  Season 4 — resolve changes nothing in the world today. */
function resolveSpaceTech(state: GameState, j: ResearchJob, now: number) {
  const node = getSpaceTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (space training)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} completed ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

// ------- the Defense Systems line (Ground-Truth Wave 2, Hans Oct 26 2026) --
//
// Five sequential levels on the Muster job shape. Completing defense_N is
// the ONLY writer of the colony's Defense Systems level: the level is
// derived from techsResearched by defenseSystemsLevel (research.ts), and
// the packs/deploy gate reads cap + unlocked kinds off that level via
// defense-systems.ts helpers. No specialty domain exists for this line —
// only the Leader's research attribute shortens the work (Muster carve-out).

/** True for the Defense Systems line ids (defense_1 … defense_5). */
export function isDefenseTechId(techId: string): boolean {
  return isDefenseTech(techId);
}

/** Is a Defense Systems tech currently being researched by any Leader? */
export function defenseTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** A Defense Systems level is researchable when its predecessor is done:
 *  defense_1 is always open; defense_N needs defense_(N−1). */
export function defenseTechAvailable(state: GameState, techId: string): boolean {
  if (!isDefenseTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = DEFENSE_SYSTEMS_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = DEFENSE_SYSTEMS_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !defenseTechInProgress(state, prev.id);
}

/** Research duration for a Defense Systems tech given the appointed
 *  Leader (Muster shape: only the research attribute shortens it). */
export function defenseResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getDefenseTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research a Defense Systems level. Costs Codices;
 *  flows through the same job shape as the tree, resolving into
 *  techsResearched via resolveDefenseTech. */
export function beginDefenseResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getDefenseTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (defenseTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!defenseTechAvailable(state, techId)) {
    const idx = DEFENSE_SYSTEMS_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getDefenseTech(DEFENSE_SYSTEMS_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the levels unlock in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee defense works.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = defenseResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Defense Systems research job: unlock the tech
 *  (raising the colony's Defense Systems level), free the Leader, award
 *  the standard research XP. No breakthrough roll — no specialty aligns. */
function resolveDefenseTech(state: GameState, j: ResearchJob, now: number) {
  const node = getDefenseTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (defense systems)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

// ---- the Extraction line (Site Build) — the Defense shape, word for word
// in structure: sequential availability, Muster-form duration, completions
// land in techsResearched via resolveExtractionTech. The gains the levels
// buy live in site-extractors.ts (EXTRACTION_GAINS).

/** Is an Extraction tech currently being researched by any Leader? */
export function extractionTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** An Extraction level is researchable when its predecessor is done:
 *  extraction_1 is always open; extraction_N needs extraction_(N−1). */
export function extractionTechAvailable(state: GameState, techId: string): boolean {
  if (!isExtractionTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = EXTRACTION_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = EXTRACTION_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !extractionTechInProgress(state, prev.id);
}

/** Research duration for an Extraction tech given the appointed Leader
 *  (Muster shape: only the research attribute shortens it). */
export function extractionResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getExtractionTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research an Extraction level. Costs Codices;
 *  flows through the same job shape as the tree, resolving into
 *  techsResearched via resolveExtractionTech. */
export function beginExtractionResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getExtractionTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (extractionTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!extractionTechAvailable(state, techId)) {
    const idx = EXTRACTION_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getExtractionTech(EXTRACTION_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the levels unlock in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee extraction works.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = extractionResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Extraction research job: unlock the tech (raising
 *  the colony's Extraction level), free the Leader, award the standard
 *  research XP. No breakthrough roll — no specialty aligns. */
function resolveExtractionTech(state: GameState, j: ResearchJob, now: number) {
  const node = getExtractionTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (extraction)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

// ---- the Gravimetric line (Wormhole build, Hans Nov 21 2026) — the
// Extraction shape, word for word in structure: sequential availability,
// Muster-form duration, completions land in techsResearched via
// resolveGravimetricTech. The levels' reach lives in
// ground/sector-scan.ts (SCAN_RANGE_TABLE); the wormhole read's two
// legs are gravimetricLevel (research.ts) and the engineer's mech
// level (mech-skills.ts), read where the scan runs.

/** Is a Gravimetric tech currently being researched by any Leader? */
export function gravimetricTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** A Gravimetric level is researchable when its predecessor is done:
 *  gravimetric_1 is always open; gravimetric_N needs gravimetric_(N−1). */
export function gravimetricTechAvailable(state: GameState, techId: string): boolean {
  if (!isGravimetricTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = GRAVIMETRIC_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = GRAVIMETRIC_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !gravimetricTechInProgress(state, prev.id);
}

/** Research duration for a Gravimetric tech given the appointed Leader
 *  (Muster shape: only the research attribute shortens it). */
export function gravimetricResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getGravimetricTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research a Gravimetric level. Costs Codices;
 *  flows through the same job shape as the tree, resolving into
 *  techsResearched via resolveGravimetricTech. */
export function beginGravimetricResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getGravimetricTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (gravimetricTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!gravimetricTechAvailable(state, techId)) {
    const idx = GRAVIMETRIC_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getGravimetricTech(GRAVIMETRIC_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the levels unlock in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee gravimetric works.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = gravimetricResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Gravimetric research job: unlock the tech
 *  (raising the colony's Gravimetric level), free the Leader, award
 *  the standard research XP. No breakthrough roll — no specialty
 *  aligns. */
function resolveGravimetricTech(state: GameState, j: ResearchJob, now: number) {
  const node = getGravimetricTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (gravimetrics)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}


// ------- the Spy line (Spy Research, Hans Nov 8 2026) -------
// A standalone sequential line on the Extraction shape: the HACKING
// root (spy_1..spy_3) is live today through crates.ts; spy_4..spy_6
// bank for Version 2 — completions land in techsResearched like every
// other line, and techsResearched crosses seasons untouched, so the
// study banks exactly as the owner ordered.

/** Is a Spy tech currently being researched by any Leader? */
export function spyTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** A Spy node is researchable when its predecessor in the line is done:
 *  spy_1 is always open; spy_N needs spy_(N−1). */
export function spyTechAvailable(state: GameState, techId: string): boolean {
  if (!isSpyTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = SPY_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = SPY_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !spyTechInProgress(state, prev.id);
}

/** Research duration for a Spy tech given the appointed Leader
 *  (Extraction shape: only the research attribute shortens it — no
 *  specialty line exists for the quiet craft). */
export function spyResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getSpyTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research a Spy node. Costs Codices; flows
 *  through the same job shape as the tree, resolving into
 *  techsResearched via resolveSpyTech. */
export function beginSpyResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getSpyTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (spyTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!spyTechAvailable(state, techId)) {
    const idx = SPY_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getSpyTech(SPY_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the quiet craft is learned in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee quiet work.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = spyResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).${node.bankedForV2 ? " The craft it serves wakes in Version 2 — the study banks." : ""}`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Spy research job: unlock the node, free the
 *  Leader, award the standard research XP. No breakthrough roll — no
 *  specialty aligns with the quiet craft. */
function resolveSpyTech(state: GameState, j: ResearchJob, now: number) {
  const node = getSpyTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (spy)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

// ------- the Orbital line (Space Chapter, Hans Nov 8 2026) -------
// The belt line's begin half (MERGE STEP 5, merge train Nov 8 2026):
// the space branch shipped the tree, the readers, the resolve verb
// and the Lab section — but no begin verb and no route in
// beginResearch, so its Appoint button fell through to the generic
// tree and failed "Unknown research project." Wired here on the
// Extraction shape, word for word in structure, as the branch's own
// checkpoint describes the line ("the Extraction line's shape
// exactly"): sequential availability, Muster-form duration,
// completions land in techsResearched via resolveOrbitalTech. The
// gains live in space-belts.ts (ORBITAL_GAINS).

/** Is an Orbital tech currently being researched by any Leader? */
export function orbitalTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** An Orbital level is researchable when its predecessor is done:
 *  orbital_1 is always open; orbital_N needs orbital_(N−1). */
export function orbitalTechAvailable(state: GameState, techId: string): boolean {
  if (!isOrbitalTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  const idx = ORBITAL_TREE.findIndex((t) => t.id === techId);
  if (idx <= 0) return true;
  const prev = ORBITAL_TREE[idx - 1];
  return state.techsResearched.includes(prev.id) && !orbitalTechInProgress(state, prev.id);
}

/** Research duration for an Orbital tech given the appointed Leader
 *  (Muster shape: only the research attribute shortens it). */
export function orbitalResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getOrbitalTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research an Orbital level. Costs Codices;
 *  flows through the same job shape as the tree, resolving into
 *  techsResearched via resolveOrbitalTech. */
export function beginOrbitalResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getOrbitalTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (orbitalTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!orbitalTechAvailable(state, techId)) {
    const idx = ORBITAL_TREE.findIndex((t) => t.id === techId);
    const prev = idx > 0 ? getOrbitalTech(ORBITAL_TREE[idx - 1].id).name : null;
    return fail(prev ? `Research ${prev} first — the levels unlock in order.` : `${node.name} is not available yet.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee belt work.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = orbitalResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Orbital research job: unlock the tech (raising
 *  the colony's Orbital level), free the Leader, award the standard
 *  research XP. No breakthrough roll — no specialty aligns. */
function resolveOrbitalTech(state: GameState, j: ResearchJob, now: number) {
  const node = getOrbitalTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name} (orbital)`);
  }
  if (!state.techsResearched.includes(j.techId)) state.techsResearched.push(j.techId);
  log(state, `📜 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

/** True for the Armory research-line ids (hub / 5 families / plasma refinement). */
export function isArmoryTech(techId: string): boolean {
  return ARMORY_TREE.some((t) => t.id === techId);
}

/** Is an Armory tech currently being researched by any Leader? */
export function armoryTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** An Armory tech is researchable when its dependency is done: the hub is
 *  always open; per-family unlocks and Plasma Refinement need the hub first
 *  (no further chaining — the hub is the single gate). */
export function armoryTechAvailable(state: GameState, techId: string): boolean {
  if (!isArmoryTech(techId)) return false;
  if (state.techsResearched.includes(techId)) return false;
  if (techId === "armory_hub") return true;
  return state.techsResearched.includes("armory_hub") && !armoryTechInProgress(state, "armory_hub");
}

/** Research duration for an Armory tech given the appointed Leader (same shape
 *  as revelation projects: only the Leader's research attribute shortens it —
 *  no specialty line exists for the forge line). */
export function armoryResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const base = getArmoryTech(techId).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  // RE-TIME: same earned stack, same floor (armory research is a timed build).
  return timerFloor(base, base * skill * studySpeedMult(state));
}

/** Appoint a Leader to research an Armory node (hub / family forge / plasma
 *  refinement). Costs Codices only; flows through the same job shape as the
 *  tree, and resolves into techsResearched via resolveArmoryTech. */
export function beginArmoryResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  const node = getArmoryTech(techId);
  if (!node) return fail("Unknown research project.");
  if (state.techsResearched.includes(techId)) return fail(`${node.name} is already researched.`);
  if (armoryTechInProgress(state, techId)) return fail(`${node.name} is already being researched.`);
  if (!armoryTechAvailable(state, techId)) {
    return techId === "armory_hub"
      ? fail(`${node.name} stands open — appoint a Leader to begin.`)
      : fail(`🏛️ Armory must be researched first — the forges answer to it.`);
  }
  if (state.codices < node.codicesCost) return fail(`${node.name} needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee the forge.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = armoryResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research ${node.name}`);
  log(state, `📜 ${leader.name} appointed to research ${node.icon} ${node.name} (${node.codicesCost} 📜).`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Resolve a completed Armory research job: unlock the tech, free the Leader,
 *  award the standard research XP. No breakthrough roll — the forge line has
 *  no specialty to align (same carve-out as the soul path). */
function resolveArmoryTech(state: GameState, j: ResearchJob, now: number) {
  const node = getArmoryTech(j.techId);
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Researched ${node.name}`);
  }
  if (!state.techsResearched.includes(node.id)) {
    state.techsResearched.push(node.id);
  }
  log(state, `🔬 ${leader ? leader.name : "A leader"} researched ${node.icon} ${node.name}. ${node.effect}.`);
  if (leader) researchXp(state, leader, false, now);
  // RE-TIME: same retirement as `resolveResearch` above — a completed armory
  // node is a TIMED BUILD, and no season objective may depend on one.
  // V7 daily to-do: an Armory node is a completed research project.
  noteDailyEvent(state, "research_complete", now);
}

// ------- Orbital Watch research (design/satellites.md) -------
//
// A Lab research line brings dormant satellites online ONE BY ONE, then
// climbs each through stages 1 → 2 → 3. NEVER ACCELERABLE: no time-token
// path may touch these jobs (enforced in time-tokens.ts + the Lab UI hides
// the speedup affordance). Completions land in `satellites.restored`, NOT
// techsResearched — the sky never inflates research counts.

/** Research duration for a satellite climb: the Leader's research attribute,
 *  Scholar path and study speed still apply — but there is NO specialty
 *  alignment (the sky is no domain's line). */
export function satelliteResearchDurationMs(state: GameState, techId: string, leader: Leader): number {
  const parsed = parseSatelliteTech(techId);
  const base = satelliteTechFor(parsed?.nodeId ?? "", (parsed?.stage ?? 1) as 1 | 2 | 3).durationMs;
  const skill = 1 - leader.attributes.research * 0.04;
  const scholar = scholarResearchMult(leader);
  return timerFloor(base, base * skill * scholar * studySpeedMult(state));
}

/** A satellite climb is available when the node's stage is exactly one below. */
export function satelliteTechAvailable(state: GameState, techId: string): boolean {
  const p = parseSatelliteTech(techId);
  if (!p) return false;
  const cur = state.satellites?.stages?.[p.nodeId];
  return cur === p.stage - 1;
}

export function satelliteTechInProgress(state: GameState, techId: string): boolean {
  return state.researchJobs.some((j) => j.techId === techId && j.status === "researching");
}

/** Appoint a Leader to wake a satellite (or climb it a stage). Costs Codices
 *  only; flows through the same job shape as the tree. */
export function beginSatelliteResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  ensureSatellites(state);
  const p = parseSatelliteTech(techId);
  if (!p) return fail("Unknown research project.");
  const node = satelliteTechFor(p.nodeId, p.stage);
  const cur = state.satellites!.stages[p.nodeId];
  if (cur === undefined) return fail("That ground has no satellite — sanctioned land needs no watch.");
  if (cur >= p.stage) return fail(`That satellite is already at stage ${cur}.`);
  if (cur !== p.stage - 1) return fail("Satellites climb one stage at a time — bring it online first.");
  if (satelliteTechInProgress(state, techId)) return fail("That climb is already underway.");
  if (state.codices < node.codicesCost) return fail(`The climb needs ${node.codicesCost} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot watch the sky.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = satelliteResearchDurationMs(state, techId, leader);
  state.codices -= node.codicesCost;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to wake the ${p.nodeId} satellite (stage ${p.stage})`);
  log(state, `🛰️ ${leader.name} appointed to ${p.stage === 1 ? "bring the satellite online" : `climb the satellite to stage ${p.stage}`} over ${p.nodeId} (${node.codicesCost} 📜). The sky opens on research time alone — no token can hasten it.`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Appoint a Leader to research scout probes. Unlocks probe building. Costs
 *  Codices only (earned, never bought). Single tech — no tree. */
export function beginScoutProbeResearch(state: GameState, techId: string, leaderId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  ensureWorldMap(state);
  if (state.worldMap!.scoutTechResearched) return fail("Scout probes are already researched.");
  if (techInProgress(state, techId)) return fail("Scout probe research is already underway.");
  if (state.codices < SCOUT_TECH_CODICES) return fail(`Scout probes need ${SCOUT_TECH_CODICES} 📜 Codices. You have ${state.codices} — earn more through clean recoveries and deeds.`);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (leader.status !== "active") return fail(leader.status === "lost" ? `${leader.name} is lost.` : `${leader.name} is recovering and cannot oversee research.`);
  if (leader.assignment) return fail(`${leader.name} is already overseeing ${getTechSafe(leader.assignment)}.`);
  const durationMs = SCOUT_TECH_DURATION_MS;
  state.codices -= SCOUT_TECH_CODICES;
  const id = "rs-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  state.researchJobs.push({ id, techId, leaderId, startedAt: now, durationMs, status: "researching" });
  leader.assignment = techId;
  leader.history.push(`Appointed to research scout probes`);
  log(state, `🔭 ${leader.name} appointed to research scout probes (${SCOUT_TECH_CODICES} 📜). One-time eyes on distant worlds.`);
  pruneCompleted(state);
  return { ok: true, state };
}

/** Build a scout probe. Requires researched tech. Costs supplies. */
export function buildScoutProbe(state: GameState, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  if (!wm.scoutTechResearched) return fail("Research scout probes first.");
  // BUILDING TIERS (§13): the Station holds only so many probes ready
  // — the tier grows the rack. Probes already held are never taken;
  // the cap refuses NEW builds only.
  const readyCap = probeTierFx(state).readyCap;
  if (wm.probes >= readyCap) {
    return fail(`The Scout Probe Station holds ${readyCap} probes ready — all berths are full. Launch one, or raise the Station's tier.`);
  }
  if (state.resources.supplies < SCOUT_PROBE_COST_SUPPLIES) return fail(`A probe needs ${SCOUT_PROBE_COST_SUPPLIES} supplies. You have ${Math.floor(state.resources.supplies)}.`);
  state.resources.supplies -= SCOUT_PROBE_COST_SUPPLIES;
  wm.probes += 1;
  log(state, `🔭 Probe built (${SCOUT_PROBE_COST_SUPPLIES} supplies). ${wm.probes} ready to launch.`);
  return { ok: true, state };
}

/** Launch a scout probe at a target server. Consumes one from inventory. */
export function launchScoutProbe(state: GameState, serverId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  if (!wm.scoutTechResearched) return fail("Research scout probes first.");
  const target = (serverId || "").trim();
  if (!target) return fail("Name the target planet (server) first.");
  const res = launchProbe(wm, target, now);
  if (!res.ok) return fail(res.error ?? "Could not launch the probe.");
  log(state, `🔭 Probe ${res.probe!.id} launched at ${target} — returns in 6 hours.`);
  return { ok: true, state };
}

/**
 * PAIRED PROBES (BUILDING TIERS §13, Station T5): one launch carries
 * two probes to two worlds. Atomic — both fly or neither does.
 */
export function launchScoutProbePair(
  state: GameState,
  serverIdA: string,
  serverIdB: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  if (!wm.scoutTechResearched) return fail("Research scout probes first.");
  if (!probeTierFx(state).paired) {
    return fail("Paired probes fly from a Tier 5 Scout Probe Station — raise the Station first.");
  }
  const a = (serverIdA || "").trim();
  const b = (serverIdB || "").trim();
  if (!a || !b) return fail("Name both target planets first.");
  if (a === b) return fail("A pair flies to two DIFFERENT worlds — name two targets.");
  if (wm.probes < 2) return fail(`A paired launch needs 2 probes ready — you hold ${wm.probes}.`);
  const r1 = launchProbe(wm, a, now);
  if (!r1.ok) return fail(r1.error ?? "Could not launch the pair.");
  const r2 = launchProbe(wm, b, now);
  if (!r2.ok) {
    // Roll the first launch back — the pair is one act.
    wm.probes += 1;
    wm.inflight = wm.inflight.filter((p) => p.id !== r1.probe!.id);
    return fail(r2.error ?? "Could not launch the pair.");
  }
  log(state, `🔭🔭 A paired launch: probe ${r1.probe!.id} to ${a}, probe ${r2.probe!.id} to ${b} — both return in 6 hours.`);
  return { ok: true, state };
}

/**
 * Collect a returned probe's report. The probe's sweep is the target
 * world's REAL census (census.ts) — the server layer (api.ts) fetches it
 * at collect time and hands it in; there is no locally generated report.
 * Collecting also charts every discovered colony on the map (real
 * gameIds — valid raid targets from this moment).
 */
export function collectScoutProbe(
  state: GameState,
  probeId: string,
  census: import("./census").WorldCensus,
  now = Date.now(),
  excludeSelf = true,
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  // SELF-EXCLUSION IS SAME-WORLD ONLY: gameIds are per-world account ids,
  // so a foreign colony can legitimately carry the prober's own gameId
  // (the same player seeded/founded on both worlds). Excluding it would
  // silently drop a real, raid-able colony from the map. The caller
  // (api.collectProbeFn) knows whether the census is foreign and passes
  // excludeSelf=false there; own-world collects keep the exclusion.
  const res = collectProbe(wm, probeId, now, census, excludeSelf ? state.gameId : undefined);
  if (!res.ok) return fail(res.error ?? "Could not collect the probe.");
  const r = res.report!;
  const found = res.discovered?.length ?? 0;
  log(state, `🔭 Probe report from ${r.serverId}: ${r.playerCount} players, ${r.colonyCount} colonies (${r.abandonedCount} abandoned) — ${found} charted on your map. Odds, not guarantees.`);
  return { ok: true, state };
}

/**
 * SOLO FLIGHT (owner, Nov 13 2026; game/solo-flight.ts): the personal
 * cross-world crossing — depart alone for a probed world, or fly home
 * from a foreign ground, probe-free. The judgement (gates, ship,
 * timing, landing) lives in solo-flight.ts on the rally crossing's
 * grain; this wrapper advances first (a due earlier crossing lands
 * before a new one is judged) and writes the chronicle line.
 */
export function departSoloFlight(
  state: GameState,
  dest: SoloFlightDest,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const res = beginSoloFlight(state, dest, now);
  if (!res.ok) return fail(res.error);
  log(
    state,
    res.record.kind === "home"
      ? `🚀 You lifted for home — ${res.record.toWorldName} in 2 minutes. The crossing is the ruled one: a minute out, a minute in.`
      : res.record.opRef
        ? `🚀 You lifted for ${res.record.toWorldName} — GO THERE: touchdown at ${res.record.landAt?.label ?? "the operation's ground"} in 2 minutes, to stand with your own operation. A minute out of the atmosphere, a minute coming in.`
        : res.record.landAt
          ? `🚀 You lifted for ${res.record.toWorldName} — touchdown at your staging post in 2 minutes. A minute out of the atmosphere, a minute coming in.`
          : `🚀 You lifted for ${res.record.toWorldName} — touchdown at its arrival section in 2 minutes. A minute out of the atmosphere, a minute coming in.`,
  );
  return { ok: true, state };
}

// ---------------------------------------------------------------------------
// STAGING POSTS (owner, Nov 14 2026; game/staging-post.ts owns the
// rule) — the light foothold planted where he stands on foreign
// ground: a supply cache feeding his turrets in reach, a waypoint
// on the standing book, an arrival anchor the rally muster and the
// solo crossing can both choose. The plant is judged against his
// RECORDED STAND (presence): he plants where he stands, so the
// plant point must be on the ground he stands on, within reach of
// his boots — a client can name a point, never a different field.
// ---------------------------------------------------------------------------

export function plantStagingPost(
  state: GameState,
  req: { groundId: string; x: number; z: number },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const stand = resolvePresence(state, now).stand;
  if (!stand) return fail("You have no stand recorded — step onto the ground first, then plant.");
  if (stand.groundId !== req.groundId) {
    return fail("You plant where you stand — this is not the ground under your boots.");
  }
  const d = Math.hypot(stand.x - req.x, stand.z - req.z);
  if (d > STAGING_POST_PLANT_REACH_M) {
    return fail("You plant where you stand — that point is beyond arm's reach of your boots.");
  }
  const res = plantStagingPostPure(state, { groundId: req.groundId, x: req.x, z: req.z }, now);
  if (!res.ok) return fail(res.error);
  log(state, `🚩 ${res.note}`);
  return { ok: true, state };
}

export function stockStagingPost(
  state: GameState,
  postId: string,
  amount: number,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const res = stockStagingPostPure(state, postId, amount);
  if (!res.ok) return fail(res.error);
  log(state, `🚩 ${res.note}`);
  return { ok: true, state };
}

export function strikeStagingPost(
  state: GameState,
  postId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const res = strikeStagingPostPure(state, postId);
  if (!res.ok) return fail(res.error);
  log(state, `🚩 ${res.note}`);
  return { ok: true, state };
}

/** Read helper for the api layer: the standing posts, resolved. */
export function stagingPostsOf(state: GameState) {
  return stagingPostStateOf(state);
}

// ---------------------------------------------------------------------------
// GLEANING — expeditions to abandoned colonies (design/abandoned-colonies-world-map.md §3)
// ---------------------------------------------------------------------------

/** Begin a gleaning expedition to an abandoned colony. No battle — no defenders. */
export function beginGleaning(state: GameState, key: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const res = beginGleanRun(wm, key, now);
  if (!res.ok) return fail(res.error ?? "Could not begin gleaning.");
  const colony = wm.known[key]!;
  log(state, `⛏️ Gleaning expedition ${res.run!.id} out to ${colony.ownerName}'s colony — returns in 2 hours.`);
  return { ok: true, state };
}

/** Resolve a completed gleaning expedition: transfer loot to the player. */
export function resolveGleaning(state: GameState, runId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const res = resolveGleanRun(wm, runId, now);
  if (!res.ok) return fail(res.error ?? "Could not resolve gleaning.");
  
  const taken = res.lootTaken!;
  const colony = res.colony!;
  
  // Transfer to player resources
  const r = state.resources;
  // Alliance tithe (owner 2026-10-03): % of gleaned supplies auto-flows to shipyard.
  const myAllianceGlean = allianceOf(state, state.gameId ?? "");
  const titheRateGlean = myAllianceGlean?.titheRate ?? 0;
  const { tithed: tithedGlean, kept: keptGlean } = applyTithe(titheRateGlean, {
    supplies: taken.supplies,
    alloys: 0,
    raceMats: 0,
  });
  if (myAllianceGlean && tithedGlean.supplies > 0) {
    const syGlean = ensureShipyard(myAllianceGlean);
    const spGlean = ensureStockpile(syGlean);
    spGlean.supplies += tithedGlean.supplies;
  }
  r.supplies += keptGlean.supplies;
  r.embers += taken.embers;
  r.gas += taken.fuel; // fuel → gas (vehicle fuel)
  r.battery += taken.battery;
  r.medkit += taken.medkit;
  r.hazmat += taken.hazmat;
  r.shots += taken.shots;
  // mechkit/armorkit: map to existing resource types
  // (mechkit → skmech is a stretch; for now, bank them as supplies equivalent)
  // Actually, let's be honest: these are distinct items. For v1, add to supplies as "salvage value"
  const salvageValue = taken.mechkit + taken.armorkit;
  r.supplies += salvageValue;
  
  const total = lootTotal(taken);
  if (total > 0) {
    log(state, `⛏️ Gleaning expedition ${runId} returned from ${colony.ownerName}'s colony with ${taken.supplies} supplies, ${taken.embers} embers, and more.`);
  } else {
    log(state, `⛏️ Gleaning expedition ${runId} returned from ${colony.ownerName}'s colony — nothing left to take.`);
  }
  
  if (colony.status === "husk") {
    log(state, `💀 ${colony.ownerName}'s colony is now a husk — fully gleaned.`);
  }
  
  return { ok: true, state };
}

/** Hire the mercenary band camped at an abandoned colony. Costs supplies. */
export function hireGleanMercenaries(state: GameState, key: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  if (!colony) return fail("That colony isn't on your map.");
  if (colony.status !== "abandoned") return fail("Mercenaries only camp at abandoned colonies.");
  
  const band = colony.mercenaries ?? null;
  if (!band) return fail("No mercenary band at that colony — already hired or none deserted.");
  
  // Calculate hire cost (using the band's hireCost function)
  // For now, use a simple supplies cost based on band size
  // TODO: Import hireCost from war/troops and use proper calculation
  const bandSize = band.cohorts.reduce((n, c) => n + c.count, 0);
  const cost = bandSize * 10; // 10 supplies per troop (tunable)
  
  if (state.resources.supplies < cost) {
    return fail(`Hiring that band needs ${cost} supplies. You have ${Math.floor(state.resources.supplies)}.`);
  }
  
  state.resources.supplies -= cost;
  // TODO: Add troops to player's roster (needs TroopHome reference)
  // For now, just mark the band as hired and log
  colony.mercenaries = null;
  
  log(state, `⚔️ Hired ${bandSize} mercenaries from ${colony.ownerName}'s abandoned colony (${cost} supplies).`);
  
  // Check if now a husk
  const loot = colony.loot ?? EMPTY_LOOT;
  if (isHusk(loot, null)) {
    colony.status = "husk";
    log(state, `💀 ${colony.ownerName}'s colony is now a husk — fully gleaned.`);
  }
  
  return { ok: true, state };
}

// ---------------------------------------------------------------------------
// RAIDS — cross-server raiding parties (design/abandoned-colonies-world-map.md §§5,13; game/raids.ts)
// ---------------------------------------------------------------------------

/** All ships the player can put on a raid: personal scouts + alliance fleet. */
function raidableShips(state: GameState): { id: string; class: ShipClass; status: string; setStatus: (s: "ready" | "deployed") => void }[] {
  const out: { id: string; class: ShipClass; status: string; setStatus: (s: "ready" | "deployed") => void }[] = [];
  const psy = state.worldMap?.shipyard;
  if (psy) {
    for (const s of psy.ships) {
      out.push({ id: s.id, class: s.class, status: s.status, setStatus: (st) => { s.status = st; } });
    }
  }
  const alliance = allianceOf(state, myColonyId(state));
  if (alliance) {
    const sy = ensureShipyard(alliance);
    for (const s of sy.ships) {
      out.push({ id: s.id, class: s.class, status: s.status, setStatus: (st) => { s.status = st; } });
    }
  }
  return out;
}

function findRaid(state: GameState, raidId: string): RaidParty | undefined {
  return ensureWorldMap(state).raids.find((r) => r.id === raidId);
}

/** Claim a husk as a sub colony (owner 2026-10-03). Planet-locked, 24h setup. */
export function claimHusk(state: GameState, key: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const res = claimHuskPure(state, key, now);
  if (!res.ok) return { ok: false, error: res.error, state };
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  log(state, `🏚️ Claimed ${colony?.ownerName ?? "a husk"} as a sub colony — 24h setup. First come, first serve.`);
  return { ok: true, state };
}

/** Ship a 1,000-supply upkeep shipment to a sub colony (owner 2026-10-03).
 *  Since Nov 4 2026 the shipment lands in the sub colony's KITTY — the
 *  pool its upkeep draws from and its turrets eat from. */
export function shipSubColonySupplies(state: GameState, key: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const res = shipSubColonySuppliesPure(state, key, now);
  if (!res.ok) return { ok: false, error: res.error, state };
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  log(state, `🚚 Shipped 1,000 supplies to sub colony ${colony?.ownerName ?? key} — into its kitty (balance ${kittyBalance(colony).toLocaleString()}).`);
  return { ok: true, state };
}

/** PLANT A TURRET PACK ON A SUB COLONY'S OPEN GROUND (owner, Nov 4
 *  2026 — free placement: the commander picks the ground). The place
 *  gate (the 3C per-place ladder cap — placeTurretCapForLevel, 7 at
 *  the ladder's top — plus real ground in the tile) runs in
 *  subcolony-defense; the pack machine runs the rest (including the
 *  21 per-player ceiling). Both chairs call this one verb. */
export function deploySubColonyTurret(
  state: GameState,
  key: string,
  kind: string,
  groundPos: { x: number; z: number },
  chair: "bench" | "ground",
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  if (!colony) return fail("Colony not found.");
  if (colony.status !== "sub_colony" || !colony.subClaim) return fail("Not an active sub colony.");
  if (colony.subClaim.claimedBy !== (state.gameId ?? "")) return fail("Not your sub colony.");
  ensureSubColonySectionPure(state, key, now);
  const level = defenseSystemsLevelOf(state);
  const res = deployAtPlacePure(state.turretPacks!, level, {
    kind,
    spotId: subColonySpotIdPure(key),
    cap: placeTurretCapForLevel(level),
    placeLabel: "Sub colony",
    groundPos,
    chair,
  }, now);
  if (!res.ok) return fail(res.error ?? "The deployment was refused.");
  if (res.note) log(state, `🛠️ ${res.note}`);
  return { ok: true, state };
}

/** MOVE A STANDING TURRET ON THE GROUND (owner, Nov 4 2026 — the
 *  handling verb set): dismantle to its pack and replant at the new
 *  ground in one order (the ground itself does it in two taps — the
 *  turret card's dismantle, the build panel's plant). The record's
 *  spotId never changes: a beachhead gun keeps feeding from its own
 *  bunker's depot (section feed is LAW), a sub colony gun from its
 *  kitty, a colony-section gun from home. The build clock restarts. */
export function moveGroundTurret(
  state: GameState,
  turretId: string,
  groundPos: { x: number; z: number },
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTurretPacks(state, now);
  const standing = state.turretPacks!.fielded.find((t) => t.id === turretId);
  if (!standing) return fail("That turret is no longer standing — it may already be down.");
  const level = defenseSystemsLevelOf(state);
  // THE 3C LAW (Wave 5, Nov 9 2026): place caps are the Defense
  // Systems ladder read per place (placeTurretCapForLevel) — the flat
  // 7 constants are retired as gate inputs (they remain the ladder's
  // top value, exported for reads/tests).
  const { cap, label } = standing.spotId.startsWith("sub:")
    ? { cap: placeTurretCapForLevel(level), label: "Sub colony" }
    : standing.spotId === COLONY_SECTION_SPOT_ID
      ? { cap: placeTurretCapForLevel(level), label: "Colony section" }
      : { cap: Number.MAX_SAFE_INTEGER, label: "Bunker" }; // beachhead: the mount law is the bunker's own, not a place cap
  const res = moveFieldedTurretPure(state.turretPacks!, level, turretId, groundPos, cap, label, now);
  if (!res.ok) return fail(res.error ?? "The move was refused.");
  if (res.note) log(state, `🛠️ ${res.note}`);
  return { ok: true, state };
}

/** DRAW OUT troops from a sub colony to the main base (owner, Nov 4
 *  2026): the garrison stays at its sub colony until this verb — the
 *  only way home short of death, starvation, or seizure. */
export function drawOutSubColonyTroops(
  state: GameState,
  key: string,
  count: number,
  type: string | undefined,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (type !== undefined && !isTroopType(type)) return fail("Unknown troop type.");
  const res = drawOutSubColonyTroopsPure(state, key, count, type as TroopType | undefined, now);
  if (!res.ok) return fail(res.error ?? "The draw-out was refused.");
  const movedTotal = Object.values(res.moved ?? {}).reduce((a, b) => a + b, 0);
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  log(state, `⚔️ Drew out ${movedTotal} troops from sub colony ${colony?.ownerName ?? key} to the main base.`);
  return { ok: true, state };
}

/** Muster troops at an active sub colony (owner 2026-10-03): troops only,
 *  owner's research level, 2x build speed. */
export function musterSubColonyTroops(state: GameState, key: string, type: string, count: number, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const res = enqueueSubColonyMusterPure(state, key, type, count, now);
  if (!res.ok) return { ok: false, error: res.error, state };
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  log(state, `⚔️ Mustering ${count} ${type} at sub colony ${colony?.ownerName ?? key} — 2x speed.`);
  return { ok: true, state };
}

/** Mailbox: mark one message read (owner 2026-10-03). */
export function markMailRead(state: GameState, mailId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!markRead(state, mailId)) return { ok: false, error: "Message not found.", state };
  return { ok: true, state };
}

/** Mailbox: mark all messages read (owner 2026-10-03). */
export function markAllMailRead(state: GameState, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  markAllRead(state);
  return { ok: true, state };
}

/** Mailbox: delete a message (owner 2026-10-03). */
export function deleteMailMsg(state: GameState, mailId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!deleteMail(state, mailId)) return { ok: false, error: "Message not found.", state };
  return { ok: true, state };
}

/** Mailbox: save / unsave a message (Nov 23 2026 — the Bulge Room mail
 *  law: a saved message NEVER purges when the cap bites). The flag lives
 *  on the message record (game/mailbox.ts setMailSaved), so it persists
 *  with the save exactly like read/delete — this wrapper is what makes
 *  the sheet's toggle survive a state refetch. */
export function toggleMailSaved(state: GameState, mailId: string, saved: boolean, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!setMailSaved(state, mailId, saved)) return { ok: false, error: "Message not found.", state };
  return { ok: true, state };
}

/** Form a raiding party (leader = you). */
export function createRaid(state: GameState, now = Date.now()): { ok: boolean; error?: string; state: GameState; raidId?: string } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const raid = createRaidParty(myColonyId(state), state.playerName, wm.seq);
  wm.seq += 1;
  wm.raids.push(raid);
  log(state, `⚔️ Raid party ${raid.id} forming — max 5. Pick a target on the world map, load ships and troops.`);
  return { ok: true, state, raidId: raid.id };
}

/** GLEANING target judgement (owner Nov 13 2026) — the mirror of the
 *  raid rule, judged on INTEL ONLY (fog law): the colony must be in
 *  the player's own known book, dead (abandoned), and the last look
 *  (lootObserved) must promise something worth the flight. The husk's
 *  authoritative loot is NEVER consulted here — if forming judged by
 *  truth, no gleaner could ever arrive at a picked-clean husk, and
 *  the staleness race would be a lie. Returns the refusal line, or
 *  null when the husk can be gleaned. */
function gleanTargetBlock(colony: KnownColony | undefined): string | null {
  if (!colony) return "That colony isn't on your map — scout it first.";
  if (colony.status === "active") return "That colony is still active — gleaning is for abandoned colonies only.";
  if (colony.status === "husk") return "That colony is a husk — already fully gleaned.";
  if (colony.status === "sub_colony") return "That's a living sub colony — gleaning is for dead ground.";
  if (colony.status !== "abandoned") return "That colony is still being founded — nothing to glean.";
  const observed: ColonyLoot = colony.lootObserved ?? EMPTY_LOOT;
  if (lootTotal(observed) <= 0) return "Your last look says nothing's left at that husk — a fresh probe would tell more.";
  return null;
}

/** Field a GLEANING party bound for a husk (owner Nov 13 2026:
 *  gleaning rides the raid machinery — the explore card's Yes lands
 *  here). The party is born targeted, with the intel snapshot it
 *  sails on; ships, troops and cargo load through the standing raid
 *  verbs, and it launches through launchRaid like any party. */
export function createGleanParty(state: GameState, key: string, now = Date.now()): { ok: boolean; error?: string; state: GameState; raidId?: string } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  const block = gleanTargetBlock(colony);
  if (block) return fail(block);
  const raid = createRaidParty(myColonyId(state), state.playerName, wm.seq);
  wm.seq += 1;
  raid.purpose = "glean";
  const res = setRaidTargetPure(raid, colony!.serverId, colony!.id, colony!.ownerName);
  if (!res.ok) return fail(res.error ?? "Could not set the target.");
  raid.observedLoot = { ...(colony!.lootObserved ?? EMPTY_LOOT) };
  wm.raids.push(raid);
  log(state, `🧹 Gleaning party ${raid.id} forming — bound for ${colony!.ownerName}'s husk on ${colony!.serverId}. Load ships and troops.`);
  return { ok: true, state, raidId: raid.id };
}

/** Join a raid party via invite code (multiplayer). The joiner must be on the
 *  same world as the raid leader (parties are per-world; cross-server raiding
 *  is the raid itself, not the party). */
export function joinRaidByCode(
  state: GameState,
  inviteCode: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; raidId?: string } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const code = (inviteCode || "").trim().toUpperCase();
  if (!code) return fail("Enter the raid's invite code.");
  const raid = wm.raids.find((r) => r.inviteCode === code);
  if (!raid) return fail("No raid party found with that code — check with the leader.");
  const me = myColonyId(state);
  const res = joinRaidPartyPure(raid, me, state.playerName);
  if (!res.ok) return { ok: false, error: res.error, state };
  log(state, `⚔️ Joined ${raid.id} (${raid.leaderName}'s party) — ${raid.memberIds.length}/${RAID_MAX_MEMBERS} raiders.`);
  // MILESTONE (Nov 6 2026): a rally joined — joinRaidPartyPure refused
  // any second join above, so this line runs exactly once per party.
  noteMilestoneEvent(state, "ralliesJoined");
  return { ok: true, state, raidId: raid.id };
}

/** Point a preparing raid at a known active colony. */
export function setRaidTarget(state: GameState, raidId: string, key: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const wm = ensureWorldMap(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const colony = wm.known[key];
  if (!colony) return fail("That colony isn't on your map — scout it first.");
  // GLEANING (owner Nov 13 2026): a glean party's target is judged on
  // INTEL, the mirror of the raid rule below — dead ground only, and
  // the last look must promise something. Retargeting re-snapshots
  // the intel the party sails on.
  if (raid.purpose === "glean") {
    const block = gleanTargetBlock(colony);
    if (block) return fail(block);
    const res = setRaidTargetPure(raid, colony.serverId, colony.id, colony.ownerName);
    if (!res.ok) return fail(res.error ?? "Could not set the target.");
    raid.observedLoot = { ...(colony.lootObserved ?? EMPTY_LOOT) };
    log(state, `🧹 ${raid.id} now bound for ${colony.ownerName}'s husk on ${colony.serverId}.`);
    return { ok: true, state };
  }
  // SUB COLONY (owner 2026-10-03): rivals can raid sub colonies — a decisive
  // win seizes them. You can't raid your own.
  const isRivalSub = colony.status === "sub_colony" && colony.subClaim?.claimedBy !== (state.gameId ?? "");
  if (colony.status !== "active" && !isRivalSub) {
    if (colony.status === "sub_colony") return fail("That's YOUR sub colony — you can't raid yourself.");
    return fail("Raids hit ACTIVE colonies. That one's " + colony.status + " — glean it instead.");
  }
  // DIPLOMACY — THE PACT GATE (owner Nov 8 2026): an ALIGNED colony
  // cannot be targeted, full stop. The pact is judged on the target's
  // own world — the raid jumps THERE, so that world's book speaks.
  // A sub colony answers for its claimer: the pact is with the
  // commander, not with the plot of ground.
  const counterpartId = colony.status === "sub_colony" ? (colony.subClaim?.claimedBy ?? colony.id) : colony.id;
  const counterpartName = colony.status === "sub_colony" ? (colony.subClaim?.claimedByName ?? colony.ownerName) : colony.ownerName;
  const pact = alignedRefusal(state, colony.serverId, counterpartId, counterpartName);
  if (pact) return fail(pact);
  const res = setRaidTargetPure(raid, colony.serverId, colony.id, colony.ownerName);
  if (!res.ok) return fail(res.error ?? "Could not set the target.");
  log(state, `🎯 ${raid.id} targeting ${colony.ownerName}'s colony on ${colony.serverId}.`);
  return { ok: true, state };
}

/** Clear a preparing raid's target (owner 2026-10-04: every action needs a
 *  visible button — a set target must be clearable/changeable). */
export function clearRaidTarget(state: GameState, raidId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const res = clearRaidTargetPure(raid);
  if (!res.ok) return fail(res.error ?? "Could not clear the target.");
  if (raid.purpose === "glean") raid.observedLoot = undefined;
  log(state, `🎯 ${raid.id} target cleared — pick a colony on the map.`);
  return { ok: true, state };
}

/** Assign ready jump ships to a preparing raid. The list REPLACES the
 *  current assignment wholesale — the panel's one-act tap (owner report
 *  Nov 13 2026) sends the full new list on every tap. An EMPTY list is
 *  the unassign-all act: the party stands down its ships (loads already
 *  committed stay with the party — they are the party's, not the
 *  hulls'; the launch blocker names the missing ships). */
export function assignRaidShips(state: GameState, raidId: string, shipIds: string[], now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  if (raid.status !== "preparing") return fail("Ships lock when the raid launches.");
  if (shipIds.length === 0) {
    raid.shipIds = [];
    raid.shipClasses = [];
    log(state, `🚀 ${raid.id}: all ships stood down.`);
    return { ok: true, state };
  }
  const fleet = raidableShips(state);
  const picked: { id: string; class: ShipClass }[] = [];
  for (const id of shipIds) {
    const s = fleet.find((f) => f.id === id);
    if (!s) return fail("Ship not found in your fleet.");
    if (s.status !== "ready") return fail("That ship isn't ready — it's building, deployed, or stranded.");
    if (picked.some((p) => p.id === id)) return fail("Ship assigned twice.");
    picked.push({ id: s.id, class: s.class });
  }
  raid.shipIds = picked.map((p) => p.id);
  raid.shipClasses = picked.map((p) => p.class);
  log(state, `🚀 ${raid.id}: ${picked.length} ship${picked.length === 1 ? "" : "s"} assigned.`);
  return { ok: true, state };
}

/** Load troops onto the raid's ships (moves them OUT of the home roster). */
export function loadRaidTroops(state: GameState, raidId: string, type: TroopType, count: number, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTroops(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const n = Math.trunc(count);
  if (!(n > 0)) return fail("Load at least one troop.");
  const roster = state.troops!.home.roster;
  const have = roster.cohorts.filter((c) => c.type === type).reduce((a, c) => a + c.count, 0);
  if (have < n) return fail(`You only have ${have} ${type} mustered.`);
  const res = commitRaidTroopsPure(raid, myColonyId(state), type, n);
  if (!res.ok) return fail(res.error ?? "Could not load troops.");
  removeTroopsNewestFirst(roster, n, type);
  log(state, `⚔️ ${raid.id}: ${n} ${type} loaded. What you carry is all you have.`);
  return { ok: true, state };
}

/** Load supplies onto the raid (owner 2026-10-03): for hiring deserters,
 *  field expenses. Supplies move OUT of home stockpile — what you carry
 *  is all you have. */
export function loadRaidSupplies(state: GameState, raidId: string, amount: number, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  if (raid.status !== "preparing") return fail("Supplies lock when the raid launches.");
  const n = Math.trunc(amount);
  if (!(n > 0)) return fail("Load at least 1 supply.");
  if (state.resources.supplies < n) return fail(`You only have ${Math.floor(state.resources.supplies)} supplies.`);
  // Cargo check: supplies take cargo space (1 supply = 1 cargo), and
  // chipsets riding aboard share the same hold (Nov 13 2026).
  const cargoUsed = raidTroopCapacity(raid) + (raid.supplies ?? 0) + (raid.chipsets ?? 0);
  const cargoMax = raidLootCapacity(raid);
  if (cargoUsed + n > cargoMax) return fail(`Not enough cargo space. ${cargoMax - cargoUsed} free.`);
  state.resources.supplies -= n;
  raid.supplies = (raid.supplies ?? 0) + n;
  log(state, `📦 ${raid.id}: ${n} supplies loaded. For deserters, emergencies, the unknown.`);
  return { ok: true, state };
}

/** Load chipsets onto the raid (owner report Nov 13 2026 — "I can't
 *  carry chips": the colony's chipset stock had no door onto a raid).
 *  Mirrors loadRaidSupplies exactly: chipsets move OUT of the colony's
 *  stock and ride as plain cargo under the Loot Rule — what you carry
 *  is at risk like any cargo. One chipset = one cargo space, in the
 *  same hold arithmetic as supplies. */
export function loadRaidChipsets(state: GameState, raidId: string, amount: number, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  if (raid.status !== "preparing") return fail("Chipsets lock when the raid launches.");
  const n = Math.trunc(amount);
  if (!(n > 0)) return fail("Load at least 1 chipset.");
  const have = Math.floor(state.resources.chipsets ?? 0);
  if (have < n) return fail(`You only have ${have} chipsets.`);
  const cargoUsed = raidTroopCapacity(raid) + (raid.supplies ?? 0) + (raid.chipsets ?? 0);
  const cargoMax = raidLootCapacity(raid);
  if (cargoUsed + n > cargoMax) return fail(`Not enough cargo space. ${cargoMax - cargoUsed} free.`);
  state.resources.chipsets = have - n;
  raid.chipsets = (raid.chipsets ?? 0) + n;
  log(state, `💾 ${raid.id}: ${n} chipsets loaded. They ride as cargo — what you carry is all you have.`);
  return { ok: true, state };
}

/** Unload chipsets back into the colony's stock (preparing only). */
export function unloadRaidChipsets(state: GameState, raidId: string, amount: number, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  if (raid.status !== "preparing") return fail("Chipsets lock when the raid launches.");
  const n = Math.trunc(amount);
  if (!(n > 0)) return fail("Unload at least 1 chipset.");
  const carried = raid.chipsets ?? 0;
  if (carried < n) return fail(`Only ${carried} chipsets aboard.`);
  raid.chipsets = carried - n;
  state.resources.chipsets = Math.floor(state.resources.chipsets ?? 0) + n;
  log(state, `💾 ${raid.id}: ${n} chipsets unloaded back to the colony.`);
  return { ok: true, state };
}

/** Launch the raid: pay the jump charge, ships deploy, party goes in_transit. */
export function launchRaid(state: GameState, raidId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const blocker = raidLaunchBlocker(raid);
  if (blocker) return fail(blocker);
  // DIPLOMACY — THE PACT GATE, AT THE JUMP (owner Nov 8 2026): a
  // target set before a pact was written is still a pact at launch.
  // The book is re-read here, on the target's world, every time —
  // and a sub colony still answers for its claimer, exactly as it
  // did when the target was set. GLEANING skips the gate: a husk has
  // no living counterpart to hold a pact with.
  if (raid.purpose !== "glean" && raid.targetColonyId) {
    let counterpartId = raid.targetColonyId;
    let counterpartName = raid.targetOwnerName;
    const known = ensureWorldMap(state, now).known[`${raid.targetServerId}:${raid.targetColonyId}`];
    if (known?.status === "sub_colony" && known.subClaim?.claimedBy) {
      counterpartId = known.subClaim.claimedBy;
      counterpartName = known.subClaim.claimedByName ?? counterpartName;
    }
    const pact = alignedRefusal(state, raid.targetServerId, counterpartId, counterpartName);
    if (pact) return fail(pact);
  }
  const charge = raidJumpCharge(raid);
  if (state.resources.gas < charge.fuel) {
    return fail(`The jump needs ${charge.fuel} fuel. You have ${Math.floor(state.resources.gas)}.`);
  }
  if (state.resources.supplies < charge.supplies) {
    return fail(`The jump needs ${charge.supplies} supplies. You have ${Math.floor(state.resources.supplies)}.`);
  }
  // Mark ships deployed
  const fleet = raidableShips(state);
  for (const id of raid.shipIds) {
    const s = fleet.find((f) => f.id === id);
    if (!s || s.status !== "ready") return fail("A assigned ship isn't ready anymore — reassign.");
  }
  state.resources.gas -= charge.fuel;
  state.resources.supplies -= charge.supplies;
  for (const id of raid.shipIds) fleet.find((f) => f.id === id)!.setStatus("deployed");
  raid.status = "in_transit";
  raid.departedAt = now;
  raid.landsAt = now + RAID_TRAVEL_OUT_MS;
  if (raid.purpose === "glean") {
    // GLEANING (owner Nov 13 2026): nobody home, nobody to warn, and
    // a salvage run is not a raid for the milestone ladders.
    log(state, `🧹 ${raid.id} JUMPED for ${raid.targetOwnerName}'s husk — touchdown in ~${Math.round(RAID_TRAVEL_OUT_MS / 60_000)} minutes. Nobody home to warn.`);
  } else {
    log(state, `🚀 ${raid.id} JUMPED for ${raid.targetOwnerName}'s colony — touchdown in ~${Math.round(RAID_TRAVEL_OUT_MS / 60_000)} minutes. The defender will be warned.`);
    // MILESTONE (Nov 6 2026): an interplanetary raid launched — the
    // status flip above is the exactly-once point (a raid jumps once).
    noteMilestoneEvent(state, "raidsLaunched");
  }
  return { ok: true, state };
}

/** Commit the player's tactical deployment after touchdown (owner 2026-10-03).
 *  The battle resolves on the next advanceRaids tick. */
export function deployRaid(
  state: GameState,
  raidId: string,
  deployment: Partial<Record<ManeuverVector, Partial<Record<TroopType, number>>>>,
  shipsHoldOrbit: boolean,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const res = deployRaidTroops(raid, deployment, shipsHoldOrbit);
  if (!res.ok) return fail(res.error ?? "Deployment failed.");
  log(state, `⚔️ ${raid.id} DEPLOYED — troops committed to their vectors. The battle begins.`);
  return { ok: true, state };
}

// ---------------------------------------------------------------------------
// FORMATIONS — raid loadouts, exploration loadouts, response teams
// (owner 2026-10-04: "don't be afraid to make pages").
// A formation is a pre-built battle group ready to roll: ships reserved,
// troops loaded, supplies staged, hero leader assigned.
// ---------------------------------------------------------------------------

/** Additive init — old saves get an empty formations roster, never a wipe. */
export function ensureFormations(state: GameState): { formations: Formation[]; seq: number } {
  const s = state as unknown as { formations?: { formations: Formation[]; seq: number } };
  if (!s.formations || !Array.isArray(s.formations.formations)) {
    s.formations = emptyFormationsState();
  }
  // NAME HEAL (Hans, Nov 24 2026 — the call-in confusion): a formation
  // never stands nameless, and no two stand alike. The create verb has
  // always refused a blank name, but scarred/legacy records can carry
  // one, and duplicate names were always allowed — in a call-in list
  // the twins read as one formation stacked on itself. Heal at the
  // ensure, the scar family's pattern: blank → "Formation <seq>";
  // a name already standing → the next free number, in filed order.
  // Idempotent: once every name stands distinct, this changes nothing.
  const seen = new Set<string>();
  for (const f of s.formations.formations) {
    const clean = (f.name ?? "").trim();
    const base = clean || `Formation ${f.seq ?? 0}`;
    f.name = seen.has(base) ? distinctFormationName([...seen].map((name) => ({ name })), base) : base;
    seen.add(f.name);
  }
  return s.formations;
}

// WAR ROOM (owner 2026-10-06) — the commander's battle-formation library.
// Locked-down formations are the only ones selectable on deploy.

// STANDING SQUADS (owner 2026-10-22) — the five buses' custom names and
// Barracks-assigned compositions (war/squads.ts). The Barracks is where
// a squad is renamed and rebuilt; the book is what the deploy reads.

/** Additive init — old saves get the empty book, never a wipe. */
export function ensureSquads(state: GameState): import("./war/squads").SquadBook {
  const s = state as unknown as { squads?: import("./war/squads").SquadBook };
  s.squads = sanitizeSquadBook(s.squads);
  return s.squads;
}

/** Rename a standing squad ("" clears to the default label). */
export function renameSquad(
  state: GameState,
  vector: import("./war/war-types").ManeuverVector,
  name: string,
): { ok: boolean; error?: string; state?: GameState } {
  const r = renameSquadInBook(ensureSquads(state), vector, name);
  if (!r.ok) return { ok: false, error: r.error };
  state.squads = r.book;
  return { ok: true, state };
}

/** Replace a standing squad's assigned composition — validated jointly
 *  against the real roster (no soldier rides two buses, no conjuring). */
export function setSquadComposition(
  state: GameState,
  vector: import("./war/war-types").ManeuverVector,
  picks: import("./war/deploy-loadout").DeploymentPick[],
): { ok: boolean; error?: string; state?: GameState } {
  const roster = state.troops?.home.roster ?? emptyRoster();
  const r = setSquadPicksInBook(ensureSquads(state), vector, picks, roster);
  if (!r.ok) return { ok: false, error: r.error };
  state.squads = r.book;
  return { ok: true, state };
}

/** SQUAD PRESETS (owner 2026-11-26) — the preset family's squad door:
 *  save / apply / delete / rename a standing squad WITH its module
 *  (war/squad-presets.ts judges the whole; a refusal moves nothing). */
export function squadPreset(
  state: GameState,
  change: SquadPresetChange,
): { ok: boolean; error?: string; ledger?: import("./vehicle-loadouts").LedgerLine[]; state?: GameState } {
  ensureSquadPresets(state);
  const roster = state.troops?.home.roster ?? emptyRoster();
  const r = applySquadPresetChange(state, ensureSquads(state), change, roster);
  if (!r.ok) return { ok: false, error: r.error, ledger: r.ledger };
  if (r.book) state.squads = r.book;
  return { ok: true, state };
}

// THE BARRACKS HERO (owner revision 2026-10-22) — the standalone
// instructor system is thrown out; a HERO holds the Barracks instead:
// the military training arm, with dominance over the formations and
// the War Room. His training experience accrues from the arm's work —
// troops mustered (wired in advance() above), formations made
// (createFormation / saveFormationPlan below, War Room saves in
// api.ts), and Arena practice run with him as the Escort
// (recordBarracksPractice below). At the Dream bar he can put Dream
// Squads together (the gate itself lives in war/barracks-hero.ts).

/** Additive init — old saves get an empty Barracks record, never a
 *  wipe. MERGE MIGRATION (2026-10-22): a pre-merge record carried the
 *  holder in its own slot; the holder now lives in the ONE assignment
 *  system, so a legacy holder is folded into the "barracks" escort
 *  assignment on first touch (only when that post stands empty —
 *  the unified record always wins). */
export function ensureBarracksHero(state: GameState): import("./war/barracks-hero").BarracksHeroState {
  const s = state as unknown as { barracksHero?: import("./war/barracks-hero").BarracksHeroState };
  const legacy = legacyBarracksHolder(s.barracksHero);
  s.barracksHero = sanitizeBarracksHero(s.barracksHero);
  if (legacy && !state.escortAssignments?.barracks) {
    state.escortAssignments = { ...(state.escortAssignments ?? {}), barracks: legacy };
  }
  return s.barracksHero;
}

/** The heroes a player can post to the Barracks: the escort system's
 *  earned roster (prologue + earned, the fallen hold no post) — the
 *  same pool every field draws from, now that the Barracks is one. */
export function barracksHeroCandidates(state: GameState): { id: string; name: string }[] {
  return escortCandidates(state).map((c) => ({ id: c.id, name: c.name }));
}

function barracksHeroName(state: GameState, heroId: string): string {
  return barracksHeroCandidates(state).find((h) => h.id === heroId)?.name ?? "the hero";
}

/** Assign a hero to the Barracks (or clear the post, heroId null) —
 *  through the ONE assignment system (escort.ts): the Barracks is a
 *  field, the write is assignFieldHero, and taking this post clears
 *  the hero's old field like any other. Sticky: he holds the post
 *  until the player changes it. Only the player's own earned heroes
 *  can hold it — heroes are earned, never conjured. */
export function assignBarracksHero(
  state: GameState,
  heroId: string | null,
): { ok: boolean; error?: string; state?: GameState } {
  ensureBarracksHero(state);
  if (heroId !== null && !barracksHeroCandidates(state).some((h) => h.id === heroId)) {
    return { ok: false, error: "That hero isn't yours — the Barracks goes to one of your own heroes." };
  }
  const res = assignFieldHero(state, "barracks", heroId);
  if (!res.ok) return { ok: false, error: res.error };
  if (heroId) {
    log(state, `🎖 ${barracksHeroName(state, heroId)} takes the Barracks — the training arm, the formations, and the War Room answer to ${barracksHeroName(state, heroId)}.`);
  }
  return { ok: true, state };
}

/**
 * Accrue training experience for the hero holding the Barracks from
 * one piece of training-arm work (internal + api.ts's War Room save).
 * No hero posted → nothing accrues (the work still happened; nobody
 * was standing there to learn from it). The Dream-bar crossing is
 * announced ONCE, in the colony log, at the moment it happens.
 */
export function accrueBarracksTrainingXp(
  state: GameState,
  kind: BarracksWorkKind,
  count = 1,
): { gained: number; total: number } {
  ensureBarracksHero(state);
  const r = accrueBarracksTraining(state, kind, count);
  const holder = barracksHolderId(state);
  if (r.crossedDreamBar && holder) {
    log(state, `🌟 ${barracksHeroName(state, holder)} can now put Dream Squads together — ${r.total} training experience at the Barracks.`);
  }
  return { gained: r.gained, total: r.total };
}

/** Whether the Barracks hero currently satisfies the Dream gate's
 *  hero half (posted AND at the bar) — the scene builder's question. */
export function barracksDreamGateOk(state: GameState): boolean {
  ensureBarracksHero(state);
  return barracksDreamReady(state);
}

/** The Barracks hero's training experience (0 with the post empty). */
export function barracksTrainXp(state: GameState): number {
  ensureBarracksHero(state);
  return currentTrainXp(state);
}

/**
 * Record one Arena practice run escorted by the Barracks hero
 * (training-arm work #3). Practice launches are client-side scene
 * builds with no other server event, so the Arena reports the run
 * through this door — the accrual itself is server-side and real.
 * With no hero posted the run still counts as a run; it seasons nobody.
 */
export function recordBarracksPractice(
  state: GameState,
): { ok: boolean; error?: string; state?: GameState; gained: number; total: number } {
  const r = accrueBarracksTrainingXp(state, "practice", 1);
  return { ok: true, state, gained: r.gained, total: r.total };
}

// ============================================================================
// THE SAMITRA SANCTUARY (owner 2026-10-22) — the game's hospital
// (war/sanctuary.ts): a keeper hero posted over the house, its own
// four-line research tree, a ledgered capacity, and heal jobs that
// return the wounded WHOLE. The doors here mirror the Barracks hero's.

/** Additive init — old saves get an empty Sanctuary, never a wipe.
 *  MERGE MIGRATION (2026-10-22): a pre-merge record carried the
 *  keeper in its own slot; the keeper now lives in the ONE assignment
 *  system, so a legacy keeper is folded into the "sanctuary" escort
 *  assignment on first touch (only when that post stands empty —
 *  the unified record always wins). Mirrors ensureBarracksHero. */
export function ensureSanctuary(state: GameState): SanctuaryState {
  const s = state as unknown as { sanctuary?: SanctuaryState };
  const legacy = legacySanctuaryKeeper(s.sanctuary);
  s.sanctuary = sanitizeSanctuary(s.sanctuary);
  if (legacy && !state.escortAssignments?.sanctuary) {
    state.escortAssignments = { ...(state.escortAssignments ?? {}), sanctuary: legacy };
  }
  return s.sanctuary;
}

/** The heroes a player can post as the Sanctuary's keeper: the escort
 *  system's earned roster (prologue + earned, the fallen hold no
 *  post) — the same pool every field draws from, now that the
 *  Sanctuary is one. */
export function sanctuaryKeeperCandidates(state: GameState): { id: string; name: string }[] {
  return escortCandidates(state).map((c) => ({ id: c.id, name: c.name }));
}

function sanctuaryKeeperName(state: GameState, heroId: string): string {
  return sanctuaryKeeperCandidates(state).find((h) => h.id === heroId)?.name ?? "the hero";
}

/** Post a hero as the Sanctuary's keeper (or clear the post) —
 *  through the ONE assignment system (escort.ts): the Sanctuary is a
 *  field, the write is assignFieldHero, and taking this post clears
 *  the hero's old field like any other. Sticky: he holds it until
 *  the player changes it. */
export function assignSanctuaryKeeper(
  state: GameState,
  heroId: string | null,
): { ok: boolean; error?: string; state?: GameState } {
  ensureSanctuary(state);
  const res = assignFieldHero(state, "sanctuary", heroId);
  if (!res.ok) {
    return {
      ok: false,
      error:
        res.error === "That hero is not among your earned heroes."
          ? "That hero isn't yours — the Sanctuary goes to one of your own heroes."
          : (res.error ?? "Couldn't post that keeper."),
    };
  }
  if (heroId) {
    log(state, `🏥 ${sanctuaryKeeperName(state, heroId)} takes the Samitra Sanctuary — the wounded answer to ${sanctuaryKeeperName(state, heroId)} now.`);
  }
  return { ok: true, state };
}

/** The current keeper's locked-in experience (0 with the post empty). */
export function sanctuaryKeeperXp(state: GameState): number {
  ensureSanctuary(state);
  return currentKeeperXp(state);
}

/**
 * Admit wounded from one cohort under the Sanctuary's roof. The
 * Ledger Rule is served by the caller (hold/cost/remains shown on
 * the page from the same pure pricing the module charges by); the
 * charge itself lands here, at admission, exactly once.
 */
export function admitSanctuaryPatients(
  state: GameState,
  cohortId: string,
  count: number,
  now = Date.now(),
): { ok: boolean; error?: string; state?: GameState; costSupplies?: number } {
  advance(state, now);
  const s = ensureSanctuary(state);
  if (!state.troops?.home?.roster) return { ok: false, error: "No garrison yet — found the colony first." };
  const r = admitPatients(state, state.troops.home.roster, state.resources, cohortId, count, now);
  if (!r.ok) return { ok: false, error: r.error ?? "Couldn't admit them." };
  if (r.job) {
    log(state, `🏥 ${r.job.count} wounded ${troopLabel(r.job.type)}${r.job.count === 1 ? "" : "s"} admitted to the Samitra Sanctuary (${r.job.costSupplies} supplies). ${patientsIn(s)} of ${sanctuaryCapacity(state)} beds taken.`);
  }
  return { ok: true, state, costSupplies: r.costSupplies };
}

/**
 * Begin the next step of the Sanctuary's own research tree. Codices
 * are checked and deducted here (the Lab's discipline); the house
 * runs ONE study at a time.
 */
export function startSanctuaryResearch(
  state: GameState,
  lineId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state?: GameState } {
  advance(state, now);
  const s = ensureSanctuary(state);
  const step = nextResearchStep(s, lineId);
  if (!step) {
    const r = startSanctuaryResearchInState(s, lineId, now);
    return { ok: false, error: r.error ?? "That line can't be studied further." };
  }
  if (s.researchJob) {
    const r = startSanctuaryResearchInState(s, lineId, now);
    return { ok: false, error: r.error ?? "The Hall is already studying." };
  }
  if (state.codices < step.codicesCost) {
    return { ok: false, error: `That study needs ${step.codicesCost} 📜 Codices. You have ${state.codices}.` };
  }
  state.codices -= step.codicesCost;
  const r = startSanctuaryResearchInState(s, lineId, now);
  if (!r.ok) {
    state.codices += step.codicesCost; // refund — the study never began
    return { ok: false, error: r.error ?? "Couldn't begin that study." };
  }
  return { ok: true, state };
}

/** The per-troop Ledger price at the house's current research — the
 *  same number admitPatients charges (one pricing source). */
export function sanctuaryHealQuote(state: GameState, rank: number): number {
  ensureSanctuary(state);
  return healCostPerTroop(state, rank);
}

/** advance()'s Sanctuary pass: complete due research and heal jobs,
 *  announcing both in the colony log. Idempotent (resolveSanctuary
 *  consumes what it completes). */
export function resolveSanctuaryInAdvance(state: GameState, now: number): void {
  const s = ensureSanctuary(state);
  if (!state.troops?.home?.roster) return;
  if (s.jobs.length === 0 && !s.researchJob) return;
  const r = resolveSanctuary(state, state.troops.home.roster, now);
  if (r.researchDone) {
    // Re-read: resolveSanctuary works on the record it writes back.
    const after = ensureSanctuary(state);
    log(state, `🏥 The Sanctuary's study completes — its ${r.researchDone} line now stands at level ${after.research[r.researchDone]}.`);
  }
  for (const h of r.healed) {
    log(state, `🏥 ${h.job.count} ${troopLabel(h.job.type)}${h.job.count === 1 ? "" : "s"} walk out of the Samitra Sanctuary whole.`);
  }
  const keeperId = sanctuaryKeeperId(state);
  if (r.keeperGained > 0 && keeperId) {
    log(state, `🩺 ${sanctuaryKeeperName(state, keeperId)} grows in the keeper's craft — ${r.keeperGained} experience from the healed.`);
  }
}

// ---------------------------------------------------------------------------
// BUILDING TIERS (design/building-tiers.md) — the colony houses' doors.
// The rules live in building-tiers.ts; these wrappers run the colony
// clock first (advance resolves any tier build already due) and
// chronicle the raise. Alliance houses go through war/alliances.ts.
// ---------------------------------------------------------------------------

/** Raise one of the colony's houses a tier (the Ledger price is
 *  charged in building-tiers.ts, exactly once). */
export function startBuildingTier(
  state: GameState,
  buildingId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; go?: "cradle" } {
  advance(state, now);
  if (!state.race) return fail("Found your colony first.");
  const id = buildingId as ColonyBuildingId;
  if (!["cradle", "lab", "barracks", "forge", "armory", "exploration", "logistics", "sanctuary", "arena", "probes"].includes(id)) {
    return fail("That isn't one of the colony's Halls.");
  }
  ensureBuildingTiers(state);
  const r = startTierBuildInState(state, id, now);
  if (!r.ok) return { ok: false, error: r.error ?? "That tier can't rise yet.", state, go: r.go };
  log(state, `🏛️ The ${BUILDING_NAMES[id]} begins its rise to Tier ${r.job!.toTier} — ${r.cost!.supplies} 📦 · ${r.cost!.warplate} Warplate · ${r.cost!.codices} 📜.`);
  return { ok: true, state };
}

/** Raise one of the BAND's houses a tier (Alliance Hall / Ship
 *  Factory). The payer is TIER_CONFIG.alliancePayer — the leader
 *  personally by the build order's ruling (flagged for the owner's
 *  pen, doc §18 Q5). */
export function startAllianceBuildingTier(
  state: GameState,
  buildingId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Found your colony first.");
  const id = buildingId as AllianceBuildingId;
  if (id !== "alliance-hall" && id !== "ship-factory") {
    return fail("That isn't one of the war band's Halls.");
  }
  ensureAlliances(state);
  const r = startAllianceTierBuild(state, id, now);
  if (!r.ok) return { ok: false, error: r.error ?? "That tier can't rise yet.", state };
  return { ok: true, state };
}

/** Additive init — old saves get an empty war room, never a wipe. */
export function ensureWarRoom(state: GameState): import("./war/playbook").WarRoomState {
  const s = state as unknown as { warRoom?: import("./war/playbook").WarRoomState };
  if (!s.warRoom || !Array.isArray(s.warRoom.formations)) {
    s.warRoom = emptyWarRoomState();
  }
  return s.warRoom;
}

function findFormation(state: GameState, formationId: string): Formation | undefined {
  return ensureFormations(state).formations.find((f) => f.id === formationId);
}

/** All heroes available as formation leaders (prologue heroes + leaders). */
export function formationLeaderRoster(state: GameState): { id: string; name: string; kind: "hero" | "leader" }[] {
  const out: { id: string; name: string; kind: "hero" | "leader" }[] = [];
  for (const h of state.prologue?.heroes ?? []) {
    out.push({ id: h.id, name: h.name, kind: "hero" });
  }
  for (const l of state.leaders ?? []) {
    out.push({ id: l.id, name: l.name, kind: "leader" });
  }
  return out;
}

/** True if the hero already leads a standby formation. */
function heroLeadingFormation(state: GameState, heroId: string, exceptId?: string): Formation | undefined {
  return ensureFormations(state).formations.find(
    (f) => f.heroId === heroId && f.status === "standby" && f.id !== exceptId,
  );
}

/** Create a formation. A formation is a DESIGN (Hans's correction,
 *  Nov 24 2026): NO leader and NO troops are required to create and
 *  save one — she stands saved, short, and says what she's short on.
 *  The leader gate stands at the field door (formationDeployBlocker
 *  via deployFormationAsRaid), never here. heroId "" = leaderless. */
export function createFormation(
  state: GameState,
  name: string,
  type: FormationType,
  heroId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; formationId?: string } {
  advance(state, now);
  let heroName = "";
  if (heroId) {
    const roster = formationLeaderRoster(state);
    const hero = roster.find((h) => h.id === heroId);
    if (!hero) {
      return fail("That hero isn't on your roster — pick a leader from your own heroes, or none for now.");
    }
    const busy = heroLeadingFormation(state, heroId);
    if (busy) {
      return fail(`${hero.name} already leads "${busy.name}" — one hero, one formation.`);
    }
    heroName = hero.name;
  }
  const fs = ensureFormations(state);
  const res = createFormationPure(name, type, heroId, heroName, fs.seq, now);
  if (!res.ok || !res.formation) return fail(res.error ?? "Could not create the formation.");
  fs.seq += 1;
  // Never a silent twin: a name already standing takes the next
  // free number (distinctFormationName — the waypoint discipline).
  res.formation.name = distinctFormationName(fs.formations, res.formation.name);
  fs.formations.push(res.formation);
  log(state, heroName
    ? `🛡️ Formation "${res.formation.name}" mustered under ${heroName}. Reserve ships and load troops — it's on standby.`
    : `🛡️ Formation "${res.formation.name}" mustered — no leader yet. She saves as designed; she doesn't go out until a leader stands over her.`);
  accrueBarracksTrainingXp(state, "formation", 1); // making formations seasons the Barracks hero
  return { ok: true, state, formationId: res.formation.id };
}

/** Set (or clear) a standby formation's leader. The leader is part
 *  of the design: the lock guards it like every other change, one
 *  hero leads one standby formation, and clearing ("" heroId) is
 *  the pick's undo. The field door reads the result. */
export function setFormationLeader(
  state: GameState,
  formationId: string,
  heroId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const fs = ensureFormations(state);
  const f = fs.formations.find((x) => x.id === formationId);
  if (!f) return fail("That formation is gone.");
  if (f.status !== "standby") return fail("That formation already deployed — her leader rides with her.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  if (!heroId) {
    f.heroId = "";
    f.heroName = "";
    log(state, `🎖 "${f.name}" stands leaderless for now — she saves as designed, and doesn't go out.`);
    return { ok: true, state };
  }
  const roster = formationLeaderRoster(state);
  const hero = roster.find((h) => h.id === heroId);
  if (!hero) return fail("That hero isn't on your roster.");
  const busy = heroLeadingFormation(state, heroId, f.id);
  if (busy) return fail(`${hero.name} already leads "${busy.name}" — one hero, one formation.`);
  f.heroId = hero.id;
  f.heroName = hero.name;
  log(state, `🎖 ${hero.name} takes the lead of "${f.name}" — the field door stands open to her now.`);
  return { ok: true, state };
}

/** Find a jump ship by id across personal + alliance fleets. */
function findFleetShip(state: GameState, shipId: string): { id: string; class: ShipClass; status: string; setStatus: (s: "ready" | "reserved" | "deployed") => void } | undefined {
  const out: { id: string; class: ShipClass; status: string; setStatus: (s: "ready" | "reserved" | "deployed") => void }[] = [];
  const psy = state.worldMap?.shipyard;
  if (psy) {
    for (const s of psy.ships) {
      out.push({ id: s.id, class: s.class, status: s.status, setStatus: (st) => { s.status = st; } });
    }
  }
  const alliance = allianceOf(state, myColonyId(state));
  if (alliance) {
    const sy = ensureShipyard(alliance);
    for (const s of sy.ships) {
      out.push({ id: s.id, class: s.class, status: s.status, setStatus: (st) => { s.status = st; } });
    }
  }
  return out.find((s) => s.id === shipId);
}

/** Reserve a ready jump ship into a standby formation. */
export function assignFormationShip(
  state: GameState,
  formationId: string,
  shipId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  const ship = findFleetShip(state, shipId);
  if (!ship) return fail("Ship not found in your fleet.");
  if (ship.status !== "ready") {
    return fail(
      ship.status === "reserved"
        ? "That ship is already reserved — release it from its formation first."
        : "That ship isn't ready — it's building, deployed, or stranded.",
    );
  }
  const res = assignFormationShipPure(f, ship.id, ship.class);
  if (!res.ok) return fail(res.error ?? "Could not reserve the ship.");
  ship.setStatus("reserved");
  log(state, `🚀 "${f.name}": ${ship.class} reserved and on standby.`);
  return { ok: true, state };
}

/** Release a ship from a formation: troops return home, ship goes ready. */
export function removeFormationShip(
  state: GameState,
  formationId: string,
  shipId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTroops(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  const res = removeFormationShipPure(f, shipId);
  if (!res.ok || !res.removed) return fail(res.error ?? "Could not release the ship.");
  // Troops on the ship return to the home roster.
  const roster = state.troops!.home.roster;
  for (const [t, c] of Object.entries(res.removed.troops) as [TroopType, number][]) {
    if ((c ?? 0) > 0) addCohort(roster, t, c!, now);
  }
  const ship = findFleetShip(state, shipId);
  if (ship) ship.setStatus("ready");
  log(state, `🚀 "${f.name}": ship released back to ready. Its troops stood down home.`);
  return { ok: true, state };
}

/** Load troops onto one of the formation's ships (moves them OUT of home). */
export function loadFormationTroops(
  state: GameState,
  formationId: string,
  shipId: string,
  type: TroopType,
  count: number,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTroops(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  const n = Math.trunc(count);
  if (!(n > 0)) return fail("Load at least one troop.");
  const roster = state.troops!.home.roster;
  const have = roster.cohorts.filter((c) => c.type === type).reduce((a, c) => a + c.count, 0);
  if (have < n) return fail(`You only have ${have} ${type} mustered at home.`);
  // THE BATTLE LEDGER (Amendment, Nov 24 2026): bodies whose weight a
  // standing battle has committed are out in the field — the garrison
  // draw (drawForce) already refuses to double-spend them, and this
  // verb now reads the same ledger (availableWeight), one truth.
  if (n * supplyWeight(type) > availableWeight(roster)) {
    return fail("Some of those troops are committed to a battle — they can't be double-spent.");
  }
  const res = loadFormationShipTroopsPure(f, shipId, type, n);
  if (!res.ok) return fail(res.error ?? "Could not load troops.");
  removeTroopsNewestFirst(roster, n, type);
  log(state, `⚔️ "${f.name}": ${n} ${type} loaded. What the formation carries is committed.`);
  return { ok: true, state };
}

/** Unload troops from a formation ship back to the home roster. */
export function unloadFormationTroops(
  state: GameState,
  formationId: string,
  shipId: string,
  type: TroopType,
  count: number,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTroops(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  const res = unloadFormationShipTroopsPure(f, shipId, type, count);
  if (!res.ok) return fail(res.error ?? "Could not unload troops.");
  const roster = state.troops!.home.roster;
  addCohort(roster, type, res.unloaded!, now);
  log(state, `⚔️ "${f.name}": ${res.unloaded} ${type} stood down home.`);
  return { ok: true, state };
}

/** Stage supplies with the formation (moves them OUT of home stockpile). */
export function stageFormationSupplies(
  state: GameState,
  formationId: string,
  amount: number,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  if (f.status !== "standby") return fail("That formation already deployed — no changes.");
  const n = Math.trunc(amount);
  if (!(n > 0)) return fail("Stage at least 1 supply.");
  if (state.resources.supplies < n) return fail(`You only have ${Math.floor(state.resources.supplies)} supplies.`);
  state.resources.supplies -= n;
  f.supplies += n;
  log(state, `📦 "${f.name}": ${n} supplies staged. For deserters, emergencies, the unknown.`);
  return { ok: true, state };
}

/** Return staged supplies to the home stockpile. */
export function unstageFormationSupplies(
  state: GameState,
  formationId: string,
  amount: number,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  if (f.status !== "standby") return fail("That formation already deployed — no changes.");
  const n = Math.trunc(amount);
  if (!(n > 0)) return fail("Return at least 1 supply.");
  const take = Math.min(f.supplies, n);
  if (take <= 0) return fail("No staged supplies to return.");
  f.supplies -= take;
  state.resources.supplies += take;
  log(state, `📦 "${f.name}": ${take} supplies returned to the stockpile.`);
  return { ok: true, state };
}

/** Delete a standby formation: ships go ready, troops and supplies go home. */
export function deleteFormation(
  state: GameState,
  formationId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  ensureTroops(state, now);
  const fs = ensureFormations(state);
  const i = fs.formations.findIndex((x) => x.id === formationId);
  if (i < 0) return fail("Formation not found.");
  const f = fs.formations[i];
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  if (f.status !== "standby") return fail("That formation already deployed — it's with its raid.");
  // Return everything.
  const roster = state.troops!.home.roster;
  for (const s of f.ships) {
    for (const [t, c] of Object.entries(s.troops) as [TroopType, number][]) {
      if ((c ?? 0) > 0) addCohort(roster, t, c!, now);
    }
    const ship = findFleetShip(state, s.shipId);
    if (ship) ship.setStatus("ready");
  }
  if (f.supplies > 0) state.resources.supplies += f.supplies;
  fs.formations.splice(i, 1);
  log(state, `🛡️ Formation "${f.name}" disbanded. Ships ready, troops and supplies home.`);
  return { ok: true, state };
}

/** Lock or unlock a formation (Hans, Nov 24 2026): the lock stands on
 *  the record and every verb above reads it through
 *  formationLockRefusal. Toggling is the one change a locked formation
 *  allows — unlocking is the undo, standing in the same room. Standby
 *  only: a deployed formation is with its raid, and it could never
 *  have marched locked (the deploy reads the lock too). */
export function setFormationLocked(
  state: GameState,
  formationId: string,
  locked: boolean,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  if (f.status !== "standby") return fail("That formation already deployed — it's with its raid.");
  f.locked = locked ? true : undefined;
  log(state, locked
    ? `🔒 Formation "${f.name}" locked down — she stands exactly as filed until unlocked.`
    : `🔓 Formation "${f.name}" unlocked — she can be changed again.`);
  return { ok: true, state };
}

/** Save a formation's Builder plan (owner 2026-10-19): the arrangement
 *  the player laid out on the field — placed groups, roles, entry
 *  timers — sanitized, then stored on the formation record. Nothing is
 *  judged here: anything can stand anywhere; the Builder shows survival
 *  and time-bought reads, it never refuses a layout. Standby formations
 *  only — a deployed formation's plan went with its raid. */
export function saveFormationPlan(
  state: GameState,
  formationId: string,
  plan: FormationPlan,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  if (f.status !== "standby") return fail("That formation already deployed — its plan went with its raid.");
  f.plan = sanitizeFormationPlan(plan, now);
  log(state, `🗺️ Formation "${f.name}" plan saved — ${f.plan.groups.length} group${f.plan.groups.length === 1 ? "" : "s"} laid out on the field.`);
  accrueBarracksTrainingXp(state, "formation", 1); // making formations seasons the Barracks hero
  return { ok: true, state };
}

/** Deploy a standby formation as a raid party: the raid is created
 *  pre-loaded with the formation's ships, troops, and supplies, led by the
 *  formation's hero. The player then picks a target on the world map and
 *  launches — the raid flow takes it from there. */
export function deployFormationAsRaid(
  state: GameState,
  formationId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; raidId?: string } {
  advance(state, now);
  const f = findFormation(state, formationId);
  if (!f) return fail("Formation not found.");
  const lockRefusal = formationLockRefusal(f);
  if (lockRefusal) return fail(lockRefusal);
  const blocker = formationDeployBlocker(f);
  if (blocker) {
    // At the leader refusal the shortages are reported too (Hans,
    // Nov 24 2026): the call names everything she lacks, once.
    if (!f.heroId) {
      const short = formationShortages(f).filter((s) => s.short > 0);
      if (short.length) {
        return fail(`${blocker} She's also short: ${short.map((s) => `${s.short} ${s.type} (needs ${s.need}, has ${s.have})`).join(" · ")}.`);
      }
    }
    return fail(blocker);
  }
  const wm = ensureWorldMap(state, now);
  const raid = createRaidParty(myColonyId(state), state.playerName, wm.seq);
  wm.seq += 1;
  // Hand off the formation's ships, troops, and supplies.
  raid.shipIds = f.ships.map((s) => s.shipId);
  raid.shipClasses = f.ships.map((s) => s.class);
  raid.troops = { [myColonyId(state)]: formationTroopsByType(f) };
  raid.supplies = f.supplies;
  raid.formationId = f.id;
  raid.formationPlan = f.plan ? { groups: f.plan.groups.map((g) => ({ ...g })), updatedAt: f.plan.updatedAt } : null;
  raid.heroId = f.heroId;
  raid.heroName = f.heroName;
  // Ships go from reserved to deployed; the formation is consumed.
  for (const s of f.ships) {
    const ship = findFleetShip(state, s.shipId);
    if (!ship || ship.status !== "reserved") {
      return fail("A reserved ship isn't reserved anymore — re-reserve it first.");
    }
  }
  for (const s of f.ships) findFleetShip(state, s.shipId)!.setStatus("deployed");
  f.ships = [];
  f.supplies = 0;
  f.status = "deployed";
  wm.raids.push(raid);
  const shortOut = formationShortages(f).filter((s) => s.short > 0);
  log(state, shortOut.length
    ? `⚔️ "${f.name}" DEPLOYED as ${raid.id} under ${f.heroName} — SHORT: ${shortOut.map((s) => `${s.short} ${s.type} (needs ${s.need}, has ${s.have})`).join(" · ")}. She goes out with what she has, by your call. Pick a target on the world map, then launch.`
    : `⚔️ "${f.name}" DEPLOYED as ${raid.id} under ${f.heroName} — pick a target on the world map, then launch.`);
  return { ok: true, state, raidId: raid.id };
}

/** Retire a formation when its raid finishes (called from raid completion).
 *  The raid's own completion already returned troops and ships home. */
export function retireFormationForRaid(state: GameState, raidId: string): void {
  const wm = state.worldMap;
  const raid = wm?.raids?.find((r) => r.id === raidId);
  if (!raid?.formationId) return;
  const fs = ensureFormations(state);
  const i = fs.formations.findIndex((x) => x.id === raid.formationId);
  if (i >= 0) {
    const [f] = fs.formations.splice(i, 1);
    log(state, `🛡️ Formation "${f.name}" stood down — its raid is home. Muster a new one when you're ready.`);
  }
}

/** Issue one round of tactical orders for a raid battle (owner 2026-10-03).
 *  The defender is driven by the deterministic AI. */
export function tacticalRaidRound(
  state: GameState,
  raidId: string,
  orders: Partial<Record<ManeuverVector, { order: string; target?: ManeuverVector; count?: number; orbitalStrike?: ManeuverVector }>>,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const res = tacticalRaidRoundPure(raid, orders as Parameters<typeof tacticalRaidRoundPure>[1], now);
  if (!res.ok) return fail(res.error ?? "Couldn't resolve the round.");
  const battle = raid.tacticalBattle;
  if (battle && battle.status !== "active") {
    log(state, `⚔️ ${raid.id} — the battle is decided after ${battle.round} rounds.`);
  }
  return { ok: true, state };
}

/** Quick-resolve a tactical raid battle (owner 2026-10-03): auto-play the
 *  remaining rounds with hold/hold orders. For commanders who can't stay. */
export function quickResolveTacticalRaid(
  state: GameState,
  raidId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const res = quickResolveTacticalRaidPure(raid, now);
  if (!res.ok) return fail(res.error ?? "Couldn't quick-resolve the battle.");
  if (!res.ok) return fail(res.error ?? "Couldn't quick-resolve the battle.");
  log(state, `⚔️ ${raid.id} — quick-resolved. The battle is decided.`);
  return { ok: true, state };
}

/** Hire the deserter band waiting at a raid (owner 2026-10-03).
 *  Supplies come from the raid's cargo; troops join the raid on the ground. */
export function hireRaidDeserters(
  state: GameState,
  raidId: string,
  bandId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const res = hireRaidDesertersPure(raid, bandId);
  if (!res.ok) return fail(res.error ?? "Couldn't hire the deserters.");
  const n = raid.deserters ? deserterBandCount(raid.deserters) : 0;
  log(state, `🤝 ${raid.id} — hired ${n.toLocaleString()} deserters. They fight with you now.`);
  return { ok: true, state };
}

/** Dismiss the deserter band waiting at a raid (owner 2026-10-03). */
export function dismissRaidDeserters(
  state: GameState,
  raidId: string,
  bandId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const raid = findRaid(state, raidId);
  if (!raid) return fail("Raid party not found.");
  const res = dismissRaidDesertersPure(raid, bandId);
  if (!res.ok) return fail(res.error ?? "Couldn't dismiss the deserters.");
  log(state, `🚶 ${raid.id} — the deserters were turned away. They melt back into the wilds.`);
  return { ok: true, state };
}

/** Advance raids: in_transit → landed (warn + battle) → returning → done (deliver). */
export function advanceRaids(state: GameState, now: number): void {
  const wm = state.worldMap;
  if (!wm || wm.raids.length === 0) return;
  ensureTroops(state, now);
  const weights = {} as Record<TroopType, number>;
  for (const t of ["bulwark", "reaver", "longeye", "thunder", "warden"] as TroopType[]) {
    weights[t] = supplyWeight(t);
  }

  for (const raid of wm.raids) {
    if (!raid || typeof raid !== "object") continue; // SCAR GUARD (Nov 23 2026): not a raid record
    // SETTLE ISOLATION (Nov 23 2026): one scarred raid must never abort
    // the advance or starve the raids beside it. Branch steps flip the
    // raid's status as they complete, so a caught raid holds its last
    // consistent state and retries next tick.
    try {
    // --- gleaning touchdown (owner Nov 13 2026): nobody home, nobody
    // to warn, no battle to deploy for — the crew lands and starts
    // working the husk. The take is judged when the work finishes,
    // against the husk's truth as it stands THEN (the staleness race).
    if (raid.status === "in_transit" && raid.landsAt != null && now >= raid.landsAt && raid.purpose === "glean") {
      raid.status = "working";
      raid.workEndsAt = now + GLEAN_WORK_MS;
      log(state, `🛬 ${raid.id} TOUCHDOWN — the crew is on the ground at ${raid.targetOwnerName}'s husk. Working the wreck — salvage in ~${Math.round(GLEAN_WORK_MS / 60_000)} minutes.`);
    }

    // --- touchdown: warn the defender, wait for player deployment (owner 2026-10-03) ---
    if (raid.status === "in_transit" && raid.landsAt != null && now >= raid.landsAt) {
      const troops = raidTroopCount(raid);
      wm.raidWarnings.push({
        raidId: raid.id,
        // SCAR GUARDS (Nov 23 2026): an unreadable roster names nobody.
        attackerNames: [...(Array.isArray(raid.memberNames) ? raid.memberNames : [])],
        shipCount: Array.isArray(raid.shipIds) ? raid.shipIds.length : 0,
        troopCount: troops,
        landedAt: now,
        targetColonyId: raid.targetColonyId,
        seen: false,
      });

      // Player deploys troops tactically — battle waits for their orders.
      raid.status = "deploying";
      // Default: ships hold in orbit (safe). Player can change this in the deployment UI.
      if (raid.shipsHoldOrbit === undefined) raid.shipsHoldOrbit = true;
      // Deserter encounter (owner 2026-10-03): a mercenary band may be waiting.
      const band = rollDeserterEncounter(raid);
      if (band) {
        raid.deserters = band;
        log(state, `🏕️ ${raid.id} — a deserter band (${deserterBandCount(band).toLocaleString()} sellswords) wants to join your raid. They'll name their price.`);
      }
      const names = (Array.isArray(raid.memberNames) ? raid.memberNames : []).join(", ");
      log(state, `🛬 ${raid.id} TOUCHDOWN — ${names} are on the ground at ${raid.targetOwnerName}'s colony. Deploy your troops to attack.`);
      // THE INTRODUCTION GATE (design/oracles-purity-layer.md §3): a
      // touchdown on ANOTHER server's soil is the first cross-server
      // battle — "you touched their soil" — and their Oracle notices
      // you. The first meeting speaks her greeting into the log.
      const meet = noteCrossServerLanding(state, raid.targetServerId, now);
      if (meet.metOracle && meet.greeting) {
        const def = ORACLE_BY_ID[meet.metOracle];
        log(state, `🔮 ${def.name} ${def.epithet} notices you — "${meet.greeting}"`);
      }
    }

    // --- gleaning: the work finishes — judge the take on the husk's
    // truth as it stands NOW (owner Nov 13 2026). Another gleaner may
    // have worked the husk first: whatever is actually there is what
    // comes home, capped by the hold's free room, and the receipt
    // says exactly how it went. ---
    if (raid.status === "working" && raid.workEndsAt != null && now >= raid.workEndsAt) {
      const key = `${raid.targetServerId}:${raid.targetColonyId}`;
      const colony = wm.known[key];
      const truth: ColonyLoot = colony?.loot ?? EMPTY_LOOT;
      // Free hold room, in the load verbs' own cargo arithmetic:
      // the hold carries the troop capacity, the loaded supplies and
      // the loaded chipsets before a single unit of salvage.
      const room = raidLootCapacity(raid) - raidTroopCapacity(raid) - (raid.supplies ?? 0) - (raid.chipsets ?? 0);
      const take = gleanTakeFor(truth, room);
      const takenTotal = lootTotal(take);
      const observedTotal = raid.observedLoot ? lootTotal(raid.observedLoot) : takenTotal;
      let leftBehind = 0;
      if (colony) {
        colony.loot = lootAfterTake(truth, take);
        // The working party was THERE — its book now holds the truth
        // of what remains, not the stale look it sailed on.
        colony.lootObserved = { ...colony.loot };
        leftBehind = lootTotal(colony.loot);
        if (isHusk(colony.loot, colony.mercenaries ?? null)) colony.status = "husk";
      }
      raid.lootTaken = { ...take };
      raid.gleanReceipt = {
        takenTotal,
        observedTotal,
        leftBehind,
        pickedClean: takenTotal === 0,
        shortfall: takenTotal < observedTotal,
      };
      raid.won = takenTotal > 0;
      raid.status = "returning";
      raid.returnedAt = now + RAID_TRAVEL_BACK_MS;
      if (takenTotal === 0) {
        log(state, `🧹 ${raid.id} worked ${raid.targetOwnerName}'s husk — it was already picked clean. Someone worked this husk before you. The crew flies home empty.`);
      } else {
        log(state, `🧹 ${raid.id} finished working ${raid.targetOwnerName}'s husk — ${takenTotal.toLocaleString()} units of salvage in the hold.`);
        if (takenTotal < observedTotal) {
          log(state, `🧹 ${raid.id} — less than your last look promised (${observedTotal.toLocaleString()}): someone worked this husk before you.`);
        }
        if (leftBehind > 0) {
          log(state, `🧹 ${raid.id} — ${leftBehind.toLocaleString()} units wouldn't fit in the hold and stay in the husk.`);
        }
      }
      continue;
    }

    // --- stand-down: the defender's side refused to ground the fight ---
    // (defender-judged resolution, Nov 3 2026): an absent or invented
    // defender is never fought. The party turns for home intact; the
    // (zero) verdict is still delivered, so the defender's klaxon stands
    // down and their mailbox says the raiders turned back. No battle,
    // no losses, no loot.
    if (
      (raid.status === "deploying" || raid.status === "tactical") &&
      !raid.tacticalBattle &&
      raid.groundingRefused
    ) {
      raid.won = false;
      raid.stoodDown = true;
      raid.attackerLosses = {};
      raid.defenderLosses = 0;
      raid.lootTaken = { ...EMPTY_RAID_LOOT };
      raid.status = "returning";
      raid.returnedAt = now + RAID_TRAVEL_BACK_MS;
      raid.resultPendingDelivery = true;
      log(state, `↩️ ${raid.id} — ${raid.groundingRefused} The party turns for home without a fight.`);
      continue;
    }

    // --- tactical battle: the player commands it round by round ---
    // (owner 2026-10-03: no more auto-resolve — touchdown → deploy →
    //  issue orders each round until one side breaks.)
    if (raid.status === "tactical" && raid.deployment) {
      // DEFENDER-JUDGED RESOLUTION (Nov 3 2026): a player colony's battle
      // is fought against the DEFENDER's real numbers, read by the
      // defender's own side into raid.defenderGrounding (locally for a
      // same-world target, via /api/raid-grounding cross-world). No card
      // and no refusal = the grounding pass hasn't answered yet — wait.
      // An invented defender never fights again.
      // SUB COLONY (owner 2026-10-03; rebuilt Nov 4 2026): a raid on a
      // sub colony is judged like every raid — against the DEFENDER's
      // card. For a sub target the card is the PLACE's real defense:
      // its resident garrison, its standing guns on their real
      // ground, and its kitty as both the loot pool and the guns'
      // feed stock. No card, no battle — subs ground through the
      // same chassis as main colonies now; the old local fight
      // against the attacker's map memory is gone.
      const key = `${raid.targetServerId}:${raid.targetColonyId}`;
      const colony = wm.known[key];
      const isSubTarget = colony?.status === "sub_colony";
      const card = raid.defenderGrounding ?? null;
      if (!card) continue; // ungrounded — wait for the defender's numbers
      const defenderTroops = card.garrisonCount;
      const defenderLoot = card.stores;

      // Start the battle if it hasn't begun yet.
      if (!raid.tacticalBattle) {
        // Leader battle role (owner 2026-10-04): the raid's hero leader
        // drives the battle — resolve their specialty from the roster.
        const heroLeader = (state.leaders ?? []).find((l) => l.id === raid.heroId);
        // The defender's REAL composition (same order the default mix
        // used to synthesize) so a card-grounded fight plays like the
        // fight it replaces — with the defender's true numbers.
        const composition = card.composition;
        // A sub colony's standing guns fight WITH its garrison: the
        // live turrets enter the battle as its battery, fed from
        // the place's kitty (carried on the card as kittyFeed).
        const placeDefense = card.subColony
          ? {
              defenderTurrets: card.subColony.turrets
                .filter((t) => t.status === "live")
                .map((t) => ({ id: t.id, kind: t.kind })),
              defenderFeedStock: card.subColony.kittyFeed,
            }
          : undefined;
        const started = startTacticalRaidBattle(raid, defenderTroops, now, heroLeader?.specialty, composition, placeDefense);
        if (started.ok) {
          const names = (Array.isArray(raid.memberNames) ? raid.memberNames : []).join(", ");
          log(state, `⚔️ ${raid.id} — the battle for ${raid.targetOwnerName}'s colony begins. ${names}, issue your orders.`);
        }
        continue; // wait for the player's first orders
      }
      const battle = raid.tacticalBattle;
      if (battle.status === "active") continue; // battle in progress — player issues orders via tacticalRaidRound

      // Battle's over — convert the tactical result into raid results.
      const result = tacticalRaidResult(raid, defenderLoot);

      raid.won = result.won;
      raid.attackerLosses = result.attackerLosses;
      raid.defenderLosses = result.defenderLosses;
      raid.lootTaken = result.lootTaken;

      // COMPENSATION (owner Nov 26 2026, door 1): a weak attacker
      // wiped by a far stronger defender is answered in the
      // attacker's own save — judged here, once, where the fight's
      // own numbers stand (deployment heads vs the grounding card).
      judgeRaidAttackerCompensation(state, {
        raidId: raid.id,
        targetLabel: `${raid.targetOwnerName}'s colony`,
        attackerCommitted: raid.deployment
          ? Object.values(raid.deployment).reduce(
              (n, byType) => n + Object.values(byType ?? {}).reduce((m, c) => m + (c ?? 0), 0),
              0,
            )
          : 0,
        defenderCommitted: defenderTroops,
        attackerLosses: Object.values(result.attackerLosses).reduce((n, c) => n + (c ?? 0), 0),
        attackerWon: result.won,
        now,
      });

      // The defender's real garrison bleeds DEFENDER-side, when the
      // verdict is applied to their save (raid-resolution.ts) — nothing
      // is written to the map record's memory of their strength. For a
      // SUB COLONY the verdict lands on the PLACE's real record the
      // same way — garrison, guns' feed, loot and the fall all settle
      // there; the fight record rides the raid to that application.
      if (card.subColony) {
        const rec = subColonyFightFromBattlePure(raid.tacticalBattle);
        raid.subColonyFight = {
          kittyDrawn: rec?.kittyDrawn ?? 0,
          shotsByGun: rec?.shotsByGun ?? [],
          ...(rec?.kittyDriedAtRound != null ? { kittyDriedAtRound: rec.kittyDriedAtRound } : {}),
          ...(card.subColony.garrisonDefected ? { garrisonDefected: true } : {}),
          decisive: result.decisive,
          attackerLeaderId: raid.leaderId,
        };
        if (rec?.kittyDriedAtRound != null) {
          log(state, `🔕 ${raid.id} — the sub colony's guns fell silent on round ${rec.kittyDriedAtRound}: the kitty ran dry (NO FEED).`);
        }
      }

      // SUB COLONY SEIZURE (owner 2026-10-03): a decisive win against a sub
      // colony transfers it to the raid leader — "you lose what's there; the
      // taker gets it at THEIR research/build level." Main colony untouched.
      if (colony && isSubTarget && result.decisive) {
        const seized = seizeSubColonyPure(state, key, raid.leaderId, raid.leaderName, now);
        if (seized.ok) {
          log(state, `🏴 ${raid.leaderName} SEIZED the sub colony at ${key} — decisive victory. The old garrison is gone; it now musters at ${raid.leaderName}'s research level.`);
        }
      }

      // Survivors stay with the raid for the return leg.
      for (const [t, lost] of Object.entries(result.attackerLosses) as [TroopType, number][]) {
        let remaining = lost;
        for (const mid of Object.keys(raid.troops)) {
          if (remaining <= 0) break;
          const have = raid.troops[mid][t] ?? 0;
          const cut = Math.min(have, remaining);
          raid.troops[mid][t] = have - cut;
          if (raid.troops[mid][t] === 0) delete raid.troops[mid][t];
          remaining -= cut;
        }
      }

      raid.status = "returning";
      raid.returnedAt = now + RAID_TRAVEL_BACK_MS;
      // Cross-server: flag the battle result for delivery to the defender's
      // server. The api layer picks this up and POSTs to /api/raid-result.
      raid.resultPendingDelivery = true;
      // MEMORIALS (owner 2026-09-30): a raid battle with 1,000+ total
      // casualties earns a permanent plaque. Idempotent: dedupe on raid id.
      ensureMemorials(state);
      const raidAttackerLosses = Object.values(result.attackerLosses).reduce(
        (s, n) => s + Math.max(0, Math.floor(n ?? 0)),
        0,
      );
      if (
        qualifiesForMemorial(raidAttackerLosses, result.defenderLosses) &&
        !findMemorialByBattle((state as any).memorials, raid.id)
      ) {
        const raidPlaque = createMemorial({
          battleId: raid.id,
          nodeId: `${raid.targetServerId}:${raid.targetColonyId}`,
          siteName: `${raid.targetOwnerName}'s colony`,
          season: currentSeason(now).name,
          attackerName: (Array.isArray(raid.memberNames) ? raid.memberNames : []).join(", "),
          defenderName: raid.targetOwnerName,
          attackerLosses: raidAttackerLosses,
          defenderLosses: result.defenderLosses,
          victor: result.won ? "attacker" : "defender",
          at: now,
        });
        if (raidPlaque) (state as any).memorials.push(raidPlaque);
      }
      const names = (Array.isArray(raid.memberNames) ? raid.memberNames : []).join(", ");
      if (result.won) {
        log(state, `⚔️ ${raid.id} TOUCHDOWN — ${names} hit ${raid.targetOwnerName}'s colony and took loot. Defender warned. Exfil in ~${Math.round(RAID_TRAVEL_BACK_MS / 60_000)} minutes.`);
      } else {
        log(state, `⚔️ ${raid.id} TOUCHDOWN — ${names} hit ${raid.targetOwnerName}'s colony and were repelled. Defender warned. Survivors exfil in ~${Math.round(RAID_TRAVEL_BACK_MS / 60_000)} minutes.`);
      }
    }

    // --- homecoming: deliver loot, return survivors + ships ---
    if (raid.status === "returning" && raid.returnedAt != null && now >= raid.returnedAt) {
      const loot = raid.lootTaken ?? { ...EMPTY_RAID_LOOT };
      const r = state.resources;
      // Alliance tithe (owner 2026-10-03): % of loot auto-flows to shipyard.
      const myAlliance = allianceOf(state, state.gameId ?? "");
      const titheRate = myAlliance?.titheRate ?? 0;
      const { tithed, kept } = applyTithe(titheRate, {
        supplies: loot.supplies,
        alloys: 0, // raids don't yield alloys in v1
        raceMats: 0, // raids don't yield race mats in v1
      });
      if (myAlliance && (tithed.supplies > 0)) {
        const sy = ensureShipyard(myAlliance);
        const sp = ensureStockpile(sy);
        sp.supplies += tithed.supplies;
      }
      r.supplies += kept.supplies;
      r.embers += loot.embers;
      r.gas += loot.fuel;
      r.battery += loot.battery;
      r.medkit += loot.medkit;
      r.hazmat += loot.hazmat;
      r.shots += loot.shots;
      // mechkit/armorkit credit into their own resource slots (they exist
      // on Resources — the old "no slot, bank as supplies" note was stale).
      r.mechkit = (r.mechkit ?? 0) + loot.mechkit;
      r.armorkit = (r.armorkit ?? 0) + loot.armorkit;

      // Survivors rejoin the home roster.
      const roster = state.troops!.home.roster;
      let survivors = 0;
      for (const byType of Object.values(raid.troops)) {
        for (const [t, c] of Object.entries(byType) as [TroopType, number][]) {
          if ((c ?? 0) > 0) { addCohort(roster, t, c!, now); survivors += c!; }
        }
      }

      // Ships come home.
      const fleet = raidableShips(state);
      for (const id of raid.shipIds) {
        const s = fleet.find((f) => f.id === id);
        if (s) s.setStatus("ready");
      }

      raid.status = "done";
      // FORMATIONS (owner 2026-10-04): a raid deployed from a formation
      // retires the formation now that its ships and troops are home.
      retireFormationForRaid(state, raid.id);
      if (raid.purpose === "glean") {
        // GLEANING (owner Nov 13 2026): the delivery above already
        // credited the salvage (tithe and all — the shipyard's own
        // hint reads "of raid/glean loot"); the line speaks salvage,
        // and an empty hold is said plainly.
        if (raid.gleanReceipt?.pickedClean) {
          log(state, `🧹 ${raid.id} came home empty — the husk had already been picked clean. ${survivors} troops came home.`);
        } else {
          log(state, `🧹 ${raid.id} came home — salvage delivered: ${Math.floor(loot.supplies)} supplies, ${Math.floor(loot.embers)} embers, and more. ${survivors} troops came home.`);
        }
      } else if (raid.won) {
        log(state, `🏴‍☠️ ${raid.id} returned with loot: ${Math.floor(loot.supplies)} supplies, ${Math.floor(loot.embers)} embers, and more. ${survivors} troops came home.`);
      } else {
        log(state, `🏴‍☠️ ${raid.id} limped home — repelled, no loot. ${survivors} survivors.`);
      }
    }
    } catch (err) {
      console.error(`[advance] raid ${raid.id} failed to settle; holding its state for the next tick:`, (err as Error)?.message || err);
    }
  }
}

/** Resolve a completed satellite climb: set the stage, free the Leader, award
 *  the standard research XP. No breakthrough roll — the sky has no specialty
 *  to align (same carve-out as the soul path and the forge line). */
function resolveSatelliteTech(state: GameState, j: ResearchJob, now: number) {
  const p = parseSatelliteTech(j.techId)!;
  const leader = state.leaders.find((l) => l.id === j.leaderId)!;
  if (leader) {
    leader.assignment = null;
    leader.history.push(`Woke the ${p.nodeId} satellite — stage ${p.stage}`);
  }
  ensureSatellites(state);
  setSatelliteStage(state, p.nodeId, p.stage);
  if (!state.satellites!.restored.includes(j.techId)) {
    state.satellites!.restored.push(j.techId);
  }
  const what = p.stage === 1
    ? "it is ONLINE — arrivals here will sound the alarm"
    : p.stage === 2
      ? "it is TRACKING — the alarm now names who, and roughly how many"
      : "the FULL PICTURE is in — amounts and troop types on every arrival";
  log(state, `🛰️ ${leader ? leader.name : "A leader"} woke the satellite over ${p.nodeId} — stage ${p.stage}: ${what}.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

/** Resolve completed scout probe research: unlock probe building, free the
 *  Leader, award standard research XP. */
function resolveScoutProbeTech(state: GameState, j: ResearchJob, now: number) {
  ensureWorldMap(state);
  const leader = state.leaders.find((l) => l.id === j.leaderId);
  state.worldMap!.scoutTechResearched = true;
  log(state, `🔭 ${leader ? leader.name : "A leader"} completed scout probe research — probes can now be built. One-time eyes on distant worlds.`);
  if (leader) researchXp(state, leader, false, now);
  noteDailyEvent(state, "research_complete", now);
}

/* ── Alliance Ship Factory (design/abandoned-colonies-world-map.md) ── */

/** Get the player's colony id (for alliance membership checks). */
function myColonyId(state: GameState): string {
  return (state as unknown as { colonyId?: string; gameId?: string }).colonyId
    ?? (state as unknown as { gameId?: string }).gameId
    ?? "colony";
}

function myColonyName(state: GameState): string {
  return state.playerName ?? "Commander";
}

/** Order a ship build. Warships need alliance membership; scouts are solo-buildable.
 *  Cost is deducted from the player's resources. */
export function buildShip(
  state: GameState,
  shipClass: ShipClass,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const cost = SHIP_COST[shipClass];
  const r = state.resources;

  // Check resources first (tap-to-explain needs the specific missing resource)
  if (r.supplies < cost.supplies) {
    return fail(`Needs ${cost.supplies.toLocaleString()} supplies. You have ${Math.floor(r.supplies).toLocaleString()}.`);
  }
  const raceId = state.race;
  if (!raceId) return fail("Choose a race first.");
  if ((r.mats[raceId] ?? 0) < cost.raceMaterial) {
    return fail(`Needs ${cost.raceMaterial} of your race material. You have ${r.mats[raceId] ?? 0}. Raid other worlds to gather more.`);
  }
  if (r.alloys < cost.alloys) {
    return fail(`Needs ${cost.alloys} alloys. You have ${r.alloys}. Forge them from race materials.`);
  }

  const needsAlliance = shipNeedsAlliance(shipClass);
  const alliance = allianceOf(state, myColonyId(state));

  if (needsAlliance && !alliance) {
    return fail(`The ${shipName(raceId, shipClass)} needs an alliance ship factory. Scouts are solo-buildable — warships aren't. Join an alliance first.`);
  }

  // Deduct cost
  r.supplies -= cost.supplies;
  r.mats[raceId] -= cost.raceMaterial;
  r.alloys -= cost.alloys;

  const name = shipName(raceId, shipClass);

  if (alliance) {
    const sy = ensureShipyard(alliance);
    const build = createShipBuild(shipClass, raceId, myColonyId(state), myColonyName(state), 0, sy.level, now);
    // The orderer auto-contributes
    build.contributors.push(myColonyId(state));
    build.doneAt = build.startedAt + shipBuildDurationMs(shipClass, 1, sy.level);
    sy.queue.push(build);
    sy.seq += 1;
    alliance.version += 1;
    log(state, `🚀 ${name} ordered at the alliance ship factory. ${build.contributors.length} contributor — more hands build faster.`);
  } else {
    // Solo scout build — personal shipyard on worldMap
    ensureWorldMap(state, now);
    const wm = state.worldMap!;
    if (!wm.shipyard) wm.shipyard = emptyPersonalShipyard();
    const psy = wm.shipyard;
    const build = createShipBuild(shipClass, raceId, myColonyId(state), myColonyName(state), 1, 1, now);
    build.contributors.push(myColonyId(state));
    psy.queue.push(build);
    psy.seq += 1;
    log(state, `🚀 ${name} ordered (solo build). Scouts fly alone — warships need an alliance.`);
  }

  return { ok: true, state };
}

/** Contribute to an alliance ship build (speeds it up). */
export function contributeToShipBuild(
  state: GameState,
  buildId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const alliance = allianceOf(state, myColonyId(state));
  if (!alliance) return fail("Join an alliance to contribute to ship builds.");
  const sy = ensureShipyard(alliance);
  const build = sy.queue.find((b) => b.id === buildId);
  if (!build) return fail("That build isn't in the queue.");
  const me = myColonyId(state);
  if (build.contributors.includes(me)) return fail("You're already on this build crew.");
  build.contributors.push(me);
  recalcBuildDoneAt(build, sy.level, now);
  alliance.version += 1;
  log(state, `🔧 ${myColonyName(state)} joined the ${shipName(build.raceId, build.shipClass)} build crew (${build.contributors.length} hands).`);
  return { ok: true, state };
}

/** Resolve completed ship builds (alliance + personal). Call from advance(). */
export function resolveShipBuilds(state: GameState, now: number): void {
  // Alliance shipyard
  const alliance = allianceOf(state, myColonyId(state));
  if (alliance) {
    const sy = ensureShipyard(alliance);
    const done = sy.queue.filter((b) => buildReady(b, now));
    for (const b of done) {
      // SETTLE ISOLATION (Nov 23 2026): one scarred build must never
      // abort the advance or starve the builds beside it. The queue
      // cleanup below consumes every ready build exactly once, so a
      // build that cannot be reckoned is struck with no ship granted.
      try {
        if (typeof b.shipClass !== "string") throw new Error("build record has no ship class");
        const ship = shipFromBuild(b, now);
        sy.ships.push(ship);
        log(state, `🚀 ${ship.name} is ready at the alliance ship factory.`);
        logAllianceActivity(alliance, "ship-built", `🚀 ${ship.name} rolled out of the alliance ship factory.`, { at: now });
      } catch (err) {
        console.error(`[advance] alliance ship build ${b.id ?? "?"} failed to resolve; consumed with no ship:`, (err as Error)?.message || err);
        log(state, `🚀 A ship build on the alliance slips couldn't be reckoned — the half-built hull is struck from the queue.`);
      }
    }
    if (done.length > 0) {
      sy.queue = sy.queue.filter((b) => !buildReady(b, now));
      alliance.version += 1;
    }
  }
  // Personal shipyard (solo scouts)
  if (state.worldMap?.shipyard) {
    const psy = state.worldMap.shipyard;
    if (!Array.isArray(psy.queue)) psy.queue = [];
    if (!Array.isArray(psy.ships)) psy.ships = [];
    const done = psy.queue.filter((b) => buildReady(b, now));
    for (const b of done) {
      // SETTLE ISOLATION (Nov 23 2026): same discipline as the alliance
      // slips — consumed exactly once by the cleanup below, ship or no.
      try {
        if (typeof b.shipClass !== "string") throw new Error("build record has no ship class");
        const ship = shipFromBuild(b, now);
        ship.status = "ready";
        psy.ships.push(ship);
        log(state, `🚀 Your ${ship.name} is ready.`);
      } catch (err) {
        console.error(`[advance] personal ship build ${b.id ?? "?"} failed to resolve; consumed with no ship:`, (err as Error)?.message || err);
        log(state, `🚀 A ship build on your slips couldn't be reckoned — the half-built hull is struck from the queue.`);
      }
    }
    if (done.length > 0) {
      psy.queue = psy.queue.filter((b) => !buildReady(b, now));
    }
  }
}
/**
 * V6 core reconcile: resolve every weapon build whose `doneAt` has passed —
 * exactly once, because each record is CONSUMED on completion. Applies the
 * tier, latches everBuilt, bumps weaponsBuilt (a separate war "might" tally —
 * NOT the contribution formula), fires the durable deed dents
 * (first_weapon_built, weapon_tier4 — each +10 contribution via
 * deedsCompleted, per the heroes §O10 precedent).
 */
export function resolveArmoryBuilds(state: GameState, now: number) {
  if (typeof state.weaponsBuilt !== "number") state.weaponsBuilt = 0;
  for (const familyId of Object.keys(state.armoryBuilds ?? {})) {
    const build = state.armoryBuilds[familyId];
    // TIME TOKENS: `timeTokenMs` brings the EFFECTIVE finish forward; `doneAt` and
    // `startedAt` never move, so the floor is read against the build's own base.
    if (!build || now + (build.timeTokenMs ?? 0) < build.doneAt) continue;
    const cur = armoryFamilyState(state, familyId);
    if (build.targetTier > cur.tier) {
      state.armory[familyId] = { tier: build.targetTier, everBuilt: true };
      state.weaponsBuilt += 1;
      awardDeed(state, "first_weapon_built", 2, "the first weapon leaves the Armory forges");
      if (build.targetTier >= 4) {
        awardDeed(state, "weapon_tier4", 5, "a Tier-4 weapon stands ready — the loudest lesson in the Cradle");
      }
      log(state, `🏛️ The Armory completes ${build.targetTier === 1 ? "building" : "upgrading"} ${familyLabel(state, familyId)} — the ${tierWord(state, build.targetTier)} stands ready.`);
    }
    // BUILDING TIERS (§8): a queued next upgrade (Armory T4+) starts
    // the moment this build lands — it was charged at queue time.
    if (build.queuedTargetTier && build.queuedTargetTier > (state.armory[familyId]?.tier ?? 0)) {
      const qTime = Math.max(1, Math.round(weaponTimeMs(build.queuedTargetTier) * armoryTierFx(state).familyTimeMult));
      state.armoryBuilds[familyId] = { targetTier: build.queuedTargetTier, startedAt: build.doneAt, doneAt: build.doneAt + qTime };
      log(state, `🏛️ The forges take up the queued ${familyLabel(state, familyId)} upgrade — ready in ${fmtClock(qTime)}.`);
    } else {
      delete state.armoryBuilds[familyId]; // consumed — exactly once, idempotent re-runs no-op
    }
  }
}

/** Display label for a family (name from the race's catalog; fallback to id). */
function familyLabel(state: GameState, familyId: string): string {
  if (state.race) {
    const fam = familyFor(state.race, familyId);
    if (fam) return fam.name;
  }
  return familyId;
}

/** Tier-line word for the colony's race ("Primer"…"Apocrypha" for Watchers;
 *  each race's language from TIER_LANGUAGES — never hardcoded to Watchers). */
function tierWord(state: GameState, tier: number): string {
  const raceId = state.race ?? "watchers";
  const langs = (TIER_LANGUAGES as Record<string, [string, string, string, string]>)[raceId] ?? TIER_LANGUAGES.watchers;
  return langs[tier - 1] ?? String(tier);
}

/** Model designation for a family at a tier ("The Last Bell — Catechism Mk III"). */
function armoryModel(state: GameState, fam: { name: string; id: string }, tier: number): string {
  const raceId = state.race ?? "watchers";
  const lang = (TIER_LANGUAGES as Record<string, [string, string, string, string]>)[raceId] ?? TIER_LANGUAGES.watchers;
  const mk = ["I", "II", "III", "IV"][tier - 1] ?? String(tier);
  return `${fam.name} — ${lang[tier - 1]} Mk ${mk}`;
}

/**
 * Build (tier 1) or upgrade (tier N → N+1) a weapon family at the Cradle.
 * Commits the §6 cost now and opens a real-time build (one per family, no
 * queue). The family's research unlock must be done (hub + family forge);
 * plasma enters at T2. Everything here is earned resources — no currency.
 */
export function startWeaponBuild(state: GameState, familyId: string, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  const fam = familyFor(state.race, familyId);
  if (!fam) {
    return fail((ARMORY_CATALOG[state.race]?.length ?? 0) === 0
      ? "This world's race has no catalogued war families yet."
      : "Unknown weapon family.");
  }
  if (!hasTech(state, "armory_hub")) {
    return fail("The Armory hasn't been opened. Research 🏛️ Armory in the Lab first.");
  }
  const unlockTech = ARMORY_FAMILY_TECH[fam.id];
  if (!hasTech(state, unlockTech)) {
    const node = getArmoryTech(unlockTech);
    return fail(`The ${fam.name} forges are locked. Research ${node.name} in the Lab first.`);
  }
  const cur = armoryFamilyState(state, fam.id);
  if (cur.tier >= 4) {
    return fail(`${armoryModel(state, fam, 4)} is already the family's final tier — ${tierWord(state, 4)} Mk IV.`);
  }
  // BUILDING TIERS (§8): at Armory T4+, a family's NEXT upgrade may
  // queue behind its current build — charged now, started by
  // resolveArmoryBuilds the moment the current build lands.
  const inFlightBuild = armoryBuildFor(state, fam.id);
  const fx = armoryTierFx(state);
  let queueing = false;
  if (inFlightBuild) {
    if (!fx.queueBehind) {
      return fail(`${fam.name} is already being built — the forges take one commitment at a time.`);
    }
    if (inFlightBuild.queuedTargetTier) {
      return fail(`${fam.name} already has its next upgrade queued behind the current build.`);
    }
    if (cur.tier + 2 > 4) {
      return fail(`${fam.name} is building its final tier — there is no next upgrade to queue.`);
    }
    queueing = true;
  }
  // THE SLOT CAP (owner-ratified 2026-09-27, with the four times): two families
  // under construction at once. Wall clock, stated plainly (lead, 2026-09-27):
  // one family's four tiers are 0.5 + 3 + 12 + 45 = 60.5 d. Five families at
  // five slots — the old behaviour, one build per family — all finished
  // together in 60.5 d; five EQUAL-length families at two slots take
  // ceil(5/2) = 3 waves, so 181.5 d. (Total work ÷ slots = 151.25 d is a
  // throughput floor, not a schedule — five equal jobs on two slots cannot
  // reach it. Three families sit in two waves: 121 d.)
  // BUILDING TIERS (§8): the shed grows — the cap is armoryBuildSlots
  // (the ratified base + the Armory tier's extra slots). A QUEUED
  // upgrade takes no new slot: it rides its own family's.
  const slots = armoryBuildSlots(state);
  const inFlight = armoryBuildsInFlight(state);
  if (!queueing && inFlight >= slots) {
    const busy = Object.keys(state.armoryBuilds ?? {}).map((id) => familyLabel(state, id)).join(", ");
    return fail(`All ${slots} forge slots are committed (${busy}) — the Armory builds ${slots} families at a time. One must finish before the forges take another.`);
  }
  const targetTier = (cur.tier + (queueing ? 2 : 1)) as 1 | 2 | 3 | 4;
  const cost = weaponCost(targetTier);
  const r = state.resources;
  if (r.supplies < cost.supplies) return fail(`Not enough supplies. ${fam.name} tier ${targetTier} needs ${cost.supplies} 📦, have ${Math.floor(r.supplies)}.`);
  if (r.embers < cost.embers) return fail(`Not enough embers. ${fam.name} tier ${targetTier} needs ${cost.embers} 🧯, have ${Math.floor(r.embers)}.`);
  if (r.gas < cost.fuel) return fail(`Not enough vehicle fuel. ${fam.name} tier ${targetTier} needs ${cost.fuel} ⛽, have ${Math.floor(r.gas)}.`);
  if (r.plasma < cost.plasma) return fail(`Not enough plasma. ${fam.name} tier ${targetTier} needs ${cost.plasma} 🔮, have ${Math.floor(r.plasma)}. Refine 25 embers in the Lab (Plasma Refinement) or raid deep chipset sites.`);
  r.supplies -= cost.supplies;
  r.embers -= cost.embers;
  r.gas -= cost.fuel;
  r.plasma -= cost.plasma;
  // BUILDING TIERS (§8): the shed's pace — family build/upgrade times
  // bend with the Armory's tier.
  const timeMs = Math.max(1, Math.round(weaponTimeMs(targetTier) * fx.familyTimeMult));
  if (queueing) {
    inFlightBuild!.queuedTargetTier = targetTier;
    log(state, `🏛️ ${fam.name} Mk ${targetTier} queues behind the current build — the forges will take it up the moment this one lands. (${cost.supplies} 📦 · ${cost.embers} 🧯 · ${cost.fuel} ⛽${cost.plasma > 0 ? ` · ${cost.plasma} 🔮` : ""})`);
  } else {
    state.armoryBuilds[fam.id] = { targetTier, startedAt: now, doneAt: now + timeMs };
    log(state, `🏛️ ${cur.tier === 0 ? "The Armory begins forging" : "The Armory begins upgrading"} ${fam.name} to ${tierWord(state, targetTier)} Mk ${targetTier} — ready in ${fmtClock(timeMs)}. (${cost.supplies} 📦 · ${cost.embers} 🧯 · ${cost.fuel} ⛽${cost.plasma > 0 ? ` · ${cost.plasma} 🔮` : ""})`);
  }
  pruneCompleted(state);
  return { ok: true, state };
}

/**
 * Lab refinement (weapons-system §2): 25 embers → 1 plasma. Research-gated
 * (Plasma Refinement), deterministic, earn-only. Cradle-tier progress will
 * add a second gate when Cradle tiers land (V7 note) — for now the research
 * is the door.
 */
export function refinePlasma(state: GameState, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  if (!state.race) return fail("Choose a race first.");
  if (!hasTech(state, "plasma_refinement")) {
    return fail("The lab cannot yet condense embers. Research 🔮 Plasma Refinement first.");
  }
  const cost = ARMORY_CONFIG.plasmaRefineEmbers;
  if (state.resources.embers < cost) {
    return fail(`Plasma refinement needs ${cost} 🧯 Embers. You have ${Math.floor(state.resources.embers)}.`);
  }
  state.resources.embers -= cost;
  state.resources.plasma += 1;
  log(state, `🔮 The lab condenses ${cost} embers into a unit of plasma. The forges drink deep tonight.`);
  return { ok: true, state };
}

/** Compact clock for server-side Chronicle prose (armory builds "12h" · "3d" ·
 *  "12d" · "45d"). It is day-aware and it is NOT a second player-facing
 *  formatter: no UI string is built here. The UI renders a duration through the
 *  ONE formatter, `fmtDuration` in game/i18n/format.ts (which is keyed in all
 *  five languages); a Chronicle line is English prose by construction. */
function fmtClock(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min}m`;
  const h = min / 60;
  if (h < 24) return h >= 10 ? `${Math.round(h)}h` : `${Math.round(h * 10) / 10}h`;
  return `${Math.round(h / 24)}d`;
}

// ------- Leader progression actions (XP allocation & the L3 path) -------

const ATTRIBUTE_KEYS = ["research", "economy", "combat", "engineering"] as const;
type AttributeKey = (typeof ATTRIBUTE_KEYS)[number];

/**
 * Player choice: spend exactly ONE unspent attribute point (earned from a
 * level-up) into ONE attribute of ONE leader. Raises that attribute's numeric
 * effect — nothing purchasable, purely earned progression.
 */
export function allocateLeaderPoint(
  state: GameState,
  leaderId: string,
  attr: AttributeKey,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (!ATTRIBUTE_KEYS.includes(attr)) return fail("Unknown attribute.");
  if ((leader.unspentPoints ?? 0) < 1) return fail(`${leader.name} has no unspent attribute points. Earn XP to level up.`);
  leader.unspentPoints -= 1;
  leader.attributes[attr] += 1;
  const label = { research: "🔬 research", economy: "💰 economy", combat: "⚔️ combat", engineering: "🔧 engineering" }[attr];
  leader.history.push(`Allocated a point to ${label.replace(/^.. /, "")}`);
  log(state, `🎖️ ${leader.name} develops their craft: ${label} +1 (now ${leader.attributes[attr]}).`);
  return { ok: true, state };
}

/**
 * The ONE-TIME Level-3 specialization choice (mutually exclusive per Leader).
 * Picking one locks the other two FOREVER for this leader. Offered only when
 * the leader has reached L3; the offer stays pending in the UI until chosen.
 */
export function chooseSpecialization(
  state: GameState,
  leaderId: string,
  path: Specialization,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const leader = state.leaders.find((l) => l.id === leaderId);
  if (!leader) return fail("That Leader isn't in your Council.");
  if (!SPECIALIZATION_BY_ID[path]) return fail("Unknown path.");
  const level = levelFromXp(typeof leader.xp === "number" ? leader.xp : 0);
  if (level < SPECIALIZATION_MILESTONE) {
    return fail(`${leader.name} isn't Level ${SPECIALIZATION_MILESTONE} yet — earn XP to open the choice.`);
  }
  if (leader.specialization) {
    return fail(`${leader.name} already walks the ${leader.specialization} path. One choice, made permanent.`);
  }
  leader.specialization = path;
  leader.history.push(`Chose the ${SPECIALIZATION_BY_ID[path].mandate}`);
  log(state, `🧭 ${leader.name} accepts ${SPECIALIZATION_BY_ID[path].icon} ${SPECIALIZATION_BY_ID[path].mandate} — the other two paths close forever.`);
  return { ok: true, state };
}

export function discipline(state: GameState, spend: number, now = Date.now()): { ok: boolean; error?: string; state: GameState } {
  // Ashtar-style purity action: burn supplies to cleanse corruption.
  advance(state, now);
  const cost = 10 * spend;
  if (state.resources.supplies < cost) return fail(`Need ${cost} supplies to purify.`);
  state.resources.supplies -= cost;
  const cleaned = Math.min(state.corruption, spend * 5);
  state.corruption = clamp(state.corruption - cleaned, 0, 100);
  log(state, `Colony rites cleanse the taint: corruption -${Math.round(cleaned)}.`);
  // V7 daily to-do: an accepted cleansing rite ticks cleanse_taint (this only
  // NOTES the existing action — discipline's mechanics are untouched).
  noteDailyEvent(state, "cleanse_taint", now);
  return { ok: true, state };
}

function domainFor(d: DomainId): string {
  return { weaponry: "Weaponry", agriculture: "Agriculture", economy: "Economy", industry: "Industry", logistics: "Logistics" }[d]!;
}


// ------- THE FORGE (owner 2026-09-26) -------
// The facility that renders ONE weapon per roll. The rules live in forge.ts
// (grades, recipes, the earnable ceiling, the depth drop); this section is what
// MOVES STATE, and it is deliberately small:
//
//   • forgeRoll() consumes the ingredients, ROLLS, materializes the item and
//     returns both in ONE state object. api.ts persists that object before the
//     response leaves the server, so:
//       – there is no window between "charge" and "roll" (no charge without a
//         result, no result without a charge);
//       – the RNG runs inside the engine, once, on the server — the client
//         never sends stats, a grade, a seed or a power number, so it cannot
//         choose its own outcome (the request carries a recipe id and a
//         request id, and nothing else);
//       – a refresh, a re-login, a replay or an offline advance can never
//         reroll it: the item is STORED, not derived, and nothing in advance()
//         ever rewrites it.
//   • a repeated request id (a double-submit, a retried fetch) returns the item
//     the first call produced and consumes nothing — an idempotent roll.
//   • EARN-ONLY, structurally: this section reads resources and deployed AI and
//     nothing else. There is no price, no currency and no entitlement here.

/** Is the recipe's recovered-AI gate met? (Never a hard-lock — false just means
 *  the UI prints what it needs, and the API refuses with the same sentence.) */
export function forgeUnlocked(state: GameState, recipeId: string): boolean {
  const recipe = getForgeRecipe(recipeId);
  if (!recipe) return false;
  return (state.deployedDomains[recipe.unlock.domain] ?? 0) >= recipe.unlock.level;
}

/** The whole "you cannot roll this yet" sentence, with the numbers — the UI
 *  renders its own keyed version of the same facts. */
export function forgeUnlockLine(state: GameState, recipeId: string): string {
  const recipe = getForgeRecipe(recipeId);
  if (!recipe) return "There is no such pattern in the Forge.";
  const have = state.deployedDomains[recipe.unlock.domain] ?? 0;
  return `${domainFor(recipe.unlock.domain)} AI L${recipe.unlock.level} recovers the pattern — you have L${have}. Deploy more AI in the Lab.`;
}

/** Everything the roll would cost, with what the colony actually holds —
 *  the "what will be consumed" panel, computed from state, never guessed. */
export function forgeCostView(state: GameState, recipeId: string): {
  warplate: { need: number; have: number };
  supplies: { need: number; have: number };
  embers: { need: number; have: number };
  unlocked: boolean;
  affordable: boolean;
} | null {
  const recipe = getForgeRecipe(recipeId);
  if (!recipe) return null;
  const r = state.resources;
  const warplate = { need: recipe.cost.warplate, have: Math.floor(r.warplate ?? 0) };
  const supplies = { need: recipe.cost.supplies, have: Math.floor(r.supplies) };
  const embers = { need: recipe.cost.embers, have: Math.floor(r.embers) };
  const unlocked = forgeUnlocked(state, recipeId);
  return {
    warplate,
    supplies,
    embers,
    unlocked,
    affordable:
      unlocked &&
      warplate.have >= warplate.need &&
      supplies.have >= supplies.need &&
      embers.have >= embers.need,
  };
}

/**
 * LIGHT THE FORGE — one roll, one item, committed and persisted with the
 * consumption that paid for it.
 *
 * `requestId` is the client's idempotency key: the same id can never buy a
 * second roll, and can never produce a second item.
 */
export function forgeRoll(
  state: GameState,
  recipeId: string,
  requestId: string,
  ownerId = "",
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; item?: ForgeItem; replay?: boolean } {
  advance(state, now);
  const recipe = getForgeRecipe(recipeId);
  if (!recipe) return fail("The Forge has no such pattern.");
  if (!requestId || requestId.length < 8) return fail("The Forge needs a request id — a roll is committed, not repeated.");
  // ---- idempotency first: a replay returns the FIRST result, unchanged ----
  const priorId = state.forgeRolls?.[requestId];
  if (priorId) {
    const prior = (state.forgeItems ?? []).find((i) => i.id === priorId);
    if (prior) return { ok: true, state, item: prior, replay: true };
  }
  if (!forgeUnlocked(state, recipeId)) return fail(forgeUnlockLine(state, recipeId));
  if ((state.forgeItems ?? []).length >= FORGE_CONFIG.maxItems) {
    return fail(`The racks are full (${FORGE_CONFIG.maxItems}). Melt something down or deploy a piece to the field.`);
  }
  const r = state.resources;
  if (Math.floor(r.warplate ?? 0) < recipe.cost.warplate) {
    return fail(`The crucible needs ${recipe.cost.warplate} Warplate, and you hold ${Math.floor(r.warplate ?? 0)}. Warplate is a rare drop in the DEEP Explorations.`);
  }
  if (Math.floor(r.supplies) < recipe.cost.supplies) {
    return fail(`The Forge needs ${recipe.cost.supplies} supplies to fire, and you hold ${Math.floor(r.supplies)}.`);
  }
  if (Math.floor(r.embers) < recipe.cost.embers) {
    return fail(`The Forge needs ${recipe.cost.embers} embers to fire, and you hold ${Math.floor(r.embers)}.`);
  }
  // ---- THE ATOMIC OPERATION: consume, roll, materialize, in one object ----
  r.warplate = Math.floor(r.warplate ?? 0) - recipe.cost.warplate;
  r.supplies = Math.floor(r.supplies) - recipe.cost.supplies;
  r.embers = Math.floor(r.embers) - recipe.cost.embers;
  state.forgeSeq = (state.forgeSeq ?? 0) + 1;
  // THE RNG: here, on the server, exactly once, AFTER the deduction and BEFORE
  // the return — so the only state the world can see is a state that already
  // carries the rolled item.
  // BUILDING TIERS (§7): the Forge tier's kinder fire — at T3 the roll
  // leans toward the top of its band; at T5 the top grade (Pre-War)
  // weighs ×1.5 in the draw. The bands and floors never move.
  const ffx = forgeTierFx(state);
  let gradeChances: number[] | undefined;
  if (ffx.topGradeMult !== 1) {
    gradeChances = [...forgeGradeChances(recipe)];
    gradeChances[gradeChances.length - 1] *= ffx.topGradeMult;
    const total = gradeChances.reduce((a, b) => a + b, 0);
    gradeChances = gradeChances.map((c) => c / total);
  }
  const item = rollForgeItem({
    recipe,
    race: state.race,
    ownerId,
    ownerName: state.playerName,
    gameId: state.gameId ?? null,
    seq: state.forgeSeq,
    now,
    ...(gradeChances ? { gradeChances } : {}),
    ...(ffx.bandLean > 0 ? { bandLean: ffx.bandLean } : {}),
  });
  state.forgeItems.push(item);
  state.forgeRolls[requestId] = item.id;
  const gradeLabel = forgeGrade(item.grade).id;
  log(state, `🔥 The Forge drinks ${recipe.cost.warplate} Warplate and renders ${item.name} — ${gradeLabel} grade, power ${item.power}. One piece, and it will never be made again.`);
  return { ok: true, state, item };
}

/* ---------------- BATTLE MEMORIALS — the victor's epitaph --------------------
 *  Owner 2026-09-30: the victor may add ONE epitaph line to a plaque. Once
 *  set, it's locked forever. Server-validated: the caller passes the
 *  victor's name; the plaque records who carved it.
 */

/** Carve the victor's epitaph on a memorial plaque (one line, permanent). */
export function setMemorialEpitaph(
  state: GameState,
  plaqueId: string,
  epitaph: string,
  byName: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const err = setEpitaphOnState(state, plaqueId, epitaph, byName);
  if (err) return { ok: false, error: err, state };
  log(state, `🕯️ An epitaph is carved in stone — it will stand forever.`);
  return { ok: true, state };
}

/** MELT-DOWN — the junk valve. An unwanted piece goes back into the crucible for
 *  a fraction of what it cost, SCALED BY GRADE (a good roll is worth more even as
 *  scrap). The piece is removed: it is not tradable after it is melted. */
export function meltForgeItem(
  state: GameState,
  itemId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; refund?: { warplate: number; supplies: number } } {
  advance(state, now);
  const idx = (state.forgeItems ?? []).findIndex((i) => i.id === itemId);
  if (idx < 0) return fail("That piece is not in the Cradle's racks.");
  const item = state.forgeItems[idx];
  if (item.location === "transit") {
    return fail("That piece is on a supply run — a convoy in transit cannot be recalled into the furnace.");
  }
  if (item.equippedBy) {
    return fail("That piece is worn — take it off its bearer before melting it down.");
  }
  const refund = meltRefund(item);
  // BUILDING TIERS (§7): the Forge tier's meltback bonus — flat
  // Warplate on every melt (+5 at T2, +10 total at T4). Up only.
  refund.warplate += forgeTierFx(state).meltBonusWarplate;
  state.resources.warplate = Math.floor(state.resources.warplate ?? 0) + refund.warplate;
  state.resources.supplies += refund.supplies;
  state.forgeItems.splice(idx, 1);
  state.forgeMelts = (state.forgeMelts ?? 0) + 1;
  log(state, `♻️ ${item.name} (${forgeGrade(item.grade).id}) goes back into the crucible: +${refund.warplate} Warplate, +${refund.supplies} supplies.`);
  return { ok: true, state, refund };
}

/* ---------------- MODULES — the sellable tier ---------------------------------
 *  Owner 2026-10-01; spec: design/modules-build.md. Forge-manufactured
 *  commodities: deterministic crafting keyed to Industry level, fixed
 *  attributes per (line, tier), deterioration with use, player market in
 *  Scrip. Rented power, never legend.
 *
 *  The craft is atomic like forgeRoll: deduct + materialize in one operation,
 *  idempotent on requestId. Crafted tier = min(4, industry domain level).
 *  NO REPAIR — broken modules melt for scrap or go in the bin.
 */

/** Is the recipe's industry gate met? (Never a hard-lock — the UI prints what
 *  it needs, and the API refuses with the same sentence.) */
export function moduleUnlocked(state: GameState, recipeId: string): boolean {
  const recipe = getModuleRecipe(recipeId);
  if (!recipe) return false;
  return (state.deployedDomains[recipe.unlock.domain] ?? 0) >= recipe.unlock.level;
}

/** The whole "you cannot craft this yet" sentence, with the numbers. */
export function moduleUnlockLine(state: GameState, recipeId: string): string {
  const recipe = getModuleRecipe(recipeId);
  if (!recipe) return "The Forge has no such module pattern.";
  const have = state.deployedDomains[recipe.unlock.domain] ?? 0;
  return `That module needs Industry ${recipe.unlock.level} deployed in the Lab (you hold ${have}). Recover and deploy the programme first.`;
}

/**
 * MANUFACTURE A MODULE — one craft, one item, committed and persisted with the
 * consumption that paid for it. Deterministic: the tier is min(4, industry
 * level), the stats are the fixed line/tier table. `requestId` is the client's
 * idempotency key: the same id can never buy a second craft.
 */
export function moduleCraft(
  state: GameState,
  recipeId: string,
  requestId: string,
  ownerId = "",
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; item?: ModuleItem; replay?: boolean } {
  advance(state, now);
  const recipe = getModuleRecipe(recipeId);
  if (!recipe) return fail("The Forge has no such module pattern.");
  if (!requestId || requestId.length < 8) return fail("The Forge needs a request id — a craft is committed, not repeated.");
  // ---- idempotency first: a replay returns the FIRST result, unchanged ----
  const priorId = state.moduleCrafts?.[requestId];
  if (priorId) {
    const prior = (state.modules ?? []).find((i) => i.id === priorId);
    if (prior) return { ok: true, state, item: prior, replay: true };
  }
  if (!moduleUnlocked(state, recipeId)) return fail(moduleUnlockLine(state, recipeId));
  if ((state.modules ?? []).length >= MODULE_CONFIG.maxModules) {
    return fail(`The module racks are full (${MODULE_CONFIG.maxModules}). Melt something down or list it on the market.`);
  }
  const tier = moduleTierForIndustry(state.deployedDomains["industry"] ?? 0);
  const cost = recipe.costByTier[tier - 1];
  const r = state.resources;
  if (Math.floor(r.warplate ?? 0) < cost.warplate) {
    return fail(`The crucible needs ${cost.warplate} Warplate, and you hold ${Math.floor(r.warplate ?? 0)}. Warplate is a rare drop in the DEEP Explorations.`);
  }
  if (Math.floor(r.supplies) < cost.supplies) {
    return fail(`The Forge needs ${cost.supplies} supplies to fire, and you hold ${Math.floor(r.supplies)}.`);
  }
  if (Math.floor(r.embers) < cost.embers) {
    return fail(`The Forge needs ${cost.embers} embers to fire, and you hold ${Math.floor(r.embers)}.`);
  }
  // ---- THE ATOMIC OPERATION: consume, materialize, in one object ----
  r.warplate = Math.floor(r.warplate ?? 0) - cost.warplate;
  r.supplies = Math.floor(r.supplies) - cost.supplies;
  r.embers = Math.floor(r.embers) - cost.embers;
  state.moduleSeq = (state.moduleSeq ?? 0) + 1;
  const item = craftModuleItem({
    recipe,
    tier,
    race: state.race,
    ownerId,
    ownerName: state.playerName,
    gameId: state.gameId ?? null,
    seq: state.moduleSeq,
    now,
  });
  (state.modules ??= []).push(item);
  (state.moduleCrafts ??= {})[requestId] = item.id;
  log(state, `⚙️ The Forge manufactures ${item.name} — power ${item.power}. Fixed pattern, fixed output: the same module, every time.`);
  return { ok: true, state, item };
}

/** MELT-DOWN — the scrap loop. Broken modules melt for 25% of the normal
 *  refund. There is NO repair: the replacement loop feeds forgers and the market. */
export function meltModuleItem(
  state: GameState,
  itemId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; refund?: { warplate: number; supplies: number } } {
  advance(state, now);
  const idx = (state.modules ?? []).findIndex((i) => i.id === itemId);
  if (idx < 0) return fail("That module is not on the racks.");
  const item = state.modules![idx];
  if (item.location === "transit") {
    return fail("That module is on a supply run — a convoy in transit cannot be recalled into the furnace.");
  }
  if (item.equippedBy) {
    return fail("That module is worn — take it off its Bearer before melting it down.");
  }
  if (item.listedId) {
    return fail("That module is listed on the market — delist it before melting it.");
  }
  const refund = moduleMeltRefund(item);
  state.resources.warplate = Math.floor(state.resources.warplate ?? 0) + refund.warplate;
  state.resources.supplies += refund.supplies;
  state.modules!.splice(idx, 1);
  state.moduleMelts = (state.moduleMelts ?? 0) + 1;
  log(state, `♻️ ${item.name}${moduleBroken(item) ? " (broken)" : ""} goes back into the crucible: +${refund.warplate} Warplate, +${refund.supplies} supplies.`);
  return { ok: true, state, refund };
}

/** The derived module loadout view: slot -> worn ModuleItem (or undefined). */
export function moduleLoadoutOf(
  state: GameState,
  bearer: LoadoutBearer,
): Partial<Record<"module1" | "module2", ModuleItem>> {
  const out: Partial<Record<"module1" | "module2", ModuleItem>> = {};
  for (const it of state.modules ?? []) {
    const eb = it.equippedBy;
    if (eb && eb.kind === bearer.kind && eb.id === bearer.id) out[eb.slot] = it;
  }
  return out;
}

/** WEAR A MODULE — equip into module1/module2. The no-duplicate-line rule is
 *  enforced: a bearer may not wear the same line twice (spec §5.2). Broken
 *  modules CAN be worn (they contribute 0, flagged BROKEN) — breaking never
 *  strands a hero mid-campaign. */
export function equipModuleItem(
  state: GameState,
  itemId: string,
  bearer: LoadoutBearer,
  slot: "module1" | "module2",
  now = Date.now(),
  opts?: { carriedInPack?: boolean },
): { ok: boolean; error?: string; state: GameState; swappedId?: string } {
  advance(state, now);
  const item = (state.modules ?? []).find((i) => i.id === itemId);
  if (!item) return fail("That module is not on the racks.");
  if (!bearerExists(state, bearer)) return fail("That hero or leader is not with the colony.");
  // THE FIELD DOOR (owner, Nov 26 2026 — THE FIELD IS THE ROOM):
  // a module riding in the commander's backpack (location "field",
  // recorded in the field pack) can be worn where he stands —
  // the caller (the field-pack door) has already judged that the
  // item truly rides in the pack. Every other rule below is the
  // same judge the racks door answers to.
  if (item.location !== "cradle" && !(opts?.carriedInPack && item.location === "field")) {
    return fail("That module isn't on the racks — only stored modules can be worn.");
  }
  if (item.listedId) {
    return fail("That module is listed on the market — delist it before wearing it.");
  }
  if (item.equippedBy && item.equippedBy.kind === bearer.kind && item.equippedBy.id === bearer.id && item.equippedBy.slot === slot) {
    return { ok: true, state }; // already worn there — idempotent
  }
  if (item.equippedBy) {
    return fail("That module is already worn by someone else — one body, one item.");
  }
  // THE NO-DUPLICATE-LINE RULE: two slots exist for choices, not stacking.
  const worn = moduleLoadoutOf(state, bearer);
  for (const s of ["module1", "module2"] as const) {
    if (s !== slot && worn[s]?.line === item.line) {
      return fail(`One ${item.name.split(" Mk")[0]} per bearer — ${bearerName(state, bearer)} already wears that line. Two slots are for choices (coil + plate), not stacking.`);
    }
  }
  // The swap: whatever was in the slot goes back to the racks, atomically.
  const displaced = worn[slot];
  if (displaced) displaced.equippedBy = null;
  item.equippedBy = { kind: bearer.kind, id: bearer.id, slot };
  item.lastIdleTickAt = now;
  const who = bearerName(state, bearer);
  const brokenNote = moduleBroken(item) ? " (BROKEN — contributes nothing until replaced)" : "";
  log(state, `🔧 ${who} fits ${item.name}${brokenNote}${displaced ? ` — ${displaced.name} goes back to the racks` : ""}.`);
  return { ok: true, state, swappedId: displaced?.id };
}

export function unequipModuleItem(
  state: GameState,
  itemId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const item = (state.modules ?? []).find((i) => i.id === itemId);
  if (!item) return fail("That module is not on the racks.");
  if (!item.equippedBy) return { ok: true, state }; // idempotent
  const who = bearerName(state, item.equippedBy);
  item.equippedBy = null;
  log(state, `🔧 ${who} takes off ${item.name} — back on the racks.`);
  return { ok: true, state };
}

/** THE BATTLE TICK — −5 condition per REAL battle a bearer fights with the
 *  module equipped. Called from advanceBattles when a battle resolves.
 *  Arena bouts never tick (the proving ground doesn't wear out your gear).
 *  Idempotent per battle id; only the LOCAL state's bearers are ticked. */
export function tickModulesForBattle(
  state: GameState,
  battle: { id: string; arena?: unknown; attacker: { heroSquad: { id: string }[] }; defender: { heroSquad: { id: string }[] } },
  now = Date.now(),
): number {
  if (battle.arena) return 0;
  if (!state.moduleBattleTicks) state.moduleBattleTicks = {};
  if (state.moduleBattleTicks[battle.id]) return 0;
  state.moduleBattleTicks[battle.id] = true;
  const fought = new Set<string>();
  for (const s of battle.attacker.heroSquad ?? []) fought.add(s.id);
  for (const s of battle.defender.heroSquad ?? []) fought.add(s.id);
  let ticked = 0;
  for (const m of state.modules ?? []) {
    if (!m.equippedBy || !fought.has(m.equippedBy.id)) continue;
    const wasBroken = moduleBroken(m);
    tickModuleBattle(m);
    ticked += 1;
    if (!wasBroken && moduleBroken(m)) {
      log(state, `⚠️ ${m.name} broke in battle — it contributes nothing until replaced.`);
    }
  }
  void now;
  return ticked;
}

/* ---------------- THE PLAYER MARKET — SUPERSEDED ----------------------
 * The Scrip-priced, modules-only, single-save market sketch that lived
 * here (modules-build §8.1) was removed Oct 27 2026: it was never wired
 * (no state field, no API, no callers) and its rules were superseded by
 * the owner's Trading Post rulings — Embers only, the full shelf, real
 * cross-player escrow. THE market is game/market.ts (the Trading Post);
 * modules carry a listedId stamp while escrowed there. The pure helpers
 * in modules.ts (makeListing/validateListing/fees) remain for history. */

/* ---------------- LOADOUT — dressing heroes & leaders --------------------
 *  One body, one item per slot. Equipped pieces stay location "cradle"
 *  (worn at home, not in transit). Server-authoritative: the UI never
 *  invents equipped state, and battle snapshots carry RESOLVED deltas
 *  (resolveHeroEquipment) so the engine never reaches back into the loadout
 *  mid-battle. Cargo stays cargo: equipped pieces are never lootable. */

export type LoadoutSlot = "weapon" | "armor" | "module1" | "module2" | "relic";
export interface LoadoutBearer { kind: "hero" | "leader"; id: string; }

/** Which forged kind fits which slot. Module/relic slots have no item model
 *  yet — they stay locked until the module / artifact models land. */
function loadoutSlotFit(slot: LoadoutSlot, kind: string): boolean {
  if (slot === "weapon") return kind === "assault";
  if (slot === "armor") return kind === "defence";
  return false;
}

function bearerExists(state: GameState, bearer: LoadoutBearer): boolean {
  if (bearer.kind === "hero") return (state.prologue?.heroes ?? []).some((h) => h.id === bearer.id);
  return (state.leaders ?? []).some((l) => l.id === bearer.id);
}

function bearerName(state: GameState, bearer: LoadoutBearer): string {
  const list = bearer.kind === "hero" ? (state.prologue?.heroes ?? []) : (state.leaders ?? []);
  return list.find((x) => x.id === bearer.id)?.name ?? "the bearer";
}

/** The derived loadout view: slot -> worn ForgeItem (or undefined). */
export function loadoutOf(
  state: GameState,
  bearer: LoadoutBearer,
): Partial<Record<ForgeLoadoutSlot, ForgeItem>> {
  const out: Partial<Record<ForgeLoadoutSlot, ForgeItem>> = {};
  for (const it of state.forgeItems ?? []) {
    const eb = it.equippedBy;
    if (eb && eb.kind === bearer.kind && eb.id === bearer.id) out[eb.slot] = it;
  }
  return out;
}

export function equipForgeItem(
  state: GameState,
  itemId: string,
  bearer: LoadoutBearer,
  slot: LoadoutSlot,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; swappedId?: string } {
  advance(state, now);
  const item = (state.forgeItems ?? []).find((i) => i.id === itemId);
  if (!item) return fail("That piece is not in the Cradle's racks.");
  if (!bearerExists(state, bearer)) return fail("That hero or leader is not with the colony.");
  if (slot === "module1" || slot === "module2") {
    return fail("Module slots are not open yet — the module model hasn't landed.");
  }
  if (slot === "relic") {
    return fail("The relic slot waits on true artifacts — exploration finds and Chorus spoils, not forge work.");
  }
  if (!loadoutSlotFit(slot, item.kind)) {
    return fail(`That piece doesn't fit the ${slot} slot — ${item.kind === "assault" ? "assault pieces are weapons" : "defence pieces are armor"}.`);
  }
  if (item.location !== "cradle") {
    return fail("That piece isn't on the racks — only stored pieces can be worn.");
  }
  if (item.equippedBy && item.equippedBy.kind === bearer.kind && item.equippedBy.id === bearer.id && item.equippedBy.slot === slot) {
    return { ok: true, state }; // already worn there — idempotent
  }
  if (item.equippedBy) {
    return fail("That piece is already worn by someone else — one body, one item.");
  }
  // The swap: whatever was in the slot goes back to the racks, atomically.
  const worn = loadoutOf(state, bearer)[slot];
  if (worn) worn.equippedBy = null;
  item.equippedBy = { kind: bearer.kind, id: bearer.id, slot };
  const who = bearerName(state, bearer);
  log(state, `🛡️ ${who} takes up ${item.name} (${forgeGrade(item.grade).id})${worn ? ` — ${worn.name} goes back to the racks` : ""}.`);
  return { ok: true, state, swappedId: worn?.id };
}

export function unequipForgeItem(
  state: GameState,
  itemId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const item = (state.forgeItems ?? []).find((i) => i.id === itemId);
  if (!item) return fail("That piece is not in the Cradle's racks.");
  if (!item.equippedBy) return { ok: true, state }; // already on the racks — idempotent
  const who = bearerName(state, { kind: item.equippedBy.kind, id: item.equippedBy.id });
  item.equippedBy = null;
  log(state, `🛡️ ${item.name} comes off ${who} and goes back to the racks.`);
  return { ok: true, state };
}

/** The battle seam: resolve a bearer's worn pieces into the snapshot block.
 *  Carries RESOLVED stat deltas in HERO-attribute space (power/guard — the two
 *  axes the forge and hero stat systems share by meaning) plus item identity
 *  for the battle report. Never live references: the snapshot is the lock;
 *  editing the loadout later can't rewrite a battle already joined. */
export function resolveHeroEquipment(
  state: GameState,
  bearer: LoadoutBearer,
): {
  weapon?: { itemId: string; name: string; grade: string };
  armor?: { itemId: string; name: string; grade: string };
  attrs: { power: number; guard: number };
} | undefined {
  const worn = loadoutOf(state, bearer);
  const w = worn.weapon;
  const a = worn.armor;
  if (!w && !a) return undefined;
  return {
    ...(w ? { weapon: { itemId: w.id, name: w.name, grade: w.grade } } : {}),
    ...(a ? { armor: { itemId: a.id, name: a.name, grade: a.grade } } : {}),
    attrs: {
      power: (w?.stats.power ?? 0) + (a?.stats.power ?? 0),
      guard: (w?.stats.guard ?? 0) + (a?.stats.guard ?? 0),
    },
  };
}

/** SUPPLY RUN — move a piece between the Cradle's racks and the field.
 *  ~24h transit, never instant (owner: "the shipping times should be like a
 *  24-hour shipping it doesn't get there right away"). REAL state today: the
 *  arrival resolves lazily and offline in advance(). What beta does NOT have is
 *  a forward base to receive it — so nothing in the UI launches one yet, and a
 *  deployed piece earns no battle power until war ships. */
export function beginSupplyRun(
  state: GameState,
  itemId: string,
  to: "field" | "cradle" = "field",
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; arriveAt?: number } {
  advance(state, now);
  const item = (state.forgeItems ?? []).find((i) => i.id === itemId);
  if (!item) return fail("That piece is not in the Cradle's racks.");
  if (item.location === "transit") return fail("That piece is already on a supply run.");
  if (item.location === to) return fail(`That piece is already ${to === "field" ? "in the field" : "in the Cradle's racks"}.`);
  if (item.equippedBy) {
    return fail("That piece is worn — take it off its bearer before sending it to the field.");
  }
  const arriveAt = now + FORGE_CONFIG.supplyRunMs;
  item.transit = { from: item.location, to, departAt: now, arriveAt };
  item.location = "transit";
  log(
    state,
    `🚚 ${item.name} leaves the Cradle on a supply run — ${to === "field" ? "to the field" : "home to the racks"}. Arrives in ${Math.round(FORGE_CONFIG.supplyRunMs / 3_600_000)} hours, and it is exposed while it is out there.`,
  );
  return { ok: true, state, arriveAt };
}

/** The pieces a successful plunder could take: the ones IN USE IN THE FIELD
 *  (owner: "if they're using them in the field"). Everything in the racks is
 *  out of reach — which is what makes toggling a piece home a real decision.
 *  War rolls the chance; this decides what is at stake. */
export function forgeFieldItems(state: GameState): ForgeItem[] {
  return (state.forgeItems ?? []).filter((i) => i.location === "field");
}

/* ---------------- HERO GEAR — signature armor & modifiers -----------------
 *  (design/hero-gear.md, owner 2026-10-17). Pieces are forged at the Forge
 *  from the same real currencies its own recipes burn (warplate /
 *  supplies / embers — artifacts do not exist as a held resource yet, so
 *  no recipe pretends to price them), materialized deterministically:
 *  the named piece at the named grade for the named price — no roll, in
 *  keeping with the heroes never-list (heroes and their deepening are
 *  earned, never gacha). The rack is 1 armor + 1 modifier per hero and
 *  is NOT identity-locked: any hero may wear any piece, and its bends
 *  land on whatever of the wearer's skills carry the bent numbers.
 *  Server-authoritative throughout: the UI never invents worn state,
 *  and battle snapshots carry the RESOLVED folds (applyHeroGearToSnapshot)
 *  stamped at commit time, exactly like the forge loadout. */

function gearHeroExists(state: GameState, heroId: string): boolean {
  return (
    (state.prologue?.heroes ?? []).some((h) => h.id === heroId) ||
    (state.earnedHeroes ?? []).some((h) => h.id === heroId)
  );
}

function gearHeroName(state: GameState, heroId: string): string {
  return (
    (state.prologue?.heroes ?? []).find((h) => h.id === heroId)?.name ??
    (state.earnedHeroes ?? []).find((h) => h.id === heroId)?.name ??
    "the hero"
  );
}

/** The derived rack view for one hero: its worn armor + modifier. */
export function heroRackOf(
  state: GameState,
  heroId: string,
): { armor?: HeroGearItem; modifier?: HeroGearItem } {
  const out: { armor?: HeroGearItem; modifier?: HeroGearItem } = {};
  for (const g of state.heroGear ?? []) {
    if (g.equippedHeroId !== heroId) continue;
    const def = gearDef(g.defId);
    if (def) out[def.kind] = g;
  }
  return out;
}

/** The Ledger Rule quote for a would-be craft: what the colony holds,
 *  what the piece costs, what would remain — computed BEFORE any tap,
 *  and the same figures the craft itself validates against. */
export function heroGearQuote(
  state: GameState,
  defId: string,
  grade: ForgeGradeId,
): {
  ok: boolean;
  error?: string;
  cost?: { warplate: number; supplies: number; embers: number };
  hold?: { warplate: number; supplies: number; embers: number };
  remains?: { warplate: number; supplies: number; embers: number };
} {
  const def = gearDef(defId);
  if (!def) return { ok: false, error: "The Forge has no such hero pattern." };
  const gate = GEAR_CONFIG.unlock[def.kind];
  const have = state.deployedDomains[gate.domain] ?? 0;
  if (have < gate.level) {
    return {
      ok: false,
      error: `${domainFor(gate.domain)} AI L${gate.level} recovers the ${def.kind} patterns — you have L${have}. Deploy more AI in the Lab.`,
    };
  }
  const cost = gearCraftCost(def, grade);
  const r = state.resources;
  const hold = {
    warplate: Math.floor(r.warplate ?? 0),
    supplies: Math.floor(r.supplies),
    embers: Math.floor(r.embers),
  };
  const remains = {
    warplate: hold.warplate - cost.warplate,
    supplies: hold.supplies - cost.supplies,
    embers: hold.embers - cost.embers,
  };
  if (remains.warplate < 0) return { ok: false, error: `The crucible needs ${cost.warplate} Warplate, and you hold ${hold.warplate}. Warplate is a rare drop in the DEEP Explorations.`, cost, hold, remains };
  if (remains.supplies < 0) return { ok: false, error: `The Forge needs ${cost.supplies} supplies to fire, and you hold ${hold.supplies}.`, cost, hold, remains };
  if (remains.embers < 0) return { ok: false, error: `The Forge needs ${cost.embers} embers to fire, and you hold ${hold.embers}.`, cost, hold, remains };
  return { ok: true, cost, hold, remains };
}

/** Forge one hero-gear piece: consume, materialize, persist — one atomic
 *  operation, idempotent by requestId (a retried double-submit replays
 *  the first piece instead of charging twice — the Click Law). */
export function craftHeroGear(
  state: GameState,
  defId: string,
  grade: ForgeGradeId,
  requestId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; item?: HeroGearItem; replay?: boolean } {
  advance(state, now);
  const def = gearDef(defId);
  if (!def) return fail("The Forge has no such hero pattern.");
  if (!requestId || requestId.length < 8) return fail("The Forge needs a request id — a craft is committed, not repeated.");
  const priorId = state.gearCrafts?.[requestId];
  if (priorId) {
    const prior = (state.heroGear ?? []).find((g) => g.id === priorId);
    if (prior) return { ok: true, state, item: prior, replay: true };
  }
  const quote = heroGearQuote(state, defId, grade);
  if (!quote.ok || !quote.cost) return fail(quote.error ?? "The Forge cannot make that piece.");
  if ((state.heroGear ?? []).length >= GEAR_CONFIG.maxPieces) {
    return fail(`The gear racks are full (${GEAR_CONFIG.maxPieces}).`);
  }
  const r = state.resources;
  r.warplate = Math.floor(r.warplate ?? 0) - quote.cost.warplate;
  r.supplies = Math.floor(r.supplies) - quote.cost.supplies;
  r.embers = Math.floor(r.embers) - quote.cost.embers;
  state.gearSeq = (state.gearSeq ?? 0) + 1;
  const seq = state.gearSeq;
  const svc = requestId.replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toLowerCase() || "craft";
  const item: HeroGearItem = {
    id: `hg-${(state.gameId ?? "local").replace(/[^A-Za-z0-9]/g, "").slice(0, 12)}-${seq}-${svc}`,
    defId: def.id,
    grade,
    equippedHeroId: null,
    provenance: { craftedAt: now, gameId: state.gameId ?? null, seq },
  };
  (state.heroGear ??= []).push(item);
  (state.gearCrafts ??= {})[requestId] = item.id;
  const sig = HERO_BY_ID[def.heroId];
  log(state, `🔥 The Forge renders ${def.name} (${grade}) — ${sig ? sig.name.split(",")[0] : def.heroId}'s ${def.kind === "armor" ? "armor" : "modifier"}, deepening what they already are.`);
  return { ok: true, state, item };
}

/** Put a piece on a hero. Server-validated: the piece must be owned and
 *  unworn (or already on this hero — idempotent), the hero must be with
 *  the colony, and the slot is the def's kind; whatever the hero already
 *  wore in that slot returns to the racks in the same operation. */
export function equipHeroGear(
  state: GameState,
  itemId: string,
  heroId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState; swappedId?: string } {
  advance(state, now);
  const item = (state.heroGear ?? []).find((g) => g.id === itemId);
  if (!item) return fail("That piece is not in the gear racks.");
  const def = gearDef(item.defId);
  if (!def) return fail("That piece's pattern is unknown.");
  if (!gearHeroExists(state, heroId)) return fail("That hero is not with the colony.");
  if (item.equippedHeroId === heroId) return { ok: true, state }; // already worn — idempotent
  if (item.equippedHeroId) return fail("That piece is already worn by another hero — one body, one piece.");
  const worn = heroRackOf(state, heroId)[def.kind];
  if (worn) worn.equippedHeroId = null;
  item.equippedHeroId = heroId;
  const who = gearHeroName(state, heroId);
  log(state, `🛡️ ${who} takes up ${def.name} (${item.grade})${worn ? ` — the piece it replaces goes back to the racks` : ""}.`);
  return { ok: true, state, swappedId: worn?.id };
}

export function unequipHeroGear(
  state: GameState,
  itemId: string,
  now = Date.now(),
): { ok: boolean; error?: string; state: GameState } {
  advance(state, now);
  const item = (state.heroGear ?? []).find((g) => g.id === itemId);
  if (!item) return fail("That piece is not in the gear racks.");
  if (!item.equippedHeroId) return { ok: true, state }; // already racked — idempotent
  const def = gearDef(item.defId);
  const who = gearHeroName(state, item.equippedHeroId);
  item.equippedHeroId = null;
  log(state, `🛡️ ${def ? def.name : "A gear piece"} comes off ${who} and goes back to the racks.`);
  return { ok: true, state };
}

/** The battle seam for hero gear: resolve a hero's worn pieces into the
 *  snapshot's identity block (name/grade/pattern — for the report and for
 *  scouting). Identity only; the numeric bends fold into the skills. */
export function resolveHeroGear(
  state: GameState,
  heroId: string,
): { armor?: { itemId: string; defId: string; name: string; grade: string }; modifier?: { itemId: string; defId: string; name: string; grade: string } } | undefined {
  const rack = heroRackOf(state, heroId);
  if (!rack.armor && !rack.modifier) return undefined;
  const idOf = (g: HeroGearItem) => {
    const def = gearDef(g.defId);
    return { itemId: g.id, defId: g.defId, name: def?.name ?? g.defId, grade: g.grade };
  };
  return {
    ...(rack.armor ? { armor: idOf(rack.armor) } : {}),
    ...(rack.modifier ? { modifier: idOf(rack.modifier) } : {}),
  };
}

const GEAR_BEND_KEYS = ["strength", "damageReduction", "guardPenalty", "scoring", "costReduction"] as const;

/** Fold a hero's worn gear into their committed snapshot — THE effect
 *  path for hero gear (called by the API at exactly the sites that
 *  re-resolve the forge loadout, so a client's snapshot can no more
 *  invent gear than it can invent equipment):
 *    1. the snapshot's skill numbers are first RESET to the catalog's
 *       published values (HERO_DEFS) — folding is idempotent and a
 *       re-stamp can never double-bend;
 *    2. each worn piece's bends add onto every skill that CARRIES the
 *       bent key (gear never invents a number a hero doesn't have);
 *    3. the rack's identity rides the snapshot (`snap.gear`) so any
 *       inspect surface — friend or enemy — can read it.
 *  THE GAMES BAR: with `mirrored: true` (a competition's mirrored slate)
 *  the snapshot is returned untouched — no folds, no gear block. No
 *  mirrored context exists in code yet; the guard lives here, at the
 *  one path gear effects travel, named for the engine that will need it. */
export function applyHeroGearToSnapshot(
  state: GameState,
  snap: BattleHeroSnapshot,
  opts?: { mirrored?: boolean },
): BattleHeroSnapshot {
  if (opts?.mirrored) return snap;
  const def = HERO_BY_ID[snap.id];
  if (def) {
    const byId = new Map(def.skills.map((s) => [s.id, s]));
    for (const sk of snap.skills ?? []) {
      const ds = byId.get(sk.id);
      if (!ds) continue;
      sk.strength = ds.values?.strength;
      sk.damageReduction = ds.values?.damageReduction;
      sk.guardPenalty = ds.values?.guardPenalty;
      sk.scoring = ds.values?.scoring;
      sk.costReduction = ds.values?.costReduction;
    }
  }
  const rack = heroRackOf(state, snap.id);
  const worn = [rack.armor, rack.modifier].filter((g): g is HeroGearItem => !!g);
  if (worn.length === 0) {
    delete snap.gear;
    return snap;
  }
  for (const piece of worn) {
    const pdef = gearDef(piece.defId);
    if (!pdef) continue;
    const bends = gearBendsAt(pdef, piece.grade);
    for (const sk of snap.skills ?? []) {
      for (const key of GEAR_BEND_KEYS) {
        const bend = bends[key];
        if (typeof bend !== "number" || bend === 0) continue;
        const cur = sk[key];
        if (typeof cur === "number") sk[key] = Math.round((cur + bend) * 1000) / 1000;
      }
    }
  }
  const resolved = resolveHeroGear(state, snap.id);
  if (resolved) snap.gear = resolved;
  else delete snap.gear;
  return snap;
}

function fail(error: string) {
  return { ok: false, error, state: null as unknown as GameState };
}
/**
 * A refusal the player READS, carrying the catalogue key the client renders it
 * with — so the reason an action is unavailable is translated like every other
 * player-facing string instead of arriving as raw English. `error` stays the
 * English fallback for callers that have no catalogue.
 */
function failKey(errorKey: string, error: string) {
  return { ok: false, error, errorKey, state: null as unknown as GameState };
}

// Keep history tidy (drop complete records older than 40).
function pruneCompleted(state: GameState) {
  state.studies = state.studies.filter((s) => !(s.status === "complete"));
  state.expeditions = state.expeditions.filter((e) => !(e.status === "complete"));
  state.researchJobs = state.researchJobs.filter((j) => !(j.status === "complete"));
}

export function serialize(state: GameState) {
  return JSON.stringify(state);
}
