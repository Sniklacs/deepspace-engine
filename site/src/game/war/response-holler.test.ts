// response-holler.test.ts — the holler law (owner Nov 24 2026): the
// squad taking the pounding calls out; an even fight stays quiet.
import { describe, expect, test } from "bun:test";
import {
  freshHollerLedger,
  hollerLine,
  pickHoller,
  recordHoller,
  squadAttrition,
  type SquadAttrition,
} from "./response-holler";

/** A squad picture; defaults: entered at full strength, unbloodied. */
function sq(partial: Partial<SquadAttrition> & { squadId: string }): SquadAttrition {
  return {
    side: "attacker",
    name: partial.squadId,
    startStrength: 10,
    nowStrength: 10,
    alive: 5,
    entered: true,
    lastUnderFireS: null,
    ...partial,
  };
}

/** The field at t=100: A0 is being pounded (55% gone, under fire right
 *  now); everyone else is nearly whole. */
function poundedField(): SquadAttrition[] {
  return [
    sq({ squadId: "A0", name: "Squad 1 — Main", nowStrength: 4.5, lastUnderFireS: 99 }),
    sq({ squadId: "A1", name: "Squad 2 — Flank L", nowStrength: 9.5, lastUnderFireS: 99 }),
    sq({ squadId: "A2", name: "Squad 3 — Flank R", nowStrength: 10 }),
    sq({ squadId: "D", side: "defender", name: "Chorus AI", startStrength: 40, nowStrength: 38 }),
  ];
}

describe("squadAttrition", () => {
  test("strength lost against entered strength — the dead count fully", () => {
    expect(squadAttrition(sq({ squadId: "A0", nowStrength: 5 }))).toBeCloseTo(0.5);
    expect(squadAttrition(sq({ squadId: "A0", nowStrength: 0 }))).toBe(1);
    expect(squadAttrition(sq({ squadId: "A0", startStrength: 0, nowStrength: 0 }))).toBe(0);
  });
});

describe("pickHoller", () => {
  test("the worst-hit squad hollers — named, with its need", () => {
    const call = pickHoller(poundedField(), 100, freshHollerLedger());
    expect(call).not.toBeNull();
    expect(call!.squadId).toBe("A0");
    expect(call!.need).toBe("cover");
    expect(call!.line).toContain("Squad 1 — Main");
    expect(call!.line.toLowerCase()).toContain("cover");
    expect(call!.attrition).toBeCloseTo(0.55);
  });

  test("an even pounding is no one squad's emergency — silence", () => {
    const field = poundedField().map((s) => ({ ...s, nowStrength: 5, lastUnderFireS: 99 }));
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("badly hurt but not ahead of the field — silence", () => {
    // A0 has lost 40% — over the floor — but the whole field is bleeding
    // with it (others at 35/30/35%): the lead is ~0.07, under the law's.
    const field: SquadAttrition[] = [
      sq({ squadId: "A0", nowStrength: 6.0, lastUnderFireS: 99 }),
      sq({ squadId: "A1", nowStrength: 6.5, lastUnderFireS: 99 }),
      sq({ squadId: "A2", nowStrength: 7.0 }),
      sq({ squadId: "D", side: "defender", startStrength: 40, nowStrength: 26 }),
    ];
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("below the attrition floor, fresh fire or not — silence", () => {
    const field = poundedField();
    field[0] = sq({ squadId: "A0", nowStrength: 7.5, lastUnderFireS: 99 }); // 25% gone
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("old wounds don't cry out — the pounding must be present tense", () => {
    const field = poundedField();
    field[0] = sq({ squadId: "A0", name: "Squad 1 — Main", nowStrength: 4.5, lastUnderFireS: 80 });
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("a wiped squad has nobody to hold the radio — silence", () => {
    const field = poundedField();
    field[0] = sq({ squadId: "A0", nowStrength: 0.4, alive: 1, lastUnderFireS: 99 });
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("the Chorus's losses never holler on the commander's channel", () => {
    const field = poundedField();
    field[0] = sq({ squadId: "A0", nowStrength: 10 });
    field[3] = sq({ squadId: "D", side: "defender", startStrength: 40, nowStrength: 10, lastUnderFireS: 99 });
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("a squad still in staging hasn't entered — silence", () => {
    const field = poundedField();
    field[0] = sq({ squadId: "A0", nowStrength: 4.5, entered: false, lastUnderFireS: 99 });
    expect(pickHoller(field, 100, freshHollerLedger())).toBeNull();
  });

  test("one voice at a time: the global cooldown silences an immediate second call", () => {
    let ledger = freshHollerLedger();
    const first = pickHoller(poundedField(), 100, ledger);
    expect(first).not.toBeNull();
    ledger = recordHoller(ledger, first!.squadId, 100);
    // A different squad now qualifies too — but the field just heard a call.
    const field = poundedField();
    field[1] = sq({ squadId: "A1", name: "Squad 2 — Flank L", nowStrength: 4.0, lastUnderFireS: 125 });
    expect(pickHoller(field, 110, ledger)).toBeNull();
    // After the global cooldown, the second squad calls — and the need rotates.
    const second = pickHoller(field, 130, ledger);
    expect(second).not.toBeNull();
    expect(second!.squadId).toBe("A1");
    expect(second!.need).toBe("backup");
  });

  test("the same squad cannot holler twice inside its own cooldown", () => {
    let ledger = freshHollerLedger();
    const first = pickHoller(poundedField(), 100, ledger)!;
    ledger = recordHoller(ledger, first.squadId, 100);
    // 40s on: past the global cooldown, still inside A0's own — silence.
    expect(pickHoller(poundedField(), 140, ledger)).toBeNull();
    // 65s on: A0 may call again (still under fire — the stamp is fresh);
    // the rotation has moved to the third need.
    ledger = recordHoller(ledger, "A1", 130); // (a call between, from another squad)
    const field = poundedField();
    field[0] = sq({ squadId: "A0", name: "Squad 1 — Main", nowStrength: 4.5, lastUnderFireS: 160 });
    const third = pickHoller(field, 165, ledger);
    expect(third).not.toBeNull();
    expect(third!.squadId).toBe("A0");
    expect(third!.need).toBe("reinforcements");
  });
});

describe("hollerLine", () => {
  test("names the squad and the need, plainly", () => {
    expect(hollerLine("Squad 2 — Flank L", "cover")).toContain("Squad 2 — Flank L");
    expect(hollerLine("Squad 2 — Flank L", "cover").toLowerCase()).toContain("cover");
    expect(hollerLine("Squad 2 — Flank L", "backup").toLowerCase()).toContain("backup");
    expect(hollerLine("Squad 2 — Flank L", "reinforcements").toLowerCase()).toContain("reinforcements");
  });
});
