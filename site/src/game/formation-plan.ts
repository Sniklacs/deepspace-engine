// FORMATION PLAN — the Formation Builder's brain (owner 2026-10-19).
//
// The owner, in his own words: "when a formation is formed I want a visual
// for that formation — a button that says OPEN FORMATION — I want to see
// the way it looks, I want to see what it drives like, I want to see how
// things are supposed to move if it's in Auto." And then, sharpening it:
// the player drags ANY troop class to ANY area of the field, assigns the
// roles (main / flank / rear / reserve) and the entry timers himself —
// "you can pick anything you want at any time, that's the beauty of it" —
// and the arrangement he lays out IS the formation. There is no legality
// in the builder at all (owner ruling #3): no blocks, no warnings —
// instead every placement carries an honest read (survival % and the
// seconds it buys), and the builder offers dismissible SUGGESTIONS.
// Siege in front? He can. The read will tell him what it costs and what
// it buys, and the drive preview will show it working.
//
// This module is pure: plan derivation, shape templates, survival /
// time-bought reads, suggestions, and the AUTO drive-preview's
// phase/position math. The record shape lives in formations.ts
// (FormationPlan); the editor + playback UI lives in
// components/FormationBuilder.tsx.
//
// REUSE, honestly:
//   • Placement geometry is the battle scene's own: VECTOR_LANES /
//     VECTOR_LEAN / THUNDER_LEAN / the 1.5×1.5 world from
//     war/battle-scene-model.ts — the same numbers that stage real
//     battles (deploy-loadout.ts stageUnits).
//   • Doctrine defaults mirror deploy-loadout.ts assignVectors (bulwark
//     MAIN, reaver flanks, longeye/warden REAR escort, thunder REAR on a
//     late clock, ~20% of bulwark/reaver held in RESERVE).
//   • Survival / time-bought are ESTIMATE READS (owner 2026-10-19),
//     built from the field's own exposure geometry, the troop jobs'
//     staying power (troops.ts TROOP_JOBS — the wall absorbs, the eyes
//     don't), screening (the scene's warden-cover idea), and cover
//     (COVER_REDUCTION). They are information, never law: the builder
//     has NO legality warnings and refuses nothing — a forward stack at
//     ~5% survival that buys 90 seconds is a working play, and the read
//     says exactly that: survival % AND seconds bought, side by side.
//   • The drive preview is a compressed dramatization on the scene's own
//     phase order (approach → contact → weapons free → break/fallback),
//     NOT the live engine: nothing is spent. It plays the layout AS
//     LAID — soakers advance, soak, and die on schedule while the timed
//     groups come in behind them. Entry timers are the player's real
//     saved seconds; the preview fires them at the proportional moment
//     of its short arc and captions name the real battle-clock time.
import {
  formationTroopsByType,
  type Formation,
  type FormationPlan,
  type FormationPlanGroup,
  type FormationType,
} from "./formations";
import type { TroopType } from "./war/troops";
import { TROOP_TYPES } from "./war/troops";
import type { ManeuverVector } from "./war/war-types";
import {
  CLOCK_END_S,
  COVER_REDUCTION,
  THUNDER_LEAN,
  VECTOR_LANES,
  VECTOR_LEAN,
  WORLD_CX,
  WORLD_H,
  clampWorldX,
  clampWorldY,
  coverAt,
  mulberry32,
  type TerrainFeature,
} from "./war/battle-scene-model";

export type { FormationPlan, FormationPlanGroup };

/** Display names for the five battle roles (the maneuver vectors). */
export const ROLE_LABEL: Record<ManeuverVector, string> = {
  MAIN: "Main",
  FLANK_LEFT: "Left flank",
  FLANK_RIGHT: "Right flank",
  REAR: "Rear",
  RESERVE: "Reserve",
};

/** Doctrine entry clocks (battle-scene seconds) — the same values
 *  deploy-loadout.ts stages real forces with: touchdown T+30, flanks a
 *  breath later, the rear at T+40, siege on its late T+300 clock, the
 *  reserve at T+240. */
