// THE TOKEN LOCK tests (owner ruling, Oct 24 2026: "a lock on the minute
// spenders, speed-ups, whatever — need a lock on them so the player can lock
// them and [they] can't [be] spent on accident" — and, on the confirmatory
// alternative, LOCK IT: his case was repeated accidental presses, "a dog
// stepping on the button, tapping and tapping, burning his gold").
//
// What is proven here:
//   · while locked, applyTimeToken refuses EVERY timer kind the spend door
//     serves — research (the Cradle chips AND the comms rush both land on
//     this one function), armory_build, domain_deploy — spending nothing,
//     moving nothing, naming the lock by its catalogue key;
//   · the composition order: lock check first, then (unlocked) the Ruling-1
//     path spends exactly as before; a retry of an already-landed spend
//     stays an idempotent no-op even after the lock is set;
//   · the lock is a state setting: set/lift through the one writer, it
//     survives a JSON round-trip (the save format) and every ensure pass,
//     and a legacy save with no flag reads unlocked;
//   · grants still land while locked — the lock governs spending only;
//   · NO AUTO-SPEND PATH EXISTS: applyTimeToken has exactly one caller in
//     the game layer (the api.ts spend door) — pinned by source, so a
//     future automatic spender cannot appear silently.
//
// Run: bun test site/src/game/time-token-lock.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyTimeToken,
  ensureTimeTokens,
  grantTimeToken,
  heldTimeTokens,
  setTimeTokensLocked,
  timeTokensLocked,
} from "./time-tokens";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;

function baseState(): GameState {
  return {
    version: 1,
    createdAt: NOW,
    lastTick: NOW,
    researchJobs: [
      {
        id: "job-1",
        techId: "w1",
        leaderId: "leader-1",
        status: "researching",
        startedAt: NOW,
        durationMs: 3_600_000,
        timeTokenMs: 0,
      },
    ],
    armoryBuilds: {
      fam1: { startedAt: NOW, doneAt: NOW + 3_600_000, targetTier: 2, timeTokenMs: 0 },
    },
    programDeploy: { domain: "industry", startedAt: NOW, durationMs: 3_600_000, timeTokenMs: 0 },
    timeTokens: { "1m": 1, "5m": 2 },
  } as unknown as GameState;
}

const TARGETS = [
  { kind: "research", id: "job-1" },
  { kind: "armory_build", id: "fam1" },
  { kind: "domain_deploy", id: undefined },
] as const;

describe("the lock refuses every spend surface class", () => {
  for (const target of TARGETS) {
    test(`locked: a ${target.kind} spend is refused by name and spends nothing`, () => {
      const st = baseState();
      setTimeTokensLocked(st, true);
      const before = JSON.stringify(st);
      const res = applyTimeToken(st, "5m", `req-locked-${target.kind}`, { kind: target.kind, id: target.id }, NOW);
      expect(res.ok).toBe(false);
      expect(res.errorKey).toBe("time.refusedLocked");
      expect(heldTimeTokens(st, "5m")).toBe(2);
      expect(JSON.stringify(st)).toBe(before); // the refusal touched nothing at all
    });
  }

  test("locked: even a 1m token is refused (the lock covers every size)", () => {
    const st = baseState();
    setTimeTokensLocked(st, true);
    const res = applyTimeToken(st, "1m", "req-locked-1m", { kind: "research", id: "job-1" }, NOW);
    expect(res.ok).toBe(false);
    expect(res.errorKey).toBe("time.refusedLocked");
    expect(heldTimeTokens(st, "1m")).toBe(1);
  });

  test("locked: an expedition attempt still names the ladder rule, not the lock", () => {
    // The expedition check stands before the lock check on purpose: that
    // refusal is a rule about the timer, and it reads the same locked or not.
    const st = baseState();
    setTimeTokensLocked(st, true);
    const res = applyTimeToken(st, "5m", "req-locked-exp", { kind: "expedition" }, NOW);
    expect(res.ok).toBe(false);
    expect(res.errorKey).toBe("time.refusedExpedition");
  });
});

describe("the composition: lock first, then the confirm-then-spend path", () => {
  test("unlock restores the spend exactly as Ruling 1 left it", () => {
    const st = baseState();
    setTimeTokensLocked(st, true);
    expect(applyTimeToken(st, "5m", "req-while-locked", { kind: "research", id: "job-1" }, NOW).ok).toBe(false);
    setTimeTokensLocked(st, false);
    const res = applyTimeToken(st, "5m", "req-after-unlock", { kind: "research", id: "job-1" }, NOW);
    expect(res.ok).toBe(true);
    expect(res.compressedMs).toBe(300_000);
    expect(heldTimeTokens(st, "5m")).toBe(1);
  });

  test("a retry of a spend that already landed stays a no-op after locking", () => {
    const st = baseState();
    const first = applyTimeToken(st, "5m", "req-landed", { kind: "research", id: "job-1" }, NOW);
    expect(first.ok).toBe(true);
    setTimeTokensLocked(st, true);
    const retry = applyTimeToken(st, "5m", "req-landed", { kind: "research", id: "job-1" }, NOW);
    expect(retry.ok).toBe(true);
    expect(retry.idempotent === true).toBe(true);
    expect(heldTimeTokens(st, "5m")).toBe(1); // spent once, never twice
  });
});

