import { describe, expect, test } from "bun:test";
import { registerDoorGuide, requestDoorGuide } from "./ground-mode";

// THE DOOR-GUIDE REGISTRY (NO DEATH-DODGE, owner Nov 6 2026): while a
// ground stands, a stage chrome's exit tap must ANSWER with the way
// home instead of completing a leave. These pins hold the contract
// the three stage pages (Beachhead / Home Ground / sub-colony
// section) lean on.
describe("door-guide registry", () => {
  test("no ground standing: the ask falls through (the exit may proceed)", () => {
    expect(requestDoorGuide()).toBe(false);
  });

  test("a standing ground answers: the handler runs and the ask is claimed", () => {
    let calls = 0;
    const off = registerDoorGuide(() => {
      calls += 1;
    });
    expect(requestDoorGuide()).toBe(true);
    expect(calls).toBe(1);
    off();
    expect(requestDoorGuide()).toBe(false);
  });

  test("a stale unregister never clears a successor's registration", () => {
    const offA = registerDoorGuide(() => {});
    let bCalls = 0;
    const offB = registerDoorGuide(() => {
      bCalls += 1;
    });
    offA(); // A left late — B's registration must survive
    expect(requestDoorGuide()).toBe(true);
    expect(bCalls).toBe(1);
    offB();
    expect(requestDoorGuide()).toBe(false);
  });

  test("a throwing guide still claims the ask (the ground stood)", () => {
    const off = registerDoorGuide(() => {
      throw new Error("boom");
    });
    expect(requestDoorGuide()).toBe(true);
    off();
  });
});

// THE COLONY HALL'S ESCAPE GATE (fix, Nov 7 2026): the sub-colony
// ground is the one GroundView hosted inside the Great Hall
// (CradleSubColonies → SubColonySectionPage), and the hall's window
// Escape used to call its onClose outright — one key closed the hall,
// the section page, and the fight, a working death-dodge the stage
// Return gate never saw. The hall now runs its Escape (and its back
// button) through the very same expression the three stage pages use:
//   if (!requestDoorGuide()) onClose();
// These pins hold that expression's two outcomes at the seam it leans
// on; the driven proof is the beachhead-exit drive's S2 leg.
describe("the hall's Escape gate (the stage expression, as ColonyHall runs it)", () => {
  // The hall's handler, verbatim in shape: ask first, close on a
  // fall-through only.
  const hallEscape = (onClose: () => void) => {
    if (!requestDoorGuide()) onClose();
  };

  test("a ground standing under the hall: Escape answers with guidance, nothing closes", () => {
    let guided = 0;
    let closed = 0;
    const off = registerDoorGuide(() => {
      guided += 1;
    });
    hallEscape(() => {
      closed += 1;
    });
    expect(guided).toBe(1);
    expect(closed).toBe(0);
    off();
  });

  test("no ground under the hall: Escape closes the hall as it always did", () => {
    let closed = 0;
    hallEscape(() => {
      closed += 1;
    });
    expect(closed).toBe(1);
  });
});
