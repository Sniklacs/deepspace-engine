// TUTORIAL FRAMEWORK — the school's contract.
// The machine is patient (only the CURRENT step can be satisfied), honest
// (event steps can't be buttoned through), and forgiving (skip is always
// available, completion persists, done never re-nags). The acts data is
// audited like doctrine: purpose before mechanics, everywhere, and the
// battle act provably teaches the owner's seven curriculum points.
import { describe, expect, test } from "bun:test";
import {
  applyTutEvent,
  completeConfigureStep,
  completeDemoStep,
  confirmTutStep,
  currentStep,
  decodeProgress,
  encodeProgress,
  freshProgress,
  isActComplete,
  learnCoachMark,
  newRun,
  nextCoachMark,
  recordLesson,
  recommendedAct,
  resumeLessonIndex,
  skipTutLesson,
  stepMatchesEvent,
  type TutAct,
  type TutEvent,
  type TutRun,
  type TutStep,
} from "./framework";
import { TUT_ACTS, BATTLE_ACT, BATTLE_MASTERY_ACT } from "./acts";
import { eventsFromSceneSnapshots, eventsFromWindowSnapshots } from "./battle-observer";
import type { WindowInstance } from "../windows/window-store";
import { closeGuidedBattle, exitTutorialRun, openLearn, startTutorialAct, tutorialSnapshot } from "./ui-store";
import { noteTutEvent } from "./framework";
import { buildTrainingScene } from "./training-scene";
import { buildDemoScene } from "../war/battle-scene-model";
import { sceneUISnapshot, type SceneUIState } from "../war/battle-scene-ui-store";

function runAt(actId: string, lesson: number, step: number): TutRun {
  return { actId, lesson, step, status: "active" };
}

/** Structural event membership (the guard's matcher typing lacks the
 *  containment matchers — a boolean keeps this suite inside the budget). */
function hasEvent(evs: unknown[], want: unknown): boolean {
  const w = JSON.stringify(want);
  return evs.some((e) => JSON.stringify(e) === w);
}

