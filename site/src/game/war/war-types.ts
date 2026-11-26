// WAR TYPES — the real-time battle engine's entity shapes + every tunable
// constant (design/battle-side-rvr-spec.md §15, B1/B4 ratified 2026-09-12).
//
// The battle engine IS The Fall's engine: a persistent battle entity that
// resolves over real time from strength inputs, offline-safe and lazily
// resolved in advance()-style ticks — the foundation the prologue ("The Fall")
// and the later server-vs-server war both run on (opening-prologue-spec §5/§15).
//
// PLACEMENT NOTE (v1): battles live PER-COLONY on the GameState this slice
// (the prologue is a solo story — the player's colony IS the protagonist; the
// world-level war ledger, data/world-<id>.json with every colony watching every
// front, arrives with war Phase 1 proper). The engine itself is world-agnostic
// pure math, so it ports unchanged.
//
// STRENGTH-INPUT DISCIPLINE (§15 B4 — the ONLY inputs, ratified):
//   hero stats + squad skills + weapon family/tier + FOB-stage ceiling +
//   supply-weighted troop counts. Nothing else. In particular:
//     • The committed forces are SNAPSHOTS (hero stats/skills flattened at
//       commit time) — the engine receives hero data as VALUES, never by
//       importing the hero catalog, so no wallet/currency/storefront field
//       can ever be inside the formula by construction (asserted by tests).
//     • No purchase vocabulary exists in this module or battle-engine.ts —
//       the static no-purchasable-term assertion scans both sources.
//     • No Math.random anywhere: outcome, power, duration, casualties and
//       every live tick are pure functions of (entity, now). Deterministic.
//
// Pure module: imports only type-only references; zero runtime imports so the
// client can render the same live view the server resolves.
import type { WeaponTier, WeaponType } from "../armory";

