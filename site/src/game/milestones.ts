// ============================================================================
// MILESTONE LADDERS — the accomplishment system (owner, Nov 6 2026).
//
// On top of the per-event rewards (game/rewards.ts), a player's lifetime
// deeds climb LADDERS: cumulative counts with escalating rungs, and every
// rung crossed pays Embers through the ONE rewards pipe (awardScaledReward
// → unclaimedRewards, claimed ONLY at the Trading Post). The owner's named
// families lead the catalogue (relics, turrets, battles, rallies, raids,
// defense responses, sites explored, embers extracted); the rest are the
// architect's additions under his grant the same day: "You have total
// control on this. Add as many accomplishments as you want. The more
// embers we pay out, the better — this is a game where you should get
// rewarded to play."
//
// THE CATALOGUE IS DATA. MILESTONE_LADDERS below is the whole catalogue —
// ids, thresholds, Ember bases, titles — in ONE table, so the owner can
// re-price the entire accomplishment system from this one place. Bases
// sit inside his bands (ordinary 2–200, major 200–10,000 at scale 1) and
// FLOAT with the market scale like every reward (the Dent Rule). THERE
// IS NO CAP — the bands and the float are the only governors (owner
// struck the cap, rewards.ts addendum 4).
//
// WIRING HONESTY (the pack-turret lesson — a verb with no caller is not
// a feature, and a counter that can drift from the game's books is a
// lie): every ladder reads its count ONE of three honest ways —
//   DERIVED — read live from a lifetime book the game already keeps
//     (completedExpeditions, totalEmbersLooted, the Hunter ledger, the
//     battle-report ledger, the relic vault's own records…). The ladder
//     can never disagree with the book the Hall of Records publishes,
//     because it IS that book.
//   EVENT — deeds with no lifetime book are counted at their one clean
//     exactly-once verb (pack deployment, raid launch, raid join, a
//     defender verdict landing, a market buy, a sub-colony flip) into
//     MilestoneState.events by noteMilestoneEvent at that verb — never
//     estimated, never reconstructed.
//   VISITED — distinct expedition sites are stamped at the expedition
//     resolution point (resolveExpedition is the run's only resolver).
// Known seams are named in the build checkpoint, never papered over.
//
// EXACTLY-ONCE. Rungs pay from the SWEEP (sweepMilestones), which runs
// where the check-in sweep runs (state load + Trading Post touches, the
// market scale in hand). MilestoneState.claimed[ladderId] stamps how
// many rungs of that ladder have PAID — rungs pay in order, the stamp
// only ever climbs, so any number of sweeps, reloads, or replays pay a
// rung exactly once, the way lastCheckinDay makes the check-in safe.
// A DERIVED count that later dips (relics are stolen, heroes fall) never
// claws a paid rung back and never re-pays it on the re-climb: the
// stamp, not the count, is the payment record.
// ============================================================================

import type { GameState } from "./types";
import { awardScaledReward, type RewardBand } from "./rewards";
import { warmongerLedgerOf } from "./vehicles/hunter-status";

// ---- the state block ---------------------------------------------------------

export interface MilestoneState {
  /** ladderId → how many rungs of that ladder have PAID (the first N,
   *  in order). The exactly-once stamp — monotone, never rewritten down. */
  claimed: Record<string, number>;
  /** EVENT counters (deeds with no lifetime book), keyed by
   *  MilestoneEventKey. Monotone. */
  events: Record<string, number>;
  /** Distinct expedition zone (site) ids this colony has completed a
   *  run to — stamped once per site at resolution. */
  visitedSites: string[];
}

export function emptyMilestones(): MilestoneState {
  return { claimed: {}, events: {}, visitedSites: [] };
}

/** Get-or-create the milestone block (additive backfill — a legacy save
 *  gains the empty book and the sweep reads its lifetime counters as
 *  they stand, which is exactly the day-one behavior the owner wants:
 *  a veteran's book pays its crossed rungs on first touch). */
