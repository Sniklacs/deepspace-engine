// ============================================================================
// CHORUS STRIKES — the Chorus comes (owner: the prologue promises the
// Chorus attacks; GO Nov 23 2026, on the implementation brief's Stage 1).
//
// Until now the Chorus only PRESSED: expeditions into its ground raised
// attention and corruption, and that was the whole of its reach. A strike
// is the pressure made flesh — a real Chorus force, filed from a real
// named Chorus site against the HOME colony, warned ONLY through the
// stage-gated satellite klaxon (blind node = silence, and the strike
// lands anyway), fought as a local Battle on the real engine (watched
// through the standing JOIN door, or on AUTO while the commander is
// away), billed against the real garrison roster exactly once, settled
// exactly once, and reported through the mail like every battle.
//
// THE SHAPE, in one pass (engine.advance owns the clocks):
//   advanceChorusStrikes (Hook A, before the alarm sweep):
//     · TRIGGER — pressure (attention + corruption + a recent bleed)
//       at/above the line, no strike already standing, cooldown spent,
//       no Oracle cleansing standing → file ONE strike: snapshot the
//       origin site's garrison as the attacker force AT FILING (the
//       alarm's stage-3 count is the force that lands), and project it
//       into worldMap.incomingRaids as an IncomingRaidAlert — the local
//       filing adapter. The klaxon sweep reads it like any raid; the
//       cross-server raid endpoints never see it (a strike is a LOCAL
//       event on the defender's own save), and it flies no ships:
//       shipCount 0, shipClasses [] — honest numbers, never fabricated
//       Chorus hull classes in the player intel fields.
//     · TOUCHDOWN (at landsAt, idempotent on battleId) — the defense
//       stands up: the home garrison's available weight commits as the
//       defender's initial segment, and any defense rally the klaxon's
//       RESPOND door called for this strike is CONSUMED — its pledges
//       stamp as defender "rally" segments of the ONE strike battle
//       (the §1.4 rewire: no phantom attack on a scratch garrison, no
//       second report). createBattle + openBattle; the battle fights
//       on the real path from there.
//   settleChorusStrikes (Hook B, after resolveRosterCasualties, before
//   advanceRallies and before after-action filing):
//     · exactly once per strike (the settled stamp): the defense rally
//       resolves defender-side (victory read off the DEFENDER's result,
//       losses off the pledge book — the chorus-report discipline), a
//       Chorus win draws its capped loot from the real stores (the
//       raid discipline: per-field, never more than held), a held
//       defense pays relic dust by the strike's OWN grade read off
//       THIS record — never off battle.zoneId (the §1.12 trap: the
//       zone-priced spoils path in relics.ts stands down for
//       Chorus-attacker battles; this settle is their only payer).
//
// STAGE 1 TRUTH (named, not hidden): the defense is a GARRISON battle.
// Heroes on post, carried weapons, FOB stage and standing turrets are
// NOT Battle inputs for a home colony today, and this module does not
// pretend they fought. Pledged heroes lock and unlock with their rally
// but do not take the field in Stage 1. The full home-defense profile
// is Stage 2 (brief §3.12).
//
// SCAR DISCIPLINE (timer law, Nov 23 2026): the strike book sanitizes
// on every read — a scarred record is dropped, files nothing, launches
// nothing — and every pass over a strike is settle-isolated, so one
// bad record can never abort advance() or starve its neighbours.
// ============================================================================

import type { GameState } from "./types";
import type { IncomingRaidAlert } from "./raid-protocol";
import { EMPTY_RAID_LOOT, type RaidLoot } from "./raids";
import { hashSeed, mulberry32 } from "./map";
import { colonyNodeId, coveredNodeName } from "./satellites";
import { ensureWorldMap } from "./worldmap";
import { ZONES } from "./zones";
import { isCleansed } from "./oracles";
import { sendMail } from "./mailbox";
import { noteMilestoneEvent } from "./milestones";
import {
  LOOT_RESOURCE_KEYS,
  RAID_LOOT_FIELDS,
  storesFromResources,
} from "./raid-resolution";
import { dustForChorusGrade, grantRelicDust } from "./relics";
import { CHORUS_SITES, chorusGarrison, type ChorusGradeId } from "./war/chorus-sites";
import { createBattle, openBattle } from "./war/battle-engine";
import type { Battle, CommittedForce } from "./war/war-types";
import {
  commitRosterWeight,
  rosterForCommit,
  stampRosterSegment,
} from "./war/roster-commit";
import { availableWeight } from "./war/troops";
import {
  rallyForce,
  syncRallyTo,
  touchRally,
  type Rally,
} from "./war/rallies";
import { allianceOf, logAllianceActivity, queueAllianceFx } from "./war/alliances";
import { queuePush, strikeLandedPush, strikeSettledPush } from "./push-outbox";

