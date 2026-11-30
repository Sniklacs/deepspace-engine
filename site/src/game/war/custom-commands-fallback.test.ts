// custom-commands-fallback.test.ts — CANONICAL-ENGLISH FALLBACK IN
// THE ONE DOOR (owner doctrine, Nov 29 2026: the matcher reads the
// active locale first, canonical English as fallback — the core is
// one language and every locale plugs in at the ear). Before this,
// parseCommandLine judged a line ONLY in the UI locale: a canonical
// English order spoken under a Spanish UI died at the seam and never
// reached the squad.
// Run: bun test site/src/game/war/custom-commands-fallback.test.ts

import { describe, expect, test } from "bun:test";
import { emptyCommandBook, parseCommandLine } from "./command-book";
import type { VoiceSquadRef } from "./voice-command";

const ROSTER: VoiceSquadRef[] = [
  { id: "A0", name: "Squad 1 — Main" },
  { id: "A1", name: "Squad 2 — Flank L" },
  { id: "A2", name: "Squad 3 — Flank R" },
  { id: "A3", name: "Squad 4 — Rear" },
  { id: "A4", name: "Squad 5 — Reserve" },
];

describe("the translation goes through to the squads", () => {
  test("a canonical English order under a Spanish UI reaches the squad", () => {
    const out = parseCommandLine("squad 3, charge the line", "es", ROSTER, null, emptyCommandBook());
    expect(out.heard).toBe(true);
    expect(out.orders).toEqual([{ kind: "charge", squadId: "A2", squadName: "Squad 3 — Flank R" }]);
  });

  test("a canonical English order under a Russian UI reaches the squad", () => {
    const out = parseCommandLine("squad 5, hold", "ru", ROSTER, null, emptyCommandBook());
    expect(out.heard).toBe(true);
    expect(out.orders[0]).toMatchObject({ kind: "hold", squadId: "A4" });
  });

  test("the active locale still hears FIRST — a Spanish order under a Spanish UI", () => {
    const out = parseCommandLine("escuadrón 1, cargad", "es", ROSTER, null, emptyCommandBook());
    expect(out.heard).toBe(true);
    expect(out.orders[0]).toMatchObject({ kind: "charge", squadId: "A0" });
  });

  test("any squad is addressable — not only Squad 1 and Squad 2", () => {
    for (const [line, id] of [
      ["squad 3, hold", "A2"],
      ["squad 4, hold", "A3"],
      ["squad 5, hold", "A4"],
    ] as const) {
      const out = parseCommandLine(line, "en", ROSTER, null, emptyCommandBook());
      expect(out.heard).toBe(true);
      expect(out.orders[0]).toMatchObject({ kind: "hold", squadId: id });
    }
  });

  test("garbage in a non-English locale still fails closed after the fallback", () => {
    const out = parseCommandLine("escuadrón uno, bailar ahora", "es", ROSTER, null, emptyCommandBook());
    expect(out.heard).toBe(false);
    expect(out.orders).toEqual([]);
  });
});
