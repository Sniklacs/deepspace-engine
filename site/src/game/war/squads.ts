// STANDING SQUADS (owner Oct 22 2026) — the commander's five buses are
// STANDING squads with identities of their own, not per-battle accidents
// of the deploy doctrine.
//
// Hans: "Put the custom names in there, because as squads grow by
// Veteran and Elite status people might want to rename them, rebuild
// their squad. We need editing information for squads so that they can
// develop them and put them where they want them and name them how they
// want them, so that they become specials."
//
// WHAT EXISTS AROUND THIS (survey, Oct 22 2026):
//   • The battle scene's squads are one per vector (A0..A4 by
//     VECTOR_PLAYER), named "Squad N — Vector" by buildSquads — the
//     voice parser resolves THOSE names from the live roster.
//   • Troops are roster cohorts (type × tier); there is no standing
//     squad entity. War Room formation slots are named, but per-
//     formation, and their names never reach the battle roster.
//   • The troop XP ladder (design/troop-experience.md) is ruled, not
//     built: no troop rank records exist yet (see troop-ranks.ts).
//
// THIS MODULE is the standing record: one entry per vector — a custom
// name and an assigned composition (picks) the player built in the
// Barracks. Empty picks = the deploy doctrine fills the squad from the
// battle picks exactly as before (nothing about the old path changes).
// Assignment is NOT a purchase: troops are mustered (and paid for) in
// the Barracks muster as always; a composition only says which of your
// real soldiers ride which bus, clamped to the roster you actually own.

import type { ManeuverVector } from "./war-types";
import { VECTOR_PLAYER } from "./battle-scene-model";
import { vecShort } from "./scene-orders";
import {
  DEPLOY_CAP,
  type DeploymentPick,
} from "./deploy-loadout";
import type { TroopRoster } from "./troops";
import { clampLoadsToRoster, validateLoads, type SlotLoads } from "./playbook";
import { dreamSquadStatusForCounts } from "./dream-squad";
import { barracksDreamReady, barracksHolderId, currentTrainXp } from "./barracks-hero";
import type { GameState } from "../types";
import { drawRanked, rankPoolFor, type RankedPickGroup } from "./troop-xp";

/** The five standing squads, in battle order (leader's bus first). */
export const SQUAD_VECTORS: readonly ManeuverVector[] = [
  "MAIN",
  "FLANK_LEFT",
  "FLANK_RIGHT",
  "REAR",
  "RESERVE",
] as const;

/** Battle squad id for a vector ("A0".."A4") — the scene's own key. */
export function squadIdForVector(vector: ManeuverVector): string {
  return `A${VECTOR_PLAYER[vector]}`;
}

export interface StandingSquad {
  vector: ManeuverVector;
  /** The player's custom name ("" = none — the default label rules). */
  name: string;
  /** Assigned composition. Empty = doctrine auto-fill at deploy. */
  picks: DeploymentPick[];
}

export interface SquadBook {
  squads: StandingSquad[];
}

export function emptySquadBook(): SquadBook {
  return {
    squads: SQUAD_VECTORS.map((vector) => ({ vector, name: "", picks: [] })),
  };
}

/** Normalize any stored value into a well-formed book (migration-safe:
 *  unknown shapes become the empty book; known vectors keep their data;
 *  duplicates collapse to the first entry). Pure. */
export function sanitizeSquadBook(raw: unknown): SquadBook {
  const book = emptySquadBook();
  if (!raw || typeof raw !== "object") return book;
  const list = (raw as { squads?: unknown }).squads;
  if (!Array.isArray(list)) return book;
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as { vector?: unknown; name?: unknown; picks?: unknown };
    if (typeof e.vector !== "string" || seen.has(e.vector)) continue;
    const slot = book.squads.find((s) => s.vector === e.vector);
    if (!slot) continue;
    seen.add(e.vector);
    if (typeof e.name === "string") slot.name = sanitizeSquadName(e.name) ?? "";
    if (Array.isArray(e.picks)) {
      slot.picks = e.picks
        .filter(
          (p): p is DeploymentPick =>
            !!p && typeof p === "object" &&
            typeof (p as DeploymentPick).type === "string" &&
            typeof (p as DeploymentPick).count === "number",
        )
        .map((p) => ({
          type: p.type,
          tier: (p.tier ?? 1) as DeploymentPick["tier"],
          count: Math.max(0, Math.trunc(p.count)),
          ...(typeof p.rank === "number" ? { rank: p.rank } : {}),
        }))
        .filter((p) => p.count > 0);
    }
  }
  return book;
}

