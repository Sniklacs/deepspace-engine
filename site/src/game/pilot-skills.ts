// ============================================================================
// PILOT SKILLS — the hero IS the pilot (owner, Nov 5 2026).
//
// THE PILOT CLAUSE (owner-ruled, Nov 5 2026): "the one driving the ship
// is me, but it's through a hero Avatar, so you wanna try and have some
// ship skills." A ship is not flown by an account — it is flown by a
// HERO, and the ship flies exactly as well as the hero inside it. So
// heroes carry a SHIP-SKILLS line beside their war skills: handling,
// gunnery against the ground, and speed, all scaling with the pilot's
// level on the line. Playing whack-a-mole with Warmongers from a ship
// is a SKILLED tactic gated by these numbers — a green pilot bouncing
// his ship at a veteran Warmonger is delivering himself in servings;
// never a free farm on the heavy class.
//
// THE SCAFFOLD (this module): the line's record, its level curve, its
// XP sources and the three multipliers the flight model
// (ground/ship-flight.ts) reads. The curve is the proven Leader spine
// (leader-xp.ts: level = floor(sqrt(xp/50)), cap L10) — imported, never
// re-derived, so pilots climb the same hill as everyone else. XP is
// event-sourced from flight only (time at the stick, kills from the
// air, clean touchdowns) — nothing purchasable, no acceleration path.
//
// The record lives on the colony state as `pilotSkills`, keyed by hero
// id — the defenseSystemsLevelOf pattern (turret-packs.ts): this module
// is the ONLY reader/writer, so wiring a new surface is one call here.
//
// ALL EFFECT NUMBERS ARE PENCIL — named constants in one place, the
// owner's pen settles them. They are honest and measurable today:
//   handling ×1.00 → ×1.36 (L1 → L10) — turn and climb authority.
//   gunnery  ×1.00 → ×1.45 — ship-gun damage against the ground.
//   speed    ×1.00 → ×1.18 — the ship's top pace.
// ============================================================================

import { levelFromXp, MAX_LEVEL, xpForLevel } from "./leader-xp";

/** The line's ceiling — the Leader spine's cap, shared on purpose. */
export const PILOT_MAX_LEVEL = MAX_LEVEL;

/** Per-level gains over the L1 baseline (PENCIL — owner settles). */
export const PILOT_HANDLING_PER_LEVEL = 0.04;
export const PILOT_GUNNERY_PER_LEVEL = 0.05;
export const PILOT_SPEED_PER_LEVEL = 0.02;

/** XP sources — flight deeds, plus the buggy gun deed below (PENCIL
 *  amounts). Awarded by the flight/ground surface at the moment the
 *  deed happens; nothing else in the game mints pilot XP. */
export const PILOT_XP_SOURCES = {
  /** Per full minute at the stick, airborne. */
  flightMinute: 2,
  /** A ground target killed by the pilot's ship guns. */
  shipKill: 8,
  /** A completed telegraphed touchdown (the landing was flown, not
   *  skipped — the descent was given its full warning). */
  touchdown: 3,
  /** A target killed by the BUGGY's cage gun (owner, Nov 26 2026 —
   *  the ground-gunner build): the appointed DRIVER's share of the
   *  doubled pool, the ship law one deck down — the same 8 the
   *  pilot's line pays for a ship kill, because the pool (16) halves
   *  back to a full share each. The seated gunner's share rides the
   *  gunner line (gunner-skills' buggyKill, judged by
   *  applyBuggyGunnerKillShare off this award once it lands). The
   *  seat gate for this source is the buggy's DRIVER seat, judged in
   *  vehicle-loadouts' applyPilotXpAwards — no seat, no deed. */
  buggyKill: 8,
} as const;

export type PilotXpSource = keyof typeof PILOT_XP_SOURCES;

/** One hero's standing on the line. Absent record = never flown. */
export interface PilotSkillRecord {
  xp: number;
}

/** The holder shape — a colony state (or any record) carrying the
 *  line. Structural on purpose: this module never imports GameState. */
export interface PilotSkillHolder {
  pilotSkills?: Record<string, PilotSkillRecord>;
}

