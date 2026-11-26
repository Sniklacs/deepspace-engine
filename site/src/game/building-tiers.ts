// BUILDING TIERS — every house grows (owner Oct 22 2026;
// design/building-tiers.md). One ladder per building, five tiers:
// T1 is the building exactly as it stands — tiering only ADDS (the
// No-Nerf Law holds on the way in). A tier bends the HOUSE numbers —
// capacity, speed, slots, cost — in the building's own grammar; it
// never reaches into another system's earned numbers.
//
// THE SHAPE (doc §2–3):
//   • One cost curve for everybody: the step to T2 costs ×1 of the
//     building's base, T3 ×2.5, T4 ×6, T5 ×14 (supplies · warplate ·
//     codices · build time). A player learns the curve once.
//   • A tier is a BUILD: real time on the colony's clock, a progress
//     bar while it rises, resolved lazily in advance() like every
//     other clock in this engine.
//   • THE TRUNK (doc §2, proposed): no home building tiers past the
//     Cradle — a building's next tier may not pass the Cradle's tier.
//     The Alliance Hall is the one exception (the band's house).
//   • The Ledger Rule holds on every tier tap: hold / cost / remains
//     are computed here, from state, before the tap — the UI renders
//     these numbers, the server charges exactly these numbers.
//
// THE OWNER'S OPEN QUESTIONS (doc §18) — NOT GUESSED. Each lives
// behind ONE named switch in TIER_CONFIG, with the doc's leaning
// (or the build order's ruling) as the shipped default:
//   (a) trunk rule + Cradle bought-vs-derived → TIER_CONFIG.trunkRule
//       / TIER_CONFIG.cradleTierMode ("built": the tier is a real
//       build, seeded at migration from the old derivation so no
//       colony ever drops a tier it already reads).
//   (b) sub-colony cap carrier → TIER_CONFIG.subColonyCapCarrier
//       ("cradle": the doc's §4 leaning; "research": the parked Lab
//       line, read as 1 + that line's level — no such line exists
//       yet, so the reading is the founding 1 until it is built).
//   (c) tiers at season's turn → TIER_CONFIG.tiersPersistAcrossSeasons
//       (true: tiers persist until ruled; seasons.ts reads the switch
//       and, either way, touches no held goods — paid is permanent).
//   (e) Alliance Hall payer → TIER_CONFIG.alliancePayer ("leader":
//       the founder/leader pays personally from his own colony
//       stores; "kitty": the doc's kitty-funded reading — the kitty
//       holds supplies only, so that path charges supplies to the
//       kitty and warplate/codices to the leader; see alliances.ts).
import type { GameState } from "./types";

// ===========================================================================
// CONFIG — every switch + every invented base, in one place for his pen.
// ===========================================================================
export const TIER_CONFIG = {
  /** (a) No home building tiers past the Cradle (Alliance Hall excepted). */
  trunkRule: true,
  /** (a) The Cradle's tier: a real built upgrade ("built") or the old
   *  deployed-domain derivation ("derived"). */
  cradleTierMode: "built" as "built" | "derived",
  /** (b) Who carries the sub-colony cap: the Cradle tier (doc §4) or
   *  the parked Lab research line. */
  subColonyCapCarrier: "cradle" as "cradle" | "research",
  /** (c) Tiers persist across the season turn until the owner rules. */
  tiersPersistAcrossSeasons: true,
  /** (e) Who pays for Alliance Hall / Ship Factory tier builds. */
  alliancePayer: "leader" as "leader" | "kitty",
  /** The shared curve (doc §3): step multipliers to T2/T3/T4/T5. */
  stepMultipliers: [1, 2.5, 6, 14] as readonly number[],
  /** TUNING (invented base, flagged for the owner's pen): the kitty
   *  has never had a capacity; the Hall's ×2/×4 needs a base to bend.
   *  Set high above a young band's purse so the cap binds late, not
   *  early — contributions past the cap are refused, never eaten. */
  kittyBaseCapacity: 50_000,
  /** TUNING (invented base, flagged): probes ready has never had a
   *  cap; the Station's +2/+4 needs a base. Held probes above the cap
   *  are grandfathered — the cap only refuses NEW builds. */
  probeReadyBase: 6,
  /** TUNING (invented base, flagged): ship builds have always run in
   *  parallel without limit; the Factory's "+1 at once" needs a base.
   *  Existing queues are never trimmed — the cap refuses new orders
   *  only while the active count is at or over it. */
  shipBaseConcurrent: 3,
  /** TUNING (invented base, flagged): orders allowed to WAIT beyond
   *  the active ship builds, before the Hall's queue bonuses. */
  shipBaseQueueExtra: 2,
};

