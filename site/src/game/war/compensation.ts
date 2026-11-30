// ============================================================================
// BATTLE / LOSS COMPENSATION (owner Nov 26 2026) — the comeback road's
// cashier. A player who loses REAL troops in a real judged fight is
// compensated through ONE of three doors (Hans's strikes, Nov 26 2026,
// ~14:46–14:51 EST — the doors are separate named judges and their
// ledger lines never blur):
//
//   1. MISMATCH — any fight. The losing side was crushed one-sidedly:
//      the winner's committed strength was at least
//      COMPENSATION_MISMATCH_RATIO × the loser's, and the loser was
//      wiped (lost at least COMPENSATION_WIPE_FRAC of what it
//      committed). Weak side only — the strong side never draws here.
//   2. WAR THEATER — cross-server wars and beachhead wars. BOTH sides
//      are compensated for their own real losses, fair fight or not.
//   3. COLONY DEFENSE — a raid/rally on a player's colony where the
//      DEFENDER had everything at risk (committed at least
//      COMPENSATION_DEFENSE_AT_RISK_FRAC of his total strength) and
//      was wiped. Defender only: a raid you launch is your own risk
//      under this door (door 1 may still catch a weak attacker).
//
// THE ARENA IS SHUT OUT (owner Nov 26 2026, ~15:02 EST): an arena
// bout — stakes bouts with real billed losses included — never pays
// through any door. The gate stands at the battle judge's entry.
//
// One colony draws at most ONE package per fight (doors read in the
// order war → defense → mismatch; the award math is the same through
// every door, the ledger line names the door that paid). The judge is
// pure state advance — it runs inside the battle's own resolve path,
// offline, exactly like the reinforcement bin's judge — and it keys on
// JUDGED casualties of record, never on claims. Idempotent: the
// battle's public `compensation` ledger + the state package book mean
// a fight can never pay twice.
//
// The award is a CLAIMABLE PACKAGE IN THE MAIL (reports live in the
// mail): the letter states the battle, the losses, and the
// compensation; the claim door credits the real balances. The numbers
// are PENCILS (see COMPENSATION-CHECKPOINT.md): a fraction well under
// replacement cost — replacing a lost troop costs the muster's own
// 4 supplies, compensation returns 1 — plus a codices line, both
// bounded by per-day caps, so throwing a fight against a stronger
// friend costs the thrower more than it returns, by construction.
// ============================================================================

import type { GameState } from "../types";
import type { Battle, BattleSide, CompensationDoor, RosterCommitSegment } from "./war-types";
import { TROOPS_CONFIG, rosterCount, supplyWeight } from "./troops";
import { ensureReinforcementBin } from "./reinforcement-bin";
import { sendMail } from "../mailbox";
import { xpDayKey } from "../leader-xp";
import { WORLD_CONFIG_PUBLIC } from "../world-config";

// ---- PENCILS (Hans's red pen — COMPENSATION-CHECKPOINT.md) -----------------

/** Door 1: winner's committed strength over the loser's by at least this. */
export const COMPENSATION_MISMATCH_RATIO = 2;
/** A wipe, not a scratch: the judged side lost at least this fraction
 *  of what it committed. Doors 1 and 3 both read it. */
export const COMPENSATION_WIPE_FRAC = 0.5;
/** Door 3: the defender's committed force was at least this fraction
 *  of his total strength — "effectively his whole at-risk force". */
export const COMPENSATION_DEFENSE_AT_RISK_FRAC = 0.75;
/** The award: this fraction of the lost troops' muster value, paid in
 *  supplies. Well under replacement cost — anti-farm by construction. */
export const COMPENSATION_FRACTION = 0.25;
/** Plus one codex per this many troops lost. */
export const COMPENSATION_TROOPS_PER_CODEX = 10;
/** Per-colony daily caps (game day, xpDayKey). */
export const COMPENSATION_DAILY_SUPPLIES_CAP = 200;
export const COMPENSATION_DAILY_CODICES_CAP = 20;
/** Below this many real losses no letter is sent — a scratch. */
export const COMPENSATION_MIN_LOSSES = 5;