// ---------------------------------------------------------------------------
// THE PENCILS — every unruled number in ONE named place (brief §3).
// Hans said GO knowing these are pencils: each is set to the brief's
// recommended value where the brief recommends one, else the most
// conservative honest reading of the doctrine. His strike on any of
// them is a one-line change here and nowhere else.
// ---------------------------------------------------------------------------

/** §3.3 FORCE MODEL — the brief's Stage 1 recommendation: field the
 *  ABSOLUTE site ladder (the pinned chorusGarrison force: G3 = strength
 *  186, 100 troops), NOT the doctrine ratio off the defender's power.
 *  The grade a strike fields in Stage 1: G3 Bulwark, the doctrine's
 *  ruled default — the fair fight. Grade movement is Stage 2 (§3.13). */
export const CHORUS_STRIKE_GRADE: ChorusGradeId = 3;

/** §3.1 TRIGGER — pressure at/above this line raises a strike.
 *  Pressure = chorusAttention + corruption (+ the bleed bonus below),
 *  each gauge 0–100, so the line sits at 120 of 200: a colony must be
 *  genuinely steeped in the Chorus's attention — deep digging, taint
 *  uncleansed — before the survivor decides to come. */
export const CHORUS_STRIKE_PRESSURE_MIN = 120;

/** §3.1 THE BLEED — a battle this colony LOST within this window adds
 *  CHORUS_STRIKE_BLEED_BONUS to its pressure (the doctrine: it strikes
 *  weakness, and counterattacks when the player bleeds — the brief's
 *  recommendation counts a recent bleed double-weight in the mix). */
export const CHORUS_STRIKE_BLEED_WINDOW_MS = 24 * 3600_000;
export const CHORUS_STRIKE_BLEED_BONUS = 30;

/** §3.4 WARNING — one transit time for every colony (30 minutes, the
 *  defense-rally lead the RESPOND door already pledges against).
 *  Satellite stage changes the warning's DETAIL, never its length —
 *  a blind node getting a shorter clock would punish blindness twice. */
export const CHORUS_STRIKE_WARNING_MS = 30 * 60_000;

/** §3.2 FREQUENCY — at most one strike per colony per this span,
 *  measured from the last strike's touchdown. Filing does NOT spend
 *  or reset the pressure that caused the strike (the brief's
 *  recommendation: the strike is the pressure made flesh, not its
 *  cure) — pressure decays on its own gauges' clocks, and this
 *  cooldown is what keeps a steeped colony from being farmed. */
export const CHORUS_STRIKE_COOLDOWN_MS = 7 * 24 * 3600_000;

/** §3.6 LOST DEFENSE — on a Chorus win, the strike draws this fraction
 *  of each cargo store at risk (the raid loot fields, per-field,
 *  never more than the colony holds, exactly once). The home colony
 *  itself is never taken. */
export const CHORUS_STRIKE_LOOT_FRACTION = 0.25;

/** §3.5 WON DEFENSE — a held defense is a won Chorus fight and pays
 *  relic dust by the strike's real grade (dustForChorusGrade), paid
 *  HERE, off the strike record — the one switch that turns it on. */
export const CHORUS_STRIKE_DUST_ON_DEFENSE_WIN = true;

/** §3.8 GRACE FLOOR — Stage 1 fields none beyond the pressure gate
 *  itself (pressure only rises through real expeditions, so a new
 *  colony sits at 0 and is never farmed). Named so a floor — minimum
 *  garrison weight, colony age, Cradle tier — is a one-line change. */
export const CHORUS_STRIKE_MIN_GARRISON_WEIGHT = 0;

/** The strike book keeps at most this many records (settled history
 *  prunes oldest-first; a standing strike is never pruned). */
export const CHORUS_STRIKE_BOOK_MAX = 24;

// ---------------------------------------------------------------------------
// The record
// ---------------------------------------------------------------------------

