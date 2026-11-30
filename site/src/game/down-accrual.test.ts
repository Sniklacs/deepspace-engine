// down-accrual.test.ts — DOWN ACCRUAL (small wires, Nov 9 2026): the
// bridge from a JUDGED fall to the Hunter Book + the kill ranks.
// The pins ARE the wire's contract:
//   1. A judged Warmonger down accrues in the Hunter Book, by method.
//   2. A judged Warmonger down of a PLAYER hero on a beachhead ALSO
//      pays the kill rank — through recordWarmongerDown's composition
//      alone (one call site, two books, never a separate rank call).
//   3. A judged non-Warmonger player-hero down on a beachhead pays the
//      rank through recordHeroDowned's route.
//   4. One fall never accrues twice — the heroEventIds stamp lands
//      before judging, and a refused fall still consumes its stamp.
//   5. A ship kill pays only the pilot the server's fit record seats.
//   6. A Chorus troop's fall is judged + stamped, and no book moves.
import { describe, expect, test } from "bun:test";
import {
  applyJudgedDowns,
  drainJudgedDowns,
  queueJudgedDown,
  type JudgedDownFact,
} from "./down-accrual";
import { killRankCount, rosterHeroForRanks } from "./kill-ranks";
import { hunterStatusOf, warmongerLedgerOf, type WarmongerKillLedger } from "./vehicles/hunter-status";
import { HERO_BY_ID } from "./heroes-data";
import { newHeroUnit, type HeroUnit } from "./hero-xp";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 10, 9, 12, 0, 0); // Mon Nov 9 2026
const KILLER_COLONY = "colony-killer";
const VICTIM_COLONY = "colony-victim";

function hero(id: string): HeroUnit {
  const def = HERO_BY_ID[id];
  if (!def) throw new Error(`no hero def ${id}`);
  return newHeroUnit(def, "hero_first_breach", NOW);
}

function stateWith(heroes: HeroUnit[]): GameState {
  return { earnedHeroes: heroes } as unknown as GameState;
}

/** The killer's Hunter ledger, read the way the Hall reads it. */
function ledgerOf(st: GameState, heroId: string): WarmongerKillLedger {
  const h = rosterHeroForRanks(st, heroId);
  return h ? warmongerLedgerOf(h) : { total: 0, byShip: 0, onFoot: 0, other: 0 };
}

function ranksOf(st: GameState, heroId: string): number {
  const h = rosterHeroForRanks(st, heroId);
  return h ? killRankCount(h) : 0;
}

function fact(over: Partial<JudgedDownFact> = {}): JudgedDownFact {
  return {
    downId: "g:ground-1:run1:f0:azazel-3",
    killerHeroId: "vesper-syllabus",
    victimId: "azazel-3",
    victimColonyId: "chorus",
    victimKind: "chorus",
    warmonger: true,
    method: "ship",
    venue: "beachhead",
    ...over,
  };
}

describe("down accrual — the Hunter Book wakes", () => {
  test("a judged Warmonger down by ship accrues, split by method", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [fact()], { seatedShipPilotId: "vesper-syllabus" });
    expect(out[0].applied).toBe(true);
    const ledger = ledgerOf(st, "vesper-syllabus");
    expect(ledger.total).toBe(1);
    expect(ledger.byShip).toBe(1);
    expect(ledger.onFoot).toBe(0);
  });

  test("a judged Warmonger down on foot accrues on foot — no seat gate on the ground", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [fact({ method: "foot" })], { seatedShipPilotId: "someone-else" });
    expect(out[0].applied).toBe(true);
    expect(ledgerOf(st, "vesper-syllabus").onFoot).toBe(1);
  });

  test("five judged downs raise the Hunter tier the milestones ladder reads", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    for (let i = 0; i < 5; i++) {
      applyJudgedDowns(st, KILLER_COLONY, [fact({ downId: `d${i}`, method: "foot" })]);
    }
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(5);
    expect(hunterStatusOf(rosterHeroForRanks(st, "vesper-syllabus")!).tierLabel).toBe("Hunter");
  });

  test("a Chorus Warmonger counts in the Hunter Book but pays NO kill rank (PvP only)", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    applyJudgedDowns(st, KILLER_COLONY, [fact({ method: "foot" })]);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(1);
    expect(ranksOf(st, "vesper-syllabus")).toBe(0);
  });
});

