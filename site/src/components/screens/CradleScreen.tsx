// CradleScreen — the home surface (game-ui-shell-spec §2, the reference
// implementation the other screens follow).
//
// STAGING (owner 2026-10-13): the landing is the colony SCENE alone —
// full-bleed, no scroll — and every business surface (the advance bar, the
// status strip, the day's Devotion, the roster, the stores band, the Codex
// and the Chronicle) lives inside the Great Hall, entered by pressing the
// keep. Nothing from the old Cradle tab is dropped (§3.5) — every number,
// button and modal that lived there lives behind that door, re-shaped at
// 44/48px and token-only.
//
// PRESENTATION ONLY: the screen owns no state beyond which sheet is open. Every
// figure comes from `state`, every predicate from the shared helpers
// (engineHelpers.domainAffordable / suppliesPerMinute / leaderLevel / xpProgress),
// and no new field is invented anywhere — least of all the Act I clock line,
// which is a RESERVED, EMPTY element until the engine exposes accumulated
// active play time (§8.8).
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Panel } from "../ui/Panel";
import { ActionButton } from "../ui/ActionButton";
import { StatTile } from "../ui/StatTile";
import { RosterCard, RosterEmpty } from "../ui/RosterCard";
import { HEROES, racePortrait } from "../HeroCard";
import { RowButton } from "../ui/RowButton";
import { Sheet, SheetHeader } from "../Sheet";
import { Icon } from "../icons";
import { Tooltip } from "../Tooltip";
import { JournalButton } from "../JournalButton";
import { engineHelpers } from "../../game/client-utils";
import { enterPlace } from "../../game/tutorial/ui-store";
import { homeGroundOf } from "../../game/home-ground";
import { consumeReturnRequest, requestReturnToAvatar, returnRequestSnapshot, subscribeReturnRequests } from "../../game/presence-return";
import { boardRequestSnapshot, consumeBoardRequest, subscribeBoardRequests, type BoardMachine } from "../../game/board-request";
import { consumePovEntry, povEntrySnapshot, povOriginFor, povSessionSnapshot, startPovSession, subscribePovEntries, subscribePovSession } from "../../game/pov-request";
import { resolvePresence, presenceStandLine } from "../../game/presence";
import { claimSurfaceDoor, releaseSurfaceDoor } from "../../game/surface-door";
import { useRegisterControlSurface } from "../../game/windows/float-yield";
import { CRADLE_SLOT_BY_ID, kitsHeld, nextAdvance } from "../../game/cradle-slots";
import { MAX_DOMAIN_LEVEL } from "../../game/zones";
import { canForgeAlloy, alloyRecipeRaces, type CraftKind } from "../../game/engine";
import { devotionDoor } from "../../game/devotion-doors";
import { requestDoorGuide } from "../../game/ground-mode";
import { RACES, getRace } from "../../game/races";
import { slotLabel } from "../../game/i18n";
// The ONE date formatter: it pins `nu-latn`, so a Persian device cannot turn a
// dated row into  ۱۴۰۵/۰۷/۰۶  — §11.4's "western digits only" promise.
import { formatDate, fmtDuration } from "../../game/i18n/format";
// The render-time splitter: a translated VALUE whose numerals must each be their
// own isolated run. `joinValue` is the same split for a string-only sink (a
// `title=`), where there is no element to wrap.
import { joinValue } from "../../game/i18n/split";
import { ForgeDoor, ForgeRoom } from "../ForgeViews";
import { BuildingTierCard } from "../BuildingTierCard";
import { startBuildingTierFn } from "../../game/api";
import CradleOverview, { type SpeedupKind } from "../CradleOverview";
import CommandOverview from "../CommandOverview";
import CradleScene from "../CradleScene";
import HomeGroundPage from "../HomeGroundPage";
import type { Tab } from "../../game/nav-slots";
import SlotSheet from "../SlotSheet";
import type { EarnedTimeTokenSizeId } from "../../game/time-tokens";
import { sound } from "../../game/sound";
import { useT } from "../i18n/I18n";
import { SplitValue } from "../i18n/SplitValue";
import { DAILY_ITEM_BY_ID, dailyItemLabelT } from "../../game/daily";
import { SPECIALTY_LABEL, specialtyLabel, leaderName } from "../../game/research";
import { DEED_BY_ID } from "../../game/heroes-data";
import { heroLevel, heroXpForLevel } from "../../game/hero-xp";
import {
  tipT, tipField, METER_TIPS, LAB_TIPS, RESOURCE_TIPS,
} from "../../game/tooltips";
import type { CradleSlotId } from "../../game/cradle-slots";
import type { GameState, DomainId } from "../../game/types";
import type { GameResult } from "../../game/api";
import { Bdi } from "../ui/Bdi";
import CradleAllianceSection from "../CradleAlliance";
import { PersonalShipyardSection } from "../AllianceShipyard";
import CradleSubColoniesSection from "../CradleSubColonies";

const HERO_ROLE_WORD: Record<string, string> = {
  tank: "Tank",
  damage: "Damage",
  support: "Support",
  utility: "Utility",
  econwar: "Econ war",
};

/** The next advance the stores can actually pay for, and what it costs.
 *  The picker itself lives in game/cradle-slots.ts (`nextAdvance`) so its
 *  classification — ready / short / complete — is unit-tested, not eyeballed. */