export type ChorusStrikeStatus = "inbound" | "landed" | "settled";

export interface ChorusStrike {
  /** Deterministic: `strike-<gameId>-<filedAt>` — repeated ticks and
   *  crash-replays file exactly one. */
  id: string;
  /** The IncomingRaidAlert's id in worldMap.incomingRaids — the
   *  klaxon, the RESPOND door and the defense-rally dedupe all key
   *  off this, exactly as for a player raid. */
  raidId: string;
  filedAt: number;
  landsAt: number;
  /** The strike's grade (Stage 1: CHORUS_STRIKE_GRADE). Settlement
   *  reads grade and origin from HERE, never from the battle's zone. */
  grade: ChorusGradeId;
  /** The real named Chorus site the force marches from (a site of
   *  the strike's grade). */
  originZoneId: string;
  /** The colony's home node — the ground the alarm names. */
  nodeId: string;
  /** The attacker force, snapshotted AT FILING from the origin
   *  site's garrison (side flipped to "attacker"). The force that
   *  lands is this force; the alarm's stage-3 troop count is its
   *  troop count. */
  force: CommittedForce;
  status: ChorusStrikeStatus;
  /** The strike Battle's id, once stood up at touchdown. */
  battleId?: string;
  settledAt?: number;
  /** On a Chorus win: the loot actually drawn (the applied truth). */
  lootTaken?: RaidLoot;
}

// ---------------------------------------------------------------------------
// The book — sanitized on every read (timer scar law).
// ---------------------------------------------------------------------------

function finiteMs(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.trunc(v) : 0;
}

function cleanForce(raw: unknown): CommittedForce | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Partial<CommittedForce>;
  if (typeof f.colonyId !== "string" || !f.colonyId.startsWith("chorus-")) return null;
  if (typeof f.troops !== "number" || !Number.isFinite(f.troops)) return null;
  // Normalize IN PLACE: the book's records keep their identity across
  // reads, so a reference handed out by raiseChorusStrike is the same
  // object the advance passes mutate (battleId, status, settledAt).
  f.side = "attacker";
  if (typeof f.colonyName !== "string" || !f.colonyName) f.colonyName = "The Chorus";
  if (!Array.isArray(f.heroSquad)) f.heroSquad = [];
  if (!Array.isArray(f.weapons)) f.weapons = [];
  f.troops = Math.max(0, Math.trunc(f.troops));
  f.fobStage = Math.max(0, Math.min(4, Math.trunc(f.fobStage as number) || 0)) as CommittedForce["fobStage"];
  return f as CommittedForce;
}

function cleanStrike(raw: unknown): ChorusStrike | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<ChorusStrike>;
  if (typeof r.id !== "string" || !r.id) return null;
  if (typeof r.raidId !== "string" || !r.raidId) return null;
  if (r.status !== "inbound" && r.status !== "landed" && r.status !== "settled") return null;
  const filedAt = finiteMs(r.filedAt);
  const landsAt = finiteMs(r.landsAt);
  if (!filedAt || !landsAt) return null;
  const grade = Math.trunc(r.grade as number);
  if (!(grade >= 1 && grade <= 5)) return null;
  if (typeof r.originZoneId !== "string" || !r.originZoneId) return null;
  const force = cleanForce(r.force);
  if (!force) return null; // a strike whose force cannot be read launches nothing
  // In-place normalization (identity preserved — see cleanForce).
  r.filedAt = filedAt;
  r.landsAt = landsAt;
  r.grade = grade as ChorusGradeId;
  r.force = force;
  if (typeof r.nodeId !== "string") r.nodeId = "";
  if (typeof r.battleId !== "string" || !r.battleId) delete r.battleId;
  if (!finiteMs(r.settledAt)) delete r.settledAt;
  if (!r.lootTaken || typeof r.lootTaken !== "object") delete r.lootTaken;
  return r as ChorusStrike;
}

/** Read the strike book, repairing it in place: non-records and
 *  scarred records drop (they file nothing, launch nothing), settled
 *  history prunes past the cap, standing strikes never prune. */
