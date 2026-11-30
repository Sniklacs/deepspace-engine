// COMPLETION SNAPSHOT — the "last seen" marker that makes missed
// completions wait for the player (owner 2026-10-24: he waited for his
// exploration team to land and "the notification did not land telling me
// that my exploration was done" — no ding, no icon, no flag).
//
// THE DEFECT THIS KILLS: the announcement layer (game/report-events.ts)
// diffs CONSECUTIVE client states. Its first sight of a game — page load,
// reload, the app reopened after being closed or frozen — had no previous
// state, so the diff never ran: anything that completed while the client
// was away was silently absorbed into the baseline. The team was home,
// the mail was in the box, and nothing announced any of it.
//
// THE MARKER: every state the client applies also writes a small record
// to this device (localStorage): WHICH completions were still in flight
// at last sight (a minimal projection of the state — exactly the fields
// the report diff reads on its "previous" side), plus the Reports list
// itself and how much of it the player has read. On the next first sight
// of the same game, the caller diffs the record against the arriving
// state: whatever resolved in between is announced ONCE — flagged on the
// bell, listed in Reports — and the record is immediately rewritten to
// the new state, so it can never announce twice. Completions the player
// already saw live are in the record as resolved, so they never
// re-announce either.
//
// The projection reuses the ONE diff implementation (diffCore): it is a
// partial GameState carrying only prev-side fields, each family's helper
// (tierRecord / sanctuaryRecord / devotionReady / allianceOf) sanitizes
// or backfills what it needs, so a snapshot diff can never drift from
// the live diff's gating.
import type { GameState } from "./types";
import { allianceOf } from "./war/alliances";

/** Device storage key for the completion record (one game per device —
 *  the record names its game and is only ever read back for that game). */
export const COMPLETION_RECORD_KEY = "dse.completionRecord.v1";

export interface CompletionReport {
  id: number;
  text: string;
  ts: number;
}

export interface CompletionRecord {
  gameId: string;
  savedAt: number;
  /** Minimal prev-side projection of the last state the client applied. */
  state: GameState;
  /** The Reports list as last applied (newest first, capped by caller). */
  reports: CompletionReport[];
  /** How many of those reports the player has read. */
  reportsSeen: number;
}

/** The smallest storage shape this module needs (localStorage-shaped,
 *  injectable so tests never touch a real browser store). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** This device's localStorage, or null where storage is unavailable
 *  (SSR, tests, a browser that refuses it). Every failure mode of this
 *  module is "no marker" — the game plays exactly as it did before. */
export function browserCompletionStorage(): KeyValueStorage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The minimal prev-side projection of a state: exactly the fields
 * game/report-events.ts reads from its `prev` argument (each family is
 * annotated). Everything else the diff needs comes from the NEXT state,
 * which is always the full live one.
 */
