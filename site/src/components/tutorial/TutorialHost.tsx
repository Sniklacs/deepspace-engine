// TUTORIAL HOST — mounted once in the /play shell (and on the founding
// screens). Renders whatever the school currently needs: the guided battle
// scene when the battle act is open, otherwise the floating lesson card
// riding over the game while the player does the steps on the real pages.
// It also carries the school's newer doors (owner, Oct 17 2026): the
// first-visit walkthrough card (same corner, never at the same time —
// the gate sees to that) and the Learn overlay behind the Learn door.
// With nothing active it renders nothing — the school never nags uninvited.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CrewMember } from "../../game/war/battle-scene-ui-store";
import { noteTutEvent, placeWalked } from "../../game/tutorial/framework";
import {
  closePrologueReplay,
  doorDone,
  markDoorPrologueSeen,
  markPrologueServedThisSession,
  openSettingsBeat,
  prologueLoginServeDue,
  setStoryOpen,
  settingsBeatSeen,
  useTutorial,
} from "../../game/tutorial/ui-store";
import { useControlSurfaceActive } from "../../game/windows/float-yield";
import {
  deviceServerSnapshot,
  deviceSnapshot,
  subscribeDevice,
} from "../../game/i18n/device";
import { adjutantMet } from "../../game/adjutant";
import GuidedBattle from "./GuidedBattle";
import DoorPrologue from "./DoorPrologue";
import AdjutantMeet from "./AdjutantMeet";
import TutorialCard from "./TutorialCard";
import LessonCardDock from "./LessonCardDock";
import WalkthroughCard from "./WalkthroughCard";
import SettingsBeatCard from "./SettingsBeatCard";
import LearnOverlay from "./LearnOverlay";
import GameHallOverlay from "../GameHallOverlay";

