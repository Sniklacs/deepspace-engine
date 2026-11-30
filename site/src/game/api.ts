// Server functions: the "game server" API. These run server-side inside the
// TanStack Start server, persist to disk via store.ts, and are called from the
// browser client. Together they form the persistent game backend.
//
// Multi-account: every call carries a session token; the handler resolves it to
// an account and reads/writes ONLY that account's save file. A missing/invalid
// token returns { signedOut: true } and touches nothing.
//
// Multi-game: each account holds up to MAX_GAMES colonies (one race + one colony
// per game) in a single versioned save file. One is the "active" game shown in
// the client; getState / the action endpoints operate on that active game, and
// the Games modal creates / switches / resets / deletes games.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AccountSaves } from "./store";
import type {
  DomainId,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackSeverity,
  GameState,
  RaceId,
} from "./types";
import { FORGE_GRADE_IDS, type ForgeGradeId, type ForgeItem } from "./forge";
import { RACES } from "./races";
import * as engine from "./engine";
// HERO EARN ENGINE (hero-earn.ts): the claim doors — naming a deed's
// champion and claiming an Oracle's vouch. Heroes are EARNED, never
// bought: these are the only server entries that grant a hero, and both
// validate the recorded deed / earned favor server-side.
import { claimHeroFromDeed, claimHeroVouch, grantAdjutantPosting } from "./hero-earn";
import { attemptHack, haulCrate, lockCrate, openCrate, packCrate, unloadCrate, vaultCrate } from "./crates";
import { alignedRefusal, appointDiplomat, clearDiplomat, isDiplomacyStance, setStance } from "./diplomacy";
// ORACLE STANDING (owner 2026-10-22, design/oracle-standing.md): the
// Hall's three doors into the favor engine — petitioning an audience,
// carrying Codices, seeking cleansing. oracles.ts stays the ONLY writer
// of favor; these handlers only route, deduct the player's real Codices,
// and mail the ding note the ruling requires the player to see.
import {
  ORACLE_BY_ID,
  donateCodices,
  performCleansing,
  requestAudience,
  type AudienceResult,
  type OracleId,
} from "./oracles";
// THE DAILY RITE + THE ASCENSION GATE (design/oracle-gifts-daily.md,
// design/unbound-ascension.md): Swift Muster reads today's word at the
// muster door; the Elevation is performed through its own server fn
// below — unanimity re-read from the favor ledger server-side, and the
// proclamation mailed so the moment is never a silent flag flip (§4).
import { riteTrainingMult } from "./oracle-rite";
import { performElevation, type ElevationResult } from "./oracle-ascension";
// THE ORACLE PIECES (unbound-ascension.md §6/§7/§2, Nov 9 2026): the
// rekindling door, the Laying Down (artifact relinquishment), and the
// six-server standing read. The Fall has no door — it is a sweep in
// the engine advance (oracle-fall.ts), judged, never applied for.
import { performRekindling, type RekindleResult } from "./oracle-fall";
import { relinquishRelic, type RelinquishResult } from "./oracle-relinquish";
import { buildOracleStandingEnvelope, type OracleStandingEnvelope } from "./oracle-standing-wire";
import { fetchOracleStanding } from "./raid-delivery";
import { serverRegistry } from "./server-registry";
import { WORLD_CONFIG_PUBLIC } from "./world-config";
import { assignFieldHero, deferFieldAssignment, type EscortFieldId } from "./escort";
import {
  applyMechSeatAwards,
  applyPilotXpAwards,
  applyVehicleFit,
  ensureVehicleFits,
  fitOf,
  keeperAttend,
  keeperFeed,
  keeperFuel,
  mountBacked,
  type ShipFit,
  type VehicleFitChange,
  type VehicleId,
} from "./vehicle-loadouts";
import { gunClassAllowed } from "./weapons";
// CREW LINES (Nov 9 2026): the gunner line + the ship-kill XP split,
// the logistics line + its one bends read, painted fire control, and
// EW jamming — the command ship's stations, built on the pilot
// line's shape (never a fork of the curve).
import { applyBuggyGunnerKillShare, applyGunnerKillShare } from "./gunner-skills";
import { awardLogisticsXp, logisticsBendsOf } from "./logistics-skills";
import { placePaint } from "./target-paint";
import { paintShipTarget, unpaintShipTarget } from "./ship-fire-control";
import { placeJam } from "./ew";
// DOWN ACCRUAL (small wires, Nov 9 2026; game/down-accrual.ts): the
// ground's judges report the falls they ruled through the same
// heartbeat as the flight deeds; applyJudgedDowns stamps each fall
// once and routes it to the Hunter Book / the kill ranks.
import { applyJudgedDowns, type JudgedDownFact } from "./down-accrual";
// RECOVERY (owner doctrine Nov 6–8 2026; game/recovery.ts): the
// carrier call, the tow, the extraction + death-spill, and the
// ground-crate snatch. recovery.ts judges every rule server-side;
// these handlers only route and persist (the crate door's shape:
// the state is saved back whenever the call ran — settlements are
// legitimate writes).
import {
  beginExtraction,
  callCarrier,
  callRefuel,
  callTow,
  carrierLoadBuggy,
  carrierUnloadBuggy,
  refreshRecovery,
  snatchGroundCrate,
} from "./recovery";
import type { PilotXpAward } from "./pilot-skills";
// PRESENCE (owner Nov 8 2026; game/presence.ts): the avatar's stand in
// the field, the server-judged 1-minute ghost, and the poke. The verbs
// below are records, not actions — presence.ts judges every rule and
// sanitizes every write; these handlers only route and persist.
import {
  ensurePresence,
  markLeft,
  markPokesSeen,
  presencePublicSummary,
  recordStand,
  resolvePresence,
  stampSeen,
  tryPoke,
  type PresenceView,
} from "./presence";
import {
  FIELD_WAYPOINT_SPAN,
  WORLD_WAYPOINT_SPAN,
  sanitizeWaypointBook,
  sanitizeWaypointState,
} from "./waypoints";
import { sanitizeSquadLibrary } from "./squad-library";
import { HOME_GROUND_ID } from "./home-ground";
import { ensureVehicleMachines, storeVehicleMachines } from "./vehicle-persistence";
import {
  BUGGY_TANK,
  SHIP_TANK,
  createMachinePower,
  loadMachinePower,
  settleActiveSource,
} from "./vehicle-power";
import { barracksTierFx, shipOrderCap } from "./building-tiers";
// RELICS (design/relic-forge.md): the public view is the ONLY way relic
// state reaches a client — it strips the hidden XP (and readings) so no
// surface, the owner's own included, can read what only the Oracle knows.
import { relicsPublicView, relicPublicView, grantRelicPull, renameRelic } from "./relics";
import { applyDebriefAction, type DebriefAction } from "./debrief";
import { worldRaceError, WORLD_CONFIG } from "./world-config";
import { snapshotHero } from "./prologue/act1-battle";
import {
  MONETIZATION_CONFIG,
  walletView,
  purchaseWithVotives,
  purchasePremiumPass,
  equipCosmetic,
  unequipCosmetic,
  createPaymentProvider,
} from "./monetization";
import {
  purchaseDailySpecial,
  purchaseFeaturedSpecial,
  purchaseWarBundle,
  purchaseExtractionPass,
  purchaseRecoveryExpedite,
  purchaseXpPack,
  purchaseTurretPack,
  purchaseMedpack,
  purchaseMedpackStrong,
  purchaseFieldKit,
  applyXpPack,
  type XpPackReceipt,
} from "./store-offers";
import { isSellable, xsollaCatalogRow, xsollaReturnUrlFor } from "./payments/xsolla-catalog";
import { dailyPublicView } from "./daily";
import { timeTokensPublicView } from "./time-tokens";
import {
  appendReportOnce,
  attachBattlePlan,
  battleEndAt,
  battlePublicView,
  issueDecision,
  logBattleResolved,
  respondToAid,
  screenVector,
} from "./war/battle-engine";
import {
  commitRosterWeight,
  rosterForCommit,
  settleToll,
  sideHomeFor,
  stampRosterSegment,
} from "./war/roster-commit";
import { availableWeight, releaseWeight } from "./war/troops";
import {
  validateHiveMove,
  applyHiveMove,
  validateFoundingPlacement,
  applyFoundingPlacement,
  homeSectionOf,
} from "./hive-relocation";
import {
  DEFAULT_WORLD_SIZE,
  sectionDistanceM,
  sectionOfPosition,
  type PlacedColony,
} from "./world-grid";
import { stampHiveTemplate } from "./hive-templates";
import type { BattlePlan } from "./war/maneuvers";
import type { PlannedManeuver } from "./war/maneuvers";
import {
  acceptArenaChallenge,
  arenaBoutsOf,
  arenaSeason,
  buildLadderEntries,
  cancelArenaChallenge,
  challengeArena,
  declineArenaChallenge,
  ensureArena,
  type ArenaBout,
  type ArenaForceInput,
} from "./war/arena";
import {
  acceptMembership,
  allianceById,
  allianceOf,
  applyToAlliance,
  contributeToKitty,
  createAlliance,
  declineMembership,
  demoteMember,
  disbandAlliance,
  giveHelp,
  grantFromKitty,
  inviteToAlliance,
  kickMember,
  kittyDistributionDue,
  runKittyDistribution,
  setKittyDistribution,
  leaveAllianceLocal,
  promoteMember,
  queueAllianceFx,
  removeAllianceMemberRecord,
  removeAllianceMirror,
  returnKittyGrant,
  setTitheRate,
  transferLeadership,
  unlockRallyHeroes,
  addDoctrine,
  removeDoctrine,
  setMemberPermissions,
  touchAlliance,
  AVATAR_PRESETS,
  type AllianceDoctrine,
  type KittyLedgerEntry,
} from "./war/alliances";
import {
  contributeAllianceShip,
  donateToShipyard,
  ensurePersonalShipyard,
  orderAllianceShip,
  payShipCost,
  shipCostBlocker,
  shipNeedsAlliance,
} from "./shipyard";
import {
  addRemotePledge,
  cancelRally,
  createRally,
  departRalliesFor,
  launchRally,
  lockPledgeLocal,
  rallyAudience,
  rallyOf,
  removeRemotePledge,
  setRallyPlan,
  unpledgeLocal,
  type RallyCrossWorldTarget,
} from "./war/rallies";
import {
  ensureReinforcementBin,
  moveGatheredToBin,
  pullSquadFromBin,
  setBinDestination,
  setBinSupplyDefault,
  setBinWaypoint,
  stageSquadInBin,
  stampBinSupplyChoice,
  type BinDestination,
} from "./war/reinforcement-bin";
import { claimCompensation, judgeBeachheadAssaultCompensation } from "./war/compensation";
import { squadDisplayName, squadOf } from "./war/squads";
import {
  addMusterPledge,
  addMusterRejoin,
  arriveMuster,
  createMusterRally,
  disbandMusterRally,
  kickMusterMember,
  leaderCloseMusterRally,
  leaveMuster,
  lockMusterRejoinLocal,
  musterPlaceOptions,
  resolveCrossWorldTarget,
  sanitizeMusterDeployment,
  validateMusterJoin,
  validateMusterRejoin,
  type MusterPlaceOption,
} from "./war/rally-muster";
import {
  dismissReinforcement,
  recallReinforcement,
  sendReinforcement,
} from "./war/alliances";
import { validateAvatarDataUrl } from "./avatar";
import { ACT1_CONFIG, openAct1Front } from "./prologue/act1-battle";
import { prologueState } from "./prologue/prologue-engine";
// Chat + mail, slice A1: the server functions live in their own module (the same
// zod-validated shape as the feedback channel's), so the chat surface cannot grow
// inside this file, and `chat-tests` can reach the rules without a 1000-line import.
import { worldFeedFn, sendWorldFn, chatSyncFn } from "./chat/chat-api";
import type { Battle, BattleHeroSnapshot, BattleSide, ManeuverVector } from "./war/war-types";
import type { SavedFormation, SlotLoads } from "./war/playbook";
import {
  enqueueMuster,
  hireBand,
  hireCost,
  homeGarrisonCap,
  isTroopTier,
  isTroopType,
  musterCost,
  tierUnlocked,
} from "./war/troops";
import {
  hireBandAtBase,
  musterAtBase,
  plantForwardBase,
} from "./war/forward-bases";
import {
  assaultBunker,
  bombardBunker,
  clearEmplacedWreck,
  cutSupplyLine,
  dismantleEmplacedTurret,
  stampKitWreck,
  emplaceTurret,
  feedDepotFromPack,
  garrisonBunker,
  isTurretKind,
  moveBunker,
  placeBunker,
  placeSupplyLine,
  relieveBunker,
  removeSupplyLine,
  repairSupplyLine,
  repositionGarrison,
  stockDepot,
  withdrawBunker,
  type ControllerRef,
  type TroopCounts,
} from "./war/beachheads";
import {
  PACK_GOOD_IDS,
  ensureFieldPack,
  packCarriesModule,
  packDrawModule,
  packLoadGood,
  packLoadSupplies,
  packStowMedpack,
  packStowModule,
  packTakeMedpack,
  packUnloadGood,
  packUnloadSupplies,
  usePackMedpack,
  type PackGoodId,
} from "./ground/field-pack";
import { applyBunkerPresetChange } from "./war/bunker-presets";
import { applyPackKitChange, type PackKitChange } from "./ground/pack-kits";
import { turretPackStateOf } from "./turret-packs";
import {
  loadAccountSaves,
  saveAccountSaves,
  findSaveByGameId,
  loadAllSaves,
  removeAccountSave,
  deleteAccountRecord,
  emptySaves,
  MAX_GAMES,
  loadAccounts,
  saveAccounts,
  loadFeedback,
  saveFeedback,
  deleteChatByAccount,
  loadDeletionWatch,
  saveDeletionWatch,
  loadWorldSites,
  transactWorldSites,
  loadWorldBelts,
  transactWorldBelts,
  loadWorldShips,
  transactWorldShips,
  transactWorldWormhole,
  loadWorldWrecks,
  transactWorldWrecks,
  loadMarket,
  transactMarket,
  upsertPoolShare,
  deletePoolShare,
  deleteAllPoolShares,
  countPoolShares,
  hasPoolShare,
  loadPoolShares,
  savePushSubscription,
  listPushSubscriptions,
  removePushSubscription,
  deletePushSubscriptionsForAccount,
} from "./store";
import { drainPendingPushes } from "./push-outbox";
import { flushPendingPushes, sendDrainedPushes, vapidPublicKey } from "./push-send";
import { foundingReplayGameId, recordFoundingKey } from "./founding-wait";
import {
  aggregatePool,
  computeFloor,
  floorVersion,
  sanitizePoolShare,
  POOL_MAX_SHARES_PER_ACCOUNT,
  type FloorEntry,
} from "./war/command-pool";
import { normalizePhrase as poolNormalizePhrase } from "./war/command-book";
import {
  buyListing,
  cancelListing,
  listItem,
  marketViewFor,
  seedMarketBoard,
  settleMarket,
  sweepMarketFile,
  type ListRequest,
  type MarketFile,
  type MarketOpResult,
  type MarketView,
} from "./market";
import { accrueDailyCheckin, claimRewards, rewardScaleForMarket } from "./rewards";
import { sweepMilestones } from "./milestones";
import { noteFirst } from "./firsts";
import { playerRecordView, recordDirectoryFromRanking, type PlayerRecordView, type RecordDirectoryRow } from "./player-record";
import { craftMedpacks, useMedpack, useMedpackOnHero } from "./medpacks";
import {
  applyExtractorSpend,
  applySpend,
  capacityLeftOf, richnessNow,
  ensureWorldSites,
  isRetiredId,
  snapshotOf,
  zoneDefFor,
  type SpendVerdict,
  type WorldSitesFile,
} from "./living-sites";
import { siteHazardRead } from "./site-hazard";
import { claimSectionSeat, releaseSectionSeat, sectionSeatUntil, sectionSetupUntil } from "./site-sections";
import { beginSiteVisit, endSiteVisit, haulSitePool, siteVisitSetupUntil, stockSitePool, type SiteVisitWhere } from "./site-works";
import { planetDefById } from "./system-view";
import { beltsOfWorld, troopLift, unloadHold, type MiningHold } from "./space-belts";
import { orbitalLevel } from "./research";
import {
  buildWreck,
  ensureSalvage,
  fieldManifestLines,
  salvageItemLine,
  unloadSalvageHold,
  workFieldGear,
  workWreck,
  wreckManifestLines,
  type SalvageItem,
  type ShipSalvageSnapshot,
} from "./salvage";
import { clearOfficerCourse, dropOfficerCourseStep, setOfficerCourse } from "./officer-course";
import {
  clearExplorationQueue,
  clearResearchQueue,
  clearTroopQueue,
  dropExplorationQueueItem,
  dropResearchQueueItem,
  dropTroopQueueItem,
  queueExploration,
  queueResearch,
  queueTroops,
} from "./queues";
import { shipToolOf } from "./ship-tool-seam";
import type { ShipClass } from "./worldmap";
import {
  VICTOR_EXTRACTOR_PULL_PER_HOUR,
  applyClaimFight,
  beltReadFor,
  claimOf,
  collectVictorExtractor,
  mergeRockLives,
  plantVictorExtractor,
  releaseClaim,
  settleVictorExtractors,
  uprootVictorExtractor,
} from "./belt-ledger";
import { consumeCarriedExtractorPack } from "./extractor-pack";
import {
  refineAlloys,
  resolveProductionJobs,
  startArmorJob,
  startComponentJob,
  startHullJob,
  startModuleJob,
  startRepairJob,
  startWeaponJob,
  tendForge,
  type ComponentId,
  type ModuleBuildId,
  type ProdResult,
} from "./production";
import type { ArmorKind } from "./armor";
import { presenceGradeFor, pruneShipPositions, type ShipFrame } from "./ship-positions";
import { sanitizePocketShip } from "./wormhole";
import { shipMassOf } from "./ship-mass";
import { raceBendOf, raceHoldCapacity } from "./race-hulls";
import { judgePass, mergePocketLives, settleWormhole, wormholeReadFor } from "./wormhole-ledger";
import { judgeVictorFight, type VictorFightOutcome } from "./victor-fight";
import {
  settleShipArrivals,
  takeVisitingShip,
  visitingShipReads,
  type ShipJumpPayload,
  type VisitingShipRecord,
} from "./ship-jump";
import { pilotLevelOf } from "./pilot-skills";
import { ensureWorldMap } from "./worldmap";
import { HERO_BY_ID } from "./heroes-data";
import { KNOWN_SERVERS } from "./servers";
import { RAID_JUMP_FUEL_PER_SHIP, RAID_JUMP_SUPPLIES_PER_SHIP, RAID_TRAVEL_OUT_MS } from "./raids";
import { countsByType, drawCohorts, dropTroopsToSite, homeRoster, recallTroopsFromSite, settleSiteGarrison, totalHeads } from "./site-dropship";
import type { TroopType } from "./war/troops";
import {
  fitExtractorFromHold,
  loadExtractorCells,
  plantExtractor,
  serviceExtractor,
  tickExtractors,
  uprootExtractor,
} from "./site-extractors";
import {
  BELT_ROCK_MODIFIER_TABLE,
  ensureModifiers,
  fitModifierPart,
  modifierDef,
  prospectorFitted,
  rollModifierDrop,
  shipCloaked,
  shipMassMult,
  unfitModifierPart,
  type ModifierHostKind,
} from "./modifiers";
import {
  DELETION_FLAG_THRESHOLD,
  deletionDue,
  pendingDeletion,
  recordDeletionRequest,
  scheduleDeletion,
} from "./account-deletion";
import {
  accountForToken,
  normalizeUsername,
  signup as authSignup,
  login as authLogin,
  logout as authLogout,
  verifyPassword as authVerifyPassword,
  revokeAllSessions,
  getAccountEmail,
  setAccountEmail as authSetAccountEmail,
} from "./auth";
import { requestPasswordReset } from "./password-reset";
import {
  AccountBusyError,
  ColonyNotFoundError,
  commitOutbox,
  runWithAccountSaves,
  scanAllianceDirectory,
  transactColony,
  withAccountLock,
} from "./alliance-transact";
import type { AllianceDirectoryEntry } from "./alliance-transact";
import { sendMail } from "./mailbox";

/** Lightweight summary of a game — never full state. */
export interface GameSummary {
  gameId: string;
  name: string;
  race: RaceId | null;
  createdAt: number;
  summary: string;
  activeContent: boolean; // has in-flight expeditions/studies → extra reset guard
}

export interface GameResult {
  ok: boolean;
  signedOut?: boolean;
  error?: string;
  /**
   * Catalogue key for `error` when the refusal has player-facing wording — the
   * client renders it in the player's own language (`t(errorKey)`), and falls
   * back to the plain `error` text when there is none. Set by the engine.
   */
  errorKey?: string;
  state?: GameState;
  games?: GameSummary[];
  activeGameId?: string | null;
  /** The Trading Post's view (market fns only): the server's shelf. */
  market?: MarketView;
}

function summaryOf(st: GameState): GameSummary | null {
  if (!st.race || !st.gameId) return null;
  const domains = Object.values(st.deployedDomains).reduce((a, b) => a + b, 0);
  const activeContent =
    st.expeditions.some((e) => e.status === "out") ||
    st.studies.some((s) => s.status === "studying");
  const summary =
    `${domains} deployed AI · ${st.completedExpeditions} exploration${st.completedExpeditions === 1 ? "" : "s"} · ` +
    `${Math.floor(st.resources.embers)} embers · ${Math.floor(st.resources.supplies)} supplies`;
  return { gameId: st.gameId, name: st.playerName, race: st.race, createdAt: st.createdAt, summary, activeContent };
}

function allSummaries(saves: AccountSaves): GameSummary[] {
  const out: GameSummary[] = [];
  for (const id in saves.games) {
    const sum = summaryOf(saves.games[id]);
    if (sum) out.push(sum);
  }
  return out;
}

// Silence discipline (hidden revelation track): the client NEVER receives raw
// counters. `revelations` ships ONLY as the visible set (resolved + currently
// available — i.e. exactly the glyphs the Lab may render); everything else
// (counters, hunt flag internals, choice-pending internals, reward fields,
// the first-open timestamp, the §8 acknowledgedOnce flag) stays server-side.
// Monetization discipline (V5): the client renders BALANCES and OWNED ITEMS
// (non-secret) but never the ledger entries or the internal idempotency set —
// the server owns the truth (§1.4). Exported so the verification harness can
// assert on a REAL getState payload shape (identical function the handlers use).
export function publicState(st: GameState): GameState {
  // V11 prologue spine: the player's OWN story (stage, sealed height records,
  // squad, final stand, History Book + ash echoes) ships whole — nothing here
  // is server-secret, so the block rides `rest` into the payload untouched.
  const { revelationCounters: _rc, revelationChoice: _rch, revelationFirstOpenAt: _rfo, revelationCorruptionGainMult: _rcm, revelationDrainPerMin: _rdp, revelationChorusMult: _rm, revelationsResolved: _rr, acknowledgedOnce: _ao, currency: _cur, entitlements: _ent, battlePass: _bp, daily: _daily, warReserve: _wr, timeTokenLedger: _ttl, allianceFx: _afx, allianceFxDone: _afxd, pendingPushes: _pp, ...rest } = st;
  void _rc; void _rch; void _rfo; void _rcm; void _rdp; void _rm; void _rr; void _ao; void _cur; void _ent; void _bp; void _daily; void _wr; void _ttl; void _afx; void _afxd; void _pp;
  const vis = new Set(engine.visibleRevelations(st));
  const w = walletView(st);
  return {
    ...(rest as GameState),
    revelations: (st.revelations ?? []).filter((id) => vis.has(id)),
    revelationsResolved: (st.revelationsResolved ?? []).filter((id) => vis.has(id)),
    revelationAnswered: st.revelationChoice === "sealed" || st.revelationChoice === "open",
    revelationHunts: false,
    // The public wallet view omits the internal ledger/idempotency fields by
    // design (§1.4: client renders balances; server owns the truth).
    currency: w.currency as unknown as GameState["currency"],
    entitlements: w.entitlements as unknown as GameState["entitlements"],
    battlePass: w.battlePass as unknown as GameState["battlePass"],
    // V7 daily view (TD5): the client sees the day's list + check-off truth +
    // bonus flag only. `events` (raw dedupe), `rolledAt`, `lastStreakDay` and
    // the TD3 `banked` map stay server-side; favor internals/Oracle thresholds
    // never exist on this surface at all. Devotion total + streak ride along
    // in `rest` (PUBLIC per TD5).
    daily: dailyPublicView(st.daily),
    // TIME TOKENS (owner direction 2026-09-27): the player's own HOLDINGS ship
    // (like a balance — they are the player's possessions and the Cradle Ledger
    // renders them), mapped to the two earned sizes at a non-negative integer.
    // The LEDGER does not: it is the server's append-only idempotency record
    // (which request ids have been spent), exactly as `currency.ledger` is
    // stripped above. Nothing here is purchasable and no price exists anywhere.
    timeTokens: timeTokensPublicView(st.timeTokens),
    // THE TOKEN LOCK (owner Oct 24 2026): the player's own setting, shipped
    // like the holdings it guards — the Stash renders its state and the
    // Cradle board shows the chips locked. Absent reads unlocked.
    timeTokensLocked: st.timeTokensLocked === true,
    // V9 battle engine: every battle ships through the public-view mapper, so
    // server-only internals (war-types internal block; future reinforcement
    // queues etc.) never reach the client. The report LEDGER is public by
    // design (§15.6 — composition/duration/casualties are the History Book's
    // observable source material; the client renders its own battles).
    battles: (Array.isArray(st.battles) ? st.battles : []).filter((b) => !!b && typeof b === "object").map(battlePublicView),
    // RELICS public view: records, dust, reveal — never the hidden XP.
    relics: relicsPublicView(st),
    // V11 prologue spine: the player's own story ledger — ships whole
    // (stage/leaders/heroes/squad/finalStand/historyBook/echoes). No field is
    // server-secret; defensive copy so callers can't mutate server state.
    prologue: st.prologue ? JSON.parse(JSON.stringify(st.prologue)) : st.prologue,
    // B12/B11 reserve view: the observable numbers (energy + the co-op
    // recognition ledger). Troop affordability is NEVER a reserve field —
    // the client reads the real muster roster (state.troops) via
    // availableWeight. `lockedHeroes` (commitment bookkeeping) stays
    // server-side — the battle decisions render the visible side of it.
    warReserve: {
      energy: Math.max(0, Math.trunc(st.warReserve?.energy) || 0),
      cycleId: st.warReserve?.cycleId ?? null,
      aidCredits: Math.max(0, Math.trunc(st.warReserve?.aidCredits) || 0),
      lockedHeroes: {},
    } as GameState["warReserve"],
  };
}

// ------- Contribution leaderboard (recognition goes public) -------
// The world leaderboard: every colony's contribution score + rank (precursor to
// the Server Contribution Award / Emissary leadership seats). The score is
// PUBLIC BY DESIGN (a recognition metric) — but it is computed server-side from
// the SAME engine.contributionScore() formula and ships NO stripped fields:
// acknowledgedOnce and every revelation counter are never read or referenced by
// this surface (see contributionPublicView below — the only public shape).

/** One leaderboard row — rank, colony identity, and the score. Nothing else. */
export interface ContributionRow {
  rank: number;
  /** The colony's id — presence-grade (the arena opponent directory
   *  already publishes it); the Hall of Records addresses records by it. */
  colonyId: string;
  colonyName: string;
  race: RaceId | null;
  score: number;
  /** Cradle level = the five deployed-domain levels summed (public colony state). */
  cradleLevel: number;
  /** The score's four components — how the dent was made. */
  expeditions: number;
  deeds: number;
  codices: number;
  techs: number;
  /** Colony founding timestamp (already used as the ranking tiebreak). */
  foundedAt: number;
}
/** The calling colony's standing + the world's top-N. */
export interface ContributionView {
  me: { rank: number; colonyName: string; score: number; total: number } | null;
  leaders: ContributionRow[];
  total: number;
}
export const CONTRIBUTION_LEADERBOARD_TOP_N = 10;

/**
 * Pure builder for the public contribution payload — the SINGLE function the
 * handler uses, exported so the verification harness can assert the exact shape
 * the client receives (identical function getContributionFn runs). Reads NOTHING
 * but public colony fields; by construction the payload can never contain
 * acknowledgedOnce, revelation counters, or any other stripped field.
 */
export function contributionPublicView(own: GameState | null, all: GameState[]): ContributionView {
  // Own colony must always be representable, even if it wasn't in `all`.
  const states = all.slice();
  if (own && own.race && own.gameId && !states.some((s) => s.gameId === own.gameId)) {
    states.push(own);
  }
  const entries = engine.contributionRanking(states);
  const leaders = entries
    .slice(0, CONTRIBUTION_LEADERBOARD_TOP_N)
    .map((e, i) => ({
      rank: i + 1,
      colonyId: e.gameId,
      colonyName: e.colonyName,
      race: e.race,
      score: e.score,
      cradleLevel: e.cradleLevel,
      expeditions: e.expeditions,
      deeds: e.deeds,
      codices: e.codices,
      techs: e.techs,
      foundedAt: e.createdAt,
    }));
  const me =
    own && own.race && own.gameId
      ? (() => {
          const idx = entries.findIndex((e) => e.gameId === own.gameId);
          if (idx < 0) return null;
          const e = entries[idx];
          return { rank: idx + 1, colonyName: e.colonyName, score: e.score, total: entries.length };
        })()
      : null;
  return { me, leaders, total: entries.length };
}

/** Every colony on this world, each scored at `now` (advance on a throwaway
 *  clone — nothing is persisted, so the leaderboard read is offline-safe and
 *  side-effect free; stuck colonies are skipped, never fatal). */
async function worldColoniesAt(now: number): Promise<GameState[]> {
  const out: GameState[] = [];
  for (const { saves } of await loadAllSaves()) {
    for (const gid in saves.games) {
      const g = saves.games[gid];
      if (!g || typeof g !== "object" || !g.race || !g.gameId) continue; // blank reset slots aren't colonies
      try {
        const clone = JSON.parse(JSON.stringify(g)) as GameState;
        out.push(engine.advance(clone, now));
      } catch (e) {
        console.error("Failed to score colony for leaderboard:", gid, e);
      }
    }
  }
  return out;
}

// Own score + rank + the world's top-10 contribution leaderboard.
const getContributionFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string } & Partial<ContributionView>> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const now = Date.now();
  const colonies = await worldColoniesAt(now);
  let own: GameState | null = null;
  const saves = await loadAccountSaves(accountId);
  if (saves && saves.activeGameId && saves.games[saves.activeGameId]) {
    const g = saves.games[saves.activeGameId];
    if (g && g.race && g.gameId) {
      try {
        own = engine.advance(JSON.parse(JSON.stringify(g)) as GameState, now);
      } catch (e) {
        console.error("Failed to score own colony for leaderboard:", e);
        own = g; // fall back to the raw state — score() only reads monotonic fields
      }
    }
  }
  return { ok: true, ...contributionPublicView(own, colonies) };
});

// ------- THE HALL OF RECORDS (transparency, Nov 6 2026) -------
// The per-player CONTRIBUTION LEDGER: any signed-in player may read any
// colony's record on this world — and the owner's own record comes
// through the SAME fn and the SAME builder (game/player-record.ts), so
// there is one record with two doors and no door sees a different truth.
// The payload is counts and breakdowns of DEEDS only: playerRecordView
// reads a whitelist (no stores, no depot, no positions, no relic
// internals, no revelation counters, no pair keys) and is pinned by
// player-record.test.ts. The arena line is aggregated exactly as the
// public arena ladder aggregates it (every save's bouts, boutId dedupe,
// current season) so the record can never disagree with the ladder.

/** Every save's arena bouts + the world's current season key — the
 *  arenaLadderFn read, verbatim in shape. */
async function worldArenaBouts(): Promise<{ bouts: ArenaBout[]; season: string }> {
  const bouts: ArenaBout[] = [];
  let season = "s1";
  for (const { saves } of await loadAllSaves()) {
    for (const gid in saves.games) {
      const g = saves.games[gid];
      if (!g || typeof g !== "object" || !g.race || !g.gameId) continue;
      try {
        ensureArena(g as GameState);
        for (const b of arenaBoutsOf(g as GameState)) {
          if (b && typeof b.boutId === "string") bouts.push(b);
        }
        const s = arenaSeason(g as GameState);
        if (s > season) season = s;
      } catch (e) {
        console.error("Failed to read arena bouts for player record:", gid, e);
      }
    }
  }
  return { bouts, season };
}

/** One colony's public record, by colony id. The caller's own colony id
 *  returns the identical projection (parity by construction). */
const getPlayerRecordFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional(), colonyId: z.string().min(1).max(128) })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; record?: PlayerRecordView }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const colonies = await worldColoniesAt(Date.now());
  const target = colonies.find((g) => g.gameId === data.colonyId);
  if (!target) return { ok: false, error: "That colony is not on this world." };
  const entries = engine.contributionRanking(colonies);
  const idx = entries.findIndex((e) => e.gameId === data.colonyId);
  const { bouts, season } = await worldArenaBouts();
  const ladder = buildLadderEntries(bouts.filter((b) => b.season === season));
  const record = playerRecordView(target, {
    entry: idx >= 0 ? entries[idx] : null,
    rank: idx >= 0 ? idx + 1 : null,
    totalColonies: entries.length,
    arena: ladder.find((e) => e.colonyId === data.colonyId) ?? null,
    arenaSeason: season,
  });
  return { ok: true, record };
});

/** The Hall's directory: every colony on this world, presence-grade
 *  (identity + the public score), in the ranking's own order — the
 *  arena opponent directory's shape, extended with the score so the
 *  Hall's search reads one list. */
const getRecordDirectoryFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; rows?: RecordDirectoryRow[]; total?: number }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const now = Date.now();
  const colonies = await worldColoniesAt(now);
  const rows = recordDirectoryFromRanking(engine.contributionRanking(colonies));
  // PRESENCE (Nov 9 2026): each row carries the presence-grade
  // summary of that colony's avatar (presencePublicSummary — whether
  // it stands unattended, and the NAME of its ground; never
  // coordinates, never times). This is the poke's door: the Hall
  // shows the Poke button only where this says unattended.
  const presenceByGame = new Map(colonies.map((c) => [c.gameId, presencePublicSummary(c, now)]));
  for (const row of rows) {
    const sum = row.colonyId ? presenceByGame.get(row.colonyId) : undefined;
    if (sum) row.presence = sum;
  }
  return { ok: true, rows, total: rows.length };
});

// ------- LIVING SITES glue (design/living-sites.md) -------
// The world's site ecology lives in its own store document (one per
// world). Reads attach a fresh snapshot to the state being returned;
// launches spend capacity inside transactWorldSites so concurrent
// spends serialize and the finisher is exactly one run.

/** The world's ecology, ensured (every slot holding a living site).
 *  The rare maintenance write (first birth, a replacement raised by a
 *  spend is already persisted by its transaction) goes back through
 *  the transaction so it can never overwrite a concurrent spend. */
async function currentEcologyFile(): Promise<WorldSitesFile> {
  const raw = await loadWorldSites();
  const { file, changed } = ensureWorldSites(raw, Date.now());
  if (!changed) return file;
  return transactWorldSites((f) => ensureWorldSites(f, Date.now()).file);
}

/** Attach the ecology snapshot to a state about to be returned. The
 *  snapshot is a read model — saveAccountSaves strips it back out, so
 *  it never persists into a player's save. A failed attach degrades to
 *  the static catalog (the client's no-ecology fallback), never to a
 *  failed request. */
async function attachEcology(state: GameState): Promise<GameState> {
  try {
    state.siteEcology = snapshotOf(await currentEcologyFile());
  } catch (e) {
    console.warn("[living-sites] ecology attach failed:", (e as Error)?.message || e);
  }
  return state;
}

// The account's currently-active game, advanced to "now" (offline progress).
async function loadActiveState(accountId: string): Promise<GameState | null> {
  const saves = await loadAccountSaves(accountId);
  if (!saves) return null;
  if (!saves.activeGameId || !saves.games[saves.activeGameId]) return null;
  return attachEcology(engine.advance(saves.games[saves.activeGameId], Date.now()));
}

// Write a mutated active game back into the account's multi-game save file.
// Returns true if the save persisted, false if it failed (caller must surface
// the failure — a silent drop is the "badge appears then vanishes" bug).
async function saveActiveState(accountId: string, updated: GameState): Promise<boolean> {
  const saves = await loadAccountSaves(accountId);
  if (!saves || !updated.gameId) {
    console.error(`saveActiveState: cannot save — ${!saves ? "no saves found" : "missing gameId"} for account ${accountId}`);
    return false;
  }
  // PHONE PUSH (push-outbox): entries come OUT of the state before it
  // persists — a persisted queue would re-send on the next load — and
  // go out only once the save has landed. A failed send never fails
  // the save (push-send swallows its own errors).
  const drainedPushes = drainPendingPushes(updated);
  saves.games[updated.gameId] = updated;
  const saved = await saveAccountSaves(accountId, saves);
  if (saved && drainedPushes.length > 0) {
    await sendDrainedPushes(accountId, drainedPushes, Date.now());
  }
  return saved;
}

// Cross-server: deliver pending raid battle results to defender servers.
// Called after engine.advance() resolves battles. Each raid with
// resultPendingDelivery gets POSTed to the defender's /api/raid-result.
//
// DEFENDER-JUDGED SETTLEMENT (Nov 3 2026): the defender applies the
// verdict to its REAL state and answers with the record of what it
// actually took (appliedLoot). On delivery the attacker's provisional
// lootTaken is REPLACED by the applied record — the two ends of the
// transfer are the same goods, field for field. A grounded raid whose
// delivery fails keeps its flag and retries on a later load (the
// defender's application is idempotent); an ungrounded (local/sub)
// raid keeps the old fire-and-clear behavior.
async function flushRaidResultDeliveries(
  accountId: string,
  state: import("./types").GameState,
): Promise<void> {
  const wm = state.worldMap;
  if (!wm?.raids) return;
  const pending = wm.raids.filter((r: any) => r.resultPendingDelivery && r.targetServerId);
  if (pending.length === 0) return;
  const { deliverRaidResult } = await import("./raid-delivery");
  const { coerceRaidLoot } = await import("./raid-resolution");
  const { WORLD_CONFIG } = await import("./world-config");
  let dirty = false;
  for (const raid of pending as any[]) {
    const attackerLosses = raid.attackerLosses
      ? Object.values(raid.attackerLosses as Record<string, number>).reduce((a: number, b: number) => a + (b ?? 0), 0)
      : 0;
    const res = await deliverRaidResult(raid.targetServerId, {
      raidId: raid.id,
      attackerWorldId: WORLD_CONFIG.worldId,
      attackerNames: [...(raid.memberNames ?? [])],
      targetColonyId: raid.targetColonyId,
      won: raid.won ?? false,
      stoodDown: raid.stoodDown === true,
      attackerLosses,
      defenderLosses: raid.defenderLosses ?? 0,
      // COMPENSATION (owner Nov 26 2026): the fight-start committed
      // headcounts, from this server's own judged records (the raid's
      // deployment + the grounding card), so the defender's mismatch
      // judge reads numbers, not claims.
      attackerCommitted: raid.deployment
        ? Object.values(raid.deployment as Record<string, Record<string, number>>).reduce(
            (n, byType) => n + Object.values(byType ?? {}).reduce((m, c) => m + (c ?? 0), 0),
            0,
          )
        : undefined,
      defenderCommitted: raid.defenderGrounding?.garrisonCount,
      lootTaken: raid.lootTaken ?? {},
      // Sub-colony fights carry the place's record (kitty draw per
      // gun, the dry round, the fall facts) so the defender's server
      // applies the fight to the real place (Nov 4 2026).
      ...(raid.subColonyFight ? { subColonyFight: raid.subColonyFight } : {}),
      resolvedAt: Date.now(),
    }).catch((e) => {
      console.warn("[flushRaid] result delivery failed:", e?.message || e);
      return null;
    });
    if (res?.delivered) {
      // Settle against the defender's applied record: attacker credit ==
      // defender deduction, exactly, on both ends of the transfer.
      if (res.appliedLoot) {
        raid.lootTaken = coerceRaidLoot(res.appliedLoot);
        raid.lootSettledAt = Date.now();
      }
      raid.resultPendingDelivery = false;
      dirty = true;
    } else if (!raid.defenderGrounding) {
      // Local verdict (defender on this server): nothing to settle against — clear as before.
      raid.resultPendingDelivery = false;
      dirty = true;
    }
    // Grounded but undelivered: keep the flag; a later load retries.
  }
  if (dirty) {
    const saved = await saveActiveState(accountId, state);
    if (!saved) console.error("[flushRaid] Failed to persist raid result delivery state");
  }
}

// DEFENDER GROUNDING (Nov 3 2026): before a raid against a player colony
// may start its battle, the DEFENDER's side reads its real state into a
// grounding card (raid.defenderGrounding). Same-world targets are read
// locally from the defender's own save; cross-world targets are asked
// via /api/raid-grounding, which answers only for a filed, unresolved
// warning. A definitive refusal (colony gone / no warning on file /
// colony off the map) is recorded as a plain reason and the engine
// stands the raid down — no invented defender ever fights. A transient
// failure leaves the raid ungrounded; a later load retries.
async function groundRaidBattles(
  accountId: string,
  state: import("./types").GameState,
): Promise<void> {
  const wm = state.worldMap;
  if (!wm?.raids) return;
  const candidates = wm.raids.filter((r: any) =>
    (r.status === "deploying" || r.status === "tactical") &&
    !r.tacticalBattle &&
    !r.defenderGrounding &&
    !r.groundingRefused &&
    r.targetColonyId,
  );
  if (candidates.length === 0) return;
  const { requestDefenderGrounding } = await import("./raid-delivery");
  const { findSaveByGameId } = await import("./store");
  const { buildDefenderCardForTarget } = await import("./raid-resolution");
  let dirty = false;
  for (const raid of candidates as any[]) {
    const key = `${raid.targetServerId}:${raid.targetColonyId}`;
    const colony = wm.known?.[key];
    if (!colony) {
      raid.groundingRefused = "That colony is no longer on your map — there is nothing real to fight.";
      dirty = true;
      continue;
    }
    if (raid.targetServerId === WORLD_CONFIG.worldId) {
      // SUB COLONY (Nov 4 2026): the defender is the place's OWNER —
      // their save holds the real record. The card is built from
      // that record (garrison, guns, kitty), never from this
      // attacker's souvenir of the place.
      const targetSaveId =
        colony.status === "sub_colony" ? colony.subClaim?.claimedBy : raid.targetColonyId;
      const found = targetSaveId ? await findSaveByGameId(targetSaveId) : null;
      if (!found) {
        raid.groundingRefused = "That colony no longer stands on this world.";
        dirty = true;
        continue;
      }
      const card = buildDefenderCardForTarget(
        found.saves.games[found.gameId],
        raid.targetColonyId,
        Date.now(),
      );
      if (!card) {
        raid.groundingRefused = "That colony no longer stands on this world.";
        dirty = true;
        continue;
      }
      raid.defenderGrounding = card;
      dirty = true;
      continue;
    }
    const res = await requestDefenderGrounding(raid.targetServerId, { raidId: raid.id, targetColonyId: raid.targetColonyId });
    if (res.ok) {
      raid.defenderGrounding = res.card;
      dirty = true;
    } else if (res.refused === "target_not_found") {
      raid.groundingRefused = "That colony no longer stands on its world.";
      dirty = true;
    } else if (res.refused === "no_raid_on_file") {
      raid.groundingRefused = "The defender's world holds no warning of this raid — the fight cannot be grounded in their real state.";
      dirty = true;
    }
    // Transient failure: leave the raid ungrounded; a later load retries.
  }
  if (dirty) {
    const saved = await saveActiveState(accountId, state);
    if (!saved) console.error("[groundRaid] Failed to persist grounding state");
  }
}

// Get state for the signed-in account: the ACTIVE game's state (advanced), or,
// when there is no active game, the games list. Callers use games to render the
// colony picker / Games modal.
const getState = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional() })
).handler(async ({ data }): Promise<GameResult & { username?: string; showFirstRunNotice?: boolean }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  // Deletion cooldown sweep (owner Oct 24 2026): a lapsed 24h window
  // executes on this touch — if it was THIS account, there is nothing left
  // to read and the client signs out.
  const purged = await sweepDueAccountDeletions();
  if (purged.includes(accountId)) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  // First-Run nudge: owed until the player dismisses it (persisted per account).
  const accounts = await loadAccounts();
  const showFirstRunNotice = !(accounts[accountId]?.noticeDismissed === true);
  if (!saves) return { ok: true, username: accountId, games: [], activeGameId: null, showFirstRunNotice };
  const active = saves.activeGameId && saves.games[saves.activeGameId]
    ? engine.advance(saves.games[saves.activeGameId], Date.now())
    : null;
  // THE ADJUTANT CORRECTION (owner, Nov 12 2026): the posting follows
  // the colony's race — a legacy save still holding another race's
  // adjutant (the old universal grant) is corrected on this touch, and
  // the correction is persisted with the save it rode in on.
  if (active && grantAdjutantPosting(active, Date.now())) {
    try { await saveAccountSaves(accountId, saves); } catch { /* the read still stands */ }
  }
  // PHONE PUSH (push-outbox): the advance above may have queued a
  // strike warning or settlement. Drain + send on this touch, and
  // persist the cleared outbox with the save it rode in on — the
  // adjutant correction's pattern — so no later load can re-send it.
  if (active) {
    const flushedPushes = await flushPendingPushes(accountId, active, Date.now()).catch((e) => {
      console.warn("[getState] push flush failed:", e?.message || e);
      return [] as import("./push-outbox").PendingPush[];
    });
    if (flushedPushes.length > 0) {
      try { await saveAccountSaves(accountId, saves); } catch { /* the read still stands */ }
    }
  }
  // Cross-server: deliver any raid battle results that resolved during advance.
  // flushRaidResultDeliveries saves the state if it delivered anything.
  if (active) {
    // LIVING SITES: every state response carries the world's current
    // ecology (site lives + risen ground), attached fresh.
    await attachEcology(active);
    await flushRaidResultDeliveries(accountId, active).catch((e) =>
      console.warn("[getState] raid delivery flush failed:", e?.message || e),
    );
    // Defender grounding: raids in flight pick up the defender's real
    // numbers (or an honest refusal) so the next advance can start — or
    // stand down — their battles.
    await groundRaidBattles(accountId, active).catch((e) =>
      console.warn("[getState] raid grounding failed:", e?.message || e),
    );
    // A plain read is still an advance: evaluate the kitty's standing
    // distribution rule so a due payout fires on load, leader or not.
    await maybeRunKittyDistribution(active, active.gameId ?? saves.activeGameId ?? "", Date.now());
    // THE TRADING POST settle sweep: sale proceeds, deliveries and
    // returns owed to this colony land on load (the kitty pattern).
    await maybeSettleMarket(accountId, active);
    // THE REWARDS PROGRAM: the daily check-in accrues on the day's
    // first load — claimed later, at the marketplace counter.
    await maybeAccrueCheckinReward(accountId, active);
    // MILESTONE LADDERS (Nov 6 2026): rungs the lifetime books have
    // crossed pay on the same touch, through the same pipe.
    await maybeSweepMilestoneLadders(accountId, active);
  }
  return { ok: true, username: accountId, state: active ? publicState(active) : undefined, games: allSummaries(saves), activeGameId: saves.activeGameId, showFirstRunNotice };
});

// ---------------------------------------------------------------------------
// PHONE PUSH (STRIKE-NOTIFICATIONS-AUDIT §4–§5): the subscription
// doors. Identity is the session token, resolved server-side — the
// client never asserts an account id. The public key is configuration,
// not a secret: it is how a browser ADDRESSES this world's sender when
// it subscribes. The private key never leaves the deployment env.
// ---------------------------------------------------------------------------

/** The world's VAPID public key, or null when this deployment carries
 *  no keys (push stands down honestly — the client shows no door it
 *  cannot walk through). */
const getPushConfigFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; publicKey: string | null }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, publicKey: null };
  return { ok: true, publicKey: vapidPublicKey() };
});

/** Bind this device's push subscription to the signed-in account.
 *  The endpoint is the store key: a re-subscribe refreshes the row. */
const subscribePushFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    subscription: z.object({
      endpoint: z.string().min(1).max(2048),
      keys: z.object({
        p256dh: z.string().min(1).max(256),
        auth: z.string().min(1).max(256),
      }),
    }),
  })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  await savePushSubscription(
    accountId,
    {
      endpoint: data.subscription.endpoint,
      p256dh: data.subscription.keys.p256dh,
      auth: data.subscription.keys.auth,
    },
    Date.now(),
  );
  return { ok: true };
});

/** Unbind one device endpoint — the Settings off switch and the
 *  permission-revocation cleanup both land here. Only the account's
 *  OWN endpoints can be removed through this door. */
const unsubscribePushFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    endpoint: z.string().min(1).max(2048),
  })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const mine = await listPushSubscriptions(accountId);
  if (mine.some((s) => s.endpoint === data.endpoint)) {
    await removePushSubscription(data.endpoint);
  }
  return { ok: true };
});

// Create a new colony/game, set it active, and return its state.
const createGameFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    name: z.string().trim().min(1, "A Cradle needs a name before it can be founded.").max(40),
    race: z.string(),
    // THE FOUNDING KEY (Nov 22 2026): one key per founding arc, minted by
    // the client (game/founding-wait.ts). A founding that already landed
    // under this key is answered with its colony, never a second one.
    foundingKey: z.string().trim().min(1).max(64).optional(),
  })
).handler(async ({ data }): Promise<GameResult & { username?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const id = data.race as RaceId;
  if (!RACES.some((r) => r.id === id)) return { ok: false, error: "Unknown race." };
  // THE world's race lock — authoritative, server-side, read from the world
  // config. Rejects before ANY save write, so a client that (incorrectly)
  // offers another race simply gets a user-readable refusal. Existing colonies
  // of other races are beta artifacts and are deliberately left playable — the
  // lock governs NEW colony creation only.
  const worldErr = worldRaceError(id);
  if (worldErr) return { ok: false, error: worldErr };
  const saves = (await loadAccountSaves(accountId)) ?? emptySaves();

  // THE FOUNDING KEY REPLAY (Nov 22 2026): this exact founding already
  // landed — the player is re-asking because the first answer never
  // reached them (the founding-hang fix). Answer with the colony the key
  // already made, set active exactly as the original founding left it.
  // Founding the same intent twice must never found two colonies.
  const replayId = foundingReplayGameId(saves, data.foundingKey);
  if (replayId) {
    saves.activeGameId = replayId;
    await saveAccountSaves(accountId, saves);
    const existing = engine.advance(saves.games[replayId], Date.now());
    await attachEcology(existing);
    return { ok: true, state: publicState(existing), activeGameId: replayId, username: accountId };
  }

  // If the account holds a PENDING colony slot (a Reset wiped it back to the
  // race-selection screen, race is null), re-init THAT same slot with the new
  // race + name rather than consuming a fresh MAX_GAMES slot.
  const pending = saves.activeGameId && saves.games[saves.activeGameId] && !saves.games[saves.activeGameId].race
    ? saves.games[saves.activeGameId]
    : Object.values(saves.games).find((g) => !g.race) || null;
  if (pending) {
    const now = Date.now();
    const fresh = engine.newGame(data.name, id, now);
    // THE ADJUTANT (owner, Nov 1 2026): founding posts the colony's
    // adjutant — assigned staff, granted with the colony itself.
    grantAdjutantPosting(fresh, now);
    fresh.gameId = pending.gameId;
    // ADVANCE BEFORE ANSWERING: a brand-new colony must pass through
    // engine.advance (which runs ensureHomeGround) before it is saved
    // or answered, mirroring the founding-replay path above — otherwise
    // the client receives a state with no home ground and walls at
    // "Step onto the home ground".
    const advancedPending = engine.advance(fresh, Date.now());
    saves.games[pending.gameId!] = advancedPending;
    saves.activeGameId = pending.gameId!;
    recordFoundingKey(saves, data.foundingKey, pending.gameId!);
    await saveAccountSaves(accountId, saves);
    await attachEcology(advancedPending);
    return { ok: true, state: publicState(advancedPending), activeGameId: pending.gameId, username: accountId };
  }

  // The Fall's slot is the story's own seat, not a colony — it never consumes
  // one of the account's colony slots.
  const colonySlots = Object.keys(saves.games).filter((id) => id !== ACT1_CONFIG.gameId).length;
  if (colonySlots >= MAX_GAMES) {
    return { ok: false, error: `Each account can hold up to ${MAX_GAMES} colonies. Delete one to found another.` };
  }
  const now = Date.now();
  const gameId = "g" + now.toString(36) + Math.random().toString(36).slice(2, 6);
  const st = engine.newGame(data.name, id, now);
  // THE ADJUTANT (owner, Nov 1 2026): founding posts the colony's
  // adjutant — assigned staff, granted with the colony itself.
  grantAdjutantPosting(st, now);
  st.gameId = gameId;
  // ADVANCE BEFORE ANSWERING: a brand-new colony must pass through
  // engine.advance (which runs ensureHomeGround) before it is saved
  // or answered, mirroring the founding-replay path above — otherwise
  // the client receives a state with no home ground and walls at
  // "Step onto the home ground".
  const advanced = engine.advance(st, Date.now());
  saves.games[gameId] = advanced;
  saves.activeGameId = gameId;
  recordFoundingKey(saves, data.foundingKey, gameId);
  await saveAccountSaves(accountId, saves);
  await attachEcology(advanced);
  return { ok: true, state: publicState(advanced), activeGameId: gameId, username: accountId };
});

// List game summaries only (never full state).
const listGamesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; games?: GameSummary[]; activeGameId?: string | null }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  const saves = await loadAccountSaves(accountId);
  if (!saves) return { ok: true, games: [], activeGameId: null };
  const now = Date.now();
  for (const id in saves.games) saves.games[id] = engine.advance(saves.games[id], now);
  return { ok: true, games: allSummaries(saves), activeGameId: saves.activeGameId };
});

// Set which game is active and return that game's (advanced) state.
const switchGameFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), gameId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.games[data.gameId]) return { ok: false, error: "Colony not found." };
  saves.activeGameId = data.gameId;
  // Same adjutant correction as getState: switching INTO a colony
  // posts (or corrects to) that colony's own race adjutant.
  grantAdjutantPosting(saves.games[data.gameId], Date.now());
  await saveAccountSaves(accountId, saves);
  const st = engine.advance(saves.games[data.gameId], Date.now());
  await attachEcology(st);
  return { ok: true, state: publicState(st), activeGameId: data.gameId };
});

// Wipe a game's progress and return the player ALL THE WAY back to race
// selection, so they pick a NEW race AND name for that game slot (owner change —
// not the old "same race + name fresh colony"). The slot is blanked (race null)
// and kept active; createGameFn re-inits it with the new choice.
const resetGameFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), gameId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.games[data.gameId]) return { ok: false, error: "Colony not found." };
  const blank = engine.blankColony(Date.now());
  blank.gameId = data.gameId;
  saves.games[data.gameId] = blank;
  saves.activeGameId = data.gameId;
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(blank), activeGameId: data.gameId };
});

// Delete a game. Cannot delete the last game (that requires trashing the
// whole account). If the deleted game was active, the newest remaining one
// becomes active.
const deleteGameFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), gameId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.games[data.gameId]) return { ok: false, error: "Colony not found." };
  const remaining = Object.keys(saves.games).filter((id) => id !== data.gameId);
  if (remaining.length === 0) {
    return { ok: false, error: "This is your only colony. Delete the entire account (Account section) instead." };
  }
  delete saves.games[data.gameId];
  if (saves.activeGameId === data.gameId) {
    let next: string | null = null;
    let maxCreated = -1;
    for (const id of remaining) {
      const t = saves.games[id].createdAt || 0;
      if (t > maxCreated) { maxCreated = t; next = id; }
    }
    saves.activeGameId = next;
  }
  await saveAccountSaves(accountId, saves);
  const active = saves.activeGameId ? engine.advance(saves.games[saves.activeGameId], Date.now()) : null;
  return { ok: true, state: active ? publicState(active) : undefined, activeGameId: saves.activeGameId };
});

// ACCOUNT DELETION (owner Oct 24 2026 — confirmations packet, ruling 2).
// Deleting an account is a THREE-STEP safeguard, never a one-tap end:
//   (a) CONFIRM — the request demands the account's username AND its real
//       password, verified on the server against the stored hash, plus the
//       client's explicit "I understand" (TrashConfirm).
//   (b) COOLDOWN — a confirmed request only SCHEDULES the deletion, 24
//       hours out. The account keeps working; the player sees the execute
//       time and can CANCEL any moment inside the window. When the window
//       lapses the deletion executes on the account's next server touch
//       (sweepDueAccountDeletions runs inside getState, login, and every
//       deletion door below).
//   (c) THE WATCH — every confirmed request is counted per UTC day in the
//       deletion watch (store: account_ops / data/account-ops.json); a day
//       passing 10 requests raises a persistent review flag and a server
//       log line, because a mass-deletion day "could be something
//       nefarious" (owner). No admin panel exists yet — the watch record
//       is the inspectable surface.

/** Destroy an account completely: saves, the account record, its chat and
 *  mail (D13: hard-deleted, threads closed), and every session. This is the
 *  ONLY destruction path — reached when a cooldown lapses, never directly. */
async function purgeAccount(accountId: string): Promise<void> {
  await removeAccountSave(accountId);
  await deleteAccountRecord(accountId);
  // D13: the account's chat and mail go with it — messages HARD-DELETED and its
  // threads CLOSED, so the other participant keeps the thread and their own lines.
  // Nothing of the deleted colony's voice survives anywhere on the world.
  await deleteChatByAccount(accountId);
  // The phone doors go with it too: a deleted account keeps no push
  // subscriptions (the revokeAllSessions sweep's sibling).
  await deletePushSubscriptionsForAccount(accountId);
  await revokeAllSessions(accountId);
}

/** Execute every deletion whose 24h window has lapsed. Returns the purged
 *  account ids. Called on the game's ordinary touches so a lapsed deletion
 *  lands promptly without a cron: getState, login, and the deletion doors. */
async function sweepDueAccountDeletions(): Promise<string[]> {
  const accounts = await loadAccounts();
  const now = Date.now();
  const due = Object.entries(accounts)
    .filter(([, rec]) => deletionDue(rec, now))
    .map(([id]) => id);
  for (const id of due) {
    console.warn(`[account-deletion] cooldown lapsed — executing deletion of "${id}".`);
    await purgeAccount(id);
  }
  return due;
}

type DeletionResult = {
  ok: boolean;
  signedOut?: boolean;
  error?: string;
  /** a deletion stands scheduled (the account is NOT deleted yet) */
  pendingDeletion?: boolean;
  /** epoch ms at which a scheduled deletion executes */
  executeAt?: number;
};

/** The CONFIRM door: verifies username + password on the server, then
 *  SCHEDULES the deletion 24h out and records the request on the watch.
 *  Response carries the execute time; the client stays signed in. */
const trashAccountFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), username: z.string(), password: z.string() })
).handler(async ({ data }): Promise<DeletionResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const purged = await sweepDueAccountDeletions();
  if (purged.includes(accountId)) return { ok: false, signedOut: true, error: "Not signed in." };
  if (normalizeUsername(data.username) !== accountId) {
    return { ok: false, error: "That username does not match this account." };
  }
  if (!(await authVerifyPassword(accountId, data.password))) {
    return { ok: false, error: "Incorrect password. Nothing was deleted." };
  }
  const accounts = await loadAccounts();
  const rec = accounts[accountId];
  if (!rec) return { ok: false, signedOut: true, error: "Not signed in." };
  const standing = pendingDeletion(rec);
  if (standing) {
    // Already scheduled: the same door pressed again changes nothing and
    // does not double-count the watch.
    return { ok: true, pendingDeletion: true, executeAt: standing.executeAt };
  }
  const stamp = scheduleDeletion(Date.now());
  rec.deletionRequestedAt = stamp.requestedAt;
  rec.deletionExecuteAt = stamp.executeAt;
  accounts[accountId] = rec;
  await saveAccounts(accounts);
  const watch = await loadDeletionWatch();
  const outcome = recordDeletionRequest(watch, accountId, stamp.requestedAt);
  await saveDeletionWatch(watch);
  if (outcome.newlyFlagged) {
    console.warn(
      `[account-deletion] WATCH FLAG: ${outcome.count} deletion requests on ${outcome.day} (threshold ${DELETION_FLAG_THRESHOLD}) — flagged for review. Watch record: account_ops / data/account-ops.json.`
    );
  }
  return { ok: true, pendingDeletion: true, executeAt: stamp.executeAt };
});

/** CANCEL a scheduled deletion inside its window — the account returns to
 *  normal, untouched. Refused once the window has lapsed (the sweep will
 *  already have executed it). */
const cancelAccountDeletionFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<DeletionResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const purged = await sweepDueAccountDeletions();
  if (purged.includes(accountId)) return { ok: false, signedOut: true, error: "Not signed in." };
  const accounts = await loadAccounts();
  const rec = accounts[accountId];
  if (!rec || !pendingDeletion(rec)) return { ok: true };
  delete rec.deletionRequestedAt;
  delete rec.deletionExecuteAt;
  accounts[accountId] = rec;
  await saveAccounts(accounts);
  return { ok: true };
});

/** The account's deletion standing, for the settings surface: whether a
 *  deletion is scheduled and the exact time it executes. */
const accountDeletionStatusFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<DeletionResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const purged = await sweepDueAccountDeletions();
  if (purged.includes(accountId)) return { ok: false, signedOut: true, error: "Not signed in." };
  const accounts = await loadAccounts();
  const standing = pendingDeletion(accounts[accountId]);
  return standing
    ? { ok: true, pendingDeletion: true, executeAt: standing.executeAt }
    : { ok: true };
});

const launchFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), zoneId: z.string(), scientists: z.number().int().min(1).max(99) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  // LIVING SITES (design/living-sites.md): the destination must be a
  // LIVING site — a catalog site or risen ground — and not retired.
  const now = Date.now();
  const ecoFile = await currentEcologyFile();
  const zone = zoneDefFor(ecoFile, data.zoneId);
  if (!zone) return { ok: false, error: "Unknown destination.", state: publicState(st) };
  if (isRetiredId(ecoFile, data.zoneId)) {
    return { ok: false, error: `${zone.name} is spent — that ground has retired. New ground has risen on its slot; the living sites are in the picker.`, state: publicState(st) };
  }
  // Eligibility pre-check on a throwaway clone with a read-only
  // ecology: the engine's verdict is deterministic, so a refusal here
  // is the launch's refusal — and spends NO capacity.
  const readEco: engine.ExpeditionEcology = {
    zoneFor: (id) => zoneDefFor(ecoFile, id),
    isRetired: (id) => isRetiredId(ecoFile, id),
    spend: () => null,
  };
  const probe = engine.launchExpedition(JSON.parse(JSON.stringify(st)) as GameState, data.zoneId, data.scientists, now, readEco);
  if (!probe.ok) return { ok: false, error: probe.error, state: publicState(st) };
  // THE SPEND — inside the world-sites transaction, so launches across
  // every player on this world serialize here: capacity is spent once,
  // and exactly one run's spend can cross zero (the finisher).
  const expeditionId = "exp-" + now + "-" + accountId + "-" + Math.floor(Math.random() * 1e6);
  let verdict: SpendVerdict | null = null;
  let sectionFull = false;
  try {
    verdict = await transactWorldSites((file) => {
      const f = ensureWorldSites(file, now).file;
      // SITE SECTIONS (owner Oct 27 2026): claim this party's seat on
      // the section FIRST, inside the same transaction — five parties
      // at once is a hard count under concurrency, and a full section
      // refuses BEFORE any capacity is spent.
      if (!claimSectionSeat(f, data.zoneId, expeditionId, accountId, sectionSeatUntil(zone, now), sectionSetupUntil(zone, now), now)) {
        sectionFull = true;
        return null;
      }
      return applySpend(f, data.zoneId, expeditionId, data.scientists, now);
    });
  } catch (e) {
    console.error("[living-sites] spend transaction failed:", (e as Error)?.message || e);
    return { ok: false, error: "The country's ledger is busy — try that launch again in a moment.", state: publicState(st) };
  }
  if (sectionFull) {
    return { ok: false, error: `${zone.name}'s section is fully worked — five parties are on that ground. A section holds five; come back when a team comes home.`, state: publicState(st) };
  }
  if (!verdict) return { ok: false, error: "Unknown destination.", state: publicState(st) };
  if (verdict.retired) {
    // Another run spent the site's last capacity between the check
    // and the spend. Nothing was charged — the refusal is honest.
    return { ok: false, error: `${zone.name} is spent — that ground has retired. New ground has risen on its slot; the living sites are in the picker.`, state: publicState(st) };
  }
  const liveEco: engine.ExpeditionEcology = {
    zoneFor: (id) => zoneDefFor(ecoFile, id),
    isRetired: (id) => isRetiredId(ecoFile, id),
    spend: () => verdict,
    expeditionId,
  };
  const res = engine.launchExpedition(st, data.zoneId, data.scientists, now, liveEco);
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
    // The response carries the POST-spend ecology (this launch thinned
    // the site; a finisher retired it and raised new ground).
    await attachEcology(res.state);
  } else if (!res.ok) {
    // Unreachable by construction (the clone pre-check passed on the
    // same state and moment) — logged loudly if it ever happens: the
    // spend stands recorded against an expedition id that never flew.
    console.error("[living-sites] launch refused after spend:", res.error, expeditionId);
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// ============================================================================
// THE SITE BUILD (Nov 7 2026) — sites as PLACES. Entering a site in
// person claims a seat on its section in the world ecology (the
// party-of-five law, game/site-sections.ts — the same claim an
// expedition launch makes, inside the same transaction) and opens
// the colony's one visit record. Leaving — ONLY through the pickup
// point (the host page calls leaveSiteFn from the ground's
// step-through, or the Fall) — releases the seat. The visit seat
// lease is 30 minutes, refreshed by every site verb; a crashed tab's
// seat frees itself when the lease lapses (pruneStaleWorkers).
// ============================================================================

const SITE_VISIT_LEASE_MS = 30 * 60_000;

function siteVisitKey(accountId: string): string {
  return `visit:${accountId}`;
}

const enterSiteFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), zoneId: z.string().min(1).max(128), heroId: z.string().max(128).optional(), worldId: z.string().min(1).max(128).optional() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  // THE SITE DOOR (Nov 14 2026): the visit is stamped with the
  // world the player stepped in from — the host page names it (the
  // arrival ground abroad; absent = the home world). An id that is
  // no planet on the chart falls back to home rather than stamping
  // a fiction onto the record.
  const where: SiteVisitWhere =
    data.worldId && data.worldId !== WORLD_CONFIG.worldId && planetDefById(data.worldId, WORLD_CONFIG.worldId)
      ? { worldId: data.worldId, worldName: planetDefById(data.worldId, WORLD_CONFIG.worldId)!.name }
      : { worldId: WORLD_CONFIG.worldId, worldName: WORLD_CONFIG.worldName };
  const now = Date.now();
  const ecoFile = await currentEcologyFile();
  const zone = zoneDefFor(ecoFile, data.zoneId);
  if (!zone) return { ok: false, error: "Unknown destination.", state: publicState(st) };
  if (isRetiredId(ecoFile, data.zoneId)) {
    return { ok: false, error: `${zone.name} is spent — that ground has retired. New ground has risen on its slot.`, state: publicState(st) };
  }
  // The colony-side refusal (a visit already open) is deterministic —
  // probe it on a clone BEFORE claiming a seat, like launchFn does.
  const probe = beginSiteVisit(JSON.parse(JSON.stringify(st)) as GameState, zone, data.heroId ?? null, now, where);
  if (!probe.ok) return { ok: false, error: probe.error, state: publicState(st) };
  let sectionFull = false;
  try {
    await transactWorldSites((file) => {
      const f = ensureWorldSites(file, now).file;
      if (!claimSectionSeat(f, data.zoneId, siteVisitKey(accountId), accountId, now + SITE_VISIT_LEASE_MS, siteVisitSetupUntil(now), now)) {
        sectionFull = true;
      }
      return null;
    });
  } catch (e) {
    console.error("[site-build] enter seat transaction failed:", (e as Error)?.message || e);
    return { ok: false, error: "The country's ledger is busy — try stepping in again in a moment.", state: publicState(st) };
  }
  if (sectionFull) {
    return { ok: false, error: `${zone.name}'s section is fully worked — five parties are on that ground. A section holds five; come back when a party comes home.`, state: publicState(st) };
  }
  const res = beginSiteVisit(st, zone, data.heroId ?? null, now, where);
  if (!res.ok) return { ok: false, error: res.error, state: publicState(st) };
  // FIRSTS (Nov 9 2026): the first site ever walked pays its first.
  noteFirst(st, "site-walked");
  // A returning visit settles the machines that worked while the
  // colony was away (their hoppers offload into the pool).
  await settleSiteExtractors(st, data.zoneId, now);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  await attachEcology(st);
  return { ok: true, state: publicState(st) };
});

const leaveSiteFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const visit = st.siteVisit ?? null;
  if (visit) {
    const now = Date.now();
    // The final settle at the door: what the machines pulled up to
    // this moment is spent and banked before the visit closes.
    await settleSiteExtractors(st, visit.zoneId, now);
    try {
      await transactWorldSites((file) => {
        const f = ensureWorldSites(file, now).file;
        releaseSectionSeat(f, visit.zoneId, siteVisitKey(accountId));
        return null;
      });
    } catch (e) {
      // Best effort: the lease frees the seat on its own if the
      // ledger is busy — never trap a player on a site over it.
      console.error("[site-build] leave seat release failed:", (e as Error)?.message || e);
    }
    endSiteVisit(st);
    const saved = await saveActiveState(accountId, st);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
    await attachEcology(st);
  }
  return { ok: true, state: publicState(st) };
});

/** Stock the site pool's feed from home stores (site-works verb). */
const siteStockPoolFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), zoneId: z.string().min(1).max(128), qty: z.number().int().min(1).max(1_000_000) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = stockSitePool(st, data.zoneId, data.qty, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

/** Haul the site pool home (the supply run's return leg). Settles
 *  first, so the hoppers' yield rides home on the same trip. */
const siteHaulPoolFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), zoneId: z.string().min(1).max(128) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    haulSitePool(st, data.zoneId, ctx.now);
    return { ok: true };
  })
);

/** UNLOAD A BELT HOLD (space chapter Phase 3): the client reports
 *  the hold its own cutting filled (the belt scene is client-flown,
 *  like the ground machines' heartbeat); the server credits the
 *  colony's real stores through unloadHold and answers the receipt.
 *  TRUST SEAM, named in the design sheet: v1 trusts the reported
 *  hold (the session's cutting is client-side); the anti-forgery
 *  pass — server-witnessed cutting or a signed session ledger — is
 *  the multiplayer hardening this verb's shape already fits. */
const beltUnloadFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    embers: z.number().min(0).max(1_000_000),
    alloys: z.number().min(0).max(1_000_000),
    // Plasma traces (wave 3): optional — holds cut before the trace
    // existed simply never report it.
    plasma: z.number().min(0).max(1_000_000).optional(),
  })
).handler(async ({ data }): Promise<GameResult & { moved?: { embers: number; alloys: number; plasma: number } }> =>
  withColony(data.token, async (st) => {
    const plasma = data.plasma ?? 0;
    const hold: MiningHold = { units: data.embers + data.alloys + plasma, embers: data.embers, alloys: data.alloys, plasma };
    const moved = unloadHold(st.resources, hold);
    // FIRSTS (Nov 9 2026): ore arriving home is the server's only
    // proof a rock was mined — the first unload of mined units pays.
    if (moved.embers + moved.alloys + moved.plasma > 0) noteFirst(st, "rock-mined");
    return { ok: true, moved };
  })
);

// ---- the belt ledger (space follow-ons, Nov 9 2026) ----------------------
// Victor claims + rock lives are WORLD truth (game/belt-ledger.ts,
// persisted via store's world_belts singleton). These verbs are the
// colony-facing doors: the read (satellite-honest — your own garrison
// in full, everyone else's holder + date only), the lives merge (a
// belt session's worked rocks, monotonic), the landing-fight settle
// (the fight is judged server-side from the REAL roster and the REAL
// garrison — victor-fight.ts — and the claim moves only through
// resolveVictorClaim), and the recall (garrison home, claim released).

/** THE LEDGER READ: claims over this world + the rocks' lives, as
 *  this colony may see them (beltReadFor carries the honesty rule). */
const beltLedgerFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    // Claim extractors settle on the read (wave 3): their hoppers
    // fill from the rocks' lives whether or not anyone is watching.
    const file = await transactWorldBelts((f) => {
      settleVictorExtractors(f, WORLD_CONFIG.worldId, ctx.now);
      return f;
    });
    const read = beltReadFor(file, ctx.colonyId);
    // Piloted jumps (follow-ons F3): due arrivals settle into
    // standing visiting hulls on this read, and the stand lists
    // them — a berthing is mailed once, as it lands.
    const wm = ensureWorldMap(st);
    const berthedBefore = new Set((wm.visitingShips ?? []).map((v) => v.jumpId));
    if (settleShipArrivals(st, ctx.now) > 0) {
      for (const v of wm.visitingShips ?? []) {
        if (berthedBefore.has(v.jumpId)) continue;
        sendMail(st, {
          from: "system",
          fromName: "The Berth",
          subject: `🛸 ${v.ship.name} has berthed from ${v.originWorldName}`,
          body:
            `${v.ship.name} (${v.ship.shipClass}) stands at this colony's berth, flown in by ${v.pilot.name} from ${v.originWorldName}. ` +
            `The belt stand lists her with a jump-home door.`,
          category: "alert",
          sentAt: ctx.now,
        });
      }
    }
    read.visiting = visitingShipReads(st);
    return { ok: true, value: read };
  })
);

/** A belt session's worked lives, merged into the world file. A
 *  rock's workedUnits only ever rises (mergeRockLives). MODIFIER
 *  SALVAGE (Nov 21 2026): a rock this sync works to its END — its
 *  worked units reaching its whole yield — rolls the belt table for
 *  the syncing colony, once per rock (the crossing is read off the
 *  world file before the merge, so a spent rock never re-rolls). */
const beltLivesSyncFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    lives: z.record(z.string(), z.number().min(0).max(1_000_000_000)),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const before = await loadWorldBelts();
    const rocks = beltsOfWorld(WORLD_CONFIG.worldId).flatMap((b) => b.rocks);
    const finishedNow: string[] = [];
    for (const [rockId, worked] of Object.entries(data.lives)) {
      const rock = rocks.find((r) => r.id === rockId);
      if (!rock) continue;
      const wasSpent = (before.rockLives[rockId]?.workedUnits ?? 0) >= rock.yieldTotal;
      if (!wasSpent && worked >= rock.yieldTotal) finishedNow.push(rockId);
    }
    const merged = await transactWorldBelts((file) => mergeRockLives(file, data.lives));
    let modifierDrop: string | null = null;
    for (const _rockId of finishedNow) {
      const part = rollModifierDrop(st, BELT_ROCK_MODIFIER_TABLE, Math.random, {
        prospector: prospectorFitted(st),
      });
      if (part) {
        modifierDrop = part.lines
          .map((id) => modifierDef(id)?.name ?? id)
          .join(" + ");
      }
    }
    return { ok: true, value: { merged, modifierDrop } };
  })
);

// ---- the ship positions (space stitch, Nov 21 2026) ------------------
// The scan intel law's doors (game/ship-positions.ts): a flying
// session POSTS its own hull's stand (frame + position in it) on
// a heartbeat; a scanner READS every foreign hull in his sector
// as PRESENCE-GRADE only — bearing point + distance band, judged
// server-side off the world record. The cloak is judged at the
// post from the colony's REAL fit records (shipCloaked) and a
// cloaked hull is filtered inside presenceGradeFor: she never
// reaches the wire at all. Coordinates of another player's ship
// are never a response this API gives.

/** THE POST: my hull's stand, or null to strike it (parked,
 *  landed, left the seat). The record is the truth for exactly
 *  SHIP_POSITION_TTL_MS past the last post. */
const shipPositionPostFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    position: z.object({
      frame: z.enum(["planet", "belt", "pocket"]),
      beltIndex: z.number().int().min(0).max(2).nullable(),
      x: z.number().min(-1_000_000).max(1_000_000),
      z: z.number().min(-1_000_000).max(1_000_000),
      altitudeM: z.number().min(0).max(10_000),
    }).nullable(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    await transactWorldShips((file) => {
      pruneShipPositions(file, ctx.now);
      if (!data.position) {
        delete file.ships[ctx.colonyId];
      } else {
        file.ships[ctx.colonyId] = {
          colonyId: ctx.colonyId,
          frame: data.position.frame as ShipFrame,
          beltIndex: data.position.frame === "belt" ? data.position.beltIndex : null,
          x: data.position.x,
          z: data.position.z,
          altitudeM: data.position.altitudeM,
          cloaked: shipCloaked(st, "command"),
          updatedAt: ctx.now,
        };
      }
    });
    return { ok: true };
  })
);

/** THE FOREIGN READ: presence-grade contacts for the caller's
 *  sector — the caller's own stand prices the grades; the answer
 *  carries bearing points and bands, nothing else (the law). */
const shipScanFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    frame: z.enum(["planet", "belt", "pocket"]),
    beltIndex: z.number().int().min(0).max(2).nullable(),
    x: z.number().min(-1_000_000).max(1_000_000),
    z: z.number().min(-1_000_000).max(1_000_000),
    rangeM: z.number().min(0).max(10_000),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (_st, ctx) => {
    const file = await loadWorldShips();
    const contacts = presenceGradeFor(file, {
      colonyId: ctx.colonyId,
      frame: data.frame as ShipFrame,
      beltIndex: data.frame === "belt" ? data.beltIndex : null,
      x: data.x,
      z: data.z,
      rangeM: data.rangeM,
    }, ctx.now);
    return { ok: true, value: { contacts } };
  })
);

// ---- the wormhole (Nov 21 2026) --------------------------------------
// One wormhole per world (game/wormhole-ledger.ts, persisted via
// store's world_wormhole singleton): her cycle, her budget, her
// pocket. The verbs are the colony-facing doors: the read (her
// class + her spots — the scan's allowed facts; her remaining
// budget and her clock NEVER ride it, the owner's no-numbers
// law), the pass (judged server-side: the mass is computed from
// the colony's REAL records, and any remainder passes — she
// closes behind the ship that spends her last pound), and the
// pocket record sync (his ship's stand inside, the machines
// pattern: a record, not an action).

/** THE WORMHOLE READ: settle her clock, then read what the
 *  gravimetric scan may know — open or gone, her class, her
 *  spots, the pocket's shared wear — plus the caller's own
 *  pocket record off his save (his ship inside, if she stands
 *  there). */
const wormholeReadFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const read = await transactWorldWormhole((file) => {
      settleWormhole(file, WORLD_CONFIG.worldId, ctx.now);
      return wormholeReadFor(file);
    });
    return { ok: true, value: { ...read, pocketShip: sanitizePocketShip(st.wormholePocketShip) } };
  })
);

/** THE PASS: one ship through the wormhole, either direction.
 *  Her mass is computed HERE from real records — her class off
 *  the colony's shipyard (the same hull the ground flies), her
 *  fit off the loadout record, her cargo the reported hold
 *  clamped to her class's hold capacity (the beltUnloadFn trust
 *  seam, named: the space scene is client-flown; the clamp is
 *  the bound). The judge is the owner's rule: any remainder
 *  passes; the full mass debits; she closes behind the ship
 *  that spends her last pound. The answer carries no number of
 *  hers — passed, and whether she closed behind him. */
const wormholePassFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    direction: z.enum(["in", "out"]),
    holdUnits: z.number().min(0).max(1_000_000),
    buggyAboard: z.boolean(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const wm = ensureWorldMap(st);
    const cls = (wm.shipyard?.ships?.[0]?.class ?? "scout") as ShipClass;
    const fit = st.vehicleFits?.ship;
    const holdUnits = Math.min(Math.max(0, data.holdUnits), raceHoldCapacity(st.race, cls, 4));
    // MASS CONVERGENCE (merge wave 2): the debit reads THE one mass
    // source (game/ship-mass.ts) with the as-fitted read's own truth —
    // the gun masses only when her fitted kind stands backed and
    // lawful, and fitted modifier lines (Lightening) bend the total
    // through the modifier system's shipMassMult. Rounded, as the
    // shipped debit always was.
    const mass = Math.round(
      shipMassOf({
        cls,
        fitGun: fit?.gunKind && mountBacked(st, "ship") && gunClassAllowed(cls, fit.gunKind) ? fit.gunKind : null,
        fitTier: fit?.tier ?? 0,
        holdUnits,
        buggyAboard: data.buggyAboard,
        massMult: shipMassMult(st, "command"),
        // Her race's design tilt on the hull line (race-hulls.ts):
        // a Grays hull crosses lighter, a Nephilim heavier — the
        // wormhole judge debits the ship she actually is.
        hullMult: raceBendOf(st.race).massMult,
      }).total,
    );
    const verdict = await transactWorldWormhole((file) => judgePass(file, WORLD_CONFIG.worldId, mass, ctx.now));
    if (!verdict.passed) {
      return { ok: false, error: "She's gone — the wormhole isn't there to pass." };
    }
    return { ok: true, value: { closedBehind: verdict.closedBehind } };
  })
);

// ---- salvage (Nov 22 2026) --------------------------------------
// Wrecks + battlefield gear (game/salvage.ts, game/wreck-ledger.ts):
// WORLD objects — any pilot may work them with a fitted SALVAGE
// module, no ownership gate (the owner's law). The doors judge
// from the caller's REAL records: the module from his own fit, the
// hold from his own ship class, range from his own posted stand
// (the shipScanFn trust pattern — his session's truth, clamped).
// The fates were rolled when she fell; the manifest read carries
// what survived, one fact per line, and nothing else.

const salvageReadFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async () => {
    const file = await loadWorldWrecks();
    return {
      ok: true,
      value: {
        wrecks: file.wrecks.map((w) => ({ ...w, manifest: wreckManifestLines(w) })),
        fields: file.fields.map((f) => ({ ...f, manifest: fieldManifestLines(f) })),
      },
    };
  }),
);

const workWreckFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    wreckId: z.string().max(128),
    frame: z.enum(["planet", "belt", "pocket"]),
    beltIndex: z.number().int().min(0).max(2).nullable(),
    x: z.number().min(-1_000_000).max(1_000_000),
    z: z.number().min(-1_000_000).max(1_000_000),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const wm = ensureWorldMap(st);
    const cls = (wm.shipyard?.ships?.[0]?.class ?? "scout") as ShipClass;
    const toolKind = shipToolOf(st);
    const lvl = orbitalLevel(st.techsResearched ?? []);
    const result = await transactWorldWrecks((file) => {
      const wreck = file.wrecks.find((w) => w.id === data.wreckId);
      if (!wreck) {
        return { ok: false, stop: "expired" as const, moved: [] as SalvageItem[], note: "She's gone — the field cleared. Nothing left to work." };
      }
      const sameFrame = wreck.frame === data.frame && (wreck.frame !== "belt" || wreck.beltIndex === data.beltIndex);
      const distanceM = sameFrame ? Math.hypot(wreck.x - data.x, wreck.z - data.z) : Number.POSITIVE_INFINITY;
      return workWreck(st, wreck, { toolKind, distanceM, cls, orbitalLvl: lvl, raceId: st.race, now: ctx.now });
    });
    // THE RECEIPT RIDES HOME WHOLE (the Button Law): a work door's
    // refusal is its answer, not a failure — the gate's line AND
    // its kind (the client's GO door keys off the kind) travel in
    // the value, so the door can speak and point in one breath.
    return {
      ok: true,
      value: {
        note: result.note,
        stop: result.stop ?? null,
        moved: result.moved.map((i) => salvageItemLine(i)),
      },
    };
  }),
);

const workFieldFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    fieldId: z.string().max(128),
    x: z.number().min(-1_000_000).max(1_000_000),
    z: z.number().min(-1_000_000).max(1_000_000),
    altitudeM: z.number().min(0).max(10_000),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const wm = ensureWorldMap(st);
    const cls = (wm.shipyard?.ships?.[0]?.class ?? "scout") as ShipClass;
    const toolKind = shipToolOf(st);
    const lvl = orbitalLevel(st.techsResearched ?? []);
    const result = await transactWorldWrecks((file) => {
      const field = file.fields.find((f) => f.id === data.fieldId);
      if (!field) {
        return { ok: false, stop: "expired" as const, moved: [] as SalvageItem[], note: "The field has cleared — the dead are gone." };
      }
      const distanceM = Math.hypot(field.x - data.x, field.z - data.z);
      return workFieldGear(st, field, { toolKind, distanceM, altitudeM: data.altitudeM, cls, orbitalLvl: lvl, raceId: st.race, now: ctx.now });
    });
    // The receipt rides home whole — same law as the wreck door.
    return {
      ok: true,
      value: {
        note: result.note,
        stop: result.stop ?? null,
        moved: result.moved.map((i) => salvageItemLine(i)),
      },
    };
  }),
);

/** THE SCUTTLE SEAM: where a ship death with her pilot killed is
 *  judged, she becomes a wreck. NO live space-combat kill exists
 *  yet (the Chorus line is a grade, not bodies), so this door is
 *  the seam the kill judge will call — it builds the manifest
 *  SERVER-SIDE from the caller's own colony record (his fit, his
 *  rack, his fitted parts, his shipyard hull), never from
 *  client-passed gear. The belt hold's embers/alloys ride as
 *  numbers (the wormholePassFn trust pattern, clamped by the
 *  hold's own capacity). On scuttle her fit is consumed into the
 *  wreck, her shipyard record reads destroyed, and her machine
 *  record comes off the world — what stands at her fall point is
 *  the wreck. Relics/artifacts are never in a snapshot: they keep
 *  their own law and the fate roll never touches them. */
const scuttleShipFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    frame: z.enum(["planet", "belt", "pocket"]),
    beltIndex: z.number().int().min(0).max(2).nullable(),
    x: z.number().min(-1_000_000).max(1_000_000),
    z: z.number().min(-1_000_000).max(1_000_000),
    holdEmbers: z.number().min(0).max(1_000_000),
    holdAlloys: z.number().min(0).max(1_000_000),
    holdPlasma: z.number().min(0).max(1_000_000).optional(),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const wm = ensureWorldMap(st);
    const shipRec = wm.shipyard?.ships?.[0];
    if (!shipRec) return { ok: false, error: "No command ship stands to scuttle." };
    const cls = shipRec.class as ShipClass;
    const fit = st.vehicleFits?.ship;
    const ms = ensureModifiers(st);
    const shipParts = ms.parts.filter(
      (p) =>
        p.fittedTo !== null &&
        (p.fittedTo.kind === "ship" || (p.fittedTo.kind === "vehicle" && p.fittedTo.ref === "ship")),
    );
    const rack = (fit?.rack ?? []).map((e) => {
      if (e.type === "crate") {
        const crate = (st.crates ?? []).find((c) => c.id === e.id);
        return { type: "crate" as const, id: e.id, qty: 1, contents: crate?.contents };
      }
      return { type: e.type as "pack" | "resource", id: e.id, qty: e.qty };
    });
    const mass = Math.round(
      shipMassOf({
        cls,
        fitGun: fit?.gunKind && mountBacked(st, "ship") && gunClassAllowed(cls, fit.gunKind) ? fit.gunKind : null,
        fitTier: fit?.tier ?? 0,
        holdUnits: 0,
        buggyAboard: false,
        massMult: shipMassMult(st, "command"),
        hullMult: raceBendOf(st.race).massMult,
      }).total,
    );
    const snap: ShipSalvageSnapshot = {
      shipName: shipRec.name,
      cls,
      chorus: false,
      mass,
      gunKind: fit?.gunKind && mountBacked(st, "ship") ? fit.gunKind : null,
      tier: fit?.tier ?? 0,
      toolKind: fit?.toolKind ?? null,
      rack,
      modifierLines: shipParts.map((p) => [...p.lines]),
      holdEmbers: Math.min(data.holdEmbers, raceHoldCapacity(st.race, cls, orbitalLevel(st.techsResearched ?? []))),
      holdAlloys: Math.min(data.holdAlloys, raceHoldCapacity(st.race, cls, orbitalLevel(st.techsResearched ?? []))),
      holdPlasma: Math.min(data.holdPlasma ?? 0, raceHoldCapacity(st.race, cls, orbitalLevel(st.techsResearched ?? []))),
      gunInstance: fit?.gunInstance ? { ref: fit.gunInstance.ref, remnant: fit.gunInstance.remnant } : null,
      platingInstance: fit?.platingInstance
        ? { tier: fit.platingInstance.tier ?? fit.tier ?? 0, remnant: fit.platingInstance.remnant }
        : null,
      toolInstance: fit?.toolInstance ? { ref: fit.toolInstance.ref, remnant: fit.toolInstance.remnant } : null,
    };
    const wreckId = `wreck-${ctx.colonyId}-${ctx.now}`;
    const wreck = buildWreck(
      wreckId,
      snap,
      {
        frame: data.frame as ShipFrame,
        beltIndex: data.frame === "belt" ? data.beltIndex : null,
        x: data.x,
        z: data.z,
        ownerId: ctx.colonyId,
      },
      ctx.now,
    );
    await transactWorldWrecks((file) => {
      file.wrecks.push(wreck);
    });
    // SHE IS DOWN: her fit is consumed into the wreck, her fitted
    // parts leave the ledger (they ride the manifest now), her
    // shipyard record reads destroyed, and her machine record
    // comes off the world.
    if (fit) {
      fit.gunKind = null;
      fit.gunInstance = null;
      fit.tier = 0;
      fit.platingInstance = null;
      fit.toolKind = null;
      fit.toolInstance = null;
      fit.rack = [];
    }
    if (shipParts.length) {
      const gone = new Set(shipParts.map((p) => p.id));
      ms.parts = ms.parts.filter((p) => !gone.has(p.id));
    }
    shipRec.status = "destroyed";
    ensureVehicleMachines(st).ship = null;
    return { ok: true, value: { wreckId, manifest: wreckManifestLines(wreck) } };
  }),
);

/** UNLOAD THE SALVAGE HOLD AT HOME: the keeping — the hold's
 *  contents land in the colony's real ledgers (packs, kits,
 *  resources, sealed crates, the gear locker). */
const unloadSalvageFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), atBase: z.boolean() }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    if (!data.atBase) return { ok: false, error: "Bring her home to unload the salvage hold." };
    if (ensureSalvage(st).hold.length === 0) return { ok: false, error: "The salvage hold stands empty." };
    const receipt = unloadSalvageHold(st, ctx.now);
    return { ok: true, value: { lines: receipt.lines, moved: receipt.moved } };
  }),
);

/** THE POCKET RECORD: his ship's stand inside the pocket — a
 *  record, not an action (the vehicleMachines discipline):
 *  wormhole.ts sanitizes it before anything is stored, and a
 *  null record is the pass out's word. The session's worked
 *  pocket lives ride along and merge into the world file,
 *  monotonic like the belts'. */
const wormholePocketSyncFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    record: z.object({
      shipClass: z.string().max(32),
      x: z.number(),
      z: z.number(),
      hold: z.object({
        units: z.number().min(0).max(1_000_000),
        embers: z.number().min(0).max(1_000_000),
        alloys: z.number().min(0).max(1_000_000),
      }),
      enteredAt: z.number(),
      cycleIndex: z.number().min(0).max(1_000_000),
    }).nullable(),
    lives: z.record(z.string(), z.number().min(0).max(1_000_000_000)).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  st.wormholePocketShip = data.record ? sanitizePocketShip(data.record) : null;
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  if (data.lives && Object.keys(data.lives).length > 0) {
    const lives = data.lives;
    await transactWorldWormhole((file) => mergePocketLives(file, lives));
  }
  return { ok: true };
});

/** THE LANDING FIGHT: commit a party from your home roster (capped
 *  by the landed hull's troop lift) against the rock's standing
 *  garrison. Every head is validated against the REAL roster here —
 *  no client-invented troops — the judge prices both sides, losses
 *  land for real, and on a win your survivors BECOME the garrison
 *  (they stay on the rock; that is the price of holding it). */
const victorSettleFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    rockId: z.string().max(160),
    shipClass: z.string().max(32),
    party: z.record(z.string(), z.number().min(0).max(100_000)),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const rock = beltsOfWorld(WORLD_CONFIG.worldId)
      .flatMap((b) => b.rocks)
      .find((r) => r.id === data.rockId && r.kind === "victor");
    if (!rock) return { ok: false, error: "No Victor rock by that name over this world." };
    const lift = troopLift(data.shipClass as ShipClass);
    if (lift <= 0) return { ok: false, error: "That hull class carries no landing party." };
    // The party ask, cleaned: real troop types, whole heads.
    const ask: Partial<Record<TroopType, number>> = {};
    let partyHeads = 0;
    for (const [type, n] of Object.entries(data.party)) {
      if (!isTroopType(type)) continue;
      const count = Math.floor(n);
      if (count > 0) {
        ask[type] = count;
        partyHeads += count;
      }
    }
    if (partyHeads <= 0) return { ok: false, error: "Name at least one troop for the landing party — an empty landing takes nothing." };
    if (partyHeads > lift) {
      return { ok: false, error: `Her lift carries ${lift} — the party names ${partyHeads}. Leave ${partyHeads - lift} home.` };
    }
    // Already yours? Your own garrison is not a fight.
    const before = await loadWorldBelts();
    if (claimOf(before, rock.id).holderId === ctx.colonyId) {
      return { ok: false, error: "You already hold this rock — its garrison is yours." };
    }
    // Every head against the real roster (the dropship's NEED/HAVE
    // words), then the draw — the party leaves home for real.
    const roster = homeRoster(st);
    const have = countsByType(roster);
    for (const [type, n] of Object.entries(ask)) {
      const h = have[type as TroopType] ?? 0;
      if ((n ?? 0) > h) {
        return { ok: false, error: `Not enough ${type} at home — NEED ${n}, HAVE ${h}, SHORT ${(n ?? 0) - h}.` };
      }
    }
    const partyCohorts = Object.entries(ask).flatMap(([type, n]) =>
      drawCohorts(roster, type as TroopType, n ?? 0, ctx.now),
    );
    // Judge + apply inside the ledger transaction: the claim the
    // fight reads is the claim the verdict writes, or the fight is
    // re-read whole.
    const settled = await transactWorldBelts((file) => {
      const claim = claimOf(file, rock.id);
      if (claim.holderId === ctx.colonyId) return { raced: true as const };
      const outcome: VictorFightOutcome = judgeVictorFight({
        rockId: rock.id,
        attackerId: ctx.colonyId,
        holderClaimedAt: claim.claimedAt,
        attackerParty: partyCohorts,
        garrison: claim.garrison,
      });
      const standing = applyClaimFight(file, rock.id, ctx.colonyId, outcome, ctx.now);
      return { raced: false as const, outcome, holderId: standing.holderId };
    });
    if (settled.raced) {
      // The rock became yours between the read and the settle (a
      // second tab's fight landed first): the party marches home
      // whole — nobody fights his own garrison.
      roster.push(...partyCohorts);
      return { ok: false, error: "You already hold this rock — its garrison is yours." };
    }
    const { outcome } = settled;
    if (outcome.phase === "fallen") {
      // The survivors march home; the fallen stay fallen.
      roster.push(...outcome.attackerSurvivors);
    }
    return {
      ok: true,
      value: {
        rockId: rock.id,
        phase: outcome.phase,
        unopposed: outcome.unopposed,
        attackerLosses: outcome.attackerLosses,
        defenderLosses: outcome.defenderLosses,
        holderId: settled.holderId,
        garrisonHeads: outcome.phase === "won" ? totalHeads(outcome.attackerSurvivors) : totalHeads(outcome.defenderSurvivors),
      },
    };
  })
);

/** RECALL: the holder calls his garrison home. The cohorts rejoin
 *  the home roster and the claim RELEASES — no garrison standing, no
 *  hold (mining rights ride the claim and lapse with it). */
const victorRecallFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rockId: z.string().max(160) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const cohorts = await transactWorldBelts((file) => releaseClaim(file, data.rockId, ctx.colonyId));
    if (!cohorts) return { ok: false, error: "You don't hold that rock — its garrison isn't yours to recall." };
    homeRoster(st).push(...cohorts);
    return { ok: true, value: { rockId: data.rockId, heads: totalHeads(cohorts) } };
  })
);

// ---- CLAIM EXTRACTORS (wave 3 — the gather chain's long door) --------
// Plant an extractor pack on a Victor rock you HOLD: the machine
// draws the rock's own yield into its hopper on the ledger's lazy
// tick; collect flies it home into the colony's real stores; uproot
// brings the machine (and its hopper) back. The pack law is the site
// law — planting spends a pack CARRIED on a vehicle's rack
// (extractor-pack.ts), never one sitting in stores at home.

const victorExtractorPlantFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rockId: z.string().max(160) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    // Judge the claim inside the transaction (the fight door's
    // discipline): the holder the plant reads is the holder it writes.
    const planted = await transactWorldBelts((file) =>
      plantVictorExtractor(file, WORLD_CONFIG.worldId, data.rockId, ctx.colonyId, ctx.now),
    );
    if (!planted.ok) return { ok: false, error: planted.error ?? "The planting was refused." };
    const rode = consumeCarriedExtractorPack(st);
    if (!rode) {
      // No carried pack: the record must not stand — uproot it back
      // out of the file so a refused plant leaves no ghost machine.
      await transactWorldBelts((file) =>
        uprootVictorExtractor(file, WORLD_CONFIG.worldId, planted.extractor!.id, ctx.colonyId, ctx.now),
      );
      return {
        ok: false,
        error: "No extractor pack rides your ship — load one on her rack first (the container window), the way a site pack rides. Build the pack in the Armory or on the production line.",
      };
    }
    return { ok: true, note: `Extractor planted on the rock — she draws ${VICTOR_EXTRACTOR_PULL_PER_HOUR} units an hour into her hopper. Come back and collect.` };
  })
);

const victorExtractorCollectFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), extractorId: z.string().max(160) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const got = await transactWorldBelts((file) =>
      collectVictorExtractor(file, WORLD_CONFIG.worldId, data.extractorId, ctx.colonyId, ctx.now),
    );
    if (!got.ok) return { ok: false, error: got.error ?? "The collection was refused." };
    const kind = got.kind ?? "embers";
    const res = st.resources as unknown as Record<string, number>;
    res[kind] = Math.max(0, Math.floor(res[kind] ?? 0)) + (got.units ?? 0);
    return { ok: true, note: `Collected ${got.units} ${kind} from the hopper — in the colony stores.` };
  })
);

const victorExtractorUprootFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), extractorId: z.string().max(160) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const up = await transactWorldBelts((file) =>
      uprootVictorExtractor(file, WORLD_CONFIG.worldId, data.extractorId, ctx.colonyId, ctx.now),
    );
    if (!up.ok) return { ok: false, error: up.error ?? "The uprooting was refused." };
    const packs = turretPackStateOf(st);
    packs.packs["extractor"] = (packs.packs["extractor"] ?? 0) + 1;
    st.turretPacks = packs;
    const kind = up.kind ?? "embers";
    const units = up.units ?? 0;
    if (units > 0) {
      const res = st.resources as unknown as Record<string, number>;
      res[kind] = Math.max(0, Math.floor(res[kind] ?? 0)) + units;
    }
    return {
      ok: true,
      note: units > 0
        ? `Extractor uprooted — the pack is back in inventory, and her hopper's ${units} ${kind} rode home with her.`
        : "Extractor uprooted — the pack is back in inventory.",
    };
  })
);

// ---- THE PRODUCTION LINE (wave 3 — spec §4's chain) ------------------
// REFINE (alloys → warplate, instant) · COMPONENTS · BUILD (weapons /
// armor / modules / hulls) · REMNANT REPAIR at 40% — one queue, two
// slots, resolve-on-read landing (game/production.ts owns the law;
// these doors only carry the token to it).

const productionSyncFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const landed = resolveProductionJobs(st, ctx.now);
    return { ok: true, note: landed.length > 0 ? `Off the line: ${landed.join(" · ")}` : undefined };
  })
);

const productionRefineFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), batches: z.number().int().min(1).max(100_000) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const res = refineAlloys(st, data.batches);
    return res.ok ? { ok: true, note: res.note } : { ok: false, error: res.error ?? "The refine was refused." };
  })
);

const PRODUCTION_COMPONENT_IDS: readonly string[] = ["hull-frame", "power-cell", "weapon-mount", "sensor-core", "drive-coil"];
const PRODUCTION_MODULE_IDS: readonly string[] = ["mining", "salvage", "extractor"];
const PRODUCTION_ARMOR_KINDS: readonly string[] = ["plate", "ablative", "reactive"];
const PRODUCTION_HULL_CLASSES: readonly string[] = ["scout", "frigate", "herald", "vanguard", "bulwark", "fatcat", "tender"];

const productionStartFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.enum(["component", "weapon", "armor", "module", "hull"]),
    ref: z.string().min(1).max(64),
    tier: z.number().int().min(1).max(3).optional(),
    // Fired from the Forge room's furnace: the burn is paced by the
    // forge's heat (game/production.ts). The bench desk omits it.
    forge: z.boolean().optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    let res: ProdResult | undefined;
    const burn = data.forge === true;
    switch (data.kind) {
      case "component":
        if (!PRODUCTION_COMPONENT_IDS.includes(data.ref)) return { ok: false, error: "No such component on the line." };
        res = startComponentJob(st, data.ref as ComponentId, ctx.now, burn);
        break;
      case "weapon":
        res = startWeaponJob(st, data.ref, ctx.now, burn);
        break;
      case "armor":
        if (!PRODUCTION_ARMOR_KINDS.includes(data.ref)) return { ok: false, error: "No such armor kind on the line." };
        res = startArmorJob(st, data.ref as ArmorKind, data.tier ?? 1, ctx.now, burn);
        break;
      case "module":
        if (!PRODUCTION_MODULE_IDS.includes(data.ref)) return { ok: false, error: "No such module on the line." };
        res = startModuleJob(st, data.ref as ModuleBuildId, ctx.now, burn);
        break;
      case "hull":
        if (!PRODUCTION_HULL_CLASSES.includes(data.ref)) return { ok: false, error: "No such hull on the line." };
        res = startHullJob(st, data.ref as ShipClass, ctx.now, burn);
        break;
    }
    return res && res.ok ? { ok: true, note: res.note } : { ok: false, error: res?.error ?? "The line refused the job." };
  })
);

/** THE FORGE'S HANDS (Nov 23 2026): work the furnace's heat — stoke
 *  the coals, pump the bellows, prime a cold burn. The heat lives in
 *  the production state and paces the room's burns (production.ts
 *  owns the numbers); this door only carries the token to it. */
const forgeTendFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), action: z.enum(["stoke", "pump", "prime"]) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = tendForge(st, ctx.now, data.action);
    return { ok: true, note: res.note };
  })
);

const productionRepairFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string().min(1).max(128) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = startRepairJob(st, data.itemId, ctx.now);
    return res.ok ? { ok: true, note: res.note } : { ok: false, error: res.error ?? "The bench refused the piece." };
  })
);

/** THE PILOTED JUMP (space follow-ons F3): fly your OWN hull — her
 *  record, her fit, her seated pilot — to your own colony on
 *  another world, on the raid wire's seams (ship-jump.ts). Two
 *  doors: launch (toWorldId — the berth is your colony there,
 *  found through your known-colonies book: scout the world first)
 *  and jump-home (fromVisiting — a hull standing at this berth
 *  flies back to the colony she came from).
 *
 *  The order of operations is the raid pattern with the stakes
 *  raised: validate everything, apply the departure + the jump
 *  charge (the standing per-ship raid charge) and SAVE — then
 *  deliver. The far side's { delivered: true } is the only success;
 *  on any refusal the departure is restored whole and the charge
 *  refunded before the answer returns (a refused jump costs
 *  nothing, ever). The one un-closable seam: if the restore save
 *  itself fails after a failed delivery, the departure stands
 *  locally while the hull never left — logged loudly, and the
 *  player's next save carries the local truth (she is here). */
const jumpShipFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    toWorldId: z.string().max(64).optional(),
    fromVisiting: z.string().max(200).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const wm = ensureWorldMap(st);
  const now = Date.now();
  settleShipArrivals(st, now);

  let payload: ShipJumpPayload;
  let visiting: VisitingShipRecord | null = null;
  let toWorldId = "";
  let toWorldName = "";

  if (data.fromVisiting) {
    visiting = (wm.visitingShips ?? []).find((v) => v.jumpId === data.fromVisiting) ?? null;
    if (!visiting) return { ok: false, error: "That hull no longer stands at your berth.", state: publicState(st) };
    toWorldId = visiting.originWorldId;
    toWorldName = visiting.originWorldName;
    payload = {
      jumpId: `jump-${now}-${accountId}`,
      originWorldId: WORLD_CONFIG.worldId,
      originWorldName: WORLD_CONFIG.worldName,
      originColonyId: st.gameId ?? "",
      pilotAccountName: accountId,
      berthColonyId: visiting.originColonyId,
      ship: visiting.ship,
      pilot: visiting.pilot,
      launchedAt: now,
      arrivesAt: now + RAID_TRAVEL_OUT_MS,
    };
  } else {
    toWorldId = data.toWorldId ?? "";
    const target = KNOWN_SERVERS.find((s) => s.id === toWorldId);
    if (!target || toWorldId === WORLD_CONFIG.worldId) {
      return { ok: false, error: "Name another world to jump to — she can't jump to the world she's on.", state: publicState(st) };
    }
    toWorldName = target.name;
    // The berth: your own colony on that world, as your book knows
    // it. Undiscovered = unaddressable (the discovery law raids
    // already live by).
    const berth = Object.values(wm.known ?? {}).find(
      (k) => k.serverId === toWorldId && k.ownerName.toLowerCase() === accountId,
    );
    if (!berth) {
      return {
        ok: false,
        error: `No colony of yours stands found on ${target.name} — scout that world first (a probe brings back the colonies there, yours among them), then jump.`,
        state: publicState(st),
      };
    }
    const hull = (wm.shipyard?.ships ?? []).find((s) => s.status === "ready");
    if (!hull) {
      return { ok: false, error: "No ready ship stands in your yard — build one at the shipyard first.", state: publicState(st) };
    }
    const fit = fitOf(st, "ship") as ShipFit;
    const machines = ensureVehicleMachines(st);
    const pilotId = fit.pilotId ?? machines.ship?.pilotHeroId ?? null;
    if (!pilotId) {
      return {
        ok: false,
        error: "Seat a pilot first — a jump is flown, not sent. Her pilot is seated at the Loadout desk (the ship's fit).",
        state: publicState(st),
      };
    }
    const pilotName = HERO_BY_ID[pilotId]?.name ?? pilotId;
    payload = {
      jumpId: `jump-${now}-${accountId}`,
      originWorldId: WORLD_CONFIG.worldId,
      originWorldName: WORLD_CONFIG.worldName,
      originColonyId: st.gameId ?? "",
      pilotAccountName: accountId,
      berthColonyId: berth.id,
      ship: {
        shipClass: hull.class,
        name: hull.name,
        fitGunKind: fit.gunKind,
        fitTier: fit.tier,
        hull01: machines.ship?.hull01 ?? 1,
        power: machines.ship?.power ?? null,
      },
      pilot: { heroId: pilotId, name: pilotName, pilotLevel: pilotLevelOf(st, pilotId) },
      launchedAt: now,
      arrivesAt: now + RAID_TRAVEL_OUT_MS,
    };
  }

  // The charge — the standing per-ship jump charge, checked in
  // NEED / HAVE / SHORT words before anything moves.
  const fuelHave = Math.floor(st.resources.gas ?? 0);
  if (fuelHave < RAID_JUMP_FUEL_PER_SHIP) {
    return { ok: false, error: `Not enough fuel for the jump — NEED ${RAID_JUMP_FUEL_PER_SHIP}, HAVE ${fuelHave}, SHORT ${RAID_JUMP_FUEL_PER_SHIP - fuelHave}.`, state: publicState(st) };
  }
  const suppliesHave = Math.floor(st.resources.supplies ?? 0);
  if (suppliesHave < RAID_JUMP_SUPPLIES_PER_SHIP) {
    return { ok: false, error: `Not enough supplies for the jump — NEED ${RAID_JUMP_SUPPLIES_PER_SHIP}, HAVE ${suppliesHave}, SHORT ${RAID_JUMP_SUPPLIES_PER_SHIP - suppliesHave}.`, state: publicState(st) };
  }

  // Apply the departure (restorable), charge, and save.
  const machines = ensureVehicleMachines(st);
  const fits = ensureVehicleFits(st);
  const savedShipRecord = machines.ship;
  const savedShipFit = fits.ship;
  const savedGas = st.resources.gas ?? 0;
  const savedSupplies = st.resources.supplies ?? 0;
  if (visiting) {
    takeVisitingShip(st, visiting.jumpId);
  } else {
    machines.ship = null;
    fits.ship = { gunKind: null, tier: 0, rack: [], hazardDuty: null, gunInstance: null, platingInstance: null, platingKind: "plate", armorPoolPts: 0, pilotId: null, engineerId: null, gunnerId: null, logisticsId: null, toolKind: null, toolInstance: null, presets: savedShipFit.presets };
  }
  st.resources.gas = savedGas - RAID_JUMP_FUEL_PER_SHIP;
  st.resources.supplies = savedSupplies - RAID_JUMP_SUPPLIES_PER_SHIP;
  const savedDeparture = await saveActiveState(accountId, st);
  if (!savedDeparture) return { ok: false, error: "Couldn't save your progress — she never left, nothing was charged." };

  const { deliverShipJump } = await import("./raid-delivery");
  const delivery = await deliverShipJump(toWorldId, payload);
  if (!delivery.delivered) {
    // Restore whole: the hull stands where she stood, the charge
    // is refunded, and the refusal says why in plain words.
    if (visiting) {
      (wm.visitingShips ??= []).push(visiting);
    } else {
      machines.ship = savedShipRecord;
      fits.ship = savedShipFit;
    }
    st.resources.gas = savedGas;
    st.resources.supplies = savedSupplies;
    const restored = await saveActiveState(accountId, st);
    if (!restored) {
      console.error(`[jumpShip] RESTORE SAVE FAILED after refused delivery for ${accountId} — local departure stands in the response state only`);
    }
    const reason =
      delivery.error === "no_berth"
        ? `No colony of yours stands on ${toWorldName} to berth her — she never left, nothing was charged.`
        : delivery.error === "not_your_colony"
          ? `The colony that answered on ${toWorldName} isn't yours — she never left, nothing was charged.`
          : delivery.error === "secret_not_configured"
            ? "The worlds' wire is not configured — she never left, nothing was charged."
            : `The jump didn't land (${delivery.error ?? "refused"}) — she never left, nothing was charged.`;
    return { ok: false, error: reason, state: publicState(st) };
  }
  // THE LOGISTICS OFFICER'S DEED (crew-lines Part D): a plotted
  // jump that LANDED seasons the seated officer's line
  // (jumpPlotted) — the departure was saved before delivery, so
  // the award saves again on its own beat; a refused jump pays
  // nothing (the restore path above already returned).
  if (fits.ship.logisticsId) {
    awardLogisticsXp(st, fits.ship.logisticsId, "jumpPlotted", 1);
    await saveActiveState(accountId, st);
  }
  // FIRSTS (Nov 9 2026): she departed only on delivered:true — the
  // first jump ever flown pays its first.
  noteFirst(st, "jump-flown");
  return { ok: true, state: publicState(st) };
});

/** SOLO FLIGHT (owner, Nov 13 2026): the personal cross-world
 *  crossing — one man, his ship, no rally. Two doors on one verb:
 *  { toWorldId } departs for a probed world from the star map's
 *  planet sheet; { home: true } flies home from a foreign ground —
 *  probe-free and unconditional (the owner's correction). The whole
 *  judgement lives in engine.departSoloFlight / solo-flight.ts; the
 *  landing settles in advance() like every other timed arrival. */
const soloFlightFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    toWorldId: z.string().max(64).optional(),
    home: z.boolean().optional(),
    landAtPost: z.boolean().optional(),
    // GO THERE (owner, Nov 14 2026): the operation doors — the
    // engine resolves the destination from the operation's own
    // record; these ids name WHICH operation, never a destination.
    goToRaidId: z.string().max(64).optional(),
    goToRallyId: z.string().max(64).optional(),
    goToColonyWorldId: z.string().max(64).optional(),
    goToColonyId: z.string().max(128).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const dest = data.home
    ? ({ kind: "home" } as const)
    : ({
        kind: "out",
        toWorldId: data.toWorldId ?? "",
        landAtPost: data.landAtPost === true,
        ...(data.goToRaidId ? { goToRaidId: data.goToRaidId } : {}),
        ...(data.goToRallyId ? { goToRallyId: data.goToRallyId } : {}),
        ...(data.goToColonyWorldId && data.goToColonyId
          ? { goToColony: { worldId: data.goToColonyWorldId, colonyId: data.goToColonyId } }
          : {}),
      } as const);
  const res = engine.departSoloFlight(st, dest, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — she never left." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// ---- staging posts (Nov 14 2026) -------------------------------------------
// THE STAGING POST (owner, Nov 14 2026 01:02 — build anywhere):
// plant / stock / strike the light foothold on foreign ground.
// engine.plantStagingPost judges the plant against his recorded
// stand (he plants where he stands); the model's own gates (one
// post per ground, the plant cost, the store cap) speak NEED /
// HAVE / SHORT. Every verb's receipt rides the colony log.
const stagingPostPlantFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    groundId: z.string().min(1).max(96),
    x: z.number().min(-4000).max(4000),
    z: z.number().min(-4000).max(4000),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.plantStagingPost(st, { groundId: data.groundId, x: data.x, z: data.z }, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The planting was refused." };
  })
);
const stagingPostStockFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    postId: z.string().min(1).max(64),
    amount: z.number().min(0).max(100000),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.stockStagingPost(st, data.postId, data.amount, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The haul was refused." };
  })
);
const stagingPostStrikeFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    postId: z.string().min(1).max(64),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.strikeStagingPost(st, data.postId, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The strike was refused." };
  })
);

// ---- extractors (Phase 2) ------------------------------------------------
// The settle: the extractor tick is lazy and needs the world's
// remaining capacity, which only this layer may read. Read the budget
// from the ecology file, tick the colony's machines against it, then
// spend exactly what was pulled inside the world-sites transaction.
// Called before every site verb (and on enter/leave), so any touch of
// a site first brings its machines current.

async function settleSiteExtractors(st: GameState, zoneId: string, now: number): Promise<void> {
  // The garrison's lifts land on the same settle (Phase 4) — before
  // any early return below, so a landing is never stranded behind
  // an empty machine list.
  settleSiteGarrison(st, zoneId, now);
  const works = st.siteWorks?.[zoneId];
  if (!works || works.extractors.length === 0) return;
  try {
    const ecoFile = await currentEcologyFile();
    const zone = zoneDefFor(ecoFile, zoneId);
    if (!zone) return;
    const budget = capacityLeftOf(ecoFile, zoneId);
    // Phase 5 reads, computed once per settle: the ground's richness
    // NOW (life factor riding its fluctuation cycle — the ember line
    // pays it) and the hazard wear (uncovered deep-radiation ground
    // wears machines twice as fast; site-hazard is the join).
    const tickOpts = {
      richnessMult: richnessNow(ecoFile.lives[zoneId], zoneId, now),
      wearMult: siteHazardRead(st, zone).wearMult,
    };
    const res = tickExtractors(st, zone, now, budget, tickOpts);
    if (res.spentCapacity > 0) {
      const spent = res.spentCapacity;
      await transactWorldSites((file) => {
        applyExtractorSpend(ensureWorldSites(file, now).file, zoneId, spent, now);
        return null;
      });
    }
    // The completed settle: a zero-window second pass offloads the
    // hopper the pull just filled — a settle leaves the dig IN THE
    // POOL, so the haul the player taps in the same breath carries
    // what the machines pulled (never "hauled and got nothing").
    tickExtractors(st, zone, now, 0, tickOpts);
  } catch (e) {
    // A busy ecology ledger never traps a site verb: the machines
    // settle on the next touch instead (their watermark only advances
    // inside the tick, so nothing is lost or double-counted).
    console.error("[site-build] extractor settle failed:", (e as Error)?.message || e);
  }
}

/** The zone def a site verb acts on (risen defs included). */
async function siteZoneDef(zoneId: string) {
  const ecoFile = await currentEcologyFile();
  return zoneDefFor(ecoFile, zoneId);
}

const sitePlantExtractorFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    depositIdx: z.number().int().min(0).max(64),
    x: z.number().min(-2000).max(2000), z: z.number().min(-2000).max(2000),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const zone = await siteZoneDef(data.zoneId);
    if (!zone) return { ok: false, error: "Unknown site." };
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = plantExtractor(st, zone, data.depositIdx, { x: data.x, z: data.z }, ctx.now);
    // FIRSTS (Nov 9 2026): the first extractor ever planted pays.
    if (res.ok) noteFirst(st, "extractor-planted");
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

const siteLoadExtractorFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    extractorId: z.string().min(1).max(128), count: z.number().int().min(1).max(6),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const zone = await siteZoneDef(data.zoneId);
    if (!zone) return { ok: false, error: "Unknown site." };
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = loadExtractorCells(st, zone, data.extractorId, data.count, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

const siteServiceExtractorFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    extractorId: z.string().min(1).max(128), grade: z.enum(["routine", "major"]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const zone = await siteZoneDef(data.zoneId);
    if (!zone) return { ok: false, error: "Unknown site." };
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = serviceExtractor(st, zone, data.extractorId, data.grade, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

const siteFitExtractorFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    extractorId: z.string().min(1).max(128), modifierId: z.string().max(64).nullable(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const zone = await siteZoneDef(data.zoneId);
    if (!zone) return { ok: false, error: "Unknown site." };
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = fitExtractorFromHold(st, zone, data.extractorId, data.modifierId, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

// ---- MODIFIER LINES (Nov 21 2026, game/modifiers.ts) -----------------------
// Fit / unfit a modifier PART on its thing. Extractors fit at their
// own bench (siteFitExtractorFn above, fed from the same hold); every
// other host fits here. The verbs are thin: modifiers.ts judges.

const MODIFIER_HOST_KINDS = ["gun", "squad", "ship", "vehicle"] as const;

const modifierFitFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    partId: z.string().min(1).max(64),
    hostKind: z.enum(MODIFIER_HOST_KINDS),
    hostRef: z.string().min(1).max(128),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const res = fitModifierPart(st, data.partId, {
      kind: data.hostKind as ModifierHostKind,
      ref: data.hostRef,
    });
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

const modifierUnfitFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    hostKind: z.enum(MODIFIER_HOST_KINDS),
    hostRef: z.string().min(1).max(128),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const res = unfitModifierPart(st, {
      kind: data.hostKind as ModifierHostKind,
      ref: data.hostRef,
    });
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

const siteUprootExtractorFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    extractorId: z.string().min(1).max(128),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const zone = await siteZoneDef(data.zoneId);
    if (!zone) return { ok: false, error: "Unknown site." };
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = uprootExtractor(st, zone, data.extractorId, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);
/**
 * DEPLOY A TURRET ON THE SITE SECTION (Site Build Phase 3) — the
 * pack machine's section verb (engine.deploySectionTurret,
 * sectionDeployGate, deployPack), gated on the open visit: the
 * party stands on this ground, bench and boots equal. The cap is
 * the SITE ladder inside the pack gate (3 at base, 7 at the top of
 * Defense Systems); the refusal the gate speaks is the line the
 * player reads. Feed, when these guns meet the Chorus in a run's
 * resolution, draws the SITE POOL (engine.resolveExpedition passes
 * the pool payer while a works record stands).
 */
const siteDeployTurretFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    depositIdx: z.number().int().min(0).max(64),
    kind: z.string().min(1).max(64),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    if (!st.siteVisit || st.siteVisit.zoneId !== data.zoneId) {
      return { ok: false, error: "You are not standing on that site — turrets go up where your party works." };
    }
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const res = engine.deploySectionTurret(
      st,
      { kind: data.kind, zoneId: data.zoneId, depositIdx: data.depositIdx, chair: "ground" },
      ctx.now,
    );
    if (!res.ok) return { ok: false, error: res.error ?? "The deployment was refused." };
    return { ok: true };
  })
);

/**
 * THE DROP SHIP (Site Build Phase 4) — order troops down to a
 * site, or call the garrison home. Both ride the visit's bench
 * (the commander stands at the pickup point); the lifts
 * themselves fly on the dropship module's clock and land on
 * the settle every site verb runs. Asks ride as type/count
 * pairs; the module answers in NEED / HAVE / SHORT words.
 */
const siteDropTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    troops: z.array(z.object({ type: z.string().min(1).max(32), count: z.number().int().min(1).max(100000) })).max(8),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    if (!st.siteVisit || st.siteVisit.zoneId !== data.zoneId) {
      return { ok: false, error: "You are not standing on that site — call the ship down where you stand." };
    }
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const ask: Partial<Record<TroopType, number>> = {};
    for (const a of data.troops) ask[a.type as TroopType] = (ask[a.type as TroopType] ?? 0) + a.count;
    const res = dropTroopsToSite(st, data.zoneId, ask, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

const siteRecallTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(), zoneId: z.string().min(1).max(128),
    troops: z.array(z.object({ type: z.string().min(1).max(32), count: z.number().int().min(1).max(100000) })).max(8),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    if (!st.siteVisit || st.siteVisit.zoneId !== data.zoneId) {
      return { ok: false, error: "You are not standing on that site — the garrison answers where you stand." };
    }
    await settleSiteExtractors(st, data.zoneId, ctx.now);
    const ask: Partial<Record<TroopType, number>> = {};
    for (const a of data.troops) ask[a.type as TroopType] = (ask[a.type as TroopType] ?? 0) + a.count;
    const res = recallTroopsFromSite(st, data.zoneId, ask, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  })
);

// round of the live tactical battle. The defender is driven by the AI.
const tacticalRoundFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    raidId: z.string(),
    orders: z.record(z.string(), z.object({
      order: z.string(),
      target: z.string().optional(),
      count: z.number().optional(),
      orbitalStrike: z.string().optional(),
    })),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.tacticalRaidRound(st, data.raidId, data.orders, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Quick-resolve a tactical battle (owner 2026-10-03): auto-play the remaining
// rounds. For commanders who can't stay for the whole fight.
const quickResolveTacticalFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    raidId: z.string(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.quickResolveTacticalRaid(st, data.raidId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// SUB COLONY MUSTER (owner 2026-10-03): build troops at an active sub colony —
// troops only, owner's research level, 2x build speed.
const musterSubColonyTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), key: z.string(), type: z.string(), count: z.number().int().positive().max(2000) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.musterSubColonyTroops(st, data.key, data.type, data.count, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const studyFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.enum(["ember", "chipset"]),
    // LAB BATCH BURN (owner Nov 19 2026): the player's chosen batch for an
    // Ember study. The engine is the authority (base … 100, never more
    // than held); this bound is just the wire's outer fence. Chipset
    // studies ignore it.
    burn: z.number().int().min(1).max(100).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.beginStudy(st, data.kind, Date.now(), data.kind === "ember" ? data.burn : undefined);
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const deployFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), domain: z.enum(["weaponry", "agriculture", "economy", "industry", "logistics"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.deployProgram(st, data.domain as DomainId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, errorKey: res.errorKey, state: res.state ? publicState(res.state) : undefined };
});

const purifyFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), spend: z.number().int().min(1) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.discipline(st, data.spend, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// V7 Daily Devotion: the ONE claim button (TD3 — rewards bank forever,
// idempotent through the currency ledger's event ids). The engine grants
// Scrip (the FIRST LIVE SCRIP FAUCET — earned-only, never Votives) + Devotion
// for every completed-but-unclaimed item (today's and banked days'), plus the
// +80/+3 list-completion bonus. loadActiveState advances first, so the day's
// rolled list is current when claim resolves.
const claimDailyRewardFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { granted?: { scrip: number; devotion: number; bonus: boolean; supplies: number; codices: number; timeTokens: Record<string, number> } }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.claimDaily(st, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined, granted: res.granted };
});

// HERO EARN — naming a deed's champion (heroes-design-brief §3, R2: the
// colony names the champion; the server only verifies). A deed whose pool
// holds several heroes completes in battle and waits; this fn records the
// colony's choice — deed complete + unclaimed + hero in pool are all
// re-validated against the ledger inside hero-earn, and `requestId`
// makes a retried claim return the original grant instead of erroring.
// loadActiveState advances first, so deeds completed by battles that
// resolved since the last read are already latched when this resolves.
const claimHeroFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), deedId: z.string(), heroId: z.string(), requestId: z.string() })
).handler(async ({ data }): Promise<GameResult & { heroId?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = claimHeroFromDeed(st, { deedId: data.deedId, heroId: data.heroId, requestId: data.requestId, now: Date.now() });
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st), heroId: res.heroId };
});

// HERO EARN — the Oracle's vouch (the alternate earn route, §3/§5): the
// hero's race Oracle, met + favor at the published vouch threshold, is
// re-verified against the Oracle record server-side at claim time. Favor
// is read, never spent — oracles.ts stays the only writer.
const claimHeroVouchFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), heroId: z.string(), requestId: z.string() })
).handler(async ({ data }): Promise<GameResult & { heroId?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = claimHeroVouch(st, { heroId: data.heroId, requestId: data.requestId, now: Date.now() });
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st), heroId: res.heroId };
});

// ORACLE STANDING — petition an audience (owner 2026-10-22). The whole
// rule — cooldown, acceptance, the credit-report ding — is enforced in
// oracles.requestAudience; this handler routes and, when she dings, mails
// the note (a ding the player cannot see is a ding that never happened).
const oracleAudienceFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), oracleId: z.string() })
).handler(async ({ data }): Promise<GameResult & { audience?: AudienceResult }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const def = ORACLE_BY_ID[data.oracleId as OracleId];
  if (!def) return { ok: false, error: "No such Oracle." };
  const now = Date.now();
  const res = requestAudience(st, def.id, now);
  if (!res.ok) return { ok: false, error: res.error, audience: res };
  if (res.dinged) {
    sendMail(st, {
      from: "system",
      fromName: def.name,
      subject: `${def.name} has marked your standing down`,
      body:
        `You petitioned ${def.name} ${res.asksInWindow} times in a day. She does not like to be bugged — ` +
        `your favor with her is dinged by ${res.favorLost} (now ${Math.floor(res.favor ?? 0)}). ` +
        `The full record stands in the Oracle Hall, where she keeps it.`,
      category: "alert",
      sentAt: now,
    });
  }
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st), audience: res };
});

// ORACLE STANDING — carry Codices to an Oracle (the engine's real
// donateCodices; the player's stock is checked and deducted here, the
// caller-side duty the engine's contract names).
const oracleDonateFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), oracleId: z.string(), count: z.number().int().min(1).max(999) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const def = ORACLE_BY_ID[data.oracleId as OracleId];
  if (!def) return { ok: false, error: "No such Oracle." };
  if (Math.floor(st.codices ?? 0) < data.count) return { ok: false, error: "You don't hold that many Codices." };
  const res = donateCodices(st, def.id, data.count, Date.now());
  if (!res.ok) return { ok: false, error: res.error };
  st.codices = Math.floor(st.codices ?? 0) - data.count;
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// ORACLE STANDING — seek an Oracle's cleansing (the engine's real
// performCleansing, gates and all).
const oracleCleanseFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), oracleId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const def = ORACLE_BY_ID[data.oracleId as OracleId];
  if (!def) return { ok: false, error: "No such Oracle." };
  const res = performCleansing(st, def.id, Date.now());
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// THE ASCENSION GATE — perform the Elevation (design/unbound-ascension.md
// §4). Unanimity is re-read from the favor ledger inside performElevation
// — the client cannot argue its way past the six. On success the moment
// is NOT a quiet flag flip: the proclamation is mailed to the ascended,
// and Dawn's greeting rides the result when the claim is her first
// meeting. Earn-only (§9): nothing purchasable reaches this handler.
const oracleElevateFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { elevation?: ElevationResult }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const res = performElevation(st, now);
  if (!res.ok) return { ok: false, error: res.error, elevation: res };
  sendMail(st, {
    from: "system",
    fromName: "Dawn",
    subject: "The Elevation — the six have spoken",
    body:
      `${res.proclamation ?? "The six speak as one: you are worthy."}\n\n` +
      "The title is yours and does not fade. Dawn, the Radiant, claims you as her own from this day — " +
      "her counsel is yours on demand, and every grandmother's word will find you each morning.",
    category: "announcement",
    sentAt: now,
  });
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st), elevation: res };
});

// THE REKINDLING (unbound-ascension.md §6) — the ascended rekindles
// the season's faded Oracle-max power through devotion play. The deed
// count is re-read from the lifetime favor ledger inside
// performRekindling; nothing at this door grants favor.
const oracleRekindleFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { rekindle?: RekindleResult }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const res = performRekindling(st, now);
  if (!res.ok) return { ok: false, error: res.error, rekindle: res };
  sendMail(st, {
    from: "system",
    fromName: "Dawn",
    subject: "The power rekindles",
    body:
      "The ember catches. What the season faded, your deeds have lit again — every Oracle's greatest " +
      "blessing is yours at once, until the next season turns and asks the pilgrimage of you once more.",
    category: "announcement",
    sentAt: now,
  });
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st), rekindle: res };
});

// THE LAYING DOWN (unbound-ascension.md §7) — artifact relinquishment.
// A surrender, never a transfer: the relic leaves the colony's record
// entirely and the Oracles keep the ledger entry. NO favor is granted
// (earn-only; a faucet here would farm trust from found relics). The
// judge — ownership, incubation, the meeting — is relinquishRelic.
const oracleRelinquishFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), relicId: z.string(), oracleId: z.string() })
).handler(async ({ data }): Promise<GameResult & { relinquish?: RelinquishResult }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const def = ORACLE_BY_ID[data.oracleId as OracleId];
  if (!def) return { ok: false, error: "No such Oracle." };
  const now = Date.now();
  const res = relinquishRelic(st, data.relicId, def.id, now);
  if (!res.ok) return { ok: false, error: res.error, relinquish: res };
  sendMail(st, {
    from: "system",
    fromName: def.name,
    subject: `Laid down: ${res.surrender?.name ?? "a relic"}`,
    body:
      `${res.surrender?.name ?? "The relic"} is out of your hands now — laid down to ${def.name} ${def.epithet}, ` +
      `and not coming back. ${res.surrender?.cooked ? "It was cooked, and yours, and now it is neither: it belongs to the world's memory. " : ""}` +
      `The Hall keeps the record of the surrender. No favor changes hands for this — some acts are their own weight.`,
    category: "announcement",
    sentAt: now,
  });
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st), relinquish: res };
});

// SIX-SERVER STANDING (unbound-ascension.md §2) — read this account's
// Oracle standing on every registered world. THIS world answers from
// its own ledger (the envelope is built here, no wire); every other
// world is asked over the raid wire's posture (fetchOracleStanding —
// secret, fail-closed, dirt-refusing). The reads are DISPLAY ONLY:
// nothing foreign is ever written into this world's favor ledger.
// A world that cannot be read reports its honest state (unread /
// no colony there) — never an invented empty book.
export interface WorldStandingRead {
  worldId: string;
  raceLock: string;
  state: "read" | "no_colony" | "unread";
  standing?: OracleStandingEnvelope;
  error?: string;
}

const oracleWorldStandingFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { worlds?: WorldStandingRead[] }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const homeWorld = WORLD_CONFIG_PUBLIC.worldId;
  const reads: WorldStandingRead[] = [];
  for (const entry of serverRegistry()) {
    if (entry.worldId === homeWorld) {
      reads.push({
        worldId: entry.worldId,
        raceLock: entry.raceLock,
        state: "read",
        standing: buildOracleStandingEnvelope(st, accountId, now),
      });
      continue;
    }
    const res = await fetchOracleStanding(entry.worldId, accountId);
    if (res.ok && res.standing) {
      reads.push({ worldId: entry.worldId, raceLock: entry.raceLock, state: "read", standing: res.standing });
    } else if (res.error === "no_colony_here") {
      reads.push({ worldId: entry.worldId, raceLock: entry.raceLock, state: "no_colony", error: res.error });
    } else {
      reads.push({ worldId: entry.worldId, raceLock: entry.raceLock, state: "unread", error: res.error });
    }
  }
  return { ok: true, worlds: reads };
});

// FIELD ASSIGNMENT = ESCORT (owner 2026-10-22, game/escort.ts): assign
// (or clear) a field's Escort — the hero who holds that post until the
// player manually changes it. Eligibility is re-validated server-side
// against the earned roster; a hero holds at most one field.
const assignFieldHeroFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), field: z.enum(["helm", "exploration", "barracks", "sanctuary", "lab", "beachhead"]), heroId: z.string().nullable() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = assignFieldHero(st, data.field as EscortFieldId, data.heroId);
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// VEHICLE LOADOUTS (owner Nov 6 2026; game/vehicle-loadouts.ts): one
// change door for both fitting surfaces — the in-world window (via
// the radial wheel) and the Loadout page's machine desk post through
// THIS fn, so a fit is the same truth from either chair. The verb
// owns every gate (owned-only, field-refit gates, preset law); a
// refusal is answered with its plain line and nothing is saved.
const vehicleFitChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("fit-gun"), kind: z.string().nullable() }),
  z.object({ type: z.literal("fit-plating"), tier: z.number(), kind: z.enum(["plate", "ablative", "reactive"]).optional() }),
  z.object({ type: z.literal("fit-tool"), kind: z.enum(["mining", "salvage"]).nullable() }),
  z.object({ type: z.literal("fit-gear-gun"), itemId: z.string().nullable() }),
  z.object({ type: z.literal("fit-gear-plating"), itemId: z.string().nullable() }),
  z.object({ type: z.literal("load-rack"), item: z.object({ type: z.enum(["pack", "resource"]), id: z.string() }), qty: z.number() }),
  z.object({ type: z.literal("unload-rack"), item: z.object({ type: z.enum(["pack", "resource"]), id: z.string() }), qty: z.number() }),
  z.object({ type: z.literal("seat"), heroId: z.string().nullable() }),
  z.object({ type: z.literal("seat-gunner"), heroId: z.string().nullable() }),
  z.object({
    type: z.literal("seat-station"),
    station: z.enum(["engineer", "gunner", "logistics"]),
    heroId: z.string().nullable(),
  }),
  z.object({ type: z.literal("hazard-duty"), duty: z.enum(["radiation"]).nullable() }),
  z.object({ type: z.literal("save-preset"), name: z.string().max(40) }),
  z.object({ type: z.literal("apply-preset"), name: z.string().max(40) }),
  z.object({ type: z.literal("delete-preset"), name: z.string().max(40) }),
  z.object({ type: z.literal("rename-preset"), name: z.string().max(40), to: z.string().max(40) }),
]);

const applyVehicleFitFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    vehicle: z.enum(["buggy", "ship"]),
    change: vehicleFitChangeSchema,
    atBase: z.boolean(),
    moving: z.boolean().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const hazmatBeforeFit = st.resources.hazmat;
  const res = applyVehicleFit(st, data.vehicle as VehicleId, data.change as VehicleFitChange, {
    atBase: data.atBase,
    moving: data.moving === true,
  });
  if (!res.ok) return { ok: false, error: res.error };
  // RE-LOCK NOTICE: suits loaded onto a rack have left stores — if
  // that re-hangared a deep site, the log says so in the same breath.
  // (Any fit change can move suits — a preset apply loads racks too —
  // so the check rides the hazmat delta, not the change's name.)
  engine.noteDeepRelocks(st, hazmatBeforeFit, "loading suits into a vehicle rack");
  // FIRSTS (Nov 9 2026): the first fit landed on the SHIP pays.
  if (data.vehicle === "ship") noteFirst(st, "ship-fitted");
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// THE APPOINTED KEEPER attends (owner Nov 6 2026): one call steps the
// ruled escalation — ask, ask, then he draws from stocks. The daily
// roll is the natural caller; this fn is the standing manual door
// (the fitting window's keeper button + any future report surface).
const keeperAttendFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), vehicle: z.enum(["buggy", "ship"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  refreshRecovery(st, now);
  keeperAttend(st, data.vehicle as VehicleId, now);
  keeperFuel(st, data.vehicle as VehicleId, now);
  keeperFeed(st, data.vehicle as VehicleId, now);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// VEHICLE PERSISTENCE (Nov 6 2026; game/vehicle-persistence.ts): the
// ground view's heartbeat — where the colony's machines stand. The
// client sends the whole record (both machines, last write wins on
// the player's own colony); the module sanitizes before anything is
// stored, so a bad payload parks nothing and breaks nothing. This is
// a position record, not a transaction: no gates, no refusals.
// BURN + CASCADE (Nov 9 2026; game/vehicle-power.ts): the tanks ride
// the same record — optional, so pre-build clients still validate;
// the sanitizer clamps whatever arrives.
const machinePowerSchema = z.object({
  battery: z.number(),
  fuel: z.number(),
  active: z.enum(["battery", "fuel"]),
});
const parkedBuggySchema = z.object({
  groundId: z.string(),
  x: z.number(),
  z: z.number(),
  heading: z.number(),
  hull01: z.number().optional(),
  destroyed: z.boolean().optional(),
  power: machinePowerSchema.optional(),
});
const parkedShipSchema = z.object({
  groundId: z.string(),
  x: z.number(),
  z: z.number(),
  heading: z.number(),
  mode: z.string(),
  hull01: z.number(),
  pilotHeroId: z.string().nullable(),
  airMinutes: z.number(),
  power: machinePowerSchema.optional(),
});
const vehicleMachinesSyncFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    machines: z.object({
      buggy: parkedBuggySchema.nullable(),
      ship: parkedShipSchema.nullable(),
    }),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  storeVehicleMachines(st, data.machines);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// PRESENCE — THE STAND (owner Nov 8 2026; game/presence.ts): the
// ground view's word on where the avatar stands, sent quietly on the
// machines sync's cadence and once more as the view unmounts. A null
// stand is the door's word: he stepped through (or fell) — the body
// is off the field and the stand is done. Like the machines sync this
// is a record, not an action: presence.ts sanitizes the stand before
// anything is stored, and the same stroke stamps liveness.
const presenceStandFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    stand: z.object({
      groundId: z.string(),
      groundLabel: z.string(),
      x: z.number(),
      z: z.number(),
      yaw: z.number(),
    }).nullable(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  recordStand(st, data.stand, Date.now());
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// WAYPOINT SYNC (owner, Nov 9 2026): the player's navigation marks
// for ONE ground, posted whole by the ground view whenever the book
// changes — a record, not an action, exactly the presence stand's
// posture. waypoints.ts sanitizes every write (the cap, the name
// and coord clamps, the active seat's honesty), so what lands in
// the save is always a book the law allows; the handler only
// routes and persists. An empty book clears the ground's entry.
const waypointsSyncFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    groundId: z.string().min(1).max(128),
    book: z.object({
      list: z.array(z.object({
        id: z.string(),
        name: z.string(),
        x: z.number(),
        z: z.number(),
      })).max(64),
      activeId: z.string().nullable(),
      next: z.number(),
    }),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  // THE STITCH SPAN (Nov 20 2026): the home ground's book ranges
  // the world — a planet mark must round-trip through this verb
  // exactly where the player set it; every other ground's book
  // keeps the field span its ground honestly spans.
  const spanForGround = (g: string) => (g === HOME_GROUND_ID ? WORLD_WAYPOINT_SPAN : FIELD_WAYPOINT_SPAN);
  const state = sanitizeWaypointState(st.waypoints, spanForGround);
  const clean = sanitizeWaypointBook(data.book, spanForGround(data.groundId));
  if (clean.list.length === 0) delete state[data.groundId];
  else state[data.groundId] = clean;
  st.waypoints = state;
  // FIRSTS (Nov 9 2026): the first waypoint ever set pays its first.
  if (clean.list.length > 0) noteFirst(st, "waypoint-set");
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// THE SQUAD LIBRARY (Hans, Nov 24 2026; game/squad-library.ts): the
// player's saved squads, posted whole by the Formation Room whenever
// the library changes — a record, not an action, exactly the
// waypoint book's posture. squad-library.ts sanitizes every write,
// so what lands in the save is always a library the law allows; the
// handler only routes and persists. An empty library clears it.
const squadLibrarySyncFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    library: z.array(z.object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      count: z.number(),
      role: z.string(),
      category: z.string().optional(),
      duties: z.array(z.string()),
      customLists: z.array(z.object({ name: z.string(), actions: z.array(z.string()) })),
      savedAt: z.number(),
    })).max(32),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const clean = sanitizeSquadLibrary(data.library);
  if (clean.length === 0) delete st.squadLibrary;
  else st.squadLibrary = clean;
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// SHARED COMMS POOL (owner, Nov 12 2026 — game/war/command-pool.ts):
// the community command floor's server side. A share is WORDS ONLY —
// a phrase and the real order template it stands for; no audio or
// voice data exists anywhere in this surface. The verbs are records,
// not actions, in the waypoint sync's posture: the handler routes,
// sanitizes (against the REAL order set, with the ear's own
// normalizer), and writes the account's row in the pool ledger.
// Promotion is computed on the floor read from the ledger whole, so
// an un-share (retract one phrase, or the switch going off = retract
// all) truly removes the player from the crowd's math.
const shareCommandPhraseFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    phrase: z.string().min(1).max(512),
    templateId: z.string().max(32),
    addresseeKind: z.string().max(32),
    dir: z.string().max(8).optional(),
    paces: z.number().optional(),
    coverVector: z.string().max(32).optional(),
  })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; value?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const share = sanitizePoolShare(data);
  if (!share) return { ok: false, error: "That phrase doesn't name a real order — nothing was shared." };
  // Book-scale cap: a re-send of a standing phrase replaces it and
  // never counts against the cap; only a NEW phrase does.
  if (!(await hasPoolShare(accountId, share.phrase)) && (await countPoolShares(accountId)) >= POOL_MAX_SHARES_PER_ACCOUNT) {
    return { ok: false, error: "Your shared list is full — unshare a phrase first." };
  }
  await upsertPoolShare({
    accountId,
    phrase: share.phrase,
    phraseDisplay: share.phraseDisplay,
    templateId: share.templateId,
    addresseeKind: share.addresseeKind,
    dir: share.dir ?? null,
    paces: share.paces ?? null,
    coverVector: share.coverVector ?? null,
    createdAt: Date.now(),
  });
  return { ok: true, value: "shared" };
});

const retractCommandPhraseFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    phrase: z.string().min(1).max(512),
  })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; value?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  await deletePoolShare(accountId, poolNormalizePhrase(data.phrase));
  return { ok: true, value: "retracted" };
});

const unshareCommandPoolFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; value?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  await deleteAllPoolShares(accountId);
  return { ok: true, value: "unshared" };
});

/** The community floor, promoted on read: phrases whose winning
 *  template clears POOL_PROMOTE_PLAYERS + POOL_PROMOTE_AGREEMENT over
 *  the whole ledger. Versioned so a client can see its cache is
 *  current; the read itself is the client's once-a-day courtesy. */
const getCommandFloorFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; version?: string; floor?: FloorEntry[] }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const rows = await loadPoolShares();
  const ledger = rows.flatMap((r) => {
    const share = sanitizePoolShare({
      phrase: r.phraseDisplay,
      templateId: r.templateId,
      addresseeKind: r.addresseeKind,
      dir: r.dir ?? undefined,
      paces: r.paces ?? undefined,
      coverVector: r.coverVector ?? undefined,
    });
    return share ? [{ accountId: r.accountId, share }] : [];
  });
  const floor = computeFloor(aggregatePool(ledger));
  return { ok: true, version: floorVersion(floor), floor };
});

// MACHINE REFUEL (burn-cascade build, Nov 9 2026): load fuel packs /
// battery cells from the colony stores into a standing machine's
// tanks — the fix the dead-machine refusal names (Button Law). The
// judge is loadMachinePower (game/vehicle-power.ts): whole packs,
// tank-capped, the stores debited — one ledger truth. The machine
// must STAND in the record (she loads where she stands); a machine
// with no record has never been driven and fields at the factory
// fill on her first spawn instead.
const machineRefuelFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    vehicle: z.enum(["buggy", "ship"]),
    fuel: z.number().int().min(0).max(99).optional(),
    battery: z.number().int().min(0).max(99).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const machines = ensureVehicleMachines(st);
  const rec = machines[data.vehicle];
  if (!rec) return { ok: false, error: "She isn't standing anywhere yet — take her out first, then load her where she stands." };
  const tank = data.vehicle === "buggy" ? BUGGY_TANK : SHIP_TANK;
  // A record with no power block predates the burn: she still holds
  // her as-delivered factory fill (the ground spawn seam reads it
  // the same way — one truth at both doors).
  const power = rec.power ?? createMachinePower(st.race);
  const moved = loadMachinePower(st, power, tank, { fuel: data.fuel ?? 0, battery: data.battery ?? 0 });
  settleActiveSource(power, st.race);
  rec.power = power;
  if (moved.fuel + moved.battery <= 0) {
    return { ok: false, error: "Nothing loaded — the tanks are full or the stores are empty. Check the ledger: fuel and battery live in the colony stores." };
  }
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// RECOVERY (owner doctrine Nov 6–8 2026; game/recovery.ts): one
// door, verb-dispatched — call the command ship (the carrier), tow a
// wreck home, load/unload the buggy aboard the ship, and the FALL
// report (extraction + the spill). Every call settles matured
// transits first (refreshRecovery) and saves back whenever it ran:
// a settlement is a legitimate write, never a partial one.
const recoveryVerbFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    verb: z.enum(["call-carrier", "call-refuel", "tow", "load-buggy", "unload-buggy", "fell"]),
    vehicle: z.enum(["ship", "buggy"]).optional(),
    groundId: z.string().optional(),
    x: z.number().optional(),
    z: z.number().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const res =
    data.verb === "call-carrier" ? callCarrier(st, now)
    : data.verb === "call-refuel" ? callRefuel(st, data.vehicle ?? "ship", now)
    : data.verb === "tow" ? callTow(st, now, data.vehicle ?? "buggy")
    : data.verb === "load-buggy" ? carrierLoadBuggy(st, now)
    : data.verb === "unload-buggy" ? carrierUnloadBuggy(st, now)
    : beginExtraction(st, { groundId: data.groundId ?? "", x: data.x ?? 0, z: data.z ?? 0 }, now);
  // FIRSTS (Nov 9 2026): the first tow / carrier call pays its first.
  if (res.ok && (data.verb === "call-carrier" || data.verb === "tow")) noteFirst(st, "tow-called");
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: res.ok, error: res.error, state: publicState(st) };
});

// RECOVERY — THE SNATCH: a ground crate (the death-spill's leavings)
// changes hands. The crate lives in its OWNER's record; the taker
// must be standing over it (his presence stand, server truth —
// recovery.ts judges the reach). Custody transfers on the touch;
// both saves are written, the owner's first (the poke's precedent).
const groundCrateSnatchFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    ownerGameId: z.string().min(1),
    crateId: z.string().min(1),
    verb: z.enum(["haul", "open"]),
    vehicle: z.enum(["buggy", "ship"]).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const action = data.verb === "haul"
    ? ({ kind: "haul", vehicle: data.vehicle ?? "buggy" } as const)
    : ({ kind: "open" } as const);
  if (data.ownerGameId === (st.gameId ?? "")) {
    const res = snatchGroundCrate(st, st, data.crateId, action, now);
    // FIRSTS (Nov 9 2026): a snatch is the same two deeds through a
    // second door — the exactly-once stamp keeps the pair honest.
    if (res.ok && data.verb === "open") noteFirst(st, "crate-opened");
    if (res.ok && data.verb === "haul") noteFirst(st, "pack-hauled");
    const saved = await saveActiveState(accountId, st);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
    return { ok: res.ok, error: res.error, state: publicState(st) };
  }
  const found = await findSaveByGameId(data.ownerGameId);
  if (!found) return { ok: false, error: "No colony by that record stands on this world." };
  const owner = found.saves.games[found.gameId];
  if (!owner) return { ok: false, error: "No colony by that record stands on this world." };
  const res = snatchGroundCrate(owner, st, data.crateId, action, now);
  if (res.ok && data.verb === "open") noteFirst(st, "crate-opened");
  if (res.ok && data.verb === "haul") noteFirst(st, "pack-hauled");
  found.saves.games[found.gameId] = owner;
  const ownerSaved = await saveAccountSaves(found.accountId, found.saves);
  if (!ownerSaved) return { ok: false, error: "The take didn't land — please try again." };
  await saveActiveState(accountId, st);
  return { ok: res.ok, error: res.error, state: publicState(st) };
});

// PRESENCE — THE HEARTBEAT: the shell's ~15 s liveness stamp while
// the game is open. This is the stamp the ghost judge reads: a yank
// or crash simply stops it arriving, and the ghost is judged from
// the last stamp the server holds. Returns the caller's OWN resolved
// presence view (light — no full state) so the shell's Return button
// and poke notices ride the same beat.
const presenceHeartbeatFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; presence?: PresenceView }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true };
  const now = Date.now();
  stampSeen(st, now);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false };
  return { ok: true, presence: resolvePresence(st, now) };
});

// PRESENCE — POKES SEEN: his word that the waiting pokes reached his
// eyes (the notices' dismiss). Consuming is a record write like any
// other — the pokes stay in the record, marked seen.
const presencePokesSeenFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; presence?: PresenceView }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true };
  const now = Date.now();
  markPokesSeen(st);
  stampSeen(st, now);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false };
  return { ok: true, presence: resolvePresence(st, now) };
});

// PRESENCE — THE POKE (owner Nov 8 2026): tap an unattended avatar,
// its player hears it wherever his attention is. The server judges
// the whole thing (presence.ts tryPoke): the target must stand
// unattended — away, ghost, or gone — and the cooldown rides the
// POKER's own record. The poke is written into the TARGET's save:
// named (the poker's commander name) and placed (the ground the
// target's avatar stands on, from the target's own stand).
const pokePlayerFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), targetGameId: z.string().min(1) })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  if (st.gameId === data.targetGameId) return { ok: false, error: "That's your own avatar." };
  const found = await findSaveByGameId(data.targetGameId);
  if (!found) return { ok: false, error: "No colony by that record stands on this world." };
  const target = found.saves.games[found.gameId];
  if (!target) return { ok: false, error: "No colony by that record stands on this world." };
  const now = Date.now();
  const res = tryPoke(target, st, {
    fromGameId: st.gameId ?? "",
    fromName: st.playerName ?? "A commander",
    targetGameId: data.targetGameId,
  }, now);
  if (!res.ok) return { ok: false, error: res.error };
  found.saves.games[found.gameId] = target;
  const targetSaved = await saveAccountSaves(found.accountId, found.saves);
  if (!targetSaved) return { ok: false, error: "The poke didn't land — please try again." };
  // The cooldown stamp rides the poker's own record; its save
  // failure never un-lands a delivered poke, so it is best-effort
  // after the target's write is durable.
  stampSeen(st, now);
  await saveActiveState(accountId, st);
  return { ok: true };
});

// PILOT XP (Nov 6 2026; game/pilot-skills.ts + the gate in
// game/vehicle-loadouts.ts): the ground view's deed heartbeat — the
// flight deeds it witnessed (whole minutes at the stick, ship-gun
// kills, telegraphed touchdowns), sent in small batches as they
// settle. Like the machines sync this is a record, not an action:
// no gates of its own — applyPilotXpAwards judges the one rule
// (the deeds pay the SEATED pilot, read from the server's own fit
// record) and clamps every count before a single point lands.
// DOWN ACCRUAL rides the same heartbeat (small wires, Nov 9 2026):
// a batch is valid with deeds alone, judged falls alone, or both —
// the falls are stamped + judged server-side by game/down-accrual.ts.
const awardPilotXpFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    heroId: z.string().min(1),
    awards: z.array(z.object({
      source: z.enum(["flightMinute", "shipKill", "touchdown", "buggyKill"]),
      times: z.number(),
    })).min(0).max(4),
    downs: z.array(z.object({
      downId: z.string().min(1).max(160),
      killerHeroId: z.string().min(1),
      victimId: z.string().min(1),
      victimColonyId: z.string().min(1),
      victimKind: z.enum(["chorus", "player"]),
      warmonger: z.boolean(),
      method: z.enum(["ship", "foot", "other"]),
      venue: z.enum(["beachhead", "raid", "arena", "arranged", "other"]),
    })).max(8).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const downs = (data.downs ?? []) as JudgedDownFact[];
  if (data.awards.length === 0 && downs.length === 0) {
    return { ok: false, error: "Nothing to record." };
  }
  if (data.awards.length > 0) {
    const res = applyPilotXpAwards(st, data.heroId, data.awards as PilotXpAward[]);
    if (!res.ok) return { ok: false, error: res.error };
    // THE XP SPLIT (Part F, owner Nov 9 2026 ~20:38 EST): the same
    // batch's ship kills pay the seated GUNNER's line its doubled
    // half — judged off the batch that just landed, the server's
    // own fit record for both seats (gunner-skills'
    // applyGunnerKillShare: both stations manned by DIFFERENT
    // heroes, or nothing doubles; minutes and touchdowns never
    // reach the gunner's line).
    const fits = ensureVehicleFits(st);
    applyGunnerKillShare(st, { pilotId: fits.ship.pilotId, gunnerId: fits.ship.gunnerId }, data.awards as PilotXpAward[]);
    // THE BUGGY'S SPLIT (ground-gunner build, Nov 26 2026): the
    // same batch's buggy kills pay the buggy's seated GUNNER his
    // share — judged off the batch that just landed for the
    // appointed driver, the server's own fit record for both seats
    // (gunner-skills' applyBuggyGunnerKillShare: both seats manned
    // by DIFFERENT heroes, or nothing pays; flight deeds never
    // reach the buggy gunner's line).
    applyBuggyGunnerKillShare(st, { driverId: fits.buggy.driverId, gunnerId: fits.buggy.gunnerId }, data.awards as PilotXpAward[]);
    // FIRSTS (Nov 9 2026): the flight sources are flight deeds —
    // the first landed flight award is the first flight. A buggy
    // gun deed is not a flight; a batch of nothing but buggy kills
    // must not mint the flight first.
    if ((data.awards as PilotXpAward[]).some((a) => a.source !== "buggyKill")) {
      noteFirst(st, "flight");
    }
  }
  if (downs.length > 0) {
    // DOWN ACCRUAL (small wires, Nov 9 2026): the same heartbeat
    // carries the falls the ground's judges ruled. Judged against
    // THIS save — stamped once, ship kills gated on the pilot this
    // save's own fit record seats (the deed gate's own read).
    const shipFit = fitOf(st, "ship") as { pilotId?: string | null };
    applyJudgedDowns(st, typeof st.gameId === "string" ? st.gameId : "", downs, {
      seatedShipPilotId: shipFit.pilotId ?? null,
    });
  }
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// BUGGY SEAT XP (Part A, crew-lines build Nov 9 2026): the buggy
// twin of the pilot heartbeat — whole DRIVEN minutes in the buggy
// seat, judged by applyMechSeatAwards (the deeds pay the buggy's
// recorded driver only; the caller names minutes, the gate clamps).
const awardMechSeatXpFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), heroId: z.string(), minutes: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = applyMechSeatAwards(st, data.heroId, Math.max(0, Math.floor(data.minutes)));
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// TARGET PAINTING (Part E, crew-lines build Nov 9 2026): the
// Logistics wheel's star verb, server-judged — the painter is THIS
// colony, the ship's position is read off her own machine record,
// the seated logistics officer's bends stretch reach and life, and
// the placement judge (target-paint.ts) refuses an unreachable mark
// in words. TRUST SEAM (named, the Victor-claim precedent): the
// target's position is client-reported in v1 — the reach judge
// bounds what a lie can buy, and turrets still require their own
// range + line of sight + feed at the shot. A landed paint seasons
// the seated officer's logistics line (paintPlaced); solo, the deed
// stands and no line is paid (the officer-only rule, named in the
// checkpoint).
const paintTargetFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    target: z.object({ id: z.string(), x: z.number(), z: z.number() }),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const fits = ensureVehicleFits(st);
  const ship = ensureVehicleMachines(st).ship;
  if (!ship) return { ok: false, error: "Your command ship has no standing position on record — bring her to ground first." };
  const bends = logisticsBendsOf(st, fits.ship.logisticsId);
  st.targetPaints ??= [];
  const res = placePaint(st.targetPaints, {
    painterColonyId: typeof st.gameId === "string" ? st.gameId : "",
    painterPos: { x: ship.x, z: ship.z },
    target: data.target,
    now: Date.now(),
    bends,
  });
  if (!res.ok) return { ok: false, error: res.error };
  if (fits.ship.logisticsId) awardLogisticsXp(st, fits.ship.logisticsId, "paintPlaced", 1);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// SHIPBOARD PAINTING (ship fire control, Nov 26 2026 — owner
// ~15:44 EST: "hit Logistics, paint these targets down, go to
// Gunner"): the rundown's paint/unpaint verb, server-judged on the
// paintTargetFn pattern — the painter is THIS colony, the ship's
// position is read off her own machine record, the seated logistics
// officer's bends stretch reach and life, and the placement judge
// (ship-fire-control.ts, on target-paint.ts's own constants) refuses
// an unreachable mark in words. The book is the ship's OWN
// (GameState.shipPaints): plural marks for the gunner's priority
// list — the designation book above keeps its one-mark turret law,
// untouched. Same TRUST SEAM as the designation paint: the target's
// position is client-reported in v1 and the reach judge bounds what
// a lie can buy. A landed paint seasons the seated officer's
// logistics line (paintPlaced) — PENCIL FLAGGED in the checkpoint:
// the deed pays per landed shipboard paint, as the designation verb
// pays per placement; the owner's pen settles plural paints.
const shipPaintFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    mode: z.enum(["paint", "unpaint"]),
    target: z.object({ id: z.string(), x: z.number(), z: z.number() }),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const fits = ensureVehicleFits(st);
  const ship = ensureVehicleMachines(st).ship;
  if (!ship) return { ok: false, error: "Your command ship has no standing position on record — bring her to ground first." };
  const bends = logisticsBendsOf(st, fits.ship.logisticsId);
  st.shipPaints ??= [];
  const painterColonyId = typeof st.gameId === "string" ? st.gameId : "";
  if (data.mode === "unpaint") {
    unpaintShipTarget(st.shipPaints, painterColonyId, data.target.id, Date.now());
  } else {
    const res = paintShipTarget(st.shipPaints, {
      painterColonyId,
      paintedByHeroId: fits.ship.logisticsId ?? null,
      painterPos: { x: ship.x, z: ship.z },
      target: data.target,
      now: Date.now(),
      bends,
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (fits.ship.logisticsId) awardLogisticsXp(st, fits.ship.logisticsId, "paintPlaced", 1);
  }
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// RADAR JAMMING (Part D, crew-lines build Nov 9 2026): the wheel's
// jam verb, server-judged — the mark lands on THIS colony's jam
// book (ew.ts), its life stretched by the seated officer's jam
// bend; the deed seasons his line (jamLaid). The bend scope is
// ew.ts's own header: presence readings of the jammed hero only —
// cross-colony delivery is the named gap (the record a jam needs
// in the READER's book is written by the cross-colony wire this
// build does not pretend to have built).
const jamTargetFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), targetHeroId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const fits = ensureVehicleFits(st);
  const bends = logisticsBendsOf(st, fits.ship.logisticsId);
  st.jamMarks ??= [];
  placeJam(st.jamMarks, {
    heroId: data.targetHeroId,
    laidByColonyId: typeof st.gameId === "string" ? st.gameId : "",
    now: Date.now(),
    bends,
  });
  if (fits.ship.logisticsId) awardLogisticsXp(st, fits.ship.logisticsId, "jamLaid", 1);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// THE SWEEP'S DEED (Part D, crew-lines build Nov 9 2026): the
// sweep itself is the view's own instrument (the presence tracker
// firms locally, ew.ts) — this verb exists so the deed can season
// the seated officer's line (sweepRun) with the server as the
// judge of who stood in the seat. No officer seated: the sweep
// still ran on the view; the verb simply pays nobody and says so
// in its ok (the officer-only rule, as with paint and jam).
const sweepFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const fits = ensureVehicleFits(st);
  if (fits.ship.logisticsId) {
    awardLogisticsXp(st, fits.ship.logisticsId, "sweepRun", 1);
    const saved = await saveActiveState(accountId, st);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: true, state: publicState(st) };
});

// The first-entry assignment pop-up's deferral: the player assigned
// nobody — recorded so the pop-up never nags twice (the field keeps its
// own standing assign door). Work done while deferred seasons nobody.
const deferFieldAssignmentFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), field: z.enum(["helm", "exploration", "barracks", "sanctuary", "lab", "beachhead"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  deferFieldAssignment(st, data.field as EscortFieldId);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// THE DAILY DEBRIEF (owner 2026-10-22, game/debrief.ts): the window's
// buttons land here — take / later / dismiss / check / uncheck on the
// day's record. loadActiveState advances first, so the record has
// rolled to the server's day before the action is judged against it.
const debriefActFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    action: z.enum(["take", "later", "dismiss", "check", "uncheck"]),
    messageId: z.string().nullable().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = applyDebriefAction(st, data.action as DebriefAction, data.messageId ?? null, Date.now());
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// TIME TOKENS — the EARNED path's spend door (owner direction 2026-09-27).
// Earned only: a token comes from the daily Devotion (claimDailyRewardFn) and
// from nowhere else — there is no purchase path, no price, no product, and
// `storefrontEnabled` stays false. `requestId` is the caller's own idempotency
// key: a retried POST returns `idempotent: true` and takes nothing more off the
// timer. A refusal carries `errorKey`, rendered in the player's own language.
// (The timers this may touch: an armory build, Lab research, a domain deploy.
// An EXPLORATION RUN is refused by name — the ladder's timers are its price.)
const applyTimeTokenFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    sizeId: z.enum(["1m", "5m"]),
    requestId: z.string(),
    kind: z.enum(["armory_build", "research", "domain_deploy", "expedition"]),
    id: z.string().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.applyTimeToken(st, data.sizeId, data.requestId, { kind: data.kind, id: data.id }, Date.now());
  if (res.ok && !res.idempotent) {
    const saved = await saveActiveState(accountId, st);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return {
    ok: res.ok,
    error: res.error,
    errorKey: res.errorKey,
    state: publicState(st),
  };
});

// THE TOKEN LOCK's door (owner ruling, Oct 24 2026): the deliberate press in
// the Stash lands here. Setting or lifting the lock is itself confirmed in
// the sheet before this is ever called; this door only records the player's
// settled choice in the colony state, where `applyTimeToken` enforces it
// against every spend. It spends nothing and grants nothing.
const setTimeTokenLockFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    locked: z.boolean(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  engine.setTimeTokensLocked(st, data.locked);
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// Workshop: craft gear — everyday (Tier 0), fuel/logistics (Tier 1), radiation
// gear + forged alloy (Tier 2). `count` is the BULK door (owner 2026-09-30: the
// workshop's one-at-a-time dialog was redundant and annoying): the handler
// loops `craftItemBatch` so one tap forges up to `count`, stopping at the first
// failure (supplies run dry, alloy recipe incomplete) and reporting how many
// actually landed.
const craftFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), kind: z.enum(["medkit", "mechkit", "armorkit", "skmech", "gas", "battery", "hazmat", "shots", "alloy"]), count: z.number().int().min(1).max(99).optional().default(1), eventId: z.string().min(4).max(80).optional() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  // THE CLICK LAW (owner 2026-10-14), server half: one tap, one charge. A
  // craft whose eventId was already applied is a retry/double-fire of the
  // same press — answer with the current state and craft NOTHING.
  if (data.eventId && (st.recentCraftEvents ?? []).includes(data.eventId)) {
    return { ok: true, state: publicState(st) };
  }
  const res = engine.craftItemBatch(st, data.kind, data.count ?? 1, Date.now());
  if (res.ok && res.state) {
    if (data.eventId) {
      res.state.recentCraftEvents = [...(res.state.recentCraftEvents ?? []), data.eventId].slice(-32);
    }
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// V6 Armory: build/upgrade a weapon family at the Cradle — EARN-ONLY, and that
// claim OUTLIVED the owner's sell-side ruling of 2026-09-27: the engine deducts
// supplies/embers/fuel/plasma and opens a real-time build, and no purchase path
// grants war hardware. What the store sells now is TIME and nothing else
// (`TIME_TOKEN_PACKS`, monetization.ts) — and the storefront is still switched off,
// which is why every handler below is gated on `storefrontEnabled`.
const weaponBuildFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), familyId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.startWeaponBuild(st, data.familyId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});
// TURRET PACKS (Wave 2 WS4): build a turret pack in the Armory. The pack
// builds on the kind's clock and lands in inventory AS A PACK — building
// deploys nothing. Gates (unlock level, slots, stores) live server-side
// in engine.buildTurretPack / turret-packs.ts.
const turretPackBuildFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), kind: z.string().min(1).max(32) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.buildTurretPack(st, data.kind, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The pack build was refused." };
  })
);
// EXTRACTOR PACK (owner, Nov 12 2026): build the site machine's pack
// in the Armory — same bench, same slots, same ledger law as the
// turret packs (engine.buildExtractorPack / extractor-pack.ts). The
// pack lands in the pack inventory; planting spends a CARRIED one.
const extractorPackBuildFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.buildExtractorPack(st, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The pack build was refused." };
  })
);
// TURRET PACKS (Wave 2 WS4): deploy a pack onto a bunker spot — the
// same verb from BOTH chairs (bench = beachhead view, ground = boots
// on the ground). No ownership verdict is computed here any more
// (owner ruling, Nov 14 2026 — the held gate is struck; see
// deployGate in turret-packs.ts).
const turretPackDeployFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.string().min(1).max(32),
    beachheadId: z.string().min(1).max(64),
    bunkerId: z.string().min(1).max(96),
    chair: z.enum(["bench", "ground"]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    engine.ensureBeachheads(st, ctx.now);
    // THE HOME SECTION (owner Nov 3 2026): the same verb serves the
    // Cradle's own ground — the home record resolves beside the war list
    // when the id matches, and the held verdict below is computed from
    // its real controller exactly as for any war bunker.
    engine.ensureHomeGround(st, ctx.now);
    let bh = (st.beachheads ?? []).find((b) => b.id === data.beachheadId);
    if (!bh && st.homeGround && st.homeGround.id === data.beachheadId) {
      bh = st.homeGround;
    }
    if (!bh) return { ok: false, error: "No such beachhead." };
    const bunker = bh.bunkers.find((b) => b.id === data.bunkerId);
    if (!bunker) return { ok: false, error: "No such bunker on this beachhead." };
    // NO OWNERSHIP GATE (owner ruling, Nov 14 2026): the spot's
    // holder is not consulted — a pack may be planted on any bunker
    // spot of a beachhead the player can stand on, held or not.
    // Supply governs the gun's firing, never its building.
    const res = engine.deployTurretPack(
      st,
      { kind: data.kind, spotId: data.bunkerId, chair: data.chair },
      ctx.now,
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The deployment was refused." };
  })
);
// TURRET PACKS (owner ruling, Nov 14 2026): deploy a pack on OPEN
// GROUND of a beachhead — free placement from the ground chair. The
// player plants where he stands (or where he nudged the ring to);
// the record carries its groundPos, and its FEED spot is the nearest
// bunker on that beachhead — the depot book the gun will eat from
// (the forward-base seam: when a planted base becomes a feed source
// of its own, this pick is where it registers). No ownership gate:
// the beachhead need not be his — the same ruling that struck the
// held check in deployGate. The position is clamped to the field
// the ground scene actually builds (FIELD_W × FIELD_D, the ground
// model's own span), so a record can never name ground that does
// not render.
const turretPackDeployAtFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.string().min(1).max(32),
    beachheadId: z.string().min(1).max(64),
    x: z.number().min(-4000).max(4000),
    z: z.number().min(-4000).max(4000),
    chair: z.enum(["bench", "ground"]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    engine.ensureBeachheads(st, ctx.now);
    engine.ensureHomeGround(st, ctx.now);
    let bh = (st.beachheads ?? []).find((b) => b.id === data.beachheadId);
    if (!bh && st.homeGround && st.homeGround.id === data.beachheadId) {
      bh = st.homeGround;
    }
    if (!bh) return { ok: false, error: "No such beachhead." };
    if (!bh.bunkers.length) return { ok: false, error: "No bunker on this beachhead to feed the gun." };
    const FIELD_W = 520, FIELD_D = 320;
    const gx = Math.max(-FIELD_W / 2, Math.min(FIELD_W / 2, data.x));
    const gz = Math.max(-FIELD_D / 2, Math.min(FIELD_D / 2, data.z));
    const nx = gx / FIELD_W + 0.5, nz = gz / FIELD_D + 0.5;
    let feed = bh.bunkers[0];
    let best = Infinity;
    for (const b of bh.bunkers) {
      const d = (b.x - nx) * (b.x - nx) + (b.y - nz) * (b.y - nz);
      if (d < best) { best = d; feed = b; }
    }
    const res = engine.deployTurretPack(
      st,
      { kind: data.kind, spotId: feed.id, chair: data.chair, groundPos: { x: gx, z: gz } },
      ctx.now,
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The deployment was refused." };
  })
);
// TURRET PACKS ON BARE GROUND (Nov 14 2026 — the staging post's
// sibling door): turretPackDeployAtFn above plants on a BEACHHEAD,
// feeding from its nearest bunker, and refuses a bunkerless field
// outright ("No bunker on this beachhead to feed the gun"). A bare
// ground — a foreign arrival section, any ground with no bunkers at
// all — had NO deploy door, so the build-anywhere ruling stopped at
// the water's edge. This verb plants where he stands on such a
// ground: the record's spot names the GROUND itself (its feed is
// the staging post in reach, read by the ground fight's ledgers —
// game/staging-post.ts), the position clamps to the field the scene
// builds, and the plant is judged against his recorded stand: he
// deploys where he stands, never on a ground he isn't on.
const turretPackDeployGroundFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.string().min(1).max(32),
    groundId: z.string().min(1).max(96),
    x: z.number().min(-4000).max(4000),
    z: z.number().min(-4000).max(4000),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const stand = resolvePresence(st, ctx.now).stand;
    if (!stand || stand.groundId !== data.groundId) {
      return { ok: false, error: "You deploy where you stand — this is not the ground under your boots." };
    }
    const FIELD_W = 520, FIELD_D = 320;
    const gx = Math.max(-FIELD_W / 2, Math.min(FIELD_W / 2, data.x));
    const gz = Math.max(-FIELD_D / 2, Math.min(FIELD_D / 2, data.z));
    const res = engine.deployTurretPack(
      st,
      { kind: data.kind, spotId: data.groundId, chair: "ground", groundPos: { x: gx, z: gz } },
      ctx.now,
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The deployment was refused." };
  })
);
// TURRET PACKS (owner's walk, Oct 31 2026): DISMANTLE a fielded
// turret — it comes down whole and returns to inventory AS ITS PACK
// (engine.dismantleTurretPack / turret-packs.ts own the rule), ready
// to deploy on other ground. One verb for every spot: bunker or
// section, bench or ground — the record is the record.
const turretPackDismantleFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    turretId: z.string().min(1).max(96),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const res = engine.dismantleTurretPack(st, data.turretId);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The dismantle was refused." };
  })
);
// SUPPLY TURRET FEED (owner-live, Nov 15 2026): STOCK a fielded
// Supply Turret — colony supplies move into its store, and guns
// with no bunker feed in its reach eat from it in the ground fight
// (engine.stockSupplyTurret / game/supply-feed.ts own the rule and
// the NEED / HAVE / SHORT refusals).
const turretPackStockFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    turretId: z.string().min(1).max(96),
    amount: z.number().min(0).max(100000),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.stockSupplyTurret(st, data.turretId, data.amount, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The haul was refused." };
  })
);
// SUPPLY TURRET FEED (Nov 15 2026): THE DRY REPORT — the ground
// fight's word that a gun fed by a Supply Turret stood silent on a
// dry store; the engine writes it to the colony log so the owner is
// told (the fight is the judge; this records its verdict, exactly
// like turretPackWreckFn).
const supplyTurretDryFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    turretId: z.string().min(1).max(96),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.reportSupplyTurretDry(st, data.turretId, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The report could not be recorded." };
  })
);
// TURRET DEATH (owner, Nov 3 2026): CLEAR a fielded pack turret's
// wreck — the ruin is hauled off its spot and NOTHING comes back
// (no pack; dismantle refuses wrecks for exactly this reason).
const turretPackClearWreckFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    turretId: z.string().min(1).max(96),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const res = engine.clearTurretPackWreck(st, data.turretId);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The clear was refused." };
  })
);
// TURRET DEATH (owner, Nov 3 2026): the ground fight's report — a
// pack turret killed on the ground is stamped wrecked so the death
// persists (the fight is the judge; this records its verdict).
const turretPackWreckFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    turretId: z.string().min(1).max(96),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const res = engine.wreckTurretPack(st, data.turretId);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The wreck could not be recorded." };
  })
);
// SITE SECTIONS (owner Oct 27 2026): deploy a turret pack on a site's
// section — the same verb from BOTH chairs, exactly like the bunker
// door. The held verdict is NOT trusted from the client either: the
// engine computes it from the colony's own expedition on that section
// or its own guns already standing (site-sections.ts owns the law).
// The ecology snapshot is attached first so RISEN ground resolves.
const sectionTurretDeployFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.string().min(1).max(32),
    zoneId: z.string().min(1).max(96),
    depositIdx: z.number().int().min(0).max(16),
    chair: z.enum(["bench", "ground"]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    await attachEcology(st);
    const res = engine.deploySectionTurret(
      st,
      { kind: data.kind, zoneId: data.zoneId, depositIdx: data.depositIdx, chair: data.chair },
      ctx.now,
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The deployment was refused." };
  })
);
// FORWARD BASES (Hans Oct 26 2026): plant a base on the beachhead's
// border. Placement, the kit charge, and every refusal are computed
// server-side in engine.plantForwardBase — the client proposes a spot,
// the server owns the ground truth.
const forwardBasePlantFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    beachheadId: z.string().min(1).max(64),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.plantForwardBase(st, { beachheadId: data.beachheadId, x: data.x, y: data.y }, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The base could not be planted." };
  })
);
// FORWARD BASES: assign / set up the base's supply ship (class, load,
// trip mode, auto-to-front-line). Setup launches nothing by itself.
const forwardBaseShipFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    siteId: z.string().min(1).max(64),
    shipClass: z.enum(["fatcat", "hauler"]).optional(),
    loadAmount: z.number().min(0).max(100000).optional(),
    tripMode: z.enum(["one", "recurring"]).optional(),
    autoFrontLine: z.boolean().optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.setupForwardBaseShip(
      st,
      {
        siteId: data.siteId,
        shipClass: data.shipClass,
        loadAmount: data.loadAmount,
        tripMode: data.tripMode,
        autoFrontLine: data.autoFrontLine,
      },
      ctx.now,
    );
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The ship setup was refused." };
  })
);
// FORWARD BASES: launch the base's supply run — a physical run on a
// real road; refusals (busy / no load / cannot afford) come back as
// visible errors, never silence.
const forwardBaseLaunchFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), siteId: z.string().min(1).max(64) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.launchForwardBaseRun(st, { siteId: data.siteId }, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The run was refused." };
  })
);
// FORWARD BASES: build troops at the base — the DEPOT pays, the muster
// clock builds, the troops stage on this world.
const forwardBaseBuildFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    siteId: z.string().min(1).max(64),
    type: z.string().min(1).max(32),
    count: z.number().int().min(1).max(500),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.buildForwardBaseTroops(st, { siteId: data.siteId, type: data.type, count: data.count }, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The build was refused." };
  })
);
// FORWARD BASES: abandon a base — footprint cleared, route ended,
// depot and staged troops left behind (the panel warns before the tap).
const forwardBaseAbandonFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), siteId: z.string().min(1).max(64) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.abandonForwardBase(st, { siteId: data.siteId }, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The base could not be struck." };
  })
);
// V6 Lab: condense 25 embers → 1 plasma (research-gated, deterministic, earn-only).
const refinePlasmaFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.refinePlasma(st, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});
// THE FORGE (owner 2026-09-26) — the roll is made and COMMITTED here, on the
// server, in the same operation that consumes the ingredients, and the resulting
// state is persisted before the response leaves. The request carries a recipe id
// and a request id and NOTHING else: no stats, no grade, no seed, no power — so
// the client cannot pick its own outcome, and `requestId` makes a retried
// double-submit a replay of the first result instead of a second roll.
const forgeRollFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), recipeId: z.string(), requestId: z.string() })
).handler(async ({ data }): Promise<GameResult & { item?: ForgeItem; replay?: boolean }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.forgeRoll(st, data.recipeId, data.requestId, accountId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return {
    ok: res.ok,
    error: res.error,
    replay: res.replay,
    item: res.item ? JSON.parse(JSON.stringify(res.item)) : undefined,
    state: res.state ? publicState(res.state) : undefined,
  };
});
// THE FORGE's junk valve: melt a piece back into a fraction of its ingredients.
const forgeMeltFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string() })
).handler(async ({ data }): Promise<GameResult & { refund?: { warplate: number; supplies: number } }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.meltForgeItem(st, data.itemId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, refund: res.refund, state: res.state ? publicState(res.state) : undefined };
});
// THE RELIC BARREL (owner, Oct 27 2026 — the Forge made ready to fire a
// relic to name). The draw is made and COMMITTED here, on the server, via
// the engine's own pull door (grantRelicPull) — the client sends nothing
// but its token, so it cannot pick its outcome. A pull is a FIND, never a
// purchase (relics.ts: earn-only, "nothing purchasable touches this
// module"): no cost is charged and none may ever be added here without a
// new owner ruling. This door exists so the keeper can reach the barrel
// and the Vault his relics already live in — before this wiring the
// system was engine-only and no screen could show or name a relic.
const relicDrawFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { relic?: ReturnType<typeof relicPublicView> }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const rec = grantRelicPull(st, Date.now());
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, relic: JSON.parse(JSON.stringify(relicPublicView(rec))), state: publicState(st) };
});
// THE NAMING (owner rulings, Oct 22 2026 — the Naming Law): the keeper
// speaks a name over his relic ONCE; it is permanent. The engine verb
// (renameRelic) enforces the whole law — at most three words, no titles
// or suffixes, one-time, every refusal changes nothing — this door only
// carries the words to it and the verdict back.
const relicRenameFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), relicId: z.string(), name: z.string() })
).handler(async ({ data }): Promise<GameResult & { name?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = renameRelic(st, data.relicId, data.name, Date.now());
  if (!res.ok) return { ok: false, error: res.error };
  // FIRSTS (Nov 9 2026): the Naming cooks the relic — the first
  // naming pays (the relics ladder pays first relic HELD, not this).
  noteFirst(st, "relic-named");
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, name: res.name, state: publicState(st) };
});
// LOADOUT — dress a hero/leader: equip a forged piece into a slot (swap is
// atomic; the displaced piece returns to the racks), or take one off.
// Server-authoritative: the UI never invents equipped state.
const loadoutBearerSchema = z.object({ kind: z.enum(["hero", "leader"]), id: z.string() });
const equipForgeItemFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string(), bearer: loadoutBearerSchema, slot: z.enum(["weapon", "armor", "module1", "module2", "relic"]) })
).handler(async ({ data }): Promise<GameResult & { swappedId?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.equipForgeItem(st, data.itemId, data.bearer, data.slot, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, swappedId: res.swappedId, state: res.state ? publicState(res.state) : undefined };
});
const unequipForgeItemFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.unequipForgeItem(st, data.itemId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});
// HERO GEAR (design/hero-gear.md) — forge a hero's signature armor or
// modifier, and dress heroes from the gear racks. The craft is made and
// COMMITTED on the server in the same operation that consumes the
// ingredients (deterministic: the named piece at the named grade for the
// named price — no roll), and `requestId` makes a retried double-submit
// a replay of the first craft instead of a second charge (the Click Law).
const craftHeroGearFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), defId: z.string(), grade: z.string(), requestId: z.string() })
).handler(async ({ data }): Promise<GameResult & { item?: import("./hero-gear").HeroGearItem; replay?: boolean }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  if (!(FORGE_GRADE_IDS as readonly string[]).includes(data.grade)) {
    return { ok: false, error: "The Forge has no such grade." };
  }
  const res = engine.craftHeroGear(st, data.defId, data.grade as ForgeGradeId, data.requestId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return {
    ok: res.ok,
    error: res.error,
    replay: res.replay,
    item: res.item ? JSON.parse(JSON.stringify(res.item)) : undefined,
    state: res.state ? publicState(res.state) : undefined,
  };
});
const equipHeroGearFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string(), heroId: z.string() })
).handler(async ({ data }): Promise<GameResult & { swappedId?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.equipHeroGear(st, data.itemId, data.heroId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, swappedId: res.swappedId, state: res.state ? publicState(res.state) : undefined };
});
const unequipHeroGearFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.unequipHeroGear(st, data.itemId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});
// Research tree: appoint a Leader to research a tech (costs Codices + time).
const beginResearchFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), techId: z.string(), leaderId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.beginResearch(st, data.techId, data.leaderId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// THE OFFICER'S COURSE (owner, Nov 22 2026): lay in / drop a step /
// clear the helm officer's working queue (game/officer-course.ts).
// The record mutates in place on the loaded state and is saved back
// whenever the call ran — laying a course also lets the engine's
// driver start the first step on the next advance.
const officerCourseFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    op: z.enum(["set", "drop", "clear"]),
    techId: z.string().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const state = engine.advance(st, now);
  if (data.op === "set") {
    if (!data.techId) return { ok: false, error: "Name the goal first." };
    const course = setOfficerCourse(state, data.techId, now);
    if (!course) return { ok: false, error: "That course is already charted — or already yours.", state: publicState(state) };
    engine.driveOfficerCourse(state, now);
  } else if (data.op === "drop") {
    if (data.techId) dropOfficerCourseStep(state, data.techId);
  } else {
    clearOfficerCourse(state);
  }
  const saved = await saveActiveState(accountId, state);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(state) };
});

// THE PLAYER'S QUEUES (Hans, Nov 26 2026; game/queues.ts): one door for
// the troop build line, the research stack, and the exploration line —
// add / drop / clear per queue. The keeper judges the clock and the
// shape; the engine's drivers (advance) work the lines. After an add,
// the matching driver is nudged so a first item can start in the same
// breath, the officerCourseFn pattern.
const queuesFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string(),
    queue: z.enum(["troops", "research", "exploration"]),
    op: z.enum(["add", "drop", "clear"]),
    type: z.string().optional(),
    count: z.number().int().positive().max(2000).optional(),
    tier: z.number().int().min(1).max(4).optional(),
    techId: z.string().optional(),
    zoneId: z.string().optional(),
    scientists: z.number().int().min(1).max(99).optional(),
    itemId: z.string().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const state = engine.advance(st, now);
  if (!state.race) return { ok: false, error: "Found your colony first." };
  let res: { ok: boolean; error?: string };
  if (data.queue === "troops") {
    res =
      data.op === "add" ? queueTroops(state, { type: data.type ?? "", count: data.count ?? 0, tier: data.tier }, now)
      : data.op === "drop" ? dropTroopQueueItem(state, data.itemId ?? "")
      : clearTroopQueue(state);
    if (res.ok && data.op === "add") engine.driveTroopQueue(state, now);
  } else if (data.queue === "research") {
    res =
      data.op === "add" ? queueResearch(state, data.techId ?? "", now)
      : data.op === "drop" ? dropResearchQueueItem(state, data.techId ?? "")
      : clearResearchQueue(state);
    if (res.ok && data.op === "add") engine.driveResearchQueue(state, now);
  } else {
    res =
      data.op === "add" ? queueExploration(state, { zoneId: data.zoneId ?? "", scientists: data.scientists }, now)
      : data.op === "drop" ? dropExplorationQueueItem(state, data.itemId ?? "")
      : clearExplorationQueue(state);
    if (res.ok && data.op === "add") engine.driveExplorationQueue(state, now);
  }
  const saved = await saveActiveState(accountId, state);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: res.ok, error: res.error, state: publicState(state) };
});

// Crates (owner 2026-11-08): pack / lock / open / hack / haul / unload /
// vault (the unlock vault — a hauled foreign locked crate, 24h to open).
// One door, verb-dispatched to game/crates.ts. Unlike the engine verbs
// these mutate in place and can settle a running crack even on a
// refusal path (refreshCrate), so the loaded state is saved back
// whenever the call ran — every mutation in it is a legitimate
// settlement, never a partial write.
const crateVerbFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    verb: z.enum(["pack", "lock", "open", "hack", "haul", "unload", "vault"]),
    crateId: z.string().optional(),
    combo: z.string().optional(),
    vehicle: z.enum(["buggy", "ship"]).optional(),
    entries: z.array(z.object({
      type: z.enum(["resource", "pack", "medpack"]),
      id: z.string(),
      qty: z.number(),
    })).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const res =
    data.verb === "pack" ? packCrate(st, data.entries ?? [], now)
    : data.verb === "lock" ? lockCrate(st, data.crateId ?? "", data.combo ?? "", now)
    : data.verb === "open" ? openCrate(st, data.crateId ?? "", now)
    : data.verb === "hack" ? attemptHack(st, data.crateId ?? "", now)
    : data.verb === "haul" ? haulCrate(st, data.crateId ?? "", data.vehicle ?? "buggy", now)
    : data.verb === "vault" ? vaultCrate(st, data.crateId ?? "", now)
    : unloadCrate(st, data.crateId ?? "", now);
  // FIRSTS (Nov 9 2026): the first crate opened, the first pack hauled.
  if (res.ok && data.verb === "open") noteFirst(st, "crate-opened");
  if (res.ok && data.verb === "haul") noteFirst(st, "pack-hauled");
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: res.ok, error: res.error, state: publicState(st) };
});

// Diplomacy (owner Nov 8 2026, built Nov 9 2026): appoint / clear the
// diplomat hero, set a per-world stance. One door, verb-dispatched to
// game/diplomacy.ts — the authority (leader permissions), the diplomat
// gate and the pencils are all judged THERE, server-side; this handler
// only routes and persists. Like the crate door, the state is saved
// back whenever the call ran.
const diplomacyVerbFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    verb: z.enum(["appoint", "clear", "set"]),
    heroId: z.string().optional(),
    worldId: z.string().optional(),
    colonyId: z.string().optional(),
    colonyName: z.string().optional(),
    stance: z.string().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const res =
    data.verb === "appoint" ? appointDiplomat(st, data.heroId ?? "", now)
    : data.verb === "clear" ? clearDiplomat(st)
    : isDiplomacyStance(data.stance)
      ? setStance(st, { worldId: data.worldId ?? "", colonyId: data.colonyId ?? "", colonyName: data.colonyName, stance: data.stance }, now)
      : { ok: false, error: "A stance is NEUTRAL, ALIGNED or ENEMY — nothing else exists." };
  // FIRSTS (Nov 9 2026): the first hero appointed to a post, and the
  // first stance ever set, each pay their first.
  if (res.ok && data.verb === "appoint") noteFirst(st, "hero-appointed");
  if (res.ok && data.verb === "set") noteFirst(st, "stance-set");
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: res.ok, error: res.error, state: publicState(st) };
});

// The hidden glimpse decision (rv3 payoff): one choice per game — "seal the
// Record in bone" vs "leave it open". The client offers this exactly once,
// when the resolved rv3 sits unanswered (see play.tsx).
const chooseRevelationFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), choice: z.enum(["sealed", "open"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.chooseRevelation(st, data.choice, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Scout probes: build (supplies), launch at a server, collect the report.
const buildProbeFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.buildScoutProbe(st, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const launchProbeFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), serverId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.launchScoutProbe(st, data.serverId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const collectProbeFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), probeId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  // REAL PROBE (census.ts): the report is the target world's own answer
  // to "who is here?", fetched NOW, at collect time — never a locally
  // generated guess. No answer, no report: the probe stays uncollected
  // and can be collected again when the world answers.
  const now = Date.now();
  const probe = st.worldMap?.inflight.find((p) => p.id === data.probeId);
  if (!probe) return { ok: false, error: "Probe not found." };
  if (probe.status !== "inflight" || now < probe.returnsAt) {
    return { ok: false, error: "Probe is still in flight." };
  }
  const target = probe.targetServerId;
  const { buildWorldCensus, ownWorldId } = await import("./census");
  const ownWorld = target === ownWorldId();
  let census: import("./census").WorldCensus | undefined;
  if (ownWorld) {
    // Our own world answers from its own saves — no wire needed.
    census = buildWorldCensus(await loadAllSaves(), target, now);
  } else {
    const { fetchWorldCensus } = await import("./raid-delivery");
    const got = await fetchWorldCensus(target);
    if (got.ok) census = got.census;
  }
  if (!census) {
    return { ok: false, error: "That world didn't answer — the probe's sweep is still aboard. Try collecting again." };
  }
  // Self-exclusion only when the probed world IS our world (see
  // engine.collectScoutProbe): a foreign colony sharing our gameId is a
  // different colony and must be charted.
  const res = engine.collectScoutProbe(st, data.probeId, census, now, ownWorld);
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// PAIRED PROBES (BUILDING TIERS §13, Station T5): two probes, two
// worlds, one launch — atomic in the engine.
const launchProbePairFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), serverIdA: z.string(), serverIdB: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st) => {
    const res = engine.launchScoutProbePair(st, data.serverIdA, data.serverIdB, Date.now());
    if (!res.ok) return { ok: false, error: res.error ?? "The pair didn't fly." };
    return { ok: true, value: "paired launch away" };
  }),
);

// BUILDING TIERS (design/building-tiers.md): raise one of the
// colony's houses a tier. The Ledger price and the trunk rule are
// enforced in the engine; the answer carries the one-line gate
// reason (and `go` for the card's Go button) when refused.
const startBuildingTierFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    buildingId: z.enum(["cradle", "lab", "barracks", "forge", "armory", "exploration", "logistics", "sanctuary", "arena", "probes"]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st) => {
    const res = engine.startBuildingTier(st, data.buildingId, Date.now());
    if (!res.ok) return { ok: false, error: res.error ?? "That tier can't rise yet." };
    return { ok: true, value: `tier started: ${data.buildingId}` };
  }),
);

// BUILDING TIERS (§14): raise one of the WAR BAND's houses (Alliance
// Hall / Ship Factory). Leader only; the payer is TIER_CONFIG's.
const startAllianceTierFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), buildingId: z.enum(["alliance-hall", "ship-factory"]) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st) => {
    const res = engine.startAllianceBuildingTier(st, data.buildingId, Date.now());
    if (!res.ok) return { ok: false, error: res.error ?? "That tier can't rise yet." };
    return { ok: true, value: `tier started: ${data.buildingId}` };
  }),
);

// Sub colonies: claim a husk (planet-locked, 24h setup).
const claimHuskFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), key: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.claimHusk(st, data.key, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Sub colonies: ship a 1,000-supply upkeep shipment (owner 2026-10-03).
const shipSubColonySuppliesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), key: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.shipSubColonySupplies(st, data.key, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// SUB COLONY DEFENSE (owner, Nov 4 2026): plant a turret pack on a
// sub colony's OPEN GROUND — free placement, the commander picks the
// ground (x, z in the place's ground-tile frame); the place gate
// (cap 7) and the pack machine refuse server-side, never the client.
const subColonyTurretDeployFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string(),
    key: z.string().min(1).max(128),
    kind: z.string().min(1).max(32),
    x: z.number().min(-260).max(260),
    z: z.number().min(-160).max(160),
    chair: z.enum(["bench", "ground"]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.deploySubColonyTurret(st, data.key, data.kind, { x: data.x, z: data.z }, data.chair, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The deployment was refused." };
  })
);
// SUB COLONY DEFENSE: draw garrison troops OUT of a sub colony to the
// main base — the only way home short of death, starvation, seizure.
const subColonyDrawOutFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string(),
    key: z.string().min(1).max(128),
    count: z.number().int().min(1).max(100000),
    type: z.string().min(1).max(16).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.drawOutSubColonyTroops(st, data.key, data.count, data.type, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The draw-out was refused." };
  })
);
// TURRET HANDLING (owner, Nov 4 2026): move a standing turret on the
// ground — dismantle to pack + replant at the chosen ground, one
// order. The record's spot (its feed) never changes: a beachhead gun
// keeps eating from its own bunker's depot, wherever in the section
// it now stands.
const turretMoveFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string(),
    turretId: z.string().min(1).max(96),
    x: z.number().min(-260).max(260),
    z: z.number().min(-160).max(160),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = engine.moveGroundTurret(st, data.turretId, { x: data.x, z: data.z }, ctx.now);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "The move was refused." };
  })
);

// SHIP FACTORY (owner 2026-10-03): Hans's shipyard with donations + tithe.
// Warships are ordered on the alliance factory. Scouts are solo-built.
// Donations (manual) + tithe (auto % of raid/glean loot) fund the stockpile.
const SHIP_CLASS_VALUES = ["scout", "frigate", "bulwark", "vanguard", "fatcat", "herald", "tender"] as const;

const orderShipFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), shipClass: z.enum(SHIP_CLASS_VALUES) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const blocker = shipCostBlocker(st, data.shipClass);
    if (blocker) {
      const label = blocker.kind === "supplies" ? "supplies" : blocker.kind === "alloys" ? "alloys" : "race material";
      return { ok: false, error: `Need ${blocker.need.toLocaleString()} ${label} — you have ${blocker.have.toLocaleString()}.` };
    }
    // Solo scout: personal shipyard, no alliance needed.
    if (!shipNeedsAlliance(data.shipClass)) {
      const wm = st.worldMap ?? (st.worldMap = {} as unknown as typeof st.worldMap);
      const psy = ensurePersonalShipyard(wm as unknown as { shipyard?: import("./shipyard").PersonalShipyard });
      payShipCost(st, data.shipClass);
      const { createShipBuild, recalcBuildDoneAt } = await import("./shipyard");
      const build = createShipBuild(data.shipClass, (st.race ?? "draconians") as import("./types").RaceId, ctx.colonyId, ctx.colonyName, 0, 1, ctx.now);
      recalcBuildDoneAt(build, 1, ctx.now);
      psy.queue.push(build);
      return { ok: true, value: build.id };
    }
    // Warship: alliance factory.
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "Join a war band first — warships are built at the alliance factory." };
    }
    // BUILDING TIERS (§14): the factory's slips + queue are finite —
    // the factory's tier and the Hall's tier set the cap together.
    // Orders already queued are never trimmed; the cap refuses NEW
    // orders only. (Every queued build runs, so the order cap is
    // where the "at once" and "queued" ladders meet.)
    {
      const sy = a.shipyard ?? { level: 1, queue: [], ships: [], seq: 1 };
      const orderCap = shipOrderCap(a, ctx.now);
      if ((sy.queue?.length ?? 0) >= orderCap) {
        return { ok: false, error: `The Ship Factory's order book is full (${orderCap} orders) — raise the factory or the Alliance Hall to take more.` };
      }
    }
    payShipCost(st, data.shipClass);
    const r = orderAllianceShip(a as unknown as import("./shipyard").ShipyardAlliance, {
      shipClass: data.shipClass,
      raceId: (st.race ?? "draconians") as import("./types").RaceId,
      orderedBy: ctx.colonyId,
      orderedByName: ctx.colonyName,
      now: ctx.now,
    });
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't order that ship." };
    const { touchAlliance, syncAllianceTo } = await import("./war/alliances");
    touchAlliance(a);
    syncAllianceTo(st, a);
    return { ok: true, value: r.build?.id };
  }),
);

const contributeShipFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), buildId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "Join a war band first — warships are built at the alliance factory." };
    }
    const r = contributeAllianceShip(a as unknown as import("./shipyard").ShipyardAlliance, data.buildId, ctx.colonyId, ctx.now);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't join that crew." };
    const { touchAlliance, syncAllianceTo } = await import("./war/alliances");
    touchAlliance(a);
    syncAllianceTo(st, a);
    return { ok: true, value: "crewed" };
  }),
);

const donateShipyardFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), supplies: z.number().min(0), alloys: z.number().min(0), raceMats: z.number().min(0) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "Join a war band first to donate to its shipyard." };
    }
    const haveSupplies = st.resources.supplies ?? 0;
    const haveAlloys = (st.resources as unknown as { alloys?: number }).alloys ?? 0;
    const race = st.race ?? "draconians";
    const haveMats = (st.resources.mats?.[race] ?? 0);
    if (data.supplies > haveSupplies) return { ok: false, error: `You only have ${haveSupplies.toLocaleString()} supplies.` };
    if (data.alloys > haveAlloys) return { ok: false, error: `You only have ${haveAlloys.toLocaleString()} alloys.` };
    if (data.raceMats > haveMats) return { ok: false, error: `You only have ${haveMats.toLocaleString()} race materials.` };
    // Deduct from player.
    st.resources.supplies = haveSupplies - data.supplies;
    (st.resources as unknown as { alloys?: number }).alloys = haveAlloys - data.alloys;
    if (st.resources.mats) st.resources.mats[race] = haveMats - data.raceMats;
    // Add to shipyard stockpile.
    const r = donateToShipyard(a as unknown as import("./shipyard").ShipyardAlliance, {
      supplies: data.supplies,
      alloys: data.alloys,
      raceMats: data.raceMats,
    });
    if (!r.ok) return { ok: false, error: r.error ?? "Donation failed." };
    const { touchAlliance, syncAllianceTo, logAllianceActivity } = await import("./war/alliances");
    const parts: string[] = [];
    if (data.supplies > 0) parts.push(`${data.supplies.toLocaleString()} supplies`);
    if (data.alloys > 0) parts.push(`${data.alloys.toLocaleString()} alloys`);
    if (data.raceMats > 0) parts.push(`${data.raceMats.toLocaleString()} race materials`);
    logAllianceActivity(a, "donated", `🎁 ${ctx.colonyName} donated ${parts.join(" + ") || "supplies"} to the ship factory.`, {
      byColonyId: ctx.colonyId,
      byColonyName: ctx.colonyName,
      at: ctx.now,
    });
    touchAlliance(a);
    syncAllianceTo(st, a);
    return { ok: true, value: "donated" };
  }),
);

const setTitheFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), rate: z.number().min(0).max(100) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const r = setTitheRate(st, data.allianceId, ctx.colonyId, data.rate);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't set the tithe." };
    return { ok: true, value: `${Math.round(data.rate)}%` };
  }),
);

// THE ALLIANCE KITTY (owner 2026-10-16): the war band's shared purse.
// Contributions move supplies from a member's own stockpile into the
// canonical kitty; awards move them from the kitty into a member's
// stockpile. The balance lives on the canonical record (the founder's
// account), so every movement is serialized there and written into the
// ledger the whole alliance can read — see war/alliances.ts.
const contributeKittyFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), amount: z.number().int().min(1).max(100_000_000) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "Join a war band first to fill its kitty." };
    }
    const have = st.resources.supplies ?? 0;
    if (data.amount > have) {
      return { ok: false, error: `You only have ${Math.floor(have).toLocaleString()} supplies.` };
    }
    // Debit our own stockpile first, in memory only: if the canonical
    // credit below refuses, withColony returns the error without ever
    // persisting this debit — the supplies never leave.
    st.resources.supplies = have - data.amount;
    const res = await canonicalAllianceTx(st, data.allianceId, (fst) =>
      contributeToKitty(fst, data.allianceId, { colonyId: ctx.colonyId, colonyName: ctx.colonyName }, data.amount, ctx.now),
    );
    if (!res.ok) return res;
    return { ok: true, value: "contributed" };
  }),
);

const grantKittyFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    allianceId: z.string(),
    targetId: z.string(),
    amount: z.number().int().min(1).max(100_000_000),
    note: z.string().max(120).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "You're not in that alliance." };
    }
    // 1. The purse moves on the canonical record — leader-only is
    //    enforced inside grantFromKitty, under the founder account's lock.
    const res = await canonicalAllianceTx(st, data.allianceId, (fst) =>
      grantFromKitty(fst, data.allianceId, ctx.colonyId, data.targetId, data.amount, ctx.now, data.note),
    );
    if (!res.ok) return res;
    const entry = res.value;
    // 2. The award lands in the recipient's own stockpile — they're a
    //    member on the canonical roster, and transactColony reaches their
    //    account whether or not they're online — plus a mailbox note.
    try {
      await transactColony(data.targetId, (mst) => {
        mst.resources.supplies = (mst.resources.supplies ?? 0) + data.amount;
        sendMail(mst, {
          from: "alliance",
          fromName: a.name,
          subject: `🎁 Kitty award from ${a.name}`,
          body:
            `${entry.byColonyName || "Your alliance leader"} awarded you ${data.amount.toLocaleString()} supplies from the ${a.name} kitty` +
            `${entry.note ? ` — "${entry.note}"` : ""}. It's in your stockpile now.`,
          category: "alliance",
          sentAt: ctx.now,
          goTo: { tab: "alliance", label: "Open war band" },
        });
        return { ok: true as const, value: undefined };
      });
    } catch (e) {
      if (e instanceof ColonyNotFoundError) {
        // The roster says they exist but their colony is gone — the award
        // goes back into the purse, and the book records the return.
        await canonicalAllianceTx(st, data.allianceId, (fst) =>
          returnKittyGrant(fst, data.allianceId, entry, ctx.now),
        );
        return { ok: false, error: "That colony couldn't take the award — the supplies went back into the kitty." };
      }
      throw e;
    }
    return { ok: true, value: "awarded" };
  }),
);

// KITTY AUTO-DISTRIBUTION (owner 2026-10-21): the leader sets a standing
// rule (daily / weekly / none / manual + a percentage, split equally) and
// the purse pays out on its own. Delivery of one fired run: each grant
// line credits its member's own stockpile + mailbox, exactly like a
// leader award — a colony that can't take it sends its share back into
// the purse, on the record (returnKittyGrant).
async function deliverKittyRun(
  st: GameState,
  allianceId: string,
  allianceName: string,
  run: { grants: KittyLedgerEntry[]; mode: string },
  now: number,
): Promise<void> {
  for (const g of run.grants) {
    try {
      await transactColony(g.colonyId, (mst) => {
        mst.resources.supplies = (mst.resources.supplies ?? 0) + g.amount;
        sendMail(mst, {
          from: "alliance",
          fromName: allianceName,
          subject: `🐷 Kitty distribution from ${allianceName}`,
          body:
            `Your war band's kitty paid out automatically (${run.mode}): you received ${g.amount.toLocaleString()} supplies ` +
            `as an equal share. It's in your stockpile now.`,
          category: "alliance",
          sentAt: now,
          goTo: { tab: "alliance", label: "Open war band" },
        });
        return { ok: true as const, value: undefined };
      });
    } catch (e) {
      if (e instanceof ColonyNotFoundError) {
        await canonicalAllianceTx(st, allianceId, (fst) => returnKittyGrant(fst, allianceId, g, now));
        continue;
      }
      throw e;
    }
  }
}

// Lazy evaluation on the advance path: any member's state load (a read
// through getState or any withColony action) checks their band's standing
// rule against the canonical record. The due-check, the payout and the
// period stamp are one mutation under the founder account's lock, so a
// period pays exactly once; the credits then deliver like awards. This
// never throws — a distribution hiccup must not fail the player's own
// request; failures log and the next load re-evaluates (an unstamped
// no-pay evaluation leaves the rule armed).
async function maybeRunKittyDistribution(st: GameState, colonyId: string, now: number): Promise<void> {
  try {
    const mirror = allianceOf(st, colonyId);
    if (!mirror || !kittyDistributionDue(mirror, now)) return;
    const res = await canonicalAllianceTx(st, mirror.id, (fst) => runKittyDistribution(fst, mirror.id, now));
    if (!res.ok || !res.value) return;
    const canonical = allianceById(st, mirror.id);
    await deliverKittyRun(st, mirror.id, canonical?.name ?? mirror.name, res.value, now);
  } catch (e) {
    console.warn("[kitty] auto-distribution evaluation failed:", (e as Error)?.message || e);
  }
}

const setKittyDistributionFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    allianceId: z.string(),
    mode: z.enum(["daily", "weekly", "none", "manual"]),
    percent: z.number().int().min(1).max(100),
    scope: z.enum(["all", "officers", "list"]),
    recipientIds: z.array(z.string()).max(500).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "You're not in that alliance." };
    }
    // Leader-only is enforced inside setKittyDistribution, on the
    // canonical record under the founder account's lock.
    const res = await canonicalAllianceTx(st, data.allianceId, (fst) =>
      setKittyDistribution(fst, data.allianceId, ctx.colonyId, { mode: data.mode, percent: data.percent, scope: data.scope, recipientIds: data.recipientIds }, ctx.now),
    );
    if (!res.ok) return res;
    return { ok: true, value: "distribution set" };
  }),
);

// Alliance: join policy (owner 2026-10-04) — open (free join) vs apply
// (officers review). Officer+.
const setJoinPolicyFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), policy: z.enum(["open", "apply"]) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const { setJoinPolicy } = await import("./war/alliances");
    const r = setJoinPolicy(st, data.allianceId, ctx.colonyId, data.policy);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't set the join policy." };
    return { ok: true, value: data.policy };
  }),
);

// Mailbox: mark one message read (owner 2026-10-03).
const markMailReadFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), mailId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.markMailRead(st, data.mailId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Mailbox: mark all messages read (owner 2026-10-03).
const markAllMailReadFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.markAllMailRead(st, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Mailbox: delete a message (owner 2026-10-03).
const deleteMailFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), mailId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.deleteMailMsg(st, data.mailId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Mailbox: save / unsave a message (Nov 23 2026 — saved mail never
// purges; the flag must survive a state refetch, so it goes through
// the server like read/delete do).
const toggleMailSavedFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), mailId: z.string(), saved: z.boolean() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.toggleMailSaved(st, data.mailId, data.saved, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// COMPENSATION (owner Nov 26 2026): the claim door on a compensation
// letter — credits the package's supplies + codices to the real
// balances, once (war/compensation.ts's claimCompensation owns the
// judge; this door only routes).
const claimCompensationFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), packageId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = claimCompensation(st, data.packageId, Date.now());
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// Gleaning: field a party bound for a husk in the player's own known
// book (owner Nov 13 2026). The party then loads and launches through
// the standing raid fns — same machinery, purpose "glean".
const createGleanFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), colonyKey: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.createGleanParty(st, data.colonyKey, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Raids: form a party, target a colony, assign ships, load troops, launch.
const createRaidFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.createRaid(st, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const setRaidTargetFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string(), key: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.setRaidTarget(st, data.raidId, data.key, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Clear a preparing raid's target (owner 2026-10-04: a set target must be
// clearable/changeable — nothing dead-ends).
const clearRaidTargetFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.clearRaidTarget(st, data.raidId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const assignRaidShipsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string(), shipIds: z.array(z.string()) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.assignRaidShips(st, data.raidId, data.shipIds, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const loadRaidTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string(), type: z.string(), count: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.loadRaidTroops(st, data.raidId, data.type as import("./war/troops").TroopType, data.count, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const loadRaidSuppliesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string(), amount: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.loadRaidSupplies(st, data.raidId, data.amount, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const loadRaidChipsetsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string(), amount: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.loadRaidChipsets(st, data.raidId, data.amount, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const unloadRaidChipsetsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string(), amount: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.unloadRaidChipsets(st, data.raidId, data.amount, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const launchRaidFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), raidId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.launchRaid(st, data.raidId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
    // Cross-server: warn the defender's server (owner 2026-10-03).
    // The raid record has the target; deliver async (don't block the launch).
    // GLEANING (owner Nov 13 2026): a husk has no defender — no warning flies.
    const wm = res.state.worldMap;
    const raid = wm?.raids.find((r: any) => r.id === data.raidId);
    if (raid && raid.purpose !== "glean" && raid.targetServerId && raid.targetColonyId) {
      const { deliverRaidWarning } = await import("./raid-delivery");
      const { WORLD_CONFIG } = await import("./world-config");
      const { raidTroopCount } = await import("./raids");
      deliverRaidWarning(raid.targetServerId, {
        raidId: raid.id,
        attackerWorldId: WORLD_CONFIG.worldId,
        attackerWorldName: WORLD_CONFIG.worldName,
        attackerNames: [...raid.memberNames],
        targetColonyId: raid.targetColonyId,
        targetOwnerName: raid.targetOwnerName,
        shipCount: raid.shipIds.length,
        shipClasses: [...raid.shipClasses],
        troopCount: raidTroopCount(raid),
        landsAt: raid.landsAt ?? Date.now(),
        launchedAt: raid.departedAt ?? Date.now(),
      }).catch((e) => console.warn("[launchRaid] warning delivery failed:", e?.message || e));
    }
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Tactical deployment (owner 2026-10-03): player assigns troops to entry
// vectors after touchdown. The battle resolves on the next tick.
const deployRaidFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    raidId: z.string(),
    deployment: z.record(z.string(), z.record(z.string(), z.number())),
    shipsHoldOrbit: z.boolean(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.deployRaid(st, data.raidId, data.deployment, data.shipsHoldOrbit, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
    // Ground the battle in the defender's real state right away, so the
    // next state load can start (or honestly stand down) the fight.
    await groundRaidBattles(accountId, res.state).catch((e) =>
      console.warn("[deployRaid] raid grounding failed:", e?.message || e),
    );
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// FORMATIONS — raid loadouts, exploration loadouts, response teams
// (owner 2026-10-04). A formation is a pre-built battle group ready to roll.
const createFormationFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    name: z.string(),
    type: z.enum(["raid", "exploration", "response"]),
    heroId: z.string(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.createFormation(st, data.name, data.type, data.heroId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const assignFormationShipFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), shipId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.assignFormationShip(st, data.formationId, data.shipId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const removeFormationShipFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), shipId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.removeFormationShip(st, data.formationId, data.shipId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const loadFormationTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), shipId: z.string(), type: z.string(), count: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.loadFormationTroops(st, data.formationId, data.shipId, data.type as import("./war/troops").TroopType, data.count, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const unloadFormationTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), shipId: z.string(), type: z.string(), count: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.unloadFormationTroops(st, data.formationId, data.shipId, data.type as import("./war/troops").TroopType, data.count, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const stageFormationSuppliesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), amount: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.stageFormationSupplies(st, data.formationId, data.amount, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const unstageFormationSuppliesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), amount: z.number() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.unstageFormationSupplies(st, data.formationId, data.amount, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const deleteFormationFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.deleteFormation(st, data.formationId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const setFormationLockedFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), locked: z.boolean() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.setFormationLocked(st, data.formationId, data.locked, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const setFormationLeaderFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string(), heroId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.setFormationLeader(st, data.formationId, data.heroId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const deployFormationFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), formationId: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.deployFormationAsRaid(st, data.formationId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});
const saveFormationPlanFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    formationId: z.string(),
    plan: z.object({
      groups: z.array(
        z.object({
          id: z.string(),
          type: z.string(),
          count: z.number(),
          x: z.number(),
          y: z.number(),
          role: z.string(),
          enterAtS: z.number(),
        }),
      ),
      updatedAt: z.number(),
    }),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.saveFormationPlan(st, data.formationId, data.plan as import("./formations").FormationPlan, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});
const hireDesertersFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    raidId: z.string(),
    bandId: z.string(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.hireRaidDeserters(st, data.raidId, data.bandId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

const dismissDesertersFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    raidId: z.string(),
    bandId: z.string(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.dismissRaidDeserters(st, data.raidId, data.bandId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Raid party joining via invite code (multiplayer, owner 2026-10-03).
// Alliance members on the SAME world join the leader's party.
const joinRaidFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), inviteCode: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.joinRaidByCode(st, data.inviteCode, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Satellite klaxon (owner 2026-10-03): acknowledge + clear the live raid alarm.
// The alarm persists until the player acknowledges it — this is the dismiss.
const acknowledgeRaidAlarmFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  st.raidAlarm = null;
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

// Leader progression: spend one earned attribute point (XP level-up) into one
// attribute of one Leader. Purely earned — never purchasable.
const allocateLeaderPointFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), leaderId: z.string(), attr: z.enum(["research", "economy", "combat", "engineering"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.allocateLeaderPoint(st, data.leaderId, data.attr, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// Leader progression: the ONE-TIME Level-3 specialization choice (Scholar /
// Marshal / Quartermaster), mutually exclusive and permanent for that Leader.
const chooseSpecializationFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), leaderId: z.string(), path: z.enum(["scholar", "marshal", "quartermaster"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Start a colony first." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = engine.chooseSpecialization(st, data.leaderId, data.path, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

// ------- account endpoints -------

const signupFn = createServerFn({ method: "POST" }).validator(
  z.object({ username: z.string(), password: z.string(), email: z.string().optional() })
).handler(async ({ data }) => authSignup(data.username, data.password, data.email));

const loginFn = createServerFn({ method: "POST" }).validator(
  z.object({ username: z.string(), password: z.string() })
).handler(async ({ data }) => {
  // A lapsed deletion executes before the login is judged — an account
  // whose 24h window closed is gone, and its (correct) password with it.
  await sweepDueAccountDeletions();
  return authLogin(data.username, data.password);
});

const logoutFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean }> => {
  // PRESENCE (Nov 9 2026): EXIT ANYWHERE — the logout needs no door,
  // but if his avatar stands in the field it STAYS there: stamp the
  // leave on the server's clock BEFORE the session dies, and the
  // 1-minute ghost is judged from it (game/presence.ts markLeft).
  // A yank/crash never reaches this verb — the heartbeat's silence
  // is judged instead, from the last stamp held. Either way the
  // ghost is server-timed, never client-claimed.
  const accountId = await accountForToken(data.token);
  if (accountId) {
    const st = await loadActiveState(accountId);
    if (st && ensurePresence(st).stand) {
      markLeft(st, Date.now());
      await saveActiveState(accountId, st);
    }
  }
  await authLogout(data.token);
  return { ok: true };
});

// Resolve a token to confirm a persisted session (used on page load).
const meFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; accountId?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  return { ok: true, accountId };
});

// ------- account recovery (Nov 6 2026) -------
// The Forgot door on the login screen. The engine (password-reset.ts)
// answers identically whether or not the identifier resolves — the
// only signal returned is whether this server has reset mail
// configured, so the form can tell that one plain truth. The mailed
// link is built on APP_BASE_URL (the deployment's public origin, set
// alongside the mail key); unset → a path-only link (dev).
const requestPasswordResetFn = createServerFn({ method: "POST" }).validator(
  z.object({ identifier: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; mailConfigured: boolean }> => {
  const res = await requestPasswordReset({
    identifier: data.identifier,
    baseUrl: process.env.APP_BASE_URL ?? "",
  });
  return { ok: res.ok, mailConfigured: res.mailConfigured };
});

// The signed-in player's recovery email: read the one on file…
const accountEmailFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; email?: string | null }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  return { ok: true, email: await getAccountEmail(accountId) };
});

// …and attach/change it — the current password is demanded server-side
// (auth.setAccountEmail), because the address is a recovery key.
const setAccountEmailFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), email: z.string(), currentPassword: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; error?: string; email?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  const res = await authSetAccountEmail(accountId, data.email, data.currentPassword);
  return { ok: res.ok, error: res.error, email: res.email };
});
// ------- beta feedback channel (First Run) -------
const CATEGORIES = ["bug", "flow_issue", "feature_suggestion"] as const;
const SEVERITIES = ["low", "medium", "high", "critical"] as const;
const MAX_FEEDBACK_PER_ACCOUNT = 50;
const FEEDBACK_MIN_GAP_MS = 30_000;
export interface FeedbackResult {
  ok: boolean;
  signedOut?: boolean;
  error?: string;
  record?: FeedbackRecord;
  records?: FeedbackRecord[];
}
function feedbackId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
const submitFeedbackFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    category: z.enum(CATEGORIES),
    title: z.string(),
    description: z.string(),
    playerName: z.string().optional(),
    severity: z.enum(SEVERITIES).optional(),
  })
).handler(async ({ data }): Promise<FeedbackResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const category: FeedbackCategory = data.category;
  const title = data.title.trim();
  const description = data.description.trim();
  const playerName = data.playerName?.trim() || undefined;
  if (!title) return { ok: false, error: "A title is required." };
  if (title.length > 80) return { ok: false, error: "Title must be 80 characters or fewer." };
  if (description.length < 10) return { ok: false, error: "Description must be at least 10 characters." };
  if (description.length > 2000) return { ok: false, error: "Description must be 2000 characters or fewer." };
  if (category === "bug" && !data.severity) return { ok: false, error: "Pick a severity for the bug." };
  if (playerName && playerName.length > 64) return { ok: false, error: "Player name must be 64 characters or fewer." };
  const file = await loadFeedback();
  const now = Date.now();
  const mine = file.submissions.filter((s) => s.accountId === accountId);
  if (mine.length >= MAX_FEEDBACK_PER_ACCOUNT) {
    return { ok: false, error: "You've reached the 50-submission limit. Thank you for the beta effort!" };
  }
  const last = mine.sort((a, b) => b.createdAt - a.createdAt)[0];
  if (last && now - last.createdAt < FEEDBACK_MIN_GAP_MS) {
    return { ok: false, error: "Please wait 30 seconds between submissions." };
  }
  const record: FeedbackRecord = {
    id: feedbackId(),
    accountId,
    createdAt: now,
    category,
    title,
    description,
    playerName,
    severity: category === "bug" && data.severity ? (data.severity as FeedbackSeverity) : undefined,
    status: "new",
  };
  file.submissions.push(record);
  await saveFeedback(file);
  return { ok: true, record };
});
const listMyFeedbackFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<FeedbackResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const file = await loadFeedback();
  const records = file.submissions
    .filter((s) => s.accountId === accountId)
    .sort((a, b) => b.createdAt - a.createdAt);
  return { ok: true, records };
});
const dismissNoticeFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  const accounts = await loadAccounts();
  if (accounts[accountId]) {
    accounts[accountId].noticeDismissed = true;
    await saveAccounts(accounts);
  }
  return { ok: true };
});

// ------- THE FALL · Act I — taking the field (opening-prologue-spec §3) -------
// The entry into the height. Act I lives in its OWN colony slot (a fixed id),
// so the player's real colonies are never touched: entering is "take the
// field", leaving is a plain switch back, and the slot the height lives in is
// the same slot the Wake (Act III) will hand back as a single Cradle.
//
// The seed + the first front are built by the pure prologue modules
// (prologueEngine.prologueState + act1-battle.seedAct1Battle) and stored
// through the ordinary save path, so the state — including the LIVE battle and
// its clock — survives a reload exactly like every other colony. Nothing here
// touches the decision engine, and nothing here is for sale.
/** Take the field: seed-or-resume Act I's slot, open the front, make it active.
 *  Idempotent — a player already standing at the height is simply resumed
 *  (never re-seeded, never a second front). */
const enterActOneFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = (await loadAccountSaves(accountId)) ?? emptySaves();
  const now = Date.now();
  const slot = saves.games[ACT1_CONFIG.gameId] ?? null;
  const { state } = openAct1Front(slot, now, (at) => prologueState(at, ACT1_CONFIG.race));
  const st = engine.advance(state, now);
  saves.games[ACT1_CONFIG.gameId] = st;
  saves.activeGameId = ACT1_CONFIG.gameId;
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(st), activeGameId: ACT1_CONFIG.gameId };
});
/** Leave the height: hand the account back to a colony of its own. A player
 *  with no other colony (their first ever session) simply stays where they are
 *  — there is no state this button can strand them in. */
const leaveActOneFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.games[ACT1_CONFIG.gameId]) return { ok: false, error: "You are not standing at the height." };
  const now = Date.now();
  const homes = Object.values(saves.games)
    .filter((g) => g.gameId && g.gameId !== ACT1_CONFIG.gameId && !!g.race)
    .sort((a, z) => (z.createdAt ?? 0) - (a.createdAt ?? 0));
  const homeId = homes[0]?.gameId;
  if (!homeId) {
    const st = engine.advance(saves.games[ACT1_CONFIG.gameId], now);
    saves.games[ACT1_CONFIG.gameId] = st;
    saves.activeGameId = ACT1_CONFIG.gameId;
    await saveAccountSaves(accountId, saves);
    return { ok: true, state: publicState(st), activeGameId: ACT1_CONFIG.gameId };
  }
  saves.activeGameId = homeId;
  await saveAccountSaves(accountId, saves);
  const st = engine.advance(saves.games[homeId], now);
  saves.games[homeId] = st;
  return { ok: true, state: publicState(st), activeGameId: homeId };
});
// ------- battle decision windows (B12) & aid calls (B11) -------
// Server functions for mid-battle orders. Every order is VALIDATED by the
// pure engine (window open, one per window per side, reserve affordability),
// the real costs the engine stamps are DEDUCTED from the colony's war reserve
// (troops + energy; heroes become locked commitments), and a retreat finalizes
// the battle ledger exactly once. Nothing here is purchasable — the reserve
// grows only from play, and the engine never reads a wallet. The prologue
// drives its scripted tutorial through the same pure functions directly.

/** Shared validator shape for a committed hero snapshot (B4 value-copy). */
const battleHeroSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  level: z.number(),
  attributes: z.record(z.string(), z.number()),
  specialization: z.string().nullable(),
  skills: z.array(z.object({
    id: z.string(),
    name: z.string(),
    strength: z.number().optional(),
    guardPenalty: z.number().optional(),
    damageReduction: z.number().optional(),
    scoring: z.number().optional(),
    costReduction: z.number().optional(),
  })),
  // LOADOUT: accepted but never trusted — the server re-resolves equipped
  // from its own loadout state at pledge/commit time (resolveHeroEquipment).
  equipped: z.object({
    weapon: z.object({ itemId: z.string(), name: z.string(), grade: z.string() }).optional(),
    armor: z.object({ itemId: z.string(), name: z.string(), grade: z.string() }).optional(),
    attrs: z.object({ power: z.number(), guard: z.number() }),
  }).optional(),
  // HERO GEAR: accepted but never trusted, same rule — the server
  // re-resolves the rack and re-folds the bends from its own gear state
  // at the same sites (applyHeroGearToSnapshot).
  gear: z.object({
    armor: z.object({ itemId: z.string(), defId: z.string(), name: z.string(), grade: z.string() }).optional(),
    modifier: z.object({ itemId: z.string(), defId: z.string(), name: z.string(), grade: z.string() }).optional(),
  }).optional(),
});

/** LOADOUT + HERO GEAR, server-authoritative: re-resolve each hero's
 *  worn forge loadout AND fold their hero-gear bends into the snapshot,
 *  both from OUR state — the client's equipped/gear blocks are never
 *  trusted, and the fold resets skills to the catalog first, so a
 *  re-stamp can never double-bend (engine.applyHeroGearToSnapshot). */
function restampHeroLoadout(st: GameState, heroes: BattleHeroSnapshot[]): void {
  for (const h of heroes) {
    const eq = engine.resolveHeroEquipment(st, { kind: "hero", id: h.id });
    if (eq) h.equipped = eq; else delete h.equipped;
    engine.applyHeroGearToSnapshot(st, h);
  }
}

/** Build the engine-facing reserve view for the caller's colony: heroes not
 *  locked in another commitment + its unspent reserve energy. Troop
 *  affordability is the REAL available garrison weight of the home backing
 *  `side` (muster roster, minus commitments) — never the old ghost ledger. */
function battleReservesFor(st: GameState, proposed: string[], battle: Battle, side: BattleSide): BattleReservesLike {
  const locked = new Set(Object.keys(st.warReserve?.lockedHeroes ?? {}));
  const committed = new Set<string>();
  for (const b of st.battles ?? []) {
    for (const h of b.attacker?.heroSquad ?? []) if (h.id) committed.add(h.id);
    for (const h of b.defender?.heroSquad ?? []) if (h.id) committed.add(h.id);
    for (const c of b.aidCalls ?? []) for (const h of c.heroes ?? []) if (h.id) committed.add(h.id);
  }
  const reserveHeroIds = proposed.filter((id) => !locked.has(id) && !committed.has(id) && id.length > 0);
  const home = sideHomeFor(battle, side);
  const roster = home ? rosterForCommit(st, home) : null;
  const reserveTroops = roster ? availableWeight(roster) : 0;
  return {
    reserveHeroIds,
    reserveTroops,
    energy: Math.max(0, Math.trunc(st.warReserve?.energy) || 0),
  };
}
type BattleReservesLike = { reserveHeroIds: string[]; reserveTroops: number; energy: number };

/** Which side of a battle belongs to a colony (single-player: the caller's
 *  own colony id). Aid bodies march from the RESPONDER's home even when they
 *  fight on the caller's side — this is how the API bills the right roster. */
function playerSideOf(battle: Battle, colonyId: string | undefined): BattleSide | null {
  if (!colonyId) return null;
  if (battle.attacker?.colonyId === colonyId) return "attacker";
  if (battle.defender?.colonyId === colonyId) return "defender";
  return null;
}

/** Issue a mid-battle order: reinforce / hold / withdrawal / retreat / callAid. */
const battleIssueFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    battleId: z.string(),
    side: z.enum(["attacker", "defender"]),
    windowId: z.string(),
    action: z.enum(["reinforce", "hold", "withdrawal", "retreat", "callAid"]),
    heroes: z.array(battleHeroSchema).optional(),
    troops: z.number().nonnegative().optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  const battle = st.battles?.find((b) => b.id === data.battleId);
  if (!battle || battle.status !== "active") return { ok: false, error: "That battle isn't running." };
  const heroes = (data.heroes ?? []) as unknown as BattleHeroSnapshot[];
  restampHeroLoadout(st, heroes);
  const reserves = battleReservesFor(st, heroes.map((h) => h.id), battle, data.side);
  const res = issueDecision(battle, data.side, data.windowId, data.action, Date.now(), reserves, {
    heroes,
    troops: data.troops ?? 0,
  });
  if (!res.ok) return { ok: false, error: res.error };
  // ---- the real cost: deduct exactly what the engine stamped ----
  // Energy is the only warReserve debit now — troops come from the real
  // muster roster (commitRosterWeight), never the ghost ledger. Duplicate
  // submissions pay nothing twice: no energy, no heroes, no bodies.
  const r = st.warReserve;
  const e = res.decision.effects;
  const dup = res.duplicate === true;
  // ARENA (arena-market.md §1): the arena costs nothing but (mutually-agreed)
  // troops — no energy, no supplies, ever. The toll IS virtual here too.
  const arenaBout = !!battle.arena;
  if (!dup && e.kind === "reinforce") {
    if (!arenaBout) r.energy = Math.max(0, r.energy - e.energySpent);
    for (const h of heroes) r.lockedHeroes[h.id] = { battleId: battle.id, until: battleEndAt(battle) };
    const home = sideHomeFor(battle, data.side);
    const committed = home ? commitRosterWeight(st, home, e.troopsAdded) : 0;
    if (home && committed > 0) {
      stampRosterSegment(battle, data.side, {
        id: res.decision.id, kind: "reinforcement", home,
        weight: committed, tollsPaid: 0, decisionId: res.decision.id,
        committedAt: Date.now(),
      });
    }
  } else if (!dup && e.kind === "withdrawal") {
    // The rearguard toll dies NOW, in the real roster — not at battle end.
    // (Withdrawal itself costs no energy — the toll IS the price.)
    settleToll(st, battle, data.side, e.rearguardCasualties);
  } else if (!dup && e.kind === "callAid") {
    if (!arenaBout) r.energy = Math.max(0, r.energy - e.energySpent);
  }
  if (res.decision.action === "retreat") {
    appendReportOnce(st, battle);
    logBattleResolved(st, battle);
  }
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** A teammate answers an aid call (B11): heroes lock in, power lands at the
 *  call's arrivalAt. The responder's march energy + heroes are real costs. */
const battleRespondFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    battleId: z.string(),
    aidCallId: z.string(),
    colonyId: z.string(),
    colonyName: z.string(),
    heroes: z.array(battleHeroSchema),
    weapons: z.array(z.object({ family: z.string(), tier: z.number(), count: z.number() })).optional(),
    troops: z.number().nonnegative().optional(),
    fobStage: z.number().min(0).max(4).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  const battle = st.battles?.find((b) => b.id === data.battleId);
  if (!battle || battle.status !== "active") return { ok: false, error: "That battle isn't running." };
  const heroes = data.heroes as unknown as BattleHeroSnapshot[];
  restampHeroLoadout(st, heroes);
  // Affordability is the RESPONDER's home: their bodies march even when they
  // fight on the caller's side. The aid call itself is found here (not after)
  // so the engine and the API bill the same roster.
  const call = battle.aidCalls?.find((c) => c.id === data.aidCallId);
  const responderSide = playerSideOf(battle, data.colonyId) ?? call?.callerSide ?? "defender";
  const reserves = battleReservesFor(st, heroes.map((h) => h.id), battle, responderSide);
  const res = respondToAid(battle, data.aidCallId, {
    colonyId: data.colonyId,
    colonyName: data.colonyName,
    heroes,
    weapons: (data.weapons ?? []) as never,
    troops: data.troops ?? 0,
    fobStage: (data.fobStage ?? 0) as never,
  }, Date.now(), reserves);
  if (!res.ok) return { ok: false, error: res.error };
  const r = st.warReserve;
  const e = res.decision.effects;
  if (e.kind === "respondAid") {
    r.energy = Math.max(0, r.energy - e.energySpent);
    for (const h of heroes) r.lockedHeroes[h.id] = { battleId: battle.id, until: battleEndAt(battle) };
    // recognition ledger: the co-op assist accrues to the colony that answered
    r.aidCredits = (r.aidCredits ?? 0) + heroes.length;
    // Aid bodies are real: committed from the responder's home roster, stamped
    // on the caller's side with the responder's colonyId (allied ownership —
    // the API never mutates another account's roster).
    const marchHome = sideHomeFor(battle, responderSide);
    const committed = marchHome && e.troopsAdded > 0 ? commitRosterWeight(st, marchHome, e.troopsAdded) : 0;
    if (marchHome && committed > 0 && call) {
      stampRosterSegment(battle, call.callerSide, {
        id: res.decision.id, kind: "aid", home: marchHome,
        weight: committed, tollsPaid: 0, decisionId: res.decision.id,
        colonyId: data.colonyId, committedAt: Date.now(),
      });
    }
  }
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** Post pickets against a hidden entry vector (maneuvers): halves the flank /
 *  rear surprise bonus when that vector enters. Energy is the only cost. */
const battleScreenFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().optional(),
    battleId: z.string(),
    side: z.enum(["attacker", "defender"]),
    vector: z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]),
  })
).handler(async ({ data }): Promise<GameResult> => {
  // `data.token` infers as `string | undefined` through the validator types on
  // this route (a TanStack inference quirk — zod still requires it at
  // runtime), so narrow before entering the serialized mutation path.
  const token = data.token;
  if (!token) return { ok: false, signedOut: true, error: "Not signed in." };
  // Serialized like every other mutation: screens spend war energy, and two
  // concurrent posts must not double-spend it.
  return withColony(token, (st, ctx) => {
    const battle = st.battles?.find((b) => b.id === data.battleId);
    if (!battle || battle.status !== "active") return { ok: false, error: "That battle isn't running." };
    const reserves = battleReservesFor(st, [], battle, data.side);
    const res = screenVector(battle, data.side, data.vector as ManeuverVector, ctx.now, reserves);
    if (!res.ok) return { ok: false, error: res.error };
    if (!res.duplicate) {
      st.warReserve.energy = Math.max(0, st.warReserve.energy - res.energySpent);
    }
    return { ok: true as const, value: res.duplicate ? "already" : "posted" };
  });
});

/** Attach a rally battle plan to a live battle (maneuvers). Validated
 *  server-side — illegal plans are rejected before anything is pledged — and
 *  pledged all-or-nothing out of the side's real roster. The plan's vectors
 *  and timing stay hidden; only the pledged composition goes public. */
const battlePlanFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().optional(),
    battleId: z.string(),
    side: z.enum(["attacker", "defender"]),
    plan: z.object({
      id: z.string(),
      maneuvers: z.array(z.object({
        id: z.string(),
        vector: z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]),
        enterAtMin: z.number().nonnegative(),
        composition: z.record(z.string(), z.number()),
      })).min(1).max(4),
    }),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  const battle = st.battles?.find((b) => b.id === data.battleId);
  if (!battle || battle.status !== "active") return { ok: false, error: "That battle isn't running." };
  // The pledge comes from the side's stamped home; a side with no home yet
  // pledges from the caller's own garrison — but never onto a side the
  // caller doesn't own (no pledging the enemy's war).
  const playerSide = playerSideOf(battle, saves.activeGameId);
  const home = sideHomeFor(battle, data.side) ?? (data.side === playerSide ? { kind: "home" } as const : null);
  if (!home) return { ok: false, error: "No troop home backs that side." };
  const reserves = battleReservesFor(st, [], battle, data.side);
  const res = attachBattlePlan(st, battle, data.side, data.plan as BattlePlan, home, Date.now(), reserves);
  if (!res.ok) return { ok: false, error: res.error };
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

// ------- ARENA (arena-market.md Part I §§1–3; §4 duels are v2) -------
const arenaForceSchema = z.object({
  troops: z.number().int().min(0).max(100000),
  heroes: z.array(battleHeroSchema).max(5),
  weapons: z.array(z.object({
    family: z.enum(["frontline", "assault", "precision", "siege", "engine"]),
    tier: z.number().int().min(1).max(4),
    count: z.number().int().min(1).max(1000),
  })).max(20).optional(),
});

const arenaPlanSchema = z.object({
  id: z.string().max(64),
  maneuvers: z.array(z.object({
    id: z.string().max(64),
    vector: z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]),
    enterAtMin: z.number().nonnegative().max(480),
    composition: z.record(z.string(), z.number()),
  })).min(1).max(4),
}).nullable().optional();

/** Server-AUTHORITATIVE hero snapshots: the client's hero list is names
 *  only — attributes/skills rebuild from the colony's own prologue records
 *  (a tampered client can't invent stats), then equipment resolves
 *  (proving ground: the loadout's artifacts ride the snapshot — zero risk,
 *  the arena never takes them). Unknown ids reject the call. */
function resolveArenaHeroes(
  st: GameState,
  heroes: z.infer<typeof battleHeroSchema>[],
): { ok: true; value: BattleHeroSnapshot[] } | { ok: false; error: string } {
  const roster = st.prologue?.heroes ?? [];
  const out: BattleHeroSnapshot[] = [];
  for (const h of heroes) {
    const rec = roster.find((r) => r.id === h.id);
    if (!rec) return { ok: false, error: "One of your heroes doesn't exist." };
    const snap = snapshotHero(rec);
    const eq = engine.resolveHeroEquipment(st, { kind: "hero", id: snap.id });
    if (eq) snap.equipped = eq;
    engine.applyHeroGearToSnapshot(st, snap);
    out.push(snap);
  }
  return { ok: true, value: out };
}

const arenaChallengeFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string(),
    challengedId: z.string().min(1).max(64),
    challengedName: z.string().min(1).max(60),
    force: arenaForceSchema,
    stakes: z.boolean(),
    plan: arenaPlanSchema,
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const rh = resolveArenaHeroes(st, data.force.heroes);
    if (!rh.ok) return rh;
    const heroes = rh.value;
    const res = challengeArena(
      st,
      { id: ctx.colonyId, name: ctx.colonyName },
      { id: data.challengedId, name: data.challengedName },
      { troops: data.force.troops, heroes, weapons: data.force.weapons ?? [] } as ArenaForceInput,
      data.stakes,
      (data.plan ?? null) as BattlePlan | null,
      ctx.now,
    );
    if (!res.ok) return res;
    queueAllianceFx(st, res.value.fx);
    return { ok: true as const, value: { challengeId: res.value.challenge.id } };
  }),
);

const arenaAcceptFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string(),
    challengeId: z.string().min(1).max(64),
    force: arenaForceSchema,
    stakes: z.boolean(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const rh = resolveArenaHeroes(st, data.force.heroes);
    if (!rh.ok) return rh;
    const heroes = rh.value;
    const res = acceptArenaChallenge(
      st,
      data.challengeId,
      { id: ctx.colonyId, name: ctx.colonyName },
      { troops: data.force.troops, heroes, weapons: data.force.weapons ?? [] } as ArenaForceInput,
      data.stakes,
      ctx.now,
    );
    if (!res.ok) return res;
    queueAllianceFx(st, res.value.fx);
    return { ok: true as const };
  }),
);

const arenaDeclineFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), challengeId: z.string().min(1).max(64) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const res = declineArenaChallenge(st, data.challengeId, ctx.colonyId, ctx.now);
    if (!res.ok) return res;
    queueAllianceFx(st, res.value.fx);
    return { ok: true as const };
  }),
);

const arenaCancelFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), challengeId: z.string().min(1).max(64) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const res = cancelArenaChallenge(st, data.challengeId, ctx.colonyId, ctx.now);
    if (!res.ok) return res;
    queueAllianceFx(st, res.value.fx);
    return { ok: true as const };
  }),
);

/** The public arena ladder: every colony's bouts aggregated server-side
 *  (boutId dedupe — host and guest each hold a copy). Seasonal titles are
 *  cosmetic. Reset wires into the future season-rollover job (the season
 *  key is stamped on every bout). */
const arenaLadderFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional() })
).handler(async (): Promise<{ ok: boolean; entries?: ReturnType<typeof buildLadderEntries>; season?: string; serverName?: string; error?: string }> => {
  const bouts: ArenaBout[] = [];
  let season = "s1";
  for (const { saves } of await loadAllSaves()) {
    for (const gid in saves.games) {
      const g = saves.games[gid];
      if (!g || typeof g !== "object" || !g.race || !g.gameId) continue;
      try {
        ensureArena(g as GameState);
        const bs = arenaBoutsOf(g as GameState);
        for (const b of bs) {
          if (b && typeof b.boutId === "string") bouts.push(b);
        }
        const s = arenaSeason(g as GameState);
        if (s > season) season = s;
      } catch (e) {
        console.error("Failed to read arena bouts:", gid, e);
      }
    }
  }
  const entries = buildLadderEntries(bouts.filter((b) => b.season === season));
  return { ok: true, entries, season, serverName: WORLD_CONFIG.worldName };
});

/** Opponent directory: every colony on this world (id + name + race) so a
 *  challenger can pick a bout. Read-only, eventually consistent. */
const arenaDirectoryFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { colonies?: { id: string; name: string; race: string }[] }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const colonies: { id: string; name: string; race: string }[] = [];
  for (const { saves } of await loadAllSaves()) {
    for (const gid in saves.games) {
      const g = saves.games[gid] as GameState;
      if (!g || typeof g !== "object" || !g.race || !g.gameId) continue;
      colonies.push({ id: g.gameId, name: g.playerName || "An unnamed colony", race: String(g.race) });
    }
  }
  colonies.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, colonies };
});

// ------- monetization (the Cradle Ledger's server doors) -------
// The catalog/ledger/entitlement layer is fully implemented (§7 of the spec);
// every purchase path is gated by MONETIZATION_CONFIG.storefrontEnabled,
// which has been TRUE since 2026-10-01 (the store is live; the gate stays so
// the owner can shut the till from one config value).

/** Non-secret wallet view (balances + owned items + pass progress) — the
 *  storefront's data seam. Balances are also shipped inside publicState(); this
 *  endpoint exists so the future storefront can poll the wallet alone. */
const getWalletFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string().optional() })
).handler(async ({ data }): Promise<{ ok: boolean; signedOut?: boolean; wallet?: ReturnType<typeof walletView>; error?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  return { ok: true, wallet: walletView(st) };
});

/** Spend ALREADY-OWNED Votives on a purchasable cosmetic (the in-game shop
 *  seam). Idempotent by the caller's eventId (a retried click cannot double-
 *  spend or double-grant). Store gated until the owner flips the switch. */
const purchaseWithVotivesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string(), eventId: z.string().min(4) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  if (!MONETIZATION_CONFIG.storefrontEnabled) {
    return { ok: false, error: "The Cradle Market isn't open yet — purchases are disabled during beta (§8.6)." };
  }
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = purchaseWithVotives(st, data.itemId, data.eventId, Date.now());
  if (res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

/** SKIN SHOW (owner order Nov 13 2026 23:03; built Nov 15 2026) — equip
 *  an OWNED cosmetic into its slot so the show surfaces can dress the
 *  colony with it: the flagpole + buggy whip banner, the Cradle facade,
 *  the leader's garb, the vehicle trim, the public face a visitor sees.
 *  The engine verb has existed since the entitlement service shipped;
 *  no door ever called it — a player could own a banner and never fly
 *  it. Ownership and slot-fit are judged server-side by the verb; this
 *  door only carries the ask. Looks only, always: equipping never
 *  touches a number that plays. */
const equipCosmeticFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), itemId: z.string(), slot: z.enum(["cradleFacade", "banner", "vehicleTrim", "shrineMotif", "leaderGarb", "sigilFrame", "palette"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = equipCosmetic(st, data.itemId, data.slot, Date.now());
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

/** Take a slot's cosmetic back off (the show surfaces go plain again).
 *  Idempotent — an empty slot is a quiet success. */
const unequipCosmeticFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), slot: z.enum(["cradleFacade", "banner", "vehicleTrim", "shrineMotif", "leaderGarb", "sigilFrame", "palette"]) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = unequipCosmetic(st, data.slot);
  if (!res.ok) return { ok: false, error: res.error };
  const saved = await saveActiveState(accountId, st);
  if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  return { ok: true, state: publicState(st) };
});

/** THE GILT CHRONICLE (owner ruling 2026-10-15; design/gilt-chronicle.md) —
 *  buy the premium season track with ALREADY-OWNED Votives through the
 *  engine's purchasePremiumPass (750 Votives, monetization.ts). Idempotent by
 *  the caller's eventId AND by ownership: a retried click cannot double-spend,
 *  and an owner re-buying is a no-op success. Store gated like every purchase
 *  route. */
const purchasePremiumPassFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), eventId: z.string().min(4) })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  if (!MONETIZATION_CONFIG.storefrontEnabled) {
    return { ok: false, error: "The Cradle Market isn't open yet — purchases are disabled during beta (§8.6)." };
  }
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = purchasePremiumPass(st, data.eventId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

/** STORE OFFERS (owner 2026-10-12) — spend ALREADY-OWNED Votives on a daily
 *  special, a war bundle, an Extraction Contract, a Recovery Expedite or
 *  an Experience Pack (owner 2026-10-22; game/store-offers.ts) — and, from
 *  the store expansion (owner 2026-10-27), a Turret Pack, a Medpack or the
 *  Field Surgeon Kit — and the weekly Featured Special (owner 2026-10-27),
 *  resolved against the server clock like the daily board. One door
 *  for all nine kinds; the catalog module
 *  owns prices, contents and rules — including resolving the daily rotation
 *  against the SERVER clock, so a client can never buy off-board. Idempotent
 *  by the caller's eventId. Store gated like every purchase route. */
const purchaseStoreOfferFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    kind: z.enum(["special", "featured", "bundle", "extraction", "expedite", "xppack", "turretpack", "medpack", "fieldkit"]),
    offerId: z.string().optional(),
    eventId: z.string().min(4),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  if (!MONETIZATION_CONFIG.storefrontEnabled) {
    return { ok: false, error: "The Cradle Market isn't open yet — purchases are disabled during beta (§8.6)." };
  }
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const now = Date.now();
  const res =
    data.kind === "special"
      ? purchaseDailySpecial(st, data.offerId ?? "", data.eventId, now)
      : data.kind === "featured"
        ? purchaseFeaturedSpecial(st, data.offerId ?? "", data.eventId, now)
        : data.kind === "bundle"
          ? purchaseWarBundle(st, data.offerId ?? "", data.eventId, now)
          : data.kind === "extraction"
            ? purchaseExtractionPass(st, data.eventId, now)
            : data.kind === "expedite"
              ? purchaseRecoveryExpedite(st, data.eventId, now)
              : data.kind === "turretpack"
                ? purchaseTurretPack(st, data.offerId ?? "", data.eventId, now)
                : data.kind === "medpack"
                  ? data.offerId === "medpack-strong"
                    ? purchaseMedpackStrong(st, data.eventId, now)
                    : purchaseMedpack(st, data.eventId, now)
                  : data.kind === "fieldkit"
                    ? purchaseFieldKit(st, data.eventId, now)
                    : purchaseXpPack(st, data.offerId ?? "", data.eventId, now);
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined };
});

/** APPLY AN EXPERIENCE PACK (owner 2026-10-22) — spend one held pack on
 *  one hero in the caller's OWN earned roster. The catalog module owns the
 *  rules (the hero must be earned and in service, the pack must be held, a
 *  hero at the top of the road refuses it); the experience lands through
 *  the one seam (grantPackExperienceToHero) and the receipt — hero,
 *  amount, new standing — rides back with the state. Idempotent by the
 *  caller's eventId: a retried apply can never burn a second pack. */
const applyXpPackFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    packId: z.string(),
    heroId: z.string(),
    eventId: z.string().min(4),
  })
).handler(async ({ data }): Promise<GameResult & { xpReceipt?: XpPackReceipt }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  if (!MONETIZATION_CONFIG.storefrontEnabled) {
    return { ok: false, error: "The Cradle Market isn't open yet — purchases are disabled during beta (§8.6)." };
  }
  const st = await loadActiveState(accountId);
  if (!st) return { ok: false, signedOut: true, error: "Start a colony first." };
  const res = applyXpPack(st, data.packId, data.heroId, data.eventId, Date.now());
  if (res.ok && res.state) {
    const saved = await saveActiveState(accountId, res.state);
    if (!saved) return { ok: false, error: "Couldn't save your progress — please try again." };
  }
  return { ok: res.ok, error: res.error, state: res.state ? publicState(res.state) : undefined, xpReceipt: res.receipt };
});

/** THE Xsolla checkout seam: mints a Pay Station token server-side for the
 *  SIGNED-IN account and returns the URL the client navigates to.
 *
 *  The token binds the account (its encoded ref — the value the webhook echoes
 *  back, which is what pins the credit to the right account) to one sellable
 *  SKU at the catalog price. Nothing is granted here: the entitlement lands
 *  only via the signature-verified Xsolla webhook. The API key never leaves
 *  the server — it is read from the environment at call time.
 *
 *  Env: XSOLLA_PROJECT_ID, XSOLLA_API_KEY, XSOLLA_SANDBOX ("true"/"1" for the
 *  sandbox Pay Station), XSOLLA_SITE_ORIGIN (optional canonical return host).
 *  Store gated until the owner flips the switch. */
const xsollaCheckoutFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), skuId: z.string(), origin: z.string().max(256).optional() })
).handler(async ({ data }): Promise<GameResult & { url?: string }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  if (!MONETIZATION_CONFIG.storefrontEnabled) {
    return { ok: false, error: "The Cradle Market isn't open yet — purchases are disabled during beta (§8.6)." };
  }
  if (!isSellable(data.skuId)) {
    return { ok: false, error: "That item isn't for sale." };
  }
  const env = (typeof process !== "undefined" ? process.env : {}) as Record<string, string | undefined>;
  const projectId = env.XSOLLA_PROJECT_ID?.trim();
  const apiKey = env.XSOLLA_API_KEY?.trim();
  if (!projectId || !apiKey) {
    return { ok: false, error: "Checkout isn't wired yet — the till is still being connected." };
  }
  const sandbox = env.XSOLLA_SANDBOX === "true" || env.XSOLLA_SANDBOX === "1";
  const row = xsollaCatalogRow(data.skuId)!;
  const provider = createPaymentProvider({
    projectId,
    apiKey,
    sandbox,
    returnUrlFor: (skuId) =>
      xsollaReturnUrlFor({
        skuId,
        origin: data.origin,
        sandbox,
        canonicalOrigin: env.XSOLLA_SITE_ORIGIN?.trim() || undefined,
      }),
  });
  const intent = await provider.createIntent({
    accountId,
    skuId: data.skuId,
    idempotencyKey: `checkout-${accountId}-${data.skuId}-${Date.now().toString(36)}`,
    amountCents: Math.round(row.amountUsd * 100),
    currency: "usd",
  });
  if (!intent.ok || !intent.url) {
    return { ok: false, error: intent.error ?? "Checkout failed." };
  }
  return { ok: true, url: intent.url };
});

/** THE MUSTER (design/muster-troops.md): enqueue a troop build at the Cradle
 *  barracks. Validated server action: type known, count positive, fits the
 *  garrison cap, cost deducted up front. Linear builds, one queue per type —
 *  and no alliance help, ever (the queue takes no external ticks). */
const musterTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    type: z.string(),
    count: z.number().int().positive().max(2000),
    tier: z.number().int().min(1).max(4).default(1),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  if (!st.race) return { ok: false, error: "Found your colony first." };
  engine.ensureTroops(st, Date.now());
  const t = st.troops!;
  if (!isTroopType(data.type)) return { ok: false, error: "Unknown troop type." };
  const tier = isTroopTier(data.tier) ? data.tier : 1;
  if (!tierUnlocked(st.techsResearched, tier)) {
    return { ok: false, error: `Tier ${tier} troops need muster research first — open the Lab.` };
  }
  const cap = homeGarrisonCap(engine.cradleTier(st));
  // BUILDING TIERS (§6): the Barracks' house numbers — muster pace,
  // parallel lines per type, orders held. At T1 they reproduce
  // today's exact behavior (1 line per type; 5 types ⇒ the 5 orders).
  const bfx = barracksTierFx(st);
  const enq = enqueueMuster(t.home.roster, t.home.musterQueue, data.type, data.count, Date.now(), t.home.seq, cap, tier, st.techsResearched, {
    lines: bfx.musterLines,
    maxOrders: bfx.ordersHeld,
    // THE DAILY RITE: Swift Muster (oracle-gifts-daily.md) shortens
    // today's muster at this door when her word lays it on the colony.
    timeMult: bfx.musterTimeMult * riteTrainingMult(st, Date.now()),
  });
  if (!enq.ok || !enq.order) return { ok: false, error: enq.error ?? "Muster refused." };
  const cost = musterCost(data.type, data.count, tier);
  if (st.resources.supplies < cost) {
    return { ok: false, error: `Need ${cost} supplies to muster ${data.count}.` };
  }
  st.resources.supplies -= cost;
  t.home.musterQueue.push(enq.order);
  t.home.seq++;
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** WAR ROOM (owner 2026-10-06) — save (create or update) a battle-playbook
 *  formation: the play plus its slot loadouts, locked down under a name.
 *  Validated: name sane, play known (or "custom"), slot loads well-formed,
 *  total within the field cap. Never touches the roster — the loadout is a
 *  plan, not troops. */
const warRoomSaveFormationFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    id: z.string().max(64).optional(),
    name: z.string().min(1).max(40),
    playId: z.string().max(64),
    loads: z.record(z.string(), z.array(z.object({
      type: z.string(),
      tier: z.number().int().min(1).max(4),
      count: z.number().int().min(1).max(100),
    }))).default({}),
    slotMeta: z.record(z.string(), z.object({
      name: z.string().max(40).optional(),
      vector: z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]).optional(),
      entry: z.union([
        z.object({ kind: z.literal("start") }),
        z.object({ kind: z.literal("delayed"), atS: z.number().int().min(0).max(3600) }),
        z.object({ kind: z.literal("oncall"), atS: z.number().int().min(0).max(3600) }),
      ]).optional(),
      dx: z.number().min(0).max(1).optional(),
      dy: z.number().min(0).max(1).optional(),
    }).passthrough()).optional(),
    locked: z.boolean().default(false),
    /** localStorage replay id attached to the formation (owner 2026-10-11) —
     *  the war room shows a watch-replay affordance when it resolves. */
    replayId: z.string().max(128).optional(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const { playById } = await import("./war/playbook");
  if (data.playId !== "custom" && !playById(data.playId)) {
    return { ok: false, error: "Unknown play." };
  }
  let total = 0;
  for (const picks of Object.values(data.loads)) {
    for (const p of picks) {
      if (!isTroopType(p.type)) return { ok: false, error: "Unknown troop type in loadout." };
      total += p.count;
    }
  }
  if (total > 100) return { ok: false, error: "Formation exceeds the 100-unit field cap." };
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  const wr = engine.ensureWarRoom(st);
  const now = Date.now();
  const cleanLoads: Record<string, { type: string; tier: number; count: number }[]> = {};
  for (const [slotId, picks] of Object.entries(data.loads)) {
    const sid = slotId.slice(0, 64);
    cleanLoads[sid] = picks.map((p) => ({ type: p.type, tier: p.tier, count: p.count }));
  }
  if (data.id) {
    const f = wr.formations.find((x) => x.id === data.id);
    if (!f) return { ok: false, error: "Formation not found." };
    f.name = data.name;
    f.playId = data.playId;
    f.loads = cleanLoads as SlotLoads;
    if (data.slotMeta) f.slotMeta = data.slotMeta as SavedFormation["slotMeta"];
    if (data.replayId !== undefined) f.replayId = data.replayId;
    f.locked = data.locked;
    f.updatedAt = now;
  } else {
    const id = `wrf-${wr.seq++}`;
    wr.formations.push({
      id,
      name: data.name,
      playId: data.playId,
      locked: data.locked,
      loads: cleanLoads as SlotLoads,
      slotMeta: data.slotMeta as SavedFormation["slotMeta"],
      replayId: data.replayId,
      createdAt: now,
      updatedAt: now,
    });
    if (wr.formations.length > 25) wr.formations.splice(0, wr.formations.length - 25);
  }
  // Making a formation seasons the Barracks hero (owner revision
  // 2026-10-22 — training-arm work, War Room door).
  engine.accrueBarracksTrainingXp(st, "formation", 1);
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** WAR ROOM — delete a saved formation. */
const warRoomDeleteFormationFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    id: z.string().max(64),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  const wr = engine.ensureWarRoom(st);
  const i = wr.formations.findIndex((x) => x.id === data.id);
  if (i < 0) return { ok: false, error: "Formation not found." };
  wr.formations.splice(i, 1);
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** WAR ROOM — lock or unlock a formation. Only locked-down formations are
 *  selectable on the deploy screen. */
const warRoomSetLockFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    id: z.string().max(64),
    locked: z.boolean(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  const wr = engine.ensureWarRoom(st);
  const f = wr.formations.find((x) => x.id === data.id);
  if (!f) return { ok: false, error: "Formation not found." };
  f.locked = data.locked;
  f.updatedAt = Date.now();
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

// ---------------------------------------------------------------------------
// STANDING SQUADS (owner 2026-10-22) — rename a bus and rebuild its
// assigned composition from the Barracks. Server-authoritative: the
// engine validates names and clamps compositions against the real
// roster (no soldier rides two buses, no troops are conjured — the
// assignment spends nothing; mustering is the only troop purchase).
// ---------------------------------------------------------------------------

const squadVectorSchema = z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]);

const renameSquadFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    vector: squadVectorSchema,
    name: z.string().max(64),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.renameSquad(st, data.vector, data.name);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't rename that squad." };
    return { ok: true, value: "renamed" };
  }),
);

// THE BARRACKS HERO (owner revision 2026-10-22) — assign one of the
// player's own heroes to the Barracks (the training arm), and record
// the Arena practice runs he escorts. His training experience accrues
// server-side from musters and formation saves on their own doors;
// practice launches are client-side scene builds, so this record verb
// is their one server event.
const assignBarracksHeroFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), heroId: z.string().max(64).nullable() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.assignBarracksHero(st, data.heroId);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't assign the Barracks." };
    return { ok: true, value: "assigned" };
  }),
);

const recordBarracksPracticeFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.recordBarracksPractice(st);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't record that practice run." };
    return { ok: true, value: "practiced" };
  }),
);

// THE SAMITRA SANCTUARY (owner 2026-10-22) — the hospital's doors:
// post its keeper, admit the wounded under its roof (supplies charged
// at admission, exactly once), and study its own research tree.
const assignSanctuaryKeeperFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), heroId: z.string().max(64).nullable() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.assignSanctuaryKeeper(st, data.heroId);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't post the keeper." };
    return { ok: true, value: "assigned" };
  }),
);

const admitSanctuaryPatientsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), cohortId: z.string().max(64), count: z.number().int().min(1).max(10000) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.admitSanctuaryPatients(st, data.cohortId, data.count);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't admit them." };
    return { ok: true, value: "admitted" };
  }),
);

const startSanctuaryResearchFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), lineId: z.string().max(32) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.startSanctuaryResearch(st, data.lineId);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't begin that study." };
    return { ok: true, value: "studying" };
  }),
);

const setSquadCompositionFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    vector: squadVectorSchema,
    picks: z.array(z.object({
      type: z.string().max(16),
      tier: z.number().int().min(1).max(4),
      count: z.number().int().min(0).max(10_000),
      rank: z.number().int().min(0).max(11).optional(),
    })).max(64),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const picks = data.picks.map((p) => ({
      type: p.type as import("./war/troops").TroopType,
      tier: p.tier as import("./war/troops").TroopTier,
      count: p.count,
      ...(p.rank !== undefined ? { rank: p.rank } : {}),
    }));
    const r = engine.setSquadComposition(st, data.vector, picks);
    if (!r.ok) return { ok: false, error: r.error ?? "Couldn't rebuild that squad." };
    return { ok: true, value: "rebuilt" };
  }),
);

// SQUAD PRESETS (owner Nov 26 2026; game/war/squad-presets.ts): one
// change door for the squad preset book — a standing squad saved
// WITH its module, applied whole or not at all (the engine judges
// the whole; its refusal names the short in plain words).
const squadPresetChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("save-preset"), vector: squadVectorSchema, name: z.string().max(40) }),
  z.object({ type: z.literal("apply-preset"), vector: squadVectorSchema, name: z.string().max(40) }),
  z.object({ type: z.literal("delete-preset"), name: z.string().max(40) }),
  z.object({ type: z.literal("rename-preset"), name: z.string().max(40), to: z.string().max(40) }),
]);

const squadPresetFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    change: squadPresetChangeSchema,
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const r = engine.squadPreset(st, data.change as import("./war/squad-presets").SquadPresetChange);
    if (!r.ok) return { ok: false, error: r.error ?? "That preset couldn't move." };
    return { ok: true, value: "preset" };
  }),
);

// ---------------------------------------------------------------------------
// THE REINFORCEMENT BIN (owner 2026-11-26) — the held pool of
// reinforcement squads (war/reinforcement-bin.ts). One verb family:
// stage a standing squad or a hand-picked composition, pull a squad
// back, set the standing defaults (supply toggle + finished-troop
// destination), mark/clear the muster waypoint, move the gathered
// pool in, and stamp the per-battle supply toggle (the battle door).
// ---------------------------------------------------------------------------

const binPickSchema = z.object({
  type: z.string().max(16),
  tier: z.number().int().min(1).max(4),
  count: z.number().int().min(0).max(10_000),
  rank: z.number().int().min(0).max(11).optional(),
});

const reinforcementBinFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    verb: z.enum(["stageSquad", "stage", "pull", "settings", "waypoint", "gatherToBin", "battleToggle"]),
    vector: squadVectorSchema.optional(),
    name: z.string().max(64).optional(),
    picks: z.array(binPickSchema).max(64).optional(),
    squadId: z.string().max(64).optional(),
    supplyByDefault: z.boolean().optional(),
    defaultDestination: z.enum(["garrison", "bin", "waypoint"]).optional(),
    waypoint: z.object({ x: z.number().min(-10_000).max(10_000), z: z.number().min(-10_000).max(10_000) }).nullable().optional(),
    battleId: z.string().max(128).optional(),
    enabled: z.boolean().optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const now = ctx.now;
    switch (data.verb) {
      case "stageSquad": {
        if (!data.vector) return { ok: false, error: "Which squad?" };
        const squad = squadOf(engine.ensureSquads(st), data.vector);
        if (!squad.picks || squad.picks.length === 0) {
          return { ok: false, error: "That squad has no assigned troops — build its composition first, or stage a hand-picked squad." };
        }
        const r = stageSquadInBin(st, { name: squadDisplayName(squad), picks: squad.picks }, now);
        if (!r.ok) return { ok: false, error: r.error };
        return { ok: true, value: r.note ?? "staged" };
      }
      case "stage": {
        const r = stageSquadInBin(st, { name: data.name, picks: data.picks ?? [] }, now);
        if (!r.ok) return { ok: false, error: r.error };
        return { ok: true, value: r.note ?? "staged" };
      }
      case "pull": {
        if (!data.squadId) return { ok: false, error: "Which squad?" };
        const r = pullSquadFromBin(st, data.squadId);
        if (!r.ok) return { ok: false, error: r.error };
        return { ok: true, value: "pulled" };
      }
      case "settings": {
        if (data.supplyByDefault !== undefined) setBinSupplyDefault(st, data.supplyByDefault);
        if (data.defaultDestination !== undefined) setBinDestination(st, data.defaultDestination as BinDestination);
        return { ok: true, value: "saved" };
      }
      case "waypoint": {
        setBinWaypoint(st, data.waypoint ?? null);
        return { ok: true, value: data.waypoint ? "marked" : "cleared" };
      }
      case "gatherToBin": {
        const r = moveGatheredToBin(st, now);
        if (r.moved <= 0) return { ok: false, error: "Nothing at the waypoint could stage — the garrison may be fully committed." };
        return { ok: true, value: r.notes[0] ?? "moved" };
      }
      case "battleToggle": {
        if (!data.battleId || data.enabled === undefined) return { ok: false, error: "Which battle?" };
        const battle = (st.battles ?? []).find((b) => b && typeof b === "object" && b.id === data.battleId);
        if (!battle) return { ok: false, error: "That battle isn't on your board." };
        if (battle.status !== "active") return { ok: false, error: "That battle is already decided." };
        ensureReinforcementBin(st);
        // Stamp MY entry on every side my own troops fight on: the
        // side I own outright, or a rally side carrying my segments.
        let stamped = 0;
        for (const side of ["attacker", "defender"] as const) {
          const rc = battle.internal.rosterCommits?.[side];
          const segs = Array.isArray(rc) ? rc : rc ? [rc] : [];
          const mine =
            battle[side].colonyId === ctx.colonyId ||
            segs.some((s) => s && typeof s === "object" && s.colonyId === ctx.colonyId);
          if (!mine) continue;
          stampBinSupplyChoice(battle, side, ctx.colonyId, data.enabled);
          stamped += 1;
        }
        if (stamped === 0) return { ok: false, error: "Your troops aren't fighting in that battle." };
        return { ok: true, value: data.enabled ? "supplying" : "held" };
      }
    }
    return { ok: false, error: "Unknown bin verb." };
  }),
);

// ---------------------------------------------------------------------------
// ALLIANCE DOCTRINES (owner 2026-10-11) — the war band's way of war.
// Alliance-scoped, never global: doctrines ride the canonical alliance
// record (canonicalAllianceTx) and fan out with sync-alliance. Any member
// may contribute; viewing is gated client-side by the "doctrines"
// permission; removal is author/leader/officer.
// ---------------------------------------------------------------------------

const doctrineLoadsSchema = z.record(z.string(), z.array(z.object({
  type: z.string(),
  tier: z.number().int().min(1).max(4),
  count: z.number().int().min(1).max(100),
}))).default({});

const doctrineSlotMetaSchema = z.record(z.string(), z.object({
  name: z.string().max(40).optional(),
  vector: z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]).optional(),
  entry: z.union([
    z.object({ kind: z.literal("start") }),
    z.object({ kind: z.literal("delayed"), atS: z.number().int().min(0).max(3600) }),
    z.object({ kind: z.literal("oncall"), atS: z.number().int().min(0).max(3600) }),
  ]).optional(),
  dx: z.number().min(0).max(1).optional(),
  dy: z.number().min(0).max(1).optional(),
}).passthrough()).optional();

const compactReplaySchema = z.object({
  stepS: z.number(),
  durationS: z.number(),
  victor: z.enum(["attacker", "defender"]).nullable(),
  kinds: z.array(z.string().max(32)),
  frames: z.array(z.object({ t: z.number(), u: z.array(z.number()) })).max(400),
});

const allianceSaveDoctrineFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    allianceId: z.string().max(64),
    name: z.string().min(1).max(40),
    playId: z.string().max(64).default("custom"),
    loads: doctrineLoadsSchema,
    slotMeta: doctrineSlotMetaSchema,
    replay: compactReplaySchema.optional(),
    battleName: z.string().max(80),
    victor: z.enum(["attacker", "defender"]).nullable(),
    durationS: z.number().min(0).max(86400),
    killsAttacker: z.number().int().min(0),
    killsDefender: z.number().int().min(0),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const mine = allianceOf(st, ctx.colonyId);
    if (!mine || mine.id !== data.allianceId) return { ok: false, error: "You're not in that alliance." };
    let total = 0;
    for (const picks of Object.values(data.loads)) {
      for (const p of picks) {
        if (!isTroopType(p.type)) return { ok: false, error: "Unknown troop type in doctrine." };
        total += p.count;
      }
    }
    if (total > 100) return { ok: false, error: "Doctrine exceeds the 100-unit field cap." };
    if (data.replay && JSON.stringify(data.replay).length > 64 * 1024) {
      return { ok: false, error: "Replay too large." };
    }
    const result = await canonicalAllianceTx(st, data.allianceId, (fst) => {
      const ca = allianceById(fst, data.allianceId);
      if (!ca) return { ok: false as const, error: "That alliance doesn't exist." };
      if (!ca.members.some((m) => m.colonyId === ctx.colonyId)) {
        return { ok: false as const, error: "You're not a member." };
      }
      const doc = addDoctrine(ca, {
        name: data.name,
        authorId: ctx.colonyId,
        authorName: ctx.colonyName,
        playId: data.playId,
        loads: data.loads as AllianceDoctrine["loads"],
        slotMeta: data.slotMeta as AllianceDoctrine["slotMeta"],
        replay: data.replay,
        battleName: data.battleName,
        victor: data.victor,
        durationS: data.durationS,
        killsAttacker: data.killsAttacker,
        killsDefender: data.killsDefender,
      }, ctx.now);
      return { ok: true as const, value: doc };
    });
    if (!result || (typeof result === "object" && "ok" in result && !result.ok)) {
      const err = (result as { error?: string } | null)?.error ?? "Couldn't save the doctrine.";
      return { ok: false as const, error: err };
    }
    // Optimistic: the saver sees it immediately on their own mirror; the
    // canonical sync-alliance converges everyone else (same id, no version
    // fight — we don't bump the local version).
    const doc = (result as { ok: true; value: AllianceDoctrine }).value;
    const local = allianceById(st, data.allianceId);
    if (local && !(local.doctrines ?? []).some((d) => d.id === doc.id)) {
      local.doctrines = [...(local.doctrines ?? []), JSON.parse(JSON.stringify(doc)) as AllianceDoctrine];
    }
    return { ok: true as const };
  }),
);

const allianceDeleteDoctrineFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    allianceId: z.string().max(64),
    doctrineId: z.string().max(64),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const mine = allianceOf(st, ctx.colonyId);
    if (!mine || mine.id !== data.allianceId) return { ok: false, error: "You're not in that alliance." };
    const result = await canonicalAllianceTx(st, data.allianceId, (fst) => {
      const ca = allianceById(fst, data.allianceId);
      if (!ca) return { ok: false as const, error: "That alliance doesn't exist." };
      const r = removeDoctrine(ca, ctx.colonyId, data.doctrineId);
      return r.ok
        ? { ok: true as const, value: undefined }
        : { ok: false as const, error: r.error ?? "Can't remove that doctrine." };
    });
    if (result && typeof result === "object" && "ok" in result && result.ok) {
      const local = allianceById(st, data.allianceId);
      if (local) local.doctrines = (local.doctrines ?? []).filter((d) => d.id !== data.doctrineId);
      return { ok: true as const };
    }
    const err = (result as { error?: string } | null)?.error ?? "Couldn't remove the doctrine.";
    return { ok: false as const, error: err };
  }),
);

// ---------------------------------------------------------------------------
// MEMBER PERMISSIONS (owner 2026-10-11) — leader/officer-assigned per-member
// flags. "doctrines" gates the doctrine library; the union is extensible.
// ---------------------------------------------------------------------------

const allianceSetPermissionsFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    allianceId: z.string().max(64),
    targetId: z.string().max(64),
    permissions: z.array(z.enum(["doctrines", "diplomacy"])).max(8),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const mine = allianceOf(st, ctx.colonyId);
    if (!mine || mine.id !== data.allianceId) return { ok: false, error: "You're not in that alliance." };
    const result = await canonicalAllianceTx(st, data.allianceId, (fst) => {
      const ca = allianceById(fst, data.allianceId);
      if (!ca) return { ok: false as const, error: "That alliance doesn't exist." };
      const r = setMemberPermissions(ca, ctx.colonyId, data.targetId, data.permissions);
      return r.ok
        ? { ok: true as const, value: undefined }
        : { ok: false as const, error: r.error ?? "Can't set permissions." };
    });
    if (result && typeof result === "object" && "ok" in result && result.ok) {
      // Optimistic local mirror update (no version bump — canonical wins).
      const local = allianceById(st, data.allianceId);
      const m = local?.members.find((x) => x.colonyId === data.targetId);
      if (m && m.role !== "leader") m.permissions = [...data.permissions];
      return { ok: true as const };
    }
    const err = (result as { error?: string } | null)?.error ?? "Couldn't set permissions.";
    return { ok: false as const, error: err };
  }),
);

// ---------------------------------------------------------------------------
// MEMBER AVATARS (owner 2026-10-11) — preset sigil or own upload. Uploads
// live on the player's own save (downscaled data URL); the member record
// carries only the reference. Mates fetch the image on demand.
// ---------------------------------------------------------------------------

const allianceSetAvatarFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    avatar: z.union([
      z.object({ kind: z.literal("preset"), key: z.string().max(32) }),
      z.object({ kind: z.literal("upload"), dataUrl: z.string().max(400_000) }),
    ]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const mine = allianceOf(st, ctx.colonyId);
    if (!mine) return { ok: false, error: "Join an alliance to set your war band avatar." };
    if (data.avatar.kind === "preset") {
      if (!AVATAR_PRESETS.some((p) => p.key === (data.avatar as { key: string }).key)) {
        return { ok: false, error: "Unknown avatar." };
      }
    } else {
      if (!data.avatar.dataUrl.startsWith("data:image/")) return { ok: false, error: "Not an image." };
      st.avatarUpload = data.avatar.dataUrl;
    }
    const ref = data.avatar.kind === "preset"
      ? { kind: "preset" as const, key: (data.avatar as { key: string }).key }
      : { kind: "upload" as const, id: ctx.colonyId };
    const result = await canonicalAllianceTx(st, mine.id, (fst) => {
      const ca = allianceById(fst, mine.id);
      if (!ca) return { ok: false as const, error: "That alliance doesn't exist." };
      const m = ca.members.find((x) => x.colonyId === ctx.colonyId);
      if (!m) return { ok: false as const, error: "You're not a member." };
      m.avatar = ref;
      touchAlliance(ca);
      return { ok: true as const, value: undefined };
    });
    if (result && typeof result === "object" && "ok" in result && result.ok) {
      const local = allianceById(st, mine.id);
      const m = local?.members.find((x) => x.colonyId === ctx.colonyId);
      if (m) m.avatar = ref;
      return { ok: true as const };
    }
    const err = (result as { error?: string } | null)?.error ?? "Couldn't set the avatar.";
    return { ok: false as const, error: err };
  }),
);

/** Serve a member's uploaded avatar image to an alliance mate (privacy:
 *  requester must share an alliance with the target). */
const allianceGetAvatarFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    colonyId: z.string().max(64),
  })
).handler(async ({ data }): Promise<GameResult & { dataUrl?: string | null }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  const st = saves?.activeGameId ? saves.games[saves.activeGameId] : undefined;
  if (!st) return { ok: false, error: "Start a colony first." };
  const me = (st as { gameId?: string }).gameId;
  const mine = me ? allianceOf(st, me) : null;
  if (!mine || !mine.members.some((m) => m.colonyId === data.colonyId)) {
    return { ok: false, error: "Not an alliance mate." };
  }
  const { findColonyAccountId } = await import("./alliance-transact");
  const targetAccount = await findColonyAccountId(data.colonyId);
  if (!targetAccount) return { ok: false, error: "Colony not found." };
  const tSaves = await loadAccountSaves(targetAccount);
  const tg = tSaves?.activeGameId ? tSaves.games[tSaves.activeGameId] : undefined;
  const dataUrl = (tg as { avatarUpload?: string } | undefined)?.avatarUpload ?? null;
  return { ok: true, dataUrl };
});

// ---------------------------------------------------------------------------
// MY AVATAR (owner 2026-10-14) — the player's OWN face, set in Settings.
// Unlike the war band avatar above this is NOT alliance-gated: the choice
// lives on the player's own save (`avatarChoice`, the photo in
// `avatarUpload`) so it survives reinstalls and shows wherever the game
// shows the player's identity. While the player IS in a war band, the same
// choice mirrors onto their member record so the roster and chat bylines
// never disagree with the ribbon. Uploads pass the avatar.ts gate (real
// raster images only — no SVG/script vectors — size/dimension capped).
// ---------------------------------------------------------------------------

const setMyAvatarFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(8),
    avatar: z.union([
      z.object({ kind: z.literal("preset"), key: z.string().max(32) }),
      z.object({ kind: z.literal("upload"), dataUrl: z.string().max(400_000) }),
      z.object({ kind: z.literal("clear") }),
    ]),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    let ref: { kind: "preset"; key: string } | { kind: "upload"; id: string } | null = null;
    if (data.avatar.kind === "preset") {
      if (!AVATAR_PRESETS.some((p) => p.key === (data.avatar as { key: string }).key)) {
        return { ok: false, error: "Unknown avatar." };
      }
      ref = { kind: "preset", key: (data.avatar as { key: string }).key };
    } else if (data.avatar.kind === "upload") {
      const v = validateAvatarDataUrl(data.avatar.dataUrl);
      if (!v.ok) return { ok: false, error: v.error };
      st.avatarUpload = data.avatar.dataUrl;
      ref = { kind: "upload", id: ctx.colonyId };
    } else {
      // Clear: no chosen face — the race emblem carries identity, and the
      // stored photo goes with it (nothing private lingers on the save).
      st.avatarUpload = undefined;
      ref = null;
    }
    st.avatarChoice = ref ?? undefined;

    // Mirror onto the war band record when there is one — best effort by
    // design: a mirror failure never fails the personal setting.
    const mine = allianceOf(st, ctx.colonyId);
    if (mine) {
      const result = await canonicalAllianceTx(st, mine.id, (fst) => {
        const ca = allianceById(fst, mine.id);
        if (!ca) return { ok: false as const, error: "That alliance doesn't exist." };
        const m = ca.members.find((x) => x.colonyId === ctx.colonyId);
        if (!m) return { ok: false as const, error: "You're not a member." };
        m.avatar = ref ?? undefined;
        touchAlliance(ca);
        return { ok: true as const, value: undefined };
      });
      if (result && typeof result === "object" && "ok" in result && result.ok) {
        const local = allianceById(st, mine.id);
        const m = local?.members.find((x) => x.colonyId === ctx.colonyId);
        if (m) m.avatar = ref ?? undefined;
      }
    }
    return { ok: true, value: undefined };
  }),
);

/** Hire a mercenary band: the deserters' market (muster-troops.md §10). The
 *  ONLY buyable troops — first supplies on the table takes them. Garrison cap
 *  still applies: the cap is your stomach. */
const hireMercenariesFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    bandId: z.string(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const st = engine.advance(saves.games[saves.activeGameId], Date.now());
  if (!st.race) return { ok: false, error: "Found your colony first." };
  engine.ensureTroops(st, Date.now());
  const t = st.troops!;
  const band = t.bands.find((b) => b.id === data.bandId);
  if (!band) return { ok: false, error: "That band is gone — hired or scattered." };
  const cost = hireCost(band);
  if (st.resources.supplies < cost) {
    return { ok: false, error: `Need ${cost} supplies to hire them.` };
  }
  const cap = homeGarrisonCap(engine.cradleTier(st));
  const res = hireBand(t.home, band, cap, Date.now());
  if (!res.ok) return { ok: false, error: res.error ?? "Hire refused." };
  st.resources.supplies -= cost;
  // The band is spent (hireBand empties it) — drop it from the wild.
  t.bands = t.bands.filter((b) => b.id !== band.id);
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** FORWARD BASES (design/forward-base.md §2–§3): plant a beachhead on a
 *  foreign server. Validated server action: never home, one base per foreign
 *  server, 24h jump cooldown, beachhead kit + jump charge deducted from HOME
 *  supplies up front. The stockpile starts at zero — it only grows by raiding. */
const plantForwardBaseFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    serverId: z.string().min(1).max(64),
    label: z.string().max(48).optional(),
    forceWeight: z.number().nonnegative().max(200000).default(0),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const now = Date.now();
  const st = engine.advance(saves.games[saves.activeGameId], now);
  if (!st.race) return { ok: false, error: "Found your colony first." };
  engine.ensureForwardBases(st, now);
  const req = plantForwardBase({
    serverId: data.serverId,
    homeServerId: st.gameId ?? "home",
    label: data.label ?? "",
    forceWeight: data.forceWeight,
    lastJumpAt: st.lastJumpAt ?? null,
    existingServers: Object.keys(st.forwardBases!),
    now,
    seq: Object.keys(st.forwardBases!).length,
  });
  if (!req.ok || !req.base) return { ok: false, error: req.error ?? "Planting refused." };
  const charge = req.chargeSupplies ?? 0;
  if (st.resources.supplies < charge) {
    return { ok: false, error: `The jump needs ${charge} home supplies (beachhead kit + jump charge) — you hold ${Math.floor(st.resources.supplies)}.` };
  }
  // NOTE(forge): the kit's forged anchor component (war-plate-anchor) is
  // charged here once the forge exposes an inventory seam. Supplies-only
  // until then — plantForwardBase reports anchorCharged for the UI.
  st.resources.supplies -= charge;
  st.forwardBases![req.base.serverId] = req.base;
  st.lastJumpAt = now;
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** BEACHHEADS — PHASE 1 (design/beachhead.md): the wide-picture orders.
 *  One validated verb surface over war/beachheads.ts: garrison (occupy an
 *  empty position / reinforce your own / defender re-entry into a
 *  converting bunker), assault (beat the bodies inside; a win starts the
 *  §4A conversion), relieve (the doctrine-blessed garrison release),
 *  withdraw (disband — the garrison or your own conversion crew marches
 *  home; draws no troops, so an all-zeros payload is a valid order),
 *  emplace + stock (turret slice 1, design/turrets.md: bolt a turret
 *  onto a held bunker, paid from home stores; move home supplies into
 *  the bunker's depot — the guns eat from it or stand silent).
 *  Troops are REAL bodies drawn from the home roster by the model's own
 *  draw — the handler never fabricates a single soldier. The actor is the
 *  calling colony, carrying its home worldId (the §5 threat model: a
 *  beachhead can be held by troops from several worlds at once). */
const beachheadOrderFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    beachheadId: z.string().min(1).max(64),
    bunkerId: z.string().min(1).max(96),
    verb: z.enum(["garrison", "assault", "relieve", "withdraw", "emplace", "stock", "dismantle", "reposition", "bombard", "clearWreck", "turretDown", "feed", "linePlace", "lineCut", "lineRepair", "lineRemove", "bunkerMove", "bunkerPlace", "presetSave", "presetApply", "presetDelete", "presetRename"]),
    /** MOVE YOUR MEN (Nov 1 2026): for `reposition`, the bunker the
     *  men march FROM (the payload's bunkerId names the destination). */
    fromBunkerId: z.string().min(1).max(96).optional(),
    troops: z.object({
      bulwark: z.number().int().min(0).max(100000).optional(),
      reaver: z.number().int().min(0).max(100000).optional(),
      longeye: z.number().int().min(0).max(100000).optional(),
      thunder: z.number().int().min(0).max(100000).optional(),
      warden: z.number().int().min(0).max(100000).optional(),
    }),
    /** Turret slice 1: the turret kind for `emplace`; the supply
     *  amount for `stock`. Validated against the model's own catalog
     *  in the handler (isTurretKind) — the zod enum would fork it. */
    turret: z.string().min(1).max(32).optional(),
    amount: z.number().int().min(0).max(1000000).optional(),
    /** Beachhead build (Oct 31 2026): for `dismantle`, the index of
     *  the turret in the bunker's emplaced list — the sheet and the
     *  ledger render that same list in that same order. */
    emplacedIndex: z.number().int().min(0).max(32).optional(),
    /** COMMANDED BOMBARDMENT (beachheads §1E, Nov 3 2026): for
     *  `bombard`, the payload's bunkerId names the FIRING bunker;
     *  gunIndex and targetIndex address the ONE combined defense
     *  list (defenseListAt) on the firing and target bunkers —
     *  the same indices the bunker sheet renders. */
    gunIndex: z.number().int().min(0).max(64).optional(),
    targetBunkerId: z.string().min(1).max(96).optional(),
    targetIndex: z.number().int().min(0).max(64).optional(),
    /** SUPPLY LINES (slice 3, Nov 26 2026): for `linePlace`, the
     *  payload's bunkerId names the FED bunker and fromBunkerId
     *  the FEEDER; for lineCut / lineRepair / lineRemove, lineId
     *  names the line (the bunkers ride on its record). For
     *  `feed`, amount names the supplies fed from the pack. */
    lineId: z.string().min(1).max(96).optional(),
    /** MOVABLE BUNKERS + BUILD ANYWHERE (§1G, Nov 26 2026): for
     *  `bunkerMove` / `bunkerPlace`, toX / toY name where the
     *  bunker stands (field coordinates 0..1). For `bunkerMove`,
     *  takeDownLines is the player's explicit confirm past the
     *  over-reach warning. For `bunkerPlace`, the payload's
     *  bunkerId is the anchor bunker whose sheet issued the
     *  order (the judge works from toX / toY), and bunkerSize
     *  optionally names the size to build (default: derived
     *  from the ground, like the generator's own). */
    toX: z.number().min(0).max(1).optional(),
    toY: z.number().min(0).max(1).optional(),
    takeDownLines: z.boolean().optional(),
    bunkerSize: z.enum(["outpost", "bastion", "fortress"]).optional(),
    /** BUNKER PRESETS (owner Nov 26 2026): for the preset verbs, the
     *  preset's name (and its new name for presetRename). The book
     *  itself lives on the account record — the bunkerId in the
     *  payload names the bunker a save snapshots / an apply stamps;
     *  delete and rename ignore it. */
    presetName: z.string().min(1).max(40).optional(),
    presetNameTo: z.string().min(1).max(40).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    engine.ensureBeachheads(st, ctx.now);
    // THE HOME SECTION (owner Nov 3 2026): the home record resolves
    // beside the war list, exactly as turretPackDeployFn resolves it —
    // an order addressed to the home ground must not die "No such
    // beachhead" for standing on the player's own section.
    engine.ensureHomeGround(st, ctx.now);
    let bh = (st.beachheads ?? []).find((b) => b.id === data.beachheadId);
    if (!bh && st.homeGround && st.homeGround.id === data.beachheadId) {
      bh = st.homeGround;
    }
    if (!bh) return { ok: false, error: "No such beachhead." };
    if (!st.troops) return { ok: false, error: "Found your colony and muster a garrison first." };
    // PRESENCE (layout §4.1): the actor's face is stamped HERE, from the
    // caller's real state — never client-supplied. Alliance from the war
    // band store; hero/title/radiance/standard await their systems and
    // stamp their honest defaults (rendering degrades gracefully).
    const actorAlliance = allianceOf(st, ctx.colonyId);
    const actor: ControllerRef = {
      colonyId: ctx.colonyId,
      colonyName: ctx.colonyName,
      worldId: st.gameId ?? "home",
      allianceId: actorAlliance?.id ?? null,
      allianceName: actorAlliance?.name ?? null,
      allianceBanner: actorAlliance?.banner ?? null,
      heroId: null,
      title: null,
      radianceTier: 0,
      standardId: null,
    };
    const counts: TroopCounts = data.troops;
    const roster = st.troops.home.roster;
    // DIPLOMACY — THE PACT GATE (owner Nov 8 2026): the fire orders
    // (assault, bombard) refuse a bunker where an ALIGNED commander's
    // force stands. The pact is judged on THIS world — the front the
    // beachhead stands on (game/diplomacy.ts carries the doctrine).
    // Every foreign force in the target bunker is asked: garrison,
    // conversion crew, re-entered defenders. Not a warning — the
    // order never reaches the judge.
    if (data.verb === "assault" || data.verb === "bombard") {
      const targetBunker = bh.bunkers.find(
        (b) => b.id === (data.verb === "bombard" ? data.targetBunkerId : data.bunkerId),
      );
      if (targetBunker) {
        const standing: (ControllerRef | null | undefined)[] = [
          targetBunker.garrison?.owner,
          targetBunker.conversion?.crew?.owner,
          targetBunker.conversion?.defenderForce?.owner,
        ];
        const seen = new Set<string>();
        for (const o of standing) {
          if (!o || o.colonyId === actor.colonyId || seen.has(o.colonyId)) continue;
          seen.add(o.colonyId);
          const refusal = alignedRefusal(st, WORLD_CONFIG.worldId, o.colonyId, o.colonyName);
          if (refusal) return { ok: false, error: refusal };
        }
      }
    }
    // MOVE YOUR MEN (Nov 1 2026): reposition draws its bodies from
    // the SOURCE bunker's garrison, never the home roster — the
    // model validates the source, the destination and the counts.
    if (data.verb === "reposition") {
      if (!data.fromBunkerId) return { ok: false, error: "Name the bunker the men march from." };
      const rres = repositionGarrison(bh, data.fromBunkerId, data.bunkerId, actor, counts, ctx.now);
      if (!rres.ok) return { ok: false, error: rres.error ?? "Order refused." };
      if (rres.note) engine.log(st, `🏖️ ${rres.note}`);
      return { ok: true };
    }
    // FEED SUPPLIES (Nov 26 2026): the by-hand door — the pack of
    // record feeds the bunker's depot (its turrets eat from it).
    // The workbench `stock` door (home stores) stands beside it;
    // this one spends what the commander carried out.
    if (data.verb === "feed") {
      const pack = ensureFieldPack(st);
      const fres = feedDepotFromPack(bh, data.bunkerId, actor, data.amount ?? 0, pack, ctx.now);
      if (!fres.ok) return { ok: false, error: fres.error ?? "Order refused." };
      if (fres.note) engine.log(st, `🎒 ${fres.note}`);
      return { ok: true };
    }
    // SUPPLY LINES (slice 3, Nov 26 2026): place / cut / repair /
    // remove — the model judges; the handler only routes. Placing
    // is the Completion-Law prompt's verb: bunkerId = the fed
    // bunker (the turret's), fromBunkerId = the feeding bunker.
    if (data.verb === "linePlace") {
      if (!data.fromBunkerId) return { ok: false, error: "Name the bunker that feeds the line." };
      const lres = placeSupplyLine(bh, actor, data.fromBunkerId, data.bunkerId, ctx.now);
      if (!lres.ok) return { ok: false, error: lres.error ?? "Order refused." };
      if (lres.note) engine.log(st, `🛤️ ${lres.note}`);
      return { ok: true };
    }
    if (data.verb === "lineCut" || data.verb === "lineRepair" || data.verb === "lineRemove") {
      if (!data.lineId) return { ok: false, error: "Name the supply line." };
      const lres =
        data.verb === "lineCut"
          ? cutSupplyLine(bh, actor, data.lineId, ctx.now)
          : data.verb === "lineRepair"
            ? repairSupplyLine(bh, actor, data.lineId, ctx.now)
            : removeSupplyLine(bh, actor, data.lineId);
      if (!lres.ok) return { ok: false, error: lres.error ?? "Order refused." };
      if (lres.note) engine.log(st, `🛤️ ${lres.note}`);
      return { ok: true };
    }
    // MOVABLE BUNKERS + BUILD ANYWHERE (§1G, Nov 26 2026): the
    // model judges — a move re-derives the bunker's lines (an
    // unconfirmed over-reach move refuses with the warning; a
    // confirmed one takes the lines down in the open), a place
    // counts the section allowance. The handler only routes.
    if (data.verb === "bunkerMove") {
      if (data.toX === undefined || data.toY === undefined) return { ok: false, error: "Name where the bunker stands next." };
      const mres = moveBunker(bh, data.bunkerId, actor, data.toX, data.toY, { takeDownLines: data.takeDownLines === true });
      if (!mres.ok) return { ok: false, error: mres.error ?? "Order refused." };
      if (mres.note) engine.log(st, `🏖️ ${mres.note}`);
      return { ok: true };
    }
    if (data.verb === "bunkerPlace") {
      if (data.toX === undefined || data.toY === undefined) return { ok: false, error: "Name where the bunker stands." };
      const pres = placeBunker(bh, actor, data.toX, data.toY, data.bunkerSize);
      if (!pres.ok) return { ok: false, error: pres.error ?? "Order refused." };
      if (pres.note) engine.log(st, `🏖️ ${pres.note}`);
      return { ok: true };
    }
    // Beachhead build (Oct 31 2026): DISMANTLE an emplaced turret —
    // the model clears the mount; the pack return is credited HERE
    // (the machine comes down whole as a pack of its kind in the
    // commander's inventory, turret-pack model's standing default).
    if (data.verb === "dismantle") {
      const dres = dismantleEmplacedTurret(bh, data.bunkerId, actor, data.emplacedIndex ?? -1);
      if (!dres.ok) return { ok: false, error: dres.error ?? "Order refused." };
      if (dres.kind) {
        const packsNow = turretPackStateOf(st);
        packsNow.packs[dres.kind] = (packsNow.packs[dres.kind] ?? 0) + 1;
        st.turretPacks = packsNow;
      }
      if (dres.note) engine.log(st, `🏖️ ${dres.note}`);
      return { ok: true };
    }
    // COMMANDED BOMBARDMENT (beachheads §1E, owner-ruled Nov 3 2026):
    // one commanded shot from a held bunker's siege gun onto a turret
    // on an enemy bunker inside its true range — section boundaries
    // do not exist in the judge's math. The state's pack record rides
    // in (fielded guns fire; fielded targets — live or still building
    // — take the hit on the same hull) and the pack state is written
    // back: a fielded target destroyed mid-build is REMOVED by the
    // judge — the placement is lost, no pack returns (the dismantle
    // branch above is the only road back to a pack). Both lines land
    // in the log: the firer's note and the defender's — the loss is
    // reported, never silent.
    if (data.verb === "bombard") {
      if (!data.targetBunkerId) return { ok: false, error: "Name the bunker under fire." };
      const packsNow = turretPackStateOf(st);
      const bres = bombardBunker(bh, data.bunkerId, actor, data.gunIndex ?? -1, data.targetBunkerId, data.targetIndex ?? -1, packsNow.fielded, ctx.now);
      if (!bres.ok) return { ok: false, error: bres.error ?? "Order refused." };
      st.turretPacks = packsNow;
      if (bres.note) engine.log(st, `🏖️ ${bres.note}`);
      if (bres.defenderNote) engine.log(st, `🏖️ ${bres.defenderNote}`);
      return { ok: true };
    }
    // TURRET DEATH (Nov 3 2026): CLEAR WRECK — the ruin leaves the
    // mount and NOTHING is credited. Contrast dismantle above: a
    // standing gun's pack return is credited there and ONLY there.
    if (data.verb === "clearWreck") {
      const cres = clearEmplacedWreck(bh, data.bunkerId, actor, data.emplacedIndex ?? -1);
      if (!cres.ok) return { ok: false, error: cres.error ?? "Order refused." };
      if (cres.note) engine.log(st, `🏖️ ${cres.note}`);
      return { ok: true };
    }
    // TURRET DEATH (Nov 3 2026): the ground fight's report — a kit
    // turret killed on the ground is stamped wrecked so the death
    // persists in the save. The fight is the judge; this records
    // its verdict. The beachhead lives in the caller's own save, so
    // the kit that can die on its ground is the kit in this record.
    if (data.verb === "turretDown") {
      const sres = stampKitWreck(bh, data.bunkerId, data.emplacedIndex ?? -1);
      if (!sres.ok) return { ok: false, error: sres.error ?? "Order refused." };
      if (sres.note) engine.log(st, `🏖️ ${sres.note}`);
      return { ok: true };
    }
    // BUNKER PRESETS (owner Nov 26 2026): the preset family's bunker
    // book — judged whole in war/bunker-presets.ts; the handler only
    // routes and, on an apply, credits the packs the swap took down
    // (the dismantle split: the model names them, the credit lives
    // here). The book rides the account record, never the beachhead.
    if (
      data.verb === "presetSave" ||
      data.verb === "presetApply" ||
      data.verb === "presetDelete" ||
      data.verb === "presetRename"
    ) {
      const change: import("./war/bunker-presets").BunkerPresetChange =
        data.verb === "presetSave"
          ? { type: "save-preset", bunkerId: data.bunkerId, name: data.presetName ?? "" }
          : data.verb === "presetApply"
            ? { type: "apply-preset", bunkerId: data.bunkerId, name: data.presetName ?? "" }
            : data.verb === "presetDelete"
              ? { type: "delete-preset", name: data.presetName ?? "" }
              : { type: "rename-preset", name: data.presetName ?? "", to: data.presetNameTo ?? "" };
      const pres = applyBunkerPresetChange(st, bh, actor, change, st.resources);
      if (!pres.ok) return { ok: false, error: pres.error ?? "Order refused." };
      if (pres.packsBack && pres.packsBack.length > 0) {
        const packsNow = turretPackStateOf(st);
        for (const kind of pres.packsBack) {
          packsNow.packs[kind] = (packsNow.packs[kind] ?? 0) + 1;
        }
        st.turretPacks = packsNow;
      }
      if (pres.note) engine.log(st, `🏖️ ${pres.note}`);
      return { ok: true };
    }
    // Turret slice 1: emplace draws its build cost from home stores
    // (st.resources carries exactly the TurretStores fields); stock
    // moves home supplies into the bunker's depot. Both validate in
    // the model — the handler only routes. The kind is bound to a
    // local so the isTurretKind guard narrows it to TurretKind.
    const turretKind = data.turret ?? "";
    const res =
      data.verb === "garrison"
        ? garrisonBunker(bh, data.bunkerId, actor, roster, counts, ctx.now)
        : data.verb === "assault"
          ? // PACK TURRETS AT THE JUDGE (Nov 1 2026): the state's own
            // fielded pack record rides into the assault resolution.
            // The beachhead lives in THIS state's save, so the packs
            // that can stand on its bunkers in this save are this
            // state's — the judge filters them to the target bunker's
            // spot and prices them on the one fire seam.
            // TURRET DEATH (Nov 3 2026): the judge's siege toll
            // writes hull onto the records it is handed, so the pack
            // state is written back on success (the dismantle
            // branch's pattern) — a wrecked pack turret persists.
            (() => {
              const packsNow = turretPackStateOf(st);
              const r = assaultBunker(bh, data.bunkerId, actor, roster, counts, ctx.now, packsNow.fielded);
              if (r.ok) st.turretPacks = packsNow;
              // COMPENSATION (owner Nov 26 2026): a beachhead assault
              // is a war-theater fight — the actor's own real losses
              // are judged for a compensation package in this save
              // (the beachhead lives here; the actor's roster paid).
              if (r.ok && r.fight) {
                judgeBeachheadAssaultCompensation(st, {
                  fightId: `bh-${bh.id}-${data.bunkerId}-${ctx.now}`,
                  bunkerLabel: `${bh.name} — bunker ${data.bunkerId}`,
                  actorLosses: r.fight.attackerLosses,
                  now: ctx.now,
                });
              }
              return r;
            })()
          : data.verb === "withdraw"
            ? withdrawBunker(bh, data.bunkerId, actor, roster, ctx.now)
            : data.verb === "emplace"
              ? isTurretKind(turretKind)
                ? emplaceTurret(bh, data.bunkerId, actor, turretKind, st.resources, ctx.now)
                : { ok: false, error: "No such turret in the array." }
              : data.verb === "stock"
                ? stockDepot(bh, data.bunkerId, actor, data.amount ?? 0, st.resources, ctx.now)
                : relieveBunker(bh, data.bunkerId, actor, roster, counts, ctx.now);
    if (!res.ok) return { ok: false, error: res.error ?? "Order refused." };
    if (res.note) engine.log(st, `🏖️ ${res.note}`);
    return { ok: true };
  }),
);

/** THE PLACEMENT WORLD (Wave 5 — World + Hives): the own world's REAL
 *  colony list for the placement judge, built from the census (the
 *  collectProbeFn pattern — the world answers from its own saves).
 *  Sections derive from the census's true positions, so a colony that
 *  stamped its section reads at that section here. Allied flags ride
 *  the mover's own alliance roster (names, as the map reads them). */
async function censusPlacedColonies(st: GameState): Promise<PlacedColony[]> {
  const { buildWorldCensus, ownWorldId } = await import("./census");
  const census = buildWorldCensus(await loadAllSaves(), ownWorldId(), Date.now());
  const me = st.gameId ?? "";
  const myAlliance = allianceOf(st, me);
  const memberNames = new Set((myAlliance?.members ?? []).map((m) => m.colonyName));
  return census.colonies.map((c) => ({
    id: c.gameId,
    ownerName: c.colonyName,
    section: sectionOfPosition(c.position, DEFAULT_WORLD_SIZE),
    trebuchets: c.defenses?.turrets?.find((t) => t.kind === "trebuchet")?.count ?? 0,
    defenseLevel: c.defenseLevel,
    own: c.gameId === me,
    allied: c.gameId !== me && memberNames.has(c.colonyName),
  }));
}

/** THE GROUND'S WORLD (planet stitch, Nov 20 2026): the own world's
 *  colonies as the HOME GROUND reads them to stand them in the world
 *  (game/ground/planet-stitch.ts) — the censusPlacedColonies pattern,
 *  carrying the public defense counts the representative grounds are
 *  dressed with. Satellite honesty throughout: names, sections and
 *  public defenses cross; no stores, no troops, no headcounts. A
 *  read, never a write — the ground fetches it on entry and a failed
 *  fetch leaves the ground exactly as it was before the stitch. */
const groundColoniesFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const { buildWorldCensus, ownWorldId } = await import("./census");
    const { homeSectionOf } = await import("./hive-relocation");
    const census = buildWorldCensus(await loadAllSaves(), ownWorldId(), Date.now());
    const me = st.gameId ?? "";
    const myAlliance = allianceOf(st, me);
    const memberNames = new Set((myAlliance?.members ?? []).map((m) => m.colonyName));
    const colonies: import("./ground/planet-stitch").GroundColonyRead[] = census.colonies.map((c) => ({
      id: c.gameId,
      ownerName: c.colonyName,
      // The reader's OWN colony stands at its stamped section when it
      // has one (homeSectionOf — the founding stamp wins, exactly as
      // the placement judge reads it); every other colony stands
      // where its census position falls.
      section: c.gameId === me ? homeSectionOf(st) : sectionOfPosition(c.position, DEFAULT_WORLD_SIZE),
      own: c.gameId === me,
      allied: c.gameId !== me && memberNames.has(c.colonyName),
      bunkersHeld: c.defenses?.bunkersHeld ?? 0,
      bunkerKit: c.defenses?.bunkerKit ?? [],
      fieldedTurrets: c.defenses?.turrets ?? [],
      defenseLevel: c.defenseLevel ?? null,
    }));
    return { ok: true, value: { colonies } };
  })
);

/** HIVE RELOCATION (owner 2026-10-04, Globe Wave 2 WS-E): move the home
 *  colony to a player-picked point on the globe. Validated server action:
 *  7-day cooldown, blocked while under attack or with a raid party away,
 *  (REBASED Wave 5 on Q1 + 7A, Nov 9 2026: the pick resolves to a
 *  SECTION; the placement judge refuses only occupied sections and
 *  the world's edge — NO distance law, free roam. Cost: 500 supplies
 *  flat (the hive kit) + fuel by grid distance.) The judge rules
 *  against the census truth built by censusPlacedColonies below.
 *  All rules live in game/hive-relocation.ts + game/world-grid.ts;
 *  this fn validates, applies, and persists. */
const relocateColonyFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(1).max(512),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const now = Date.now();
  const st = engine.advance(saves.games[saves.activeGameId], now);
  const colonies = await censusPlacedColonies(st);
  const v = validateHiveMove(st, { lat: data.lat, lon: data.lon }, now, { colonies });
  if (!v.ok || !v.cost) return { ok: false, error: v.error ?? "Relocation refused." };
  applyHiveMove(st, v.cost, { lat: data.lat, lon: data.lon }, now, DEFAULT_WORLD_SIZE, {
    freeFirstMove: v.freeFirstMove === true,
  });
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** FOUNDING PLACEMENT (Wave 5, Q1): a new colony's FIRST explicit
 *  placement — free, no kit, no cooldown — inside its founding grace,
 *  judged against the census truth (occupancy + edge only). After the
 *  grace, ground changes are relocations. The founding flow's map
 *  step calls this; the judge lives in game/hive-relocation.ts. */
const placeHomeColonyFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(1).max(512),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const colonies = await censusPlacedColonies(st);
    const v = validateFoundingPlacement(st, { lat: data.lat, lon: data.lon }, ctx.now, { colonies });
    if (!v.ok) return { ok: false, error: v.error ?? "Placement refused." };
    applyFoundingPlacement(st, { lat: data.lat, lon: data.lon }, ctx.now);
    return { ok: true, value: v.section ? `${v.section.col}x${v.section.row}` : undefined };
  }),
);

/** FOUNDING NEIGHBOURS (Part A fix, Nov 10 2026): the founding
 *  screen's read of the world it is founding INTO. The screen was
 *  born reading only the founder's own map (worldMap.known) — a
 *  fresh founder knows NOBODY, so the grid preview stood blind: held
 *  sections read empty (the server then refused picks the preview
 *  had blessed) and "the others around you" simply did not exist on
 *  the screen — the owner's device report. This read returns the
 *  census truth the placement judge itself rules against
 *  (censusPlacedColonies: name, section, public Trebuchet counts —
 *  presence-grade, the satellite-honesty set: no stores, no
 *  headcounts, no depots) plus the nearest foreign colonies to the
 *  founder's home section, distances read the SHORT way around the
 *  wrapped world. */
const foundingNeighboursFn = createServerFn({ method: "POST" }).validator(
  z.object({
token: z.string().min(1).max(512),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st) => {
    const colonies = await censusPlacedColonies(st);
    const home = homeSectionOf(st, DEFAULT_WORLD_SIZE);
    const neighbours = colonies
      .filter((c) => !c.own)
      .map((c) => ({
        id: c.id,
        ownerName: c.ownerName,
        section: c.section,
        distanceM: Math.round(sectionDistanceM(home, c.section)),
        allied: c.allied === true,
      }))
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 12);
    return { ok: true, value: { colonies, neighbours, home } };
  }),
);

/** HIVE TEMPLATE STAMP (Wave 5, Q5): a leader/officer stamps the
 *  band's formation advice onto the alliance record (or clears it
 *  with formationId ""). ADVICE ONLY — this fn cannot move, reserve,
 *  or refuse any placement; it writes one advisory record that rides
 *  the alliance's version convergence to every member's mirror. */
const stampHiveTemplateFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string().min(1).max(512),
    allianceId: z.string().min(1).max(64),
    formationId: z.string().max(32),
    anchorCol: z.number().int().min(0).max(100000),
    anchorRow: z.number().int().min(0).max(100000),
    rotation: z.number().int().min(0).max(3),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a || a.id !== data.allianceId) {
      return { ok: false, error: "Join a war band first to stamp its hive template." };
    }
    const r = stampHiveTemplate(
      a,
      ctx.colonyId,
      data.formationId === ""
        ? null
        : {
            formationId: data.formationId,
            anchor: { col: data.anchorCol, row: data.anchorRow },
            rotation: data.rotation,
          },
      ctx.now,
    );
    if (!r.ok) return { ok: false, error: r.error ?? "The stamp was refused." };
    const { syncAllianceTo } = await import("./war/alliances");
    syncAllianceTo(st, a);
    return { ok: true, value: data.formationId === "" ? "cleared" : "stamped" };
  }),
);

/** Muster troops AT a forward base (forward-base.md §4): the only production
 *  a beachhead has. Same linear queues, same costs — paid from the RAIDED
 *  stockpile. No home convoys, no alliance help, 500-cap. */
const musterForwardTroopsFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    serverId: z.string().min(1).max(64),
    type: z.string(),
    count: z.number().int().positive().max(500),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const now = Date.now();
  const st = engine.advance(saves.games[saves.activeGameId], now);
  if (!st.race) return { ok: false, error: "Found your colony first." };
  engine.ensureForwardBases(st, now);
  const base = st.forwardBases![data.serverId];
  if (!base) return { ok: false, error: "No forward base on that server." };
  const res = musterAtBase(base, data.type, data.count, now);
  if (!res.ok) return { ok: false, error: res.error ?? "Muster refused." };
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

/** Hire a deserter band on foreign soil (forward-base.md §5): the band must
 *  be in the SHARED pool for the base's server — starving a beachhead stocks
 *  your enemy's recruitment pool. Paid from raided supplies, 500-cap. */
const hireServerBandFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    serverId: z.string().min(1).max(64),
    bandId: z.string(),
  })
).handler(async ({ data }): Promise<GameResult> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const saves = await loadAccountSaves(accountId);
  if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
    return { ok: false, error: "Start a colony first." };
  }
  const now = Date.now();
  const st = engine.advance(saves.games[saves.activeGameId], now);
  if (!st.race) return { ok: false, error: "Found your colony first." };
  engine.ensureForwardBases(st, now);
  const base = st.forwardBases![data.serverId];
  if (!base) return { ok: false, error: "No forward base on that server." };
  const res = hireBandAtBase(base, st.serverBands!, data.bandId, now);
  if (!res.ok) return { ok: false, error: res.error ?? "Hire refused." };
  await saveAccountSaves(accountId, saves);
  return { ok: true, state: publicState(engine.advance(saves.games[saves.activeGameId], Date.now())), activeGameId: saves.activeGameId };
});

// ---------------------------------------------------------------------------
// ALLIANCES + RALLIES (design/alliances.md) — the war band's server surface.
// ---------------------------------------------------------------------------

/** Shared boilerplate: account → advanced colony → work → drain fx → persist.
 *  Serialized per account: no two requests interleave a load-modify-save. */
async function withColony(
  token: string,
  work: (
    st: GameState,
    ctx: { colonyId: string; colonyName: string; now: number },
  ) =>
    | { ok: true; value?: unknown }
    | { ok: false; error: string }
    | Promise<{ ok: true; value?: unknown } | { ok: false; error: string }>,
): Promise<GameResult> {
  const accountId = await accountForToken(token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  try {
    return await withAccountLock(accountId, async () => {
      const saves = await loadAccountSaves(accountId);
      // Hoist into a const: narrowing on `saves.activeGameId` doesn't cross
      // the request-scope closure below, so capture the proven value once.
      const activeGameId = saves?.activeGameId;
      if (!saves || !activeGameId || !saves.games[activeGameId]) {
        return { ok: false, error: "Start a colony first." };
      }
      // Register this account's saves on the request scope: cross-account
      // fx chains that come back here (A→B→A) resolve in-memory instead of
      // re-entering the lock we already hold.
      return await runWithAccountSaves(accountId, saves, async () => {
        const now = Date.now();
        const st = engine.advance(saves.games[activeGameId], now);
        if (!st.race) return { ok: false, error: "Found your colony first." };
        // The kitty's standing distribution rule evaluates on the same
        // lazy advance — a due run fires here, before the player's own
        // action, whether or not their leader is online.
        await maybeRunKittyDistribution(st, activeGameId, now);
        const res = await work(st, { colonyId: activeGameId, colonyName: st.playerName, now });
        if (!res.ok) return { ok: false, error: res.error };
        // Cross-account alliance effects queued by work (help ticks, guest
        // mirrors, casualty bills, lock releases) deliver through the outbox:
        // persist first, then deliver, then persist the cleared outbox.
        await commitOutbox(saves, accountId);
        const finalState = engine.advance(saves.games[activeGameId], Date.now());
        await attachEcology(finalState);
        // PHONE PUSH (push-outbox): both advances above may have
        // queued a strike warning or settlement. Drain + send here,
        // then persist the cleared outbox — commitOutbox's discipline
        // (persist, deliver, persist the clearing) applied to push.
        const flushedPushes = await flushPendingPushes(accountId, finalState, Date.now());
        if (flushedPushes.length > 0) {
          try { await saveAccountSaves(accountId, saves); } catch { /* the verb's answer still stands */ }
        }
        // The work's own payload rides home (space follow-ons, Nov 9
        // 2026): work functions have returned `value` (and beltUnloadFn
        // its `moved` receipt) since they were written, but this return
        // used to drop everything but ok/state — the payloads never
        // reached a client. Spreading res carries them at runtime;
        // the static type stays GameResult by design (each handler
        // that promises a payload annotates its own, beltUnloadFn's
        // pattern — do NOT add a `value?: unknown` field to
        // GameResult: the server-fn inference poisons on it, measured
        // Nov 9 2026 at +394 diagnostics). State and activeGameId
        // below still win, freshly advanced.
        return { ...res, ok: true, state: publicState(finalState), activeGameId };
      });
    });
  } catch (e) {
    if (e instanceof AccountBusyError) {
      return { ok: false, error: "The colony ledger is busy — try again in a moment." };
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
// THE TRADING POST (game/market.ts) — the player marketplace. Every op
// runs inside ONE market-file transaction (sweep → settle → op), and the
// colony's own state is ALWAYS persisted afterwards: the settle's grants
// and the op's escrow/debit live on it, and a refusal never discards a
// settlement that already landed in the file.
// ---------------------------------------------------------------------------

/** Settle whatever the Post owes this colony (getState hook). Quiet on
 *  failure — the sweep retries on the next touch, and every claim is
 *  idempotent, so a lost write here can never double-pay. */
async function maybeSettleMarket(accountId: string, st: GameState): Promise<void> {
  try {
    const now = Date.now();
    const summary = await transactMarket((file) => {
      sweepMarketFile(file, st.seasonId ?? "", now);
      // The one-time commodities-board population rides the first
      // market touch on the server (owner directive Nov 5 2026).
      seedMarketBoard(file, now);
      return settleMarket(st, file, now);
    });
    if (summary.proceedsEmbers > 0 || summary.delivered.length > 0 || summary.returned.length > 0) {
      await saveActiveState(accountId, st);
    }
  } catch (e) {
    console.warn("[market] settle sweep failed:", (e as Error)?.message || e);
  }
}

/** The daily check-in reward accrual (game/rewards.ts): the first
 *  play activity of a new UTC day accrues it, exactly once — the
 *  state is persisted only when this call actually paid. Quiet on
 *  failure, like the settle sweep: the day stamp means a retry can
 *  never double-pay. */
async function maybeAccrueCheckinReward(accountId: string, st: GameState): Promise<void> {
  try {
    // The scaler's supply reading: the server's market document is
    // the one economy-wide figure the game keeps (game/rewards.ts).
    let scale = 1;
    try {
      scale = rewardScaleForMarket(await loadMarket());
    } catch {
      scale = 1; // an unreadable market never blocks a check-in
    }
    if (accrueDailyCheckin(st, Date.now(), scale)) {
      await saveActiveState(accountId, st);
    }
  } catch (e) {
    console.warn("[rewards] check-in accrual failed:", (e as Error)?.message || e);
  }
}

/** The milestone-ladder sweep (game/milestones.ts): rungs crossed
 *  since the last touch pay into the unclaimed balance — exactly once
 *  by the claimed-rung stamps, so this quiet sweep can run on every
 *  load beside the check-in's. The state is persisted only when this
 *  call actually paid. Quiet on failure, like the check-in sweep. */
async function maybeSweepMilestoneLadders(accountId: string, st: GameState): Promise<void> {
  try {
    let scale = 1;
    try {
      scale = rewardScaleForMarket(await loadMarket());
    } catch {
      scale = 1; // an unreadable market never blocks a ladder
    }
    if (sweepMilestones(st, scale, Date.now()).length > 0) {
      await saveActiveState(accountId, st);
    }
  } catch (e) {
    console.warn("[rewards] milestone sweep failed:", (e as Error)?.message || e);
  }
}

type MarketResult = GameResult & { market?: MarketView };

async function marketTx(
  token: string,
  work: (st: GameState, file: MarketFile, now: number) => MarketOpResult,
): Promise<MarketResult> {
  const accountId = await accountForToken(token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  try {
    return await withAccountLock(accountId, async () => {
      const saves = await loadAccountSaves(accountId);
      const activeGameId = saves?.activeGameId;
      if (!saves || !activeGameId || !saves.games[activeGameId]) {
        return { ok: false, error: "Start a colony first." };
      }
      const now = Date.now();
      const st = engine.advance(saves.games[activeGameId], now);
      if (!st.race) return { ok: false, error: "Found your colony first." };
      let res: MarketOpResult = { ok: false, error: "The Post is closed." };
      let view: MarketView | undefined;
      await transactMarket((file) => {
        sweepMarketFile(file, st.seasonId ?? "", now);
        seedMarketBoard(file, now);
        settleMarket(st, file, now);
        // Arriving at the Post is play activity too: a first touch of
        // a new day accrues the check-in before the view is built, so
        // the counter always shows the true waiting balance. The
        // scaler reads THIS transaction's market file — the freshest
        // supply figure on the server.
        const rewardScale = rewardScaleForMarket(file);
        accrueDailyCheckin(st, now, rewardScale);
        // MILESTONE LADDERS: crossed rungs pay at the Post too — the
        // counter the rewards are claimed at shows the true balance.
        sweepMilestones(st, rewardScale, now);
        res = work(st, file, now);
        view = marketViewFor(st, file);
      });
      await saveAccountSaves(accountId, saves);
      const finalState = engine.advance(saves.games[activeGameId], Date.now());
      await attachEcology(finalState);
      return {
        ok: res.ok,
        error: res.ok ? undefined : res.error,
        state: publicState(finalState),
        activeGameId,
        market: view,
      };
    });
  } catch (e) {
    if (e instanceof AccountBusyError) {
      return { ok: false, error: "The colony ledger is busy — try again in a moment." };
    }
    throw e;
  }
}

/** Browse the shelf: sweeps + settles the caller, returns the view. */
const marketBrowseFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() }),
).handler(async ({ data }): Promise<MarketResult> =>
  marketTx(data.token, () => ({ ok: true })),
);

/** List an item: escrow out of the seller's stores into the Post. */
const marketListFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    eventId: z.string().min(1).max(80),
    kind: z.string().min(1).max(40),
    amount: z.number().int().min(1).max(1_000_000).optional(),
    sub: z.string().max(40).optional(),
    itemId: z.string().max(120).optional(),
    priceEmbers: z.number().int().min(1).max(100_000_000),
  }),
).handler(async ({ data }): Promise<MarketResult> =>
  marketTx(data.token, (st, file, now) =>
    listItem(st, file, {
      kind: data.kind,
      amount: data.amount,
      sub: data.sub,
      itemId: data.itemId,
      priceEmbers: data.priceEmbers,
    } satisfies ListRequest, data.eventId, now),
  ),
);

/** Buy a listing: Embers buyer→seller, item seller→buyer, atomically. */
const marketBuyFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    eventId: z.string().min(1).max(80),
    listingId: z.string().min(1).max(160),
  }),
).handler(async ({ data }): Promise<MarketResult> =>
  marketTx(data.token, (st, file, now) => buyListing(st, file, data.listingId, data.eventId, now)),
);

/** Pull your own listing down: the escrowed item comes home. */
const marketCancelFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    eventId: z.string().min(1).max(80),
    listingId: z.string().min(1).max(160),
  }),
).handler(async ({ data }): Promise<MarketResult> =>
  marketTx(data.token, (st, file, now) => cancelListing(st, file, data.listingId, data.eventId, now)),
);

/** Claim accrued reward Embers (game/rewards.ts) — at the Post, and
 *  only at the Post: the marketplace is the rewards counter. The
 *  claim moves the whole unclaimed balance into Ember stores inside
 *  the market transaction; claiming at zero (or twice) refuses with
 *  one plain line and moves nothing. */
const marketClaimRewardsFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() }),
).handler(async ({ data }): Promise<MarketResult> =>
  marketTx(data.token, (st) => {
    const { claimed } = claimRewards(st);
    if (claimed <= 0) {
      return { ok: false, error: "No reward Embers are waiting right now — milestones earn more, and a new day's check-in pays at this counter." };
    }
    return { ok: true };
  }),
);

/** Craft medpacks from supplies (game/medpacks.ts — Workshop channel).
 *  strength picks the denomination (owner Oct 27 2026): standard (25%)
 *  at 20 supplies, strong (50%) at exactly twice — 40. */
const craftMedpackFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    count: z.number().int().min(1).max(999),
    strength: z.enum(["standard", "strong"]).optional(),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st) => {
    const res = craftMedpacks(st, data.count, Date.now(), data.strength ?? "standard");
    if (!res.ok) return { ok: false, error: res.error ?? "The Workshop refused." };
    return { ok: true, value: `medpacks crafted: ${data.count}` };
  }),
);

/** Use a medpack: one wounded troop in the cohort stands whole — or,
 *  with heroId named, heal a hero who stands wounded (owner Oct 27
 *  2026: medpacks work on heroes; a DOWN hero refuses — the Fall owns
 *  his recovery, no pack resurrects). strength picks the pack spent. */
const useMedpackFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    cohortId: z.string().max(120).optional(),
    heroId: z.string().max(120).optional(),
    strength: z.enum(["standard", "strong"]).optional(),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st) => {
    if (data.heroId) {
      const res = useMedpackOnHero(st, data.heroId, data.strength ?? "standard");
      if (!res.ok) return { ok: false, error: res.error ?? "No wound to close." };
      return {
        ok: true,
        value: `medpack used on hero ${res.healedHeroId}: ${Math.round((res.heroHpFrom ?? 0) * 100)}% → ${Math.round((res.heroHpTo ?? 0) * 100)}%`,
      };
    }
    const res = useMedpack(st, data.cohortId, data.strength);
    if (!res.ok) return { ok: false, error: res.error ?? "No wound to close." };
    return { ok: true, value: `medpack used on ${res.healedCohortId}` };
  }),
);

/** THE FIELD PACK (owner, Nov 26 2026 — "the backpack is the
 *  player's hands"): the pack of record's doors. Load/unload move
 *  between colony stores and the pack (EVERYTHING LOADABLE — any
 *  flat resource); medpacks load from the colony stacks and are
 *  USED from the pack where you stand; modules stow into the
 *  pack, draw back to the racks (the undo door), and PLACE from
 *  the pack onto the hero/leader standing there — THE FIELD IS
 *  THE ROOM: the same equip judge the gear room answers to.
 *  FEED SUPPLIES (pack → depot) rides beachheadOrderFn's `feed`
 *  verb; pack → buggy is a ground-session verb (field-pack.ts). */
const fieldPackFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    verb: z.enum(["load", "unload", "loadMedpack", "unloadMedpack", "useMedpack", "stowModule", "drawModule", "placeModule", "kitSave", "kitApply", "kitDelete", "kitRename"]),
    /** BACKPACK PRESETS (owner Nov 26 2026): for the kit verbs, the
     *  kit's name (and its new name for kitRename). The book lives
     *  on the account record (state.packKits); the verbs judge
     *  whole in ground/pack-kits.ts. */
    kitName: z.string().min(1).max(40).optional(),
    kitNameTo: z.string().min(1).max(40).optional(),
    /** load/unload: a flat resource id ("supplies" or a pack good). */
    good: z.string().min(1).max(32).optional(),
    amount: z.number().int().min(0).max(1000000).optional(),
    strength: z.enum(["standard", "strong"]).optional(),
    cohortId: z.string().max(120).optional(),
    heroId: z.string().max(120).optional(),
    moduleId: z.string().min(1).max(120).optional(),
    bearer: loadoutBearerSchema.optional(),
    slot: z.enum(["module1", "module2"]).optional(),
  }),
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st) => {
    const pack = ensureFieldPack(st);
    const amount = data.amount ?? 0;
    if (data.verb === "load" || data.verb === "unload") {
      const good = data.good ?? "";
      const load = data.verb === "load";
      const moved =
        good === "supplies"
          ? load
            ? packLoadSupplies(pack, st.resources, amount)
            : packUnloadSupplies(pack, st.resources, amount)
          : (PACK_GOOD_IDS as readonly string[]).includes(good)
            ? load
              ? packLoadGood(pack, st.resources, good as PackGoodId, amount)
              : packUnloadGood(pack, st.resources, good as PackGoodId, amount)
            : -1;
      if (moved < 0) return { ok: false, error: "That doesn't load — name a resource the colony can hold." };
      if (moved <= 0) {
        return {
          ok: false,
          error: load
            ? `Nothing moved — home stores hold ${Math.max(0, Math.floor((st.resources as unknown as Record<string, number>)[good] ?? 0))} ${good}. NEED ${amount} · SHORT ${amount}.`
            : `Nothing moved — the pack carries no ${good} to put back.`,
        };
      }
      return { ok: true, value: `${load ? "loaded" : "unloaded"} ${moved} ${good}` };
    }
    if (data.verb === "loadMedpack" || data.verb === "unloadMedpack") {
      const strength = data.strength ?? "standard";
      const key = strength === "strong" ? "medpacksStrong" : "medpacks";
      const count = Math.max(1, amount || 1);
      if (data.verb === "loadMedpack") {
        const held = Math.max(0, Math.floor(st[key] ?? 0));
        const moved = Math.min(count, held);
        if (moved <= 0) return { ok: false, error: `No ${strength} medpacks in the colony's stacks to load.` };
        st[key] = held - moved;
        packStowMedpack(pack, strength, moved);
        return { ok: true, value: `${moved} ${strength} medpack${moved === 1 ? "" : "s"} in the pack` };
      }
      let moved = 0;
      for (let i = 0; i < count; i++) if (packTakeMedpack(pack, strength)) moved++;
      if (moved <= 0) return { ok: false, error: `No ${strength} medpack in the pack to put back.` };
      st[key] = Math.max(0, Math.floor(st[key] ?? 0)) + moved;
      return { ok: true, value: `${moved} ${strength} medpack${moved === 1 ? "" : "s"} back in the stacks` };
    }
    if (data.verb === "useMedpack") {
      const res = usePackMedpack(st, pack, { cohortId: data.cohortId, heroId: data.heroId }, data.strength ?? "standard");
      if (!res.ok) return { ok: false, error: res.error ?? "No wound to close." };
      return { ok: true, value: res.healedHeroId ? `medpack used on hero ${res.healedHeroId}` : `medpack used on ${res.healedCohortId}` };
    }
    // BACKPACK PRESETS (owner Nov 26 2026): the preset family's pack
    // book — judged whole in ground/pack-kits.ts; the handler only
    // routes. A refusal's ledger folds into the error line spelled
    // out (NEED / HAVE / SHORT), the Supply Law's way.
    if (
      data.verb === "kitSave" ||
      data.verb === "kitApply" ||
      data.verb === "kitDelete" ||
      data.verb === "kitRename"
    ) {
      const change: PackKitChange =
        data.verb === "kitSave"
          ? { type: "save-kit", name: data.kitName ?? "" }
          : data.verb === "kitApply"
            ? { type: "apply-kit", name: data.kitName ?? "" }
            : data.verb === "kitDelete"
              ? { type: "delete-kit", name: data.kitName ?? "" }
              : { type: "rename-kit", name: data.kitName ?? "", to: data.kitNameTo ?? "" };
      const res = applyPackKitChange(st, change, Date.now());
      if (!res.ok) {
        const lines = (res.ledger ?? [])
          .map((l) => `${l.label} — NEED ${l.need} · HAVE ${l.have} · SHORT ${l.short}`)
          .join("; ");
        return { ok: false, error: lines ? `${res.error} ${lines}.` : res.error };
      }
      if (res.note) engine.log(st, `🎒 ${res.note}`);
      return { ok: true, value: res.note };
    }
    // ---- modules ride in the pack ----
    const item = (st.modules ?? []).find((i) => i.id === data.moduleId);
    if (!item) return { ok: false, error: "That module isn't in the colony's racks." };
    if (data.verb === "stowModule") {
      if (item.equippedBy) return { ok: false, error: "That module is worn — take it off before it rides in the pack." };
      if (item.listedId) return { ok: false, error: "That module is listed on the market — delist it first." };
      if (item.location !== "cradle") return { ok: false, error: "Only a module on the racks can be stowed in the pack." };
      if (!packStowModule(pack, item.id)) return { ok: false, error: "That module already rides in the pack." };
      item.location = "field";
      item.locationSince = Date.now();
      return { ok: true, value: `${item.name} rides in the pack` };
    }
    if (!packCarriesModule(pack, item.id)) return { ok: false, error: "That module doesn't ride in your pack." };
    if (data.verb === "drawModule") {
      if (item.equippedBy) return { ok: false, error: "That module is worn — take it off before drawing it from the pack." };
      packDrawModule(pack, item.id);
      item.location = "cradle";
      item.locationSince = Date.now();
      return { ok: true, value: `${item.name} back on the racks` };
    }
    // placeModule — THE FIELD IS THE ROOM: equip from the pack,
    // where the bearer stands, through the room's own judge.
    if (!data.bearer || !data.slot) return { ok: false, error: "Name who wears it and which slot." };
    const res = engine.equipModuleItem(st, item.id, data.bearer, data.slot, Date.now(), { carriedInPack: true });
    if (!res.ok) return { ok: false, error: res.error ?? "The fitting refused." };
    packDrawModule(pack, item.id);
    return { ok: true, value: `${item.name} fitted from the pack` };
  }),
);

/**
 * Run a mutation against an alliance's canonical record — the copy on the
 * founder's account. Reads the local mirror for the founder id; falls back
 * to the directory when the caller holds no mirror yet (applicants).
 * Foreign accounts go through the lock/load/save seam (their outbox drains
 * inside the transact); same-account targets resolve in-memory on the
 * request scope and drain with the outer outbox.
 */
async function canonicalAllianceTx<T>(
  st: GameState,
  allianceId: string,
  fn: (fst: GameState) => T | Promise<T>,
): Promise<T | { ok: false; error: string }> {
  const mirror = allianceById(st, allianceId);
  let founderId = mirror?.founderId ?? null;
  if (!founderId) {
    const entry = (await scanAllianceDirectory()).find((e) => e.id === allianceId);
    founderId = entry?.founderId ?? null;
  }
  if (!founderId) return { ok: false, error: "That alliance doesn't exist." };
  try {
    return await transactColony(founderId, fn);
  } catch (e) {
    if (e instanceof ColonyNotFoundError) return { ok: false, error: "That alliance doesn't exist." };
    throw e;
  }
}

/** Same idea for rallies: the canonical record lives on the caller's account. */
async function canonicalRallyTx<T>(
  st: GameState,
  rallyId: string,
  fn: (fst: GameState) => T | Promise<T>,
): Promise<T | { ok: false; error: string }> {
  const mirror = rallyOf(st, rallyId);
  if (!mirror) return { ok: false, error: "That rally doesn't exist." };
  try {
    return await transactColony(mirror.callerId, fn);
  } catch (e) {
    if (e instanceof ColonyNotFoundError) return { ok: false, error: "That rally doesn't exist." };
    throw e;
  }
}

const allianceCreateFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    name: z.string().min(3).max(40),
    banner: z.string().max(8).optional(),
    motto: z.string().max(120).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) =>
    createAlliance(
      st,
      { id: ctx.colonyId, name: ctx.colonyName },
      { name: data.name, banner: data.banner, motto: data.motto },
      ctx.now,
    ),
  ),
);

const allianceApplyFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    // "One flag at a time" is judged against the APPLICANT's own state.
    // The canonical tx below runs on the founder's save, whose roster can
    // hold a stale membership (e.g. after the applicant's save was reseeded)
    // — that must not block a fresh join (2026-10-04).
    if (allianceOf(st, ctx.colonyId))
      return { ok: false as const, error: "One flag at a time — leave your current alliance first." };
    const result = await canonicalAllianceTx(st, data.allianceId, (fst) =>
      applyToAlliance(fst, data.allianceId, { id: ctx.colonyId, name: ctx.colonyName }, ctx.now),
    );
    // Open-policy join grants instant membership — send welcome mail to the joiner.
    // (For "apply" policy, this just creates an application; no mail yet.)
    if (result && typeof result === "object" && "ok" in result && result.ok) {
      const policy = allianceById(st, data.allianceId)?.joinPolicy ?? "apply";
      if (policy === "open") {
        try {
          const allianceName = allianceById(st, data.allianceId)?.name ?? "the war band";
          await transactColony(ctx.colonyId, (mst) => {
            sendMail(mst, {
              from: "alliance",
              fromName: allianceName,
              subject: `Welcome to ${allianceName}`,
              body: `You've joined the war band "${allianceName}". Watch your mailbox for rally calls, help requests, and war-band announcements. Fight well.`,
              category: "alliance",
              sentAt: ctx.now,
              goTo: { tab: "alliance", label: "Open war band" },
            });
            return { ok: true as const, value: undefined };
          });
        } catch {
          // Mail delivery failure shouldn't fail the join.
        }
      }
    }
    return result;
  }),
);

const allianceInviteFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    allianceId: z.string(),
    targetId: z.string(),
    targetName: z.string().min(1).max(60),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalAllianceTx(st, data.allianceId, (fst) =>
      inviteToAlliance(fst, data.allianceId, ctx.colonyId, { id: data.targetId, name: data.targetName }, ctx.now),
    ),
  ),
);

const allianceAnswerFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    allianceId: z.string(),
    colonyId: z.string(),
    accept: z.boolean(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const result = await canonicalAllianceTx(st, data.allianceId, (fst) =>
      data.accept
        ? acceptMembership(fst, data.allianceId, ctx.colonyId, data.colonyId, ctx.now)
        : declineMembership(fst, data.allianceId, ctx.colonyId, data.colonyId),
    );
    // Welcome mail goes to the NEW MEMBER's mailbox (not the founder's).
    // Done via a separate transaction on the member's colony.
    if (data.accept && result && typeof result === "object" && "ok" in result && result.ok) {
      try {
        const allianceName = allianceById(st, data.allianceId)?.name ?? "the war band";
        await transactColony(data.colonyId, (mst) => {
          sendMail(mst, {
            from: "alliance",
            fromName: allianceName,
            subject: `Welcome to ${allianceName}`,
            body: `You've joined the war band "${allianceName}". Watch your mailbox for rally calls, help requests, and war-band announcements. Fight well.`,
            category: "alliance",
            sentAt: ctx.now,
            goTo: { tab: "alliance", label: "Open war band" },
          });
          return { ok: true as const, value: undefined };
        });
      } catch {
        // Mail delivery failure shouldn't fail the membership acceptance.
      }
    }
    return result;
  }),
);

const allianceLeaveFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a) return { ok: false, error: "You're not in an alliance." };
    const allianceId = a.id;
    const founderId = a.founderId;
    const members = a.members.map((m) => m.colonyId);
    // 1. Our troops, our save: rally pledges return, own rallies cancel,
    //    reinforcements recall, mirrors drop.
    departRalliesFor(st, ctx.colonyId, allianceId, members);
    leaveAllianceLocal(st, ctx.colonyId);
    removeAllianceMirror(st, allianceId);
    // 2. The canonical member roll lives on the founder's account.
    try {
      const res = await transactColony(founderId, (fst) =>
        removeAllianceMemberRecord(fst, allianceId, ctx.colonyId, { why: "left", at: ctx.now }),
      );
      if (!res.ok) return res;
    } catch (e) {
      if (e instanceof ColonyNotFoundError) return { ok: false, error: "That alliance doesn't exist." };
      throw e;
    }
    return { ok: true, value: undefined };
  }),
);

const allianceKickFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), targetId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalAllianceTx(st, data.allianceId, (fst) =>
      kickMember(fst, data.allianceId, ctx.colonyId, data.targetId, ctx.now),
    ),
  ),
);

const alliancePromoteFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), targetId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalAllianceTx(st, data.allianceId, (fst) =>
      promoteMember(fst, data.allianceId, ctx.colonyId, data.targetId),
    ),
  ),
);

const allianceDemoteFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), targetId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalAllianceTx(st, data.allianceId, (fst) =>
      demoteMember(fst, data.allianceId, ctx.colonyId, data.targetId),
    ),
  ),
);

const allianceTransferFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string(), targetId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalAllianceTx(st, data.allianceId, (fst) =>
      transferLeadership(fst, data.allianceId, ctx.colonyId, data.targetId),
    ),
  ),
);

const allianceDisbandFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), allianceId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const res = await canonicalAllianceTx(st, data.allianceId, (fst) =>
      disbandAlliance(fst, data.allianceId, ctx.colonyId),
    );
    // Our own mirrors drop too — the depart-alliance fx covers troops, but
    // the local alliance/rally mirrors are ours to forget.
    if (res.ok) {
      const a = allianceOf(st, ctx.colonyId);
      const members = a && a.id === data.allianceId ? a.members.map((m) => m.colonyId) : [];
      departRalliesFor(st, ctx.colonyId, data.allianceId, members);
      removeAllianceMirror(st, data.allianceId);
    }
    return res;
  }),
);

const rallyCreateFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    name: z.string().min(3).max(60),
    targetKind: z.enum(["chorus-site", "forward-base", "defense-point"]),
    targetLabel: z.string().min(1).max(80),
    zoneId: z.string().min(1).max(64),
    launchAt: z.number().int().positive(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a) return { ok: false, error: "Join an alliance before calling rallies." };
    return createRally(
      st,
      { id: ctx.colonyId, name: ctx.colonyName },
      a.id,
      {
        name: data.name,
        target: { kind: data.targetKind, label: data.targetLabel, zoneId: data.zoneId },
        launchAt: data.launchAt,
      },
      ctx.now,
    );
  }),
);

const rallyPledgeFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    rallyId: z.string(),
    troops: z.number().int().min(0).max(100000),
    heroes: z.array(battleHeroSchema).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const r = rallyOf(st, data.rallyId);
    if (!r) return { ok: false, error: "That rally doesn't exist." };
    const heroes = (data.heroes ?? []) as unknown as BattleHeroSnapshot[];
    // LOADOUT, server-authoritative: re-resolve each pledged hero's worn gear
    // from OUR loadout state — the client's equipped block is never trusted.
    restampHeroLoadout(st, heroes);
    // Our troops, our save: lock them here.
    const locked = lockPledgeLocal(
      st, r,
      { id: ctx.colonyId, name: ctx.colonyName },
      data.troops, heroes, ctx.now,
    );
    if (!locked.ok) return locked;
    if (r.callerId === ctx.colonyId) {
      // We hold the canonical record — mirror it straight in.
      const a = allianceOf(st, ctx.colonyId);
      const rec = addRemotePledge(st, data.rallyId, locked.value, a ? rallyAudience(st, r) : []);
      if (!rec.ok) {
        // Unwind the local lock (same as the applier's unwind path).
        const roster = rosterForCommit(st, { kind: "home" });
        if (roster && locked.value.troops > 0) releaseWeight(roster, locked.value.troops);
        unlockRallyHeroes(st, data.rallyId, locked.value.heroes);
        return { ok: false, error: rec.error };
      }
    } else {
      // The caller's account holds the canonical record — the outbox carries
      // the locked pledge there; their sync fans it back to everyone.
      queueAllianceFx(st, {
        kind: "mirror-rally-pledge",
        colonyId: r.callerId,
        rallyId: r.id,
        pledge: locked.value,
        key: `pledge:${r.id}:${locked.value.id}`,
      });
    }
    return { ok: true, value: locked.value };
  }),
);

const rallyUnpledgeFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const r = rallyOf(st, data.rallyId);
    if (!r) return { ok: false, error: "That rally doesn't exist." };
    // Our lock, our save: release it here.
    const local = unpledgeLocal(st, data.rallyId, ctx.colonyId);
    if (!local.ok) return local;
    if (r.callerId === ctx.colonyId) {
      const a = allianceOf(st, ctx.colonyId);
      return removeRemotePledge(st, data.rallyId, ctx.colonyId, local.value.id, a ? rallyAudience(st, r) : []);
    }
    // Tell the canonical record.
    queueAllianceFx(st, {
      kind: "mirror-rally-unpledge",
      colonyId: r.callerId,
      rallyId: r.id,
      pledgerId: ctx.colonyId,
      pledgeId: local.value.id,
      key: `unpledge:${r.id}:${local.value.id}`,
    });
    return { ok: true, value: undefined };
  }),
);

const rallyPlanSchema = z.object({
  id: z.string(),
  maneuvers: z.array(z.object({
    id: z.string(),
    vector: z.enum(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]),
    enterAtMin: z.number().min(0).max(480),
    composition: z.record(z.string(), z.number().int().min(0)).optional(),
  })).min(1).max(4),
});

const rallyPlanFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string(), plan: rallyPlanSchema })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalRallyTx(st, data.rallyId, (fst) =>
      setRallyPlan(fst, data.rallyId, ctx.colonyId, {
        id: data.plan.id,
        maneuvers: data.plan.maneuvers.map((m) => ({
          id: m.id,
          vector: m.vector,
          enterAtMin: m.enterAtMin,
          composition: (m.composition ?? {}) as PlannedManeuver["composition"],
        })),
      }),
    ),
  ),
);

const rallyLaunchFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    rallyId: z.string(),
    /** THE REINFORCEMENT BIN (owner 2026-11-26): the launcher's
     *  supply toggle from the rally door. Absent = unstamped. */
    binSupply: z.boolean().optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalRallyTx(st, data.rallyId, (fst) => launchRally(fst, data.rallyId, ctx.colonyId, ctx.now, data.binSupply)),
  ),
);

const rallyCancelFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalRallyTx(st, data.rallyId, (fst) => cancelRally(fst, data.rallyId, ctx.colonyId)),
  ),
);

// ---- MUSTER RALLIES (owner, Nov 11 2026; game/war/rally-muster.ts) ----
// Hans's physical rally on the standing rally record. Places are
// resolved SERVER-side from the creator's own list (colony + named
// waypoints) — the client names an option, never coordinates.

function musterPointFrom(options: MusterPlaceOption[], optionId: string) {
  const o = options.find((x) => x.optionId === optionId);
  if (!o) return null;
  return { groundId: o.groundId, groundLabel: o.groundLabel, x: o.x, z: o.z, label: o.label };
}

const rallyMusterCreateFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    name: z.string().max(60).optional(),
    kind: z.enum(["standard", "beachhead"]),
    side: z.enum(["invader", "defender"]),
    capacity: z.number().int().min(2).max(50).optional(),
    musterOptionId: z.string().min(1).max(120),
    targetOptionId: z.string().min(1).max(120),
    launchAt: z.number().int().positive(),
    troops: z.number().int().min(0).max(100000),
    heroes: z.array(battleHeroSchema).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const a = allianceOf(st, ctx.colonyId);
    if (!a) return { ok: false, error: "Join an alliance before calling rallies." };
    const options = musterPlaceOptions(st, ctx.colonyName);
    const muster = musterPointFrom(options, data.musterOptionId);
    if (!muster) return { ok: false, error: "Pick the muster and the target from your places." };
    // CROSS-PLANET TARGETS (owner, Nov 12 2026): an "xw-" target
    // option names a target on another world; the descriptor and
    // the far-side landing point are derived from the creator's own
    // intel here — never taken from the client.
    let targetPoint = musterPointFrom(options, data.targetOptionId);
    let crossWorld: RallyCrossWorldTarget | undefined;
    if (data.targetOptionId.startsWith("xw-")) {
      const resolved = resolveCrossWorldTarget(st, data.targetOptionId);
      if ("error" in resolved) return { ok: false, error: resolved.error };
      targetPoint = resolved.targetPoint;
      crossWorld = resolved.crossWorld;
    }
    if (!targetPoint) return { ok: false, error: "Pick the muster and the target from your places." };
    const heroes = (data.heroes ?? []) as unknown as BattleHeroSnapshot[];
    restampHeroLoadout(st, heroes);
    return createMusterRally(
      st,
      { id: ctx.colonyId, name: ctx.colonyName },
      a.id,
      {
        name: data.name, kind: data.kind, side: data.side, capacity: data.capacity,
        muster, targetPoint, crossWorld, launchAt: data.launchAt, troops: data.troops, heroes,
      },
      ctx.now,
    );
  }),
);

const musterDeploymentSchema = z.object({
  source: z.enum(["personal", "doctrine"]),
  name: z.string().min(1).max(60),
  groups: z.array(z.object({
    type: z.string().min(1).max(24),
    count: z.number().int().min(0).max(100000),
    role: z.string().max(24).optional(),
    tier: z.number().int().min(0).max(99).optional(),
  })).max(24),
});

const rallyMusterJoinFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    rallyId: z.string(),
    troops: z.number().int().min(0).max(100000),
    heroes: z.array(battleHeroSchema).optional(),
    deployment: musterDeploymentSchema.optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const r = rallyOf(st, data.rallyId);
    if (!r?.muster) return { ok: false, error: "That rally doesn't exist." };
    const heroes = (data.heroes ?? []) as unknown as BattleHeroSnapshot[];
    restampHeroLoadout(st, heroes);
    const v = validateMusterJoin(st, data.rallyId, { id: ctx.colonyId, name: ctx.colonyName }, data.troops, heroes);
    if (!v.ok) return v;
    // Our troops, our save: lock them here (lockPledgeLocal re-judges
    // the garrison + hero locks; validateMusterJoin judged the seat).
    const locked = lockPledgeLocal(st, r, { id: ctx.colonyId, name: ctx.colonyName }, v.value.weight, v.value.heroList, ctx.now);
    if (!locked.ok) return locked;
    const deployment = sanitizeMusterDeployment(data.deployment);
    if (deployment) locked.value.deployment = deployment;
    if (r.callerId === ctx.colonyId) {
      const rec = addMusterPledge(st, data.rallyId, locked.value, rallyAudience(st, r));
      if (!rec.ok) {
        const roster = rosterForCommit(st, { kind: "home" });
        if (roster && locked.value.troops > 0) releaseWeight(roster, locked.value.troops);
        unlockRallyHeroes(st, data.rallyId, locked.value.heroes);
        return { ok: false, error: rec.error };
      }
    } else {
      queueAllianceFx(st, {
        kind: "muster-pledge",
        colonyId: r.callerId,
        rallyId: r.id,
        pledge: locked.value,
        key: `muster-pledge:${r.id}:${locked.value.id}`,
      });
    }
    return { ok: true, value: locked.value };
  }),
);

const rallyMusterRejoinFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string(), troops: z.number().int().min(0).max(100000), deployment: musterDeploymentSchema.optional() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) => {
    const r = rallyOf(st, data.rallyId);
    if (!r?.muster) return { ok: false, error: "That rally doesn't exist." };
    const v = validateMusterRejoin(st, data.rallyId, { id: ctx.colonyId, name: ctx.colonyName }, data.troops);
    if (!v.ok) return v;
    const locked = lockMusterRejoinLocal(st, r, { id: ctx.colonyId, name: ctx.colonyName }, data.troops, ctx.now);
    if (!locked.ok) return locked;
    const deployment = sanitizeMusterDeployment(data.deployment);
    if (deployment) locked.value.deployment = deployment;
    if (r.callerId === ctx.colonyId) {
      const rec = addMusterRejoin(st, data.rallyId, locked.value, rallyAudience(st, r), ctx.now);
      if (!rec.ok) {
        const roster = rosterForCommit(st, { kind: "home" });
        if (roster && locked.value.troops > 0) releaseWeight(roster, locked.value.troops);
        return { ok: false, error: rec.error };
      }
    } else {
      queueAllianceFx(st, {
        kind: "muster-pledge",
        colonyId: r.callerId,
        rallyId: r.id,
        pledge: locked.value,
        key: `muster-pledge:${r.id}:${locked.value.id}`,
      });
    }
    return { ok: true, value: locked.value };
  }),
);

const rallyMusterArriveFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => arriveMuster(st, data.rallyId, { id: ctx.colonyId }, ctx.now)),
);

const rallyMusterLeaveFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => leaveMuster(st, data.rallyId, ctx.colonyId, ctx.now)),
);

const rallyMusterKickFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string(), memberId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalRallyTx(st, data.rallyId, (fst) => kickMusterMember(fst, data.rallyId, ctx.colonyId, data.memberId, ctx.now)),
  ),
);

const rallyMusterDisbandFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalRallyTx(st, data.rallyId, (fst) => disbandMusterRally(fst, data.rallyId, ctx.colonyId, ctx.now)),
  ),
);

/** ALLIANCE LEADER OVERRIDE: force-close one of the alliance's muster
 *  rallies (its comms channel closes with it; members are noticed). */
const rallyMusterLeaderCloseFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), rallyId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, async (st, ctx) =>
    canonicalRallyTx(st, data.rallyId, (fst) =>
      leaderCloseMusterRally(fst, data.rallyId, ctx.colonyId, ctx.colonyName, ctx.now)),
  ),
);

/** Alliance directory: every war band flying a flag, so colonies can find
 *  one worth applying to. Public info only — no members, no applications. */
const allianceDirectoryFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string() })
).handler(async ({ data }): Promise<GameResult & { entries?: AllianceDirectoryEntry[] }> => {
  const accountId = await accountForToken(data.token);
  if (!accountId) return { ok: false, signedOut: true, error: "Not signed in." };
  const entries = await scanAllianceDirectory();
  return { ok: true, entries };
});

const helpTickFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    targetId: z.string(),
    targetName: z.string().min(1).max(60),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => {
    const r = giveHelp(
      st,
      { id: ctx.colonyId, name: ctx.colonyName, tier: engine.cradleTier(st) },
      { id: data.targetId, name: data.targetName },
      ctx.now,
    );
    return r.ok ? { ok: true as const, value: r.value.minutes } : r;
  }),
);

const reinforceSendFn = createServerFn({ method: "POST" }).validator(
  z.object({
    token: z.string(),
    toId: z.string(),
    toName: z.string().min(1).max(60),
    troops: z.number().int().min(0).max(100000),
    heroIds: z.array(z.string()).max(12).optional(),
    fobServerId: z.string().max(64).optional(),
  })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) =>
    sendReinforcement(
      st,
      { id: ctx.colonyId, name: ctx.colonyName },
      { id: data.toId, name: data.toName, fobServerId: data.fobServerId },
      data.troops,
      data.heroIds ?? [],
      ctx.now,
    ),
  ),
);

const reinforceRecallFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), reinforcementId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) => recallReinforcement(st, ctx.colonyId, data.reinforcementId)),
);

const reinforceDismissFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), reinforcementId: z.string() })
).handler(async ({ data }): Promise<GameResult> =>
  // Host-side: dismisses the guest mirror (the mirror shares the
  // reinforcement's id); the sender's lock releases through the seam.
  withColony(data.token, (st) => dismissReinforcement(st, data.reinforcementId)),
);

// Battle memorials: the victor carves one epitaph line (owner 2026-09-30).
// Locked forever once set — enforced in game/memorials.ts.
const setMemorialEpitaphFn = createServerFn({ method: "POST" }).validator(
  z.object({ token: z.string(), plaqueId: z.string(), epitaph: z.string().max(140) })
).handler(async ({ data }): Promise<GameResult> =>
  withColony(data.token, (st, ctx) =>
    engine.setMemorialEpitaph(st, data.plaqueId, data.epitaph, ctx.colonyName),
  ),
);

export {
  getState,
  getPushConfigFn,
  subscribePushFn,
  unsubscribePushFn,
  createGameFn,
  listGamesFn,
  switchGameFn,
  resetGameFn,
  deleteGameFn,
  trashAccountFn,
  cancelAccountDeletionFn,
  accountDeletionStatusFn,
  launchFn,
  studyFn,
  deployFn,
  purifyFn,
  craftFn,
  weaponBuildFn,
  turretPackBuildFn,
  extractorPackBuildFn,
  turretPackDeployFn,
  turretPackDeployAtFn,
  turretPackDeployGroundFn,
  turretPackDismantleFn,
  turretPackStockFn,
  supplyTurretDryFn,
  turretPackClearWreckFn,
  turretPackWreckFn,
  sectionTurretDeployFn,
  forwardBasePlantFn,
  forwardBaseShipFn,
  forwardBaseLaunchFn,
  forwardBaseBuildFn,
  forwardBaseAbandonFn,
  refinePlasmaFn,
  forgeRollFn,
  forgeMeltFn,
  relicDrawFn,
  relicRenameFn,
  equipForgeItemFn,
  unequipForgeItemFn,
  craftHeroGearFn,
  equipHeroGearFn,
  unequipHeroGearFn,
  beginResearchFn,
  officerCourseFn,
  queuesFn,
  crateVerbFn,
  recoveryVerbFn,
  groundCrateSnatchFn,
  diplomacyVerbFn,
  chooseRevelationFn,
  buildProbeFn,
  launchProbeFn,
  launchProbePairFn,
  collectProbeFn,
  startBuildingTierFn,
  startAllianceTierFn,
  claimHuskFn,
  shipSubColonySuppliesFn,
  subColonyTurretDeployFn,
  enterSiteFn,
  leaveSiteFn,
  siteStockPoolFn,
  siteHaulPoolFn,
  beltUnloadFn,
  beltLedgerFn,
  wormholeReadFn,
  wormholePassFn,
  wormholePocketSyncFn,
  salvageReadFn,
  workWreckFn,
  workFieldFn,
  scuttleShipFn,
  unloadSalvageFn,
  groundColoniesFn,
  beltLivesSyncFn,
  shipPositionPostFn,
  shipScanFn,
  victorSettleFn,
  victorRecallFn,
  victorExtractorPlantFn,
  victorExtractorCollectFn,
  victorExtractorUprootFn,
  productionSyncFn,
  productionRefineFn,
  productionStartFn,
  productionRepairFn,
  forgeTendFn,
  jumpShipFn,
  soloFlightFn,
  stagingPostPlantFn,
  stagingPostStockFn,
  stagingPostStrikeFn,
  sitePlantExtractorFn,
  siteLoadExtractorFn,
  siteServiceExtractorFn,
  siteFitExtractorFn,
  modifierFitFn,
  modifierUnfitFn,
  siteUprootExtractorFn,
  siteDeployTurretFn,
  siteDropTroopsFn,
  siteRecallTroopsFn,
  subColonyDrawOutFn,
  turretMoveFn,
  musterSubColonyTroopsFn,
  orderShipFn,
  contributeShipFn,
  donateShipyardFn,
  setTitheFn,
  contributeKittyFn,
  grantKittyFn,
  setKittyDistributionFn,
  setJoinPolicyFn,
  markMailReadFn,
  markAllMailReadFn,
  deleteMailFn,
  toggleMailSavedFn,
  claimCompensationFn,
  createRaidFn,
  createGleanFn,
  setRaidTargetFn,
  clearRaidTargetFn,
  assignRaidShipsFn,
  loadRaidTroopsFn,
  loadRaidSuppliesFn,
  loadRaidChipsetsFn,
  unloadRaidChipsetsFn,
  launchRaidFn,
  deployRaidFn,
  tacticalRoundFn,
  quickResolveTacticalFn,
  createFormationFn,
  assignFormationShipFn,
  removeFormationShipFn,
  loadFormationTroopsFn,
  unloadFormationTroopsFn,
  stageFormationSuppliesFn,
  unstageFormationSuppliesFn,
  deleteFormationFn,
  setFormationLockedFn,
  setFormationLeaderFn,
  deployFormationFn,
  saveFormationPlanFn,
  joinRaidFn,
  hireDesertersFn,
  dismissDesertersFn,
  acknowledgeRaidAlarmFn,
  allocateLeaderPointFn,
  chooseSpecializationFn,
  signupFn,
  loginFn,
  logoutFn,
  meFn,
  requestPasswordResetFn,
  accountEmailFn,
  setAccountEmailFn,
  getWalletFn,
  getContributionFn,
  getPlayerRecordFn,
  getRecordDirectoryFn,
  claimDailyRewardFn,
  claimHeroFn,
  claimHeroVouchFn,
  oracleAudienceFn,
  oracleDonateFn,
  oracleCleanseFn,
  oracleElevateFn,
  oracleRekindleFn,
  oracleRelinquishFn,
  oracleWorldStandingFn,
  assignFieldHeroFn,
  deferFieldAssignmentFn,
  applyVehicleFitFn,
  keeperAttendFn,
  vehicleMachinesSyncFn,
  presenceStandFn,
  waypointsSyncFn,
  squadLibrarySyncFn,
  shareCommandPhraseFn,
  retractCommandPhraseFn,
  unshareCommandPoolFn,
  getCommandFloorFn,
  presenceHeartbeatFn,
  presencePokesSeenFn,
  pokePlayerFn,
  machineRefuelFn,
  awardPilotXpFn,
  awardMechSeatXpFn,
  paintTargetFn,
  shipPaintFn,
  jamTargetFn,
  sweepFn,
  debriefActFn,
  applyTimeTokenFn,
  setTimeTokenLockFn,
  purchaseWithVotivesFn,
  equipCosmeticFn,
  unequipCosmeticFn,
  purchasePremiumPassFn,
  purchaseStoreOfferFn,
  applyXpPackFn,
  xsollaCheckoutFn,
  submitFeedbackFn,
  listMyFeedbackFn,
  dismissNoticeFn,
  battleIssueFn,
  battleRespondFn,
  battleScreenFn,
  battlePlanFn,
  arenaChallengeFn,
  arenaAcceptFn,
  arenaDeclineFn,
  arenaCancelFn,
  arenaLadderFn,
  arenaDirectoryFn,
  marketBrowseFn,
  marketListFn,
  marketBuyFn,
  marketCancelFn,
  marketClaimRewardsFn,
  craftMedpackFn,
  useMedpackFn,
  musterTroopsFn,
  hireMercenariesFn,
  warRoomSaveFormationFn,
  warRoomDeleteFormationFn,
  warRoomSetLockFn,
  renameSquadFn,
  setSquadCompositionFn,
  squadPresetFn,
  reinforcementBinFn,
  assignBarracksHeroFn,
  recordBarracksPracticeFn,
  assignSanctuaryKeeperFn,
  admitSanctuaryPatientsFn,
  startSanctuaryResearchFn,
  allianceSaveDoctrineFn,
  allianceDeleteDoctrineFn,
  allianceSetPermissionsFn,
  allianceSetAvatarFn,
  allianceGetAvatarFn,
  setMyAvatarFn,
  plantForwardBaseFn,
  beachheadOrderFn,
  fieldPackFn,
  relocateColonyFn,
  placeHomeColonyFn,
  foundingNeighboursFn,
  stampHiveTemplateFn,
  musterForwardTroopsFn,
  hireServerBandFn,
  allianceCreateFn,
  allianceApplyFn,
  allianceInviteFn,
  allianceAnswerFn,
  allianceLeaveFn,
  allianceKickFn,
  alliancePromoteFn,
  allianceDemoteFn,
  allianceTransferFn,
  allianceDisbandFn,
  allianceDirectoryFn,
  rallyCreateFn,
  rallyPledgeFn,
  rallyUnpledgeFn,
  rallyPlanFn,
  rallyLaunchFn,
  rallyCancelFn,
  rallyMusterCreateFn,
  rallyMusterJoinFn,
  rallyMusterRejoinFn,
  rallyMusterArriveFn,
  rallyMusterLeaveFn,
  rallyMusterKickFn,
  rallyMusterDisbandFn,
  rallyMusterLeaderCloseFn,
  helpTickFn,
  reinforceSendFn,
  reinforceRecallFn,
  reinforceDismissFn,
  setMemorialEpitaphFn,
  enterActOneFn,
  leaveActOneFn,
  // ---- chat + mail (slice A1) — their own module, the same zod-validated shape
  worldFeedFn,
  sendWorldFn,
  chatSyncFn,
};