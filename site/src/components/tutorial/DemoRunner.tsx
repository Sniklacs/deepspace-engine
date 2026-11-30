// ============================================================================
// THE DEMONSTRATION (tutorial-rebuild, owner Nov 11 2026: SHOW, DON'T
// WALL — "if he has to auto open boxes and show what to do and to move
// players, then make it happen").
//
// Inside the tutorial only, Vaskar PERFORMS before the player does: a
// visible coach pointer travels to the control he is naming (smooth,
// eased — Art First), the real window opens through the window store's
// own doors, a real squad moves through the battle scene's own judged
// order door (filed honestly as a demonstration — it neither wakes the
// drill nor counts as the player's action; see game/tutorial/
// demo-driver.ts and the "demo" order kind). Then everything is put
// back the way it was, and the paired step hands the same move to the
// player.
//
// The performances live here, in the guided-battle host: this component
// mounts only beside the training scene, and the scene registers its
// demo driver only while guided. A live battle can never be performed
// in. A performance whose target is missing (a window kind renamed, the
// scout's list not ready) DEGRADES to pointing at the tab — the lesson
// still completes, because the teaching was the showing.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import type { DemoAction } from "../../game/tutorial/framework";
import { tutDemoDriver } from "../../game/tutorial/demo-driver";
import {
  cancelDemoPerformance,
  finishDemoPerformance,
  tutorialSnapshot,
  useTutorial,
} from "../../game/tutorial/ui-store";
import { closeWindowsOfKind, openWindow } from "../../game/windows/window-store";
import { sceneUISnapshot, setCommsStashed } from "../../game/war/battle-scene-ui-store";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface PointerState {
  x: number;
  y: number;
  tap: boolean;
  seq: number;
}

/** The coach pointer: a gloved hand in a ring that GLIDES to its target
 *  (CSS transition, eased) and pulses when it "taps". */
