// ============================================================================
// KILL RANKS — growth by hero kills (design/heroes-design-brief.md §4.1,
// RULED by the owner Oct 27 2026; build ordered Nov 3 2026: "Put the kill
// ranks in and build.")
//
// The owner's words, in substance: "For every hero that you down, that you
// kill, your hero gets a rank — a 2.5% bonus to his attributes. Every kill
// you get the two point five percent — that's massive. That turns a killer
// into a brain surgeon in the end."
//
// THE RULE: for every enemy PLAYER hero a player's hero downs in battle ON
// THE BEACHHEAD, the killing hero gains a rank — a permanent +2.5% bonus
// to his attributes (power, guard, craft, presence). It rides BESIDE the
// Leader spine, not inside it: levels stay as they are; this is a separate
// permanent multiplier earned only by hero kills. It is the growth engine
// of the Bounty Hunter Master Path (design/master-paths.md).
//
// THE FOUR RULINGS (owner, Oct 27 2026 — enforced in recordHeroDowned):
//   1. PvP ONLY. Chorus hero-tier kills pay nothing — the rank comes off
//      another commander's hero, never off the Chorus.
//   2. CAP: NONE for now — deferred deliberately, to be judged from live
//      play on the day a hero grows to the point other players avoid him
//      at all costs. There is deliberately no ceiling const in this file.
//   3. LOCATION LOCK — the beachhead only. Colony raids, private or
//      arranged battles, arena runs, and every other venue pay nothing.
//      The lock is anti-farm: the beachhead is public, witnessed, and
//      interruptible.
//   4. PAIR-ONCE: a given killer–victim hero pair pays exactly once,
//      ever. The same killer downing the same hero again gets nothing; a
//      DIFFERENT killer downing that hero still gets paid — it is his
//      first time against that victim. The pair record persists
//      permanently, like the ranks themselves.
//
// SOUL-GROWTH: no season turn takes a rank (rolloverSeason never touches
// the hero roster — asserted by test), losing a battle never removes one,
// and losing the hero's GEAR in the Fall never removes one (growth is
// soul; the no-nerf standing law). The fallen hero himself is returned
// home by the wound/fall layer — that is the victim's side's business
// (design/fallen-hero-recovery.md); this module only writes the KILLER's
// side of the ledger, into the killer's own save.
//
// OPEN PENCIL (§4.1 item 5 — the owner's red pen, NOT invented here):
// downing-blow credit vs assists is UNRULED. This build credits the
// DOWNING BLOW only — recordHeroDowned is called with the one hero who
// landed it. Recorded in the build checkpoint for the owner's later
// ruling; if he rules assists in, the grant seam is where they land.
//
// THE GRANT SEAM: recordHeroDowned is an engine-internal entry point in
// the hero-earn discipline (cf. noteWarEvent): the beachhead judge calls
// it at the moment it witnesses one player hero downing another. It is
// deliberately NOT a client-callable API function — a rank claim cannot
// be server-verified against a client-reported down, and no client path
// may mint soul-growth. (At this build, no live judge produces
// player-hero downs yet — beachhead forces are troop-based and the
// bunker heroId hook still waits; the seam is first-class so the first
// hero-carrying beachhead fight wires into a finished system. Field-
// logged with a SUGGESTED CHANGE at build time.)
//
// THE APPLICATION SEAM: the bonus is a property of the HERO, not a
// battle fold — snapshotHero (prologue/act1-battle.ts, the one
// HeroUnit → BattleHeroSnapshot flatten) reads effectiveHeroAttributes,
// so every snapshot built from a unit carries the hero's true attributes
// into heroUnitPower and every other combat reader. Server fns that
// accept hero identities rebuild snapshots through that flatten
// (resolveArenaHeroes is the standing template: the client's hero list
// is names only, attributes rebuild from the colony's own records) —
// there is deliberately no second fold at the API restamp sites, so a
// re-stamp can never double-apply the bonus.
//
// Pure module: deterministic, no Math.random, no DOM. State lives on the
// hero record itself (HeroUnit.killRanks / killRankPairs — hero-xp.ts),
// so ranks and pair records persist with the save and cross seasons with
// the roster, exactly like escort seasoning.
// ============================================================================

import type { HeroAttributes } from "./heroes-data";
import type { HeroUnit } from "./hero-xp";
import type { GameState } from "./types";

// ============================================================================
// §1 CONFIG — the one ruled number. There is NO cap const (ruling 2).
// ============================================================================

export const KILL_RANKS_CONFIG = {
  /** Permanent attribute bonus per rank: +2.5% (owner's number, §4.1). */
  bonusPerRank: 0.025,
} as const;

// ============================================================================
// §2 READS — count, bonus, multiplier, effective attributes.
// ============================================================================

