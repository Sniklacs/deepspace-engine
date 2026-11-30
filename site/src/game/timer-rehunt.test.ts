// TIMER RE-HUNT — the scarred record that froze every countdown
// (Nov 23 2026, second hunt).
//
// The first hunt fixed the clock-skew gate and proved it on a HEALTHY
// save whose only poison was its tick. Hans's save did not heal,
// because his poison is in the RECORDS, not the tick: a scarred entry
// (a null where an older build's write went wrong — the proven
// production scar family) inside a container the read path walks
// UNGUARDED. `getState` advances bare and ships `publicState` bare;
// one throw anywhere on that path and the read dies, the client's
// standing refresh keeps its last good state, and every countdown in
// that kept state — long due — stands at "0 seconds" forever, while
// the game otherwise renders and plays. The gate fix never gets a
// chance to matter: the advance dies in its preamble (or the view
// dies behind it) before a single resolver runs.
//
// The convicted walks (each reproduced below, one scar at a time):
//   · beachheads entries / bunker entries — ensureBeachheads
//   · beachhead column entries — advanceBeachhead's filter
//   · earnedHeroes / prologue heroes entries — ensureHeroGear's maps
//   · heroDeeds entries — recordDeedId (deedCompleted)
//   · battles entries — battlePublicView, via publicState
//   · worldMap.known missing/null — resolveSubColonies' Object.values
//   · deployedDomains null — energyCapacity, via ensureReTime
//   · studies container drifted off-array — the study resolve loop
//   · mailbox container drifted off-array — sendMail, via the Daily
//     Rite's day-turn delivery inside advance
//
// The discipline (the scar sweep's, extended): a scarred record is
// struck, skipped, or repaired to its honest fallback at the ensure
// that owns its container; the advance completes; healthy records
// resolve exactly as before; nothing settles twice; no passive
// income is paid for time that never passed.
// Run: bun test site/src/game/timer-rehunt.test.ts
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { publicState } from "./api";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const HOUR = 3600_000;
const DUE = NOW + 2 * HOUR; // the 1h timers below are 1h past due here
const LATER = NOW + 40 * 24 * HOUR; // across day turns (the Daily Rite fires)
const SKEW = NOW + 7 * 24 * HOUR; // lastTick a week ahead of the server

function seeded(lastTick: number): GameState {
  const s = newGame("Timer Rehunt", "nephilim" as never, NOW);
  s.resources.supplies = 1_000_000;
  s.resources.embers = 100_000;
  advance(s, NOW + 60_000);
  const A = s as unknown as Record<string, any>;
  const leaderId = (s.leaders[0] as any).id;
  A.expeditions.push({ id: "rh-exp", zoneId: "backyard", label: "Rehunt Run", assignedScientists: 1, suppliesCost: 10, startedAt: NOW, durationMs: HOUR, status: "out" });
  A.researchJobs.push({ id: "rh-job", techId: "w1", leaderId, startedAt: NOW, durationMs: HOUR, status: "researching" });
  A.studies.push({ id: "rh-study", kind: "chipset", startedAt: NOW, durationMs: HOUR, status: "studying" });
  s.programDeploy = { domain: "industry", startedAt: NOW, durationMs: HOUR } as GameState["programDeploy"];
  s.lastTick = lastTick;
  return JSON.parse(JSON.stringify(s)) as GameState;
}

const A = (s: GameState) => s as unknown as Record<string, any>;

/** The canary: every healthy family settled, and the public view shipped. */
function expectSettled(s: GameState) {
  expect(A(s).expeditions.some((x: any) => x?.id === "rh-exp" && x.status === "out")).toBe(false);
  expect(A(s).researchJobs.find((x: any) => x?.id === "rh-job")?.status).not.toBe("researching");
  expect(s.techsResearched).toContain("w1");
  expect(A(s).studies.find((x: any) => x?.id === "rh-study")?.status).toBe("complete");
  expect(s.programDeploy).toBeNull();
  expect(s.deployedDomains.industry).toBe(1);
  const pub = publicState(s);
  expect(pub.gameId).toBe(s.gameId);
}

