// ============================================================================
// THE REINFORCEMENT BIN (owner, Nov 26 2026) — a reinforcement SUPPLY,
// in the owner's word. The player puts squads into the bin — a held
// pool earmarked as battle reinforcements — and the game feeds them
// into his fights without him standing over it:
//
//   • THE BIN: squads staged here are REAL bodies. Staging locks the
//     squad's supply-weight out of the Cradle garrison roster (the
//     roster-commit ledger — committedWeight), so a bin squad can
//     never be promised twice. Pulling a squad back releases the lock.
//   • DEFAULT ROUTING (Completion Law family): the bin can be set as
//     the DEFAULT destination for finished troops — when a muster
//     order completes, its troops dump into the bin automatically
//     (engine.advance routes them through routeMusteredToBin). A set
//     default runs without asking.
//   • WAYPOINT MUSTER: or the default is a WAYPOINT on the player's
//     own section — finished troops GATHER there (the gathered pool
//     on this record; the ground plots it from the same numbers).
//     Gathered troops stay garrison-available until the player moves
//     them into the bin — a waypoint is a meeting place, not a lock.
//   • BATTLE TOGGLE: at a battle's start (a rally or anything) a
//     quick toggle stands there: REINFORCEMENTS SUPPLIED — yes / no.
//     The choice stamps per colony on the battle (BinSupplyChoice);
//     an unstamped battle reads the bin's standing default live.
//   • AUTO-FILL: with YES, when one of the player's squads dies in
//     the battle, the next squad from the bin fills its place
//     automatically (the judge — advanceBinReinforcements in
//     battle-engine.ts, riding the aid-arrival pattern: the fill
//     stamps a "reinforcement" roster segment, joins the force, and
//     re-prices the fight).
//   • SHIPS SHORT: if the bin is short, it ships anyway with
//     whatever it's got left — fills happen one-for-one while
//     squads last, then the battle simply continues unsupplied.
//     The same law at staging: a squad the garrison can only partly
//     spare stages with what exists, and says so.
//   • OFFLINE LAW: all of it runs while the player is OFFLINE —
//     knocked offline mid-attack, the reinforcements still go
//     (server-judged in advanceBattles, never client-driven).
//
// SQUAD DEATH, defined honestly: battle casualties are per-side
// totals (there is no per-squad death truth in the engine), so the
// judge walks the side's ORIGINAL committed segments in stamped
// order — for a plan battle those literally are the per-vector
// squads — and a squad reads dead when the side's ticking casualties
// (the player's share, pro-rata by committed weight when allies
// share the side) consume its full weight.
//
// V1 SEAMS (named, not faked):
//   • PRESET LAYER: the bin carries formations/presets saying WHAT
//     supplies — the saved squad presets live on the `saved-loadouts`
//     branch (game/war/squad-presets.ts, unmerged). The door is
//     stagePresetInBin() below: it takes a preset's plain picks, so
//     it compiles and works on base today; at the merge,
//     squad-presets.ts's SquadPreset ({ picks, module }) feeds it —
//     the module lines ride the preset's own application path, the
//     bin stages the bodies. Recorded formations feed the same door
//     through their picks. Until then the fallback is the ordered
//     squad list: fills ship bin.squads in order, first squad first.
//   • FIGHTING HOME: the bin draws on the Cradle garrison only. A
//     side fighting out of a forward base (base-homed segments)
//     does not draw the bin in v1 — a forward-base bin is a
//     follow-up, not a silent gap.
//   • A shipped bin squad is SPENT as a unit: it becomes a normal
//     battle segment; its survivors come home to the garrison at
//     resolve like any committed troops — they do not re-form in
//     the bin.
//
// EVERY NUMBER BELOW IS A PENCIL. The owner's pen settles them.
// ============================================================================