/** The muster value of one lost troop-equivalent, in supplies — the
 *  game's own faucet price (TROOPS_CONFIG.musterCostPerWeight). */
export const COMPENSATION_TROOP_VALUE_SUPPLIES = TROOPS_CONFIG.musterCostPerWeight;

// ---- RECORDS -----------------------------------------------------------------

export interface CompensationPackage {
  id: string;
  /** The fight's own id (battle id / raid id / beachhead assault key). */
  fightId: string;
  /** Where the fight stood, in the game's own words (zone / target). */
  fightLabel: string;
  door: CompensationDoor;
  colonyId: string;
  /** Real judged troops this colony lost in the fight. */
  losses: number;
  supplies: number;
  codices: number;
  createdAt: number;
  claimedAt?: number;
}

export interface CompensationState {
  packages: CompensationPackage[];
  /** Per-day paid totals — the caps' book. */
  daily: { day: string; supplies: number; codices: number };
}

export function sanitizeCompensationState(x: unknown): CompensationState {
  const out: CompensationState = { packages: [], daily: { day: "", supplies: 0, codices: 0 } };
  if (!x || typeof x !== "object") return out;
  const s = x as Partial<CompensationState>;
  if (Array.isArray(s.packages)) {
    for (const p of s.packages) {
      if (!p || typeof p !== "object") continue;
      const pkg = p as Partial<CompensationPackage>;
      if (typeof pkg.id !== "string" || typeof pkg.fightId !== "string") continue;
      if (pkg.door !== "mismatch" && pkg.door !== "war" && pkg.door !== "defense") continue;
      out.packages.push({
        id: pkg.id,
        fightId: pkg.fightId,
        fightLabel: typeof pkg.fightLabel === "string" ? pkg.fightLabel : pkg.fightId,
        door: pkg.door,
        colonyId: typeof pkg.colonyId === "string" ? pkg.colonyId : "",
        losses: Math.max(0, Math.floor(pkg.losses ?? 0)),
        supplies: Math.max(0, Math.floor(pkg.supplies ?? 0)),
        codices: Math.max(0, Math.floor(pkg.codices ?? 0)),
        createdAt: typeof pkg.createdAt === "number" ? pkg.createdAt : 0,
        ...(typeof pkg.claimedAt === "number" ? { claimedAt: pkg.claimedAt } : {}),
      });
    }
  }
  if (s.daily && typeof s.daily === "object") {
    out.daily = {
      day: typeof s.daily.day === "string" ? s.daily.day : "",
      supplies: Math.max(0, Math.floor(s.daily.supplies ?? 0)),
      codices: Math.max(0, Math.floor(s.daily.codices ?? 0)),
    };
  }
  return out;
}

export function ensureCompensation(state: GameState): CompensationState {
  const clean = sanitizeCompensationState(state.compensation);
  state.compensation = clean;
  return clean;
}

// ---- THE AWARD ---------------------------------------------------------------

/** The raw award for a judged loss, before the daily caps. */
export function compensationAwardFor(losses: number): { supplies: number; codices: number } {
  const n = Math.max(0, Math.floor(losses));
  return {
    supplies: Math.floor(n * COMPENSATION_TROOP_VALUE_SUPPLIES * COMPENSATION_FRACTION),
    codices: Math.floor(n / COMPENSATION_TROOPS_PER_CODEX),
  };
}

/**
 * Grant a package: idempotent per (fight, colony), daily-capped, and
 * delivered as a claimable letter in the mail. Returns the package, or
 * null when nothing is owed (below the loss floor, or the day's caps
 * are spent). The caller stamps its own ledger line from the return.
 */
