// comms-router-store.test.ts — the router's session machinery pins:
// one standing question, the answer fast lane (and its fallthrough),
// standing orders, scene dispatchers, TTL expiry, free answers.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  addStandingOrder,
  answerPendingDirect,
  answerPendingQuestion,
  consumeStandingOrders,
  currentQuestion,
  postQuestion,
  pruneStandingOrders,
  publishRoutableBattles,
  registerFreeAnswerHandler,
  registerSceneDispatcher,
  resetRouterStore,
  standingOrdersFor,
  takeFreeAnswer,
} from "./comms-router-store";
import { commsChannelSnapshot, resetCommsChannel } from "../comms-store";
import { referenceRoster, type HeldOrder, type PendingQuestion } from "./comms-router";
import type { VoiceOrder } from "./voice-command";

const moveA0: VoiceOrder = { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 };
const held: HeldOrder = { rawText: "squad 1 advance north 20", orders: [moveA0] };

function confirmQ(id = "q1"): PendingQuestion {
  return {
    id,
    kind: "confirm",
    speaker: "Squad 1 — Main",
    battleId: "b-flats",
    place: "Muster Flats",
    held,
    askedAt: Date.now(),
  };
}

function choiceQ(): PendingQuestion {
  return {
    id: "q2",
    kind: "choice",
    speaker: "Squad 1 — Main",
    held,
    choices: [
      { battleId: "b-flats", place: "Muster Flats" },
      { battleId: "b-pass", place: "Kestrel Pass" },
    ],
    confirmOnPick: true,
    askedAt: Date.now(),
  };
}

function railTexts(): string[] {
  return commsChannelSnapshot().lines.map((l) => l.text);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  const backing = new Map<string, string>();
  // The stub MUST carry the viewport numbers window-store.ts falls
  // back to (1280×800): bun test files share one process, and a bare
  // { localStorage } window left visible to a neighbor file makes
  // its `typeof window !== "undefined" ? window.innerWidth : 1280`
  // read undefined → NaN window positions there. Removed in
  // afterEach (delete, not undefined-assignment).
  (globalThis as { window?: unknown }).window = {
    innerWidth: 1280,
    innerHeight: 800,
    localStorage: {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => void backing.set(k, v),
      removeItem: (k: string) => void backing.delete(k),
    },
  };
  resetRouterStore();
  resetCommsChannel();
  publishRoutableBattles([
    { battleId: "b-flats", place: "Muster Flats", attackerName: "A", defenderName: "D", squads: referenceRoster() },
    { battleId: "b-pass", place: "Kestrel Pass", attackerName: "A", defenderName: "D", squads: referenceRoster() },
  ]);
});

afterEach(() => {
  // The window stub never outlives a test (see beforeEach note).
  delete (globalThis as { window?: unknown }).window;
});

describe("the one standing question", () => {
  test("posting speaks the question on the comms rail in the unit's voice", () => {
    postQuestion(confirmQ(), "en");
    expect(currentQuestion()?.id).toBe("q1");
    const lines = commsChannelSnapshot().lines;
    expect(lines[0].speaker).toBe("Squad 1 — Main");
    expect(lines[0].text).toContain("you are not on the field right now");
  });

  test("a new question replaces the old — with the plain note", () => {
    postQuestion(confirmQ("q1"), "en");
    postQuestion(confirmQ("q2"), "en");
    expect(currentQuestion()?.id).toBe("q2");
    expect(railTexts().some((t) => t.includes("earlier question is dropped"))).toBe(true);
  });

  test("silence past the TTL drops the held order, in the asker's voice", async () => {
    postQuestion(confirmQ(), "en", 30);
    await sleep(70);
    expect(currentQuestion()).toBeNull();
    expect(railTexts().some((t) => t.includes("No answer heard"))).toBe(true);
    expect(standingOrdersFor("b-flats")).toEqual([]);
  });
});