describe("step machine", () => {
  test("a read step advances on confirm; demo and event steps refuse the button", () => {
    // battle lesson 0 step 0 is a read
    let run = newRun("battle");
    expect(currentStep(TUT_ACTS, run)?.done.kind).toBe("read");
    run = confirmTutStep(run, TUT_ACTS);
    expect([run.lesson, run.step]).toEqual([0, 1]);
    // step 1 is a DEMO step (tutorial-rebuild, owner 2026-11-11: Vaskar
    // shows first) — confirm must NOT advance it; only the performance does
    expect(currentStep(TUT_ACTS, run)?.done.kind).toBe("demo");
    expect([confirmTutStep(run, TUT_ACTS).lesson, confirmTutStep(run, TUT_ACTS).step]).toEqual([0, 1]);
    run = completeDemoStep(run, TUT_ACTS);
    expect([run.lesson, run.step]).toEqual([0, 2]);
    // step 2 is an event step (open the squads window) — confirm must NOT advance it
    expect(currentStep(TUT_ACTS, run)?.done.kind).toBe("event");
    const refused = confirmTutStep(run, TUT_ACTS);
    expect([refused.lesson, refused.step]).toEqual([0, 2]);
  });

  test("only a matching event advances an event step", () => {
    // lesson 0 step 2: the player opens the squads window himself (after
    // the demo showed him how) — a squad tap is the wrong event here
    const run = runAt("battle", 0, 2); // "open the squads window"
    const wrong = applyTutEvent(run, TUT_ACTS, { name: "squad", vector: "MAIN" });
    expect([wrong.lesson, wrong.step]).toEqual([0, 2]);
    const opened = applyTutEvent(run, TUT_ACTS, { name: "window", orderKind: "battle-squads" });
    expect([opened.lesson, opened.step]).toEqual([0, 3]);
    // step 3 is "touch a squad": an order is the wrong event, a
    // selection is the right one, and it closes the lesson
    const wrong2 = applyTutEvent(opened, TUT_ACTS, { name: "order", orderKind: "move", vector: "MAIN" });
    expect([wrong2.lesson, wrong2.step]).toEqual([0, 3]);
    const right = applyTutEvent(opened, TUT_ACTS, { name: "squad", vector: "MAIN" });
    expect([right.lesson, right.step]).toEqual([1, 0]);
  });

  test("vector matching honors a list (either flank satisfies the flank step)", () => {
    const run = runAt("battle", 3, 1); // entries (lesson 3 since the camera lesson took 1, Nov 19 2026): swing a flank
    const main = applyTutEvent(run, TUT_ACTS, { name: "order", orderKind: "move", vector: "MAIN" });
    expect([main.lesson, main.step]).toEqual([3, 1]);
    const flank = applyTutEvent(run, TUT_ACTS, { name: "order", orderKind: "move", vector: "FLANK_RIGHT" });
    expect([flank.lesson, flank.step]).toEqual([3, 2]);
  });

  test("order kind must match — a plain move is not a hot drop", () => {
    const run = runAt("battle", 3, 2); // entries: hot-drop the reserve
    const move = applyTutEvent(run, TUT_ACTS, { name: "order", orderKind: "move", vector: "RESERVE" });
    expect([move.lesson, move.step]).toEqual([3, 2]);
    const drop = applyTutEvent(run, TUT_ACTS, { name: "order", orderKind: "hotdrop", vector: "RESERVE" });
    expect([drop.lesson, drop.step]).toEqual([3, 3]);
  });

  test("skip lesson forgives the rest of the lesson and lands on the next", () => {
    const run = skipTutLesson(runAt("battle", 3, 0), TUT_ACTS);
    expect([run.lesson, run.step, run.status]).toEqual([4, 0, "active"]);
  });

  test("the finish step completes the act", () => {
    const last = BATTLE_ACT.lessons.length - 1;
    const run = confirmTutStep(runAt("battle", last, 0), TUT_ACTS);
    expect(run.status).toBe("complete");
  });

  test("a completed run ignores further events", () => {
    const done: TutRun = { actId: "battle", lesson: 0, step: 0, status: "complete" };
    expect(applyTutEvent(done, TUT_ACTS, { name: "squad" })).toBe(done);
  });
});

describe("progress + persistence", () => {
  test("codec round-trips and tolerates garbage", () => {
    let p = freshProgress();
    p = recordLesson(p, "battle", "vectors", BATTLE_ACT);
    p = { ...learnCoachMark(p, "drag"), offerDismissed: true };
    const back = decodeProgress(encodeProgress(p));
    expect(back.acts["battle"]?.lessons).toEqual(["vectors"]);
    expect(back.offerDismissed).toBe(true);
    expect(back.coach).toEqual(["drag"]);
    expect(decodeProgress("not json")).toEqual(freshProgress());
    expect(decodeProgress(null)).toEqual(freshProgress());
    expect(decodeProgress('{"acts":{"x":{"status":"bogus","lessons":[]}}}').acts).toEqual({});
  });

  test("resume index is the first unfinished lesson; completion is total", () => {
    let p = freshProgress();
    expect(resumeLessonIndex(p, BATTLE_ACT)).toBe(0);
    p = recordLesson(p, "battle", "vectors", BATTLE_ACT);
    expect(resumeLessonIndex(p, BATTLE_ACT)).toBe(1);
    expect(isActComplete(p, BATTLE_ACT)).toBe(false);
    for (const l of BATTLE_ACT.lessons) p = recordLesson(p, "battle", l.id, BATTLE_ACT);
    expect(isActComplete(p, BATTLE_ACT)).toBe(true);
    expect(p.acts["battle"]?.status).toBe("done");
    expect(resumeLessonIndex(p, BATTLE_ACT)).toBe(BATTLE_ACT.lessons.length);
  });

  test("the recommended act is the first incomplete one in lived order", () => {
    const founding = TUT_ACTS[0];
    let p = freshProgress();
    expect(recommendedAct(p, TUT_ACTS)?.id).toBe("founding");
    for (const l of founding.lessons) p = recordLesson(p, "founding", l.id, founding);
    expect(recommendedAct(p, TUT_ACTS)?.id).toBe("cradle");
  });
});