// ============================================================================
// §0 CONFIG — ONE block for every tunable number (B1 constants not contracts —
// calibration may change the numbers, never the rules).
// ============================================================================
export const BATTLES_CONFIG = {
  // ---- B1 duration curve (owner-ratified 2026-09-12, exact form) ----
  //   durationMs = base(20 min) × (1 + log₂(1 + totalPower/k)) ÷ (1 + 3 × gap)
  //   clamped [5 min, 8 h]. Small or one-sided fights end in minutes; large,
  //   evenly-matched fights grind for hours. `k` (SIZE_SCALE_K) is the
  //   calibration knob: it sets which force scale reads as "large". With
  //   k = 400, a top-end prologue force (~10k power/side) grinds ~2.5 h; the
  //   8 h clamp is the hard safety ceiling for true slugfests.
  baseDurationMs: 20 * 60_000,
  sizeScaleK: 400,
  gapDivisor: 3,
  minDurationMs: 5 * 60_000,
  maxDurationMs: 8 * 60 * 60_000,
  // ---- Casualty model (calibration-pending; rules stable) ----
  // Winner/loser final casualty FRACTIONS of committed troops, by power gap
  // (gap = |Pa−Pd| / max(Pa,Pd) ∈ 0..1). A hopeless defense bleeds hard; the
  // stronger side pays scale-of-war attrition. A standoff (equal power) bleeds
  // both sides at the standoff fraction. Hero-skill adjustments (damage
  // reduction / enemy guard penalty) then multiply the fraction.
  casualtyWinBase: 0.12,
  casualtyWinGapDrop: 0.08, // winner fraction falls with the gap: 0.12 → 0.04
  casualtyLoseBase: 0.3,
  casualtyLoseGapRise: 0.45, // loser fraction rises with the gap: 0.30 → 0.75
  casualtyStandoff: 0.22,
  casualtyMaxFrac: 0.95,
  // ---- Live view (B2) ----
  /** Casualties tick on this cadence — the live view's "resolution interval". */
  resolutionIntervalMs: 60_000,
  /** State chip thresholds (pure function of the power gap): below → the
   *  battle reads Stalemate; below this → Pressing (one side grinding
   *  forward); at/above → Rout risk for the weaker side. */
  chipStalemateGap: 0.1,
  chipPressingGap: 0.4,
  // ---- Hero term (B4: hero stats + squad skills + L3 spec) ----
  /** +12% hero power per earned level above 1 (the proven curve, war-flavored). */
  heroLevelScale: 0.12,
  /** Attribute weights over the four war attributes (calibration). */
  heroAttrWeights: { power: 1, guard: 0.8, presence: 0.7, craft: 0.1 } as const,
  /** L3 specialization multipliers (brief §4 — Vanguard offensive, Hearthward
   *  defensive, Courser is speed/economy: no combat power of its own). */
  heroSpecMults: { vanguard: 1.15, hearthward: 1.1, courser: 1 } as const,
  // ---- Weapon term (B4: weapon family/tier, kits committed) ----
  /** Stat weights over the four published weapon stats (armory WEAPON_BASE_STATS
   *  × the published tier multiplier ×1.5/×2.2/×3.2). */
  weaponStatWeights: { power: 2, precision: 1.5, guard: 1.5, logistics: 1 } as const,
  // ---- Troop term (B4: supply-weighted troop counts) ----
  /** Power per supply-weight of troops (calibration — the mass layer). */
  troopPowerPerTroop: 0.4,
  /** FOB-stage CEILING tables (§12.4 — the FOB sets the ceiling on what can be
   *  fielded: stage 0 = no FOB/home garrison; 1 Landing Pad · 2 Garrison ·
   *  3 Foundry · 4 Arsenal/Citadel). fobMaxTier caps weapon hardware; the
   *  troop cap bounds how much of your supply-weight can be brought to bear
   *  (the rest queues behind the front — real supply, no combat power). */
  fobMaxTierByStage: [1, 1, 2, 3, 4] as const, // index = FOB stage 0..4
  fobTroopCapByStage: [100, 150, 250, 400, 600] as const,
  // ---- Decision windows (B12 — windows, not APM; ratified 2026-09-12) ----
  // Decisions happen at resolution MILESTONES, not by reflex: over the battle's
  // duration each side may issue ONE consequential order per window (reinforce /
  // hold / steady withdrawal / retreat / call aid). Windows are stamped
  // deterministically at commit (milestones for both sides) + appended by
  // power-affecting decisions (edge windows for the side that just fell behind).
  /** The elapsed-fraction milestones that open a window for BOTH sides. */
  windowMilestoneFracs: [0.25, 0.5, 0.75] as const,
  /** A window stays open 12% of the battle (calibration), clamped. */
  windowDurationFrac: 0.12,
  windowMinMs: 2 * 60_000,
  windowMaxMs: 15 * 60_000,
  /** PACING LEVER (The Fall Act I, 2026-09-23): the FIRST opening of a battle
   *  stays open at least this long. The 12% rule gives the opening decision of
   *  the Act I fight 4:47 — the player meets it at +0:30 while a narrator
   *  paragraph is still being read. 8:00 is the read-the-queue-and-decide
   *  budget: two script lines at ~15 s, the first look at five orders, and a
   *  typed troop count, with room to spare. It applies to each side's earliest
   *  opening ONLY (never a later one), and is capped by the next opening's
   *  opensAt (and by the battle's own end) so no two openings ever overlap. */
  windowFirstOpeningFloorMs: 8 * 60_000,
  /** An EDGE window opens for a side when the power gap against it reads
   *  rout-risk (same threshold as chipPressingGap) — the "getting pummeled"
   *  teaching moment (opening-prologue §12.3), survivable first. */
  edgeWindowGap: 0.4,
  /** How long after the rout-risk state is reached the edge window opens. */
  edgeWindowDelayMs: 30_000,
  /** Retreat is never instant and never free (B10): allowed only after this
   *  fraction of the battle has elapsed, and it always bleeds a rearguard. */
  minRetreatElapsedFrac: 0.1,
  // ---- Reinforcement & aid-call real costs (the §6 server valves, mirrored —
  // the war-energy number below IS war-energy.ts ACTION_ENERGY_COSTS.march, the
  // same non-extendable pool; the engine mirrors it so it can validate purely) —
  reinforcementEnergyPerHero: 20, // §6 march action cost, per hero committed
  aidCallEnergy: 10, // §6 shield/haul floor — the caller pays to raise the beacon
  aidRespondEnergyPerHero: 20, // responders march their heroes (the same §6 cost)
  /** Aid arrivals ride travel time over the links (§13) — a single calibration
   *  delay now; the per-link table lands with war Phase 1. */
  aidTravelDelayMs: 10 * 60_000,
  /** One open aid call per side per battle (coordination, never a bypass). */
  maxAidPerSide: 1,
  // ---- Withdrawal & retreat casualty model (B10 — rearguard cost vs. army) ----
  /** Steady withdrawal: the covering force bleeds the moment the order lands —
   *  base toll at no pressure, rising with the enemy's advantage (gap). */
  withdrawalRearguardBase: 0.12,
  withdrawalRearguardGapRise: 0.2,
  withdrawalRearguardMaxFrac: 0.35,
  /** After the rearguard is bled, the main body is gone — the side fights on
   *  with the survivors (troop term drops; the battle still ends on schedule). */
  /** Retreat (B10): the army is saved — only this fraction is left behind as
   *  the covering force, no matter how bad the rout-risk was. */
  retreatCasualtyFrac: 0.08,
  // ---- Rally maneuvers (alliances.md §2 — the battle plan) ----
  /** Max maneuvers per plan: MAIN + 3. Plans stay legible. */
  maneuverMaxCount: 4,
  /** FLANK/REAR enter hidden; on entry they fight surprised for this long. */
  maneuverSurpriseWindowMs: 5 * 60_000,
  /** Surprise power multiplier while the window is open. */
  maneuverSurpriseMult: 1.25,
  /** A screened vector halves the surprise (early warning). */
  maneuverScreenedMult: 1.125,
  /** REAR needs its logistics tail: this fraction of the maneuver's weight. */
  maneuverRearWardenFrac: 0.2,
  /** Posting pickets on a vector (the defender's blind counter-play). */
  screenEnergyCost: 5,
} as const;

// ============================================================================
// §1 TYPES
// ============================================================================

export type BattleSide = "attacker" | "defender";
/** Per-battle outcome — the deterministic result of the strength comparison. */
export type BattleOutcome = "attacker_victory" | "defender_victory" | "standoff";
export type BattleStatus = "active" | "resolved";
/** The war layer's 4-stage FOB + the none stage (0) for garrison/home ground. */
export type FobStage = 0 | 1 | 2 | 3 | 4;

