// ============================================================================
// LOGISTICS SKILLS — the logistics officer's line (owner, Nov 9 2026:
// the command ship carries a LOGISTICS OFFICER — "logistics, radar,
// jamming, target painting, things like that" — and the player runs
// the same wheel himself from the Logistics spoke).
//
// THE SHAPE: this line mirrors pilot-skills.ts exactly — a per-hero
// record on the colony state, the proven Leader spine for the level
// curve (leader-xp.ts — imported, never re-derived), XP event-
// sourced from the officer's own deeds at the wheel.
//
// WHAT THE LINE PAYS: the officer's bends on the Logistics spoke's
// verbs — ONE read (logisticsBendsOf): paint duration, paint reach,
// jam duration. Each bend is a gain-style multiplier (the plain L1
// value is the deed's base pencil, in target-paint.ts / ew.ts), and
// each rides THE APTITUDE LAW through the one read
// (game/station-aptitude.ts): a gifted officer's bends pay better
// than an untalented officer's at the SAME level; an untalented
// officer's bends are the plain line numbers, never less.
//
// The player running the wheel himself (no officer seated, or the
// officer IS the helm hero) reads the bends of whoever stands in
// the logistics seat — an empty seat reads the neutral L1 bends:
// the wheel works for the commander alone, the officer makes it
// reach further. That is the station doctrine's standing shape
// (the helm escort fallback's cousin): presence helps, absence
// never locks.
//
// ALL EFFECT NUMBERS ARE PENCIL — named constants, owner's pen.
// ============================================================================

import { levelFromXp, MAX_LEVEL, xpForLevel } from "./leader-xp";
import { aptitudeMul, bendGain, type AptitudeHolder } from "./station-aptitude";

/** The line's ceiling — the Leader spine's cap, shared on purpose. */
export const LOGISTICS_MAX_LEVEL = MAX_LEVEL;

/** Per-level gains over the L1 baseline (PENCIL — owner settles):
 *  how much each seasoned level stretches a paint's life, a paint's
 *  reach, and a jam's hold, before aptitude rides on top. */
export const LOGISTICS_PAINT_PER_LEVEL = 0.05;
export const LOGISTICS_REACH_PER_LEVEL = 0.03;
export const LOGISTICS_JAM_PER_LEVEL = 0.05;

/** XP sources — the officer's deeds at the wheel (PENCIL amounts).
 *  Painting is the wheel's star verb and pays the most; a jam is
 *  work; a sweep is a pulse; a plotted jump is paperwork done
 *  right. Nothing purchasable, no other source. */
export const LOGISTICS_XP_SOURCES = {
  /** A target painted for the guns. */
  paintPlaced: 4,
  /** A jam laid on a contact. */
  jamLaid: 3,
  /** A sensor sweep run. */
  sweepRun: 2,
  /** A course/jump plotted from the wheel. */
  jumpPlotted: 4,
} as const;

export type LogisticsXpSource = keyof typeof LOGISTICS_XP_SOURCES;

/** One hero's standing on the line. Absent record = never served. */
export interface LogisticsSkillRecord {
  xp: number;
}

/** The holder shape — structural, the pilot-skills pattern, widened
 *  with the aptitude holder (the bends read talent from the same
 *  state). */
export interface LogisticsSkillHolder extends AptitudeHolder {
  logisticsSkills?: Record<string, LogisticsSkillRecord>;
}

export function logisticsRecordOf(holder: LogisticsSkillHolder | null | undefined, heroId: string): LogisticsSkillRecord | null {
  const rec = holder?.logisticsSkills?.[heroId];
  if (!rec || typeof rec.xp !== "number" || !Number.isFinite(rec.xp)) return null;
  return rec;
}

/** The hero's logistics LEVEL (1..10). No record = L1 baseline. */
export function logisticsLevelOf(holder: LogisticsSkillHolder | null | undefined, heroId: string): number {
  const rec = logisticsRecordOf(holder, heroId);
  if (!rec) return 1;
  return levelFromXp(Math.max(0, rec.xp));
}

