// escort.ts — FIELD ASSIGNMENTS ARE ESCORTS (owner 2026-10-22).
//
// ONE system, in the owner's words and rulings:
//
//   · "If that hero is assigned to that field, that hero then becomes
//     the Escort to that field." Field assignment and Escort are the
//     same thing. The battle HELM is one field among them: the hero
//     assigned to the helm is the Escort who drives under AUTO — the
//     "you" of "turning the helm over to you". Assignments are managed
//     at the desk (the Loadout page) or caught by a field's first-entry
//     pop-up — never a separate appointment object.
//
//   · STICKY: "When you assign this hero it will stay here unless you
//     manually change it." The game never rotates an assignment on its
//     own; changing is always the player's deliberate act. A hero holds
//     at most ONE field — taking a new post clears the old one.
//
//   · SEASONING (separate, locked in): escort experience is the hero's
//     OWN track, distinct from battle XP, gear and modifiers. "These
//     escort experiences are separate from, say, their battle or
//     anything like that — with weapons, with modifiers, with anything
//     that we dress. Escort experience is locked in." It is FED by the
//     hero's experience growth — the deeds heroes are earned from:
//     foraging, exploration, battle, "things like that" — and once
//     earned it never decreases. It unlocks steps: each step raises the
//     percentage of the hero's bonuses that ride while they hold a
//     field ("the percentages climbing with growth is the shape").
//
//   · ASSIGNMENT-FED GROWTH + THE SPLIT (the trade-off players must be
//     taught): a hero repeatedly put to one kind of work seasons in
//     that line — full rate plus the repeat bonus ("If I constantly
//     keep putting her into exploration, she's going to gain
//     experience from that and she gets bonuses from that"). A hero
//     spread across fields splits the accrual across the lines touched:
//     "If I don't put her in a focused field then she grows slower,
//     because that experience is being split over several roles."
//     Breadth is paid for with speed, never free.
//
//   · THE HELM BONUS: while the helm Escort holds the helm (AUTO), the
//     bonuses that hero already carries — their published skills, deep-
//     ened by the gear they WEAR (the hero-gear fold) — apply to the
//     battle effort in the direction of that hero's strength, scaled by
//     their seasoning step. "We dress our heroes to the best of their
//     experiences" — the Escort "is the one who is going to give you
//     the best bonuses on what you are trying to do."
//
// Every number below is TUNING (ESCORT_CONFIG) — the owner's pen.

import type { GameState } from "./types";
import type { HeroUnit } from "./hero-xp";
import type { PrologueFate } from "./prologue/prologue-state";
import { HERO_BY_ID } from "./heroes-data";
import { gearBendsAt, gearDef, type GearBendKey } from "./hero-gear";

// ===========================================================================
// §1 FIELDS, LINES, TUNING
// ===========================================================================

/** The fields a hero can be assigned to (and so be Escort of). The
 *  helm and exploration landed with the Escort packet; the BARRACKS
 *  folded in at the merge (2026-10-22): the Barracks hero's slot
 *  (war/barracks-hero.ts) is this registry's third field — ONE
 *  assignment system, no second slot survives. The SANCTUARY folded
 *  in the same way at the Sanctuary merge (2026-10-22): the keeper's
 *  slot (war/sanctuary.ts) is this registry's fourth field. The LAB
 *  became the fifth field by owner ruling (2026-10-23): "Heroes
 *  should have a lab appointment" — the research house takes a
 *  keeper like every other house, with presence, comms and debrief
 *  parity; no numeric bend rides on the post until the owner rules
 *  one. The BEACHHEAD became the sixth field by owner ruling the
 *  same night (2026-10-23): "make it happen, make it so" — the
 *  landing takes a commander like the houses take keepers, with
 *  the same parity and the same no-bend rule. The GROUND became
 *  the seventh field by owner ruling (2026-11-26): "you need a
 *  hero to jump into to go to the ground — we have to be able to
 *  appoint that." The ground hero is the body the commander
 *  stands in on the home ground (GroundView's hero), appointed
 *  like every other post; until he is appointed the home ground
 *  keeps its standing default, the helm's hero. */
