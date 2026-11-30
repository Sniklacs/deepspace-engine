// ============================================================================
// PLAYER RECORD — the public contribution ledger (Transparency build,
// Nov 6 2026; owner doctrine, Nov 5 2026: "Total transparency amongst the
// actions of players makes players know each other" · "Contribution is
// measured in every way, shape and form" — every contribution counted and
// on the record).
//
// This module is the ONE projection every public door reads: the Hall of
// Records page, another player's view, and the owner's own view of his
// record are the same function over the same state — one record, two
// doors, no hidden extra truth for the owner and no public-only numbers.
//
// THE PRIVACY CUT (standing law, enforced by construction + pinned by
// test): the record shows CONTRIBUTIONS and deeds — counts and breakdowns
// of what a player has DONE. It never carries:
//   · stores, supplies, the depot, or any resource balance (the depot is
//     the holder's alone; satellite honesty: presence yes, headcount
//     never — and a stockpile is neither a deed nor presence)
//   · positions or troop counts
//   · relic attributes, relic names, or hidden relic XP (the veiling law:
//     a relic is hidden until it is SEEN in a fight, and battle reports
//     are the seeing — this page shows relic COUNTS only)
//   · revelation counters (silence discipline: publicState strips them;
//     the client never receives raw counters)
//   · kill-rank pair keys (they name victim colonies + heroes — a
//     targeting list; the COUNT is the deed, the pairs stay private)
//   · per-Oracle favor/betrayals/cleansings (private spiritual
//     bookkeeping; meeting an Oracle and lifetime devotion ARE deeds
//     and are shown)
// The builder reads ONLY the whitelisted fields below — like
// engine.contributionRanking, it cannot leak what it never touches.
//
// WHAT IS LIVE vs SEAM (honest bookkeeping, Nov 6 2026 inventory;
// catch-up pass the same night, after the vehicles / pilot-xp /
// keeper / raid-wire wave landed):
//   LIVE counters: contribution standing, exploration/research/deeds
//   lifetimes, devotion + Oracles met, arena record (bouts are written
//   by resolveArenaBattles and aggregated exactly as the arena ladder
//   aggregates them), battle reports, relic counts, weapons built,
//   satellites restored, the rewards trail (checkin/exploration/
//   research reasons pay live through awardReward), and the LADDER
//   WALL (milestones.ts — every ladder's count read from the same
//   books this module reads, its paid-rung stamps riding state).
//   CAUGHT UP (this pass): PILOT LINES — pilotSkills is a live book
//   (awardPilotXpFn pays the flight deeds: minutes at the stick,
//   telegraphed touchdowns, ship kills by the SEATED pilot), so every
//   hero line now carries his pilot XP + level read off the same
//   curve the fit window reads. RAID VERDICTS — the world map keeps
//   the delivered results: parties I led carry a `won` stamp, and
//   incoming-raid alerts carry the applied verdict; the War Book now
//   counts outcomes (led/won/lost, weathered/held/overrun) — counts
//   only, never loot, never losses, never troop numbers. THE KEEPERS
//   — vehicleFits.keeperLog is the keeper escalation's own book
//   (ask / ask / draw); the record counts asks and draws from the
//   KEPT log (capped, labeled as the kept log, exactly like the
//   rewards trail) and names the keepers on duty. The log's detail
//   strings and drawn-item lists NEVER ride: they speak of rack
//   shortfalls and store stock — what a player HOLDS stays home.
//   NOT A LEDGER (named, never faked): pilot deed COUNTS by kind
//   (minutes/touchdowns/kills) — the deed ledger is the flight
//   view's transient book, drained at-most-once into XP; the counts
//   are never persisted, the XP is the residue that is. Seller-side
//   market trade COUNT — a sale settles as one aggregated proceeds
//   figure; volume is exact (and rides the Ladder Wall's book via
//   milestones) but no per-sale count is stamped anywhere.
//   Extractor counters — no extractor machine or book exists in the
//   game yet (extraction today is the ember book, totalEmbersLooted,
//   already on the record through the Ladder Wall).
//   DARK GRANTS, TRUE COUNTS: kill ranks (recordHeroDowned has no
//   live judge caller yet — beachhead forces are troop-based) and
//   the Hunter ledger (recordWarmongerDown exists with the vehicles
//   line and live scenes now render vehicles — but re-verified this
//   pass: the writer still has ZERO production callers; the flight
//   path pays a ship kill as pilot XP and does not write this book).
//   Both read honestly at whatever the books hold — zero until the
//   judges wire in.
//   The rewards trail is the game's paper trail (rewardLog, capped at
//   32 entries by rewards.ts) — it is labeled as the trail wherever it
//   is shown, never dressed as a lifetime total. Reward SOURCES whose
//   verbs exist but have no live caller (battle / arena / first
//   completion / top-10 / stars) appear only when a real entry exists.
// ============================================================================

