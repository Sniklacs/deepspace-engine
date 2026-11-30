// comms-router.test.ts — THE QUESTION-BACK COMMS ROUTER pins
// (owner doctrine, Nov 11–12 2026). Differentiation, the off-field
// question-back check, in-context silence, place qualifiers, answer
// matching, and the directory the router routes over.
import { describe, expect, test } from "bun:test";
import {
  ADJUTANT_SPEAKER,
  buildRoutableBattles,
  candidateBattlesFor,
  deskParseRoster,
  extractBattleQualifier,
  matchQuestionAnswer,
  ordersNeedConfirm,
  questionLine,
  referenceRoster,
  routeParsedOrders,
  type LiveBattleRef,
  type PendingQuestion,
} from "./comms-router";
import type { VoiceOrder } from "./voice-command";
import type { GameState } from "../types";
import type { Battle } from "./war-types";
import { judgeMoveOrder } from "./scene-orders";
import { METERS_PER_WORLD_UNIT, type SceneUnit } from "./battle-scene-model";

const NOW = 1_700_000_000_000;

function battleRef(battleId: string, place: string): LiveBattleRef {
  return {
    battleId,
    place,
    attackerName: "Ashen Vanguard",
    defenderName: "Chorus Garrison",
    squads: referenceRoster(),
  };
}

const FLATS = battleRef("b-flats", "Muster Flats");
const PASS = battleRef("b-pass", "Kestrel Pass");
const RIDGE = battleRef("b-ridge", "Ember Ridge");

const moveA0: VoiceOrder = { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 };
const fireA0: VoiceOrder = { kind: "fireFree", squadId: "A0", squadName: "Squad 1 — Main" };
const holdA0: VoiceOrder = { kind: "hold", squadId: "A0", squadName: "Squad 1 — Main" };

function route(orders: VoiceOrder[], over: Partial<Parameters<typeof routeParsedOrders>[0]> = {}) {
  return routeParsedOrders({
    orders,
    rawText: "test line",
    battles: [FLATS],
    viewingBattleId: null,
    lang: "en",
    now: NOW,
    ...over,
  });
}

describe("the live-battle directory", () => {
  test("buildRoutableBattles: active war battles only — arena and resolved excluded", () => {
    const mk = (id: string, over: Partial<Battle>): Battle =>
      ({
        id,
        zoneId: `z-${id}`,
        zoneName: `Zone ${id}`,
        attacker: { colonyId: "c1", colonyName: "Mine", troops: 500 },
        defender: { colonyId: "c2", colonyName: "Theirs", troops: 400 },
        startedAt: NOW - 60_000,
        status: "active",
        ...over,
      }) as Battle;
    const state = {
      battles: [
        mk("war-1", {}),
        mk("arena-1", { arena: { challengeId: "ch-1" } as Battle["arena"] }),
        mk("done-1", { status: "resolved" as Battle["status"] }),
      ],
    } as unknown as GameState;
    const refs = buildRoutableBattles(state);
    expect(refs.map((r) => r.battleId)).toEqual(["war-1"]);
    expect(refs[0].place).toBe("Zone war-1");
    // The roster is the scene's own build: five drivable squads.
    expect(refs[0].squads.map((s) => s.id)).toEqual(["A0", "A1", "A2", "A3", "A4"]);
  });

  test("deskParseRoster: a live battle's roster when one stands, else the reference five", () => {
    expect(deskParseRoster([FLATS])[0].id).toBe("A0");
    const ref = deskParseRoster([]);
    expect(ref.map((s) => s.id)).toEqual(["A0", "A1", "A2", "A3", "A4"]);
    expect(ref[0].name).toContain("Squad 1");
  });

  test("candidateBattlesFor: every addressed squad must stand on the field", () => {
    expect(candidateBattlesFor([moveA0], [FLATS, PASS]).map((b) => b.battleId)).toEqual(["b-flats", "b-pass"]);
    const alien: VoiceOrder = { kind: "move", squadId: "A9", squadName: "Ghost", dir: "north", paces: 10 };
    expect(candidateBattlesFor([alien], [FLATS])).toEqual([]);
    expect(candidateBattlesFor([{ kind: "helm", action: "autoOn" }], [FLATS])).toEqual([]);
  });
});

