// help-guide-store.test.ts — THE OFFICER'S MANNERS, PINNED
// (Nov 22 2026): he asks ONCE on arrival; a refusal is recorded and
// never re-offered this session; a queued "show me" starts the walk
// on arrival instead of the offer; the exit always works.

import { beforeEach, describe, expect, test } from "bun:test";
import {
  acceptHelpOffer,
  arriveHelp,
  clearHelpArrival,
  endHelpWalk,
  getHelpGuideState,
  helpWalkNext,
  markHelpSoloDone,
  queueHelpWalk,
  refuseHelpOffer,
  resetHelpGuideStore,
  retireHelpOffer,
  waveHelpSuggestion,
} from "./help-guide-store";

beforeEach(() => resetHelpGuideStore());

describe("arrival and the one-time offer", () => {
  test("an arrival opens the offer once", () => {
    arriveHelp("lab");
    const s = getHelpGuideState();
    expect(s.arrivalDestId).toBe("lab");
    expect(s.offerOpen).toBe(true);
    expect(s.offerDestId).toBe("lab");
  });

  test("the ring retiring does not answer the question for the player", () => {
    arriveHelp("lab");
    clearHelpArrival();
    const s = getHelpGuideState();
    expect(s.arrivalDestId).toBeNull();
    expect(s.offerOpen).toBe(true);
  });

  test("NO is recorded: a later arrival at the same place does not re-offer", () => {
    arriveHelp("lab");
    refuseHelpOffer();
    expect(getHelpGuideState().offerOpen).toBe(false);
    arriveHelp("lab");
    const s = getHelpGuideState();
    expect(s.arrivalDestId).toBe("lab"); // the ring still stands
    expect(s.offerOpen).toBe(false); // but he does not ask again
  });

  test("walking away retires the offer without recording a refusal", () => {
    arriveHelp("lab");
    retireHelpOffer();
    expect(getHelpGuideState().offerOpen).toBe(false);
    arriveHelp("lab");
    expect(getHelpGuideState().offerOpen).toBe(true); // a fresh arrival may ask, once
  });

  test("YES starts the walk; finishing it marks the place served", () => {
    arriveHelp("lab");
    acceptHelpOffer();
    expect(getHelpGuideState().walkDestId).toBe("lab");
    helpWalkNext(4);
    expect(getHelpGuideState().walkStep).toBe(1);
    endHelpWalk();
    expect(getHelpGuideState().walkDestId).toBeNull();
    arriveHelp("lab");
    expect(getHelpGuideState().offerOpen).toBe(false);
  });

  test("a queued show-me starts the walk on arrival, no offer", () => {
    queueHelpWalk("world");
    arriveHelp("world");
    const s = getHelpGuideState();
    expect(s.walkDestId).toBe("world");
    expect(s.offerOpen).toBe(false);
  });

  test("waving a suggestion records its key — he waits", () => {
    waveHelpSuggestion("research:w1:w4");
    expect(getHelpGuideState().suggestionWavedKey).toBe("research:w1:w4");
  });
});

describe("the fade — proven solo, the offer retires (Hans, Nov 22 ~11:43)", () => {
  test("a destination proven solo gets the ring but never the offer", () => {
    markHelpSoloDone("lab");
    arriveHelp("lab");
    const s = getHelpGuideState();
    expect(s.arrivalDestId).toBe("lab"); // he still directs, the ring still stands
    expect(s.offerOpen).toBe(false); // but he does not offer to teach it again
  });

  test("proof landing while the offer stands retires the offer", () => {
    arriveHelp("lab");
    expect(getHelpGuideState().offerOpen).toBe(true);
    markHelpSoloDone("lab");
    const s = getHelpGuideState();
    expect(s.offerOpen).toBe(false);
    expect(s.offerDestId).toBeNull();
  });

  test("proof is per-destination: another place is still offered", () => {
    markHelpSoloDone("lab");
    arriveHelp("world");
    expect(getHelpGuideState().offerOpen).toBe(true);
  });

  test("an asked-for walk still runs on a proven destination", () => {
    markHelpSoloDone("lab");
    queueHelpWalk("lab");
    arriveHelp("lab");
    const s = getHelpGuideState();
    expect(s.walkDestId).toBe("lab"); // the player's ask is never faded
    expect(s.offerOpen).toBe(false);
  });
});