export function grantCompensation(
  state: GameState,
  args: {
    fightId: string;
    fightLabel: string;
    door: CompensationDoor;
    colonyId: string;
    colonyName: string;
    losses: number;
    now: number;
  },
): CompensationPackage | null {
  const losses = Math.max(0, Math.floor(args.losses));
  if (losses < COMPENSATION_MIN_LOSSES) return null;
  const book = ensureCompensation(state);
  if (book.packages.some((p) => p.fightId === args.fightId && p.colonyId === args.colonyId)) return null;
  const day = xpDayKey(args.now);
  if (book.daily.day !== day) book.daily = { day, supplies: 0, codices: 0 };
  const raw = compensationAwardFor(losses);
  const supplies = Math.min(raw.supplies, Math.max(0, COMPENSATION_DAILY_SUPPLIES_CAP - book.daily.supplies));
  const codices = Math.min(raw.codices, Math.max(0, COMPENSATION_DAILY_CODICES_CAP - book.daily.codices));
  if (supplies <= 0 && codices <= 0) return null;
  const pkg: CompensationPackage = {
    id: `comp-${args.fightId}-${args.colonyId}`,
    fightId: args.fightId,
    fightLabel: args.fightLabel,
    door: args.door,
    colonyId: args.colonyId,
    losses,
    supplies,
    codices,
    createdAt: args.now,
  };
  book.packages.push(pkg);
  book.daily.supplies += supplies;
  book.daily.codices += codices;
  const doorLine =
    args.door === "mismatch"
      ? "The fight was one-sided — your force was crushed by a far stronger side."
      : args.door === "war"
        ? "The fight was a war battle — every side's real losses are answered."
        : "Your colony stood with everything at risk and was wiped — the defense is answered.";
  sendMail(state, {
    from: "system",
    subject: `🛡️ Compensation: ${args.fightLabel}`,
    body:
      `${doorLine}\n\n` +
      `At ${args.fightLabel}, your colony lost ${losses} troops. ` +
      `Compensation: ${supplies} supplies${codices > 0 ? ` and ${codices} codices` : ""}. ` +
      `Claim it here — it credits your stores the moment you do.`,
    category: "battle",
    sentAt: args.now,
    compensationPackageId: pkg.id,
  });
  return pkg;
}

/** The claim door: credit the package's real balances, once. */
export function claimCompensation(
  state: GameState,
  packageId: string,
  now: number,
): { ok: boolean; error?: string; supplies?: number; codices?: number } {
  const book = ensureCompensation(state);
  const pkg = book.packages.find((p) => p.id === packageId);
  if (!pkg) return { ok: false, error: "No such compensation package." };
  if (pkg.claimedAt != null) return { ok: false, error: "That compensation was already claimed." };
  pkg.claimedAt = now;
  const resources = state.resources as unknown as Record<string, number>;
  resources.supplies = (resources.supplies ?? 0) + pkg.supplies;
  resources.codices = (resources.codices ?? 0) + pkg.codices;
  return { ok: true, supplies: pkg.supplies, codices: pkg.codices };
}

// ---- THE PURE JUDGES -----------------------------------------------------------

/** Door 1's read: a one-sided wipe of the losing side. */
export function mismatchRead(
  winnerStrength: number,
  loserStrength: number,
  loserLosses: number,
  loserCommitted: number,
): boolean {
  if (loserCommitted <= 0 || loserLosses <= 0) return false;
  if (winnerStrength < COMPENSATION_MISMATCH_RATIO * Math.max(1, loserStrength)) return false;
  return loserLosses >= COMPENSATION_WIPE_FRAC * loserCommitted;
}

/** Door 3's read: everything at risk, and wiped standing there. */
export function defenseRead(committed: number, totalStrength: number, losses: number): boolean {
  if (committed <= 0 || totalStrength <= 0 || losses <= 0) return false;
  if (committed < COMPENSATION_DEFENSE_AT_RISK_FRAC * totalStrength) return false;
  return losses >= COMPENSATION_WIPE_FRAC * committed;
}

// ---- SHARED READS ---------------------------------------------------------------

