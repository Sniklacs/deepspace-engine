// ============================================================================
// SERVER INFORMATION PAGE — the pure read (owner, Nov 26 2026).
//
// Hans struck the returning-login shape: log in → the server planet pick →
// tap a planet → THIS page → the ENTER door. No "claim a colony" anywhere
// on the returning path — a founder coming back is entering his world,
// not claiming anything.
//
// WHAT THE PAGE MAY SAY (owner law, Nov 26 2026):
//   · PUBLIC lines: the world's name + race, its Oracle (face + name),
//     days online, the one-word stability, whether it is TAKING PLAYERS,
//     its reverb, the season + day clock, the viewer's ping, and its war
//     (raids standing against it are public diplomatic fact).
//   · PERSONAL lines: the viewer's own Oracle standing (the race-pick
//     crew's live read — favor, level, owed to Trusted, contribution) and,
//     on his HOME world's page only, his own colonies + sub-colonies.
//     One account = one race: a player holds no colonies on other worlds,
//     so the colonies block stands on the home page alone.
//   · NEVER, on this page or any public surface: total players, players
//     online, total colonies. Those are PROBE information — "you gotta
//     have a probe to get that information." This module never reads the
//     health payload's playerCount, and the page never renders it.
//
// DATA TRUTHS (named, not invented):
//   · Days online derives from the health payload's `worldSince` — the
//     world's first account creation (MIN(accounts.created_at), served by
//     vercel-entry.ts). NO launch stamp exists in config or data; the
//     first colonist's arrival is the truest "online since" the record
//     holds. Payloads from older builds carry no worldSince — the page
//     then shows no days line at all, never a guessed number.
//   · The stability word derives ONLY from the live health read:
//     up/fresh/open/peaceful → excellent; up/fresh but closed or under
//     attack → stable; up but the read is last-known (stale) → good;
//     down → down.
//   · War reads the payload's war block (attackers + raids + next
//     landing). Declared-war / treaty-pact aggregates per WORLD do not
//     exist in the game's data — diplomacy books are per-commander, held
//     in private saves — so the page states the live war truth and
//     nothing more. (Gap named in SERVER-INFO-CHECKPOINT.md.)
// ============================================================================

import type { KnownServer } from "./servers";
import { WORLD_CONFIG } from "./world-config";
import { ORACLES, type OracleDef } from "./oracles";
import { currentSeason, type Season } from "./seasons";
import { gameDayStartMs, utcDayKey } from "./monetization";
import type { ServerHealthPayload } from "./portal-health";
import type { RaceStanding, UnboundStanding } from "./race-pick";

/** The one-word stability of a world (owner: "good stable excellent"). */
export type WorldStability = "excellent" | "stable" | "good" | "down";

/**
 * Derive the stability word from a health read — nothing else.
 * `fresh` is the portal reducer's word: a payload confirmed this beat.
 * A stale read is a world believed up but not just proven — "good",
 * never dressed as "excellent" (the portal honesty rule).
 */
export function deriveStability(args: {
  status: "up" | "down";
  fresh: boolean;
  accepting?: boolean;
  war?: ServerHealthPayload["war"];
}): WorldStability {
  if (args.status === "down") return "down";
  if (!args.fresh) return "good";
  const underAttack = !!args.war && args.war.raids > 0;
  if (args.accepting === false || underAttack) return "stable";
  return "excellent";
}

/** Whole days a world has been online, from its first account. Null when
 *  the payload carries no worldSince (older builds) — the page shows no
 *  days line rather than a guess. */
export function daysOnline(worldSince: number | undefined, now: number): number | null {
  if (typeof worldSince !== "number" || !Number.isFinite(worldSince) || worldSince <= 0) return null;
  const days = Math.floor((now - worldSince) / 86_400_000);
  return days < 0 ? 0 : days;
}

/** The instant the current game day turns over (the day clock's edge).
 *  The game day resets at GAME_DAY_RESET_UTC_HOUR (10:00 UTC — 05:00 EST
 *  / 06:00 EDT); the next edge is today's start + 24h. */
export function nextDayTurnoverMs(now: number): number {
  return gameDayStartMs(utcDayKey(now)) + 86_400_000;
}

/** The season clock line — one clock for every world (seasons.ts is pure
 *  time math; every server agrees). */
export function seasonClock(now: number): Season {
  return currentSeason(now);
}

/** The Oracle who watches a world: the Oracle of the world's own race. */
export function oracleForServer(server: KnownServer): OracleDef | undefined {
  return ORACLES.find((o) => o.race === server.raceId);
}

/** Is this server the world THIS deployment is? (The player's home world
 *  when he stands on his own deployment — his colonies live here.) */
export function isHomeServer(server: KnownServer): boolean {
  return server.id === WORLD_CONFIG.worldId;
}

/** The viewer's standing with one race's Oracle, from the race-pick
 *  crew's live standing read. Undefined when the race stands nowhere in
 *  the book (cannot happen for the six — kept honest anyway). */
export function standingForRace(
  standing: UnboundStanding,
  race: KnownServer["raceId"],
): RaceStanding | undefined {
  return standing.races.find((r) => r.race === race);
}

/** World names for a war block's attacker ids (ids are KnownServer ids). */
export function attackerNames(war: ServerHealthPayload["war"], servers: KnownServer[]): string[] {
  if (!war) return [];
  return war.attackers.map((id) => servers.find((s) => s.id === id)?.name ?? id);
}
