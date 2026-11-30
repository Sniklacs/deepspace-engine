// THE SERVER TICKER — the proof legs (SERVER-TICKER-AUDIT §1/§3/§6).
//
// Driven through the REAL seams: an in-memory ColonyStore (deep-clone
// on every load, like a real disk read), the REAL transactColony
// (lock → load → full engine advance → outbox commit), the REAL
// strike module, and a recording sender at the push seam. The only
// staged thing is the CLOCK inside seeded records (a strike's
// landsAt, a battle's startedAt) — the test's time machine, the same
// staging the strike drives use; every resolver that fires is the
// game's own.
//
//   1. AWAY WARNING — a due save, owner absent: one tick files the
//      strike, earns the klaxon, drains the outbox, and hands exactly
//      one stage-true warning to the sender, window intact.
//   2. TOUCHDOWN + SETTLEMENT — the standing strike lands on a later
//      tick (the landing push goes out — an event, not intel),
//      settles exactly once when its battle has resolved, and
//      further ticks send nothing twice.
//   3. RECENTLY-TOUCHED — a due save its owner is playing is SKIPPED:
//      no advance, no write.
//   4. NOT-DUE — a healthy colony is scanned and left untouched.
//   5. BOUND — 27 due saves, bound 25: exactly 25 advance, the tick
//      reports itself incomplete, the next tick takes the rest.
//   6. BLIND — stage 0 files and settles through ticks with ZERO
//      warning pushes; the landing sounds (an event on the colony's
//      own ground — Hans's strike, Nov 24 2026), then the settlement
//      push. The gate holds under the ticker too.
//   7. BUSY — a contended account lock defers the save, unharmed.
//   8. DARK — an empty scan on a dark store reports dark, not success.
//   9. THE SCREEN — the filing replica's gates, pinned one by one.
//
// Run: bun test src/game/ticker.test.ts
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { standingChorusStrike, CHORUS_STRIKE_WARNING_MS } from "./chorus-strike";
import { colonyNodeId, setSatelliteStage } from "./satellites";
import { addCohort, emptyTroopHome } from "./war/troops";
import { runServerTick, strikeDueReasons } from "./ticker";
import { withAccountLock, type ColonyStore } from "./alliance-transact";
import type { AccountSaves } from "./store";
import type { GameState } from "./types";
import type { PendingPush } from "./push-outbox";

const MIN = 60_000;
const HOUR = 3600_000;

// ---------------------------------------------------------------------------
// The rig
// ---------------------------------------------------------------------------

interface MemStore extends ColonyStore {
  data: Map<string, AccountSaves>;
  writes: string[];
}

/** In-memory ColonyStore that deep-clones on load AND on scan, like
 *  the real store's fresh parse per read. */
function memStore(): MemStore {
  const data = new Map<string, AccountSaves>();
  const writes: string[] = [];
  return {
    data,
    writes,
    async loadAccountSaves(accountId) {
      const s = data.get(accountId);
      return s ? (structuredClone(s) as AccountSaves) : null;
    },
    async saveAccountSaves(accountId, saves) {
      writes.push(accountId);
      data.set(accountId, structuredClone(saves) as AccountSaves);
    },
    async loadAllSaves() {
      return [...data.entries()].map(([accountId, saves]) => ({
        accountId,
        saves: structuredClone(saves) as AccountSaves,
      }));
    },
  };
}

function recorder() {
  const sent: { accountId: string; pushes: PendingPush[] }[] = [];
  return {
    sent,
    all: () => sent.flatMap((s) => s.pushes),
    fn: async (accountId: string, drained: PendingPush[]) => {
      sent.push({ accountId, pushes: drained });
    },
  };
}

let serial = 0;
/** A founded colony steeped past the strike line, garrisoned, its
 *  last advance LONG ago (the owner is away). Satellite stage set by
 *  the caller. Pattern: push-strike-hooks.test.ts's colony. */
function colony(pressure = 130): GameState {
  serial++;
  const s = newGame(`Tick Vet ${serial}`, "watchers", Date.now() - 30 * 24 * HOUR);
  if (!s.troops) s.troops = { home: emptyTroopHome(Date.now()), bands: [], history: [] };
  s.gameId = `colony-ticker-test-${serial}`;
  s.chorusAttention = Math.min(100, pressure);
  s.corruption = Math.max(0, pressure - s.chorusAttention);
  addCohort(s.troops!.home.roster, "bulwark", 300, Date.now() - 1000);
  s.resources.supplies = 10_000;
  s.resources.embers = 400;
  s.lastTick = Date.now() - 10 * MIN; // away: untouched past the guard
  return s;
}

