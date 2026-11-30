// BATTLES TAB — the live battle view (battle-side-rvr-spec.md §15.4, B2
// ratified 2026-09-12). The strategic tool: every battle your colony is in,
// its committed composition (hero squad by name, weapon families/tiers, troop
// counts, FOB stage), casualties ticking per resolution interval, the shifting
// line, and the after-action report ledger that closes the loop (§15.6).
//
// DECISION-CAPABLE over the existing 4 s poll: this component renders
// `state.battles` / `state.battleReports` plus a client-side `now` clock, derives
// EVERY live number (elapsed/ETA, chip, ticks, line) through the SAME pure
// functions the server resolves with (battle-engine battleMoment/…), and posts
// mid-battle orders through battleIssueFn / battleRespondFn (game/api.ts).
// All gating math lives in game/battle-decisions.ts (pure, harness-tested) —
// this file only renders rows and posts payloads, never server internals.
//
// The designer polishes the visuals later (visual-pass-1-style brief); this is
// the clean minimal shell with the design-system tokens.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { GameState } from "../game/types";
import type { Battle, BattleReport, BattleSide, CommittedForce, ManeuverVector } from "../game/war/war-types";
import { BATTLES_CONFIG } from "../game/war/war-types";
import { battleMoment, battleEndAt } from "../game/war/battle-engine";
import { warBoardPostings } from "../game/war/war-board";
import { WarBoard } from "./WarBoard";
import BattleReplay from "./BattleReplay";
import type { BattleReportOrigin } from "../game/battle-report-link";
import BattleReportDoor from "./BattleReportDoor";
import BattleReportBattleView from "./BattleReportBattleView";
import { BattleScene } from "./BattleScene/BattleScene";
import { BattleSceneFullscreen } from "./BattleScene/BattleSceneFullscreen";
import { buildDemoScene, sceneFromBattle } from "../game/war/battle-scene-model";
import { crewFromHeroes } from "../game/war/battle-scene-ui-store";
import { escortHelmView } from "../game/escort";
import { squadModifierTable } from "../game/modifiers";
import { buildCommsHost } from "./comms-host";
import type { SceneBattle } from "../game/war/battle-scene-model";
import { availableWeight } from "../game/war/troops";
import { afterActionReportsOf, type AfterActionReport } from "../game/after-action";
import { battleIssueFn, battleRespondFn, battleScreenFn, reinforcementBinFn } from "../game/api";
import { binSupplyFor, sanitizeReinforcementBin } from "../game/war/reinforcement-bin";
import type { GameResult } from "../game/api";
import {
  aidMarchLineT,
  aidRowLabelT,
  answerableAidCalls,
  battleWindowTitleT,
  clientReserves,
  clockAnnounceTextT,
  confirmButtonAriaLabelT,
  confirmButtonLabelT,
  confirmCancelAriaLabelT,
  confirmGroupLabelT,
  confirmReducer,
  confirmSentenceT,
  decidedSummaryT,
  decisionActionHintT,
  decisionActionLabelT,
  decisionRows,
  fmtClock,
  issuePayload,
  lineAriaLabelT,
  lineLabelT,
  nextClockAnnouncement,
  orderBusyLabelT,
  orderEffectLineT,
  orderNoticeTextT,
  orderReasonT,
  ourSide,
  plainDecisionErrorT,
  quietStateTextT,
  reserveLineT,
  respondPayload,
  windowClockLabelT,
} from "../game/battle-decisions";
import type { ConfirmState, IssueAction, OrderLinePart } from "../game/battle-decisions";
import { familyFor, familyText } from "../game/armory";
import { Icon } from "./icons";
import type { IconName } from "./icons";
import { useT } from "./i18n/I18n";
import TutorialCueLayer from "./TutorialCueLayer";
import AlliancePanel from "./AlliancePanel";
import { beachheadSummary, type ControllerRef } from "../game/war/beachheads";
import { ArenaModeBanner } from "./ArenaPanel";
import {
  TUTORIAL_CONFIG,
  activeCue,
  advanceTutorial,
  decodeTutorialPrefs,
  encodeTutorialPrefs,
  freshTutorialState,
  freshWatch,
  observeBattle,
  replayTutorial,
  setSuppressed,
  stepTutorial,
} from "../game/war/tutorial-cues";
import type {
  BattleWatch,
  TutorialAction,
  TutorialCue,
  TutorialEvent,
  TutorialPrefs,
  TutorialState,
  UiTarget,
} from "../game/war/tutorial-cues";
import { voiceEngine } from "../game/voice/voice-engine";
import {
  battleEntryServerSnapshot,
  battleEntrySnapshot,
  clearBattleEntry,
  subscribeBattleEntry,
} from "../game/battle-entry";
import { dismissTutorialOffer, startTutorialAct, useTutorial } from "../game/tutorial/ui-store";
import { isActComplete } from "../game/tutorial/framework";
import { BATTLE_ACT as BATTLE_TUT_ACT } from "../game/tutorial/acts";
import { Link } from "@tanstack/react-router";

const CHIP_META: Record<string, { label: string; cls: string }> = {
  stalemate: { label: "Stalemate", cls: "bg-sky-400/15 text-sky-200 border-sky-400/30" },
  pressing: { label: "Pressing", cls: "bg-ember/15 text-ember-soft border-ember/30" },
  "rout-risk": { label: "Rout risk", cls: "bg-danger/15 text-danger-soft border-danger/30" },
};
/** The i18n key for a chip id (the map above keeps the English fallback). */
const CHIP_KEY: Record<string, string> = {
  stalemate: "battles.chipStalemate",
  pressing: "battles.chipPressing",
  "rout-risk": "battles.chipRoutRisk",
};

// The panel's clock format lives in game/battle-decisions.ts (fmtClock) so the
// view and the harness read the same string — imported above.

// ============================================================================
// ACT I GUIDED TUTORIAL — the narration layer (The Fall Step 3 slice 2,
// opening-prologue-spec §12). It OBSERVES the battle and the decision seam and
// narrates; it never issues, gates or alters an order.
//
// The event log comes from two places and nowhere else:
//   • `observeBattle` reads the public entity every render (battle start,
//     time-in-battle marks, windows opening, the chip turning, the resolution);
//   • the decision panel's own `onDecision` seam contributes the player's
//     orders AFTER a successful post.
// Both are folded through the pure machine in game/war/tutorial-cues.ts, which
// owns the cue script, the progressive-scaffolding tiers (§12.1) and the
// skip/step/replay controls (§12.4).
// ============================================================================
interface TutorialRun {
  state: TutorialState;
  watch: BattleWatch;
  events: TutorialEvent[];
}

function loadTutorialPrefs(): TutorialPrefs {
  try {
    return decodeTutorialPrefs(localStorage.getItem(TUTORIAL_CONFIG.storageKeys.prefs));
  } catch {
    return { suppressed: false, battlesSeen: 0 };
  }
}

function saveTutorialPrefs(prefs: TutorialPrefs): void {
  try {
    localStorage.setItem(TUTORIAL_CONFIG.storageKeys.prefs, encodeTutorialPrefs(prefs));
  } catch {
    /* a player with storage blocked just gets the guidance afresh next visit */
  }
}

function useBattleTutorial(battle: Battle | null, side: BattleSide | null, now: number, enabled: boolean) {
  const prefs = useRef<TutorialPrefs | null>(null);
  if (prefs.current === null) prefs.current = loadTutorialPrefs();
  const run = useRef<TutorialRun | null>(null);
  if (run.current === null) {
    run.current = {
      state: freshTutorialState(prefs.current.battlesSeen, prefs.current.suppressed),
      watch: freshWatch(),
      events: [],
    };
  }
  const [, bump] = useState(0);
  const rerender = useCallback(() => bump((n) => n + 1), []);

  // Observe the live battle. Idempotent: a poll that shows nothing new leaves
  // the run untouched and never re-renders.
  useEffect(() => {
    if (!enabled || !battle) return;
    const current = run.current as TutorialRun;
    const { watch, events } = observeBattle({ ...current.watch, side: side ?? current.watch.side }, battle, now);
    if (events.length === 0) {
      if (watch !== current.watch) run.current = { ...current, watch };
      return;
    }
    const state = advanceTutorial(current.state, events);
    run.current = { ...current, watch, events: [...current.events, ...events], state };
    saveTutorialPrefs({ suppressed: state.suppressed, battlesSeen: state.battlesSeen });
    rerender();
  });

  /** The decision seam's event, verbatim — this layer only listens to it. */
  const onDecision = useCallback(
    (d: { battleId: string; side: BattleSide; windowId: string; action: string }) => {
      if (!enabled || !battle || d.battleId !== battle.id) return;
      const current = run.current as TutorialRun;
      const ev: TutorialEvent = {
        kind: "decision",
        battleId: d.battleId,
        windowId: d.windowId,
        action: d.action as TutorialAction,
        at: Date.now(),
      };
      const state = advanceTutorial(current.state, [ev]);
      run.current = { ...current, events: [...current.events, ev], state };
      rerender();
    },
    [enabled, battle, rerender],
  );

  const state = run.current.state;
  const cue = enabled && battle ? activeCue(state) : null;
  const showControls = enabled && !!battle && state.battlesSeen > 0 && (state.battlesSeen <= TUTORIAL_CONFIG.maxGuidedTier + 1 || state.suppressed);

  return {
    cue,
    waiting: state.pending.length,
    suppressed: state.suppressed,
    showControls,
    /** The UI element the active cue asks the view to light up (§12.1). */
    target: (cue?.pointsAt ?? null) as UiTarget | null,
    onDecision,
    step: () => {
      const current = run.current as TutorialRun;
      run.current = { ...current, state: stepTutorial(current.state) };
      rerender();
    },
    suppress: () => {
      const current = run.current as TutorialRun;
      const next = setSuppressed(current.state, true);
      run.current = { ...current, state: next };
      saveTutorialPrefs({ suppressed: true, battlesSeen: next.battlesSeen });
      rerender();
    },
    resume: () => {
      const current = run.current as TutorialRun;
      const next = setSuppressed(current.state, false);
      run.current = { ...current, state: next };
      saveTutorialPrefs({ suppressed: false, battlesSeen: next.battlesSeen });
      rerender();
    },
    /** Replay: re-fold this battle's own log from the top (§12.4). */
    replay: () => {
      const current = run.current as TutorialRun;
      const next = replayTutorial(current.state, current.events);
      run.current = { ...current, state: next };
      rerender();
    },
  };
}