describe("coach marks", () => {
  test("they introduce in order, learn once, and never repeat", () => {
    let p = freshProgress();
    expect(nextCoachMark(p)).toBe("drag");
    p = learnCoachMark(p, "drag");
    expect(nextCoachMark(p)).toBe("resize");
    expect(learnCoachMark(p, "drag")).toBe(p); // idempotent — same object
    p = learnCoachMark(learnCoachMark(p, "resize"), "opacity");
    expect(nextCoachMark(p)).toBe("appearance");
    p = learnCoachMark(p, "appearance");
    expect(nextCoachMark(p)).toBeNull();
  });
});

describe("acts data — the comprehensibility audit, enforced", () => {
  test("every act and lesson states its purpose before its mechanics", () => {
    for (const act of TUT_ACTS) {
      expect(act.purpose.length).toBeGreaterThan(40);
      expect(act.lessons.length).toBeGreaterThan(0);
      const stepIds = new Set<string>();
      for (const lesson of act.lessons) {
        expect(lesson.purpose.length).toBeGreaterThan(30);
        expect(lesson.steps.length).toBeGreaterThan(0);
        for (const step of lesson.steps) {
          expect(step.body.length).toBeGreaterThan(20);
          expect(stepIds.has(`${lesson.id}/${step.id}`)).toBe(false);
          stepIds.add(`${lesson.id}/${step.id}`);
          if (step.done.kind === "event") expect(step.doLabel?.length ?? 0).toBeGreaterThan(10);
        }
      }
    }
  });

  test("the battle act teaches the owner's seven curriculum points", () => {
    const ids = BATTLE_ACT.lessons.map((l) => l.id);
    for (const want of ["vectors", "tap-move", "entries", "cover", "targeting", "modes", "commitment"]) {
      expect(ids.includes(want)).toBe(true);
    }
    const events = BATTLE_ACT.lessons.flatMap((l) =>
      l.steps.filter((s) => s.done.kind === "event").map((s) => JSON.stringify(s.done)),
    );
    // entries: flank move, reserve hot-drop, rear combat drop
    expect(events.some((e) => e.includes('"jumpdrop"'))).toBe(true);
    expect(events.some((e) => e.includes('"hotdrop"'))).toBe(true);
    expect(events.some((e) => e.includes("FLANK"))).toBe(true);
    // cover, focus, and taking the helm in MANUAL
    expect(events.some((e) => e.includes('"cover"'))).toBe(true);
    expect(events.some((e) => e.includes('"focus"'))).toBe(true);
    expect(events.some((e) => e.includes('"mode"') && e.includes('"manual"'))).toBe(true);
    // point, don't open (owner 2026-11-05): the player opens the squads
    // window himself in lesson one, and the modes lesson has him TRY
    // auto before he takes the helm back
    expect(events.some((e) => e.includes('"window"') && e.includes('"battle-squads"'))).toBe(true);
    expect(events.some((e) => e.includes('"mode"') && e.includes('"auto"'))).toBe(true);
    // the hero trap is taught (Hans's own corollary)
    const targeting = BATTLE_ACT.lessons.find((l) => l.id === "targeting");
    expect(targeting?.steps.some((s) => s.body.includes("hero") && s.body.includes("trap") || s.id === "the-hero-trap")).toBe(true);
  });
});