export function ensureChorusStrikes(state: GameState): ChorusStrike[] {
  const raw = (state as { chorusStrikes?: unknown }).chorusStrikes;
  const list: ChorusStrike[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const clean = cleanStrike(entry);
      if (clean) list.push(clean);
    }
  }
  if (list.length > CHORUS_STRIKE_BOOK_MAX) {
    const standing = list.filter((s) => s.status !== "settled");
    const settled = list.filter((s) => s.status === "settled");
    const keepSettled = settled.slice(Math.max(0, settled.length - Math.max(0, CHORUS_STRIKE_BOOK_MAX - standing.length)));
    const kept = [...standing, ...keepSettled].sort((a, b) => a.filedAt - b.filedAt);
    state.chorusStrikes = kept;
    return kept;
  }
  state.chorusStrikes = list;
  return list;
}

/** The strike a raid id belongs to (the defense-rally adapter's key). */
export function chorusStrikeByRaidId(state: GameState, raidId: string): ChorusStrike | null {
  const raw = (state as { chorusStrikes?: unknown }).chorusStrikes;
  if (!Array.isArray(raw)) return null;
  for (const entry of raw) {
    const clean = cleanStrike(entry);
    if (clean && clean.raidId === raidId) return clean;
  }
  return null;
}

/** A strike currently standing against this colony (inbound, or
 *  landed and not yet settled) — at most one ever stands. */
export function standingChorusStrike(state: GameState): ChorusStrike | null {
  return ensureChorusStrikes(state).find((s) => s.status !== "settled") ?? null;
}

// ---------------------------------------------------------------------------
// The trigger — weakness, read off gauges the game already keeps.
// ---------------------------------------------------------------------------

export interface StrikePressure {
  attention: number;
  corruption: number;
  /** A battle this colony lost inside the bleed window stands. */
  bleed: boolean;
  pressure: number;
}

/** Pressure = attention + corruption, plus the bleed bonus when the
 *  colony lost a battle recently (the survivor smells blood). Pure
 *  read over state — the same gauges expeditions feed and advance
 *  decays. No dice: the Chorus senses weakness, it does not roll. */
export function strikePressure(state: GameState, now: number): StrikePressure {
  const attention = Math.max(0, Math.min(100, state.chorusAttention || 0));
  const corruption = Math.max(0, Math.min(100, state.corruption || 0));
  let bleed = false;
  for (const b of state.battles ?? []) {
    if (!b || b.status !== "resolved" || !b.result) continue;
    const endedAt = b.result.endedAt ?? 0;
    if (!endedAt || now - endedAt > CHORUS_STRIKE_BLEED_WINDOW_MS) continue;
    const mine = b.attacker.colonyId === state.gameId ? "attacker" : b.defender.colonyId === state.gameId ? "defender" : null;
    if (!mine) continue;
    const won = b.result.outcome === (mine === "attacker" ? "attacker_victory" : "defender_victory");
    if (!won && b.result.outcome !== "standoff") {
      bleed = true;
      break;
    }
  }
  return {
    attention,
    corruption,
    bleed,
    pressure: attention + corruption + (bleed ? CHORUS_STRIKE_BLEED_BONUS : 0),
  };
}

/** The origin site for the next strike: a real named site OF THE
 *  STRIKE'S GRADE, picked deterministically by colony + serial (the
 *  brief's "nearest first" has no distance system to read in Stage 1;
 *  the rotation stands in its place and is named as such). */
export function strikeOriginZoneId(state: GameState, serial: number): string {
  const sites = CHORUS_SITES.filter((s) => s.grade === CHORUS_STRIKE_GRADE);
  const pool = sites.length > 0 ? sites : CHORUS_SITES;
  const rng = mulberry32(hashSeed(`chorus-strike-origin:${state.gameId ?? ""}:${serial}`));
  return pool[Math.floor(rng() * pool.length)].zoneId;
}

function siteName(zoneId: string): string {
  return ZONES.find((z) => z.id === zoneId)?.name ?? zoneId;
}

// ---------------------------------------------------------------------------
// FILING — the local adapter into the alert shape the klaxon reads.
// ---------------------------------------------------------------------------

/** Project a strike into worldMap.incomingRaids (dedupe by raidId).
 *  NO mail, NO log line: detection is satellite-only, and a warning
 *  the alarm did not earn would break the intel law. */