export function squadOf(book: SquadBook, vector: ManeuverVector): StandingSquad {
  return book.squads.find((s) => s.vector === vector) ?? { vector, name: "", picks: [] };
}

// ---------------------------------------------------------------------------
// NAMES
// ---------------------------------------------------------------------------

/** Custom-name cap — long enough for a real call-sign, short enough to
 *  ride a roster row and a voice receipt. */
export const SQUAD_NAME_MAX = 28;

/**
 * Clean a proposed squad name. Returns null when nothing usable
 * remains. Rules: trimmed, interior whitespace collapsed, control
 * characters stripped, capped at SQUAD_NAME_MAX. Pure.
 */
export function sanitizeSquadName(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SQUAD_NAME_MAX)
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

/** The default label a squad carries with no custom name — the exact
 *  string buildSquads has always produced ("Squad 1 — Main"). */
export function defaultSquadName(vector: ManeuverVector): string {
  return `Squad ${VECTOR_PLAYER[vector] + 1} — ${vecShort(vector)}`;
}

/** What this squad is called everywhere (roster, receipts, voice). */
export function squadDisplayName(squad: StandingSquad): string {
  return squad.name.trim().length > 0 ? squad.name : defaultSquadName(squad.vector);
}

/**
 * Another squad already carrying this exact custom name (case-folded)?
 * Duplicates are ALLOWED — the player may run two "Wolves" if he wants —
 * but the voice parser treats a shared name as ambiguous (not heard),
 * so the rename UI surfaces this as a one-line note, never a block.
 */
export function squadNameCollision(book: SquadBook, vector: ManeuverVector, name: string): StandingSquad | null {
  const folded = name.trim().toLowerCase();
  if (!folded) return null;
  for (const s of book.squads) {
    if (s.vector === vector) continue;
    if (s.name.trim().toLowerCase() === folded) return s;
  }
  return null;
}

// ---------------------------------------------------------------------------
// COMPOSITION — assignment over the real roster (no spend, no conjuring)
// ---------------------------------------------------------------------------

/** All squads' picks as one loads record (vector-keyed) — the shape the
 *  playbook's joint roster validation already speaks. */
export function bookLoads(book: SquadBook): SlotLoads {
  const out: SlotLoads = {};
  for (const s of book.squads) {
    if (s.picks.length > 0) out[s.vector] = s.picks.map((p) => ({ ...p }));
  }
  return out;
}

/** Joint validation: per type×tier across ALL squads vs the roster,
 *  plus the field cap. Returns human errors (empty = clean). Pure. */
export function validateBook(book: SquadBook, roster: TroopRoster): string[] {
  const errors = validateLoads(bookLoads(book), roster);
  const total = book.squads.reduce(
    (n, s) => n + s.picks.reduce((m, p) => m + Math.max(0, Math.trunc(p.count)), 0),
    0,
  );
  if (total > DEPLOY_CAP) {
    errors.push(`Squads field ${total} troops — the field cap is ${DEPLOY_CAP}.`);
  }
  return errors;
}

/** Deploy-time safety: every squad's picks clamped against the roster,
 *  jointly (a soldier can't ride two buses). Pure. */
export function clampBookToRoster(book: SquadBook, roster: TroopRoster): SquadBook {
  const clamped = clampLoadsToRoster(bookLoads(book), roster);
  return {
    squads: book.squads.map((s) => ({ ...s, picks: clamped[s.vector] ?? [] })),
  };
}

/** True when at least one squad carries an assigned composition. */
export function bookHasComposition(book: SquadBook): boolean {
  return book.squads.some((s) => s.picks.length > 0);
}

/** Custom names by battle squad id — the map scene builders stamp. */
export function bookSquadNames(book: SquadBook): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of book.squads) {
    if (s.name.trim().length > 0) out[squadIdForVector(s.vector)] = s.name;
  }
  return out;
}

// ---------------------------------------------------------------------------
// THE DREAM GATE v2 (owner revision, Oct 22 2026) — ranks AND the
// Barracks hero. A Dream Squad needs every member Elite or above AND
// a Barracks hero whose training experience meets the bar
// (barracks-hero.ts): "he will be able to put Dream Squads together"
// once the training arm has seasoned him. The gate is a property of
// the hero, the same for every bus — not a per-squad posting. The
// editing surface reads this gate; the scene builder enforces it for
// standing-squad deploys.
// ---------------------------------------------------------------------------

