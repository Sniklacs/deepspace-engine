import { useState, useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  getState, createGameFn, switchGameFn, resetGameFn, deleteGameFn, trashAccountFn,
  cancelAccountDeletionFn, accountDeletionStatusFn,
  launchFn, studyFn, deployFn, purifyFn, craftFn, beginResearchFn, officerCourseFn, queuesFn, crateVerbFn, chooseRevelationFn,
  buildProbeFn, launchProbeFn, launchProbePairFn, collectProbeFn,
  soloFlightFn,
  startBuildingTierFn,
  claimHuskFn,
  createRaidFn, createGleanFn, setRaidTargetFn, clearRaidTargetFn, assignRaidShipsFn, loadRaidTroopsFn, loadRaidSuppliesFn, loadRaidChipsetsFn, unloadRaidChipsetsFn, launchRaidFn, deployRaidFn, tacticalRoundFn, quickResolveTacticalFn, joinRaidFn, hireDesertersFn, dismissDesertersFn,
  acknowledgeRaidAlarmFn,
  rallyCreateFn,
  allocateLeaderPointFn, chooseSpecializationFn,
  signupFn, loginFn, logoutFn, meFn,
  presenceHeartbeatFn,
  requestPasswordResetFn, accountEmailFn, setAccountEmailFn,
  submitFeedbackFn, listMyFeedbackFn, dismissNoticeFn,
  weaponBuildFn, refinePlasmaFn,
  turretPackBuildFn,
  extractorPackBuildFn,
  productionSyncFn,
  forgeTendFn,
  productionRefineFn,
  productionStartFn,
  productionRepairFn,
  forgeRollFn, forgeMeltFn, relicDrawFn, relicRenameFn,
  equipForgeItemFn, unequipForgeItemFn,
  modifierFitFn, modifierUnfitFn,
  craftHeroGearFn, equipHeroGearFn, unequipHeroGearFn,
  assignFieldHeroFn, deferFieldAssignmentFn,
  applyVehicleFitFn, keeperAttendFn, machineRefuelFn, recoveryVerbFn, unloadSalvageFn,
  claimDailyRewardFn,
  claimHeroFn, claimHeroVouchFn,
  musterTroopsFn,
  renameSquadFn,
  setSquadCompositionFn,
  assignBarracksHeroFn,
  saveFormationPlanFn,
  createFormationFn,
  loadFormationTroopsFn,
  unloadFormationTroopsFn,
  deleteFormationFn,
  setFormationLockedFn,
  setFormationLeaderFn,
  squadLibrarySyncFn,
  beachheadOrderFn,
  waypointsSyncFn,
  forwardBaseShipFn,
  forwardBaseLaunchFn,
  recordBarracksPracticeFn,
  assignSanctuaryKeeperFn,
  admitSanctuaryPatientsFn,
  startSanctuaryResearchFn,
  marketBrowseFn,
  marketListFn,
  marketBuyFn,
  marketCancelFn,
  marketClaimRewardsFn,
  craftMedpackFn,
  useMedpackFn,
  applyTimeTokenFn,
  setTimeTokenLockFn,
  applyXpPackFn,
  leaveActOneFn,
  setMemorialEpitaphFn,
  relocateColonyFn,
} from "../game/api";
import type { GameSummary } from "../game/api";
import { goThereFnArgs } from "../components/GoThereDoor";
// THE BOUNDED WAIT (game/checkout-timeout.ts): the storefront's buy
// paths ride it since Nov 9; the Trading Post's buy rides it too
// (small wires, Nov 9 2026) — see the onBuy call site below.
import { isCheckoutTimeout, withCheckoutTimeout } from "../game/checkout-timeout";
import { restoreSession } from "../game/session-restore";
import { passwordIssues, type PasswordIssue } from "../game/password-policy";
import { noteFullscreenUserOff } from "../game/fullscreen";
import { subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot } from "../game/ground-mode";
import { closeWindow, noteShellSurface, openWindow } from "../game/windows/window-store";
import { helpDestination } from "../game/help-guide";
import {
  arriveHelp,
  clearHelpArrival,
  endHelpWalk,
  getHelpGuideState,
  retireHelpOffer,
  subscribeHelpBack,
  subscribeHelpCourse,
  subscribeHelpGo,
} from "../game/help-guide-store";
import {
  registerSettingsDoorHost,
  requestSettingsOpen,
  settingsOpenRequestsSnapshot,
  subscribeSettingsDoor,
} from "../game/settings-door";
import {
  notifAskResolved,
  requestNotificationPermission,
  resolveNotifAsk,
  showGameNotification,
  subscribePush,
  syncPushSubscription,
} from "../game/pwa/notifications";
import { RACES, UNBOUND_LEGEND, getRace } from "../game/races";
import FoundingPlacement from "../components/FoundingPlacement";
import PortalPlayGate from "../components/PortalPlayGate";
import { IS_PORTAL_BUILD } from "../game/site-origin";
import { foundingPlacementAvailable, foundingStepStands } from "../game/hive-relocation";
import {
  FOUNDING_WAIT_IDLE,
  foundingWaitCanRetry,
  foundingWaitIsOpen,
  foundingWaitLine,
  foundingWaitReducer,
  newFoundingKey,
  type FoundingWaitEvent,
  type FoundingWaitState,
} from "../game/founding-wait";
import TutorialHost from "../components/tutorial/TutorialHost";
import DoorBattle from "../components/tutorial/DoorBattle";
import AdjutantAppointment from "../components/tutorial/AdjutantAppointment";
import { ADJUTANT_FIELD, playerAdjutant } from "../game/adjutant";
import { setPlayerAdjutantFromState } from "../components/usePlayerAdjutant";
import { BuildingTierCard } from "../components/BuildingTierCard";
import { NowNextTable } from "../components/NowNext";
import type { NowNextRow } from "../game/now-next";
import type { ColonyBuildingId } from "../game/building-tiers";
import { noteTutEvent } from "../game/tutorial/framework";
import { openLearn, requestPrologueReplay, resetPrologueSessionServe, startTutorialAct, useTutorial } from "../game/tutorial/ui-store";
import { openGameHall } from "../game/competitions-ui-store";
import { requestWarRoomOpen } from "../game/war-room-ui-store";

/** WAR ROOM DOORS (owner's locked room, Oct 24 2026): every door
 *  outside the Arena files the open request and lands on the Arena
 *  tab, whose panel hosts the one room and consumes the request. */
const goToWarRoom = (switchTab: (t: "arena") => void) => {
  requestWarRoomOpen();
  switchTab("arena");
};
import { crewFromHeroes } from "../game/war/battle-scene-ui-store";
import { requestBattleEntry } from "../game/battle-entry";
import {
  assignedEscortId,
  escortCandidates,
  escortIdleCandidates,
  escortSeasoningSummary,
  fieldAssignmentDeferred,
  type EscortFieldId,
} from "../game/escort";
import { WORLD_CONFIG_PUBLIC, worldAllowedRaces, worldLockPlain } from "../game/world-config";
import { DOMAINS, getZone } from "../game/zones";
import { lifeFor, slotIdOf, snapshotCurrentZones, snapshotGhosts, snapshotZoneById } from "../game/living-sites";
import { engineHelpers, benchShortItems } from "../game/client-utils";
import { Bdi } from "../components/ui/Bdi";
import { fmtDuration, formatTime } from "../game/i18n/format";
// The domain-label convention the Cradle already uses (slot-label.ts): the
// catalogue key wins, the data table's English is only the fallback. The
// DOMAINS table itself is never edited — i18n §10 asserts it stays
// catalogue-identical.
import { domainDescription } from "../game/i18n";
import {
  DEEP, isDeepZone, hazmatPerScientist, deepSiteSuitNeed,
  requiredGear, convoyNeeds,
  hasStepOutGear,
} from "../game/engine";
import type { CraftKind } from "../game/engine";
import { hazmatInRacks } from "../game/vehicle-loadouts";
import CommitSuppliesButton, { useCommitFlow, CommitShortageModal, type CommitFlowHandlers } from "../components/commit-supplies";
import WorkshopShelf from "../components/WorkshopShelf";
import SiteYieldLine from "../components/SiteYieldLine";
import SiteArt from "../components/SiteArt";
import { siteArtSpec } from "../game/site-art";
import SiteStabilityRead from "../components/SiteStabilityRead";
import CircuitDetailsButton from "../components/CircuitDetailsButton";
import { siteYieldLines } from "../game/site-yields";
import RaceStats from "../components/RaceStats";
import {
  raceFamilies, ARMORY_FAMILY_TECH, weaponStats, weaponCost, weaponTimeMs, modelName, STAT_LABELS,
  ARMORY_CONFIG, ARMORY_BUILD_SLOTS, tierWord, TIER_LANGUAGES,
} from "../game/armory";
import { ARMORY_TREE } from "../game/research";
import { sound } from "../game/sound";
import { voiceEngine } from "../game/voice/voice-engine";
import { Tooltip } from "../components/Tooltip";
import { StorefrontOverlay } from "../components/StorefrontOverlay";
import {
  clearPurchaseIntent,
  readPurchaseIntent,
  walletSignature,
  type PurchaseIntent,
} from "../game/payments/purchase-intent";
import { Sheet, SheetHeader } from "../components/Sheet";
import AppShell from "../components/shell/AppShell";
import CradleSheet from "../components/shell/CradleSheet";
import MaterialSheet, { MaterialTag } from "../components/MaterialSheet";
import { openMaterialSheet, type MaterialSheetId } from "../game/material-sheet";
import SettingsSheet from "../components/shell/SettingsSheet";
import MailboxSheet from "../components/Mailbox";
import OracleHallOverlay from "../components/OracleHallOverlay";
import RaidAlarmOverlay from "../components/RaidAlarmOverlay";
import { DebriefWindow } from "../components/DebriefWindow";

import { configureChat, openChat, startThread } from "../game/chat/chat-store";
import { configureVoice } from "../game/voice-chat/voice-store";
import { deviceSnapshot } from "../game/i18n/device";
import { configureChatMembers } from "../game/chat/chat-members";
import { useT, useLang } from "../components/i18n/I18n";
import { navBadges } from "../game/nav-badges";
import { consumeOriginBack, hasOriginBack, originBackTarget, recordOrigin } from "../game/nav-origin";
import type { Tab } from "../game/nav-slots";
import { allianceOf } from "../game/war/alliances";
import { openRallies } from "../game/war/rallies";
import CradleScreen from "../components/screens/CradleScreen";
import HeroesHallScreen from "../components/screens/HeroesHallScreen";
import CradlePlate from "../components/CradlePlate";
import PageBanner from "../components/PageBanner";
import { Icon } from "../components/icons";
import StarMap from "../components/StarMap";
import { KNOWN_SERVERS, type KnownServer } from "../game/servers";
import { buildDoorArrivalUrl, clearDoorStash, readDoorStash } from "../game/door-stash";
import { ForgedRack } from "../components/ForgeViews";
import TurretPackBench from "../components/TurretPackBench";
import ProductionBench from "../components/ProductionBench";
import { JournalButton } from "../components/JournalButton";
import { CircuitPage } from "../components/CircuitPage";
import ArrivalPage from "../components/ArrivalPage";
import WorldMapView from "../components/WorldMapView";
import type { GlobeFocusTarget } from "../components/WorldGlobe";
import { requestGlobeFocus, subscribeGlobeFocus, takeGlobeFocus } from "../game/globe-focus-store";
import { feedCallInFormations, subscribeFormationCallIn } from "../game/formation-callin-store";
import { formationShortages, formationTroopsByType } from "../game/formations";
import { pushCommsLine } from "../game/comms-store";
import { label, type TroopType } from "../game/war/troops";
import { subscribeRallyEntry, takeRallyEntry } from "../game/rally-entry";
import { chorusHeartGlobePosition, siteTier, worldSiteGlobePosition } from "../game/globe-layers";
import BattlesTab from "../components/BattlesTab";
import BeachheadPage from "../components/BeachheadPage";
import CampStage from "../components/CampStage";
import CommandCenterRoom from "../components/rooms/CommandCenterRoom";
import BarracksRoom from "../components/rooms/BarracksRoom";
import ForgeRoom from "../components/rooms/ForgeRoom";
import ShipyardRoom from "../components/rooms/ShipyardRoom";
import BuggyCockpitRoom from "../components/rooms/BuggyCockpitRoom";
import ShipCockpitRoom from "../components/rooms/ShipCockpitRoom";
import ProvingGroundRoom from "../components/rooms/ProvingGroundRoom";
import FormationRoom from "../components/rooms/FormationRoom";
import RadarRoom from "../components/rooms/RadarRoom";
// SATELLITE FOLD (Nov 23 2026): the Satellite Room's destination is
// retired — the whole satellite operation lives in Operations now
// (rooms/OperationsRoom.tsx). The SatelliteRoom file is deleted.
import BeachheadRoom from "../components/rooms/BeachheadRoom";
import StageBoundary from "../components/StageBoundary";
import OperationsRoom from "../components/rooms/OperationsRoom";
import ReturnToAvatar from "../components/ReturnToAvatar";
import TransitLine from "../components/TransitLine";
import { consumeReturnRequest, subscribeReturnRequests, returnRequestSnapshot, requestReturnToAvatar } from "../game/presence-return";
import { boardRequestSnapshot, consumeBoardRequest, requestBoarding, subscribeBoardRequests, type BoardMachine } from "../game/board-request";
import { subscribeCrossingReturns, crossingReturnSnapshot } from "../game/crossing-return";
import { globeViewStore } from "../game/globe-view-store";
import { homeGroundOf } from "../game/home-ground";
import { SITE_GROUND_PREFIX, siteGroundId } from "../game/site-ground";
import RiskModal from "../components/RiskModal";
import ArenaPanel from "../components/ArenaPanel";
import AllianceTab from "../components/AllianceTab";
import LoadoutTab from "../components/LoadoutTab";
import FormationsTab from "../components/FormationsTab";
import TroopsTab from "../components/TroopsTab";
import SanctuaryTab from "../components/SanctuaryTab";
import TradingPostTab from "../components/TradingPostTab";
import type { MarketView } from "../game/market";
import { HeroCard, weaponThumbUrl } from "../components/HeroCard";
import { diffResolvedEventsT, type ReportEvent } from "../game/report-events";
import { planAnnouncement } from "../game/announce";
import { rewardDingDue } from "../game/reward-presence";
import { waitingRewardCount } from "../game/rewards";
import {
  browserCompletionStorage,
  completionSnapshotOf,
  loadCompletionRecord,
  saveCompletionRecord,
} from "../game/completion-snapshot";
import { tip, tipT, RESOURCE_TIPS, DOMAIN_TIPS, EXPEDITION_TIPS, LAB_TIPS, OWNER_TIPS, ARMORY_TIPS } from "../game/tooltips";
import type { GameState, RaceId, DomainId, Zone, FeedbackRecord, FeedbackCategory, FeedbackSeverity } from "../game/types";
import { timeTokenRefusalText } from "../components/screens/CradleScreen";
import { ResearchTreeView, LeadersView } from "../components/ResearchViews";
import { ProgressBar, useSecondTick } from "../components/ProgressBar";
import { BTN_PRIMARY, BTN_PRIMARY_CYAN, BTN_SECONDARY, BTN_TAB } from "../components/ui/button-classes";

export const Route = createFileRoute("/play")({
  component: PlayRoute,
});

/**
 * THE HUB GATE (Nov 12 2026 portal rebuild): on the portal build this
 * route serves the gate, never the game — the hub founds no colonies and
 * holds no saves. World builds render PlayPage exactly as before.
 */
function PlayRoute() {
  if (IS_PORTAL_BUILD) return <PortalPlayGate />;
  return <PlayPage />;
}

// Nav consolidation (Rung 1a, spec §E): 7 -> 5, plus the conditional war slot
// (game-ui-shell-spec A1). The `Tab` union now comes from the shell's own slot
// table (game/nav-slots.ts) so no screen can be orphaned from the nav.

const TOKEN_KEY = "deepspace_session_token";

function readToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function storeToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore */ }
}