function fileStrikeAlert(state: GameState, strike: ChorusStrike, now: number): void {
  const wm = ensureWorldMap(state, now);
  if (wm.incomingRaids.some((r) => r && r.raidId === strike.raidId)) return;
  const alert: IncomingRaidAlert = {
    raidId: strike.raidId,
    attackerWorldId: "chorus",
    attackerWorldName: "The Chorus",
    attackerNames: ["The Chorus"],
    targetColonyId: state.gameId ?? "",
    targetOwnerName: state.playerName ?? "",
    shipCount: 0,
    shipClasses: [],
    troopCount: strike.force.troops,
    landsAt: strike.landsAt,
    launchedAt: strike.filedAt,
    seen: false,
  };
  wm.incomingRaids.push(alert);
}

/** File ONE strike, if the trigger stands. Returns the strike filed,
 *  or null. The caller (advance) has already reckoned pressure decay
 *  and cleansing for this tick. */
export function raiseChorusStrike(state: GameState, now: number): ChorusStrike | null {
  if (!state.race || !state.gameId) return null;
  const book = ensureChorusStrikes(state);
  if (book.some((s) => s.status !== "settled")) return null; // one stands at a time
  const lastLanded = book.reduce((m, s) => Math.max(m, s.landsAt || 0), 0);
  if (lastLanded > 0 && now - lastLanded < CHORUS_STRIKE_COOLDOWN_MS) return null;
  if (isCleansed(state, now)) return null; // §3.10: cleansing prevents filing while it stands
  const p = strikePressure(state, now);
  if (p.pressure < CHORUS_STRIKE_PRESSURE_MIN) return null;
  if (CHORUS_STRIKE_MIN_GARRISON_WEIGHT > 0) {
    const roster = rosterForCommit(state, { kind: "home" });
    if (!roster || availableWeight(roster) < CHORUS_STRIKE_MIN_GARRISON_WEIGHT) return null;
  }
  const originZoneId = strikeOriginZoneId(state, book.length);
  const garrison = chorusGarrison(originZoneId);
  if (!garrison) return null;
  const force: CommittedForce = { ...structuredClone(garrison), side: "attacker" };
  const strike: ChorusStrike = {
    id: `strike-${state.gameId}-${now}`,
    raidId: `chorus-strike-${now}`,
    filedAt: now,
    landsAt: now + CHORUS_STRIKE_WARNING_MS,
    grade: CHORUS_STRIKE_GRADE,
    originZoneId,
    nodeId: colonyNodeId(state),
    force,
    status: "inbound",
  };
  book.push(strike);
  fileStrikeAlert(state, strike, now);
  return strike;
}

// ---------------------------------------------------------------------------
// TOUCHDOWN — the defense stands up as ONE local Battle.
// ---------------------------------------------------------------------------

/** Defense rallies the RESPOND door called against this strike and
 *  that this save canonically holds (caller = this colony). Mirrors
 *  in this save of other colonies' rallies never match: a strike is
 *  local, and only its own colony's rallies feed its battle. */
function defenseRalliesForStrike(state: GameState, strike: ChorusStrike): Rally[] {
  const store = state.rallies ?? {};
  const me = state.gameId ?? "";
  return Object.values(store).filter(
    (r): r is Rally =>
      !!r &&
      typeof r === "object" &&
      r.callerId === me &&
      r.target?.kind === "defense-point" &&
      r.target?.zoneId === strike.raidId,
  );
}

/** Release a defense rally that can no longer join the fight (called
 *  after touchdown, or empty at it): every pledge marches home through
 *  the same release-rally-pledge fx cancelRally queues — one lock, one
 *  release, idempotent on the fx key. */
function releaseDefenseRally(state: GameState, r: Rally): void {
  for (const p of r.pledges) {
    queueAllianceFx(state, {
      kind: "release-rally-pledge",
      colonyId: p.colonyId,
      rallyId: r.id,
      pledgeId: p.id,
      troops: p.troops,
      heroIds: p.heroes.map((h) => h.id),
      key: `release-pledge:${r.id}:${p.id}`,
    });
  }
  r.pledges = [];
  r.state = "cancelled";
  touchRally(r);
  const a = allianceOf(state, r.callerId);
  syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
}

/** Stand the strike's Battle up at touchdown. Idempotent on
 *  battleId. Returns the colony-log line the landing speaks — an
 *  EVENT line (the fight is at the gates), never a warning: the
 *  warning was the klaxon's to give, or not. */