export function doctrineEnterAtS(type: TroopType, role: ManeuverVector): number {
  if (role === "RESERVE") return 240;
  if (type === "thunder") return 300;
  if (role === "MAIN") return 30;
  if (role === "FLANK_LEFT") return 34;
  if (role === "FLANK_RIGHT") return 38;
  return 40; // REAR
}

/** Where a role fights on the field (attacker geometry: the player stages
 *  south, y grows southward — battle-scene-model's stageUnits math). */
function roleAnchor(role: ManeuverVector, type: TroopType, slot: number): { x: number; y: number } {
  const lane = VECTOR_LANES[role];
  const lean = type === "thunder" ? THUNDER_LEAN : VECTOR_LEAN[role];
  const offsets = [0, -0.1, 0.1, -0.19, 0.19, -0.27, 0.27];
  const off = offsets[Math.abs(slot) % offsets.length] * (lane.spread / 0.3);
  return {
    x: clampWorldX(lane.x + off),
    y: clampWorldY(WORLD_H / 2 + lean + (Math.floor(Math.abs(slot) / 2) % 2) * 0.05),
  };
}

/**
 * The doctrine default plan for a formation: what the Builder opens with
 * when the player has never saved an arrangement. Mirrors deploy-loadout's
 * assignVectors on the formation's loaded troops (aggregated by class —
 * the formation record carries counts by type, not tiers). Deterministic:
 * same formation → same layout, every time.
 */
export function defaultPlanForFormation(f: Formation, now: number): FormationPlan {
  const byType = formationTroopsByType(f);
  const rnd = mulberry32((f.seq * 7919 + 101) >>> 0);
  const groups: FormationPlanGroup[] = [];
  const slotByRole = new Map<ManeuverVector, number>();
  const push = (type: TroopType, count: number, role: ManeuverVector) => {
    if (count <= 0) return;
    const slot = slotByRole.get(role) ?? 0;
    slotByRole.set(role, slot + 1);
    const a = roleAnchor(role, type, slot);
    groups.push({
      id: `pg-${type}-${role.toLowerCase()}`,
      type,
      count,
      x: clampWorldX(a.x + (rnd() - 0.5) * 0.04),
      y: clampWorldY(a.y + (rnd() - 0.5) * 0.03),
      role,
      enterAtS: doctrineEnterAtS(type, role),
    });
  };

  for (const type of TROOP_TYPES) {
    const n = Math.max(0, Math.trunc(byType[type] ?? 0));
    if (n === 0) continue;
    if (type === "bulwark" || type === "reaver") {
      // Doctrine: every 5th body is the ace in the hole (RESERVE).
      const reserve = Math.floor(n / 5);
      const field = n - reserve;
      if (type === "bulwark") {
        push("bulwark", field, "MAIN");
      } else if (field > 0) {
        const left = Math.ceil(field / 2);
        push("reaver", left, "FLANK_LEFT");
        push("reaver", field - left, "FLANK_RIGHT");
      }
      push(type, reserve, "RESERVE");
    } else if (type === "thunder") {
      push("thunder", n, "REAR"); // siege stages deep — never on a flank
    } else {
      push(type, n, "REAR"); // longeye eyes, warden escort
    }
  }
  return { groups, updatedAt: now };
}

// ============================================================================
// SHAPE TEMPLATES — starting layouts, never constraints (owner 2026-10-19).
// A template re-roles and re-places the groups the player already has;
// counts and classes are untouched, and afterwards he drags freely.
// ============================================================================

export type FormationTemplateId = "standard" | "hammer" | "pincer" | "hammer-and-anvil";

export const FORMATION_TEMPLATES: { id: FormationTemplateId; name: string; blurb: string }[] = [
  { id: "standard", name: "Standard", blurb: "The doctrine layout — main center, flanks out, rear deep, a reserve behind." },
  { id: "hammer", name: "Hammer", blurb: "Everything striking piles onto the right flank — one blow, one side." },
  { id: "pincer", name: "Pincer", blurb: "Both flanks swing in together and close the jaws on the center." },
  { id: "hammer-and-anvil", name: "Hammer & Anvil", blurb: "The wall sets forward and holds; the hammer falls late from the right." },
];