export type EscortFieldId = "helm" | "exploration" | "barracks" | "sanctuary" | "lab" | "beachhead" | "ground";
export const ESCORT_FIELDS: readonly EscortFieldId[] = ["helm", "exploration", "barracks", "sanctuary", "lab", "beachhead", "ground"];

/** The per-activity seasoning lines. Battle accrues from real hero-XP
 *  battle grants (hero-earn); exploration from completed assigned runs. */
export type EscortLineId = "battle" | "exploration";
export const ESCORT_LINES: readonly EscortLineId[] = ["battle", "exploration"];

export const ESCORT_CONFIG = {
  /** Escort seasoning accrued per point of hero XP the hero is granted
   *  (the deed/battle funnel in hero-earn.ts). TUNING. */
  xpFromHeroXp: 1,
  /** Exploration-line XP for one completed run the hero rode. TUNING. */
  lineXpPerExpedition: 25,
  /** Repeat-assignment bonus: a repeat accrual into a hero's SOLE line
   *  grows at full rate × (1 + this). TUNING. */
  repeatBonus: 0.25,
  /** Unlock steps over escortXp: at each threshold the share of the
   *  hero's folded bonuses that ride at the helm climbs. TUNING. */
  steps: [
    { at: 0, scale: 0.25 },
    { at: 50, scale: 0.5 },
    { at: 150, scale: 0.75 },
    { at: 400, scale: 1 },
  ] as readonly { at: number; scale: number }[],
} as const;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// ===========================================================================
// §2 THE ROSTER — who may hold a field. Heroes are EARNED, never bought:
// the escort pool is exactly the Hall's earned roster (the prologue's
// standing records joined with live-earned heroes, the live record
// winning an id collision), minus the fallen — the dead hold no post.
// ===========================================================================

export interface EscortCandidate {
  id: string;
  name: string;
  unit: HeroUnit;
  fate: PrologueFate | null;
}

/** The hero's live unit record, whichever ledger holds it (the live-
 *  earned record wins over the prologue's sealed one, as in the Hall). */
export function escortHeroUnit(state: GameState, heroId: string): HeroUnit | null {
  return (
    (state.earnedHeroes ?? []).find((h) => h.id === heroId) ??
    (state.prologue?.heroes ?? []).find((h) => h.id === heroId) ??
    null
  );
}

export function escortCandidates(state: GameState): EscortCandidate[] {
  const fateById = new Map((state.prologue?.heroes ?? []).map((h) => [h.id, h.fate]));
  const byId = new Map<string, HeroUnit>();
  for (const h of state.prologue?.heroes ?? []) byId.set(h.id, h);
  for (const h of state.earnedHeroes ?? []) byId.set(h.id, h); // live wins
  const out: EscortCandidate[] = [];
  for (const unit of byId.values()) {
    const fate = fateById.get(unit.id) ?? null;
    if (fate === "fallen") continue; // witnessed dead — remembered, not posted
    out.push({ id: unit.id, name: unit.name, unit, fate });
  }
  return out;
}

/** Idle for the first-entry pop-up: an eligible hero holding no field. */
export function escortIdleCandidates(state: GameState): EscortCandidate[] {
  const posted = new Set(
    ESCORT_FIELDS.map((f) => state.escortAssignments?.[f]).filter(Boolean),
  );
  return escortCandidates(state).filter((c) => !posted.has(c.id));
}

// ===========================================================================
// §3 THE ASSIGNMENT — sticky, one field per hero, changed only by hand.
// ===========================================================================

export function assignedEscortId(state: GameState, field: EscortFieldId): string | null {
  return state.escortAssignments?.[field] ?? null;
}

export function fieldOfHero(state: GameState, heroId: string): EscortFieldId | null {
  for (const f of ESCORT_FIELDS) {
    if (state.escortAssignments?.[f] === heroId) return f;
  }
  return null;
}

