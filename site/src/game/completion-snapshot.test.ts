// Completion-snapshot tests — the "last seen" marker behind the
// missed-completion catch-up (owner 2026-10-24). The contract under test:
// a completion that resolves between the snapshot and the next state is
// announced exactly once (diffing the marker), a completion already seen
// live is never re-announced, and the record itself round-trips through
// JSON (it lives in localStorage) and refuses foreign games.
import { describe, expect, test } from "bun:test";
import {
  COMPLETION_RECORD_KEY,
  completionSnapshotOf,
  loadCompletionRecord,
  saveCompletionRecord,
  type KeyValueStorage,
} from "./completion-snapshot";
import { diffResolvedEvents } from "./report-events";
import type { GameState } from "./types";

function baseState(): GameState {
  return {
    version: 1,
    createdAt: 0,
    lastTick: 0,
    playerName: "Test",
    race: "draconians",
    gameId: "g1",
    expeditions: [],
    studies: [],
    researchJobs: [],
    armoryBuilds: {},
    battles: [],
    leaders: [],
    deployedDomains: {},
    programDeploy: null,
    mailbox: [],
    earnedHeroes: [],
    forgeItems: [],
  } as unknown as GameState;
}

function fakeStorage(): KeyValueStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

const EXP_OUT = {
  id: "exp-1",
  zoneId: "outer-ruins",
  label: "Outer Ruins",
  assignedScientists: 1,
  suppliesCost: 100,
  startedAt: 0,
  durationMs: 600_000,
  status: "out",
  lossPct: 0,
  protection: 1,
} as unknown as GameState["expeditions"][number];

describe("completionSnapshotOf + the catch-up diff", () => {
  test("an expedition that resolved while away diffs out of the snapshot", () => {
    const away = baseState();
    away.expeditions = [EXP_OUT];
    const snapshot = completionSnapshotOf(away);
    const back = baseState(); // the team is home: the record is gone
    const events = diffResolvedEvents(snapshot, back);
    expect(events.length).toBe(1);
    expect(events[0].kind).toBe("expedition");
    expect(events[0].text.includes("Outer Ruins")).toBe(true);
  });

  test("the same diff through a JSON round trip (the stored shape)", () => {
    const away = baseState();
    away.expeditions = [EXP_OUT];
    const revived = JSON.parse(JSON.stringify(completionSnapshotOf(away))) as GameState;
    const events = diffResolvedEvents(revived, baseState());
    expect(events.length).toBe(1);
    expect(events[0].kind).toBe("expedition");
  });

  test("a still-out expedition announces nothing", () => {
    const away = baseState();
    away.expeditions = [EXP_OUT];
    const still = baseState();
    still.expeditions = [EXP_OUT];
    expect(diffResolvedEvents(completionSnapshotOf(away), still).length).toBe(0);
  });

  test("a completion seen live never re-announces (snapshot taken after it)", () => {
    const landed = baseState(); // already home when the snapshot was written
    expect(diffResolvedEvents(completionSnapshotOf(landed), baseState()).length).toBe(0);
  });

  test("a study and a muster that landed while away both surface", () => {
    const away = baseState();
    away.studies = [{ id: "st-1", kind: "ember", startedAt: 0, durationMs: 600_000, status: "studying" } as unknown as GameState["studies"][number]];
    away.troops = {
      home: { musterQueue: [{ id: "mq-1", count: 4, type: "warden" }] },
    } as unknown as GameState["troops"];
    const events = diffResolvedEvents(completionSnapshotOf(away), baseState());
    const kinds = events.map((e) => e.kind).sort();
    expect(kinds.includes("study")).toBe(true);
    expect(kinds.includes("muster")).toBe(true);
  });

  test("mail that arrived while away surfaces as the kind-only mail event", () => {
    const away = baseState();
    const back = baseState();
    back.mailbox = [
      { id: "m-1", from: "system", fromName: "The Unbound", subject: "s", body: "b", category: "supply", sentAt: 1, read: false } as unknown as NonNullable<GameState["mailbox"]>[number],
    ];
    const events = diffResolvedEvents(completionSnapshotOf(away), back);
    expect(events.length).toBe(1);
    expect(events[0].kind).toBe("mail");
    expect(events[0].inReports).toBe(false);
  });

  test("snapshot is small: it carries no chronicle, leaders or resources bulk", () => {
    const big = baseState();
    big.log = Array.from({ length: 60 }, (_, i) => `line ${i}`) as unknown as GameState["log"];
    const snap = completionSnapshotOf(big) as unknown as Record<string, unknown>;
    expect("log" in snap).toBe(false);
    expect("resources" in snap).toBe(false);
    expect(JSON.stringify(snap).length < 4000).toBe(true);
  });
});

describe("the record store", () => {
  test("save → load round-trips reports and the seen count", () => {
    const storage = fakeStorage();
    const state = baseState();
    state.expeditions = [EXP_OUT];
    saveCompletionRecord(storage, {
      gameId: "g1",
      savedAt: 123,
      state: completionSnapshotOf(state),
      reports: [{ id: 7, text: "earlier", ts: 99 }],
      reportsSeen: 1,
    });
    const loaded = loadCompletionRecord(storage, "g1");
    expect(loaded !== null).toBe(true);
    expect(loaded!.reports.length).toBe(1);
    expect(loaded!.reports[0].text.includes("earlier")).toBe(true);
    expect(loaded!.reportsSeen).toBe(1);
    // and the loaded marker still diffs
    expect(diffResolvedEvents(loaded!.state, baseState()).length).toBe(1);
  });

  test("a foreign game's record is refused", () => {
    const storage = fakeStorage();
    saveCompletionRecord(storage, {
      gameId: "someone-else",
      savedAt: 1,
      state: completionSnapshotOf(baseState()),
      reports: [],
      reportsSeen: 0,
    });
    expect(loadCompletionRecord(storage, "g1")).toBe(null);
  });

  test("corrupt storage reads as no marker, never a throw", () => {
    const storage = fakeStorage();
    storage.map.set(COMPLETION_RECORD_KEY, "{not json");
    expect(loadCompletionRecord(storage, "g1")).toBe(null);
    expect(loadCompletionRecord(null, "g1")).toBe(null);
  });
});
