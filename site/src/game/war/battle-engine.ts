// BATTLE ENGINE — the real-time battle engine (design/battle-side-rvr-spec.md
// §15, B1/B4 ratified 2026-09-12; the opening-prologue spec §5/§15 calls this
// "the real engine" — the thing The Fall and the later server-vs-server war
// both run on).
//
// A battle is a PERSISTENT ENTITY with a timeline, not an instant resolve:
// committed forces snapshot at commit → strength out (§15 B4) → a fixed
// duration along the B1 curve → casualties ticking per resolution interval →
// a deterministic winner when the time comes. It resolves LAZILY in
// advance()-style ticks (advanceBattles), so the world persists offline and
// the client's 4 s poll just reads the live view (battleMoment) — no
// websockets, no new deps; the server stays authoritative.
//
// STRENGTH FORMULA — the §15 B4 input set, and NOTHING else (ratified):
//
//     forcePower(force) = heroTerm + weaponTerm + troopTerm
//
//     heroTerm   = Σ over the committed hero squad of
//                    (power + 0.8·guard + 0.7·presence + 0.1·craft)
//                    × (1 + 0.12·(level − 1))            // the proven curve
//                    × (1 + Σ skill.strength)            // squad skills fire
//                    × specMult                          // L3 spec (Vanguard
//                                                         //  1.15 / Hearthward
//                                                         //  1.10 / Courser 1)
//     weaponTerm = Σ over committed kits of
//                    round((2·power + 1.5·precision + 1.5·guard + logistics)
//                          × tierMult[tier−1])           // armory statistics,
//                    × kit count                          // tier-CAPPED by the
//                                                         // FOB ceiling (§12.4)
//     troopTerm  = min(troops, FOB_TROOP_CAP_BY_STAGE[fobStage])
//                    × TROOP_POWER_PER_TROOP              // supply-weighted
//                                                         // count, staged
//
// INPUTS (the complete list): hero stats + squad skills (snapshot), weapon
// family/tier kits, FOB-stage ceiling, supply-weighted troop counts.
// OUTPUTS: forcePower, duration, win/loss, casualties. Nothing else enters —
// there is no purchase path, no wallet/currency field, and no randomness:
// the formula reads only the fields of `CommittedForce` (war-types.ts), which
// is itself just the B4 snapshot. The no-purchasable-term test asserts this
// statically (source scan) and behaviorally (identical outcomes under any
// wallet-shaped extra inputs).
//
// Pure module: type-only imports from types.ts; runtime imports only armory
// (published weapon statistics), the maneuver plan module, and the roster
// handshake (all deterministic, all wallet-free — the static scan below
// still holds). No Math.random anywhere. Client-safe: the Battles tab imports
// the same pure functions the server resolves with, so its ticking live view
// is provably the server's math.
import { ARMORY_CONFIG, WEAPON_BASE_STATS } from "../armory";
import type { GameState } from "../types";
import {
  createMemorial,
  ensureMemorials,
  findMemorialByBattle,
  memorialInputFromBattle,
} from "../memorials";
import { currentSeason } from "../seasons";
import { planComposition, planWeight, maneuverWeight, surpriseMult, validateBattlePlan, type BattlePlan } from "./maneuvers";
import { commitRosterWeight, segmentsFor, stampRosterSegment } from "./roster-commit";
import { binSupplyFor, ensureReinforcementBin, squadsLost } from "./reinforcement-bin";
import { settleBattleCompensation } from "./compensation";
import {
  BATTLES_CONFIG,
  type AidCall,
  type AidResponsePayload,
  type Battle,
  type BattleDecision,
  type BattleDecisionAction,
  type BattleHeroSnapshot,
  type BattleMoment,
  type BattleOutcome,
  type BattleReport,
  type BattleReserves,
  type BattleSide,
  type BattleSideReport,
  type BinSupplyChoice,
  type RosterCommitSegment,
  type BattleWindow,
  type BattleWindowView,
  type CommittedForce,
  type FobStage,
  type ManeuverVector,
  type ReinforcePayload,
  type RelicFoldStamp,
  type ReplayEntryIntel,
  type RosterHome,
  type WarReserve,
} from "./war-types";

// ============================================================================
// §1 STRENGTH OUT — the §15 B4 formula (see the header comment for the math)
// ============================================================================

/** The normalized power gap ∈ 0..1 (0 = even, 1 = perfectly one-sided). */
export function powerGap(powerA: number, powerB: number): number {
  const pa = Math.max(0, powerA);
  const pb = Math.max(0, powerB);
  const top = Math.max(pa, pb, 1);
  return Math.abs(pa - pb) / top;
}

/** Effective weapon tier after the FOB-stage CEILING (§12.4): a kit above its
 *  FOB's head fields at the ceiling tier's stats — the ceiling is the FOB's
 *  power on the battlefield, documented and visible in the battle detail. */
export function effectiveWeaponTier(tier: number, fobStage: FobStage): number {
  const maxTier = BATTLES_CONFIG.fobMaxTierByStage[Math.max(0, Math.min(4, fobStage))];
  return Math.max(1, Math.min(4, Math.min(Math.trunc(tier) || 1, maxTier)));
}

/** A committed weapon kit's unit power (published armory stats × tier mult). */
export function kitPower(family: keyof typeof WEAPON_BASE_STATS, tier: number): number {
  const w = BATTLES_CONFIG.weaponStatWeights;
  const stats = WEAPON_BASE_STATS[family] ?? WEAPON_BASE_STATS.assault;
  const effTier = Math.max(1, Math.min(4, Math.trunc(tier) || 1));
  const tierMult = ARMORY_CONFIG.tierMult[effTier - 1] ?? 1;
  return Math.round((stats.power * w.power + stats.precision * w.precision + stats.guard * w.guard + stats.logistics * w.logistics) * tierMult);
}

/** One hero's power share — stats + the level curve + squad skills + L3 spec.
 *  Skill `strength` values are additive on the hero's own share; `scoring`
 *  skills are contribution-only and carry no combat power in v1 (they fire on
 *  the decision windows arriving with B12). */
export function heroUnitPower(hero: BattleHeroSnapshot): number {
  const a = hero.attributes ?? { power: 0, guard: 0, craft: 0, presence: 0 };
  // LOADOUT: worn weapon/armor fold into power/guard before weighting —
  // the snapshot's resolved deltas, never the live loadout.
  const eq = hero.equipped?.attrs;
  const weights = BATTLES_CONFIG.heroAttrWeights;
  const base = Math.max(0, (a.power ?? 0) + (eq?.power ?? 0)) * weights.power
    + Math.max(0, (a.guard ?? 0) + (eq?.guard ?? 0)) * weights.guard
    + Math.max(0, a.presence ?? 0) * weights.presence
    + Math.max(0, a.craft ?? 0) * weights.craft;
  const level = Math.max(1, Math.trunc(hero.level) || 1);
  const levelScale = 1 + BATTLES_CONFIG.heroLevelScale * (level - 1);
  const skillStrength = (hero.skills ?? []).reduce((sum, s) => sum + (typeof s.strength === "number" ? s.strength : 0), 0);
  const specMult = hero.specialization ? BATTLES_CONFIG.heroSpecMults[hero.specialization] ?? 1 : 1;
  return base * levelScale * (1 + skillStrength) * specMult;
}

/** Summed casualty modifiers from squad skills: own damage-reduction (lowers
 *  this side's casualties) and enemy guard-penalty (raises this side's toll
 *  because the enemy exposed the flaw). Deterministic; part of "hero stats +
 *  squad skills" from the B4 set. */
function skillCasualtyMult(own: CommittedForce, enemy: CommittedForce): number {
  let dr = 0;
  let gp = 0;
  for (const h of own.heroSquad) for (const s of h.skills ?? []) {
    if (typeof s.damageReduction === "number") dr += s.damageReduction;
  }
  for (const h of enemy.heroSquad) for (const s of h.skills ?? []) {
    if (typeof s.guardPenalty === "number") gp += s.guardPenalty;
  }
  return (1 - Math.min(0.8, dr)) * (1 + Math.min(1.5, gp));
}

/** THE §15 B4 strength formula — see the header comment. Pure: same force →
 *  same number, forever. */
export function computeForcePower(force: CommittedForce): number {
  const heroTerm = force.heroSquad.reduce((sum, h) => sum + heroUnitPower(h), 0);
  let weaponTerm = 0;
  for (const kit of force.weapons ?? []) {
    const eff = effectiveWeaponTier(kit.tier, force.fobStage);
    weaponTerm += kitPower(kit.family, eff) * Math.max(0, Math.trunc(kit.count) || 0);
  }
  const cap = BATTLES_CONFIG.fobTroopCapByStage[Math.max(0, Math.min(4, force.fobStage))];
  const troops = Math.max(0, Math.trunc(force.troops) || 0);
  const troopTerm = Math.min(troops, cap) * BATTLES_CONFIG.troopPowerPerTroop;
  return Math.round(heroTerm + weaponTerm + troopTerm);
}

// ============================================================================
// §2 DURATION — the B1 curve (owner-ratified form, constants calibration-ok)
// ============================================================================

export function battleDurationMs(powerA: number, powerB: number): number {
  const pa = Math.max(0, powerA);
  const pb = Math.max(0, powerB);
  const total = pa + pb;
  const gap = powerGap(pa, pb);
  const sizeTerm = 1 + Math.log2(1 + total / BATTLES_CONFIG.sizeScaleK);
  const gapTerm = 1 + BATTLES_CONFIG.gapDivisor * gap;
  const raw = (BATTLES_CONFIG.baseDurationMs * sizeTerm) / gapTerm;
  return Math.max(BATTLES_CONFIG.minDurationMs, Math.min(BATTLES_CONFIG.maxDurationMs, Math.round(raw)));
}

