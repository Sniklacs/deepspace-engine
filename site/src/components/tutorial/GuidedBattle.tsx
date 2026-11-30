// GUIDED BATTLE — Act One, mounted. The training scene (the game's own
// demo muster, re-stacked forgiving — see game/tutorial/training-scene.ts)
// plays on the REAL battle scene, full screen, exactly as a live battle
// does. The lesson card rides at the lower-left; the battle observer folds
// the scene's shared UI store into tutorial-bus events, so a step advances
// only when the player truly did the thing — selected the squad, gave the
// order the judge accepted, set the cover, focused the troop, took the
// helm.
//
// Exits, per the Exit Law: the scene's own ✕ leaves the battle (and ends
// the run, progress kept). The card's Leave ends only the LESSONS — the
// scene stays open as free-play practice, because leaving a teacher must
// never eject a player from a fight they chose to be in.
import { useEffect, useMemo, useState } from "react";
import { BattleSceneFullscreen } from "../BattleScene/BattleSceneFullscreen";
import { useT } from "../i18n/I18n";
import type { BattleSpeed, CrewMember } from "../../game/war/battle-scene-ui-store";
import { sceneUISnapshot, setBattleSpeed, setManual, subscribeSceneUI } from "../../game/war/battle-scene-ui-store";
import { noteTutEvent, subscribeTutEvents } from "../../game/tutorial/framework";
import { tutDemoDriver } from "../../game/tutorial/demo-driver";
import { eventsFromSceneSnapshots, eventsFromWindowSnapshots } from "../../game/tutorial/battle-observer";
import { subscribeWindows, windowSnapshot } from "../../game/windows/window-store";
import { buildTrainingScene } from "../../game/tutorial/training-scene";
import { closeGuidedBattle, markVoiceConfigured, useTutorial } from "../../game/tutorial/ui-store";
import { currentStep } from "../../game/tutorial/framework";
import { TUT_ACTS } from "../../game/tutorial/acts";
import { sanitizeSquadBook } from "../../game/war/squads";
import { YourCommandsPanel } from "../YourCommandsPanel";
import TutorialCard from "./TutorialCard";
import LessonCardDock from "./LessonCardDock";
import DemoRunner from "./DemoRunner";

