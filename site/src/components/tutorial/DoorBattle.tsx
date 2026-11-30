// THE DOOR (door spec D1, Nov 1 2026) — the claim routes a visitor into
// the guided first battle BEFORE the account.
//
// Mounted by routes/play.tsx in place of the bare auth screen. When the
// visitor arrived by claiming a world on the landing StarMap (the door
// stash, game/door-stash.ts) and the battle act is unfinished on this
// device, the door sequence runs first — the training scene is built
// from constants and the school keeps its progress in localStorage, so
// everything the battle needs exists before any account does. The
// moment the scene closes (its own ✕ — leaving a fight is always one
// tap), the door is marked spent for the session: a player who bailed
// is never thrown back in on a reload, but a fresh claim re-arms the
// offer, and the act's localStorage progress means a finished battle is
// never re-served. Signup after the fight continues at founding with
// the claimed world remembered (spec D2).
//
// THE STORY ORDER (owner ruling, Nov 5 2026 — REVERSING the Nov 1
// order): "I don't want the battle scene in the beginning. I want the
// prolog first." The sequence is now: THE PROLOGUE plays (DoorPrologue
// — it brings the player into where they are and what they're doing);
// then THE MEET (AdjutantMeet — the teacher gets a face BEFORE he
// teaches, once per device); then THE BATTLE (he teaches it in person);
// and only when the player exits does the auth screen take its place:
// PROLOGUE → MEET → battle → signup. The prologue serves here whenever
// the toggle allows (owner 2026-11-08: the lifetime seen record no
// longer gates serving — it is marked at the start as a record, and
// the serving also marks the login session served, so the shell does
// not serve the new player twice); a device that has done the whole
// door goes straight to the account.
import { useEffect, useRef, useState, type ReactNode } from "react";
import GuidedBattle from "./GuidedBattle";
import DoorPrologue from "./DoorPrologue";
import AdjutantMeet from "./AdjutantMeet";
import { WindowHost } from "../windows/WindowHost";
import { adjutantMet } from "../../game/adjutant";
import {
  markDoorPrologueSeen,
  markPrologueServedThisSession,
  prologueShouldAutoplay,
  startTutorialAct,
  tutorialActComplete,
  useTutorial,
} from "../../game/tutorial/ui-store";
import { doorSpent, markDoorSpent, readDoorStash } from "../../game/door-stash";
import { KNOWN_SERVERS } from "../../game/servers";

export default function DoorBattle({ children }: { children: ReactNode }) {
  const { battleOpen } = useTutorial();
  const [phase, setPhase] = useState<"check" | "battle" | "prologue" | "meet" | "auth">("check");
  const startedRef = useRef(false);

  // The battle act starts only when the battle phase actually begins —
  // the story beats ahead of it must not arm the school early.
  const enterBattle = () => {
    startedRef.current = true;
    startTutorialAct("battle");
    setPhase("battle");
  };

  useEffect(() => {
    const stash = readDoorStash();
    if (stash?.door === "battle" && !doorSpent() && !tutorialActComplete("battle")) {
      // PROLOGUE FIRST (owner 2026-11-05): the story opens the door now.
      // The Settings toggle rides along (owner 2026-11-06): auto-play
      // OFF opens the door straight through — the film waits on its
      // replay doors instead, unmarked, until the player asks for it.
      if (prologueShouldAutoplay()) {
        markDoorPrologueSeen();
        // This serving IS the login session's one serving (owner
        // 2026-11-08): when the new player signs up and the shell
        // mounts in this same session, its login serve stands down —
        // the film never doubles up on him.
        markPrologueServedThisSession();
        setPhase("prologue");
      } else if (!adjutantMet()) {
        setPhase("meet");
      } else {
        enterBattle();
      }
    } else {
      setPhase("auth");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The scene closed — by finishing the act and leaving the free-play
  // field, or by bailing mid-lesson. The story already ran ahead of the
  // battle, so the account follows directly.
  useEffect(() => {
    if (phase === "battle" && startedRef.current && !battleOpen) {
      markDoorSpent();
      setPhase("auth");
    }
  }, [phase, battleOpen]);

  if (phase === "check") {
    // One breath while the stash is read — the same dark the landing
    // wears, never a flash of the form a fighter is about to skip.
    return <div className="min-h-screen bg-[#070910]" />;
  }
  if (phase === "prologue") {
    // The film ends (or is skipped) — the meet comes next, unless this
    // device has already met him; then straight to the battle.
    return (
      <DoorPrologue
        onDone={() => (adjutantMet() ? enterBattle() : setPhase("meet"))}
      />
    );
  }
  if (phase === "battle") {
    const server = KNOWN_SERVERS.find((s) => s.id === readDoorStash()?.world);
    return (
      <>
        {/* The battle's windows (the Squads window first of all — the
            player opens it himself from the highlighted rail tab, and
            Lesson 1 teaches from its rows) are rendered by a WindowHost,
            and the shell's host does not exist before the account. This
            ctx=null host renders the battle kinds only; the scene closes
            its windows on unmount, so nothing lingers over the auth
            screen. */}
        <WindowHost ctx={null} />
        <GuidedBattle attackerRace={server?.raceId ?? null} defenderRace="chorus" />
      </>
    );
  }
  if (phase === "meet") {
    return <AdjutantMeet onDone={() => enterBattle()} />;
  }
  return <>{children}</>;
}