// ===========================================================================
// BUILDINGS + THE CURVE
// ===========================================================================
export type ColonyBuildingId =
  | "cradle" | "lab" | "barracks" | "forge" | "armory"
  | "exploration" | "logistics" | "sanctuary" | "arena" | "probes";
export type AllianceBuildingId = "alliance-hall" | "ship-factory";
export type BuildingId = ColonyBuildingId | AllianceBuildingId;

export const COLONY_BUILDINGS: readonly ColonyBuildingId[] = [
  "cradle", "lab", "barracks", "forge", "armory",
  "exploration", "logistics", "sanctuary", "arena", "probes",
];
export const ALLIANCE_BUILDINGS: readonly AllianceBuildingId[] = ["alliance-hall", "ship-factory"];
export const MAX_TIER = 5;

export interface TierStepCost {
  supplies: number;
  warplate: number;
  codices: number;
  /** Build time on the colony's clock (before the Cradle's time bend). */
  timeMs: number;
}

const H = 3600_000;
const M = 60_000;

/** Base step prices (doc §3) — the curve does the rest.
 *  CODEX REBALANCE (owner strike 2026-11-25): base codices HALVED at this
 *  table, rounding UP (ceil(base/2)), so every step on the curve follows —
 *  Cradle 8/20/48/112 → 4/10/24/56; all-buildings tier total ≈3,056 → 1,553.
 *  (For odd bases — Sanctuary 15→8, Arena 5→3 — upper steps land a hair
 *  above a per-step halving; the source table is what was struck.) */
export const BUILDING_BASE_COST: Record<BuildingId, TierStepCost> = {
  cradle: { supplies: 400, warplate: 30, codices: 4, timeMs: 2 * H },
  lab: { supplies: 250, warplate: 10, codices: 10, timeMs: 1 * H },
  barracks: { supplies: 300, warplate: 20, codices: 3, timeMs: 1 * H },
  forge: { supplies: 300, warplate: 25, codices: 4, timeMs: 1 * H },
  armory: { supplies: 350, warplate: 30, codices: 4, timeMs: 1.5 * H },
  exploration: { supplies: 250, warplate: 15, codices: 5, timeMs: 1 * H },
  logistics: { supplies: 250, warplate: 15, codices: 4, timeMs: 1 * H },
  sanctuary: { supplies: 300, warplate: 10, codices: 8, timeMs: 1 * H },
  arena: { supplies: 300, warplate: 25, codices: 3, timeMs: 1 * H },
  probes: { supplies: 200, warplate: 15, codices: 6, timeMs: 45 * M },
  "alliance-hall": { supplies: 1000, warplate: 80, codices: 10, timeMs: 4 * H },
  "ship-factory": { supplies: 600, warplate: 60, codices: 5, timeMs: 2 * H },
};

/** Plain names for engine prose (Chronicle lines, refusal sentences).
 *  The UI renders its own keyed names (tiers.name.*) — these are the
 *  server-side words, never the player's localized display. */
export const BUILDING_NAMES: Record<BuildingId, string> = {
  cradle: "Cradle",
  lab: "Lab",
  barracks: "Barracks",
  forge: "Forge",
  armory: "Armory",
  exploration: "Exploration Hall",
  logistics: "Logistics Hall",
  sanctuary: "Samitra Sanctuary",
  arena: "Arena",
  probes: "Scout Probe Station",
  "alliance-hall": "Alliance Hall",
  "ship-factory": "Ship Factory",
};

export function isBuildingId(v: unknown): v is BuildingId {
  return (
    typeof v === "string" &&
    (COLONY_BUILDINGS.includes(v as ColonyBuildingId) || ALLIANCE_BUILDINGS.includes(v as AllianceBuildingId))
  );
}
export function isColonyBuilding(v: unknown): v is ColonyBuildingId {
  return typeof v === "string" && COLONY_BUILDINGS.includes(v as ColonyBuildingId);
}

/** The price of the step FROM `fromTier` to `fromTier + 1`, off the
 *  shared curve (doc §3). Null at the top of the ladder. Build time is
 *  the RAW step time — callers apply the Cradle's build-time bend. */
export function tierStepCost(id: BuildingId, fromTier: number): TierStepCost | null {
  const t = Math.trunc(fromTier);
  if (t < 1 || t >= MAX_TIER) return null;
  const mult = TIER_CONFIG.stepMultipliers[t - 1];
  const base = BUILDING_BASE_COST[id];
  return {
    supplies: Math.round(base.supplies * mult),
    warplate: Math.round(base.warplate * mult),
    codices: Math.round(base.codices * mult),
    timeMs: Math.round(base.timeMs * mult),
  };
}