export default function GuidedBattle({
  crew,
  attackerRace,
  defenderRace,
}: {
  crew?: CrewMember[];
  attackerRace?: string | null;
  defenderRace?: string | null;
}) {
  const scene = useMemo(() => buildTrainingScene(Date.now()), []);
  const tut = useTutorial();
  const { cardOpen } = tut;
  // THE VOICE GATE (owner, Nov 11 2026): while the comms lesson stands
  // on its configure step, the recorder panel itself mounts under the
  // card — the player enrolls + tests right here, in the battle, and
  // the panel's onConfigured is what opens the gate. The drill has no
  // account, so the squad book is the default one and squad NAMES ride
  // the honest seam line (renaming lives in Formations, with a save);
  // the enrollment — the gate's substance — is device-local and real.
  const stepNow = tut.run ? currentStep(TUT_ACTS, tut.run) : null;
  const showConfigPanel = cardOpen && stepNow?.done.kind === "configure";
  // THE GATE ALREADY STANDING (Nov 19 2026): the configure step
  // completes when the panel REPORTS — but a commander whose voice
  // already stands (configured before this lesson, or on a resumed
  // run) would stand on the step with nothing left to report, and
  // Skip is gate-blocked: a soft-lock. If the flag already stands
  // when the step mounts, report it through the same door.
  const voiceAlreadyConfigured = !!tut.progress.voiceConfigured;
  useEffect(() => {
    if (showConfigPanel && voiceAlreadyConfigured) markVoiceConfigured();
  }, [showConfigPanel, voiceAlreadyConfigured]);
  const t = useT();
  // THE SPOKEN CHARGE'S SAFETY VALVE (owner, Nov 19 2026): while the
  // comms lesson's speak-charge step stands, count the comms misses
  // the scene reports (a line nobody claimed). At two, the same order
  // is offered as a TAP under the card — no shame, no stall; the tap
  // goes through the same comms door and completes the step as the
  // player's own order.
  const onChargeStep = cardOpen && stepNow?.id === "speak-charge";
  const [chargeMisses, setChargeMisses] = useState(0);
  useEffect(() => {
    if (!onChargeStep) {
      setChargeMisses(0);
      return;
    }
    return subscribeTutEvents((ev) => {
      if (ev.name === "voice-miss") setChargeMisses((n) => n + 1);
    });
  }, [onChargeStep]);

  // THE DOOR (spec D5): the training scene runs at REALTIME pace — a new
  // player's first fight cannot spend two wall-minutes marching at SLOW.
  // The global SLOW default for real battles is untouched: the pace is
  // set for this mount only and the player's own preference is restored
  // on unmount (the pace lesson teaches against this contrast).
  useEffect(() => {
    const prev: BattleSpeed = sceneUISnapshot().battleSpeed;
    setBattleSpeed("realtime");
    return () => {
      setBattleSpeed(prev);
    };
  }, []);

  // TROOPS MANUAL AT START (owner ruling 2026-11-05): the drill opens
  // with the helm in the player's hand — MANUAL command mode, so nothing
  // and nobody moves until he orders it. Set for this mount only; his
  // own preference is restored on unmount. The modes lesson teaches
  // against this contrast: he starts manual, tries AUTO, takes the helm
  // back himself.
  useEffect(() => {
    const prevManual = sceneUISnapshot().manual;
    setManual(true);
    return () => {
      setManual(prevManual);
    };
  }, []);

  useEffect(() => {
    let prev = sceneUISnapshot();
    return subscribeSceneUI(() => {
      const next = sceneUISnapshot();
      const events = eventsFromSceneSnapshots(prev, next);
      prev = next;
      for (const ev of events) noteTutEvent(ev);
    });
  }, []);

  // The desk is part of the craft (mastery act): a battle window opening
  // is an observable commander action, folded in through the same bus.
  useEffect(() => {
    let prev = windowSnapshot();
    return subscribeWindows(() => {
      const next = windowSnapshot();
      const events = eventsFromWindowSnapshots(prev, next);
      prev = next;
      for (const ev of events) noteTutEvent(ev);
    });
  }, []);

  return (
    <>
      <BattleSceneFullscreen
        scene={scene}
        onClose={closeGuidedBattle}
        crew={crew}
        attackerRace={attackerRace}
        defenderRace={defenderRace ?? "chorus"}
      />
      {cardOpen && (
        <LessonCardDock variant="battle" testid="guided-battle-card">
          <TutorialCard />
        </LessonCardDock>
      )}
      {showConfigPanel && (
        <div
          data-testid="tutorial-config-panel"
          className="fixed inset-x-2 bottom-[248px] z-[125] max-h-[46vh] overflow-y-auto rounded-2xl border border-amber-300/35 bg-[#0b0e14]/95 p-3 shadow-2xl"
        >
          <YourCommandsPanel squads={sanitizeSquadBook(undefined)} onConfigured={markVoiceConfigured} />
        </div>
      )}
      {onChargeStep && chargeMisses >= 2 && (
        <div
          data-testid="tutorial-charge-fallback"
          className="fixed inset-x-2 bottom-[248px] z-[125] rounded-2xl border border-amber-300/35 bg-[#0b0e14]/95 p-3 shadow-2xl"
        >
          <p className="text-[12px] leading-snug text-zinc-200">
            {t("tut.chargeFallback", "The radio didn't catch that — it happens to every commander. The order stands ready as a tap instead:")}
          </p>
          <button
            type="button"
            data-testid="tutorial-charge-tap"
            onClick={() => tutDemoDriver()?.voiceOrder("All squads, charge the line")}
            className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-lg bg-red-600 px-4 text-[13px] font-extrabold uppercase tracking-wider text-white active:scale-[0.98]"
          >
            {t("tut.chargeFallbackBtn", "⚔️ Tap the order: All squads — charge the line")}
          </button>
        </div>
      )}
      {/* The demonstration performer (tutorial-rebuild, Nov 11 2026):
          mounted only here, beside the training scene — Vaskar's shows
          happen in the schoolroom, never in a live battle. */}
      <DemoRunner battleId={scene.id} />
    </>
  );
}
