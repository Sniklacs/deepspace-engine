// voice-command-seeds.test.ts — THE NOV 11 SEED ORDERS (owner):
// "follow the enemy/hostiles", "return fire" (all / numbered / named)
// and "call for reinforcements" (a broadcast, not a squad order).
// Run: bun test site/src/game/war/voice-command-seeds.test.ts

import { describe, expect, test } from "bun:test";
import { parseVoiceCommand, type VoiceSquadRef } from "./voice-command";

const ROSTER: VoiceSquadRef[] = [
  { id: "A0", name: "Squad 1 — Main" },
  { id: "A1", name: "Squad 2 — Flank L" },
  { id: "A2", name: "Squad 3 — Flank R" },
  { id: "A3", name: "Squad 4 — Rear" },
  { id: "A4", name: "Squad 5 — Reserve" },
];

describe("follow the enemy", () => {
  test("numbered addressee", () => {
    const r = parseVoiceCommand("Squad 1, follow the enemy", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([{ kind: "follow", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });

  test("'hostiles' is the enemy, collective fans out", () => {
    const r = parseVoiceCommand("All squads, follow the hostiles", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders.length).toBe(5);
    expect(r.orders.every((o) => o.kind === "follow")).toBe(true);
    expect(r.collective).toBe(true);
  });

  test("no addressee rides the selected squad", () => {
    const r = parseVoiceCommand("Follow the enemy", "en", ROSTER, "A3");
    expect(r.orders).toEqual([{ kind: "follow", squadId: "A3", squadName: "Squad 4 — Rear" }]);
  });
});

describe("return fire", () => {
  test("numbered, collective, and bare (selected) forms", () => {
    expect(parseVoiceCommand("Squad 2, return fire", "en", ROSTER, null).orders)
      .toEqual([{ kind: "returnFire", squadId: "A1", squadName: "Squad 2 — Flank L" }]);
    const all = parseVoiceCommand("All squads, return fire", "en", ROSTER, null);
    expect(all.orders.length).toBe(5);
    expect(all.orders.every((o) => o.kind === "returnFire")).toBe(true);
    expect(parseVoiceCommand("Return fire", "en", ROSTER, "A4").orders)
      .toEqual([{ kind: "returnFire", squadId: "A4", squadName: "Squad 5 — Reserve" }]);
  });

  test("'weapons free' in the same breath overrides return fire, either way round", () => {
    for (const line of ["Squad 1, return fire and weapons free", "Squad 1, weapons free and return fire"]) {
      const r = parseVoiceCommand(line, "en", ROSTER, null);
      expect(r.orders).toEqual([{ kind: "fireFree", squadId: "A0", squadName: "Squad 1 — Main" }]);
    }
  });
});

describe("call for reinforcements — a broadcast, never a squad order", () => {
  test("the phrase fires the broadcast and nothing else executes", () => {
    const r = parseVoiceCommand("Call for reinforcements", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([{ kind: "reinforcements" }]);
  });

  test("it needs no squad and no selection", () => {
    const r = parseVoiceCommand("We need reinforcements", "en", ROSTER, null);
    expect(r.orders).toEqual([{ kind: "reinforcements" }]);
  });
});
