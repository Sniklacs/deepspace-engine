// SITE GROUND PAGE — the place itself (The Site Build, Nov 7 2026).
//
// A resource site is not a row in a picker: it is GROUND — one true
// section (1,609.34 m), shown through the survey window the ground
// engine fights on. This page is its door: the Circuit node sheet
// opens it, the commander stands on the section (GroundView on the
// site's own Beachhead-shaped record), reads the place's books (the
// site pool, the deposits, the party on the ground, the setup
// phase), plants and works the machines the later phases stand here,
// and leaves ONLY through the pickup point — the command post's
// door, marked on the radar like every ground's door.
//
// EXIT LAW / NO DEATH-DODGE (the exit-door pattern): the header's
// Return never closes the page while the hero stands — it asks the
// ground for the way home and the ground answers (the door's beacon
// lights). The page closes when he steps through the door, or falls
// and is reported (the down-report stands, page-top anchored, the
// sub-colony host's proven placement).
//
// ENTERING claims a seat on the section in the world ecology
// (party of five, api.enterSiteFn) — the same claim an expedition
// launch makes. The Fall releases it (drop-back-in is a fresh
// enter). A refused enter never mounts the ground: the refusal
// stands on the page with a plain Close — the hero never stepped in,
// so no door law is owed. THE SITE DOOR (Nov 14 2026): a refusal
// that names an occupying visit ALSO carries the GO door back to
// that visit's ground, and the page under the refusal renders the
// site itself as a sheet — never an empty black page.
import { useEffect, useRef, useState } from "react";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import type { GameState, Zone } from "../game/types";
import type { GameResult } from "../game/api";
import {
  enterSiteFn,
  leaveSiteFn,
  siteFitExtractorFn,
  siteHaulPoolFn,
  siteLoadExtractorFn,
  sitePlantExtractorFn,
  siteServiceExtractorFn,
  siteStockPoolFn,
  siteUprootExtractorFn,
  siteDeployTurretFn,
  siteDropTroopsFn,
  siteRecallTroopsFn,
  presenceStandFn,
  waypointsSyncFn,
  recoveryVerbFn,
  awardPilotXpFn,
  vehicleMachinesSyncFn,
  turretPackDismantleFn,
  turretPackStockFn,
  supplyTurretDryFn,
  stagingPostPlantFn,
  stagingPostStockFn,
  stagingPostStrikeFn,
} from "../game/api";
import { stagingPostStateOf, stagingPostsOnGround } from "../game/staging-post";
import { pilotLevelOf } from "../game/pilot-skills";
import { shipArtUrl, shipName } from "../game/worldmap";
import { landedShipArt } from "../game/ground/buggy-skins";
import { equippedCosmeticArt } from "../game/cosmetic-art";
import { registerSiteGroundZone, siteBeachheadRecord, siteGroundDeposits, siteGroundId } from "../game/site-ground";
import { homeWaypointRead } from "../game/solo-flight";
import { requestReturnToAvatar } from "../game/presence-return";
import { requestSiteDoor } from "../game/site-door";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { siteTier } from "../game/globe-layers";
import { noteTutEvent } from "../game/tutorial/framework";
import { sitePoolBalance, siteWorksOf, visitSiteName } from "../game/site-works";
import {
  EXTRACTOR_MODIFIERS,
  EXTRACTOR_RACK_CELLS,
  extractorChargeHoursLeft,
  extractorHopperFull,
  extractorHopperUnits,
  extractorModifier,
  extractorStatus,
} from "../game/site-extractors";
import { looseParts } from "../game/modifiers";
import { extractionLevel } from "../game/research";
import { cycleSlope, lifeFor, richnessNow } from "../game/living-sites";
import { siteHazardRead } from "../game/site-hazard";
import { defenseSystemsLevelOf, turretPackStateOf } from "../game/turret-packs";
import { sectionDepositOfSpot, sectionSpotId, sectionTurretsOf } from "../game/site-sections";
import { siteTurretCapForLevel } from "../game/defense-systems";
import { turretFeedPerFight } from "../game/supply-runs";
import { TURRETS } from "../game/war/beachheads";
import { countsByType, totalHeads } from "../game/site-dropship";
import { TROOP_TYPES } from "../game/war/troops";
import GroundView, { type GroundExitReport } from "./GroundView";
import SiteStabilityRead from "./SiteStabilityRead";
import { requestDoorGuide } from "../game/ground-mode";
import { sound } from "../game/sound";
import { ActionButton } from "./ui/ActionButton";
import { Bdi } from "./ui/Bdi";
import { useT } from "./i18n/I18n";

type EnterPhase = "entering" | "in" | "refused";

function fmtTime(at: number): string {
  return new Date(at).toISOString().slice(5, 16).replace("T", " ");
}