/** One hero as COMMITTED — stat/skill snapshot flattened at commit time
 *  (persistent-world rule: the battle resolves against what was launched, even
 *  if the hero levels mid-fight). The engine reads ONLY these fields; it never
 *  imports the hero catalog (snapshot-by-value keeps the strength formula on
 *  the ratified §15 B4 inputs and structurally wallet-free). */
export interface BattleHeroSnapshot {
  id: string;
  name: string;
  role: "tank" | "damage" | "support" | "utility" | "econwar";
  level: number;
  attributes: { power: number; guard: number; craft: number; presence: number };
  specialization: "vanguard" | "hearthward" | "courser" | null;
  /** LOADOUT (2026-09-30): the bearer's worn weapon/armor, RESOLVED at
   *  snapshot time by the server (engine.resolveHeroEquipment) — deltas in
   *  hero-attribute space plus item identity for the report. The snapshot is
   *  the lock: later loadout edits can't rewrite a joined battle. */
  equipped?: BattleHeroEquipment;
  /** HERO GEAR (design/hero-gear.md): the hero's worn signature armor +
   *  modifier, RESOLVED at snapshot time by the server
   *  (engine.resolveHeroGear) — piece identity for scouting and the
   *  report. The bends themselves are already folded into `skills`
   *  below by engine.applyHeroGearToSnapshot; this block is how a
   *  battlefield report can name the rack (the adaptability ruling:
   *  scouting reads racks, not just lineups). Absent = bare hero. */
  gear?: BattleHeroGear;
  /** The squad skills that fire this battle (decision-window action mapping —
   *  B12 — arrives later; v1 commits every skill's published numbers). */
  skills: {
    id: string;
    name: string;
    /** Offensive/defensive strength (adds to this hero's power share). */
    strength?: number;
    /** Enemy effective guard penalty — raises the ENEMY side's casualties. */
    guardPenalty?: number;
    /** Friendly damage reduction — lowers THIS side's casualties. */
    damageReduction?: number;
    /** Scoring-only skills (capture/haul) — no combat power in v1. */
    scoring?: number;
    /** Energy cost reduction — carried for the decision-window cost
     *  path (B12); no engine consumer reads it yet, the same status the
     *  base skills' own costReduction values have always had. Gear
     *  bends fold into it here so the number is never lost. */
    costReduction?: number;
  }[];
}

/** A hero's worn HERO GEAR at battle time — identity only (name/grade/
 *  pattern). The numeric bends are folded into the snapshot's skills at
 *  resolve time; this block exists so any surface that can inspect the
 *  hero — friend or enemy — can read the rack. */
export interface BattleHeroGear {
  armor?: { itemId: string; defId: string; name: string; grade: string };
  modifier?: { itemId: string; defId: string; name: string; grade: string };
}

/** A hero's worn weapon/armor at battle time — resolved deltas, never live refs. */
export interface BattleHeroEquipment {
  weapon?: { itemId: string; name: string; grade: string };
  armor?: { itemId: string; name: string; grade: string };
  /** power/guard deltas in hero-attribute space (the axes forge and hero
   *  stats share by meaning). heroUnitPower folds these into attributes. */
  attrs: { power: number; guard: number };
}

/** One committed weapon KIT: a war-role family at a tier, × how many fielded. */
export interface CommittedWeapon {
  family: WeaponType;
  tier: WeaponTier;
  count: number;
}

/** Everything one side brought to the fight — the §15 B4 input set, complete.
 *  `troops` is the supply-weighted troop count (the war layer computes it from
 *  the colony's war-supply ledger; the engine treats the number as given). */
export interface CommittedForce {
  side: BattleSide;
  colonyId: string;
  colonyName: string;
  heroSquad: BattleHeroSnapshot[];
  weapons: CommittedWeapon[];
  troops: number;
  /** FOB stage at commit — sets the hardware + staging ceilings (§12.4). */
  fobStage: FobStage;
}

/** THE REINFORCEMENT BIN (owner Nov 26 2026) — one colony's choice,
 *  stamped on the battle at its start: does this colony's bin supply
 *  this side? Per-colony because a rally side carries many colonies —
 *  each commander's bin answers for his own squads. A side/colony
 *  with no stamped choice reads the bin's standing default live
 *  (war/reinforcement-bin.ts). Public: the choice is the player's
 *  own, and the war board reads it. */
export interface BinSupplyChoice {
  side: BattleSide;
  colonyId: string;
  enabled: boolean;
}

/** One bin fill that actually marched (war/reinforcement-bin.ts's
 *  judge, inside advanceBattles): a squad out of the bin filled a
 *  dead squad's place. Public ledger — the war board's reinforcement
 *  postings read it, and the count per (side, colony) is the judge's
 *  own idempotency book (fills never double-march). */
export interface BinFillRecord {
  side: BattleSide;
  colonyId: string;
  colonyName: string;
  squadName: string;
  /** Supply weight that marched (the battle engine's troop unit). */
  troops: number;
  at: number;
}

/** BATTLE / LOSS COMPENSATION (owner Nov 26 2026): the three doors a
 *  judged loss can be answered through — mismatch (a one-sided wipe,
 *  anywhere), war (cross-server + beachhead theaters, both sides),
 *  defense (a colony defender wiped with everything at risk). See
 *  war/compensation.ts. */