/** Segments of a battle side, normalized like roster-commit's
 *  segmentsFor (array, or the legacy single-object shape). Read locally
 *  so this module keeps no import chain into the maneuver layer. */
function segmentsOf(battle: Battle, side: BattleSide): RosterCommitSegment[] {
  const rc = battle.internal.rosterCommits?.[side];
  if (!rc) return [];
  if (Array.isArray(rc)) return rc;
  const old = rc as unknown as { home: RosterCommitSegment["home"]; weight: number };
  return [
    {
      id: `rc-legacy-${battle.id}-${side}`,
      kind: "initial",
      home: old.home,
      weight: old.weight,
      tollsPaid: 0,
      committedAt: battle.internal.committedAt,
    },
  ];
}

/** A colony's original committed weight on a side (initial + rally
 *  segments, weight + tollsPaid — the bin judge's own read of what was
 *  truly committed), and the side's total on the same basis. */
function committedShares(
  battle: Battle,
  side: BattleSide,
  colonyId: string,
): { mine: number; sideTotal: number } {
  const segs = segmentsOf(battle, side).filter((s) => s.kind === "initial" || s.kind === "rally");
  let mine = 0;
  let sideTotal = 0;
  for (const s of segs) {
    const w = s.weight + s.tollsPaid;
    sideTotal += w;
    if (s.colonyId === colonyId || (s.colonyId === undefined && battle[side].colonyId === colonyId)) mine += w;
  }
  return { mine, sideTotal };
}

/** This colony's total strength standing in its own save: the home
 *  roster, its live weights committed in active battles, and the
 *  reinforcement bin's staged + gathered pools. Door 3's denominator. */
export function colonyTotalStrength(state: GameState): number {
  const myId = state.gameId ?? "";
  let total = 0;
  const roster = state.troops?.home?.roster;
  if (roster) total += rosterCount(roster);
  if (Array.isArray(state.battles)) {
    for (const b of state.battles) {
      if (!b || b.status !== "active") continue;
      for (const side of ["attacker", "defender"] as BattleSide[]) {
        for (const s of segmentsOf(b, side)) {
          if (s.colonyId === myId || (s.colonyId === undefined && b[side].colonyId === myId)) total += s.weight;
        }
      }
    }
  }
  const bin = ensureReinforcementBin(state);
  for (const sq of bin.squads) total += sq.weight;
  for (const p of bin.gathered) total += (p.count || 0) * supplyWeight(p.type);
  return total;
}

/** War-theater provenance, proven from the records: the rally book
 *  (a beachhead muster, or a cross-world muster), or any segment homed
 *  at a forward base on a foreign server. */
export function isWarTheaterBattle(state: GameState, battle: Battle): boolean {
  const rallyId = battle.internal.rallyId;
  if (rallyId && state.rallies && typeof state.rallies === "object") {
    const rally = state.rallies[rallyId];
    if (rally?.muster) {
      if (rally.muster.kind === "beachhead") return true;
      if (rally.muster.crossWorld) return true;
    }
  }
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    for (const s of segmentsOf(battle, side)) {
      if (s.home.kind === "base" && s.home.serverId !== WORLD_CONFIG_PUBLIC.worldId) return true;
    }
  }
  return false;
}

// ---- THE BATTLE SETTLE (advanceBattles hook) -------------------------------------

/**
 * Judge THIS state's colony's losses in a resolved battle and grant
 * the package if a door opens. Called from advanceBattles right after
 * the resolve stamps land. Idempotent — the battle's public
 * `compensation` ledger is the book: a colony with a line there is
 * never judged twice. Returns packages granted (0 or 1).
 */