import type { GameState } from "../types";
import type { Battle, BattleSide, BinFillRecord } from "./war-types";
import type { DeploymentPick } from "./deploy-loadout";
import {
  availableWeight,
  commitWeight,
  isTroopTier,
  isTroopType,
  label,
  releaseWeight,
  rosterByTier,
  supplyWeight,
  type TroopRoster,
  type TroopTier,
  type TroopType,
} from "./troops";
import { FIELD_D, FIELD_W } from "../ground/ground-model";

/** How many squads the bin can hold at once (PENCIL). */
export const BIN_SQUAD_CAP = 12;

/** A bin squad's name, longest (the preset family's measure). */
export const BIN_NAME_MAX = 40;

/** Where finished troops go when a muster order completes. */
export type BinDestination = "garrison" | "bin" | "waypoint";

/** How a bin squad got there. "preset" rows arrive through
 *  stagePresetInBin — the saved-loadouts seam (see header). */
export type BinSquadSource = "manual" | "muster" | "preset";

export interface BinSquad {
  id: string;
  name: string;
  /** The composition that marches (type × tier × count). */
  picks: DeploymentPick[];
  /** Supply weight — locked out of the garrison roster at staging
   *  and transferred to the battle segment when the squad ships. */
  weight: number;
  stagedAt: number;
  source: BinSquadSource;
  /** The saved preset this squad was staged from, when it was
   *  (the preset seam — the name is the preset book's key). */
  presetName?: string;
}

export interface ReinforcementBin {
  /** The held pool, in ship order — fills take from the front. */
  squads: BinSquad[];
  /** The standing toggle: do my battles draw the bin unless a
   *  battle's own stamped choice says otherwise? */
  supplyByDefault: boolean;
  /** The finished-troop routing default (Completion Law). */
  defaultDestination: BinDestination;
  /** The muster waypoint on the player's own section (ground-scene
   *  meters), or null when none is marked. */
  waypoint: { x: number; z: number } | null;
  /** Troops gathered at the waypoint, by type × tier. Not locked —
   *  they remain the garrison's until moved into the bin. */
  gathered: DeploymentPick[];
  /** Sequence counter for deterministic squad ids. */
  seq: number;
}

export function emptyReinforcementBin(): ReinforcementBin {
  return {
    squads: [],
    supplyByDefault: true,
    defaultDestination: "garrison",
    waypoint: null,
    gathered: [],
    seq: 0,
  };
}

// ---- sanitation -------------------------------------------------------------

/** Clean a raw picks list into well-formed DeploymentPicks (the
 *  squad-preset book's discipline: known types, real tiers, whole
 *  positive counts, capped length). Pure. */
export function cleanBinPicks(raw: unknown): DeploymentPick[] {
  if (!Array.isArray(raw)) return [];
  const out: DeploymentPick[] = [];
  for (const p of raw.slice(0, 64)) {
    if (!p || typeof p !== "object") continue;
    const pick = p as { type?: unknown; tier?: unknown; count?: unknown; rank?: unknown };
    if (typeof pick.type !== "string" || !isTroopType(pick.type)) continue;
    const tier = typeof pick.tier === "number" && isTroopTier(pick.tier) ? pick.tier : 1;
    const count = typeof pick.count === "number" ? Math.max(0, Math.trunc(pick.count)) : 0;
    if (count <= 0) continue;
    out.push({
      type: pick.type as TroopType,
      tier: tier as TroopTier,
      count,
      ...(typeof pick.rank === "number" ? { rank: Math.max(0, Math.trunc(pick.rank)) } : {}),
    });
  }
  return out;
}

/** The supply weight of a picks list (the battle engine's unit). */
export function picksWeight(picks: readonly DeploymentPick[]): number {
  return picks.reduce((n, p) => n + p.count * supplyWeight(p.type), 0);
}