/** How many kill ranks this hero carries. Absent field = 0 (legacy saves). */
export function killRankCount(hero: Pick<HeroUnit, "killRanks">): number {
  const n = hero.killRanks;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** The hero's total kill-rank bonus as a percentage number (2 ranks = 5). */
export function killRankBonusPct(hero: Pick<HeroUnit, "killRanks">): number {
  return killRankCount(hero) * (KILL_RANKS_CONFIG.bonusPerRank * 100);
}

/** The multiplier the bonus applies to the hero's attributes (1 = none). */
export function killRankMultiplier(hero: Pick<HeroUnit, "killRanks">): number {
  return 1 + killRankCount(hero) * KILL_RANKS_CONFIG.bonusPerRank;
}

/** The hero's attributes WITH the kill-rank bonus folded in — the values
 *  combat reads. Stacking is additive per rank (10 ranks = ×1.25 on every
 *  axis), per §4.1: "A hero who has downed ten enemy heroes carries +25%;
 *  one who has downed forty carries +100%." */
export function effectiveHeroAttributes(
  hero: Pick<HeroUnit, "killRanks" | "attributes">,
): HeroAttributes {
  const m = killRankMultiplier(hero);
  const a = hero.attributes;
  if (m === 1) return { power: a.power, guard: a.guard, craft: a.craft, presence: a.presence };
  const scale = (n: number) => Math.round(n * m * 1000) / 1000;
  return {
    power: scale(a.power),
    guard: scale(a.guard),
    craft: scale(a.craft),
    presence: scale(a.presence),
  };
}

// ============================================================================
// §3 THE PAIR LEDGER — pair-once, ever (ruling 4).
// ============================================================================

/** The permanent key of one killer–victim pair, as recorded on the
 *  KILLER hero's record: the victim's colony + the victim's hero. The
 *  victim colony is part of the key because hero ids are per-catalog —
 *  every commander can field a hero of the same name; the pair is with
 *  THAT commander's hero, not the catalog entry. */
export function killRankPairKey(victimColonyId: string, victimHeroId: string): string {
  return `${victimColonyId}:${victimHeroId}`;
}

/** Has this hero already been paid for downing that victim? */
export function killRankPairPaid(
  hero: Pick<HeroUnit, "killRankPairs">,
  victimColonyId: string,
  victimHeroId: string,
): boolean {
  return (hero.killRankPairs ?? []).includes(killRankPairKey(victimColonyId, victimHeroId));
}

// ============================================================================
// §4 THE GRANT — recordHeroDowned, the beachhead judge's seam.
// ============================================================================

/** Where a down happened, for the location lock. Only "beachhead" pays. */
export type KillRankVenue = "beachhead" | "raid" | "arena" | "arranged" | "other";

/** The witnessed fact of a hero going down, as the judge reports it.
 *  `killerHeroId` is the hero who landed the DOWNING BLOW (the standing
 *  pencil — see the header). The victim fields identify whose hero fell
 *  and what kind of hero it was. */
export interface HeroDownFact {
  killerHeroId: string;
  victimHeroId: string;
  /** The colony that owns the victim hero (a gameId / colony id). */
  victimColonyId: string;
  /** "player" = another commander's hero; "chorus" = a Chorus hero-tier
   *  unit (pays nothing — ruling 1). */
  victimKind: "player" | "chorus";
  venue: KillRankVenue;
}

export type RecordHeroDownedResult =
  | { granted: true; ranks: number; bonusPct: number }
  | { granted: false; reason: string };

/** The roster record a hero id resolves to for rank READS — the LIVE
 *  earned record wins an id collision (the Heroes Hall's own rule), the
 *  prologue's sealed record is the fallback. */
export function rosterHeroForRanks(state: GameState, heroId: string): HeroUnit | null {
  const live = (state.earnedHeroes ?? []).find((h) => h.id === heroId);
  if (live) return live;
  const sealed = (state.prologue?.heroes ?? []).find((h) => h.id === heroId);
  return sealed ?? null;
}

/**
 * Record a witnessed hero down and pay the rank if the rulings allow.
 * Mutates the KILLER's save (the caller's state): the killing hero's
 * `killRanks` +1 and the pair key appended to his `killRankPairs`.
 * Refusals mutate nothing and say why, in the house style.
 *
 * `ownColonyId` is the colony that owns `state` (the killer's colony) —
 * a rank comes off ANOTHER commander's hero, so a victim from the same
 * colony can never pay.
 */
export function recordHeroDowned(
  state: GameState,
  ownColonyId: string,
  fact: HeroDownFact,
): RecordHeroDownedResult {
  // Ruling 3 — the location lock: the beachhead only.
  if (fact.venue !== "beachhead") {
    return { granted: false, reason: "Kill ranks are earned only on the beachhead — every other venue pays nothing (§4.1 location lock)." };
  }
  // Ruling 1 — PvP only: Chorus hero-tier kills pay nothing.
  if (fact.victimKind !== "player") {
    return { granted: false, reason: "Chorus kills pay no kill rank — the rank comes off another commander's hero (§4.1 PvP only)." };
  }
  // The victim must be another commander's hero.
  if (!fact.victimColonyId || fact.victimColonyId === ownColonyId) {
    return { granted: false, reason: "A kill rank comes off another commander's hero — never your own colony's." };
  }
  // The grant lands on the killer's LIVE roster record (the standing
  // instance the Hall shows and battles commit). A hero with no live
  // record is not in service to be sharpened.
  const killer = (state.earnedHeroes ?? []).find((h) => h.id === fact.killerHeroId);
  if (!killer) {
    return { granted: false, reason: "That hero is not in your live roster — there is no standing record to carry the rank." };
  }
  // Ruling 4 — pair-once: this pair has already paid, ever.
  if (killRankPairPaid(killer, fact.victimColonyId, fact.victimHeroId)) {
    return { granted: false, reason: "That pair has already paid its rank — a killer–victim pair pays exactly once, ever (§4.1 pair-once)." };
  }
  killer.killRanks = killRankCount(killer) + 1;
  killer.killRankPairs = [...(killer.killRankPairs ?? []), killRankPairKey(fact.victimColonyId, fact.victimHeroId)];
  return { granted: true, ranks: killer.killRanks, bonusPct: killRankBonusPct(killer) };
}
