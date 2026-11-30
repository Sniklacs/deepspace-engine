import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { RaceId } from "../types";
import {
  BUGGY_ART,
  BUGGY_RACE_ART,
  buggyArtSrc,
  buggyArtSrcFor,
  buggyRaceArt,
  groundShipArt,
  groundShipArtAngles,
  groundShipArtAnglesFor,
  buggyRaceFineArt,
  buggyModelArt,
  buggyModelFineArt,
  frigateRaceArt,
  frigateRaceFineArt,
  landedShipArt,
  SHIP_MODEL_ART,
  shipFineArtAngles,
  shipFineArtAnglesFor,
  shipModelArt,
  shipModelFineArt,
  shipModelSet,
  shipModelSideArt,
  BUGGY_ANGLES,
  BUGGY_FINE_ANGLES,
  SHIP_GROUND_ART,
  stripeSrcX,
  type BuggyAngle,
} from "./buggy-skins";

// ============================================================================
// BUGGY RACE SKINS — the resolver pins (Nov 6 2026). Every race wears
// its OWN painted machine (the owner's approved plates); the resolver
// is the one truth the ground, the wheel and the fit window share.
// ============================================================================

const RACES: RaceId[] = ["grays", "nephilim", "draconians", "anunnaki", "ashtar", "watchers"];
const ANGLES: BuggyAngle[] = ["side", "front", "back"];

describe("buggy race skin registry", () => {
  test("EVERY race resolves to its own three-elevation set — no race left in the base skin", () => {
    for (const race of RACES) {
      const set = buggyRaceArt(race);
      if (!set) throw new Error(`no buggy skin set resolved for ${race}`);
      for (const angle of ANGLES) {
        expect(buggyArtSrcFor(race, angle)).toBe(`/art/vehicles/buggy-${race}-${angle}.webp`);
      }
    }
  });

  test("every race carries FRONT and BACK and SIDE — a skin is every direction (Front Law)", () => {
    for (const race of RACES) {
      const set = BUGGY_RACE_ART[race];
      for (const angle of ANGLES) {
        expect(typeof set[angle]).toBe("string");
        expect(set[angle].length).toBeGreaterThan(0);
      }
      expect(set.front).not.toBe(set.back);
      expect(set.side).not.toBe(set.front);
      expect(set.side).not.toBe(set.back);
    }
  });

  test("no two races share a skin — a set that could belong to any race is a failure", () => {
    const seen = new Map<string, RaceId>();
    for (const race of RACES) {
      for (const angle of ANGLES) {
        const src = buggyArtSrcFor(race, angle);
        expect(seen.has(src)).toBe(false);
        seen.set(src, race);
        // ...and never the base skin's file either.
        expect(src).not.toBe(BUGGY_ART[angle]);
      }
    }
    expect(seen.size).toBe(RACES.length * ANGLES.length);
  });

  test("every registered path's file exists on disk", () => {
    for (const race of RACES) {
      for (const angle of ANGLES) {
        const src = buggyArtSrcFor(race, angle);
        // Anchor to THIS file, never the process cwd (chorus-skins lesson).
        expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
      }
    }
  });

  test("absent or unknown race falls back to the base skin — never a wrong race's paint", () => {
    for (const angle of ANGLES) {
      expect(buggyArtSrcFor(null, angle)).toBe(BUGGY_ART[angle]);
      expect(buggyArtSrcFor(undefined, angle)).toBe(BUGGY_ART[angle]);
      expect(buggyArtSrcFor("", angle)).toBe(BUGGY_ART[angle]);
      expect(buggyArtSrcFor("no-such-race", angle)).toBe(BUGGY_ART[angle]);
      expect(buggyArtSrcFor("unbound", angle)).toBe(BUGGY_ART[angle]);
    }
    expect(buggyRaceArt(null)).toBeNull();
    expect(buggyRaceArt("no-such-race")).toBeNull();
    // The base resolver itself is untouched.
    expect(buggyArtSrc("side")).toBe("/art/vehicles/buggy-side.webp");
  });
});

// ============================================================================
// THE SMOOTH TURN (Nov 10 2026) — the two three-quarter masters join
// every set (back-side at 45°, front-side at 135°; the mirrored
// masters cover the other flank), and the stripe mirror the ground
// draw consumes is pinned as pure math.
// ============================================================================