// ===========================================================================
// THE EFFECT TABLES — one per house, in its own grammar (doc §4–14).
// Index 0 is T1 ("as built"); tiering only adds.
// ===========================================================================
/** §4 THE CRADLE — garrison caps are troops.ts's own numbers
 *  (homeGarrisonCapByTier); a test pins the two tables together. */
export const CRADLE_TIERS = {
  garrisonCap: [200, 650, 1100, 1550, 2000],
  subColonies: [1, 2, 3, 4, 5],
  /** All colony build times ×this (tier builds + domain deploys). */
  buildTimeMult: [1, 1, 1, 0.9, 0.8],
  /** Tier builds that may rise at once in the colony. */
  buildSlots: [1, 2, 2, 2, 2],
  /** Farm (agriculture) output ×this. */
  farmMult: [1, 1, 1, 1, 1.25],
  /** Supply storage ×this — NO SEAM in the game today (nothing caps
   *  supplies); carried on the card as the house's promise, flagged. */
  storageMult: [1, 1, 2, 2, 3],
} as const;

/** §5 THE LAB — the owner's rule: the ember burn rises with the tier. */
export const LAB_TIERS = {
  emberBurn: [2, 4, 6, 10, 14],
  /** Every Lab-paced duration ×this (all research reads studySpeedMult). */
  researchTimeMult: [1, 0.9, 0.8, 0.7, 0.6],
  /** Job benches. The bench is a slot, not a leader: a job still needs
   *  a free leader (doc §5) — leaders stay the binding constraint in
   *  the engine today; the bench count is the house's recorded shape. */
  benches: [1, 1, 2, 2, 2],
} as const;

/** §6 THE BARRACKS — house numbers only; the ladder's XP is untouched. */
export const BARRACKS_TIERS = {
  musterTimeMult: [1, 0.85, 0.7, 0.55, 0.4],
  /** Muster orders held (queued + running) across the house. */
  ordersHeld: [5, 8, 12, 18, 25],
  /** Parallel muster lines PER TROOP TYPE (today: one per type). */
  musterLines: [1, 1, 2, 2, 3],
} as const;

/** §7 THE FORGE — odds and returns move UP only. Rolls are instant and
 *  atomic by design (forgeRoll), so the doc's forge-time / second-anvil
 *  lines have no clock to bend — flagged, not faked. */
export const FORGE_TIERS = {
  /** Meltback bonus, in Warplate, on every melt (T4 reads "+10 total"). */
  meltBonusWarplate: [0, 5, 5, 10, 10],
  /** The roll leans kind: the in-band power target leans this far
   *  toward the top of the band (0 = today's honest draw). */
  bandLean: [0, 0, 0.25, 0.25, 0.25],
  /** The top grade's draw weight ×this (the legendary comes oftener). */
  topGradeMult: [1, 1, 1, 1, 1.5],
} as const;

/** §8 THE ARMORY — the shed, not the families (their T1–T4 is untouched). */
export const ARMORY_TIERS = {
  extraSlots: [0, 1, 2, 3, 4],
  familyTimeMult: [1, 0.9, 0.8, 0.7, 0.6],
  /** T4+: a family's next upgrade may queue behind its current build. */
  queueBehind: [false, false, false, true, true],
} as const;

/** §9 THE EXPLORATION HALL — slots ADD to the logistics formula. The
 *  workshop crafts instantly today, so its speed lines have no clock
 *  to bend — flagged, not faked. Yield ranges (T4) and instant small
 *  shortages (T5) are surface truths the launch sheet reads here. */
export const EXPLORATION_TIERS = {
  slotBonus: [0, 0, 1, 1, 2],
  /** Expedition supply costs ×this (the bill's supply total). */
  supplyCostMult: [1, 0.95, 0.95, 0.9, 0.9],
  /** T4+: site sheets show yield RANGES, not point guesses. */
  yieldRanges: [false, false, false, true, true],
  /** T5: shortages under this many supplies are built on the spot. */
  instantShortageSupplies: [0, 0, 0, 0, 50],
} as const;

/** §10 THE LOGISTICS HALL — the book widens; any battle can always be
 *  driven by hand (doctrine — no tier gates the helm). */
export const LOGISTICS_TIERS = {
  /** Standing response plans (response formations) over the base. */
  extraResponsePlans: [0, 1, 2, 3, 4],
  /** Response muster timers when the klaxon sounds ×this. */
  klaxonMusterMult: [1, 0.9, 0.9, 0.75, 0.6],
  /** Extra plays AUTO may run at once, over the base. */
  extraAutoPlays: [0, 0, 1, 1, 2],
} as const;

