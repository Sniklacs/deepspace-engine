// CREW SEATS — the ranking + staging pins (owner, Nov 12 2026).
// Fit is the game's own numbers: line level first, the aptitude
// bonus as the earned tiebreak; staging never double-books a hero;
// the save's diff speaks the standing verbs and proves itself
// against a clone before anything posts.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import {
  crewAssignmentDirty,
  crewChangesFor,
  rankCrewCandidates,
  savedCrewAssignment,
  simulateFitChanges,
  stageCrewPick,
} from "./crew-seats";
import { escortCandidates } from "./escort";
import { applyVehicleFit } from "./vehicle-loadouts";

const T0 = 1_700_000_000_000;

function rosterState(): { s: GameState; roster: { id: string; name: string }[] } {
  const s = newGame("CrewTest", "watchers", T0);
  const heroes = escortCandidates(s).map((c) => ({ id: c.id, name: c.name }));
  const leaders = (s.leaders ?? []).map((l) => ({ id: l.id, name: l.name }));
  const seen = new Set<string>();
  const roster = [...heroes, ...leaders].filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  return { s, roster };
}

describe("ranking — the game's own numbers", () => {
  test("the highest pilot line stands first for the pilot's seat", () => {
    const { s, roster } = rosterState();
    expect(roster.length).toBeGreaterThan(1);
    // Season the LAST roster member into the colony's best pilot.
    const ace = roster[roster.length - 1];
    s.pilotSkills = { [ace.id]: { xp: 5000 } };
    const ranked = rankCrewCandidates(s, roster, "pilot");
    expect(ranked[0].id).toBe(ace.id);
    expect(ranked[0].level).toBeGreaterThan(ranked[1].level);
    // The order is level-desc all the way down.
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].level >= ranked[i].level).toBe(true);
  });

  test("an untalented hero's aptitude is exactly 1.00 — talent is a bonus, never a penalty", () => {
    const { s, roster } = rosterState();
    for (const c of rankCrewCandidates(s, roster, "gunner")) {
      expect(c.aptitude.mul >= 1).toBe(true);
    }
  });

  test("the driver's ranking reads the mech line", () => {
    const { s, roster } = rosterState();
    const hand = roster[0];
    s.mechSkills = { [hand.id]: { xp: 5000 } };
    const ranked = rankCrewCandidates(s, roster, "driver");
    expect(ranked[0].id).toBe(hand.id);
    expect(ranked[0].level).toBeGreaterThan(0);
  });
});

describe("staging — one hero, one seat, in the picture before the save", () => {
  test("picking a seated hero for another seat MOVES him — the old seat empties in the staging", () => {
    const staged = stageCrewPick(
      stageCrewPick({ pilot: null, engineer: null, gunner: null, logistics: null }, "engineer", "hero-a"),
      "gunner",
      "hero-a",
    );
    expect(staged.gunner).toBe("hero-a");
    expect(staged.engineer).toBeNull();
  });

  test("staging never mutates the input assignment", () => {
    const before = { pilot: "hero-a", engineer: null };
    const after = stageCrewPick(before, "engineer", "hero-a");
    expect(before.engineer).toBeNull();
    expect(before.pilot).toBe("hero-a");
    // The move law applies in the staging too: he left the pilot seat.
    expect(after.pilot).toBeNull();
    expect(after.engineer).toBe("hero-a");
  });
});

describe("the save — diff, verbs, proof", () => {
  test("the diff speaks seat for the pilot/driver and seat-station for the officers", () => {
    const saved = { pilot: null, engineer: "hero-b", gunner: null, logistics: null };
    const staged = { pilot: "hero-a", engineer: null, gunner: "hero-b", logistics: null };
    const changes = crewChangesFor(saved, staged, "ship");
    expect(changes).toEqual([
      { type: "seat", heroId: "hero-a" },
      { type: "seat-station", station: "engineer", heroId: null },
      { type: "seat-station", station: "gunner", heroId: "hero-b" },
    ]);
    expect(crewAssignmentDirty(saved, staged, "ship")).toBe(true);
    expect(crewAssignmentDirty(saved, saved, "ship")).toBe(false);
  });

  test("a swap proves clean against the clone — the verb's move law makes any order safe", () => {
    const { s, roster } = rosterState();
    const [a, b] = roster;
    // Saved: A pilots, B engineers. Staged: swap them.
    applyVehicleFit(s, "ship", { type: "seat", heroId: a.id }, { atBase: true, moving: false });
    applyVehicleFit(s, "ship", { type: "seat-station", station: "engineer", heroId: b.id }, { atBase: true, moving: false });
    const saved = savedCrewAssignment(s, "ship");
    const staged = stageCrewPick(stageCrewPick(saved, "pilot", b.id), "engineer", a.id);
    const changes = crewChangesFor(saved, staged, "ship");
    const verdict = simulateFitChanges(s, "ship", changes, { atBase: true, moving: false });
    expect(verdict.ok).toBe(true);
    // And the saved truth itself is untouched by the simulation.
    expect(savedCrewAssignment(s, "ship")).toEqual(saved);
  });

  test("seating a stranger is refused by the simulation — nothing would post", () => {
    const { s } = rosterState();
    const verdict = simulateFitChanges(s, "ship", [{ type: "seat", heroId: "no-such-hero" }], { atBase: true, moving: false });
    expect(verdict.ok).toBe(false);
  });
});