export type CompensationDoor = "mismatch" | "war" | "defense";

/** One compensation granted in this battle (war/compensation.ts's
 *  judge, inside advanceBattles). Public ledger — the war board reads
 *  it, and the per-colony line is the judge's own idempotency book
 *  (a colony is never judged twice for the same battle). */
export interface CompensationRecord {
  colonyId: string;
  colonyName: string;
  door: CompensationDoor;
  /** Real judged troops this colony lost in the battle. */
  losses: number;
  supplies: number;
  codices: number;
  /** The claimable mail package this line paid into. */
  packageId: string;
  at: number;
}

/** The battle entity — a persistent timeline, resolved lazily like everything
 *  else in this game (offline-safe; `advanceBattles` in battle-engine.ts). */
export interface Battle {
  id: string;
  /** Battleground identity. v1 treats the zone as an opaque label pair — the
   *  contested-map linkage (zone-state transitions, §5/B5) arrives with war
   *  Phase 1. The prologue stamps its own fronts. */
  zoneId: string;
  zoneName: string;
  attacker: CommittedForce;
  defender: CommittedForce;
  /** §15 B4 strength out — computed purely at commit. */
  forcePower: { attacker: number; defender: number };
  /** B1 duration curve result (ms), clamped [5 min, 8 h]. */
  durationMs: number;
  startedAt: number; // epoch ms
  status: BattleStatus;
  result: BattleResult | null; // null while active
  /** FINAL casualties per side (troop-equivalents) — determined at commit and
   *  re-determined at every power step (decision effects); the live view ticks
   *  toward the current final per resolution interval. */
  casualties: { attacker: number; defender: number };
  /** B12 decision windows — stamped deterministically at commit (milestones
   *  for both sides + an edge window when the opening gap reads rout-risk)
   *  and appended by power-affecting decisions (the newly-losing side gets
   *  its edge window). */
  windows: BattleWindow[];
  /** The append-only decision ledger — one entry per window per side, never
   *  mutated, never double-issued (idempotent re-application is a no-op). */
  decisions: BattleDecision[];
  /** B11 aid beacons (≤ maxAidPerSide per side). */
  aidCalls: AidCall[];
  /** THE REINFORCEMENT BIN (owner Nov 26 2026): per-colony supply
   *  choices stamped at this battle's start (the toggle on the
   *  battle + rally doors). Absent entry = the colony's standing
   *  bin default rules. See war/reinforcement-bin.ts. */
  binSupply?: BinSupplyChoice[];
  /** Bin fills that marched in this battle (public ledger — the
   *  war board's reinforcement postings read it). */
  binFills?: BinFillRecord[];
  /** Compensation granted in this battle (public ledger — see
   *  CompensationRecord). */
  compensation?: CompensationRecord[];
  /** Rally battles: which alliance's war band marched (alliances.md §2). The
   *  memorial plaques read this + the per-pledger roster segments. */
  allianceId?: string;
  /** ARENA (arena-market.md Part I): true unless BOTH sides opted into troop
   *  stakes on a mutual-stakes bout. Bloodless battles compute casualties
   *  (the engine runs for real) but never apply them — no roster kills, no
   *  tolls, no loot/XP/supply movement. Ships in the public view so the UI
   *  can label the mode unmistakably. Defaults true for non-arena battles
   *  (their casualties bill through the normal paths). */
  bloodless: boolean;
  /** ARENA (arena-market.md Part I): set on arena bouts only. Marks the
   *  battle as a practice/stakes bout: never grants loot/XP/supplies, never
   *  charges decision energy, artifacts and heroes are never at risk. Ships
   *  in the public view (top-level, not internal) for the same reason. */
  arena?: {
    challengeId: string;
    /** The season key the bout counts toward (seasonFor at creation). */
    season: string;
    /** Mutual-stakes bouts only: both colonies agreed troops die. */
    stakes: boolean;
  };
  /** Server-only internals — STRIPPED from every public payload
   *  (battlePublicView). Nothing about power/odds is hidden; this block is
   *  reserved for future server-private bookkeeping (reinforcement queues,
   *  B3/B11/B12) so this slice already owns the strip seam. */
  internal: {
    committedAt: number;
    /** COMPENSATION (owner Nov 26 2026): the commit-time strengths —
     *  folded powers + headcounts as createBattle stamped them, before
     *  any mid-battle arrival/fill/entry could drift the live figures.
     *  The mismatch judge reads the fight-start truth from here.
     *  Absent on battles created before the stamp existed; the judge
     *  falls back to segment committed weight, then live power. */
    startPower?: { attacker: number; defender: number };
    startTroops?: { attacker: number; defender: number };
    /** Roster-commit SEGMENTS (war/roster-commit.ts): every detachment of REAL
     *  troops locked out of a roster for this battle — the initial force,
     *  mid-battle reinforcements, aid arrivals, maneuver entries. Absent/empty
     *  = ghost/scripted side (the Chorus has no roster — its casualties stay
     *  numbers by design). Older saves may hold the pre-segment single-object
     *  shape; roster-commit.ts normalizes it on read. */
    rosterCommits?: Partial<Record<BattleSide, RosterCommitSegment[]>>;
    /** Idempotency stamp — set once resolveRosterCasualties has applied this
     *  battle's losses, so repeated advances and repeated saves never
     *  double-kill. */
    rosterResolved?: boolean;
    /** Rally battle-plan state (war/maneuvers.ts) — server-only. Vectors and
     *  timing stay hidden here until each maneuver enters; the public
     *  battle.maneuverIntel carries composition + revealed entries. */
    planState?: BattlePlanState;
    /** RELIC FOLD (design/relic-forge.md, owner 2026-10-22) — the stamped
     *  effect of the relics racked on each side's committed heroes, computed
     *  at commit time by game/relics.ts (cross-side effects — counters,
     *  denials — already resolved into the multipliers). Server-only like
     *  everything in this block: a relic is HIDDEN until it speaks in a
     *  fight, so the stamp never rides a public payload; what the enemy
     *  may read afterward is the report's tribute lines (BattleReport). */
    relicFold?: Partial<Record<BattleSide, RelicFoldStamp>>;
    /** The pre-fold figures captured at the first relic stamp, so a
     *  re-stamp (or the lazy first stamp in advance()) can rebuild the
     *  folded power/casualties from the battle's honest base. */
    relicBase?: { power: { attacker: number; defender: number }; casualties: { attacker: number; defender: number } };
    /** Idempotency stamp — set once game/relics.ts has settled this
     *  battle's tributes/XP/dust, so repeated advances never double-pay. */
    relicSettled?: boolean;
    /** Rally battles: the rally that launched this fight (alliances.md §2). */
    rallyId?: string;
    /** Rally battles: the war band's name — the memorial plaques read it. */
    allianceName?: string;
  };
  /** Public maneuver intel (symmetric — both sides see the same): composition
   *  is visible at launch, the plan stays hidden until each maneuver enters. */
  maneuverIntel?: ManeuverIntel;
  /** Replay-safe slice for the 2.5D battle viewer (attached by
   *  battlePublicView — never leaks unentered vectors or timing). */
  replayIntel?: BattleReplayIntel;
}