/** Base standing response plans at T1 ("as built" reads the formations
 *  book as it stands — response formations share the saved-formation
 *  shelf; the Hall's bonus counts RESPONSE plans only). */
export const LOGISTICS_BASE_RESPONSE_PLANS = 3;
/** AUTO plays at once at T1, before the Hall's bonuses. */
export const LOGISTICS_BASE_AUTO_PLAYS = 1;

/** §11 THE SAMITRA SANCTUARY — the tier is the floor under the lines:
 *  Beds = tier base + 10 × More Beds + 2 × bend; heal time takes the
 *  tier multiplier beside Swift Hands and the keeper's bend. */
export const SANCTUARY_TIERS = {
  bedsBase: [20, 30, 40, 55, 70],
  healTimeMult: [1, 0.95, 0.9, 0.85, 0.8],
} as const;

/** §12 THE ARENA — practice only; live grades and XP are untouched. */
export const ARENA_TIERS = {
  /** Highest Chorus grade open in PRACTICE at this tier. */
  practiceMaxGrade: [3, 4, 4, 4, 5],
  /** T3+: practice bouts keep film (saved, rewatchable). */
  practiceFilm: [false, false, true, true, true],
  /** Practice fields — bouts that may run at once. */
  practiceFields: [1, 1, 1, 2, 2],
} as const;

/** §13 THE SCOUT PROBE STATION — the station owns the probes. Probes
 *  build instantly today, so the doc's build-time lines have no clock
 *  to bend — flagged, not faked. */
export const PROBE_TIERS = {
  /** Probes held ready over the base (TIER_CONFIG.probeReadyBase). */
  readyBonus: [0, 2, 2, 6, 6],
  /** T3+: probe sight +1 ring on the system view (the report's reach —
   *  recorded here; the mock report layer has no ring geometry yet). */
  sightRings: [0, 0, 1, 1, 1],
  /** T5: one launch can carry two probes to two worlds. */
  paired: [false, false, false, false, true],
} as const;

/** §14 THE ALLIANCE HALL — the band's house. Kitty capacity bends the
 *  invented base (TIER_CONFIG.kittyBaseCapacity). */
export const ALLIANCE_HALL_TIERS = {
  kittyCapMult: [1, 2, 2, 4, 4],
  /** Ship Factory build QUEUE (orders waiting) over the base. */
  shipQueueBonus: [0, 1, 1, 2, 2],
  /** Depot staging: members' reinforcement muster time ×this. The
   *  clock on the road is the law — travel is never bent. Recorded
   *  here; the reinforcement muster seam reads it where one exists. */
  depotMusterMult: [1, 1, 0.85, 0.85, 0.85],
  /** T5: the alarm band-wide — every member's klaxon sounds. Recorded
   *  here; the alarm fan-out posts to the band's activity feed. */
  bandKlaxon: [false, false, false, false, true],
} as const;

/** §14 THE SHIP FACTORY — its own ladder. The tier IS the shipyard's
 *  factory level (shipyard.ts): build times already bend with level
 *  there (÷(1 + (level−1)×0.15) ≈ the doc's −20%/−40% at T3/T5), so
 *  no second time bend is applied — one ladder, one bend. */
export const SHIP_FACTORY_TIERS = {
  /** Ships building at once over TIER_CONFIG.shipBaseConcurrent. */
  concurrentBonus: [0, 1, 1, 2, 2],
  /** T5: hulls launch with their supply stores pre-loaded. */
  preloadedStores: [false, false, false, false, true],
} as const;

// ===========================================================================
// STATE — colony buildings on GameState; alliance buildings on the record.
// ===========================================================================
export interface TierBuildJob {
  toTier: number;
  startedAt: number;
  durationMs: number;
}

export interface BuildingTiersState {
  tiers: Record<string, number>;
  builds: Record<string, TierBuildJob | null>;
}

export function emptyBuildingTiers(): BuildingTiersState {
  return { tiers: {}, builds: {} };
}

function clampTier(v: unknown): number {
  const n = typeof v === "number" && isFinite(v) ? Math.trunc(v) : 1;
  return Math.max(1, Math.min(MAX_TIER, n));
}

function sanitizeJob(raw: unknown): TierBuildJob | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Partial<TierBuildJob>;
  if (typeof j.startedAt !== "number" || typeof j.durationMs !== "number") return null;
  return {
    toTier: clampTier(j.toTier),
    startedAt: j.startedAt,
    durationMs: Math.max(1, j.durationMs),
  };
}

