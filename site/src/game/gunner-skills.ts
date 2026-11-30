// ============================================================================
// GUNNER SKILLS — the ship's gunner station line (owner, Nov 9 2026:
// the command ship carries a crew of stations — pilot, engineer,
// GUNNER, logistics officer — and "a gunner would be a good one").
//
// THE SHAPE: this line mirrors pilot-skills.ts exactly — a per-hero
// record on the colony state, the proven Leader spine for the level
// curve (leader-xp.ts — imported, never re-derived), XP event-
// sourced from the deed itself.
//
// WHAT THE LINE PAYS IN V1 — AND WHAT IT DOES NOT:
//   · THE XP SPLIT (owner, Nov 9 2026 ~20:38 EST): a ship kill's XP
//     pool DOUBLES and splits evenly between the seated pilot and
//     the seated gunner — "the gunner wouldn't be there without the
//     pilot." The gunner line's shipKill source below is that share:
//     same 8 the pilot's line pays, because the doubled pool (16)
//     halves back to a full share each. applyGunnerKillShare is the
//     judge: it pays ONLY when both stations stand manned by heroes
//     (the fit record is the truth), and only off a pilot award that
//     already landed — the split rides the pilot gate, never beside
//     it.
//   · NO DAMAGE BEND IN V1 (owner, Nov 9 2026 ~20:40 EST): gunnery
//     STAYS on the pilot line — "I've got gunnery if I'm in the
//     command [seat]." The gunner line mints NO multiplier here; the
//     station's standing and the split are its v1 pay. A future
//     gunner bend (a rate-of-fire or lock term) is the owner's
//     pencil, named in the crew checkpoint — not built silently.
//   · THE BUGGY'S GUNNER (owner, Nov 26 2026): the same line serves
//     the buggy's gunner seat — applyBuggyGunnerKillShare at the
//     foot of this file judges his share of the cage gun's kills on
//     the identical doubled-pool law, seats { driverId, gunnerId }.
//   · APTITUDE (the Aptitude Law): where a future percentage is paid
//     on this line, it rides stationAptitude(holder, hero, "gunner")
//     (game/station-aptitude.ts) — the one read.
//
// ALL EFFECT NUMBERS ARE PENCIL — named constants, owner's pen.
// ============================================================================

import { levelFromXp, MAX_LEVEL, xpForLevel } from "./leader-xp";

/** The line's ceiling — the Leader spine's cap, shared on purpose. */
export const GUNNER_MAX_LEVEL = MAX_LEVEL;

/** XP sources — the deed only (PENCIL amounts). */
export const GUNNER_XP_SOURCES = {
  /** A ground target killed by the ship's guns while this hero
   *  worked them — his half of the DOUBLED pool (the pilot's line
   *  pays the same 8: pool 16, split 8 / 8). */
  shipKill: 8,
  /** A target killed by the BUGGY's cage gun while this hero worked
   *  it (owner, Nov 26 2026 — the buggy gunner's share): the same
   *  doubled-pool shape as the ship's — the deed's pool doubles and
   *  halves back, a full share to the gunner, judged by
   *  applyBuggyGunnerKillShare below. */
  buggyKill: 8,
} as const;

export type GunnerXpSource = keyof typeof GUNNER_XP_SOURCES;

/** One hero's standing on the line. Absent record = never gunned. */
export interface GunnerSkillRecord {
  xp: number;
}

/** The holder shape — structural, the pilot-skills pattern. */
export interface GunnerSkillHolder {
  gunnerSkills?: Record<string, GunnerSkillRecord>;
}

export function gunnerRecordOf(holder: GunnerSkillHolder | null | undefined, heroId: string): GunnerSkillRecord | null {
  const rec = holder?.gunnerSkills?.[heroId];
  if (!rec || typeof rec.xp !== "number" || !Number.isFinite(rec.xp)) return null;
  return rec;
}

/** The hero's gunner LEVEL (1..10). No record = L1 baseline. */
export function gunnerLevelOf(holder: GunnerSkillHolder | null | undefined, heroId: string): number {
  const rec = gunnerRecordOf(holder, heroId);
  if (!rec) return 1;
  return levelFromXp(Math.max(0, rec.xp));
}

/** Get-or-create the hero's record (the writer's door). */
export function ensureGunnerRecord(holder: GunnerSkillHolder, heroId: string): GunnerSkillRecord {
  if (!holder.gunnerSkills || typeof holder.gunnerSkills !== "object") holder.gunnerSkills = {};
  const cur = holder.gunnerSkills[heroId];
  if (!cur || typeof cur.xp !== "number" || !Number.isFinite(cur.xp)) {
    holder.gunnerSkills[heroId] = { xp: 0 };
  }
  return holder.gunnerSkills[heroId];
}

/** Award gunner XP for a gunnery deed. Returns the new standing. */
export function awardGunnerXp(
  holder: GunnerSkillHolder,
  heroId: string,
  source: GunnerXpSource,
  times = 1,
): { xp: number; level: number; leveledUp: boolean } {
  const rec = ensureGunnerRecord(holder, heroId);
  const before = levelFromXp(Math.max(0, rec.xp));
  rec.xp = Math.max(0, rec.xp) + GUNNER_XP_SOURCES[source] * Math.max(0, Math.floor(times));
  const level = levelFromXp(rec.xp);
  return { xp: rec.xp, level, leveledUp: level > before };
}

