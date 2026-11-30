// rallies-window.ts — THE RALLIES WINDOW's pure derivation (owner
// 2026-11-20 22:57: a window where a player sees "rallies being
// called, rallies going on, things like that" — many at once, and
// when there are none it says so and invites starting one).
//
// The window reads the ONE rally store (state.rallies — game/war/
// rallies.ts): the canonical record lives on the caller's account
// and every alliance member holds a versioned mirror, so the rallies
// standing in this state are exactly the rallies this player may
// see. Both families ride the one record and both list here:
//   · MUSTER rallies (rally.muster) — Hans's physical rally:
//     mustering (being called) → transit (the cross-planet crossing)
//     → field (jumped, standing on the target ground).
//   · WAR rallies (no muster) — the legacy coordinated fist:
//     open (being called, pledges gathering) → launched (its battle
//     is fighting).
// Resolved and cancelled rallies are history, not standing — the
// boards keep them; this window lists what stands NOW.
//
// Pure: no clock read of its own (the caller hands `now` in), no
// storage, no React. The window body, the shell's floating button
// and the ground's door are thin renders over these functions, so
// the three can never disagree (the battles-window discipline).
import type { GameState } from "./types";
import type { Rally } from "./war/rallies";

/** A rally that stands right now: being called or under way. */
export function standingRallies(state: GameState): Rally[] {
  return Object.values(state.rallies ?? {}).filter(
    (r) => r.state === "open" || r.state === "launched",
  );
}

/** How many rallies stand — the doors' count badge. */
export function standingRallyCount(state: GameState): number {
  return standingRallies(state).length;
}

export type RallyRowState = "calling" | "transit" | "field";

/** One row of the Rallies window: everything the row renders. */
export interface RalliesWindowRow {
  id: string;
  name: string;
  callerName: string;
  /** I called this rally. */
  mine: boolean;
  /** I hold a pledge in this rally. */
  joined: boolean;
  kind: "muster" | "war";
  /** calling = the horn is out, pledges gathering · transit = the
   *  cross-planet crossing · field = jumped / fighting, under way. */
  stateKind: RallyRowState;
  /** A launched war rally's pool is in a battle — its chip says so. */
  fighting: boolean;
  /** WHERE it goes: the muster rally's jump target, or the war
   *  rally's target label. */
  whereLabel: string;
  /** The far world of a cross-planet muster rally; null at home. */
  worldName: string | null;
  /** MUSTER rallies: where members must stand. Null on war rallies. */
  musterLabel: string | null;
  /** MUSTER rallies: seats including the caller. Null on war rallies
   *  (a war rally takes every pledge its alliance sends). */
  seats: number | null;
  /** Colonies standing in the rally (pledges). */
  joinedCount: number;
  /** Troop weight standing in the rally (the pledges' sum). */
  joinedTroops: number;
  /** calling: ms to zero · transit: ms to touchdown · field: 0. */
  msLeft: number;
}

function rowOf(state: GameState, r: Rally, now: number): RalliesWindowRow {
  const me = state.gameId ?? "";
  const m = r.muster ?? null;
  let stateKind: RallyRowState = "field";
  let msLeft = 0;
  if (r.state === "open") {
    if (m?.phase === "transit") {
      stateKind = "transit";
      msLeft = Math.max(0, (m.touchdownAt ?? r.launchAt) - now);
    } else {
      stateKind = "calling";
      msLeft = Math.max(0, r.launchAt - now);
    }
  }
  return {
    id: r.id,
    name: r.name,
    callerName: r.callerName,
    mine: me !== "" && r.callerId === me,
    joined: r.pledges.some((p) => p.colonyId === me),
    kind: m ? "muster" : "war",
    stateKind,
    fighting: !m && r.state === "launched",
    whereLabel: m ? m.targetPoint.label : r.target.label,
    worldName: m?.crossWorld?.worldName ?? null,
    musterLabel: m ? m.muster.label : null,
    seats: m ? m.capacity : null,
    joinedCount: r.pledges.length,
    joinedTroops: r.pledges.reduce((sum, p) => sum + Math.max(0, Math.trunc(p.troops) || 0), 0),
    msLeft,
  };
}

/** Every standing rally as a window row: being called first (soonest
 *  zero first), then crossings (soonest landing first), then the
 *  ones already under way (oldest call first). */
export function ralliesWindowRows(state: GameState, now: number): RalliesWindowRow[] {
  const rank = (s: RallyRowState) => (s === "calling" ? 0 : s === "transit" ? 1 : 2);
  return standingRallies(state)
    .map((r) => ({ r, row: rowOf(state, r, now) }))
    .sort((a, b) =>
      rank(a.row.stateKind) !== rank(b.row.stateKind)
        ? rank(a.row.stateKind) - rank(b.row.stateKind)
        : a.row.stateKind === "field"
          ? a.r.createdAt - b.r.createdAt
          : a.row.msLeft - b.row.msLeft,
    )
    .map((x) => x.row);
}

/**
 * Is a rally BEING CALLED that this player has not joined — the
 * floating door's flash predicate (owner 2026-11-20: the door
 * flashes when a new rally is called, the comms-flash precedent).
 * It reads the same rows the window lists, never a local flag: the
 * flash stands while a calling-phase rally stands that is neither
 * mine nor one I already stand in, and dies on its own when the
 * player joins or the calling phase ends.
 */
export function rallyBeingCalled(state: GameState, now: number): boolean {
  return ralliesWindowRows(state, now).some(
    (row) => row.stateKind === "calling" && !row.mine && !row.joined,
  );
}