/** The hero's raw record, or null when he has never flown. */
export function pilotRecordOf(holder: PilotSkillHolder | null | undefined, heroId: string): PilotSkillRecord | null {
  const rec = holder?.pilotSkills?.[heroId];
  if (!rec || typeof rec.xp !== "number" || !Number.isFinite(rec.xp)) return null;
  return rec;
}

/** The hero's pilot LEVEL (1..10) — an unflown hero stands at L1 with
 *  baseline multipliers: the line never locks a hero out of his own
 *  ship, it only makes him better at it. */
export function pilotLevelOf(holder: PilotSkillHolder | null | undefined, heroId: string): number {
  const rec = pilotRecordOf(holder, heroId);
  if (!rec) return 1;
  return levelFromXp(Math.max(0, rec.xp));
}

/** Get-or-create the hero's record (the writer's door — readers use
 *  pilotRecordOf/pilotLevelOf and never mint state). */
export function ensurePilotRecord(holder: PilotSkillHolder, heroId: string): PilotSkillRecord {
  if (!holder.pilotSkills || typeof holder.pilotSkills !== "object") holder.pilotSkills = {};
  const cur = holder.pilotSkills[heroId];
  if (!cur || typeof cur.xp !== "number" || !Number.isFinite(cur.xp)) {
    holder.pilotSkills[heroId] = { xp: 0 };
  }
  return holder.pilotSkills[heroId];
}

/** Award pilot XP for a flight deed. Returns the new standing so the
 *  caller can speak the level-up the moment it happens. */
export function awardPilotXp(
  holder: PilotSkillHolder,
  heroId: string,
  source: PilotXpSource,
  times = 1,
): { xp: number; level: number; leveledUp: boolean } {
  const rec = ensurePilotRecord(holder, heroId);
  const before = levelFromXp(Math.max(0, rec.xp));
  rec.xp = Math.max(0, rec.xp) + PILOT_XP_SOURCES[source] * Math.max(0, Math.floor(times));
  const level = levelFromXp(rec.xp);
  return { xp: rec.xp, level, leveledUp: level > before };
}

/** One award in flight from a surface to the verb: a source, paid
 *  this many times. The shape the view's flush sends and the server
 *  gate (vehicle-loadouts.ts applyPilotXpAwards) judges. */
export interface PilotXpAward {
  source: PilotXpSource;
  times: number;
}

/** The hero's progress on the line, read off the SAME curve the
 *  multipliers climb (leader-xp's xpForLevel) — one truth, no
 *  display-only arithmetic. nextLevelAt is null at the cap. */
export function pilotProgressOf(
  holder: PilotSkillHolder | null | undefined,
  heroId: string,
): { xp: number; level: number; nextLevelAt: number | null; toNext: number | null } {
  const rec = pilotRecordOf(holder, heroId);
  const xp = rec ? Math.max(0, rec.xp) : 0;
  const level = pilotLevelOf(holder, heroId);
  const nextLevelAt = level >= PILOT_MAX_LEVEL ? null : xpForLevel(level + 1);
  return { xp, level, nextLevelAt, toNext: nextLevelAt === null ? null : Math.max(0, nextLevelAt - xp) };
}

// ---- the deed ledger: the view's side of the awarding -----------------------
//
// awardPilotXp stood unwired since the scaffold: nothing in the
// flight path ever called it. The wiring is the ground view's (it
// owns the live ShipState and sees the judge's events), and this
// ledger is its bookkeeping — kept here, pure, so the gating is
// pinnable without a browser:
//
//   · Minutes: ShipState.airMinutes is the accumulator ("the view
//     awards; this is only the accumulator's home"). A whole minute
//     COMPLETING under a seated pilot accrues to him; a minute
//     completing with the seat empty settles silently — the helm
//     escort fallback never earns, and no seat ever earns minutes
//     another seat (or nobody) held the stick for beyond the
//     crossing minute, which pays the seat at the crossing.
//   · One-shot deeds (a ship-gun kill, a telegraphed touchdown)
//     record only under a seat, on the seat that flew them.
//   · drainPilotDeeds empties the ledger: the view's flush is a
//     heartbeat (the machines-sync pattern), at-most-once — a deed
//     is never paid twice, and the server gate re-judges the seat
//     before any XP lands.

