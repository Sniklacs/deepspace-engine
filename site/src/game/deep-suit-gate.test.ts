// THE DEEP-SITE SUIT GATE + THE LOCKED BOX'S DOOR (owner ruling,
// Nov 25 2026): the Dark Matter Observatory stood hangared on
// production with NO Commit Supplies in its box — the player was
// short ONE hazmat suit of the four the gate needs, and the locked
// box offered no way to build it and commit. The ruling: the commit
// flow stands in EVERY site box, locked or not, and its shortage
// pop-up is the build-the-missing-suits door.
//
// The trap these tests pin: launch ELIGIBILITY never counts the
// suits (an under-geared run is legal — it pays in radiation), so a
// flow that reads eligibility alone sails past the hangar lock, and
// a locked box without the button strands the player entirely. The
// gate has its own count (expeditionDeepSuitShort — the hangar's own
// deepSiteSuitNeed against stores), the flow's press/build/modal all
// read it, and both locked placements (hangar card, picker row)
// carry the button.
// Run: bun test site/src/game/deep-suit-gate.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { newGame } from "./engine";
import { expeditionDeepSuitShort, expeditionEligibility } from "./client-utils";
import { getZone, ZONES } from "./zones";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

/** Stocked and stepped out — short only where a test says so. */
function stocked(hazmat: number): GameState {
  const s = newGame("Suit Gate Test", "watchers", NOW);
  Object.assign(s.resources, {
    supplies: 500000, embers: 100000, gas: 40, battery: 40, skmech: 10,
    medkit: 2, mechkit: 2, armorkit: 2, hazmat, shots: 8, alloys: 3,
  });
  s.scientists = 3;
  return s;
}

describe("expeditionDeepSuitShort — the hangar's own count", () => {
  const observatory = getZone("dark-matter-observatory"); // rad 95 → suit set 4

  test("Hans's shape: 3 of 4 suits in stores — short exactly 1", () => {
    expect(expeditionDeepSuitShort(stocked(3), observatory)).toBe(1);
  });

  test("the full set in stores — the gate stands open", () => {
    expect(expeditionDeepSuitShort(stocked(4), observatory)).toBe(0);
    expect(expeditionDeepSuitShort(stocked(9), observatory)).toBe(0);
  });

  test("no suits at all — short the whole set", () => {
    expect(expeditionDeepSuitShort(stocked(0), observatory)).toBe(4);
  });

  test("fractional stores floor like every other ledger", () => {
    expect(expeditionDeepSuitShort(stocked(3.7), observatory)).toBe(1);
  });

  test("mild ground has no suit gate, however bare the stores", () => {
    const mild = ZONES.find((z) => z.radiationLevel < 35)!;
    expect(expeditionDeepSuitShort(stocked(0), mild)).toBe(0);
  });
});

describe("the trap: eligibility alone never sees the lock", () => {
  test("short one suit, eligibility still reads ok — the flow needs its own gate", () => {
    const s = stocked(3);
    const elig = expeditionEligibility(s, getZone("dark-matter-observatory"));
    expect(elig.ok).toBe(true);
    expect(elig.needsRiskConfirm).toBe(true);
    expect(expeditionDeepSuitShort(s, getZone("dark-matter-observatory"))).toBe(1);
  });
});

describe("the door stands in the locked boxes (source pins)", () => {
  const play = src("routes/play.tsx");
  const flow = src("components/commit-supplies.tsx");

  test("the hangar card carries Commit Supplies locked AND unlocked", () => {
    expect(play.split("commit-supplies-hangar-").length - 1 >= 2).toBe(true);
  });

  test("the locked picker row carries the door beside the Circuit button", () => {
    expect(play).toContain("commit-supplies-row-locked-");
  });

  test("the shared flow reads the suit gate in press, build and pop-up", () => {
    expect(flow).toContain("expeditionDeepSuitShort as deepSuitShort");
    expect(flow.split("deepSuitShort(").length - 1 >= 3).toBe(true);
    // the pop-up ledgers the suits and builds them as a bench craft
    expect(flow).toContain("suitShort");
    expect(flow).toContain('kind: "hazmat", short: suitShort');
  });
});