/** Apply a shape template to existing groups. Pure — returns new groups. */
export function applyFormationTemplate(
  groups: FormationPlanGroup[],
  templateId: FormationTemplateId,
): FormationPlanGroup[] {
  const out = groups.map((g) => ({ ...g }));
  const byType = (t: TroopType) => out.filter((g) => g.type === t);
  const biggest = (gs: FormationPlanGroup[]) => gs.reduce((a, b) => (b.count > a.count ? b : a), gs[0]);

  const setRole = (g: FormationPlanGroup, role: ManeuverVector, opts?: { forward?: number; late?: boolean }) => {
    g.role = role;
    const slot = out.filter((o) => o.role === role && o.id !== g.id).length;
    const a = roleAnchor(role, g.type, slot);
    g.x = a.x;
    g.y = clampWorldY(a.y - (opts?.forward ?? 0));
    if (opts?.late) g.enterAtS = Math.max(g.enterAtS, 120);
    if (role === "RESERVE" && g.enterAtS < 60) g.enterAtS = doctrineEnterAtS(g.type, role);
  };

  // Siege and its escort keep their doctrine seats in every template —
  // templates are starting layouts, and no template deals an illegal hand.
  for (const g of byType("thunder")) setRole(g, "REAR");
  for (const g of byType("warden")) setRole(g, "REAR");
  for (const g of byType("longeye")) setRole(g, "REAR");

  if (templateId === "standard") {
    const bulwarks = byType("bulwark");
    bulwarks.forEach((g, i) => setRole(g, i === bulwarks.length - 1 && bulwarks.length > 1 ? "RESERVE" : "MAIN"));
    byType("reaver").forEach((g, i) => setRole(g, i % 2 === 0 ? "FLANK_LEFT" : "FLANK_RIGHT"));
  } else if (templateId === "hammer") {
    const bulwarks = byType("bulwark");
    for (const g of bulwarks) setRole(g, "MAIN");
    if (bulwarks.length > 0) {
      const head = biggest(bulwarks);
      setRole(head, "FLANK_RIGHT", { forward: 0.07 });
      head.x = clampWorldX(1.24);
    }
    for (const g of byType("reaver")) {
      setRole(g, "FLANK_RIGHT", { forward: 0.07 });
      g.x = clampWorldX(1.17 + (Math.abs(g.id.length * 7) % 3) * 0.05);
    }
  } else if (templateId === "pincer") {
    for (const g of byType("bulwark")) setRole(g, "MAIN");
    byType("reaver").forEach((g, i) => setRole(g, i % 2 === 0 ? "FLANK_LEFT" : "FLANK_RIGHT", { forward: 0.05 }));
  } else {
    // hammer-and-anvil: the wall sets forward; the hammer falls late.
    for (const g of byType("bulwark")) setRole(g, "MAIN", { forward: 0.09 });
    for (const g of byType("reaver")) setRole(g, "FLANK_RIGHT", { late: true });
    for (const g of out.filter((g) => g.role === "RESERVE")) g.enterAtS = Math.max(g.enterAtS, 120);
  }
  return out;
}

// ============================================================================
// SURVIVAL + TIME-BOUGHT — the honest information layer (owner 2026-10-19).
//
// There is no legality in the builder: no blocks, no warnings, nothing
// the judge would say. What a placement gets instead is a READ — how
// likely it is to survive, and how much time it buys before it's
// overrun. The two numbers ride side by side because the owner named
// the archetype himself: suicide squads / soakers exist to EAT TIME
// while the real force arrives. ~5% survival and 90 seconds bought is
// not a mistake — it's the play.
//
// The estimate, from the game's own materials:
//   • exposure — how deep into the north the group stands (field
//     geometry), discounted for REAR/RESERVE roles behind the line;
//   • staying power — the troop jobs' own words (troops.ts): the wall
//     absorbs casualties, Wardens shield, shock breaks lines, eyes and
//     siege crews are not built to be shot at;
//   • screening — a Bulwark/Warden group standing between this group
//     and the north (the battle scene's warden-cover idea, generalized);
//   • cover — the scene terrain's COVER_REDUCTION ground.
// It is a read, not a promise: the real Chorus grade and the day's
// terrain move these numbers, and the UI says so.
// ============================================================================