/** The colony's tier record, normalized for reading (no write). */
export function tierRecord(state: GameState): BuildingTiersState {
  const raw = (state as { buildingTiers?: unknown }).buildingTiers;
  const out = emptyBuildingTiers();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<BuildingTiersState>;
  if (r.tiers && typeof r.tiers === "object") {
    for (const id of COLONY_BUILDINGS) {
      if (r.tiers[id] !== undefined) out.tiers[id] = clampTier(r.tiers[id]);
    }
  }
  if (r.builds && typeof r.builds === "object") {
    for (const id of COLONY_BUILDINGS) {
      out.builds[id] = sanitizeJob(r.builds[id]);
    }
  }
  return out;
}

/** The old derivation (engine.cradleTier's historical formula): every
 *  4 deployed domain levels is a tier. Kept as the migration seed and
 *  the "derived" mode's reading — one formula, named once, here. */
export function derivedCradleTier(state: GameState): number {
  const d = state.deployedDomains;
  const total = (d?.weaponry ?? 0) + (d?.agriculture ?? 0) + (d?.economy ?? 0) + (d?.industry ?? 0) + (d?.logistics ?? 0);
  return Math.min(5, Math.max(1, 1 + Math.floor(total / 4)));
}

/**
 * Normalize + write back the colony's tier record (the mutable copy
 * the house's verbs work on). MIGRATION (no-nerf): a save that has
 * never seen the building system is seeded with its DERIVED Cradle
 * tier, so the day tiers land, nobody's colony reads lower than it
 * did the day before. Every other house starts at T1 — as built.
 */
export function ensureBuildingTiers(state: GameState): BuildingTiersState {
  const had = (state as { buildingTiers?: unknown }).buildingTiers;
  const rec = tierRecord(state);
  if (!had || typeof had !== "object") {
    rec.tiers.cradle = derivedCradleTier(state);
  }
  for (const id of COLONY_BUILDINGS) {
    if (rec.tiers[id] === undefined) rec.tiers[id] = id === "cradle" ? derivedCradleTier(state) : 1;
    if (rec.builds[id] === undefined) rec.builds[id] = null;
  }
  (state as { buildingTiers?: BuildingTiersState }).buildingTiers = rec;
  return rec;
}

/** A colony building's tier (1–5). The Cradle honors the mode switch;
 *  every other house reads its stored tier. */
export function buildingTier(state: GameState, id: ColonyBuildingId): number {
  if (id === "cradle" && TIER_CONFIG.cradleTierMode === "derived") return derivedCradleTier(state);
  return tierRecord(state).tiers[id] ?? 1;
}

/** The Cradle's tier — the trunk every other house hangs from. */
export function cradleTierOf(state: GameState): number {
  return buildingTier(state, "cradle");
}

/** The tier build running on a house, if any (stored shape — an
 *  elapsed job still shows until advance() resolves it; readers that
 *  need the effective tier use effectiveTier). */
export function buildingTierJob(state: GameState, id: ColonyBuildingId): TierBuildJob | null {
  return tierRecord(state).builds[id] ?? null;
}

/** The tier a house effectively stands at `now` (a finished build
 *  counts, resolved or not — the lazy clocks' display discipline). */
export function effectiveTier(state: GameState, id: ColonyBuildingId, now: number): number {
  const job = buildingTierJob(state, id);
  if (job && now >= job.startedAt + job.durationMs) return Math.max(buildingTier(state, id), job.toTier);
  return buildingTier(state, id);
}

// ===========================================================================
// THE LEDGER + THE GATE — what the tap shows, and why it may refuse.
// ===========================================================================
export interface TierLedger {
  toTier: number;
  cost: TierStepCost;
  /** The build time the player will actually wait (Cradle bend applied). */
  durationMs: number;
  held: { supplies: number; warplate: number; codices: number };
  remains: { supplies: number; warplate: number; codices: number };
  affordable: boolean;
}

/** Hold / cost / remains for the next step, from state — the numbers
 *  the card prints and the verb charges. Null at the ladder's top. */
export function nextTierLedger(state: GameState, id: ColonyBuildingId): TierLedger | null {
  const tier = buildingTier(state, id);
  const step = tierStepCost(id, tier);
  if (!step) return null;
  const durationMs = Math.max(1, Math.round(step.timeMs * CRADLE_TIERS.buildTimeMult[cradleTierOf(state) - 1]));
  const held = {
    supplies: Math.floor(state.resources.supplies ?? 0),
    warplate: Math.floor(state.resources.warplate ?? 0),
    codices: Math.floor(state.codices ?? 0),
  };
  return {
    toTier: tier + 1,
    cost: step,
    durationMs,
    held,
    remains: {
      supplies: held.supplies - step.supplies,
      warplate: held.warplate - step.warplate,
      codices: held.codices - step.codices,
    },
    affordable: held.supplies >= step.supplies && held.warplate >= step.warplate && held.codices >= step.codices,
  };
}