import type { GameState, RaceId } from "./types";
import type { ContributionEntry } from "./engine";
import type { ArenaLadderEntry } from "./war/arena";
import { killRankBonusPct, killRankCount } from "./kill-ranks";
import {
  HUNTER_STATUS_NAME,
  HUNTER_STATUS_TIERS,
  hunterStatusOf,
  warmongerLedgerOf,
  type WarmongerKillLedger,
} from "./vehicles/hunter-status";
import { ORACLE_IDS } from "./oracles";
import { milestoneWallOf, type MilestoneLadderProgress } from "./milestones";
import { firstsChecklistOf, type FirstProgress } from "./firsts";
import { pilotProgressOf } from "./pilot-skills";
import { KEEPER_LOG_CAP, type VehicleId } from "./vehicle-loadouts";

// ---- the public shape --------------------------------------------------------

export interface RecordHeroLine {
  heroId: string;
  heroName: string;
  /** Warmonger kills BY METHOD (the Hunter detail ledger). */
  hunter: WarmongerKillLedger;
  hunterTierLabel: string | null;
  /** Kill ranks (beachhead PvP hero downs) + the attribute bonus they carry. */
  killRanks: number;
  killRankBonusPct: number;
  /** The pilot line (pilot-skills' book): XP earned at the stick and
   *  the level it buys, with the NOW → NEXT of the same curve the fit
   *  window reads. Nulls when the hero has never flown — the deeds
   *  that paid it (minutes, touchdowns, ship kills by the seated
   *  pilot) are counted nowhere; the XP is their persisted residue. */
  pilotXp: number;
  pilotLevel: number;
  pilotNextLevelAt: number | null;
  pilotToNext: number | null;
}

export interface PlayerRecordView {
  colonyId: string;
  colonyName: string;
  race: RaceId | null;
  foundedAt: number;
  /** Contribution standing — the same numbers the leaderboard publishes. */
  standing: {
    rank: number | null;
    totalColonies: number;
    score: number;
    cradleLevel: number;
    expeditions: number;
    deeds: number;
    codices: number;
    techs: number;
  };
  /** The Hunter book: colony roll-up + every hero who carries a line. */
  hunter: {
    statusName: string;
    total: WarmongerKillLedger;
    tierLabel: string | null;
    nextTierAt: number | null;
    killsToNextTier: number | null;
  };
  heroes: RecordHeroLine[];
  killRanksTotal: number;
  /** The war book: the player's own battle reports + the arena ladder line. */
  war: {
    battlesFought: number;
    battlesWon: number;
    arenaSeason: string;
    arena: { bouts: number; wins: number; losses: number; draws: number; stakesWins: number; stakesLosses: number };
  };
  /** Cross-world raid VERDICTS — the delivered results the raid wire
   *  leaves on the world map. Led: parties this colony led that
   *  reached a verdict (the party's `won` stamp). Weathered: verdicts
   *  applied on this colony's own ground (incoming-raid alerts with
   *  an applied verdict) — held counts every verdict the attacker did
   *  not win, including raiders who turned back (a zero verdict);
   *  overrun is the attacker's win. COUNTS ONLY: no loot, no losses,
   *  no troop numbers, no target names ever ride this block. (Raid
   *  launches and defense responses as raw counts already stand on
   *  the Ladder Wall — this block is the outcomes book.) */
  raids: {
    led: number;
    ledWon: number;
    ledLost: number;
    weathered: number;
    held: number;
    overrun: number;
  };
  /** THE KEEPERS — the appointed-keeper escalation's own book
   *  (vehicleFits.keeperLog: ask, ask, then the keeper draws the
   *  shortfall himself). Asks and draws are counted from the KEPT
   *  log — it is a kept trail (capped), labeled as one wherever it
   *  is shown, exactly like the rewards trail. The log's detail
   *  lines and drawn-item lists NEVER ride (they speak of rack
   *  shortfalls and store stock). onDuty names the heroes currently
   *  keeping each machine, when the name resolves on the roster. */
  keepers: {
    logKept: number;
    logCap: number;
    asks: number;
    draws: number;
    byVehicle: { vehicle: VehicleId; asks: number; draws: number }[];
    onDuty: { vehicle: VehicleId; heroName: string }[];
  };
  /** Lifetime milestone counters (all monotonic, all live). */
  milestones: {
    expeditionsCompleted: number;
    techsResearched: number;
    codicesEarned: number;
    deedsCompleted: number;
    breakthroughs: number;
  };
  /** THE LADDER WALL (Milestone Ladders, Nov 6 2026): every
   *  accomplishment ladder's standing — the count, the rungs paid,
   *  the next rung and its distance (NOW → NEXT), the title held and
   *  the title ahead. Counts and titles are deeds — the privacy cut
   *  holds: no stores, no positions, nothing held rides this list.
   *  Ember figures are the rungs' scale-1 BASES (payments float with
   *  the market; the wall's note says so). */
  ladders: MilestoneLadderProgress[];
  /** FIRSTS — the jumpstart checklist (owner Nov 9 2026): every
   *  one-time first, done or waiting with its scale-1 base. Deeds
   *  only — the same privacy cut as the ladders. */
  firsts: FirstProgress[];
  /** THE FLASH's paper trail (rewardLog — the last entries the game
   *  keeps, capped by rewards.ts). Labeled as the trail, never a
   *  lifetime total. Only reasons that actually paid appear. */
  rewardsTrail: {
    entriesKept: number;
    totalEmbers: number;
    byReason: { reason: string; count: number; embers: number }[];
  };
  /** Devotion is PUBLIC by standing ruling (TD5); meeting an Oracle is
   *  a deed (it takes a cross-server battle on their soil). */
  devotion: {
    total: number;
    streak: number;
    oraclesMet: number;
    oraclesTotal: number;
    metOracleIds: string[];
  };
  /** COUNTS ONLY — never names, never attributes (veiling law). */
  relics: { held: number; named: number; read: number };
  /** The work: things built and restored, lifetime. */
  works: { weaponsBuilt: number; satellitesRestored: number };
}