export interface SoakRead {
  /** 0.02..0.97 — the chance this group is still standing at the end. */
  survival01: number;
  survivalPct: number;
  /** Battle-clock seconds this group holds before being overrun. */
  secondsBought: number;
  /** A wall/escort group stands between it and the north, close by. */
  screened: boolean;
  /** It stands on cover ground (scene terrain). */
  inCover: boolean;
}

/** Staying power per class, from TROOP_JOBS' own descriptions. */
const CLASS_STAY: Record<TroopType, number> = {
  bulwark: 1, // "holds ground, absorbs casualties"
  warden: 0.82, // "escorts, shields"
  reaver: 0.6, // shock — built to break lines, not to sit under fire
  thunder: 0.5, // siege crews — heavy, exposed while deployed
  longeye: 0.45, // the eyes — not built to be shot at
};

/** Seconds one body holds before the position folds, per class. */
const SOAK_PER_BODY: Record<TroopType, number> = {
  bulwark: 6,
  warden: 5,
  reaver: 4,
  thunder: 3,
  longeye: 2.5,
};

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/** How exposed a spot is: depth into the field, role-discounted. */
export function exposureAt(y: number, role: ManeuverVector): number {
  const depth = clamp01(1.18 - y / WORLD_H);
  const roleMul = role === "REAR" || role === "RESERVE" ? 0.7 : 1;
  return clamp01(depth * roleMul);
}

/** Is a wall between this group and the enemy? A Bulwark or Warden group
 *  north of it (smaller y), close enough to cover it. */
export function isScreened(g: FormationPlanGroup, plan: FormationPlan): boolean {
  return (plan.groups ?? []).some(
    (o) =>
      o.id !== g.id &&
      (o.type === "bulwark" || o.type === "warden") &&
      o.y < g.y &&
      g.y - o.y <= 0.45 &&
      Math.abs(o.x - g.x) <= 0.38,
  );
}

/** The survival / time-bought read for one placed group. */
export function groupSoakRead(g: FormationPlanGroup, plan: FormationPlan, terrain?: TerrainFeature[]): SoakRead {
  const exposure = exposureAt(g.y, g.role);
  const screened = isScreened(g, plan);
  const inCover = terrain ? coverAt(g.x, g.y, terrain) : false;
  let survival = CLASS_STAY[g.type] * (1 - 0.85 * exposure);
  if (screened) survival += 0.18;
  if (inCover) survival += COVER_REDUCTION * 0.66; // cover's 12% damage cut, as survival
  survival = Math.max(0.02, Math.min(0.97, survival));
  const secondsBought = Math.max(
    5,
    Math.min(900, Math.round(g.count * SOAK_PER_BODY[g.type] * (1.3 - 0.8 * exposure) * (screened ? 1.25 : 1))),
  );
  return { survival01: survival, survivalPct: Math.round(survival * 100), secondsBought, screened, inCover };
}

// ============================================================================
// SUGGESTIONS — advice, not law (owner 2026-10-19). Dismissible,
// informational, never modal, and they never block a placement or a
// save. Each is generated from the same reads above; a suggestion the
// player ignores costs nothing and changes nothing.
// ============================================================================

export interface PlanSuggestion {
  id: string;
  text: string;
}