// ============================================================================
// §3 OUTCOME + CASUALTIES — deterministic strength-out (no randomness)
// ============================================================================

/** The winner from strength alone: strictly stronger side wins; equal power is
 *  a standoff (mutual withdrawal — the §5 zone-state flip logic reads this
 *  later, B5). */
export function outcomeFor(powerA: number, powerB: number): BattleOutcome {
  if (powerA > powerB) return "attacker_victory";
  if (powerB > powerA) return "defender_victory";
  return "standoff";
}

/** Base final casualty fraction for ONE side — winner/standoff/loser class by
 *  the power comparison, shaped by the gap. Pure: no force fields beyond the
 *  power numbers; the squad-skill cross-terms live in the caller below. */
export function casualtyFraction(ownPower: number, enemyPower: number): number {
  const cfg = BATTLES_CONFIG;
  const gap = powerGap(ownPower, enemyPower);
  let frac: number;
  if (ownPower === enemyPower) {
    frac = cfg.casualtyStandoff;
  } else if (ownPower > enemyPower) {
    frac = Math.max(0.02, cfg.casualtyWinBase - cfg.casualtyWinGapDrop * gap);
  } else {
    frac = Math.min(0.95, cfg.casualtyLoseBase + cfg.casualtyLoseGapRise * gap);
  }
  return Math.min(cfg.casualtyMaxFrac, Math.max(0, frac));
}

/** Final casualty fraction including the squad-skill cross-terms: we fight
 *  smarter (own damage reduction) but the enemy's guard-penalty skills carve
 *  us open. Deterministic multipliers — still "hero stats + squad skills",
 *  squarely inside the §15 B4 input set. */
function finalCasCasualtyFraction(own: CommittedForce, enemy: CommittedForce, ownPower: number, enemyPower: number): number {
  const frac = casualtyFraction(ownPower, enemyPower);
  return Math.min(BATTLES_CONFIG.casualtyMaxFrac, Math.max(0, frac * skillCasualtyMult(own, enemy)));
}

/** Final casualties (troop-equivalents) for a committed force. Fully
 *  determined at commit — the live view just ticks toward it. */
export function finalCasualties(own: CommittedForce, enemy: CommittedForce, ownPower: number, enemyPower: number): number {
  const troops = Math.max(0, Math.trunc(own.troops) || 0);
  return Math.min(troops, Math.round(troops * finalCasCasualtyFraction(own, enemy, ownPower, enemyPower)));
}

// ============================================================================
// §4 ENTITY LIFECYCLE — commit → resolve (lazy, idempotent, offline-safe)
// ============================================================================

export interface CreateBattleInput {
  zoneId: string;
  zoneName: string;
  attacker: CommittedForce;
  defender: CommittedForce;
  /** ARENA stakes toggles per side (arena-market.md Part I + owner 2026-10-01:
   *  troop loss ONLY when BOTH sides opt in). Absent = a normal real battle
   *  (bloodless false). The effective mode is derived, never trusted from a
   *  single side's claim. */
  stakes?: { attacker: boolean; defender: boolean };
  /** ARENA bout marker — set when this battle is an arena bout. */
  arena?: { challengeId: string; season: string; hostColonyId: string; guestColonyId: string };
  /** RELIC FOLD (design/relic-forge.md) — the commit-time stamps of both
   *  sides' carried relics, computed by game/relics.ts (buildRelicFoldPair).
   *  Optional: most battles carry no relics. When present, the fold applies
   *  to power/duration/casualties exactly like a situational multiplier —
   *  computeForcePower itself stays a pure function of the force. */
  relicFold?: Partial<Record<BattleSide, RelicFoldStamp>>;
  /** THE REINFORCEMENT BIN (owner Nov 26 2026): per-colony supply
   *  choices stamped at creation (the toggle on the battle + rally
   *  doors). A creator stamps only its OWN colony's entry; every
   *  other colony's side reads its standing bin default live. See
   *  war/reinforcement-bin.ts. */
  binSupply?: BinSupplyChoice[];
}

/** Build the battle entity purely: snapshot forces in, strength+duration+
 *  casualties out, and the B12 decision windows stamped (milestones for both
 *  sides + an edge window when the opening gap already reads rout-risk).
 *  The caller (war layer / prologue / tests) owns pushing it into state and
 *  advancing state first — this module never mutates state on commit
 *  (persistent-world discipline: resolution belongs to advance()). */
export function createBattle(input: CreateBattleInput, now: number): Battle {
  // Defensive copy: a battle owns its committed forces — the caller's objects
  // are never borrowed or mutated, so reusable fixtures (and the API's colony
  // state) stay pristine across battles. JSON-shaped snapshots: safe to copy.
  const att = structuredClone(input.attacker);
  const def = structuredClone(input.defender);
  const pa = computeForcePower(att);
  const pd = computeForcePower(def);
  const durationMs = battleDurationMs(pa, pd);
  const id = `bat-${now}-${att.colonyId}-${def.colonyId}-${input.zoneId}`;
  // ARENA mode derivation (owner 2026-10-01): troop loss applies ONLY when
  // BOTH sides toggled stakes on. One bloodless side (or a non-arena battle
  // with no stakes input) = the bout is bloodless. Non-arena battles keep
  // bloodless=false so their casualties bill through the normal paths.
  const st = input.stakes;
  const mutualStakes = !!input.arena && !!st && !!st.attacker && !!st.defender;
  const battle: Battle = {
    id,
    zoneId: input.zoneId,
    zoneName: input.zoneName || input.zoneId,
    attacker: att,
    defender: def,
    forcePower: { attacker: pa, defender: pd },
    durationMs,
    startedAt: now,
    status: "active",
    result: null,
    bloodless: !input.arena ? false : !mutualStakes,
    arena: input.arena
      ? { challengeId: input.arena.challengeId, season: input.arena.season, stakes: mutualStakes }
      : undefined,
    casualties: {
      attacker: finalCasualties(input.attacker, input.defender, pa, pd),
      defender: finalCasualties(input.defender, input.attacker, pd, pa),
    },
    windows: buildWindows(pa, pd, now, durationMs),
    decisions: [],
    aidCalls: [],
    binSupply: input.binSupply ? structuredClone(input.binSupply) : undefined,
    internal: { committedAt: now },
  };
  // RELIC FOLD: stamp both sides and rebuild the figures from the honest
  // base (duration follows the folded powers — the fold IS committed
  // strength). The windows were built on the base gap; a fold strong
  // enough to matter re-opens the edge question, so rebuild them too.
  if (input.relicFold && (input.relicFold.attacker || input.relicFold.defender)) {
    if (input.relicFold.attacker) restampRelicFold(battle, "attacker", input.relicFold.attacker);
    if (input.relicFold.defender) restampRelicFold(battle, "defender", input.relicFold.defender);
    battle.durationMs = battleDurationMs(battle.forcePower.attacker, battle.forcePower.defender);
    battle.windows = buildWindows(battle.forcePower.attacker, battle.forcePower.defender, now, battle.durationMs);
  }
  // COMPENSATION (owner Nov 26 2026): stamp the fight-start strengths
  // (folded powers + headcounts) before any mid-battle arrival, fill,
  // or entry can drift the live figures — the mismatch judge reads
  // the committed truth from this stamp (war/compensation.ts).
  battle.internal.startPower = { attacker: battle.forcePower.attacker, defender: battle.forcePower.defender };
  battle.internal.startTroops = {
    attacker: Math.max(0, Math.trunc(att.troops) || 0),
    defender: Math.max(0, Math.trunc(def.troops) || 0),
  };
  return battle;
}

// ===========================================================================
// RELIC FOLD APPLICATION (design/relic-forge.md §5; stamps by game/relics.ts)
// ===========================================================================
//
// The fold is a situational multiplier in the surprise-mod pattern: the
// B4 formula stays pure, and this layer multiplies. Conditional parts
// ("losing") read the power comparison at the moment of application.

type FoldMults = { power: number; foePower: number; self: number; foeCas: number };

/** Product of one stamp's part multipliers. `losing` gates the
 *  conditional (threshold/event) parts. */
function relicStampMults(stamp: RelicFoldStamp | undefined, losing: boolean): FoldMults {
  const out: FoldMults = { power: 1, foePower: 1, self: 1, foeCas: 1 };
  if (!stamp) return out;
  for (const p of stamp.parts) {
    if (p.conditional === "losing" && !losing) continue;
    out.power *= p.powerMult;
    out.foePower *= p.foePowerMult;
    out.self *= p.selfCasMult;
    out.foeCas *= p.foeCasMult;
  }
  return out;
}

function otherSide(side: BattleSide): BattleSide {
  return side === "attacker" ? "defender" : "attacker";
}

/** Rebuild power + casualties from the captured pre-fold base under the
 *  current stamps. Used at commit (createBattle / restampRelicFold). */
function applyRelicFoldFigures(battle: Battle): void {
  const base = battle.internal.relicBase;
  if (!base) return;
  const fold = battle.internal.relicFold ?? {};
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    const foe = otherSide(side);
    const losing = base.power[side] < base.power[foe];
    const own = relicStampMults(fold[side], losing);
    const foeM = relicStampMults(fold[foe], base.power[foe] < base.power[side]);
    battle.forcePower[side] = base.power[side] * own.power * foeM.foePower;
  }
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    const foe = otherSide(side);
    const losing = battle.forcePower[side] < battle.forcePower[foe];
    const own = relicStampMults(fold[side], losing);
    const foeM = relicStampMults(fold[foe], battle.forcePower[foe] < battle.forcePower[side]);
    const fresh = finalCasualties(battle[side], battle[foe], battle.forcePower[side], battle.forcePower[foe]);
    const risen = fold[side]?.risenShare ?? 0;
    battle.casualties[side] = Math.max(0, Math.round(fresh * own.self * foeM.foeCas * (1 - risen)));
  }
}