export interface DreamGate {
  /** Every assigned member is Elite or above (and there are members). */
  ranksDream: boolean;
  belowElite: number;
  total: number;
  /** A hero holds the Barracks at all. */
  barracksHeroAssigned: boolean;
  /** The Barracks hero's training experience meets the Dream bar. */
  barracksHeroOk: boolean;
  /** The Barracks hero's training experience (0 when the slot's empty). */
  barracksTrainXp: number;
  /** Both halves pass — the squad fields as a Dream Squad. */
  dream: boolean;
}

function gateFromStatus(
  status: { dream: boolean; belowElite: number; total: number },
  state: GameState,
): DreamGate {
  const barracksHeroOk = barracksDreamReady(state);
  return {
    ranksDream: status.dream,
    belowElite: status.belowElite,
    total: status.total,
    barracksHeroAssigned: barracksHolderId(state) !== null,
    barracksHeroOk,
    barracksTrainXp: currentTrainXp(state),
    dream: status.dream && barracksHeroOk,
  };
}

/** The gate over a book whose picks carry their own rank records.
 *  The Barracks half reads the colony state — the holder is the
 *  unified escort assignment for the "barracks" field. */
export function dreamGateForSquad(
  book: SquadBook,
  vector: ManeuverVector,
  state: GameState,
): DreamGate {
  return gateFromStatus(dreamSquadStatusForCounts(squadOf(book, vector).picks), state);
}

/**
 * THE LIVE GATE (troop XP build, Oct 22 2026): judge the squad on the
 * troops it would ACTUALLY field — the book's assigned counts resolved
 * against the roster's real ranked cohorts (troop-xp.ts), drawn best
 * first, jointly across all five buses from one pool so a soldier
 * counted for one squad can't be counted for another. This is the
 * same draw buildSquadBookScene deploys with, so the why-line and the
 * battlefield never disagree.
 */
export function dreamGateForSquadLive(
  book: SquadBook,
  vector: ManeuverVector,
  state: GameState,
  roster: TroopRoster,
): DreamGate {
  const pool = rankPoolFor(roster);
  let status = { dream: false, belowElite: 0, total: 0, eliteOrAbove: 0 };
  for (const v of SQUAD_VECTORS) {
    const groups: RankedPickGroup[] = [];
    for (const p of squadOf(book, v).picks) groups.push(...drawRanked(pool, p.type, p.tier, p.count));
    if (v === vector) status = dreamSquadStatusForCounts(groups);
  }
  return gateFromStatus(status, state);
}

// ---------------------------------------------------------------------------
// MUTATIONS (pure on the book — engine/api wrap these with persistence)
// ---------------------------------------------------------------------------

export type SquadEditResult = { ok: true; book: SquadBook } | { ok: false; error: string };

/** Rename one squad. "" clears back to the default label. */
export function renameSquadInBook(book: SquadBook, vector: ManeuverVector, rawName: string): SquadEditResult {
  const trimmed = typeof rawName === "string" ? rawName.trim() : "";
  const name = trimmed === "" ? "" : sanitizeSquadName(rawName);
  if (trimmed !== "" && name === null) {
    return { ok: false, error: "That name has nothing usable in it — letters and numbers, please." };
  }
  return {
    ok: true,
    book: {
      squads: book.squads.map((s) => (s.vector === vector ? { ...s, name: name ?? "" } : s)),
    },
  };
}

/** Replace one squad's assigned composition, validated jointly against
 *  the roster (the OTHER squads' assignments count — no double-riding). */
export function setSquadPicksInBook(
  book: SquadBook,
  vector: ManeuverVector,
  picks: DeploymentPick[],
  roster: TroopRoster,
): SquadEditResult {
  const clean: DeploymentPick[] = (Array.isArray(picks) ? picks : [])
    .filter((p) => p && typeof p.type === "string" && typeof p.count === "number")
    .map((p) => ({
      type: p.type,
      tier: (p.tier ?? 1) as DeploymentPick["tier"],
      count: Math.max(0, Math.trunc(p.count)),
      ...(typeof p.rank === "number" ? { rank: p.rank } : {}),
    }))
    .filter((p) => p.count > 0);
  const next: SquadBook = {
    squads: book.squads.map((s) => (s.vector === vector ? { ...s, picks: clean } : s)),
  };
  const errors = validateBook(next, roster);
  if (errors.length > 0) return { ok: false, error: errors[0] };
  return { ok: true, book: next };
}