export interface TierGate {
  ok: boolean;
  /** One line, plain words (the Button Law) — why the tap refuses. */
  reason?: string;
  /** Where the Go button walks when the gate has a door. */
  go?: "cradle";
}

/** Why a tier tap would refuse right now. The verb re-checks the same
 *  facts server-side; this is the card's honest preview of them. */
export function tierGate(state: GameState, id: ColonyBuildingId): TierGate {
  const tier = buildingTier(state, id);
  if (tier >= MAX_TIER) return { ok: false, reason: "This Hall stands at its highest tier." };
  if (buildingTierJob(state, id)) {
    return { ok: false, reason: `Tier ${buildingTierJob(state, id)!.toTier} is already rising on this Hall.` };
  }
  if (TIER_CONFIG.trunkRule && id !== "cradle" && tier + 1 > cradleTierOf(state)) {
    return {
      ok: false,
      reason: `The Cradle is Tier ${cradleTierOf(state)} — no Hall rises past the Cradle. Raise the Cradle first.`,
      go: "cradle",
    };
  }
  const slots = CRADLE_TIERS.buildSlots[cradleTierOf(state) - 1];
  const active = COLONY_BUILDINGS.filter((b) => buildingTierJob(state, b)).length;
  if (active >= slots) {
    return {
      ok: false,
      reason: slots <= 1
        ? "One build at a time in the colony — finish the rising build first."
        : `The colony's builders are committed (${active} of ${slots} builds rising).`,
    };
  }
  const ledger = nextTierLedger(state, id);
  if (ledger && !ledger.affordable) {
    const short: string[] = [];
    if (ledger.remains.supplies < 0) short.push(`${-ledger.remains.supplies} more supplies`);
    if (ledger.remains.warplate < 0) short.push(`${-ledger.remains.warplate} more Warplate`);
    if (ledger.remains.codices < 0) short.push(`${-ledger.remains.codices} more Codices`);
    return { ok: false, reason: `Not yet — ${short.join(", ")}.` };
  }
  return { ok: true };
}

// ===========================================================================
// THE VERBS — start a tier build; resolve finished builds.
// ===========================================================================
export interface StartTierResult {
  ok: boolean;
  error?: string;
  job?: TierBuildJob;
  cost?: TierStepCost;
  go?: "cradle";
}

/**
 * Raise a house one tier: the gate is checked, the Ledger price is
 * charged exactly once, and the build goes on the colony's clock.
 * Refusals change nothing and spend nothing.
 */
export function startBuildingTier(state: GameState, id: ColonyBuildingId, now: number): StartTierResult {
  const rec = ensureBuildingTiers(state);
  const gate = tierGate(state, id);
  if (!gate.ok) return { ok: false, error: gate.reason, go: gate.go };
  const ledger = nextTierLedger(state, id)!;
  state.resources.supplies = Math.floor(state.resources.supplies ?? 0) - ledger.cost.supplies;
  state.resources.warplate = Math.floor(state.resources.warplate ?? 0) - ledger.cost.warplate;
  state.codices = Math.floor(state.codices ?? 0) - ledger.cost.codices;
  const job: TierBuildJob = { toTier: ledger.toTier, startedAt: now, durationMs: ledger.durationMs };
  rec.builds[id] = job;
  return { ok: true, job, cost: ledger.cost };
}

/** Complete every elapsed tier build (advance()'s lazy, idempotent
 *  discipline). Returns what rose, for the caller's log. */
export function resolveBuildingTiers(state: GameState, now: number): { id: ColonyBuildingId; tier: number }[] {
  const rec = ensureBuildingTiers(state);
  const done: { id: ColonyBuildingId; tier: number }[] = [];
  for (const id of COLONY_BUILDINGS) {
    const job = rec.builds[id];
    if (job && now >= job.startedAt + job.durationMs) {
      rec.tiers[id] = Math.max(rec.tiers[id] ?? 1, job.toTier);
      rec.builds[id] = null;
      done.push({ id, tier: rec.tiers[id] });
    }
  }
  return done;
}

/** Season turn (doc §18 Q3 — switch-read in seasons.ts): reset every
 *  colony house to T1. Only called when the owner rules tiers are
 *  board, not soul. Held goods are never tier state — untouched here
 *  by construction. */
export function resetBuildingTiersForSeason(state: GameState): void {
  const rec = ensureBuildingTiers(state);
  for (const id of COLONY_BUILDINGS) {
    rec.tiers[id] = 1;
    rec.builds[id] = null;
  }
}

