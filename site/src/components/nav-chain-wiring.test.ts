// nav-chain-wiring.test.ts — source pins for the NAV-CHAIN fixes
// (owner's order, Nov 30 2026: the navigation goes clear from the
// Globe through Operations through raids and rallies and
// reinforcements). The audit found four wiring breaks; these pins
// guard each against silent unwiring, in the house source-pin style
// (ops-board-wiring / circuit-signpost precedent — .includes()
// only, never toContain-family matchers):
//
//  1. The signpost return (opsReturn) is ONE trip: a plain entry
//     into Operations, or any departure from it, spends a filed
//     return — else the leave door teleports to a stale origin.
//  2. RESPOND lands on the war band (the Alliance page, where the
//     muster board stands), never the Battles tab, which holds no
//     muster surface.
//  3. Crossing stands in Operations render the transit line's
//     doors (party / destination sheet / muster).
//  4. The standing rally in the Operations site panel doors to
//     the muster board.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const play = read("../routes/play.tsx");
const ops = read("rooms/OperationsRoom.tsx");

describe("the signpost return is one trip", () => {
  test("switchTab spends a filed return on plain Operations entries and on any departure", () => {
    expect(play.includes('if (t === "room-operations" || from === "room-operations") {')).toBe(true);
    expect(play.includes('if (t === "room-operations") setOpsFocusZoneId(null);')).toBe(true);
  });
  test("the signpost route itself is untouched (it enters by setTab, not switchTab)", () => {
    expect(play.includes("setOpsReturn({ tab, picker: fromPicker });")).toBe(true);
    expect(play.includes('setTab("room-operations");')).toBe(true);
  });
});

describe("RESPOND lands on the war band", () => {
  test("respondToIncomingRaid switches to the Alliance page in both branches", () => {
    const fn = play.slice(play.indexOf("const respondToIncomingRaid"));
    const body = fn.slice(0, fn.indexOf("const toggleMute"));
    expect(body.includes('switchTab("alliance")')).toBe(true);
    expect(body.includes('switchTab("battles")')).toBe(false);
  });
});

describe("Operations crossing stands carry their doors", () => {
  test("the room imports both standing stores", () => {
    expect(ops.includes('import { requestCrossingReturn } from "../../game/crossing-return";')).toBe(true);
    expect(ops.includes('import { requestRallyBoard } from "../../game/rally-entry";')).toBe(true);
  });
  test("a raid crossing renders GO TO THE PARTY on the crossing-return door", () => {
    expect(ops.includes('s.kind === "crossing" && s.raidId')).toBe(true);
    expect(ops.includes('data-testid={`ops-goto-party-${s.raidId}`}')).toBe(true);
  });
  test("a solo crossing renders the DESTINATION SHEET door", () => {
    expect(ops.includes('s.kind === "crossing" && s.crossingKind === "solo" && s.toWorldId')).toBe(true);
    expect(ops.includes("requestCrossingReturn({ kind: \"solo\", worldId: s.toWorldId })")).toBe(true);
    expect(ops.includes("DESTINATION SHEET")).toBe(true);
  });
  test("a rally crossing renders the TO THE MUSTER door", () => {
    expect(ops.includes('s.kind === "crossing" && s.crossingKind === "rally"')).toBe(true);
    expect(ops.includes("TO THE MUSTER ⚑")).toBe(true);
  });
});

describe("the standing rally doors to the muster board", () => {
  test("the site panel's standing-rally line carries the muster door", () => {
    expect(ops.includes('data-testid="ops-rally-muster"')).toBe(true);
    expect(ops.includes("onClick={() => requestRallyBoard()}")).toBe(true);
    expect(ops.includes("⚑ TO THE MUSTER")).toBe(true);
  });
});