function cleanBinSquad(raw: unknown): BinSquad | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<BinSquad>;
  if (typeof s.id !== "string" || s.id.length === 0) return null;
  const picks = cleanBinPicks(s.picks);
  if (picks.length === 0) return null;
  const weight = typeof s.weight === "number" && s.weight > 0 ? Math.trunc(s.weight) : picksWeight(picks);
  if (weight <= 0) return null;
  return {
    id: s.id,
    name: typeof s.name === "string" && s.name.trim() ? s.name.trim().slice(0, BIN_NAME_MAX) : squadAutoName(picks),
    picks,
    weight,
    stagedAt: typeof s.stagedAt === "number" ? s.stagedAt : 0,
    source: s.source === "muster" || s.source === "preset" ? s.source : "manual",
    ...(typeof s.presetName === "string" && s.presetName ? { presetName: s.presetName.slice(0, BIN_NAME_MAX) } : {}),
  };
}

function cleanWaypoint(raw: unknown): { x: number; z: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const w = raw as { x?: unknown; z?: unknown };
  if (typeof w.x !== "number" || typeof w.z !== "number") return null;
  return { x: clampFieldX(w.x), z: clampFieldZ(w.z) };
}

function clampFieldX(x: number): number {
  return Math.max(-FIELD_W / 2, Math.min(FIELD_W / 2, Math.round(x)));
}
function clampFieldZ(z: number): number {
  return Math.max(-FIELD_D / 2, Math.min(FIELD_D / 2, Math.round(z)));
}

/** Normalize any stored value into a well-formed bin (migration-safe:
 *  scarred squads drop, the book trims to its cap, unknown values
 *  shed — the house sanitizer discipline). Pure. */
export function sanitizeReinforcementBin(raw: unknown): ReinforcementBin {
  const bin = emptyReinforcementBin();
  if (!raw || typeof raw !== "object") return bin;
  const r = raw as Partial<ReinforcementBin>;
  if (Array.isArray(r.squads)) {
    const seen = new Set<string>();
    for (const s of r.squads) {
      const clean = cleanBinSquad(s);
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      bin.squads.push(clean);
      if (bin.squads.length >= BIN_SQUAD_CAP) break;
    }
  }
  bin.supplyByDefault = r.supplyByDefault !== false;
  bin.defaultDestination =
    r.defaultDestination === "bin" || r.defaultDestination === "waypoint" ? r.defaultDestination : "garrison";
  bin.waypoint = cleanWaypoint(r.waypoint);
  bin.gathered = cleanBinPicks(r.gathered);
  bin.seq = typeof r.seq === "number" && r.seq > 0 ? Math.trunc(r.seq) : bin.squads.length;
  return bin;
}

/** Get-or-create the colony's bin, sanitized in place (the
 *  ensureSquads pattern — called from engine.advance). */
export function ensureReinforcementBin(state: GameState): ReinforcementBin {
  const clean = sanitizeReinforcementBin(state.reinforcementBin);
  state.reinforcementBin = clean;
  return clean;
}

// ---- names ------------------------------------------------------------------

/** A plain auto-name from a composition: "12 Bulwarks (T2)" for a
 *  single pick, "Mixed squad — 30 troops" for several. */
export function squadAutoName(picks: readonly DeploymentPick[]): string {
  if (picks.length === 1) {
    const p = picks[0];
    return `${p.count} ${label(p.type)}${p.count === 1 ? "" : "s"} (T${p.tier})`;
  }
  const total = picks.reduce((n, p) => n + p.count, 0);
  return `Mixed squad — ${total} troops`;
}

function cleanBinName(raw: unknown, picks: readonly DeploymentPick[]): string {
  const name = typeof raw === "string" ? raw.trim().slice(0, BIN_NAME_MAX) : "";
  return name || squadAutoName(picks);
}

// ---- staging ----------------------------------------------------------------

export type StageSquadResult =
  | { ok: true; squad: BinSquad; note?: string }
  | { ok: false; error: string };

/** What the garrison can actually spare of a composition, right now:
 *  per type×tier, the roster's count minus what the bin already
 *  holds of it (the bin never double-books its own bodies). */