/** The highlight ring the active cue puts on the element it points at. */
const TUTORIAL_RING = "ring-2 ring-purity/70";
function tutorialRing(target: UiTarget | null, mine: UiTarget): string {
  return target === mine ? TUTORIAL_RING : "";
}

// ============================================================================
// THE VOICE — The Fall's spoken prologue (design/prologue-voice-direction.md).
//
// The engine is handed the SAME cue object the plate renders, and nothing else:
// no second observer of the battle log, no invented line, no extra fetch. It is
// session-local (no GameState field, no migration) and it is an ENHANCEMENT —
// with no voices, no gesture or a muted device the plate renders and every order
// button works exactly as before.
// ============================================================================
function useVoiceLayer({
  cue,
  battleId,
  muted,
  suppressed,
  stage,
  completed,
}: {
  cue: TutorialCue | null;
  battleId: string;
  muted: boolean;
  suppressed: boolean;
  stage: string | null;
  completed: boolean;
}) {
  const [, bump] = useState(0);
  // the plate carries the engine's mode as data-voice-mode (§2.7)
  useEffect(() => voiceEngine.subscribe(() => bump((n) => n + 1)), []);
  useEffect(() => {
    voiceEngine.surface("battles");
    return () => voiceEngine.surface("home");
  }, []);
  useEffect(() => voiceEngine.battle(battleId), [battleId]);
  useEffect(() => voiceEngine.setMuted(muted), [muted]);
  useEffect(() => voiceEngine.quiet(suppressed), [suppressed]);
  useEffect(() => voiceEngine.stage(stage), [stage]);
  useEffect(() => voiceEngine.complete(completed), [completed]);
  // THE WIRE: the plate's own cue prop, verbatim.
  useEffect(() => voiceEngine.cue(cue && { id: cue.id, line: cue.line, speaker: { id: cue.speaker.id }, retireOn: cue.retireOn }), [cue]);
  return { mode: voiceEngine.mode() };
}

function weaponLabel(t: ReturnType<typeof useT>, state: GameState, kit: { family: string; tier: number; count: number }): string {
  const fam = state.race ? familyFor(state.race, kit.family) : undefined;
  const base = fam && state.race ? familyText(t, state.race, fam, "name", fam.name) : kit.family;
  return t("battles.weaponLine", "{base} T{tier} × {count}", { base, tier: kit.tier, count: kit.count });
}

function fobLabel(t: ReturnType<typeof useT>, stage: number): string {
  const key = stage <= 0 ? "battles.fobNone" : stage === 1 ? "battles.fobLanding" : stage === 2 ? "battles.fobGarrison" : stage === 3 ? "battles.fobFoundry" : "battles.fobArsenal";
  const en = stage <= 0 ? "No FOB" : stage === 1 ? "Landing Pad" : stage === 2 ? "Garrison" : stage === 3 ? "Foundry" : "Arsenal/Citadel";
  return t(key, en);
}