/** Assign (or clear, with heroId null) a field's Escort. Server-side
 *  validation mirrors the Hall's earn rules: only an earned, standing
 *  hero can hold a post. Taking a post clears the hero's old field —
 *  one hero, one field. Assigning also lifts the field's pop-up
 *  deferral: the question has been answered. */
export function assignFieldHero(
  state: GameState,
  field: EscortFieldId,
  heroId: string | null,
): { ok: boolean; error?: string } {
  if (!ESCORT_FIELDS.includes(field)) return { ok: false, error: "Unknown field." };
  if (heroId !== null && !escortCandidates(state).some((c) => c.id === heroId)) {
    return { ok: false, error: "That hero is not among your earned heroes." };
  }
  const rec: Partial<Record<EscortFieldId, string | null>> = { ...(state.escortAssignments ?? {}) };
  if (heroId !== null) {
    for (const f of ESCORT_FIELDS) {
      if (f !== field && rec[f] === heroId) rec[f] = null; // one hero, one field
    }
  }
  rec[field] = heroId;
  state.escortAssignments = rec;
  if (state.escortAssignDeferred?.[field]) {
    state.escortAssignDeferred = { ...state.escortAssignDeferred, [field]: false };
  }
  return { ok: true };
}

/** The player deferred a field's first-entry pop-up (assigned nobody).
 *  Recorded so the pop-up never nags twice; the field's own surface
 *  keeps the standing assign door. */
export function deferFieldAssignment(state: GameState, field: EscortFieldId): void {
  state.escortAssignDeferred = { ...(state.escortAssignDeferred ?? {}), [field]: true };
}

export function fieldAssignmentDeferred(state: GameState, field: EscortFieldId): boolean {
  return state.escortAssignDeferred?.[field] === true;
}

// ===========================================================================
// §4 SEASONING — the locked-in track, its lines, and the split.
// ===========================================================================

export function escortXpOf(hero: HeroUnit): number {
  return Math.max(0, hero.escortXp ?? 0);
}

export function escortLineXp(hero: HeroUnit, line: EscortLineId): number {
  return Math.max(0, hero.escortLines?.[line] ?? 0);
}

/** The unlock step a seasoning total has reached: 1-based step, the
 *  share of the hero's bonuses that ride, and the next threshold. */
export function escortStepFor(xp: number): { step: number; scale: number; nextAt: number | null } {
  const steps = ESCORT_CONFIG.steps;
  let idx = 0;
  for (let i = 0; i < steps.length; i++) {
    if (xp >= steps[i].at) idx = i;
  }
  return {
    step: idx + 1,
    scale: steps[idx].scale,
    nextAt: idx + 1 < steps.length ? steps[idx + 1].at : null,
  };
}

/**
 * Accrue escort experience to a hero. THE LOCK: this only ever adds —
 * escort experience never decreases, and nothing but experience moves
 * it (not gear, not modifiers, not reappointment).
 *
 * The total (escortXp) grows at the full amount — it keys off the
 * hero's overall growth. The LINE accrual carries the specialization
 * trade-off: the amount is divided across the hero's active lines
 * (this one included), and a repeat accrual into a hero's SOLE line
 * earns the repeat bonus on top of the full rate. Focus concentrates;
 * breadth splits.
 */
export function accrueEscortExperience(
  hero: HeroUnit,
  amount: number,
  line: EscortLineId | null,
): void {
  if (!(amount > 0)) return;
  hero.escortXp = escortXpOf(hero) + amount;
  if (!line) return;
  const lines = { ...(hero.escortLines ?? {}) };
  const active = new Set<EscortLineId>(
    ESCORT_LINES.filter((l) => (lines[l] ?? 0) > 0 || l === line),
  );
  const divisor = Math.max(1, active.size);
  const focused = divisor === 1;
  const repeat = (lines[line] ?? 0) > 0;
  const mult = focused && repeat ? 1 + ESCORT_CONFIG.repeatBonus : 1;
  lines[line] = round3((lines[line] ?? 0) + (amount * mult) / divisor);
  hero.escortLines = lines;
}

/** The player's-eye read of a hero's seasoning: which lines they carry,
 *  which leads, and whether they read as focused or well-rounded. */