export function planSuggestions(
  plan: FormationPlan,
  type: FormationType,
  available?: Partial<Record<TroopType, number>>,
  terrain?: TerrainFeature[],
): PlanSuggestion[] {
  const out: PlanSuggestion[] = [];
  const groups = plan.groups ?? [];
  if (groups.length === 0) return out;
  const reads = new Map(groups.map((g) => [g.id, groupSoakRead(g, plan, terrain)]));

  // 1. High-value glass standing unscreened.
  for (const g of groups) {
    if ((g.type === "thunder" || g.type === "longeye") && !reads.get(g.id)!.screened && reads.get(g.id)!.survival01 < 0.65) {
      out.push({
        id: `screen-${g.id}`,
        text: `A wall in front of your ${g.count} ${g.type} would raise their survival — Bulwarks or Wardens between them and the north screen what stands behind.`,
      });
    }
  }

  // 2. Soakers — named as the working play they are (or the missing half).
  const timed = groups.filter((g) => isTimedGroup(g));
  for (const g of groups) {
    const r = reads.get(g.id)!;
    if (r.survivalPct <= 15) {
      out.push({
        id: `soaker-${g.id}`,
        text:
          timed.length > 0
            ? `Your ${g.count} ${g.type} up front read as soakers — ~${r.survivalPct}% survival, but they buy ~${r.secondsBought}s. That's the trade working: time for your timed groups to arrive.`
            : `Your ${g.count} ${g.type} up front read as soakers — ~${r.survivalPct}% survival for ~${r.secondsBought}s bought. Nothing timed is set to arrive behind them; soakers buy time for a clock — a reserve on a timer is what they buy it for.`,
      });
    }
  }

  // 3. Everything on the first clock.
  if (timed.length === 0) {
    out.push({
      id: "no-timer",
      text: "Every group here arrives on the first clock. A reserve on a release timer is how a formation answers a fight that changes shape.",
    });
  }

  // 4. A timed group arriving to open ground.
  for (const g of timed) {
    const covered = groups.some((o) => o.id !== g.id && o.y < g.y - 0.05);
    if (!covered) {
      out.push({
        id: `exposed-entry-${g.id}`,
        text: `Your ${ROLE_LABEL[g.role]} ${g.type} enter at T+${g.enterAtS} with open ground in front of them — even a small forward stack buys a clean arrival.`,
      });
    }
  }

  // 5. The survey walks home unshielded.
  if (type === "exploration" && !groups.some((g) => g.type === "warden")) {
    out.push({
      id: "survey-wardens",
      text: "No Wardens on the survey — the haul walks home unshielded. A few Wardens in the rear keep the column alive.",
    });
  }

  // 6. The plan fields more than the formation carries (data, not law).
  if (available) {
    for (const o of planOverflow(plan, available)) {
      out.push({
        id: `overflow-${o.type}`,
        text: `The plan fields ${o.placed} ${o.type}; the formation carries ${o.available}. The extra won't be there — trim the plan, or load more in the formation.`,
      });
    }
  }

  return out.slice(0, 4);
}

/** Troops placed per class. */
export function planPlacedByType(plan: FormationPlan): Partial<Record<TroopType, number>> {
  const out: Partial<Record<TroopType, number>> = {};
  for (const g of plan.groups ?? []) out[g.type] = (out[g.type] ?? 0) + Math.max(0, Math.trunc(g.count) || 0);
  return out;
}

/** Classes where the plan fields more than the formation carries. */
export function planOverflow(
  plan: FormationPlan,
  available: Partial<Record<TroopType, number>>,
): { type: TroopType; placed: number; available: number }[] {
  const placed = planPlacedByType(plan);
  const out: { type: TroopType; placed: number; available: number }[] = [];
  for (const t of TROOP_TYPES) {
    const p = placed[t] ?? 0;
    const a = Math.max(0, Math.trunc(available[t] ?? 0));
    if (p > a) out.push({ type: t, placed: p, available: a });
  }
  return out;
}

