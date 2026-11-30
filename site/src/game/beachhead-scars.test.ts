// BEACHHEAD SCARS — the eject hunt (Nov 24 2026).
//
// Hans, on the production Beachhead (Nov 23 walk): the room "looks
// cool, then EJECTED me completely out of the game"; on re-entry a
// vehicle stood as "just a card." The Boarding crew's lead, confirmed
// here with file evidence:
//
//   · There is NO error boundary anywhere in src (grep ErrorBoundary /
//     componentDidCatch / getDerivedStateFromError: zero hits). Any
//     render throw unmounts the whole app — that IS the eject,
//     whatever the throw was.
//   · The throwers are the scar family in beachhead clothes: records
//     an older build wrote wrong, sitting in containers NO ensure
//     repairs on any path, so they sail through getState/publicState
//     to the client and throw at RENDER, in the room's own
//     derivations:
//       — forwardBaseSites entries: ensureForwardBaseSites derefs
//         s.staged with no entry guard (the ensure itself throws),
//         and it runs only inside forward-base verbs, never on the
//         read path. BeachheadRoom filters s.beachheadId per entry.
//       — sectors entries: ensureBeachheads ensures the array, never
//         its entries; beachheadSummary maps s.id / s.label.
//       — force parts (garrison / conversion defenderForce / column
//         parts): never repaired anywhere; forceCounts iterates
//         f.parts (null part → p.type throws; non-array parts →
//         for...of throws), and the room reduces col.parts directly.
//       — bunker emplaced kit: never shape-checked; bunkerDefenses
//         maps (b.emplaced ?? []) — a non-array throws, a null kit
//         entry throws in kitWrecked (kit.hp01).
//
// The discipline (the scar sweep's): repair at the ensure that owns
// the container; a scarred save heals on its next read; healthy
// records pass through untouched. These tests seed each scar the way
// an older build would have written it and pin the heal.
// Run: bun test site/src/game/beachhead-scars.test.ts
import { describe, expect, test } from "bun:test";
import { advance, ensureBeachheads, ensureForwardBaseSites, newGame } from "./engine";
import { publicState } from "./api";
import {
  beachheadSummary, bunkerCapacity, bunkerDefenses, bunkerDepot, bunkerViewState,
  columnPositionAt, forceCounts, kitWrecked, type Beachhead,
} from "./war/beachheads";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const A = (s: GameState) => s as unknown as Record<string, any>;

function seeded(): GameState {
  const s = newGame("Beachhead Scars", "draconians" as never, NOW);
  advance(s, NOW + 60_000); // seeds bh-1, the first strip
  return JSON.parse(JSON.stringify(s)) as GameState;
}

const viewer = { colonyId: "x", colonyName: "X", worldId: "home" };

/** The room's whole derivation set, run the way BeachheadRoom runs
 *  it. If any of these throws, the room threw — and with no boundary
 *  standing, the player was out of the game. */
function runRoomDerivations(s: GameState): void {
  const bh = (s.beachheads ?? [])[0] as Beachhead;
  const summary = beachheadSummary(bh, viewer as never);
  expect(summary.total).toBe(bh.bunkers.length);
  for (const b of bh.bunkers) {
    bunkerViewState(b);
    forceCounts(b.garrison);
    if (b.conversion?.defenderForce) forceCounts(b.conversion.defenderForce);
    bunkerCapacity(b);
    bunkerDepot(b);
    for (const k of bunkerDefenses(b)) kitWrecked(k);
  }
  for (const col of bh.columns) {
    col.parts.reduce((n: number, p: { count: number }) => n + p.count, 0);
    const dest = bh.bunkers.find((b) => b.id === col.toBunkerId);
    if (dest) columnPositionAt(col, dest, NOW);
  }
  (s.forwardBaseSites ?? []).filter((x: { beachheadId: string }) => x.beachheadId === bh.id);
}

describe("forward-base sites — the container no read path repaired", () => {
  test("a null site entry throws the ensure itself, before any heal", () => {
    const s = seeded();
    A(s).forwardBaseSites = [null];
    expect(() => ensureForwardBaseSites(s)).not.toThrow();
    expect(A(s).forwardBaseSites).toEqual([]);
  });

  test("advance completes over a scarred site list and heals it", () => {
    const s = seeded();
    A(s).forwardBaseSites = [null, { id: "fb-1", beachheadId: "bh-1", staged: "scarred" }];
    expect(() => advance(s, NOW + 120_000)).not.toThrow();
    const sites = A(s).forwardBaseSites;
    expect(sites.length).toBe(1);
    expect(sites[0].staged).toEqual({ bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 });
    runRoomDerivations(s);
  });
});