export function escortSeasoningSummary(hero: HeroUnit): {
  lines: { line: EscortLineId; xp: number }[];
  topLine: EscortLineId | null;
  wellRounded: boolean;
} {
  const lines = ESCORT_LINES.map((line) => ({ line, xp: escortLineXp(hero, line) })).filter(
    (l) => l.xp > 0,
  );
  lines.sort((a, b) => b.xp - a.xp);
  return {
    lines,
    topLine: lines.length > 0 ? lines[0].line : null,
    wellRounded: lines.length >= 2,
  };
}

// ===========================================================================
// §5 THE BONUSES A HERO CARRIES — published skills, deepened by the gear
// they WEAR (the same fold the battle snapshot performs, aggregated per
// bend key). This is a pure read of the hero's own numbers — it invents
// nothing and touches no other system.
// ===========================================================================

const BEND_KEYS: readonly GearBendKey[] = [
  "strength",
  "damageReduction",
  "guardPenalty",
  "scoring",
  "costReduction",
];

/** The hero's folded bends, summed per key: the catalog skills' values,
 *  plus each WORN piece's bends on the keys the hero's skills carry
 *  (gear never invents a number a hero doesn't have — the snapshot
 *  fold's rule, aggregated). */
export function escortFoldedBends(
  state: GameState,
  heroId: string,
): Partial<Record<GearBendKey, number>> {
  const out: Partial<Record<GearBendKey, number>> = {};
  const def = HERO_BY_ID[heroId];
  const carried = new Set<GearBendKey>();
  if (def) {
    for (const sk of def.skills) {
      for (const key of BEND_KEYS) {
        const v = sk.values?.[key];
        if (typeof v === "number" && v !== 0) {
          carried.add(key);
          out[key] = round3((out[key] ?? 0) + v);
        }
      }
    }
  }
  for (const item of state.heroGear ?? []) {
    if (item.equippedHeroId !== heroId) continue;
    const gdef = gearDef(item.defId);
    if (!gdef) continue;
    const bends = gearBendsAt(gdef, item.grade);
    for (const key of BEND_KEYS) {
      const bend = bends[key];
      if (typeof bend === "number" && bend !== 0 && carried.has(key)) {
        out[key] = round3((out[key] ?? 0) + bend);
      }
    }
  }
  return out;
}

/** The hero's leading lane — the biggest folded bend, the direction of
 *  their strength — with its raw (unscaled) percentage points. */
export function escortLane(
  bends: Partial<Record<GearBendKey, number>>,
): { key: GearBendKey; pct: number } | null {
  let best: { key: GearBendKey; pct: number } | null = null;
  for (const key of BEND_KEYS) {
    const v = bends[key];
    if (typeof v === "number" && v > 0 && (!best || v > best.pct)) {
      best = { key, pct: Math.round(v * 100) };
    }
  }
  return best;
}

// ===========================================================================
// §6 THE HELM VIEW — what the battle view needs: who holds the helm and
// what of theirs rides (folded bends × seasoning step). Presentation +
// state only; the sim consumes `bends` while AUTO drives.
// ===========================================================================

export interface EscortHelmView {
  id: string;
  name: string;
  /** Effective bends (folded × step scale) — fractions, e.g. 0.06 = +6%. */
  bends: Partial<Record<GearBendKey, number>>;
  step: number;
  scale: number;
}

export function escortHelmView(state: GameState): EscortHelmView | null {
  const heroId = assignedEscortId(state, "helm");
  if (!heroId) return null;
  const cand = escortCandidates(state).find((c) => c.id === heroId);
  if (!cand) return null; // the post outlived the hero (fallen) — nobody holds it
  const { step, scale } = escortStepFor(escortXpOf(cand.unit));
  const folded = escortFoldedBends(state, heroId);
  const bends: Partial<Record<GearBendKey, number>> = {};
  for (const key of BEND_KEYS) {
    const v = folded[key];
    if (typeof v === "number" && v !== 0) bends[key] = round3(v * scale);
  }
  return { id: heroId, name: cand.name, bends, step, scale };
}