export function landChorusStrike(state: GameState, strike: ChorusStrike, now: number): string | null {
  if (strike.status !== "inbound" || strike.battleId) return null;
  const me = state.gameId ?? "";

  // The garrison that is HOME at touchdown is what fights: available
  // weight only — the muster queue has not arrived, and troops
  // committed elsewhere are away (buildDefenderCard's standing rule).
  // commitRosterWeight clamps to availableWeight — asking for the
  // sky commits everything that stands home, and nothing that isn't.
  const committed = commitRosterWeight(state, { kind: "home" }, Number.MAX_SAFE_INTEGER);

  // Consume the defense rallies: pledges become defender segments of
  // THIS battle. An empty rally is released, never launched.
  const rallies = defenseRalliesForStrike(state, strike).filter((r) => r.state === "open");
  let pledgeWeight = 0;
  const joining: Rally[] = [];
  for (const r of rallies) {
    const f = rallyForce(r);
    if (f.troops <= 0 && f.heroes.length === 0) {
      releaseDefenseRally(state, r);
      continue;
    }
    pledgeWeight += f.troops;
    joining.push(r);
  }

  const defender: CommittedForce = {
    side: "defender",
    colonyId: me,
    colonyName: state.playerName ?? "Commander",
    heroSquad: [],
    weapons: [],
    troops: committed + pledgeWeight,
    fobStage: 0,
  };
  const battle = createBattle(
    {
      zoneId: strike.originZoneId,
      zoneName: coveredNodeName(strike.nodeId || colonyNodeId(state)),
      attacker: structuredClone(strike.force),
      defender,
    },
    strike.landsAt, // the battle's clock starts at touchdown, even if this tick is late
  );
  if (committed > 0) {
    stampRosterSegment(battle, "defender", {
      id: `strike-${strike.id}-garrison`,
      kind: "initial",
      home: { kind: "home" },
      weight: committed,
      tollsPaid: 0,
      committedAt: now,
    });
  }
  for (const r of joining) {
    for (const p of r.pledges) {
      if (p.troops <= 0) continue;
      stampRosterSegment(battle, "defender", {
        id: `rally-${r.id}-${p.colonyId}`,
        kind: "rally",
        home: { kind: "home" },
        weight: p.troops,
        tollsPaid: 0,
        colonyId: p.colonyId,
        committedAt: now,
      });
    }
    r.state = "launched";
    r.launchedAt = now;
    r.battleId = battle.id;
    touchRally(r);
    const a = allianceOf(state, r.callerId);
    if (a && a.id === r.allianceId) {
      logAllianceActivity(a, "rally-launched", `⚔️ The defense of ${battle.zoneName} stood up — the war band holds the gates against the Chorus.`, { at: now });
    }
    syncRallyTo(state, r, a ? a.members.map((m) => m.colonyId) : []);
  }
  openBattle(state, battle);
  strike.status = "landed";
  strike.battleId = battle.id;
  // PHONE PUSH — THE LANDING (Hans's strike, Nov 24 2026: a warning
  // when the klaxon goes off AND a warning when they hit, to
  // everybody). Queued at the flip itself, so exactly-once rides the
  // status change — a landed strike never re-enters this path, and
  // the tag dedupes any replay. NO satellite gate: the landing is an
  // EVENT on the colony's own ground, not intel — the log line
  // below speaks it to everyone, blind or not, and so does the
  // phone. No suppression for a player who is on right now, either:
  // he struck that down by name.
  queuePush(state, strikeLandedPush(strike.id, battle.zoneName, now));
  return `⚔️ The Chorus has come — a strike force out of ${siteName(strike.originZoneId)} is at the gates of ${battle.zoneName}. The garrison stands.`;
}

// ---------------------------------------------------------------------------
// Hook A — raise + land. Runs in advance BEFORE the alarm sweep, so a
// strike filed this tick can sound its klaxon this tick, and a strike
// due this tick stands its battle up before advanceBattles can
// resolve it (the one-long-while-away-tick leg rides exactly this).
// ---------------------------------------------------------------------------

export function advanceChorusStrikes(state: GameState, now: number): string[] {
  const lines: string[] = [];
  const book = ensureChorusStrikes(state);
  for (const strike of book) {
    if (strike.status !== "inbound" || now < strike.landsAt) continue;
    try {
      const line = landChorusStrike(state, strike, now);
      if (line) lines.push(line);
    } catch (err) {
      // SETTLE ISOLATION: a strike that cannot stand holds its state
      // and retries next tick; it never aborts the advance.
      console.error(`[advance] chorus strike ${strike.id} failed to land; holding for the next tick:`, (err as Error)?.message || err);
    }
  }
  try {
    raiseChorusStrike(state, now);
  } catch (err) {
    console.error(`[advance] chorus strike trigger failed; no strike filed this tick:`, (err as Error)?.message || err);
  }
  return lines;
}