describe("down accrual — one call site pays both books", () => {
  test("a player Warmonger downed on a beachhead counts AND pays the rank", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [
      fact({ method: "foot", victimKind: "player", victimColonyId: VICTIM_COLONY }),
    ]);
    expect(out[0].applied).toBe(true);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(1);
    expect(ranksOf(st, "vesper-syllabus")).toBe(1);
  });

  test("a non-Warmonger player hero downed on a beachhead pays the rank alone", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [
      fact({ method: "foot", warmonger: false, victimKind: "player", victimColonyId: VICTIM_COLONY }),
    ]);
    expect(out[0].applied).toBe(true);
    expect(ranksOf(st, "vesper-syllabus")).toBe(1);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(0);
  });

  test("the same player hero downed off the beachhead pays nothing (venue law survives the bridge)", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [
      fact({ method: "foot", warmonger: false, victimKind: "player", victimColonyId: VICTIM_COLONY, venue: "other" }),
    ]);
    expect(out[0].applied).toBe(false);
    expect(ranksOf(st, "vesper-syllabus")).toBe(0);
  });
});

describe("down accrual — one fall, one accrual", () => {
  test("the same fall delivered twice counts once", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    applyJudgedDowns(st, KILLER_COLONY, [fact({ method: "foot" })]);
    const again = applyJudgedDowns(st, KILLER_COLONY, [fact({ method: "foot" })]);
    expect(again[0].applied).toBe(false);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(1);
  });

  test("a refused fall still consumes its stamp — redelivery under a changed sky cannot re-judge it", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    // First delivery: the named killer is NOT the seated pilot — refused.
    const first = applyJudgedDowns(st, KILLER_COLONY, [fact()], { seatedShipPilotId: "azazel-3" });
    expect(first[0].applied).toBe(false);
    // Second delivery: now the seat agrees — but the fall was already judged.
    const second = applyJudgedDowns(st, KILLER_COLONY, [fact()], { seatedShipPilotId: "vesper-syllabus" });
    expect(second[0].applied).toBe(false);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(0);
  });

  test("the queue dedupes a fall the judge reports twice in one stand", () => {
    const queue: JudgedDownFact[] = [];
    queueJudgedDown(queue, fact({ method: "foot" }));
    queueJudgedDown(queue, fact({ method: "foot" }));
    expect(queue.length).toBe(1);
    const byKiller = drainJudgedDowns(queue);
    expect(queue.length).toBe(0);
    expect(byKiller.get("vesper-syllabus")!.length).toBe(1);
  });
});

describe("down accrual — the seat gate + the silent falls", () => {
  test("a ship kill naming a killer the fit does not seat is refused", () => {
    const st = stateWith([hero("vesper-syllabus"), hero("azazel-3")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [fact({ killerHeroId: "azazel-3" })], { seatedShipPilotId: "vesper-syllabus" });
    expect(out[0].applied).toBe(false);
    expect(ledgerOf(st, "azazel-3").total).toBe(0);
  });

  test("a Chorus troop's fall is stamped and judged, and no book moves", () => {
    const st = stateWith([hero("vesper-syllabus")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [
      fact({ method: "foot", warmonger: false, victimId: "chorus-2" }),
    ]);
    expect(out[0].applied).toBe(false);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(0);
    expect(ranksOf(st, "vesper-syllabus")).toBe(0);
    // …and its stamp stands: the same fall redelivered is already in the books.
    const again = applyJudgedDowns(st, KILLER_COLONY, [
      fact({ method: "foot", warmonger: false, victimId: "chorus-2" }),
    ]);
    expect(again[0].note).toContain("already in the books");
  });

  test("a down for a hero the killer never earned accrues nothing", () => {
    const st = stateWith([hero("azazel-3")]);
    const out = applyJudgedDowns(st, KILLER_COLONY, [fact({ method: "foot" })]);
    expect(out[0].applied).toBe(false);
    expect(ledgerOf(st, "vesper-syllabus").total).toBe(0);
  });
});