export default function SiteGroundPage({
  state,
  now,
  token,
  zone,
  worldId,
  onClose,
  boardIntent,
  onBoardIntentSettled,
  povIntent,
}: {
  state: GameState;
  now: number;
  token?: string;
  zone: Zone;
  /** THE MACHINE DOOR (boarding fix, Nov 23 2026): a cockpit's
   *  GET IN named this machine on this site's ground — rides into
   *  GroundView, which stands the player at her side and mounts. */
  boardIntent?: "buggy" | "ship" | null;
  onBoardIntentSettled?: () => void;
  /** THE POV DOOR (Nov 30 2026; game/pov-request.ts): the floating
   *  POV button named this site's ground — rides into GroundView,
   *  which crosses into the survey stand through the command door. */
  povIntent?: number | null;
  /** The world this page stands on (the arrival ground's world
   *  abroad; absent = the home world). Stamped onto the visit at
   *  entry — THE SITE DOOR (Nov 14 2026): a refusal must be able
   *  to name the world that holds the occupying visit. */
  worldId?: string;
  onClose: () => void;
}) {
  const t = useT();
  const [benchOpen, setBenchOpen] = useState(true);
  const [onGround, setOnGround] = useState(true);
  const [downReport, setDownReport] = useState<GroundExitReport | null>(null);
  // A visit already open for THIS site (a crashed tab's return, the
  // drop-back-in) means we are already standing here — no new claim.
  const alreadyIn = state.siteVisit?.zoneId === zone.id;
  const [enterPhase, setEnterPhase] = useState<EnterPhase>(alreadyIn ? "in" : "entering");
  const [enterError, setEnterError] = useState<string | null>(null);
  const enterTried = useRef(false);

  registerSiteGroundZone(zone);
  const works = siteWorksOf(state, zone.id);
  const pool = works?.pool ?? null;
  const deposits = siteGroundDeposits(zone);
  const packState = turretPackStateOf(state);
  // The party's phase reads off the visit's own setup stamp (P10):
  // setup until the command post is raised, working after.
  const visit = state.siteVisit?.zoneId === zone.id ? state.siteVisit : null;
  const phase: "setup" | "working" = visit && now < visit.setupUntil ? "setup" : "working";
  const life = lifeFor(state.siteEcology, zone.id);
  const partyCount = life?.section?.workers.length ?? 0;
  const poolEmbers = pool ? sitePoolBalance(pool, "embers") : 0;
  const poolSupplies = pool ? sitePoolBalance(pool, "supplies") : 0;
  // THE MACHINES (Phase 2): the extractors standing on this ground,
  // their live states composed for the ground view (the hopper-full
  // and site-spent idles need the level + the ecology read the pure
  // status helper doesn't take).
  const extLevel = extractionLevel(state.techsResearched ?? []);
  const siteSpent = (life?.capacityLeft ?? 1) <= 0;
  const machines = (works?.extractors ?? []).map((ex) => {
    const base = works ? extractorStatus(ex, works, now, siteSpent) : "idle";
    const status = base === "working" && extractorHopperFull(ex, extLevel) ? "idle" : base;
    return { ex, status };
  });
  const groundMachines = machines.map(({ ex, status }) => ({ x: ex.x, z: ex.z, status }));
  const groundDeposits = deposits.map((d) => ({
    idx: d.idx,
    x: d.x,
    z: d.z,
    claimed: (works?.extractors ?? []).some((e) => e.depositIdx === d.idx),
  }));
  // THE BATTERY (Phase 3): the section's standing guns — the pack
  // machine's fielded records on this section's spots — their cap
  // off the site ladder, their ground positions off the deposits,
  // their per-fight feed read against the pool's supply stock.
  const defenseLevel = defenseSystemsLevelOf(state);
  const siteCap = siteTurretCapForLevel(defenseLevel);
  // The ladder's next GROWTH (the cap holds 3 across levels 0–1 —
  // the honest NOW→NEXT names the level where it actually rises).
  const siteNextGrowth = [1, 2, 3, 4, 5]
    .filter((l) => l > defenseLevel && siteTurretCapForLevel(l) > siteCap)
    .map((l) => ({ level: l, cap: siteTurretCapForLevel(l) }))[0] ?? null;
  const siteGuns = sectionTurretsOf(packState, zone.id);
  const groundTurrets = siteGuns.flatMap((gt) => {
    const di = sectionDepositOfSpot(gt.spotId);
    const dep = di !== null ? deposits[di] : null;
    return dep ? [{ x: dep.x, z: dep.z, kind: gt.kind, status: gt.status }] : [];
  });
  const sectionSpots = deposits.map((d) => ({
    spotId: sectionSpotId(zone.id, d.idx),
    label: t("site.battery.spotLabel", "The {kind} dig", { kind: t(`site.deposit.${d.kind}`, d.kind) }),
  }));
  const fightFeed = siteGuns
    .filter((g) => g.status === "live")
    .reduce((sum, g) => sum + turretFeedPerFight(g.kind), 0);
  // THE GARRISON (Phase 4): who stands here, who is flying, and what
  // home could send — the drop ship's whole read in one card.
  const garrison = works?.garrison ?? null;
  const garrisonByType = garrison ? countsByType(garrison.troops) : {};
  const garrisonHeadsNow = garrison ? totalHeads(garrison.troops) : 0;
  const homeByType = countsByType(state.troops?.home?.roster?.cohorts ?? []);
  const clockOf = (ms: number) => new Date(ms).toISOString().slice(11, 16);
  // THE LANDING TOAST: when a drop sets down while the commander
  // stands here (the garrison grows between syncs), the ground says
  // so — the arrival is a scene event, not a silent number change.
  const [dropToast, setDropToast] = useState<string | null>(null);
  const prevHeadsRef = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevHeadsRef.current;
    prevHeadsRef.current = garrisonHeadsNow;
    if (prev !== null && garrisonHeadsNow > prev) {
      setDropToast(
        t("site.garrison.landed", "The drop ship set down at the pickup point — {n} more troops stand on this site.", { n: garrisonHeadsNow - prev }),
      );
      const id = setTimeout(() => setDropToast(null), 8000);
      return () => clearTimeout(id);
    }
  }, [garrisonHeadsNow]);
  const [verbNote, setVerbNote] = useState<string | null>(null);
  const runVerb = (p: Promise<GameResult>, onOk?: () => void) => {
    void p.then((res) => {
      setVerbNote(res.ok ? null : res.error ?? null);
      if (res.ok) onOk?.();
    });
  };

  const doEnter = () => {
    if (!token) return;
    setEnterPhase("entering");
    setEnterError(null);
    void enterSiteFn({ data: { token, zoneId: zone.id, ...(worldId ? { worldId } : {}) } }).then((res: GameResult) => {
      if (res.ok) {
        setEnterPhase("in");
      } else {
        setEnterPhase("refused");
        setEnterError(res.error ?? "The way in was refused.");
      }
    });
  };

  useEffect(() => {
    if (enterTried.current) return;
    enterTried.current = true;
    if (!alreadyIn) doEnter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // THE LOADOUT RUN'S EAR (tutorial, Nov 12 2026): the lesson's road
  // step completes when the player STANDS on the site's ground — the
  // enter phase standing "in" is that truth, reported once per visit.
  const tutEnteredRef = useRef(false);
  useEffect(() => {
    if (enterPhase !== "in" || tutEnteredRef.current) return;
    tutEnteredRef.current = true;
    noteTutEvent({ name: "site", orderKind: "entered" });
  }, [enterPhase]);

  const doLeave = () => {
    if (token) void leaveSiteFn({ data: { token } });
  };

  // THE SITE DOOR (Nov 14 2026): a refusal that names an occupying
  // visit carries its own way back — the ledger of where the open
  // visit stands, and the GO door onto that ground. The door rides
  // the presence-return machinery: same world → the site ground's
  // own return (the Circuit host opens it, already standing in the
  // visit); another world → the arrival ground's return, with a
  // site-door intent left for the ArrivalPage to open this ground
  // on landing. A refusal over THIS site (the visit is the
  // player's own, here) offers the step back in instead — no new
  // claim is owed for a ground he never left.
  const openVisit = state.siteVisit ?? null;
  const occupying = enterPhase === "refused" && openVisit && openVisit.zoneId !== zone.id ? openVisit : null;
  const selfVisit = enterPhase === "refused" && openVisit?.zoneId === zone.id;
  const occupyingName = occupying ? visitSiteName(state, occupying) : "";
  const goToOccupying = () => {
    if (!occupying) return;
    sound.click();
    const w = occupying.worldId;
    // ORDER IS THE LAW HERE: close THIS page first, raise the
    // return second. The return store emits synchronously — the
    // host consuming the request opens the occupying ground DURING
    // the raise, and a close called after it would null the host's
    // fresh page in the same tick (the first proof drive's bare
    // Circuit map: the door opened and the close slammed it).
    onClose();
    if (w && w !== WORLD_CONFIG_PUBLIC.worldId) {
      requestSiteDoor(occupying.zoneId, w);
      requestReturnToAvatar(`xw:${w}`);
    } else {
      requestReturnToAvatar(siteGroundId(occupying.zoneId));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-surf-0 text-gray-200"
      data-testid="site-ground-page"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={() => {
            // NO DEATH-DODGE: while the hero stands on this ground,
            // the tap answers with the way home; off the ground (a
            // refused enter), it closes as it always did.
            if (enterPhase !== "in" || !requestDoorGuide()) onClose();
          }}
          aria-label={t("site.return", "Return to the Circuit")}
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-text-2 hover:bg-white/10"
          data-testid="site-ground-return"
        >
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">
            {t("site.returnShort", "Return to Circuit")}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">{zone.name}</h1>
          <p className="truncate text-sm leading-tight text-text-3" data-testid="site-tier-line">
            {t("site.tierLine", "Tier {tier} site", { tier: siteTier(zone.risk) })}
            {" — "}
            {t("site.sub", "One true section — worked in person, left by the pickup point")}
          </p>
        </div>
        <div className="flex-none text-right" data-testid="site-pool-chip">
          <p className="text-[11px] uppercase tracking-wider text-text-3">{t("site.pool.title", "Site pool")}</p>
          <p className="text-sm font-bold text-amber-200">
            <Bdi dir="ltr" className="num">{poolEmbers.toLocaleString()}</Bdi>{" "}
            {t("site.pool.embers", "embers banked")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBenchOpen((o) => !o)}
          className="flex h-11 flex-none items-center rounded-lg px-2 text-sm font-medium text-text-2 hover:bg-white/10"
          data-testid="site-bench-toggle"
        >
          {t("site.bench", "The bench")} {benchOpen ? "▾" : "▸"}
        </button>
      </header>

      {enterPhase === "refused" && (
        <div className="mx-3 mt-3 rounded-lg border border-red-500/50 bg-red-950/30 px-3 py-2" data-testid="site-enter-refused">
          <p className="text-[13px] font-medium text-red-200">{enterError}</p>
          {occupying && (
            <div className="mt-1.5 space-y-0.5 text-[13px] text-red-100" data-testid="site-refused-ledger">
              <p>{t("site.refused.openVisit", "Open visit: {site}", { site: occupyingName })}</p>
              {occupying.worldName && <p>{t("site.refused.world", "World: {world}", { world: occupying.worldName })}</p>}
              <p>{t("site.refused.visitOpenLine", "That visit is still open. Step out through its pickup point to close it.")}</p>
            </div>
          )}
          <div className="mt-2 flex gap-2">
            {occupying ? (
              <ActionButton size="sm" icon="send" label={t("site.refused.goDoor", "Go to {site}", { site: occupyingName })} onClick={goToOccupying} testid="site-enter-go-door" />
            ) : selfVisit ? (
              <ActionButton size="sm" icon="send" label={t("site.refused.stepBackIn", "Step back in")} onClick={() => setEnterPhase("in")} testid="site-enter-step-back-in" />
            ) : (
              <ActionButton size="sm" icon="send" label={t("site.enter.retry", "Try the way in again")} onClick={doEnter} testid="site-enter-retry" />
            )}
            <ActionButton size="sm" icon="x" label={t("site.enter.close", "Close")} onClick={onClose} testid="site-enter-close" />
          </div>
        </div>
      )}

      {benchOpen && enterPhase === "in" && (
        <div className="max-h-[46%] shrink-0 space-y-3 overflow-y-auto border-b border-line bg-surf-1 px-3 py-3" data-testid="site-bench">
          {/* THE PHASE — setup first (the P10 sequence): the section
              is being made ready; extraction drain cannot start until
              the phase reads WORKING. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("site.phase.title", "The work")}</h3>
            <p className="mt-1 text-[12px] text-text-2" data-testid="site-phase-line">
              {phase === "setup"
                ? t("site.phase.setup", "Setting up — the command post is going in. Extraction starts when the setup completes.")
                : t("site.phase.working", "Working — this section is set up and being worked.")}
              {" · "}
              {t("site.phase.party", "Parties on this ground: {n} of 5", { n: partyCount })}
            </p>
            <SiteStabilityRead state={state} zoneId={zone.id} className="mt-1" />
            {/* Phase 5: the ground's weather, read off the same
                richnessNow the quote, the spends and the machines
                read — one number everywhere. */}
            <p className="mt-1 text-[12px] text-white/60" data-testid="site-richness-line">
              {t("site.richness.line", "Richness ×{mult} — the cycle is {slope}", {
                mult: richnessNow(life, zone.id, now).toFixed(2),
                slope:
                  cycleSlope(zone.id, now) === "rising"
                    ? t("site.richness.rising", "rising")
                    : t("site.richness.falling", "falling"),
              })}
            </p>
            {(() => {
              const hz = siteHazardRead(state, zone);
              if (!hz.hazard) return null;
              return (
                <p
                  className={`mt-1 text-[12px] font-semibold ${hz.covered ? "text-emerald-300" : "text-red-300"}`}
                  data-testid="site-hazard-line"
                >
                  {hz.covered
                    ? t("site.hazard.covered", "☢ Deep radiation — covered by the {vehicle}'s rack: suits for the crew stand aboard.", { vehicle: hz.coveredBy ?? "" })
                    : t("site.hazard.uncovered", "☢ Deep radiation — no suited vehicle stands ready. Machines here wear twice as fast.")}
                </p>
              );
            })()}
          </div>

          {/* THE DEPOSITS — what stands in this ground, where. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("site.deposits.title", "Deposits in this section")}</h3>
            <ul className="mt-1 space-y-0.5" data-testid="site-deposit-list">
              {deposits.map((d) => (
                <li key={d.idx} className="flex items-baseline justify-between gap-2 text-[12px] text-text-2">
                  <span>
                    {t(`site.deposit.${d.kind}`, d.kind)}
                    {groundDeposits[d.idx]?.claimed && (
                      <span className="text-orange-200"> · {t("site.deposit.machined", "machine standing")}</span>
                    )}
                  </span>
                  <Bdi dir="ltr" className="num text-text-3">
                    {Math.round(d.x)}, {Math.round(d.z)}
                  </Bdi>
                </li>
              ))}
            </ul>
          </div>

          {/* THE MACHINES — the extractors standing on this ground.
              Planting happens on the ground itself (the plant offer
              at the deposit); everything else about a machine — its
              cells, its wear, its modifier line — is worked here at
              the bench while the visit stands. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("site.extractor.title", "Extractors")}</h3>
            {machines.length === 0 ? (
              <p className="mt-1 text-[12px] text-text-3" data-testid="site-extractor-none">
                {t("site.extractor.none", "No machines stand here yet — walk to a deposit and plant one.")}
              </p>
            ) : (
              <ul className="mt-1 space-y-2" data-testid="site-extractor-list">
                {machines.map(({ ex, status }) => {
                  const dep = deposits[ex.depositIdx];
                  const mod = extractorModifier(ex.modifier);
                  const chargeH = extractorChargeHoursLeft(ex, extLevel);
                  const hopperPct = Math.min(100, Math.round((ex.bufferUnits / extractorHopperUnits(extLevel)) * 100));
                  return (
                    <li key={ex.id} className="rounded-lg border border-line bg-surf-0 px-2 py-2" data-testid={`site-extractor-${ex.id}`}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[12px] font-semibold text-text-1">
                          {t("site.extractor.batteries", "Extractor — batteries {n}", { n: ex.cells })}
                        </span>
                        <span className={`text-[11px] font-bold ${status === "working" ? "text-emerald-300" : status === "starved" || status === "seized" ? "text-red-300" : "text-amber-200"}`}>
                          {status === "working"
                            ? t("site.extractor.stWorking", "Working")
                            : status === "starved"
                              ? t("site.extractor.stStarved", "Starved — no charge")
                              : status === "seized"
                                ? t("site.extractor.stSeized", "Seized — full wear")
                                : t("site.extractor.stIdle", "Idle")}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-text-2">
                        {t("site.extractor.onDeposit", "On the {kind} deposit", { kind: dep ? t(`site.deposit.${dep.kind}`, dep.kind) : "" })}
                        {" · "}
                        {t("site.extractor.charge", "Charge {h} h", { h: Math.floor(chargeH) })}
                        {" · "}
                        {t("site.extractor.wear", "Wear {n}%", { n: Math.round(ex.wear) })}
                        {" · "}
                        {t("site.extractor.hopper", "Hopper {n}%", { n: hopperPct })}
                        {mod && <>{" · "}{mod.name}</>}
                      </p>
                      {Object.entries(ex.buffer).filter(([, v]) => (v ?? 0) > 0).length > 0 && (
                        <p className="text-[12px] text-text-3">
                          {t("site.extractor.bufferLine", "In the hopper: {list} — it banks to the pool when you work the site.", {
                            list: Object.entries(ex.buffer)
                              .filter(([, v]) => (v ?? 0) > 0)
                              .map(([k, v]) => `${Math.floor(v ?? 0)} ${t(`site.deposit.${k}`, k)}`)
                              .join(" · "),
                          })}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <ActionButton
                          size="sm" icon="fuel"
                          label={t("site.extractor.loadOne", "Seat a pack")}
                          sub={t("site.extractor.loadSub", "Battery packs in stores: {n}", { n: Math.floor(state.resources.battery) })}
                          onClick={() => token && runVerb(siteLoadExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id, count: 1 } }))}
                          testid={`site-extractor-load-one-${ex.id}`}
                        />
                        <ActionButton
                          size="sm" icon="fuel"
                          label={t("site.extractor.loadFill", "Fill the rack")}
                          onClick={() => token && runVerb(siteLoadExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id, count: EXTRACTOR_RACK_CELLS } }))}
                          testid={`site-extractor-load-fill-${ex.id}`}
                        />
                        {ex.wear > 0 && ex.wear < 100 && (
                          <ActionButton
                            size="sm" icon="gear"
                            label={t("site.extractor.serviceRoutine", "Service — mechanic pack")}
                            sub={t("site.extractor.serviceRoutineSub", "Packs held: {n}", { n: Math.floor((state.resources as unknown as Record<string, number>).mechkit ?? 0) })}
                            onClick={() => token && runVerb(siteServiceExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id, grade: "routine" } }))}
                            testid={`site-extractor-service-routine-${ex.id}`}
                          />
                        )}
                        {ex.wear >= 100 && (
                          <ActionButton
                            size="sm" icon="gear"
                            label={t("site.extractor.serviceMajor", "Repair — advanced pack")}
                            sub={t("site.extractor.serviceMajorSub", "Advanced packs held: {n}", { n: Math.floor((state.resources as unknown as Record<string, number>).skmech ?? 0) })}
                            onClick={() => token && runVerb(siteServiceExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id, grade: "major" } }))}
                            testid={`site-extractor-service-major-${ex.id}`}
                          />
                        )}
                        <ActionButton
                          size="sm" icon="x"
                          label={t("site.extractor.uproot", "Pick it up")}
                          onClick={() => token && runVerb(siteUprootExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id } }))}
                          testid={`site-extractor-uproot-${ex.id}`}
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-text-3">{t("site.extractor.modLine", "Modifier line:")}</span>
                        <button
                          type="button"
                          data-testid={`site-extractor-mod-none-${ex.id}`}
                          onClick={() => token && runVerb(siteFitExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id, modifierId: null } }))}
                          className={`min-h-[36px] rounded-md border px-2 text-[11px] ${ex.modifier === null ? "border-orange-300/70 text-orange-100" : "border-line text-text-2"}`}
                        >
                          {t("site.extractor.modNone", "None")}
                        </button>
                        {EXTRACTOR_MODIFIERS.map((m) => {
                          // Modifier parts are ITEMS now (Nov 21 2026):
                          // the button stands either way (Button Law);
                          // its label carries the hold count, and a
                          // partless tap is answered by the verb's own
                          // plain line below.
                          const held = looseParts(state).filter(
                            (p) => p.lines.length === 1 && p.lines[0] === m.id,
                          ).length;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              title={held > 0 || ex.modifier === m.id ? m.blurb : t("site.extractor.modFromSalvage", "{blurb} No part in the hold — parts come from salvage.", { blurb: m.blurb })}
                              data-testid={`site-extractor-mod-${m.id}-${ex.id}`}
                              onClick={() => token && runVerb(siteFitExtractorFn({ data: { token, zoneId: zone.id, extractorId: ex.id, modifierId: m.id } }))}
                              className={`min-h-[36px] rounded-md border px-2 text-[11px] ${ex.modifier === m.id ? "border-orange-300/70 text-orange-100" : "border-line text-text-2"}`}
                            >
                              {m.name}
                              {held > 0 ? ` · ${held}` : ""}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {verbNote && (
              <p className="mt-1 text-[12px] font-medium text-red-300" data-testid="site-verb-note">{verbNote}</p>
            )}
          </div>

          {/* THE BATTERY (Phase 3) — the guns standing on this
              section: the ladder read, each gun's state, and the
              feed truth (the pool pays per fight; a dry pool is a
              silent battery, named before it happens). */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("site.battery.title", "Site battery")}</h3>
            <p className="mt-1 text-[12px] text-text-2" data-testid="site-battery-line">
              {t("site.battery.count", "{standing} of {cap} guns stand here", { standing: siteGuns.length, cap: siteCap })}
              {" · "}
              {siteNextGrowth
                ? t("site.battery.next", "Defense Systems {level} fields {next}", { level: siteNextGrowth.level, next: siteNextGrowth.cap })
                : t("site.battery.top", "the ladder's top")}
            </p>
            {siteGuns.length > 0 ? (
              <ul className="mt-1 space-y-0.5" data-testid="site-battery-list">
                {siteGuns.map((g) => {
                  const di = sectionDepositOfSpot(g.spotId);
                  const dep = di !== null ? deposits[di] : null;
                  return (
                    <li key={g.id} className="flex items-baseline justify-between gap-2 text-[12px] text-text-2">
                      <span>
                        {TURRETS[g.kind as keyof typeof TURRETS]?.name ?? g.kind}
                        {dep ? ` · ${t(`site.deposit.${dep.kind}`, dep.kind)}` : ""}
                      </span>
                      <span className={g.status === "live" ? "font-semibold text-emerald-300" : "text-text-3"}>
                        {g.status === "live"
                          ? t("site.battery.live", "Live")
                          : g.status === "building"
                            ? t("site.battery.building", "Standing up…")
                            : t("site.battery.wrecked", "Wrecked")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1 text-[12px] text-text-3">
                {t("site.battery.none", "No guns stand here yet — plant packs from the Build panel on the ground, or here at the bench; both chairs are the same verb.")}
              </p>
            )}
            {siteGuns.length > 0 && (
              <p className="mt-1 text-[12px] text-text-2" data-testid="site-battery-feed">
                {t("site.battery.feed", "Feed: a fight costs {cost} supplies from this pool — {stock} stocked", { cost: fightFeed, stock: Math.floor(poolSupplies) })}
                {fightFeed > 0 && poolSupplies < fightFeed ? (
                  <span className="font-semibold text-red-300"> · {t("site.battery.dry", "the battery would stand silent — stock the pool")}</span>
                ) : null}
              </p>
            )}
          </div>

          {/* THE GARRISON (Phase 4) — the drop ship's card: who
              stands here, who is flying either way, and the two
              orders (send / recall) in NEED-HAVE words. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("site.garrison.title", "The garrison")}</h3>
            <p className="mt-1 text-[12px] text-text-2" data-testid="site-garrison-line">
              {garrisonHeadsNow > 0
                ? t("site.garrison.standing", "{n} troops stand on this site", { n: garrisonHeadsNow })
                : t("site.garrison.empty", "No troops stand here — the site holds by your party and its guns alone.")}
            </p>
            {garrison && TROOP_TYPES.filter((ty) => (garrisonByType[ty] ?? 0) > 0).map((ty) => (
              <div key={ty} className="mt-1 flex items-center gap-2 text-[12px] text-text-2">
                <span className="min-w-0 flex-1">
                  {t(`site.garrison.type.${ty}`, ty)} · {garrisonByType[ty]}
                </span>
                <button type="button" data-testid={`site-garrison-recall-${ty}`}
                  onClick={() => { if (token) runVerb(siteRecallTroopsFn({ data: { token, zoneId: zone.id, troops: [{ type: ty, count: Math.min(5, garrisonByType[ty] ?? 0) }] } })); }}
                  className="flex min-h-[44px] items-center rounded-lg border border-white/25 bg-black/40 px-2.5 font-semibold text-white">
                  {t("site.garrison.recallSome", "Recall 5")}
                </button>
                <button type="button" data-testid={`site-garrison-recallall-${ty}`}
                  onClick={() => { if (token) runVerb(siteRecallTroopsFn({ data: { token, zoneId: zone.id, troops: [{ type: ty, count: garrisonByType[ty] ?? 0 }] } })); }}
                  className="flex min-h-[44px] items-center rounded-lg border border-white/25 bg-black/40 px-2.5 font-semibold text-white">
                  {t("site.garrison.recallAll", "Recall all")}
                </button>
              </div>
            ))}
            {garrison?.inbound && (
              <p className="mt-1 text-[12px] font-semibold text-sky-300" data-testid="site-garrison-inbound">
                {t("site.garrison.inbound", "Drop ship inbound — {n} troops, lands {clock} UTC", { n: totalHeads(garrison.inbound.cohorts), clock: clockOf(garrison.inbound.arrivesAt) })}
              </p>
            )}
            {garrison?.outbound && (
              <p className="mt-1 text-[12px] font-semibold text-sky-300" data-testid="site-garrison-outbound">
                {t("site.garrison.outbound", "Lifting home — {n} troops, back {clock} UTC", { n: totalHeads(garrison.outbound.cohorts), clock: clockOf(garrison.outbound.arrivesAt) })}
              </p>
            )}
            <div className="mt-1.5">
              {/* EVERY kind stands as a send row (FORMATION-LOAD FIX,
                  Nov 24 2026): kinds with none at home read "home
                  holds 0" with dead buttons — never silently absent. */}
              {TROOP_TYPES.map((ty) => (
                <div key={ty} className={`mt-1 flex items-center gap-2 text-[12px] text-text-2 ${(homeByType[ty] ?? 0) > 0 ? "" : "opacity-50"}`}>
                  <span className="min-w-0 flex-1">
                    {t(`site.garrison.type.${ty}`, ty)} · {t("site.garrison.atHome", "home holds {n}", { n: homeByType[ty] ?? 0 })}
                  </span>
                  <button type="button" data-testid={`site-garrison-send-${ty}`} disabled={(homeByType[ty] ?? 0) <= 0}
                    onClick={() => { if (token) runVerb(siteDropTroopsFn({ data: { token, zoneId: zone.id, troops: [{ type: ty, count: Math.min(5, homeByType[ty] ?? 0) }] } })); }}
                    className="flex min-h-[44px] items-center rounded-lg border border-orange-300/40 bg-orange-900/50 px-2.5 font-semibold text-orange-50">
                    {t("site.garrison.sendSome", "Send 5")}
                  </button>
                  <button type="button" data-testid={`site-garrison-sendall-${ty}`} disabled={(homeByType[ty] ?? 0) <= 0}
                    onClick={() => { if (token) runVerb(siteDropTroopsFn({ data: { token, zoneId: zone.id, troops: [{ type: ty, count: homeByType[ty] ?? 0 }] } })); }}
                    className="flex min-h-[44px] items-center rounded-lg border border-orange-300/40 bg-orange-900/50 px-2.5 font-semibold text-orange-50">
                    {t("site.garrison.sendAll", "Send all")}
                  </button>
                </div>
              ))}
              {TROOP_TYPES.every((ty) => (homeByType[ty] ?? 0) === 0) && (
                <p className="text-[12px] text-text-3">{t("site.garrison.noneHome", "Home holds no troops to send — muster at the Barracks first.")}</p>
              )}
            </div>
          </div>

          {/* THE POOL — the place's own stores, every flow a line. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("site.pool.title", "Site pool")}</h3>
            {pool && Object.keys(pool.balances).length > 0 ? (
              <ul className="mt-1 space-y-0.5" data-testid="site-pool-balances">
                {Object.entries(pool.balances)
                  .filter(([, v]) => v > 0)
                  .map(([kind, v]) => (
                    <li key={kind} className="flex items-baseline justify-between gap-2 text-[12px] text-text-2">
                      <span>{t(`site.deposit.${kind}`, kind)}</span>
                      <Bdi dir="ltr" className="num font-semibold text-amber-200">{Math.floor(v).toLocaleString()}</Bdi>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-1 text-[12px] text-text-3">
                {t("site.pool.empty", "Nothing banked here yet — extraction lands in this pool first.")}
              </p>
            )}
            {pool && pool.ledger.length > 0 && (
              <ul className="mt-1 space-y-0.5" data-testid="site-pool-ledger">
                {[...pool.ledger].slice(-8).reverse().map((l, i) => (
                  <li key={`${l.at}-${i}`} className="flex items-baseline justify-between gap-2 text-[12px] text-text-2">
                    <span>
                      {l.reason === "extraction"
                        ? t("site.pool.lineExtraction", "Extraction")
                        : l.reason === "haul"
                          ? t("site.pool.lineHaul", "Hauled home")
                          : l.reason === "stock"
                            ? t("site.pool.lineStock", "Stocked from home")
                            : l.reason === "feed"
                              ? t("site.pool.lineFeed", "Turret feed — {gun}", { gun: l.gun ?? "" })
                              : t("site.pool.lineService", "Servicing")}{" "}
                      <span className="text-text-3">{fmtTime(l.at)}</span>
                    </span>
                    <Bdi dir="ltr" className={`num font-semibold ${l.delta >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                      {l.delta >= 0 ? "+" : ""}{l.delta.toLocaleString()}
                    </Bdi>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <ActionButton
                size="sm"
                icon="send"
                label={t("site.pool.stock", "Stock 100 supplies")}
                sub={t("site.pool.stockSub", "Feed stock for this site's guns, from home stores ({have} held).", { have: Math.floor(state.resources.supplies).toLocaleString() })}
                onClick={() => token && void siteStockPoolFn({ data: { token, zoneId: zone.id, qty: 100 } })}
                testid="site-pool-stock"
              />
              <ActionButton
                size="sm"
                icon="crate"
                label={t("site.pool.haul", "Haul the pool home")}
                sub={t("site.pool.haulSub", "Everything banked here rides home to the colony's stores.")}
                onClick={() => token && void siteHaulPoolFn({ data: { token, zoneId: zone.id } })}
                testid="site-pool-haul"
              />
            </div>
            <p className="mt-1 text-[12px] text-text-3">
              {t("site.pool.feedNote", "Feed stock here: {n} supplies — this site's guns eat from this pool.", { n: poolSupplies.toLocaleString() })}
            </p>
          </div>
        </div>
      )}
      {/* THE LANDING TOAST — a drop setting down is a scene event. */}
      {dropToast && (
        <div className="pointer-events-none absolute inset-x-0 top-[120px] z-[75] flex justify-center px-4">
          <p className="rounded-xl border border-sky-300/40 bg-sky-950/85 px-3.5 py-2 text-center text-[13px] font-semibold text-sky-100" data-testid="site-drop-toast">
            🚁 {dropToast}
          </p>
        </div>
      )}
      {/* THE GROUND — the same engine as every beachhead. THE
          SCENE IS PRIMARY (Window Law corollary, Nov 13–14 2026):
          a tap on the ground folds the bench — the bench standing
          open over the scene ate the player's movement on Nov 13
          until he closed it by hand; now the first touch on the
          scene itself puts the scene back in charge. */}
      <div
        className="relative min-h-0 flex-1"
        onPointerDownCapture={() => { if (benchOpen) setBenchOpen(false); }}
      >
        {enterPhase === "in" && onGround ? (
          <GroundView
            battlesLive={liveFights(state)}
            ralliesLive={standingRallyCount(state)}
            rallyCalling={rallyBeingCalled(state, Date.now())}
            beachhead={siteBeachheadRecord(zone)}
            viewerColonyId={state.gameId ?? ""}
            heroId={null}
            homeSupplies={state.resources.supplies}
              machineRace={state.race ?? null}
            packState={packState}
            defenseLevel={defenseSystemsLevelOf(state)}
            siteExtractors={groundMachines}
            siteDeposits={groundDeposits}
            sectionSpots={sectionSpots}
            siteTurrets={groundTurrets}
            onDeploySectionPack={(kind, spotId) => {
              if (!token) return;
              const depositIdx = sectionDepositOfSpot(spotId);
              if (depositIdx === null) return;
              // The school hears a fielded turret too (tutorial, Nov
              // 12 2026) — ungated in the Loadout Run, kept for the
              // future mastery lesson that gates on it.
              runVerb(siteDeployTurretFn({ data: { token, zoneId: zone.id, depositIdx, kind } }), () =>
                noteTutEvent({ name: "plant", orderKind: "turret" }),
              );
            }}
            onPlantExtractor={(depositIdx, x, z) => {
              if (!token) return;
              // THE LOADOUT RUN'S EAR (tutorial, Nov 12 2026): the
              // lesson's plant step completes on the server verb's
              // own ok — the pack spent, the machine standing.
              runVerb(sitePlantExtractorFn({ data: { token, zoneId: zone.id, depositIdx, x, z } }), () =>
                noteTutEvent({ name: "plant", orderKind: "extractor" }),
              );
            }}
            onDismantlePack={(turretId) => {
              if (!token) return;
              void turretPackDismantleFn({ data: { token, turretId } });
            }}
            bannerArt={equippedCosmeticArt(state.entitlements, "banner")}
            trimId={state.entitlements.equips.vehicleTrim ?? null}
            stagingPosts={stagingPostsOnGround(stagingPostStateOf(state), siteBeachheadRecord(zone).id)}
            onPlantStagingPost={(x, z) => {
              if (!token) return;
              runVerb(stagingPostPlantFn({ data: { token, groundId: siteBeachheadRecord(zone).id, x, z } }));
            }}
            onStockStagingPost={(postId, amount) => {
              if (!token) return;
              runVerb(stagingPostStockFn({ data: { token, postId, amount } }));
            }}
            onStrikeStagingPost={(postId) => {
              if (!token) return;
              runVerb(stagingPostStrikeFn({ data: { token, postId } }));
            }}
            onStockSupplyTurret={(turretId, amount) => {
              if (!token) return;
              runVerb(turretPackStockFn({ data: { token, turretId, amount } }));
            }}
            onSupplyFeedDry={(turretId) => {
              if (!token) return;
              supplyTurretDryFn({ data: { token, turretId } }).catch(() => {});
            }}
            onPresenceStand={(stand) => {
              // PRESENCE (Nov 9 2026): the stand's heartbeat home —
              // fire and forget, like every ground heartbeat.
              if (!token) return;
              presenceStandFn({ data: { token, stand } }).catch(() => {});
            }}
            enableVehicles
            vehicleFits={state}
            modifierParts={state.modifiers?.parts}
            vehicleMachines={state.vehicleMachines ?? null}
            onVehicleMachines={(machines) => {
              // THE MACHINE HEARTBEAT, same discipline as every
              // ground: fire and forget. (FREE-TRAVEL LAW, Nov 20
              // 2026: his machines stand on site grounds too, where
              // they were left — the record is per-ground.)
              if (!token) return;
              vehicleMachinesSyncFn({ data: { token, machines } }).catch(() => {});
            }}
            onPilotXp={(heroId, awards, downs) => {
              // THE PILOT-XP HEARTBEAT (mirrors the beachhead's
              // Nov 9 wiring): without this channel, flight deeds
              // judged on a site ground die inside the view.
              if (!token) return;
              awardPilotXpFn({ data: { token, heroId, awards, ...(downs && downs.length ? { downs } : {}) } }).catch(() => {});
            }}
            pilotLevel={pilotLevelOf(state, "")}
            hasShip={(state.worldMap?.shipyard?.ships.length ?? 0) > 0}
            shipArt={(() => {
              const s = state.worldMap?.shipyard?.ships[0];
              const race = state.race;
              if (!s || !race) return null;
              return landedShipArt(s.class, race) ?? shipArtUrl(race, s.class);
            })()}
            shipLabel={(() => {
              const s = state.worldMap?.shipyard?.ships[0];
              const race = state.race;
              return s && race ? shipName(race, s.class) : undefined;
            })()}
            shipClass={state.worldMap?.shipyard?.ships[0]?.class}
            buggyAboardShip={state.recovery?.buggyAboardShip != null}
            onRecoveryVerb={async (verb) => {
              if (!token) return null;
              try {
                const r = await recoveryVerbFn({ data: { token, verb } });
                return { ok: !!r?.ok, error: r?.error };
              } catch {
                return null;
              }
            }}
            onVehicleDeployPack={(kind, x, z) => {
              // The buggy drops the pack where it stands; on a site
              // the stands are the deposits — the nearest one takes
              // it, through the site's own deploy verb.
              if (!token) return;
              let best: number | null = null;
              let bestD = Infinity;
              for (const d of deposits) {
                const dd = Math.hypot(d.x - x, d.z - z);
                if (dd < bestD) { bestD = dd; best = d.idx; }
              }
              if (best === null) return;
              runVerb(siteDeployTurretFn({ data: { token, zoneId: zone.id, depositIdx: best, kind } }));
            }}
            waypoints={state.waypoints?.[siteBeachheadRecord(zone).id] ?? null}
            homeWaypoint={homeWaypointRead(state, siteBeachheadRecord(zone).id)}
            onWaypoints={(book) => {
              // WAYPOINTS (Nov 9 2026): the book's way home —
              // fire and forget, like every ground heartbeat.
              if (!token) return;
              waypointsSyncFn({ data: { token, groundId: siteBeachheadRecord(zone).id, book } }).catch(() => {});
            }}
            resumePose={
              state.presence?.stand && state.presence.stand.groundId === siteBeachheadRecord(zone).id
                ? { x: state.presence.stand.x, z: state.presence.stand.z, yaw: state.presence.stand.yaw, pitch: 0 }
                : null
            }
            boardIntent={boardIntent ?? null}
            onBoardIntentSettled={onBoardIntentSettled}
            povIntent={povIntent ?? null}
            onExit={(report) => {
              setOnGround(false);
              doLeave();
              if (report?.kind === "down") {
                setDownReport(report);
                // RECOVERY (Nov 9 2026): extraction + the spill,
                // reported as the fall lands (game/recovery.ts).
                if (token && report.fall) {
                  recoveryVerbFn({ data: { token, verb: "fell", groundId: siteBeachheadRecord(zone).id, x: report.fall.x, z: report.fall.z } }).catch(() => {});
                }
              } else {
                onClose();
              }
            }}
          />
        ) : enterPhase === "entering" ? (
          <p className="p-4 text-sm text-text-2" data-testid="site-entering">
            {t("site.entering", "Stepping onto the section…")}
          </p>
        ) : enterPhase === "refused" ? (
          /* THE REFUSED PAGE RENDERS THE SITE (THE SITE DOOR,
             Nov 14 2026): the ground he asked for, read as a sheet —
             its name, its tier, what it is, what stands in it —
             never the empty black page of exhibit 1381. Read-only:
             the visit verbs belong to the visit, and this page
             holds none. */
          <div className="h-full overflow-y-auto px-3 py-3" data-testid="site-refused-card">
            <h2 className="text-base font-semibold text-text-1">{zone.name}</h2>
            <p className="mt-0.5 text-sm text-text-3">
              {t("site.tierLine", "Tier {tier} site", { tier: siteTier(zone.risk) })}
              {" — "}
              {t("site.sub", "One true section — worked in person, left by the pickup point")}
            </p>
            {zone.flavor && <p className="mt-2 text-[13px] leading-snug text-text-2">{zone.flavor}</p>}
            <h3 className="mt-3 text-[13px] font-semibold text-text-1">{t("site.deposits.title", "Deposits in this section")}</h3>
            <ul className="mt-1 space-y-0.5" data-testid="site-refused-deposits">
              {deposits.map((d) => (
                <li key={d.idx} className="flex items-baseline justify-between gap-2 text-[12px] text-text-2">
                  <span>{t(`site.deposit.${d.kind}`, d.kind)}</span>
                  <Bdi dir="ltr" className="num text-text-3">
                    {Math.round(d.x)}, {Math.round(d.z)}
                  </Bdi>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-text-2" data-testid="site-refused-standing">
              {t("site.refused.standingHere", "Standing here: {extractors} extractors · {troops} troops · {embers} embers banked in the pool", {
                extractors: works?.extractors.length ?? 0,
                troops: garrisonHeadsNow,
                embers: Math.floor(poolEmbers).toLocaleString(),
              })}
            </p>
          </div>
        ) : null}
      </div>

      {/* THE DOWN-REPORT — page-top anchored (the sub-colony host's
          proven placement: the bench pushes the ground slot into the
          shell's FAB band). Drop-back-in is a FRESH enter — the Fall
          released the seat. */}
      {!onGround && downReport?.kind === "down" && (
        <div
          data-testid="site-down-report"
          className="absolute left-1/2 top-[68px] z-40 w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-red-300/50 bg-[#170b0b]/92 p-4 shadow-2xl backdrop-blur-sm"
        >
          <div className="text-base font-bold text-red-100">
            {t("ground.report.downTitle", "Your hero is down")}
          </div>
          <p className="mt-1 text-sm leading-snug text-white/85">
            {t(
              "ground.report.downLine",
              "He fell on the ground where he stood. Extraction is rolling — his own heroes go for him, and his machine comes home with him. His cargo lies where he fell, in the open. You are at the Helm; the fight he was in is over. For now: drop back in.",
            )}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              data-testid="site-drop-back-in"
              onClick={() => {
                sound.click();
                setDownReport(null);
                enterTried.current = false;
                setOnGround(true);
                doEnter();
              }}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-amber-300/40 bg-black/70 px-3 text-sm font-bold text-amber-100"
            >
              {t("ground.report.dropIn", "Drop back in")}
            </button>
            <button
              type="button"
              data-testid="site-down-dismiss"
              aria-label={t("sheet.close", "Close")}
              onClick={() => {
                sound.click();
                setDownReport(null);
                onClose();
              }}
              className="flex min-h-[48px] w-[48px] items-center justify-center rounded-lg border border-white/25 bg-black/65 text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}
      {/* the nav-band spacer (the sub-colony host's pattern) */}
      <div
        aria-hidden="true"
        className="shrink-0"
        style={{ height: "calc(var(--spacing-nav) + env(safe-area-inset-bottom))" }}
      />
    </div>
  );
}