// ---------------------------------------------------------------------------
// SETTLEMENT — exactly once, off the strike record.
// ---------------------------------------------------------------------------

/** Resolve the defense rally bound to a settled strike battle,
 *  defender-side: victory reads off the DEFENDER's result, losses
 *  read off the pledge book with the defender segments' surviving
 *  tolls (the chorus-report discipline — resolveRosterCasualties has
 *  already billed and zeroed the segment weights by the time this
 *  runs; pledges are never billed, so they still tell the truth). */
function resolveDefenseRally(state: GameState, r: Rally, battle: Battle, now: number): void {
  const victory = battle.result?.outcome === "defender_victory";
  const segs = battle.internal.rosterCommits?.defender ?? [];
  const simulated = Math.max(1, Math.trunc(battle.defender.troops) || 1);
  const tollsPaid = segs.reduce((s, x) => s + (x.tollsPaid || 0), 0);
  const toBill = Math.max(0, battle.casualties.defender - tollsPaid);
  const frac = Math.min(1, Math.max(0, toBill / simulated));
  const tollByColony = new Map<string, number>();
  for (const s of segs) {
    if (s.kind !== "rally" || !s.colonyId) continue;
    tollByColony.set(s.colonyId, (tollByColony.get(s.colonyId) ?? 0) + (s.tollsPaid || 0));
  }
  const losses: Record<string, number> = {};
  for (const p of r.pledges) {
    const billed = Math.max(0, p.troops - (tollByColony.get(p.colonyId) ?? 0));
    losses[p.colonyId] = Math.round(billed * frac);
  }
  r.outcome = { victory, lootSupplies: 0, shares: {}, losses };
  r.state = "resolved";
  r.resolvedAt = now;
  const a = allianceOf(state, r.callerId);
  if (a && a.id === r.allianceId) {
    logAllianceActivity(
      a,
      "rally-resolved",
      victory
        ? `🏆 The defense held at ${battle.zoneName} — the Chorus was turned back from the gates.`
        : `💀 The defense of ${battle.zoneName} fell to the Chorus.`,
      { at: now },
    );
  }
  // Pledged heroes come home (the unlock fx, exactly as resolveRally
  // fans it out — the local applier lifts this save's own locks).
  for (const p of r.pledges) {
    if (p.heroes.length > 0) {
      queueAllianceFx(state, {
        kind: "unlock-rally-heroes",
        colonyId: p.colonyId,
        rallyId: r.id,
        heroIds: p.heroes.map((h) => h.id),
        key: `rally-heroes:${r.id}:${p.colonyId}`,
      });
    }
  }
  touchRally(r);
  const la = allianceOf(state, r.callerId);
  syncRallyTo(state, r, la ? la.members.map((m) => m.colonyId) : []);
}

/** Settle one landed strike whose battle has resolved. Exactly once
 *  (the settled stamp lands before any stake moves). Returns the
 *  colony-log line, or null when the battle still fights. */