function spareByTypeTier(state: GameState, bin: ReinforcementBin, roster: TroopRoster): Map<string, number> {
  const owned = rosterByTier(roster);
  const spare = new Map<string, number>();
  for (const type of Object.keys(owned) as TroopType[]) {
    for (const tier of [1, 2, 3, 4] as TroopTier[]) {
      spare.set(`${type}:${tier}`, owned[type][tier] ?? 0);
    }
  }
  for (const s of bin.squads) {
    for (const p of s.picks) {
      const k = `${p.type}:${p.tier}`;
      spare.set(k, Math.max(0, (spare.get(k) ?? 0) - p.count));
    }
  }
  return spare;
}

/**
 * Stage a squad into the bin: clamp the composition to what the
 * garrison holds, then take bodies in pick order under the roster's
 * free weight — SHIPS SHORT at staging too: a squad the garrison
 * can only partly spare stages with what exists and the result
 * says so. The taken weight LOCKS out of the roster
 * (commitWeight) until the squad ships or is pulled back.
 */
export function stageSquadInBin(
  state: GameState,
  input: { name?: unknown; picks: unknown; source?: BinSquadSource; presetName?: string },
  now: number,
): StageSquadResult {
  const bin = ensureReinforcementBin(state);
  const roster = state.troops?.home.roster ?? null;
  if (!roster) return { ok: false, error: "No garrison yet — muster troops before staging the bin." };
  if (bin.squads.length >= BIN_SQUAD_CAP) {
    return { ok: false, error: `The bin is full — it holds ${BIN_SQUAD_CAP} squads. Pull one back first.` };
  }
  const wanted = cleanBinPicks(input.picks);
  if (wanted.length === 0) return { ok: false, error: "That squad has no troops in it." };

  const spare = spareByTypeTier(state, bin, roster);
  let budget = availableWeight(roster);
  const taken: DeploymentPick[] = [];
  let short = false;
  for (const p of wanted) {
    const byKind = spare.get(`${p.type}:${p.tier}`) ?? 0;
    const byWeight = Math.floor(budget / supplyWeight(p.type));
    const take = Math.max(0, Math.min(p.count, byKind, byWeight));
    if (take < p.count) short = true;
    if (take <= 0) continue;
    taken.push({ type: p.type, tier: p.tier, count: take, ...(p.rank !== undefined ? { rank: p.rank } : {}) });
    budget -= take * supplyWeight(p.type);
  }
  if (taken.length === 0) {
    return {
      ok: false,
      error: "The garrison can't spare any of those troops right now — they're committed or not mustered.",
    };
  }
  const weight = picksWeight(taken);
  if (!commitWeight(roster, weight)) {
    // Unreachable under the budget walk — never fabricate bodies.
    return { ok: false, error: "The garrison can't spare that squad right now." };
  }
  bin.seq += 1;
  const squad: BinSquad = {
    id: `bin-${now}-${bin.seq}`,
    name: cleanBinName(input.name, taken),
    picks: taken,
    weight,
    stagedAt: now,
    source: input.source ?? "manual",
    ...(input.presetName ? { presetName: input.presetName.slice(0, BIN_NAME_MAX) } : {}),
  };
  bin.squads.push(squad);
  return {
    ok: true,
    squad,
    ...(short ? { note: "Staged short — the garrison could only spare part of that squad." } : {}),
  };
}

/**
 * PRESET SEAM (the saved-loadouts merge): stage a saved squad
 * preset's bodies into the bin. The preset shape is squad-presets.ts's
 * SquadPreset — { picks, module } — and only the picks stage here:
 * the module's paper rides the preset family's own application
 * path, exactly as it does for a standing squad. Recorded
 * formations feed this same door through their picks. On base
 * (presets unmerged) the door takes plain picks and the bin's
 * ordered list is the fallback the fills ship by.
 */
export function stagePresetInBin(
  state: GameState,
  presetName: string,
  preset: { picks: unknown },
  now: number,
): StageSquadResult {
  return stageSquadInBin(state, { name: presetName, picks: preset.picks, source: "preset", presetName }, now);
}