/**
 * Stamp (or replace) one side's relic fold and rebuild the battle's
 * figures from the pre-fold base captured at the first stamp. The lazy
 * commit path (game/relics.ts, called from engine.advance) uses this for
 * battles the war layer created without fold knowledge; a side already
 * stamped at createBattle time is never re-stamped by the lazy path.
 */
export function restampRelicFold(battle: Battle, side: BattleSide, stamp: RelicFoldStamp): void {
  if (!battle.internal.relicBase) {
    battle.internal.relicBase = {
      power: { ...battle.forcePower },
      casualties: { ...battle.casualties },
    };
  }
  battle.internal.relicFold = { ...(battle.internal.relicFold ?? {}), [side]: stamp };
  applyRelicFoldFigures(battle);
}

/** Push a created battle onto the state (caller advances first). */
export function openBattle(state: GameState, battle: Battle): void {
  if (!Array.isArray(state.battles)) state.battles = [];
  state.battles.push(battle);
}

/** The fixed wall-clock end of the battle (startedAt + durationMs). */
export function battleEndAt(battle: Battle): number {
  return battle.startedAt + battle.durationMs;
}

/** V9 migration / defensive backfill — idempotent (the ensureX pattern):
 *  missing arrays become empty; resolved battles are guaranteed their ledger
 *  report exactly once (a crash between resolve and append cannot orphan a
 *  report); entity fields are sanitized to kill any NaN/negative drift that
 *  would break determinism. Decision-window state (B12) backfills the same
 *  way: an older save's battles gain their deterministic window schedule,
 *  empty decision/aid ledgers, and the colony-level reserve seam. */
export function ensureBattles(state: GameState): void {
  const s = state as unknown as Record<string, unknown>;
  if (!Array.isArray(s.battles)) s.battles = [];
  if (!Array.isArray(s.battleReports)) s.battleReports = [];
  if (!s.warReserve || typeof s.warReserve !== "object") s.warReserve = freshWarReserve();
  const battles = state.battles as Battle[];
  const reports = state.battleReports as BattleReport[];
  for (const b of battles) {
    if (!b || typeof b !== "object") continue;
    if (typeof b.id !== "string" || b.id.length === 0) continue;
    if (typeof b.durationMs !== "number" || !isFinite(b.durationMs) || b.durationMs <= 0) b.durationMs = BATTLES_CONFIG.baseDurationMs;
    if (typeof b.startedAt !== "number" || !isFinite(b.startedAt)) b.startedAt = Date.now();
    if (b.status !== "active" && b.status !== "resolved") b.status = "active";
    if (!b.result && b.status === "resolved") {
      b.result = { outcome: "standoff", endedAt: battleEndAt(b) };
    }
    if (b.casualties && typeof b.casualties === "object") {
      b.casualties.attacker = Math.max(0, Math.trunc(b.casualties.attacker) || 0);
      b.casualties.defender = Math.max(0, Math.trunc(b.casualties.defender) || 0);
    }
    if (!b.internal || typeof b.internal !== "object") b.internal = { committedAt: b.startedAt };
    // B12: deterministic window schedule + append-only ledgers (backfill).
    if (!Array.isArray(b.windows) || b.windows.length === 0) {
      b.windows = buildWindows(b.forcePower?.attacker ?? 0, b.forcePower?.defender ?? 0, b.startedAt, b.durationMs);
    }
    if (!Array.isArray(b.decisions)) b.decisions = [];
    if (!Array.isArray(b.aidCalls)) b.aidCalls = [];
    // An older save's beacons predate `callerName` — stamp it from the side
    // that raised it, so the aid row never has to say "an ally" (#13 slice).
    for (const c of b.aidCalls) {
      if (!c || typeof c !== "object") continue;
      if (typeof c.callerName !== "string" || c.callerName.length === 0) {
        c.callerName = c.callerSide === "attacker" ? b.attacker?.colonyName : b.defender?.colonyName;
      }
    }
    // Resolved battles must own their ledger report — exactly once.
    // SETTLE ISOLATION (Nov 23 2026): a scarred battle record (a side or
    // its force ledger unreadable) simply gets no rebuilt report — the
    // report is a ledger convenience, never a payout, and one bad
    // record must never abort the ensure pass for every other battle.
    if (b.status === "resolved" && !reports.some((r) => r && r.battleId === b.id)) {
      try {
        reports.push(buildReport(b));
      } catch (err) {
        console.error(`[ensure] battle ${b.id} report could not be rebuilt from its record; skipped:`, (err as Error)?.message || err);
      }
    }
  }
}

/** The colony-level war reserve seam — the server-verified numbers a colony
 *  can commit (the §6 weekly energy pool + locked hero commitments + the
 *  co-op recognition ledger). Troops live in the real rosters now, not here;
 *  the prologue seeds the full-power state's numbers at Act I. */
export function freshWarReserve(cycleId: string | null = null): WarReserve {
  return {
    energy: 0,
    cycleId,
    aidCredits: 0,
    lockedHeroes: {},
  };
}

/** Build the append-only report entry for a resolved battle. */
export function buildReport(battle: Battle): BattleReport {
  const sideReport = (f: CommittedForce, power: number, cas: number): BattleSideReport => ({
    colonyId: f.colonyId,
    colonyName: f.colonyName,
    heroNames: f.heroSquad.map((h) => h.name),
    weapons: f.weapons ?? [],
    troops: Math.max(0, Math.trunc(f.troops) || 0),
    fobStage: f.fobStage,
    power,
    casualties: cas,
    // REAL PENTAGON DATA (Nov 23 2026, additive): the heroes' levels,
    // copied by value from the commit-time snapshots — the snapshot
    // is the lock, so a filed report can never be rewritten by a
    // later level-up. The other optional fields (squadCasualties,
    // damageByFamily, defenseStacks) have no source in the battle
    // record and are deliberately NOT filed — see war-types.ts.
    ...(f.heroSquad.length
      ? { heroLevels: f.heroSquad.map((h) => Math.max(0, Math.trunc(h.level) || 0)) }
      : {}),
  });
  const winnerColonyId = battle.result?.winnerColonyId;
  const winnerColonyName =
    winnerColonyId === battle.attacker.colonyId ? battle.attacker.colonyName
      : winnerColonyId === battle.defender.colonyId ? battle.defender.colonyName
        : undefined;
  return {
    battleId: battle.id,
    zoneId: battle.zoneId,
    zoneName: battle.zoneName,
    startedAt: battle.startedAt,
    endedAt: battle.result?.endedAt ?? battleEndAt(battle),
    durationMs: battle.durationMs,
    outcome: battle.result?.outcome ?? "standoff",
    winnerColonyId,
    winnerColonyName,
    attacker: sideReport(battle.attacker, battle.forcePower.attacker, battle.casualties.attacker),
    defender: sideReport(battle.defender, battle.forcePower.defender, battle.casualties.defender),
    resolvedAt: battle.result?.endedAt ?? battleEndAt(battle),
    endedBy: battle.result?.endedBy,
    decisions: battle.decisions.map((d) => ({ side: d.side, action: d.action, issuedAt: d.issuedAt })),
    withdrawnSide: battle.decisions.find((d) => d.action === "withdrawal")?.side,
  };
}

/**
 * THE lazy resolve: every active battle whose wall-clock end has passed is
 * finalized (status, result, Chronicle line, ledger report) — called from
 * engine.advance() so offline worlds resolve on the next read. Idempotent:
 * resolved battles are skipped, so repeated ticks (and repeated saves) can
 * never double-report. Locked aid arrivals land FIRST (a late arrival can
 * flip the outcome), then due battles resolve. Returns how many resolved.
 */
export function advanceBattles(state: GameState, now: number): number {
  if (!Array.isArray(state.battles)) return 0;
  let resolved = 0;
  for (const b of state.battles) {
    if (!b || typeof b !== "object") continue; // SCAR GUARD (Nov 23 2026): not a battle record
    if (b.status !== "active") continue;
    // SETTLE ISOLATION (Nov 23 2026): one scarred battle must never
    // abort the advance or starve the battles beside it. Resolution is
    // idempotent (reports append once, memorials dedupe on battle id),
    // so a caught battle simply stays active and retries next tick.
    try {
    advanceAidArrivals(b, now);
    advanceManeuverEntries(b, now);
    advanceBinReinforcements(state, b, now);
    // Keep timed surprise modifiers honest on the live view: powers re-derive
    // every tick for plan battles so an expired window drops out even with no
    // other battle event. (Casualties are NOT re-stamped here — the blanket
    // recompute would clobber settled withdrawal tolls; entries and arrivals
    // re-stamp their own.)
    if (b.internal.planState) recomputePowers(b, now);
    if (now < battleEndAt(b)) continue;
    resolveScheduled(b);
    appendReportOnce(state, b);
    // COMPENSATION (owner Nov 26 2026): judge this colony's losses in
    // the just-resolved battle through the three doors (war /
    // defense / mismatch) — idempotent via the battle's public
    // compensation ledger, offline like everything here
    // (war/compensation.ts).
    settleBattleCompensation(state, b, now);
    logBattle(state, b);
    // MEMORIALS (owner 2026-09-30): a resolved battle with 1,000+ total
    // casualties earns a permanent plaque — the game's history layer.
    // Idempotent: findMemorialByBattle dedupes on battle id, so double-ticks
    // can never double-carve. Bloodless bouts are skipped inside
    // memorialInputFromBattle (nobody died).
    ensureMemorials(state);
    const mInput = memorialInputFromBattle(b, currentSeason(now).name, now);
    if (mInput && !findMemorialByBattle((state as any).memorials, b.id)) {
      const plaque = createMemorial(mInput);
      if (plaque) (state as any).memorials.push(plaque);
    }
    resolved += 1;
    } catch (err) {
      console.error(`[advance] battle ${b.id} failed to resolve; left active for the next tick:`, (err as Error)?.message || err);
    }
  }
  return resolved;
}

