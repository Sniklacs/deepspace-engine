// Report-events tests — the completion diff (owner 2026-10-24 sweep).
// Every asynchronous completion the engine resolves must surface here,
// exactly once, with its kind; mail arrives as a kind-only event whose
// flag is the mailbox badge (inReports false).
import { describe, expect, test } from "bun:test";
import { diffResolvedEvents, diffResolvedEventsT } from "./report-events";
import type { GameState } from "./types";
import { HERO_DEFS } from "./heroes-data";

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

const clone = (s: GameState): GameState => structuredClone(s) as GameState;

describe("report-events — the original five families still fire", () => {
  test("expedition return", () => {
    const prev = baseState();
    prev.expeditions = [
      { id: "e1", zoneId: "watchtower-row", label: "", assignedScientists: 1, suppliesCost: 10, startedAt: 0, durationMs: 1000, status: "out" },
    ] as GameState["expeditions"];
    const next = clone(prev);
    next.expeditions = [];
    const ev = diffResolvedEvents(prev, next);
    expect(ev.length).toBe(1);
    expect(ev[0].kind).toBe("expedition");
    expect(ev[0].text.includes("returned")).toBe(true);
  });

  test("study, research and armory completions", () => {
    const prev = baseState();
    prev.studies = [{ id: "s1", kind: "ember", startedAt: 0, durationMs: 1, status: "studying" }] as GameState["studies"];
    prev.researchJobs = [
      { id: "j1", techId: "scout-probes", leaderId: "l1", startedAt: 0, durationMs: 1, status: "researching" },
    ] as GameState["researchJobs"];
    prev.armoryBuilds = { plasma: { targetTier: 1, startedAt: 0, doneAt: 1 } } as GameState["armoryBuilds"];
    const next = clone(prev);
    next.studies = [{ id: "s1", kind: "ember", startedAt: 0, durationMs: 1, status: "complete" }] as GameState["studies"];
    next.researchJobs = [];
    next.armoryBuilds = {};
    const kinds = diffResolvedEvents(prev, next).map((e) => e.kind);
    expect(kinds.includes("study")).toBe(true);
    expect(kinds.includes("research")).toBe(true);
    expect(kinds.includes("armory")).toBe(true);
  });

  test("nothing in flight → no events", () => {
    const prev = baseState();
    expect(diffResolvedEvents(prev, clone(prev)).length).toBe(0);
  });
});