function PlayPage() {
  const t = useT();
  const [token, setToken] = useState<string | null>(null);
  // null = still checking a persisted session; false = signed out; true = signed in
  const [signedIn, setSignedIn] = useState<boolean | null>(false);
  // LOAD-STABILITY (Nov 22 2026): the boot restore's third ending. The
  // world could not be reached at all — the session is NOT over (the
  // token stays on the device) and the waking surface owes the player a
  // retry door instead of the auth form. restoreNonce re-runs the
  // restore effect on demand (the door, the `online` event, a return to
  // the foreground).
  const [restoreUnreachable, setRestoreUnreachable] = useState(false);
  const [restoreNonce, setRestoreNonce] = useState(0);
  // HYDRATION (flow red E, 2026-10-22): the persisted token is read in a
  // mount effect, NEVER during the first render. The server has no
  // localStorage, so it renders the signed-out screen; a client whose
  // initial useState read the token rendered "Waking the Cradle…"
  // instead — a root text mismatch that threw React #418 on EVERY
  // reload with a live session (the flow crew counted two per run: its
  // 6.4 and 7.3 reloads). Born signed-out like the server, the first
  // client render matches; this effect then raises the checking state
  // and the restore effect below takes over.
  useEffect(() => {
    const persisted = readToken();
    if (persisted) {
      setToken(persisted);
      setSignedIn(null);
    }
  }, []);
  const [state, setState] = useState<GameState | null>(null);
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [gamesOpen, setGamesOpen] = useState(false);
  // FOUNDING PLACEMENT (Wave 5 wiring, Nov 9 2026): the gameId founded
  // in THIS session whose free founding placement still stands. Set
  // only by a successful create below — a session that merely signs
  // in to an existing colony never sees the step (existing foundings
  // are untouched), and the step itself stands only while the
  // colony's grace + unplaced state hold (foundingPlacementAvailable).
  const [foundingStepFor, setFoundingStepFor] = useState<string | null>(null);
  // THE FOUNDING DOOR, REPAIRED (Part A fix, Nov 10 2026): the
  // session flag above dies with any reload — and with it died the
  // founder's only road back to the placement choice (the owner's
  // device report). The step now ALSO stands from the colony's own
  // truth (foundingStepStands): any arrival whose colony still holds
  // its free placement sees the step, until they place (which stamps
  // the section and ends availability) or SETTLE — a choice this
  // device remembers per colony, so settling is never re-asked.
  const FOUNDING_SETTLED_KEY = "dse.foundingSettled.v1";
  const [foundingSettled, setFoundingSettled] = useState<ReadonlySet<string>>(() => {
    try {
      const raw = localStorage.getItem(FOUNDING_SETTLED_KEY);
      const arr = raw ? (JSON.parse(raw) as unknown) : [];
      return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  });
  const markFoundingSettled = (gameId: string) => {
    setFoundingSettled((prev) => {
      const next = new Set(prev);
      next.add(gameId);
      try {
        localStorage.setItem(FOUNDING_SETTLED_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };
  // Account-deletion cooldown (owner Oct 24 2026): when a deletion stands
  // scheduled, the epoch ms it executes at — the Account panel shows it with
  // a Cancel door for the whole window.
  const [deletionExecuteAt, setDeletionExecuteAt] = useState<number | null>(null);
  // Account recovery (Nov 6 2026): the email on file, read when a session
  // stands up; the GamesPanel account section shows it and offers the
  // attach/change form (the server demands the current password).
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  // ---- Back from Xsolla Pay Station (Payments). `intent` is the note written at click time
  // (game/payments/purchase-intent.ts). What the player is told is derived from the
  // SERVER's wallet compared against that note — never from the URL — and this panel
  // grants nothing: the entitlement arrives only through the signed webhook.
  const [purchaseReturn, setPurchaseReturn] = useState<{
    skuId: string | null;
    intent: PurchaseIntent | null;
    seenAt: number;
  } | null>(null);
  const [tab, setTab] = useState<Tab>("colony");
  // THE SURFACE LEDGER (owner 2026-11-13 — open windows "taking
  // primary"): the window store folds every standing window to its
  // tray button when the surface under the player changes — another
  // tab, a full stage (circuit / beachhead replace the shell), or a
  // ground standing / falling. The scene is always primary; a window
  // stands open only on the surface where the player left it.
  const groundMode = useSyncExternalStore(subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot);
  const shellSurface = `${tab}|${groundMode ? "ground" : "shell"}`;
  useEffect(() => {
    noteShellSurface(shellSurface);
  }, [shellSurface]);
  // THE TRADING POST: the server's shelf view, fetched when the page opens
  // and refreshed after every market action (each market fn returns it).
  const [marketView, setMarketView] = useState<MarketView | null>(null);
  // THE ORIGIN LAW (owner 2026-10-24): "everything should remember
  // where it came from and what it came for — the back button only
  // goes back to the previous, where they came from." Every tab switch
  // records its origin on this trail (game/nav-origin.ts owns the
  // rules); the shell's back control walks it one step at a time.
  // Session-scoped: a fresh mount starts with no trail, and a Back
  // with no recorded origin falls back to the World/Globe.
  const [originStack, setOriginStack] = useState<Tab[]>([]);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  // The exploration room's destination lives HERE, not inside the tab
  // (owner 2026-10-14): the globe's Explore hands its chosen site across,
  // and the room must keep showing THAT site until the player picks
  // another. The tab unmounts on every tab switch, so tab-local state
  // silently reverted the room to the default site ("outer-ruins").
  const [expZoneId, setExpZoneId] = useState<string>("outer-ruins");
  // CIRCUIT SIGNPOST (owner 2026-10-24): a site's "More details in the
  // Circuit Map" button carries the site's zone id into the Circuit, whose
  // map centers + rings that node on arrival — and the trip REMEMBERS
  // where it came from (owner's doctrine, same ruling: "everything should
  // remember where it came from and what it came for"): circuitOrigin
  // names the surface to return to on the Circuit's back/close, and
  // whether the Plan picker was the launching surface (so it can reopen).
  const [circuitFocusZoneId, setCircuitFocusZoneId] = useState<string | null>(null);
  const [circuitOrigin, setCircuitOrigin] = useState<{ tab: Tab; picker: boolean } | null>(null);
  // OPERATIONS FOLD (Nov 23 2026): the Circuit's standalone destination
  // is retired — every signpost route now lands in Operations carrying
  // the same site + origin the Circuit trip used to carry. opsFocus
  // names the site Operations selects on arrival; opsReturn is where
  // the room's back/leave returns to (and whether the Plan picker
  // reopens, exactly as the Circuit's origin did).
  const [opsFocusZoneId, setOpsFocusZoneId] = useState<string | null>(null);
  const [opsReturn, setOpsReturn] = useState<{ tab: Tab; picker: boolean } | null>(null);
  const [expPickerSignal, setExpPickerSignal] = useState(0);
  // PREPARE WALKS (owner 2026-10-24): a launch pad's "Go Back & Prepare"
  // (or a bench-refusal's Go button) files two things here: the BENCH
  // REQUEST — which Workshop row the Exploration landing scrolls to —
  // and, when the trip left from a Circuit node sheet, the SHEET RETURN:
  // the site whose Circuit sheet reopens when the player walks back, so
  // the return lands on the same pad, re-read with forged stores.
  const [benchRequest, setBenchRequest] = useState<{ kind: CraftKind | null; nonce: number } | null>(null);
  const [circuitSheetZoneId, setCircuitSheetZoneId] = useState<string | null>(null);
  // EXPLORE ARRIVAL (owner 2026-10-24): arriving via the globe site
  // sheet's Explore door is an EVENT, not just a tab switch — the
  // Exploration landing must explain the trip it was opened for (the
  // trip brief heads the page) and carry a way back to that sheet. The
  // tab consumes the arrival on unmount; bottom-nav visits never set it.
  const [expArrival, setExpArrival] = useState<string | null>(null);
  // Tutorial bus: page opens are real, observable steps for the guided acts.
  useEffect(() => {
    noteTutEvent({ name: "tab", orderKind: tab });
  }, [tab]);
  const [toast, setToast] = useState<string | null>(null);
  // THE STORY VETO (small wires, Nov 9 2026): the shell reads
  // storyOpen so its standing cards — the notification ask below —
  // WAIT while the prologue owns the screen instead of standing over
  // the film (the FirstRunNudge carries the same veto inside itself;
  // the Debrief and the walkthroughs already honor the flag).
  const { storyOpen } = useTutorial();
  // THE ONE CONTEXTUAL NOTIFICATION ASK (owner 2026-10-24): the first
  // time a team is away — a landing the player may well walk away from —
  // the game offers the call-out permission in context. Once per device,
  // ever: any answer resolves it (game/pwa/notifications), and the
  // Settings door remains for changing one's mind.
  const [notifAskOpen, setNotifAskOpen] = useState(false);
  const teamAway = !!state?.expeditions?.some((e) => e.status === "out");
  useEffect(() => {
    if (!teamAway || notifAskOpen) return;
    if (!notifAskResolved()) setNotifAskOpen(true);
  }, [teamAway, notifAskOpen]);
  const answerNotifAsk = async (turnOn: boolean) => {
    setNotifAskOpen(false);
    resolveNotifAsk();
    sound.click();
    if (turnOn) {
      const after = await requestNotificationPermission();
      if (after === "granted") {
        void showGameNotification(
          t("notif.onTitle", "Notifications on"),
          t("notif.onBody", "Landings call out like this."),
        );
        // The closed-game door (strike notifications, Nov 24 2026):
        // a granted ask also registers this device for real push, so
        // a strike's warning can reach the phone with the game shut.
        if (token) void subscribePush(token);
      }
    }
  };
  // PUSH VISIT SYNC (Nov 24 2026): a player who granted the permission
  // before Web Push existed — or who granted on another surface —
  // gets this device subscribed quietly on a signed-in visit. No
  // prompt, no nag; the Settings opt-out stands above it, and where
  // PushManager doesn't exist it stands down silently.
  useEffect(() => {
    if (token) void syncPushSubscription(token);
  }, [token]);
  const [busy, setBusy] = useState(false);
  // THE FOUNDING WAIT (Nov 22 2026): the founding arc as a state machine
  // (game/founding-wait.ts). doFound opens an arc; the arc — not the raw
  // server promise — owns the founding screen until a verdict lands.
  // Past the threshold the RaceSelect stands the "Taking a while — tap
  // to check again" panel, and the exit stands from the first second.
  // The attempt ref carries the arc's identity (name, race, founding
  // key): an answer that arrives after the arc closed is dropped, never
  // applied over the player's new place.
  const [foundWait, setFoundWait] = useState<FoundingWaitState>(FOUNDING_WAIT_IDLE);
  const foundWaitRef = useRef<FoundingWaitState>(FOUNDING_WAIT_IDLE);
  const foundAttemptRef = useRef<{ name: string; race: RaceId; key: string } | null>(null);
  const dispatchFoundWait = useCallback((event: FoundingWaitEvent) => {
    const next = foundingWaitReducer(foundWaitRef.current, event);
    foundWaitRef.current = next;
    setFoundWait(next);
  }, []);
  const closeFoundArc = useCallback(() => {
    foundAttemptRef.current = null;
    setBusy(false);
    dispatchFoundWait({ type: "close" });
  }, [dispatchFoundWait]);
  const [now, setNow] = useState(Date.now());
  // The mute is a device setting persisted by the sound manager itself:
  //  the shell's state is born from it, so a reload keeps the player's
  //  choice (and the voice engine is told at the first gesture below,
  //  alongside its arm()).
  const [muted, setMuted] = useState(() => sound.muted);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [firstRunNotice, setFirstRunNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Set ONLY when the player leaves fullscreen through the game's own
  // toggle (the deliberate exit the law respects). Browser-forced exits
  // — the keyboard opening, the system back button, a rotation — never
  // set it, so the next tap quietly restores the full screen.
  const fsUserOffRef = useRef(false);
  // ---- The shell (game-ui-shell-spec §1): the Cradle sheet is the home of
  // every control the old header held, and `isWide` only flips the (CSS-only)
  // data-shell-layout switch — no layout is re-decided in JS (§7).
  const [cradleOpen, setCradleOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // THE SETTINGS DOOR'S HOST (owner, Nov 8 2026): surfaces that cannot
  // reach this state by props — the ground rail inside GroundView, the
  // teaching beat's button — ask through game/settings-door instead.
  // This mount is the host that answers: the host flag stands for its
  // whole life, and a rising request counter opens the ONE sheet (the
  // same state the ribbon door and the Cradle sheet's row drive).
  const settingsRequestsRef = useRef(settingsOpenRequestsSnapshot());
  useEffect(() => {
    const release = registerSettingsDoorHost();
    const unsub = subscribeSettingsDoor(() => {
      const n = settingsOpenRequestsSnapshot();
      if (n !== settingsRequestsRef.current) {
        settingsRequestsRef.current = n;
        setSettingsOpen(true);
      }
    });
    return () => {
      unsub();
      release();
    };
  }, []);
  const [codexOpen, setCodexOpen] = useState(false);
  const [isWide, setIsWide] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // ---- Reports bell (owner 2026-09-13) ----
  // Every server state lands through applyState, which diffs against the
  // previous snapshot of the SAME game and collects events that were
  // in-flight and are now done (an expedition home, a study or research
  // complete, an armory build ready). The bell blinks ONLY on these real
  // transitions — never on a timer or countdown.
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportsSeen, setReportsSeen] = useState(0); // how many were read
  const [reportOpen, setReportOpen] = useState(false);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  // THE ORACLE HALL (owner 2026-10-22): the Oracles' own door opens this
  // sheet — standing is the overall goal, so its door rides the ribbon's
  // pinned cluster like Learn and the Game Hall.
  const [oracleOpen, setOracleOpen] = useState(false);
  const prevStateRef = useRef<GameState | null>(null);
  const reportIdRef = useRef(0);
  const reportOpenRef = useRef(false);
  useEffect(() => { reportOpenRef.current = reportOpen; }, [reportOpen]);
  const mailboxOpenRef = useRef(false);
  useEffect(() => { mailboxOpenRef.current = mailboxOpen; }, [mailboxOpen]);

  // ---- Missed-completion catch-up (owner 2026-10-24) ----
  // The live diff below only ever sees CONSECUTIVE states. A completion
  // that landed while the client was closed, reloaded, background-killed
  // or frozen produced no diff at all — on the next load the returned
  // team was simply part of the baseline and nothing announced it (his
  // words: "the notification did not land telling me that my exploration
  // was done"). The completion record (game/completion-snapshot.ts) is
  // the "last seen" marker that closes that hole: the Reports list and
  // its read count live in refs mirrored to the record on every applied
  // state, so the flag itself also survives a reload.
  const reportsRef = useRef<ReportItem[]>([]);
  const reportsSeenRef = useRef(0);
  /** The game the in-memory Reports list currently belongs to. */
  const completionGameRef = useRef<string | null>(null);
  /** A catch-up sound owed to the player's first tap (the arrival found
   *  the audio context locked, so the ding waits for the gesture that
   *  unlocks it — it is never scheduled into a suspended context). */
  const pendingCatchUpSoundRef = useRef<"ding" | "tick" | null>(null);
  const lastRecordJsonRef = useRef<string | null>(null);

  // The owed catch-up sound fires at the first interaction, exactly once.
  useEffect(() => {
    const fire = () => {
      const owed = pendingCatchUpSoundRef.current;
      if (!owed) return;
      pendingCatchUpSoundRef.current = null;
      if (owed === "ding") sound.ding();
      else sound.tick();
    };
    window.addEventListener("pointerdown", fire, true);
    window.addEventListener("keydown", fire, true);
    return () => {
      window.removeEventListener("pointerdown", fire, true);
      window.removeEventListener("keydown", fire, true);
    };
  }, []);

  const applyState = useCallback((next: GameState | null) => {
    const prev = prevStateRef.current;
    /** Join a batch's report-carrying events to the bell's list (the refs
     *  move with the state so the persisted record is never a step behind). */
    const addReports = (listed: ReportEvent[]) => {
      const ts = Date.now();
      const items = listed.map((f) => ({ id: ++reportIdRef.current, text: f.text, ts }));
      const merged = [...items, ...reportsRef.current].slice(0, 30);
      reportsRef.current = merged;
      setReports(merged);
      if (reportOpenRef.current) {
        const seen = Math.min(merged.length, reportsSeenRef.current + listed.length);
        reportsSeenRef.current = seen;
        setReportsSeen(seen);
      }
    };
    /** Announce one planned batch: the flag (list) always lands; the ONE
     *  sound obeys the plan. A hidden-but-alive page also gets a real
     *  Notification (the permissions packet's display layer) — a closed
     *  page gets none, and never pretends to. */
    const announceBatch = (events: ReportEvent[], catchUp: boolean) => {
      const plan = planAnnouncement(events, {
        reportsOpen: reportOpenRef.current,
        mailboxOpen: mailboxOpenRef.current,
      });
      if (plan.listed.length > 0) {
        addReports(plan.listed);
        if (typeof document !== "undefined" && document.hidden) {
          void showGameNotification(
            plan.listed[0].text,
            plan.listed.length > 1 ? `${plan.listed.length - 1} more finished too — the bell has the list.` : undefined,
          );
        }
      }
      if (plan.sound === "ding" || plan.sound === "tick") {
        if (catchUp && !sound.audioUnlocked()) {
          // Arrival with locked audio: the flag is already up; the sound
          // is owed to the first tap, once.
          pendingCatchUpSoundRef.current = plan.sound;
        } else if (plan.sound === "ding") sound.ding();
        else sound.tick();
      }
    };
    if (next && prev && prev.gameId === next.gameId) {
      // COMPLETION ANNOUNCEMENTS (owner 2026-10-24 — "we need ding ding
      // ding ding ding"): the batch collapses to ONE sound (game/announce
      // owns the rules); report-carrying events join the bell's list,
      // mail rides along as a tick only — its flag is the mailbox badge.
      const fresh = diffResolvedEventsT(t, prev, next);
      if (fresh.length > 0) announceBatch(fresh, false);
      // REWARD PRESENCE (owner, Nov 14 2026): a reward newly waiting
      // at the Trading Post dings — one rise of the waiting count,
      // one ding, however many rewards rode this diff (the collapse
      // rule, game/reward-presence.ts). The lit nav badge is the
      // standing flag; watching the counter suppresses the sound
      // (the announce law). Locked audio owes the ding to the first
      // tap, exactly like an arrival's. First-sight never reaches
      // here — a returning player's standing balance is the badge's
      // announcement, not a ding on every load.
      if (rewardDingDue(waitingRewardCount(prev), waitingRewardCount(next), tabRef.current === "market")) {
        if (!sound.audioUnlocked()) pendingCatchUpSoundRef.current = "ding";
        else sound.ding();
      }
    } else if (next && next.gameId && completionGameRef.current !== next.gameId) {
      // FIRST SIGHT of this game this session (load, reload, reopen, a
      // switch to another colony): hydrate the bell from the device
      // record, then diff the record's last-seen state against this one —
      // whatever resolved while the player was away announces ONCE, here.
      completionGameRef.current = next.gameId;
      const record = loadCompletionRecord(browserCompletionStorage(), next.gameId);
      if (record) {
        reportsRef.current = record.reports;
        setReports(record.reports);
        const seen = Math.min(record.reportsSeen, record.reports.length);
        reportsSeenRef.current = seen;
        setReportsSeen(seen);
        reportIdRef.current = record.reports.reduce((m, r) => Math.max(m, r.id), 0);
        const missed = diffResolvedEventsT(t, record.state, next);
        if (missed.length > 0) announceBatch(missed, true);
      } else {
        reportsRef.current = [];
        setReports([]);
        reportsSeenRef.current = 0;
        setReportsSeen(0);
      }
    }
    prevStateRef.current = next;
    setState(next);
    // The marker for next time: this state, as now seen, with the bell
    // exactly as it stands. Rewritten on every applied state (deduped by
    // content), so a completion can never be announced twice.
    if (next && next.gameId) {
      const record = {
        gameId: next.gameId,
        savedAt: Date.now(),
        state: completionSnapshotOf(next),
        reports: reportsRef.current,
        reportsSeen: reportsSeenRef.current,
      };
      const json = JSON.stringify(record);
      if (json !== lastRecordJsonRef.current) {
        lastRecordJsonRef.current = json;
        saveCompletionRecord(browserCompletionStorage(), record);
      }
    }
  }, []);

  const localLogout = useCallback(() => {
    storeToken(null);
    setToken(null);
    setSignedIn(false);
    setState(null);
    prevStateRef.current = null;
    // The bell empties with the session (the device record keeps its own
    // per-game copy — a different account never inherits this list, and
    // this account's next sign-in rehydrates its own).
    reportsRef.current = [];
    reportsSeenRef.current = 0;
    completionGameRef.current = null;
    pendingCatchUpSoundRef.current = null;
    setReports([]);
    setReportsSeen(0);
    setGames(null);
    setActiveGameId(null);
    // The door stash dies with the session it served (door spec D1/D2): a
    // signed-out device must not hand the next visitor a stale claim.
    clearDoorStash();
    // The prologue's per-login serving resets with the login (owner
    // 2026-11-08): signing out and back in is a new login, and the
    // film is owed again at its start. Every sign-out path funnels
    // through here, so this one line covers them all.
    resetPrologueSessionServe();
    // The shell's sheets die with the session too (found by the
    // every-login drive, Nov 8 2026): Log Out is tapped FROM the open
    // Cradle sheet, and this state outlived the sign-out — the next
    // login remounted the sheet standing over the film its login
    // serve had just raised. A signed-out device hands the next
    // visitor no open chrome, the same law as the door stash above.
    setCradleOpen(false);
    setSettingsOpen(false);
    setFeedbackOpen(false);
    setGamesOpen(false);
    setCodexOpen(false);
    setLedgerOpen(false);
  }, []);

  // Confirm any persisted session on load.
  //
  // LOAD-STABILITY (Nov 22 2026): this effect used to read a TRANSPORT
  // failure as a sign-out — `meFn(...).catch(() => null)` collapsed a
  // timeout / tunnel hiccup / cold-function abort into the same null as
  // "no answer", and `!me` deleted the stored token and dumped the
  // player at the auth form, permanently. On a weak phone that was the
  // kick-out loop: kicked on launch after launch until one launch's
  // calls all happened to land. The restore now runs through
  // game/session-restore: silence retries on a ladder; only a RESOLVED
  // signedOut verdict logs out; a fully silent world ends "unreachable"
  // — token kept, retry door standing on the waking surface.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setRestoreUnreachable(false);
    (async () => {
      const out = await restoreSession({
        me: () => meFn({ data: { token } }),
        state: () => getState({ data: { token } }),
        stateSignedOut: (s) => !!s.signedOut,
        shouldStop: () => cancelled,
      });
      if (cancelled || out.kind === "stopped") return;
      if (out.kind === "signed-out") { localLogout(); return; }
      if (out.kind === "unreachable") { setRestoreUnreachable(true); return; }
      const s = out.state;
      setSignedIn(true);
      applyState(s.state ?? null);
      setGames(s.games ?? []);
      setActiveGameId(s.activeGameId ?? null);
      if (s.username) setUsername(s.username);
      if (typeof s.showFirstRunNotice === "boolean") setFirstRunNotice(s.showFirstRunNotice);
      setNow(Date.now());
    })();
    return () => { cancelled = true; };
  }, [token, localLogout, restoreNonce]);

  // While the world is unreachable, its return is a reason to try again
  // on its own: the connection coming back, or the player returning to
  // the app, re-runs the restore without making them hunt for the door.
  useEffect(() => {
    if (!restoreUnreachable) return;
    const retry = () => setRestoreNonce((n) => n + 1);
    const onVis = () => { if (document.visibilityState === "visible") retry(); };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [restoreUnreachable]);

  const refresh = useCallback(async () => {
    if (!token) return;
    // A failed read keeps the last state standing and the standing poll
    // alive — the next beat tries again. (An uncaught rejection here
    // once left a due expedition frozen at "Returns in 0s" on screen
    // while every server read died behind it.)
    const s = await getState({ data: { token } }).catch(() => null);
    if (!s) return;
    if (s.signedOut) { localLogout(); return; }
    if (s.ok) {
      applyState(s.state ?? null);
      setGames(s.games ?? []);
      setActiveGameId(s.activeGameId ?? null);
      if (s.username) setUsername(s.username);
      if (typeof s.showFirstRunNotice === "boolean") setFirstRunNotice(s.showFirstRunNotice);
      setNow(Date.now());
    }
  }, [token, localLogout]);

  // THE FOUNDING WAIT'S CLOCK (Nov 22 2026): while an arc stands open,
  // tick the machine so the slow state and the re-check bound arrive on
  // time. The same beat closes the arc when the standing 4s state poll
  // has already walked the player into a founded colony — the colony
  // standing IS the verdict, and the arc must not outlive it (a stuck
  // `busy` would otherwise outlive the founding screen itself).
  useEffect(() => {
    if (!foundingWaitIsOpen(foundWait)) return;
    const id = setInterval(() => {
      if (state && state.race && foundAttemptRef.current) {
        noteTutEvent({ name: "colony" });
        closeFoundArc();
        return;
      }
      dispatchFoundWait({ type: "tick", now: Date.now() });
    }, 500);
    return () => clearInterval(id);
  }, [foundWait, state, closeFoundArc, dispatchFoundWait]);

  // PRESENCE — THE HEARTBEAT (Nov 9 2026): while the game is open,
  // stamp liveness on the server every ~15 s. This is the stamp the
  // 1-minute ghost is judged from: close the tab, yank the battery,
  // lose the signal — the stamps stop, and the ghost runs from the
  // last one the server holds. Fire and forget; the read side comes
  // back with the ordinary state refresh.
  useEffect(() => {
    if (!token) return;
    const beat = () => { presenceHeartbeatFn({ data: { token } }).catch(() => {}); };
    beat();
    const id = setInterval(beat, 15_000);
    return () => clearInterval(id);
  }, [token]);

  // PRESENCE — RETURN ROUTING (Nov 9 2026): the Return button names
  // a ground; this effect walks the shell to the tab that owns it.
  // The ground's own host (Cradle screen / beachhead view / Circuit
  // page / sub-colony list) consumes the request and opens the
  // ground; the pose rides the server stand, not this signal. The
  // arrival ground (xw:) is the exception: its host-opener is THIS
  // effect — the setArrivalWorldId below mounts the page — so this
  // effect is also its consumer (see the arm).
  useEffect(() => {
    if (!state) return;
    const route = () => {
      const req = returnRequestSnapshot();
      if (!req) return;
      const gid = req.groundId;
      if (gid === homeGroundOf(state)?.id || gid.startsWith("subsec-")) switchTab("colony");
      else if ((state.beachheads ?? []).some((b) => b.id === gid)) switchTab("beachhead");
      else if (gid.startsWith(SITE_GROUND_PREFIX)) switchTab("circuit");
      else if (gid.startsWith("xw:")) {
        // CONSUME WHAT THIS ROUTER OPENS (Nov 14 2026): the tab
        // arms above are NOT consumed here on purpose — their
        // hosts mount after the tab switch and open from this
        // same snapshot, consuming it themselves (the nonce
        // pattern: the host that opens the ground consumes its
        // request). The arrival page holds no return-request
        // consumer at all, so an unconsumed xw: request stood
        // forever and this effect re-routed it on every state
        // refresh: the page remounted after ANY close and its
        // GroundView kept re-recording the foreign stand,
        // out-writing settleSoloFlight's home stand after a
        // completed flight home (CV.8 drive run 2 conviction).
        consumeReturnRequest(req.nonce);
        setArrivalWorldId(gid.slice(3).split(":")[0] ?? null);
      }
    };
    route();
    return subscribeReturnRequests(route);
  }, [state]);

  // THE MACHINE DOOR — ROUTING (boarding fix, Nov 23 2026): a
  // cockpit's GET IN names a machine and the ground she stands on
  // (game/board-request.ts). This effect walks the shell to the tab
  // that owns that ground — the presence router's own table — and
  // the ground's host consumes the request and opens the ground
  // with the board intent. The one exception is consumed HERE: an
  // arrival world (xw:) has no board host yet (named gap — a
  // machine left abroad is still reached by presence return +
  // walk-up), so the router eats its request rather than leaving
  // it standing to misroute a later mount.
  useEffect(() => {
    if (!state) return;
    const route = () => {
      const req = boardRequestSnapshot();
      if (!req) return;
      const gid = req.groundId;
      if (gid === homeGroundOf(state)?.id || gid.startsWith("subsec-")) switchTab("colony");
      else if ((state.beachheads ?? []).some((b) => b.id === gid)) switchTab("beachhead");
      else if (gid.startsWith(SITE_GROUND_PREFIX)) switchTab("circuit");
      else if (gid.startsWith("xw:")) consumeBoardRequest(req.nonce);
    };
    route();
    return subscribeBoardRequests(route);
  }, [state]);

  // A cockpit's GET IN, one word for both rooms (boarding fix):
  // the machine's ground is read off her parked record; no record
  // stands = she waits at the home door park, so the home ground
  // is her ground. Falls back to the Cradle itself only when no
  // home ground exists yet (a colony still founding).
  const getInMachine = (machine: BoardMachine) => {
    if (!state) return;
    const rec = state.vehicleMachines?.[machine] ?? null;
    const gid = rec?.groundId ?? homeGroundOf(state)?.id ?? null;
    if (gid) requestBoarding(machine, gid);
    else switchTab("colony");
  };

  // TRANSIT LINE — TAP ROUTING (Nov 13 2026): the line's tap names
  // a crossing; this walks the shell to the tab that owns it. The
  // World desk consumes the request itself (it selects the
  // destination planet / focuses the raid's entry) — this effect
  // only changes the tab and, for a solo crossing, pre-seeds the
  // desk's persisted planet selection so a fresh mount opens the
  // destination's sheet directly.
  useEffect(() => {
    const route = () => {
      const req = crossingReturnSnapshot();
      if (!req) return;
      if (req.kind === "solo" && req.worldId) globeViewStore.selectedPlanetId = req.worldId;
      switchTab("world");
    };
    route();
    return subscribeCrossingReturns(route);
  }, [state]);

  // THE PLAYER'S ADJUTANT (per-race postings, Nov 12 2026): keep the
  // shared tutorial record current — every school/meet/comms surface
  // faces the adjutant actually posted to THIS colony.
  useEffect(() => {
    setPlayerAdjutantFromState(state);
  }, [state]);

  // First-Run nudge: one-time dismissible banner for new accounts ("this is the
  // first world — tell us what broke"). Persisted server-side per account.
  const dismissNudge = () => {
    setFirstRunNotice(false);
    sound.click();
    dismissNoticeFn({ data: { token: token ?? "" } }).catch(() => {});
  };

  useEffect(() => {
    if (signedIn !== true) return;
    refresh();
    const id = setInterval(refresh, 4000);
    return () => clearInterval(id);
  }, [signedIn, refresh]);
  // ---- CHAT (slice A1, chat-mail-spec §1 D8) ---------------------------------
  // The chat store is pointed at the session here and nowhere else. It is a
  // SEPARATE cadence from the 4s state poll above: chat's own ~5s beat runs only
  // while the dock bar is on screen or the sheet is open, and it pauses on
  // `visibilitychange` inside the store. `me` is a placeholder only — the server
  // answers with the real account id on every sync, which is what decides whether
  // a line is mine.
  useEffect(() => {
    configureChat(signedIn === true ? token : null, null);
  }, [signedIn, token]);
  // ---- VOICE COMMS (wave 2, 2026-11-09) --------------------------------------
  // Same pointing discipline as chat, its own store: the voice store is
  // configured with the session here and nowhere else. Its cadence is its
  // own (a sync beat only while a room is joined); the language getter is
  // read live so the wake ear and the helm officer always work in the
  // language in force.
  useEffect(() => {
    configureVoice(signedIn === true ? token : null, () => deviceSnapshot().lang);
  }, [signedIn, token]);
  // ---- CHAT MEMBER DIRECTORY (owner 2026-10-11) ------------------------------
  // The chat window resolves sender avatars + tap-to-profile from the alliance
  // roster. Published here on every state/token change so avatars stay in sync
  // when someone changes theirs.
  useEffect(() => {
    if (signedIn !== true || !token || !state) {
      configureChatMembers(null);
      return;
    }
    const me = state.gameId ?? "";
    const alliance = allianceOf(state, me);
    if (!alliance) {
      configureChatMembers(null);
      return;
    }
    const mine = alliance.members.find((m) => m.colonyId === me);
    configureChatMembers({
      token,
      me,
      alliance,
      isLeader: mine?.role === "leader",
      isOfficer: mine?.role === "officer",
    });
  }, [signedIn, token, state]);
  // ---- PAYMENT RETURN (Payments) ----------------------------------------------------
  // Xsolla sends the player back to /play?purchase=return&sku=… (the return_url
  // minted with the token). The URL proves nothing, so it is never used to
  // grant or to claim anything. The panel re-reads what the server holds.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("purchase") !== "return") return;
    const skuId = params.get("sku");
    const intent = readPurchaseIntent(window.localStorage, Date.now());
    setPurchaseReturn({ skuId: skuId ?? intent?.skuId ?? null, intent, seenAt: Date.now() });
    setLedgerOpen(true);
    // One-shot signal: strip it so a reload cannot re-open the panel.
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  // "confirmed" needs a BEFORE and an AFTER: with no note (another device, cleared
  // storage) the honest answer is "not confirmed yet", never a claim. The 4s poll
  // moves a fresh return from "checking" to "pending" without the player doing anything.
  const purchaseReturnView = (() => {
    if (!purchaseReturn) return null;
    const status: "checking" | "confirmed" | "pending" = !purchaseReturn.intent
      ? "pending"
      : state && walletSignature(state) !== purchaseReturn.intent.signature
        ? "confirmed"
        : now - purchaseReturn.seenAt > 8000
          ? "pending"
          : "checking";
    return {
      status,
      onCheckAgain: () => { void refresh(); },
      onDismiss: () => {
        clearPurchaseIntent(typeof window === "undefined" ? null : window.localStorage);
        setPurchaseReturn(null);
        sound.click();
      },
    };
  })();

  // Browser autoplay rule: audio may only begin on a user gesture. The SAME
  // gesture arms the speech engine (voice-direction §5.2): one 1-character
  // priming utterance unlocks iOS Safari's speech queue, and the one line the
  // plate raised before the gesture is released — if its cue is still active.
  useEffect(() => {
    const onFirst = () => {
      sound.prime();
      voiceEngine.arm();
      voiceEngine.setMuted(sound.muted);
      window.removeEventListener("pointerdown", onFirst);
      window.removeEventListener("keydown", onFirst);
    };
    window.addEventListener("pointerdown", onFirst);
    window.addEventListener("keydown", onFirst);
    return () => {
      window.removeEventListener("pointerdown", onFirst);
      window.removeEventListener("keydown", onFirst);
    };
  }, []);

  // Fullscreen state tracking.
  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // AUTO FULLSCREEN, RE-ARMED (Hans, Oct 19 2026 law; Oct 20 2026 fix —
  // his verdict on the first build: "why am I seeing a browser search
  // bar?"). The first build asked ONCE per page load — but Android
  // browsers drop fullscreen for reasons that are not the player
  // leaving: the on-screen keyboard opening on a number box, the system
  // back gesture, a rotation. One forced exit and the bar was back for
  // the whole session, indistinguishable from fullscreen never having
  // existed. Now the arm is persistent: every tap, while the game is
  // not fullscreen, asks again — UNLESS the player deliberately left
  // through the game's own toggle (fsUserOffRef), which stays respected
  // until they toggle back on. The Settings toggle remains for hand
  // control.
  useEffect(() => {
    const arm = () => {
      if (fsUserOffRef.current) return;
      try {
        const el = document.documentElement;
        if (el.requestFullscreen && !document.fullscreenElement) {
          void el.requestFullscreen({ navigationUI: "hide" }).catch(() => {
            void el.requestFullscreen().catch(() => {});
          });
        }
      } catch { /* best effort — some browsers have no element fullscreen */ }
    };
    window.addEventListener("pointerdown", arm);
    return () => window.removeEventListener("pointerdown", arm);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      fsUserOffRef.current = true;
      noteFullscreenUserOff(true);
      document.exitFullscreen().catch(() => {});
    } else {
      fsUserOffRef.current = false;
      noteFullscreenUserOff(false);
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const flash = (msg: string | undefined) => {
    if (!msg) return;
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const OK_SOUNDS: Record<string, () => void> = {
    success: () => sound.success(),
    launch: () => sound.launch(),
    deploy: () => sound.deploy(),
    study: () => sound.success(),
    purify: () => sound.purify(),
  };

  // TIME TOKENS (owner direction 2026-09-27): what the last Devotion claim
  // granted, straight off the server reply's own figures — the panel lists them
  // back to the player rather than deriving a count.
  const [claimTokens, setClaimTokens] = useState<Record<string, number> | null>(null);
  // SUPPLY BONUS (owner direction 2026-10-01): the supplies the last Devotion
  // claim paid — the daily login boost, listed back the same way.
  const [claimSupplies, setClaimSupplies] = useState<number | null>(null);
  const act = async (fn: () => Promise<any>, okSfx = "success") => {
    if (busy) return;
    setBusy(true);
    sound.click();
    try {
      const res = await fn();
      if (res && res.signedOut) { localLogout(); return; }
      if (res && res.state) {
        applyState(res.state);
        setNow(Date.now());
      }
      if (res && res.ok === false) {
        // A refusal that carries a catalogue key is shown in the player's own
        // language; one without a key keeps the server's own English.
        flash(res.errorKey ? timeTokenRefusalText(t, res.errorKey) : res.error);
        sound.error();
      } else if (res && res.ok) {
        sound.success();
        (OK_SOUNDS[okSfx] || OK_SOUNDS.success)();
      }
      return res;
    } catch (e: any) {
      flash(e?.message || t("play.errors.cradleBroke", "Something broke in the Cradle."));
      sound.error();
    } finally {
      setBusy(false);
    }
  };

  // THE TRADING POST: opening the page browses the server's shelf (the
  // call also settles anything the Post owes this colony).
  useEffect(() => {
    if (tab !== "market" || !token) return;
    let live = true;
    marketBrowseFn({ data: { token } })
      .then((res) => {
        if (!live) return;
        if (res?.signedOut) { localLogout(); return; }
        if (res?.state) applyState(res.state);
        if (res?.market) setMarketView(res.market);
      })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, token]);

  // EXPERIENCE PACKS (owner 2026-10-22): apply one held pack to one earned
  // hero from the Heroes Hall. Rides the shared act() spine (state, sounds,
  // refusal flashes); on success the server's receipt — hero, amount, new
  // level — is flashed back in the player's own words.
  const [xpApplyKey, setXpApplyKey] = useState<string | null>(null);
  const handleApplyXpPack = (packId: string, heroId: string) => {
    if (!token || xpApplyKey) return;
    setXpApplyKey(`${packId}:${heroId}`);
    void (async () => {
      try {
        const res = await act(() =>
          applyXpPackFn({
            data: {
              token,
              packId,
              heroId,
              eventId: `hall-xppack-${packId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            },
          }),
        );
        if (res?.ok && res.xpReceipt) {
          const r = res.xpReceipt;
          flash(
            t("store.xp.receipt", "Applied — {hero} gained {xp} experience, now Level {level} · {left} left", {
              hero: r.heroName,
              xp: r.xpGranted,
              level: r.levelAfter,
              left: r.packsLeft,
            }),
          );
        }
      } finally {
        setXpApplyKey(null);
      }
    })();
  };

  // NAME YOUR CHAMPION (owner 2026-10-23): the Heroes Hall's claim door on
  // the earn engine. A completed multi-hero deed waits for the colony to
  // name its champion (claimHeroFn) and an eligible hero can be claimed
  // by their race Oracle's vouch (claimHeroVouchFn) — both server fns
  // existed with no client screen calling them, so the earn walk
  // dead-ended at the Hall. requestId is a fresh UUID per tap: the
  // server dedupes a retried claim on it. Rides the shared act() spine.
  const [claimKey, setClaimKey] = useState<string | null>(null);
  const handleClaimHero = (deedId: string, heroId: string) => {
    if (!token || claimKey) return;
    setClaimKey(`${deedId}:${heroId}`);
    void (async () => {
      try {
        await act(() => claimHeroFn({ data: { token, deedId, heroId, requestId: crypto.randomUUID() } }), "claim");
      } finally {
        setClaimKey(null);
      }
    })();
  };
  const handleClaimVouch = (heroId: string) => {
    if (!token || claimKey) return;
    setClaimKey(`vouch:${heroId}`);
    void (async () => {
      try {
        await act(() => claimHeroVouchFn({ data: { token, heroId, requestId: crypto.randomUUID() } }), "claim");
      } finally {
        setClaimKey(null);
      }
    })();
  };

  const switchTab = (t: Tab) => {
    // SATELLITE FOLD (Nov 23 2026): the Satellite Room's destination is
    // retired — any route still naming it lands in Operations, where
    // the whole satellite operation now stands. Aliased FIRST, before
    // the origin stack records the destination, so Back can never
    // resurrect the dead tab.
    if (t === "room-satellite") t = "room-operations";
    // THE OFFICER STEPS BACK (Nov 22 2026): a tab switch under the
    // player's own power retires his standing offer and any
    // show-through in flight — he never trails a player across
    // rooms unasked. (Help-performed switches pass through here too,
    // before the arrival is announced, so a directed trip is
    // untouched: arriveHelp stands the new offer after this runs.)
    retireHelpOffer();
    clearHelpArrival();
    if (getHelpGuideState().walkDestId) endHelpWalk();
    // THE ORIGIN LAW: a real switch files where the traveller came
    // from before the surface changes — every door in the game (the
    // bottom nav, the Atlas/comms FABs, cross-page Go buttons, the
    // globe's Explore) funnels through here, so the trail is complete
    // by construction. Functional update: stale closures of this
    // function (the globe-focus subscription subscribes once) can
    // never clobber a newer trail.
    const from = tabRef.current;
    if (t !== from) setOriginStack((s) => recordOrigin(s, from, t));
    // A plain entry into the Circuit (nav tab, klaxon, any other door) is
    // not a signpost trip: no carried site, no remembered origin — its
    // back returns to the Cradle as before. A filed Prepare sheet-return
    // is likewise spent: it belongs to the Back walk (goBack sets the
    // tab directly and never passes through here), never to a fresh
    // entry.
    if (t === "circuit") { setCircuitFocusZoneId(null); setCircuitOrigin(null); setCircuitSheetZoneId(null); }
    setTab(t);
    // Mobile-game convention (§1.1 rule 5): a tab switch lands at the top of the
    // new screen. Focus stays on the nav slot the player pressed (native), so
    // keyboard users are not thrown and the nav never moves under them.
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    sound.tab();
  };

  // THE ORIGIN LAW's step back: consume the nearest recorded origin
  // and land there — the surface as it was left (the World stage in
  // particular restores its globe from game/globe-view-store.ts, so
  // the return never lands on a reset globe).
  const goBack = () => {
    const { target, stack } = consumeOriginBack(originStack, tabRef.current);
    setOriginStack(stack);
    setTab(target);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    sound.tab();
  };
  const backTarget: Tab | null = hasOriginBack(originStack, tab)
    ? originBackTarget(originStack, tab)
    : null;

  // THE HELM OFFICER'S DIRECTIONS, PERFORMED (owner, Nov 22 2026):
  // the help guide (game/help-guide-store) asks; this host performs —
  // switchTab files the Origin first, so the back door returns the
  // player to exactly where they asked from, state intact. Window
  // destinations open over the current room (their back is the
  // window's own close). The arrival is announced once the surface
  // stands, so the ring lands on a real anchor.
  const helpNavRef = useRef<{ switchTab: typeof switchTab; goBack: typeof goBack } | null>(null);
  helpNavRef.current = { switchTab, goBack };
  const lastHelpDestRef = useRef<string | null>(null);
  useEffect(() => {
    const unsubGo = subscribeHelpGo((destId) => {
      const dest = helpDestination(destId);
      const nav = helpNavRef.current;
      if (!dest || !nav) return;
      lastHelpDestRef.current = destId;
      const go = dest.go;
      if (go.kind === "tab") nav.switchTab(go.tab as Tab);
      else if (go.kind === "ground") nav.switchTab("colony");
      else if (go.kind === "window") openWindow(go.window, go.props);
      else if (go.kind === "settings") requestSettingsOpen();
      else if (go.kind === "store") { setLedgerOpen(true); sound.click(); }
      else if (go.kind === "learn") { openLearn(); sound.click(); }
      window.setTimeout(() => arriveHelp(destId), 480);
    });
    const unsubBack = subscribeHelpBack(() => {
      const nav = helpNavRef.current;
      if (!nav) return;
      const dest = lastHelpDestRef.current ? helpDestination(lastHelpDestRef.current) : null;
      if (dest?.go.kind === "window") closeWindow(dest.go.window);
      else nav.goBack();
    });
    return () => {
      unsubGo();
      unsubBack();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The course bus rides its own subscription so it always holds the
  // live token: laying in / dropping / clearing the officer's queue
  // posts through officerCourseFn, the course record's one door.
  useEffect(() => {
    if (!token) return;
    const unsubCourse = subscribeHelpCourse((op, techId) => {
      void act(() => officerCourseFn({ data: { token, op, techId } }), "success");
    });
    return unsubCourse;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // CIRCUIT SIGNPOST (owner 2026-10-24), REPOINTED (Nov 23 2026): the
  // one route every site's "More details in Operations" button takes.
  // The Circuit's standalone destination is retired; the route carries
  // the site AND the origin exactly as it always did — Operations
  // selects the site on arrival, and the room's leave returns the
  // player to the surface they left (their destination still selected
  // — expZoneId is owned here, so it survives the trip untouched).
  const openCircuitForSite = (zoneId: string, fromPicker = false) => {
    setOpsFocusZoneId(zoneId);
    setOpsReturn({ tab, picker: fromPicker });
    setTab("room-operations");
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  // PREPARE WALKS (owner 2026-10-24): every launch pad's Prepare door
  // lands here — the RiskModal's "Go Back & Prepare" and the bench-made
  // refusals' Go button. The walk: the Exploration room sets on THIS
  // site, the bench request names the first shortfall's Workshop row,
  // and the shortfall itself is spoken in one line (the bench
  // computation — the same numbers that gated the run). Leaving from a
  // Circuit node sheet files the sheet return, so Back retraces to that
  // sheet (the Origin Law); leaving from the globe rides the origin
  // stack back to the World, whose sheet state the globe-view store
  // preserves. switchTab records the origin either way.
  const goPrepareAtBench = (zoneId: string, scientists: number) => {
    if (!state) return;
    const zone = getZone(zoneId);
    const shorts = engineHelpers.benchShorts(state, zone, scientists);
    setExpZoneId(zoneId);
    if (tabRef.current === "circuit") setCircuitSheetZoneId(zoneId);
    setBenchRequest({ kind: shorts[0]?.kind ?? null, nonce: Date.now() });
    switchTab("expeditions");
    if (shorts.length > 0) {
      flash(t("play.exp.prepareFlash", "Short: {items} — the bench below forges them.", { items: benchShortItems(t, shorts) }));
    }
  };

  // GO BUTTONS FOR RESEARCH GATES (owner, Oct 20 2026 — THE BUTTON IS
  // ALWAYS THERE): a gated surface's Go button lands on the Lab scrolled
  // to the exact research card the gate names — the landing the planet
  // sheet's probe Go performs inline for WorldMapView. The Lab renders
  // its research tree only in its "research" view, so the landing also
  // files a view request (a nonce, so a repeat Go while the Lab is
  // already open re-asks) — a scroll to an unmounted anchor would
  // silently miss.
  const [labViewRequest, setLabViewRequest] = useState<{ view: "deploy" | "research" | "leaders"; nonce: number } | null>(null);
  const goToLabAnchor = (id: string) => {
    setLabViewRequest({ view: "research", nonce: Date.now() });
    switchTab("lab");
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  };

  // TAP-TO-FLY (owner 2026-10-16): a coordinate chip tapped anywhere
  // (chat above all) asks the globe to fly there — switch to the World
  // stage and hand the target down; the World view flies the camera and
  // the globe pings the landing point.
  const [worldFocus, setWorldFocus] = useState<GlobeFocusTarget | null>(null);
  // SOLO FLIGHT (owner, Nov 13 2026): the arrival ground's host —
  // the world id of the `xw:` ground the player asked to return to.
  const [arrivalWorldId, setArrivalWorldId] = useState<string | null>(null);
  useEffect(
    () =>
      subscribeGlobeFocus(() => {
        const p = takeGlobeFocus();
        if (p) {
          setWorldFocus(p);
          switchTab("world");
        }
      }),
    // switchTab is a stable closure over setTab/sound — subscribe once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // FORMATION CALL-IN (Hans, Nov 24 2026): play.tsx feeds the field
  // comms' formation list from state and answers CALL requests on
  // the comms rail with the truth. No engine verb summons a standby
  // formation into a running battle (the named gap) — the answer
  // says exactly where she stands and where formations enter.
  useEffect(() => {
    if (!state) { feedCallInFormations([]); return; }
    const list = (state.formations?.formations ?? []).map((f) => {
      const byType = formationTroopsByType(f);
      const composition = (Object.entries(byType) as [TroopType, number][])
        .filter(([, n]) => n > 0)
        .map(([t, n]) => `${n} ${label(t)}`)
        .join(" · ");
      const shortages = formationShortages(f)
        .filter((s) => s.short > 0)
        .map((s) => `SHORT ${s.short} ${label(s.type)}`)
        .join(" · ");
      return {
        id: f.id, name: f.name, heroName: f.heroName, status: f.status,
        locked: !!f.locked, composition, shortages,
      };
    });
    feedCallInFormations(list);
  }, [state]);
  useEffect(
    () =>
      subscribeFormationCallIn((f) => {
        if (f.status !== "standby") {
          pushCommsLine(null, `${f.name} is already out with her raid — she's in the field, not on standby.`, true);
        } else if (!f.heroName) {
          pushCommsLine(null, `${f.name} — no leader: she doesn't go out. Give her a leader in the Formation Room and she'll march.`, true);
        } else {
          pushCommsLine(null, `${f.name} stands ready under ${f.heroName}${f.composition ? ` — ${f.composition}` : ""}${f.shortages ? ` · ${f.shortages}` : ""}. No road runs a fresh formation into a standing fight: formations enter at the deploy, before the fight is joined. She marches from the Formations deck.`, true);
        }
      }),
    [],
  );

  // THE RALLY-BOARD DOOR (rally finish, Nov 12 2026): the JOIN card's
  // "Create a rally" door asks for the board — land on the Alliance
  // tab, where the muster board and its creation form stand.
  useEffect(
    () =>
      subscribeRallyEntry(() => {
        if (takeRallyEntry()) switchTab("alliance");
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // FIRST-VISIT WALKTHROUGHS — RETIRED (owner, Nov 22 2026): entering
  // a place no longer introduces it unasked. The two auto-fire
  // enterPlace effects that stood here (tab entries + the store's
  // first opening) are gone with the pop-up family: help is
  // summoned, never pushed. The walkthrough CONTENT survives where
  // the player asks for it — the Learn home's replay doors
  // (replayWalkthrough) and the helm officer's show-throughs
  // (game/help-guide.ts) — and the school's once-only records stay
  // as they were, simply never fired by an arrival.

  // RAID RESPOND (owner 2026-10-04): "where is the respond button, how do we
  // even respond?" The war band's real response to an incoming raid is a
  // defense rally — the alliance musters and pledges against this raid.
  // Returns null on success (the caller clears/navigates), or an inline
  // error message when the rally can't be called (Hans's UI rule: the button
  // stays visible and tapping says what's missing).
  // HIVE RELOCATION (owner 2026-10-04, WS-E): "Relocate to hive" → globe
  // pick-mode → confirm. Returns null on success, or an inline error
  // message when the move can't happen (Hans's UI rule: the button stays
  // tappable and explains).
  const relocateColony = async (lat: number, lon: number): Promise<string | null> => {
    const res: any = await act(
      () => relocateColonyFn({ data: { token: token!, lat, lon } }),
      "relocate",
    );
    if (res && res.ok === false) {
      return res.errorKey ? timeTokenRefusalText(t, res.errorKey) : (res.error ?? "Relocation refused.");
    }
    if (!res || !res.ok) return t("play.errors.cradleBroke", "Something broke in the Cradle.");
    return null;
  };

  const respondToIncomingRaid = async (input: {
    raidId: string;
    nodeName: string;
    landsAt: number;
  }): Promise<string | null> => {
    const me = state?.gameId ?? "";
    const a = state ? allianceOf(state, me) : null;
    // One defense rally per raid: if the war band already mustered for this
    // raid, just take the player there instead of calling a second one.
    const existing = a
      ? openRallies(state!, a.id).find(
          (r) => r.target.kind === "defense-point" && r.target.zoneId === input.raidId,
        )
      : null;
    if (existing) {
      await act(() => acknowledgeRaidAlarmFn({ data: { token: token! } }), "alarm");
      switchTab("battles");
      return null;
    }
    const res = await act(
      () =>
        rallyCreateFn({
          data: {
            token: token!,
            name: `Defense of ${input.nodeName}`.slice(0, 60),
            targetKind: "defense-point",
            targetLabel: input.nodeName,
            zoneId: input.raidId,
            launchAt: input.landsAt,
          },
        }),
      "rally",
    );
    if (!res || res.ok === false) {
      // act() already flashed; the klaxon overlay sits above the toast, so
      // return the reason for the overlay's own inline error line.
      return res?.error || t("play.errors.serverUnreachable", "Failed to reach the server.");
    }
    // Rally called — clear the klaxon and take them to the war band where the
    // rally is mustering pledges.
    await act(() => acknowledgeRaidAlarmFn({ data: { token: token! } }), "alarm");
    switchTab("battles");
    return null;
  };

  const toggleMute = () => {
    const next = sound.toggleMute();
    // §5.1: a mute press must be silent within one frame, so the voice engine is
    // told in the SAME tick (the state update only redraws the chip).
    voiceEngine.setMuted(next);
    setMuted(next);
  };

  const doLogout = async () => {
    if (token) { try { await logoutFn({ data: { token } }); } catch { /* ignore */ } }
    localLogout();
  };

  const [showServerSelect, setShowServerSelect] = useState(false);
  const doSignup = async (username: string, password: string, email?: string): Promise<string | null> => {
    const res = await signupFn({ data: { username, password, email } });
    if (res.ok && res.token) {
      storeToken(res.token);
      setToken(res.token);
      setSignedIn(true);
      setState(null);
      // THE DOOR (spec D2): if the visitor claimed a world on the landing
      // StarMap and that world is THIS deployment, the claim already
      // happened — skip the in-play StarMap (the same pick a second time)
      // and go straight to founding. The stash is consumed either way it
      // is read past this point; a claim for another deployment keeps the
      // standing server-select flow.
      const stash = readDoorStash();
      const claimed = stash ? KNOWN_SERVERS.find((s) => s.id === stash.world) : undefined;
      let sameWorld = false;
      if (claimed) {
        try {
          sameWorld = new URL(claimed.url).origin === window.location.origin;
        } catch {
          sameWorld = false;
        }
      }
      if (sameWorld) {
        clearDoorStash();
        setShowServerSelect(false);
      } else {
        setShowServerSelect(true);
      }
      return null;
    }
    return res.error || t("play.auth.signupFailed", "Sign up failed.");
  };

  const doLogin = async (username: string, password: string): Promise<string | null> => {
    const res = await loginFn({ data: { username, password } });
    if (res.ok && res.token) {
      storeToken(res.token);
      setToken(res.token);
      setSignedIn(true);
      setState(null);
      return null;
    }
    return res.error || t("play.auth.loginFailed", "Log in failed.");
  };

  // ---- THE FALL: leaving the height (opening-prologue-spec §3) ----
  // The height is its own seat in the account, so "leave" is a plain hand-back
  // to a colony of the player's own. If they have no other colony yet they
  // simply stay where they are — the button can never strand anyone.
  const doLeaveAct1 = async (): Promise<void> => {
    sound.click();
    const res = await leaveActOneFn({ data: { token: token! } }).catch(() => null);
    if (!res) { flash(t("play.errors.serverUnreachable", "Failed to reach the server.")); return; }
    if (res.signedOut) { localLogout(); return; }
    if (res.ok && res.state) {
      setState(res.state);
      setActiveGameId(res.activeGameId ?? null);
      setTab("colony");
      sound.success();
      flash(t("play.games.backAtColony", "Back at your colony."));
      return;
    }
    flash(res.error || t("play.errors.leaveField", "Could not leave the field."));
  };
  // ---- Games modal actions (return server-side error string or null = ok) ----

  // One founding call, judged into outcomes (THE FOUNDING WAIT, Nov 22
  // 2026). "unreachable" is kept apart from a true refusal on purpose:
  // when the wire fails, the server may already have founded the colony
  // (the save precedes the response) — only a re-check read may deliver
  // that verdict, never a guess dressed as an error.
  type CreateOutcome =
    | { kind: "ok"; state: GameState; activeGameId: string | null }
    | { kind: "signedOut" }
    | { kind: "refused"; error: string }
    | { kind: "unreachable" };

  const attemptCreate = async (name: string, race: RaceId, foundingKey?: string): Promise<CreateOutcome> => {
    sound.click();
    const res = await createGameFn({ data: { token: token!, name, race, foundingKey } }).catch(() => null);
    if (!res) return { kind: "unreachable" };
    if (res.signedOut) return { kind: "signedOut" };
    if (res.ok && res.state) return { kind: "ok", state: res.state, activeGameId: res.activeGameId ?? null };
    return { kind: "refused", error: res.error || t("play.errors.foundColony", "Could not found the colony.") };
  };

  const applyCreated = (outcome: Extract<CreateOutcome, { kind: "ok" }>) => {
    setState(outcome.state);
    setActiveGameId(outcome.activeGameId);
    setGamesOpen(false);
    // A founding just happened in this session: the placement step
    // stands next (render gate below) so the new colony CHOOSES its
    // ground via placeHomeColonyFn instead of silently keeping the
    // surveyed section.
    setFoundingStepFor(outcome.state.gameId ?? outcome.activeGameId ?? null);
    sound.success();
  };

  const doCreate = async (name: string, race: RaceId): Promise<string | null> => {
    const outcome = await attemptCreate(name, race);
    if (outcome.kind === "unreachable") return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (outcome.kind === "signedOut") { localLogout(); return null; }
    if (outcome.kind === "refused") return outcome.error;
    applyCreated(outcome);
    return null;
  };

  // Founding-flow entry point (owner P0 2026-10-05): the RaceSelect "Found The
  // Cradle" button must NEVER silently do nothing. Previously the inline
  // onStart wrapper discarded doCreate's error string (and silently returned
  // when the token wasn't ready), so a server-side refusal — e.g. the race
  // lock rejecting a race the client wrongly offered — left new players
  // staring at a dead button with no feedback. Every failure now flashes.
  //
  // THE FOUNDING WAIT (Nov 22 2026) extends that law to the wait itself:
  // the tap opens an arc on the wait machine (game/founding-wait.ts) and
  // the arc owns this screen until a verdict lands. A founding promise
  // that never settles can no longer freeze the screen — past the
  // threshold the "Taking a while — tap to check again" panel stands,
  // and the exit stands from the first second.
  const settleFoundOutcome = (attempt: { name: string; race: RaceId; key: string }, outcome: CreateOutcome): void => {
    // An answer that arrives after the arc closed — the player left, or
    // a check / the state poll already walked them in — is dropped,
    // never applied over the player's new place.
    if (foundAttemptRef.current !== attempt) return;
    if (outcome.kind === "ok") {
      applyCreated(outcome);
      closeFoundArc();
      if (token) noteTutEvent({ name: "colony" });
    } else if (outcome.kind === "signedOut") {
      localLogout();
      closeFoundArc();
    } else if (outcome.kind === "refused") {
      closeFoundArc();
      flash(outcome.error);
    } else {
      // The wire failed: the founding may already stand server-side
      // (the save precedes the response). The arc does not end on a
      // guess — it drops into the slow state, where the re-check read
      // delivers the verdict.
      dispatchFoundWait({ type: "create-unreachable", now: Date.now() });
    }
  };

  const doFound = async (name: string, race: RaceId): Promise<void> => {
    if (!token) {
      flash(t("play.errors.noSession", "Session not ready — wait a moment and try again."));
      return;
    }
    if (busy || foundingWaitIsOpen(foundWaitRef.current)) return;
    setBusy(true);
    const attempt = { name, race, key: newFoundingKey() };
    foundAttemptRef.current = attempt;
    dispatchFoundWait({ type: "start", now: Date.now() });
    const outcome = await attemptCreate(name, race, attempt.key);
    settleFoundOutcome(attempt, outcome);
  };

  // THE CHECK (Nov 22 2026): a READ, never a second founding. getState
  // is the same load the boot path and the 4s poll ride: if the server
  // settled the founding, the colony stands in its answer and the
  // player walks in exactly as a fresh load walks in — placement step
  // included. If no colony stands, the machine's line says exactly
  // that, and the door stands for another check.
  const doCheckFounding = async (): Promise<void> => {
    const attempt = foundAttemptRef.current;
    if (!attempt || !token) return;
    if (foundWaitRef.current.phase !== "slow") return;
    dispatchFoundWait({ type: "check-start", now: Date.now() });
    const s = await getState({ data: { token } }).catch(() => null);
    if (foundAttemptRef.current !== attempt) return; // arc closed mid-read
    if (!s) {
      dispatchFoundWait({ type: "check-failed" });
      return;
    }
    if (s.signedOut) {
      localLogout();
      closeFoundArc();
      return;
    }
    if (s.ok && s.state && s.state.race) {
      applyState(s.state);
      setGames(s.games ?? []);
      setActiveGameId(s.activeGameId ?? s.state.gameId ?? null);
      if (s.username) setUsername(s.username);
      if (typeof s.showFirstRunNotice === "boolean") setFirstRunNotice(s.showFirstRunNotice);
      setFoundingStepFor(s.state.gameId ?? null);
      closeFoundArc();
      if (token) noteTutEvent({ name: "colony" });
      sound.success();
      flash(t("founding.wait.foundFlash", "Your colony stands — welcome in."));
      return;
    }
    dispatchFoundWait({ type: "check-empty" });
  };

  // THE RETRY (Nov 22 2026): stands only in the machine's proven-safe
  // state — the first try known dead at the wire AND a check having
  // proved no colony stands. It re-sends the SAME founding key, so even
  // a first try that secretly landed is answered server-side with that
  // same colony. A retry can never found a second colony.
  const doRetryFound = async (): Promise<void> => {
    const attempt = foundAttemptRef.current;
    if (!attempt) return;
    if (!foundingWaitCanRetry(foundWaitRef.current)) return;
    dispatchFoundWait({ type: "retry-start", now: Date.now() });
    const outcome = await attemptCreate(attempt.name, attempt.race, attempt.key);
    settleFoundOutcome(attempt, outcome);
  };

  // THE EXIT (Nov 22 2026): the founding screens' standing back door.
  // Sign-out is the exit that always tells the truth: it stands in
  // every state of the wait, and a founding that lands after the player
  // left is simply found at their next sign-in — the boot load walks
  // them in. (A local state-clear would lie: the 4s poll would restore
  // the slot and yank the player back onto this screen.)
  const doExitFounding = (): void => {
    closeFoundArc();
    localLogout();
  };

  const doSwitch = async (gameId: string): Promise<string | null> => {
    sound.click();
    const res = await switchGameFn({ data: { token: token!, gameId } }).catch(() => null);
    if (!res) return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (res.signedOut) { localLogout(); return null; }
    if (res.ok && res.state) {
      setState(res.state);
      setActiveGameId(res.activeGameId ?? gameId);
      setGamesOpen(false);
      sound.success();
      return null;
    }
    return res.error || t("play.errors.switchColonies", "Could not switch colonies.");
  };

  const doReset = async (gameId: string): Promise<string | null> => {
    const res = await resetGameFn({ data: { token: token!, gameId } }).catch(() => null);
    if (!res) return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (res.signedOut) { localLogout(); return null; }
    if (res.ok && res.state) {
      prevStateRef.current = null;
      setState(res.state);
      setActiveGameId(gameId);
      setGamesOpen(false);
      sound.success();
      flash(t("play.games.colonyWiped", "Colony wiped. Choose a new legend and name to found it again."));
      return null;
    }
    return res.error || t("play.errors.resetColony", "Could not reset the colony.");
  };

  const doDelete = async (gameId: string): Promise<string | null> => {
    const res = await deleteGameFn({ data: { token: token!, gameId } }).catch(() => null);
    if (!res) return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (res.signedOut) { localLogout(); return null; }
    if (res.ok) {
      sound.success();
      await refresh();
      return null;
    }
    return res.error || t("play.errors.deleteColony", "Could not delete the colony.");
  };

  // Confirming deletion no longer deletes (owner Oct 24 2026): the server
  // verifies username + password and SCHEDULES the deletion 24h out. The
  // player stays signed in; the panel shows the execute time and a Cancel.
  const doTrash = async (u: string, p: string): Promise<string | null> => {
    const res = await trashAccountFn({ data: { token: token!, username: u, password: p } }).catch(() => null);
    if (!res) return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (res.signedOut) { localLogout(); return null; }
    if (res.ok && res.pendingDeletion) {
      setDeletionExecuteAt(res.executeAt ?? null);
      sound.success();
      flash(t("play.games.deletionScheduled", "Deletion scheduled for {when}. You can cancel any time before then.", { when: res.executeAt ? new Date(res.executeAt).toLocaleString() : "" }));
      return null;
    }
    return res.error || t("play.errors.deleteAccount", "Could not delete the account.");
  };

  const doCancelDeletion = async (): Promise<string | null> => {
    const res = await cancelAccountDeletionFn({ data: { token: token! } }).catch(() => null);
    if (!res) return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (res.signedOut) { localLogout(); return null; }
    if (res.ok) {
      setDeletionExecuteAt(null);
      sound.success();
      flash(t("play.games.deletionCancelled", "Deletion cancelled. Your account is safe."));
      return null;
    }
    return res.error || t("play.errors.deleteAccount", "Could not delete the account.");
  };

  // ACCOUNT RECOVERY (Nov 6 2026) — the Forgot door's one call. The
  // server answers identically whether or not the identifier resolves;
  // the result only carries whether reset mail is configured here, so
  // the panel can tell that one plain truth. Null = server unreachable.
  const doForgot = async (identifier: string): Promise<{ mailConfigured: boolean } | null> => {
    const res = await requestPasswordResetFn({ data: { identifier } }).catch(() => null);
    if (!res) return null;
    return { mailConfigured: res.mailConfigured };
  };

  // Attach/change the recovery email. The server verifies the current
  // password before it moves the address (auth.setAccountEmail).
  const doSetEmail = async (email: string, currentPassword: string): Promise<string | null> => {
    const res = await setAccountEmailFn({ data: { token: token!, email, currentPassword } }).catch(() => null);
    if (!res) return t("play.errors.serverUnreachable", "Failed to reach the server.");
    if (res.signedOut) { localLogout(); return null; }
    if (res.ok) {
      setAccountEmail(res.email ?? null);
      sound.success();
      flash(t("play.account.emailSaved", "Email saved — that's where a reset link will go."));
      return null;
    }
    return res.error || t("play.account.emailFailed", "Could not save the email.");
  };

  // Read the email on file whenever a session stands up, beside the
  // deletion standing read above.
  useEffect(() => {
    if (!token || signedIn !== true) return;
    let live = true;
    accountEmailFn({ data: { token } })
      .then((res) => {
        if (!live || !res) return;
        if (res.signedOut) { localLogout(); return; }
        if (res.ok) setAccountEmail(res.email ?? null);
      })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, signedIn]);

  // Read the deletion standing whenever a session stands up, so a player
  // who scheduled deletion on any device sees the countdown + Cancel here.
  useEffect(() => {
    if (!token || signedIn !== true) return;
    let live = true;
    accountDeletionStatusFn({ data: { token } })
      .then((res) => {
        if (!live || !res) return;
        if (res.signedOut) { localLogout(); return; }
        if (res.ok && res.pendingDeletion) setDeletionExecuteAt(res.executeAt ?? null);
      })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, signedIn]);

  // Not yet resolved a persisted session.
  if (signedIn === null) {
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200 flex items-center justify-center">
        {restoreUnreachable ? (
          <div className="flex flex-col items-center gap-4 px-6 text-center">
            <div className="text-xl">{t("play.app.unreachable", "Can't reach the world right now.")}</div>
            <p className="max-w-md text-sm text-gray-400">
              {t("play.app.unreachableHint", "Your session is safe on this device — this is a connection problem, not a sign-out. Check your signal, then try again.")}
            </p>
            <button
              type="button"
              data-testid="restore-retry"
              onClick={() => setRestoreNonce((n) => n + 1)}
              className="flex min-h-[52px] items-center rounded-full border border-amber-300/60 bg-black/85 px-7 text-sm font-bold uppercase tracking-[0.25em] text-amber-200 shadow-2xl hover:bg-black"
            >
              {t("play.app.retry", "Try again")}
            </button>
          </div>
        ) : (
          <div className="animate-pulse text-xl">{t("play.app.waking", "Waking the Cradle…")}</div>
        )}
      </div>
    );
  }

  // Signed out — show sign-up / login. THE DOOR (spec D1): a visitor who
  // claimed a world on the landing first meets the guided battle (the
  // DoorBattle gate decides from the claim stash); the account follows
  // the fight, never the other way round.
  if (signedIn === false) {
    return (
      <DoorBattle>
        <AuthScreen busy={busy} onSignup={doSignup} onLogin={doLogin} onForgot={doForgot} />
      </DoorBattle>
    );
  }

  // Signed in but has no active game:
  //  - fresh signup → server select (pick a world = pick a race)
  //  - no colonies at all  → first-run "Found a Colony" (race select)
  //  - colonies exist but none active → colony picker screen
  if (!state) {
    if (showServerSelect) {
      const handleServerPick = (server: KnownServer) => {
        // Same origin = this server: dismiss and continue to colony founding.
        // Different origin = navigate there (separate deployment + database).
        try {
          const target = new URL(server.url);
          if (target.origin === window.location.origin) {
            setShowServerSelect(false);
            return;
          }
        } catch { /* fall through to navigate */ }
        // THE CROSSING (funnel fix, Nov 25 2026): same law as the
        // landing door — an away pick lands in the world's /play with
        // the claim and language riding the URL, never on its landing.
        window.location.href = buildDoorArrivalUrl(server, deviceSnapshot().lang);
      };
      return (
        <div className="min-h-screen bg-[#070910] text-gray-200">
          <StarMap onSelect={handleServerPick} />
        </div>
      );
    }
    if (!games || games.length === 0) {
      return (
        <div className="min-h-screen bg-[#070910] text-gray-200">
          <RaceSelect busy={busy} onStart={(name, race) => { void doFound(name, race); }}
            wait={foundWait}
            onCheck={() => { void doCheckFounding(); }}
            onRetry={() => { void doRetryFound(); }}
            onExit={doExitFounding} />
          <TutorialHost />
          {/* THE DOOR (spec D8′): no FirstRunNudge over the founding
              screen — the nudge first appears in the shell, one screen
              later, instead of standing over the naming minute. */}
          {toast && <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/85 border border-amber-400/40 px-4 py-2 text-sm text-amber-100 max-w-md shadow-lg">{toast}</div>}
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200">
        {firstRunNotice && <FirstRunNudge onDismiss={dismissNudge} />}
        <GamesPanel
          forced
          games={games}
          activeGameId={activeGameId}
          username={username}
          busy={busy}
          onPlay={doSwitch}
          onReset={doReset}
          onDelete={doDelete}
          onCreate={doCreate}
          onTrash={doTrash}
          deletionExecuteAt={deletionExecuteAt}
          onCancelDeletion={doCancelDeletion}
          accountEmail={accountEmail}
          onSetEmail={doSetEmail}
          flash={flash}
        />
        {toast && <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/85 border border-amber-400/40 px-4 py-2 text-sm text-amber-100 max-w-md shadow-lg">{toast}</div>}
      </div>
    );
  }

  // A Reset wiped this game's progress back to the race-selection screen: the
  // slot still exists but has no race yet — pick a NEW race AND name for it.
  if (state && !state.race) {
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200">
        {/* Spec D8′: the reset re-founding screen is a founding screen —
            no FirstRunNudge over it either. */}
        <RaceSelect busy={busy} resetNote
          onStart={(name, race) => { void doFound(name, race); }}
          wait={foundWait}
          onCheck={() => { void doCheckFounding(); }}
          onRetry={() => { void doRetryFound(); }}
          onExit={doExitFounding} />
        <TutorialHost />
        {toast && <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/85 border border-amber-400/40 px-4 py-2 text-sm text-amber-100 max-w-md shadow-lg">{toast}</div>}
      </div>
    );
  }

  // FOUNDING PLACEMENT STEP (Wave 5 wiring, Nov 9 2026): stands
  // between a fresh founding and the shell — the shell (and its
  // prologue serve, which waits for a clear screen) stands one screen
  // later, exactly like the founding screens above. THE DOOR,
  // REPAIRED (Part A fix, Nov 10 2026): the gate is the session flag
  // OR the colony's own standing truth (foundingStepStands) — a
  // founder who reloads, restarts the app, or is interrupted
  // mid-choice still finds this door standing when they come back,
  // for the whole 7-day window, until they place or settle.
  if (
    token &&
    state.gameId &&
    ((foundingStepFor === state.gameId && foundingPlacementAvailable(state, now)) ||
      foundingStepStands(state, now, foundingSettled))
  ) {
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200">
        <FoundingPlacement
          state={state}
          now={now}
          token={token}
          onDone={(placed) => {
            setFoundingStepFor(null);
            if (!placed && state.gameId) markFoundingSettled(state.gameId);
            void refresh();
            if (placed) flash(t("founding.place.doneFlash", "Your colony stands on {section}.", { section: placed }));
          }}
          onMessage={(colonyName) => {
            // The game's own comms door: open the chat on a thread
            // with that colony. The thread stands in the chat store;
            // the chat window opens over the shell the founder lands
            // in when they place or settle.
            openChat();
            void startThread(colonyName);
          }}
        />
        {toast && <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/85 border border-amber-400/40 px-4 py-2 text-sm text-amber-100 max-w-md shadow-lg">{toast}</div>}
      </div>
    );
  }

  const activeSummary = games?.find((g) => g.gameId === state.gameId);
  // Nav badges come from the closed predicate list (game/nav-badges.ts) — a dot
  // always means "an action is available here", never a notification (§1.3).
  const badges = navBadges(state, tab);
  // THE APPOINTMENT'S SHADOW (Nov 8 2026): the Settings teaching beat
  // (TutorialHost) must never stack on the Adjutant's appointment
  // card — a story beat owns the school's corner first. The card's
  // own due-ness (AdjutantAppointment) also reads state; this is the
  // same state-side measure, computed here so the beat's gate can see
  // it: the adjutant earned, not holding the post, not deferred. (The
  // card's local one-session dismiss is its own; the beat patiently
  // waits it out rather than ever sharing the corner.)
  // PER-RACE (Nov 12 2026): "the adjutant" is THIS colony's posting —
  // the race's own hero — resolved from the granted record.
  const myAdjutant = playerAdjutant(state);
  return (
    <div className="min-h-screen bg-[#070910] text-gray-200">
      {/* PRESENCE (Nov 9 2026): RETURN TO AVATAR stands over every
          tab of this shell — the Cradle and its module pages, the
          Circuit, the beachhead stage and the battle board inside
          it — whenever his avatar stands in the field and he is not
          on the ground with it. It renders nothing without a stand. */}
      <ReturnToAvatar state={state} token={token ?? undefined} />
      {/* THE TRANSIT LINE (owner, Nov 13 2026): a crossing in
          progress stands on every surface — destination, countdown,
          leg — and its tap walks back to the owning sheet/panel.
          Mounted at the root like ReturnToAvatar, over every branch
          the shell hosts; the read is game/crossings.ts's one read. */}
      <TransitLine state={state} />
      <TutorialHost crew={crewFromHeroes(state.prologue?.heroes)} attackerRace={state.race} currentTab={tab} />
      {/* THE APPOINTMENT (the Adjutant, Nov 1 2026): the first-entry
          card that teaches the appointment verb by spending it on him.
          Both buttons are the game's REAL writes — assignFieldHeroFn
          and deferFieldAssignmentFn — through the same act() plumbing
          the Exploration room's pop-up uses. */}
      <AdjutantAppointment
        state={state}
        onAssign={() =>
          void act(
            () => assignFieldHeroFn({ data: { token: token!, field: ADJUTANT_FIELD, heroId: myAdjutant.def.id } }),
            "escort",
          )
        }
        onDefer={() =>
          void act(() => deferFieldAssignmentFn({ data: { token: token!, field: ADJUTANT_FIELD } }), "escort")
        }
      />
      {arrivalWorldId && (
        <ArrivalPage
          state={state}
          now={now}
          token={token ?? undefined}
          worldId={arrivalWorldId}
          onClose={() => setArrivalWorldId(null)}
        />
      )}
      {tab === "camp" ? (
        <StageBoundary stage="camp" onBack={() => switchTab("colony")} backLabel="the Cradle">
        <CampStage
          state={state}
          onEnter={(t) => switchTab(t)}
          onOpenMailbox={() => { setMailboxOpen(true); sound.click(); }}
          onClose={() => { switchTab("colony"); requestAnimationFrame(() => document.getElementById("nav-tab-camp")?.focus()); }}
        />
        </StageBoundary>
      ) : tab === "room-command" ? (
        <StageBoundary stage="room-command" onBack={() => switchTab("camp")} backLabel="Camp">
        <CommandCenterRoom state={state} now={now} raceId={state.race} onLeave={() => switchTab("camp")} onNavigate={(t) => switchTab(t)} onOpenOfficer={() => { openWindow("help-guide"); sound.click(); }} />
        </StageBoundary>
      ) : tab === "room-barracks" ? (
        <StageBoundary stage="room-barracks" onBack={() => switchTab("camp")} backLabel="Camp">
        <BarracksRoom state={state} now={now} raceId={state.race} onLeave={() => switchTab("camp")} onNavigate={(t) => switchTab(t)} onOpenMailbox={() => { setMailboxOpen(true); sound.click(); }} onAssignField={(field, heroId) => act(() => assignFieldHeroFn({ data: { token: token!, field, heroId } }), "escort")} onSaveFormationPlan={(formationId, plan) => act(() => saveFormationPlanFn({ data: { token: token!, formationId, plan } }), "save formation plan")} onMuster={(type, count, tier) => act(() => musterTroopsFn({ data: { token: token!, type, count, tier: tier ?? 1 } }), "muster")} onQueueTroops={(type, count, tier) => act(() => queuesFn({ data: { token: token!, queue: "troops", op: "add", type, count, tier: tier ?? 1 } }), "queue muster")} onDropQueuedTroops={(itemId) => act(() => queuesFn({ data: { token: token!, queue: "troops", op: "drop", itemId } }), "drop queued muster")} onClearTroopQueue={() => act(() => queuesFn({ data: { token: token!, queue: "troops", op: "clear" } }), "clear build queue")} />
        </StageBoundary>
      ) : tab === "room-forge" ? (
        <StageBoundary stage="room-forge" onBack={() => switchTab("camp")} backLabel="Camp">
        <ForgeRoom
          state={state}
          now={now}
          busy={busy}
          raceId={state.race}
          onLeave={() => switchTab("camp")}
          onNavigate={(t) => switchTab(t)}
          onProdSync={() => act(() => productionSyncFn({ data: { token: token! } }), "build")}
          onProdRefine={(batches) => act(() => productionRefineFn({ data: { token: token!, batches } }), "refine")}
          onProdStart={(kind, ref, tier) => act(() => productionStartFn({ data: { token: token!, kind, ref, tier, forge: true } }), "build")}
          onProdRepair={(itemId) => act(() => productionRepairFn({ data: { token: token!, itemId } }), "build")}
          onRefinePlasma={() => act(() => refinePlasmaFn({ data: { token: token! } }), "refine")}
          onForgeTend={(action) => act(() => forgeTendFn({ data: { token: token!, action } }), "build")}
          onForgeRoll={(recipeId, requestId) => act(() => forgeRollFn({ data: { token: token!, recipeId, requestId } }), "build")}
          onForgeMelt={(itemId) => act(() => forgeMeltFn({ data: { token: token!, itemId } }), "success")}
        />
        </StageBoundary>
      ) : tab === "room-shipyard" ? (
        <StageBoundary stage="room-shipyard" onBack={() => switchTab("camp")} backLabel="Camp">
        <ShipyardRoom
          state={state}
          now={now}
          token={token ?? undefined}
          raceId={state.race}
          onLeave={() => switchTab("camp")}
          onNavigate={(t) => switchTab(t)}
          onAction={(fn, label) => act(fn, label)}
          onVehicleFit={(vehicle, change, fitCtx) => act(() => applyVehicleFitFn({ data: { token: token!, vehicle, change, atBase: fitCtx.atBase, moving: fitCtx.moving } }), "success")}
        />
        </StageBoundary>
      ) : tab === "room-buggy" ? (
        <StageBoundary stage="room-buggy" onBack={() => switchTab("camp")} backLabel="Camp">
        <BuggyCockpitRoom state={state} raceId={state.race} onLeave={() => switchTab("camp")} onGetIn={() => getInMachine("buggy")} />
        </StageBoundary>
      ) : tab === "room-ship" ? (
        <StageBoundary stage="room-ship" onBack={() => switchTab("camp")} backLabel="Camp">
        <ShipCockpitRoom state={state} raceId={state.race} onLeave={() => switchTab("camp")} onNavigate={(t) => switchTab(t)} onAssignField={(field, heroId) => act(() => assignFieldHeroFn({ data: { token: token!, field, heroId } }), "escort")} onOpenComms={() => { openWindow("comms"); sound.click(); }} onGetIn={() => getInMachine("ship")} />
        </StageBoundary>
      ) : tab === "room-proving" ? (
        <StageBoundary stage="room-proving" onBack={() => switchTab("camp")} backLabel="Camp">
        <ProvingGroundRoom raceId={state.race} onLeave={() => switchTab("camp")} />
        </StageBoundary>
      ) : tab === "room-formation" ? (
        <StageBoundary stage="room-formation" onBack={() => switchTab("camp")} backLabel="Camp">
        <FormationRoom state={state} raceId={state.race} onLeave={() => switchTab("camp")} onOpenOfficer={() => { openWindow("help-guide"); sound.click(); }} onSaveFormationPlan={(formationId, plan) => act(() => saveFormationPlanFn({ data: { token: token!, formationId, plan } }), "save formation plan")} onLoadTroops={async (formationId, shipId, type, count) => { const res = await act(() => loadFormationTroopsFn({ data: { token: token!, formationId, shipId, type, count } }), "load formation troops"); return !!res?.ok; }} onUnloadTroops={async (formationId, shipId, type, count) => { const res = await act(() => unloadFormationTroopsFn({ data: { token: token!, formationId, shipId, type, count } }), "unload formation troops"); return !!res?.ok; }} onDeleteFormation={async (formationId) => { const res = await act(() => deleteFormationFn({ data: { token: token!, formationId } }), "break down formation"); return !!res?.ok; }} onSetLocked={async (formationId, locked) => { const res = await act(() => setFormationLockedFn({ data: { token: token!, formationId, locked } }), locked ? "lock formation" : "unlock formation"); return !!res?.ok; }} onSetLeader={async (formationId, heroId) => { const res = await act(() => setFormationLeaderFn({ data: { token: token!, formationId, heroId } }), heroId ? "set formation leader" : "clear formation leader"); return !!res?.ok; }} onSquadLibrary={(library) => { squadLibrarySyncFn({ data: { token: token!, library } }).catch(() => {}); }} onCreateFormation={async (name, type, heroId) => {
          // MAKE (Formation Room re-carry, Nov 24 2026): the room's
          // CARVE NEW stone fires the real create verb; the new
          // formation is found in the returned state the same way
          // the Formations tab's muster finds it (name + leader).
          try {
            // The created formation is found by NEW ID, never by name:
            // the engine files a taken name under the next free number
            // (distinctFormationName), so a name match could land on
            // the older twin instead of the one just carved.
            const beforeIds = new Set((state.formations?.formations ?? []).map((f) => f.id));
            const res = await createFormationFn({ data: { token: token!, name, type, heroId } });
            if (res && (res as { signedOut?: boolean }).signedOut) { localLogout(); return null; }
            if (res && (res as { state?: GameState | null }).state) {
              applyState((res as { state: GameState }).state);
              setNow(Date.now());
            }
            if (!res || (res as { ok?: boolean }).ok === false) return null;
            const fresh = (res as { state?: GameState }).state?.formations?.formations ?? [];
            const created = fresh.find((f) => !beforeIds.has(f.id) && f.heroId === heroId);
            return created?.id ?? null;
          } catch { return null; }
        }} />
        </StageBoundary>
      ) : tab === "room-radar" ? (
        <StageBoundary stage="room-radar" onBack={() => switchTab("camp")} backLabel="Camp">
        <RadarRoom state={state} raceId={state.race} onLeave={() => switchTab("camp")} onNavigate={(t) => switchTab(t)} onEmplaceRadar={(beachheadId, bunkerId) => act(() => beachheadOrderFn({ data: { token: token!, beachheadId, bunkerId, verb: "emplace", troops: { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 }, turret: "radar-tower" } }), "emplace")} onWaypoints={(groundId, book) => { waypointsSyncFn({ data: { token: token!, groundId, book } }).catch(() => {}); }} />
        </StageBoundary>
      ) : tab === "room-beachhead" ? (
        <StageBoundary stage="room-beachhead" onBack={() => switchTab("camp")} backLabel="Camp">
        <BeachheadRoom state={state} now={now} raceId={state.race} onLeave={() => switchTab("camp")} onOpenWideWar={() => switchTab("beachhead")} onOrder={(beachheadId, bunkerId, verb, troops, opts) => act(() => beachheadOrderFn({ data: { token: token!, beachheadId, bunkerId, verb, troops, amount: opts?.amount, turret: opts?.turret, emplacedIndex: opts?.emplacedIndex } }), verb)} onForwardBaseShip={(siteId, loadAmount) => act(() => forwardBaseShipFn({ data: { token: token!, siteId, loadAmount } }), "forward base ship")} onForwardBaseLaunch={(siteId) => act(() => forwardBaseLaunchFn({ data: { token: token!, siteId } }), "forward base launch")} />
        </StageBoundary>
      ) : tab === "room-operations" ? (
        <StageBoundary stage="room-operations" onBack={() => switchTab("camp")} backLabel="Camp">
        <OperationsRoom state={state} now={now} raceId={state.race} token={token} onLeave={() => { const back = opsReturn?.tab ?? "camp"; if (opsReturn?.picker) setExpPickerSignal(Date.now()); setOpsReturn(null); setOpsFocusZoneId(null); switchTab(back); }} onNavigate={(t) => switchTab(t)} onEnterBattle={(battleId) => { requestBattleEntry(battleId); switchTab("battles"); }} onLaunchExpedition={(z, s) => act(() => launchFn({ data: { token: token!, zoneId: z, scientists: s } }), "launch")} onCraft={(k, n) => act(() => craftFn({ data: { token: token!, kind: k, count: n, eventId: `sitebox-${Date.now()}` } }), "success")} onFormRaid={() => act(() => createRaidFn({ data: { token: token! } }), "createRaid")} onLaunchRaid={(raidId) => act(() => launchRaidFn({ data: { token: token!, raidId } }), "launchRaid")} onRallySite={({ name, zoneId, heart }) => act(() => rallyCreateFn({ data: { token: token!, name: `Rally at ${name}`.slice(0, 60), targetKind: heart ? "chorus-site" : "defense-point", targetLabel: name, zoneId, launchAt: Date.now() + 30 * 60_000 } }), "rally")} onRespondToRaid={(r) => { void respondToIncomingRaid(r); }} onEnterSiteGround={(zone) => requestReturnToAvatar(siteGroundId(zone.id))} onEnterHomeGround={() => { const hg = homeGroundOf(state); if (hg) requestReturnToAvatar(hg.id); }} onBeginResearch={(t, l) => act(() => beginResearchFn({ data: { token: token!, techId: t, leaderId: l } }), "research")} onOpenStore={() => { setLedgerOpen(true); sound.click(); }} onPrepareSite={(zone, s) => { setOpsFocusZoneId(zone.id); goPrepareAtBench(zone.id, s); }} onGoThere={(dest) => act(() => soloFlightFn({ data: { token: token!, ...goThereFnArgs(dest) } }), "soloFlight")} focusZoneId={opsFocusZoneId} onFocusConsumed={() => setOpsFocusZoneId(null)} />
        </StageBoundary>
      ) : tab === "circuit" ? (
        <StageBoundary stage="circuit" onBack={() => switchTab("colony")} backLabel="the Cradle">
        <CircuitPage
          state={state}
          token={token!}
          focusZoneId={circuitFocusZoneId}
          onFocusConsumed={() => setCircuitFocusZoneId(null)}
          onClose={() => {
            // REMEMBERED RETURN (owner 2026-10-24): a signpost trip's
            // back goes back to where the player came from — the
            // Exploration room (picker reopened if they left from it) or
            // the World — never a generic landing. A plain Circuit entry
            // keeps the standing return to the Cradle.
            const back = circuitOrigin?.tab ?? "colony";
            if (circuitOrigin?.picker) setExpPickerSignal(Date.now());
            setCircuitOrigin(null);
            setCircuitFocusZoneId(null);
            switchTab(back);
            requestAnimationFrame(() => document.getElementById("nav-tab-circuit")?.focus());
          }}
          muted={muted}
          onToggleMute={toggleMute}
          onToggleFullscreen={toggleFullscreen}
        onSettings={() => { setCradleOpen(false); setSettingsOpen(true); }}
          isFullscreen={isFullscreen}
          onLedger={() => { setLedgerOpen(true); sound.click(); }}
          unread={Math.max(0, reports.length - reportsSeen)}
          onReports={() => { reportsSeenRef.current = reports.length; setReportsSeen(reports.length); setReportOpen(true); sound.click(); }}
          onMailbox={() => { setMailboxOpen(true); sound.click(); }}
          // ORBITAL WATCH: the NodeSheet's satellite section upgrades the
          // satellite right in the pop-up — appoint a Leader, no detour.
          onOpenLab={() => { switchTab("lab"); sound.click(); }}
          now={now}
          onBeginResearch={(t, l) => act(() => beginResearchFn({ data: { token: token!, techId: t, leaderId: l } }), "research")}
          // GLOBE BUILD (owner 2026-10-16): the circuit map's node sheets
          // launch explorations in place (the shared site launch pad),
          // and its alert surface rallies the defense through the SAME
          // respond flow the klaxon overlay uses.
          onLaunchExpedition={(z, s) => act(() => launchFn({ data: { token: token!, zoneId: z, scientists: s } }), "launch")}
          // THE EXPLORATION QUEUE (Hans, Nov 26 2026): the pad's line-up
          // door posts through queuesFn — runs launch themselves, in
          // order, as teams come home.
          onQueueExpedition={(z, s) => act(() => queuesFn({ data: { token: token!, queue: "exploration", op: "add", zoneId: z, scientists: s } }), "queue run")}
          onDropQueuedRun={(itemId) => act(() => queuesFn({ data: { token: token!, queue: "exploration", op: "drop", itemId } }), "drop queued run")}
          onClearExplorationQueue={() => act(() => queuesFn({ data: { token: token!, queue: "exploration", op: "clear" } }), "clear exploration queue")}
          onCraft={(k, n) => act(() => craftFn({ data: { token: token!, kind: k, count: n, eventId: `sitebox-${Date.now()}` } }), "success")}
          onPrepareExpedition={goPrepareAtBench}
          sheetZoneId={circuitSheetZoneId}
          onSheetZoneConsumed={() => setCircuitSheetZoneId(null)}
          onRespondToRaid={(r) => respondToIncomingRaid(r)}
        />
        </StageBoundary>
      ) : tab === "beachhead" ? (
        <StageBoundary stage="beachhead" onBack={() => switchTab("colony")} backLabel="the Cradle">
        <BeachheadPage
          state={state}
          now={now}
          token={token ?? undefined}
          onAction={(fn, label) => act(fn, label)}
          onClose={() => { switchTab("colony"); requestAnimationFrame(() => document.getElementById("nav-tab-beachhead")?.focus()); }}
        />
        </StageBoundary>
      ) : (
        <>
      <AppShell
        state={state}
        tab={tab}
        isWide={isWide}
        unread={Math.max(0, reports.length - reportsSeen)}
        busy={busy}
        badges={badges}
        onSwitch={switchTab}
        onIdentity={() => { setCradleOpen(true); sound.click(); }}
        onSettings={() => { setSettingsOpen(true); sound.click(); }}
        onLedger={() => { setLedgerOpen(true); sound.click(); }}
        onLearn={() => { openLearn(); sound.click(); }}
        onHall={() => { openGameHall(); sound.click(); }}
        onOracle={() => { setOracleOpen(true); sound.click(); }}
        onReports={() => { reportsSeenRef.current = reports.length; setReportsSeen(reports.length); setReportOpen(true); sound.click(); }}
        onMailbox={() => { setMailboxOpen(true); sound.click(); }}
        onOpenStores={() => { setCradleOpen(true); sound.click(); }}
        onAlertGo={() => {
          // TRUTH IN DOORS (Nov 24 2026): the chip says "Chorus" — its
          // door flies to the Chorus heart on the globe, chorus layer
          // forced standing. (It used to open the colony tab, a place
          // with no Chorus in it at all.) The chip is the attention
          // gauge, not a strike alert — strikes carry the klaxon
          // overlay and its own doors.
          const heart = chorusHeartGlobePosition();
          requestGlobeFocus(heart.lat, heart.lon, "chorus");
          sound.click();
        }}
        onBack={goBack}
        backTarget={backTarget}
        windowCtx={{
          state,
          now,
          onBeginResearch: (t, l) => act(() => beginResearchFn({ data: { token: token!, techId: t, leaderId: l } }), "research"),
          onVehicleFit: (vehicle, change, fitCtx) => act(() => applyVehicleFitFn({ data: { token: token!, vehicle, change, atBase: fitCtx.atBase, moving: fitCtx.moving } }), "success"),
          onKeeperAttend: (vehicle) => act(() => keeperAttendFn({ data: { token: token!, vehicle } }), "escort"),
          onMachineRefuel: (vehicle, fuel, battery) => act(() => machineRefuelFn({ data: { token: token!, vehicle, fuel, battery } }), "success"),
          onRecoveryVerb: (verb, vehicle) => act(() => recoveryVerbFn({ data: { token: token!, verb, vehicle } }), "success"),
          onUnloadSalvage: () => act(() => unloadSalvageFn({ data: { token: token!, atBase: true } }), "success"),
          onEnterBattle: (battleId) => { requestBattleEntry(battleId); switchTab("battles"); },
          onOfficerCourse: (op, techId) => act(() => officerCourseFn({ data: { token: token!, op, techId } }), "success"),
          token: token ?? undefined,
          onAction: (fn, label) => act(fn, label),
        }}
        token={token ?? undefined}
        onAction={(fn, label) => act(fn, label)}
      >
      {firstRunNotice && tab !== "battles" && <FirstRunNudge onDismiss={dismissNudge} />}
      {toast && <div className="pointer-events-none fixed bottom-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/85 border border-amber-400/40 px-4 py-2 text-sm text-amber-100 max-w-md shadow-lg">{toast}</div>}
      {notifAskOpen && !storyOpen && (
        <div
          data-testid="notif-ask"
          className="fixed bottom-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-1/2 z-50 w-[min(430px,calc(100vw-24px))] -translate-x-1/2 rounded-xl border border-cyan-300/40 bg-black/90 px-4 py-3 shadow-lg backdrop-blur-md"
        >
          <p className="text-[13px] font-bold text-zinc-100">{t("notifAsk.title", "Your team is away")}</p>
          <p className="mt-1 text-[12px] leading-snug text-zinc-300">
            {t(
              "notifAsk.body",
              "Turn on notifications, and their landing calls out on this device instead of sitting silent.",
            )}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              data-testid="notif-ask-yes"
              onClick={() => {
                void answerNotifAsk(true);
              }}
              className="min-h-[44px] flex-1 rounded-lg border border-cyan-300/40 bg-cyan-950/70 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
            >
              {t("notifAsk.yes", "Turn on")}
            </button>
            <button
              type="button"
              data-testid="notif-ask-no"
              onClick={() => {
                void answerNotifAsk(false);
              }}
              className="min-h-[44px] flex-1 rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
            >
              {t("notifAsk.no", "Not now")}
            </button>
          </div>
        </div>
      )}
      {/* THE TAB WINDOWS' BOUNDARY (Beachhead follow-up, Nov 24 2026):
          the AppShell else-branch's tab faces render here, inside the
          shell — until this wrap they stood outside any boundary, so
          one render throw in a tab window unmounted the whole app (the
          last eject door; the stage branches got their boundaries in
          the Beachhead pass). The SAME StageBoundary stands here,
          keyed by tab: each tab mounts its own boundary, a caught tab
          resets when the player switches away and back, and Back
          leaves the fallen window for a standing one — the Cradle for
          every tab, Camp for the Cradle itself (mirroring the camp
          stage's own boundary). On the healthy path the boundary
          renders its children bare — no wrapper node, no layout or
          chrome change. */}
      <StageBoundary
        key={tab}
        stage={`tab-${tab}`}
        onBack={() => switchTab(tab === "colony" ? "camp" : "colony")}
        backLabel={tab === "colony" ? "Camp" : "the Cradle"}
      >
      {tab === "colony" && (
        <CradleScreen
          state={state}
          now={now}
          timeTokens={state.timeTokens ?? {}}
          onPurify={(n) => act(() => purifyFn({ data: { token: token!, spend: n } }), "purify")}
          onSpeedup={(kind, id, sizeId) => act(() => applyTimeTokenFn({ data: { token: token!, sizeId, requestId: crypto.randomUUID(), kind, id } }), "success")}
          onOpenAlliance={() => switchTab("alliance")}
          tokenGrant={claimTokens}
          supplyGrant={claimSupplies}
          onClaim={async () => {
            const r = await act(() => claimDailyRewardFn({ data: { token: token! } }), "success");
            setClaimTokens(r && r.ok && r.granted ? (r.granted.timeTokens ?? null) : null);
            setClaimSupplies(r && r.ok && r.granted && typeof r.granted.supplies === "number" ? r.granted.supplies : null);
          }}
          onDeploy={(d) => act(() => deployFn({ data: { token: token!, domain: d } }), "deploy")}
          onOpenCodex={() => { setCodexOpen(true); sound.tab(); }}
          onOpenStore={() => { setLedgerOpen(true); sound.click(); }}
          onForgeRoll={(recipeId, requestId) => act(() => forgeRollFn({ data: { token: token!, recipeId, requestId } }), "build")}
          onForgeMelt={(itemId) => act(() => forgeMeltFn({ data: { token: token!, itemId } }), "success")}
          onRelicDraw={() => act(() => relicDrawFn({ data: { token: token! } }), "build")}
          onRelicRename={(relicId, name) => act(() => relicRenameFn({ data: { token: token!, relicId, name } }), "success")}
          forgeBusy={busy}
          onField={() => switchTab("battles")}
          onLeaveHeight={doLeaveAct1}
          canLeaveHeight={!!games?.some((g) => g.gameId !== state.gameId && !!g.race)}
          token={token ?? undefined}
          onAction={(fn, label) => act(fn, label)}
          onNavigate={switchTab}
          onCommitSupplies={(z, s) => act(() => launchFn({ data: { token: token!, zoneId: z, scientists: s } }), "launch")}
          onCraftExpedition={(k, n) => act(() => craftFn({ data: { token: token!, kind: k, count: n, eventId: `sitebox-${Date.now()}` } }), "success")}
          onGoLabView={(view) => { setLabViewRequest({ view, nonce: Date.now() }); switchTab("lab"); }}
          onGoWorkshop={(kind) => { setBenchRequest({ kind, nonce: Date.now() }); switchTab("expeditions"); }}
        />
      )}
      {tab === "expeditions" && <ExpeditionTab state={state} now={now} zoneId={expZoneId} arrivalZoneId={expArrival} onDismissArrival={() => setExpArrival(null)} onZoneChange={setExpZoneId} onOpenCircuit={(z, fromPicker) => openCircuitForSite(z, fromPicker)} pickerReopenSignal={expPickerSignal} onPickerReopenConsumed={() => setExpPickerSignal(0)} benchRequest={benchRequest} onBenchRequestConsumed={() => setBenchRequest(null)} onLaunch={(z, s) => act(() => launchFn({ data: { token: token!, zoneId: z, scientists: s } }), "launch")} onFlash={flash} onCraft={(k, n, eventId) => act(() => craftFn({ data: { token: token!, kind: k, count: n, eventId } }), "success")} onDeploy={(d) => act(() => deployFn({ data: { token: token!, domain: d } }), "deploy")} onOpenStore={() => { setLedgerOpen(true); sound.click(); }} onAssignField={(field, heroId) => act(() => assignFieldHeroFn({ data: { token: token!, field, heroId } }), "escort")} onDeferFieldAssignment={(field) => act(() => deferFieldAssignmentFn({ data: { token: token!, field } }), "escort")} onBuildTier={(id) => act(() => startBuildingTierFn({ data: { token: token!, buildingId: id } }), "build")} onGoCradle={() => switchTab("colony")} />}
      {tab === "armory" && <ArmoryTab state={state} now={now} busy={busy} onBuild={(f) => act(() => weaponBuildFn({ data: { token: token!, familyId: f } }), "build")} onBuildPack={(k) => act(() => turretPackBuildFn({ data: { token: token!, kind: k } }), "build")} onBuildExtractorPack={() => act(() => extractorPackBuildFn({ data: { token: token! } }), "build")} onProdSync={() => act(() => productionSyncFn({ data: { token: token! } }), "build")} onProdRefine={(batches) => act(() => productionRefineFn({ data: { token: token!, batches } }), "refine")} onProdStart={(kind, ref, tier) => act(() => productionStartFn({ data: { token: token!, kind, ref, tier } }), "build")} onProdRepair={(itemId) => act(() => productionRepairFn({ data: { token: token!, itemId } }), "build")} onRefine={() => act(() => refinePlasmaFn({ data: { token: token! } }), "refine")} onForgeMelt={(itemId) => act(() => forgeMeltFn({ data: { token: token!, itemId } }), "success")} onGoToResearch={(anchor) => goToLabAnchor(anchor)} onBuildTier={(id) => act(() => startBuildingTierFn({ data: { token: token!, buildingId: id } }), "build")} onGoCradle={() => switchTab("colony")} />}
      {tab === "loadout" && <LoadoutTab state={state} busy={busy} onEquip={(itemId, bearer, slot) => act(() => equipForgeItemFn({ data: { token: token!, itemId, bearer, slot } }), "success")} onUnequip={(itemId) => act(() => unequipForgeItemFn({ data: { token: token!, itemId } }), "success")} onCraftGear={(defId, grade, requestId) => act(() => craftHeroGearFn({ data: { token: token!, defId, grade, requestId } }), "build")} onEquipGear={(itemId, heroId) => act(() => equipHeroGearFn({ data: { token: token!, itemId, heroId } }), "success")} onUnequipGear={(itemId) => act(() => unequipHeroGearFn({ data: { token: token!, itemId } }), "success")} onAssignField={(field, heroId) => act(() => assignFieldHeroFn({ data: { token: token!, field, heroId } }), "escort")} onVehicleFit={(vehicle, change, fitCtx) => act(() => applyVehicleFitFn({ data: { token: token!, vehicle, change, atBase: fitCtx.atBase, moving: fitCtx.moving } }), "success")} onKeeperAttend={(vehicle) => act(() => keeperAttendFn({ data: { token: token!, vehicle } }), "escort")} onMachineRefuel={(vehicle, fuel, battery) => act(() => machineRefuelFn({ data: { token: token!, vehicle, fuel, battery } }), "success")} onRecoveryVerb={(verb, vehicle) => act(() => recoveryVerbFn({ data: { token: token!, verb, vehicle } }), "success")} onUnloadSalvage={() => act(() => unloadSalvageFn({ data: { token: token!, atBase: true } }), "success")} onModifierFit={(partId, hostKind, hostRef) => act(() => modifierFitFn({ data: { token: token!, partId, hostKind: hostKind as "gun" | "squad" | "ship" | "vehicle", hostRef } }), "success")} onModifierUnfit={(hostKind, hostRef) => act(() => modifierUnfitFn({ data: { token: token!, hostKind: hostKind as "gun" | "squad" | "ship" | "vehicle", hostRef } }), "success")} />}
      {/* FORMATIONS (owner 2026-10-04): the dedicated loadout page — raid
          loadouts, exploration loadouts, response teams. One module, one page. */}
      {tab === "formations" && (
        <FormationsTab
          state={state}
          busy={busy}
          token={token}
          onAction={(fn, label) => act(fn, label)}
          onGoToWorld={() => switchTab("world")}
          onGoToBeachhead={() => switchTab("beachhead")}
          onGoCradle={() => switchTab("colony")}
        />
      )}
      {/* BARRACKS (owner 2026-10-04): the dedicated troop-building page — one module, one page. */}
      {tab === "troops" && <TroopsTab state={state} now={now} onMuster={(type, count, tier) => act(() => musterTroopsFn({ data: { token: token!, type, count, tier: tier ?? 1 } }), "muster")} onGoToResearch={() => goToLabAnchor("lab-muster-research")} onRenameSquad={(vector, name) => act(() => renameSquadFn({ data: { token: token!, vector, name } }), "rename squad")} onSetSquadComposition={(vector, picks) => act(() => setSquadCompositionFn({ data: { token: token!, vector, picks } }), "rebuild squad")} onAssignBarracksHero={(heroId) => act(() => assignBarracksHeroFn({ data: { token: token!, heroId } }), "assign barracks hero")} onGoToArena={() => switchTab("arena")} onOpenWarRoom={() => goToWarRoom(switchTab)} onBuildTier={(id) => act(() => startBuildingTierFn({ data: { token: token!, buildingId: id } }), "build")} onGoCradle={() => switchTab("colony")} />}
      {/* HEROES & LEADERS HALL (owner 2026-10-12): one module, one page — the
          roster, attributes, deed tiers and the level ladder. Heroes are
          earned, never bought, and nothing here SELLS anything — but held
          Experience Packs (owner 2026-10-22) are applied here, where the
          heroes are managed; the packs themselves are bought in the Ledger. */}
      {tab === "heroes" && (
        <HeroesHallScreen
          state={state}
          now={now}
          onApplyXpPack={handleApplyXpPack}
          onOpenStore={() => { setLedgerOpen(true); sound.click(); }}
          xpBusyKey={xpApplyKey}
          onAssignField={(field, heroId) => act(() => assignFieldHeroFn({ data: { token: token!, field, heroId } }), "escort")}
          assignBusy={busy}
          onClaimHero={handleClaimHero}
          onClaimVouch={handleClaimVouch}
          claimBusyKey={claimKey}
        />
      )}
      {/* The arena is a permanent fixture — its own tab, not war-gated (owner 2026-10-01). */}
      {tab === "arena" && (
        <ArenaPanel
          state={state}
          token={token ?? undefined}
          onAction={(fn, label) => act(fn, label)}
          onGoToBarracks={() => switchTab("troops")}
          onGoToCradle={() => switchTab("colony")}
          onPracticeLaunched={() => act(() => recordBarracksPracticeFn({ data: { token: token! } }), "arena practice")}
          onEnterBattle={(battleId) => { requestBattleEntry(battleId); switchTab("battles"); }}
        />
      )}
      {/* The war band's own page (owner 2026-10-04): reverb feed, roster,
          settings, shipyard — "don't be afraid to make pages." */}
      {tab === "alliance" && (
        <AllianceTab
          state={state}
          now={now}
          token={token ?? undefined}
          onAction={(fn, label) => act(fn, label)}
          onNavigate={(t) => switchTab(t)}
        />
      )}
      {/* THE WORLD STAGE (owner 2026-10-14): no PageBanner here — the
          globe is a full-screen place you stand in, not a picture band
          over a scroll column. Its title/sub live as scene overlays and
          its panels behind the desk door inside WorldMapView. */}
      {tab === "world" && (
        <WorldMapView
          state={state}
          now={now}
          onClaimHusk={(_colony, key) => act(() => claimHuskFn({ data: { token: token!, key } }), "claimHusk")}
          onFormRaid={() => act(() => createRaidFn({ data: { token: token! } }), "createRaid")}
          onExplore={(colony) => act(() => createGleanFn({ data: { token: token!, colonyKey: `${colony.serverId}:${colony.id}` } }), "createGlean")}
          onSetRaidTarget={(raidId, key) => act(() => setRaidTargetFn({ data: { token: token!, raidId, key } }), "setRaidTarget")}
          onClearRaidTarget={(raidId) => act(() => clearRaidTargetFn({ data: { token: token!, raidId } }), "clearRaidTarget")}
          onAssignRaidShips={(raidId, shipIds) => act(() => assignRaidShipsFn({ data: { token: token!, raidId, shipIds } }), "assignRaidShips")}
          onLoadRaidTroops={(raidId, type, count) => act(() => loadRaidTroopsFn({ data: { token: token!, raidId, type, count } }), "loadRaidTroops")}
          onLoadRaidSupplies={(raidId, amount) => act(() => loadRaidSuppliesFn({ data: { token: token!, raidId, amount } }), "loadRaidSupplies")}
          onLoadRaidChipsets={(raidId, amount) => act(() => loadRaidChipsetsFn({ data: { token: token!, raidId, amount } }), "loadRaidChipsets")}
          onUnloadRaidChipsets={(raidId, amount) => act(() => unloadRaidChipsetsFn({ data: { token: token!, raidId, amount } }), "unloadRaidChipsets")}
          onLaunchRaid={(raidId) => act(() => launchRaidFn({ data: { token: token!, raidId } }), "launchRaid")}
          onDeployRaid={(raidId, deployment, shipsHoldOrbit) => act(() => deployRaidFn({ data: { token: token!, raidId, deployment, shipsHoldOrbit } }), "deployRaid")}
          onJoinRaid={(inviteCode) => act(() => joinRaidFn({ data: { token: token!, inviteCode } }), "joinRaid")}
          onHireDeserters={(raidId, bandId) => act(() => hireDesertersFn({ data: { token: token!, raidId, bandId } }), "hireDeserters")}
          onDismissDeserters={(raidId, bandId) => act(() => dismissDesertersFn({ data: { token: token!, raidId, bandId } }), "dismissDeserters")}
          onTacticalRound={(raidId, orders) => act(() => tacticalRoundFn({ data: { token: token!, raidId, orders } }), "tacticalRound")}
          onQuickResolveTactical={(raidId) => act(() => quickResolveTacticalFn({ data: { token: token!, raidId } }), "quickResolveTactical")}
          onEpitaph={(plaqueId, epitaph) => act(() => setMemorialEpitaphFn({ data: { token: token!, plaqueId, epitaph } }), "setMemorialEpitaph")}
          onRespondToRaid={(r) => respondToIncomingRaid(r)}
          onOpenWarBand={() => switchTab("battles")}
          onEnterArena={() => switchTab("arena")}
          onOpenWarRoom={() => goToWarRoom(switchTab)}
          onOpenTradingPost={() => switchTab("market")}
          onEnterBeachhead={() => switchTab("beachhead")}
          onOpenLab={() => {
            // Land ON the probe research card, not just the Lab's door
            // (owner, Oct 20 2026 — the planet sheet's Go button walks
            // you straight to the research it names). Routed through
            // goToLabAnchor so the Lab's research view is requested
            // first — a scroll to an unmounted anchor silently misses.
            goToLabAnchor("lab-scout-probes");
          }}
          onExploreSite={(zone) => { setExpZoneId(zone.id); setExpArrival(zone.id); switchTab("expeditions"); }}
          onBack={backTarget ? goBack : undefined}
          backTarget={backTarget}
          onOpenCircuitSite={(z) => openCircuitForSite(z)}
          onLaunchSite={(z, s) => act(() => launchFn({ data: { token: token!, zoneId: z, scientists: s } }), "launch")}
          onCraftSite={(k, n) => act(() => craftFn({ data: { token: token!, kind: k, count: n, eventId: `sitebox-${Date.now()}` } }), "success")}
          onPrepareSite={goPrepareAtBench}
          externalFocus={worldFocus}
          onRelocateColony={relocateColony}
          onBuildProbe={() => act(() => buildProbeFn({ data: { token: token! } }), "buildProbe")}
          onLaunchProbe={(sid) => act(() => launchProbeFn({ data: { token: token!, serverId: sid } }), "launchProbe")}
          onLaunchProbePair={(a, b) => act(() => launchProbePairFn({ data: { token: token!, serverIdA: a, serverIdB: b } }), "launchProbe")}
          onCollectProbe={(pid) => act(() => collectProbeFn({ data: { token: token!, probeId: pid } }), "collectProbe")}
          onFlyThere={(sid) => act(() => soloFlightFn({ data: { token: token!, toWorldId: sid } }), "soloFlight")}
          onFlyToPost={(sid) => act(() => soloFlightFn({ data: { token: token!, toWorldId: sid, landAtPost: true } }), "soloFlight")}
          onGoThereOp={(dest) => act(() => soloFlightFn({ data: { token: token!, ...goThereFnArgs(dest) } }), "soloFlight")}
          onFlyHome={() => act(() => soloFlightFn({ data: { token: token!, home: true } }), "soloFlight")}
          onBuildTier={(id) => act(() => startBuildingTierFn({ data: { token: token!, buildingId: id } }), "build")}
          onGoCradle={() => switchTab("colony")}
        />
      )}
      {tab === "market" && (
        <TradingPostTab
          state={state}
          view={marketView}
          onList={async (req) => {
            const res = await act(() => marketListFn({ data: { token: token!, eventId: crypto.randomUUID(), ...req } }), "list at the Post");
            if (res?.market) setMarketView(res.market);
            return { ok: !!res?.ok, error: res?.error };
          }}
          onBuy={async (listingId) => {
            const res = await act(async () => {
              try {
                return await withCheckoutTimeout(marketBuyFn({ data: { token: token!, eventId: crypto.randomUUID(), listingId } }));
              } catch (e) {
                // THE BOUNDED WAIT (small wires, Nov 9 2026): the
                // Post's buy rides the same bound as the storefront's
                // — a stall becomes this honest line instead of an
                // eternal busy swallowing the whole shell. The buy
                // MAY still land (its eventId is already spent
                // server-side), so the line says exactly that and
                // never claims nothing was charged; act() flashes it,
                // the busy clears, and the Buy button stands again.
                if (isCheckoutTimeout(e)) return { ok: false, error: t("market.buyTooSlow", "That took too long — the buy may still land, so check your Embers and the shelf before trying again.") };
                throw e;
              }
            }, "buy at the Post");
            if (res?.market) setMarketView(res.market);
            return { ok: !!res?.ok, error: res?.error };
          }}
          onCancel={async (listingId) => {
            const res = await act(() => marketCancelFn({ data: { token: token!, eventId: crypto.randomUUID(), listingId } }), "pull down listing");
            if (res?.market) setMarketView(res.market);
            return { ok: !!res?.ok, error: res?.error };
          }}
          onClaimRewards={async () => {
            const res = await act(() => marketClaimRewardsFn({ data: { token: token! } }), "claim rewards at the Post");
            if (res?.market) setMarketView(res.market);
            return { ok: !!res?.ok, error: res?.error };
          }}
          onCraftMedpacks={async (count, strength) => {
            const res = await act(() => craftMedpackFn({ data: { token: token!, count, strength } }), "craft medpacks");
            return { ok: !!res?.ok, error: res?.error };
          }}
          onUseMedpack={async () => {
            const res = await act(() => useMedpackFn({ data: { token: token! } }), "use medpack");
            return { ok: !!res?.ok, error: res?.error };
          }}
          onUseMedpackHero={async (heroId, strength) => {
            const res = await act(() => useMedpackFn({ data: { token: token!, heroId, strength } }), "use medpack on hero");
            return { ok: !!res?.ok, error: res?.error };
          }}
          onGoCradle={() => switchTab("colony")}
        />
      )}
      {tab === "sanctuary" && (
        <SanctuaryTab
          state={state}
          now={now}
          onAssignKeeper={(heroId) => act(() => assignSanctuaryKeeperFn({ data: { token: token!, heroId } }), "assign sanctuary keeper")}
          onAdmit={(cohortId, count) => act(() => admitSanctuaryPatientsFn({ data: { token: token!, cohortId, count } }), "admit wounded")}
          onResearch={(lineId) => act(() => startSanctuaryResearchFn({ data: { token: token!, lineId } }), "sanctuary research")}
          onBuildTier={(id) => act(() => startBuildingTierFn({ data: { token: token!, buildingId: id } }), "build")}
          onGoCradle={() => switchTab("colony")}
        />
      )}
      {tab === "battles" && (
        <BattlesTab
          state={state}
          now={now}
          token={token ?? undefined}
          onDecision={() => { void refresh(); }}
          onAction={(fn, label) => act(fn, label)}
          onEnterBeachhead={() => switchTab("beachhead")}
          muted={muted}
        />
      )}
      {tab === "lab" && <LabTab state={state} now={now} viewRequest={labViewRequest} onGoExpeditions={() => switchTab("expeditions")} onStudy={(k, burn) => act(() => studyFn({ data: { token: token!, kind: k, ...(burn !== undefined ? { burn } : {}) } }), "study")} onDeploy={(d) => act(() => deployFn({ data: { token: token!, domain: d } }), "deploy")} onBeginResearch={(t, l) => act(() => beginResearchFn({ data: { token: token!, techId: t, leaderId: l } }), "research")} onAllocatePoint={(lid, attr) => act(() => allocateLeaderPointFn({ data: { token: token!, leaderId: lid, attr } }), "success")} onChooseSpec={(lid, path) => act(() => chooseSpecializationFn({ data: { token: token!, leaderId: lid, path } }), "success")} onChooseRevelation={(c) => act(() => chooseRevelationFn({ data: { token: token!, choice: c } }), "success")} onBuildProbe={() => act(() => buildProbeFn({ data: { token: token! } }), "buildProbe")} onLaunchProbe={(sid) => act(() => launchProbeFn({ data: { token: token!, serverId: sid } }), "launchProbe")} onCollectProbe={(pid) => act(() => collectProbeFn({ data: { token: token!, probeId: pid } }), "collectProbe")} onBuildTier={(id) => act(() => startBuildingTierFn({ data: { token: token!, buildingId: id } }), "build")} onGoCradle={() => switchTab("colony")} />}
      </StageBoundary>
      </AppShell>
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        player={state && token ? { state, token, onApplied: applyState } : null}
        muted={muted}
        onToggleMute={toggleMute}
      />
        </>
      )}
      {toast && (tab === "circuit" || tab === "beachhead") && (<div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/85 border border-amber-400/40 px-4 py-2 text-sm text-amber-100 max-w-md shadow-lg">{toast}</div>)}
      {codexOpen && <CodexModal onClose={() => { setCodexOpen(false); sound.tab(); }} />}
      <CradleSheet
        state={state}
        open={cradleOpen}
        onClose={() => { setCradleOpen(false); sound.click(); }}
        muted={muted}
        isFullscreen={isFullscreen}
        onToggleMute={toggleMute}
        onToggleFullscreen={toggleFullscreen}
        onSettings={() => { setCradleOpen(false); setSettingsOpen(true); }}
        onHelp={() => { setCradleOpen(false); openWindow("help-guide"); sound.click(); }}
        onWatchPrologue={() => { setCradleOpen(false); requestPrologueReplay(); }}
        onFeedback={() => { setCradleOpen(false); setFeedbackOpen(true); sound.click(); }}
        onGames={() => { setCradleOpen(false); setGamesOpen(true); sound.click(); }}
        onLogout={doLogout}
        onToggleTokenLock={(locked) => act(() => setTimeTokenLockFn({ data: { token: token!, locked } }), "success")}
        onOpenLedger={() => { setCradleOpen(false); setLedgerOpen(true); sound.click(); }}
        onOpenTradingPost={() => { setCradleOpen(false); switchTab("market"); sound.click(); }}
        onCrateVerb={(call) => act(() => crateVerbFn({ data: { token: token!, ...call } }), "success")}
      />
      {/* THE MATERIAL EXPLANATION BOX (owner 2026-10-14): one shared sheet —
          any material named anywhere can open it with a plain tap. */}
      <MaterialSheet />
      {state && (
        <StorefrontOverlay
          state={state}
          open={ledgerOpen}
          onClose={() => { setLedgerOpen(false); sound.click(); }}
          accountId={username}
          token={token}
          purchaseReturn={purchaseReturnView}
          onError={flash}
          onPurchaseState={(s) => applyState(s)}
        />
      )}
      {feedbackOpen && <FeedbackModal token={token!} colonyName={state.playerName} onClose={() => setFeedbackOpen(false)} flash={flash} />}
      <ReportsSheet open={reportOpen} onClose={() => { setReportOpen(false); sound.click(); }} reports={reports} />
      {mailboxOpen && state && (
        <MailboxSheet
          state={state}
          now={now}
          token={token ?? undefined}
          onAction={(fn, label) => act(fn, label)}
          onClose={() => { setMailboxOpen(false); sound.click(); }}
          onGoTo={(tab) => { setMailboxOpen(false); switchTab(tab); }}
        />
      )}
      {oracleOpen && state && (
        <OracleHallOverlay
          state={state}
          now={now}
          token={token ?? undefined}
          onAction={(fn, label) => act(fn, label)}
          onClose={() => { setOracleOpen(false); sound.click(); }}
          onGoTo={(tab) => { setOracleOpen(false); switchTab(tab); }}
        />
      )}
      {/* SATELLITE KLAXON (owner 2026-10-03): full-screen raid alarm. Renders
          above everything while state.raidAlarm is live; acknowledge clears
          it server-side. The overlay itself runs the siren. */}
      {state?.raidAlarm && (
        <RaidAlarmOverlay
          alarm={state.raidAlarm}
          onAcknowledge={() => act(() => acknowledgeRaidAlarmFn({ data: { token: token! } }), "alarm")}
          onRespond={() =>
            respondToIncomingRaid({
              raidId: state.raidAlarm!.raidId,
              nodeName: state.raidAlarm!.nodeName,
              landsAt: state.raidAlarm!.landsAt,
            })
          }
        />
      )}
      {/* THE DAILY DEBRIEF (owner 2026-10-22): on first arrival in a
          new day (the game's own UTC day — state.daily.dayKey), the
          Oracle's checkup + the Escorts' check-ins rise as a window:
          Get debriefed / Later (30 idle minutes) / No debrief. Root
          level: the day turns on every tab alike. */}
      {state && token && (
        <DebriefWindow state={state} token={token} onAction={(fn, label) => act(fn, label)} />
      )}
      {gamesOpen && (
        <GamesModal
          games={games ?? (activeSummary ? [activeSummary] : [])}
          activeGameId={activeGameId}
          username={username}
          busy={busy}
          onClose={() => { setGamesOpen(false); sound.click(); }}
          onPlay={doSwitch}
          onReset={doReset}
          onDelete={doDelete}
          onCreate={doCreate}
          onTrash={doTrash}
          deletionExecuteAt={deletionExecuteAt}
          onCancelDeletion={doCancelDeletion}
          accountEmail={accountEmail}
          onSetEmail={doSetEmail}
          flash={flash}
        />
      )}
    </div>
  );
}

/* ---------------- Sign up / Log in ---------------- */

function AuthScreen({ busy, onSignup, onLogin, onForgot }: {
  busy: boolean;
  onSignup: (u: string, p: string, email?: string) => Promise<string | null>;
  onLogin: (u: string, p: string) => Promise<string | null>;
  onForgot: (identifier: string) => Promise<{ mailConfigured: boolean } | null>;
}) {
  const t = useT();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // ACCOUNT RECOVERY (Nov 6 2026): the Forgot door swaps the card to its
  // own panel — with a Back that always returns here (Exit Law). The
  // request's answer never says whether the account exists; the note
  // after sending only reports whether this server can send mail.
  const [view, setView] = useState<"auth" | "forgot">("auth");
  const [forgotId, setForgotId] = useState("");
  const [forgotNote, setForgotNote] = useState<"sent" | "nomail" | null>(null);
  const [forgotBusy, setForgotBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (username.trim().length < 2) { setError(t("auth.nameError")); return; }
    if (mode === "signup") {
      // PASSWORD POLICY (owner Oct 24 2026) — the client mirrors the server's
      // checks so a rejection names exactly what is missing, here, before the
      // round trip. (Login is NOT policy-checked: pre-policy passwords keep
      // signing in; the policy binds passwords as they are set.)
      const issues = passwordIssues(password);
      if (issues.length > 0) {
        const needs = issues.map((i) => t(`auth.pwNeed.${i}`)).join(", ");
        setError(t("auth.pwMissing", { needs }));
        return;
      }
    } else if (password.length === 0) { setError(t("auth.passwordError")); return; }
    setSubmitting(true);
    const err = mode === "signup" ? await onSignup(username, password, email.trim() === "" ? undefined : email.trim()) : await onLogin(username, password);
    setSubmitting(false);
    if (err) setError(err);
  };

  const submitForgot = async () => {
    if (forgotId.trim().length < 2) { setError(t("auth.forgotIdError")); return; }
    setError(null);
    setForgotBusy(true);
    const res = await onForgot(forgotId.trim());
    setForgotBusy(false);
    if (!res) { setError(t("play.errors.serverUnreachable", "Failed to reach the server.")); return; }
    setForgotNote(res.mailConfigured ? "sent" : "nomail");
  };

  if (view === "forgot") {
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200 flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-black/40 p-8 shadow-2xl">
          <p className="text-center text-xs uppercase tracking-[0.3em] text-amber-300/80">{t("app.name")}</p>
          <h1 className="mt-2 text-center text-3xl font-bold text-white">{t("auth.forgotTitle")}</h1>
          <p className="mt-2 text-center text-sm text-gray-400">{t("auth.forgotBody")}</p>
          <label className="mt-6 block">
            <span className="block text-xs text-gray-400 mb-1">{t("auth.forgotIdentifier")}</span>
            <input
              value={forgotId}
              onChange={(e) => setForgotId(e.target.value)}
              autoComplete="username"
              onKeyDown={(e) => e.key === "Enter" && submitForgot()}
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400"
              placeholder={t("auth.forgotIdPlaceholder")}
            />
          </label>
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          {forgotNote === "sent" && <p className="mt-3 text-sm text-emerald-300">{t("auth.forgotSent")}</p>}
          {forgotNote === "nomail" && <p className="mt-3 text-sm text-amber-200">{t("auth.forgotNoMail")}</p>}
          <button
            onClick={submitForgot}
            disabled={busy || forgotBusy}
            className="mt-6 w-full rounded-lg bg-ember px-6 py-2.5 font-semibold text-black hover:brightness-110 disabled:opacity-40"
          >
            {t("auth.forgotSubmit")}
          </button>
          <button
            onClick={() => { setView("auth"); setError(null); setForgotNote(null); sound.click(); }}
            className="mt-3 w-full rounded-lg border border-white/15 px-6 py-2.5 text-sm text-gray-300 hover:bg-white/10"
          >
            {t("auth.backToLogin")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070910] text-gray-200 flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-black/40 p-8 shadow-2xl">
        <p className="text-center text-xs uppercase tracking-[0.3em] text-amber-300/80">{t("app.name")}</p>
        <h1 className="mt-2 text-center text-3xl font-bold text-white">
          {mode === "signup" ? t("auth.foundColony") : t("auth.returnToCradle")}
        </h1>
        <p className="mt-2 text-center text-sm text-gray-400">
          {mode === "signup"
            ? t("auth.subSignup")
            : t("auth.subLogin")}
        </p>

        <div className="mt-6 rounded-lg border border-white/10 bg-white/5 p-1 flex">
          {(["signup", "login"] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(null); }}
              className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
                mode === m ? "bg-ember text-black" : "text-gray-400 hover:bg-white/10"
              }`}
            >
              {m === "signup" ? t("auth.tabSignup") : t("auth.tabLogin")}
            </button>
          ))}
        </div>

        <label className="mt-6 block">
          <span className="block text-xs text-gray-400 mb-1">{t("auth.colonyName")}</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400"
            placeholder={t("play.auth.namePlaceholder", "e.g. The Emberhold")}
          />
        </label>
        <label className="mt-3 block">
          <span className="block text-xs text-gray-400 mb-1">{t("auth.password")}</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400"
            placeholder={mode === "signup" ? t("auth.passwordPlaceholderSignup") : t("auth.passwordPlaceholderLogin")}
          />
        </label>

        {/* ACCOUNT EMAIL (account recovery, Nov 6 2026): optional at
            signup, stated for what it is — the address a reset link goes
            to if the player is ever locked out. */}
        {mode === "signup" && (
          <label className="mt-3 block">
            <span className="block text-xs text-gray-400 mb-1">{t("auth.email")}</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400"
              placeholder={t("auth.emailPlaceholder")}
            />
          </label>
        )}

        {/* PASSWORD POLICY (owner Oct 24 2026): the requirements are STATED on
            the form, before any submit, and tick off live as they are met —
            the same four checks the server enforces at the set door. Shown
            for sign-up only; logging in never re-judges an existing password. */}
        {mode === "signup" && (
          <div className="mt-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
            <p className="text-xs text-gray-400">{t("auth.pwRulesTitle")}</p>
            <ul className="mt-1 space-y-0.5">
              {(["short", "capital", "number", "special"] as PasswordIssue[]).map((issue) => {
                const met = password.length > 0 && !passwordIssues(password).includes(issue);
                return (
                  <li key={issue} className={`flex items-center gap-2 text-xs ${met ? "text-emerald-300" : "text-gray-400"}`}>
                    <span aria-hidden="true">{met ? "✓" : "○"}</span>
                    <span>{t(`auth.pwRule.${issue}`)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        <button
          onClick={submit}
          disabled={busy || submitting}
          className="mt-6 w-full rounded-lg bg-ember px-6 py-2.5 font-semibold text-black hover:brightness-110 disabled:opacity-40"
        >
          {mode === "signup" ? t("auth.submitSignup") : t("auth.submitLogin")}
        </button>

        {/* THE FORGOT DOOR (account recovery, Nov 6 2026): always there
            on the login form (Button-Is-Always-There law) — a locked-out
            player should never have to hunt for the way back in. */}
        {mode === "login" && (
          <button
            onClick={() => { setView("forgot"); setError(null); sound.click(); }}
            className="mt-3 w-full rounded-lg border border-white/15 px-6 py-2.5 text-sm text-gray-300 hover:bg-white/10"
          >
            {t("auth.forgotLink")}
          </button>
        )}

        <p className="mt-4 text-center text-[11px] text-text-3">
          {t("play.auth.passwordNote", "Your password is hashed (scrypt) and never stored in plain text. This is a lightweight MVP — use a password you don't reuse elsewhere.")}
        </p>
      </div>
    </div>
  );
}

/* ---------------- How to Play — RETIRED (Nov 22 2026) ----------------
   The MVP-era static text wall that stood here is gone: the Cradle
   sheet's Help door now opens the helm officer's help window
   (game/help-guide.ts) — searchable, directed, and current with
   the game as it stands, where this wall was frozen at the MVP. */

/* ---------------- First-Run nudge (beta feedback) ---------------- */
function FirstRunNudge({ onDismiss }: { onDismiss: () => void }) {
  const t = useT();
  // THE STORY VETO (small wires, Nov 9 2026): this banner is a
  // standing card over the shell, and it stood OVER the served
  // prologue film for the film's whole frame (the serve-fix drive's
  // frame, field-logged Nov 9 ~00:05). The Debrief and the
  // walkthroughs already read storyOpen and stand down; the banner
  // never got the order. It has it now — AT RENDER, the settings
  // beat's own discipline: while the story (film, replay, or the
  // Adjutant meet) owns the screen, the banner WAITS — hidden, not
  // dismissed, its standing state untouched — and stands again the
  // moment the story closes. One flag, honored everywhere; no new
  // queue, no new state.
  const { storyOpen } = useTutorial();
  if (storyOpen) return null;
  return (
    <div className="fixed top-[calc(var(--spacing-ribbon)+8px)] left-1/2 -translate-x-1/2 z-[60] w-[min(94vw,44rem)] rounded-xl border border-amber-400/40 bg-[#0b0e16]/95 px-4 py-3 shadow-2xl flex items-center gap-3 backdrop-blur">
      <span className="text-xl">🛰️</span>
      <div className="flex-1 text-sm text-amber-100">
        <b>{t("nudge.line")}</b>
        <span className="text-gray-400"> {t("nudge.sub")}</span>
      </div>
      <button onClick={onDismiss} className="shrink-0 rounded border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-400/10">{t("nudge.gotIt")}</button>
    </div>
  );
}
/* ---------------- Feedback modal ---------------- */
/* Feedback category/severity labels are built with t() inside FeedbackModal (hooks can't run at module scope). */
function FeedbackModal({ token, colonyName, onClose, flash }: {
  token: string; colonyName: string; onClose: () => void; flash: (m?: string) => void;
}) {
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [severity, setSeverity] = useState<FeedbackSeverity | "">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [playerName, setPlayerName] = useState(colonyName);
  const [records, setRecords] = useState<FeedbackRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const loadRecords = useCallback(async () => {
    const res = await listMyFeedbackFn({ data: { token } }).catch(() => null);
    if (res && res.ok && res.records) setRecords(res.records);
  }, [token]);
  useEffect(() => {
    loadRecords();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [loadRecords, onClose]);
  const t = useT();
  const catLabel: Record<FeedbackCategory, string> = {
    bug: t("play.feedback.catBug", "🐞 Bug"),
    flow_issue: t("play.feedback.catFlow", "🔄 Flow issue"),
    feature_suggestion: t("play.feedback.catSuggest", "💡 Suggestion"),
  };
  const sevLabel: Record<FeedbackSeverity, string> = {
    low: t("play.feedback.sevLow", "Low"),
    medium: t("play.feedback.sevMedium", "Medium"),
    high: t("play.feedback.sevHigh", "High"),
    critical: t("play.feedback.sevCritical", "Critical"),
  };
  const doSubmit = async () => {
    const titleText = title.trim();
    const d = description.trim();
    if (!titleText) { setError(t("play.feedback.errTitle", "Please give your report a title.")); return; }
    if (titleText.length > 80) { setError(t("play.feedback.errTitleLong", "Title must be 80 characters or fewer.")); return; }
    if (d.length < 10) { setError(t("play.feedback.errDescShort", "Description needs at least 10 characters — a little more detail helps.")); return; }
    if (d.length > 2000) { setError(t("play.feedback.errDescLong", "Description must be 2000 characters or fewer.")); return; }
    if (category === "bug" && !severity) { setError(t("play.feedback.errSeverity", "Pick a severity for the bug.")); return; }
    setSubmitting(true); setError(null);
    const res = await submitFeedbackFn({
      data: {
        token, category,
        title: titleText, description: d,
        playerName: playerName.trim() || undefined,
        severity: category === "bug" && severity ? severity : undefined,
      },
    }).catch(() => null);
    setSubmitting(false);
    if (!res) { setError(t("play.feedback.errServer", "Could not reach the server — please try again.")); return; }
    if (res.signedOut) { onClose(); flash(t("play.feedback.sessionExpired", "Session expired — please log in again.")); return; }
    if (!res.ok) { setError(res.error || t("play.feedback.errSubmit", "Could not submit your report.")); return; }
    setTitle(""); setDescription(""); setSeverity("");
    flash(t("play.feedback.sent", "Feedback sent — thank you. The team reads every report."));
    sound.success();
    loadRecords();
  };
  return (
    <div className="fixed inset-0 z-[80] modal-wrap bg-black/70" onClick={onClose}>
      <div className="my-auto w-full max-w-lg rounded-2xl border border-amber-400/30 bg-[#0b0e16] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">{t("play.feedback.title", "💬 Feedback")}</h3>
          <button onClick={onClose} className="rounded border border-white/15 px-3 py-2 text-xs text-gray-400 hover:bg-white/10">{t("help.close")}</button>
        </div>
        <p className="mt-1 text-xs text-text-3">{t("play.feedback.sub", "This is the first world — tell us what broke or what you'd like to see. Reports go straight to the dev team.")}</p>
        <div className="mt-4 space-y-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t("play.feedback.category", "Category")}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["bug", "flow_issue", "feature_suggestion"] as const).map((c) => (
                <button key={c} type="button" onClick={() => { setCategory(c); setError(null); }} className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${category === c ? "border-amber-400/60 bg-amber-400/10 text-amber-200" : "border-white/15 text-gray-300 hover:bg-white/10"}`}>{catLabel[c]}</button>
              ))}
            </div>
          </div>
          {category === "bug" && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t("play.feedback.severity", "Severity")} <span className="text-text-3">{t("play.feedback.required", "(required)")}</span></div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(["low", "medium", "high", "critical"] as const).map((s) => (
                  <button key={s} type="button" onClick={() => { setSeverity(s); setError(null); }} className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${severity === s ? "border-red-400/60 bg-red-400/10 text-red-200" : "border-white/15 text-gray-300 hover:bg-white/10"}`}>{sevLabel[s]}</button>
                ))}
              </div>
            </div>
          )}
          <div>
            <div className="flex justify-between text-xs font-semibold uppercase tracking-wide text-gray-400"><span>{t("play.feedback.titleLabel", "Title")}</span><span className="text-text-3">{t("play.feedback.titleCount", "{n}/80", { n: title.length })}</span></div>
            <input value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} maxLength={80} placeholder={t("play.feedback.titlePlaceholder", "Short summary, e.g. Exploration stuck at 100%")}
              className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-gray-200 placeholder:text-text-3 outline-none focus:border-amber-400/50" />
          </div>
          <div>
            <div className="flex justify-between text-xs font-semibold uppercase tracking-wide text-gray-400"><span>{t("play.feedback.descLabel", "Description")}</span><span className="text-text-3">{t("play.feedback.descCount", "{n}/2000", { n: description.length })}</span></div>
            <textarea value={description} onChange={(e) => { setDescription(e.target.value); setError(null); }} rows={4} placeholder={t("play.feedback.descPlaceholder", "What happened? What did you expect? (10+ characters)")}
              className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-gray-200 placeholder:text-text-3 outline-none focus:border-amber-400/50" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t("play.feedback.playerLabel", "Player / Colony (optional)")}</div>
            <input value={playerName} onChange={(e) => setPlayerName(e.target.value)} maxLength={64} placeholder={t("play.feedback.playerPlaceholder", "Who filed this?")}
              className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-gray-200 placeholder:text-text-3 outline-none focus:border-amber-400/50" />
          </div>
          {error && <div className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-xs text-red-200">{error}</div>}
          <button onClick={doSubmit} disabled={submitting} className="w-full rounded-lg bg-ember px-4 py-2.5 text-sm font-bold text-black hover:brightness-110 disabled:opacity-50">
            {submitting ? t("play.feedback.sending", "Sending…") : t("play.feedback.send", "Send Feedback")}
          </button>
        </div>
        <div className="mt-6">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t("play.feedback.yourSubmissions", "Your submissions")}</div>
          {records === null ? (
            <p className="mt-2 text-xs text-text-3">{t("play.feedback.loading", "Loading…")}</p>
          ) : records.length === 0 ? (
            <p className="mt-2 text-xs text-text-3">{t("play.feedback.nothingYet", "Nothing yet. Reports you send will appear here.")}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {records.map((r) => (
                <li key={r.id} className="rounded-lg border border-white/10 bg-black/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-200">{catLabel[r.category]}{r.severity ? ` · ${sevLabel[r.severity]}` : ""}</span>
                    <span className="text-xs text-text-3">{new Date(r.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="mt-1 text-sm text-gray-200">{r.title}</div>
                  <div className="mt-0.5 whitespace-pre-wrap text-xs text-gray-400">{r.description}</div>
                  <div className="mt-1 text-[11px] uppercase tracking-wide text-text-3">{t("play.feedback.status", "status: {s}", { s: r.status })}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Race selection (first colony / full-screen) ---------------- */

function RaceSelect({ busy, onStart, resetNote, wait, onCheck, onRetry, onExit }: {
  busy: boolean;
  onStart: (name: string, race: RaceId) => void;
  resetNote?: boolean;
  // THE FOUNDING WAIT (Nov 22 2026): the arc's standing state, its
  // check-again read, its proven-safe retry, and the exit that stands
  // in every state — a founding screen with no exit IS a freeze.
  wait: FoundingWaitState;
  onCheck: () => void;
  onRetry: () => void;
  onExit: () => void;
}) {
  const t = useT();
  // Owner 2026-10-01: NO pre-filled default — every player must name their own
  // Cradle. The Found button stays disabled until a real name is typed.
  const [name, setName] = useState("");
  const nameOk = name.trim().length > 0;
  const [selected, setSelected] = useState<RaceId>(worldAllowedRaces()[0] ?? "watchers");
  const race = getRace(selected);
  return (
    <div className="min-h-screen bg-[#070910] text-gray-200">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-4">
          <button
            type="button"
            data-testid="races-back"
            onClick={onExit}
            className="flex min-h-[52px] items-center rounded-full border border-white/25 bg-black/60 px-5 text-sm font-semibold text-gray-100 hover:bg-black"
          >
            ← {t("founding.wait.back", "Back to sign in")}
          </button>
        </div>
        <p className="text-center text-xs uppercase tracking-[0.3em] text-amber-300/80">{resetNote ? t("play.races.kickerReborn", "A Colony Reborn") : t("play.races.kickerFound", "Founding a Colony")}</p>
        <h1 className="mt-2 text-center text-3xl md:text-4xl font-bold text-white">{t("play.races.title", "Choose Your Legend")}</h1>
        {resetNote && (
          <div className="mx-auto mt-3 max-w-2xl rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-center text-sm text-amber-100">
            {t("play.races.resetTitle", "This colony was ")}<b>{t("play.races.resetBold", "Reset")}</b>{t("play.races.resetBodyA", ". Its progress is gone forever. Found it anew with a ")}<b className="text-amber-200">{t("play.races.resetFresh", "fresh legend ")}<em>{t("play.races.resetAnd", "and")}</em>{t("play.races.resetFreshName", " a fresh name")}</b>{t("play.races.resetBodyB", " — or close the browser to leave the slot empty.")}
          </div>
        )}
        <p className="mx-auto mt-3 max-w-2xl text-center text-gray-400 text-sm">
          {t("play.races.introA", "Seven races are told around the ember-fires of the Shatterlands. These are ")}<span className="text-amber-200">{t("play.races.introLegends", "legends the colonies believe")}</span>{t("play.races.introB", " about the world that burned — not records of fact. Each race is incomplete alone; to become whole, you will venture into the others' territories and salvage ")}<em>{t("play.races.introTheir", "their")}</em>{t("play.races.introC", " AI.")}
        </p>

        <div className="mt-2 rounded-lg border border-white/10 bg-black/40 px-4 py-2 text-center text-xs text-gray-400">
          {t("play.races.codexFiction", "Codex fiction — in-game mythology only. Nothing here refers to any real-world group, religion, nationality, or person.")}
        </div>

        <div className="mt-3 text-center">
          <button
            type="button"
            data-testid="races-learn-founding"
            onClick={() => startTutorialAct("founding")}
            className="min-h-[44px] rounded-lg border border-amber-300/50 bg-amber-400/10 px-4 text-sm font-semibold text-amber-100 hover:bg-amber-400/20"
          >
            {t("play.races.learnFounding", "🖍️ First time? The founding lessons explain the choice — purpose first, two minutes")}
          </button>
        </div>

        {WORLD_CONFIG_PUBLIC.raceLock && (
          <div className="mx-auto mt-4 max-w-2xl rounded-xl border border-purple-400/40 bg-purple-400/10 px-4 py-3 text-center">
            <p className="text-sm font-semibold text-white">
              🌍 {WORLD_CONFIG_PUBLIC.worldName}
              {WORLD_CONFIG_PUBLIC.debugWorld && (
                <span className="ms-2 rounded bg-purple-400/20 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-purple-200">{t("play.races.betaTestWorld", "Beta Test World")}</span>
              )}
            </p>
            <p className="mt-1 text-xs text-purple-100/80">{WORLD_CONFIG_PUBLIC.tagline}</p>
          </div>
        )}

        <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {worldAllowedRaces().map((rid) => {
            const r = getRace(rid);
            return (
            <button
              key={r.id}
              onClick={() => setSelected(r.id)}
              className={`text-start rounded-xl border p-4 transition ${
                selected === r.id ? "border-amber-400 bg-amber-400/10" : "border-white/10 bg-white/5 hover:border-white/30"
              }`}
            >
              <div className="flex items-start gap-3">
                <HeroCard heroId={rid} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-white">{r.name}</span>
                    <span className="text-xs text-gray-400">{r.title}</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-300">{r.blurb}</p>
                  <RaceStats race={r} compact />
                </div>
              </div>
            </button>
          );
          })}
          {/* locked Unbound preview */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 opacity-70">
            <div className="flex items-start gap-3">
              <HeroCard heroId="unbound" size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-amber-200">{t("play.races.unboundName", "The Unbound")}</span>
                  <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-200">{t("play.races.unboundEarned", "Earned")}</span>
                </div>
                <p className="mt-1 text-sm text-gray-300">{UNBOUND_LEGEND.blurb}</p>
                <p className="mt-2 text-xs text-text-3">
                  {t("play.races.unboundBlurb", "Not pickable at start. The Unbound are a rare, ascended inner circle earned only through a long track of special missions and badges of honor — the proof that a colony can rebuild without being rebuilt by what it used.")}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* selected race detail */}
        <div className="mt-8 rounded-2xl border border-white/10 bg-black/40 p-6">
          <div className="flex flex-col gap-5 sm:flex-row">
            <HeroCard heroId={selected} size="lg" lazy={false} />
            <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="text-2xl font-bold text-white">{race.name}</h2>
            <span className="text-sm text-gray-400">{race.title}</span>
            <span className="ms-auto text-xs text-text-3">{t("play.races.homeRegion", "Home region: ")}<span className="text-gray-300">{race.homeRegion}</span></span>
          </div>
          <p className="mt-3 leading-relaxed text-gray-300 text-sm">{race.lore}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {race.attributes.map((a) => (
              <span key={a.label} className={`rounded-full px-3 py-1 text-xs font-medium ${
                a.kind === "strength" ? "bg-ember/10 text-ember-soft border border-ember/30"
                : a.kind === "weakness" ? "bg-red-400/10 text-red-300 border border-red-400/30"
                : a.kind === "future" ? "bg-sky-400/10 text-sky-300 border border-dashed border-sky-400/40"
                : "bg-purple-400/10 text-purple-300 border border-purple-400/30"
              }`}>
                {a.label}
              </span>
            ))}
          </div>
          <div className="mt-4">
            <RaceStats race={race} />
            <p className="mt-2 text-[11px] text-text-3">
              {t("play.races.pillsNote", "Sky-blue dashed pills (e.g. warfare, stealth, defense, diplomacy) arrive with the combat & survival layer — they are not playable in this beta build yet.")}
            </p>
          </div>
          <blockquote className="mt-4 border-s-2 border-amber-400/60 ps-4 text-amber-200/90 italic">{race.flavorQuote}</blockquote>

          <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-end">
            <label className="flex-1">
              <span className="block text-xs text-gray-400 mb-1">{t("play.races.nameColony", "Name your colony (The Cradle)")}</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                placeholder={t("play.races.namePlaceholder", "Give your Cradle its name")}
                className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400"
              />
              {!nameOk && (
                <p className="mt-1 text-xs text-amber-200/80">{t("play.races.nameRequired", "A Cradle needs a name before it can be founded.")}</p>
              )}
            </label>
            <button
              onClick={() => onStart(name.trim(), selected)}
              disabled={busy || !nameOk}
              className="rounded-lg bg-ember px-6 py-2.5 font-semibold text-black hover:brightness-110 disabled:opacity-40"
            >
              {t("play.races.foundCradle", "Found The Cradle")}
            </button>
          </div>

          {/* THE FOUNDING WAIT PANEL (Nov 22 2026): while an arc stands
              open the wait has a state and a door — never a silent
              spinner. Past the threshold the panel stands "Taking a
              while" with the check-again read (and the retry, only in
              the machine's proven-safe state). The exit at the top of
              this screen stands the whole time. */}
          {wait.phase !== "idle" && (
            <div data-testid="founding-wait" className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3">
              {wait.phase === "waiting" ? (
                <p className="animate-pulse text-sm text-amber-100">{t("founding.wait.waitingLine", "Founding your colony — one moment.")}</p>
              ) : (
                <>
                  <p className="text-sm font-semibold text-amber-100">{t("founding.wait.title", "Taking a while")}</p>
                  <p className="mt-1 text-sm text-amber-100/80">
                    {foundingWaitLine(wait) === "unreachable"
                      ? t("founding.wait.unreachableLine", "We couldn't reach the server. Your colony may already stand — tap to check before founding again.")
                      : foundingWaitLine(wait) === "still-pending"
                        ? t("founding.wait.stillPendingLine", "No colony stands yet — the founding hasn't landed.")
                        : foundingWaitLine(wait) === "check-failed"
                          ? t("founding.wait.checkFailedLine", "Still can't reach the server. Your session is safe — check again when you have signal.")
                          : t("founding.wait.slowLine", "Your founding is taking longer than it should. It may already stand — check before you do anything else.")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="founding-check"
                      onClick={onCheck}
                      disabled={wait.phase === "checking"}
                      className="flex min-h-[52px] items-center rounded-lg bg-ember px-5 font-semibold text-black hover:brightness-110 disabled:opacity-40"
                    >
                      {wait.phase === "checking"
                        ? t("founding.wait.checkingButton", "Checking…")
                        : t("founding.wait.checkButton", "Tap to check again")}
                    </button>
                    {foundingWaitCanRetry(wait) && (
                      <button
                        type="button"
                        data-testid="founding-retry"
                        onClick={onRetry}
                        className="flex min-h-[52px] items-center rounded-lg border border-amber-300/60 px-5 font-semibold text-amber-100 hover:bg-amber-400/10"
                      >
                        {t("play.races.foundCradle", "Found The Cradle")}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- the frame ----------------
   The old web <header> (identity block, five emoji resource chips, the mute /
   full screen / feedback / help / games / logout cluster, the ☣️/🔺 nav row and
   its second navigation) is GONE — deleted in the same commit that landed the
   ribbon, the bottom nav and the Cradle sheet. Every control it held lives on:
   resources + Ledger + reports in the ribbon, the rest in the Cradle sheet
   (game-ui-shell-spec §1.4). There is exactly one navigation now. */

/* ---------------- reports sheet (owner 2026-09-13) ---------------- */

interface ReportItem { id: number; text: string; ts: number; }

function ReportsSheet({ open, onClose, reports }: { open: boolean; onClose: () => void; reports: ReportItem[] }) {
  // The device's language in force right now — `useT()` hands back the lookup only,
  // it carries no language of its own. Formatted numerals in this file take their
  // locale from here, never from the device default.
  const lang = useLang();
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} labelledBy="reports-title" title={t("play.reports.title", "Cradle Reports")}>
      <SheetHeader id="reports-title" title={t("play.reports.title", "Cradle Reports")} subtitle={t("play.reports.subtitle", "what came home while you watched — newest first")} onClose={onClose} />
      <div className="sheet-body px-4 py-3 md:px-5">
        {reports.length === 0 ? (
          <p className="text-sm text-text-3">{t("play.reports.empty", "Nothing new — every work the Cradle sent out is still in flight.")}</p>
        ) : (
          <ul className="space-y-2">
            {reports.map((r) => (
              <li key={r.id} className="rounded-lg border border-line bg-surf-2/60 px-3 py-2 text-xs leading-relaxed text-text-2">
                {r.text}
                <Bdi dir="ltr" className="num mt-1 block text-[11px] text-text-3">{formatTime(lang, r.ts)}</Bdi>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/* ---------------- Games modal / panel ---------------- */

function GamesModal({ games, activeGameId, username, busy, onClose, onPlay, onReset, onDelete, onCreate, onTrash, deletionExecuteAt, onCancelDeletion, accountEmail, onSetEmail, flash }: {
  games: GameSummary[]; activeGameId: string | null; username: string | null; busy: boolean;
  onClose: () => void; onPlay: (id: string) => Promise<string | null>; onReset: (id: string) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>; onCreate: (n: string, r: RaceId) => Promise<string | null>;
  onTrash: (u: string, p: string) => Promise<string | null>;
  deletionExecuteAt: number | null; onCancelDeletion: () => Promise<string | null>;
  accountEmail: string | null; onSetEmail: (email: string, currentPassword: string) => Promise<string | null>;
  flash: (m?: string) => void;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const t = useT();
  return (
    <div className="fixed inset-0 z-[70] modal-wrap bg-black/70" onClick={onClose}>
      <div className="my-auto w-full max-w-3xl rounded-2xl border border-amber-400/30 bg-[#0b0e16] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{t("play.games.title", "Your Colonies")}</h2>
          <button onClick={onClose} className="rounded border border-white/15 px-3 py-2 text-xs text-gray-400 hover:bg-white/10">{t("help.close")}</button>
        </div>
        <GamesPanel
          forced={false}
          games={games}
          activeGameId={activeGameId}
          username={username}
          busy={busy}
          onPlay={onPlay}
          onReset={onReset}
          onDelete={onDelete}
          onCreate={onCreate}
          onTrash={onTrash}
          deletionExecuteAt={deletionExecuteAt}
          onCancelDeletion={onCancelDeletion}
          accountEmail={accountEmail}
          onSetEmail={onSetEmail}
          flash={flash}
        />
      </div>
    </div>
  );
}

function GamesPanel({ forced, games, activeGameId, username, busy, onPlay, onReset, onDelete, onCreate, onTrash, deletionExecuteAt, onCancelDeletion, accountEmail, onSetEmail, flash }: {
  forced: boolean; games: GameSummary[]; activeGameId: string | null; username: string | null; busy: boolean;
  onPlay: (id: string) => Promise<string | null>; onReset: (id: string) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>; onCreate: (n: string, r: RaceId) => Promise<string | null>;
  onTrash: (u: string, p: string) => Promise<string | null>;
  deletionExecuteAt: number | null; onCancelDeletion: () => Promise<string | null>;
  accountEmail: string | null; onSetEmail: (email: string, currentPassword: string) => Promise<string | null>;
  flash: (m?: string) => void;
}) {
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const t = useT();

  const neverMind = () => { setConfirmResetId(null); setConfirmDeleteId(null); setTrashOpen(false); sound.click(); };

  return (
    <div className={forced ? "mx-auto max-w-3xl px-6 py-10" : "mt-4"}>
      {forced && (
        <>
          <p className="text-center text-xs uppercase tracking-[0.3em] text-amber-300/80">{t("play.games.title", "Your Colonies")}</p>
          <h1 className="mt-1 text-center text-3xl font-bold text-white">{t("play.games.choose", "Choose a Colony")}</h1>
          <p className="mt-2 text-center text-sm text-gray-400">{t("play.games.noneActive", "You have colonies, but none are active. Pick one to resume, found a new one, or manage them below.")}</p>
        </>
      )}

      {/* 1 · Your colonies */}
      <section className="mt-6">
        <h3 className="font-semibold text-white">{t("play.games.yourColonies", "Your colonies")} <span className="text-xs font-normal text-text-3">{t("play.games.colonyCount", "({n}/5)", { n: games.length })}</span></h3>
        {games.length === 0 ? (
          <p className="mt-2 text-sm text-text-3">{t("play.games.noColonies", "No colonies yet. Found your first below.")}</p>
        ) : (
          <div className="mt-3 space-y-3">
            {games.map((g) => {
              const race = g.race ? getRace(g.race) : null;
              const isActive = g.gameId === activeGameId;
              const isConfirmingReset = confirmResetId === g.gameId;
              const isConfirmingDelete = confirmDeleteId === g.gameId;
              return (
                <div key={g.gameId} className={`rounded-xl border p-4 ${isActive ? "border-amber-400/40 bg-amber-400/5" : "border-white/10 bg-black/30"}`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white truncate">{g.name}</span>
                        {isActive && <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-200">{t("play.games.active", "Active")}</span>}
                      </div>
                      <div className="mt-0.5 text-[11px] text-gray-400">
                        {race ? `${race.name} · ${race.homeRegion}` : "—"}{t("play.games.founded", " · found {date}", { date: new Date(g.createdAt).toLocaleDateString() })}
                      </div>
                      <div className="mt-1 text-xs text-text-3">{g.summary}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isActive && (
                        <button onClick={() => onPlay(g.gameId)} disabled={busy} className="rounded-lg bg-ember px-3 py-2 text-xs font-semibold text-black hover:brightness-110 disabled:opacity-40">{t("play.games.play", "Play")}</button>
                      )}
                      <button onClick={() => { setConfirmDeleteId(null); setConfirmResetId(isConfirmingReset ? null : g.gameId); sound.click(); }} disabled={busy} className="rounded border border-white/15 px-3 py-2 text-xs text-gray-300 hover:bg-white/10">{t("play.games.reset", "Reset")}</button>
                      <button onClick={() => { setConfirmResetId(null); setConfirmDeleteId(isConfirmingDelete ? null : g.gameId); sound.click(); }} disabled={busy} className="rounded border border-red-400/30 px-3 py-2 text-xs text-red-300 hover:bg-red-400/10">{t("play.games.delete", "Delete")}</button>
                    </div>
                  </div>
                  {isConfirmingReset && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <ResetConfirm game={g} onCancel={neverMind} onConfirm={async () => { const err = await onReset(g.gameId); if (err) { flash(err); sound.error(); } }} />
                    </div>
                  )}
                  {isConfirmingDelete && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <DeleteConfirm game={g} onCancel={neverMind} onConfirm={async () => { const err = await onDelete(g.gameId); if (err) { flash(err); sound.error(); } else { setConfirmDeleteId(null); } }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2 · Found a New Colony */}
      <section className="mt-8">
        <h3 className="font-semibold text-white">{t("play.games.foundNew", "Found a New Colony")} <span className="text-xs font-normal text-text-3">{t("play.games.foundNewSub", "— a new game: one race, one colony")}</span></h3>
        {games.length >= 5 ? (
          <p className="mt-2 text-sm text-amber-200/80">{t("play.games.maxColonies", "You've reached the maximum of 5 colonies. Delete one to found another.")}</p>
        ) : (
          <InlineFoundColony busy={busy} onCreate={onCreate} flash={flash} />
        )}
      </section>

      {/* 3 · Account */}
      <section className="mt-8 rounded-xl border border-red-400/20 bg-red-400/5 p-4">
        <h3 className="font-semibold text-red-200">{t("play.games.account", "Account")}</h3>
        <p className="mt-1 text-xs text-gray-400">{t("play.games.signedInAs", "Signed in as ")}<b className="text-gray-200">{username || "…"}</b>{t("play.games.deleteWarnA", ". Deleting your account permanently removes ")}<b className="text-red-200">{t("play.games.deleteWarnCount", "all {n} {unit}", { n: games.length, unit: games.length === 1 ? t("play.games.colonyOne", "colony") : t("play.games.colonyMany", "colonies") })}</b>{t("play.games.deleteWarnB2", " and the account itself. Deletion runs on a 24-hour cooldown — cancel any time before it takes effect.")}</p>
        <AccountEmailSection email={accountEmail} busy={busy} onSetEmail={onSetEmail} flash={flash} />
        {deletionExecuteAt ? (
          <div className="mt-3 rounded-lg border border-red-400/40 bg-red-400/10 p-3">
            <p className="text-sm font-semibold text-red-200">{t("play.games.deletionPendingTitle", "⚠ Account deletion scheduled")}</p>
            <p className="mt-1 text-xs text-gray-300">{t("play.games.deletionPendingBody", "Your account and every colony on it will be permanently deleted at {when} — unless you cancel.", { when: new Date(deletionExecuteAt).toLocaleString() })}</p>
            <button
              onClick={async () => { const err = await onCancelDeletion(); if (err) { flash(err); sound.error(); } }}
              disabled={busy}
              className="mt-3 min-h-11 rounded-lg bg-emerald-500/90 px-4 py-2.5 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40"
            >
              {t("play.games.deletionCancel", "Cancel Deletion — Keep My Account")}
            </button>
          </div>
        ) : !trashOpen ? (
          <button onClick={() => { setTrashOpen(true); sound.click(); }} disabled={busy} className="mt-3 rounded-lg border border-red-400/40 bg-red-400/10 px-4 py-2 text-sm font-semibold text-red-200 hover:bg-red-400/20 disabled:opacity-40">{t("play.games.deleteAccount", "Delete entire account…")}</button>
        ) : (
          <TrashConfirm username={username} onCancel={neverMind} onConfirm={onTrash} flash={flash} />
        )}
      </section>
    </div>
  );
}

/* Account recovery email (Nov 6 2026): the address a reset link goes to.
   Shown in the Account section beside deletion; changing it demands the
   current password, which the server verifies before anything moves. */
function AccountEmailSection({ email, busy, onSetEmail, flash }: {
  email: string | null; busy: boolean;
  onSetEmail: (email: string, currentPassword: string) => Promise<string | null>;
  flash: (m?: string) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const [pw, setPw] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setDraft(email ?? ""); }, [email]);
  const save = async () => {
    setSaving(true);
    const err = await onSetEmail(draft.trim(), pw);
    setSaving(false);
    if (err) { flash(err); sound.error(); } else { setPw(""); }
  };
  return (
    <div className="mt-4 rounded-lg border border-white/10 bg-black/30 p-3">
      <h4 className="text-sm font-semibold text-gray-100">{t("play.account.emailTitle", "Recovery email")}</h4>
      <p className="mt-1 text-xs text-gray-400">{t("play.account.emailBody", "If you ever get locked out, the reset link goes to this address. Changing it takes your current password.")}</p>
      <p className="mt-2 text-xs text-gray-300">
        {email
          ? t("play.account.emailCurrent", "On file: {email}", { email })
          : t("play.account.emailNone", "No email on file yet — without one, a forgotten password can only be reset by the owner.")}
      </p>
      <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-end">
        <label className="flex-1">
          <span className="block text-xs text-gray-400 mb-1">{t("play.account.emailNew", "Email address")}</span>
          <input type="email" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="email" className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400" placeholder="you@example.com" />
        </label>
        <label className="flex-1">
          <span className="block text-xs text-gray-400 mb-1">{t("play.account.emailPassword", "Current password")}</span>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400" />
        </label>
        <button onClick={save} disabled={busy || saving || draft.trim() === "" || pw === ""} className="rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40">
          {t("play.account.emailSave", "Save email")}
        </button>
      </div>
    </div>
  );
}

/* Inline "found a new colony" race picker (reuses the race-select flow). */
function InlineFoundColony({ busy, onCreate, flash }: { busy: boolean; onCreate: (n: string, r: RaceId) => Promise<string | null>; flash: (m?: string) => void }) {
  const t = useT();
  const [name, setName] = useState(t("play.races.defaultName", "The Emberhold"));
  const [selected, setSelected] = useState<RaceId>(worldAllowedRaces()[0] ?? "watchers");
  const race = getRace(selected);
  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-4">
      <div className="flex flex-wrap gap-2">
        {worldAllowedRaces().map((rid) => {
          const r = getRace(rid);
          return (
          <button key={r.id} onClick={() => { setSelected(r.id); sound.click(); }} className={`rounded-lg px-3 py-2 text-xs font-medium ${selected === r.id ? "bg-ember text-black" : "border border-white/15 text-gray-300 hover:bg-white/10"}`}>
            {r.name}
          </button>
        );
        })}
      </div>
      {WORLD_CONFIG_PUBLIC.raceLock && (
        <p className="mt-2 rounded border border-purple-400/30 bg-purple-400/10 px-2 py-1.5 text-xs text-purple-100/90">
          {t("play.games.worldLock", "🌍 {world} is the {lock} debug world — only {lock} colonies can be founded here.", { world: WORLD_CONFIG_PUBLIC.worldName, lock: worldLockPlain() })}
        </p>
      )}
      <div className="mt-2 text-sm text-gray-400"><span className="font-semibold text-amber-200">{race.name}</span> — <span className="text-text-3">{race.blurb}</span></div>
      <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-end">
        <label className="flex-1">
          <span className="block text-xs text-gray-400 mb-1">{t("play.games.nameColony", "Name your colony")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-amber-400" />
        </label>
        <button onClick={async () => { const err = await onCreate(name, selected); if (err) { flash(err); sound.error(); } }} disabled={busy} className="rounded-lg bg-ember px-5 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40">
          {t("play.races.foundCradle", "Found The Cradle")}
        </button>
      </div>
    </div>
  );
}

/* 2-step reset confirm: checkbox + 3s countdown; extra warning when there's active content. */
function ResetConfirm({ game, onCancel, onConfirm }: { game: GameSummary; onCancel: () => void; onConfirm: () => void }) {
  const t = useT();
  const [checked, setChecked] = useState(false);
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(3);
  useEffect(() => {
    const iv = setInterval(() => setCount((c) => Math.max(0, c - 1)), 1000);
    const to = setTimeout(() => setReady(true), 3000);
    return () => { clearInterval(iv); clearTimeout(to); };
  }, []);
  return (
    <div className="text-sm">
      <p className="text-amber-200"><b>{t("play.games.resetTitle", "Reset “{name}”?", { name: game.name })}</b>{t("play.games.resetBodyA", " This wipes all progress forever and returns you to the ")}<b>{t("play.games.resetBodyB", "race-selection screen to pick a NEW legend AND a new name")}</b>{t("play.games.resetBodyC", " for this colony slot ")}{game.race ? t("play.games.resetLegend", "(the current legend is {legend})", { legend: getRace(game.race).name }) : ""}{t("play.games.resetBodyD", ".")}</p>
      {game.activeContent && (
        <p className="mt-1 text-amber-300/90">{t("play.games.resetActiveWarn", "⚠️ This colony has explorations or studies still in flight. They will be abandoned immediately.")}</p>
      )}
      <p className="mt-1 text-xs text-text-3">{t("play.games.resetNoShortcut", "There is no fresh-colony-same-race shortcut anymore — a reset takes you all the way back to the start.")}</p>
      <label className="mt-3 flex items-start gap-2">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5" />
        <span className="text-xs text-gray-400">{t("play.games.resetUnderstand", "I understand this destroys the current colony's progress forever and cannot be undone.")}</span>
      </label>
      <div className="mt-3 flex items-center gap-2">
        <button onClick={onConfirm} disabled={!ready || !checked} className="rounded-lg border border-red-400/40 bg-red-400/10 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-400/20 disabled:opacity-40">
          {ready ? t("play.games.resetConfirm", "Confirm Reset") : t("play.games.resetHold", "Hold {n}s", { n: count })}
        </button>
        <button onClick={onCancel} className="rounded border border-white/15 px-3 py-2 text-xs text-gray-400 hover:bg-white/10">{t("play.common.cancel", "Cancel")}</button>
      </div>
    </div>
  );
}

/* Delete confirm: must type the colony name to enable the red confirm. */
function DeleteConfirm({ game, onCancel, onConfirm }: { game: GameSummary; onCancel: () => void; onConfirm: () => void }) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const canConfirm = typed.trim() === game.name;
  return (
    <div className="text-sm">
      <p className="text-red-200"><b>{t("play.games.deleteTitle", "Delete “{name}”?", { name: game.name })}</b>{t("play.games.deleteBody", " This permanently removes this colony and its save. It cannot be recovered.")}</p>
      <p className="mt-1 text-xs text-gray-400">{t("play.games.deleteTypeName", "Type the colony's name to confirm:")}</p>
      <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={game.name} className="mt-2 w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-red-400" />
      <div className="mt-3 flex items-center gap-2">
        <button onClick={onConfirm} disabled={!canConfirm} className="rounded-lg bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-40">{t("play.games.deleteConfirm", "Permanently Delete")}</button>
        <button onClick={onCancel} className="rounded border border-white/15 px-3 py-2 text-xs text-gray-400 hover:bg-white/10">{t("play.common.cancel", "Cancel")}</button>
      </div>
    </div>
  );
}

/* Trash account confirm: username + re-entered password (server-verified) + final checkbox. */
function TrashConfirm({ username, onCancel, onConfirm, flash }: { username: string | null; onCancel: () => void; onConfirm: (u: string, p: string) => Promise<string | null>; flash: (m?: string) => void }) {
  const t = useT();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [finalCk, setFinalCk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const nameOk = u.trim().toLowerCase() === ((username || "").toLowerCase());
  const canConfirm = nameOk && p.length >= 4 && finalCk && !submitting;
  const submit = async () => {
    setSubmitting(true);
    const err = await onConfirm(u, p);
    setSubmitting(false);
    if (err) { flash(err); sound.error(); }
    // on success a deletion is SCHEDULED (not executed): the panel swaps to
    // the pending banner with the execute time and the Cancel door.
  };
  return (
    <div className="mt-3 text-sm">
      <p className="text-red-200 font-semibold">{t("play.games.trashTitleV2", "Delete your account — on a 24-hour cooldown.")}</p>
      <p className="mt-1 text-xs text-gray-400">{t("play.games.trashExplain", "Your password is verified on the server first. Nothing is deleted when you confirm: a 24-hour cooldown starts, this panel shows the exact time it would take effect, and you can cancel any moment before then. Only when the window lapses is everything permanently destroyed.")}</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <label className="block">
          <span className="block text-xs text-gray-400 mb-1">{t("play.games.username", "Username")}</span>
          <input value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" placeholder={username || t("play.games.usernamePlaceholder", "your username")} className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-red-400" />
        </label>
        <label className="block">
          <span className="block text-xs text-gray-400 mb-1">{t("play.games.reenterPassword", "Re-enter password")}</span>
          <input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-white outline-none focus:border-red-400" />
        </label>
      </div>
      {!nameOk && u.trim() !== "" && <p className="mt-2 text-xs text-red-400">{t("play.games.usernameMismatch", "That doesn't match this account's username.")}</p>}
      <label className="mt-3 flex items-start gap-2">
        <input type="checkbox" checked={finalCk} onChange={(e) => setFinalCk(e.target.checked)} className="mt-0.5" />
        <span className="text-xs text-gray-400">{t("play.games.trashUnderstandV2", "I understand my account and all colonies will be permanently destroyed when the 24-hour cooldown ends, unless I cancel first.")}</span>
      </label>
      <div className="mt-3 flex items-center gap-2">
        <button onClick={submit} disabled={!canConfirm} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-40">
          {submitting ? t("play.games.trashScheduling", "Scheduling…") : t("play.games.trashSchedule", "Schedule Deletion")}
        </button>
        <button onClick={onCancel} disabled={submitting} className="rounded border border-white/15 px-3 py-2 text-xs text-gray-400 hover:bg-white/10">{t("play.common.cancel", "Cancel")}</button>
      </div>
    </div>
  );
}

/* ---------------- Expeditions tab ---------------- */

/** Per-site material breakdown (owner 2026-09-30): what a run to THIS site
 *  needs from the stores, have-vs-need, on the site's own card. Radiation gear
 *  scales with the planned team size; convoy stores (fuel, battery, mechanics)
 *  are the zone's own after the colony's research discounts — the same figures
 *  the launch gate enforces, so the card and the gate never disagree. What is
 *  shown is the need; the WHY behind each figure stays the player's discovery. */
function SiteNeeds({ state, zone, scientists }: { state: GameState; zone: Zone; scientists: number }) {
  const t = useT();
  const r = state.resources;
  const gear = requiredGear(zone, scientists);
  const convoy = convoyNeeds(state, zone);
  const rows = [
    gear.hazmat > 0 ? { id: "hazmat" as MaterialSheetId, icon: "🧥", label: t("play.gear.hazmatLabel", "Hazmat suits"), have: Math.floor(r.hazmat), need: gear.hazmat } : null,
    gear.shots > 0 ? { id: "shots" as MaterialSheetId, icon: "💉", label: t("play.gear.shotsLabel", "Radiation shots"), have: Math.floor(r.shots), need: gear.shots } : null,
    gear.alloys > 0 ? { id: "alloy" as MaterialSheetId, icon: "⚙️", label: t("play.gear.alloyLabel", "Alloy diggers"), have: Math.floor(r.alloys), need: gear.alloys } : null,
    convoy.gas > 0 ? { id: "gas" as MaterialSheetId, icon: "⛽", label: t("play.gear.fuelLabel", "Vehicle fuel"), have: Math.floor(r.gas), need: convoy.gas } : null,
    convoy.battery > 0 ? { id: "battery" as MaterialSheetId, icon: "🔋", label: t("play.gear.batteryLabel", "Battery packs"), have: Math.floor(r.battery), need: convoy.battery } : null,
    convoy.skmech > 0 ? { id: "skmech" as MaterialSheetId, icon: "🔧", label: t("play.gear.skmechLabel", "Skilled mechanics"), have: Math.floor(r.skmech), need: convoy.skmech } : null,
  ].filter((x): x is { id: MaterialSheetId; icon: string; label: string; have: number; need: number } => x !== null);
  if (rows.length === 0) return null;
  return (
    <div className="mt-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wider text-text-3">
        {t("play.gear.toField", "To field — team of {n}", { n: scientists })}
      </p>
      <ul className="mt-1 space-y-0.5">
        {rows.map((row) => {
          const ok = row.have >= row.need;
          return (
            <li key={row.label} className="flex items-center justify-between text-[11px]">
              {/* the material's name is a door (owner 2026-10-14): tap it and
                  the explanation box opens — what it is, what it's for, how
                  you get it. */}
              <button
                type="button"
                onClick={() => openMaterialSheet({ id: row.id, count: row.have })}
                className="py-1 text-left text-gray-300 underline decoration-dotted decoration-gray-500 underline-offset-2 hover:text-text-1"
              >
                {row.icon} {row.label} <span aria-hidden="true" className="text-text-3">ⓘ</span>
              </button>
              <span className={ok ? "text-ember-soft" : "text-red-300"}>
                <Bdi dir="ltr">{row.have}/{row.need}</Bdi>
                {!ok && <span className="text-text-3">{t("play.gear.short", " — short")}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ExpeditionTab({ state, now, zoneId, arrivalZoneId, onDismissArrival, onZoneChange, onOpenCircuit, pickerReopenSignal, onPickerReopenConsumed, benchRequest, onBenchRequestConsumed, onLaunch, onFlash, onCraft, onDeploy, onOpenStore, onAssignField, onDeferFieldAssignment, onBuildTier, onGoCradle }: {
  state: GameState; now: number;
  /** PREPARE LANDING (owner 2026-10-24): a pad's Prepare walk filed the
   *  Workshop row to land on (the first shortfall's craft kind, or null
   *  for the bench itself). Consumed once via the callback. */
  benchRequest?: { kind: CraftKind | null; nonce: number } | null;
  onBenchRequestConsumed?: () => void;
  /** The destination site — owned by PlayPage so the globe's Explore choice
   *  (and any pick made here) survives this tab unmounting (owner 2026-10-14). */
  zoneId: string; onZoneChange: (id: string) => void;
  /** CIRCUIT SIGNPOST (owner 2026-10-24): every site entry's "More details
   *  in the Circuit Map" button — PlayPage owns the route, the carried
   *  site, and the remembered return. fromPicker marks trips launched
   *  from a picker row, so the return can reopen the picker. */
  onOpenCircuit: (zoneId: string, fromPicker?: boolean) => void;
  /** REMEMBERED RETURN (owner 2026-10-24): bumped by PlayPage when the
   *  player comes back from a picker-launched Circuit trip — the picker
   *  reopens on the room they left. Consumed once via the callback. */
  pickerReopenSignal?: number;
  onPickerReopenConsumed?: () => void;
  /** EXPLORE ARRIVAL (owner 2026-10-24): the zone id when this visit was
   *  opened by the globe sheet's Explore door, else null. While it names
   *  the current destination, the TRIP BRIEF heads the page; the tab
   *  consumes it on unmount so a later bottom-nav visit is a fresh room. */
  arrivalZoneId: string | null; onDismissArrival: () => void;
  onLaunch: (zone: string, sci: number) => void;
  onFlash: (m?: string) => void; onCraft: (k: CraftKind, count: number, eventId: string) => Promise<any>;
  onDeploy: (d: DomainId) => void;
  /** Open the War Market (the Cradle Ledger) — the depot stall's door. */
  onOpenStore: () => void;
  /** FIELD ASSIGNMENT (owner 2026-10-22, game/escort.ts): post a hero as
   *  this field's Escort / record the first-entry pop-up's deferral. */
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
  onDeferFieldAssignment: (field: EscortFieldId) => void;
  /** BUILDING TIERS: raise the Exploration Hall's tier. */
  onBuildTier: (id: ColonyBuildingId) => void;
  onGoCradle?: () => void;
}) {
  const t = useT();
  const sel = zoneId;
  const setSel = onZoneChange;
  // Opens empty (owner 2026-10-20: no pre-filled numerals in quantity
  // boxes — the clamped "1" could never be deleted, only typed around).
  // The box holds raw text; sciN is the clamped number everything uses,
  // blank counting as 1 scientist exactly as the old floor did.
  const [sci, setSci] = useState("");
  const sciN = Math.max(1, Math.min(state.scientists, Math.trunc(Number(sci) || 1)));
  const [pickerOpen, setPickerOpen] = useState(false);
  // REMEMBERED RETURN (owner 2026-10-24): a picker-launched Circuit trip
  // hands its return signal here — reopen the picker on the same room,
  // once, so the player lands where they left, not at a reset surface.
  useEffect(() => {
    if (pickerReopenSignal) {
      setPickerOpen(true);
      onPickerReopenConsumed?.();
    }
  }, [pickerReopenSignal, onPickerReopenConsumed]);
  // PREPARE LANDING (owner 2026-10-24): a Prepare walk lands ON THE
  // BENCH — scrolled to the shortfall's own Workshop row, not the top
  // of the page and not the shelf's header. The room's own mount scroll
  // (to the destination card) fires first; this request is filed before
  // the tab switch, so a short delay lets the room settle before the
  // bench takes the landing. Consumed once per nonce, guarded by a ref:
  // the consume itself clears the prop, and an effect cleanup keyed to
  // that clear would kill the pending scroll before it fires (proven
  // in the first verify drive — the row sat a full page below the fold).
  const benchNonceRef = useRef(0);
  useEffect(() => {
    if (!benchRequest || benchNonceRef.current === benchRequest.nonce) return;
    benchNonceRef.current = benchRequest.nonce;
    const kind = benchRequest.kind;
    onBenchRequestConsumed?.();
    window.setTimeout(() => {
      const el = (kind && document.getElementById(`workshop-row-${kind}`)) || document.getElementById("exp-workshop");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 350);
  }, [benchRequest, onBenchRequestConsumed]);
  const [riskZone, setRiskZone] = useState<Zone | null>(null);
  // Flow red 3.1 (2026-10-22): the room must SHOW the site it is set on.
  // The destination picker sat ~1.6 viewports down — under the colony
  // card, the hall hero and the market stall — so a site carried in from
  // the globe's Explore read as lost even though `sel` held it. Land the
  // room on its destination, the way scrollToWorkshop lands on the bench.
  const destRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // An Explore arrival lands on its trip brief at the top of the page —
    // the scroll-to-picker below is only for plain room visits.
    if (arrivalZoneId) return;
    destRef.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The arrival is consumed by the landing it produced: leaving the tab
  // (any unmount) closes it, so coming back by the bottom nav later is a
  // fresh visit to the room, not the globe's door still standing open.
  useEffect(
    () => () => {
      if (arrivalZoneId) onDismissArrival();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // FIELD ASSIGNMENT (owner 2026-10-22): the exploration Escort. First
  // entry with nobody posted and an idle hero waiting raises the
  // assignment pop-up below; the standing strip always shows who holds
  // the post. The pop-up's deferral is recorded server-side (never
  // nags twice) — and the local dismiss keeps the Exit Law instant.
  const explEscortId = assignedEscortId(state, "exploration");
  const explEscort = explEscortId ? escortCandidates(state).find((c) => c.id === explEscortId) ?? null : null;
  const idleHeroes = escortIdleCandidates(state);
  const [assignSheetOpen, setAssignSheetOpen] = useState(false);
  const autoOpenedRef = useRef(false);
  const firstEntryPopupDue =
    !explEscortId && !fieldAssignmentDeferred(state, "exploration") && idleHeroes.length > 0;
  useEffect(() => {
    // THE ARRIVAL OWNS ITS LANDING (Exit Law — flow red 3.2, 2026-11-19):
    // while a trip brief stands, the pop-up must not auto-open. Its
    // Sheet backdrop is fixed over the whole page, brief included, so
    // the brief's exits ("‹ Back to the globe", the ✕, "← Back to
    // World") are tap-dead — the first press lands on the backdrop and
    // is silently spent dismissing this sheet instead of leaving. A
    // vetoed opening is NOT consumed (autoOpenedRef untouched, the
    // first-visit walkthrough's veto doctrine): dismiss the brief and
    // the first-entry ask can still rise in the room.
    if (arrivalZoneId) return;
    if (firstEntryPopupDue && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setAssignSheetOpen(true);
    }
  }, [firstEntryPopupDue, arrivalZoneId]);
  const deferAssignment = () => {
    setAssignSheetOpen(false);
    onDeferFieldAssignment("exploration");
  };
  const active = state.expeditions.filter((e) => e.status === "out");
  const maxSlots = 1 + state.deployedDomains.logistics;
  const canLaunch = active.length < maxSlots;
  const stepOut = hasStepOutGear(state); // Tier 0 — gates fielding ANY expedition
  // The workshop lives on THIS page now (owner 2026-09-30) — "go back and
  // prepare" scrolls to it instead of leaving for the Cradle.
  const scrollToWorkshop = () => {
    document.getElementById("exp-workshop")?.scrollIntoView({ behavior: "smooth", block: "start" });
    sound.tab();
  };

  // Deep zones are visited through the hangar: they are visible-but-locked until
  // the colony owns enough hazmat for a single-scientist recon team (suits =
  // exploration key). Alloys (extraction key) are policed by the risk pop-up.
  // LIVING SITES (owner Oct 24 2026): the picker lists the LIVING
  // country — each slot's current site (risen ground included).
  // Retired sites appear only as spent cards (below), never as
  // destinations. No ecology attached = the static catalog, as before.
  const livingZones = snapshotCurrentZones(state.siteEcology);
  const deepZones = livingZones.filter((z) => isDeepZone(z.radiationLevel));
  const mildZones = livingZones.filter((z) => !isDeepZone(z.radiationLevel));
  const spentGround = snapshotGhosts(state.siteEcology, now);
  const accessibleDeep = deepZones.filter((z) => state.resources.hazmat >= Math.max(1, hazmatPerScientist(z.radiationLevel)));
  const accessible = [...mildZones, ...accessibleDeep];
  // LOCKED DEEP ROWS (owner walk, Nov 25 2026): a hangared deep site used
  // to VANISH from this picker — no row, no name, no reason — while the
  // hangar below gated it on the same stores count. The picker now names
  // every locked deep site as a greyed row carrying the ledger
  // (NEED / HAVE / SHORT, plus where the missing suits are sitting).
  const lockedDeep = deepZones.filter((z) => !accessibleDeep.includes(z));
  const racksHazmat = hazmatInRacks(state);
  // If the destination arrived from the globe it can be a deep site this
  // colony can't reach yet — the picker must still NAME it (the room is
  // showing that site on purpose), not silently display another site.
  const selZone = snapshotZoneById(state.siteEcology, sel) ?? getZone(sel);
  // The selected run's FULL bill — the Commit button carries its total so
  // the price is on the button itself, at the point of decision.
  const selBill = engineHelpers.runBill(state, selZone);
  const selListed = accessible.some((z) => z.id === selZone.id);
  // LIVING SITES: a destination that has RETIRED since it was chosen is
  // never injected as a selectable row — the header still shows it,
  // marked Spent by its stability read, but the picker's rows are the
  // living country only.
  const selRetired = !!lifeFor(state.siteEcology, selZone.id)?.retiredAt;
  // A LOCKED deep destination is never injected as a selectable head row
  // (owner walk, Nov 25 2026): it stands in the locked rows below with
  // its ledger, greyed — named, never silently selectable, never gone.
  const selLockedDeep = isDeepZone(selZone.radiationLevel) && lockedDeep.some((z) => z.id === selZone.id);
  // The skinned site picker's rows: every reachable site, with the current
  // destination first when it arrived from the globe beyond this colony's
  // reach (a deep site) — the picker must show the site being explored.
  const pickerZones = selListed || selRetired || selLockedDeep ? accessible : [selZone, ...accessible];
  // SITE ARTWORK (owner 2026-10-25): the picker's face for a site is the
  // site's own ground — the yield painted in it — never the owner race's
  // planet (every site of a race wore the same world before tonight).
  const zoneThumb = (z: Zone) => siteArtSpec(z).thumbUrl;
  const ownerLine = (z: Zone) => (z.owner === "shared" ? t("play.zones.noRaceHome", "No race's home") : z.owner !== "special" ? t("play.zones.ownerTerritory", "{race} territory", { race: getRace(z.owner).name }) : "");

  const commit = () => {
    const zone = selZone;
    // THE BUTTON IS ALWAYS THERE (owner 2026-10-24 audit): Commit used to
    // render `disabled` while every team was out — a dimmed button that
    // could not be tapped and explained nothing (seen on the owner's own
    // screen at 1/1). The gate is spoken here instead, first, in the
    // engine eligibility's own order.
    if (!canLaunch) {
      const nextBack = active.reduce((m, e) => Math.min(m, e.startedAt + e.durationMs), Number.POSITIVE_INFINITY);
      onFlash(t("play.exp.slotsFlash", "All field teams are out ({active}/{max}) — the next team returns in {time}.", {
        active: active.length,
        max: maxSlots,
        time: fmtDuration(t, Math.max(0, nextBack - now)),
      }));
      sound.error();
      return;
    }
    // Tier 0 stepping-out gear gates fielding ANY expedition.
    if (!stepOut) {
      onFlash(t("play.exp.stepOutFlash", "The Cradle hasn't stepped out yet. Forge a Medical kit, a Mechanics kit, and an Armor kit in the 🏭 Workshop below before any team leaves."));
      sound.error();
      return;
    }
    // The pre-check quotes the FULL bill (operations + rung demand +
    // ordnance) — the same total the server charges. Quoting operations
    // alone let the button read affordable on a run the server refused
    // (owner 2026-10-16).
    const cost = engineHelpers.runPrice(state, zone);
    if (state.resources.supplies < cost) {
      onFlash(t("play.exp.suppliesFlash", "Not enough supplies. {zone} needs {cost} 📦, have {have}.", { zone: zone.name, cost, have: Math.floor(state.resources.supplies) }));
      sound.error();
      return;
    }
    if (isDeepZone(zone.radiationLevel)) {
      setRiskZone(zone); // pre-launch risk pop-up governs deep runs
      sound.click();
      return;
    }
    onLaunch(sel, sciN);
    onDismissArrival();
  };

  const goAnyway = () => {
    const zone = riskZone;
    setRiskZone(null);
    if (zone) {
      onLaunch(zone.id, sciN);
      onDismissArrival();
    }
  };

  // COMMIT SUPPLIES IN EVERY BOX (owner, Nov 25 2026): one handler set
  // behind every site box on this page — the pad, the picker rows, the
  // zone cards, the hangar cards. The pad's press routes through the
  // shared flow: eligible → the pad's own commit() discipline runs
  // exactly as before; short → the shortage pop-up (build supplies and
  // then commit) instead of the old bespoke flashes.
  const commitHandlers: CommitFlowHandlers = {
    onLaunch,
    onCraft: (k, n) => onCraft(k, n, `sitebox-${Date.now()}`),
    onBuySupplies: onOpenStore,
    onPrepare: (zone, s) => {
      setSel(zone.id);
      scrollToWorkshop();
      const shorts = engineHelpers.benchShorts(state, zone, s);
      onFlash(shorts.length > 0
        ? t("play.exp.prepareFlash", "Short: {items} — the bench below forges them.", { items: benchShortItems(t, shorts) })
        : t("play.exp.workshopFlash", "The Workshop is just below — forge what's missing, then Commit."));
    },
    onNote: onFlash,
  };
  const padFlow = useCommitFlow({ state, zone: selZone, scientists: sciN, handlers: commitHandlers, proceed: commit });

  // THE TRIP BRIEF (owner 2026-10-24): an Explore arrival from the globe
  // heads the page with the trip itself, as a LEDGER — need vs have vs
  // short per item, the Lab tier card's hold/cost/left pattern, no prose
  // ("you got to kind of spell it out sometimes — of what I need versus
  // what I have"). Every number is the engine's own: the bill from
  // runBill, the gear from requiredGear/convoyNeeds — the same figures
  // SiteNeeds prints on the zone cards and the launch gate enforces.
  const briefZone = arrivalZoneId && arrivalZoneId === sel ? selZone : null;
  const briefGear = requiredGear(selZone, sciN);
  const briefConvoy = convoyNeeds(state, selZone);
  const briefGearRows = [
    briefGear.hazmat > 0 ? { icon: "🧥", label: t("play.gear.hazmatLabel", "Hazmat suits"), have: Math.floor(state.resources.hazmat), need: briefGear.hazmat } : null,
    briefGear.shots > 0 ? { icon: "💉", label: t("play.gear.shotsLabel", "Radiation shots"), have: Math.floor(state.resources.shots), need: briefGear.shots } : null,
    briefGear.alloys > 0 ? { icon: "⚙️", label: t("play.gear.alloyLabel", "Alloy diggers"), have: Math.floor(state.resources.alloys), need: briefGear.alloys } : null,
    briefConvoy.gas > 0 ? { icon: "⛽", label: t("play.gear.fuelLabel", "Vehicle fuel"), have: Math.floor(state.resources.gas), need: briefConvoy.gas } : null,
    briefConvoy.battery > 0 ? { icon: "🔋", label: t("play.gear.batteryLabel", "Battery packs"), have: Math.floor(state.resources.battery), need: briefConvoy.battery } : null,
    briefConvoy.skmech > 0 ? { icon: "🔧", label: t("play.gear.skmechLabel", "Skilled mechanics"), have: Math.floor(state.resources.skmech), need: briefConvoy.skmech } : null,
  ].filter((x): x is { icon: string; label: string; have: number; need: number } => x !== null);
  const briefKitRows = !stepOut
    ? [
        { icon: "🩺", label: t("play.exp.kitMedical", "Medical kit"), have: Math.floor(state.resources.medkit), need: 1 },
        { icon: "🔧", label: t("play.exp.kitMech", "Mechanics kit"), have: Math.floor(state.resources.mechkit), need: 1 },
        { icon: "🛡️", label: t("play.exp.kitArmor", "Armor kit"), have: Math.floor(state.resources.armorkit), need: 1 },
      ]
    : [];
  // Every gear/convoy item and every step-out kit is a Workshop craft —
  // a shortfall in any of them has the bench as its remedy (and only
  // them: supplies, embers and energy are not bench-made).
  const briefBenchShorts = [...briefKitRows, ...briefGearRows]
    .filter((row) => row.have < row.need)
    .map((row) => ({ label: row.label, short: row.need - row.have }));
  const briefLedgerRows: { key: string; label: string; have: number | null; need: number; left: number | null; sub?: boolean }[] = [
    { key: "supplies", label: `📦 ${t("resource.supplies", "Supplies")}`, have: selBill.heldSupplies, need: selBill.totalSupplies, left: selBill.afterSupplies },
    { key: "ops", label: t("play.risk.billOps", "Operations — gear & crew"), have: null, need: selBill.operations, left: null, sub: true },
    { key: "demand", label: t("play.risk.billDemand", "Rung demand"), have: null, need: selBill.demand, left: null, sub: true },
    ...(selBill.ordnanceSupplies > 0
      ? [{ key: "ord", label: t("play.risk.billOrdnance", "Ordnance"), have: null, need: selBill.ordnanceSupplies, left: null, sub: true } as const]
      : []),
    ...(selBill.ordnanceEmbers > 0
      ? [{ key: "embers", label: `🧯 ${t("resource.embers", "Embers")}`, have: Math.floor(state.resources.embers), need: selBill.ordnanceEmbers, left: Math.floor(state.resources.embers) - selBill.ordnanceEmbers } as const]
      : []),
    ...(selBill.energyDraw > 0
      ? [{ key: "energy", label: `⚡ ${t("play.brief.energy", "Energy")}`, have: engineHelpers.energy(state).charges, need: selBill.energyDraw, left: engineHelpers.energy(state).charges - selBill.energyDraw } as const]
      : []),
    ...briefGearRows.map((row) => ({ key: `gear-${row.label}`, label: `${row.icon} ${row.label}`, have: row.have, need: row.need, left: row.have - row.need })),
    ...briefKitRows.map((row) => ({ key: `kit-${row.label}`, label: `${row.icon} ${row.label}`, have: row.have, need: row.need, left: row.have - row.need })),
  ];
  // BACK (Origin Law): return to the globe sheet this trip came from —
  // the tap-to-fly store flies the camera to the site's own marker and
  // the globe reopens its sheet with the destination still selected.
  const backToGlobeSite = () => {
    const pos = worldSiteGlobePosition(selZone.id, siteTier(selZone.risk));
    onDismissArrival();
    requestGlobeFocus(pos.lat, pos.lon);
    sound.click();
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-8" data-testid="expeditions-tab">
      {/* THE TRIP BRIEF (owner 2026-10-24): an Explore arrival from the
          globe opens on the trip itself — why he is here, what it needs,
          what he holds, what he is short — as a ledger, before anything
          tries to sell or build him anything. The Workshop below is the
          remedy for a stated shortfall, never the destination. */}
      {briefZone && (
        <section
          data-testid="expedition-trip-brief"
          className="mb-6 rounded-2xl border border-amber-400/40 bg-black/50 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="expedition-brief-back"
              onClick={backToGlobeSite}
              className="flex min-h-[44px] items-center rounded-lg border border-white/15 px-3 text-sm text-text-2 hover:bg-white/5"
            >
              {t("play.brief.back", "‹ Back to the globe")}
            </button>
            <button
              type="button"
              data-testid="expedition-brief-dismiss"
              aria-label={t("play.brief.dismiss", "Close the trip brief")}
              onClick={() => { onDismissArrival(); sound.click(); }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg text-gray-200 hover:bg-white/10"
            >
              ✕
            </button>
          </div>
          <div className="mt-2">
            <p className="text-[10px] font-bold tracking-wider text-amber-300">
              {t("play.brief.yourTrip", "Your trip from the globe")}
            </p>
            <h3 className="text-lg font-semibold text-white">
              {briefZone.name}
              {isDeepZone(briefZone.radiationLevel) ? " ☢️" : ""}
            </h3>
            <p className="text-[11px] uppercase text-text-3">{ownerLine(briefZone)}</p>
            <span className="mt-2 flex flex-wrap gap-1 text-[11px]">
              <span className="rounded bg-white/10 px-2 py-0.5 text-red-300">{t("play.zones.risk", "Risk {n}", { n: briefZone.risk })}</span>
              {briefZone.radiationLevel > 0 && (
                <span className="rounded bg-amber-400/10 px-2 py-0.5 text-amber-300">{t("play.zones.radiation", "☢️ {n}", { n: briefZone.radiationLevel })}</span>
              )}
            </span>
          </div>

          {/* SITE ARTWORK (owner 2026-10-25): the trip's ground leads the
              brief — the yield painted in it, alive, before any words. */}
          <SiteArt zone={briefZone} playerRace={state.race} variant="banner" className="mt-3 h-28 w-full rounded-xl border border-white/10" />

          {/* the yield — the engine's own loot tables, as on the pad */}
          <SiteYieldLine state={state} zone={briefZone} scientists={sciN} className="mt-2" />
          {/* the stability read — the ground's own words (Living Sites) */}
          <SiteStabilityRead state={state} zoneId={briefZone.id} className="mt-1" />

          {/* THE LEDGER — need vs have vs left, the tier card's table */}
          <div className="mt-3 overflow-hidden rounded-lg border border-white/10">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-white/5 text-left text-zinc-400">
                  <th className="px-2 py-1 font-semibold" />
                  <th className="px-2 py-1 text-right font-semibold">{t("tiers.hold", "You hold")}</th>
                  <th className="px-2 py-1 text-right font-semibold">{t("play.brief.need", "Need")}</th>
                  <th className="px-2 py-1 text-right font-semibold">{t("tiers.left", "Left")}</th>
                </tr>
              </thead>
              <tbody>
                {briefLedgerRows.map((row) => (
                  <tr key={row.key} className="border-t border-white/5 text-zinc-300">
                    <td className={`px-2 py-1 ${row.sub ? "ps-5 font-normal text-zinc-400" : "font-semibold text-zinc-200"}`}>{row.label}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{row.have !== null ? row.have.toLocaleString() : ""}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{row.need.toLocaleString()}</td>
                    <td className={`px-2 py-1 text-right tabular-nums ${row.left !== null && row.left < 0 ? "font-bold text-rose-300" : "text-emerald-300"}`}>
                      {row.left !== null ? row.left.toLocaleString() : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* the remedy, one line, only when the bench makes what's short */}
          {briefBenchShorts.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="text-[13px] font-medium text-amber-200">
                {t("play.brief.benchLine", "Short: {items} — the bench below makes them.", {
                  items: briefBenchShorts.map((s) => `${s.label} ×${s.short}`).join(" · "),
                })}
              </p>
              <button
                type="button"
                data-testid="expedition-brief-bench"
                onClick={scrollToWorkshop}
                className="min-h-[44px] rounded-lg border border-amber-300/40 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/10"
              >
                {t("play.brief.toBench", "To the bench ↓")}
              </button>
            </div>
          )}

          {/* the commit path, on the brief itself — same handler, same bill */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-xs text-gray-400">{t("exp.scientists")}</label>
            <input
              type="number"
              min={1}
              max={state.scientists}
              value={sci}
              placeholder="1"
              onChange={(e) => setSci(e.target.value)}
              className="w-20 rounded-lg border border-white/15 bg-black/60 px-2 py-2 text-white outline-none focus:border-amber-400"
            />
            <button
              type="button"
              data-testid="expedition-brief-commit"
              onClick={commit}
              className="ms-auto min-h-[44px] rounded-lg bg-ember px-5 py-2 font-semibold text-black hover:brightness-110"
            >
              {t("play.exp.commitPrice", "Commit Supplies — {total} 📦", { total: selBill.totalSupplies.toLocaleString() })}
            </button>
          </div>
        </section>
      )}
      {/* the Cradle name plate + domain tiles (owner 2026-10-01: moved here from
          the top of the Cradle page — the colony's home now greets expeditions) */}
      <CradlePlate state={state} onDeploy={onDeploy} />
      {/* exploration vista behind the page header (owner 2026-10-01: every page
          gets a background picture) */}
      <PageBanner
        image="/art/pages/exploration-banner.webp"
        raceId={state?.race}
        skinDir="exploration"
        title={t("exp.title")}
        focal="center 60%"
        className="mt-6 rounded-xl"
      />
      {/* THE EXPLORATION ESCORT (owner 2026-10-22): who holds this field,
          and the door to change the post — assignments stick until the
          player changes them by hand. Runs launched with an Escort
          posted season that hero in the exploration line. */}
      <section
        data-testid="escort-exploration-strip"
        className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-surf-2 px-4 py-3"
      >
        <p className="text-sm text-text-1">
          {explEscort
            ? t("escort.currentEscort", { field: t("escort.field.exploration"), name: explEscort.name })
            : t("escort.unassigned")}
        </p>
        <button
          type="button"
          data-testid="escort-exploration-change"
          onClick={() => setAssignSheetOpen(true)}
          className="min-h-[44px] rounded-lg border border-white/15 px-3 text-sm text-text-2"
        >
          {t("escort.change")}
        </button>
      </section>
      {/* THE ASSIGNMENT POP-UP (owner 2026-10-22): first entry with an
          idle hero waiting asks who takes this field — and says plainly
          the post sticks until changed by hand. Deferring assigns
          nobody, and work done with nobody posted seasons nobody. */}
      {assignSheetOpen ? (
        <Sheet
          open
          onClose={() => (explEscortId ? setAssignSheetOpen(false) : deferAssignment())}
          labelledBy="escort-assign-title"
          title={t("escort.popupQuestion.exploration")}
        >
          <SheetHeader
            id="escort-assign-title"
            title={t("escort.popupQuestion.exploration")}
            subtitle={t("escort.stickyLine")}
            onClose={() => (explEscortId ? setAssignSheetOpen(false) : deferAssignment())}
          />
          <div className="space-y-2 px-4 pb-4">
            {escortCandidates(state).map((c) => {
              const s = escortSeasoningSummary(c.unit);
              const line =
                s.lines.length === 0
                  ? t("escort.noSeasoning")
                  : s.wellRounded
                    ? t("escort.wellRounded")
                    : t("escort.seasonedFast", { line: t(`escort.line.${s.lines[0].line}`) });
              return (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2">
                  <div>
                    <p className="text-sm font-medium text-text-1">{c.name}</p>
                    <p className="text-xs text-text-2">{line}</p>
                  </div>
                  <button
                    type="button"
                    data-testid={`escort-popup-assign-${c.id}`}
                    disabled={c.id === explEscortId}
                    onClick={() => {
                      onAssignField("exploration", c.id);
                      setAssignSheetOpen(false);
                    }}
                    className="min-h-[44px] rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-3 text-sm font-semibold text-cyan-100 disabled:opacity-40"
                  >
                    {t("escort.assign")}
                  </button>
                </div>
              );
            })}
            {!explEscortId ? (
              <div className="pt-2">
                <button
                  type="button"
                  data-testid="escort-popup-defer"
                  onClick={deferAssignment}
                  className="min-h-[44px] rounded-lg border border-white/15 px-3 text-sm text-text-2"
                >
                  {t("escort.defer")}
                </button>
                <p className="mt-2 text-xs text-text-2">{t("escort.deferNote")}</p>
              </div>
            ) : null}
          </div>
        </Sheet>
      ) : null}
      {/* THE DEPOT STALL (owner 2026-10-14): the store's door in the world.
          The Exploration page is the depot — teams launch here, the workshop
          below builds expedition gear here — so the market keeps its counter
          here too: one striped awning, one honest sign, and through it the
          Cradle Ledger (daily specials, war bundles, supplies). The store
          stays a place you walk into, never a floating tab. */}
      <section
        data-testid="expedition-market-stall"
        className="mt-4 overflow-hidden rounded-xl border border-amber-200/30 bg-surf-2"
      >
        <div
          aria-hidden="true"
          className="h-3"
          style={{
            background: "repeating-linear-gradient(45deg, #92400e 0 10px, #f59e0b 10px 20px)",
          }}
        />
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Icon name="crate" size={26} className="shrink-0 text-amber-300" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-text-1">
              {t("exp.market.title", "War Market — Depot Stall")}
            </h3>
            <p className="mt-0.5 text-xs leading-snug text-text-3">
              {t(
                "exp.market.sub",
                "Daily specials, war bundles and supplies at the depot counter. The workshop below builds what the market doesn't stock.",
              )}
            </p>
          </div>
          <button
            type="button"
            data-testid="expedition-market-enter"
            data-primary-action="enter"
            onClick={onOpenStore}
            className="btn-primary-std flex flex-none items-center gap-1.5 rounded-lg border border-amber-200/50 bg-surf-3 text-sm font-bold text-amber-100"
          >
            <Icon name="ledger" size={15} className="shrink-0 text-amber-300" aria-hidden="true" />
            {t("exp.market.enter", "Enter the War Market")}
          </button>
        </div>
      </section>
      <div className="mt-3">
        <p className="text-sm text-gray-400">{t("play.exp.teamsAway", "Teams away:")} <b className="text-white">{active.length}/{maxSlots}</b> {!canLaunch && <span className="text-amber-300">{t("play.exp.moreSlots", " — deploy Logistics AI for more slots")}</span>}</p>
      </div>

      {/* active */}
      {active.length > 0 && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {active.map((e) => {
            const remain = e.startedAt + e.durationMs - now;
            const msLeft = Math.max(0, remain);
            const pct = Math.min(100, ((e.durationMs - msLeft) / e.durationMs) * 100);
            return (
              <div key={e.id} className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
                <div className="flex items-center justify-between">
                  <Tooltip content={tip({ what: t("play.zones.tipActiveWhat", "Active exploration — a team out in the Shatterlands."), does: t("play.zones.tipActiveDoes", "Runs in real time and resolves while you're away, returning Embers (and maybe a Chipset) to the Cradle."), how: t("play.zones.tipActiveHow", "Returns automatically once the timer hits zero. Runs launched under-geared carry their accepted radiation loss.") })}><span className="font-semibold text-amber-100">🚚 {e.label}</span></Tooltip>
                  <span className="text-xs text-gray-400">{t("play.exp.scientistCount", "{n} scientist(s)", { n: e.assignedScientists })}{e.lossPct ? t("play.exp.lossPct", " · ☢️ {pct}%", { pct: e.lossPct }) : ""}</span>
                </div>
                <p className="mt-1 text-xs text-gray-400">{t("exp.returnsIn")} <b className="text-amber-200"><Bdi dir="ltr">{fmtDuration(t, msLeft)}</Bdi></b></p>
                <div className="mt-2 h-2 rounded bg-white/10"><div className="h-2 rounded bg-ember" style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })}
        </div>
      )}

      {/* planning */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-black/40 p-5">
        <h3 className="font-semibold text-white">{t("exp.plan")} <span className="text-xs font-normal text-gray-400">{t("exp.planSub")}</span></h3>
        {!stepOut && (
          <div className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
            🏗️ <b>{t("play.exp.stepOutTitle", "The Cradle hasn't stepped out yet.")}</b> {t("play.exp.stepOutBodyA", "Fielding any exploration requires everyday logistics gear forged in the")} <b className="text-amber-200">{t("play.exp.stepOutWorkshop", "🏭 Workshop")}</b> {t("play.exp.stepOutBodyB", "below: a")} <b>{t("play.exp.kitMedical", "Medical kit")}</b> {t("play.exp.stepOutSep1", "🩺, a")} <b>{t("play.exp.kitMech", "Mechanics kit")}</b> {t("play.exp.stepOutSep2", "🔧, and an")} <b>{t("play.exp.kitArmor", "Armor kit")}</b> {t("play.exp.stepOutTail", "🛡️ (Tier 0, ~18 📦 total). Forge all three before you Commit.")}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="w-full text-xs text-gray-400">{t("exp.destination")}</label>
          {/* Skinned site picker (owner 2026-10-14): the native <select> was a
              blocky black-and-white OS widget dropped into a fully-skinned
              game. The destination is picked from an in-fiction site list —
              the world's own artwork, territory, risk and cost at a glance,
              full-width tappable rows. The picked site IS the explored site:
              `sel` is PlayPage-owned (see the zoneId prop), so a site chosen
              on the globe is the site this room is set on. */}
          <button
            type="button"
            ref={destRef}
            data-testid="site-picker-button"
            aria-expanded={pickerOpen}
            onClick={() => { setPickerOpen((o) => !o); sound.click(); }}
            style={{ backgroundImage: `linear-gradient(rgba(4,6,10,.78), rgba(4,6,10,.78)), url(/art/exploration/${state.race}-skin.webp)`, backgroundSize: "cover", backgroundPosition: "center" }}
            className="btn-primary-std flex w-full scroll-mt-24 items-center gap-3 rounded-xl border border-amber-400/40 bg-black/60 text-left hover:border-amber-300"
          >
            <img src={zoneThumb(selZone)} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-white">{selZone.name}{isDeepZone(selZone.radiationLevel) ? " ☢️" : ""}</span>
              <span className="block truncate text-[11px] uppercase text-text-3">{ownerLine(selZone)}</span>
            </span>
            <span className="flex shrink-0 flex-wrap justify-end gap-1 text-[11px]">
              <span className="rounded bg-white/10 px-2 py-0.5 text-red-300">{t("play.zones.risk", "Risk {n}", { n: selZone.risk })}</span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-lime-300">{t("play.zones.cost", "Cost {n} 📦", { n: engineHelpers.runPrice(state, selZone) })}</span>
            </span>
            <span aria-hidden className="shrink-0 text-lg text-amber-300">{pickerOpen ? "▴" : "▾"}</span>
          </button>
          {pickerOpen && (
            <div data-testid="site-picker-panel" className="w-full overflow-hidden rounded-xl border border-white/15 bg-black/80">
              <div
                className="flex items-center justify-between border-b border-white/10 py-1.5 pe-1.5 ps-3"
                style={{ backgroundImage: `linear-gradient(rgba(4,6,10,.85), rgba(4,6,10,.85)), url(/art/exploration/${state.race}-skin.webp)`, backgroundSize: "cover", backgroundPosition: "center" }}
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-amber-200">{t("play.zones.pickerTitle", "Choose a site")}</span>
                <button type="button" aria-label={t("play.zones.pickerClose", "Close site list")} onClick={() => { setPickerOpen(false); sound.click(); }} className="flex h-11 w-11 items-center justify-center rounded-lg text-lg text-gray-200 hover:bg-white/10">✕</button>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {pickerZones.map((z) => {
                  const isSel = z.id === sel;
                  const yl = siteYieldLines(t, state, z, sciN);
                  return (
                    <div
                      key={z.id}
                      className={`border-b border-white/5 last:border-b-0 ${isSel ? "bg-amber-400/10" : ""}`}
                    >
                    <button
                      type="button"
                      data-testid={`site-row-${z.id}`}
                      aria-current={isSel || undefined}
                      onClick={() => { setSel(z.id); setPickerOpen(false); sound.tab(); }}
                      className="btn-primary-std flex w-full items-center gap-3 text-left hover:bg-white/5"
                    >
                      <img src={zoneThumb(z)} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-white">{z.name}{isDeepZone(z.radiationLevel) ? " ☢️" : ""}</span>
                        <span className="block text-[11px] text-gray-300">{yl.guaranteed}</span>
                        {yl.chance && <span className="block text-[11px] text-gray-400">{yl.chance}</span>}
                      </span>
                      <span className="flex max-w-[148px] shrink-0 flex-wrap justify-end gap-1 text-[11px]">
                        <span className="rounded bg-white/5 px-2 py-0.5 text-red-300">{t("play.zones.risk", "Risk {n}", { n: z.risk })}</span>
                        {z.radiationLevel > 0 && <span className="rounded bg-amber-400/10 px-2 py-0.5 text-amber-300">{t("play.zones.radiation", "☢️ {n}", { n: z.radiationLevel })}</span>}
                        <span className="rounded bg-white/5 px-2 py-0.5 text-lime-300">{t("play.zones.cost", "Cost {n} 📦", { n: engineHelpers.runPrice(state, z) })}</span>
                      </span>
                      {isSel && <span className="shrink-0 rounded bg-ember px-2 py-0.5 text-[11px] font-semibold text-black">{t("play.zones.destinationTag", "Destination")}</span>}
                    </button>
                    {/* CIRCUIT SIGNPOST (owner 2026-10-24): every picker
                        entry carries the button — this site's full
                        description lives on the Circuit Map. A sibling of
                        the row's select button (never nested inside it);
                        leaving from here reopens the picker on return. */}
                    <div className="flex items-center justify-end gap-2 px-3 pb-2">
                      <CommitSuppliesButton state={state} zone={z} scientists={sciN} handlers={commitHandlers} testId={`commit-supplies-row-${z.id}`} className="min-h-[40px] rounded-lg bg-ember px-3 py-1.5 text-xs font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" />
                      <CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id, true)} />
                    </div>
                    </div>
                  );
                })}
                {/* LOCKED DEEP ROWS (owner walk, Nov 25 2026): hangared
                    deep sites stand in the picker too — greyed, named,
                    carrying the ledger and where the suits are. Never
                    omitted, never silent, never selectable. */}
                {lockedDeep.map((z) => {
                  const need = deepSiteSuitNeed(z);
                  const have = Math.floor(state.resources.hazmat);
                  const short = Math.max(0, need - have);
                  const isSel = z.id === sel;
                  return (
                    <div
                      key={z.id}
                      data-testid={`site-row-locked-${z.id}`}
                      className={`border-b border-white/5 bg-black/60 opacity-60 last:border-b-0 ${isSel ? "bg-amber-400/5" : ""}`}
                    >
                      <div className="flex w-full items-center gap-3 px-3 py-2.5">
                        <img src={zoneThumb(z)} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover grayscale" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-gray-300">🔒 {z.name} ☢️</span>
                          <span className="block text-[11px] font-medium text-amber-300/90">
                            {t("play.zones.lockedLedger", "🧥 NEED {need} · HAVE {have} · SHORT {short}", { need, have, short })}
                          </span>
                          {racksHazmat > 0 && (
                            <span className="block text-[11px] text-gray-400">
                              {t("play.zones.lockedRacks", "{n} more in vehicle racks", { n: racksHazmat })}
                            </span>
                          )}
                        </span>
                        <span className="flex max-w-[148px] shrink-0 flex-wrap justify-end gap-1 text-[11px]">
                          <span className="rounded bg-white/5 px-2 py-0.5 text-red-300/80">{t("play.zones.risk", "Risk {n}", { n: z.risk })}</span>
                          <span className="rounded bg-amber-400/10 px-2 py-0.5 text-amber-300/80">{t("play.zones.radiation", "☢️ {n}", { n: z.radiationLevel })}</span>
                        </span>
                        {isSel && <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-gray-200">{t("play.zones.destinationTag", "Destination")}</span>}
                      </div>
                      {/* COMMIT SUPPLIES IN THE LOCKED ROW (owner
                          ruling, Nov 25 2026): the same door the
                          hangar card carries — the shortage pop-up
                          builds the missing suits, then commits. */}
                      <div className="flex items-center justify-end gap-2 px-3 pb-2">
                        <CommitSuppliesButton state={state} zone={z} scientists={sciN} handlers={commitHandlers} testId={`commit-supplies-row-locked-${z.id}`} className="min-h-[40px] rounded-lg bg-ember px-3 py-1.5 text-xs font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" />
                        <CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id, true)} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {/* the destination's yield statement (owner 2026-10-24) — from
              the engine's own loot tables (game/site-yields.ts) */}
          <SiteYieldLine state={state} zone={selZone} scientists={sciN} className="w-full ps-1" />
          {/* STABILITY READ (Living Sites): the destination states its
              stability in words — Sound / Thinning / Fading / Critical.
              Words only; never a countdown, never the number. */}
          <SiteStabilityRead state={state} zoneId={selZone.id} className="w-full ps-1" />
          {/* CIRCUIT SIGNPOST (owner 2026-10-24): the destination's full
              description lives on the Circuit Map — a nice little button
              right there, one tap and you go right to it (this site's
              node, centered and ringed on arrival). */}
          <div className="w-full ps-1">
            <CircuitDetailsButton zoneId={selZone.id} onOpen={(z) => onOpenCircuit(z)} />
          </div>
          <Tooltip content={tipT(t, "lab", "scientists", LAB_TIPS.scientists)}><label className="text-xs text-gray-400">{t("exp.scientists")}</label></Tooltip>
          <input type="number" min={1} max={state.scientists} value={sci} placeholder="1" onChange={(e) => setSci(e.target.value)} className="w-20 rounded-lg border border-white/15 bg-black/60 px-2 py-2 text-white outline-none focus:border-amber-400" />
          <Tooltip content={tip({ what: t("play.zones.tipCommitWhat", "Commit Supplies — launch this exploration."), does: t("play.zones.tipCommitDoes", "Spends the destination's Supplies cost and sends your team out in real time. Deep zones open the pre-launch risk pop-up first. Farther sites also draw on the convoy's fuel & battery stores."), how: t("play.zones.tipCommitHow", "Requires a stepped-out Cradle (Tier 0 kits), enough Supplies, a free field slot, and enough fuel/battery for the distance. Returns Embers (and maybe a Chipset) when it completes.") })}>
            <button onClick={padFlow.press} disabled={padFlow.building} className="ms-auto min-h-[44px] rounded-lg bg-ember px-5 py-2 font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40">
              {padFlow.building ? t("commit.buildingShort", "Building…") : t("play.exp.commitPrice", "Commit Supplies — {total} 📦", { total: selBill.totalSupplies.toLocaleString() })}
            </button>
          </Tooltip>
          {padFlow.modalOpen && (
            <CommitShortageModal
              state={state}
              zone={selZone}
              scientists={sciN}
              handlers={commitHandlers}
              onClose={() => padFlow.setModalOpen(false)}
              onBuild={padFlow.buildFromModal}
            />
          )}
        </div>
      </div>

      {/* the workshop — the page's own forge (owner 2026-09-30: most of it is
          built FOR exploration, so it lives here now, with a value box per kit
          instead of the old one-at-a-time sheet) */}
      <div id="exp-workshop" className="mt-6 scroll-mt-24">
        <WorkshopShelf state={state} onCraft={onCraft} />
      </div>

      {/* zone list — mild zones */}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {mildZones.map((z) => {
          const cost = engineHelpers.runPrice(state, z);
          const stats = engineHelpers.zoneProspects(state, z);
          const ownerRace = z.owner !== "shared" && z.owner !== "special" ? getRace(z.owner) : null;
          const owner = z.owner === "shared" ? t("play.zones.noRaceHome", "No race's home") : ownerRace ? t("play.zones.ownerTerritory", "{race} territory", { race: ownerRace.name }) : "";
          const ownerTip = z.owner === "shared"
            ? OWNER_TIPS.shared
            : ownerRace
              ? { what: t("play.zones.ownerTipWhat", "{race} territory — a home region of the Shatterlands.", { race: ownerRace.name }), does: t("play.zones.ownerTipDoes", "Rich in that race's own AI — embers, chipsets, and a UNIQUE territory material used in the alloy recipe. Every race is incomplete alone."), how: t("play.zones.ownerTipHow", "Reach this region to loot {race} embers + their territory material alongside the site's base yield.", { race: ownerRace.name }) }
              : OWNER_TIPS.shared;
          return (
            <div key={z.id} className={`rounded-xl border p-4 ${sel === z.id ? "border-amber-400/50 bg-amber-400/5" : "border-white/10 bg-black/30"}`} onClick={() => { setSel(z.id); sound.tab(); }}>
              {/* SITE ARTWORK (owner 2026-10-25): the card's face is the
                  site's ground — yield in the dirt, alive. */}
              <SiteArt zone={z} playerRace={state.race} variant="banner" className="mb-3 h-24 w-full rounded-lg" />
              <div className="flex items-baseline justify-between gap-2">
                <Tooltip content={tip({ what: z.name, does: z.flavor, how: t("play.zones.selectHow", "Select it above and Commit Supplies to send a team here.") })}><span className="font-semibold text-white cursor-pointer">{z.name}</span></Tooltip>
                <Tooltip content={tip(ownerTip)}><span className="text-[11px] uppercase text-text-3">{owner}</span></Tooltip>
              </div>
              <p className="mt-1 text-xs text-gray-400">{z.flavor}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <Tooltip content={tipT(t, "expedition", "risk", EXPEDITION_TIPS.risk)}><span className="rounded bg-white/5 px-2 py-0.5 text-red-300">{t("play.zones.risk", "Risk {n}", { n: z.risk })}</span></Tooltip>
                <Tooltip content={tipT(t, "expedition", "radiation", EXPEDITION_TIPS.radiation)}><span className={`rounded px-2 py-0.5 ${z.radiationLevel > 0 ? "bg-amber-400/10 text-amber-300" : "bg-white/5 text-gray-400"}`}>{t("play.zones.radiation", "☢️ {n}", { n: z.radiationLevel })}</span></Tooltip>
                {z.radiationLevel >= 20 && z.radiationLevel < DEEP && (
                  <Tooltip content={tipT(t, "expedition", "radiation", EXPEDITION_TIPS.radiation)}><span className="rounded bg-amber-400/10 px-2 py-0.5 text-amber-300/90">{t("play.zones.mildRad", "⚠️ mild radiation — recovery possible but thin without shots")}</span></Tooltip>
                )}
                {ownerRace && <Tooltip content={tipT(t, "resource", "mats", RESOURCE_TIPS.mats)}><span className="rounded bg-white/5 px-2 py-0.5 text-purple-300">{t("play.zones.material", "◈ material: {m}", { m: ownerRace.name.replace("The ", "") })}</span></Tooltip>}
                <Tooltip content={tipT(t, "expedition", "embers", EXPEDITION_TIPS.embers)}><span className="rounded bg-white/5 px-2 py-0.5 text-amber-200">{t("play.zones.embers", "~{n} Embers", { n: stats.embers })}</span></Tooltip>
                <Tooltip content={tipT(t, "expedition", "chipset", EXPEDITION_TIPS.chipset)}><span className="rounded bg-white/5 px-2 py-0.5 text-cyan-300">{t("play.zones.chipset", "Chipset {pct}%", { pct: Math.round(stats.chipsetChance * 100) })}</span></Tooltip>
                <Tooltip content={tipT(t, "expedition", "cost", EXPEDITION_TIPS.cost)}><span className="rounded bg-white/5 px-2 py-0.5 text-lime-300">{t("play.zones.cost", "Cost {n} 📦", { n: cost })}</span></Tooltip>
              </div>
              <SiteYieldLine state={state} zone={z} scientists={sciN} className="mt-2" />
              <SiteNeeds state={state} zone={z} scientists={sciN} />
              {/* COMMIT SUPPLIES IN THE BOX (owner, Nov 25 2026): the
                  card commits its own run — no scroll back to the pad. */}
              <div className="mt-3">
                <CommitSuppliesButton state={state} zone={z} scientists={sciN} handlers={commitHandlers} testId={`commit-supplies-card-${z.id}`} className="min-h-[44px] rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" />
              </div>
              {/* CIRCUIT SIGNPOST (owner 2026-10-24): every site entry
                  carries the button — the full description lives on the
                  Circuit Map, at this site's own node. */}
              <div className="mt-2">
                <CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id)} />
              </div>
            </div>
          );
        })}
      </div>

      {/* SPENT GROUND (Living Sites): sites retired inside their grace
          window — named and marked spent, never selectable, nothing to
          launch. After grace they are simply gone; the risen ground
          that replaced them stands in the lists above. */}
      {spentGround.length > 0 && (
        <div className="mt-4 grid gap-3 md:grid-cols-2" data-testid="spent-ground">
          {spentGround.map(({ zone: z }) => (
            <div key={z.id} className="rounded-xl border border-white/10 bg-black/40 p-4 opacity-75">
              {/* SITE ARTWORK: spent ground keeps its face — dead, greyed,
                  still. The ground remembers what it was. */}
              <SiteArt zone={z} spent variant="banner" className="mb-3 h-24 w-full rounded-lg" />
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-gray-300">🪦 {z.name}</span>
                <span className="text-[11px] uppercase text-gray-500">{t("sites.stabilitySpent", "Spent")}</span>
              </div>
              <p className="mt-1 text-xs text-gray-500">{z.flavor}</p>
              <p className="mt-2 text-xs text-gray-400">{t("sites.spentNote", "Spent — this ground has retired. New ground rises on its slot.")}</p>
              <div className="mt-2">
                <CircuitDetailsButton zoneId={slotIdOf(z.id)} onOpen={(id) => onOpenCircuit(id)} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* the hangar — deep radiation zones, visible but gated */}
      <div className="mt-6 rounded-2xl border border-red-400/20 bg-red-400/5 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold text-white">{t("play.zones.hangarTitle", "☢️ The Hangar — Deep Shatterlands")} <span className="text-xs font-normal text-gray-400">{t("play.zones.hangarSub", "— visually distant, radiation-locked")}</span></h3>
          <span className="text-[11px] text-gray-400">{t("exp.suits")}</span>
        </div>
        {deepZones.map((z) => {
          const locked = !accessibleDeep.includes(z);
          const cost = engineHelpers.runPrice(state, z);
          const stats = engineHelpers.zoneProspects(state, z);
          return (
            <div key={z.id} className={`mt-3 rounded-xl border p-4 ${locked ? "border-white/10 bg-black/40 opacity-70" : sel === z.id ? "border-amber-400/50 bg-amber-400/5" : "border-white/10 bg-black/30"}`}>
              {/* SITE ARTWORK (owner 2026-10-25): deep ground shows its
                  face too — hangared ground reads dead until it opens. */}
              <SiteArt zone={z} playerRace={state.race} spent={locked} variant="banner" className="mb-3 h-24 w-full rounded-lg" />
              <div className="flex items-baseline justify-between gap-2">
                <Tooltip content={tip({ what: t("play.zones.deepTipWhat", "{zone} — a hangared deep site.", { zone: z.name }), does: z.flavor, how: locked ? t("play.zones.deepTipLocked", "Locked until you forge enough hazmat for a suited recon team. Craft suits in the Workshop.") : t("play.zones.deepTipUnlocked", "Selectable through the hangar. Committing opens the pre-launch risk pop-up.") })}>
                  <span className={`font-semibold ${locked ? "text-text-3" : "text-white"}`}>{locked ? "🔒 " : "☢️ "}{z.name}</span>
                </Tooltip>
                <span className="text-[11px] uppercase text-text-3">{t("exp.deepSite")}</span>
              </div>
              <p className="mt-1 text-xs text-gray-400">{z.flavor}</p>
              {locked ? (
                <>
                <p className="mt-2 text-xs text-amber-300/90">{t("play.zones.hangaredA", "🔒 Hangared — needs ")}<b className="text-amber-200">{t("play.zones.hangaredSuits", "{n} hazmat suit(s)", { n: Math.max(1, hazmatPerScientist(z.radiationLevel)) })}</b>{t("play.zones.hangaredB", " for a suited recon team before this deep site is reachable. Forge them in the 🏭 Workshop below.")}</p>
                {/* THE LEDGER (owner walk, Nov 25 2026): the lock line
                    carried NEED alone — the player could not see why it
                    was still shut. HAVE and SHORT stand beside it now,
                    and suits sitting in a vehicle rack are named. */}
                <p className="mt-1 text-xs font-medium text-amber-200/90">
                  {t("play.zones.hangaredLedger", "🧥 HAVE {have} · SHORT {short}", { have: Math.floor(state.resources.hazmat), short: Math.max(0, deepSiteSuitNeed(z) - Math.floor(state.resources.hazmat)) })}
                  {racksHazmat > 0 ? t("play.zones.hangaredRacks", " — {n} more in vehicle racks", { n: racksHazmat }) : ""}
                </p>
                {/* COMMIT SUPPLIES IN THE LOCKED BOX (owner ruling,
                    Nov 25 2026): the hangared box carries the door too —
                    its shortage pop-up is where the missing hazmat
                    suits get built, then the run commits. The locked
                    box shipped without it and stranded the player
                    short one suit (Dark Matter Observatory, live). */}
                <div className="mt-3">
                  <CommitSuppliesButton state={state} zone={z} scientists={sciN} handlers={commitHandlers} testId={`commit-supplies-hangar-${z.id}`} className="min-h-[44px] rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" />
                </div>
                {/* CIRCUIT SIGNPOST (owner 2026-10-24): even a hangared
                    site can be read about — its description lives on the
                    Circuit Map. */}
                <div className="mt-2">
                  <CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id)} />
                </div>
                </>
              ) : (
                <>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                  <Tooltip content={tipT(t, "expedition", "risk", EXPEDITION_TIPS.risk)}><span className="rounded bg-white/5 px-2 py-0.5 text-red-300">{t("play.zones.risk", "Risk {n}", { n: z.risk })}</span></Tooltip>
                  <Tooltip content={tipT(t, "expedition", "radiation", EXPEDITION_TIPS.radiation)}><span className="rounded bg-red-400/10 px-2 py-0.5 text-red-300">{t("play.zones.deepRadiation", "☢️ {n} deep radiation", { n: z.radiationLevel })}</span></Tooltip>
                  <Tooltip content={tipT(t, "expedition", "embers", EXPEDITION_TIPS.embers)}><span className="rounded bg-white/5 px-2 py-0.5 text-amber-200">{t("play.zones.embers", "~{n} Embers", { n: stats.embers })}</span></Tooltip>
                  <Tooltip content={tipT(t, "expedition", "chipset", EXPEDITION_TIPS.chipset)}><span className="rounded bg-white/5 px-2 py-0.5 text-cyan-300">{t("play.zones.chipset", "Chipset {pct}%", { pct: Math.round(stats.chipsetChance * 100) })}</span></Tooltip>
                  <Tooltip content={tipT(t, "expedition", "cost", EXPEDITION_TIPS.cost)}><span className="rounded bg-white/5 px-2 py-0.5 text-lime-300">{t("play.zones.cost", "Cost {n} 📦", { n: cost })}</span></Tooltip>
                <Tooltip content={tipT(t, "expedition", "alloyShort", EXPEDITION_TIPS.alloyShort)}>
                  <span className={`rounded px-2 py-0.5 ${state.resources.alloys >= 1 ? "bg-ember/10 text-ember-soft" : "bg-red-400/10 text-red-300"}`}>
                    {state.resources.alloys >= 1 ? t("play.zones.extractReady", "⚙️ extraction ready") : t("play.zones.noAlloy", "⚙️ no alloy — find ≠ retrieve")}
                  </span>
                </Tooltip>
              </div>
              <SiteYieldLine state={state} zone={z} scientists={sciN} className="mt-2" />
              <SiteNeeds state={state} zone={z} scientists={sciN} />
              {/* CIRCUIT SIGNPOST (owner 2026-10-24): every site entry
                  carries the button — the full description lives on the
                  Circuit Map, at this site's own node. */}
              <div className="mt-2">
                <CircuitDetailsButton zoneId={z.id} onOpen={(id) => onOpenCircuit(id)} />
              </div>
              </>
            )}
              {!locked && (
                <div className="mt-3">
                  <CommitSuppliesButton state={state} zone={z} scientists={sciN} handlers={commitHandlers} testId={`commit-supplies-hangar-${z.id}`} className="min-h-[44px] rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* pre-launch risk pop-up (deep zones only — free-play, never a lock) */}
      {riskZone && (
        <RiskModal
          state={state}
          zone={riskZone}
          scientists={sciN}
          onGo={goAnyway}
          onPrepare={() => {
            setRiskZone(null);
            scrollToWorkshop();
            // Name the shortfall, not just the room (owner 2026-10-24):
            // the bench computation's own items, one line.
            const shorts = engineHelpers.benchShorts(state, riskZone, sciN);
            onFlash(shorts.length > 0
              ? t("play.exp.prepareFlash", "Short: {items} — the bench below forges them.", { items: benchShortItems(t, shorts) })
              : t("play.exp.workshopFlash", "The Workshop is just below — forge what's missing, then Commit."));
          }}
          onSafer={() => {
            setRiskZone(null);
            const safe = mildZones.find((z) => z.radiationLevel === 0) || mildZones[0];
            if (safe) { setSel(safe.id); onFlash(t("play.exp.saferFlash", "Selected a safer destination. The deep can wait.")); }
          }}
          onCancel={() => { setRiskZone(null); sound.click(); }}
        />
      )}
      {/* BUILDING TIERS (§9): the Exploration Hall's own house card. */}
      <div className="mt-4">
        <BuildingTierCard state={state} now={now} buildingId="exploration" onRaise={() => onBuildTier("exploration")} onGoCradle={onGoCradle} />
      </div>
    </main>
  );
}

/* ---------------- Lab tab ---------------- */

/* A study's progress (owner 2026-10-17: "I still need progress bars in the
   lab"). The study rows carried a h-1.5 hairline and a countdown — no fill
   you could read at arm's length, no percent. Now the shared bar: fill from
   the study record's own timestamps via the ONE research computation,
   percent + time left beside it, ticking on its own 1s clock. */
function StudyProgress({ job, now }: { job: GameState["studies"][number]; now: number }) {
  const t = useT();
  const liveNow = useSecondTick(now);
  const { pct, remainingMs } = engineHelpers.researchProgress(job, liveNow);
  return (
    <div data-testid="lab-study-progress" className="rounded-lg bg-white/5 p-3">
      <div className="flex justify-between text-xs text-gray-300">
        <span>{job.kind === "ember" ? (job.burn != null ? t("play.lab.studyingEmbersBatch", "🔬 Studying Embers — burning {n} 🧯", { n: job.burn }) : t("play.lab.studyingEmbers", "🔬 Studying Embers")) : t("play.lab.studyingChipset", "🔬 Studying a Chipset")}</span>
        <span className="flex items-center gap-1">
          <Bdi dir="ltr">{t("rviews.progressPct", "{pct}%", { pct })}</Bdi>
          <span aria-hidden="true">·</span>
          <Bdi dir="ltr">{fmtDuration(t, remainingMs)}</Bdi>
          {t("play.lab.timeLeft", "left")}
        </span>
      </div>
      <div className="mt-1.5">
        <ProgressBar pct={pct} barClass={job.kind === "chipset" ? "bg-cyan-400" : "bg-ember"} />
      </div>
    </div>
  );
}

/* A program deploy's progress IN THE LAB (owner 2026-10-17). Deploying AI
   runs for hours on state.programDeploy, and the Lab — the very place the
   Deploy tap happens — rendered none of it: tap Deploy, the cost lands,
   and the screen sat unchanged until the level arrived hours later; the
   only bar in the game lived on the Cradle overview. Now the section that
   starts the work shows the work, and the running domain's own card
   carries it too: the shared bar, percent + time left, computed from the
   record's own timestamps via deployProgress (time tokens already spent
   pull the finish forward — the engine's effective-finish convention). */
function DeployProgress({ state, now }: { state: GameState; now: number }) {
  const t = useT();
  const liveNow = useSecondTick(now);
  const job = state.programDeploy;
  if (!job) return null;
  const { pct, remainingMs } = engineHelpers.deployProgress(job, liveNow);
  const def = DOMAINS.find((d) => d.id === job.domain);
  const targetLevel = (state.deployedDomains[job.domain] ?? 0) + 1;
  return (
    <div data-testid="lab-deploy-progress" className="rounded-lg bg-white/5 p-3">
      <div className="flex justify-between text-xs text-gray-300">
        <span>
          ⚙️ {t("formations.deploying", "Deploying…")} {def ? t(`domain.${def.id}.name`, def.name) : job.domain}
          {" · "}
          {t("tile.lv", { level: targetLevel })}
        </span>
        <span className="flex items-center gap-1">
          <Bdi dir="ltr">{t("rviews.progressPct", "{pct}%", { pct })}</Bdi>
          <span aria-hidden="true">·</span>
          <Bdi dir="ltr">{fmtDuration(t, remainingMs)}</Bdi>
          {t("rviews.timeLeft", "left")}
        </span>
      </div>
      <div className="mt-1.5">
        <ProgressBar pct={pct} />
      </div>
    </div>
  );
}

function LabTab({ state, now, onStudy, onDeploy, onBeginResearch, onAllocatePoint, onChooseSpec, onChooseRevelation, onBuildProbe, onLaunchProbe, onCollectProbe, viewRequest, onGoExpeditions, onBuildTier, onGoCradle }: { state: GameState; now: number; onStudy: (k: "ember" | "chipset", burn?: number) => void; onDeploy: (d: DomainId) => void; onBeginResearch: (techId: string, leaderId: string) => void; onAllocatePoint: (leaderId: string, attr: "research" | "economy" | "combat" | "engineering") => void; onChooseSpec: (leaderId: string, path: "scholar" | "marshal" | "quartermaster") => void; onChooseRevelation: (choice: "sealed" | "open") => void; onBuildProbe: () => void; onLaunchProbe: (serverId: string) => void; onCollectProbe: (probeId: string) => void; /** BUILDING TIERS: raise the Lab's tier; the trunk gate's Go walks to the Cradle. */
  onBuildTier: (id: ColonyBuildingId) => void; onGoCradle?: () => void; /** A Go-button landing from a gated surface asks for a view by nonce (owner, Oct 20 2026). */
  viewRequest?: { view: "deploy" | "research" | "leaders"; nonce: number } | null; /** A short deploy's "Go earn embers" leaves for Expeditions. */
  onGoExpeditions?: () => void }) {
  const t = useT();
  const studying = engineHelpers.studying(state);
  const busy = studying.length >= state.scientists;
  const r = state.resources;
  // THE LEDGER RULE (owner 2026-10-16): held → cost → after at the study
  // buttons themselves — the header chips are no longer the only place a
  // balance lives, and nobody leaves the Lab to check their Embers.
  const emberLedger = engineHelpers.studyLedger(state, "ember");
  const chipsetLedger = engineHelpers.studyLedger(state, "chipset");
  // LAB BATCH BURN (owner Nov 19 2026): the batch the next Ember study
  // will eat — null = the tier's base burn. The effective burn is
  // clamped to [base, min(100, held)] at render, so a spend or a tier
  // rise can never leave the picker pointing at a number the engine
  // would refuse; when held < base the picker rests at base and the
  // card reads SHORT. Every number below is the engine's own.
  const [batchPick, setBatchPick] = useState<number | null>(null);
  const baseBurn = engineHelpers.studyBaseBurn(state);
  const batchCap = Math.max(baseBurn, Math.min(engineHelpers.studyBatchMax(), Math.floor(r.embers)));
  const batch = Math.min(Math.max(batchPick ?? baseBurn, baseBurn), batchCap);
  const batchLedger = engineHelpers.studyLedger(state, "ember", batch);
  const batchSecs = engineHelpers.studySecsForBurn(state, batch);
  const batchYield = engineHelpers.studyYieldForBurn(state, batch);
  const [view, setView] = useState<"deploy" | "research" | "leaders">("deploy");
  // A Go-button landing files its view ask by nonce; honour it on arrival
  // and on any later re-ask while the Lab is already open.
  useEffect(() => {
    if (viewRequest) setView(viewRequest.view);
  }, [viewRequest]);
  // A short deploy button's one-line gate explanation (owner, Oct 20 2026):
  // which domain was tapped, and which of its two costs is short.
  const [deployHint, setDeployHint] = useState<{ domain: DomainId; kind: "insight" | "embers" } | null>(null);
  const leaderCount = state.leaders.filter((l) => l.status === "active").length;
  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      {/* lab interior behind the page header (owner 2026-10-01: every page gets
          a background picture — Hans's own lab photo wasn't in the media
          library, so this one was generated to match the game's art) */}
      <PageBanner
        image="/art/pages/lab-banner.webp"
        title={t("lab.title")}
        sub={
          <>{t("play.lab.twoTracks", "Two tracks:")} <b className="text-amber-200">{t("play.lab.trackRecovered", "Recovered AI")}</b> {t("play.lab.trackRecoveredSub", "(study Embers & Chipsets → Deploy) and")} <b className="text-purple-300">{t("play.lab.trackHuman", "Human knowledge")}</b> {t("play.lab.trackHumanSub", "(spend 📜 Codices on the Research Tree, run by your Leaders).")}</>
        }
        focal="center 45%"
      />

      {/* BUILDING TIERS (§5): the Lab's own house card — its ember burn,
          pace and benches rise here. It stands at the TOP of the page,
          right under the banner like every other house's card (owner
          2026-10-23: "I need to have a tier button on my Lab — I don't
          see it": the card used to sit at the very bottom of this long
          page, under the study/deploy sections and the journal, where a
          player standing in the Lab never reached it). */}
      <div className="mt-4">
        <BuildingTierCard state={state} now={now} buildingId="lab" onRaise={() => onBuildTier("lab")} onGoCradle={onGoCradle} />
      </div>

      {/* THE LAB'S KEEPER — the fifth escort field (owner 2026-10-23:
          "Heroes should have a lab appointment"). The post is the ONE
          assignment system's "lab" field (escort.ts): the holder is
          read from the registry, never a second slot. The keeper
          section stands with the tier card, where a player standing in
          the Lab sees who keeps the house — or that nobody does, with
          the road to the Hall named. Appointing itself lives at the
          Hall and the Loadout desk, like every field's standing door.
          PRESENCE ONLY: no research bend rides this post until the
          owner rules one, and this section claims none. */}
      {(() => {
        const labKeeperId = assignedEscortId(state, "lab");
        const labKeeper = labKeeperId
          ? escortCandidates(state).find((c) => c.id === labKeeperId) ?? null
          : null;
        return (
          <section className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4" aria-label={t("lab.keeper", "The Lab's Keeper")} data-testid="lab-keeper">
            <h2 className="text-base font-bold text-text-1">{t("lab.keeper", "The Lab's Keeper")}</h2>
            <p className="mt-1 text-sm text-text-3">
              {t("lab.keeperSub", "One of your heroes keeps this Hall. He answers for it on comms and reports its benches at the day's debrief.")}
            </p>
            {labKeeper ? (
              <div className="mt-3 rounded-lg bg-white/[0.04] p-3" data-testid="lab-keeper-current">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-bold text-text-1">{labKeeper.name}</span>
                  <span className="rounded-full bg-purple-400/15 px-2 py-0.5 text-xs font-bold text-purple-200">
                    {t("lab.keepsChip", "🔬 {name} keeps the Lab", { name: labKeeper.name })}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-text-3" data-testid="lab-keeper-vacant">
                {t("lab.keeperVacant", "No hero posted to the Lab — appoint one in the Heroes Hall and his voice joins this Hall.")}
              </p>
            )}
          </section>
        );
      })()}

      <div className="mt-4 flex flex-wrap gap-2">
        {([["deploy", t("lab.tabDeploy")], ["research", t("lab.tabResearch")], ["leaders", t("lab.tabLeaders", { n: leaderCount, cap: engineHelpers.leaderSlots(state) })]] as [typeof view, string][]).map(([id, label]) => (
          <button key={id} onClick={() => { setView(id); sound.tab(); }} className={`${BTN_TAB} ${view === id ? "bg-ember text-black shadow-[0_2px_14px_rgba(245,176,77,0.35)] hover:brightness-110" : "border border-white/25 bg-white/5 text-gray-100 hover:bg-white/10"}`}>{label}</button>
        ))}
        {/* THE OFFICER'S COURSE DOOR (Nov 22 2026): the queue he keeps
            stands one tap from the bench it works. */}
        <button type="button" data-testid="officer-course-open" onClick={() => { openWindow("officer-course"); sound.click(); }} className={`${BTN_TAB} border border-amber-300/50 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20`}>
          {t("help.courseDoor", "🧭 Officer's course")}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-3 items-center text-sm">
        <Tooltip content={tipT(t, "resource", "insight", RESOURCE_TIPS.insight)}><button type="button" onClick={() => openMaterialSheet({ id: "insight", count: Math.round(state.insight) })} className="inline-flex btn-std items-center gap-1 rounded-lg bg-ember/10 border border-ember/30 text-ember-soft transition-all hover:bg-ember/20 active:scale-[0.98]">{t("play.lab.insight", "Insight: {n}", { n: Math.round(state.insight) })} <span aria-hidden="true" className="opacity-70">ⓘ</span></button></Tooltip>
        <Tooltip content={tipT(t, "resource", "codices", RESOURCE_TIPS.codices)}><button type="button" onClick={() => openMaterialSheet({ id: "codices", count: state.codices })} className="inline-flex btn-std items-center gap-1 rounded-lg bg-purple-400/10 border border-purple-400/30 text-purple-200 transition-all hover:bg-purple-400/20 active:scale-[0.98]">{t("play.lab.codices", "📜 Codices: {n}", { n: state.codices })} <span aria-hidden="true" className="opacity-70">ⓘ</span></button></Tooltip>
        <Tooltip content={tipT(t, "lab", "scientists", LAB_TIPS.scientists)}><span className="rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-gray-300">{t("play.lab.scientists", "Scientists: {n}", { n: state.scientists })} <span className="text-text-3">{t("play.lab.scientistsBusy", "({busy} busy / {cap} cap)", { busy: studying.length, cap: engineHelpers.scientistCap(state) })}</span></span></Tooltip>
      </div>

      {view === "research" && <ResearchTreeView state={state} now={now} onBeginResearch={onBeginResearch} onBuildProbe={onBuildProbe} onLaunchProbe={onLaunchProbe} onCollectProbe={onCollectProbe} onQueueResearch={(techId) => act(() => queuesFn({ data: { token: token!, queue: "research", op: "add", techId } }), "queue research")} onDropQueuedResearch={(techId) => act(() => queuesFn({ data: { token: token!, queue: "research", op: "drop", techId } }), "drop queued research")} onClearResearchQueue={() => act(() => queuesFn({ data: { token: token!, queue: "research", op: "clear" } }), "clear research queue")} />}
      {engineHelpers.hasRevelation(state, "rv3") && !state.revelationAnswered && <RevelationChoiceModal onPick={onChooseRevelation} />}
      {view === "leaders" && <LeadersView state={state} now={now} onAllocatePoint={onAllocatePoint} onChooseSpec={onChooseSpec} />}

      {view === "deploy" && (<>
      {/* study */}
      <div id="lab-study" className="mt-6 rounded-2xl border border-white/10 bg-black/40 p-5">
        <Tooltip content={tipT(t, "lab", "studyEmbers", LAB_TIPS.studyEmbers)}>
          <h3 className="font-semibold text-white">{t("lab.studyTitle")}</h3>
        </Tooltip>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <Tooltip content={tipT(t, "lab", "studyEmbers", LAB_TIPS.studyEmbers)}>
              <div className="flex items-center justify-between"><span className="font-semibold text-amber-200">{t("lab.studyEmbers")}</span><span className="text-xs text-text-3">{t("play.lab.studyCostEmberBatch", "burn {burn} 🧯 · ~{time}", { burn: batch, time: fmtDuration(t, batchSecs * 1000) })}</span></div>
            </Tooltip>
            <p className="mt-1 text-xs text-gray-400">{t("play.lab.studyEmberDescBatch", "One bench burns the whole batch — more Embers in, more insight out, longer on the bench.")}</p>
            <div className="mt-2">
              <MaterialTag id="embers" count={Math.floor(r.embers)} />
            </div>
            {/* LAB BATCH BURN picker (owner Nov 19 2026): presets and
                steppers in the compact button standard, the number
                itself riding between the steppers. */}
            <p className="mt-3 text-xs font-semibold text-gray-300">{t("play.lab.batchTitle", "Batch burn — how many Embers this study eats")}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => { sound.click(); setBatchPick(baseBurn); }} className={`${BTN_SECONDARY} border-white/20 bg-white/5 px-2.5 text-xs text-gray-100 hover:bg-white/10 ${batch === baseBurn ? "ring-1 ring-amber-300" : ""}`}>{t("play.lab.batchBase", "Base {n}", { n: baseBurn })}</button>
              {[5, 10].map((mult) => {
                const v = Math.min(baseBurn * mult, batchCap);
                return (
                  <button key={mult} type="button" onClick={() => { sound.click(); setBatchPick(v); }} className={`${BTN_SECONDARY} border-white/20 bg-white/5 px-2.5 text-xs text-gray-100 hover:bg-white/10 ${batch === v && v !== baseBurn ? "ring-1 ring-amber-300" : ""}`}>×{mult}</button>
                );
              })}
              <button type="button" onClick={() => { sound.click(); setBatchPick(batchCap); }} className={`${BTN_SECONDARY} border-white/20 bg-white/5 px-2.5 text-xs text-gray-100 hover:bg-white/10 ${batch === batchCap && batchCap !== baseBurn ? "ring-1 ring-amber-300" : ""}`}>{t("play.lab.batchMax", "MAX {n}", { n: batchCap })}</button>
              <span className="ml-auto inline-flex items-center gap-1.5">
                <button type="button" aria-label="decrease batch" onClick={() => { sound.click(); setBatchPick(batch - 1); }} className={`${BTN_SECONDARY} border-white/20 bg-white/5 px-2.5 text-xs text-gray-100 hover:bg-white/10`}>−</button>
                <Bdi dir="ltr"><span className="inline-block min-w-8 text-center text-sm font-bold text-amber-100">{batch}</span></Bdi>
                <button type="button" aria-label="increase batch" onClick={() => { sound.click(); setBatchPick(batch + 1); }} className={`${BTN_SECONDARY} border-white/20 bg-white/5 px-2.5 text-xs text-gray-100 hover:bg-white/10`}>+</button>
              </span>
            </div>
            {/* THE LEDGER (the Ledger Rule): BURN / HAVE / TIME / YIELD —
                one fact per short line, every number the engine's own,
                quoted for the batch on the picker right now. */}
            <div className="mt-3 space-y-0.5 text-xs">
              <p className="text-gray-300">{t("play.lab.batchLedgerBurn", "🧯 BURN {burn}", { burn: batch })}</p>
              <p className={batchLedger.affordable ? "text-gray-400" : "font-medium text-amber-200"}>
                {batchLedger.affordable
                  ? t("play.lab.batchLedgerHave", "HAVE {have} · {after} left after", { have: batchLedger.held, after: batchLedger.after })
                  : t("play.lab.batchLedgerHaveShort", "HAVE {have} — SHORT {short}", { have: batchLedger.held, short: batch - batchLedger.held })}
              </p>
              <p className="text-gray-400">{t("play.lab.batchLedgerTime", "TIME ~{time}", { time: fmtDuration(t, batchSecs * 1000) })}</p>
              <p className="text-gray-400">{t("play.lab.batchLedgerYield", "YIELD ~{n} insight", { n: batchYield })}</p>
            </div>
            {/* THE BUTTON LAW: never a dead button — when the batch can't
                be afforded the button stays tappable, names the need on
                its face, and the tap brings the engine's own reason back
                (act flashes it) while the card's SHORT line stands. */}
            <button onClick={() => onStudy("ember", batch)} disabled={busy} className={`mt-3 w-full ${BTN_PRIMARY}`}>
              {busy ? t("play.lab.allBusy", "All scientists busy") : !emberLedger.affordable ? t("play.lab.needEmbersBatch", "Need {n} Embers", { n: baseBurn }) : !batchLedger.affordable ? t("play.lab.needEmbersBatch", "Need {n} Embers", { n: batch }) : t("play.lab.beginStudy", "Begin Study")}
            </button>
          </div>
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4">
            <Tooltip content={tipT(t, "lab", "studyChipset", LAB_TIPS.studyChipset)}>
              <div className="flex items-center justify-between"><span className="font-semibold text-cyan-300">{t("lab.studyChipset")}</span><span className="text-xs text-text-3">{t("play.lab.studyCostChipset", "1 🔩 · ~{secs}s", { secs: engineHelpers.studySecs(state, "chipset") })}</span></div>
            </Tooltip>
            <p className="mt-1 text-xs text-gray-400">{t("play.lab.studyChipsetDesc", "Consumes a rare Chipset, yields ~{n} insight. A real leap forward.", { n: engineHelpers.insightFor(state, "chipset") })}</p>
            <div className="mt-2">
              <MaterialTag id="chipsets" count={r.chipsets} />
            </div>
            <p className={`mt-2 text-xs ${chipsetLedger.affordable ? "text-gray-400" : "font-medium text-amber-200"}`}>
              {chipsetLedger.affordable
                ? t("play.lab.studyLedgerChipset", "🔩 You hold {have} · needs 1 in hand — a study does not consume it · {after} left after", { have: chipsetLedger.held, after: chipsetLedger.after })
                : t("play.lab.studyLedgerChipsetShort", "🔩 You hold {have} · needs 1 in hand to study", { have: chipsetLedger.held })}
            </p>
            <button onClick={() => onStudy("chipset")} disabled={busy || r.chipsets < 1} className={`mt-3 w-full ${BTN_PRIMARY_CYAN}`}>
              {busy ? t("play.lab.allBusy", "All scientists busy") : r.chipsets < 1 ? t("play.lab.needChipset", "Need a Chipset") : t("play.lab.beginStudy", "Begin Study")}
            </button>
          </div>
        </div>

        {studying.length > 0 && (
          <div className="mt-4 space-y-2">
            {studying.map((s) => (
              <StudyProgress key={s.id} job={s} now={now} />
            ))}
          </div>
        )}
      </div>

      {/* deploy */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-black/40 p-5">
        <Tooltip content={tipT(t, "lab", "deploy", LAB_TIPS.deploy)}>
          <h3 className="font-semibold text-white">{t("lab.deployTitle")} <span className="text-xs font-normal text-gray-400">{t("lab.deploySub")}</span></h3>
        </Tooltip>
        {state.programDeploy && (
          <div className="mt-3">
            <DeployProgress state={state} now={now} />
          </div>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DOMAINS.map((d) => {
            const cost = engineHelpers.deployCost(state, d.id);
            const atMax = engineHelpers.domainAtMax(state, d.id);
            const can = !atMax && r.embers >= cost.embers && state.insight >= cost.insight;
            const deployingHere = state.programDeploy?.domain === d.id;
            const deployBusy = state.programDeploy != null;
            return (
              <div key={d.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
                <Tooltip content={tipT(t, "domain", d.id, DOMAIN_TIPS[d.id])}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{d.icon} {t(`domain.${d.id}.name`, d.name)}</span>
                    {/* `tile.lv` keeps its own English byte-for-byte ("Lv 3") and its
                        Persian ("سطح 3") is already the right way round — a dir="ltr"
                        run around a translated label+numeral would MIRROR the phrase,
                        so the isolated-node fix for that shape is the renderer
                        decision this slice does not take. */}
                    <span className="text-xs text-amber-300">{t("tile.lv", { level: state.deployedDomains[d.id] })}</span>
                  </div>
                </Tooltip>
                <p className="mt-1 text-xs text-gray-400">{domainDescription(t, d.id, d.description)}</p>
                <Tooltip content={tipT(t, "lab", "deployButton", LAB_TIPS.deployButton)}>
                  {/* the Cradle's own cost line, same words, same key: "… Embers · … insight" */}
                  <p className="mt-2 text-xs text-text-3">{t("cradle.advanceSub", "{embers} Embers · {insight} insight", { embers: cost.embers.toLocaleString(), insight: cost.insight.toLocaleString() })}</p>
                </Tooltip>
                {!atMax && (
                  <p className={`mt-1 text-xs ${can ? "text-gray-400" : "font-medium text-amber-200"}`}>
                    {t("play.lab.deployLedger", "You hold {embers} 🧯 · {insight} insight → {embersAfter} 🧯 · {insightAfter} insight after", {
                      embers: Math.floor(r.embers).toLocaleString(),
                      insight: Math.round(state.insight).toLocaleString(),
                      embersAfter: (Math.floor(r.embers) - cost.embers).toLocaleString(),
                      insightAfter: (Math.round(state.insight) - cost.insight).toLocaleString(),
                    })}
                  </p>
                )}
                {deployingHere && (
                  <div className="mt-2">
                    <DeployProgress state={state} now={now} />
                  </div>
                )}
                {atMax ? (
                  <p className="mt-2 text-xs text-text-3">{t("cradle.domainMaxReason")}</p>
                ) : (
                  <Tooltip content={tipT(t, "lab", "deployButton", LAB_TIPS.deployButton)}>
                    <button onClick={() => {
                      if (deployBusy) return;
                      if (!can) {
                        // THE BUTTON IS ALWAYS THERE (owner, Oct 20 2026):
                        // a short deploy button is never dead — the tap
                        // says what's missing in one line, with a Go beside
                        // it (rendered under this card). Both short →
                        // insight only: study is the Lab-native fix.
                        sound.click();
                        setDeployHint({ domain: d.id, kind: state.insight < cost.insight ? "insight" : "embers" });
                        return;
                      }
                      onDeploy(d.id);
                    }} disabled={deployBusy} className={`mt-2 w-full ${BTN_PRIMARY}`}>
                      {/* the catalogue's ONE word for this action (the landing page spells it,
                          the Cradle spells it به‌کارگیری): a new `lab.deployAction` key would
                          be a new key, which this slice adds none of. While a program
                          runs, the engine takes ONE at a time — the buttons say so
                          (disabled, the running one named) instead of eating a tap
                          and answering with a refusal toast. */}
                      {deployingHere ? t("formations.deploying", "Deploying…") : t("landing.step.deploy.title", "Deploy")}
                    </button>
                  </Tooltip>
                )}
                {!atMax && !can && !deployBusy && deployHint?.domain === d.id && (
                  <div className="mt-2">
                    <p role="status" className="text-xs font-medium text-amber-200">
                      {deployHint.kind === "insight"
                        ? t("play.lab.deployNeedInsight", "Need {n} more insight — study fragments to earn it.", { n: Math.max(1, Math.ceil(cost.insight - state.insight)) })
                        : t("play.lab.deployNeedEmbers", "Need {n} more Embers.", { n: Math.max(1, Math.ceil(cost.embers - r.embers)) })}
                    </p>
                    {deployHint.kind === "insight" ? (
                      <button type="button" onClick={() => { sound.click(); document.getElementById("lab-study")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="mt-2 min-h-[44px] w-full rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25">
                        {t("play.lab.goStudy", "Go study ↑")}
                      </button>
                    ) : onGoExpeditions ? (
                      <button type="button" onClick={() => { sound.click(); onGoExpeditions(); }} className="mt-2 min-h-[44px] w-full rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25">
                        {t("play.lab.goEmbers", "Go earn embers →")}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      </>)}

      <JournalButton title={t("lab.journal")} subtitle={t("lab.journalSub")} log={state.log} />
    </main>
  );
}

/* ---------------- Armory tab (V6 — colony-side war hardware, earn-only) ---------------- */
/** The one plain purpose line per weapon line (owner 2026-11-12: "I don't
 *  even know what these weapons are for"). Keyed by war role, rendered via
 *  play.armory.purpose.<role> with this English as the fallback. Wording is
 *  what the code does TODAY: the battle engine prices a committed weapon
 *  kit at its family's stats × this line's tier multiplier (battle-engine
 *  kitPower), and the colony's kits field at the tier this line has reached
 *  (the Act 1 front commits them straight from armory state; arena bouts
 *  take committed kits). It does NOT claim marches/sieges read the lines
 *  yet — the tab footer's "(later)" note owns that gap. */
const ARMORY_PURPOSE_FALLBACK: Record<string, string> = {
  frontline: "Your colony's frontline weapon line — the frontline kits you field in battle fight with this tier's power.",
  assault: "Your colony's assault weapon line — the assault kits you field in battle fight with this tier's power.",
  precision: "Your colony's precision weapon line — the precision kits you field in battle fight with this tier's power.",
  siege: "Your colony's siege weapon line — the siege kits you field in battle fight with this tier's power.",
  engine: "Your colony's engine weapon line — the engine kits you field in battle fight with this tier's power.",
};

function ArmoryTab({ state, now, onBuild, onBuildPack, onBuildExtractorPack, onProdSync, onProdRefine, onProdStart, onProdRepair, onRefine, onForgeMelt, busy, onGoToResearch, onBuildTier, onGoCradle }: {
  state: GameState; now: number;
  onBuild: (familyId: string) => void;
  /** THE PRODUCTION LINE (wave 3): the line's desk doors. */
  onProdSync: () => Promise<any>;
  onProdRefine: (batches: number) => Promise<any>;
  onProdStart: (kind: "component" | "weapon" | "armor" | "module" | "hull", ref: string, tier?: number) => Promise<any>;
  onProdRepair: (itemId: string) => Promise<any>;
  /** TURRET PACK BENCH (Nov 1 2026): build a turret pack — the
   *  Armory door for turretPackBuildFn, which shipped caller-less. */
  onBuildPack: (kind: string) => Promise<any>;
  /** EXTRACTOR PACK (Nov 12 2026): the same bench's other build —
   *  the Armory door for extractorPackBuildFn. */
  onBuildExtractorPack?: () => Promise<any>;
  onRefine: () => void;
  /** melt a forged piece back into the crucible (the Forge's junk valve) */
  onForgeMelt: (itemId: string) => void;
  busy?: boolean;
  /** BUILDING TIERS: raise the Armory shed's tier. */
  onBuildTier: (id: ColonyBuildingId) => void;
  onGoCradle?: () => void;
  /** A research gate's Go button (owner, Oct 20 2026 — THE BUTTON IS
   *  ALWAYS THERE): lands on the Lab research view at the named anchor
   *  (the Armory line, or the research tree). */
  onGoToResearch?: (anchor: string) => void;
}) {
  const t = useT();
  const r = state.resources;
  const race = state.race ? getRace(state.race) : null;
  const families = state.race ? raceFamilies(state.race) : [];
  const hubDone = engineHelpers.hasTech(state, "armory_hub");
  const refineKnown = engineHelpers.hasTech(state, "plasma_refinement");
  // The refine gate's one-line explanation, shown after a tap on the
  // still-standing Refine button (never a dead disabled button).
  const [refineHint, setRefineHint] = useState(false);
  // The same discipline for family build/upgrade buttons (progression
  // transparency): the button stands, and a tap while short shows the
  // shortage line for that family — never a dead disabled button.
  const [familyHint, setFamilyHint] = useState<string | null>(null);
  return (
    <main className="mx-auto max-w-6xl px-6 py-8" data-testid="armory-tab">
      {/* armory interior behind the page header (owner 2026-10-01: every page
          gets a background picture) */}
      <PageBanner
        image="/art/pages/armory-banner.webp"
        raceId={state.race}
        skinDir="armory"
        title={t("play.armory.title", "🏛️ The Armory")}
        sub={
          <>
            {race ? <><span style={{ color: race.accentText }}>{race.name}</span>{t("play.armory.raceIntro", "'s mustered war hardware — built at the Cradle from supplies, embers, fuel and refined ")}<b className="text-fuchsia-300">{t("play.armory.plasmaWord", "plasma")}</b>{t("play.armory.raceIntroTail", ".")}</> : t("play.armory.genericIntro", "War hardware, built at the Cradle.")} {t("play.armory.earnedOnly", "Earned only — nothing here is ever bought.")}
          </>
        }
        focal="center 55%"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <Tooltip content={tipT(t, "armory", "plasma", ARMORY_TIPS.plasma)}>
          <span className="rounded-lg bg-fuchsia-400/10 border border-fuchsia-400/30 px-3 py-1.5 text-fuchsia-200">{t("play.armory.plasma", "🔮 Plasma: {n}", { n: Math.floor(r.plasma) })}</span>
        </Tooltip>
      </div>
      {!hubDone ? (
        <div className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-6 text-sm text-gray-300">
          <p className="text-amber-200 font-semibold">{t("play.armory.notOpened", "🔒 The Armory hasn't been opened.")}</p>
          <p className="mt-1 text-xs text-gray-400">{t("play.armory.forgesAnswer", "The forges answer only to the Cradle's command. Research ")}<b className="text-purple-300">{t("play.armory.armoryWord", "🏛️ Armory")}</b>{t("play.armory.forgesTail", " in the Lab (🌳 Research — the amber section) to begin building weapon families.")}</p>
          {onGoToResearch && (
            <button type="button" onClick={() => { sound.click(); onGoToResearch("lab-armory-research"); }} className="btn-std mt-3 rounded-xl border border-amber-300/40 bg-amber-400/15 text-sm font-bold text-amber-100 hover:bg-amber-400/25">
              {t("play.armory.goResearch", "Go to Armory research →")}
            </button>
          )}
        </div>
      ) : families.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-black/40 p-6 text-sm text-gray-400">
          {t("play.armory.noFamilies", "This world's race has no catalogued war families yet — the Watchers' catalog ships with the beta world; other races' catalogs arrive with their worlds.")}
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-gray-400">
            <span className="rounded-lg bg-white/5 border border-white/10 px-2 py-1">{t("play.armory.researched", "🏛️ Armory researched")}</span>
            <Tooltip content={tipT(t, "armory", "plasmaRefine", ARMORY_TIPS.plasmaRefine)}>
              <button onClick={() => {
                  if (!refineKnown) {
                    // THE BUTTON IS ALWAYS THERE (owner, Oct 20 2026): an
                    // unresearched refine is never a dead button — the tap
                    // says the gate in one line, with a Go beside it (the
                    // block under this row). Researched behaviour is
                    // untouched: disabled only on short Embers.
                    sound.click();
                    setRefineHint(true);
                    return;
                  }
                  sound.click(); onRefine();
                }} disabled={refineKnown && r.embers < PLASMA_REFINE_EMBERS}
                className="rounded-lg bg-fuchsia-400/15 border border-fuchsia-400/40 px-3 py-1.5 text-fuchsia-200 hover:bg-fuchsia-400/25 disabled:opacity-40">
                {!refineKnown ? t("play.armory.refineLocked", "🔒 Plasma Refinement (research in Lab)") : t("play.armory.refine", "🔮 Refine {n} 🧯 → 1 plasma", { n: PLASMA_REFINE_EMBERS })}
              </button>
            </Tooltip>
            <span className="text-[11px] text-text-3">{t("play.armory.plasmaNote", "Deep chipset sites also bleed raw plasma — the risk-of-depth reward.")}</span>
          </div>
          {!refineKnown && refineHint && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p role="status" className="text-xs font-medium text-amber-200">{t("play.armory.refineHint", "Research Plasma Refinement in the Lab.")}</p>
              {onGoToResearch && (
                <button type="button" onClick={() => { sound.click(); onGoToResearch("lab-armory-research"); }} className="btn-std rounded-xl border border-amber-300/40 bg-amber-400/15 text-sm font-bold text-amber-100 hover:bg-amber-400/25">
                  {t("play.armory.goToResearch", "Go to research →")}
                </button>
              )}
            </div>
          )}
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {families.map((f) => {
              const cur = engineHelpers.armoryState(state, f.id);
              const build = state.armoryBuilds?.[f.id] ?? null;
              const unlocked = hubDone && engineHelpers.hasTech(state, ARMORY_FAMILY_TECH[f.id]);
              const unlockTech = ARMORY_TREE.find((t) => t.id === ARMORY_FAMILY_TECH[f.id]);
              const tier = cur.tier as 1 | 2 | 3 | 4;
              const stats = tier >= 1 ? weaponStats(f.id, tier) : null;
              const nextTier = (Math.min(4, tier + 1)) as 1 | 2 | 3 | 4;
              const nextStats = tier >= 1 && tier < 4 ? weaponStats(f.id, nextTier) : null;
              const cost = tier < 4 ? weaponCost(nextTier) : null;
              const canAfford = cost ? r.supplies >= cost.supplies && r.embers >= cost.embers && r.gas >= cost.fuel && r.plasma >= cost.plasma : false;
              // Progression transparency: what the next step is short by,
              // named resource by resource (the tap shows this line).
              const shortParts: string[] = [];
              if (cost) {
                if (Math.floor(r.supplies) < cost.supplies) shortParts.push(`${cost.supplies - Math.floor(r.supplies)} ${t("play.gear.suppliesLabel", "Supplies")}`);
                if (Math.floor(r.embers) < cost.embers) shortParts.push(`${cost.embers - Math.floor(r.embers)} ${t("play.gear.embersLabel", "Embers")}`);
                if (Math.floor(r.gas) < cost.fuel) shortParts.push(`${cost.fuel - Math.floor(r.gas)} ${t("play.gear.fuelLabelCost", "Fuel")}`);
                if (cost.plasma > 0 && Math.floor(r.plasma) < cost.plasma) shortParts.push(`${cost.plasma - Math.floor(r.plasma)} ${t("play.gear.plasmaLabel", "Plasma")}`);
              }
              // The family's stats as Now→Next rows, read from weaponStats
              // at both tiers — the same numbers the engine fights with.
              const familyRows: NowNextRow[] = (["power", "precision", "guard", "logistics"] as const).map((k) => ({
                labelKey: `cfg.armory.stat.${k}.label`,
                label: STAT_LABELS[k].label,
                format: "count" as const,
                tone: "up" as const,
                now: stats ? stats[k] : 0,
                next: nextStats ? nextStats[k] : null,
              }));
              const leftMs = build ? Math.max(0, build.doneAt - now) : 0;
              const pct = build ? Math.min(100, ((now - build.startedAt) / (build.doneAt - build.startedAt)) * 100) : 0;
              const model = tier >= 1 ? modelName(state.race ?? "watchers", f, tier) : null;
              return (
                <div key={f.id} className={`relative rounded-2xl border p-4 ${unlocked ? "border-white/10 bg-black/40" : "border-white/5 bg-black/20 opacity-75"}`}>
                  {/* weapon thumbnail — public/art/loadout/weapons/{race}-{family}.webp */}
                  <div className="flex items-start gap-3">
                    <img
                      src={weaponThumbUrl(state.race ?? "watchers", f.id)}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      className="h-14 w-14 shrink-0 rounded-xl border border-white/15 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Tooltip content={tip({ what: model ?? t("play.armory.notBuilt", "Not built yet"), does: f.identity, how: t("play.armory.familyHow", "Researched: {tech}. Built in real time at the Cradle — upgrades require the current tier's resources.", { tech: unlockTech ? unlockTech.name : "" }) })}>
                          <h3 className="font-semibold text-white">{f.name}</h3>
                        </Tooltip>
                        <span className="text-[11px] uppercase tracking-wider text-text-3">{f.role}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] italic text-gray-400">{f.identity}</p>
                      {/* what this line IS and whose fighting it strengthens
                          (owner 2026-11-12) — plain words under the flavor */}
                      <p className="mt-1 text-[11px] leading-snug text-gray-300">{t(`play.armory.purpose.${f.id}`, ARMORY_PURPOSE_FALLBACK[f.id] ?? "")}</p>
                    </div>
                  </div>
                  {/* the tier in plain words + pips with state (owner
                      2026-11-12: "I can't tell what tier this is"). Pips:
                      owned tiers lit, the CURRENT tier ringed white, the
                      in-forge target pulsing purple, a queued next tier
                      outlined purple, the rest dim. */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold tracking-wide text-white">{t("play.armory.tierOf", "TIER {n} of 4", { n: tier })}</span>
                    {tier < 1 && !build && <span className="text-[11px] text-text-3">· {t("play.armory.notBuilt", "Not built yet")}</span>}
                    {[1, 2, 3, 4].map((n) => {
                      const owned = tier >= n;
                      const isCurrent = tier >= 1 && n === tier;
                      const isTarget = !!build && n === build.targetTier && !owned;
                      const isQueued = !!build?.queuedTargetTier && n === build.queuedTargetTier;
                      return (
                        <span key={n} className={`flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${owned ? "bg-ember text-black" : isTarget ? "animate-pulse bg-purple-400 text-black" : "bg-white/10 text-text-3"} ${isCurrent ? "ring-2 ring-white" : ""} ${isQueued ? "ring-1 ring-purple-300" : ""}`}>{n}</span>
                      );
                    })}
                    {build && (
                      <span className="text-[11px] font-semibold text-purple-300">
                        {tier < 1
                          ? t("play.armory.tierForging", "Forging TIER {n}", { n: build.targetTier })
                          : t("play.armory.tierUpgrading", "Upgrading to TIER {n}", { n: build.targetTier })}
                        {build.queuedTargetTier ? ` · ${t("play.armory.tierQueued", "TIER {n} queued", { n: build.queuedTargetTier })}` : ""}
                      </span>
                    )}
                    {build && <span className="ms-auto text-[11px] text-purple-300">{t("play.armory.timeLeft", "{dur} left", { dur: fmtDuration(t, leftMs) })}</span>}
                  </div>
                  {!unlocked ? (
                    <div className="mt-3 rounded-lg border border-purple-400/20 bg-purple-400/5 p-2.5 text-[11px] text-purple-200">
                      {t("play.armory.lockedA", "🔒 Forges locked — research ")}<b>{unlockTech ? `${unlockTech.icon} ${unlockTech.name}` : t("play.armory.lockedFallback", "the family's forge")}</b>{t("play.armory.lockedB", " in the Lab to unlock.")}
                      {onGoToResearch && (
                        <button type="button" onClick={() => { sound.click(); onGoToResearch("lab-armory-research"); }} className="btn-std mt-2 w-full rounded-lg border border-purple-300/40 bg-purple-400/15 text-xs font-bold text-purple-100 hover:bg-purple-400/25">
                          {t("play.armory.goResearch", "Go to Armory research →")}
                        </button>
                      )}
                    </div>
                  ) : tier < 1 ? (
                    <div className="mt-3 space-y-2">
                      {/* T1 preview + build */}
                      <StatsRow stats={weaponStats(f.id, 1)} label={`T1 ${tierWord(t, state.race ?? "watchers", 1, TIER_LANGUAGES[state.race ?? "watchers"][0])} Mk I`} />
                      {cost && <CostRow cost={cost} r={r} />}
                      <button onClick={() => { sound.click(); if (!canAfford) { setFamilyHint(f.id); } else { setFamilyHint(null); onBuild(f.id); } }} disabled={!!build}
                        className="mt-1 w-full rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40">
                        {build ? t("play.armory.forgingTier", "Forging TIER {tier} — {dur} left", { tier: build.targetTier, dur: fmtDuration(t, leftMs) }) : t("play.armory.forgeTier", "Forge TIER {tier} ({dur})", { tier: 1, dur: fmtDuration(t, weaponTimeMs(1)) })}
                      </button>
                      {!build && familyHint === f.id && shortParts.length > 0 && (
                        <p className="mt-1 text-[11px] font-medium text-amber-200" data-testid={`armory-shortage-${f.id}`}>{t("play.armory.shortage", "Not yet — short {list}.", { list: shortParts.join(" · ") })}</p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] uppercase tracking-wider text-text-3">{t("play.armory.nowLabel", "Now · {model}", { model: model ?? "" })}</p>
                      <NowNextTable rows={familyRows} maxed={tier >= 4} testId={`nownext-family-${f.id}`} />
                      {tier < 4 && nextStats && (
                        <div className="rounded-lg border border-ember/20 bg-ember/5 p-2">
                          <p className="text-[11px] uppercase tracking-wider text-text-3">{t("play.armory.nextLabel", "Next · {model}", { model: modelName(state.race ?? "watchers", f, nextTier) })}</p>
                          {cost && <CostRow cost={cost} r={r} />}
                          <button onClick={() => { sound.click(); if (!canAfford) { setFamilyHint(f.id); } else { setFamilyHint(null); onBuild(f.id); } }} disabled={!!build}
                            className="mt-1 w-full rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40">
                            {build ? t("play.armory.upgradingTier", "Upgrading to TIER {tier} — {dur} left", { tier: build.targetTier, dur: fmtDuration(t, leftMs) }) : t("play.armory.upgradeTier", "Upgrade to TIER {tier} ({dur})", { tier: nextTier, dur: fmtDuration(t, weaponTimeMs(nextTier)) })}
                          </button>
                          {!build && familyHint === f.id && shortParts.length > 0 && (
                            <p className="mt-1 text-[11px] font-medium text-amber-200" data-testid={`armory-shortage-${f.id}`}>{t("play.armory.shortage", "Not yet — short {list}.", { list: shortParts.join(" · ") })}</p>
                          )}
                        </div>
                      )}
                      {tier >= 4 && <p className="rounded-lg bg-ember/5 border border-ember/20 p-2 text-[11px] text-ember-soft">{t("play.armory.finalTier", "Final tier — this family is complete.")}</p>}
                    </div>
                  )}
                  {build && (
                    <div className="mt-2 h-1.5 rounded bg-white/10"><div className="h-1.5 rounded bg-purple-400" style={{ width: `${pct}%` }} /></div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4 text-xs text-gray-400">
            <p><b className="text-gray-300">{t("play.armory.howTitle", "How the Armory works:")}</b> {t("play.armory.howA", "each family is built at")} <b className="text-amber-200">{t("play.armory.howTier1", "Tier 1")}</b> {t("play.armory.howB", "and upgraded T1→T2→T3→T4. Every tier raises")} <b className="text-white">{t("play.armory.howStats", "all four stats")}</b> <Bdi dir="ltr">{ARMORY_CONFIG.tierMult.slice(1).map((m) => `×${m}`).join(" / ")}</Bdi>{t("play.armory.howC", ", costs more, and takes real time —")} <Bdi dir="ltr">{([1, 2, 3, 4] as const).map((k) => fmtDuration(t, weaponTimeMs(k))).join(" · ")}</Bdi>{t("play.armory.howD", ". The Cradle holds")} <b className="text-amber-200">{ARMORY_BUILD_SLOTS}</b> {t("play.armory.howE", "builds at once (and never two on the same family); builds finish offline. Plasma enters at Tier 2. The battle side (later) reads these families into marches and sieges.")}</p>
            <p className="mt-1 text-[11px] text-text-3">{t("play.armory.deedA", "First weapon built and first Tier-4 weapon each earn a durable ")}<b className="text-amber-300">{t("play.armory.deedWord", "deed")}</b>{t("play.armory.deedB", " — the dent earns attention. Weapons never feed the contribution formula directly.")}</p>
          </div>
        </>
      )}
      {/* TURRET PACK BENCH (Nov 1 2026): packs are built in the
          Armory (the Wave 2 design) — the door the build verb never
          had. Renders regardless of the family catalog: the pack
          ladder answers to Defense Systems research, not the Armory
          hub, and every row carries its own lock line. */}
      <div className="mt-4">
        <TurretPackBench state={state} now={now} busy={busy} onBuildPack={onBuildPack} onBuildExtractorPack={onBuildExtractorPack} />
      </div>
      {/* THE PRODUCTION LINE (wave 3): refine → components → build →
          repair, under the pack bench — the chain the packs' prices
          never spoke. Fitting stays at the loadout. */}
      <div className="mt-4">
        <ProductionBench state={state} now={now} busy={busy} onSync={onProdSync} onRefine={onProdRefine} onStart={onProdStart} onRepair={onProdRepair} />
      </div>
      <div className="mt-4">
        <ForgedRack state={state} now={now} onMelt={onForgeMelt} busy={busy} />
      </div>
      <JournalButton title={t("armory.journal")} subtitle={t("armory.journalSub")} log={state.log} />
      {/* BUILDING TIERS (§8): the Armory shed's own house card — the
          shed's slots and pace, apart from the families' tiers. */}
      <div className="mt-4">
        <BuildingTierCard state={state} now={now} buildingId="armory" onRaise={() => onBuildTier("armory")} onGoCradle={onGoCradle} />
      </div>
    </main>
  );
}
function StatsRow({ stats, label, compare, preview }: { stats: { power: number; precision: number; guard: number; logistics: number }; label: string; compare?: { power: number; precision: number; guard: number; logistics: number }; preview?: boolean }) {
  const rows: { key: "power" | "precision" | "guard" | "logistics"; icon: string; label: string }[] = [
    { key: "power", icon: STAT_LABELS.power.icon, label: STAT_LABELS.power.label },
    { key: "precision", icon: STAT_LABELS.precision.icon, label: STAT_LABELS.precision.label },
    { key: "guard", icon: STAT_LABELS.guard.icon, label: STAT_LABELS.guard.label },
    { key: "logistics", icon: STAT_LABELS.logistics.icon, label: STAT_LABELS.logistics.label },
  ];
  return (
    <div className={preview ? "" : "rounded-lg border border-white/10 bg-white/5 p-2"}>
      <div className="text-[11px] uppercase tracking-wider text-text-3">{label}</div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
        {rows.map((row) => (
          <span key={row.key} className="text-[11px] text-gray-300">{row.icon} {row.label} <b className={preview ? "text-ember-soft" : "text-white"}>{stats[row.key]}</b>{compare && preview ? <span className="text-text-3"> ▸ {compare[row.key]}</span> : null}</span>
        ))}
      </div>
    </div>
  );
}
function CostRow({ cost, r }: { cost: { supplies: number; embers: number; fuel: number; plasma: number }; r: GameState["resources"] }) {
  const t = useT();
  const rows: { id: MaterialSheetId; label: string; icon: string; have: number; need: number }[] = [
    { id: "supplies", label: t("play.gear.suppliesLabel", "Supplies"), icon: "📦", have: Math.floor(r.supplies), need: cost.supplies },
    { id: "embers", label: t("play.gear.embersLabel", "Embers"), icon: "🧯", have: Math.floor(r.embers), need: cost.embers },
    { id: "gas", label: t("play.gear.fuelLabelCost", "Fuel"), icon: "⛽", have: Math.floor(r.gas), need: cost.fuel },
  ];
  if (cost.plasma > 0) rows.push({ id: "plasma", label: t("play.gear.plasmaLabel", "Plasma"), icon: "🔮", have: Math.floor(r.plasma), need: cost.plasma });
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
      {rows.map((row) => (
        <button
          key={row.label}
          type="button"
          onClick={() => openMaterialSheet({ id: row.id, count: row.have })}
          aria-label={t("material.explain", "What is {name}? What is it for, and how do I get it?", { name: row.label })}
          className={`py-1 underline decoration-dotted decoration-gray-500 underline-offset-2 ${row.have >= row.need ? "text-lime-300" : "text-red-300"}`}
        >
          {row.icon} {row.label} {row.need} <span className="text-text-3">({row.have})</span> <span aria-hidden="true" className="text-text-3">ⓘ</span>
        </button>
      ))}
    </div>
  );
}
const PLASMA_REFINE_EMBERS = 25;
// The tier table's build time is NOT copied here (2026-09-27, the armory-tiers
// slice). `weaponTimeFor()` used to hold a second, minutes-only copy of the
// ladder ("45m" · "3h" · "12h" · "2d") — hardcoded, English and wrong the
// moment the ratified times moved to 12h/3d/12d/45d. The button now renders
// `fmtDuration(t, weaponTimeMs(tier))`: the ONE duration formatter, day-scale
// and keyed in all five languages, reading the ONE time table.
/* ---------------- Codex / lore (Rung 1a §E — folds into the Cradle as a modal) ---------------- */
function CodexContent() {
  const t = useT();
  return (
    <div>
      <div className="mt-2 rounded-lg border border-white/10 bg-black/40 px-4 py-2 text-xs text-gray-400">
        {t("play.codex.disclaimer", "Everything here is the mythology the colonies tell about the old world — never documentary fact. The races are legends worn as ways of life, not records of a real lineage. Nothing refers to any real-world group, religion, nationality, or person.")}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {RACES.map((r) => (
          <div key={r.id} className="rounded-2xl border border-white/10 bg-black/30 p-5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-lg font-bold text-white">{r.name}</h3>
              <span className="text-xs text-gray-400">{r.title}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-300">{r.lore}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {r.attributes.map((a) => (
                <span key={a.label} className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  a.kind === "strength" ? "bg-ember/10 text-ember-soft" : a.kind === "weakness" ? "bg-red-400/10 text-red-300" : "bg-purple-400/10 text-purple-300"
                }`}>{a.label}</span>
              ))}
            </div>
            <p className="mt-3 text-xs text-text-3">{t("play.races.homeRegion", "Home region: ")}<span className="text-gray-300">{r.homeRegion}</span></p>
            <blockquote className="mt-2 border-s-2 border-amber-400/50 ps-3 text-amber-200/80 italic">{r.flavorQuote}</blockquote>
          </div>
        ))}
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/5 p-5">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-amber-200">{UNBOUND_LEGEND.name}</h3>
            <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-200">{t("play.codex.unboundEarned", "Earned — locked")}</span>
          </div>
          <p className="mt-2 text-sm text-gray-400">{UNBOUND_LEGEND.title}</p>
          <p className="mt-2 text-sm leading-relaxed text-gray-300">{UNBOUND_LEGEND.lore}</p>
          <div className="mt-3 flex flex-wrap gap-2">{UNBOUND_LEGEND.attributes.map((a) => <span key={a.label} className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-gray-300">{a.label}</span>)}</div>
          <blockquote className="mt-3 border-s-2 border-amber-400/50 ps-3 text-amber-200/80 italic">{UNBOUND_LEGEND.flavorQuote}</blockquote>
        </div>
      </div>
    </div>
  );
}
function CodexModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[80] modal-wrap bg-black/70" onClick={onClose}>
      <div className="my-auto w-full max-w-3xl rounded-2xl border border-white/15 bg-[#0b0e16] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-white">{t("play.codex.title", "The Codex — Legends of the Shatterlands")}</h2>
          <button onClick={onClose} aria-label={t("play.codex.close", "Close the Codex")} className="flex min-h-11 min-w-11 items-center justify-center rounded border border-white/15 px-2.5 py-1.5 text-sm text-gray-400 hover:bg-white/10">✕</button>
        </div>
        <CodexContent />
      </div>
    </div>
  );
}

/* ---------------- the glimpse decision (rv3 payoff; one per game) ---------------- */
// Rendered exactly once: when the client sees the resolved rv3 glyph. The
// server holds the real answered-state and rejects double answers, so this
// modal can show unconditionally on rv3-resolved — answering hides it when the
// next state arrives. No Tooltip, no explanation; the two buttons are the
// whole choice. Mobile pattern matches the other modals (items-start,
// overflow-y-auto) so nothing clips on short screens.
function RevelationChoiceModal({ onPick }: { onPick: (choice: "sealed" | "open") => void }) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[80] modal-wrap bg-black/70">
      <div className="my-auto max-w-md rounded-2xl border border-white/15 bg-[#0b0e16] p-6 shadow-2xl">
        <div className="text-center text-3xl">🌒</div>
        <p className="mt-3 text-center text-sm leading-relaxed text-gray-300">
          {t("play.research.revelationIntro", "A glimpse only. The path does not show itself twice. Something in the Cradle waits for an answer.")}
        </p>
        <div className="mt-5 space-y-2">
          <button onClick={() => { sound.click(); onPick("sealed"); }} className="min-h-tap w-full rounded-xl border border-white/15 bg-white/5 p-3 text-start transition-all hover:border-white/40 hover:bg-white/10 active:scale-[0.99] active:brightness-90">
            <div className="font-semibold text-white">{t("play.research.sealTitle", "Seal the Record in bone")}</div>
            <p className="mt-1 text-xs text-gray-400">{t("play.research.sealSub", "Keep what the Cradle knows the way marrow keeps its memory.")}</p>
          </button>
          <button onClick={() => { sound.click(); onPick("open"); }} className="min-h-tap w-full rounded-xl border border-white/15 bg-white/5 p-3 text-start transition-all hover:border-white/40 hover:bg-white/10 active:scale-[0.99] active:brightness-90">
            <div className="font-semibold text-white">{t("play.research.openTitle", "Leave it open")}</div>
            <p className="mt-1 text-xs text-gray-400">{t("play.research.openSub", "Let the pages turn in the wind no machine makes.")}</p>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- formatting ---------------- */
// The duration formatter is NOT here (2026-09-27). It moved to
// `game/i18n/format.ts` as `fmtDuration(t, ms)` — the ONE duration formatter —
// because this screen's private copy was the SECOND one in the build and
// `ResearchViews.tsx` carried a third that was still minutes-only. One
// formatter, day-scale and keyed, so no two surfaces can disagree about what a
// week is. The rules are unchanged: never a client-clock derivation (the
// argument is always `startedAt + durationMs` or a duration itself), and the
// result is rendered inside `<Bdi dir="ltr">` at the call site.