/** Chronicle line for a resolved battle (battle-engine owns its own log slice —
 *  same shape as engine.ts's private log helper). Retreats log the same line. */
export function logBattleResolved(state: GameState, b: Battle) {
  logBattle(state, b);
}

/** Chronicle line for a resolved battle (battle-engine owns its own log slice —
 *  same shape as engine.ts's private log helper). */
function logBattle(state: GameState, b: Battle) {
  const out = b.result?.outcome ?? "standoff";
  const verb = out === "attacker_victory" ? `${b.attacker.colonyName} breaks the line` : out === "defender_victory" ? `${b.defender.colonyName} holds the ground` : "both sides break off";
  const line = `⚔️ The battle at ${b.zoneName} is decided — ${verb}. ${b.casualties.attacker + b.casualties.defender} casualties between them.`;
  state.log.unshift(line);
  state.log = state.log.slice(0, 60);
}

// ============================================================================
// §5 DECISION WINDOWS (B12) & AID CALLS (B11) — windows, not APM
// ============================================================================
//
// Decisions happen in WINDOWS (B12, ratified): at each resolution milestone a
// side may issue ONE consequential order — reinforce / hold / steady
// withdrawal / retreat / call aid — and the live view reflects it on the next
// poll. Everything below is PURE + DETERMINISTIC + IDEMPOTENT under the same
// rules as the rest of the engine:
//   • windows are STAMPED at commit (milestones for both sides + an edge
//     window when the opening gap reads rout-risk) and APPENDED by power-
//     affecting decisions (the side that just fell behind gets its edge);
//   • one decision per window per side — re-application is a no-op that
//     returns the existing record (idempotent);
//   • effects are computed from (entity, payload, now) alone — no randomness;
//   • real costs: reinforcements/aid pay from the colony's BattleReserves
//     (`energy` = the §6 weekly pool, `reserveTroops` = supply) — the engine
//     VALIDATES against the values and stamps the auditable cost into the
//     decision; the caller (API / prologue / war layer) verifies and deducts
//     the same numbers from its own ledgers. There is no free lunch and no
//     purchasable path: the reserves themselves grow only from play.

function other(side: BattleSide): BattleSide {
  return side === "attacker" ? "defender" : "attacker";
}
/** How long a decision window stays open — 12% of the battle, clamped. */
export function windowDurationMs(durationMs: number): number {
  const raw = durationMs * BATTLES_CONFIG.windowDurationFrac;
  return Math.max(BATTLES_CONFIG.windowMinMs, Math.min(BATTLES_CONFIG.windowMaxMs, Math.round(raw)));
}

/** The deterministic window schedule for a battle: milestones for BOTH sides
 *  plus one edge window for the side that starts behind enough to read
 *  rout-risk (the "getting pummeled" teaching moment, §12.3).
 *
 *  PACING LEVER (The Fall Act I): each side's EARLIEST opening is held open for
 *  at least `windowFirstOpeningFloorMs` — the opening decision of the Act I
 *  fight otherwise closes 4:47 after it opens, at +0:30 into the battle, while
 *  the narrator is still speaking. Later openings keep the plain 12% window;
 *  the floor is capped by the next opening's opensAt and by the battle's end,
 *  so a longer first window can never overlap the next or outlive the fight. */
export function buildWindows(pa: number, pd: number, startedAt: number, durationMs: number): BattleWindow[] {
  const out: BattleWindow[] = [];
  const dur = windowDurationMs(durationMs);
  for (const side of ["attacker", "defender"] as const) {
    for (const frac of BATTLES_CONFIG.windowMilestoneFracs) {
      const opens = startedAt + Math.round(durationMs * frac);
      out.push({
        id: `w-milestone-${frac}-${side}`,
        kind: "milestone",
        side,
        opensAt: opens,
        closesAt: opens + dur,
      });
    }
  }
  if (powerGap(pa, pd) >= BATTLES_CONFIG.edgeWindowGap) {
    const loser: BattleSide = pa >= pd ? "defender" : "attacker";
    out.push(edgeWindowFor(loser, 1, startedAt, dur));
  }
  return applyFirstOpeningFloor(out, startedAt, durationMs);
}

/** Hold each side's earliest opening open for at least the first-opening floor
 *  (a floor, never a ceiling: a window already longer than it is untouched). */
export function applyFirstOpeningFloor(windows: BattleWindow[], startedAt: number, durationMs: number): BattleWindow[] {
  const floor = BATTLES_CONFIG.windowFirstOpeningFloorMs;
  if (!(floor > 0)) return windows;
  const endAt = startedAt + durationMs;
  const bySide = new Map<BattleSide, BattleWindow[]>();
  for (const w of windows) {
    const list = bySide.get(w.side) ?? [];
    list.push(w);
    bySide.set(w.side, list);
  }
  for (const list of bySide.values()) {
    const ordered = [...list].sort((a, b) => a.opensAt - b.opensAt || a.closesAt - b.closesAt);
    const first = ordered[0];
    if (!first) continue;
    const nextOpens = ordered[1]?.opensAt ?? endAt;
    const capped = Math.min(nextOpens, endAt);
    const target = Math.min(first.opensAt + floor, capped);
    if (target > first.closesAt) first.closesAt = target;
  }
  return windows;
}

function edgeWindowFor(side: BattleSide, index: number, anchoredAt: number, dur: number): BattleWindow {
  const opens = anchoredAt + BATTLES_CONFIG.edgeWindowDelayMs;
  return { id: `w-edge-${index}-${side}`, kind: "edge", side, opensAt: opens, closesAt: opens + dur };
}

/** The complete window view — what each side may act on right now, what was
 *  already decided, and the exact open/close times (derived purely). */
export function windowsForView(battle: Battle, now: number): BattleWindowView[] {
  return battle.windows
    .slice()
    .sort((a, z) => a.opensAt - z.opensAt)
    .map((w) => {
      const d = battle.decisions.find((dd) => dd.windowId === w.id);
      const open = !d && now >= w.opensAt && now < w.closesAt;
      return {
        id: w.id,
        kind: w.kind,
        side: w.side,
        opensAt: w.opensAt,
        closesAt: w.closesAt,
        decided: !!d,
        action: d?.action,
        issuedAt: d?.issuedAt,
        open,
      };
    });
}

/** Append an edge window for `side` if it is currently losing badly enough to
 *  read rout-risk and has no edge window open for this episode. Pure: the
 *  decision sequence determines when this fires. */
function ensureEdgeWindow(battle: Battle, side: BattleSide, now: number): void {
  const gapAgainst = powerGap(battle.forcePower[side], battle.forcePower[other(side)]);
  if (gapAgainst < BATTLES_CONFIG.edgeWindowGap) return;
  const already = battle.windows.some((w) => w.kind === "edge" && w.side === side);
  if (already) return;
  const index = battle.windows.filter((w) => w.kind === "edge" && w.side === side).length + 1;
  // opens after the delay, from the moment the rout-risk was reached
  const opens = Math.max(now, battle.startedAt + BATTLES_CONFIG.edgeWindowDelayMs) + BATTLES_CONFIG.edgeWindowDelayMs;
  const dur = windowDurationMs(battle.durationMs);
  battle.windows.push({ id: `w-edge-${index}-${side}`, kind: "edge", side, opensAt: opens, closesAt: opens + dur });
}

/** The pure cost of one reinforcement order (the §6 march valve mirrored). */
export function reinforceCost(heroes: BattleHeroSnapshot[], troops: number): { energy: number; troops: number } {
  return {
    energy: heroes.length * BATTLES_CONFIG.reinforcementEnergyPerHero,
    troops: Math.max(0, Math.trunc(troops) || 0),
  };
}

/** Which actions are reachable for a side in a window right now — the UI's
 *  enabled/disabled set, derived purely. Eligibility is also enforced by
 *  issueDecision (this is for display; the server is the authority). */
export function reachableActions(
  battle: Battle,
  side: BattleSide,
  window: BattleWindowView,
  now: number,
  reserves: BattleReserves,
): { action: BattleDecisionAction; eligible: boolean; reason?: string }[] {
  if (!window.open) return [];
  const out: { action: BattleDecisionAction; eligible: boolean; reason?: string }[] = [
    { action: "hold", eligible: true },
    { action: "reinforce", eligible: reserves.energy > 0 || reserves.reserveTroops > 0, reason: reserves.energy <= 0 && reserves.reserveTroops <= 0 ? "No reserve troops or energy left." : undefined },
    { action: "withdrawal", eligible: !battle.decisions.some((d) => d.side === side && d.action === "withdrawal"), reason: "Already withdrawing." },
  ];
  const elapsedFrac = battle.durationMs > 0 ? (now - battle.startedAt) / battle.durationMs : 1;
  out.push({ action: "retreat", eligible: elapsedFrac >= BATTLES_CONFIG.minRetreatElapsedFrac, reason: "Too soon to break off." });
  const openAid = battle.aidCalls.filter((c) => c.callerSide === side && (c.status === "awaiting" || c.status === "locked")).length;
  out.push({ action: "callAid", eligible: openAid < BATTLES_CONFIG.maxAidPerSide && reserves.energy >= BATTLES_CONFIG.aidCallEnergy, reason: openAid >= BATTLES_CONFIG.maxAidPerSide ? "An aid call is already open." : "Not enough energy to raise the beacon." });
  return out;
}