describe("battle observer", () => {
  const base = (): SceneUIState => sceneUISnapshot();

  test("an accepted judged order becomes an order event with kind + vector", () => {
    const prev = base();
    const next: SceneUIState = {
      ...prev,
      squads: [{ id: "A0", name: "Main Squad", alive: 10, total: 14 }],
      orderLog: [{ id: 99, squadName: "Main Squad", dest: "north", verdict: "accepted", kind: "move" }],
    };
    const evs = eventsFromSceneSnapshots(prev, next);
    // Nov 19 2026: the event also carries the logged destination —
    // a step can wait for one specific order (the spoken charge).
    expect(hasEvent(evs, { name: "order", orderKind: "move", vector: "MAIN", dest: "north" })).toBe(true);
  });

  test("a rejected order is an order-rejected event; comms chatter is ignored", () => {
    const prev = base();
    const next: SceneUIState = {
      ...prev,
      orderLog: [
        { id: 5, squadName: "Rear", dest: "—", verdict: "accepted", kind: "comms" },
        { id: 6, squadName: "Rear", dest: "north", verdict: "rejected", kind: "move", reason: "committed" },
      ],
    };
    const evs = eventsFromSceneSnapshots(prev, next);
    expect(evs).toEqual([{ name: "order-rejected" }]);
  });

  test("cover, focus (with the leader flag), selection, and mode flips are observed", () => {
    const prev = base();
    const next: SceneUIState = {
      ...prev,
      selectedSquadId: "A4",
      squadCover: { A1: "A0" },
      focusTargetId: "e7",
      enemyUnitIntel: [
        { id: "e7", squadId: "D", kind: "warden", hp01: 1, distToFriendly: 0.2, leader: true, name: "Kael" } as never,
      ],
      manual: true,
    };
    const evs = eventsFromSceneSnapshots(prev, next);
    expect(hasEvent(evs, { name: "squad", vector: "RESERVE" })).toBe(true);
    expect(hasEvent(evs, { name: "cover" })).toBe(true);
    expect(hasEvent(evs, { name: "focus", leader: true })).toBe(true);
    expect(hasEvent(evs, { name: "mode", orderKind: "manual" })).toBe(true);
  });

  test("no diff, no events — and a null prev teaches nothing", () => {
    const s = base();
    expect(eventsFromSceneSnapshots(s, s)).toEqual([]);
    expect(eventsFromSceneSnapshots(null, s)).toEqual([]);
  });
});

describe("step matching — the leader flag", () => {
  const step = (done: TutStep["done"]): TutStep => ({ id: "s", body: "a body long enough", done });

  test("a leader:false step refuses the crowned hero and accepts a troop", () => {
    const trapProof = step({ kind: "event", event: "focus", leader: false });
    expect(stepMatchesEvent(trapProof, { name: "focus", leader: true })).toBe(false);
    expect(stepMatchesEvent(trapProof, { name: "focus", leader: false })).toBe(true);
    expect(stepMatchesEvent(trapProof, { name: "focus" })).toBe(false);
  });

  test("a step that names no leader flag still accepts any focus (Act One)", () => {
    const open = step({ kind: "event", event: "focus" });
    expect(stepMatchesEvent(open, { name: "focus", leader: true })).toBe(true);
    expect(stepMatchesEvent(open, { name: "focus", leader: false })).toBe(true);
  });
});

describe("act completion is reachable — every act, driven end to end", () => {
  /** Fabricate the honest event a step's own spec describes. */
  function eventForStep(s: TutStep): TutEvent {
    const d = s.done;
    if (d.kind !== "event") throw new Error("not an event step");
    const ev: TutEvent = { name: d.event };
    if (d.orderKind !== undefined) ev.orderKind = d.orderKind;
    if (d.vector !== undefined) ev.vector = Array.isArray(d.vector) ? d.vector[0] : d.vector;
    if (d.leader !== undefined) ev.leader = d.leader;
    if (d.dest !== undefined) ev.dest = d.dest;
    return ev;
  }

  function driveAct(act: TutAct): TutRun {
    let run = newRun(act.id);
    for (let guard = 0; guard < 500 && run.status === "active"; guard++) {
      const s = currentStep(TUT_ACTS, run);
      expect(s).not.toBeNull();
      const next =
        s!.done.kind === "event"
          ? applyTutEvent(run, TUT_ACTS, eventForStep(s!))
          : s!.done.kind === "demo"
            ? completeDemoStep(run, TUT_ACTS)
            : s!.done.kind === "configure"
              ? completeConfigureStep(run, TUT_ACTS)
              : confirmTutStep(run, TUT_ACTS);
      // every step must be passable by its own honest means — a step the
      // machine refuses to advance on is a lesson that can never finish
      expect(next).not.toBe(run);
      run = next;
    }
    return run;
  }

  test("every act in the school can be driven to completion", () => {
    for (const act of TUT_ACTS) {
      expect(driveAct(act).status).toBe("complete");
    }
  });
});