describe("the lock as state", () => {
  test("a legacy save with no flag reads unlocked; ensure never invents a lock", () => {
    const st = baseState();
    delete (st as unknown as Record<string, unknown>).timeTokensLocked;
    expect(timeTokensLocked(st)).toBe(false);
    ensureTimeTokens(st);
    expect(st.timeTokensLocked).toBe(false);
  });

  test("the flag survives a JSON round-trip and every ensure pass", () => {
    const st = baseState();
    setTimeTokensLocked(st, true);
    const revived = JSON.parse(JSON.stringify(st)) as GameState;
    expect(timeTokensLocked(revived)).toBe(true);
    ensureTimeTokens(revived);
    expect(timeTokensLocked(revived)).toBe(true);
  });

  test("setting the lock spends nothing, grants nothing, moves no timer", () => {
    const st = baseState();
    const holdingsBefore = JSON.stringify(st.timeTokens);
    setTimeTokensLocked(st, true);
    expect(JSON.stringify(st.timeTokens)).toBe(holdingsBefore);
    expect(st.researchJobs[0].timeTokenMs).toBe(0);
    expect((st.timeTokenLedger ?? []).length).toBe(0);
  });

  test("grants still land while locked — the lock governs spending only", () => {
    const st = baseState();
    setTimeTokensLocked(st, true);
    const g = grantTimeToken(st, "1m", "devotion-claim-1", "daily devotion", NOW);
    expect(g.ok).toBe(true);
    expect(heldTimeTokens(st, "1m")).toBe(2);
  });
});

describe("the wiring (source locks)", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const api = readFileSync(join(here, "api.ts"), "utf-8");
  const overview = readFileSync(join(here, "../components/CradleOverview.tsx"), "utf-8");
  const sheet = readFileSync(join(here, "../components/shell/CradleSheet.tsx"), "utf-8");
  const play = readFileSync(join(here, "../routes/play.tsx"), "utf-8");

  test("the server door exists, is exported, and the lock ships in publicState", () => {
    expect(api.includes("const setTimeTokenLockFn = createServerFn")).toBe(true);
    expect(api.includes("setTimeTokenLockFn,")).toBe(true);
    expect(api.includes("timeTokensLocked: st.timeTokensLocked === true")).toBe(true);
    expect(api.includes("engine.setTimeTokensLocked(st, data.locked)")).toBe(true);
  });

  test("NO AUTO-SPEND PATH: applyTimeToken has exactly one caller in the game layer", () => {
    // Every .ts file under game/ except the module itself and tests: the one
    // permitted call is the api.ts spend door. (engine.ts re-exports the
    // function; a re-export is not a call and carries no parenthesis.)
    const offenders: string[] = [];
    for (const f of readdirSync(here)) {
      if (!f.endsWith(".ts") || f.endsWith(".test.ts") || f === "time-tokens.ts") continue;
      const src = readFileSync(join(here, f), "utf-8");
      const calls = src.split("applyTimeToken(").length - 1;
      if (f === "api.ts") {
        if (calls !== 1) offenders.push(`api.ts has ${calls} calls (want exactly 1)`);
      } else if (calls !== 0) {
        offenders.push(`${f} calls applyTimeToken ${calls}×`);
      }
    }
    expect(offenders.length).toBe(0);
  });

  test("the chip checks the lock BEFORE the confirmation can open", () => {
    expect(overview.includes("if (tokensLocked) setLockedNotice(true);")).toBe(true);
    expect(overview.includes("else setConfirmSize(s);")).toBe(true);
    expect(overview.includes('data-testid="speedup-locked-notice"')).toBe(true);
  });

  test("the Stash carries the lock row with an armed confirm, wired in play.tsx", () => {
    expect(sheet.includes('data-testid="token-lock-row"')).toBe(true);
    expect(sheet.includes('data-testid="token-lock-confirm"')).toBe(true);
    expect(sheet.includes("onToggleTokenLock(!tokensLocked)")).toBe(true);
    expect(play.includes("setTimeTokenLockFn({ data: { token: token!, locked } })")).toBe(true);
  });
});