// ===========================================================================
// EFFECT READERS — one per house, the seams the systems read.
// ===========================================================================
/** The Cradle's build-time bend (T4 −10%, T5 −20%) at the CURRENT tier. */
export function cradleBuildTimeMult(state: GameState): number {
  return CRADLE_TIERS.buildTimeMult[cradleTierOf(state) - 1];
}

/** Banner-won sub-colony height (doc §4: banners add ON TOP of the
 *  tier's floor). The competitions engine does not mint this bonus
 *  yet — the seam stands at 0 until it does. */
export function subColonyBannerBonus(_state: GameState): number {
  return 0;
}

/** How many sub-colonies this colony may hold (setting-up + active).
 *  Carrier per TIER_CONFIG.subColonyCapCarrier: the Cradle tier's
 *  ladder (doc §4), or the parked research line (founding 1 + levels
 *  of a line that does not exist yet — read as 0 levels). Banner
 *  height adds on top under either carrier. */
export function subColonyCap(state: GameState): number {
  if (TIER_CONFIG.subColonyCapCarrier === "research") {
    const line = (state.techsResearched ?? []).filter((t) => t.startsWith("subcolony_")).length;
    return 1 + line + subColonyBannerBonus(state);
  }
  return CRADLE_TIERS.subColonies[cradleTierOf(state) - 1] + subColonyBannerBonus(state);
}

/** The Lab's ember burn per study (owner: it rises with the tier). */
export function labEmberBurn(state: GameState): number {
  return LAB_TIERS.emberBurn[buildingTier(state, "lab") - 1];
}

/** The Lab's duration bend — studySpeedMult's new body: every
 *  Lab-paced timer (research, revelations, muster/armory/satellite/
 *  probe research) already multiplies by it. */
export function labResearchTimeMult(state: GameState): number {
  return LAB_TIERS.researchTimeMult[buildingTier(state, "lab") - 1];
}

/** The Lab's benches (doc §5: a slot, not a leader). */
export function labBenches(state: GameState): number {
  return LAB_TIERS.benches[buildingTier(state, "lab") - 1];
}

export function barracksTierFx(state: GameState): { musterTimeMult: number; ordersHeld: number; musterLines: number } {
  const t = buildingTier(state, "barracks") - 1;
  return {
    musterTimeMult: BARRACKS_TIERS.musterTimeMult[t],
    ordersHeld: BARRACKS_TIERS.ordersHeld[t],
    musterLines: BARRACKS_TIERS.musterLines[t],
  };
}

export function forgeTierFx(state: GameState): { meltBonusWarplate: number; bandLean: number; topGradeMult: number } {
  const t = buildingTier(state, "forge") - 1;
  return {
    meltBonusWarplate: FORGE_TIERS.meltBonusWarplate[t],
    bandLean: FORGE_TIERS.bandLean[t],
    topGradeMult: FORGE_TIERS.topGradeMult[t],
  };
}

export function armoryTierFx(state: GameState): { familyTimeMult: number; queueBehind: boolean } {
  const t = buildingTier(state, "armory") - 1;
  return {
    familyTimeMult: ARMORY_TIERS.familyTimeMult[t],
    queueBehind: ARMORY_TIERS.queueBehind[t],
  };
}

/** Extra Armory build slots over armory.ts's ARMORY_BUILD_SLOTS. */
export function armoryTierExtraSlots(state: GameState): number {
  return ARMORY_TIERS.extraSlots[buildingTier(state, "armory") - 1];
}

export function explorationTierFx(state: GameState): {
  slotBonus: number;
  supplyCostMult: number;
  yieldRanges: boolean;
  instantShortageSupplies: number;
} {
  const t = buildingTier(state, "exploration") - 1;
  return {
    slotBonus: EXPLORATION_TIERS.slotBonus[t],
    supplyCostMult: EXPLORATION_TIERS.supplyCostMult[t],
    yieldRanges: EXPLORATION_TIERS.yieldRanges[t],
    instantShortageSupplies: EXPLORATION_TIERS.instantShortageSupplies[t],
  };
}

export function logisticsTierFx(state: GameState): {
  responsePlanCap: number;
  klaxonMusterMult: number;
  autoPlays: number;
} {
  const t = buildingTier(state, "logistics") - 1;
  return {
    responsePlanCap: LOGISTICS_BASE_RESPONSE_PLANS + LOGISTICS_TIERS.extraResponsePlans[t],
    klaxonMusterMult: LOGISTICS_TIERS.klaxonMusterMult[t],
    autoPlays: LOGISTICS_BASE_AUTO_PLAYS + LOGISTICS_TIERS.extraAutoPlays[t],
  };
}

/** Sanctuary beds: the tier's base — the formula's floor (doc §11). */
export function sanctuaryTierBedsBase(state: GameState): number {
  return SANCTUARY_TIERS.bedsBase[buildingTier(state, "sanctuary") - 1];
}