/** Append a decision record (one per window per side — the window consumes it). */
function recordDecision(battle: Battle, win: BattleWindow, side: BattleSide, action: BattleDecisionAction, now: number, effects: BattleDecision["effects"]): BattleDecision {
  const decision: BattleDecision = { id: `d-${win.id}`, windowId: win.id, side, action, issuedAt: now, effects };
  battle.decisions.push(decision);
  return decision;
}

/** Recompute both sides' power from their committed forces (deterministic),
 *  then apply any active maneuver-surprise modifiers (timed, gameplay-earned,
 *  never purchased — computeForcePower itself stays a pure function of the
 *  force; the battle layer applies the situational multiplier). */
function recomputePowers(battle: Battle, now: number): void {
  battle.forcePower.attacker = computeForcePower(battle.attacker);
  battle.forcePower.defender = computeForcePower(battle.defender);
  applySurpriseMods(battle, now);
  applyRelicFoldPowers(battle);
}

/** The relic fold's power layer, re-applied on every power recompute from
 *  the clean base (computeForcePower + surprise): each side's power takes
 *  its own parts' power multiplier and the enemy parts' foe-power
 *  multiplier (stuns, displacement). Conditional parts read the post-
 *  surprise comparison. */
function applyRelicFoldPowers(battle: Battle): void {
  const fold = battle.internal.relicFold;
  if (!fold || (!fold.attacker && !fold.defender)) return;
  const pa = battle.forcePower.attacker;
  const pd = battle.forcePower.defender;
  const att = relicStampMults(fold.attacker, pa < pd);
  const def = relicStampMults(fold.defender, pd < pa);
  battle.forcePower.attacker = pa * att.power * def.foePower;
  battle.forcePower.defender = pd * def.power * att.foePower;
}

/** Timed flank/rear surprise: while a maneuver's surprise window is open its
 *  side fights boosted (halved when the defender screened the vector).
 *  Overlapping windows don't compound — the strongest surprise rules. */
function applySurpriseMods(battle: Battle, now: number): void {
  const ps = battle.internal.planState;
  if (!ps) return;
  // FLANK-DENIAL (relic fold): the opposing side's denial closes the
  // flank — the surprise multiplier never lands while it rides.
  const foeSide = ps.side === "attacker" ? "defender" : "attacker";
  if (battle.internal.relicFold?.[foeSide]?.flankDenial) return;
  let mult = 1;
  for (const e of ps.entries) {
    if (!e.entered || !e.surpriseUntil || now >= e.surpriseUntil) continue;
    const m = surpriseMult(e.vector, !!e.screenedAtEntry);
    if (m > mult) mult = m;
  }
  if (mult > 1) battle.forcePower[ps.side] = battle.forcePower[ps.side] * mult;
}
/** Settled mid-battle tolls for a side (the withdrawal rearguard, paid out of
 *  the real roster via settleToll) — deaths the casualty stamp must never
 *  forget. */
function settledTolls(battle: Battle, side: BattleSide): number {
  return segmentsFor(battle, side).reduce((s, x) => s + (x.tollsPaid || 0), 0);
}
/** Recompute both sides' FINAL casualties after a power step (deterministic).
 *  Each side's number is floored at its settled tolls, so a later recompute
 *  (aid arrival, maneuver entry, the other side's withdrawal) can never
 *  clobber a toll out of the final bill — the resolve path would otherwise
 *  underbill or wrongly release the locks. */
function recomputeCasualties(battle: Battle): void {
  const fold = battle.internal.relicFold;
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    const fresh = finalCasualties(battle[side], battle[other(side)], battle.forcePower[side], battle.forcePower[other(side)]);
    let toll = fresh;
    if (fold && (fold.attacker || fold.defender)) {
      // RELIC FOLD: own parts' protection/mending, the enemy parts'
      // casualty pressure, and Reincarnation's risen share of the dead.
      const foe = other(side);
      const losing = battle.forcePower[side] < battle.forcePower[foe];
      const own = relicStampMults(fold[side], losing);
      const foeM = relicStampMults(fold[foe], battle.forcePower[foe] < battle.forcePower[side]);
      const risen = fold[side]?.risenShare ?? 0;
      toll = Math.max(0, Math.round(fresh * own.self * foeM.foeCas * (1 - risen)));
    }
    battle.casualties[side] = Math.max(toll, settledTolls(battle, side));
  }
}

export type DecisionResult =
  | { ok: true; decision: BattleDecision; duplicate?: boolean }
  | { ok: false; error: string };

/**
 * THE single entry point for a mid-battle order (B12). Deterministic +
 * idempotent: one decision per window per side; re-issuing the same window is
 * a no-op that returns the existing record. All effects follow from
 * (entity, payload, now) — no randomness, no wallet, no free lunch.
 */