export default function CradleScreen({
  state,
  now,
  timeTokens,
  onPurify,
  onSpeedup,
  onOpenAlliance,
  onClaim,
  tokenGrant,
  supplyGrant,
  onDeploy,
  onOpenCodex,
  onOpenStore,
  onForgeRoll,
  onForgeMelt,
  onRelicDraw,
  onRelicRename,
  forgeBusy,
  onField,
  onLeaveHeight,
  canLeaveHeight,
  token,
  onAction,
  onNavigate,
  onGoLabView,
  onGoWorkshop,
  onCommitSupplies,
  onCraftExpedition,
}: {
  state: GameState;
  now: number;
  /** public time-token holdings (sizeId -> count) for the overview's speedups */
  timeTokens: Record<string, number>;
  onPurify: (n: number) => void;
  onSpeedup: (kind: SpeedupKind, id: string, sizeId: EarnedTimeTokenSizeId) => void;
  onOpenAlliance: () => void;
  onClaim: () => void;
  /** TIME TOKENS received by the claim that just landed (owner 2026-09-27). */
  tokenGrant?: Record<string, number> | null;
  /** SUPPLIES received by the claim that just landed (owner 2026-10-01) —
   *  the daily login boost. */
  supplyGrant?: number | null;
  onDeploy: (d: DomainId) => void;
  onOpenCodex: () => void;
  /** open the Store (war market) from the colony scene hotspot */
  onOpenStore?: () => void;
  /** THE FORGE (owner 2026-09-26): the roll is a server operation — the room
   *  hands up a recipe id and a fresh request id and nothing else. */
  onForgeRoll: (recipeId: string, requestId: string) => void;
  onForgeMelt: (itemId: string) => void;
  /** THE RELIC BARREL (owner, Oct 27 2026): server doors threaded to the
   *  Forge room's barrel + naming, same discipline as the roll. */
  onRelicDraw?: () => Promise<{ ok: boolean; relic?: { id: string }; error?: string } | undefined>;
  onRelicRename?: (relicId: string, name: string) => Promise<{ ok: boolean; error?: string } | undefined>;
  forgeBusy: boolean;
  /** the Fall's front door (tab battles) */
  onField: () => void;
  onLeaveHeight: () => void;
  canLeaveHeight: boolean;
  /** auth token for alliance actions (help ticks, etc.) */
  token?: string;
  /** server-action poster (mirrors BattlesTab's onAction) */
  onAction: (fn: () => Promise<GameResult>, label: string) => void;
  /** open a nav tab from the colony scene's buildings (Lab, Barracks, …) */
  onNavigate: (tab: Tab) => void;
  /** DEVOTION DOORS (owner, Nov 3 2026): land a Devotion task's tap on the
   *  Lab view its work lives on — PlayPage owns the labViewRequest; the
   *  door table is game/devotion-doors.ts. Absent → plain Lab tab. */
  onGoLabView?: (view: "deploy" | "research") => void;
  /** DEVOTION DOORS: land a craft task's tap on the Workshop bench inside
   *  Exploration — PlayPage owns the benchRequest (kind null = the bench
   *  itself). Absent → plain Exploration tab. */
  onGoWorkshop?: (kind: CraftKind | null) => void;
  /** COMMIT SUPPLIES (owner, Nov 24 2026): the Command Overview's
   *  landed boxes commit a run again through the page's real launch
   *  verb — PlayPage owns it (launchFn through act()). Absent → the
   *  boxes carry no commit block. */
  onCommitSupplies?: (zoneId: string, scientists: number) => void;
  /** The commit flow's BUILD step for the overview's landed boxes —
   *  PlayPage's craft verb (craftFn through act()). */
  onCraftExpedition?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
}) {
  const t = useT();
  const race = getRace(state.race!);
  const r = state.resources;
  const [sheet, setSheet] = useState<null | { kind: "slot" | "leader" | "hero" | "forge"; id: string }>(null);
  const close = () => setSheet(null);
  // FIRST-VISIT WALKTHROUGH (owner 2026-10-17): the Forge is a place of its
  // own inside this scene — opening its door in the Great Hall introduces
  // it, once, through the school's gate (never at the prologue's height:
  // the story owns the screen there).
  useEffect(() => {
    if (sheet?.kind === "forge") {
      enterPlace("forge", { blocked: state.prologue?.stage === "height" });
    }
  }, [sheet, state.prologue?.stage]);
  // The Great Hall door (owner 2026-10-13): null = standing in the scene;
  // "top"/"shipyard" = inside the hall, at the overview / the shipyard berth.
  const [hall, setHall] = useState<null | "top" | "shipyard">(null);
  // THE HOME GROUND door (owner Nov 3 2026): standing on the Cradle's own
  // section land — the ground stage replaces the scene while open.
  const [groundOpen, setGroundOpen] = useState(false);
  // PRESENCE — RETURN TO AVATAR (Nov 9 2026): when the shell's
  // return request names the home ground, this door opens. The
  // request is consumed here so it can never replay.
  useEffect(() => {
    const open = () => {
      const req = returnRequestSnapshot();
      if (!req) return;
      if (req.groundId === homeGroundOf(state)?.id) {
        consumeReturnRequest(req.nonce);
        setGroundOpen(true);
      }
    };
    open();
    return subscribeReturnRequests(open);
  }, [state]);
  // THE MACHINE DOOR (boarding fix, Nov 23 2026): a cockpit's GET
  // IN named a machine standing on the home ground — open the
  // ground with the board intent held for GroundView, which stands
  // the player at her side and fires the mounting verb. Consumed
  // here so it can never replay on a later plain visit.
  const [boardIntent, setBoardIntent] = useState<BoardMachine | null>(null);
  useEffect(() => {
    const open = () => {
      const req = boardRequestSnapshot();
      if (!req) return;
      if (req.groundId === homeGroundOf(state)?.id) {
        consumeBoardRequest(req.nonce);
        setBoardIntent(req.machine);
        setGroundOpen(true);
      }
    };
    open();
    return subscribeBoardRequests(open);
  }, [state]);
  // THE POV DOOR (Nov 30 2026; game/pov-request.ts): the floating
  // POV button named the home ground — open the ground with the pov
  // intent held for GroundView, which crosses into the survey stand
  // through the command door, and START THE SESSION with the origin
  // the shell's router noted at the tap. Consumed here so it can
  // never replay. While the ground already stands, the standing
  // GroundView consumes its own entry in place — this host acts
  // only when it is the one opening the ground.
  const [povIntent, setPovIntent] = useState<number | null>(null);
  const groundOpenRef = useRef(groundOpen);
  groundOpenRef.current = groundOpen;
  useEffect(() => {
    const open = () => {
      if (groundOpenRef.current) return;
      const req = povEntrySnapshot();
      if (!req) return;
      const homeId = homeGroundOf(state)?.id;
      if (homeId && req.groundId === homeId) {
        consumePovEntry(req.nonce);
        setPovIntent(req.nonce);
        setGroundOpen(true);
        startPovSession(homeId, req.nonce, povOriginFor(req.nonce));
      }
    };
    open();
    return subscribePovEntries(open);
  }, [state]);
  // THE WIRE BACK: when the session this host started ends (the
  // shell restored the origin, or the ground closed under it), the
  // ground this door opened closes with it and the intent clears —
  // a later plain visit never replays a spent crossing.
  useEffect(() => {
    const close = () => {
      if (povIntent !== null && !povSessionSnapshot()) {
        setGroundOpen(false);
        setPovIntent(null);
      }
    };
    close();
    return subscribePovSession(close);
  }, [povIntent]);
  // ONE DOOR (owner, Nov 12 2026 — "Clean up the redundancy"): this
  // scene stands its own door onto the home ground, and the shell's
  // floating Return to Avatar used to render ON TOP of it whenever
  // the avatar stood home — two pills, one job, one clipped. While
  // this door slot stands uncovered (no Great Hall, no sheet, no
  // ground stage over it), the scene CLAIMS the avatar's return
  // (game/surface-door.ts): the floater keeps only its alerts, and
  // the slot below carries the stand line and the door —
  //   · avatar stands HOME: "Step onto the home ground" IS the
  //     return — one button, the same verb path (this screen opens
  //     the ground for a home return request either way);
  //   · avatar stands on a FOREIGN ground: the slot stacks the
  //     Return pill over the home door — two different grounds, two
  //     honest labels, one column, never overlapping.
  // When the hall or a sheet covers the slot, the claim lapses and
  // the floater's button stands again, exactly as it always did.
  const homeId = homeGroundOf(state)?.id ?? null;
  const presenceView = resolvePresence({ presence: state.presence ?? null }, now);
  const stand = presenceView.stand;
  const standLine = presenceStandLine(presenceView, t);
  const foreignStand = stand && homeId && stand.groundId !== homeId ? stand : null;
  const doorSlotStands = !groundOpen && hall === null && sheet === null && homeId !== null;
  const claimId = doorSlotStands ? (stand?.groundId ?? homeId) : null;
  useEffect(() => {
    if (!claimId) return;
    claimSurfaceDoor(claimId);
    return () => releaseSurfaceDoor(claimId);
  }, [claimId]);
  // FLOAT YIELD (owner 2026-11-13, window-priority): while the Return
  // pill stands — the avatar abroad, this pill his one road back —
  // the Cradle registers as a control surface, so standing floats
  // (the first-visit Settings beat above all) YIELD instead of
  // covering the pill. The drive convicted the beat standing on this
  // pill (Nov 13 17:25): tapping the pill opened the Settings sheet.
  // The beat is unconsumed while it hides; it stands again at the
  // next clear Cradle stand, exactly its standing discipline.
  useRegisterControlSurface(doorSlotStands && foreignStand ? "cradle-return" : null);
  // The scene art gave up entirely → the business becomes the page (fallback).
  const [sceneGone, setSceneGone] = useState(false);
  const adv = nextAdvance(state);
  // The lab drives ONE program at a time (deployProgram's own gate): while a
  // drive is in flight the advance bar is a status readout naming the running
  // program — the Lab's deploy cards already hold this line ("the buttons say
  // so instead of eating a tap and answering with a refusal toast").
  const driving = state.programDeploy ?? null;
  const drivingSlot = driving ? CRADLE_SLOT_BY_ID[driving.domain] : null;
  const drivingLeftMs = driving ? engineHelpers.deployProgress(driving, now).remainingMs : 0;
  // The locked bar's reason, when the refusal is money: the shortfall ledger
  // for the pick (NEED · HAVE · SHORT per short purse). Null when the pick is
  // not a money refusal (ready, driving, or complete) — those states carry
  // their own lines below.
  const advShortfall =
    !driving && !adv.affordable && !adv.allMaxed
      ? engineHelpers.advanceShortfall(t, state, adv.slot.domain as DomainId)
      : null;
  const recipe = alloyRecipeRaces(state);
  const atHeight = state.prologue?.stage === "height";
  const squad = state.prologue?.squad ?? [];
  const heroes = (state.prologue?.heroes ?? []).filter((h) => squad.includes(h.id));

  // DEVOTION DOORS (owner, Nov 3 2026 — "Click to Go"): a tap on an open
  // Devotion task lands where the task is done. The door table is
  // game/devotion-doors.ts (struck from the completion evidence); this only
  // drives the shell's existing wires — the tab switch, PlayPage's Lab view
  // request and Workshop bench request, and a scroll when the player is
  // already home (the Cradle's own two tasks).
  const goDevotionTask = (id: string) => {
    const door = devotionDoor(id);
    if (!door) return;
    sound.click();
    if (door.tab === "lab") {
      if (onGoLabView) onGoLabView(door.view);
      else onNavigate("lab");
      return;
    }
    if (door.tab === "expeditions" && "bench" in door) {
      if (onGoWorkshop) onGoWorkshop(door.bench);
      else onNavigate("expeditions");
      return;
    }
    if (door.tab === "colony") {
      const sel =
        door.anchor === "purify"
          ? '[data-testid="cradle-purify"], [data-testid="status-strip"]'
          : '[data-testid="advance-bar"]';
      requestAnimationFrame(() => {
        document.querySelector(sel)?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    onNavigate(door.tab);
  };

  // ---- B1 · the Act I plate (only at the height): the story's front door.
  // It rides ON the scene as an overlay card — its buttons are deliberate
  // presses (owner 2026-10-13: nobody scrolls into their colony; you press
  // a door and go in). In the no-art fallback it heads the page instead.
  const actOne = atHeight ? (
    <Panel variant="tinted" testid="act1-banner" className="space-y-3">
      <div className="min-w-0">
        <p className="eyebrow">The Fall · The Height</p>
        <p className="mt-1 text-[13px] text-text-1">
          The Last Academy holds the Ashline at full strength. Its front is live.
        </p>
      </div>
      {/* RESERVED: the accumulated active-play clock line (§8.8). The
          engine exposes no such field yet, so this stays EMPTY — an
          honest placeholder is not the same as an invented number. */}
      <p data-slot="height-clock" className="hidden" aria-hidden="true" />
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          label="Open the front"
          sub="The Ashline is live — the war is where you are needed"
          icon="sword"
          size="md"
          testid="act1-open-front"
          dataAction="openFront"
          onClick={onField}
          className="flex-1"
        />
        {canLeaveHeight ? (
          <ActionButton
            label="Return to your colony"
            variant="ghost"
            size="sm"
            testid="act1-leave"
            dataAction="leaveHeight"
            ariaLabel="Return to your colony"
            onClick={onLeaveHeight}
          />
        ) : null}
      </div>
    </Panel>
  ) : null;

  // The colony's business — every panel that used to pour down the landing
  // under the scene (owner 2026-10-13: the scroll-dump is gone). It lives
  // behind the Great Hall door in the return below, in its old order,
  // unchanged; if the scene art ever fails outright it becomes the page.
  const business = (
      <div className="home-columns space-y-3">
        <div className="space-y-3">

          {/* ---- THE COMMAND OVERVIEW (owner, Nov 23 2026 — "I need a
              fucking overview in the command center. I need to see what
              the fuck's up."): the ONE board over the whole colony —
              teams out, what landed and what it brought, every job
              working or standing idle, the balance waiting at the Post,
              raids and fights in flight. It takes the top of the Cradle
              page, above the timer board; every line is a door. ------ */}
          <CommandOverview
            state={state}
            now={now}
            onNavigate={onNavigate}
            onOpenTradingPost={() => onNavigate("market")}
            onCommitSupplies={onCommitSupplies}
            onCraftExpedition={onCraftExpedition}
          />

          {/* ---- B2 · the Cradle overview (owner 2026-10-01: the name plate +
              its domain tiles moved to the Exploration page; the overview
              takes the top of the Cradle page) --------------------------- */}
          <CradleOverview
            state={state}
            now={now}
            timeTokens={timeTokens}
            onSpeedup={onSpeedup}
            onOpenAlliance={onOpenAlliance}
          />

          {/* ---- BUILDING TIERS (§4): the Cradle's own house card —
              the trunk every other house's ladder hangs from. Its Go
              button is meaningless here (this IS the Cradle), so the
              forge card below carries the scroll-to-top Go. */}
          <BuildingTierCard
            state={state}
            now={now}
            buildingId="cradle"
            onRaise={() => { if (token) onAction(() => startBuildingTierFn({ data: { token, buildingId: "cradle" } }), "build"); }}
          />

          {/* ---- B2b · the war band (owner 2026-10-02): join button when
              alone; the alliance dashboard (help, ship factory, research)
              plus an "open alliance" sheet when sworn ------------------- */}
          <CradleAllianceSection
            state={state}
            now={now}
            token={token}
            onAction={onAction}
            onOpenAlliance={onOpenAlliance}
          />

          {/* ---- B2b2 · personal shipyard (owner 2026-10-03): solo scout
              construction — no alliance needed --------------------------- */}
          <Panel testid="cradle-shipyard" className="space-y-3">
            <PersonalShipyardSection
              state={state}
              now={now}
              token={token}
              onAction={onAction}
            />
          </Panel>

          {/* ---- B2c · sub colonies (owner 2026-10-03): husk claims in
              progress with a countdown ticker, plus active sub colonies --- */}
          <CradleSubColoniesSection
            state={state}
            now={now}
            token={token}
            onAction={onAction}
          />

          {/* ---- B3 · the advance bar (the screen's middle action) ---------- */}
          {/* THE BAR TELLS THE TRUTH (owner finding, Nov 3 2026): four states,
              four honest lines — DRIVING names the running program; READY
              offers the pick; COMPLETE says every line stands at the cap
              (a maxed account was told "Not yet — costs 145 Embers and 440
              insight" while holding ~100k of both: the price was never the
              refusal); SHORT names the shortfall as a ledger, NEED · HAVE ·
              SHORT per short purse. The old single price-reason for every
              refusal is gone. */}
          <div data-testid="advance-bar">
            {driving && drivingSlot ? (
              <ActionButton
                full
                size="md"
                icon="gear"
                label={t("cradle.advanceDriving", { slot: slotLabel(t, drivingSlot) })}
                locked
                reason={t("cradle.advanceDrivingSub", { time: fmtDuration(t, drivingLeftMs) })}
              />
            ) : (
              <ActionButton
                full
                size="md"
                icon="gear"
                label={
                  adv.affordable
                    ? t("cradle.advanceTo", { slot: slotLabel(t, adv.slot), level: adv.slot.level(state) + 1 })
                    : t("cradle.advance")
                }
                sub={t("cradle.advanceSub", {
                  embers: adv.cost.embers.toLocaleString(),
                  insight: adv.cost.insight.toLocaleString(),
                })}
                locked={!adv.affordable}
                reason={
                  adv.allMaxed
                    ? t("cradle.advanceComplete", { cap: MAX_DOMAIN_LEVEL })
                    : advShortfall
                      ? t("cradle.advanceShortLead", { detail: advShortfall })
                      : t("cradle.advanceLocked", {
                          embers: adv.cost.embers.toLocaleString(),
                          insight: adv.cost.insight.toLocaleString(),
                        })
                }
                onClick={() => setSheet({ kind: "slot", id: adv.slot.id })}
              />
            )}
            {/* The locked advance names its lack; the Go buttons walk to
                whichever purse is short (owner, Oct 20 2026 — THE BUTTON
                IS ALWAYS THERE: one line, then a Go). Insight is earned in
                the Lab; Embers out on Expeditions. Only in the SHORT state:
                a complete Cradle has no purse to walk to, and a driving lab
                is short on time, not money. */}
            {!driving && !adv.affordable && !adv.allMaxed && (
              <div className="mt-2 flex flex-wrap gap-2">
                {state.insight < adv.cost.insight && (
                  <button type="button" onClick={() => { sound.click(); onNavigate("lab"); }} className="min-h-[44px] flex-1 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25">
                    {t("cradle.goLab", "Go to the Lab →")}
                  </button>
                )}
                {r.embers < adv.cost.embers && (
                  <button type="button" onClick={() => { sound.click(); onNavigate("expeditions"); }} className="min-h-[44px] flex-1 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25">
                    {t("cradle.goEmbers", "Go earn embers →")}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* ---- B4 · the status strip ------------------------------------- */}
          <Panel testid="status-strip" className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <StatTile
                label={t("cradle.corruption")}
                icon="beacon"
                value={<Bdi dir="ltr" className="num">{`${Math.round(state.corruption)}%`}</Bdi>}
                meter={{ value: state.corruption, danger: state.corruption > 50 }}
              />
              <StatTile
                label={t("cradle.chorusAttention")}
                icon="shield"
                value={<Bdi dir="ltr" className="num">{`${Math.round(state.chorusAttention)}%`}</Bdi>}
                meter={{ value: state.chorusAttention, danger: state.chorusAttention > 50 }}
              />
            </div>
            <Tooltip className="w-full" content={tipT(t, "lab", "purify", LAB_TIPS.purify)}>
              <ActionButton
                full
                size="md"
                variant="secondary"
                icon="spark"
                testid="cradle-purify"
                label={t("cradle.purify")}
                sub={
                  r.supplies < 10
                    ? t("cradle.purifySubStores", { n: Math.floor(r.supplies) })
                    : t("cradle.purifySub")
                }
                locked={r.supplies < 10}
                reason={t("cradle.purifyLocked", { n: Math.floor(r.supplies) })}
                onClick={() => onPurify(1)}
              />
            </Tooltip>
            <p className="text-[11px] text-text-3">{tipField(t, "meter", "corruption", "what", METER_TIPS.corruption.what)}</p>
          </Panel>
        </div>

        <div className="space-y-3">
          {/* ---- B5 · Today's Devotion ------------------------------------- */}
          <DevotionSection state={state} onClaim={onClaim} tokenGrant={tokenGrant} supplyGrant={supplyGrant} onTaskGo={goDevotionTask} />

          {/* ---- B6 · the roster strip ------------------------------------ */}
          <Panel testid="roster-strip" className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-text-1">{t("cradle.leadersHeroes")}</h3>
              <span className="chip border border-line text-text-2">
                {t("cradle.sworn", { n: state.leaders.length })}
              </span>
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {state.leaders.length === 0 ? (
                <RosterEmpty text={t('cradle.noLeader')} />
              ) : (
                state.leaders.map((l) => (
                  <RosterCard
                    key={l.id}
                    kind="leader"
                    name={l.name}
                    roleLine={l.title ?? SPECIALTY_LABEL[l.specialty]}
                    level={engineHelpers.leaderLevel(l)}
                    pct={engineHelpers.xpProgress(l) * 100}
                    accent={race.accent}
                    portrait={state.race ? racePortrait(state.race) : undefined}
                    onClick={() => setSheet({ kind: "leader", id: l.id })}
                  />
                ))
              )}
              {!atHeight || heroes.length === 0 ? (
                <RosterEmpty text={t('cradle.noHero')} icon="sword" />
              ) : (
                heroes.map((h) => (
                  <RosterCard
                    key={h.id}
                    kind="hero"
                    name={h.name}
                    roleLine={HERO_ROLE_WORD[h.role] ?? h.role}
                    level={heroLevel(h)}
                    pct={
                      heroXpForLevel(heroLevel(h) + 1) > heroXpForLevel(heroLevel(h))
                        ? ((h.xp - heroXpForLevel(heroLevel(h))) /
                            (heroXpForLevel(heroLevel(h) + 1) - heroXpForLevel(heroLevel(h)))) * 100
                        : 100
                    }
                    accent={race.accent}
                    badge={DEED_BY_ID[h.earnedBy]?.name}
                    portrait={state.race ? HEROES[state.race].file : undefined}
                    onClick={() => setSheet({ kind: "hero", id: h.id })}
                  />
                ))
              )}
            </div>
          </Panel>

          {/* ---- B7 · (moved to top 2026-10-01: the overview now sits where the
              name plate was) ------------------------------------------------ */}
          {/* the workshop shelf moved to the Exploration page (owner 2026-09-30):
              the kits are expedition gear, so they live where expeditions launch. */}

          {/* ---- B7b · the inventory stores --------------------------------- */}
          <Panel testid="inventory-stores" className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-text-1">{t("cradle.stores")}</h3>
              <span className="text-[11px] text-text-3">{t("cradle.storesSub")}</span>
            </div>
            {/* owner 2026-10-01: the shelf scrolls — rows stay put, the panel never grows */}
            <div className="max-h-56 space-y-2 overflow-y-auto pe-1">
            {/* THE HOLDINGS (owner 2026-09-27: "we're missing an embers inventory I
                don't see how many embers I have"): the colony's OWN stock, in the same
                Panel and the same shape as the alloy row, so the shelf reads as one
                inventory. Every figure is the engine's — `state.resources.embers` is the
                holding, `totalEmbersLooted` in the stores band below is the lifetime
                statistic, and the two must never be read as the same number. */}
            <Tooltip className="w-full" content={tipT(t, "resource", "embers", RESOURCE_TIPS.embers)}>
              <div className="flex min-h-tap w-full items-center gap-2 rounded-xl border border-line bg-surf-3/60 px-3 py-2">
                <Icon name="flame" size={16} className="shrink-0 text-ember-soft" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-[12px] text-text-2">{t("resource.embers")}</span>
                <b className="shrink-0 text-[12px] text-text-1">
                  <Bdi dir="ltr" className="num">{Math.floor(r.embers).toLocaleString()}</Bdi>
                </b>
              </div>
            </Tooltip>
            <div className="flex min-h-tap items-center gap-2 rounded-xl border border-line bg-surf-3/60 px-3 py-2">
              <Icon name="gear" size={16} className="shrink-0 text-ember-soft" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[12px] text-text-2">{t("cradle.kitsHeld")}</span>
              <b className="shrink-0 text-[12px] text-text-1">
                <Bdi dir="ltr" className="num">{kitsHeld(state)}</Bdi>
              </b>
            </div>
            {/* the alloy row — the cross-race recipe at a glance */}
            <div className="flex min-h-tap items-center gap-2 rounded-xl border border-line bg-surf-3/60 px-3 py-2">
              <Icon name="crate" size={16} className="shrink-0 text-ember-soft" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[12px] text-text-2">
                {t("cradle.alloyLead")} <b className="text-text-1">{t("cradle.alloyBold")}</b>
                {t("cradle.alloyTail")}
              </span>
              {/* `num` rides on the isolated run only: the other branch is a
                  TRANSLATED WORD, and dir="ltr" around Persian prose is the
                  mirror-image bug this sweep exists to avoid. */}
              <b className="shrink-0 text-[12px] text-text-1">
                {canForgeAlloy(state)
                  ? t("cradle.alloyComplete")
                  : <Bdi dir="ltr" className="num">{`${1 + recipe.filter((id) => id !== state.race).length}/5`}</Bdi>}
              </b>
            </div>
            {/* FORGED GEAR (owner 2026-09-30): the colony's legend shelf — forged
                pieces are earn-only, never sold. The row counts every forged
                piece in the stores and breaks out the prewar-grade legendaries.
                TRUE ARTIFACTS (exploration rare drops, Chorus raids) have no
                inventory model yet — when it lands, they get their own row
                here; until then nothing here is called an artifact. Tapping
                opens the Forge room where the pieces live. */}
            <button
              type="button"
              onClick={() => { setSheet({ kind: "forge", id: "forge" }); sound.tab(); }}
              className="flex min-h-tap w-full items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-start"
              aria-label={t("cradle.forgedGearAria", { n: (state.forgeItems ?? []).length })}
            >
              <Icon name="star" size={16} className="shrink-0 text-amber-300" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[12px] text-text-2">
                {t("cradle.forgedGear")}
                {(state.forgeItems ?? []).some((it) => it.grade === "prewar") && (
                  <span className="ms-2 rounded-full border border-amber-300/40 px-1.5 py-0.5 text-[10px] text-amber-200">
                    {t("cradle.prewar", { n: (state.forgeItems ?? []).filter((it) => it.grade === "prewar").length })}
                  </span>
                )}
              </span>
              <b className="shrink-0 text-[12px] text-text-1">
                <Bdi dir="ltr" className="num">{(state.forgeItems ?? []).length}</Bdi>
              </b>
            </button>
            </div>
          </Panel>

          {/* ---- B8 · the stores band ------------------------------------- */}
          {/* LIFETIME STATISTICS, never a holding: these four are what the colony has
              EVER looted/distilled/sown, so every label says so out loud and the
              holding itself lives in the shelf above (`resource.embers`). Two numbers
              that both read "Embers" is exactly how the owner lost track of which one
              he owns. Every figure is its own isolated run. */}
          <div data-testid="stores-band" className="grid grid-cols-2 gap-2">
            <StatTile
              label={t("cradle.totalEmbers")}
              value={<Bdi dir="ltr" className="num">{state.totalEmbersLooted.toLocaleString()}</Bdi>}
              icon="flame"
            />
            <StatTile
              label={t("cradle.totalChipsets")}
              value={<Bdi dir="ltr" className="num">{state.totalChipsetsLooted.toLocaleString()}</Bdi>}
              icon="chip"
            />
            <StatTile
              label={t("cradle.insight")}
              value={<Bdi dir="ltr" className="num">{Math.round(state.insight).toLocaleString()}</Bdi>}
              icon="spark"
            />
            <StatTile
              label={t("cradle.founded")}
              value={<Bdi dir="ltr" className="num">{formatDate(t.lang ?? "en", state.createdAt)}</Bdi>}
              sub={t("cradle.expeditionsDone", { n: state.completedExpeditions })}
              icon="building"
            />
          </div>

          {/* ---- B9 · the Codex and the Chronicle -------------------------- */}
          <Panel className="space-y-2">
            <RowButton
              icon="scroll"
              title={t("cradle.codexTitle")}
              sub={t("cradle.codexSub")}
              chip={
                <span className="chip border border-line text-text-2">
                  {t("cradle.legends", { n: RACES.length + 1 })}
                </span>
              }
              onClick={onOpenCodex}
            />
          </Panel>
          <Panel>
            <ForgeDoor state={state} onOpen={() => { setSheet({ kind: "forge", id: "forge" }); sound.tab(); }} />
          </Panel>
          <JournalButton
            title={t("cradle.chronicle")}
            subtitle={t("cradle.chronicleSub")}
            log={state.log}
          />
        </div>
      </div>
  );

  return (
    <main className="relative">
      {/* THE COLONY SCENE (owner 2026-10-04; staging owner 2026-10-13): the
          Cradle as a place and the WHOLE landing — a full-bleed stage pinned
          between the shell's ribbon and nav, nothing under it to scroll to.
          The buildings are the doors; the colony's business waits inside
          the Great Hall, behind a deliberate press. */}
      {!sceneGone && (
        <div
          data-testid="cradle-stage"
          className="fixed inset-x-0 z-0"
          style={{
            top: "calc(var(--spacing-ribbon) + var(--safe-inset-top, 0px))",
            bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + var(--safe-inset-bottom, 0px))",
          }}
        >
          <CradleScene
            variant="stage"
            raceId={state.race}
            onNavigate={onNavigate}
            onOpenForge={() => { setSheet({ kind: "forge", id: "forge" }); sound.tab(); }}
            onOpenStore={onOpenStore}
            onOpenBusiness={() => setHall("top")}
            onOpenShipyard={() => setHall("shipyard")}
            onUnavailable={() => setSceneGone(true)}
          />
          {actOne && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
              <div className="pointer-events-auto w-full max-w-xl">{actOne}</div>
            </div>
          )}
          {/* THE HOME GROUND DOOR (owner Nov 3 2026): the Cradle scene is
              the colony's inside; this door steps OUT onto its own
              section land — real ground, real guns, no teleport: the
              ground stage opens where the player already stands.
              ONE DOOR (owner Nov 12 2026): while this slot stands it
              also carries the presence stand line and — when the
              avatar stands on a foreign ground — the Return pill,
              stacked over the home door (see the claim above); the
              shell's floating Return yields its line and button to
              this slot, so the two never render on top of each other. */}
          {/* SCENE PRIMARY (owner, Nov 14 2026 — "Step on the ground
              is covering"): the slot used to stand as a wide column
              centred over the picture's bottom middle — the door pill
              owned the middle of the art at any pan/zoom. It now docks
              at the stage's BOTTOM-LEFT corner as a compact stack: the
              stand line a slim left-aligned chip, the doors compact
              under it, nothing standing over the scene's middle. The
              width cap keeps a long stand line wrapping inside the
              left field, clear of the shell's right FAB rail (the
              Nov 12 drive's "away 5 min" tail under the globe FAB
              stays impossible). */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-7rem)] flex-col items-start gap-1.5">
            {doorSlotStands && standLine && (
              <p
                data-testid="cradle-stand-line"
                className="stand-chip text-left text-xs font-medium text-white/85"
              >
                {standLine}
              </p>
            )}
            {doorSlotStands && foreignStand && (
              <button
                type="button"
                data-testid="cradle-return-to-avatar"
                onClick={() => { sound.click(); requestReturnToAvatar(foreignStand.groundId); }}
                className="btn-primary-std pointer-events-auto flex items-center justify-center gap-2 rounded-lg border border-amber-300/50 bg-black/75 text-sm font-bold text-amber-100 shadow-lg backdrop-blur-sm"
              >
                <span aria-hidden="true">🧍</span>
                {t("presence.return", "Return to your avatar")}
              </button>
            )}
            <button
              type="button"
              data-testid="cradle-home-ground-door"
              onClick={() => { sound.tab(); setGroundOpen(true); }}
              className="btn-primary-std pointer-events-auto flex items-center justify-center gap-2 rounded-lg border border-emerald-300/40 bg-black/70 text-sm font-bold text-emerald-100 shadow-lg backdrop-blur-sm"
            >
              🥾 {t("cradle.homeGround.door", "Step onto the home ground")}
            </button>
          </div>
        </div>
      )}
      {sceneGone && (
        <div className="mx-auto w-full max-w-6xl px-3 py-3 sm:px-4">
          {actOne}
          {/* The home-ground door survives the scene art failing — the
              ground is a place, not a picture (owner Nov 3 2026). The
              ONE DOOR claim rides here too (Nov 12 2026): the stand
              line and, for a foreign stand, the Return pill stack over
              the door in the same column. The column takes the stage
              slot's shape (Nov 14 2026): a compact left-aligned stack,
              never full-width buttons. */}
          <div className="mt-3 flex flex-col items-start gap-1.5">
            {doorSlotStands && standLine && (
              <p
                data-testid="cradle-stand-line"
                className="stand-chip text-left text-xs font-medium text-white/85"
              >
                {standLine}
              </p>
            )}
            {doorSlotStands && foreignStand && (
              <button
                type="button"
                data-testid="cradle-return-to-avatar"
                onClick={() => { sound.click(); requestReturnToAvatar(foreignStand.groundId); }}
                className="btn-primary-std flex items-center justify-center gap-2 rounded-lg border border-amber-300/50 bg-black/75 text-sm font-bold text-amber-100 shadow-lg"
              >
                <span aria-hidden="true">🧍</span>
                {t("presence.return", "Return to your avatar")}
              </button>
            )}
            <button
              type="button"
              data-testid="cradle-home-ground-door-fallback"
              onClick={() => { sound.tab(); setGroundOpen(true); }}
              className="btn-primary-std flex items-center justify-center gap-2 rounded-lg border border-emerald-300/40 bg-black/70 text-sm font-bold text-emerald-100"
            >
              🥾 {t("cradle.homeGround.door", "Step onto the home ground")}
            </button>
          </div>
          <div className={actOne ? "mt-3" : undefined}>{business}</div>
        </div>
      )}
      {groundOpen && (
        <HomeGroundPage
          state={state}
          token={token}
          onAction={onAction}
          boardIntent={boardIntent}
          onBoardIntentSettled={() => setBoardIntent(null)}
          povIntent={povIntent}
          onClose={() => { setGroundOpen(false); setBoardIntent(null); setPovIntent(null); }}
        />
      )}
      {hall !== null && !sceneGone && (
        <ColonyHall anchor={hall} onClose={() => setHall(null)}>
          {business}
        </ColonyHall>
      )}

      {/* ---------------- THE FORGE (owner 2026-09-26) ---------------- */}
      <Sheet
        open={sheet?.kind === "forge"}
        onClose={close}
        labelledBy="cradle-forge-title"
        title={t("forge.title")}
      >
        <SheetHeader
          id="cradle-forge-title"
          title={t("forge.title")}
          subtitle={t("forge.sub")}
          onClose={close}
        />
        {/* The room stands in ONE sheet-body scroll, like every sibling
            sheet — it used to render straight into the panel, which
            never scrolls: everything below the panel's fold (the rack,
            the tier card under it) was clipped away and unreachable by
            touch (drive, 2026-10-24, 390×844: rack at y=1679 inside a
            717px panel, tier card at y=2246, no gesture moved anything). */}
        <div className="sheet-body">
        <ForgeRoom state={state} now={Date.now()} onRoll={onForgeRoll} onMelt={onForgeMelt} busy={forgeBusy} onRelicDraw={onRelicDraw} onRelicRename={onRelicRename} />
        {/* BUILDING TIERS (§7): the Forge's own house card, inside its
            room. The trunk gate's Go scrolls back to the Cradle card
            at the top of the colony page. */}
        <div className="mt-3">
          <BuildingTierCard
            state={state}
            now={now}
            buildingId="forge"
            onRaise={() => { if (token) onAction(() => startBuildingTierFn({ data: { token, buildingId: "forge" } }), "build"); }}
            onGoCradle={() => {
              close();
              requestAnimationFrame(() => {
                document.querySelector('[data-testid="tier-card-cradle"]')?.scrollIntoView({ behavior: "smooth", block: "start" });
              });
            }}
          />
        </div>
        </div>
      </Sheet>
      {/* ---------------- the slot sheets (B2/B3/B7) ---------------- */}
      <SlotSheet
        state={state}
        now={now}
        slot={sheet?.kind === "slot" ? (sheet.id as CradleSlotId) : null}
        onClose={close}
        onDeploy={(d) => { close(); onDeploy(d); }}
      />

      {/* ---------------- the Leader sheet ---------------- */}
      <Sheet open={sheet?.kind === "leader"} onClose={close} labelledBy="cradle-leader-title" title={t("cradle.sheet.leaderTitle", "Leader")}>
        {sheet?.kind === "leader"
          ? (() => {
              const leader = state.leaders.find((l) => l.id === sheet.id);
              if (!leader) return null;
              return (
                <>
                  <SheetHeader
                    id="cradle-leader-title"
                    title={leaderName(t, leader)}
                    subtitle={leader.title ?? specialtyLabel(t, leader.specialty, SPECIALTY_LABEL[leader.specialty])}
                    onClose={close}
                  />
                  <div className="sheet-body space-y-3 px-4 py-3 md:px-5">
                    <ul className="space-y-1.5">
                      <RecordRow label={t("cradle.sheet.level", "Level")} value={<Bdi dir="ltr" className="num">{engineHelpers.leaderLevel(leader)}</Bdi>} />
                      <RecordRow label={t("cradle.sheet.specialization", "Specialization")} value={leader.specialization ?? t("cradle.sheet.noPathYet", "no path yet")} />
                      <RecordRow label={t("cradle.sheet.breakthroughs", "Breakthroughs")} value={<Bdi dir="ltr" className="num">{leader.breakthroughs}</Bdi>} />
                      <RecordRow label={t("cradle.sheet.codicesEarned", "Codices earned")} value={<Bdi dir="ltr" className="num">{leader.codicesEarned}</Bdi>} />
                      {/* a STATUS WORD, not a figure: it passes no Bdi on purpose */}
                      <RecordRow label={t("cradle.sheet.status", "Status")} value={leader.status} />
                    </ul>
                    <div>
                      <p className="eyebrow">{t("cradle.sheet.attributes", "Attributes")}</p>
                      <ul className="mt-1.5 grid grid-cols-2 gap-2">
                        <RecordRow label={t("cradle.sheet.research", "Research")} value={<Bdi dir="ltr" className="num">{leader.attributes.research}</Bdi>} />
                        <RecordRow label={t("cradle.sheet.economy", "Economy")} value={<Bdi dir="ltr" className="num">{leader.attributes.economy}</Bdi>} />
                        <RecordRow label={t("cradle.sheet.combat", "Combat")} value={<Bdi dir="ltr" className="num">{leader.attributes.combat}</Bdi>} />
                        <RecordRow label={t("cradle.sheet.engineering", "Engineering")} value={<Bdi dir="ltr" className="num">{leader.attributes.engineering}</Bdi>} />
                      </ul>
                    </div>
                    <div>
                      <p className="eyebrow">{t("cradle.sheet.history", "History")}</p>
                      {leader.history.length === 0 ? (
                        <p className="mt-1 text-[12px] text-text-3">{t("cradle.sheet.nothingRecorded", "Nothing recorded yet.")}</p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {leader.history.slice().reverse().map((h, i) => (
                            <li key={i} className="rounded-lg border border-line bg-surf-2/60 px-3 py-2 text-[12px] text-text-2">
                              {h}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </>
              );
            })()
          : null}
      </Sheet>

      {/* ---------------- the hero sheet (no price, no unlock, no timer) ---------------- */}
      <Sheet open={sheet?.kind === "hero"} onClose={close} labelledBy="cradle-hero-title" title={t("cradle.sheet.heroTitle", "Hero")}>
        {sheet?.kind === "hero"
          ? (() => {
              const hero = (state.prologue?.heroes ?? []).find((h) => h.id === sheet.id);
              if (!hero) return null;
              return (
                <>
                  <SheetHeader
                    id="cradle-hero-title"
                    title={hero.name}
                    subtitle={HERO_ROLE_WORD[hero.role] ?? hero.role}
                    onClose={close}
                  />
                  <div className="sheet-body space-y-3 px-4 py-3 md:px-5">
                    <ul className="space-y-1.5">
                      <RecordRow label={t("cradle.sheet.level", "Level")} value={<Bdi dir="ltr" className="num">{heroLevel(hero)}</Bdi>} />
                      <RecordRow label={t("cradle.sheet.specialization", "Specialization")} value={hero.specialization ?? t("cradle.sheet.noPathYet", "no path yet")} />
                      {/* provenance: a deed's NAME only — a raw id is never printed */}
                      {DEED_BY_ID[hero.earnedBy]?.name ? (
                        <RecordRow label={t("cradle.sheet.earnedBy", "Earned by")} value={DEED_BY_ID[hero.earnedBy].name} />
                      ) : null}
                    </ul>
                    <ul className="grid grid-cols-2 gap-2">
                      <RecordRow label={t("cradle.sheet.power", "Power")} value={<Bdi dir="ltr" className="num">{hero.attributes.power}</Bdi>} />
                      <RecordRow label={t("cradle.sheet.guard", "Guard")} value={<Bdi dir="ltr" className="num">{hero.attributes.guard}</Bdi>} />
                      <RecordRow label={t("cradle.sheet.craft", "Craft")} value={<Bdi dir="ltr" className="num">{hero.attributes.craft}</Bdi>} />
                      <RecordRow label={t("cradle.sheet.presence", "Presence")} value={<Bdi dir="ltr" className="num">{hero.attributes.presence}</Bdi>} />
                    </ul>
                  </div>
                </>
              );
            })()
          : null}
      </Sheet>
    </main>
  );
}

/* ---------------- The Great Hall (owner 2026-10-13) ----------------------
   The colony's business as a PLACE you go into: pressing the keep (or the
   Colony business pill, or the shipyard) opens this full-screen hall in the
   frame between the shell's ribbon and nav, and the back row returns to the
   scene. It is a room, not a scroll position — the landing keeps nothing of
   it. Sheets (forge, slots, leaders, heroes) stack above it as always. */
function ColonyHall({
  anchor,
  onClose,
  children,
}: {
  /** "top" enters at the overview; "shipyard" enters at the shipyard berth */
  anchor: "top" | "shipyard";
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (anchor !== "shipyard") return;
    scrollRef.current
      ?.querySelector('[data-testid="cradle-shipyard"]')
      ?.scrollIntoView({ block: "start" });
  }, [anchor]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // NO DEATH-DODGE (owner Nov 6 2026): the sub-colony ground stands
      // INSIDE this hall (CradleSubColonies → SubColonySectionPage), so
      // an ungated Escape here was a tap-to-leave from anywhere on that
      // ground — it closed the hall, the section page, and the fight
      // with one key. Same one-line gate the three stage Return buttons
      // carry: while a ground stands, Escape ANSWERS with the way
      // home and nothing closes; off the ground, it closes the hall
      // as it always did.
      if (e.key === "Escape" && !requestDoorGuide()) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      data-testid="cradle-hall"
      role="dialog"
      aria-label={t("cradle.scene.keep", "Great Hall")}
      className="fixed inset-x-0 z-30 flex flex-col bg-surf-0"
      style={{
        top: "calc(var(--spacing-ribbon) + var(--safe-inset-top, 0px))",
        bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + var(--safe-inset-bottom, 0px))",
      }}
    >
      <div className="flex flex-none items-center gap-2 border-b border-line bg-surf-1 px-3 py-2">
        <button
          type="button"
          onClick={() => {
            // NO DEATH-DODGE: the same registry gate as this hall's
            // Escape — while a ground stands under the hall, the tap
            // answers with the way home; off the ground, it leaves.
            if (!requestDoorGuide()) onClose();
          }}
          className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-semibold text-text-1 hover:bg-surf-4"
        >
          <span aria-hidden="true">←</span>
          {t("cradle.hall.back", "Back to colony")}
        </button>
        <h2 className="min-w-0 truncate text-[15px] font-semibold text-text-1">
          {t("cradle.scene.keep", "Great Hall")}
        </h2>
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-3 py-3 sm:px-4">{children}</div>
      </div>
    </div>
  );
}

/**
 * A row's VALUE, whatever it is: a number, a status word, a deed's name or a
 * sentence. That is why this `<b>` is a FORWARDER and not a numeral run — the
 * audit put it plainly, "do not blanket-wrap RecordRow": `dir="ltr"` around
 * Persian prose is a NEW bug. So the `num` class is NOT here: every NUMERIC
 * caller passes `<Bdi dir="ltr" className="num">` (its own isolated run, keeping
 * the numerals' mono/tabular styling), and the prose rows — `Effect now`, a
 * leader's status, a hero's earned-by deed — pass none and render in the
 * surrounding direction, which is right for a sentence and for a Persian word.
 * This is also what makes §13's rule exemption-free: EVERY `.num` element in the
 * swept surfaces is inside a `<Bdi>`, with nothing to name or excuse.
 */
function RecordRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <li className="flex min-h-tap items-center justify-between gap-3 rounded-xl border border-line bg-surf-3/50 px-3 py-2">
      <span className="text-[12px] text-text-3">{label}</span>
      <b className="text-[13px] text-text-1">{value}</b>
    </li>
  );
}

/* ---------------- B5 · Today's Devotion (from the old Cradle tab) ---------
   Same list, same numbers, same single Claim button and the same copy; the
   chrome is the shell's Panel, and Claim is a full-width 48px action. */

/**
 * A TIME-TOKEN REFUSAL, in the player's own language (owner direction 2026-09-27).
 * A literal switch, exactly like the chat composer's `refusalText`: the engine
 * returns a catalogue key on `errorKey` and every refusal string has a real call
 * site here, so no key can go unused and nothing renders an English sentence at a
 * Persian player. The strings are EARNED-path refusals — the ladder refusal is the
 * one that matters: a time token may never shorten an exploration run.
 */
export function timeTokenRefusalText(t: ReturnType<typeof useT>, key: string): string {
  switch (key) {
    case "time.refusedExpedition":
      return t("time.refusedExpedition");
    case "time.refusedFloor":
      return t("time.refusedFloor");
    case "time.refusedNoTimer":
      return t("time.refusedNoTimer");
    case "time.refusedUnknownKind":
      return t("time.refusedUnknownKind");
    case "time.refusedNoTokens":
      return t("time.refusedNoTokens");
    case "time.refusedSize":
      return t("time.refusedSize");
    // THE TOKEN LOCK'S REFUSAL (owner ruling, Oct 24 2026): a spend attempted
    // while the player's speed-ups are locked — named, in their language,
    // with the way out (the Stash), never a bare "no".
    case "time.refusedLocked":
      return t("time.refusedLocked");
    // THE SELL HALF'S ONE REFUSAL (owner ruling signed 2026-09-27): the two sizes
    // the Devotion pays are never for sale. Registered here so the key has a real
    // call site the moment a sale surface exists — the store rows land with the
    // switch flip, and this is the sentence they will read.
    case "time.earnedOnly":
      return t("time.earnedOnly");
    default:
      return t(key);
  }
}

function DevotionSection({ state, onClaim, tokenGrant, supplyGrant, onTaskGo }: { state: GameState; onClaim: () => void; tokenGrant?: Record<string, number> | null; supplyGrant?: number | null; /** DEVOTION DOORS (owner, Nov 3 2026): an open task row is a door — tap it and go where it's done. */ onTaskGo: (id: string) => void }) {
  const t = useT();
  const daily = state.daily;
  const list = daily?.list ?? [];
  const completed = daily?.completed ?? [];
  const claimed = daily?.claimed ?? [];
  const devotion = typeof state.devotion === "number" ? state.devotion : 0;
  const streak = typeof state.devotionStreak === "number" ? state.devotionStreak : 0;
  const quiet = !list || list.length === 0;
  const pending = completed.filter((id) => !claimed.includes(id));
  const allDone = list.length >= 1 && completed.length >= list.length;
  const pendingScrip = pending.length * 30 + (allDone && !daily?.bonusClaimed ? 80 : 0);
  const pendingDevotion = pending.length * 1 + (allDone && !daily?.bonusClaimed ? 3 : 0);
  // SUPPLY BONUS (owner 2026-10-01): +250 per item claim, +1000 completion bonus.
  const pendingSupplies = pending.length * 250 + (allDone && !daily?.bonusClaimed ? 1000 : 0);
  return (
    <Panel testid="devotion-panel" className="space-y-3" labelledBy="cradle-devotion">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="cradle-devotion" className="text-[15px] font-semibold text-text-1">
          {t("cradle.devotion")}{" "}
          <Bdi dir="ltr" className="num text-[11px] font-normal text-text-3">
            {`(${completed.length}/${list.length})`}
          </Bdi>
        </h3>
        <span className="flex items-center gap-3 text-[11px] text-text-2">
          <span>
            {t("cradle.devotionShort")} <Bdi dir="ltr" className="num text-purity">{devotion}</Bdi>
          </span>
          {streak > 0 ? (
            // THE VALUE, NOT THE SENTENCE, IS THE RUN (2026-09-28): the streak
            // sentence owns where its numeral sits, so the numeral is isolated
            // where it lands — `<bdi dir="ltr">` per digit run. `title=` has no
            // element to wrap, so it takes the same split joined with LRI…PDI.
            <span title={joinValue(t.lang, "cradle.devotionTitle", { n: streak })}>
              <b className="text-purity">
                <SplitValue k="cradle.devotionStreak" params={{ n: streak }} />
              </b>
            </span>
          ) : null}
        </span>
      </header>
      {quiet ? (
        <p className="text-[13px] text-text-3">{t("cradle.devotionQuiet")}</p>
      ) : (
        <>
          <ul className="space-y-1.5">
            {list.map((id) => {
              const def = DAILY_ITEM_BY_ID[id as keyof typeof DAILY_ITEM_BY_ID];
              const done = completed.includes(id);
              const banked = claimed.includes(id);
              const inner = (
                <>
                  <span
                    className={`w-4 text-center ${done ? "text-ember-soft" : "text-text-3"}`}
                    aria-hidden="true"
                  >
                    {done ? "\u2713" : "\u25cb"}
                  </span>
                  <span className={`text-[13px] ${done ? "text-text-1" : "text-text-2"}`}>
                    {def ? dailyItemLabelT(t, id) : id}
                    {done && banked ? (
                      <span className="ms-1.5 text-[11px] uppercase tracking-wide text-ember-soft/80">
                        {t("cradle.claimed")}
                      </span>
                    ) : null}
                  </span>
                  <Bdi dir="ltr" className="num ms-auto text-[11px] text-text-3">+30 · +1 · +250 📦</Bdi>
                </>
              );
              return (
                <li key={id}>
                  {done ? (
                    <div className="flex min-h-tap items-center gap-3 rounded-xl bg-surf-3/50 px-3 py-2">{inner}</div>
                  ) : (
                    // CLICK TO GO (owner, Nov 3 2026): an open task is a door,
                    // not a poster line — same row, same words, same reward
                    // read, made a real button with the shell's hover lift
                    // and the game's own "→" Go tail (cf. the advance bar's
                    // Go buttons above). A finished task stays a plain row;
                    // its next action is the Claim button below.
                    <button
                      type="button"
                      data-testid={`devotion-go-${id}`}
                      onClick={() => onTaskGo(id)}
                      className="flex min-h-tap w-full items-center gap-3 rounded-xl bg-surf-3/50 px-3 py-2 text-start transition-colors hover:bg-surf-3"
                    >
                      {inner}
                      <span className="text-[13px] text-text-3" aria-hidden="true">{"\u2192"}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {allDone ? <p className="text-[12px] text-purity">{t("cradle.devotionDone")}</p> : null}
          <ActionButton
            full
            size="md"
            variant="secondary"
            label={
              pendingScrip > 0
                ? t("cradle.claimWith", { scrip: pendingScrip, devotion: pendingDevotion, supplies: pendingSupplies.toLocaleString() })
                : t("cradle.claim")
            }
            sub={pendingScrip > 0 ? t("cradle.claimSub") : t("cradle.claimLocked")}
            locked={pendingScrip <= 0}
            reason={t("cradle.claimLocked")}
            onClick={onClaim}
          />
          {/* What the claim just paid in TIME TOKENS (owner direction 2026-09-27):
              one 1m + one 5m per reward claim. The count is the grant's own
              figure, read from the server reply — never derived by subtraction.
              The figures ride in their own <bdi dir="ltr"> runs so a right-to-left
              line cannot reorder a numeral against the words around it. */}
          {tokenGrant && (tokenGrant["1m"] > 0 || tokenGrant["5m"] > 0) ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-purity" data-testid="devotion-token-grant">
              <span>{t("time.claimGranted")}</span>
              {tokenGrant["1m"] > 0 ? (
                <Bdi dir="ltr" className="num">{`${tokenGrant["1m"]} ×`}</Bdi>
              ) : null}
              {tokenGrant["1m"] > 0 ? <span>{t("time.token1m")}</span> : null}
              {tokenGrant["5m"] > 0 ? (
                <Bdi dir="ltr" className="num">{`${tokenGrant["5m"]} ×`}</Bdi>
              ) : null}
              {tokenGrant["5m"] > 0 ? <span>{t("time.token5m")}</span> : null}
            </p>
          ) : null}
          {/* What the claim just paid in SUPPLIES (owner direction 2026-10-01):
              the daily login boost. The figure is the grant's own number, read
              from the server reply — never derived by subtraction. The numeral
              rides in its own <bdi dir="ltr"> so a right-to-left line cannot
              reorder it against the words around it. */}
          {supplyGrant != null && supplyGrant > 0 ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-purity" data-testid="devotion-supply-grant">
              <Bdi dir="ltr" className="num">+{supplyGrant.toLocaleString()}</Bdi>
              <span>{t("resource.supplies")}</span>
              <span>{t("cradle.supplyGrantWords", "claimed")}</span>
            </p>
          ) : null}
          <p className="text-[11px] text-text-3">
            {t("cradle.devotionNote")}
          </p>
        </>
      )}
    </Panel>
  );
}