const QUARTERS: BuggyAngle[] = ["backside", "frontside"];

describe("buggy three-quarter masters", () => {
  test("EVERY race resolves its own back-side and front-side — and so does the base", () => {
    for (const race of RACES) {
      for (const angle of QUARTERS) {
        expect(buggyArtSrcFor(race, angle)).toBe(`/art/vehicles/buggy-${race}-${angle}.webp`);
        expect(buggyArtSrcFor(race, angle)).not.toBe(BUGGY_ART[angle]);
      }
    }
    for (const angle of QUARTERS) {
      expect(buggyArtSrc(angle)).toBe(`/art/vehicles/buggy-${angle}.webp`);
      expect(buggyArtSrcFor(null, angle)).toBe(BUGGY_ART[angle]);
    }
  });

  test("the three-quarter masters SHIP on disk for every set, base included", () => {
    // Anchor to THIS file, never the process cwd (chorus-skins lesson).
    for (const race of RACES) {
      for (const angle of QUARTERS) {
        const src = buggyArtSrcFor(race, angle);
        expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
      }
    }
    for (const angle of QUARTERS) {
      const src = buggyArtSrc(angle);
      expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
    }
  });

  test("no two sets share a three-quarter — and a quarter is never its own neighbour", () => {
    const seen = new Set<string>();
    for (const race of RACES) {
      for (const angle of QUARTERS) {
        const src = buggyArtSrcFor(race, angle);
        expect(seen.has(src)).toBe(false);
        seen.add(src);
      }
      const set = BUGGY_RACE_ART[race];
      expect(set.backside).not.toBe(set.back);
      expect(set.backside).not.toBe(set.side);
      expect(set.frontside).not.toBe(set.side);
      expect(set.frontside).not.toBe(set.front);
    }
    expect(seen.size).toBe(RACES.length * QUARTERS.length);
  });
});

describe("the stripe mirror", () => {
  test("unflipped, a stripe reads its own source", () => {
    expect(stripeSrcX(120, 30, 900, false)).toBe(120);
    expect(stripeSrcX(0, 30, 900, false)).toBe(0);
  });

  test("flipped, a stripe reads the mirrored stripe — the left edge trades with the right", () => {
    expect(stripeSrcX(0, 30, 900, true)).toBe(870); // the first stripe reads the last
    expect(stripeSrcX(870, 30, 900, true)).toBe(0); // ...and the last reads the first
    expect(stripeSrcX(435, 30, 900, true)).toBe(435); // the centre stripe maps to itself
  });

  test("flipping twice is the identity — a mirror of a mirror is the painting", () => {
    for (const sx of [0, 17, 250, 869]) {
      expect(stripeSrcX(stripeSrcX(sx, 30, 900, true), 30, 900, true)).toBe(sx);
    }
  });
});

// ===========================================================================
// SHIP GROUND ELEVATIONS — the Wave 4 pins (Nov 9 2026). Every
// manufactured class wears its OWN keyed ground painting; no class
// falls back to flat card art on the ground any more.
// ===========================================================================

const SHIP_CLASSES = ["scout", "frigate", "bulwark", "vanguard", "fatcat", "herald"];

describe("ship ground art registry", () => {
  test("EVERY manufactured class resolves to its own ground elevation", () => {
    for (const cls of SHIP_CLASSES) {
      expect(groundShipArt(cls)).toBe(`/art/vehicles/ship-${cls}-side.webp`);
    }
  });

  test("no two classes share an elevation — a hull reads as itself", () => {
    const seen = new Set(Object.values(SHIP_GROUND_ART));
    expect(seen.size).toBe(SHIP_CLASSES.length);
  });

  test("every registered elevation's file exists on disk", () => {
    for (const cls of SHIP_CLASSES) {
      const src = groundShipArt(cls);
      if (!src) throw new Error(`no ground art resolved for ${cls}`);
      expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
    }
  });

  test("an unknown class resolves null — the caller falls back, never a wrong hull", () => {
    expect(groundShipArt("no-such-class")).toBeNull();
    expect(groundShipArt("")).toBeNull();
  });
});

// ===========================================================================
// THE SHIP'S VIEW MASTERS (ship-straight, Nov 14 2026): the Scout —
// the command ship, the hull the flight model flies — carries the
// buggy's five bearing paintings, so the chase seat reads her stern
// and a turn melts through the quarters. Other classes keep the
// single elevation until their own masters are painted.
// ===========================================================================