describe("report-events — the 2026-10-24 completion sweep", () => {
  test("building tier rise", () => {
    const prev = baseState();
    (prev as { buildingTiers?: unknown }).buildingTiers = { tiers: { lab: 1 }, builds: { lab: { toTier: 2, startedAt: 0, durationMs: 1 } } };
    const next = clone(prev);
    (next as { buildingTiers?: unknown }).buildingTiers = { tiers: { lab: 2 }, builds: { lab: null } };
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "tier");
    expect(ev.length).toBe(1);
    expect(ev[0].text.includes("Tier 2")).toBe(true);
    expect(ev[0].text.includes("Lab")).toBe(true);
  });

  test("program deploy lands its level", () => {
    const prev = baseState();
    prev.programDeploy = { domain: "weaponry", startedAt: 0, durationMs: 1 };
    const next = clone(prev);
    next.programDeploy = null;
    next.deployedDomains = { weaponry: 3 } as GameState["deployedDomains"];
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "deploy");
    expect(ev.length).toBe(1);
    expect(ev[0].text.includes("Weaponry")).toBe(true);
    expect(ev[0].text.includes("Level 3")).toBe(true);
  });

  test("sanctuary heal + research", () => {
    const prev = baseState();
    (prev as { sanctuary?: unknown }).sanctuary = {
      keeperXp: {}, research: { keeper: 0, speed: 1, cost: 0, capacity: 0 },
      researchJob: { lineId: "speed", toLevel: 2, startedAt: 0, durationMs: 1 },
      jobs: [], healedTotal: 0, seq: 1,
    };
    const next = clone(prev);
    (next as { sanctuary?: unknown }).sanctuary = {
      keeperXp: {}, research: { keeper: 0, speed: 2, cost: 0, capacity: 0 },
      researchJob: null, jobs: [], healedTotal: 3, seq: 2,
    };
    const ev = diffResolvedEvents(prev, next);
    const heal = ev.filter((e) => e.kind === "sanctuary-heal");
    const res = ev.filter((e) => e.kind === "sanctuary-research");
    expect(heal.length).toBe(1);
    expect(heal[0].text.includes("3")).toBe(true);
    expect(res.length).toBe(1);
    expect(res[0].text.includes("Swift Hands")).toBe(true);
  });

  test("muster order lands", () => {
    const prev = baseState();
    (prev as { troops?: unknown }).troops = { home: { musterQueue: [{ id: "m-1", type: "warden", tier: 1, count: 4, startedAt: 0, completesAt: 1 }] } };
    const next = clone(prev);
    (next as { troops?: unknown }).troops = { home: { musterQueue: [] } };
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "muster");
    expect(ev.length).toBe(1);
    expect(ev[0].text.includes("4")).toBe(true);
    expect(ev[0].text.includes("Warden")).toBe(true);
  });

  test("ship ready — personal and alliance yards", () => {
    const prev = baseState();
    (prev as { worldMap?: unknown }).worldMap = { shipyard: { queue: [], ships: [], seq: 1 }, inflight: [], reports: {}, gleanRuns: [] };
    (prev as { alliances?: unknown }).alliances = {
      a1: { id: "a1", members: [{ colonyId: "g1" }], shipyard: { level: 1, queue: [], ships: [], seq: 1 } },
    };
    const next = clone(prev);
    (next as { worldMap?: { shipyard: { ships: unknown[] } } }).worldMap!.shipyard.ships = [{ id: "s1", name: "Kestrel" }];
    (next as { alliances?: Record<string, { shipyard: { ships: unknown[] } }> }).alliances!.a1.shipyard.ships = [{ id: "s2", name: "Dread Vale" }];
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "ship");
    expect(ev.length).toBe(2);
    expect(ev.some((e) => e.text.includes("Your Kestrel is ready"))).toBe(true);
    expect(ev.some((e) => e.text.includes("alliance ship factory"))).toBe(true);
  });

  test("probe returned", () => {
    const prev = baseState();
    (prev as { worldMap?: unknown }).worldMap = {
      inflight: [{ id: "probe-1", targetServerId: "watchers", launchedAt: 0, returnsAt: 1, status: "inflight" }],
      reports: {}, gleanRuns: [],
    };
    const next = clone(prev);
    (next as { worldMap?: { inflight: unknown[] } }).worldMap!.inflight = [];
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "probe");
    expect(ev.length).toBe(1);
  });

  test("hero earned by deed", () => {
    const prev = baseState();
    const next = clone(prev);
    const heroId = HERO_DEFS[0].id;
    next.earnedHeroes = [{ id: heroId }] as GameState["earnedHeroes"];
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "hero");
    expect(ev.length).toBe(1);
    expect(ev[0].text.includes(HERO_DEFS[0].name)).toBe(true);
  });

  test("forge transit arrival", () => {
    const prev = baseState();
    prev.forgeItems = [{ id: "f1", name: "Emberbrand", location: "transit" }] as GameState["forgeItems"];
    const next = clone(prev);
    (next.forgeItems as { location: string }[])[0].location = "cradle";
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "forge-transit");
    expect(ev.length).toBe(1);
    expect(ev[0].text.includes("Emberbrand")).toBe(true);
  });

  test("devotion becomes bankable", () => {
    const prev = baseState();
    (prev as { daily?: unknown }).daily = { dayKey: "d1", list: ["a"], completed: [], claimed: [], bonusClaimed: false, events: [], rolledAt: 0 };
    const next = clone(prev);
    (next as { daily?: { completed: string[] } }).daily!.completed = ["a"];
    const ev = diffResolvedEvents(prev, next).filter((e) => e.kind === "devotion");
    expect(ev.length).toBe(1);
  });

  test("mail arrival is a kind-only event, never listed", () => {
    const prev = baseState();
    const next = clone(prev);
    next.mailbox = [
      { id: "msg-1", from: "system", fromName: "The Unbound", subject: "Hi", body: "x", category: "update", sentAt: 1, read: false },
    ] as GameState["mailbox"];
    const ev = diffResolvedEvents(prev, next);
    expect(ev.length).toBe(1);
    expect(ev[0].kind).toBe("mail");
    expect(ev[0].inReports).toBe(false);
    // already-read mail landing in the box is not an arrival
    const next2 = clone(prev);
    next2.mailbox = [
      { id: "msg-2", from: "system", fromName: "The Unbound", subject: "Old", body: "x", category: "update", sentAt: 1, read: true },
    ] as GameState["mailbox"];
    expect(diffResolvedEvents(prev, next2).length).toBe(0);
  });

  test("a burst diff carries every family, once each", () => {
    const prev = baseState();
    prev.expeditions = [
      { id: "e1", zoneId: "watchtower-row", label: "", assignedScientists: 1, suppliesCost: 10, startedAt: 0, durationMs: 1000, status: "out" },
    ] as GameState["expeditions"];
    (prev as { buildingTiers?: unknown }).buildingTiers = { tiers: { lab: 1 }, builds: {} };
    const next = clone(prev);
    next.expeditions = [];
    (next as { buildingTiers?: unknown }).buildingTiers = { tiers: { lab: 2 }, builds: {} };
    const kinds = diffResolvedEvents(prev, next).map((e) => e.kind);
    expect(kinds.includes("expedition")).toBe(true);
    expect(kinds.includes("tier")).toBe(true);
    expect(kinds.length).toBe(2);
  });
});

describe("report-events — translated twin", () => {
  const stubT = ((key: string, fallback?: string, params?: Record<string, unknown>) => {
    let s = fallback ?? key;
    for (const [k, v] of Object.entries(params ?? {})) s = s.split(`{${k}}`).join(String(v));
    return s;
  }) as never;

  test("T variant fires the new families with substituted params", () => {
    const prev = baseState();
    (prev as { buildingTiers?: unknown }).buildingTiers = { tiers: { lab: 1 }, builds: {} };
    const next = clone(prev);
    (next as { buildingTiers?: unknown }).buildingTiers = { tiers: { lab: 2 }, builds: {} };
    const ev = diffResolvedEventsT(stubT, prev, next).filter((e) => e.kind === "tier");
    expect(ev.length).toBe(1);
    expect(ev[0].text.includes("Tier 2")).toBe(true);
  });
});
