// competitions.test.ts — GAME HALL v1 pins (owner, Oct 17 2026; built
// Oct 19). The Hall's founding truth is DATA: twelve poles, three of
// them crowns standing empty on purpose, an empty Book, empty boards,
// and a calendar that carries the owner's RATIFIED twelve (Oct 20
// 2026), aligned Nov 3 2026 — every week decided, marked as what it is.
// These pins guard that truth the way exit-law.test.ts guards the Exit
// Law: data assertions on game/competitions.ts, plus source pins that
// the Hall renders from that data and carries its doors and its exit.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BANNERS,
  PERSONAL_LADDER,
  PLANET_BOARD,
  SEASON_CALENDAR,
  THE_BOOK,
  bannerById,
} from "./competitions";
import {
  closeGameHall,
  gameHallSnapshot,
  openGameHall,
} from "./competitions-ui-store";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);

describe("the twelve poles — data", () => {
  test("exactly 12 banners, one per pole 1–12", () => {
    expect(BANNERS.length).toBe(12);
    const poles = BANNERS.map((b) => b.pole).sort((a, b) => a - b);
    expect(poles).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  test("the nine non-crown banners each carry an effect", () => {
    const nine = BANNERS.filter((b) => b.standing !== "crown");
    expect(nine.length).toBe(9);
    for (const b of nine) {
      expect(typeof b.effect).toBe("string");
      expect((b.effect ?? "").length > 20).toBe(true);
    }
  });

  test("three architect drafts stand as drafts, red pen pending", () => {
    const drafts = BANNERS.filter((b) => b.standing === "draft").map((b) => b.id);
    expect(drafts.sort()).toEqual(["the-legends-standard", "the-tireless-forge", "the-vigil"]);
  });

  test("exactly two banners are ruled but UNNAMED — the owner names them", () => {
    const unwritten = BANNERS.filter((b) => b.nameState === "unwritten");
    expect(unwritten.map((b) => b.id).sort()).toEqual(["colony-caps", "extra-squad"]);
    for (const b of unwritten) {
      expect(b.name).toBe(null);
      expect(b.standing).toBe("ruled");
    }
  });

  test("the Exploration Banner carries only a generic working name", () => {
    const b = bannerById("exploration-banner");
    expect(b?.nameState).toBe("generic");
    expect(b?.name).toBe("The Exploration Banner");
  });
});

describe("the three crowns stand empty", () => {
  test("exactly 3 crowns, on poles 10–12, nothing written on them", () => {
    const crowns = BANNERS.filter((b) => b.standing === "crown");
    expect(crowns.length).toBe(3);
    expect(crowns.map((c) => c.pole).sort((a, b) => a - b)).toEqual([10, 11, 12]);
    for (const c of crowns) {
      expect(c.name).toBe(null);
      expect(c.effect).toBe(null);
      expect(c.nameState).toBe("crown");
    }
    expect(crowns.map((c) => c.crownPlace).sort()).toEqual(["first", "second", "third"]);
  });
});

describe("founding state — the Book and the boards are honestly empty", () => {
  test("THE_BOOK has no games in it", () => {
    expect(THE_BOOK.length).toBe(0);
  });

  test("both season boards stand empty", () => {
    expect(PERSONAL_LADDER.length).toBe(0);
    expect(PLANET_BOARD.length).toBe(0);
  });

  test("the Hall renders the Book's empty state, not a fabricated history", () => {
    const src = read("../components/GameHall.tsx");
    expect(has(src, 'data-testid="hall-book-empty"')).toBe(true);
    expect(has(src, '"hall.bookEmpty"')).toBe(true);
    expect(has(src, "THE_BOOK")).toBe(true);
  });
});

describe("the season calendar — the Board", () => {
  test("12 weeks; weeks 1–9 hang a real banner, 10–12 are the permanent finals — named, points only", () => {
    expect(SEASON_CALENDAR.length).toBe(12);
    for (const w of SEASON_CALENDAR.slice(0, 9)) {
      expect(w.bannerId !== null && bannerById(w.bannerId!) !== null).toBe(true);
      expect(typeof w.format).toBe("string");
    }
    for (const w of SEASON_CALENDAR.slice(9)) {
      expect(w.bannerId).toBe(null);
      expect(typeof w.format).toBe("string");
      expect(w.formatStanding).toBe("designed");
    }
  });

  test("every non-crown banner is on the table exactly once", () => {
    const used = SEASON_CALENDAR.map((w) => w.bannerId).filter((x) => x !== null).sort();
    const nine = BANNERS.filter((b) => b.standing !== "crown").map((b) => b.id).sort();
    expect(used).toEqual(nine);
  });

  test("the calendar is the RATIFIED twelve (owner ruling, Oct 20 2026)", () => {
    expect(SEASON_CALENDAR.map((w) => w.format)).toEqual([
      "Hero Wars",
      "The Proving Shore",
      "Reverb Trials",
      "The Founding",
      "The Muster",
      "The Long Haul",
      "The Listening",
      "The Making",
      "The Vigil",
      "The Wide Picture",
      "The Knockout",
      "Crownfall",
    ]);
    // Ratified = decided: every week stands designed; no week is a
    // proposal and no week is undecided.
    expect(SEASON_CALENDAR.every((w) => w.formatStanding === "designed")).toBe(true);
    expect(SEASON_CALENDAR.filter((w) => w.formatStanding === "proposed").length).toBe(0);
    expect(SEASON_CALENDAR.filter((w) => w.formatStanding === "undecided").length).toBe(0);
  });

  test("each banner week hangs the banner the ratification pairs it with", () => {
    expect(SEASON_CALENDAR.map((w) => w.bannerId)).toEqual([
      "the-legends-standard",
      "planted-in-enemy-soil",
      "rage-against-the-chorus",
      "colony-caps",
      "extra-squad",
      "exploration-banner",
      "oracles-blessing",
      "the-tireless-forge",
      "the-vigil",
      null,
      null,
      null,
    ]);
  });
});

describe("the Board drop-downs — every week explains itself (owner, Nov 3 2026)", () => {
  test("every week carries an explanation, in short lines", () => {
    for (const w of SEASON_CALENDAR) {
      expect(Array.isArray(w.explainer)).toBe(true);
      expect(w.explainer.length >= 2).toBe(true);
      for (const line of w.explainer) {
        expect(typeof line).toBe("string");
        expect(line.trim().length > 0).toBe(true);
        expect(line.length <= 140).toBe(true);
      }
    }
  });

  test("the weeks explain the formats the ratification names", () => {
    const byWeek = (n: number) => SEASON_CALENDAR[n - 1].explainer.join(" ");
    expect(byWeek(1).includes("borrowed heroes")).toBe(true);
    expect(byWeek(2).includes("Fastest breach")).toBe(true);
    expect(byWeek(3).includes("G5 Bastion")).toBe(true);
    expect(byWeek(4).includes("sub-colony")).toBe(true);
    expect(byWeek(5).includes("reverb ceiling")).toBe(true);
    expect(byWeek(6).includes("seeded sites")).toBe(true);
    expect(byWeek(7).includes("Oracle boosts")).toBe(true);
    expect(byWeek(8).includes("board of orders")).toBe(true);
    expect(byWeek(9).includes("research chain")).toBe(true);
    expect(byWeek(10).includes("30v30")).toBe(true);
    expect(byWeek(11).includes("seeded bracket")).toBe(true);
    expect(byWeek(12).includes("grand melee")).toBe(true);
  });

  test("no week carries proposal or not-yet-decided language — the calendar is ratified", () => {
    for (const w of SEASON_CALENDAR) {
      const text = w.explainer.join(" ");
      expect(text.includes("A proposal")).toBe(false);
      expect(text.includes("not yet decided")).toBe(false);
      expect(w.formatStanding === "designed").toBe(true);
    }
  });

  test("the finals state what they run for: standings points, and that they never rotate", () => {
    for (const w of SEASON_CALENDAR.slice(9)) {
      const text = w.explainer.join(" ");
      expect(text.includes("Points only")).toBe(true);
      expect(text.includes("overall standings")).toBe(true);
      expect(text.includes("never rotates")).toBe(true);
    }
  });

  test("the Hall renders the drop-downs from the explainer data", () => {
    const src = read("../components/GameHall.tsx");
    expect(has(src, "hall-week-toggle-")).toBe(true);
    expect(has(src, "hall-week-detail-")).toBe(true);
    expect(has(src, "aria-expanded")).toBe(true);
    expect(has(src, "w.explainer.map")).toBe(true);
  });
});

describe("the Hall renders from the data module", () => {
  test("poles render by mapping the banner data", () => {
    const src = read("../components/GameHall.tsx");
    expect(has(src, "BANNERS.map")).toBe(true);
    expect(has(src, "hall-pole-")).toBe(true);
    expect(has(src, "SEASON_CALENDAR.map")).toBe(true);
  });
});

describe("Exit Law — the Hall has a visible working exit", () => {
  test("the overlay is a Sheet with a SheetHeader close wired to closeGameHall", () => {
    const src = read("../components/GameHallOverlay.tsx");
    expect(has(src, "<Sheet ")).toBe(true);
    expect(has(src, "SheetHeader")).toBe(true);
    expect(has(src, "onClose={closeGameHall}")).toBe(true);
  });

  test("the SheetHeader close button meets the 44px floor (Sheet.tsx)", () => {
    const src = read("../components/Sheet.tsx");
    expect(has(src, "h-11 w-11")).toBe(true);
  });
});

describe("the doors — one Hall behind every door", () => {
  // RE-PINNED Nov 12 2026 (small-buttons pass, geometry only): the
  // door's fixed 44px became the compact standard's .btn-std (36px at
  // dial 1, dial-priced) by the owner's small-screen order.
  test("the pinned-cluster door is a Button-Law button at the compact standard", () => {
    const src = read("../components/GameHallDoorButton.tsx");
    expect(has(src, 'data-testid="game-hall-door"')).toBe(true);
    expect(has(src, "btn-std")).toBe(true);
    expect(has(src, "border")).toBe(true);
  });

  test("the ribbon's pinned cluster carries the Hall door beside Learn", () => {
    const src = read("../components/shell/Ribbon.tsx");
    expect(has(src, "GameHallDoorButton")).toBe(true);
    expect(has(src, "onHall")).toBe(true);
  });

  test("the Arena carries the primary door", () => {
    const src = read("../components/ArenaPanel.tsx");
    expect(has(src, 'data-testid="arena-game-hall-door"')).toBe(true);
    expect(has(src, "openGameHall")).toBe(true);
    expect(has(src, "min-h-[44px]")).toBe(true);
  });
});

describe("the hall store", () => {
  test("open and close flip the one shared state", () => {
    closeGameHall();
    expect(gameHallSnapshot().hallOpen).toBe(false);
    openGameHall();
    expect(gameHallSnapshot().hallOpen).toBe(true);
    closeGameHall();
    expect(gameHallSnapshot().hallOpen).toBe(false);
  });
});