describe("ship view masters (ship-straight)", () => {
  test("the scout resolves all five masters, side = the standing elevation", () => {
    const set = groundShipArtAngles("scout");
    if (!set) throw new Error("the scout must carry a view-master set");
    expect(set.back).toBe("/art/vehicles/ship-scout-back.webp");
    expect(set.backside).toBe("/art/vehicles/ship-scout-backside.webp");
    expect(set.side).toBe(groundShipArt("scout"));
    expect(set.frontside).toBe("/art/vehicles/ship-scout-frontside.webp");
    expect(set.front).toBe("/art/vehicles/ship-scout-front.webp");
  });

  test("every scout master's file exists on disk", () => {
    const set = groundShipArtAngles("scout");
    if (!set) throw new Error("the scout must carry a view-master set");
    for (const angle of BUGGY_ANGLES) {
      expect(existsSync(fileURLToPath(new URL(`../../../public${set[angle]}`, import.meta.url)))).toBe(true);
    }
  });

  test("classes without a painted set resolve null — the legacy elevation stands", () => {
    for (const cls of ["frigate", "bulwark", "vanguard", "fatcat", "herald", "no-such-class", ""]) {
      expect(groundShipArtAngles(cls)).toBeNull();
    }
  });
});

// ============================================================================
// THE DOUBLED TURN SETS (skin sweep, Nov 23 2026) — the fine half-step
// registries: the Draconian buggy and the scout carry them; every
// other set keeps the coarse sweep until its own masters are painted.
// ============================================================================

describe("the doubled turn sets (fine half-steps)", () => {
  test("the draconian buggy carries the four fine half-steps, every file on disk", () => {
    const fine = buggyRaceFineArt("draconians");
    if (!fine) throw new Error("the draconian set must carry fine masters");
    expect(fine.backquarter).toBe("/art/vehicles/buggy-draconians-backquarter.webp");
    expect(fine.backsidequarter).toBe("/art/vehicles/buggy-draconians-backsidequarter.webp");
    expect(fine.sidequarter).toBe("/art/vehicles/buggy-draconians-sidequarter.webp");
    expect(fine.frontsidequarter).toBe("/art/vehicles/buggy-draconians-frontsidequarter.webp");
    for (const angle of BUGGY_FINE_ANGLES) {
      expect(existsSync(fileURLToPath(new URL(`../../../public${fine[angle]}`, import.meta.url)))).toBe(true);
    }
  });

  test("every other race's buggy keeps the coarse sweep — no fine set resolves", () => {
    for (const race of RACES) {
      if (race === "draconians") continue;
      expect(buggyRaceFineArt(race)).toBeNull();
    }
    expect(buggyRaceFineArt(null)).toBeNull();
    expect(buggyRaceFineArt(undefined)).toBeNull();
    expect(buggyRaceFineArt("no-such-race")).toBeNull();
  });

  test("the scout carries her four fine half-steps, every file on disk", () => {
    const fine = shipFineArtAngles("scout");
    if (!fine) throw new Error("the scout must carry fine masters");
    expect(fine.backquarter).toBe("/art/vehicles/ship-scout-backquarter.webp");
    expect(fine.backsidequarter).toBe("/art/vehicles/ship-scout-backsidequarter.webp");
    expect(fine.sidequarter).toBe("/art/vehicles/ship-scout-sidequarter.webp");
    expect(fine.frontsidequarter).toBe("/art/vehicles/ship-scout-frontsidequarter.webp");
    for (const angle of BUGGY_FINE_ANGLES) {
      expect(existsSync(fileURLToPath(new URL(`../../../public${fine[angle]}`, import.meta.url)))).toBe(true);
    }
  });

  test("ship classes without a fine set resolve null — the coarse sweep stands", () => {
    for (const cls of ["frigate", "bulwark", "vanguard", "fatcat", "herald", "no-such-class", ""]) {
      expect(shipFineArtAngles(cls)).toBeNull();
    }
  });
});

