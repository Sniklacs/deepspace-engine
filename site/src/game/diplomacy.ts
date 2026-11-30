// ============================================================================
// DIPLOMACY — alliance pacts and war status between commanders
// (owner, Nov 8 2026; build ordered Nov 9 2026: "build and pour it all").
//
// THE DOCTRINE, as ruled:
//   · THREE STATES between players: NEUTRAL · ALIGNED (an alliance
//     pact) · ENEMY (a declared WAR STATUS). Nothing is recorded =
//     neutral, the state of strangers.
//   · ALIGNED IS A HARD RULE: an aligned commander cannot be engaged.
//     Targeting and fire orders REFUSE him — not a warning, a refusal,
//     in plain words naming the pact (the Button Law's refusal shape).
//     The refusal is enforced where the order is judged (server-side,
//     in the verbs that start a fight), never merely painted in the UI.
//   · THE CONTROLS LIVE IN LEADER PERMISSIONS: working the stance book
//     takes the "diplomacy" alliance permission — leaders and officers
//     hold it by right; the leader may grant it to a member like any
//     permission flag (war/alliances memberPermissions is the check).
//     A colony in no alliance is sovereign and needs no one's leave.
//   · THE DIPLOMAT: the leader appoints ONE of his own heroes to
//     diplomatic relations. No diplomat stands, no stance can be set —
//     the refusal names the missing appointment. The diplomat conducts
//     the book; beyond the appointment he carries no mechanics in v1
//     (PENCIL, flagged in the build checkpoint).
//   · PER WORLD: stances are kept per world — the same counterpart
//     can stand neutral on one world, aligned on a second, at war on
//     a third. A stance speaks for the world where the fight would
//     happen: a raid is judged on the TARGET's world (the raid jumps
//     there); a beachhead order is judged on THIS world (the front
//     the beachhead stands on).
//   · THE WAR BAND IS A PACT BY FACT: a fellow member of your own
//     alliance reads ALIGNED on every world with no entry written —
//     unless you have written an explicit stance for that world, and
//     the written word wins. That is also how a leader records a
//     falling-out without dissolving the band.
//
// THE RECORD: GameState.diplomacy (types.ts), held server-side like
// every other truth in the save — stances change only through the
// diplomacy verb (api.ts), which validates authority + appointment
// before a word is written. The client renders the same book from the
// shipped state and mirrors the refusals so a button explains itself
// before it is tapped; the server's refusal is the law either way.
//
// PENCILS (owner's to grade — named constants, all at zero in v1):
//   · DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES — a stance change is free.
//   · DIPLOMACY_STANCE_CHANGE_COOLDOWN_MS — a stance change is instant.
//   The verb enforces both, so pricing either later is one line here.
// ============================================================================

import type { GameState, Leader } from "./types";
import { allianceOf, memberCan } from "./war/alliances";
import { KNOWN_SERVERS } from "./servers";
import { WORLD_CONFIG } from "./world-config";

/** The three states between commanders (owner, Nov 8 2026). */
export type DiplomacyStance = "neutral" | "aligned" | "enemy";

export const DIPLOMACY_STANCES: readonly DiplomacyStance[] = ["neutral", "aligned", "enemy"];

export function isDiplomacyStance(v: unknown): v is DiplomacyStance {
  return v === "neutral" || v === "aligned" || v === "enemy";
}

/** One written stance: who, what, and when the word was given. */
export interface DiplomacyEntry {
  stance: DiplomacyStance;
  /** The counterpart's colony name as it stood when the stance was
   *  set — the book keeps its own names, so the list reads true even
   *  after the world map forgets a colony. */
  name: string;
  setAt: number;
}

/** The colony's stance book (GameState.diplomacy). */
export interface DiplomacyState {
  /** The appointed diplomat — a leader id from state.leaders, or null
   *  when no hero stands appointed. Exactly one at a time. */
  diplomatHeroId: string | null;
  /** worldId → counterpart colonyId → the written stance. */
  stances: Record<string, Record<string, DiplomacyEntry>>;
  /** When the last stance was written (the cooldown's clock). */
  lastChangeAt: number;
}