describe("arena mastery act", () => {
  test("it rides directly behind Act One and is honestly labeled guided", () => {
    const idx = TUT_ACTS.findIndex((a) => a.id === "battle-mastery");
    expect(idx).toBeGreaterThan(0);
    expect(TUT_ACTS[idx - 1]?.id).toBe("battle");
    expect(BATTLE_MASTERY_ACT.level).toBe("guided");
    expect(BATTLE_MASTERY_ACT.lessons.map((l) => l.id)).toEqual([
      "the-clock",
      "the-wide-picture",
      "fire-discipline",
      "the-gunner",
      "siege-craft",
      "aimed-hate",
      "legality",
      "reports-and-windows",
      "how-battles-end",
      "the-helm-is-yours",
    ]);
  });

  test("every mastery mechanic is gated on the real action, not a button", () => {
    const specs = BATTLE_MASTERY_ACT.lessons.flatMap((l) =>
      l.steps
        .filter((s) => s.done.kind === "event")
        .map((s) => s.done as Extract<TutStep["done"], { kind: "event" }>),
    );
    const names = new Set(specs.map((s) => s.event));
    for (const want of [
      "zoom",
      "camera",
      "firemode",
      "stance",
      "turret",
      "siege-aim",
      "siege-hold",
      "target-link",
      "comms",
      "window",
      "order-rejected",
    ]) {
      expect(names.has(want)).toBe(true);
    }
    // the trap, proven: a focus step that refuses the crowned leader
    expect(specs.some((s) => s.event === "focus" && s.leader === false)).toBe(true);
    // exit-anytime, proven by hand: the act ends by returning the helm to AUTO
    expect(specs.some((s) => s.event === "mode" && s.orderKind === "auto")).toBe(true);
    // the desk step names the Controls window exactly
    expect(specs.some((s) => s.event === "window" && s.orderKind === "battle-controls")).toBe(true);
    // Act One's lessons, with the comms lesson the owner ordered
    // (2026-11-11) standing between commitment and the free field
    expect(BATTLE_ACT.lessons.map((l) => l.id)).toEqual([
      "vectors",
      "camera",
      "tap-move",
      "entries",
      "cover",
      "targeting",
      "modes",
      "commitment",
      "comms",
      "free-rein",
    ]);
  });

  test("the trap-proof step: a hero focus does not advance it, a troop focus does", () => {
    const lessonIdx = BATTLE_MASTERY_ACT.lessons.findIndex((l) => l.id === "aimed-hate");
    const stepIdx = BATTLE_MASTERY_ACT.lessons[lessonIdx].steps.findIndex(
      (s) => s.id === "eyes-past-the-crown",
    );
    const run = runAt("battle-mastery", lessonIdx, stepIdx);
    const hero = applyTutEvent(run, TUT_ACTS, { name: "focus", leader: true });
    expect([hero.lesson, hero.step]).toEqual([lessonIdx, stepIdx]);
    const troop = applyTutEvent(run, TUT_ACTS, { name: "focus", leader: false });
    expect([troop.lesson, troop.step]).toEqual([lessonIdx + 1, 0]);
  });

  test("starting the mastery act mounts the guided battle scene", () => {
    startTutorialAct("battle-mastery");
    expect(tutorialSnapshot().battleOpen).toBe(true);
    expect(tutorialSnapshot().run?.actId).toBe("battle-mastery");
    closeGuidedBattle();
    expect(tutorialSnapshot().battleOpen).toBe(false);
  });
});