describe("the scarred save — the read completes and every timer settles", () => {
  test("his whole shape at once: every convicted scar + a skewed tick", () => {
    const s = seeded(SKEW);
    const r = A(s);
    r.beachheads.push(null);
    r.beachheads[0].bunkers.push(null);
    r.beachheads[0].columns.push(null);
    r.earnedHeroes.push(null);
    r.prologue.heroes.push(null);
    r.heroDeeds.push(null);
    r.battles.push(null);
    r.worldMap.known = null;
    advance(s, DUE);
    expectSettled(s);
    // the scars are struck from the record the advance returns
    expect(r.beachheads.every((x: any) => !!x && typeof x === "object")).toBe(true);
    expect(r.beachheads[0].bunkers.every((x: any) => !!x && typeof x === "object")).toBe(true);
    expect(r.beachheads[0].columns.every((x: any) => !!x && typeof x === "object")).toBe(true);
    expect(r.heroDeeds.every((x: any) => !!x && typeof x === "object")).toBe(true);
    // exactly once: a second advance pays nothing twice
    const insight = s.insight;
    advance(s, DUE + 60_000);
    expect(s.techsResearched.filter((t) => t === "w1").length).toBe(1);
    expect(s.insight).toBe(insight);
  });

  test("beachheads: a null entry in the list", () => {
    const s = seeded(NOW);
    A(s).beachheads.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("beachheads: a null bunker inside the standing strip", () => {
    const s = seeded(NOW);
    A(s).beachheads[0].bunkers.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("beachheads: a null marching column on the road", () => {
    const s = seeded(NOW);
    A(s).beachheads[0].columns.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("heroes: a null earned-hero record", () => {
    const s = seeded(NOW);
    A(s).earnedHeroes.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("heroes: a null prologue hero record", () => {
    const s = seeded(NOW);
    A(s).prologue.heroes.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("heroes: a null deed-ledger record", () => {
    const s = seeded(NOW);
    A(s).heroDeeds.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("battles: a null battle record (the view behind the read)", () => {
    const s = seeded(NOW);
    A(s).battles.push(null);
    advance(s, DUE);
    expectSettled(s);
  });

  test("worldMap: the known-colonies map is null on a legacy save", () => {
    const s = seeded(NOW);
    A(s).worldMap.known = null;
    advance(s, DUE);
    expectSettled(s);
  });

  test("deployedDomains: null on a legacy save (ensureReTime reads it first)", () => {
    const s = seeded(NOW);
    A(s).deployedDomains = null;
    advance(s, DUE);
    expectSettled(s);
  });

  test("studies: the container drifted to a map (the deployablePrograms shape)", () => {
    const s = seeded(NOW);
    const study = A(s).studies.find((x: any) => x?.id === "rh-study");
    A(s).studies = { 0: study };
    advance(s, DUE);
    // the drifted container is repaired to a list; the healthy
    // families around it settle exactly as before
    expect(Array.isArray(A(s).studies)).toBe(true);
    expect(A(s).expeditions.some((x: any) => x?.id === "rh-exp" && x.status === "out")).toBe(false);
    expect(s.techsResearched).toContain("w1");
    expect(s.programDeploy).toBeNull();
  });

  test("mailbox: the container drifted off-array (the Daily Rite delivers into it)", () => {
    const s = seeded(NOW);
    A(s).mailbox = { legacy: true };
    advance(s, LATER);
    expect(Array.isArray(A(s).mailbox)).toBe(true);
    expect(A(s).expeditions.some((x: any) => x?.id === "rh-exp" && x.status === "out")).toBe(false);
    expect(s.techsResearched).toContain("w1");
  });

  test("scars + skew: no passive income is paid for time that never passed", () => {
    const s = seeded(SKEW);
    const r = A(s);
    r.beachheads.push(null);
    r.heroDeeds.push(null);
    r.battles.push(null);
    // nothing due at DUE: every timer re-based to 3h, probed 2h in
    for (const x of [...r.expeditions, ...r.researchJobs, ...r.studies]) x.durationMs = 3 * HOUR;
    r.programDeploy.durationMs = 3 * HOUR;
    const before = s.resources.supplies;
    advance(s, DUE);
    expect(s.resources.supplies).toBe(before);
  });
});