/** One directory row — presence-grade identity + standing score. */
export interface RecordDirectoryRow {
  colonyId: string;
  colonyName: string;
  race: RaceId | null;
  score: number;
  foundedAt: number;
  /** PRESENCE (Nov 9 2026; game/presence.ts presencePublicSummary,
   *  attached by the directory verb in api.ts — the builder above
   *  stays a pure projection of the ranking): whether this colony's
   *  avatar stands in the field UNATTENDED, and the NAME of the
   *  ground it stands on. Presence-grade only, per the whitelist
   *  discipline: never coordinates, never times, never the stand.
   *  This is the poke's door — the Hall offers a poke only where
   *  `unattended` reads true. */
  presence?: { unattended: boolean; groundLabel: string | null };
}

// ---- helpers -------------------------------------------------------------------

const n0 = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.trunc(v) : 0;

function tierLine(total: number): { tierLabel: string | null; nextTierAt: number | null; killsToNextTier: number | null } {
  let tierLabel: string | null = null;
  let nextTierAt: number | null = null;
  for (const tier of HUNTER_STATUS_TIERS) {
    if (total >= tier.at) tierLabel = tier.label;
    else if (nextTierAt === null) nextTierAt = tier.at;
  }
  return {
    tierLabel,
    nextTierAt,
    killsToNextTier: nextTierAt === null ? null : Math.max(0, nextTierAt - total),
  };
}

// ---- the builder -----------------------------------------------------------------

/**
 * Project one colony's state into its public record. PURE — reads only
 * the whitelisted fields; mutates nothing (no ensure* calls: absent
 * blocks read as empty books).
 *
 * `entry`/`rank` come from engine.contributionRanking over the world's
 * colonies (the leaderboard's own computation, so the record can never
 * disagree with the board); `arena` is the colony's line from
 * buildLadderEntries over the world's bouts (the ladder's own
 * aggregation, season-scoped by the caller exactly as arenaLadderFn
 * scopes it).
 */
