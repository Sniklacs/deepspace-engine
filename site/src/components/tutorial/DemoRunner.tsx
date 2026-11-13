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
//
// THE DWELL (owner, Nov 13 2026 — framework §3d): what a performance
// opens STAYS OPEN to be read. The pointing is the show (seconds); the
// standing is the teaching (TUTORIAL_DWELL_MS from the opening). Only
// when the stand ends — the dwell runs out, or the player takes the
// window away himself — is everything put back and the step handed to
// the player, whose own opening must be a fresh edge the battle
// observer can hear. Before this ruling the windows closed on the
// pointing's own sleeps: up, pointed at, and bam — gone in ~2 s.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import { TUTORIAL_DWELL_MS, type DemoAction } from "../../game/tutorial/framework";
import { tutDemoDriver } from "../../game/tutorial/demo-driver";
import {
  cancelDemoPerformance,
  finishDemoPerformance,
  tutorialSnapshot,
  useTutorial,
} from "../../game/tutorial/ui-store";
import { closeWindowsOfKind, openWindow, windowSnapshot } from "../../game/windows/window-store";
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

    /** THE DWELL (framework §3d): stand with what the performance
     *  opened until the dwell has run from its opening, the player
     *  takes it away himself (closed or folded — his tap is his
     *  "seen it", and the performance completes at once), or the
     *  lesson moves on without this performance (skip / leave — the
     *  request is no longer ours). Returns false only when abandoned:
     *  a stale performance must never advance a step it no longer
     *  belongs to. The coach hand leaves before the stand begins —
     *  it pointed; the window is what's being read now. */
    const holdDwell = async (openedAt: number, isGone: () => boolean): Promise<boolean> => {
      setPointer(null);
      while (Date.now() - openedAt < TUTORIAL_DWELL_MS) {
        if (tutorialSnapshot().demoRequest?.key !== key) return false;
        if (isGone()) return true;
        await sleep(250);
      }
      return tutorialSnapshot().demoRequest?.key === key;
    };
    const windowGone = (kind: string) => () =>
      !windowSnapshot().windows.some((w) => w.kind === kind && !w.minimized);

    /** Performs the show. Resolves true when the performance honestly
     *  completed (shown, stood its dwell or the player's dismissal,
     *  put back) — the caller then advances the step. False when the
     *  lesson abandoned the performance mid-stand; everything is
     *  still put back, the step is simply not ours to advance. */
    const perform = async (act: DemoAction): Promise<boolean> => {
      if (act === "squads-window") {
        await pointAtTestid("rail-tab-squads", 650, true);
        const openedAt = Date.now();
        openWindow("battle-squads", { titleFallback: "Squads", props: { battleId } });
        await sleep(550);
        const row = document.querySelector('[data-testid="battle-squads-list"] > *');
        if (!(await pointAtEl(row, 1200))) await pointAtTestid("battle-squads-list", 900);
        const held = await holdDwell(openedAt, windowGone("battle-squads"));
        closeWindowsOfKind("battle-squads");
        await sleep(300);
        return held;
      } else if (act === "move") {
        const driver = tutDemoDriver();
        const canvas = document.querySelector("canvas");
        if (!driver || !canvas) {
          // No driver (shouldn't happen in the training scene): point
          // at the field and call it shown — never stall the lesson.
          if (canvas) await pointAtEl(canvas, 900);
          return true;
        }
        const squadId = driver.squadIdForVector("MAIN");
        const centroid = squadId ? driver.squadCentroid(squadId) : null;
        if (!squadId || !centroid) return true;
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
        return true;
      } else if (act === "enemy-forces") {
        if (!sceneUISnapshot().scoutIntelReady) {
          // The scout hasn't reported: the honest performance is the
          // pointing itself (the tab answers with its refusal today).
          await pointAtTestid("rail-tab-enemy-forces", 1300, true);
          return true;
        }
        await pointAtTestid("rail-tab-enemy-forces", 650, true);
        const openedAt = Date.now();
        openWindow("battle-enemy-forces", { titleFallback: "Enemy Forces", props: { battleId } });
        await sleep(550);
        if (!(await pointAtTestid("battle-enemy-forces-list", 1100))) {
          await pointAtEl(document.querySelector('[data-kind="battle-enemy-forces"]'), 900);
        }
        const held = await holdDwell(openedAt, windowGone("battle-enemy-forces"));
        closeWindowsOfKind("battle-enemy-forces");
        await sleep(300);
        return held;
      } else if (act === "controls") {
        await pointAtTestid("rail-tab-controls", 650, true);
        const openedAt = Date.now();
        openWindow("battle-controls", { titleFallback: "Battle controls", props: { battleId } });
        await sleep(550);
        await pointAtEl(document.querySelector('[data-kind="battle-controls"]'), 1100);
        const held = await holdDwell(openedAt, windowGone("battle-controls"));
        closeWindowsOfKind("battle-controls");
        await sleep(300);
        return held;
      } else if (act === "commands-config") {
        // THE VOICE GATE's demo (owner 2026-11-11): Vaskar opens the
        // Commands window — the full list, standard + your own — and
        // it STANDS for the dwell to be read, then is put away: the
        // player's own recording happens in the panel under the card,
        // next step.
        const openedAt = Date.now();
        openWindow("commands");
        await sleep(550);
        await pointAtEl(document.querySelector('[data-kind="commands"]'), 1400);
        const held = await holdDwell(openedAt, windowGone("commands"));
        closeWindowsOfKind("commands");
        await sleep(300);
        return held;
      } else if (act === "comms") {
        await pointAtTestid("rail-tab-comms", 650, true);
        const openedAt = Date.now();
        setCommsStashed(false);
        await sleep(550);
        await pointAtTestid("voice-input", 1000);
        await pointAtTestid("voice-mic", 750);
        await pointAtTestid("comms-button", 750);
        // The radio stands open for the dwell — it is the thing being
        // taught — then goes back the way it was: opening it himself
        // is the player's very next step.
        const held = await holdDwell(openedAt, () => sceneUISnapshot().commsStashed);
        setCommsStashed(true);
        await sleep(300);
        return held;
      }
      return true;
    };

    void (async () => {
      let completed = true;
      try {
        completed = await perform(action);
      } catch {
        // A performance that throws mid-show still ends the step —
        // the lesson must never wedge on its own theater.
        completed = true;
      }
      setPointer(null);
      runningKeyRef.current = null;
      if (completed && tutorialSnapshot().demoRequest?.key === key) finishDemoPerformance(key);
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