// ============================================================================
// THE MODEL LAYER (buggy/ships ground bake, Nov 29 2026) — the ground
// machines wear their race's real 3D model, baked to the seam's nine
// bearings. The pins: every race carries the full nine for BOTH the
// buggy and the frigate, every file ships on disk, no race shares
// another's bake, and the race-aware ship resolver leaves the scout
// and the legacy classes byte-identical.
// ============================================================================

describe("the model layer — buggy bakes", () => {
  test("EVERY race resolves all nine model masters at the model paths", () => {
    for (const race of RACES) {
      const masters = buggyModelArt(race);
      if (!masters) throw new Error(`no model buggy set resolved for ${race}`);
      for (const angle of BUGGY_ANGLES) {
        expect(masters[angle]).toBe(`/art/vehicles/model/buggy-${race}-${angle}.webp`);
      }
      const fine = buggyModelFineArt(race);
      if (!fine) throw new Error(`no model buggy fine set resolved for ${race}`);
      for (const angle of BUGGY_FINE_ANGLES) {
        expect(fine[angle]).toBe(`/art/vehicles/model/buggy-${race}-${angle}.webp`);
      }
    }
  });

  test("every baked buggy master's file exists on disk — all six races, all nine bearings", () => {
    for (const race of RACES) {
      const masters = buggyModelArt(race);
      const fine = buggyModelFineArt(race);
      if (!masters || !fine) throw new Error(`model set missing for ${race}`);
      for (const src of [...Object.values(masters), ...Object.values(fine)]) {
        expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
      }
    }
  });

  test("no two races share a bake — and a bake is never the painting it falls back to", () => {
    const seen = new Set<string>();
    for (const race of RACES) {
      const masters = buggyModelArt(race);
      if (!masters) throw new Error(`model set missing for ${race}`);
      for (const angle of BUGGY_ANGLES) {
        expect(seen.has(masters[angle])).toBe(false);
        seen.add(masters[angle]);
        expect(masters[angle]).not.toBe(buggyArtSrcFor(race, angle));
      }
    }
    expect(seen.size).toBe(RACES.length * BUGGY_ANGLES.length);
  });

  test("absent or unknown race resolves null — the paintings stand untouched", () => {
    expect(buggyModelArt(null)).toBeNull();
    expect(buggyModelArt(undefined)).toBeNull();
    expect(buggyModelArt("")).toBeNull();
    expect(buggyModelArt("no-such-race")).toBeNull();
    expect(buggyModelFineArt(null)).toBeNull();
    expect(buggyModelFineArt("no-such-race")).toBeNull();
  });
});

describe("the model layer — frigate race masters", () => {
  test("EVERY race resolves all nine frigate masters at the model paths, every file on disk", () => {
    for (const race of RACES) {
      const masters = frigateRaceArt(race);
      if (!masters) throw new Error(`no frigate set resolved for ${race}`);
      for (const angle of BUGGY_ANGLES) {
        expect(masters[angle]).toBe(`/art/vehicles/model/ship-frigate-${race}-${angle}.webp`);
      }
      const fine = frigateRaceFineArt(race);
      if (!fine) throw new Error(`no frigate fine set resolved for ${race}`);
      for (const angle of BUGGY_FINE_ANGLES) {
        expect(fine[angle]).toBe(`/art/vehicles/model/ship-frigate-${race}-${angle}.webp`);
      }
      for (const src of [...Object.values(masters), ...Object.values(fine)]) {
        expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
      }
    }
  });

  test("absent or unknown race resolves null — the class elevation stands", () => {
    expect(frigateRaceArt(null)).toBeNull();
    expect(frigateRaceArt(undefined)).toBeNull();
    expect(frigateRaceArt("no-such-race")).toBeNull();
    expect(frigateRaceFineArt(null)).toBeNull();
    expect(frigateRaceFineArt("no-such-race")).toBeNull();
  });
});