/** One side's committed composition — the observable facts of the fight. */
function ForceBlock({ state, force, power, tag, focusTarget }: { state: GameState; force: CommittedForce; power: number; tag: string; focusTarget?: UiTarget | null }) {
  const t = useT();
  const squad = force.heroSquad.length > 0 ? (
    <ul className="space-y-0.5">
      {force.heroSquad.map((h) => (
        <li key={h.id} className="text-xs text-text-2">
          <span className="text-text-3">{h.role} · {t("battles.heroLevelShort", "L{lvl}", { lvl: h.level })}</span> {h.name}
          {h.specialization ? <span className="text-corrupt-text"> — {h.specialization}</span> : null}
          {/* HERO GEAR on the snapshot (design/hero-gear.md): scouting reads
              racks, not just lineups — the worn pieces are observable facts
              of the fight, for our heroes and the enemy's alike. */}
          {h.gear ? (
            <span className="block pl-2 text-text-3">
              🛡️ {[h.gear.armor, h.gear.modifier]
                .filter(Boolean)
                .map((g) => `${g!.name} (${g!.grade})`)
                .join(" · ")}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-xs text-text-3">{t("battles.noHeroSquad", "No hero squad committed.")}</p>
  );
  const weapons = force.weapons.length > 0 ? (
    <ul className="space-y-0.5">
      {force.weapons.map((k, i) => (
        <li key={i} className="text-xs text-text-2">{weaponLabel(t, state, k)}</li>
      ))}
    </ul>
  ) : (
    <p className="text-xs text-text-3">{t("battles.noWeapons", "No weapon kits fielded.")}</p>
  );
  const isAttacker = tag === "attacker";
  return (
    <div
      className={`rounded-lg border border-line bg-surf-2/60 p-3 ${tutorialRing(focusTarget ?? null, isAttacker ? "force-attacker" : "force-defender")}`}
      data-tutorial-target={isAttacker ? "force-attacker" : "force-defender"}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className={`flex items-center gap-1.5 text-sm font-semibold ${isAttacker ? "text-ember-soft" : "text-hazard-soft"}`}>
          <Icon name={isAttacker ? "sword" : "shield"} size={16} /> {isAttacker ? t("battles.attacker", "Attacker") : t("battles.defender", "Defender")}
        </span>
        <span className="truncate text-xs text-text-3">{force.colonyName}</span>
      </div>
      <div className="space-y-2">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-text-3">{t("battles.heroSquad", "Hero squad")}</p>
          {squad}
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-text-3">{t("battles.weapons", "Weapons")}</p>
          {weapons}
        </div>
        <div className="grid grid-cols-3 gap-1 text-xs">
          <span className="text-text-2">{t("battles.troopsLabel", "Troops")} <b className="text-text-1">{Math.trunc(force.troops)}</b></span>
          <span className="text-text-2">{t("battles.fobLabel", "FOB")} <b className="text-text-1">{fobLabel(t, force.fobStage)}</b></span>
          <span className="text-text-2">{t("battles.powerLabel", "Power")} <b className="text-text-1">{power}</b></span>
        </div>
      </div>
    </div>
  );
}

/**
 * The two sides' races for the battle scene's per-race directional
 * sprites (owner 2026-10-12): the player's own side (matched by
 * state.gameId against the battle's colonyIds) wears state.race; the
 * opposing colony's race comes from scouted world-map intel
 * (worldMap.known, keyed by colony id) — unknown opponent, no race art.
 */
function battleRaces(state: GameState, battle: Battle): { attackerRace: string | null; defenderRace: string | null } {
  const me = state.gameId ?? "";
  const known = Object.values(state.worldMap?.known ?? {});
  const raceOf = (colonyId: string): string | null =>
    colonyId === me ? (state.race ?? null) : (known.find((k) => k.id === colonyId)?.race ?? null);
  return { attackerRace: raceOf(battle.attacker.colonyId), defenderRace: raceOf(battle.defender.colonyId) };
}

/** The live list + detail for ongoing battles. */
function ActiveBattles({ state, now, token, onDecision, onAction, tutorialEnabled, muted = false, onOpenArena, onOpenBattle }: {
  state: GameState;
  now: number;
  token?: string;
  onDecision?: (d: { battleId: string; side: BattleSide; windowId: string; action: string }) => void;
  /** Post a server action and refresh (the play route's `act`) — the
   *  comms host's doors ride it, like every other panel here. */
  onAction?: (fn: () => Promise<unknown>, label: string) => void;
  tutorialEnabled?: boolean;
  muted?: boolean;
  /** THE WAR BOARD's arena door (owner, Nov 26 2026) — the host's
   *  tab switch, threaded down. Absent = the board paints no door. */
  onOpenArena?: () => void;
  /** THE BATTLE DOOR on the resolved card (owner, Nov 29 2026): the
   *  filed report opens its battle in the battle design. The host
   *  (BattlesTab root) stacks the view; Back returns to this card. */
  onOpenBattle?: (origin: BattleReportOrigin) => void;
}) {
  const t = useT();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"detail" | "scene">("detail");
  const [demoScene, setDemoScene] = useState(false);
  // Fullscreen battle (owner 2026-10-11): Hans's fullscreen toggle on the
  // embedded scene jumps the live battle into the viewport-filling scene.
  const [sceneFullscreen, setSceneFullscreen] = useState<{ scene: SceneBattle; battle: Battle } | null>(null);
  const active = (state.battles ?? []).filter((b) => b.status === "active").sort((a, b) => a.startedAt - b.startedAt);
  const selected = active.find((b) => b.id === selectedId) ?? active[0] ?? null;
  // A Battles-window entry (below) selects its battle AND opens its
  // scene in one motion — the reset must not stomp the scene half of
  // that motion when the selection lands.
  const entrySkipResetRef = useRef<string | null>(null);
  // Reset the detail/scene toggle + demo when the selection changes.
  useEffect(() => {
    if (entrySkipResetRef.current !== null && entrySkipResetRef.current === selected?.id) {
      entrySkipResetRef.current = null;
      return;
    }
    setView("detail");
    setDemoScene(false);
  }, [selected?.id]);

  // THE BATTLE DOOR (owner 2026-11-12): a Join tap in the Battles
  // window lands here. Consume the request exactly once — select the
  // battle, open its scene, and raise the fullscreen battle: the same
  // end state as walking the list by hand. A request for a battle
  // that is no longer live is consumed and dropped (it resolved while
  // the window stood open); nothing re-fires on a later plain visit.
  const entry = useSyncExternalStore(subscribeBattleEntry, battleEntrySnapshot, battleEntryServerSnapshot);
  useEffect(() => {
    if (!entry.battleId) return;
    const target = active.find((b) => b.id === entry.battleId);
    clearBattleEntry(entry.battleId, entry.seq);
    if (!target) return;
    entrySkipResetRef.current = target.id;
    setSelectedId(target.id);
    setView("scene");
    setSceneFullscreen({ scene: sceneFromBattle(target), battle: target });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.seq]);

  // THE REPORT AT THE BATTLE'S END (Nov 23 2026, the chorus-report
  // conviction): when the battle the player is standing in resolved,
  // the fullscreen scene unmounted with its row and the player landed
  // here with NO report and no door to it — the filing's only receipt
  // was a colony-log line. Now the end presents the filed report as a
  // card on this tab (the battle's own facts until the filing lands
  // in the same refresh), and the card carries its own close (the
  // Exit Law). The full shelf still stands in the World desk.
  const [resolvedCard, setResolvedCard] = useState<{ battle: Battle; report: AfterActionReport | null } | null>(null);
  const presentedRef = useRef<Set<string>>(new Set());
  const watchedRef = useRef<string | null>(null);
  useEffect(() => {
    const id = watchedRef.current;
    if (!id || presentedRef.current.has(id)) return;
    const b = (state.battles ?? []).find((x) => x.id === id);
    if (!b || b.status !== "resolved" || !b.result) return;
    presentedRef.current.add(id);
    const report = afterActionReportsOf(state).find((r) => r.kind === "battle" && r.opId === id) ?? null;
    setResolvedCard({ battle: b, report });
    setSceneFullscreen((cur) => (cur?.battle.id === id ? null : cur));
  }, [state.battles, state.afterActionReports]);
  // Remember the battle being stood in while it stands active — the
  // resolution render itself already selects the NEXT active battle,
  // so the watched id has to be carried across it.
  useEffect(() => {
    const id = sceneFullscreen?.battle.id ?? selected?.id ?? null;
    if (!id) return;
    const b = (state.battles ?? []).find((x) => x.id === id);
    if (b && b.status === "active") watchedRef.current = id;
  }, [sceneFullscreen?.battle.id, selected?.id, state.battles]);

  const resolvedCardEl = resolvedCard ? (
    <div
      data-testid="battle-resolved-report"
      className="space-y-2 rounded-xl border border-ember/50 bg-surf-2 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-text-1">
          {t("aar.battleTitle", "Battle — {zone}", {
            zone: resolvedCard.report?.zoneName ?? resolvedCard.battle.zoneName ?? resolvedCard.battle.zoneId,
          })}
        </p>
        <button
          type="button"
          data-testid="battle-resolved-dismiss"
          onClick={() => setResolvedCard(null)}
          className="shrink-0 rounded-lg border border-line bg-surf-3 px-3 py-1 text-xs font-semibold text-text-1 hover:bg-surf-4"
        >
          {t("sheet.close", "Close")}
        </button>
      </div>
      {(() => {
        const rep = resolvedCard.report;
        const b = resolvedCard.battle;
        const mySide: "attacker" | "defender" =
          rep?.mySide ??
          (b.attacker.colonyId === state.gameId || b.attacker.colonyId.startsWith("rally:") ? "attacker" : "defender");
        const standoff = rep ? rep.outcome === "standoff" : b.result?.outcome === "standoff";
        const won = rep
          ? rep.won
          : b.result?.outcome === (mySide === "attacker" ? "attacker_victory" : "defender_victory");
        const verdict = standoff
          ? t("aar.outcomeStandoff", "Standoff — both sides broke off")
          : won
            ? t("aar.outcomeWon", "Won")
            : t("aar.outcomeLost", "Lost");
        const mine = rep?.myCasualties ?? (mySide === "attacker" ? b.casualties.attacker : b.casualties.defender);
        const theirs = rep?.foeCasualties ?? (mySide === "attacker" ? b.casualties.defender : b.casualties.attacker);
        return (
          <div className="space-y-1 text-xs text-text-2">
            <p>
              {t("aar.battleSidesLine", "{attacker} vs {defender}", {
                attacker: rep?.attackerName ?? b.attacker.colonyName,
                defender: rep?.defenderName ?? b.defender.colonyName,
              })}
            </p>
            <p className="font-medium text-text-1">
              {mySide === "attacker"
                ? t("aar.youAttacked", "You attacked — {verdict}", { verdict })
                : t("aar.youDefended", "You defended — {verdict}", { verdict })}
            </p>
            <p>
              {t("aar.lossesLine", "Losses — yours {mine} · theirs {theirs}", { mine: mine ?? 0, theirs: theirs ?? 0 })}
            </p>
            {rep?.chorusGrade != null && (
              <p>{t("aar.chorusGradeLine", "Chorus grade {grade}", { grade: rep.chorusGrade })}</p>
            )}
            {rep?.lootSupplies != null && rep.lootSupplies > 0 && (
              <p>{t("aar.lootLine", "Loot home: {total} units", { total: rep.lootSupplies })}</p>
            )}
            {rep?.relicDust != null && rep.relicDust > 0 && (
              <p>{t("aar.relicDustLine", "Relic dust: {n}", { n: rep.relicDust })}</p>
            )}
          </div>
        );
      })()}
      <p className="text-[11px] text-text-3">
        {t("battles.reportFiledNote", "Filed as your after-action report — the full shelf stands in the World desk.")}
      </p>
      {onOpenBattle && (
        <div>
          <BattleReportDoor
            state={state}
            battleId={resolvedCard.battle.id}
            origin={{ surface: "battles-resolved", reportId: resolvedCard.report?.id }}
            onOpen={onOpenBattle}
            idPrefix="resolved"
          />
        </div>
      )}
    </div>
  ) : null;

  // THE WAR BOARD (owner, Nov 26 2026): the page's head — one
  // glance, every fight/rally with its matchup, percentages and
  // balance, the calls, the reinforcements, lately, and the arena
  // door. Each posting selects its battle below (a recent fight
  // opens its filed report card instead — the detail list holds
  // only live battles). The board stands in the quiet state too:
  // lately + the arena door are the page's head either way.
  const warBoardEl = (
    <WarBoard
      postings={warBoardPostings(state.battles ?? [], state.gameId ?? "", now)}
      now={now}
      onSelect={(id) => setSelectedId(id)}
      onSelectRecent={(id) => {
        const b = (state.battles ?? []).find((x) => x.id === id);
        if (!b) return;
        const report = afterActionReportsOf(state).find((r) => r.kind === "battle" && r.opId === id) ?? null;
        setResolvedCard({ battle: b, report });
      }}
      onOpenArena={onOpenArena}
    />
  );

  if (active.length === 0) {
    return (
      <div className="space-y-3">
        {resolvedCardEl}
        {warBoardEl}
        <div className="relative overflow-hidden rounded-xl border border-line">
          <img
            src="/art/battles/battle-siege.webp"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07070c] via-[#07070c]/70 to-[#07070c]/25" />
          <div className="relative p-6 text-center">
            <Icon name="sword" size={28} className="mx-auto text-ember-soft" />
            <p className="mt-2 text-sm font-medium text-zinc-100">{t("battles.nothingFighting", "Nothing is fighting on your fronts.")}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-zinc-300">
              {t(
                "battles.fightOpensNote",
                "When a march meets a defending force the fight opens here; it runs whether or not you are watching, and it leaves a report either way.",
              )}
            </p>
            <button
              type="button"
              onClick={() => setDemoScene((d) => !d)}
              className="mt-3 rounded-lg border border-amber-400/40 bg-black/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
            >
              {demoScene ? t("battles.hidePracticeScene", "Hide practice scene") : t("battles.watchPracticeScene", "🎬 Watch practice battle scene")}
            </button>
          </div>
        </div>
        {demoScene && <BattleScene scene={buildDemoScene(Date.now())} crew={crewFromHeroes(state.prologue?.heroes)} escort={escortHelmView(state)} squadModifiers={squadModifierTable(state)} commsHost={buildCommsHost(state, token, onAction)} attackerRace={state.race} defenderRace="chorus" />}
      </div>
    );
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
      {resolvedCardEl && <div className="lg:col-span-2">{resolvedCardEl}</div>}
      <div className="lg:col-span-2">{warBoardEl}</div>
      <div className="space-y-2">
        {active.map((b) => {
          const m = battleMoment(b, now);
          const chip = CHIP_META[m.chip];
          return (
            <button
              key={b.id}
              onClick={() => setSelectedId(b.id)}
              aria-pressed={selected?.id === b.id}
              className={`w-full rounded-lg border p-3 text-start transition-colors ${
                selected?.id === b.id ? "border-ember/40 bg-surf-3" : "border-line bg-surf-2/60 hover:bg-surf-4"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-text-1">{b.zoneName || b.zoneId}</span>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${chip.cls}`}>{t(CHIP_KEY[m.chip] ?? "battles.chipStalemate", chip.label)}</span>
              </div>
              <p className="mt-1 text-xs text-text-2">
                {b.attacker.colonyName} <span className="text-text-3">{t("battles.vs", "vs")}</span> {b.defender.colonyName}
              </p>
              <p className="mt-1 text-xs text-text-3">
                {t("battles.battleStats", "{a}/{d} troops · {elapsed} elapsed · {left} left", {
                  a: Math.trunc(b.attacker.troops),
                  d: Math.max(0, b.defender.troops),
                  elapsed: fmtClock(m.elapsedMs),
                  left: fmtClock(m.remainingMs),
                })}
              </p>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="space-y-3 rounded-xl border border-line bg-surf-2/60 dial-plate">
          <div className="flex gap-1 rounded-lg border border-line bg-surf-3/60 p-1" role="tablist" aria-label="Battle view">
            {(["detail", "scene"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
                  view === v ? "bg-ember/20 text-amber-200" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {v === "detail" ? t("battles.viewDetail", "Detail") : t("battles.viewScene", "🎬 Scene")}
              </button>
            ))}
          </div>
          {view === "detail" ? (
            <BattleDetail state={state} battle={selected} now={now} token={token} onDecision={onDecision} tutorialEnabled={tutorialEnabled} muted={muted} onBinToggle={token && onAction ? (enabled) => onAction(() => reinforcementBinFn({ data: { token, verb: "battleToggle", battleId: selected.id, enabled } }), "bin supply") : undefined} />
          ) : (
            <BattleScene
              scene={sceneFromBattle(selected)}
              liveCasualties={battleMoment(selected, now).casualties}
              onRequestFullscreen={() => setSceneFullscreen({ scene: sceneFromBattle(selected), battle: selected })}
              crew={crewFromHeroes(state.prologue?.heroes)}
              escort={escortHelmView(state)} squadModifiers={squadModifierTable(state)}
              commsHost={buildCommsHost(state, token, onAction)}
              {...battleRaces(state, selected)}
            />
          )}
        </div>
      )}
      {sceneFullscreen && (
        <BattleSceneFullscreen
          scene={sceneFullscreen.scene}
          onClose={() => setSceneFullscreen(null)}
          crew={crewFromHeroes(state.prologue?.heroes)}
          escort={escortHelmView(state)} squadModifiers={squadModifierTable(state)}
          commsHost={buildCommsHost(state, token, onAction)}
          liveCasualties={battleMoment(sceneFullscreen.battle, now).casualties}
          {...battleRaces(state, sceneFullscreen.battle)}
        />
      )}
    </div>
  );
}


// ============================================================================
// DECISION PANEL (battle-side §15 B11/B12; hardened per
// design/battles-panel-and-narration-spec.md Part A, 2026-09-23).
//
// Renders the live decision window(s) for OUR side: one live clock per open
// window and the five orders in the TAUGHT order (decisionRows sorts by
// DECISION_ACTIONS — the engine's own order is untouched), each a two-line
// tile whose second line is the cost/effect of taking it or, when it is not
// yet legal, why not. Unreachable orders are never hidden silently.
//
// DISCIPLINE (asserted by prologue-tests/decision-panel-verify.ts):
//   • OBSERVER + POSTER ONLY — every number comes from the public battle
//     entity and BATTLES_CONFIG through game/battle-decisions.ts. The panel
//     never re-implements an engine rule and never intercepts one.
//   • `aria-disabled`, never the HTML `disabled` attribute, on order buttons:
//     a button that flips keeps focus, and its reason stays readable.
//   • the confirm beat (aid, retreat) has a real Cancel, answers Escape, and
//     dies with its window; the order fires only from the confirm row's button.
//   • the panel owns three live regions: the notice line, the error (role
//     ="alert"), and the once-only window-clock announcements.
// TUTORIAL SEAM (Step 3 slice 2 owns the narrator cues — NO tutorial copy here):
// stable `data-testid` + `data-action` + `data-window-id` + `data-eligible` /
// `data-reason`, and an optional `onDecision` fired AFTER a successful post.
// Props `token`/`colonyId`/`colonyName` default to the local session.
// ============================================================================
const ORDER_BASE = "flex w-full flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-start transition-colors";
type OrderFamily = "free" | "cost" | "ally" | "move" | "break" | "off";
/** Order families (§A.1): neutral = the zero-cost default, ember = spend,
 *  sky = your world's co-op path, danger = ends the fight, off = not legal. */
const ORDER_FAMILY: Record<OrderFamily, string> = {
  free: "border-line-strong bg-surf-3 text-text-1 hover:bg-surf-4",
  cost: "border-ember/50 bg-ember/10 text-ember-soft hover:bg-ember/20",
  ally: "border-sky-400/50 bg-sky-400/10 text-sky-100 hover:bg-sky-400/20",
  move: "border-line-strong bg-surf-3 text-text-1 hover:bg-surf-4",
  break: "border-danger/60 bg-danger/10 text-danger-soft hover:bg-danger/20",
  off: "border-line bg-surf-2 text-text-2 cursor-not-allowed",
};
const ORDER_FAMILY_BY_ACTION: Record<IssueAction, OrderFamily> = {
  reinforce: "cost",
  hold: "free",
  callAid: "ally",
  withdrawal: "move",
  retreat: "break",
};
/** Line icons, never emoji (§A.6). */
const ORDER_ICON: Record<IssueAction, IconName> = {
  reinforce: "march",
  hold: "shield",
  callAid: "beacon",
  withdrawal: "armor",
  retreat: "emblem",
};
/** The stable per-order hooks other suites and the tutorial read (§A.1).
 *  Stamped at runtime as data-testid={ORDER_TESTID[action]} and
 *  data-tutorial-target={ORDER_TESTID[action]} — spelled out here because the
 *  tutorial harness reads the view's source statically (no React runtime):
 *    data-tutorial-target="decision-reinforce"  data-testid="decision-reinforce"
 *    data-tutorial-target="decision-hold"       data-testid="decision-hold"
 *    data-tutorial-target="decision-callAid"    data-testid="decision-callAid"
 *    data-tutorial-target="decision-withdrawal" data-testid="decision-withdrawal"
 *    data-tutorial-target="decision-retreat"    data-testid="decision-retreat" */
const ORDER_TESTID: Record<IssueAction, string> = {
  reinforce: "decision-reinforce",
  hold: "decision-hold",
  callAid: "decision-callAid",
  withdrawal: "decision-withdrawal",
  retreat: "decision-retreat",
};
/** The 48px pair — the two orders that carry an inline confirm (§A.1). */
const ORDER_TALL: ReadonlySet<IssueAction> = new Set<IssueAction>(["callAid", "retreat"]);
function orderHeight(action: IssueAction): string {
  return ORDER_TALL.has(action) ? "min-h-12 py-2.5" : "min-h-11";
}
/** The button's second line: cost/effect when legal, the reason when not. */
function OrderLine({ id, parts, testId }: { id: string; parts: readonly OrderLinePart[]; testId: string }) {
  return (
    <span id={id} data-testid={testId} className="text-[11px] leading-snug text-text-2">
      {parts.map((p, i) =>
        p.num ? (
          <span key={i} className="num text-ember-soft">
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  );
}

export function DecisionPanel({
  state,
  battle,
  now,
  side,
  token,
  colonyId,
  colonyName,
  onDecision,
  focusTarget,
}: {
  state: GameState;
  battle: Battle;
  now: number;
  side: BattleSide;
  token?: string;
  colonyId?: string;
  colonyName?: string;
  onDecision?: (d: { battleId: string; side: BattleSide; windowId: string; action: string }) => void;
  /** The Act I tutorial's highlighted element (§12) — a ring only, never a gate. */
  focusTarget?: UiTarget | null;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; info?: boolean } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [troopsByWindow, setTroopsByWindow] = useState<Record<string, string>>({});
  const [aidTroops, setAidTroops] = useState<string>("");
  const [announce, setAnnounce] = useState<string>("");
  const [tickNow, setTickNow] = useState<number>(() => now);
  const lastAnnounce = useRef<string | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const t = useT();

  // DISPLAY-ONLY ticker (§A.5): the clock under each window advances every
  // second without a single request — `now` still arrives on the page's poll.
  useEffect(() => {
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const displayNow = Math.max(now, tickNow);

  const effToken = token ?? (() => { try { return localStorage.getItem("deepspace_session_token") ?? ""; } catch { return ""; } })();
  const me = {
    colonyId: colonyId ?? state.gameId ?? "",
    colonyName: colonyName ?? state.playerName ?? t("battles.unnamedColony", "Unnamed Colony"),
  };
  // Troop affordability is the REAL home-garrison weight (muster roster minus
  // commitments) — never a reserve ledger. All live battles are home-backed;
  // when base-backed battles ship, this resolves via the side's home.
  const homeRoster = state.troops?.home.roster ?? null;
  const reserves = clientReserves({
    reserveTroops: homeRoster ? availableWeight(homeRoster) : 0,
    energy: state.warReserve?.energy ?? 0,
  });
  const rows = decisionRows(battle, side, displayNow, reserves);
  const decided = battle.windows
    .filter((w) => w.side === side)
    .sort((a, b) => a.opensAt - b.opensAt)
    .map((w) => {
      const d = (battle.decisions ?? []).find((dd) => dd.windowId === w.id);
      return d ? { id: w.id, text: decidedSummaryT(t, { id: w.id, kind: w.kind, side: w.side, open: false, decided: true, action: d.action, issuedAt: d.issuedAt, opensAt: w.opensAt, closesAt: w.closesAt }) } : null;
    })
    .filter((x): x is { id: string; text: string } => !!x);
  const aidCalls = answerableAidCalls(battle, displayNow).filter((c) => c.callerSide !== side);
  const busy = busyKey !== null;

  // One announcement per (window, threshold), for the soonest-closing window
  // only (§A.5) — silence in between, and no aria-live on the clock itself.
  const soonest = rows[0] ?? null;
  useEffect(() => {
    const next = nextClockAnnouncement(
      lastAnnounce.current,
      soonest ? { windowId: soonest.window.id, msLeft: soonest.msLeft } : null,
    );
    if (!next) return;
    lastAnnounce.current = next.key;
    setAnnounce(clockAnnounceTextT(t, next.threshold));
  }, [soonest?.window.id, soonest?.msLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  // A confirm never outlives the window it belongs to (§A.4).
  const openWindowIds = rows.map((r) => r.window.id).join(",");
  useEffect(() => {
    setConfirm((c) => confirmReducer(c, { type: "rows", openWindowIds: openWindowIds ? openWindowIds.split(",") : [] }));
  }, [openWindowIds]);

  async function postIssue(windowId: string, action: IssueAction, troops: number) {
    // IssueAction is exactly the five actions the issue endpoint accepts —
    // respondAid is never an issue action (it posts via battleRespondFn below).
    const key = `issue:${windowId}:${action}`;
    if (busyKey) return;
    setBusyKey(key);
    setError(null);
    setNotice(null);
    try {
      const res = await battleIssueFn({ data: issuePayload({ token: effToken, battleId: battle.id, side, windowId, action, troops }) });
      if (res && (res as { ok?: boolean }).ok) {
        setNotice({
          text: action === "callAid"
            ? t("battles.noticeBeacon", "Beacon lit — a teammate can march to you now.")
            : action === "retreat"
              ? t("battles.noticeRetreat", "Retreat sounded — the army breaks off.")
              : t("battles.noticeIssued", "Order sent — it reaches the front at once."),
        });
        setConfirm((c) => confirmReducer(c, { type: "posted" }));
        onDecision?.({ battleId: battle.id, side, windowId, action });
      } else {
        setError(plainDecisionErrorT(t, (res as { error?: string })?.error ?? ""));
      }
    } catch {
      setError(t("battles.orderFailed", "The order didn't go through — check your connection and try again."));
    } finally {
      setBusyKey(null);
    }
  }

  async function postRespond(aidCallId: string, accept: boolean) {
    const key = `respond:${aidCallId}:${accept ? "accept" : "decline"}`;
    if (busyKey) return;
    if (!accept) {
      // Hold back is local-only: no march, no lock, no server write — the
      // beacon stays open for another colony. Announced so the choice is visible.
      setNotice({ text: t("battles.noticeStayPut", "You stay put — another colony can still answer.") });
      setError(null);
      return;
    }
    setBusyKey(key);
    setError(null);
    setNotice(null);
    try {
      const res = await battleRespondFn({ data: respondPayload({ token: effToken, battleId: battle.id, aidCallId, me, troops: Math.max(0, Math.trunc(Number(aidTroops)) || 0) }) });
      if (res && (res as { ok?: boolean }).ok) {
        setNotice({ text: t("battles.noticeMarching", "Marching — your force joins the fight when travel time lands.") });
        onDecision?.({ battleId: battle.id, side, windowId: `aid-${aidCallId}`, action: "respondAid" });
      } else {
        setError(plainDecisionErrorT(t, (res as { error?: string })?.error ?? ""));
      }
    } catch {
      setError(t("battles.orderFailed", "The order didn't go through — check your connection and try again."));
    } finally {
      setBusyKey(null);
    }
  }

  /** A press on an order button: legal → post (or open its confirm); not yet
   *  legal → explain itself in the panel's own notice line (§A.3). */
  function onOrderPress(windowId: string, action: IssueAction, legal: boolean, playerReason: string, typed: number) {
    if (!legal) {
      setNotice({ text: orderNoticeTextT(t, action, playerReason), info: true });
      setError(null);
      return;
    }
    if (busy) return;
    setError(null);
    if (action === "callAid" || action === "retreat") {
      setConfirm((c) => confirmReducer(c, { type: "trigger", windowId, action }));
      return;
    }
    postIssue(windowId, action, action === "reinforce" ? typed : 0);
  }

  return (
    <section
      aria-label={t("battles.decisionTitle", "Battle orders")}
      data-testid="decision-panel"
      data-battle-id={battle.id}
      data-side={side}
      data-tutorial-target="decision-panel"
      className={`rounded-xl border border-ember/40 bg-ember/5 p-3 ${tutorialRing(focusTarget ?? null, "decision-panel")}`}
    >
      <h4 className="text-sm font-semibold text-ember-soft">{t("battles.decisionTitle", "Battle orders")}</h4>
      <p className="mt-0.5 text-[11px] text-text-2">{reserveLineT(t, reserves)}</p>

      {rows.length === 0 && (
        <p className="mt-2 text-xs text-text-2" data-testid="decision-quiet">
          {quietStateTextT(t, battle, side, displayNow)}
        </p>
      )}

      {rows.map(({ window: w, actions, msLeft }) => {
        const confirmHere = confirm && confirm.windowId === w.id ? confirm : null;
        const lastMoments = msLeft <= 30_000;
        return (
          <div
            key={w.id}
            data-testid="decision-window"
            data-window-id={w.id}
            className="mt-2 scroll-mb-40 scroll-mt-32 rounded-lg border border-ember/30 border-s-2 border-s-ember bg-surf-2/70 p-2.5"
            onKeyDown={(e) => {
              if (e.key !== "Escape" || !confirmHere) return;
              e.stopPropagation();
              setConfirm((c) => confirmReducer(c, { type: "escape" }));
              // Focus stays where it was given: back on the trigger that opened it.
              triggerRefs.current[`${w.id}:${confirmHere.action}`]?.focus();
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-text-2">{battleWindowTitleT(t, w.kind, side)}</span>
              <span
                data-testid={`window-clock-${w.id}`}
                className={`num text-sm font-semibold transition-none ${lastMoments ? "text-danger-soft" : "text-ember-soft"}`}
              >
                {windowClockLabelT(t, msLeft)}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {actions.map(({ action, eligible, reason }) => {
                const typed = Math.max(0, Math.trunc(Number(troopsByWindow[w.id])) || 0);
                // Client-only gate (a typed number over the reserve) — the engine
                // still owns every server-side rule.
                const overReserve = action === "reinforce" && typed > reserves.reserveTroops;
                const legal = eligible && !overReserve;
                const playerReason = orderReasonT(t, { action, reason, battle, typedTroops: typed, reserves });
                const k = `${w.id}:${action}`;
                const isBusy = busyKey === k;
                const reasonId = `order-line-${w.id}-${action}`;
                const parts: OrderLinePart[] = legal
                  ? orderEffectLineT(t, { action, battle, side, typedTroops: typed })
                  : [{ text: playerReason }];
                const expanded = confirmHere?.action === action || undefined;
                const button = (
                  <button
                    key={action}
                    type="button"
                    ref={(el) => { triggerRefs.current[k] = el; }}
                    data-testid={ORDER_TESTID[action]}
                    data-action={action}
                    data-window-id={w.id}
                    data-tutorial-target={ORDER_TESTID[action] as UiTarget}
                    data-eligible={legal ? "true" : "false"}
                    data-reason={legal ? undefined : playerReason}
                    aria-disabled={!legal || busy || undefined}
                    aria-busy={isBusy || undefined}
                    aria-describedby={reasonId}
                    aria-expanded={expanded}
                    aria-controls={expanded ? `confirm-${w.id}` : undefined}
                    title={legal ? decisionActionHintT(t, action) : playerReason}
                    onClick={() => onOrderPress(w.id, action, legal, playerReason, typed)}
                    className={`${ORDER_BASE} ${legal ? ORDER_FAMILY[ORDER_FAMILY_BY_ACTION[action]] : ORDER_FAMILY.off} ${orderHeight(action)} ${tutorialRing(focusTarget ?? null, ORDER_TESTID[action] as UiTarget)}`}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                      <Icon name={ORDER_ICON[action]} size={16} />
                      {isBusy ? orderBusyLabelT(t, action) : decisionActionLabelT(t, action)}
                    </span>
                    <OrderLine id={reasonId} parts={parts} testId={`decision-reason-${action}`} />
                  </button>
                );
                if (action !== "reinforce") return button;
                return (
                  <div key={action} className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
                    <label className="sr-only" htmlFor={`troops-${w.id}`}>{t("battles.reserveTroopsLabel", "Reserve troops to send")}</label>
                    <input
                      id={`troops-${w.id}`}
                      data-testid={`reinforce-troops-${w.id}`}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      max={reserves.reserveTroops}
                      placeholder={t("battles.troopsPlaceholder", "Troops")}
                      value={troopsByWindow[w.id] ?? ""}
                      onChange={(e) => setTroopsByWindow((t) => ({ ...t, [w.id]: e.target.value.replace(/[^0-9]/g, "") }))}
                      readOnly={!eligible || busy}
                      aria-disabled={!eligible || busy || undefined}
                      aria-describedby={reasonId}
                      className="w-full rounded-lg border border-line-strong bg-surf-4 px-2 py-2 text-xs text-text-1 placeholder:text-text-3 read-only:opacity-60"
                    />
                    {button}
                  </div>
                );
              })}
            </div>

            {confirmHere && (
              <div
                id={`confirm-${w.id}`}
                role="group"
                aria-label={confirmGroupLabelT(t, confirmHere.action)}
                data-testid={`confirm-${confirmHere.action}-${w.id}`}
                className="mt-2 rounded-lg border border-line-strong bg-surf-3/80 p-2.5"
              >
                <p className="text-[11px] text-text-2">{confirmSentenceT(t, confirmHere.action, battle, side)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid={`confirm-go-${confirmHere.action}`}
                    aria-label={confirmButtonAriaLabelT(t, confirmHere.action, battle, side)}
                    aria-disabled={busy || undefined}
                    aria-busy={busyKey === `issue:${w.id}:${confirmHere.action}` || undefined}
                    onClick={() => {
                      const action = confirmHere.action;
                      setConfirm((c) => confirmReducer(c, { type: "posted" }));
                      postIssue(w.id, action, 0);
                    }}
                    className={`${ORDER_BASE} min-h-12 w-auto ${confirmHere.action === "callAid" ? ORDER_FAMILY.ally : ORDER_FAMILY.break}`}
                  >
                    <span className="text-[13px] font-semibold">
                      {busyKey === `issue:${w.id}:${confirmHere.action}` ? orderBusyLabelT(t, confirmHere.action) : confirmButtonLabelT(t, confirmHere.action)}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid={`confirm-cancel-${confirmHere.action}`}
                    aria-label={confirmCancelAriaLabelT(t, confirmHere.action)}
                    onClick={() => {
                      setConfirm((c) => confirmReducer(c, { type: "cancel" }));
                      triggerRefs.current[`${w.id}:${confirmHere.action}`]?.focus();
                    }}
                    className={`${ORDER_BASE} min-h-11 w-auto ${ORDER_FAMILY.free}`}
                  >
                    <span className="text-[13px] font-semibold">{t("cfg.battledec.confirm.cancel", "Not now")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Incoming aid beacons from teammates (B11) — answerable by anyone viewing. */}
      {aidCalls.length > 0 && (
        <div
          className={`mt-2 rounded-lg border border-sky-400/30 bg-sky-400/5 p-2.5 ${tutorialRing(focusTarget ?? null, "aid-panel")}`}
          data-testid="aid-panel"
          data-tutorial-target="aid-panel"
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-sky-100">
            <Icon name="beacon" size={14} /> {t("battles.aidBeacons", "Aid beacons · your world is calling")}
          </p>
          {aidCalls.map((c) => (
            <div key={c.id} data-testid="aid-call" data-aid-call-id={c.id} className="mt-1.5 flex flex-wrap items-end gap-1.5">
              <span className="text-[11px] text-text-2">{aidRowLabelT(t, c, displayNow)}</span>
              <label className="sr-only" htmlFor={`aid-troops-${c.id}`}>{t("battles.aidTroopsLabel", "Troops to march to the beacon")}</label>
              <input
                id={`aid-troops-${c.id}`}
                data-testid={`aid-troops-${c.id}`}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={t("battles.troopsPlaceholder", "Troops")}
                value={aidTroops}
                onChange={(e) => setAidTroops(e.target.value.replace(/[^0-9]/g, ""))}
                disabled={busy}
                className="w-20 rounded-lg border border-line-strong bg-surf-4 px-2 py-1.5 text-xs text-text-1 placeholder:text-text-3 disabled:opacity-50"
              />
              <button
                type="button"
                data-testid="aid-accept"
                data-action="respondAid"
                data-aid-call-id={c.id}
                data-eligible="true"
                disabled={busy}
                onClick={() => postRespond(c.id, true)}
                className="flex flex-col items-start gap-0.5 rounded-lg border border-sky-400/60 bg-sky-400/10 px-3 py-2 text-start text-sky-100 transition-colors hover:bg-sky-400/20 disabled:opacity-50"
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                  <Icon name="march" size={16} /> {busyKey === `respond:${c.id}:accept` ? t("battles.marching", "Marching…") : t("battles.marchToAid", "March to aid")}
                </span>
                <span className="text-[11px] leading-snug text-text-2">{aidMarchLineT(t, Math.max(0, Math.trunc(Number(aidTroops)) || 0), c, displayNow)}</span>
              </button>
              <button
                type="button"
                data-testid="aid-decline"
                data-action="declineAid"
                data-aid-call-id={c.id}
                disabled={busy}
                onClick={() => postRespond(c.id, false)}
                className="min-h-11 rounded-lg border border-line-strong bg-surf-3 px-3 py-2 text-[13px] font-semibold text-text-2 transition-colors hover:bg-surf-4 hover:text-text-1 disabled:opacity-50"
              >
                {t("battles.holdBack", "Hold back")}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Decided orders stand (settled state, not actions). */}
      {decided.length > 0 && (
        <ul className="mt-2 space-y-0.5" data-testid="decision-history">
          {decided.map((d) => (
            <li key={d.id} className="flex items-center gap-1.5 text-[11px] text-text-3">
              <Icon name="check" size={12} /> {d.text}
            </li>
          ))}
        </ul>
      )}

      {/* The once-only window-clock announcements (§A.5) — silent in between,
          and never a second announcement for the same threshold. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true" data-testid="window-clock-announce">
        {announce}
      </p>

      <div aria-live="polite">
        {notice && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ember-soft" data-testid="decision-notice">
            <Icon name={notice.info ? "lock" : "check"} size={14} /> {notice.text}
          </p>
        )}
      </div>
      <div role="alert">
        {error && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-danger-soft" data-testid="decision-error">
            <Icon name="x" size={14} /> {error}
          </p>
        )}
      </div>
    </section>
  );
}

/** The detail pane — composition both sides, ticking casualties, the line. */
// ============================================================================
// SCREENS — the defender's blind answer to a planned attack (maneuvers).
//
// When the enemy fields a battle plan (a rally with timed entries), their
// vectors stay hidden until they march in — but you can post pickets first.
// A screened vector loses its surprise window when it enters. One screen per
// vector, each costs war energy; posted pickets are physical facts on the
// field, so both sides see them (battle.replayIntel.screens).
//
// Renders only when there is something to screen: a live battle, our side
// known, a plan attached, and the plan isn't ours.
// ============================================================================
const SCREEN_VECTORS: { v: ManeuverVector; key: string; en: string }[] = [
  { v: "MAIN", key: "battles.screenMain", en: "Main" },
  { v: "FLANK_LEFT", key: "battles.screenFlankLeft", en: "Left flank" },
  { v: "FLANK_RIGHT", key: "battles.screenFlankRight", en: "Right flank" },
  { v: "REAR", key: "battles.screenRear", en: "Rear" },
  { v: "RESERVE", key: "battles.screenReserve", en: "Reserve" },
];

function ScreenPanel({ state, battle, side, token }: {
  state: GameState;
  battle: Battle;
  side: BattleSide;
  token?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  const intel = battle.replayIntel;
  if (battle.status !== "active" || !intel || intel.side === side) return null;
  const screens = intel.screens ?? {};
  const energy = state.warReserve?.energy ?? 0;
  const cost = BATTLES_CONFIG.screenEnergyCost;
  const canAfford = energy >= cost;

  async function post(vector: ManeuverVector) {
    if (!token || busy) return;
    setBusy(vector);
    setError(null);
    try {
      const res = await battleScreenFn({ data: { token, battleId: battle.id, side, vector } });
      if (!res.ok) setError(res.error ?? t("battles.screenRefused", "The order was refused."));
    } catch {
      setError(t("battles.screenFailed", "The order didn't go through — try again."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surf-1 p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-text-2">{t("battles.screenTitle", "Screen the approach")}</h4>
        <span className="text-[11px] text-text-3">⚡ {t("battles.energyLine", "{energy} energy", { energy })}</span>
      </div>
      <p className="mt-1 text-[11px] text-text-3">
        {t("battles.screenExplain", "The enemy is marching to a plan you can't see. Post pickets on an entry vector ({cost} energy each) — a screened vector loses its surprise when it enters.", { cost })}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SCREEN_VECTORS.map(({ v, key, en }) => {
          const posted = !!screens[v];
          const disabled = posted || !canAfford || busy !== null;
          const label = t(key, en);
          return (
            <button
              key={v}
              onClick={() => post(v)}
              disabled={disabled}
              aria-pressed={posted}
              title={posted
                ? t("battles.picketsPostedTitle", "Pickets posted on the {label}", { label: label.toLowerCase() })
                : t("battles.postPicketsTitle", "Post pickets on the {label} ({cost} energy)", { label: label.toLowerCase(), cost })}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                posted
                  ? "border-ember/50 bg-ember/10 text-ember-soft"
                  : canAfford
                    ? "border-surf-3 text-text-2 hover:border-ember/40 hover:text-text-1"
                    : "border-surf-3 text-text-3 opacity-50"
              }`}
            >
              {posted ? `✓ ${label}` : busy === v ? "…" : label}
            </button>
          );
        })}
      </div>
      {!canAfford && <p className="mt-1.5 text-[11px] text-text-3">{t("battles.noEnergy", "Not enough war energy to post pickets.")}</p>}
      {error && <p className="mt-1.5 text-[11px] text-hazard-soft">{error}</p>}
    </div>
  );
}

function BattleDetail({ state, battle, now, token, onDecision, tutorialEnabled = true, muted = false, onBinToggle }: {
  state: GameState;
  battle: Battle;
  now: number;
  token?: string;
  onDecision?: (d: { battleId: string; side: BattleSide; windowId: string; action: string }) => void;
  tutorialEnabled?: boolean;
  /** The sound layer's mute (the Cradle sheet's Sound row). */
  muted?: boolean;
  /** THE REINFORCEMENT BIN (owner Nov 26 2026): stamp my supply
   *  choice on this battle — the toggle at the battle's start. */
  onBinToggle?: (enabled: boolean) => void;
}) {
  const t = useT();
  const m = battleMoment(battle, now);
  const chip = CHIP_META[m.chip];
  const end = battleEndAt(battle);
  const aCas = Math.min(m.casualties.attacker, Math.trunc(battle.attacker.troops));
  const dCas = Math.min(m.casualties.defender, Math.trunc(battle.defender.troops));
  const linePct = Math.round(m.attackerWinProb * 100);
  const me = { colonyId: state.gameId ?? "", colonyName: state.playerName ?? "" };
  const side = ourSide(battle, me);
  // The tutorial narrates only OUR fight (§12.1) and only while it is live.
  const tutorial = useBattleTutorial(battle, side, now, tutorialEnabled && side !== null && battle.status === "active");
  const [watch, setWatch] = useState(false);
  // The voice reads the same cue the plate renders — no second observer.
  const voice = useVoiceLayer({
    cue: tutorial.cue,
    battleId: battle.id,
    muted,
    suppressed: tutorial.suppressed,
    stage: state.prologue?.stage ?? null,
    completed: state.prologue?.completed ?? false,
  });
  /** The page's own decision hook and the tutorial's listener, in that order. */
  const onTutorialDecision = (d: { battleId: string; side: BattleSide; windowId: string; action: string }) => {
    tutorial.onDecision(d);
    onDecision?.(d);
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-text-1">{battle.zoneName || battle.zoneId}</h3>
          <p className="text-xs text-text-3">{t("battles.powerLine", "Power {a} vs {d} · gap {g}%", { a: battle.forcePower.attacker, d: battle.forcePower.defender, g: Math.round(m.gap * 100) })}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setWatch(!watch)}
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold uppercase ${watch ? "border-ember text-ember-soft" : "border-surf-3 text-text-3 hover:text-text-1"}`}
            title={t("battles.fieldViewTitle", "Open the 2.5D plan-driven battle viewer")}
          >
            {watch ? t("battles.fieldViewHide", "▼ Field view") : t("battles.fieldViewShow", "▶ Watch the field")}
          </button>
          <span
            data-tutorial-target="live-state-chip"
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold uppercase ${chip.cls} ${tutorialRing(tutorial.target, "live-state-chip")}`}
          >
            {t(CHIP_KEY[m.chip] ?? "battles.chipStalemate", chip.label)}
          </span>
        </div>
      </div>
      {battle.arena && (
        <div className="mt-2">
          <ArenaModeBanner mode={battle.arena.stakes ? "stakes" : "bloodless"} compact />
        </div>
      )}

      {/* THE REINFORCEMENT BIN toggle (owner Nov 26 2026): at the
          battle's start — does my bin supply my side? Plus the fills
          that already marched, read off the battle's own ledger. */}
      {side !== null && battle.status === "active" && (() => {
        const supplying = binSupplyFor(battle, side, me.colonyId, sanitizeReinforcementBin(state.reinforcementBin));
        const myFills = (battle.binFills ?? []).filter((f) => f.colonyId === me.colonyId);
        return (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
            <div>
              <p className="text-sm font-semibold text-text-1">🧺 {t("bin.battleToggle", "Reinforcements from the bin")}</p>
              {myFills.map((f, i) => (
                <p key={`${f.at}-${i}`} className="text-xs text-text-2">
                  {t("bin.filled", "🧺 {name} marched in from the bin (+{troops})", { name: f.squadName, troops: f.troops })}
                </p>
              ))}
            </div>
            {onBinToggle && (
              <button
                className={`min-h-[44px] rounded px-3 py-2 text-xs font-semibold ${supplying ? "bg-acc text-white" : "border border-line text-text-2"}`}
                onClick={() => onBinToggle(!supplying)}
                aria-pressed={supplying}
              >
                {supplying ? t("bin.battleOn", "Supplying") : t("bin.battleOff", "Held back")}
              </button>
            )}
          </div>
        );
      })()}

      {/* The narrator, the Leaders and the heroes speak here (§12.4). */}
      {(tutorial.cue || tutorial.showControls) && (
        <TutorialCueLayer
          cue={tutorial.cue}
          waiting={tutorial.waiting}
          suppressed={tutorial.suppressed}
          muted={muted}
          voiceMode={voice.mode}
          onStep={tutorial.step}
          onSuppress={tutorial.suppress}
          onResume={tutorial.resume}
          onReplay={() => {
            tutorial.replay();
            voiceEngine.replay(tutorial.cue?.id ?? null);
          }}
        />
      )}

      <div className="grid grid-cols-2 gap-2 text-xs text-text-2">
        <span>{t("battles.elapsedLabel", "Elapsed")} <b className="text-text-1">{fmtClock(m.elapsedMs)}</b></span>
        <span>{t("battles.endsInLabel", "Ends in")} <b className="text-text-1">{fmtClock(m.remainingMs)}</b></span>
        <span>{t("battles.casualtyNote", "Casualties are counted every minute")}</span>
        <span className="text-end">{t("battles.endsBy", "Ends by {time}", { time: new Date(end).toLocaleTimeString() })}</span>
      </div>

      {side && <ScreenPanel state={state} battle={battle} side={side} token={token} />}

      {/* the shifting line */}
      <div data-tutorial-target="battle-line" className={tutorialRing(tutorial.target, "battle-line")}>
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-ember-soft"><Icon name="sword" size={14} /> {battle.attacker.colonyName}</span>
          <span className="text-text-3">{lineLabelT(t, battle.attacker.colonyName, linePct)}</span>
          <span className="flex items-center gap-1.5 text-hazard-soft"><Icon name="shield" size={14} /> {battle.defender.colonyName}</span>
        </div>
        <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-surf-4" role="img" aria-label={lineAriaLabelT(t, battle.attacker.colonyName, linePct)}>
          <div className="bg-ember/80 transition-all duration-1000" style={{ width: `${linePct}%` }} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <ForceBlock state={state} force={battle.attacker} power={battle.forcePower.attacker} tag="attacker" focusTarget={tutorial.target} />
          <p className="mt-1 text-end text-xs text-text-2">{t("battles.casualtiesCount", "{n} casualties", { n: aCas })}</p>
        </div>
        <div>
          <ForceBlock state={state} force={battle.defender} power={battle.forcePower.defender} tag="defender" focusTarget={tutorial.target} />
          <p className="mt-1 text-end text-xs text-text-2">{t("battles.casualtiesCount", "{n} casualties", { n: dCas })}</p>
        </div>
      </div>

      {battle.status === "active" && side && (
        <DecisionPanel
          state={state}
          battle={battle}
          now={now}
          side={side}
          token={token}
          colonyId={state.gameId ?? ""}
          colonyName={state.playerName ?? ""}
          onDecision={onTutorialDecision}
          focusTarget={tutorial.target}
        />
      )}

      {watch && <BattleReplay battle={battle} />}
    </>
  );
}

/** The append-only report ledger, newest first (the §7 History Book's raw
 *  material — composition, duration, casualties, result). Every entry
 *  carries the battle door (owner, Nov 29 2026): the filed report opens
 *  its battle in the battle design, and Back returns to this log. */
function BattleLog({ state, reports, onOpenBattle }: {
  state: GameState;
  reports: BattleReport[];
  onOpenBattle?: (origin: BattleReportOrigin) => void;
}) {
  const t = useT();
  if (reports.length === 0) {
    return (
      <p className="text-xs text-text-3">
        {t(
          "battles.logEmpty",
          "No battles decided yet. Every resolved battle appends a report here — the History Book starts with these.",
        )}
      </p>
    );
  }
  const sorted = [...reports].sort((a, b) => b.resolvedAt - a.resolvedAt);
  return (
    <ul className="space-y-2" data-tutorial-target="battle-log">
      {sorted.map((r) => (
        <li key={r.battleId} className="rounded-lg border border-line bg-surf-2/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-text-1">{r.zoneName || r.zoneId}</span>
            <span className={`text-xs font-semibold ${
              r.outcome === "attacker_victory" ? "text-ember-soft"
                : r.outcome === "defender_victory" ? "text-hazard-soft"
                  : "text-text-2"
            }`}>
              {r.outcome === "attacker_victory" ? t("battles.reportAttackerWins", "{name} wins", { name: r.attacker.colonyName })
                : r.outcome === "defender_victory" ? t("battles.reportDefenderHolds", "{name} holds", { name: r.defender.colonyName })
                  : t("battles.reportStandoff", "Standoff — both sides break off")}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-3">
            {t("battles.reportLine", "Fought {duration} · power {aPow} vs {dPow} · casualties {aCas}/{dCas}", {
              duration: fmtClock(r.durationMs),
              aPow: r.attacker.power,
              dPow: r.defender.power,
              aCas: r.attacker.casualties,
              dCas: r.defender.casualties,
            })}
          </p>
          <p className="mt-1 text-[11px] text-text-3">
            {t("battles.reportTroops", "{aHeroes} vs {dHeroes} · {aTroops} vs {dTroops} troops · {when}", {
              aHeroes: r.attacker.heroNames.join(", ") || t("battles.noSquad", "no squad"),
              dHeroes: r.defender.heroNames.join(", ") || t("battles.noSquad", "no squad"),
              aTroops: r.attacker.troops,
              dTroops: r.defender.troops,
              when: new Date(r.resolvedAt).toLocaleString(),
            })}
          </p>
          {onOpenBattle && (
            <div className="mt-2">
              <BattleReportDoor
                state={state}
                battleId={r.battleId}
                origin={{ surface: "battles-log" }}
                onOpen={onOpenBattle}
                idPrefix={`battlelog-${r.battleId}`}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The Battles tab root: live list + detail, then the report log below. */
export default function BattlesTab({ state, now, token, onDecision, tutorial, muted = false, onAction, onEnterBeachhead, onOpenArena }: {
  state: GameState;
  now: number;
  token?: string;
  onDecision?: (d: { battleId: string; side: BattleSide; windowId: string; action: string }) => void;
  /** BEACHHEAD DOOR (Slice 1, design/beachhead-layout-2026-10-15.md §6):
   *  the wide view lives on its own full-screen page now — this tab keeps
   *  a compact summary door that navigates there. Unwired = counts only,
   *  no dead button. */
  onEnterBeachhead?: () => void;
  /** THE WAR BOARD's arena door (owner, Nov 26 2026): the host's
   *  tab switch to the arena. Unwired = the board paints no door. */
  onOpenArena?: () => void;
  /** The Act I guided narration (§12) — on by default, skippable in the view. */
  tutorial?: boolean;
  /** The sound layer's mute (the Cradle sheet's Sound row) — the voice gate. */
  muted?: boolean;
  /** Post a server action and refresh (the play route's `act`). */
  onAction?: (fn: () => Promise<unknown>, label: string) => void;
}) {
  const t = useT();
  const tutUi = useTutorial();
  /** The battle view's origin, when a report's door is open anywhere
   *  on this tab (the log's rows, the resolved card). The view stacks
   *  above the tab; Back clears this and the tab stands as it was. */
  const [battleOrigin, setBattleOrigin] = useState<BattleReportOrigin | null>(null);
  const showTutOffer =
    !tutUi.progress.offerDismissed && !isActComplete(tutUi.progress, BATTLE_TUT_ACT);
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4" data-testid="battles-tab">
      <div className="relative overflow-hidden rounded-xl border border-line">
        <img
          src="/art/battles/battle-raid.webp"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07070c] via-[#07070c]/60 to-[#07070c]/20" />
        <div className="relative flex flex-wrap items-start justify-between gap-2 p-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><Icon name="sword" size={20} /> {t("battles.title", "Battles")}</h2>
            <p className="text-xs text-zinc-300">
              {t(
                "battles.intro",
                "The fights running on your fronts. Watch how the enemy fields their force — every report teaches you something worth bringing next time.",
              )}
            </p>
          </div>
          <Link to="/replay" className="rounded-md border border-white/20 bg-black/40 px-2.5 py-1 text-xs text-zinc-200 hover:text-white">
            {t("battles.replayProto", "🎬 Replay prototype")}
          </Link>
        </div>
      </div>
      {showTutOffer && (
        <div className="rounded-xl border border-amber-300/40 bg-[#0d1420]/90 p-3.5" data-testid="battles-tutorial-offer">
          <p className="text-sm font-bold text-text-1">{t("tut.offer.title", "🎓 New to command?")}</p>
          <p className="mt-0.5 text-xs leading-snug text-text-3">
            {t(
              "tut.offer.body",
              "Take the guided first battle — a forgiving training fight on the real engine that teaches the five squads, the entries, cover, targeting, and walking away. The commander who learns here doesn't learn it bleeding.",
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="battles-tutorial-start"
              onClick={() => startTutorialAct("battle")}
              className="min-h-[44px] rounded-lg border border-amber-300/50 bg-amber-400/15 px-4 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
            >
              {t("tut.offer.start", "Start the guided battle")}
            </button>
            <button
              type="button"
              data-testid="battles-tutorial-dismiss"
              onClick={dismissTutorialOffer}
              className="min-h-[44px] rounded-lg border border-line bg-surf-4 px-3 text-xs font-semibold text-text-2 hover:bg-surf-3 hover:text-text-1"
            >
              {t("tut.offer.dismiss", "Not now")}
            </button>
          </div>
        </div>
      )}
      {onAction && <AlliancePanel state={state} now={now} token={token} onAction={onAction as (fn: () => Promise<GameResult>, label: string) => void} />}
      {(state.beachheads ?? []).length > 0 && (
        <BeachheadDoor state={state} onEnter={onEnterBeachhead} />
      )}
      <ActiveBattles state={state} now={now} token={token} onDecision={onDecision} onAction={onAction} tutorialEnabled={tutorial ?? true} muted={muted} onOpenArena={onOpenArena} onOpenBattle={setBattleOrigin} />
      <div className="rounded-xl border border-line bg-surf-2/40 dial-plate">
        <h3 className="mb-2 text-sm font-semibold text-text-1">{t("battles.battleLogTitle", "Battle log")}</h3>
        <BattleLog state={state} reports={state.battleReports ?? []} onOpenBattle={setBattleOrigin} />
      </div>
      {battleOrigin && (
        <BattleReportBattleView state={state} origin={battleOrigin} onBack={() => setBattleOrigin(null)} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* BEACHHEAD DOOR (Slice 1) — the Battles tab's compact summary of the
 * front: the beachhead's name, a one-line strength read from the same
 * beachheadSummary the wide view renders, and an Enter button that
 * navigates to the full-screen BeachheadPage. The full view no longer
 * lives embedded in this tab — one module, one page.                 */
/* ------------------------------------------------------------------ */
function BeachheadDoor({ state, onEnter }: { state: GameState; onEnter?: () => void }) {
  const t = useT();
  const bh = (state.beachheads ?? [])[0];
  if (!bh) return null;
  const viewer: ControllerRef = {
    colonyId: state.gameId ?? "",
    colonyName: state.playerName ?? "Commander",
    worldId: state.gameId ?? "home",
  };
  const s = beachheadSummary(bh, viewer);
  return (
    <div className="rounded-xl border border-line bg-surf-2/40 dial-plate" data-testid="battles-beachhead-door">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text-1">
            <Icon name="emblem" size={16} /> {bh.name} — {t("beachhead.wideTitle", "The Wide Picture")}
          </h3>
          <p className="mt-0.5 text-xs text-text-3">
            {t("beachhead.doorLine", "You hold {mine} · others hold {others} · {empty} empty doors · {conv} converting — {total} bunkers on the front.", {
              mine: s.heldByViewer,
              others: s.heldByOthers,
              empty: s.empty,
              conv: s.converting + s.contested,
              total: s.total,
            })}
          </p>
        </div>
        {onEnter && (
          <button
            type="button"
            onClick={onEnter}
            data-testid="battles-beachhead-enter"
            className="min-h-[44px] rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-amber-400/20"
          >
            {t("beachhead.enter", "⚔️ Enter the beachhead")}
          </button>
        )}
      </div>
    </div>
  );
}