export interface DiplomacyResult {
  ok: boolean;
  error?: string;
}

/** PENCIL (owner's to price): a stance change costs no supplies in v1. */
export const DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES = 0;
/** PENCIL (owner's to price): a stance change has no cooldown in v1. */
export const DIPLOMACY_STANCE_CHANGE_COOLDOWN_MS = 0;

/** The six worlds the raid wire joins — stances may be written for
 *  any of them (a book is kept per world, set from wherever you stand). */
export const DIPLOMACY_WORLDS: readonly string[] = KNOWN_SERVERS.map((s) => s.id);

/** A world a stance may be written for: one of the six, or this
 *  deployment's own world id when it somehow stands outside the list. */
export function isDiplomacyWorld(worldId: string): boolean {
  return DIPLOMACY_WORLDS.includes(worldId) || worldId === WORLD_CONFIG.worldId;
}

/** This colony's own id — the engine's one derivation (colonyId when
 *  the save carries it, else the gameId, which IS the colony id). */
export function diplomacyColonyId(state: GameState): string {
  const s = state as unknown as { colonyId?: string; gameId?: string };
  return s.colonyId ?? s.gameId ?? "colony";
}

/** Local activity-log line (mirrors war/alliances' alog shape). */
function dlog(state: GameState, msg: string): void {
  if (!Array.isArray((state as unknown as { log?: unknown }).log)) return;
  const l = (state as unknown as { log: string[] }).log;
  l.unshift(msg);
  (state as unknown as { log: string[] }).log = l.slice(0, 60);
}

/** Additive init — old saves get an empty book, never a wipe. */
export function ensureDiplomacy(state: GameState): DiplomacyState {
  const s = state as unknown as { diplomacy?: Partial<DiplomacyState> };
  if (!s.diplomacy || typeof s.diplomacy !== "object") {
    s.diplomacy = { diplomatHeroId: null, stances: {}, lastChangeAt: 0 };
  }
  if (typeof s.diplomacy.diplomatHeroId !== "string") s.diplomacy.diplomatHeroId = null;
  if (!s.diplomacy.stances || typeof s.diplomacy.stances !== "object") s.diplomacy.stances = {};
  if (typeof s.diplomacy.lastChangeAt !== "number") s.diplomacy.lastChangeAt = 0;
  return s.diplomacy as DiplomacyState;
}

// ---------------------------------------------------------------------------
// Authority — the leader-permissions gate (war/alliances is the check).
// ---------------------------------------------------------------------------

/**
 * Who may work this colony's stance book. In an alliance: the
 * "diplomacy" permission (leaders/officers by right, members by the
 * leader's grant). In no alliance: the colony is sovereign.
 */
export function diplomacyAuthority(state: GameState): { can: boolean; error?: string } {
  const me = diplomacyColonyId(state);
  const a = allianceOf(state, me);
  if (!a) return { can: true };
  if (memberCan(a, me, "diplomacy")) return { can: true };
  return {
    can: false,
    error: `Diplomacy in ${a.name} is leader's work — you don't hold the diplomacy permission. Your leader grants it from the alliance permissions.`,
  };
}

/** The appointed diplomat hero, when he still stands on the roster. */
export function diplomatOf(state: GameState): Leader | null {
  const d = ensureDiplomacy(state);
  if (!d.diplomatHeroId) return null;
  return (state.leaders ?? []).find((l) => l.id === d.diplomatHeroId) ?? null;
}

/** The gate every stance change passes AFTER authority: a diplomat
 *  stands appointed, and he can still serve (on the roster, active). */