describe("the race-aware ship resolver (frigate by race, the rest by class)", () => {
  test("a frigate with a known race wears her race's baked masters + fine set", () => {
    for (const race of RACES) {
      expect(groundShipArtAnglesFor("frigate", race)).toBe(frigateRaceArt(race));
      expect(shipFineArtAnglesFor("frigate", race)).toBe(frigateRaceFineArt(race));
    }
  });

  test("a frigate with no race keeps the legacy read — no set, no fine set", () => {
    expect(groundShipArtAnglesFor("frigate", null)).toBeNull();
    expect(groundShipArtAnglesFor("frigate", undefined)).toBeNull();
    expect(groundShipArtAnglesFor("frigate", "no-such-race")).toBeNull();
    expect(shipFineArtAnglesFor("frigate", null)).toBeNull();
    expect(shipFineArtAnglesFor("frigate", "no-such-race")).toBeNull();
  });

  test("the scout reads byte-identical whatever race is named — her class seam is untouched", () => {
    for (const race of [...RACES, null, undefined]) {
      expect(groundShipArtAnglesFor("scout", race)).toBe(groundShipArtAngles("scout"));
      expect(shipFineArtAnglesFor("scout", race)).toBe(shipFineArtAngles("scout"));
    }
  });

  test("classes without a set stay setless under any race — the single elevation stands", () => {
    for (const cls of ["bulwark", "vanguard", "fatcat", "herald", "no-such-class", ""]) {
      for (const race of [...RACES, null]) {
        expect(groundShipArtAnglesFor(cls, race)).toBeNull();
        expect(shipFineArtAnglesFor(cls, race)).toBeNull();
      }
    }
  });
});

// ============================================================================
// THE SHIP MODEL TABLE (ship-models build, Nov 29 2026) — the model
// seam generalized past the frigate. The frigate is the only hull
// ever cooked, so she is the table's only entry today; these pins
// hold the two truths the generalization must never break: her reads
// are the SAME objects the frigate seam always returned, and every
// uncooked class resolves null so its paintings stand untouched
// until its own bake lands in the table.
// ============================================================================

describe("the ship model table — one seam for every class", () => {
  test("the frigate's table entry IS her standing set — same objects, same paths", () => {
    for (const race of RACES) {
      const set = shipModelSet("frigate", race);
      if (!set) throw new Error(`no model set for frigate/${race}`);
      expect(set.coarse).toBe(frigateRaceArt(race));
      expect(set.fine).toBe(frigateRaceFineArt(race));
      expect(shipModelArt("frigate", race)).toBe(frigateRaceArt(race));
      expect(shipModelFineArt("frigate", race)).toBe(frigateRaceFineArt(race));
      expect(SHIP_MODEL_ART.frigate?.[race]).toBe(set);
    }
  });

  test("every uncooked class resolves null under every race — no model is invented", () => {
    for (const cls of ["scout", "bulwark", "vanguard", "fatcat", "herald", "tender", "no-such-class", ""]) {
      for (const race of [...RACES, null, undefined, "no-such-race"]) {
        expect(shipModelSet(cls, race)).toBeNull();
        expect(shipModelArt(cls, race)).toBeNull();
        expect(shipModelFineArt(cls, race)).toBeNull();
        expect(shipModelSideArt(cls, race)).toBeNull();
      }
    }
    expect(shipModelSet("frigate", null)).toBeNull();
    expect(shipModelSet("frigate", "no-such-race")).toBeNull();
  });

  test("the model side read: a frigate wears her own race's baked side, on disk", () => {
    for (const race of RACES) {
      const side = shipModelSideArt("frigate", race);
      expect(side).toBe(`/art/vehicles/model/ship-frigate-${race}-side.webp`);
      if (!side) throw new Error("unreachable");
      expect(existsSync(fileURLToPath(new URL(`../../../public${side}`, import.meta.url)))).toBe(true);
    }
  });
});

describe("the landed read — model side first, the class painting behind her", () => {
  test("a frigate stands on her race's model side, never the generic painting", () => {
    for (const race of RACES) {
      expect(landedShipArt("frigate", race)).toBe(`/art/vehicles/model/ship-frigate-${race}-side.webp`);
      expect(landedShipArt("frigate", race)).not.toBe(groundShipArt("frigate"));
    }
  });

  test("an uncooked class stands on her keyed ground painting, whatever the race", () => {
    for (const cls of ["scout", "bulwark", "vanguard", "fatcat", "herald"]) {
      for (const race of [...RACES, null]) {
        expect(landedShipArt(cls, race)).toBe(`/art/vehicles/ship-${cls}-side.webp`);
      }
    }
  });

  test("the tender — no model, no painting — resolves null, never a placeholder", () => {
    for (const race of [...RACES, null]) {
      expect(landedShipArt("tender", race)).toBeNull();
    }
    expect(landedShipArt("no-such-class", "grays")).toBeNull();
  });
});