/** Which real troop home backs a battle side: the Cradle garrison ("home")
 *  or a forward base on a foreign server ("base"). */
export type RosterHome = { kind: "home" } | { kind: "base"; serverId: string };

/** What kind of order locked a detachment out of its roster. */
export type RosterCommitKind = "initial" | "reinforcement" | "aid" | "maneuver" | "rally";

/** One detachment locked out of a real roster for one battle. A side carries
 *  a LIST of these: the initial force plus every mid-battle addition
 *  (reinforcements, aid arrivals, maneuver entries) — each stamped with its
 *  own home, weight, and origin so casualties bill the right bodies. */
export interface RosterCommitSegment {
  id: string;
  kind: RosterCommitKind;
  home: RosterHome;
  /** Live committed weight — shrinks as mid-battle tolls settle against it. */
  weight: number;
  /** Weight already killed by settled mid-battle tolls (withdrawal rearguard).
   *  The final resolve bills (stamped − tollsPaid), so tolls are never
   *  double-paid. */
  tollsPaid: number;
  /** The decision that created this segment (reinforce / aid response). */
  decisionId?: string;
  /** Maneuver segments: which vector this detachment marches on. */
  vector?: ManeuverVector;
  /** Aid segments: the colony that sent these bodies (their roster paid). */
  colonyId?: string;
  /** Guest segments: the reinforcement record this detachment belongs to. */
  reinforcementId?: string;
  committedAt: number;
}

/** Rally maneuver entry vectors (alliances.md §2 — the battle plan). MAIN
 *  engages at T+0 and holds the enemy's facing; FLANK/REAR enter hidden at
 *  their timed offset and fight surprised; RESERVE is held for the caller's
 *  chosen moment. */
export type ManeuverVector = "MAIN" | "FLANK_LEFT" | "FLANK_RIGHT" | "REAR" | "RESERVE";

/** One maneuver's server-side entry state. The plan (vectors + timing) lives
 *  here, hidden, until each maneuver enters. */
export interface ManeuverEntryState {
  maneuverId: string;
  vector: ManeuverVector;
  /** Minutes from battle start when this maneuver enters (MAIN = 0). */
  enterAtMin: number;
  entered: boolean;
  enteredAt?: number;
  /** Supply-weight this maneuver marches in with. Set at plan time; the
   *  entry mechanic prefers it over the roster-segment lookup (rally
   *  pledges are pre-committed, so no maneuver segments are stamped). */
  weight?: number;
  /** FLANK/REAR only: surprise window end — now < surpriseUntil → boosted. */
  surpriseUntil?: number;
  /** Whether the defender had screened this vector when it entered. */
  screenedAtEntry?: boolean;
}

/** A rally's battle plan as the engine holds it (server-only). */
export interface BattlePlanState {
  side: BattleSide;
  planId: string;
  attachedAt: number;
  entries: ManeuverEntryState[];
  /** Defender's blind counter-play: vectors with posted pickets. */
  screens: Partial<Record<ManeuverVector, { at: number }>>;
}

/** Public maneuver intel (battle.maneuverIntel) — symmetric, both sides see
 *  the same: the pledged composition is visible at launch, the plan (which
 *  vectors, when) stays hidden until each maneuver enters. */
