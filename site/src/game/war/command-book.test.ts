// command-book.test.ts — THE PERSONAL COMMAND BOOK (owner 2026-11-11,
// the Dialect Law): enrollment in the player's own words, personal
// phrases heard FIRST by the one dispatch door, conflicts refused at
// enrollment, squad spoken-aliases rewriting onto the roster's real
// names, and the sanitize door failing closed on garbage.
// Run: bun test site/src/game/war/command-book.test.ts

import { describe, expect, test } from "bun:test";
import {
  decodeCommandBook,
  emptyCommandBook,
  encodeCommandBook,
  enrollCommand,
  enrollSquadAlias,
  parseCommandLine,
  sanitizeCommandBook,
  type PersonalCommand,
} from "./command-book";
import type { VoiceSquadRef } from "./voice-command";

const ROSTER: VoiceSquadRef[] = [
  { id: "A0", name: "Squad 1 — Main" },
  { id: "A1", name: "Squad 2 — Flank L" },
  { id: "A2", name: "Squad 3 — Flank R" },
  { id: "A3", name: "Squad 4 — Rear" },
  { id: "A4", name: "Squad 5 — Reserve" },
];

function draft(partial: Partial<PersonalCommand>): Omit<PersonalCommand, "id"> {
  return { phrase: "git em boys", kind: "charge", addressee: "all", ...partial };
}

describe("the book's store door", () => {
  test("encode/decode round-trips entries and aliases", () => {
    const r = enrollCommand(emptyCommandBook(), draft({}));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const a = enrollSquadAlias(r.book, "MAIN", "Dream Squad");
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const back = decodeCommandBook(encodeCommandBook(a.book));
    expect(back.commands.length).toBe(1);
    expect(back.commands[0]!.phrase).toBe("git em boys");
    expect(back.commands[0]!.kind).toBe("charge");
    expect(back.squadAliases.MAIN).toBe("Dream Squad");
  });

  test("garbage decodes to an empty book, never a crash", () => {
    expect(decodeCommandBook("not json")).toEqual(emptyCommandBook());
    expect(decodeCommandBook(null)).toEqual(emptyCommandBook());
    expect(sanitizeCommandBook({ commands: "nope", squadAliases: 42 })).toEqual(emptyCommandBook());
    expect(sanitizeCommandBook({ commands: [{ phrase: "", kind: "hold", addressee: "all" }] }).commands).toEqual([]);
  });
});

describe("enrollment — the Dialect Law's door", () => {
  test("a phrase that already stands is refused, naming the clash", () => {
    const r1 = enrollCommand(emptyCommandBook(), draft({}));
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const r2 = enrollCommand(r1.book, draft({ kind: "hold" }));
    expect(r2.ok).toBe(false);
    if (r2.ok) return;
    expect(r2.reason).toContain("already stands");
  });

  test("a cover order without its second squad is refused", () => {
    const r = enrollCommand(emptyCommandBook(), draft({ phrase: "watch em", kind: "cover", addressee: "selected" }));
    expect(r.ok).toBe(false);
  });

  test("two squads can't answer to the same spoken name", () => {
    const a = enrollSquadAlias(emptyCommandBook(), "MAIN", "Dream Squad");
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = enrollSquadAlias(a.book, "FLANK_LEFT", "dream squad");
    expect(b.ok).toBe(false);
  });
});

describe("the one door — parseCommandLine", () => {
  test("a personal phrase WINS over the standard parse", () => {
    // "hold the line" reads as a standard hold to the raw parser; the
    // player's own book says it means CHARGE for everyone.
    const r = enrollCommand(emptyCommandBook(), draft({ phrase: "hold the line", kind: "charge", addressee: "all" }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const out = parseCommandLine("Hold the line!", "en", ROSTER, null, r.book);
    expect(out.heard).toBe(true);
    expect(out.orders.length).toBe(5);
    expect(out.orders.every((o) => o.kind === "charge")).toBe(true);
    expect(out.personal).toBe(true);
  });

  test("an enrolled alias makes the spoken name a real address", () => {
    const a = enrollSquadAlias(emptyCommandBook(), "MAIN", "Dream Squad");
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const out = parseCommandLine("Dream Squad, return fire", "en", ROSTER, null, a.book);
    expect(out.heard).toBe(true);
    expect(out.orders).toEqual([{ kind: "returnFire", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });

  test("'commands' and 'help' open the list — they never reach the judge", () => {
    for (const line of ["commands", "Help", "show commands"]) {
      const out = parseCommandLine(line, "en", ROSTER, null, emptyCommandBook());
      expect(out.orders).toEqual([{ kind: "commands" }]);
    }
  });

  test("a personal order to a squad not on the field is not heard", () => {
    const r = enrollCommand(emptyCommandBook(), draft({ phrase: "git em", addressee: "GHOST" as never }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const out = parseCommandLine("git em", "en", ROSTER, null, r.book);
    expect(out.heard).toBe(false);
  });

  test("with an empty book the standard parser still hears plainly", () => {
    const out = parseCommandLine("Squad 1, hold", "en", ROSTER, null, emptyCommandBook());
    expect(out.heard).toBe(true);
    expect(out.orders).toEqual([{ kind: "hold", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });

  test("a personal 'selected' order lands on the selected squad only", () => {
    const r = enrollCommand(emptyCommandBook(), draft({ phrase: "stay frosty", kind: "hold", addressee: "selected" }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const out = parseCommandLine("stay frosty", "en", ROSTER, "A2", r.book);
    expect(out.orders).toEqual([{ kind: "hold", squadId: "A2", squadName: "Squad 3 — Flank R" }]);
  });
});