export function issueDecision(
  battle: Battle,
  side: BattleSide,
  windowId: string,
  action: BattleDecisionAction,
  now: number,
  reserves: BattleReserves,
  payload?: ReinforcePayload,
): DecisionResult {
  // RETREAT stays idempotent even after the battle is over: the one recorded
  // retreat per side is returned (the UI never double-orders an abort).
  if (action === "retreat") {
    const existingRetreat = battle.decisions.find((d) => d.side === side && d.action === "retreat");
    if (existingRetreat) return { ok: true, decision: existingRetreat, duplicate: true };
  }
  if (battle.status !== "active") return { ok: false, error: "This battle is already decided." };
  // RETREAT is the emergency abort — once the minimum elapsed time has passed
  // its beacon is always lit, window or no window (the UI shows it as a live
  // button, not a window choice). Append-only + idempotent: one retreat per
  // side, forever; re-issuing returns the recorded decision.
  if (action === "retreat") {
    const elapsedFrac = battle.durationMs > 0 ? (now - battle.startedAt) / battle.durationMs : 1;
    if (elapsedFrac < BATTLES_CONFIG.minRetreatElapsedFrac) return { ok: false, error: "Too soon to break off — hold the line." };
    const troops = Math.max(0, Math.trunc(battle[side].troops) || 0);
    // B10: the army is saved — the covering force (a fixed fraction, no matter
    // how bad the rout-risk) is left behind; the enemy carries its ticked toll
    // so far (they mostly held their ground). Battle ends as THIS side's loss.
    const ownCas = Math.min(troops, Math.max(1, Math.round(troops * BATTLES_CONFIG.retreatCasualtyFrac)));
    const enemyCas = liveCasualties(battle, other(side), now);
    const winSide = other(side);
    // Retreat ends the battle, but it must not erase deaths already paid:
    // floor both stamps at their settled tolls (a side that withdrew and
    // later retreats keeps its rearguard in the bill).
    battle.casualties[side] = Math.max(settledTolls(battle, side), ownCas);
    battle.casualties[winSide] = Math.max(settledTolls(battle, winSide), Math.min(Math.max(0, Math.trunc(battle[winSide].troops) || 0), enemyCas));
    battle.status = "resolved";
    battle.result = {
      outcome: winSide === "attacker" ? "attacker_victory" : "defender_victory",
      winnerColonyId: battle[winSide].colonyId,
      endedAt: now,
      endedBy: "retreat",
    };
    const decision: BattleDecision = {
      id: `d-retreat-${side}`,
      windowId: "",
      side,
      action: "retreat",
      issuedAt: now,
      effects: { kind: "retreat", casualties: { attacker: battle.casualties.attacker, defender: battle.casualties.defender }, endedAt: now },
    };
    battle.decisions.push(decision);
    return { ok: true, decision };
  }

  const existing = battle.decisions.find((d) => d.windowId === windowId);
  if (existing) {
    return existing.side === side
      ? { ok: true, decision: existing, duplicate: true }
      : { ok: false, error: "That decision window belongs to the other side." };
  }
  const win = battle.windows.find((w) => w.id === windowId);
  if (!win) return { ok: false, error: "Unknown decision window." };
  if (win.side !== side) return { ok: false, error: "That decision window belongs to the other side." };
  const closesAt = win.closesAt > win.opensAt ? win.closesAt : win.opensAt + windowDurationMs(battle.durationMs);
  if (now < win.opensAt || now >= closesAt) return { ok: false, error: "That decision window is closed." };

  switch (action) {
    case "hold":
      return { ok: true, decision: recordDecision(battle, win, side, "hold", now, { kind: "hold" }) };

    case "reinforce": {
      const heroes = payload?.heroes ?? [];
      const troops = Math.max(0, Math.trunc(payload?.troops ?? 0) || 0);
      if (heroes.length === 0 && troops === 0) return { ok: false, error: "Send something — a squad, troops, or both." };
      const cost = reinforceCost(heroes, troops);
      // reserves.reserveTroops is REAL uncommitted garrison weight (the API
      // builds it from availableWeight of the side's troop home) — never
      // ghost numbers. The engine validates; the caller commits the stamped
      // troopsAdded out of the real roster after the decision lands.
      if (cost.troops > reserves.reserveTroops) return { ok: false, error: "Not enough troops in the garrison." };
      if (cost.energy > reserves.energy) return { ok: false, error: "Not enough war energy this week." };
      // A hero already in EITHER committed squad — or locked by an aid beacon
      // (the responder's march commitment) — cannot be re-fieldsed here.
      const committed = new Set<string>([
        ...battle.attacker.heroSquad.map((h) => h.id),
        ...battle.defender.heroSquad.map((h) => h.id),
        ...battle.aidCalls.flatMap((c) => c.heroes.map((h) => h.id)),
      ]);
      const seen = new Set<string>();
      for (const h of heroes) {
        if (committed.has(h.id) || seen.has(h.id) || !reserves.reserveHeroIds.includes(h.id)) {
          return { ok: false, error: "A hero in that order is already committed, locked, or not in your reserve." };
        }
        seen.add(h.id);
      }
      battle[side].heroSquad.push(...heroes);
      battle[side].troops += troops;
      const powerBefore = battle.forcePower[side];
      recomputePowers(battle, now);
      recomputeCasualties(battle);
      const powerAdded = battle.forcePower[side] - powerBefore;
      const decision = recordDecision(battle, win, side, "reinforce", now, {
        kind: "reinforce",
        powerAdded,
        troopsAdded: troops,
        heroNames: heroes.map((h) => h.name),
        energySpent: cost.energy,
      });
      ensureEdgeWindow(battle, other(side), now);
      return { ok: true, decision };
    }

    case "withdrawal": {
      if (battle.decisions.some((d) => d.side === side && d.action === "withdrawal")) {
        return { ok: false, error: "Your main body is already withdrawing." };
      }
      const force = battle[side];
      const troops = Math.max(0, Math.trunc(force.troops) || 0);
      // B10: the covering force bleeds the moment the order lands — heavier the
      // more pressure the enemy is applying (gap), capped so it can't wipe us.
      const gap = powerGap(battle.forcePower[side], battle.forcePower[other(side)]);
      const frac = Math.min(
        BATTLES_CONFIG.withdrawalRearguardMaxFrac,
        BATTLES_CONFIG.withdrawalRearguardBase + BATTLES_CONFIG.withdrawalRearguardGapRise * gap,
      );
      const rearguard = Math.min(troops, Math.round(troops * frac));
      const troopsRemaining = troops - rearguard;
      force.troops = troopsRemaining;
      recomputePowers(battle, now);
      // The rearguard is charged NOW (the API settles it against the real
      // roster via settleToll); the fight goes on with the survivors.
      const remainingFight = finalCasualties(force, battle[other(side)], battle.forcePower[side], battle.forcePower[other(side)]);
      battle.casualties[side] = Math.min(troops, rearguard + remainingFight);
      // Recompute ONLY the other side, floored at its settled tolls: the
      // blanket recomputeCasualties would rebuild this side's number from
      // the reduced force and silently drop the rearguard toll we just
      // charged — and a fresh recompute must never forget a toll the other
      // side already paid either.
      const os = other(side);
      battle.casualties[os] = Math.max(settledTolls(battle, os), finalCasualties(battle[os], force, battle.forcePower[os], battle.forcePower[side]));
      const decision = recordDecision(battle, win, side, "withdrawal", now, {
        kind: "withdrawal",
        rearguardCasualties: rearguard,
        troopsRemaining: Math.max(0, troopsRemaining),
        powerAfter: battle.forcePower[side],
      });
      return { ok: true, decision };
    }

    case "callAid": {
      const open = battle.aidCalls.filter((c) => c.callerSide === side && (c.status === "awaiting" || c.status === "locked")).length;
      if (open >= BATTLES_CONFIG.maxAidPerSide) return { ok: false, error: "An aid call is already open for your side." };
      if (BATTLES_CONFIG.aidCallEnergy > reserves.energy) return { ok: false, error: "Not enough war energy to raise the beacon." };
      const arrivalAt = now + BATTLES_CONFIG.aidTravelDelayMs;
      const call: AidCall = {
        id: `aid-${battle.id}-${side}`,
        callerSide: side,
        // The colony that raised the beacon, by name — the aid row names it.
        callerName: battle[side].colonyName,
        issuedAt: now,
        arrivalAt,
        status: "awaiting",
        responder: null,
        heroes: [],
        weapons: [],
        troops: 0,
        fobStage: 0,
        power: 0,
      };
      battle.aidCalls.push(call);
      const decision = recordDecision(battle, win, side, "callAid", now, { kind: "callAid", aidCallId: call.id, arrivalAt, energySpent: BATTLES_CONFIG.aidCallEnergy });
      return { ok: true, decision };
    }
  }
  return { ok: false, error: "That order is not available here." };
}

/**
 * A teammate answers an aid call (B11): their force locks in IMMEDIATELY
 * (heroes committed, can't be withdrawn or re-fieldsed) and its power lands
 * at the call's arrivalAt (travel time over the links). Deterministic +
 * first-come: a locked call is answered. The responder's real cost (the §6
 * march energy per hero) is validated against `reserves` and stamped.
 */
export function respondToAid(battle: Battle, aidCallId: string, payload: AidResponsePayload, now: number, reserves: BattleReserves): DecisionResult {
  if (battle.status !== "active") return { ok: false, error: "This battle is already decided." };
  const call = battle.aidCalls.find((c) => c.id === aidCallId);
  if (!call) return { ok: false, error: "Unknown aid call." };
  if (call.status === "arrived") return { ok: false, error: "The aid has already arrived." };
  if (call.status === "locked") return { ok: false, error: "Another colony already answered this call." };
  const heroes = payload.heroes ?? [];
  const energyCost = heroes.length * BATTLES_CONFIG.aidRespondEnergyPerHero;
  if (energyCost > reserves.energy) return { ok: false, error: "Not enough war energy to march those heroes." };
  const marchTroops = Math.max(0, Math.trunc(payload.troops) || 0);
  if (marchTroops > reserves.reserveTroops) return { ok: false, error: "Not enough troops in the garrison to march." };
  for (const h of heroes) {
    if (battle.attacker.heroSquad.some((x) => x.id === h.id) || battle.defender.heroSquad.some((x) => x.id === h.id) || !reserves.reserveHeroIds.includes(h.id)) {
      return { ok: false, error: "A hero from that force is already committed to this battle." };
    }
  }
  const aidForce = forceLike(call.callerSide, payload);
  call.responder = { colonyId: payload.colonyId, colonyName: payload.colonyName };
  call.heroes = heroes;
  call.weapons = payload.weapons ?? [];
  call.troops = marchTroops;
  call.fobStage = payload.fobStage;
  call.power = computeForcePower({ ...aidForce, side: call.callerSide });
  call.status = "locked";
  battle.decisions.push({
    id: `d-aid-${call.id}`,
    windowId: `aid-${call.id}`,
    side: call.callerSide,
    action: "respondAid",
    issuedAt: now,
    effects: { kind: "respondAid", aidCallId: call.id, powerAdded: call.power, troopsAdded: call.troops, arrivalAt: call.arrivalAt, energySpent: energyCost },
  });
  return { ok: true, decision: battle.decisions[battle.decisions.length - 1] };
}

function forceLike(side: BattleSide, p: AidResponsePayload): CommittedForce {
  return {
    side,
    colonyId: p.colonyId,
    colonyName: p.colonyName,
    heroSquad: p.heroes ?? [],
    weapons: p.weapons ?? [],
    troops: Math.max(0, Math.trunc(p.troops) || 0),
    fobStage: p.fobStage,
  };
}

/**
 * Lazy aid arrivals: a locked aid force joins the caller's side the moment
 * its travel time is up (offline-safe — called from advanceBattles before the
 * resolve check, so a late arrival can still flip the outcome). The power
 * step then recomputes powers + casualties and opens the OTHER side's edge
 * window if the arrival pushed them into rout-risk. Returns arrivals landed.
 */
export function advanceAidArrivals(battle: Battle, now: number): number {
  let landed = 0;
  for (const call of battle.aidCalls) {
    if (call.status !== "locked") continue;
    if (now < call.arrivalAt) continue;
    call.status = "arrived";
    const side = call.callerSide;
    const force = battle[side];
    force.heroSquad.push(...call.heroes);
    for (const kit of call.weapons ?? []) {
      const hit = force.weapons.find((w) => w.family === kit.family && w.tier === kit.tier);
      if (hit) hit.count += kit.count;
      else force.weapons.push({ ...kit });
    }
    force.troops += call.troops;
    force.fobStage = Math.max(force.fobStage, call.fobStage); // the FOB grows with the aid
    recomputePowers(battle, now);
    recomputeCasualties(battle);
    ensureEdgeWindow(battle, other(side), now);
    landed += 1;
  }
  return landed;
}

/**
 * THE REINFORCEMENT BIN (owner Nov 26 2026; war/reinforcement-bin.ts):
 * when one of THIS colony's squads dies in the battle and the bin
 * supplies this side (the battle's stamped choice, else the bin's
 * standing default), the next squad out of the bin fills its place —
 * automatically, server-judged, offline-safe (called from
 * advanceBattles before the resolve check, so a late fill can still
 * flip the outcome — the aid-arrival discipline). The fill TRANSFERS
 * the squad's staging lock: the weight was committed out of the
 * garrison when the squad was staged, so nothing commits twice —
 * the stamped segment simply carries it from here, and the resolve
 * bills/releases it like any committed detachment. SHIPS SHORT by
 * construction: fills march one-for-one while the bin has squads,
 * then stop — never a refusal, never a fabricated body.
 *
 * Whose squads: this state's colony's ORIGINAL segments (initial /
 * maneuver / rally) in stamped order — a squad reads dead when the
 * side's ticking casualties, read at the colony's pro-rata share of
 * the side's committed weight, consume its full weight. V1 draws on
 * the Cradle garrison only: a side fighting out of a forward base
 * does not draw the bin (named seam in reinforcement-bin.ts).
 * Returns how many squads marched.
 */
