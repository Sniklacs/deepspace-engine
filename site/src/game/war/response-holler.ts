// RESPONSE SQUADS — THE HOLLER (owner Nov 24 2026).
//
// Hans: "If they're taking a pounding and not doing so well and their
// attrition is really ahead of others on the field, I want them to
// holler out that they need cover or backup or reinforcements or
// help. I want verbal action on the field from the squads that need
// help."
//
// The rule this module judges, purely:
//   · ATTRITION is strength lost: a squad's living strength (Σ hp01,
//     the dead counting 0) against the strength it entered with
//     (Σ entryHp01). A squad that walked in wounded starts honest —
//     its entry wounds are not the enemy's work.
//   · The holler fires only when a squad is BOTH badly hurt
//     (≥ HOLLER_MIN_ATTRITION of its strength gone) AND clearly the
//     worst off — its attrition runs at least HOLLER_LEAD ahead of
//     the mean of every other entered squad on the field. An even
//     pounding across the whole army is not one squad's emergency.
//   · It must be a POUNDING, present tense: the squad took direct
//     fire within HOLLER_RECENT_FIRE_S. A squad that bled an hour
//     ago and now sits safe does not cry out over old wounds.
//   · ONE VOICE AT A TIME, with discipline: a global cooldown
//     between any two hollers and a longer per-squad cooldown, so
//     the field hears a call, not a chorus.
//   · Only the commander's own squads holler on his channel — the
//     Chorus AI's losses are its own affair (and its single "D" bus
//     would make the comparison meaningless anyway).
//   · A squad with fewer than two men standing has nobody left to
//     hold the radio — it does not holler.
//
// STRATEGY BOUNDARY (owner Nov 24 2026, hard): the holler is
// battlefield truth and always stands. The ANSWER — a reserve
// covering the hollering squad — exists ONLY where a player designed
// a reserve into his formation. This module never designates one;
// it only reports the need. (The reserve response rides the squad-
// duty record the Formation Room persists — see ARENA-CHECKPOINT.)

/** The need a holler names, in the squad's own words. */
export type HollerNeed = "cover" | "backup" | "reinforcements";

/** Needs rotate by holler count — cover, backup, reinforcements — so
 *  a long fight doesn't repeat one phrase like a recording. */
export const HOLLER_NEEDS: readonly HollerNeed[] = ["cover", "backup", "reinforcements"];

/** A squad must have lost at least this fraction of its entered
 *  strength before its losses are an emergency at all. (PENCIL) */
export const HOLLER_MIN_ATTRITION = 0.3;
/** …and its attrition must run at least this far ahead of the mean
 *  of the other entered squads on the field. (PENCIL) */
export const HOLLER_LEAD = 0.15;
/** The pounding must be present tense: direct fire within this many
 *  sim-seconds. (PENCIL) */
export const HOLLER_RECENT_FIRE_S = 10;
/** One voice at a time: minimum sim-seconds between ANY two hollers. */
export const HOLLER_ANY_COOLDOWN_S = 25;
/** A single squad cannot holler again within this many sim-seconds. */
export const HOLLER_SQUAD_COOLDOWN_S = 60;
/** Fewer living men than this and there's nobody to hold the radio. */
export const HOLLER_MIN_ALIVE = 2;

/** One squad's attrition picture, as the scene reads it per check. */
export interface SquadAttrition {
  squadId: string;
  side: "attacker" | "defender";
  /** Display name (buildSquads' name — a named squad is called by it). */
  name: string;
  /** Σ entryHp01 — the strength the squad entered with. */
  startStrength: number;
  /** Σ hp01 over living units — the strength it has left. */
  nowStrength: number;
  /** Living men (state ≠ dead). */
  alive: number;
  /** Anyone of the squad has actually entered the field. */
  entered: boolean;
  /** Sim-second the squad last took direct fire (null = never). */
  lastUnderFireS: number | null;
}

/** The caller's holler ledger — who called, when, how often. */
export interface HollerLedger {
  /** Sim-second of the most recent holler by anyone. */
  lastAnyS: number;
  /** Sim-second of each squad's most recent holler. */
  lastBySquad: ReadonlyMap<string, number>;
  /** Hollers so far — drives the need rotation. */
  count: number;
}

/** A fresh ledger for a fresh battle. */
export function freshHollerLedger(): HollerLedger {
  return { lastAnyS: -Infinity, lastBySquad: new Map(), count: 0 };
}

/** Strength lost, 0..1 — 0 for a squad that entered with nothing. */
export function squadAttrition(s: SquadAttrition): number {
  if (s.startStrength <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - s.nowStrength / s.startStrength));
}

const NEED_LINES: Record<HollerNeed, (name: string) => string> = {
  cover: (name) => `${name} — we're taking heavy losses! We need cover, now!`,
  backup: (name) => `${name} — we're getting pounded! Request backup!`,
  reinforcements: (name) => `${name} — casualties mounting! Send reinforcements!`,
};

/** The spoken line for a squad's call — names the squad and its need. */
export function hollerLine(name: string, need: HollerNeed): string {
  return NEED_LINES[need](name);
}

export interface HollerCall {
  squadId: string;
  name: string;
  need: HollerNeed;
  line: string;
  /** The winning squad's attrition — the receipt's number. */
  attrition: number;
}

/**
 * Judge the field for a holler at sim-time `tS`. Returns the ONE call
 * that stands (the worst-off qualifying squad), or null. Pure: the
 * caller stamps the ledger with recordHoller when it speaks the call.
 */
export function pickHoller(
  squads: SquadAttrition[],
  tS: number,
  ledger: HollerLedger,
): HollerCall | null {
  if (tS - ledger.lastAnyS < HOLLER_ANY_COOLDOWN_S) return null;
  const entered = squads.filter((s) => s.entered && s.startStrength > 0);
  if (entered.length < 2) return null; // no field to be ahead of
  let best: { s: SquadAttrition; attrition: number } | null = null;
  for (const s of squads) {
    if (s.side !== "attacker") continue; // the commander's channel
    if (!s.entered || s.alive < HOLLER_MIN_ALIVE) continue;
    const last = ledger.lastBySquad.get(s.squadId);
    if (last !== undefined && tS - last < HOLLER_SQUAD_COOLDOWN_S) continue;
    if (s.lastUnderFireS === null || tS - s.lastUnderFireS > HOLLER_RECENT_FIRE_S) continue;
    const attrition = squadAttrition(s);
    if (attrition < HOLLER_MIN_ATTRITION) continue;
    const others = entered.filter((o) => o.squadId !== s.squadId);
    if (others.length === 0) continue;
    const meanOthers =
      others.reduce((sum, o) => sum + squadAttrition(o), 0) / others.length;
    if (attrition - meanOthers < HOLLER_LEAD) continue;
    if (!best || attrition > best.attrition) best = { s, attrition };
  }
  if (!best) return null;
  const need = HOLLER_NEEDS[ledger.count % HOLLER_NEEDS.length];
  return {
    squadId: best.s.squadId,
    name: best.s.name,
    need,
    line: hollerLine(best.s.name, need),
    attrition: best.attrition,
  };
}

/** Stamp the ledger after a call is spoken. Mutates the caller's map. */
export function recordHoller(
  ledger: HollerLedger,
  squadId: string,
  tS: number,
): HollerLedger {
  const by = new Map(ledger.lastBySquad);
  by.set(squadId, tS);
  return { lastAnyS: tS, lastBySquad: by, count: ledger.count + 1 };
}