describe("battle observer — mastery surface", () => {
  const base = (): SceneUIState => sceneUISnapshot();

  test("speed, camera and zoom changes are observed with their values", () => {
    const prev = base();
    expect(eventsFromSceneSnapshots(prev, { ...prev, battleSpeed: "realtime" })).toEqual([
      { name: "speed", orderKind: "realtime" },
    ]);
    expect(eventsFromSceneSnapshots(prev, { ...prev, cameraMode: "ground" })).toEqual([
      { name: "camera", orderKind: "ground" },
    ]);
    expect(eventsFromSceneSnapshots(prev, { ...prev, zoomLevel: 2 })).toEqual([{ name: "zoom" }]);
    expect(eventsFromSceneSnapshots(prev, { ...prev, mapNonce: prev.mapNonce + 1 })).toEqual([
      { name: "zoom" },
    ]);
  });

  test("taking a turret — or re-moding one — is observed; closing the cam is not a take", () => {
    const prev = base();
    const taken = eventsFromSceneSnapshots(prev, { ...prev, gunnerId: "t1", manual: true });
    expect(hasEvent(taken, { name: "turret" })).toBe(true);
    const held = eventsFromSceneSnapshots(prev, { ...prev, turretModes: { t1: "held" } });
    expect(hasEvent(held, { name: "turret" })).toBe(true);
    const closed = eventsFromSceneSnapshots({ ...prev, gunnerId: "t1" }, prev);
    expect(hasEvent(closed, { name: "turret" })).toBe(false);
  });

  test("fire discipline and stance changes are observed", () => {
    const prev = base();
    const fire = eventsFromSceneSnapshots(prev, { ...prev, squadFireMode: { A0: "hold" } });
    expect(hasEvent(fire, { name: "firemode" })).toBe(true);
    const stance = eventsFromSceneSnapshots(prev, {
      ...prev,
      squadStance: { A1: { holdPosition: true } },
    });
    expect(hasEvent(stance, { name: "stance" })).toBe(true);
  });

  test("siege aim, the master leash, and target assignment are observed", () => {
    const prev = base();
    const aim = eventsFromSceneSnapshots(prev, { ...prev, siegeAim: { x: 0.5, y: 0.4 } });
    expect(hasEvent(aim, { name: "siege-aim" })).toBe(true);
    const leash = eventsFromSceneSnapshots(prev, { ...prev, siegeHoldAll: true });
    expect(hasEvent(leash, { name: "siege-hold" })).toBe(true);
    const link = eventsFromSceneSnapshots(prev, { ...prev, squadTargets: { A2: ["e-siege"] } });
    expect(hasEvent(link, { name: "target-link" })).toBe(true);
    // unlinking is a release, not an assignment
    const unlink = eventsFromSceneSnapshots({ ...prev, squadTargets: { A2: ["e-siege"] } }, prev);
    expect(hasEvent(unlink, { name: "target-link" })).toBe(false);
  });
});

describe("window observer (mastery)", () => {
  function win(kind: WindowInstance["kind"], minimized = false): WindowInstance {
    return {
      id: `${kind}::${kind}`,
      kind,
      key: kind,
      titleKey: kind,
      titleFallback: kind,
      props: {},
      minimized,
      z: 1,
      size: null,
      pos: null,
      opacity: null,
    };
  }
  const snap = (windows: WindowInstance[]) => ({ windows, seq: windows.length });

  test("a battle window opening is a window event naming its kind", () => {
    expect(eventsFromWindowSnapshots(snap([]), snap([win("battle-controls")]))).toEqual([
      { name: "window", orderKind: "battle-controls" },
    ]);
  });

  test("restoring from the tray counts; chat never does; staying open does not re-fire", () => {
    const parked = snap([win("battle-squads", true)]);
    const restored = snap([win("battle-squads", false)]);
    expect(eventsFromWindowSnapshots(parked, restored)).toEqual([
      { name: "window", orderKind: "battle-squads" },
    ]);
    expect(eventsFromWindowSnapshots(snap([]), snap([win("chat")]))).toEqual([]);
    expect(eventsFromWindowSnapshots(restored, restored)).toEqual([]);
    expect(eventsFromWindowSnapshots(null, restored)).toEqual([]);
  });
});