export interface ManeuverIntel {
  side: BattleSide;
  /** Total pledged composition by troop type — the scouts' report. */
  composition: Record<string, number>;
  entered: { id: string; vector: ManeuverVector; troops: number; enteredAt: number }[];
  unentered: number;
}

/** Replay-safe battle slice (battle.replayIntel) — everything the 2.5D
 *  battle viewer may show without leaking the plan. Entered maneuvers are
 *  fully visible (both sides see the troops on the field, and the attacker
 *  sees whether the surprise landed); unentered vectors stay hidden — only
 *  their COUNT rides along (maneuverIntel parity). Posted screens are
 *  physical pickets on the field: visible to everyone, timestamped. */
export interface ReplayEntryIntel {
  vector: ManeuverVector;
  entered: boolean;
  enteredAt?: number;
  /** FLANK/REAR only: surprise window end — visible as it happens. */
  surpriseUntil?: number;
  /** Whether the vector was screened when it entered. */
  screenedAtEntry?: boolean;
  /** Supply-weight that marched in. */
  weight?: number;
}

export interface BattleReplayIntel {
  side: BattleSide;
  entries: ReplayEntryIntel[];
  unentered: number;
  screens: Partial<Record<ManeuverVector, { at: number }>>;
}

export interface BattleResult {
  outcome: BattleOutcome;
  /** Colony id of the winning side (absent on a standoff). */
  winnerColonyId?: string;
  endedAt: number;
  /** How the battle closed: "scheduled" = the B1 curve ran out; "retreat" =
   *  a side aborted (B10) — reduced losses, and that side lost the ground. */
  endedBy?: "scheduled" | "retreat";
}

/** The append-only battle-report ledger entry (the §7 History Book's raw
 *  material; reuses the ledger pattern — appended once per battle, idempotent,
 *  never mutated). */
/** The Lab Bulge face's real pentagon axes (Nov 23 2026): damage
 *  dealt, split by family. NOT the game's weapon-role families
 *  (frontline/assault/precision/siege/engine) — a different cut of the
 *  fight, recorded only when a battle engine actually measures it. */
export type BattleDamageFamily = "kinetic" | "beam" | "pulse" | "explosive" | "chorus";

/** The Lab Bulge face's defense stacks (Nov 23 2026), as filed when a
 *  battle engine measures them. The current engine tracks no such
 *  stacks — the field exists so a future filing can carry them
 *  additively; it is never synthesized from guard/power numbers. */
export interface BattleDefenseStacks {
  shield: number;
  armor: number;
  hull: number;
}

export interface BattleSideReport {
  colonyId: string;
  colonyName: string;
  heroNames: string[];
  weapons: CommittedWeapon[];
  troops: number;
  fobStage: FobStage;
  power: number;
  casualties: number;
  /** REAL PENTAGON DATA (Nov 23 2026, additive only) — optional fields
   *  a filing may carry when the battle's own record holds them.
   *  Absent = not recorded (older reports, or data the engine does
   *  not measure); consumers must fall back, never invent.
   *  · heroLevels: the committed heroes' levels, in heroNames order —
   *    copied BY VALUE from the commit-time hero snapshots in
   *    buildReport (the snapshot is the lock: later level-ups cannot
   *    rewrite a filed report). Populated by the current filing.
   *  · squadCasualties / damageByFamily / defenseStacks: NO current
   *    source — battle casualties are per-side totals only, damage is
   *    never split by family, and no Shield/Armor/Hull stacks are
   *    tracked. Defined here so a future engine that measures them
   *    files them without a shape change; the current filing leaves
   *    them absent rather than derive them from unrelated numbers. */
  heroLevels?: number[];
  squadCasualties?: Record<string, number>;
  damageByFamily?: Partial<Record<BattleDamageFamily, number>>;
  defenseStacks?: BattleDefenseStacks;
}
export interface BattleReport {
  battleId: string;
  zoneId: string;
  zoneName: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  outcome: BattleOutcome;
  winnerColonyId?: string;
  winnerColonyName?: string;
  attacker: BattleSideReport;
  defender: BattleSideReport;
  resolvedAt: number;
  /** How the battle closed (see BattleResult.endedBy). */
  endedBy?: "scheduled" | "retreat";
  /** The append-only decision trail, in issue order — the §12 tutorial's raw
   *  material ("what happened at 32%") and the war recap's decision log. */
  decisions: { side: BattleSide; action: BattleDecisionAction; issuedAt: number }[];
  /** The side that conceded ground via steady withdrawal, if any. */
  withdrawnSide?: BattleSide;
  /** RELIC TRIBUTES (design/relic-forge.md §5, owner 2026-10-22): what
   *  each side's relics DID in this fight — the relic named, the lever
   *  named, the amount measured (the engine's own counterfactual deltas,
   *  computed by game/relics.ts at settle). PUBLIC by design: a relic is
   *  hidden until it is seen in a fight, and this is the seeing. Absent
   *  when no relic rode (or for battles settled before relics existed). */
  tributes?: RelicTributeLine[];
}

/** One measured effect of one relic attribute in one battle — the tribute.
 *  Amounts are in the unit the engine actually measures: force-power
 *  points, troop-equivalent casualties dealt/prevented, men risen, men
 *  scattered. Hit-level counts belong to the scene layer, not this one. */