function put(store: MemStore, accountId: string, state: GameState): void {
  store.data.set(accountId, {
    version: 2,
    activeGameId: state.gameId ?? null,
    games: { [state.gameId!]: state },
  });
}

function stored(store: MemStore, accountId: string, gameId: string): GameState {
  return store.data.get(accountId)!.games[gameId];
}

/** The test's time machine: mutate the STORED record (the strike's
 *  clock, the battle's clock, the freshness stamp), as if time had
 *  passed while the owner stayed away. */
function age(store: MemStore, accountId: string, gameId: string, fn: (s: GameState) => void): void {
  const s = stored(store, accountId, gameId);
  fn(s);
  s.lastTick = Date.now() - 10 * MIN;
}

// ---------------------------------------------------------------------------
// 1. AWAY WARNING
// ---------------------------------------------------------------------------

describe("AWAY WARNING — the tick files, warns, and drains", () => {
  test("one tick: strike filed, one stage-3 warning at the sender seam, outbox empty in the persisted save", async () => {
    const store = memStore();
    const rec = recorder();
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 3);
    put(store, "acct-away", s);

    const summary = await runServerTick({ store, sendPushes: rec.fn });
    expect(summary.dark).toBe(false);
    expect(summary.due).toBe(1);
    expect(summary.advanced).toBe(1);
    expect(summary.incomplete).toBe(false);

    const after = stored(store, "acct-away", s.gameId!);
    const strike = standingChorusStrike(after);
    expect(strike).not.toBeNull();
    expect(strike!.status).toBe("inbound");
    // The warning window is intact: touchdown is a full warning-span
    // after filing — tick latency never shortens it (audit §5).
    expect(strike!.landsAt - strike!.filedAt).toBe(CHORUS_STRIKE_WARNING_MS);

    // Exactly one push reached the sender: the warning, stage-3 copy.
    expect(rec.all()).toHaveLength(1);
    const w = rec.all()[0];
    expect(w.kind).toBe("strike-warning");
    expect(w.tag).toBe(`strike-warning:${strike!.raidId}`);
    expect(w.title).toBe("The Chorus");
    expect(summary.pushesDrained).toBe(1);

    // The persisted save's outbox is EMPTY — the drain rode the
    // persist, so no later touch can re-send this warning.
    expect(after.pendingPushes ?? []).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 2. TOUCHDOWN + SETTLEMENT — exactly once, across many ticks
// ---------------------------------------------------------------------------

describe("TOUCHDOWN + SETTLEMENT — exactly once under repeated ticks", () => {
  test("file → land → settle, one push of each kind, then silence", async () => {
    const store = memStore();
    const rec = recorder();
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 3);
    put(store, "acct-journey", s);
    const tick = () => runServerTick({ store, sendPushes: rec.fn });

    await tick(); // files + warns
    expect(rec.all().filter((p) => p.kind === "strike-warning")).toHaveLength(1);

    // Touchdown comes due while the owner is still away.
    age(store, "acct-journey", s.gameId!, (st) => {
      const strike = standingChorusStrike(st)!;
      strike.landsAt = Date.now() - MIN;
      const alert = st.worldMap?.incomingRaids.find((r) => r.raidId === strike.raidId);
      if (alert) alert.landsAt = strike.landsAt;
    });
    const landSummary = await tick();
    expect(landSummary.advanced).toBe(1);
    let after = stored(store, "acct-journey", s.gameId!);
    let strike = standingChorusStrike(after);
    expect(strike!.status).toBe("landed");
    expect(typeof strike!.battleId === "string" && strike!.battleId.length > 0).toBe(true);
    expect(after.battles?.some((b) => b.id === strike!.battleId)).toBe(true);
    // The landing push goes out on this tick — the second warning
    // (Hans's strike: one when the klaxon goes off, one when they
    // hit). No settlement yet — the battle still fights.
    expect(rec.all().filter((p) => p.kind === "strike-landed")).toHaveLength(1);
    expect(rec.all().filter((p) => p.kind === "strike-settled")).toHaveLength(0);

    // Not due while the battle fights: a tick leaves it alone.
    age(store, "acct-journey", s.gameId!, () => {});
    const idleSummary = await tick();
    expect(idleSummary.advanced).toBe(0);

    // The battle's wall clock runs out; the next tick resolves it
    // through the real resolver and settles the strike — once.
    age(store, "acct-journey", s.gameId!, (st) => {
      const b = st.battles!.find((x) => x.id === strike!.battleId)!;
      b.startedAt = Date.now() - b.durationMs - MIN;
    });
    const settleSummary = await tick();
    expect(settleSummary.advanced).toBe(1);
    after = stored(store, "acct-journey", s.gameId!);
    strike = standingChorusStrike(after);
    expect(strike).toBeNull(); // settled — nothing stands
    const book = (after as { chorusStrikes?: { status: string }[] }).chorusStrikes ?? [];
    expect(book.filter((x) => x.status === "settled")).toHaveLength(1);
    expect(rec.all().filter((p) => p.kind === "strike-settled")).toHaveLength(1);
    expect(rec.all()).toHaveLength(3); // one warning + one landing + one settlement, ever

    // A second tick sends nothing twice.
    age(store, "acct-journey", s.gameId!, () => {});
    const again = await tick();
    expect(again.advanced).toBe(0);
    expect(rec.all()).toHaveLength(3);
  });
});

// ---------------------------------------------------------------------------
// 3 + 4. THE GUARDS — recently-touched and not-due saves are left alone
// ---------------------------------------------------------------------------

describe("GUARDS — the tick serves only untouched, due saves", () => {
  test("RECENTLY-TOUCHED: a due save its owner is playing is skipped — no advance, no write", async () => {
    const store = memStore();
    const rec = recorder();
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 3);
    s.lastTick = Date.now() - 30_000; // the owner polled 30s ago
    put(store, "acct-live", s);

    const summary = await runServerTick({ store, sendPushes: rec.fn });
    expect(summary.skippedRecentlyTouched).toBe(1);
    expect(summary.advanced).toBe(0);
    expect(store.writes).toHaveLength(0);
    expect(standingChorusStrike(stored(store, "acct-live", s.gameId!))).toBeNull();
    expect(rec.all()).toHaveLength(0);
  });

  test("NOT-DUE: a healthy colony is scanned and left untouched", async () => {
    const store = memStore();
    const rec = recorder();
    const s = colony(40); // pressure far below the line
    put(store, "acct-calm", s);

    const summary = await runServerTick({ store, sendPushes: rec.fn });
    expect(summary.scannedGames).toBe(1);
    expect(summary.due).toBe(0);
    expect(summary.advanced).toBe(0);
    expect(store.writes).toHaveLength(0);
    expect(rec.all()).toHaveLength(0);
  });

  test("BUSY: a contended account lock defers the save, unharmed", async () => {
    const store = memStore();
    const rec = recorder();
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 3);
    put(store, "acct-busy", s);

    let release!: () => void;
    const hold = withAccountLock("acct-busy", () => new Promise<void>((res) => { release = res; }));
    await new Promise((r) => setTimeout(r, 10)); // the lock is held

    const summary = await runServerTick({ store, sendPushes: rec.fn, lockTimeoutMs: 50 });
    release();
    await hold;

    expect(summary.due).toBe(1);
    expect(summary.skippedBusy).toBe(1);
    expect(summary.advanced).toBe(0);
    expect(standingChorusStrike(stored(store, "acct-busy", s.gameId!))).toBeNull();

    // And the deferred save is simply next tick's work.
    const next = await runServerTick({ store, sendPushes: rec.fn });
    expect(next.advanced).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 5. BOUND
// ---------------------------------------------------------------------------

describe("BOUND — N=25 per invocation, the remainder re-found", () => {
  test("27 due saves: 25 advance, incomplete reported, next tick takes the rest", async () => {
    const store = memStore();
    const rec = recorder();
    for (let i = 0; i < 27; i++) {
      const s = colony();
      setSatelliteStage(s, colonyNodeId(s), 3);
      put(store, `acct-bound-${i}`, s);
    }
    const first = await runServerTick({ store, sendPushes: rec.fn });
    expect(first.due).toBe(27);
    expect(first.advanced).toBe(25);
    expect(first.incomplete).toBe(true);

    const second = await runServerTick({ store, sendPushes: rec.fn });
    expect(second.due).toBe(2);
    expect(second.advanced).toBe(2);
    expect(second.incomplete).toBe(false);
    expect(rec.all().filter((p) => p.kind === "strike-warning")).toHaveLength(27);
  });
});

// ---------------------------------------------------------------------------
// 6. BLIND — the conscience leg under the ticker
// ---------------------------------------------------------------------------

describe("BLIND — stage 0: the gate holds under the ticker too", () => {
  test("files and settles through ticks with ZERO warning pushes; the landing sounds, then the settlement", async () => {
    const store = memStore();
    const rec = recorder();
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 0); // blind
    put(store, "acct-blind", s);
    const tick = () => runServerTick({ store, sendPushes: rec.fn });

    const fileSummary = await tick();
    expect(fileSummary.advanced).toBe(1); // the strike files — blindness is not safety
    expect(standingChorusStrike(stored(store, "acct-blind", s.gameId!))).not.toBeNull();
    expect(rec.all()).toHaveLength(0); // and the phone says NOTHING

    age(store, "acct-blind", s.gameId!, (st) => {
      const strike = standingChorusStrike(st)!;
      strike.landsAt = Date.now() - MIN;
      const alert = st.worldMap?.incomingRaids.find((r) => r.raidId === strike.raidId);
      if (alert) alert.landsAt = strike.landsAt;
    });
    await tick(); // touchdown — the approach stayed silent, but the HIT sounds:
    // the landing is an event on the colony's own ground, not intel
    // (Hans's strike, Nov 24 2026 — warnings to everybody).
    expect(rec.all().filter((p) => p.kind === "strike-warning")).toHaveLength(0);
    expect(rec.all().filter((p) => p.kind === "strike-landed")).toHaveLength(1);
    expect(rec.all()).toHaveLength(1);

    age(store, "acct-blind", s.gameId!, (st) => {
      const strike = standingChorusStrike(st)!;
      const b = st.battles!.find((x) => x.id === strike.battleId)!;
      b.startedAt = Date.now() - b.durationMs - MIN;
    });
    await tick(); // settlement — the reckoning is owed even to the blind
    expect(rec.all().filter((p) => p.kind === "strike-warning")).toHaveLength(0);
    expect(rec.all().filter((p) => p.kind === "strike-settled")).toHaveLength(1);
    expect(rec.all()).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// 8. DARK WORLD
// ---------------------------------------------------------------------------

describe("DARK — an empty scan on a dark store is a skip, not a success", () => {
  test("probe-dark + empty scan: dark reported, zero advances", async () => {
    const store = memStore();
    const summary = await runServerTick({ store, probeDark: async () => true });
    expect(summary.dark).toBe(true);
    expect(summary.ok).toBe(false);
    expect(summary.advanced).toBe(0);
    expect(summary.scannedAccounts).toBe(0);
  });

  test("probe-live + empty scan: a genuinely empty world ticks clean", async () => {
    const store = memStore();
    const summary = await runServerTick({ store, probeDark: async () => false });
    expect(summary.dark).toBe(false);
    expect(summary.ok).toBe(true);
    expect(summary.advanced).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 9. THE SCREEN — the filing replica's gates, pinned one by one
// ---------------------------------------------------------------------------

describe("THE SCREEN — strikeDueReasons reads filing exactly", () => {
  const NOW = Date.now();
  test("pressure at the line files; one point under does not", () => {
    expect(strikeDueReasons(colony(120), NOW)).toContain("filing");
    expect(strikeDueReasons(colony(119), NOW)).not.toContain("filing");
  });

  test("a standing strike blocks filing; a settled one inside cooldown blocks it too", () => {
    const s = colony();
    advance(s, NOW); // file one for real
    const strike = standingChorusStrike(s);
    expect(strike).not.toBeNull();
    expect(strikeDueReasons(s, NOW)).not.toContain("filing");
    // Settle it in the book (the record is the real filed one): the
    // 7-day cooldown measured from its landsAt still blocks a refiling.
    strike!.status = "settled";
    strike!.settledAt = NOW;
    expect(strikeDueReasons(s, NOW)).not.toContain("filing");
    // Past the cooldown, with pressure still standing, it files again.
    expect(strikeDueReasons(s, NOW + 8 * 24 * HOUR)).toContain("filing");
  });
});
