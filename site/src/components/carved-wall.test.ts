// carved-wall.test.ts — pins for THE CARVED WALL (owner, Oct 21 2026;
// design/war-room-walls.md). The owner's three sayings are knife-carved
// into the War Room's Wall tab above the chalkboards. His exact-words
// law governs this file: the sayings are pinned CHARACTER FOR CHARACTER
// as dictated — including the deliberate space in "bal warts" (saying 3)
// and the missing full stop at its end. If a future edit "cleans up" a
// single character, these tests are supposed to go red.
// Source-pins follow the warroom-laws.test.ts precedent.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { WALL_CARVED_SAYINGS } from "../game/war/off-the-wall";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const offTheWall = read("BattleScene/OffTheWall.tsx");
const css = read("../styles/app.css");

describe("the carved sayings — verbatim, as dictated", () => {
  test("exactly three sayings — the unconfirmed fourth is never carved", () => {
    expect(WALL_CARVED_SAYINGS.length).toBe(3);
  });

  test("saying 1, character for character", () => {
    expect(WALL_CARVED_SAYINGS[0].text).toBe(
      "The fact that you want to be a dumbass is not my problem.",
    );
  });

  test("saying 2, character for character (the clean one)", () => {
    expect(WALL_CARVED_SAYINGS[1].text).toBe(
      "If Jack and Jill hadn't hit that swill then it would have never needed the pill.",
    );
  });

  test("saying 3 keeps the space in 'bal warts' and no full stop, as dictated", () => {
    expect(WALL_CARVED_SAYINGS[2].text).toBe("bal warts are for pussies");
    expect(WALL_CARVED_SAYINGS[2].text.startsWith("bal warts")).toBe(true);
  });

  test("the X-ed word is the profane one, and it is a word of the saying", () => {
    expect(WALL_CARVED_SAYINGS[0].xWord).toBe("dumbass");
    expect(WALL_CARVED_SAYINGS[1].xWord).toBeUndefined();
    expect(WALL_CARVED_SAYINGS[2].xWord).toBe("pussies");
    for (const s of WALL_CARVED_SAYINGS) {
      if (s.xWord) expect(s.text.includes(s.xWord)).toBe(true);
    }
  });
});

describe("the carved wall renders in the Wall view", () => {
  test("OffTheWall renders the carved panel from the wall data", () => {
    expect(offTheWall.includes("WALL_CARVED_SAYINGS")).toBe(true);
    expect(offTheWall.includes('data-testid="carved-wall"')).toBe(true);
    expect(offTheWall.includes("WALL_CARVED_SAYINGS.map")).toBe(true);
  });

  test("the panel is the room's face — rendered before the board flipper", () => {
    const panel = offTheWall.indexOf("<CarvedWall />");
    const flipper = offTheWall.indexOf("board flipper");
    expect(panel).toBeGreaterThan(0);
    expect(flipper).toBeGreaterThan(panel);
  });

  test("each saying gets its own carved line on the wall", () => {
    expect(offTheWall.includes("carved-saying-${saying.id}")).toBe(true);
    expect(offTheWall.includes('className="carved-x"')).toBe(true);
  });

  test("the carved treatment lives in CSS — inset cuts and the two-stroke X", () => {
    expect(css.includes(".carved-line {")).toBe(true);
    expect(css.includes(".carved-x::before")).toBe(true);
    expect(css.includes(".carved-x::after")).toBe(true);
  });
});