// ============================================================================
// THE DRIVE PREVIEW — how this formation moves on AUTO. A compressed,
// deterministic drive-through on the scene's own phase order and geometry.
// Preview seconds run 0..PREVIEW_DURATION_S; entry timers fire at the
// proportional moment of the arc (previewEnterS), and the captions name
// the real battle-clock seconds the player saved.
// ============================================================================

export const PREVIEW_DURATION_S = 110;

export interface PreviewPhase {
  id: string;
  label: string;
  caption: string;
  fromS: number;
  toS: number;
}

const PHASES: Record<FormationType, PreviewPhase[]> = {
  raid: [
    { id: "muster", label: "MUSTER", fromS: 0, toS: 8, caption: "The formation musters on your south edge — timed groups wait on their clocks, shown ghosted at the muster line." },
    { id: "approach", label: "APPROACH", fromS: 8, toS: 26, caption: "The on-time groups advance along their vectors to the positions you laid out." },
    { id: "contact", label: "FIRST CONTACT", fromS: 26, toS: 40, caption: "First contact: the MAIN holds the enemy's facing while the flanks swing in — and anything parked up front starts paying for the ground it holds. Watch the soakers' clocks." },
    { id: "plan", label: "THE PLAN RUNS", fromS: 40, toS: 78, caption: "Timed groups come in on YOUR clocks — the reserve commits, the siege arrives. Nothing improvises; AUTO runs the plan you saved." },
    { id: "fallback", label: "FALLBACK", fromS: 78, toS: 96, caption: "Fallback is always allowed: the whole force gives ground south, in order — nobody is ever locked in." },
    { id: "standdown", label: "STAND DOWN", fromS: 96, toS: 110, caption: "The drive-through ends where it began: your arrangement, standing on the field." },
  ],
  exploration: [
    { id: "muster", label: "MUSTER", fromS: 0, toS: 8, caption: "The survey force musters on your south edge — timed groups wait on their clocks, shown ghosted at the muster line." },
    { id: "advance", label: "ADVANCE", fromS: 8, toS: 26, caption: "The force advances to your layout — eyes forward, guard on the flanks, the way home kept open." },
    { id: "survey", label: "SURVEY", fromS: 26, toS: 50, caption: "Survey: the Longeyes read the ground while the rear guard watches the way home." },
    { id: "haul", label: "LOAD THE HAUL", fromS: 50, toS: 78, caption: "The haul comes in and the force closes on the ships — timed groups arrive on your clocks to cover the loading." },
    { id: "withdraw", label: "WITHDRAW", fromS: 78, toS: 96, caption: "Withdraw: out the way you came, haul first, nobody lingers on a picked-clean field." },
    { id: "home", label: "HOME", fromS: 96, toS: 110, caption: "Home — the formation is back on your edge, exactly as you laid it out." },
  ],
  response: [
    { id: "standby", label: "ON STANDBY", fromS: 0, toS: 10, caption: "The response team stands where you placed it, watching the north. Timed groups wait at the muster line on their clocks." },
    { id: "klaxon", label: "KLAXON", fromS: 10, toS: 26, caption: "Klaxon — a raid is inbound. The line braces and the relief wave starts moving up." },
    { id: "hold", label: "HOLD THE LINE", fromS: 26, toS: 50, caption: "Hold the line: the MAIN braces to meet the threat, the rear keeps the supply tail alive, timed groups take their posts." },
    { id: "counter", label: "COUNTER-PUSH", fromS: 50, toS: 78, caption: "Counter-push: the flanks close in and the reserve commits — the response becomes the attack." },
    { id: "standdown", label: "STAND DOWN", fromS: 78, toS: 96, caption: "The raid breaks off. The formation returns to its posts, in order." },
    { id: "posts", label: "ON POST", fromS: 96, toS: 110, caption: "Back on standby — exactly as you laid it out, ready for the next klaxon." },
  ],
};

export function previewPhasesFor(type: FormationType): PreviewPhase[] {
  return PHASES[type] ?? PHASES.raid;
}

export function previewPhaseAt(type: FormationType, tS: number): PreviewPhase {
  const phases = previewPhasesFor(type);
  for (const p of phases) if (tS < p.toS) return p;
  return phases[phases.length - 1];
}