export function settleChorusStrike(state: GameState, strike: ChorusStrike, now: number): string | null {
  if (strike.status !== "landed" || !strike.battleId) return null;
  const battle = (state.battles ?? []).find((b) => b && b.id === strike.battleId);
  if (!battle || battle.status !== "resolved" || !battle.result) return null;
  const outcome = battle.result.outcome;
  strike.status = "settled";
  strike.settledAt = now;

  // The defense rally resolves with its battle — defender-side, one
  // fight, one report. A rally called too late (still open) is
  // released: its pledges march home untouched.
  for (const r of defenseRalliesForStrike(state, strike)) {
    if (r.state === "launched" && r.battleId === battle.id) {
      resolveDefenseRally(state, r, battle, now);
    } else if (r.state === "open") {
      releaseDefenseRally(state, r);
    }
  }

  // THE STAKES — only what was ruled, only once, never more than held.
  let lootLine = "";
  if (outcome === "attacker_victory") {
    const stores = storesFromResources(state.resources);
    const resources = state.resources as unknown as Record<string, number>;
    const loot: RaidLoot = { ...EMPTY_RAID_LOOT };
    for (const f of RAID_LOOT_FIELDS) {
      const take = Math.min(Math.floor((stores[f] ?? 0) * CHORUS_STRIKE_LOOT_FRACTION), Math.max(0, Math.floor(resources[LOOT_RESOURCE_KEYS[f]] ?? 0)));
      if (take > 0) {
        resources[LOOT_RESOURCE_KEYS[f]] = (resources[LOOT_RESOURCE_KEYS[f]] ?? 0) - take;
        loot[f] = take;
      }
    }
    strike.lootTaken = loot;
    const total = RAID_LOOT_FIELDS.reduce((s, f) => s + loot[f], 0);
    if (total > 0) {
      const parts = RAID_LOOT_FIELDS.filter((f) => loot[f] > 0).map((f) => `${loot[f]} ${f}`);
      lootLine = ` It carried off ${parts.join(", ")}.`;
      sendMail(state, {
        from: "system",
        subject: `⚔️ Chorus strike — the Chorus broke through`,
        body: `The Chorus strike out of ${siteName(strike.originZoneId)} broke the defense at ${battle.zoneName}. Your losses stand in the battle report in this mail. It carried off ${parts.join(", ")} from your stores — no more than you held, taken once.`,
        category: "battle",
        sentAt: now,
      });
    }
  }

  // A held defense pays dust by the strike's OWN grade — read off
  // this record, gated by the one switch (relics.ts's zone-priced
  // spoils stand down for Chorus-attacker battles; see paySpoils).
  let dustLine = "";
  if (outcome === "defender_victory" && CHORUS_STRIKE_DUST_ON_DEFENSE_WIN) {
    const dust = dustForChorusGrade(strike.grade);
    if (dust > 0) {
      grantRelicDust(state, dust);
      dustLine = ` The wreckage gave up ${dust} relic dust to the Vault.`;
    }
  }

  // The warning record closes with the applied truth (the raid
  // book's own discipline: resolved + the attacker's verdict).
  const wm = ensureWorldMap(state, now);
  const alert = wm.incomingRaids.find((r) => r && r.raidId === strike.raidId);
  if (alert) {
    alert.resolved = true;
    alert.won = outcome === "attacker_victory";
    if (strike.lootTaken) alert.lootTaken = strike.lootTaken;
    alert.defenderLossesApplied = battle.casualties.defender;
  }

  // A defense answered — the milestone the raid verdicts also count.
  noteMilestoneEvent(state, "defenseResponses");

  const verdict =
    outcome === "defender_victory"
      ? `The defense held — the Chorus was turned back from ${battle.zoneName}.`
      : outcome === "attacker_victory"
        ? `The Chorus broke through at ${battle.zoneName}.`
        : `The strike at ${battle.zoneName} ended in a standoff — both sides broke off.`;
  // PHONE PUSH — THE SETTLEMENT (STRIKE-NOTIFICATIONS-AUDIT §2c):
  // queued here, inside the once-only region — the settled stamp
  // above already landed, so no replay can queue a second. No intel
  // gate applies: this is the colony's OWN battle result, the same
  // reckoning the report carries to a blind colony's mail. One push
  // (P3), on EVERY settlement (P1) — held, broke through, standoff.
  queuePush(state, strikeSettledPush(strike.id, outcome, battle.zoneName, now));
  return `⚔️ Chorus strike settled: ${verdict} Your losses: ${battle.casualties.defender} troops.${lootLine}${dustLine} The full report stands in your mail.`;
}

// ---------------------------------------------------------------------------
// Hook B — settle. Runs in advance AFTER resolveRosterCasualties
// (casualties are real and the rally losses can be read off the
// pledge book), BEFORE advanceRallies (so no defense rally keyed to
// a strike is ever resolved attacker-side by the pooled path) and
// before after-action filing (so the report carries settled truth).
// ---------------------------------------------------------------------------

export function settleChorusStrikes(state: GameState, now: number): string[] {
  const lines: string[] = [];
  for (const strike of ensureChorusStrikes(state)) {
    if (strike.status !== "landed") continue;
    try {
      const line = settleChorusStrike(state, strike, now);
      if (line) lines.push(line);
    } catch (err) {
      console.error(`[advance] chorus strike ${strike.id} failed to settle; holding for the next tick:`, (err as Error)?.message || err);
    }
  }
  return lines;
}