export function ensureMilestones(st: GameState): MilestoneState {
  const cur = (st as GameState & { milestones?: MilestoneState }).milestones;
  if (!cur || typeof cur !== "object") {
    const fresh = emptyMilestones();
    (st as GameState & { milestones?: MilestoneState }).milestones = fresh;
    return fresh;
  }
  if (!cur.claimed || typeof cur.claimed !== "object") cur.claimed = {};
  if (!cur.events || typeof cur.events !== "object") cur.events = {};
  if (!Array.isArray(cur.visitedSites)) cur.visitedSites = [];
  return cur;
}

/** Read-only view of the block (record builders + readers never mint). */
export function milestonesOf(st: GameState): MilestoneState {
  const cur = (st as GameState & { milestones?: MilestoneState }).milestones;
  if (!cur || typeof cur !== "object") return emptyMilestones();
  return {
    claimed: cur.claimed && typeof cur.claimed === "object" ? cur.claimed : {},
    events: cur.events && typeof cur.events === "object" ? cur.events : {},
    visitedSites: Array.isArray(cur.visitedSites) ? cur.visitedSites : [],
  };
}

// ---- the catalogue (DATA — re-price the whole system from here) -------------

export interface MilestoneRung {
  /** The cumulative count at which this rung is crossed. */
  at: number;
  /** Ember base at scale 1 — inside the owner's bands; floats. */
  embers: number;
  /** A TITLE the rung confers (the ladder's proud rungs carry one).
   *  English def text; the sheet translates via milestone.title.* keys
   *  with this as the fallback, the hunter-tier pattern. */
  title?: string;
  /** i18n key for the title (present iff title is). */
  titleKey?: string;
}

export interface MilestoneLadderDef {
  /** Stable id — the claimed-stamp key, the reward reason suffix, and
   *  the i18n key stem (milestone.ladder.<id>). Never rename a shipped
   *  id: the stamps on every save key on it. */
  id: string;
  /** English ladder name (fallback; the sheet reads milestone.ladder.<id>). */
  name: string;
  /** What the count counts, in the player's words — the wall's unit line. */
  unit: "count" | "embers" | "xp" | "days";
  rungs: readonly MilestoneRung[];
}

const R = (at: number, embers: number, title?: string, ladderId?: string): MilestoneRung =>
  title
    ? { at, embers, title, titleKey: `milestone.title.${ladderId}.${at}` }
    : { at, embers };