export default function TutorialHost({
  crew,
  attackerRace,
  defenderRace,
  currentTab,
  appointmentDue,
}: {
  crew?: CrewMember[];
  attackerRace?: string | null;
  defenderRace?: string | null;
  /** the shell's current page — when a run starts, the page the player is
   *  already standing on counts as visited (they shouldn't have to leave
   *  and come back to satisfy a "go to" step). */
  currentTab?: string;
  /** THE APPOINTMENT'S SHADOW (Nov 8 2026): the Adjutant's appointment
   *  card is due to stand in this same corner (play.tsx computes the
   *  state-side measure). The Settings beat never stacks on a story
   *  beat: while the appointment is due, the beat waits. */
  appointmentDue?: boolean;
}) {
  const { run, battleOpen, cardOpen, walk, learnOpen, prologueReplayOpen, settingsBeatOpen, progress } = useTutorial();
  const surfaceActive = useControlSurfaceActive();
  // THE LANGUAGE GATE (fix, Nov 8 2026): the first-run picker is a
  // root-mounted full-screen overlay (LanguageGate, in __root) that
  // stands on every route while the device record is un-chosen — and
  // it is NOT one of SEAM L's clear-air terms. On a fresh device the
  // film served UNDERNEATH it: the gate's layer ate the Skip's taps
  // while the serving burned the session marker unseen (the
  // replication's L2 frame). The gate's standing state is the device
  // record itself — chosen or not — so the host subscribes to the
  // same record the gate reads, and the serve now WAITS for the gate
  // like it waits for a battle: the pick is a device change, this
  // subscription hears it, clearAir opens, and the serve lands at
  // that first clear moment with its Skip reachable.
  const deviceSettings = useSyncExternalStore(subscribeDevice, deviceSnapshot, deviceServerSnapshot);
  const languageGateStanding = !deviceSettings.chosen;
  const startedActRef = useRef<string | null>(null);

  // ======================================================================
  // THE STORY, DELIVERED IN THE SHELL (owner's grade, Nov 2 2026;
  // order reversed by his ruling of Nov 5 2026; the serving law
  // rewritten by his ruling of Nov 8 2026).
  //
  // The order is PROLOGUE → MEET → battle (DoorBattle carries the
  // same sequence on the signed-out side). The Nov 2 defect this
  // presenter exists for stands: a sequence wired only into DoorBattle
  // never reaches signed-in players, who live here in the shell.
  //
  // THE SERVING LAW (Nov 8 2026): "I want to see the prologue every
  // time I log in." The film auto-serves ONCE PER LOGIN, at the
  // shell's first clear moment, for every signed-in account — the
  // lifetime seen record no longer gates it (under the Nov 2/Nov 6
  // law an established player whose device had ever been served was
  // never served again; the owner himself had never seen it come in).
  // The one seam:
  //
  //   SEAM L — THE LOGIN SERVE: shell mounts only (currentTab set;
  //   this host also rides the founding screens, where there is no
  //   login session to serve), at the first CLEAR AIR — no battle up,
  //   no walkthrough card, no Learn overlay, no language gate
  //   standing — so nothing stacks on the story and the story stacks
  //   on nothing. A battle up at login
  //   is never interrupted: the serve waits, and the battle's close
  //   IS a clear-air change, so the film follows at that first clear
  //   moment, still once per login. (The Nov 2 seams B and C — the
  //   battle's two edges — are retired into this seam: the falling
  //   edge arrives here as clear air, and the rising edge no longer
  //   pre-empts a battle the player chose to enter.)
  //
  // Once per login is kept by ui-store's session marker
  // (prologueLoginServeDue), cleared at sign-out — not by the seen
  // record, which is still WRITTEN at the start (other readers use
  // it) but never read as a gate. The meet follows ONLY if this
  // device has not met him (adjutantMet — its own once-rule,
  // untouched): on a repeat login the film plays and the player is
  // simply back where he stood. The Skip stands the whole play.
  // ======================================================================
  const [storyPhase, setStoryPhase] = useState<"prologue" | "meet" | null>(null);
  const storyBegunRef = useRef(false);

  const beginStory = () => {
    // The one choke point the login serve flows through — so the
    // Settings toggle (owner 2026-11-06) and the per-login session
    // guard (owner 2026-11-08) are honored here once: toggle OFF, or
    // this login already served, and the story does not begin. The
    // replay doors never pass through here.
    if (storyBegunRef.current || !prologueLoginServeDue()) return;
    storyBegunRef.current = true;
    markPrologueServedThisSession();
    markDoorPrologueSeen();
    // Raised synchronously, not only by the mirror effect below: this
    // host's effects run before the shell's own (children first), and
    // the walkthrough veto reads the store in that same pass — the
    // story must already own the screen when it does.
    setStoryOpen(true);
    setStoryPhase("prologue");
  };

  // While the story is up it owns the screen in the store's eyes too:
  // the Daily Debrief's offer and the first-visit walkthroughs read
  // storyOpen and stand down (nothing stacks on the prologue). A
  // player-asked replay owns the screen by the same law.
  useEffect(() => {
    setStoryOpen(storyPhase !== null || prologueReplayOpen);
    return () => setStoryOpen(false);
  }, [storyPhase, prologueReplayOpen]);

  // SEAM L — the login serve, at the shell's first clear moment. A
  // battle closing, a walkthrough card dismissed, a Learn overlay
  // closing, the language gate answered: each is a clear-air change
  // and re-runs this effect, so a serve deferred by any of them lands
  // at the first clear moment.
  const clearAir = !battleOpen && !walk && !learnOpen && !languageGateStanding;
  useEffect(() => {
    if (currentTab === undefined) return; // shell mounts only
    if (storyPhase !== null || storyBegunRef.current) return;
    if (!clearAir) return;
    if (prologueLoginServeDue()) beginStory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, clearAir, storyPhase]);

  // ======================================================================
  // THE SETTINGS BEAT (owner, Nov 8 2026): "make sure that people know
  // what the settings area is — that they know that they can go and
  // change things. That's very important."
  //
  // Exactly once, the Adjutant tells a player his dials exist. The
  // gate is the school's own discipline, every clause a veto that
  // leaves the beat unconsumed for the next clear moment:
  //   · the home surface only (currentTab "colony" — this host's
  //     founding-screen mounts pass no tab, so the door/founding flow
  //     never sees it; the beat belongs to the first Cradle stand
  //     AFTER founding);
  //   · past the door's beginning, by the door's own measure
  //     (doorDone — the guided battle behind him, or a later session:
  //     the same line that releases the Debrief and the Cradle
  //     walkthrough, so the beginning stays as clear as its law
  //     demands);
  //   · the Cradle has already introduced itself (its walkthrough
  //     walked or skipped — home's purpose comes before its dials,
  //     and the two cards can never race for the corner);
  //   · clear air — no story (storyPhase), no battle, no walkthrough,
  //     no lesson card, no Learn overlay, no replay, no control
  //     surface standing (the FLOAT YIELD: a ground owns its corner);
  //   · the appointment is not due (play.tsx's measure) — a story
  //     beat owns the corner first, and the appointment's own due-ness
  //     carries the reverse clause for a beat already standing.
  // The record is ui-store's: served once, settled by either exit.
  // ======================================================================
  const beatClearAir =
    clearAir && !(run && cardOpen) && !prologueReplayOpen && storyPhase === null && !surfaceActive;
  useEffect(() => {
    if (currentTab !== "colony") return; // the home surface, shell mounts only
    if (settingsBeatOpen || settingsBeatSeen()) return;
    if (!beatClearAir) return;
    if (appointmentDue) return;
    if (!placeWalked(progress, "cradle")) return;
    if (!doorDone()) return;
    openSettingsBeat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, beatClearAir, storyPhase, appointmentDue, progress, settingsBeatOpen]);
  useEffect(() => {
    const actId = run && run.status === "active" ? run.actId : null;
    if (actId && startedActRef.current !== actId) {
      startedActRef.current = actId;
      if (currentTab) noteTutEvent({ name: "tab", orderKind: currentTab });
    }
    if (!actId) startedActRef.current = null;
  }, [run, currentTab]);
  return (
    <>
      {battleOpen && storyPhase === null ? (
        <GuidedBattle crew={crew} attackerRace={attackerRace} defenderRace={defenderRace} />
      ) : !battleOpen && storyPhase === null && run && cardOpen ? (
        // The card floats in the corner ABOVE the nav band (owner
        // 2026-10-24): it used to sit at bottom-3, squarely on the
        // bottom nav, eating the taps of the very first lesson it
        // was teaching. Nav + dock + safe area + its old 12px gap.
        // The dock is its window treatment (Window Law, Nov 2 2026):
        // draggable, foldable to a chip, put-away-able — same corner
        // when untouched.
        <LessonCardDock variant="shell" testid="tutorial-card-float">
          <TutorialCard />
        </LessonCardDock>
      ) : null}
      {/* First-visit walkthroughs ride the same corner as the lesson card
          (the gate guarantees they never share it) — and the Learn overlay
          rides above every layout, full-screen scenes included. */}
      {/* THE STORY VETO AT RENDER (small wires, Nov 9 2026): the offer
          gate already refuses to RAISE a walk while the story stands
          (play.tsx folds storyOpen into blocked, and SEAM L never
          serves over a standing walk) — this render gate is the same
          law read at the surface itself, the settings beat's
          discipline: if the story ever owns the screen while a walk
          stands, the card HIDES (unconsumed) and stands again when
          the story closes. */}
      {walk && storyPhase === null && !prologueReplayOpen ? (
        <div className="fixed bottom-[calc(var(--spacing-nav,64px)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-3 z-[120] w-[min(92vw,380px)]" data-testid="walkthrough-card-float">
          <WalkthroughCard />
        </div>
      ) : null}
      {/* THE SETTINGS BEAT (Nov 8 2026): the same corner, the same
          anchor — and never at the same time as anything else that
          rides it. The render gate re-checks the sky the opening gate
          checked: if a battle, a walkthrough, a lesson, a ground or
          the story claims the screen after the card was raised, the
          card HIDES (unconsumed — the record is written only by its
          own exits) and stands again at the next clear Cradle stand. */}
      {settingsBeatOpen &&
      currentTab === "colony" &&
      !walk &&
      !(run && cardOpen) &&
      !battleOpen &&
      !learnOpen &&
      !prologueReplayOpen &&
      storyPhase === null &&
      !surfaceActive ? (
        <div className="fixed bottom-[calc(var(--spacing-nav,64px)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-3 z-[120] w-[min(92vw,380px)]" data-testid="settings-beat-float">
          <SettingsBeatCard />
        </div>
      ) : null}
      <LearnOverlay />
      {/* THE GAME HALL (owner, Oct 17 2026) rides the same mount as the
          Learn overlay: shell-level, above every layout — its doors are
          the ribbon's pinned cluster and the Arena. */}
      <GameHallOverlay />
      {/* THE STORY (see the presenter above): the prologue film — a
          fixed full-screen surface in its own right — then the meet in
          the same fixed frame, and on its end the player is back in the
          shell exactly where he stood. Both pieces keep their own
          exits (the film's standing Skip; the meet's ✕/Skip) — the
          Exit Law rides along unchanged. */}
      {storyPhase === "prologue" ? (
        <DoorPrologue onDone={() => setStoryPhase(adjutantMet() ? null : "meet")} />
      ) : storyPhase === "meet" ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#070910]">
          <AdjutantMeet onDone={() => setStoryPhase(null)} />
        </div>
      ) : null}
      {/* THE REPLAY (owner's ruling, Nov 6 2026): the hard button's
          film. It renders ONLY the film — no meet follows a replay,
          no phase moves, nothing resets — and its end (or its own
          standing Skip) simply lowers the flag, leaving the player
          on the surface he stood on. Never over a battle or the
          auto-served story: those own the screen first, by the same
          never-stack rule the story seams keep. */}
      {prologueReplayOpen && storyPhase === null && !battleOpen ? (
        <DoorPrologue onDone={closePrologueReplay} />
      ) : null}
    </>
  );
}