describe("beachhead records — the scars the room renders over", () => {
  test("a null sector entry: beachheadSummary threw at render", () => {
    const s = seeded();
    A(s).beachheads[0].sectors.push(null);
    ensureBeachheads(s, NOW);
    expect(A(s).beachheads[0].sectors.every((x: unknown) => !!x && typeof x === "object")).toBe(true);
    runRoomDerivations(s);
  });

  test("garrison parts: a null part and a scarred kind, healed to the true counts", () => {
    const s = seeded();
    const bh = A(s).beachheads[0];
    const b = bh.bunkers[0];
    b.garrison = {
      owner: { colonyId: "colony-a", colonyName: "Aurel", worldId: bh.worldId },
      parts: [null, { type: "Warden", tier: 1, count: "12" }, { type: "reaver", tier: 1, count: 5 }],
      committedAt: NOW,
    };
    ensureBeachheads(s, NOW);
    const counts = forceCounts(b.garrison);
    expect(counts.warden).toBe(12);
    expect(counts.reaver).toBe(5);
    runRoomDerivations(s);
  });

  test("garrison parts not an array: the force reads empty, never throws", () => {
    const s = seeded();
    const b = A(s).beachheads[0].bunkers[0];
    b.garrison = { owner: { colonyId: "c", colonyName: "C", worldId: "w" }, parts: { warden: 9 }, committedAt: NOW };
    ensureBeachheads(s, NOW);
    expect(forceCounts(b.garrison).warden).toBe(0);
    runRoomDerivations(s);
  });

  test("emplaced kit: a non-array and a null kit entry, healed", () => {
    const s = seeded();
    const bh = A(s).beachheads[0];
    bh.bunkers[0].emplaced = "scarred";
    bh.bunkers[1].emplaced = [null, { kind: "beam-turret", name: "Beam Turret" }];
    ensureBeachheads(s, NOW);
    expect(bunkerDefenses(bh.bunkers[0])).toEqual([]);
    const kits = bunkerDefenses(bh.bunkers[1]);
    expect(kits.length).toBe(1);
    expect(kitWrecked(kits[0])).toBe(false);
    runRoomDerivations(s);
  });

  test("column parts: a null part, healed before the room reduces them", () => {
    const s = seeded();
    const bh = A(s).beachheads[0];
    bh.columns.push({
      id: "col-scar", owner: { colonyId: "c", colonyName: "C", worldId: bh.worldId },
      parts: [null, { type: "thunder", tier: 1, count: 3 }],
      toBunkerId: bh.bunkers[0].id, intent: "garrison", fromX: 0, fromY: 1.08,
      departAt: NOW, arriveAt: NOW + 600_000,
    });
    ensureBeachheads(s, NOW);
    runRoomDerivations(s);
  });

  test("the whole scarred shape at once: advance + publicState complete, room derivations stand", () => {
    const s = seeded();
    const r = A(s);
    r.forwardBaseSites = [null];
    const bh = r.beachheads[0];
    bh.sectors.push(null);
    bh.bunkers[0].emplaced = 42;
    bh.bunkers[0].garrison = {
      owner: { colonyId: "colony-a", colonyName: "Aurel", worldId: bh.worldId },
      parts: [null, { type: "Longeye", tier: 2, count: "7" }],
      committedAt: NOW,
    };
    bh.columns.push({
      id: "col-scar2", owner: { colonyId: "c", colonyName: "C", worldId: bh.worldId },
      parts: [null], toBunkerId: bh.bunkers[0].id, intent: "garrison",
      fromX: 0, fromY: 1.08, departAt: NOW, arriveAt: NOW + 600_000,
    });
    expect(() => advance(s, NOW + 120_000)).not.toThrow();
    const pub = publicState(s);
    expect(pub.gameId).toBe(s.gameId);
    runRoomDerivations(s);
    expect(forceCounts(A(s).beachheads[0].bunkers[0].garrison).longeye).toBe(7);
  });

  test("healthy records pass through the ensures untouched", () => {
    // The ensures are pure repairs: on a healthy save they must not
    // move a single field. (advance() itself legitimately ticks the
    // front — depot accrual, clocks — so it is not in this leg.)
    const s = seeded();
    const before = JSON.stringify({ bh: A(s).beachheads, fb: A(s).forwardBaseSites });
    ensureBeachheads(s, NOW);
    ensureForwardBaseSites(s);
    const after = JSON.stringify({ bh: A(s).beachheads, fb: A(s).forwardBaseSites });
    expect(after).toBe(before);
  });
});