export const MILESTONE_LADDERS: readonly MilestoneLadderDef[] = [
  // ---- the owner's named families (Nov 6 2026) ----
  {
    id: "relics", name: "Relics Held", unit: "count",
    rungs: [R(1, 25, "First Relic", "relics"), R(2, 40), R(3, 60), R(5, 100), R(8, 150), R(12, 200), R(20, 500, "Relic Keeper", "relics"), R(30, 1000, "Master of the Vault", "relics")],
  },
  {
    id: "turrets", name: "Turrets Placed", unit: "count",
    rungs: [R(1, 15), R(3, 30), R(5, 50), R(10, 80, "Gun Layer", "turrets"), R(20, 120), R(35, 200, "Rampart Warden", "turrets"), R(50, 400), R(75, 800, "Turret Master", "turrets")],
  },
  {
    id: "battles", name: "Battles Fought", unit: "count",
    rungs: [R(1, 20), R(3, 40), R(5, 60), R(10, 100), R(25, 200), R(50, 400, "Warleader", "battles"), R(100, 1000, "Battle Legend", "battles")],
  },
  {
    id: "rallies", name: "Rallies Joined", unit: "count",
    rungs: [R(1, 20), R(3, 40), R(5, 75), R(10, 125), R(20, 250, "Sworn Blade", "rallies"), R(40, 600, "Rally Captain", "rallies")],
  },
  {
    id: "raids", name: "Interplanetary Raids", unit: "count",
    rungs: [R(1, 30), R(3, 60), R(5, 100), R(10, 200), R(20, 400, "Void Raider", "raids"), R(35, 700), R(50, 1200, "Dread Admiral", "raids")],
  },
  {
    id: "defense", name: "Defense Responses", unit: "count",
    rungs: [R(1, 25), R(3, 50), R(5, 90), R(10, 160), R(20, 350, "Shield of the Colony", "defense"), R(40, 800, "The Wall That Answers", "defense")],
  },
  {
    id: "sites", name: "Sites Explored", unit: "count",
    rungs: [R(1, 15), R(5, 40), R(10, 75), R(20, 125), R(35, 200), R(50, 450, "Pathfinder", "sites"), R(75, 800), R(100, 1500, "Chartmaster", "sites")],
  },
  {
    id: "extracted", name: "Embers Extracted", unit: "embers",
    rungs: [R(100, 20), R(500, 40), R(1000, 75), R(2500, 125), R(5000, 250, "Ember Digger", "extracted"), R(10000, 500), R(25000, 1000), R(50000, 2000, "Deep Delver", "extracted")],
  },
  // ---- the architect's additions (owner's grant, Nov 6 2026) ----
  {
    id: "expeditions", name: "Expeditions Completed", unit: "count",
    rungs: [R(1, 15), R(5, 35), R(10, 60), R(25, 110), R(50, 200), R(100, 450, "Veteran Explorer", "expeditions"), R(200, 1000, "The Far Walker", "expeditions")],
  },
  {
    id: "research", name: "Research Completed", unit: "count",
    rungs: [R(1, 20), R(3, 40), R(5, 70), R(10, 120), R(15, 200), R(25, 400, "High Scholar", "research"), R(40, 900, "Architect of Knowledge", "research")],
  },
  {
    id: "heroes", name: "Heroes Earned", unit: "count",
    rungs: [R(1, 30), R(2, 60), R(3, 100), R(5, 200), R(8, 450, "Hero Caller", "heroes"), R(12, 1000, "Gatherer of Legends", "heroes")],
  },
  {
    id: "hunter", name: "Warmonger Kills", unit: "count",
    rungs: [R(1, 50), R(2, 90), R(3, 150), R(5, 300, "Warmonger Slayer", "hunter"), R(10, 700), R(20, 2000, "Bane of Warmongers", "hunter")],
  },
  {
    id: "market", name: "Market Trades", unit: "count",
    rungs: [R(1, 15), R(5, 35), R(10, 60), R(25, 110), R(50, 200), R(100, 450, "Post Regular", "market"), R(250, 1200, "Master of the Post", "market")],
  },
  {
    id: "devotion", name: "Lifetime Devotion", unit: "count",
    rungs: [R(10, 20), R(50, 50), R(150, 100), R(400, 200), R(1000, 500, "The Devoted", "devotion"), R(2500, 1200, "Pillar of Devotion", "devotion")],
  },
  {
    id: "checkins", name: "Days in the Field", unit: "days",
    rungs: [R(2, 15), R(7, 40), R(14, 75), R(30, 150), R(60, 300, "Steadfast", "checkins"), R(100, 600), R(200, 1500, "Ever-Present", "checkins")],
  },
  {
    id: "pilot", name: "Pilot XP Earned", unit: "xp",
    rungs: [R(50, 25), R(200, 60), R(500, 120), R(1200, 250, "Ace Pilot", "pilot"), R(3000, 600), R(6000, 1200, "Sky Captain", "pilot")],
  },
  {
    id: "weapons", name: "Weapons Built", unit: "count",
    rungs: [R(1, 15), R(5, 35), R(15, 70), R(40, 150), R(100, 350, "Master Smith", "weapons"), R(250, 900, "Forge Lord", "weapons")],
  },
  {
    id: "colonies", name: "Sub-Colonies Raised", unit: "count",
    rungs: [R(1, 40), R(2, 80), R(3, 150), R(5, 350, "Frontier Founder", "colonies"), R(8, 900, "Empire Builder", "colonies")],
  },
];

export const MILESTONE_LADDER_BY_ID: Readonly<Record<string, MilestoneLadderDef>> = Object.fromEntries(
  MILESTONE_LADDERS.map((l) => [l.id, l]),
);

// ---- the counters -------------------------------------------------------------

const n0 = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.trunc(v) : 0;

/** EVENT counter keys — the deeds with no lifetime book. */
export type MilestoneEventKey =
  | "turretsPlaced"
  | "ralliesJoined"
  | "raidsLaunched"
  | "defenseResponses"
  | "marketTrades"
  | "marketVolumeEmbers"
  | "subColoniesRaised";

/** Count ONE deed at its exactly-once verb. The only writer of the
 *  EVENT counters — every call site is a point where the deed provably
 *  happened exactly once (a status flipped, an idempotency guard
 *  passed). Never call this from a sweep or a read. */