/** A group is "timed" when its entry clock is later than the doctrine
 *  rear clock (T+40) — it waits at the muster line until its timer. */
export function isTimedGroup(g: FormationPlanGroup): boolean {
  return g.enterAtS > 40;
}

/** When a timed group's entry fires on the preview clock: its real
 *  battle-clock seconds mapped proportionally into the plan-runs window. */
export function previewEnterS(enterAtS: number, type: FormationType): number {
  const frac = Math.max(0, Math.min(1, enterAtS / CLOCK_END_S));
  if (type === "response") return 14 + frac * 44; // klaxon → counter-push
  if (type === "exploration") return 30 + frac * 30; // survey window
  return 40 + frac * 26; // THE PLAN RUNS window
}

interface Anchor {
  atS: number;
  x: number;
  y: number;
}

const STAGE_Y = WORLD_H - 0.1;

function stagingOf(g: FormationPlanGroup): { x: number; y: number } {
  return { x: g.x, y: STAGE_Y };
}
function plannedOf(g: FormationPlanGroup): { x: number; y: number } {
  return { x: g.x, y: g.y };
}
function swingX(x: number, amt: number): number {
  return clampWorldX(x + Math.sign(WORLD_CX - x || 1) * amt);
}

function contactOf(g: FormationPlanGroup): { x: number; y: number } {
  switch (g.role) {
    case "MAIN": return { x: g.x, y: clampWorldY(g.y - 0.2) };
    case "FLANK_LEFT":
    case "FLANK_RIGHT": return { x: swingX(g.x, 0.16), y: clampWorldY(g.y - 0.24) };
    case "REAR": return g.type === "thunder" ? plannedOf(g) : { x: g.x, y: clampWorldY(g.y - 0.05) };
    case "RESERVE": return { x: g.x + (WORLD_CX - g.x) * 0.4, y: clampWorldY(g.y - 0.12) };
  }
}

function commitOf(g: FormationPlanGroup): { x: number; y: number } {
  const c = contactOf(g);
  switch (g.role) {
    case "RESERVE": return { x: g.x + (WORLD_CX - g.x) * 0.6, y: clampWorldY(g.y - 0.3) };
    case "FLANK_LEFT":
    case "FLANK_RIGHT": return { x: c.x, y: clampWorldY(c.y - 0.08) };
    case "MAIN": return { x: c.x, y: clampWorldY(c.y - 0.05) };
    case "REAR": return c;
  }
}

function fallbackOf(g: FormationPlanGroup): { x: number; y: number } {
  const c = commitOf(g);
  return { x: c.x, y: Math.min(STAGE_Y - 0.06, c.y + 0.36) };
}