export function settleBattleCompensation(state: GameState, battle: Battle, now: number): number {
  if (battle.status === "active" || !battle.result) return 0;
  if (battle.bloodless) return 0; // no real losses were billed — nothing to answer
  // THE ARENA IS SHUT OUT (owner Nov 26 2026, ~15:02 EST): compensation
  // never pays there — an arena bout, stakes or not, produces no package
  // through ANY door. Gated here at the judge's entry, before any door
  // is read, so no door can leak it back in.
  if (battle.arena) return 0;
  const myId = state.gameId ?? "";
  if (!myId) return 0;
  if ((battle.compensation ?? []).some((c) => c.colonyId === myId)) return 0;

  // Which side is mine, and what did I really lose there? Segment
  // shares first (the bin judge's pro-rata walk over final casualties);
  // a segment-less side that is wholly mine reads whole.
  let mySide: BattleSide | null = null;
  let myLosses = 0;
  let myCommitted = 0;
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    const shares = committedShares(battle, side, myId);
    if (shares.mine > 0 && shares.sideTotal > 0) {
      mySide = side;
      myCommitted = shares.mine;
      myLosses = Math.floor(battle.casualties[side] * (shares.mine / shares.sideTotal));
      break;
    }
    if (segmentsOf(battle, side).length === 0 && battle[side].colonyId === myId) {
      mySide = side;
      myCommitted = battle.internal.startTroops?.[side] ?? battle[side].troops;
      myLosses = battle.casualties[side];
      break;
    }
  }
  if (!mySide || myLosses <= 0) return 0;

  // Fight-start strengths, like for like: the commit stamp when the
  // battle carries it, else segment committed weight, else live power.
  const startStrength = (side: BattleSide): number => {
    if (battle.internal.startPower) return battle.internal.startPower[side];
    const segs = segmentsOf(battle, side).filter((s) => s.kind === "initial" || s.kind === "rally");
    const w = segs.reduce((n, s) => n + s.weight + s.tollsPaid, 0);
    return w > 0 ? w : battle.forcePower[side];
  };
  const committedOf = (side: BattleSide): number => {
    if (battle.internal.startTroops) return battle.internal.startTroops[side];
    const shares = committedShares(battle, side, battle[side].colonyId);
    return shares.sideTotal > 0 ? shares.sideTotal : battle[side].troops;
  };

  // Door 3's battle-path read needs the defense to stand from the
  // HOME garrison — a forward-base defense is not a colony defense.
  const myHomeDefense =
    mySide === "defender" &&
    segmentsOf(battle, "defender").some(
      (s) =>
        s.home.kind === "home" &&
        (s.colonyId === myId || (s.colonyId === undefined && battle.defender.colonyId === myId)),
    );

  let door: CompensationDoor | null = null;
  if (isWarTheaterBattle(state, battle)) {
    door = "war";
  } else if (
    mySide === "defender" &&
    myHomeDefense &&
    defenseRead(myCommitted, colonyTotalStrength(state) + myLosses, myLosses)
  ) {
    // Home-colony defense fought as a battle in my own save: my
    // committed weight against everything I had — the strength read
    // runs after the billing, so the troops this battle killed are
    // added back to the total they were part of.
    door = "defense";
  } else {
    const outcome = battle.result.outcome;
    const loserSide: BattleSide | null =
      outcome === "attacker_victory" ? "defender" : outcome === "defender_victory" ? "attacker" : null;
    if (loserSide === mySide) {
      const winnerSide = loserSide === "attacker" ? "defender" : "attacker";
      if (
        mismatchRead(
          startStrength(winnerSide),
          startStrength(loserSide),
          battle.casualties[loserSide],
          committedOf(loserSide),
        )
      ) {
        door = "mismatch";
      }
    }
  }
  if (!door) return 0;

  const pkg = grantCompensation(state, {
    fightId: battle.id,
    fightLabel: battle.zoneName || battle.zoneId,
    door,
    colonyId: myId,
    colonyName: state.playerName || "An unnamed colony",
    losses: myLosses,
    now,
  });
  if (!pkg) return 0;
  (battle.compensation ??= []).push({
    colonyId: myId,
    colonyName: state.playerName || "An unnamed colony",
    door,
    losses: pkg.losses,
    supplies: pkg.supplies,
    codices: pkg.codices,
    packageId: pkg.id,
    at: now,
  });
  return 1;
}