export function advanceBinReinforcements(state: GameState, battle: Battle, now: number): number {
  if (battle.status !== "active") return 0;
  const myId = state.gameId ?? "";
  if (!myId) return 0;
  const bin = ensureReinforcementBin(state);
  if (bin.squads.length === 0) return 0;
  let marched = 0;
  for (const side of ["attacker", "defender"] as BattleSide[]) {
    const isMine = (s: RosterCommitSegment) =>
      s.colonyId === myId || (s.colonyId === undefined && battle[side].colonyId === myId);
    const originals = segmentsFor(battle, side).filter(
      (s) => s.kind === "initial" || s.kind === "maneuver" || s.kind === "rally",
    );
    const myOriginals = originals.filter(isMine);
    if (myOriginals.length === 0) continue;
    if (!myOriginals.some((s) => s.home.kind === "home")) continue; // the bin is a Cradle supply (v1)
    if (!binSupplyFor(battle, side, myId, bin)) continue;
    const totalOriginal = originals.reduce((n, s) => n + s.weight + s.tollsPaid, 0);
    const myWeight = myOriginals.reduce((n, s) => n + s.weight + s.tollsPaid, 0);
    if (totalOriginal <= 0 || myWeight <= 0) continue;
    const myLosses = liveCasualties(battle, side, now) * (myWeight / totalOriginal);
    const lost = squadsLost(
      myOriginals.map((s) => s.weight + s.tollsPaid),
      myLosses,
    );
    let fillsMade = (battle.binFills ?? []).filter((f) => f.side === side && f.colonyId === myId).length;
    while (lost > fillsMade && bin.squads.length > 0) {
      const squad = bin.squads.shift()!;
      stampRosterSegment(battle, side, {
        id: `rc-bin-${battle.id}-${side}-${squad.id}`,
        kind: "reinforcement",
        home: { kind: "home" },
        weight: squad.weight,
        tollsPaid: 0,
        colonyId: myId,
        committedAt: now,
      });
      battle[side].troops += squad.weight;
      (battle.binFills ??= []).push({
        side,
        colonyId: myId,
        colonyName: state.playerName || "An unnamed colony",
        squadName: squad.name,
        troops: squad.weight,
        at: now,
      });
      recomputePowers(battle, now);
      recomputeCasualties(battle);
      ensureEdgeWindow(battle, other(side), now);
      fillsMade += 1;
      marched += 1;
    }
  }
  return marched;
}

/**
 * Scheduled maneuver entries (alliances.md §2): the battle engine consumes
 * the plan as timed entry events. An unentered maneuver whose entry time has
 * come marches its committed weight into the sim, recomputes power +
 * casualties, and — for FLANK/REAR — opens its surprise window (halved when
 * the defender screened the vector). The entry is REVEALED: public intel
 * updates and the defender gets a response window (their reserve answers
 * through the normal B12 window flow). Deterministic; offline-safe (called
 * from advanceBattles before the resolve check, so a late entry can still
 * flip the outcome — same discipline as aid arrivals).
 */
export function advanceManeuverEntries(battle: Battle, now: number): number {
  const ps = battle.internal.planState;
  if (!ps || battle.status !== "active") return 0;
  let entered = 0;
  for (const e of ps.entries) {
    if (e.entered) continue;
    if (now < battle.startedAt + Math.max(0, e.enterAtMin) * 60_000) continue;
    e.entered = true;
    e.enteredAt = now;
    // The maneuver's weight was locked at plan-attach (or pledge, for rally
    // battles); marching it in is a sim move, not a roster move (no new
    // commit, no double-lock). Entries carry their own weight; the segment
    // lookup is the legacy path for pre-weight entries.
    const seg = segmentsFor(battle, ps.side).find((s) => s.kind === "maneuver" && s.vector === e.vector);
    const w = Math.max(0, Math.trunc(e.weight ?? seg?.weight ?? 0) || 0);
    const force = battle[ps.side];
    force.troops += w;
    const screened = !!ps.screens[e.vector];
    if (e.vector === "FLANK_LEFT" || e.vector === "FLANK_RIGHT" || e.vector === "REAR") {
      e.surpriseUntil = now + BATTLES_CONFIG.maneuverSurpriseWindowMs;
      e.screenedAtEntry = screened;
    }
    recomputePowers(battle, now);
    recomputeCasualties(battle);
    if (battle.maneuverIntel) {
      battle.maneuverIntel.entered.push({ id: e.maneuverId, vector: e.vector, troops: w, enteredAt: now });
      battle.maneuverIntel.unentered = Math.max(0, battle.maneuverIntel.unentered - 1);
    }
    // The defender sees the vector hit and gets a response window — commit
    // the reserve to meet it, or hold. (MAIN needs none: it was visible at T+0.)
    if (e.vector !== "MAIN") {
      const ds = other(ps.side);
      const dur = windowDurationMs(battle.durationMs);
      battle.windows.push({
        id: `w-response-${e.maneuverId}`,
        kind: "response",
        side: ds,
        opensAt: now,
        closesAt: now + dur,
      });
      ensureEdgeWindow(battle, ds, now);
    }
    entered += 1;
  }
  return entered;
}

export type ScreenResult =
  | { ok: true; energySpent: number; duplicate?: boolean }
  | { ok: false; error: string };

/**
 * Post pickets on a vector (alliances.md §2 counter-play): the defender's
 * blind answer to a hidden plan. Screens are standing orders, not
 * window-gated — the defender may screen any time while the battle runs,
 * without knowing the plan. One screen per vector (re-posting is a no-op);
 * each costs screenEnergyCost war energy, so screening every vector blind
 * is a real gamble. A screened FLANK/REAR entry fights at half surprise.
 */

/** Attach a rally battle plan (alliances.md §2) — the standalone seam the future
 *  rally UI calls. One plan per battle; illegal plans are rejected BEFORE
 *  anything is pledged (validateBattlePlan), and the pledge is all-or-nothing:
 *  every maneuver's weight is committed out of the side's real roster at
 *  attach time ("pledged troops leave the garrison on pledge, not on launch"),
 *  stamped as one segment per vector. The plan itself (vectors + timing) stays
 *  hidden in internal.planState; battle.maneuverIntel publishes ONLY the
 *  pledged composition at launch. Timed entries march in via
 *  advanceManeuverEntries; the defender answers with screens (screenVector)
 *  and response windows.
 *
 *  `home` is the side's troop home — the caller resolves it with
 *  sideHomeFor(battle, side) and falls back to the colony's own garrison when
 *  the side has no stamped home yet. No alliance code is assumed: this is the
 *  battle-level primitive. */
export type AttachPlanResult =
  | { ok: true; planId: string }
  | { ok: false; error: string };

export interface AttachPlanOptions {
  /** Precommitted mode (rally launches): the force was already committed when
   *  the pledges locked, so the plan is a SIM-ONLY partition of that pool —
   *  no roster commits, no maneuver segments, entries march their weight in
   *  on schedule without touching the garrison again. */
  precommitted?: boolean;
  /** The full precommitted pool weight (the pledged force). Required with
   *  precommitted — the plan may not pledge more than the rally holds. */
  pledgedWeight?: number;
  /** Intel composition override (scouts report the muster, not the plan).
   *  Defaults to planComposition(plan). */
  composition?: Record<string, number>;
}

export function attachBattlePlan(
  state: GameState,
  battle: Battle,
  side: BattleSide,
  plan: BattlePlan,
  home: RosterHome,
  now: number,
  reserves?: BattleReserves,
  opts?: AttachPlanOptions,
): AttachPlanResult {
  if (battle.status !== "active") return { ok: false, error: "This battle is already decided." };
  if (battle.internal.planState) return { ok: false, error: "A battle plan is already attached to this fight." };
  const errors = validateBattlePlan(plan, battle.durationMs);
  if (errors.length > 0) return { ok: false, error: errors[0] };
  const need = planWeight(plan);
  if (opts?.precommitted) {
    const pool = opts.pledgedWeight ?? 0;
    if (need > pool) {
      return { ok: false, error: `The plan pledges ${need} troop weight but the rally holds ${pool}.` };
    }
    // Precommitted: the pledges already left the garrison when they were made.
    // The unplanned remainder holds the field at T+0; the entries march in on
    // schedule as sim moves — nothing commits twice.
    const force = side === "attacker" ? battle.attacker : battle.defender;
    force.troops = Math.max(0, force.troops - need);
  } else {
    const have = reserves?.reserveTroops ?? 0;
    if (need > have) {
      return { ok: false, error: `The plan pledges ${need} troop weight but the garrison holds ${have}.` };
    }
    // All-or-nothing: synchronous and pre-validated against the same roster the
    // reserves were read from, so every maneuver's commit lands — a short commit
    // here is a can't-happen that rejects the whole plan rather than pledging half.
    for (const m of plan.maneuvers) {
      const w = maneuverWeight(m);
      const got = commitRosterWeight(state, home, w);
      if (got < w) return { ok: false, error: "The garrison shifted mid-pledge — the plan was rejected." };
      stampRosterSegment(battle, side, {
        id: `${plan.id}:${m.id}`,
        kind: "maneuver",
        home,
        vector: m.vector,
        weight: got,
        tollsPaid: 0,
        committedAt: now,
      });
    }
  }
  battle.internal.planState = {
    side,
    planId: plan.id,
    attachedAt: now,
    entries: plan.maneuvers.map((m) => ({
      maneuverId: m.id,
      vector: m.vector,
      enterAtMin: m.enterAtMin,
      entered: false,
      weight: maneuverWeight(m),
    })),
    screens: {},
  };
  battle.maneuverIntel = {
    side,
    composition: opts?.composition ?? planComposition(plan),
    entered: [],
    unentered: plan.maneuvers.length,
  };
  return { ok: true, planId: plan.id };
}
export function screenVector(
  battle: Battle,
  side: BattleSide,
  vector: ManeuverVector,
  now: number,
  reserves: BattleReserves,
): ScreenResult {
  if (battle.status !== "active") return { ok: false, error: "This battle is already decided." };
  const ps = battle.internal.planState;
  if (!ps) return { ok: false, error: "There is no battle plan to screen against." };
  if (side === ps.side) return { ok: false, error: "You wrote this plan — there is nothing to screen." };
  const valid: ManeuverVector[] = ["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"];
  if (!valid.includes(vector)) return { ok: false, error: "Unknown entry vector." };
  if (ps.screens[vector]) return { ok: true, energySpent: 0, duplicate: true };
  if (BATTLES_CONFIG.screenEnergyCost > reserves.energy) {
    return { ok: false, error: "Not enough war energy to post pickets." };
  }
  ps.screens[vector] = { at: now };
  return { ok: true, energySpent: BATTLES_CONFIG.screenEnergyCost };
}