/** Pull a staged squad back: its lock releases to the garrison and
 *  the bodies are ordinary troops again. */
export function pullSquadFromBin(state: GameState, squadId: string): { ok: true } | { ok: false; error: string } {
  const bin = ensureReinforcementBin(state);
  const idx = bin.squads.findIndex((s) => s.id === squadId);
  if (idx < 0) return { ok: false, error: "That squad isn't in the bin." };
  const [squad] = bin.squads.splice(idx, 1);
  const roster = state.troops?.home.roster ?? null;
  if (roster) releaseWeight(roster, squad.weight);
  return { ok: true };
}

// ---- settings ---------------------------------------------------------------

export function setBinSupplyDefault(state: GameState, enabled: boolean): ReinforcementBin {
  const bin = ensureReinforcementBin(state);
  bin.supplyByDefault = !!enabled;
  return bin;
}

export function setBinDestination(state: GameState, destination: BinDestination): ReinforcementBin {
  const bin = ensureReinforcementBin(state);
  bin.defaultDestination = destination;
  return bin;
}

/** Mark (or clear) the muster waypoint on the player's own section.
 *  Coordinates are ground-scene meters, clamped to the home field. */
export function setBinWaypoint(state: GameState, point: { x: number; z: number } | null): ReinforcementBin {
  const bin = ensureReinforcementBin(state);
  bin.waypoint = point ? { x: clampFieldX(point.x), z: clampFieldZ(point.z) } : null;
  return bin;
}

// ---- finished-troop routing -------------------------------------------------

/** One completed muster order, as the engine's muster tick saw it. */
export interface MusteredOrder {
  type: TroopType;
  tier: TroopTier;
  count: number;
}

function mergeGathered(bin: ReinforcementBin, order: MusteredOrder): void {
  const hit = bin.gathered.find((p) => p.type === order.type && p.tier === order.tier);
  if (hit) hit.count += order.count;
  else bin.gathered.push({ type: order.type, tier: order.tier, count: order.count });
}

/**
 * Route troops whose muster just completed, per the bin's default
 * destination (called from engine.advance with the orders the tick
 * consumed — the troops are already in the garrison roster):
 *   • "bin" — each order stages into the bin as its own squad,
 *     locking what the garrison can spare; the rest stays home.
 *   • "waypoint" — the troops gather at the marked waypoint (no
 *     lock). No waypoint marked → they muster home as normal.
 *   • "garrison" — nothing routes.
 * Returns the log lines the engine speaks for what routed.
 */
export function routeMusteredToBin(state: GameState, orders: readonly MusteredOrder[], now: number): string[] {
  const lines: string[] = [];
  if (orders.length === 0) return lines;
  const bin = ensureReinforcementBin(state);
  if (bin.defaultDestination === "garrison") return lines;
  if (bin.defaultDestination === "waypoint") {
    if (!bin.waypoint) return lines; // no mark on the ground — troops muster home
    for (const o of orders) {
      if (o.count <= 0) continue;
      mergeGathered(bin, o);
      lines.push(`🧺 ${o.count} ${label(o.type)}${o.count === 1 ? "" : "s"} (T${o.tier}) gathered at the reinforcement waypoint.`);
    }
    return lines;
  }
  // "bin": one squad per finished order, in completion order.
  // (Re-read through the ensure each pass — staging re-sanitizes the
  // record in place, so a held reference would go stale.)
  for (const o of orders) {
    if (o.count <= 0) continue;
    if (ensureReinforcementBin(state).squads.length >= BIN_SQUAD_CAP) break;
    const r = stageSquadInBin(state, { picks: [{ type: o.type, tier: o.tier, count: o.count }], source: "muster" }, now);
    if (r.ok) lines.push(`🧺 ${r.squad.name} mustered straight into the reinforcement bin.`);
  }
  return lines;
}

