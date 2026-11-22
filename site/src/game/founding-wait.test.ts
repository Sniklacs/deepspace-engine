// founding-wait.test.ts — THE FOUNDING WAIT (Nov 22 2026).
//
// The other half of the founding-hang fix: the pure machine the
// RaceSelect arc rides (game/founding-wait.ts). The convicted defect was
// a founding call awaited with no bound while the screen offered no
// state and no door. These pins hold the machine's whole promise:
// a wait past the threshold stands as "Taking a while", the check is a
// read whose outcomes are all truthful lines, and a retry is offered
// only in the one proven-safe state — first try known dead at the wire
// AND a check having proven no colony stands.
import { describe, expect, test } from "bun:test";
import {
  FOUNDING_KEY_BOOK_MAX,
  FOUNDING_RECHECK_MS,
  FOUNDING_SLOW_MS,
  FOUNDING_WAIT_IDLE,
  foundingReplayGameId,
  foundingWaitCanRetry,
  foundingWaitIsOpen,
  foundingWaitLine,
  foundingWaitReducer,
  newFoundingKey,
  recordFoundingKey,
  type FoundingKeyBook,
  type FoundingWaitState,
} from "./founding-wait";

const T0 = 1_000_000;

function started(now = T0): FoundingWaitState {
  return foundingWaitReducer(FOUNDING_WAIT_IDLE, { type: "start", now });
}
function slowed(now = T0): FoundingWaitState {
  return foundingWaitReducer(started(now), { type: "tick", now: now + FOUNDING_SLOW_MS });
}

describe("founding wait — the threshold", () => {
  test("the shipped bounds are 10 seconds each", () => {
    expect(FOUNDING_SLOW_MS).toBe(10_000);
    expect(FOUNDING_RECHECK_MS).toBe(10_000);
  });

  test("start opens a waiting arc", () => {
    const s = started();
    expect(s.phase).toBe("waiting");
    expect(foundingWaitIsOpen(s)).toBe(true);
    expect(foundingWaitLine(s)).toBe("waiting");
  });

  test("a tick before the threshold changes nothing", () => {
    const s = foundingWaitReducer(started(), { type: "tick", now: T0 + FOUNDING_SLOW_MS - 1 });
    expect(s.phase).toBe("waiting");
  });

  test("a tick at the threshold stands the slow state", () => {
    const s = slowed();
    expect(s.phase).toBe("slow");
    expect(s.slowSince).toBe(T0 + FOUNDING_SLOW_MS);
    expect(foundingWaitLine(s)).toBe("slow");
  });
});

describe("founding wait — the founding call fails at the wire", () => {
  test("create-unreachable drops a waiting arc straight into the slow state", () => {
    const s = foundingWaitReducer(started(), { type: "create-unreachable", now: T0 + 1200 });
    expect(s.phase).toBe("slow");
    expect(s.createSettled).toBe("unreachable");
    expect(foundingWaitLine(s)).toBe("unreachable");
  });

  test("create-unreachable is a no-op on a closed arc", () => {
    const s = foundingWaitReducer(FOUNDING_WAIT_IDLE, { type: "create-unreachable", now: T0 });
    expect(s.phase).toBe("idle");
  });

  test("create-unreachable during a check keeps the check running", () => {
    const checking = foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 });
    const s = foundingWaitReducer(checking, { type: "create-unreachable", now: T0 + 21_000 });
    expect(s.phase).toBe("checking");
    expect(s.createSettled).toBe("unreachable");
  });
});

describe("founding wait — the check-again read", () => {
  test("check-start only stands from the slow state", () => {
    const fromWaiting = foundingWaitReducer(started(), { type: "check-start", now: T0 + 1 });
    expect(fromWaiting.phase).toBe("waiting");
    const fromSlow = foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 });
    expect(fromSlow.phase).toBe("checking");
  });

  test("a check that finds no colony returns to slow with the still-pending line", () => {
    const checking = foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 });
    const s = foundingWaitReducer(checking, { type: "check-empty" });
    expect(s.phase).toBe("slow");
    expect(s.checkSettled).toBe("empty");
    expect(foundingWaitLine(s)).toBe("still-pending");
  });

  test("a failed check returns to slow with the can't-reach line", () => {
    const checking = foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 });
    const s = foundingWaitReducer(checking, { type: "check-failed" });
    expect(s.phase).toBe("slow");
    expect(foundingWaitLine(s)).toBe("check-failed");
  });

  test("a check read that stalls past its own bound is judged a failed check", () => {
    const checking = foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 });
    const s = foundingWaitReducer(checking, { type: "tick", now: T0 + 20_000 + FOUNDING_RECHECK_MS });
    expect(s.phase).toBe("slow");
    expect(s.checkSettled).toBe("failed");
    expect(foundingWaitLine(s)).toBe("check-failed");
  });

  test("the standing line does not flicker while a check is in flight", () => {
    const empty = foundingWaitReducer(
      foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 }),
      { type: "check-empty" },
    );
    const rechecking = foundingWaitReducer(empty, { type: "check-start", now: T0 + 30_000 });
    expect(rechecking.phase).toBe("checking");
    expect(foundingWaitLine(rechecking)).toBe("still-pending");
  });
});