/** Get-or-create the hero's record (the writer's door). */
export function ensureLogisticsRecord(holder: LogisticsSkillHolder, heroId: string): LogisticsSkillRecord {
  if (!holder.logisticsSkills || typeof holder.logisticsSkills !== "object") holder.logisticsSkills = {};
  const cur = holder.logisticsSkills[heroId];
  if (!cur || typeof cur.xp !== "number" || !Number.isFinite(cur.xp)) {
    holder.logisticsSkills[heroId] = { xp: 0 };
  }
  return holder.logisticsSkills[heroId];
}

/** Award logistics XP for a wheel deed. Returns the new standing. */
export function awardLogisticsXp(
  holder: LogisticsSkillHolder,
  heroId: string,
  source: LogisticsXpSource,
  times = 1,
): { xp: number; level: number; leveledUp: boolean } {
  const rec = ensureLogisticsRecord(holder, heroId);
  const before = levelFromXp(Math.max(0, rec.xp));
  rec.xp = Math.max(0, rec.xp) + LOGISTICS_XP_SOURCES[source] * Math.max(0, Math.floor(times));
  const level = levelFromXp(rec.xp);
  return { xp: rec.xp, level, leveledUp: level > before };
}

/** The hero's progress on the line, off the shared curve. */
export function logisticsProgressOf(
  holder: LogisticsSkillHolder | null | undefined,
  heroId: string,
): { xp: number; level: number; nextLevelAt: number | null; toNext: number | null } {
  const rec = logisticsRecordOf(holder, heroId);
  const xp = rec ? Math.max(0, rec.xp) : 0;
  const level = logisticsLevelOf(holder, heroId);
  const nextLevelAt = level >= LOGISTICS_MAX_LEVEL ? null : xpForLevel(level + 1);
  return { xp, level, nextLevelAt, toNext: nextLevelAt === null ? null : Math.max(0, nextLevelAt - xp) };
}

// ---- the bends: the one read the wheel's verbs consume ----------------------

export interface LogisticsBends {
  /** The officer whose bends these are (null = the empty seat). */
  heroId: string | null;
  level: number;
  /** His aptitude multiplier for the logistics seat (1.00 plain). */
  aptitude: number;
  /** Paint lifetime multiplier (base duration × this). */
  paintDurationMul: number;
  /** Paint reach multiplier (base reach × this). */
  paintRangeMul: number;
  /** Jam lifetime multiplier (base duration × this). */
  jamDurationMul: number;
}

const clampLevel = (level: number): number => Math.max(1, Math.min(LOGISTICS_MAX_LEVEL, Math.floor(level) || 1));

/** THE ONE LOGISTICS READ: the seated officer's bends, level first
 *  and aptitude on top (bendGain — the gain over the plain number
 *  deepens; the plain number never shrinks). An empty seat (or a
 *  hero with no record) reads the neutral L1 bends: every mul
 *  exactly 1. */
export function logisticsBendsOf(holder: LogisticsSkillHolder | null | undefined, heroId: string | null | undefined): LogisticsBends {
  if (!holder || !heroId) {
    return { heroId: null, level: 1, aptitude: 1, paintDurationMul: 1, paintRangeMul: 1, jamDurationMul: 1 };
  }
  const level = logisticsLevelOf(holder, heroId);
  const apt = aptitudeMul(holder, heroId, "logistics");
  const l = clampLevel(level);
  return {
    heroId,
    level,
    aptitude: apt,
    paintDurationMul: bendGain(1 + LOGISTICS_PAINT_PER_LEVEL * (l - 1), apt),
    paintRangeMul: bendGain(1 + LOGISTICS_REACH_PER_LEVEL * (l - 1), apt),
    jamDurationMul: bendGain(1 + LOGISTICS_JAM_PER_LEVEL * (l - 1), apt),
  };
}