export interface RelicTributeLine {
  side: BattleSide;
  relicId: string;
  /** The relic's CURRENT name — players name their relics, and the
   *  report speaks the name the relic carries now (owner ruling,
   *  Oct 22 2026); the settle refreshes stamp-era names to current. */
  relicName: string;
  /** Lever id (game/relics.ts RELIC_LEVERS). */
  lever: string;
  /** Measured amount (signed by nature: prevented casualties are the
   *  relic's own dead refused; the `unit` says how to read it). */
  amount: number;
  unit: "power" | "casualties_inflicted" | "casualties_prevented" | "risen" | "scattered" | "negated" | "mended";
  /** The composed report sentence (Chronicle English, like logBattle). */
  line: string;
}

/** The commit-time stamp of one side's carried relics (see Battle.internal).
 *  All cross-side resolution (counters unmaking foe attributes, denials
 *  starving foe mending) is already applied to the part multipliers by
 *  game/relics.ts — the battle engine only multiplies. */
export interface RelicFoldPart {
  relicId: string;
  relicName: string;
  /** Lever id (game/relics.ts). */
  lever: string;
  /** The attribute's magnitude in its lever's own unit. */
  magnitude: number;
  /** Own forcePower multiplier (1 = none). */
  powerMult: number;
  /** Enemy forcePower multiplier (1 = none) — stuns/displacement. */
  foePowerMult: number;
  /** Own casualties multiplier (1 = none, < 1 = protection/mending). */
  selfCasMult: number;
  /** Enemy casualties multiplier (1 = none, > 1 = attrition/painting). */
  foeCasMult: number;
  /** "losing" = the multipliers apply only while this side is behind on
   *  power (threshold-fired / event levers: Last Stand, Aegis Surge). */
  conditional?: "losing";
  /** Mending family for denial bookkeeping ("hp" = Regen, "shield" =
   *  Aegis Cluster) — typed honesty: the two never mix. */
  mendFamily?: "hp" | "shield";
  /** Set when an enemy denial starved this part at the fold: the
   *  selfCasMult it WOULD have carried, and the denying relic's name —
   *  so the settle can measure exactly what the denial took. */
  preDenialSelfCasMult?: number;
  deniedBy?: string;
  /** THE HIDDEN FOURTH (forge doc §9): this part is a relic's hidden
   *  attribute riding its leaning carrier. It folds like any part —
   *  but no tribute line is ever written for it and no view lists it. */
  hidden?: boolean;
}

export interface RelicFoldStamp {
  /** Relics riding this side (ids into the owner's state.relics). */
  relicIds: string[];
  parts: RelicFoldPart[];
  /** Flank-Denial rides this side: enemy maneuver surprise is negated. */
  flankDenial: boolean;
  /** Reincarnation: share of this side's dead who rise (0..0.35). */
  risenShare: number;
  /** Counter resolutions that happened at the fold (for the report). */
  counterLines: { relicId: string; relicName: string; targetName: string; scope: "attribute" | "relic"; targetLever?: string; unmade: number; rider?: string }[];
}

/** The live view — everything the Battles tab renders, derived purely. */
export interface BattleMoment {
  elapsedMs: number;
  remainingMs: number;
  elapsedFrac: number; // 0..1 of the fixed duration
  /** Live state chip (§15.4): "stalemate" | "pressing" | "rout-risk". */
  chip: "stalemate" | "pressing" | "rout-risk";
  /** The shifting line — deterministic attacker-win probability that moves
   *  from near-neutral toward the stronger side as the battle grinds (0..1,
   *  clamped 0.05–0.95). No randomness: it IS the strength edge, revealed. */
  attackerWinProb: number;
  /** Casualties ticked so far (per side) — advances each resolution interval. */
  casualties: { attacker: number; defender: number };
  /** Power gap 0..1 — the strength edge between the sides. */
  gap: number;
  /** B12 decision windows at `now` — what each side may act on right now. */
  windows: BattleWindowView[];
  /** B11 aid calls at `now` — beacon state for both sides. */
  aidCalls: AidCallView[];
}

// ============================================================================
// §1b DECISION WINDOWS (B12) & AID CALLS (B11) — owned by battle-engine.ts
// ============================================================================

/** The one consequential order a side may issue per window (B12). */
export type BattleDecisionAction =
  | "reinforce" // commit reserve heroes/troops — real cost from the colony's reserve
  | "hold" // stay the course — outcome proceeds as simulated (taught first)
  | "withdrawal" // steady withdrawal (B10): concede ground, bleed a rearguard, save the army
  | "retreat" // abort (B10): reduced losses, battle ends as a loss, no ground gained
  | "callAid" // B11: raise the co-op beacon; arrivals ride travel time
  | "respondAid"; // B11: a teammate commits heroes — locked in for the battle

export type BattleWindowKind = "milestone" | "edge" | "response";
/** The window index within a kind (milestone fracs 1..3, edge 1..N). */
export interface BattleWindow {
  id: string; // `w-milestone-<frac>-<side>` | `w-edge-<n>-<side>`
  kind: BattleWindowKind;
  side: BattleSide;
  opensAt: number;
  closesAt: number;
}