describe("differentiation — which battle's Squad One", () => {
  test("two live battles, one named squad: comms asks, never guesses", () => {
    const out = route([moveA0], { battles: [FLATS, PASS] });
    expect(out.type).toBe("ask");
    if (out.type !== "ask") return;
    const q = out.question;
    expect(q.kind).toBe("choice");
    if (q.kind !== "choice") return;
    expect(q.choices.map((c) => c.battleId)).toEqual(["b-flats", "b-pass"]);
    expect(q.speaker).toBe("Squad 1 — Main");
    // A movement order from off-field folds its confirmation into
    // the pick — no second question follows.
    expect(q.confirmOnPick).toBe(true);
  });

  test("the answer routes: full place name, distinctive word — and ambiguity stands", () => {
    const out = route([moveA0], { battles: [FLATS, PASS] });
    if (out.type !== "ask" || out.question.kind !== "choice") throw new Error("expected a choice question");
    const q = out.question;
    expect(matchQuestionAnswer(q, "Muster Flats", "en")).toEqual({ type: "choice", battleId: "b-flats" });
    expect(matchQuestionAnswer(q, "the pass", "en")).toEqual({ type: "choice", battleId: "b-pass" });
    // Both fields named in one breath — no honest pick; question stands.
    expect(matchQuestionAnswer(q, "flats and the pass both", "en")).toBeNull();
    // Other business is not an answer.
    expect(matchQuestionAnswer(q, "hold position", "en")).toBeNull();
    // A flat denial drops the held order.
    expect(matchQuestionAnswer(q, "never mind", "en")).toEqual({ type: "no" });
  });

  test("three battles: the many-places question renders every place", () => {
    const out = route([fireA0], { battles: [FLATS, PASS, RIDGE] });
    if (out.type !== "ask" || out.question.kind !== "choice") throw new Error("expected a choice question");
    expect(out.question.confirmOnPick).toBe(false); // posture — the pick alone routes it
    const line = questionLine(out.question, "en");
    expect(line.text).toContain("Muster Flats");
    expect(line.text).toContain("Kestrel Pass");
    expect(line.text).toContain("Ember Ridge");
  });

  test("the two-battle question speaks the doctrine's shape", () => {
    const out = route([fireA0], { battles: [FLATS, PASS] });
    if (out.type !== "ask") throw new Error("expected a question");
    const line = questionLine(out.question, "en");
    expect(line.text).toBe("Sir — Squad 1 — Main at Muster Flats, or Squad 1 — Main at Kestrel Pass?");
    expect(line.speaker).toBe("Squad 1 — Main");
  });
});

describe("the question-back check — off-field movement", () => {
  test("one battle, commander elsewhere, a move order: the unit asks first", () => {
    const out = route([moveA0]);
    expect(out.type).toBe("ask");
    if (out.type !== "ask") return;
    const q = out.question;
    expect(q.kind).toBe("confirm");
    if (q.kind !== "confirm") return;
    expect(q.battleId).toBe("b-flats");
    const line = questionLine(q, "en");
    // The owner's canonical sentence, verbatim.
    expect(line.text).toBe("Sir — you are not on the field right now. Are you sure you want me to move?");
    expect(line.speaker).toBe("Squad 1 — Main");
  });

  test("yes executes, no drops, anything else is not an answer", () => {
    const out = route([moveA0]);
    if (out.type !== "ask" || out.question.kind !== "confirm") throw new Error("expected a confirm question");
    const q = out.question;
    expect(matchQuestionAnswer(q, "yes", "en")).toEqual({ type: "yes" });
    expect(matchQuestionAnswer(q, "aye, do it", "en")).toEqual({ type: "yes" });
    expect(matchQuestionAnswer(q, "no", "en")).toEqual({ type: "no" });
    expect(matchQuestionAnswer(q, "forget it", "en")).toEqual({ type: "no" });
    expect(matchQuestionAnswer(q, "what's the weather", "en")).toBeNull();
  });

  test("posture routes without the check: weapons free and hold are the unit's own stance", () => {
    expect(route([fireA0])).toEqual({ type: "target", battleId: "b-flats" });
    expect(route([holdA0])).toEqual({ type: "target", battleId: "b-flats" });
  });

  test("the movement family is exactly the re-vector kinds", () => {
    for (const kind of ["move", "fallback", "advanceFire", "charge", "cover", "follow"] as const) {
      const o = { kind, squadId: "A0", squadName: "S", ...(kind === "move" || kind === "fallback" ? { dir: "north", paces: 5 } : {}), ...(kind === "cover" ? { targetId: "A1", targetName: "T" } : {}) } as VoiceOrder;
      expect(ordersNeedConfirm([o])).toBe(true);
    }
    for (const kind of ["hold", "fireFree", "returnFire"] as const) {
      expect(ordersNeedConfirm([{ kind, squadId: "A0", squadName: "S" } as VoiceOrder])).toBe(false);
    }
  });

  test("a collective movement order is asked by the Adjutant, not one squad", () => {
    const orders = referenceRoster().map((s) => ({ kind: "move", squadId: s.id, squadName: s.name, dir: "north", paces: 20 }) as VoiceOrder);
    const out = route(orders, { collective: true });
    if (out.type !== "ask" || out.question.kind !== "confirm") throw new Error("expected a confirm question");
    expect(out.question.speaker).toBe(ADJUTANT_SPEAKER);
  });
});