export function noteMilestoneEvent(st: GameState, key: MilestoneEventKey, by = 1): void {
  if (!(by > 0)) return;
  const ms = ensureMilestones(st);
  ms.events[key] = n0(ms.events[key]) + Math.floor(by);
}

/** Read an EVENT counter (no minting). */
export function milestoneEventCount(st: GameState, key: MilestoneEventKey): number {
  return n0(milestonesOf(st).events[key]);
}

/** Stamp a completed expedition's site as visited (distinct). Called
 *  from resolveExpedition — the run's only resolution point, so a site
 *  is stamped exactly once no matter how often saves replay. */
export function noteSiteVisited(st: GameState, zoneId: string): void {
  if (!zoneId) return;
  const ms = ensureMilestones(st);
  if (!ms.visitedSites.includes(zoneId)) ms.visitedSites.push(zoneId);
}

function hunterKillTotal(st: GameState): number {
  let total = 0;
  for (const hero of st.earnedHeroes ?? []) {
    if (!hero || typeof hero !== "object") continue;
    total += warmongerLedgerOf(hero).total;
  }
  return total;
}

function pilotXpTotal(st: GameState): number {
  let total = 0;
  const recs = (st as GameState & { pilotSkills?: Record<string, { xp?: number }> }).pilotSkills;
  if (recs && typeof recs === "object") {
    for (const rec of Object.values(recs)) total += n0(rec?.xp);
  }
  return total;
}

/** THE counter read — one ladder's current count, from the game's own
 *  books. DERIVED ladders read the same fields the Hall of Records
 *  publishes; EVENT ladders read the stamped counters; nothing here
 *  estimates or reconstructs. */
export function milestoneCountOf(st: GameState, ladderId: string): number {
  switch (ladderId) {
    // DERIVED — the game's own lifetime books:
    case "relics": return Array.isArray(st.relics?.relics) ? st.relics.relics.length : 0;
    case "battles": return Array.isArray(st.battleReports) ? st.battleReports.length : 0;
    case "extracted": return n0(st.totalEmbersLooted);
    case "expeditions": return n0(st.completedExpeditions);
    case "research": return Array.isArray(st.techsResearched) ? st.techsResearched.length : 0;
    case "heroes": return Array.isArray(st.earnedHeroes) ? st.earnedHeroes.length : 0;
    case "hunter": return hunterKillTotal(st);
    case "devotion": return n0(st.devotion);
    case "checkins": return n0((st as GameState & { totalCheckinDays?: number }).totalCheckinDays);
    case "pilot": return pilotXpTotal(st);
    case "weapons": return n0(st.weaponsBuilt);
    // VISITED — the stamped distinct-site set:
    case "sites": return milestonesOf(st).visitedSites.length;
    // EVENT — stamped at the deed's one verb:
    case "turrets": return milestoneEventCount(st, "turretsPlaced");
    case "rallies": return milestoneEventCount(st, "ralliesJoined");
    case "raids": return milestoneEventCount(st, "raidsLaunched");
    case "defense": return milestoneEventCount(st, "defenseResponses");
    case "market": return milestoneEventCount(st, "marketTrades");
    case "colonies": return milestoneEventCount(st, "subColoniesRaised");
    default: return 0;
  }
}

// ---- progress (the NOW → NEXT reading, shared by the record + tests) --------

export interface MilestoneLadderProgress {
  ladderId: string;
  /** The ladder's English name (fallback — surfaces translate via
   *  milestone.ladder.<id>) and its count's unit. */
  name: string;
  unit: MilestoneLadderDef["unit"];
  count: number;
  /** Rungs paid so far (the stamp). */
  rungsPaid: number;
  rungsTotal: number;
  /** The next unpaid rung's threshold — null at the ladder's top. */
  nextRungAt: number | null;
  /** The next unpaid rung's Ember BASE (scale 1 — the live payment
   *  floats with the market; the wall says so). */
  nextRungEmbers: number | null;
  /** Count still to go to the next rung — null at the top. */
  toNext: number | null;
  /** The highest TITLE earned (def text + its i18n key), or null. */
  title: string | null;
  titleKey: string | null;
  /** The next title on the ladder and the count it waits at, or null. */
  nextTitle: string | null;
  nextTitleKey: string | null;
  nextTitleAt: number | null;
}