// ---- RAID JUDGES (tactical battles — engine + verdict application) ---------------

/**
 * Door 1 for a raid's ATTACKER, judged in the attacker's own save at
 * raid resolution: a weak attacker wiped by a far stronger defender.
 * Strengths are committed headcounts — the tactical record carries no
 * power stamp (named gap, COMPENSATION-CHECKPOINT.md).
 */
export function judgeRaidAttackerCompensation(
  state: GameState,
  args: {
    raidId: string;
    targetLabel: string;
    attackerCommitted: number;
    defenderCommitted: number;
    attackerLosses: number;
    attackerWon: boolean;
    now: number;
  },
): CompensationPackage | null {
  if (args.attackerWon) return null; // door 1 pays the losing side only
  if (!mismatchRead(args.defenderCommitted, args.attackerCommitted, args.attackerLosses, args.attackerCommitted)) {
    return null;
  }
  return grantCompensation(state, {
    fightId: args.raidId,
    fightLabel: args.targetLabel,
    door: "mismatch",
    colonyId: state.gameId ?? "",
    colonyName: state.playerName || "An unnamed colony",
    losses: args.attackerLosses,
    now: args.now,
  });
}

/**
 * Doors 3 + 1 for a raid's DEFENDER, judged in the defender's own save
 * when the verdict is applied — from the APPLIED losses (what the
 * garrison really bled) and the verdict's committed headcounts.
 * `defenderCommitted` is the pre-bleed roster the grounding card
 * committed (the whole home roster); `totalStrength` is the colony's
 * whole at-risk strength read AFTER the bleed, with the committed
 * force added back by the caller.
 */
export function judgeRaidDefenderCompensation(
  state: GameState,
  args: {
    raidId: string;
    attackerLabel: string;
    attackerCommitted?: number;
    defenderCommitted: number;
    defenderLossesApplied: number;
    totalStrength: number;
    attackerWon: boolean;
    now: number;
  },
): CompensationPackage | null {
  const label = `your colony (attacked by ${args.attackerLabel})`;
  if (defenseRead(args.defenderCommitted, args.totalStrength, args.defenderLossesApplied)) {
    return grantCompensation(state, {
      fightId: args.raidId,
      fightLabel: label,
      door: "defense",
      colonyId: state.gameId ?? "",
      colonyName: state.playerName || "An unnamed colony",
      losses: args.defenderLossesApplied,
      now: args.now,
    });
  }
  if (
    args.attackerWon &&
    typeof args.attackerCommitted === "number" &&
    mismatchRead(args.attackerCommitted, args.defenderCommitted, args.defenderLossesApplied, args.defenderCommitted)
  ) {
    return grantCompensation(state, {
      fightId: args.raidId,
      fightLabel: label,
      door: "mismatch",
      colonyId: state.gameId ?? "",
      colonyName: state.playerName || "An unnamed colony",
      losses: args.defenderLossesApplied,
      now: args.now,
    });
  }
  return null;
}

// ---- BEACHHEAD JUDGE (the assault verb's caller) ---------------------------------

/**
 * Door 2 for a beachhead assault's ACTOR, judged in the caller's own
 * save (the beachhead lives there; the actor's roster really paid).
 * Beachhead wars are war theater by definition — both sides' real
 * losses are answered; the target force in this save is a snapshot
 * whose losses are not billed to a real roster here, so only the
 * actor's own losses can honestly be judged in this state (named gap).
 */
export function judgeBeachheadAssaultCompensation(
  state: GameState,
  args: { fightId: string; bunkerLabel: string; actorLosses: number; now: number },
): CompensationPackage | null {
  return grantCompensation(state, {
    fightId: args.fightId,
    fightLabel: args.bunkerLabel,
    door: "war",
    colonyId: state.gameId ?? "",
    colonyName: state.playerName || "An unnamed colony",
    losses: args.actorLosses,
    now: args.now,
  });
}