describe("the answer fast lane", () => {
  test("a bare 'yes' with NO open question falls through (null)", () => {
    expect(answerPendingQuestion("yes", "en")).toBeNull();
  });

  test("an unrelated line is not an answer — the question stands, the line falls through", () => {
    postQuestion(confirmQ(), "en");
    expect(answerPendingQuestion("what's the weather", "en")).toBeNull();
    expect(currentQuestion()?.id).toBe("q1");
  });

  test("yes executes: no scene standing, so the order stands for the field — receipt says so", () => {
    postQuestion(confirmQ(), "en");
    const res = answerPendingQuestion("yes", "en");
    expect(res?.type).toBe("execute");
    if (res?.type !== "execute") return;
    expect(res.via).toBe("standing");
    expect(res.battleId).toBe("b-flats");
    expect(currentQuestion()).toBeNull();
    expect(standingOrdersFor("b-flats")).toEqual([held]);
    expect(railTexts().some((t) => t.includes("order stands for Muster Flats"))).toBe(true);
  });

  test("no drops the order — nothing stands, the drop is receipted", () => {
    postQuestion(confirmQ(), "en");
    const res = answerPendingQuestion("no", "en");
    expect(res?.type).toBe("dropped");
    expect(standingOrdersFor("b-flats")).toEqual([]);
    expect(railTexts().some((t) => t.includes("order is dropped"))).toBe(true);
  });

  test("a scene standing for the battle receives the held order through its door", () => {
    const got: HeldOrder[] = [];
    registerSceneDispatcher("b-flats", (h) => got.push(h));
    postQuestion(confirmQ(), "en");
    const res = answerPendingQuestion("do it", "en");
    expect(res?.type).toBe("execute");
    if (res?.type === "execute") expect(res.via).toBe("scene");
    expect(got).toEqual([held]);
    expect(standingOrdersFor("b-flats")).toEqual([]);
  });

  test("a choice pick routes to the picked battle; chips ride the same path as words", () => {
    postQuestion(choiceQ(), "en");
    const res = answerPendingDirect({ type: "choice", battleId: "b-pass" }, "en");
    expect(res?.type).toBe("execute");
    if (res?.type !== "execute") return;
    expect(res.battleId).toBe("b-pass");
    expect(standingOrdersFor("b-pass")).toEqual([held]);
    // And by voice:
    postQuestion(choiceQ(), "en");
    const res2 = answerPendingQuestion("kestrel pass", "en");
    expect(res2?.type).toBe("execute");
    if (res2?.type === "execute") expect(res2.battleId).toBe("b-pass");
  });
});

describe("standing orders", () => {
  test("consume reads and clears — a scene takes its orders once", () => {
    addStandingOrder("b-flats", held);
    addStandingOrder("b-flats", held);
    expect(consumeStandingOrders("b-flats")).toEqual([held, held]);
    expect(consumeStandingOrders("b-flats")).toEqual([]);
  });

  test("prune kills orders for battles no longer standing", () => {
    addStandingOrder("b-flats", held);
    addStandingOrder("b-gone", held);
    pruneStandingOrders(new Set(["b-flats"]));
    expect(standingOrdersFor("b-flats")).toEqual([held]);
    expect(standingOrdersFor("b-gone")).toEqual([]);
  });

  test("the dispatcher stack: the topmost scene receives; unregister restores", () => {
    const a: HeldOrder[] = [];
    const b: HeldOrder[] = [];
    registerSceneDispatcher("b-flats", (h) => a.push(h));
    const off = registerSceneDispatcher("b-flats", (h) => b.push(h));
    postQuestion(confirmQ(), "en");
    answerPendingQuestion("yes", "en");
    expect(b).toEqual([held]);
    expect(a).toEqual([]);
    off();
    postQuestion(confirmQ(), "en");
    answerPendingQuestion("yes", "en");
    expect(a).toEqual([held]);
  });
});

describe("free answers — the rally ride-on", () => {
  const freeQ: PendingQuestion = {
    id: "q9",
    kind: "free",
    speaker: "Barracks Runner",
    promptText: "How much time?",
    slot: "rally-duration",
    payload: { rallyDraft: 1 },
    askedAt: Date.now(),
  };

  test("an answer lands on the slot's handler with its payload", () => {
    const got: unknown[] = [];
    registerFreeAnswerHandler("rally-duration", (d) => got.push(d));
    postQuestion(freeQ, "en");
    const res = answerPendingQuestion("ten minutes", "en");
    expect(res?.type).toBe("free");
    expect(got).toHaveLength(1);
    expect((got[0] as { text: string }).text).toBe("ten minutes");
    expect((got[0] as { payload?: unknown }).payload).toEqual({ rallyDraft: 1 });
  });

  test("with no handler the answer waits, stored, for its slot", () => {
    postQuestion(freeQ, "en");
    answerPendingQuestion("5", "en");
    const taken = takeFreeAnswer("rally-duration");
    expect(taken?.text).toBe("5");
    expect(takeFreeAnswer("rally-duration")).toBeNull();
  });

  test("a denial dismisses without delivering", () => {
    const got: unknown[] = [];
    registerFreeAnswerHandler("rally-duration", (d) => got.push(d));
    postQuestion(freeQ, "en");
    const res = answerPendingQuestion("never mind", "en");
    expect(res?.type).toBe("free-dismissed");
    expect(got).toEqual([]);
  });
});