export interface PilotDeedLedger {
  /** Whole flight minutes already settled — paid to a seat, or
   *  baselined past (flown seatless, or flown before this view
   *  stood: a restored accumulator never re-pays old minutes). */
  settledMinutes: number;
  /** Deeds waiting for the flush, per earning pilot. */
  due: Record<string, Partial<Record<PilotXpSource, number>>>;
}

export function createPilotDeedLedger(settledMinutes = 0): PilotDeedLedger {
  return { settledMinutes: Math.max(0, Math.floor(settledMinutes) || 0), due: {} };
}

function accrue(ledger: PilotDeedLedger, heroId: string, source: PilotXpSource, times: number): void {
  if (times <= 0) return;
  const mine = (ledger.due[heroId] ??= {});
  mine[source] = (mine[source] ?? 0) + times;
}

/** Observe the ship's minute accumulator under its current seat.
 *  Call after every flight step; the ledger settles each whole
 *  minute exactly once. */
export function observeFlightMinutes(
  ledger: PilotDeedLedger,
  seatedPilotId: string | null | undefined,
  airMinutes: number,
): void {
  const whole = Math.max(0, Math.floor(Number.isFinite(airMinutes) ? airMinutes : 0));
  if (whole <= ledger.settledMinutes) return;
  const fresh = whole - ledger.settledMinutes;
  ledger.settledMinutes = whole;
  if (seatedPilotId) accrue(ledger, seatedPilotId, "flightMinute", fresh);
}

/** A one-shot deed (shipKill / touchdown / buggyKill) under a seat.
 *  No seat, no deed — the escort fallback is never paid. */
export function recordFlightDeed(
  ledger: PilotDeedLedger,
  seatedPilotId: string | null | undefined,
  source: PilotXpSource,
): void {
  if (!seatedPilotId) return;
  accrue(ledger, seatedPilotId, source, 1);
}

/** Empty the ledger into per-pilot award batches for the flush. */
export function drainPilotDeeds(ledger: PilotDeedLedger): { heroId: string; awards: PilotXpAward[] }[] {
  const out: { heroId: string; awards: PilotXpAward[] }[] = [];
  for (const [heroId, counts] of Object.entries(ledger.due)) {
    const awards: PilotXpAward[] = [];
    for (const source of Object.keys(PILOT_XP_SOURCES) as PilotXpSource[]) {
      const times = counts[source] ?? 0;
      if (times > 0) awards.push({ source, times });
    }
    if (awards.length > 0) out.push({ heroId, awards });
  }
  ledger.due = {};
  return out;
}

// ---- the three multipliers the flight model reads -------------------------

/** Turn + climb authority at a pilot level (L1 = 1.00 baseline). */
export function pilotHandlingMul(level: number): number {
  const l = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(level) || 1));
  return 1 + PILOT_HANDLING_PER_LEVEL * (l - 1);
}

/** Ship-gun damage against ground targets at a pilot level. */
export function pilotGunneryMul(level: number): number {
  const l = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(level) || 1));
  return 1 + PILOT_GUNNERY_PER_LEVEL * (l - 1);
}

/** The ship's top pace at a pilot level. */
export function pilotSpeedMul(level: number): number {
  const l = Math.max(1, Math.min(PILOT_MAX_LEVEL, Math.floor(level) || 1));
  return 1 + PILOT_SPEED_PER_LEVEL * (l - 1);
}

/** All three, the shape ground/ship-flight.ts consumes. */
export interface PilotMultipliers {
  level: number;
  handling: number;
  gunnery: number;
  speed: number;
}

export function pilotMultipliersOf(holder: PilotSkillHolder | null | undefined, heroId: string): PilotMultipliers {
  const level = pilotLevelOf(holder, heroId);
  return {
    level,
    handling: pilotHandlingMul(level),
    gunnery: pilotGunneryMul(level),
    speed: pilotSpeedMul(level),
  };
}