export function completionSnapshotOf(state: GameState): GameState {
  const raw = state as unknown as Record<string, unknown>;
  // The colony's own war band, projected the same way: allianceOf(prev)
  // must find the same band in the snapshot as in the full state.
  let alliances: Record<string, unknown> | undefined;
  try {
    const band = state.gameId ? allianceOf(state, state.gameId) : null;
    if (band) {
      const store = (raw.alliances ?? {}) as Record<string, unknown>;
      const key = Object.keys(store).find((k) => (store[k] as { id?: string })?.id === band.id) ?? band.id;
      alliances = {
        [key]: {
          id: band.id,
          members: (band.members ?? []).map((m) => ({ colonyId: m.colonyId })),
          shipyard: band.shipyard
            ? { ships: (band.shipyard.ships ?? []).map((s) => ({ id: s.id, name: s.name })) }
            : undefined,
        },
      };
    }
  } catch {
    alliances = undefined; // a band read must never break the marker
  }
  const proj: Record<string, unknown> = {
    gameId: state.gameId,
    race: state.race,
    // 1 · expeditions out
    expeditions: (state.expeditions ?? []).map((e) => ({ id: e.id, status: e.status, zoneId: e.zoneId, label: e.label })),
    // 2 · studies studying
    studies: (state.studies ?? []).map((s) => ({ id: s.id, status: s.status, kind: s.kind })),
    // 3 · research researching
    researchJobs: (state.researchJobs ?? []).map((j) => ({ id: j.id, status: j.status, techId: j.techId, leaderId: j.leaderId })),
    // 4 · armory builds in flight (keys are the signal)
    armoryBuilds: { ...(state.armoryBuilds ?? {}) },
    // 5 · battles active
    battles: (state.battles ?? []).map((b) => ({ id: b.id, status: b.status, zoneId: b.zoneId, zoneName: b.zoneName, result: b.result })),
    // 6 · building tiers (tierRecord sanitizes)
    buildingTiers: raw.buildingTiers,
    // 7 · program deploy in flight
    programDeploy: state.programDeploy ? { ...state.programDeploy } : null,
    // 8 · sanctuary tally + study (sanctuaryRecord sanitizes)
    sanctuary: raw.sanctuary,
    // 9 · muster queue
    troops: state.troops
      ? { home: { musterQueue: (state.troops.home?.musterQueue ?? []).map((o) => ({ id: o.id, count: o.count, type: o.type })) } }
      : undefined,
    // 10 + 11 · yard ships and inflight probes
    worldMap: state.worldMap
      ? {
          shipyard: state.worldMap.shipyard
            ? { ships: (state.worldMap.shipyard.ships ?? []).map((s) => ({ id: s.id, name: s.name })) }
            : undefined,
          inflight: (state.worldMap.inflight ?? []).map((p) => ({ id: p.id })),
        }
      : undefined,
    alliances,
    // 12 · heroes earned
    earnedHeroes: (state.earnedHeroes ?? []).map((h) => ({ id: h.id })),
    // 13 · forge items in transit
    forgeItems: (state.forgeItems ?? []).map((i) => ({ id: i.id, location: i.location, name: i.name })),
    // 14 · devotion readiness inputs
    daily: state.daily
      ? {
          list: [...(state.daily.list ?? [])],
          completed: [...(state.daily.completed ?? [])],
          claimed: [...(state.daily.claimed ?? [])],
          bonusClaimed: state.daily.bonusClaimed,
        }
      : undefined,
    // 15 · mail seen (ids + read flags are the whole signal)
    mailbox: (state.mailbox ?? []).map((m) => ({ id: m.id, read: m.read })),
  };
  return proj as unknown as GameState;
}

/** Read the record for one game. Null when absent, corrupt, or another
 *  game's — a foreign record is never diffed against this game. */
export function loadCompletionRecord(storage: KeyValueStorage | null, gameId: string): CompletionRecord | null {
  if (!storage || !gameId) return null;
  try {
    const rawText = storage.getItem(COMPLETION_RECORD_KEY);
    if (!rawText) return null;
    const parsed = JSON.parse(rawText) as Partial<CompletionRecord>;
    if (!parsed || parsed.gameId !== gameId || !parsed.state || typeof parsed.state !== "object") return null;
    return {
      gameId,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
      state: parsed.state as GameState,
      reports: Array.isArray(parsed.reports)
        ? parsed.reports.filter((r) => r && typeof r.id === "number" && typeof r.text === "string")
        : [],
      reportsSeen: typeof parsed.reportsSeen === "number" ? Math.max(0, Math.floor(parsed.reportsSeen)) : 0,
    };
  } catch {
    return null;
  }
}

/** Write the record. Storage failures (quota, private mode) are swallowed:
 *  the marker is an enhancement, never a reason to break a state apply. */
export function saveCompletionRecord(storage: KeyValueStorage | null, record: CompletionRecord): void {
  if (!storage) return;
  try {
    storage.setItem(COMPLETION_RECORD_KEY, JSON.stringify(record));
  } catch {
    /* storage unavailable — the session simply has no marker */
  }
}