/** The keyframed track one group drives on AUTO for a formation type. */
export function groupTrack(g: FormationPlanGroup, type: FormationType): Anchor[] {
  const st = stagingOf(g);
  const pl = plannedOf(g);
  const timed = isTimedGroup(g);
  const m = previewEnterS(g.enterAtS, type);
  if (type === "exploration") {
    const survey = { x: g.x, y: clampWorldY(g.y - (g.role === "REAR" || g.type === "longeye" ? 0.1 : 0.04)) };
    const haul = { x: g.x + (WORLD_CX - g.x) * 0.35, y: clampWorldY(g.y + 0.1) };
    if (timed) {
      return [
        { atS: 0, ...st }, { atS: m, ...st }, { atS: m + 9, ...pl },
        { atS: 78, ...haul }, { atS: 96, ...st }, { atS: PREVIEW_DURATION_S, ...st },
      ];
    }
    return [
      { atS: 0, ...st }, { atS: 8, ...st }, { atS: 26, ...pl },
      { atS: 50, ...survey }, { atS: 78, ...haul }, { atS: 96, ...st }, { atS: PREVIEW_DURATION_S, ...st },
    ];
  }
  if (type === "response") {
    const brace = g.role === "MAIN" ? { x: g.x, y: clampWorldY(g.y - 0.08) } : pl;
    const counter = commitOf(g);
    if (timed) {
      return [
        { atS: 0, ...st }, { atS: m, ...st }, { atS: m + 9, ...pl },
        { atS: 78, ...counter }, { atS: 96, ...pl }, { atS: PREVIEW_DURATION_S, ...pl },
      ];
    }
    return [
      { atS: 0, ...pl }, { atS: 10, ...pl }, { atS: 26, ...brace },
      { atS: 50, ...brace }, { atS: 78, ...counter }, { atS: 96, ...pl }, { atS: PREVIEW_DURATION_S, ...pl },
    ];
  }
  // raid
  const ct = contactOf(g);
  const cm = commitOf(g);
  const fb = fallbackOf(g);
  if (timed) {
    return [
      { atS: 0, ...st }, { atS: m, ...st }, { atS: m + 9, ...pl },
      { atS: 78, ...cm }, { atS: 96, ...fb }, { atS: PREVIEW_DURATION_S, ...pl },
    ];
  }
  return [
    { atS: 0, ...st }, { atS: 8, ...st }, { atS: 26, ...pl },
    { atS: 40, ...ct }, { atS: 78, ...cm }, { atS: 96, ...fb }, { atS: PREVIEW_DURATION_S, ...pl },
  ];
}

function smoothstep(k: number): number {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
}

export interface GroupPreviewState {
  x: number;
  y: number;
  /** False while a timed group still waits at the muster line. */
  entered: boolean;
  /** True while the group is between anchors. */
  moving: boolean;
  /** False once the group's soak has run out — it died on schedule,
   *  buying its seconds (only computed when the plan is passed in). */
  alive: boolean;
}

/**
 * When a group dies in the drive preview, on the preview clock — or
 * null if it holds through the arc. The preview plays the layout AS
 * LAID (owner 2026-10-19): a group whose survival read is poor soaks
 * from the moment the fighting reaches it, and falls when its bought
 * seconds — compressed onto the preview clock — run out. Groups at
 * ~50%+ survival hold; the fallback completes the arc for the rest.
 */
export function previewDeathS(
  g: FormationPlanGroup,
  plan: FormationPlan,
  type: FormationType,
  terrain?: TerrainFeature[],
): number | null {
  const read = groupSoakRead(g, plan, terrain);
  if (read.survival01 >= 0.5) return null;
  const dangerStart = isTimedGroup(g)
    ? previewEnterS(g.enterAtS, type) + 9
    : type === "response"
      ? 26
      : 30;
  const death = dangerStart + read.secondsBought * (PREVIEW_DURATION_S / CLOCK_END_S);
  return death < 96 ? death : null;
}

/** A group's position at preview second tS. Pure + deterministic. Pass
 *  the plan (and terrain) to let soakers die on schedule. */
export function groupPositionAt(
  g: FormationPlanGroup,
  type: FormationType,
  tS: number,
  plan?: FormationPlan,
  terrain?: TerrainFeature[],
): GroupPreviewState {
  const death = plan ? previewDeathS(g, plan, type, terrain) : null;
  const t = Math.max(0, Math.min(PREVIEW_DURATION_S, death !== null ? Math.min(tS, death) : tS));
  const entered = !isTimedGroup(g) || t >= previewEnterS(g.enterAtS, type);
  const track = groupTrack(g, type);
  let i = 0;
  while (i < track.length - 2 && t > track[i + 1].atS) i++;
  const a = track[i];
  const b = track[i + 1];
  const span = Math.max(0.0001, b.atS - a.atS);
  const k = smoothstep((t - a.atS) / span);
  const x = a.x + (b.x - a.x) * k;
  const y = a.y + (b.y - a.y) * k;
  const moving = (a.x !== b.x || a.y !== b.y) && t > a.atS && t < b.atS;
  return { x: clampWorldX(x), y: clampWorldY(y), entered, moving, alive: death === null || tS < death };
}