/** Resolve a battle when its wall-clock end arrives (deterministic; called by
 *  advanceBattles; a retreat already sets the same fields via issueDecision). */
function resolveScheduled(battle: Battle): void {
  // Settle timed modifiers BEFORE the verdict: an expired surprise window
  // must not leak into the outcome (stamped casualties keep the flank's
  // extra damage — that really happened — but the final power comparison
  // is fought at base strength).
  recomputePowers(battle, battleEndAt(battle));
  battle.status = "resolved";
  battle.result = {
    outcome: outcomeFor(battle.forcePower.attacker, battle.forcePower.defender),
    endedAt: battleEndAt(battle),
    endedBy: "scheduled",
  };
  const out = battle.result.outcome;
  if (out === "attacker_victory") battle.result.winnerColonyId = battle.attacker.colonyId;
  else if (out === "defender_victory") battle.result.winnerColonyId = battle.defender.colonyId;
}

/** Append a battle's ledger report exactly once (idempotent — a crash between
 *  resolve and append cannot orphan a report; repeated ticks never double it). */
export function appendReportOnce(state: GameState, battle: Battle): void {
  if (!Array.isArray(state.battleReports)) state.battleReports = [];
  if (state.battleReports.some((r) => r && r.battleId === battle.id)) return;
  state.battleReports.push(buildReport(battle));
}

// ============================================================================
// §6 THE LIVE VIEW — everything the Battles tab renders, purely derived
// ============================================================================

/** Summed casualty tolls already CHARGED by decisions (withdrawal rearguard,
 *  retreat) at or before `now` — the live ticker floors at these, so a
 *  rearguard that bleeds mid-battle shows up immediately, deterministically. */
export function immediateToll(battle: Battle, side: BattleSide, now: number): number {
  let total = 0;
  for (const d of battle.decisions) {
    if (d.side !== side || d.issuedAt > now) continue;
    const e = d.effects;
    if (e.kind === "withdrawal") total += e.rearguardCasualties;
    else if (e.kind === "retreat") total += e.casualties[side];
  }
  return total;
}

/** Casualties ticked so far: advances one resolution interval at a time toward
 *  the current final toll (re-determined at every power step), and never below
 *  what decisions have already charged. Resolved battles read their final. */
export function liveCasualties(battle: Battle, side: BattleSide, now: number): number {
  const final = battle.casualties[side];
  if (battle.status !== "active" || now >= battleEndAt(battle)) return final;
  const elapsed = Math.max(0, now - battle.startedAt);
  const totalIntervals = Math.max(1, Math.ceil(battle.durationMs / BATTLES_CONFIG.resolutionIntervalMs));
  const done = Math.max(0, Math.min(totalIntervals - 1, Math.floor(elapsed / BATTLES_CONFIG.resolutionIntervalMs)));
  const ticked = Math.round(final * ((done + 1) / totalIntervals));
  return Math.min(final, Math.max(ticked, immediateToll(battle, side, now)));
}

/** The live state chip — a pure function of the power gap (§15.4). */
export function stateChip(gap: number): "stalemate" | "pressing" | "rout-risk" {
  if (gap < BATTLES_CONFIG.chipStalemateGap) return "stalemate";
  if (gap < BATTLES_CONFIG.chipPressingGap) return "pressing";
  return "rout-risk";
}

/** The shifting line: attacker win-probability, deterministic, starting
 *  near-neutral and moving toward the stronger side as the grind unfolds. */
export function attackerWinProb(pa: number, pd: number, elapsedFrac: number): number {
  const total = Math.max(1, pa + pd);
  const margin = (pa - pd) / total; // −1..1
  const reveal = 0.6 + 0.4 * Math.max(0, Math.min(1, elapsedFrac));
  return Math.max(0.05, Math.min(0.95, 0.5 + 0.5 * margin * reveal));
}

/** One pure snapshot of a battle at `now` — the single shape the Battles tab
 *  (list + detail) renders. Client and server call the SAME function, so the
 *  ticking view is provably the server's resolution math. */
export function battleMoment(battle: Battle, now: number): BattleMoment {
  const end = battleEndAt(battle);
  const elapsedMs = battle.status === "active" ? Math.max(0, Math.min(now - battle.startedAt, battle.durationMs)) : battle.durationMs;
  const remainingMs = Math.max(0, end - now);
  const elapsedFrac = battle.durationMs > 0 ? Math.max(0, Math.min(1, elapsedMs / battle.durationMs)) : 1;
  const gap = powerGap(battle.forcePower.attacker, battle.forcePower.defender);
  return {
    elapsedMs,
    remainingMs,
    elapsedFrac,
    chip: stateChip(gap),
    attackerWinProb: attackerWinProb(battle.forcePower.attacker, battle.forcePower.defender, elapsedFrac),
    casualties: {
      attacker: liveCasualties(battle, "attacker", now),
      defender: liveCasualties(battle, "defender", now),
    },
    gap,
    windows: windowsForView(battle, now),
    aidCalls: battle.aidCalls.map((c) => ({
      id: c.id,
      callerSide: c.callerSide,
      callerName: c.callerName ?? (c.callerSide === "attacker" ? battle.attacker.colonyName : battle.defender.colonyName),
      status: c.status,
      arrivalAt: c.arrivalAt,
      power: c.power,
      responderColonyName: c.responder?.colonyName,
      heroNames: c.heroes.map((h) => h.name),
    })),
  };
}

/** Public payload mapper — strips every server-only internal (publicState
 *  calls this per battle). The observable composition, power, odds and ticks
 *  are public by design (§15.4 — the strategic tool); `internal` is reserved
 *  for server-private bookkeeping and NEVER leaves the server. */
export function battlePublicView(battle: Battle): Battle {
  const { internal: _internal, ...pub } = battle;
  void _internal;
  // The replay viewer gets the replay-safe slice: entered maneuvers fully
  // visible, posted screens timestamped, unentered vectors hidden (count
  // only). The plan itself never leaves the server.
  const ps = battle.internal?.planState;
  if (ps) {
    const entries: ReplayEntryIntel[] = ps.entries
      .filter((e) => e.entered)
      .map((e) => ({
        vector: e.vector,
        entered: true as const,
        enteredAt: e.enteredAt,
        surpriseUntil: e.surpriseUntil,
        screenedAtEntry: e.screenedAtEntry,
        weight: e.weight,
      }));
    (pub as Battle).replayIntel = {
      side: ps.side,
      entries,
      unentered: ps.entries.filter((e) => !e.entered).length,
      screens: { ...ps.screens },
    };
  }
  return pub as Battle;
}
// ============================================================================
// i18n helper — render-time view of the resolved-battle Chronicle line.
// logBattle above keeps writing English; keys live in cfg.battleeng.*.
// ============================================================================
import type { T } from "../i18n/types";

/** "⚔️ The battle at {zoneName} is decided — …" for one outcome. */
export function battleResolvedLogLineT(t: T, b: Battle): string {
  const out = b.result?.outcome ?? "standoff";
  const casualties = b.casualties.attacker + b.casualties.defender;
  if (out === "attacker_victory")
    return t(
      "cfg.battleeng.logBattle.attackerVictory",
      `⚔️ The battle at ${b.zoneName} is decided — ${b.attacker.colonyName} breaks the line. ${casualties} casualties between them.`,
      { zoneName: b.zoneName, attackerName: b.attacker.colonyName, casualties },
    );
  if (out === "defender_victory")
    return t(
      "cfg.battleeng.logBattle.defenderVictory",
      `⚔️ The battle at ${b.zoneName} is decided — ${b.defender.colonyName} holds the ground. ${casualties} casualties between them.`,
      { zoneName: b.zoneName, defenderName: b.defender.colonyName, casualties },
    );
  return t(
    "cfg.battleeng.logBattle.standoff",
    `⚔️ The battle at ${b.zoneName} is decided — both sides break off. ${casualties} casualties between them.`,
    { zoneName: b.zoneName, casualties },
  );
}