describe("training scene", () => {
  const LINE = ["MAIN", "FLANK_LEFT", "FLANK_RIGHT"];

  test("manual start (owner 2026-11-05): line squads hold at their muster, both sides", () => {
    const scene = buildTrainingScene(1_000_000);
    for (const side of ["attacker", "defender"] as const) {
      const line = scene.units.filter((u) => u.side === side && LINE.includes(u.vector));
      expect(line.length).toBeGreaterThan(0);
      // On the field, holding, aimed at their own boots: no unit has
      // anywhere it means to be until the commander says so.
      expect(line.every((u) => u.state === "holding")).toBe(true);
      expect(line.every((u) => u.enterAtS === 0)).toBe(true);
      expect(line.every((u) => u.tx === u.x && u.ty === u.y)).toBe(true);
    }
  });

  test("staged squads never auto-enter: REAR + RESERVE wait for the player's order alone", () => {
    const scene = buildTrainingScene(1_000_000);
    const staged = scene.units.filter((u) => u.vector === "REAR" || u.vector === "RESERVE");
    expect(staged.length).toBeGreaterThan(0);
    // A year of scene-seconds: no sitting ever reaches it, and the value
    // stays finite so the scene object is JSON-safe end to end.
    expect(staged.every((u) => u.enterAtS === 365 * 24 * 3600)).toBe(true);
    expect(staged.every((u) => u.state === "staging")).toBe(true);
    const reserve = scene.units.filter((u) => u.side === "attacker" && u.vector === "RESERVE");
    expect(reserve.every((u) => u.onCall === true)).toBe(true);
  });

  test("the scene is flagged guided (the disarmed clock); the demo scene is not", () => {
    const now = 1_000_000;
    expect(buildTrainingScene(now).guided).toBe(true);
    expect(buildDemoScene(now).guided).toBeUndefined();
  });

  test("the garrison is forgiving — half the demo's strength, same engine", () => {
    const now = 1_000_000;
    const demo = buildDemoScene(now);
    const training = buildTrainingScene(now);
    const demoDef = demo.units.filter((u) => u.side === "defender");
    const trainDef = training.units.filter((u) => u.side === "defender");
    expect(trainDef.length).toBe(demoDef.length);
    for (let i = 0; i < demoDef.length; i++) {
      expect(trainDef[i].hp01).toBeCloseTo(Math.max(0.1, demoDef[i].hp01 * 0.5), 5);
    }
    expect(training.id).toBe("guided-first-battle");
  });

  test("the garrison stands shifted toward the field (door spec D5); its staged squads keep the shift", () => {
    const now = 1_000_000;
    const demo = buildDemoScene(now);
    const training = buildTrainingScene(now);
    const demoDef = demo.units.filter((u) => u.side === "defender");
    const trainDef = training.units.filter((u) => u.side === "defender");
    for (let i = 0; i < demoDef.length; i++) {
      // Every defender stands the D5 shift closer, line and staged alike.
      expect(trainDef[i].y).toBeCloseTo(Math.min(1.46, demoDef[i].y + 0.12), 5);
      if (!LINE.includes(demoDef[i].vector)) {
        // Staged defenders keep their (shifted) fighting destination.
        expect(trainDef[i].ty).toBeCloseTo(Math.min(1.46, demoDef[i].ty + 0.12), 5);
      }
    }
    // The attacker's muster positions never move — only destinations
    // were zeroed for its line squads (they hold where they stand).
    const demoAtk = demo.units.filter((u) => u.side === "attacker");
    const trainAtk = training.units.filter((u) => u.side === "attacker");
    for (let i = 0; i < demoAtk.length; i++) {
      expect(trainAtk[i].y).toBe(demoAtk[i].y);
      expect(trainAtk[i].x).toBe(demoAtk[i].x);
    }
  });
});

describe("the Learn door gets out of the way (owner report, Oct 19 2026)", () => {
  test("Start from the open Learn overlay closes it, starts the run, and the do-step completes in the game", () => {
    openLearn();
    expect(tutorialSnapshot().learnOpen).toBe(true);
    startTutorialAct("modules");
    const s = tutorialSnapshot();
    expect(s.learnOpen).toBe(false);
    expect(s.run?.actId).toBe("modules");
    expect(s.cardOpen).toBe(true);
    // the barracks lesson's step: open the Barracks (the "troops" tab)
    noteTutEvent({ name: "tab", orderKind: "troops" });
    expect(tutorialSnapshot().progress.acts["modules"]?.lessons.includes("barracks")).toBe(true);
    exitTutorialRun();
  });
});