/** The hero's progress on the line, read off the SAME curve as
 *  every crew line (leader-xp's xpForLevel). */
export function gunnerProgressOf(
  holder: GunnerSkillHolder | null | undefined,
  heroId: string,
): { xp: number; level: number; nextLevelAt: number | null; toNext: number | null } {
  const rec = gunnerRecordOf(holder, heroId);
  const xp = rec ? Math.max(0, rec.xp) : 0;
  const level = gunnerLevelOf(holder, heroId);
  const nextLevelAt = level >= GUNNER_MAX_LEVEL ? null : xpForLevel(level + 1);
  return { xp, level, nextLevelAt, toNext: nextLevelAt === null ? null : Math.max(0, nextLevelAt - xp) };
}

// ---- the XP split gate -------------------------------------------------------

/** Per-flush cap on the gunner's shared kills — the pilot gate's own
 *  anti-forgery bound for shipKill (PILOT_XP_CALL_CAPS), mirrored:
 *  the split can never mint more than the pilot's gate would pay. */
export const GUNNER_KILL_SHARE_CAP = 40;

/** The stations half of the split's truth: who sits where. Read off
 *  the ship fit by the caller (api.ts passes the fit's own ids) so
 *  this judge stays a pure function of seats + deeds. */
export interface ShipSeatIds {
  pilotId: string | null;
  gunnerId: string | null;
}

/**
 * THE SPLIT, JUDGED (owner, Nov 9 2026 ~20:38 EST): off a batch of
 * pilot awards that has ALREADY landed through the pilot gate, pay
 * the seated gunner his half of every shipKill — the doubled pool's
 * other share. The law's edges:
 *   · both stations manned by HEROES, or no doubling: pilot alone
 *     keeps today's single share and this pays nothing;
 *   · the gunner must be a different man than the pilot (one hero,
 *     one station — a doubled seat is a fiction, not a crew);
 *   · flight minutes and touchdowns are the PILOT'S ALONE — they
 *     never reach this judge's table;
 *   · the count clamps to the same per-call cap the pilot gate
 *     enforces, so the split cannot out-mint its own deed.
 * Returns what was paid (0 when the law pays nothing).
 */
export function applyGunnerKillShare(
  holder: GunnerSkillHolder,
  seats: ShipSeatIds,
  pilotAwards: readonly { source: string; times: number }[],
): { paid: number; xp?: number; level?: number; leveledUp?: boolean } {
  const { pilotId, gunnerId } = seats;
  if (!pilotId || !gunnerId || gunnerId === pilotId) return { paid: 0 };
  let kills = 0;
  for (const a of pilotAwards) {
    if (a.source !== "shipKill") continue;
    kills += Math.max(0, Math.floor(a.times) || 0);
  }
  kills = Math.min(kills, GUNNER_KILL_SHARE_CAP);
  if (kills <= 0) return { paid: 0 };
  const res = awardGunnerXp(holder, gunnerId, "shipKill", kills);
  return { paid: kills, xp: res.xp, level: res.level, leveledUp: res.leveledUp };
}

// ---- the buggy gunner's share (owner, Nov 26 2026) ---------------------------

/** The buggy seats half of the share's truth: who drives, who guns.
 *  Read off the buggy fit by the caller (the fit record is the
 *  truth), so this judge stays a pure function of seats + deeds —
 *  the ship judge's shape, one deck down. */
export interface BuggySeatIds {
  driverId: string | null;
  gunnerId: string | null;
}

/**
 * THE BUGGY SPLIT, JUDGED (owner, Nov 26 2026): the buggy's gunner
 * stands beside the driver the way the ship's gunner stands beside
 * the pilot — a kill the cage gun judges pays the seated gunner his
 * share of the doubled pool. The law's edges mirror the ship's:
 *   · both seats manned by HEROES, or no doubling: a driver alone
 *     keeps the deed whole and this pays nothing;
 *   · the gunner must be a different man than the driver (one hero,
 *     one seat aboard the buggy — vehicle-loadouts judges it at the
 *     seat verbs, and this judge refuses the fiction too);
 *   · the count clamps to the same per-call cap as the ship's
 *     share, so the split cannot out-mint its own deed.
 * The caller is the ground-kill award flush, when it lands: it
 * passes { source: "buggyKill", times } awards it has ALREADY
 * landed for the driver, with the seats read off the server's own
 * fit record — exactly as awardPilotXpFn calls the ship judge.
 * Returns what was paid (0 when the law pays nothing).
 */
export function applyBuggyGunnerKillShare(
  holder: GunnerSkillHolder,
  seats: BuggySeatIds,
  driverAwards: readonly { source: string; times: number }[],
): { paid: number; xp?: number; level?: number; leveledUp?: boolean } {
  const { driverId, gunnerId } = seats;
  if (!driverId || !gunnerId || gunnerId === driverId) return { paid: 0 };
  let kills = 0;
  for (const a of driverAwards) {
    if (a.source !== "buggyKill") continue;
    kills += Math.max(0, Math.floor(a.times) || 0);
  }
  kills = Math.min(kills, GUNNER_KILL_SHARE_CAP);
  if (kills <= 0) return { paid: 0 };
  const res = awardGunnerXp(holder, gunnerId, "buggyKill", kills);
  return { paid: kills, xp: res.xp, level: res.level, leveledUp: res.leveledUp };
}