export function playerRecordView(
  state: GameState,
  ctx: {
    entry: ContributionEntry | null;
    rank: number | null;
    totalColonies: number;
    arena: ArenaLadderEntry | null;
    arenaSeason: string;
  },
): PlayerRecordView {
  const colonyId = state.gameId ?? "";
  const heroes: RecordHeroLine[] = [];
  const hunterTotal: WarmongerKillLedger = { total: 0, byShip: 0, onFoot: 0, other: 0 };
  let killRanksTotal = 0;
  // The LIVE roster is the standing record (kill-ranks' own rule: the
  // live earned record wins; the prologue's sealed heroes are story
  // cast, not the colony's standing book).
  for (const hero of state.earnedHeroes ?? []) {
    if (!hero || typeof hero !== "object") continue;
    const ledger = warmongerLedgerOf(hero);
    const ranks = killRankCount(hero);
    const pilot = pilotProgressOf(state, hero.id);
    hunterTotal.total += ledger.total;
    hunterTotal.byShip += ledger.byShip;
    hunterTotal.onFoot += ledger.onFoot;
    hunterTotal.other += ledger.other;
    killRanksTotal += ranks;
    if (ledger.total > 0 || ranks > 0 || pilot.xp > 0) {
      heroes.push({
        heroId: hero.id,
        heroName: hero.name || hero.id,
        hunter: ledger,
        hunterTierLabel: hunterStatusOf(hero).tierLabel,
        killRanks: ranks,
        killRankBonusPct: killRankBonusPct(hero),
        pilotXp: pilot.xp,
        pilotLevel: pilot.level,
        pilotNextLevelAt: pilot.nextLevelAt,
        pilotToNext: pilot.toNext,
      });
    }
  }
  // The book is ordered by the deeds themselves: most Warmonger kills
  // first, then most kill ranks, then name — deterministic on every door.
  heroes.sort((a, b) => b.hunter.total - a.hunter.total || b.killRanks - a.killRanks || a.heroName.localeCompare(b.heroName));

  const reports = Array.isArray(state.battleReports) ? state.battleReports : [];
  const battlesWon = reports.filter((r) => r && r.winnerColonyId && r.winnerColonyId === colonyId).length;

  const log = Array.isArray(state.rewardLog) ? state.rewardLog : [];
  const byReasonMap = new Map<string, { reason: string; count: number; embers: number }>();
  let trailEmbers = 0;
  for (const e of log) {
    if (!e || typeof e.reason !== "string") continue;
    const embers = n0(e.embers);
    trailEmbers += embers;
    const row = byReasonMap.get(e.reason) ?? { reason: e.reason, count: 0, embers: 0 };
    row.count += 1;
    row.embers += embers;
    byReasonMap.set(e.reason, row);
  }
  const byReason = [...byReasonMap.values()].sort((a, b) => b.embers - a.embers || a.reason.localeCompare(b.reason));

  // RAID VERDICTS — read off the world map's own delivered results.
  // Parties: only verdicts this colony LED (the party's won stamp is
  // the outcome; parties still on the road carry no stamp and count
  // nowhere). Alerts: only verdicts APPLIED on this colony's ground.
  // Nothing else on either record is read — loot, losses and troop
  // numbers stay on the map, never in the record.
  const raids = { led: 0, ledWon: 0, ledLost: 0, weathered: 0, held: 0, overrun: 0 };
  const wm = state.worldMap;
  if (wm && typeof wm === "object") {
    for (const p of Array.isArray(wm.raids) ? wm.raids : []) {
      if (!p || p.leaderId !== colonyId || typeof p.won !== "boolean") continue;
      raids.led += 1;
      if (p.won) raids.ledWon += 1;
      else raids.ledLost += 1;
    }
    for (const a of Array.isArray(wm.incomingRaids) ? wm.incomingRaids : []) {
      if (!a || typeof a.verdictAppliedAt !== "number") continue;
      if (a.targetColonyId && a.targetColonyId !== colonyId) continue;
      raids.weathered += 1;
      if (a.won === true) raids.overrun += 1;
      else raids.held += 1;
    }
  }

  // THE KEEPERS — counts from the KEPT keeper log (a capped trail,
  // read as a trail), plus who currently keeps each machine. The
  // roster name map follows escortCandidates' own read (prologue
  // heroes, live roster winning) — names are labels here, not deed
  // lines; the standing book above stays earned-heroes-only.
  const nameById = new Map<string, string>();
  for (const h of state.prologue?.heroes ?? []) {
    if (h && typeof h === "object" && h.id) nameById.set(h.id, h.name || h.id);
  }
  for (const h of state.earnedHeroes ?? []) {
    if (h && typeof h === "object" && h.id) nameById.set(h.id, h.name || h.id);
  }
  const fits = state.vehicleFits;
  const keeperLog = Array.isArray(fits?.keeperLog) ? fits.keeperLog : [];
  const keeperByVehicle = new Map<VehicleId, { asks: number; draws: number }>([
    ["buggy", { asks: 0, draws: 0 }],
    ["ship", { asks: 0, draws: 0 }],
  ]);
  let keeperAsks = 0;
  let keeperDraws = 0;
  for (const e of keeperLog) {
    if (!e || (e.stage !== "ask" && e.stage !== "draw")) continue;
    const row = keeperByVehicle.get(e.vehicle);
    if (e.stage === "ask") {
      keeperAsks += 1;
      if (row) row.asks += 1;
    } else {
      keeperDraws += 1;
      if (row) row.draws += 1;
    }
  }
  const keepersOnDuty: { vehicle: VehicleId; heroName: string }[] = [];
  if (fits && typeof fits === "object") {
    const duty: { vehicle: VehicleId; heroId: string | null | undefined }[] = [
      { vehicle: "buggy", heroId: fits.buggy?.driverId },
      { vehicle: "ship", heroId: fits.ship?.pilotId },
    ];
    for (const d of duty) {
      const name = d.heroId ? nameById.get(d.heroId) : undefined;
      if (name) keepersOnDuty.push({ vehicle: d.vehicle, heroName: name });
    }
  }
  const keepers = {
    logKept: keeperLog.length,
    logCap: KEEPER_LOG_CAP,
    asks: keeperAsks,
    draws: keeperDraws,
    byVehicle: (["buggy", "ship"] as VehicleId[]).map((vehicle) => ({
      vehicle,
      asks: keeperByVehicle.get(vehicle)?.asks ?? 0,
      draws: keeperByVehicle.get(vehicle)?.draws ?? 0,
    })),
    onDuty: keepersOnDuty,
  };

  const favorBlock = (state as GameState & { oracles?: { oracles?: Record<string, { met?: boolean }> } }).oracles?.oracles;
  const metOracleIds = ORACLE_IDS.filter((id) => favorBlock?.[id]?.met === true);

  const relicRecords = Array.isArray(state.relics?.relics) ? state.relics.relics : [];
  const relics = {
    held: relicRecords.length,
    named: relicRecords.filter((r) => r && typeof r.keeperName === "string" && r.keeperName.length > 0).length,
    read: relicRecords.filter((r) => r && typeof r.revealedAt === "number").length,
  };

  const entry = ctx.entry;
  return {
    colonyId,
    colonyName: state.playerName || "Unnamed Colony",
    race: state.race ?? null,
    foundedAt: typeof state.createdAt === "number" ? state.createdAt : 0,
    standing: {
      rank: ctx.rank,
      totalColonies: ctx.totalColonies,
      score: entry?.score ?? 0,
      cradleLevel: entry?.cradleLevel ?? 0,
      expeditions: entry?.expeditions ?? 0,
      deeds: entry?.deeds ?? 0,
      codices: entry?.codices ?? 0,
      techs: entry?.techs ?? 0,
    },
    hunter: {
      statusName: HUNTER_STATUS_NAME,
      total: hunterTotal,
      ...tierLine(hunterTotal.total),
    },
    heroes,
    killRanksTotal,
    war: {
      battlesFought: reports.length,
      battlesWon,
      arenaSeason: ctx.arenaSeason,
      arena: {
        bouts: ctx.arena?.bouts ?? 0,
        wins: ctx.arena?.wins ?? 0,
        losses: ctx.arena?.losses ?? 0,
        draws: ctx.arena?.draws ?? 0,
        stakesWins: ctx.arena?.stakesWins ?? 0,
        stakesLosses: ctx.arena?.stakesLosses ?? 0,
      },
    },
    raids,
    keepers,
    milestones: {
      expeditionsCompleted: n0(state.completedExpeditions),
      techsResearched: Array.isArray(state.techsResearched) ? state.techsResearched.length : 0,
      codicesEarned: n0(state.totalCodicesEarned),
      deedsCompleted: Array.isArray(state.deedsCompleted) ? state.deedsCompleted.length : 0,
      breakthroughs: n0(state.totalBreakthroughs),
    },
    ladders: milestoneWallOf(state),
    firsts: firstsChecklistOf(state),
    rewardsTrail: { entriesKept: log.length, totalEmbers: trailEmbers, byReason },
    devotion: {
      total: n0(state.devotion),
      streak: n0(state.devotionStreak),
      oraclesMet: metOracleIds.length,
      oraclesTotal: ORACLE_IDS.length,
      metOracleIds,
    },
    relics,
    works: {
      weaponsBuilt: n0(state.weaponsBuilt),
      satellitesRestored: Array.isArray(state.satellites?.restored) ? state.satellites.restored.length : 0,
    },
  };
}

/** Directory rows from the leaderboard's own ranking — presence-grade:
 *  identity + the public score, nothing else. Rank order preserved. */
export function recordDirectoryFromRanking(entries: ContributionEntry[]): RecordDirectoryRow[] {
  return entries.map((e) => ({
    colonyId: e.gameId,
    colonyName: e.colonyName,
    race: e.race,
    score: e.score,
    foundedAt: e.createdAt,
  }));
}