/** What a side commits when it reinforces — the §15 B4 snapshot shape again
 *  (heroes/weapons/troops as VALUES; the FOB ceiling applies as committed).
 *  The real cost (war energy + reserve troops) is validated against the
 *  colony's `BattleReserves` and recorded in the decision effects. */
export interface ReinforcePayload {
  heroes: BattleHeroSnapshot[];
  troops: number; // supply-weighted troop count added (subject to the FOB cap)
}

/** What a responding colony commits to an aid call (B11) — its own force,
 *  marched over the links, locked for the battle the moment it responds. */
export interface AidResponsePayload {
  colonyId: string;
  colonyName: string;
  heroes: BattleHeroSnapshot[];
  weapons: CommittedWeapon[];
  troops: number;
  fobStage: FobStage;
}

/** Deterministic effects of one decision — stamped at issue time, recorded
 *  append-only, and everything the live view + report derive about it. */
export type DecisionEffects =
  | { kind: "reinforce"; powerAdded: number; troopsAdded: number; heroNames: string[]; energySpent: number }
  | { kind: "hold" }
  | { kind: "withdrawal"; rearguardCasualties: number; troopsRemaining: number; powerAfter: number }
  | { kind: "retreat"; casualties: { attacker: number; defender: number }; endedAt: number }
  | { kind: "callAid"; aidCallId: string; arrivalAt: number; energySpent: number }
  | { kind: "respondAid"; aidCallId: string; powerAdded: number; troopsAdded: number; arrivalAt: number; energySpent: number };

/** One append-only decision record — one per window per side, never mutated,
 *  never re-issued (idempotency: the window consumes it). */
export interface BattleDecision {
  id: string; // `d-<windowId>` — unique per window
  windowId: string;
  side: BattleSide;
  action: BattleDecisionAction;
  issuedAt: number;
  effects: DecisionEffects;
}

/** An aid beacon (B11): the caller raises it, responders lock in, the power
 *  lands at arrivalAt (travel time over the links). Never free — the caller
 *  pays aidCallEnergy; every responder pays the §6 march cost for locked
 *  heroes. `responder` + committed force are null until someone answers. */
export interface AidCall {
  id: string; // `aid-<battleId>-<side>`
  callerSide: BattleSide;
  /** The colony that raised the beacon — the aid row names it (never "an
   *  ally" when the name is right there on the battle entity). */
  callerName: string;
  issuedAt: number;
  arrivalAt: number; // issuedAt + aidTravelDelayMs (arrivals ride travel time)
  status: "awaiting" | "locked" | "arrived";
  responder: { colonyId: string; colonyName: string } | null;
  /** The committed aid force — set at respond time, locked for the battle. */
  heroes: BattleHeroSnapshot[];
  weapons: CommittedWeapon[];
  troops: number;
  fobStage: FobStage;
  power: number; // computeForcePower of the arriving force — contributes at arrival
}

/** The colony's deployable reserve, as the war layer sees it (the engine
 *  treats the numbers as given — same discipline as CommittedForce.troops).
 *  The caller (API handler / prologue / war layer) verifies these against the
 *  colony's own ledgers (hero roster + §6 weekly energy + supply ledger) and
 *  deducts the recorded costs; the engine only VALIDATES against the values
 *  and stamps the auditable cost into the decision. */
export interface BattleReserves {
  /** ids of colony heroes NOT already committed to this battle (caller-verified). */
  reserveHeroIds: string[];
  /** Real uncommitted garrison weight the colony can still send — the
   *  availableWeight() of the side's troop home. Never ghost numbers: the
   *  engine validates reinforcement/affordable orders against this, and the
   *  caller commits the stamped troops out of the real roster after the
   *  decision lands. */
  reserveTroops: number;
  /** war energy the colony can spend on orders this week (§6 pool, caller-verified). */
  energy: number;
}

export interface BattleWindowView {
  id: string;
  kind: BattleWindowKind;
  side: BattleSide;
  /** currently actionable: now ∈ [opensAt, closesAt) and not yet decided. */
  open: boolean;
  decided: boolean;
  action?: BattleDecisionAction;
  issuedAt?: number;
  opensAt: number;
  closesAt: number;
}

export interface AidCallView {
  id: string;
  callerSide: BattleSide;
  /** The colony that raised the beacon (public: it is on the battle entity). */
  callerName: string;
  status: "awaiting" | "locked" | "arrived";
  arrivalAt: number;
  power: number;
  responderColonyName?: string;
  heroNames: string[];
}

/** The colony-level war reserve (B12/B11) — the server-verified numbers a
 *  colony can commit mid-battle: the §6 weekly war-energy pool (colony-level
 *  view of the per-hero pool), the locked-hero commitment ledger (a hero
 *  committed to one battle cannot be re-fielded until it ends), and the co-op
 *  recognition ledger (aid calls answered — recognition, never power).
 *  Troops are NOT a reserve number anymore: reinforcements are real bodies
 *  committed out of the garrison/forward-base roster (war/roster-commit.ts),
 *  so there is no ghost pool to track here. The engine validates through
 *  BattleReserves; the API/prologue own this store. Grows only from play. */
export interface WarReserve {
  energy: number;
  cycleId: string | null; // the war week these numbers belong to
  aidCredits: number;
  lockedHeroes: Record<string, { battleId: string; until: number }>;
}