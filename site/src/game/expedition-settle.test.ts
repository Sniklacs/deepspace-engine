// THE SETTLE — expeditions stuck at "Returns in 0s" (owner live hit,
// Nov 23 2026, fleet build a04df63).
//
// The owner's team showed "Returns in 0s" with a full bar and NO reload
// could settle it. The chain, convicted at engine.ts:3355: a due run
// whose ground is in no record the resolver can reach — neither the
// run's own zoneDef snapshot nor the catalog knows its zoneId — made
// resolveExpedition throw on `zone.radiationLevel`. The throw escaped
// advance(), so EVERY state read for the colony died (getState has no
// guard around engine.advance), the client's standing 4s refresh kept
// serving the last good state, and the panel's local countdown ticked
// to zero and sat there. Every reload re-ran the same poisoned advance.
//
// The fix, pinned here:
//  1. resolveExpedition brings a lost-ground team home (no yields, no
//     losses, consumes itself exactly once) instead of dereferencing a
//     missing zone.
//  2. advance() isolates each due run's resolution: any resolver throw
//     settles that run as a lost-ground homecoming and can never abort
//     the advance — or starve the healthy runs due beside it.
//  3. The ember reward still pays exactly once per run, across any
//     number of repeated reads.
// Run: bun test site/src/game/expedition-settle.test.ts
import { describe, expect, test } from "bun:test";
import { advance, launchExpedition, newGame } from "./engine";
import { getZone } from "./zones";
import { publicState } from "./api";
import { loadAccountSaves, saveAccountSaves, removeAccountSave, type AccountSaves } from "./store";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;

function stocked(): GameState {
  const s = newGame("Settle Test", "watchers", NOW);
  s.resources.supplies = 100_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.resources.skmech = 100_000;
  s.resources.hazmat = 1_000;
  s.resources.shots = 1_000;
  s.resources.alloys = 1_000;
  s.resources.medkit = 1;
  s.resources.mechkit = 1;
  s.resources.armorkit = 1;
  return s;
}

/** A launched run to the catalog Observatories, the way the server's
 *  launchFn records it (catalog zone → no zoneDef snapshot). */
function launched(): { s: GameState; id: string; dueAt: number } {
  const s = stocked();
  const res = launchExpedition(s, "observatories", 1, NOW);
  if (!res.ok) throw new Error("launch refused: " + res.error);
  const e = s.expeditions[s.expeditions.length - 1];
  return { s, id: e.id, dueAt: e.startedAt + e.durationMs + 1_000 };
}

/** The owner's shape: the run's ground is in no record — a generated
 *  zone id the catalog does not know, and no snapshot riding along. */
function poison(s: GameState, id: string) {
  const e = s.expeditions.find((x) => x.id === id)!;
  e.zoneId = "risen-ground-no-longer-on-any-map";
  delete (e as { zoneDef?: unknown }).zoneDef;
  expect(getZone(e.zoneId)).toBeUndefined();
}

describe("the lost-ground homecoming", () => {
  test("a due run whose ground is in no record settles on advance — and pays exactly once", () => {
    const { s, id, dueAt } = launched();
    poison(s, id);
    const loaded = JSON.parse(JSON.stringify(s)) as GameState;
    const unclaimedBefore = loaded.unclaimedRewards ?? 0;

    const out = advance(loaded, dueAt); // must not throw
    expect(out.expeditions.find((x) => x.id === id)).toBeUndefined();
    expect(out.completedExpeditions).toBe(1);
    const paid = (out.unclaimedRewards ?? 0) - unclaimedBefore;
    expect(paid).toBeGreaterThan(0);

    // Repeated reads never pay or count it twice.
    advance(out, dueAt + 60_000);
    advance(out, dueAt + 120_000);
    expect(out.completedExpeditions).toBe(1);
    expect(out.unclaimedRewards ?? 0).toBe(unclaimedBefore + paid);
  });

  test("a poisoned run cannot starve the healthy run due beside it", () => {
    const { s, id, dueAt } = launched();
    poison(s, id);
    s.deployedDomains.logistics = 2; // a second expedition slot (play.tsx: maxSlots = 1 + logistics)
    const res2 = launchExpedition(s, "observatories", 1, NOW);
    expect(res2.ok).toBe(true);
    const healthy = s.expeditions[s.expeditions.length - 1];
    const out = advance(s, Math.max(dueAt, healthy.startedAt + healthy.durationMs + 1_000));
    expect(out.expeditions.filter((x) => x.status === "out").length).toBe(0);
    expect(out.completedExpeditions).toBe(2);
  });

  test("a lost-ground run that is NOT yet due is left alone", () => {
    const { s, id } = launched();
    poison(s, id);
    const out = advance(s, NOW + 1_000);
    const rec = out.expeditions.find((x) => x.id === id);
    expect(rec?.status).toBe("out");
    expect(out.completedExpeditions).toBe(0);
  });

  test("a healthy due run still settles the ordinary way", () => {
    const { s, id, dueAt } = launched();
    const unclaimedBefore = s.unclaimedRewards ?? 0;
    const out = advance(s, dueAt);
    expect(out.expeditions.find((x) => x.id === id)).toBeUndefined();
    expect(out.completedExpeditions).toBe(1);
    expect((out.unclaimedRewards ?? 0) > unclaimedBefore).toBe(true);
  });
});

describe("the getState seam (load → advance → publicState), repeated loads", () => {
  // The store leg exercises the filesystem backend; under a DB-backed
  // environment it would touch the real database, so it stands down.
  const DB_BACKED = !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  test("a due lost-ground run settles on the first load and never re-pays", async () => {
    if (DB_BACKED) return;
    const account = "expedition-settle-test-" + Math.floor(Math.random() * 1e9);
    try {
      const { s, id, dueAt } = launched();
      poison(s, id);
      const saves: AccountSaves = { version: 2, activeGameId: s.gameId!, games: { [s.gameId!]: s } };
      expect(await saveAccountSaves(account, saves)).toBe(true);

      // Load 1 — exactly what getState does with the active game.
      const l1 = await loadAccountSaves(account);
      const g1 = l1!.games[l1!.activeGameId!];
      const shipped1 = publicState(advance(g1, dueAt));
      expect(shipped1.expeditions.find((x) => x.id === id)).toBeUndefined();
      expect(shipped1.completedExpeditions).toBe(1);
      const paidOnce = shipped1.unclaimedRewards ?? 0;
      expect(paidOnce).toBeGreaterThan(0);

      // Persist the advanced state (as any action fn would) and load again.
      await saveAccountSaves(account, l1!);
      const l2 = await loadAccountSaves(account);
      const g2 = l2!.games[l2!.activeGameId!];
      const shipped2 = publicState(advance(g2, dueAt + 60_000));
      expect(shipped2.completedExpeditions).toBe(1);
      expect(shipped2.unclaimedRewards ?? 0).toBe(paidOnce);
    } finally {
      await removeAccountSave(account).catch(() => {});
    }
  });
});