function CoachPointer({ state }: { state: PointerState }) {
  return (
    <div
      data-testid="coach-pointer"
      aria-hidden="true"
      className="pointer-events-none fixed z-[200]"
      style={{
        left: 0,
        top: 0,
        transform: `translate(${state.x - 22}px, ${state.y - 8}px)`,
        transition: "transform 700ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <div className="relative flex h-11 w-11 items-center justify-center">
        {state.tap && (
          <span
            key={state.seq}
            className="absolute inset-0 animate-ping rounded-full border-2 border-amber-300"
          />
        )}
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-200/70 bg-black/60 text-[19px] shadow-xl backdrop-blur-sm">
          👆
        </span>
      </div>
    </div>
  );
}

export default function DemoRunner({ battleId }: { battleId: string }) {
  const { demoRequest } = useTutorial();
  const [pointer, setPointer] = useState<PointerState | null>(null);
  const seqRef = useRef(0);
  const runningKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!demoRequest) return;
    if (runningKeyRef.current === demoRequest.key) return;
    runningKeyRef.current = demoRequest.key;
    const key = demoRequest.key;
    const action = demoRequest.action;

    const point = async (x: number, y: number, holdMs: number, tap = false) => {
      seqRef.current += 1;
      setPointer({ x, y, tap, seq: seqRef.current });
      await sleep(holdMs);
    };
    const pointAtEl = async (el: Element | null, holdMs: number, tap = false): Promise<boolean> => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      await point(r.left + r.width / 2, r.top + r.height / 2, holdMs, tap);
      return true;
    };
    const pointAtTestid = (testid: string, holdMs: number, tap = false) =>
      pointAtEl(document.querySelector(`[data-testid="${testid}"]`), holdMs, tap);

    const perform = async (act: DemoAction) => {
      if (act === "squads-window") {
        await pointAtTestid("rail-tab-squads", 650, true);
        openWindow("battle-squads", { titleFallback: "Squads", props: { battleId } });
        await sleep(550);
        const row = document.querySelector('[data-testid="battle-squads-list"] > *');
        if (!(await pointAtEl(row, 1200))) await pointAtTestid("battle-squads-list", 900);
        closeWindowsOfKind("battle-squads");
        await sleep(300);
      } else if (act === "move") {
        const driver = tutDemoDriver();
        const canvas = document.querySelector("canvas");
        if (!driver || !canvas) {
          // No driver (shouldn't happen in the training scene): point
          // at the field and call it shown — never stall the lesson.
          if (canvas) await pointAtEl(canvas, 900);
          return;
        }
        const squadId = driver.squadIdForVector("MAIN");
        const centroid = squadId ? driver.squadCentroid(squadId) : null;
        if (!squadId || !centroid) return;
        const rect = canvas.getBoundingClientRect();
        // Select through the scene's own selection, then gesture from
        // the squad's ground toward the enemy (up-screen): the pointer
        // is theater at canvas fractions; the ORDER is exact, in world
        // coordinates, through the judged door.
        driver.selectSquad(squadId);
        await point(rect.left + rect.width * 0.5, rect.top + rect.height * 0.68, 800);
        const dest = {
          x: Math.min(0.92, Math.max(0.08, centroid.x)),
          y: Math.max(0.5, centroid.y - 0.07),
        };
        await point(rect.left + rect.width * 0.5, rect.top + rect.height * 0.52, 650, true);
        driver.demoMove(squadId, dest);
        await sleep(1100);
      } else if (act === "enemy-forces") {
        if (!sceneUISnapshot().scoutIntelReady) {
          // The scout hasn't reported: the honest performance is the
          // pointing itself (the tab answers with its refusal today).
          await pointAtTestid("rail-tab-enemy-forces", 1300, true);
          return;
        }
        await pointAtTestid("rail-tab-enemy-forces", 650, true);
        openWindow("battle-enemy-forces", { titleFallback: "Enemy Forces", props: { battleId } });
        await sleep(550);
        if (!(await pointAtTestid("battle-enemy-forces-list", 1100))) {
          await pointAtEl(document.querySelector('[data-kind="battle-enemy-forces"]'), 900);
        }
        closeWindowsOfKind("battle-enemy-forces");
        await sleep(300);
      } else if (act === "controls") {
        await pointAtTestid("rail-tab-controls", 650, true);
        openWindow("battle-controls", { titleFallback: "Battle controls", props: { battleId } });
        await sleep(550);
        await pointAtEl(document.querySelector('[data-kind="battle-controls"]'), 1100);
        closeWindowsOfKind("battle-controls");
        await sleep(300);
      } else if (act === "commands-config") {
        // THE VOICE GATE's demo (owner 2026-11-11): Vaskar opens the
        // Commands window — the full list, standard + your own — and
        // holds it a beat, then puts it away: the player's own
        // recording happens in the panel under the card, next step.
        openWindow("commands");
        await sleep(550);
        await pointAtEl(document.querySelector('[data-kind="commands"]'), 1400);
        closeWindowsOfKind("commands");
        await sleep(300);
      } else if (act === "comms-order") {
        // THE TUTOR USES COMMS FIRST (owner, Nov 19 2026): the
        // adjutant gives a REAL order over the radio — his bubble in
        // his voice, the dispatch through the scene's own comms door,
        // the squad's receipt on the rail, and its boots moving. The
        // player watches the whole circuit once before the lesson
        // ever asks him to speak. Comms is left open: the lesson
        // continues inside it.
        await pointAtTestid("rail-tab-comms", 650, true);
        setCommsStashed(false);
        await sleep(600);
        await pointAtTestid("voice-input", 900);
        const driver = tutDemoDriver();
        if (driver) driver.voiceOrder("Squad 1, advance 40 paces", true);
        await sleep(1900);
      } else if (act === "comms") {
        await pointAtTestid("rail-tab-comms", 650, true);
        setCommsStashed(false);
        await sleep(550);
        await pointAtTestid("voice-input", 1000);
        await pointAtTestid("voice-mic", 750);
        await pointAtTestid("comms-button", 750);
        // Put the radio back the way it was — opening it himself is
        // the player's very next step.
        setCommsStashed(true);
        await sleep(300);
      }
    };

    void (async () => {
      try {
        await perform(action);
      } catch {
        // A performance that throws mid-show still ends the step —
        // the lesson must never wedge on its own theater.
      }
      setPointer(null);
      runningKeyRef.current = null;
      if (tutorialSnapshot().demoRequest?.key === key) finishDemoPerformance(key);
    })();

    return () => {
      // The host went away mid-performance: drop the request so a
      // remount doesn't inherit a show nobody is watching.
      if (tutorialSnapshot().demoRequest?.key === key) cancelDemoPerformance(key);
      runningKeyRef.current = null;
      setPointer(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoRequest?.key]);

  return pointer ? <CoachPointer state={pointer} /> : null;
}