function diplomatGate(state: GameState): { ok: boolean; error?: string } {
  const d = ensureDiplomacy(state);
  if (!d.diplomatHeroId) {
    return {
      ok: false,
      error: "No diplomat stands appointed. Appoint one of your heroes to diplomatic relations first — diplomacy is conducted by a named hero, not by a menu.",
    };
  }
  const hero = (state.leaders ?? []).find((l) => l.id === d.diplomatHeroId);
  if (!hero) {
    return { ok: false, error: "Your appointed diplomat is no longer on your roster. Appoint another hero to diplomatic relations." };
  }
  if (hero.status !== "active") {
    return { ok: false, error: `Your diplomat ${hero.name} is ${hero.status} and cannot conduct relations. Appoint an active hero.` };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// The verbs — pure on the state, judged server-side through api.ts.
// ---------------------------------------------------------------------------

/** Appoint one of the colony's own heroes as diplomat (replaces any
 *  standing appointment — there is exactly one diplomat). */
export function appointDiplomat(state: GameState, heroId: string, now: number): DiplomacyResult {
  const auth = diplomacyAuthority(state);
  if (!auth.can) return { ok: false, error: auth.error };
  const hero = (state.leaders ?? []).find((l) => l.id === heroId);
  if (!hero) return { ok: false, error: "That hero is not on your roster." };
  if (hero.status !== "active") {
    return { ok: false, error: `${hero.name} is ${hero.status} — a diplomat must stand active to conduct relations.` };
  }
  const d = ensureDiplomacy(state);
  if (d.diplomatHeroId === heroId) return { ok: true };
  d.diplomatHeroId = heroId;
  dlog(state, `🕊️ ${hero.name} appointed to diplomatic relations. Alliances and war status now run through their hand.`);
  void now;
  return { ok: true };
}

/** Stand the diplomat down. Written stances stay — the book is the
 *  colony's word, not the diplomat's possession. */
export function clearDiplomat(state: GameState): DiplomacyResult {
  const auth = diplomacyAuthority(state);
  if (!auth.can) return { ok: false, error: auth.error };
  const d = ensureDiplomacy(state);
  const hero = diplomatOf(state);
  d.diplomatHeroId = null;
  if (hero) dlog(state, `🕊️ ${hero.name} stands down as diplomat. The stance book keeps its word until a new diplomat writes.`); 
  return { ok: true };
}

/** Write a stance toward a counterpart colony on one world. */
export function setStance(
  state: GameState,
  input: { worldId: string; colonyId: string; colonyName?: string; stance: DiplomacyStance },
  now: number,
): DiplomacyResult {
  const auth = diplomacyAuthority(state);
  if (!auth.can) return { ok: false, error: auth.error };
  const gate = diplomatGate(state);
  if (!gate.ok) return { ok: false, error: gate.error };
  if (!isDiplomacyWorld(input.worldId)) return { ok: false, error: "That is not one of the six worlds." };
  const me = diplomacyColonyId(state);
  if (!input.colonyId) return { ok: false, error: "Name the colony the stance is toward." };
  if (input.colonyId === me) return { ok: false, error: "A colony holds no stance toward itself." };
  if (input.colonyId === "chorus") return { ok: false, error: "The Chorus is the enemy by nature — no stance is written for it, and none is needed." };
  if (!isDiplomacyStance(input.stance)) return { ok: false, error: "A stance is NEUTRAL, ALIGNED or ENEMY — nothing else exists." };
  const d = ensureDiplomacy(state);
  if (DIPLOMACY_STANCE_CHANGE_COOLDOWN_MS > 0 && d.lastChangeAt > 0) {
    const wait = DIPLOMACY_STANCE_CHANGE_COOLDOWN_MS - (now - d.lastChangeAt);
    if (wait > 0) {
      return { ok: false, error: `The book was just written — diplomacy moves at a measured pace. Wait ${Math.ceil(wait / 1000)}s.` };
    }
  }
  if (DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES > 0) {
    if ((state.resources?.supplies ?? 0) < DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES) {
      return { ok: false, error: `A stance change costs ${DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES} supplies — you hold ${Math.floor(state.resources?.supplies ?? 0)}.` };
    }
    state.resources.supplies -= DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES;
  }
  const byWorld = (d.stances[input.worldId] ??= {});
  const name = (input.colonyName ?? "").trim() || byWorld[input.colonyId]?.name || input.colonyId;
  byWorld[input.colonyId] = { stance: input.stance, name, setAt: now };
  d.lastChangeAt = now;
  const diplomat = diplomatOf(state);
  const word =
    input.stance === "aligned" ? "ALIGNED — an alliance pact"
    : input.stance === "enemy" ? "ENEMY — war declared"
    : "NEUTRAL";
  dlog(state, `🕊️ ${diplomat ? diplomat.name : "Diplomacy"} sets ${name} as ${word} on ${input.worldId}.`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// The reads — one resolver for every surface (radar, targeting, UI).
// ---------------------------------------------------------------------------

/** The stance as WRITTEN for this world, or null when nothing stands
 *  written (the alliance default may still speak — stanceToward). */
export function explicitStance(state: GameState, worldId: string, colonyId: string): DiplomacyStance | null {
  const d = (state as unknown as { diplomacy?: DiplomacyState }).diplomacy;
  return d?.stances?.[worldId]?.[colonyId]?.stance ?? null;
}

/** True when the counterpart sits in the viewer's own war band. */
export function sharesAlliance(state: GameState, colonyId: string): boolean {
  const me = diplomacyColonyId(state);
  if (colonyId === me) return false;
  const mine = allianceOf(state, me);
  if (!mine) return false;
  const theirs = allianceOf(state, colonyId);
  return !!theirs && theirs.id === mine.id;
}

/**
 * The effective stance toward a counterpart on a world: the written
 * word first; unwritten, a fellow band member reads ALIGNED by fact;
 * everyone else is a neutral stranger.
 */
export function stanceToward(state: GameState, worldId: string, colonyId: string): DiplomacyStance {
  const written = explicitStance(state, worldId, colonyId);
  if (written) return written;
  if (sharesAlliance(state, colonyId)) return "aligned";
  return "neutral";
}

/** The radar relation: "mine" for the viewer's own colony, else the
 *  effective stance — the colour law's whole vocabulary. */
export function relationToward(state: GameState, worldId: string, colonyId: string): "mine" | DiplomacyStance {
  if (colonyId === diplomacyColonyId(state)) return "mine";
  return stanceToward(state, worldId, colonyId);
}

/**
 * THE PACT REFUSAL — the one line every fire door speaks when a target
 * stands aligned (owner: a refusal, not a warning). Plain words, the
 * pact named, and the way out named (the book, Diplomacy).
 */
export function pactRefusalLine(name: string): string {
  return `${name} is ALIGNED with you — an alliance pact. Your guns refuse: a pact is not a target. Break the pact in Diplomacy before any shot.`;
}

/**
 * The fire gate: returns the refusal line when the counterpart stands
 * ALIGNED with the viewer on the fight's world, else null (the order
 * may proceed to its other judges). Every verb that starts a fight
 * against another colony asks this first.
 */
export function alignedRefusal(
  state: GameState,
  worldId: string,
  colonyId: string,
  colonyName: string,
): string | null {
  if (!colonyId || colonyId === diplomacyColonyId(state)) return null;
  if (stanceToward(state, worldId, colonyId) !== "aligned") return null;
  return pactRefusalLine(colonyName || colonyId);
}

/** Every written stance, flattened for the book's own display. */
export function stanceRows(
  state: GameState,
): { worldId: string; colonyId: string; name: string; stance: DiplomacyStance; setAt: number }[] {
  const d = (state as unknown as { diplomacy?: DiplomacyState }).diplomacy;
  if (!d?.stances) return [];
  const rows: { worldId: string; colonyId: string; name: string; stance: DiplomacyStance; setAt: number }[] = [];
  for (const [worldId, byColony] of Object.entries(d.stances)) {
    for (const [colonyId, e] of Object.entries(byColony)) {
      rows.push({ worldId, colonyId, name: e.name, stance: e.stance, setAt: e.setAt });
    }
  }
  rows.sort((a, b) => a.worldId.localeCompare(b.worldId) || a.name.localeCompare(b.name));
  return rows;
}