/** Sanctuary heal-time bend from the tier (doc §11). */
export function sanctuaryTierHealMult(state: GameState): number {
  return SANCTUARY_TIERS.healTimeMult[buildingTier(state, "sanctuary") - 1];
}

export function arenaTierFx(state: GameState): { practiceMaxGrade: number; practiceFilm: boolean; practiceFields: number } {
  const t = buildingTier(state, "arena") - 1;
  return {
    practiceMaxGrade: ARENA_TIERS.practiceMaxGrade[t],
    practiceFilm: ARENA_TIERS.practiceFilm[t],
    practiceFields: ARENA_TIERS.practiceFields[t],
  };
}

export function probeTierFx(state: GameState): { readyCap: number; paired: boolean; sightRings: number } {
  const t = buildingTier(state, "probes") - 1;
  return {
    readyCap: TIER_CONFIG.probeReadyBase + PROBE_TIERS.readyBonus[t],
    paired: PROBE_TIERS.paired[t],
    sightRings: PROBE_TIERS.sightRings[t],
  };
}

// ===========================================================================
// ALLIANCE HOUSES — the tier lives on the Alliance record (alliances.ts
// owns the record; these readers take its structural shape).
// ===========================================================================
export interface AllianceTierShape {
  hallTier?: number;
  hallTierBuild?: TierBuildJob | null;
  shipTierBuild?: TierBuildJob | null;
  shipyard?: { level: number } | null;
  kitty?: { supplies: number } | null;
}

export function hallTierOf(a: AllianceTierShape): number {
  return clampTier(a.hallTier ?? 1);
}

/** The Hall's effective tier at `now` (an elapsed build counts). */
export function hallTierNow(a: AllianceTierShape, now: number): number {
  const job = a.hallTierBuild ?? null;
  if (job && now >= job.startedAt + job.durationMs) return Math.max(hallTierOf(a), job.toTier);
  return hallTierOf(a);
}

/** The Ship Factory's tier IS the shipyard's factory level. */
export function shipFactoryTierOf(a: AllianceTierShape): number {
  return clampTier(a.shipyard?.level ?? 1);
}

export function shipFactoryTierNow(a: AllianceTierShape, now: number): number {
  const job = a.shipTierBuild ?? null;
  if (job && now >= job.startedAt + job.durationMs) return Math.max(shipFactoryTierOf(a), job.toTier);
  return shipFactoryTierOf(a);
}

/** Kitty capacity at the Hall's tier (base × the Hall's ladder). */
export function kittyCapacity(a: AllianceTierShape, now?: number): number {
  const t = (now !== undefined ? hallTierNow(a, now) : hallTierOf(a)) - 1;
  return TIER_CONFIG.kittyBaseCapacity * ALLIANCE_HALL_TIERS.kittyCapMult[t];
}

/** Ships building at once: invented base + Factory ladder + the Hall's
 *  queue bonus is NOT concurrency — queue and concurrency are separate
 *  counts (see shipOrderCap). */
export function shipConcurrentCap(a: AllianceTierShape, now?: number): number {
  const t = (now !== undefined ? shipFactoryTierNow(a, now) : shipFactoryTierOf(a)) - 1;
  return TIER_CONFIG.shipBaseConcurrent + SHIP_FACTORY_TIERS.concurrentBonus[t];
}

/** Orders (active + waiting) the factory accepts: concurrency + the
 *  waiting room (invented base + the Hall's queue ladder). */
export function shipOrderCap(a: AllianceTierShape, now?: number): number {
  const h = (now !== undefined ? hallTierNow(a, now) : hallTierOf(a)) - 1;
  return shipConcurrentCap(a, now) + TIER_CONFIG.shipBaseQueueExtra + ALLIANCE_HALL_TIERS.shipQueueBonus[h];
}

/** The price of an alliance house's next step, from the record's
 *  current tier — the same shared curve (doc §3/§14). */
export function allianceTierLedger(
  a: AllianceTierShape,
  id: AllianceBuildingId,
  held: { supplies: number; warplate: number; codices: number },
): TierLedger | null {
  const tier = id === "alliance-hall" ? hallTierOf(a) : shipFactoryTierOf(a);
  const step = tierStepCost(id, tier);
  if (!step) return null;
  return {
    toTier: tier + 1,
    cost: step,
    durationMs: step.timeMs,
    held,
    remains: {
      supplies: held.supplies - step.supplies,
      warplate: held.warplate - step.warplate,
      codices: held.codices - step.codices,
    },
    affordable: held.supplies >= step.supplies && held.warplate >= step.warplate && held.codices >= step.codices,
  };
}