describe("founding wait — the retry gate is the proven-safe state only", () => {
  test("no retry while the first try might still land", () => {
    expect(foundingWaitCanRetry(slowed())).toBe(false);
  });

  test("no retry after an empty check while the first try is still in flight", () => {
    const empty = foundingWaitReducer(
      foundingWaitReducer(slowed(), { type: "check-start", now: T0 + 20_000 }),
      { type: "check-empty" },
    );
    expect(empty.createSettled).toBe("pending");
    expect(foundingWaitCanRetry(empty)).toBe(false);
  });

  test("retry stands only when the try is wire-dead AND the check proved empty", () => {
    const dead = foundingWaitReducer(started(), { type: "create-unreachable", now: T0 + 500 });
    const checked = foundingWaitReducer(dead, { type: "check-start", now: T0 + 600 });
    const empty = foundingWaitReducer(checked, { type: "check-empty" });
    expect(foundingWaitCanRetry(empty)).toBe(true);
  });

  test("retry-start begins a fresh wait on the same arc; elsewhere it is a no-op", () => {
    const dead = foundingWaitReducer(started(), { type: "create-unreachable", now: T0 + 500 });
    const empty = foundingWaitReducer(
      foundingWaitReducer(dead, { type: "check-start", now: T0 + 600 }),
      { type: "check-empty" },
    );
    const retried = foundingWaitReducer(empty, { type: "retry-start", now: T0 + 5_000 });
    expect(retried.phase).toBe("waiting");
    expect(retried.createSettled).toBe("pending");
    expect(retried.checkSettled).toBe("none");
    const noop = foundingWaitReducer(slowed(), { type: "retry-start", now: T0 + 5_000 });
    expect(noop.phase).toBe("slow");
  });

  test("close ends the arc from any phase", () => {
    expect(foundingWaitReducer(started(), { type: "close" }).phase).toBe("idle");
    expect(foundingWaitReducer(slowed(), { type: "close" }).phase).toBe("idle");
    expect(foundingWaitIsOpen(foundingWaitReducer(slowed(), { type: "close" }))).toBe(false);
    expect(foundingWaitLine(FOUNDING_WAIT_IDLE)).toBe(null);
  });
});

describe("founding keys — one key, one colony", () => {
  test("keys are fresh per arc", () => {
    expect(newFoundingKey()).not.toBe(newFoundingKey());
  });

  test("an unrecorded key resolves to no replay", () => {
    const book: FoundingKeyBook = { games: {} };
    expect(foundingReplayGameId(book, "fk-nope")).toBe(null);
    expect(foundingReplayGameId(book, undefined)).toBe(null);
  });

  test("a recorded key replays to the colony it founded", () => {
    const book: FoundingKeyBook = { games: { g1: { race: "watchers" } } };
    recordFoundingKey(book, "fk-a", "g1");
    expect(foundingReplayGameId(book, "fk-a")).toBe("g1");
  });

  test("a key whose colony was deleted (or never got a race) does not replay", () => {
    const book: FoundingKeyBook = { games: { g2: { race: null } } };
    recordFoundingKey(book, "fk-b", "g2");
    expect(foundingReplayGameId(book, "fk-b")).toBe(null);
    const gone: FoundingKeyBook = { games: {} };
    recordFoundingKey(gone, "fk-c", "g3");
    expect(foundingReplayGameId(gone, "fk-c")).toBe(null);
  });

  test("the book trims to its cap, oldest first", () => {
    const book: FoundingKeyBook = { games: {} };
    for (let i = 0; i < FOUNDING_KEY_BOOK_MAX + 5; i++) {
      book.games[`g${i}`] = { race: "watchers" };
      recordFoundingKey(book, `fk-${i}`, `g${i}`);
    }
    expect(Object.keys(book.foundingKeys ?? {}).length).toBe(FOUNDING_KEY_BOOK_MAX);
    expect(foundingReplayGameId(book, "fk-0")).toBe(null);
    expect(foundingReplayGameId(book, `fk-${FOUNDING_KEY_BOOK_MAX + 4}`)).toBe(`g${FOUNDING_KEY_BOOK_MAX + 4}`);
  });
});