describe("context — standing on the field", () => {
  test("in the battle view the order is for that battle: no question, even with two live", () => {
    expect(route([moveA0], { battles: [FLATS, PASS], viewingBattleId: "b-pass" })).toEqual({
      type: "target",
      battleId: "b-pass",
    });
  });

  test("naming another battle outranks the field under his feet", () => {
    // Posture to the named field routes straight there.
    expect(route([fireA0], { battles: [FLATS, PASS], viewingBattleId: "b-pass", qualifiedBattleId: "b-flats" })).toEqual({
      type: "target",
      battleId: "b-flats",
    });
    // A move to the named field earns its check — he is not on THAT field.
    const out = route([moveA0], { battles: [FLATS, PASS], viewingBattleId: "b-pass", qualifiedBattleId: "b-flats" });
    expect(out.type).toBe("ask");
    if (out.type === "ask" && out.question.kind === "confirm") {
      expect(out.question.battleId).toBe("b-flats");
    } else {
      throw new Error("expected a confirm question for the named field");
    }
  });

  test("a qualifier that names the field he stands on is just context", () => {
    expect(route([moveA0], { battles: [FLATS, PASS], viewingBattleId: "b-flats", qualifiedBattleId: "b-flats" })).toEqual({
      type: "target",
      battleId: "b-flats",
    });
  });
});

describe("place qualifiers", () => {
  test("a named place is found and stripped from the line before the parse", () => {
    const hit = extractBattleQualifier("Squad 1 at Kestrel Pass, advance north 20 paces", [FLATS, PASS]);
    expect(hit?.battleId).toBe("b-pass");
    expect(hit?.strippedText).toBe("squad 1 at advance north 20 paces");
    expect(extractBattleQualifier("squad 1 advance north", [FLATS, PASS])).toBeNull();
    // A bare place name alone is not an order.
    expect(extractBattleQualifier("Kestrel Pass", [FLATS, PASS])).toBeNull();
  });
});

describe("no field, no orders, no guessing", () => {
  test("a heard squad order with no battle standing: none, but heard", () => {
    expect(route([moveA0], { battles: [] })).toEqual({ type: "none", heard: true });
  });

  test("non-squad business is never the router's", () => {
    expect(route([{ kind: "helm", action: "autoOn" }], { battles: [] })).toEqual({ type: "none", heard: false });
    expect(route([{ kind: "commands" }])).toEqual({ type: "none", heard: false });
    expect(route([{ kind: "reinforcements" }])).toEqual({ type: "none", heard: false });
  });
});

describe("judged-door honesty — a routed order is refused, never forced", () => {
  // The router delivers a held order VERBATIM to the target scene's
  // door (pinned in comms-router-store.test.ts); this pins the other
  // half: the door itself — the same judgeMoveOrder the tap layer
  // runs — refuses a committed squad's fresh advance, routed or not.
  // The dispatch math mirrors BattleScene's: centroid + dir × paces
  // converted at METERS_PER_WORLD_UNIT, north = -y.
  function unit(over: Partial<SceneUnit>): SceneUnit {
    return {
      id: "u1",
      side: "attacker",
      kind: "bulwark",
      tier: 1,
      vector: "MAIN",
      squadId: "A0",
      x: 0.75,
      y: 1.1,
      tx: 0.75,
      ty: 1.1,
      hp01: 1,
      state: "holding",
      enterAtS: 0,
      ...over,
    } as SceneUnit;
  }

  test("a committed squad's routed advance is refused by the judge", () => {
    const blooded = [unit({ exchangedAtS: 12 })];
    // "advance north 20" from the squad's centroid — a fresh advance.
    const dest = { x: 0.75, y: 1.1 - 20 / METERS_PER_WORLD_UNIT };
    const verdict = judgeMoveOrder(blooded, dest, blooded);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toContain("committed");
  });

  test("the same order for an unblooded squad passes the same judge", () => {
    const fresh = [unit({})];
    const dest = { x: 0.75, y: 1.1 - 20 / METERS_PER_WORLD_UNIT };
    expect(judgeMoveOrder(fresh, dest, fresh).ok).toBe(true);
  });

  test("and falling back stays open even for the committed squad", () => {
    const blooded = [unit({ exchangedAtS: 12 })];
    const dest = { x: 0.75, y: 1.1 + 20 / METERS_PER_WORLD_UNIT }; // south — home
    expect(judgeMoveOrder(blooded, dest, blooded).ok).toBe(true);
  });
});

describe("the free question — the rally ride-on shape", () => {
  const free: PendingQuestion = {
    id: "rq-free-1",
    kind: "free",
    speaker: "Barracks Runner",
    promptText: "How much time?",
    slot: "rally-duration",
    askedAt: NOW,
  };

  test("its line is the caller's own prompt, in the caller's voice", () => {
    expect(questionLine(free, "en")).toEqual({ speaker: "Barracks Runner", text: "How much time?" });
  });

  test("any plain line answers it; a denial dismisses it", () => {
    expect(matchQuestionAnswer(free, "ten minutes", "en")).toEqual({ type: "free", text: "ten minutes" });
    expect(matchQuestionAnswer(free, "never mind", "en")).toEqual({ type: "dismiss" });
  });
});