/** Move the waypoint's gathered troops into the bin — one squad per
 *  type×tier group, locking what the garrison can spare; whatever
 *  can't lock stays gathered. */
export function moveGatheredToBin(state: GameState, now: number): { moved: number; notes: string[] } {
  const notes: string[] = [];
  let moved = 0;
  const pool = [...ensureReinforcementBin(state).gathered];
  const remaining: DeploymentPick[] = [];
  for (const g of pool) {
    if (ensureReinforcementBin(state).squads.length >= BIN_SQUAD_CAP) {
      remaining.push(g);
      continue;
    }
    const r = stageSquadInBin(state, { picks: [g], source: "muster" }, now);
    if (!r.ok) {
      remaining.push(g);
      continue;
    }
    moved += 1;
    const shipped = r.squad.picks.reduce((n, p) => n + p.count, 0);
    if (shipped < g.count) {
      remaining.push({ type: g.type, tier: g.tier, count: g.count - shipped });
      notes.push(`Only part of the gathered ${label(g.type)}s could stage — the rest stay at the waypoint.`);
    }
  }
  ensureReinforcementBin(state).gathered = remaining;
  return { moved, notes };
}

// ---- the judge's pure reads -------------------------------------------------

/**
 * How many of a side's squads stand dead: walk the ORIGINAL
 * committed segments in stamped order (for a plan battle those are
 * the per-vector squads) and count each whose full weight the
 * casualties have consumed. Pure — the judge in battle-engine.ts
 * supplies the ticking casualty read and the player's share of it.
 */
export function squadsLost(segmentWeights: readonly number[], casualties: number): number {
  let lost = 0;
  let acc = 0;
  for (const w of segmentWeights) {
    if (w <= 0) continue;
    acc += w;
    if (casualties >= acc) lost += 1;
    else break;
  }
  return lost;
}

/** The toggle read for one colony on one side of a battle: the
 *  battle's stamped choice wins; an unstamped battle reads the
 *  bin's standing default live. */
export function binSupplyFor(battle: Battle, side: BattleSide, colonyId: string, bin: ReinforcementBin): boolean {
  const stamped = (battle.binSupply ?? []).find((c) => c.side === side && c.colonyId === colonyId);
  return stamped ? stamped.enabled : bin.supplyByDefault;
}

/** Stamp (or restamp) one colony's supply choice on a battle — the
 *  battle door's verb. Only the colony's OWN entry is ever written
 *  by its own hand. Returns the stamped choice. */
export function stampBinSupplyChoice(battle: Battle, side: BattleSide, colonyId: string, enabled: boolean): void {
  if (!Array.isArray(battle.binSupply)) battle.binSupply = [];
  const hit = battle.binSupply.find((c) => c.side === side && c.colonyId === colonyId);
  if (hit) hit.enabled = !!enabled;
  else battle.binSupply.push({ side, colonyId, enabled: !!enabled });
}

// ---- the war board's read ---------------------------------------------------

/** A bin fill in the war board's reinforcement-posting shape
 *  (game/war/war-board.ts's ReinforcementPosting, on the
 *  overland-pov branch — the board's REINFORCEMENTS family reads
 *  these at the merge, beside the aid postings). */
export interface BinFillPosting {
  battleId: string;
  zoneName: string;
  responderName: string;
  troops: number;
  status: "arrived";
  arrivalAt: number;
  /** Which bin squad marched — the board names it. */
  squadName: string;
}

export function binFillPostings(battle: Battle): BinFillPosting[] {
  return (battle.binFills ?? []).map((f: BinFillRecord) => ({
    battleId: battle.id,
    zoneName: battle.zoneName,
    responderName: f.colonyName,
    troops: f.troops,
    status: "arrived" as const,
    arrivalAt: f.at,
    squadName: f.squadName,
  }));
}

/** Total weight currently held in the bin (the panel's headline). */
export function binHeldWeight(bin: ReinforcementBin): number {
  return bin.squads.reduce((n, s) => n + s.weight, 0);
}