/** One ladder's progress — pure read: the count, the stamp, the next
 *  rung spelled out (NOW → NEXT, the progression-transparency shape). */
export function milestoneProgressOf(st: GameState, def: MilestoneLadderDef): MilestoneLadderProgress {
  const ms = milestonesOf(st);
  const count = milestoneCountOf(st, def.id);
  const paid = Math.min(n0(ms.claimed[def.id]), def.rungs.length);
  const next = paid < def.rungs.length ? def.rungs[paid] : null;
  let title: string | null = null;
  let titleKey: string | null = null;
  for (let i = 0; i < paid; i++) {
    const r = def.rungs[i];
    if (r.title) { title = r.title; titleKey = r.titleKey ?? null; }
  }
  // A rung can be CROSSED but not yet paid (the sweep hasn't run since
  // the count climbed) — its title is earned in truth but not stamped.
  // The wall reads the count, so an earned-but-unpaid title shows too.
  for (let i = paid; i < def.rungs.length && count >= def.rungs[i].at; i++) {
    const r = def.rungs[i];
    if (r.title) { title = r.title; titleKey = r.titleKey ?? null; }
  }
  let nextTitle: string | null = null;
  let nextTitleKey: string | null = null;
  let nextTitleAt: number | null = null;
  for (const r of def.rungs) {
    if (r.title && count < r.at) { nextTitle = r.title; nextTitleKey = r.titleKey ?? null; nextTitleAt = r.at; break; }
  }
  if (title && nextTitle === title) { nextTitle = null; nextTitleKey = null; nextTitleAt = null; }
  return {
    ladderId: def.id,
    name: def.name,
    unit: def.unit,
    count,
    rungsPaid: paid,
    rungsTotal: def.rungs.length,
    nextRungAt: next ? next.at : null,
    nextRungEmbers: next ? next.embers : null,
    toNext: next ? Math.max(0, next.at - count) : null,
    title,
    titleKey,
    nextTitle,
    nextTitleKey,
    nextTitleAt,
  };
}

/** Every ladder's progress — the ladder wall's whole data. */
export function milestoneWallOf(st: GameState): MilestoneLadderProgress[] {
  return MILESTONE_LADDERS.map((def) => milestoneProgressOf(st, def));
}

// ---- the sweep ------------------------------------------------------------------

export interface MilestonePayment {
  ladderId: string;
  /** 1-based rung number that just paid. */
  rung: number;
  at: number;
  /** Embers actually accrued (post-scale, post-band-clamp). */
  embers: number;
  title: string | null;
}

const bandForBase = (base: number): RewardBand => (base >= 200 ? "major" : "ordinary");

/** THE SWEEP — pay every rung the counts have crossed and the stamp
 *  hasn't paid, through the one rewards verb. Idempotent by the stamp:
 *  replay it any number of times, a rung pays exactly once. `scale` is
 *  the market reading of the calling surface (the Dent Rule float);
 *  engine-internal callers pass the neutral 1, the rewards.ts pattern.
 *  Returns what this call paid (the caller persists when non-empty). */
export function sweepMilestones(st: GameState, scale: number, now: number = Date.now()): MilestonePayment[] {
  const ms = ensureMilestones(st);
  const paid: MilestonePayment[] = [];
  for (const def of MILESTONE_LADDERS) {
    const count = milestoneCountOf(st, def.id);
    if (count <= 0) continue;
    let stamp = Math.min(n0(ms.claimed[def.id]), def.rungs.length);
    while (stamp < def.rungs.length && count >= def.rungs[stamp].at) {
      const rung = def.rungs[stamp];
      const embers = awardScaledReward(st, rung.embers, `milestone.${def.id}`, scale, bandForBase(rung.embers), now);
      stamp += 1;
      // The stamp records the rung as PAID even if a pathological
      // scale/band made the verb refuse (non-positive) — a rung is a
      // deed crossed, and re-trying it forever would wedge the sweep.
      ms.claimed[def.id] = stamp;
      if (embers > 0) {
        paid.push({ ladderId: def.id, rung: stamp, at: rung.at, embers, title: rung.title ?? null });
      }
    }
  }
  return paid;
}
