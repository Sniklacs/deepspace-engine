// FORMATIONS — raid loadouts, exploration loadouts, response teams
// (owner 2026-10-04: "don't be afraid to make pages").
//
// A formation is a pre-built battle group ready to roll: ships reserved and
// loaded with troops, supplies staged, a hero leader assigned. When raiders
// come or you want to launch, you don't assemble from scratch — you grab a
// formation and deploy it.
//
// Types:
//   raid        — an attack formation; deploys as a raid party
//   exploration — a survey/expo formation (ships + troops + supplies staged)
//   response    — a defense formation; on standby for incoming raids
//
// Rules:
//   - A formation MUST have a hero leader. No hero = no save, no deploy.
//     The UI explains this (owner UI rule: the button says what's missing).
//   - Ships are RESERVED when assigned (status "reserved") — they can't be
//     assigned to a raid or another formation until released.
//   - Troops are moved OUT of the home roster into the formation's ships —
//     what the formation carries is committed, like raid loading.
//   - Deploying a formation as a raid creates a RaidParty pre-loaded with
//     the formation's ships, troops, and supplies. The formation is consumed
//     (status "deployed"); when the raid finishes, the formation is retired.
//
// Pure data model + logic. Engine functions (state access) live in engine.ts.
import type { TroopType } from "./war/troops";
import { supplyWeight } from "./war/troops";
import { SHIP_TROOP_CAP, SHIP_LOOT_CAP, SHIP_FIREPOWER, SHIP_HULL } from "./raids";
import { BATTLES_CONFIG, type ManeuverVector } from "./war/war-types";
import { chorusSiteIntel } from "./chorus-intel";
import type { ShipClass } from "./worldmap";

/** The three formation kinds (owner 2026-10-04). */
export type FormationType = "raid" | "exploration" | "response";

export const FORMATION_TYPES: FormationType[] = ["raid", "exploration", "response"];

/** A ship in a formation, with its loaded troops. */
export interface FormationShip {
  shipId: string;
  class: ShipClass;
  /** Troops loaded on THIS ship, by type. */
  troops: Partial<Record<TroopType, number>>;
}

/** A pre-built battle formation ready to roll. */
export interface Formation {
  id: string; // `formation-<seq>`
  name: string;
  type: FormationType;
  /** Hero leader — REQUIRED. A formation can't be saved or deployed without one. */
  heroId: string;
  heroName: string;
  ships: FormationShip[];
  /** Supplies staged with the formation (moved out of home stockpile). */
  supplies: number;
  status: "standby" | "deployed";
  createdAt: number;
  /** Monotonic per-state counter is the source of ids. */
  seq: number;
  /** The Formation Builder's saved arrangement (owner 2026-10-19):
   *  placed groups, roles, entry timers. Absent until the player opens
   *  the Builder and saves — the doctrine default is derived on demand. */
  plan?: FormationPlan | null;
  /** THE LOCK (Hans, Nov 24 2026): a locked formation — his "dream
   *  squad" — refuses EVERY change until it is unlocked in the
   *  Formation Room: no load/unload, no ship assignment or release,
   *  no plan save, no staged-supply move, no disband, no deploy (the
   *  deploy consumes the record, so it is a change). Every engine
   *  verb reads formationLockRefusal — one guard, no leaks. Absent =
   *  unlocked (every pre-lock save). */
  locked?: boolean;
}

/** The one lock refusal every formation verb reads. Null = unlocked. */
export function formationLockRefusal(f: Formation): string | null {
  return f.locked ? `"${f.name}" is locked — unlock it in the Formation Room to change it.` : null;
}

/** A name no standing formation already carries: the name itself, or
 *  the name with the next free number — the waypoint book's auto-name
 *  discipline (WP-1, WP-2, never reused, never a silent twin). Two
 *  formations that read alike in a call-in list are a confusion the
 *  game must never file (Hans, Nov 24 2026). */
export function distinctFormationName(existing: readonly { name: string }[], name: string): string {
  const taken = new Set(existing.map((f) => f.name));
  if (!taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${name} ${n}`)) n += 1;
  return `${name} ${n}`;
}

/** Formations state. Optional on GameState for migration. */
export interface FormationsState {
  formations: Formation[];
  seq: number;
}

// ============================================================================
// THE FORMATION PLAN — the arrangement IS the formation (owner 2026-10-19).
//
// The Formation Builder lays the formation's troops out on a top-down
// field: the player drags troop-class groups anywhere, assigns each group
// a battle role (the war engine's maneuver vectors) and an entry timer,
// and that arrangement saves HERE, on the formation record. Positions are
// tactical world coords on the battle scene's 1.5 × 1.5 field
// (war/battle-scene-model.ts): x east, y south — the player stages on the
// south edge and fights north. The layout logic (doctrine defaults, shape
// templates, survival/time-bought reads and suggestions, the AUTO drive
// preview) lives in formation-plan.ts; this section is only the record
// shape + a sanitizer the server runs before anything is stored.
// ============================================================================

/** One placed troop-class group in a formation plan. */
export interface FormationPlanGroup {
  id: string;
  type: TroopType;
  count: number;
  /** Tactical world coords (battle-scene field, 0..1.5 on each axis). */
  x: number;
  y: number;
  /** The player's chosen battle role for this group. */
  role: ManeuverVector;
  /** Entry timer: seconds on the battle clock when this group comes in. */
  enterAtS: number;
  /** The squad's CATEGORY (Hans, Nov 24 2026) — picked at design
   *  time in the Formation Room; the category brings its default
   *  duties (SQUAD_CATEGORIES). Absent = no category picked. One
   *  RESERVE per formation (the sanitizer is the backstop: first
   *  carrier keeps it). */
  category?: SquadCategoryId;
  /** The squad's NAME in this formation — the player's own, or the
   *  distinct auto-name filed when a designed squad stood unnamed.
   *  Absent = never designed through the flow; reads by kind. */
  name?: string;
  /** Duties the player PICKED for this squad (DUTY_ACTIONS ids),
   *  standing alongside the category's defaults. */
  duties?: DutyActionId[];
  /** The troop-kind OBJECTS of the object duties (Hans, Nov 25 2026):
   *  duty "target" + dutyKinds.target = "warden" IS the designed
   *  command "Target Wardens". A target/pressure duty whose kind does
   *  not stand is struck by the sanitizer — the verb without its
   *  object is not an order. Push takes no object. */
  dutyKinds?: DutyKinds;
  /** Action lists the player created and named for this squad. */
  customLists?: SquadCustomList[];
}

/** A saved formation plan: the groups, as laid out in the Builder. */
export interface FormationPlan {
  groups: FormationPlanGroup[];
  updatedAt: number;
}

// ===========================================================================
// SQUAD BUILDING (Hans, Nov 24 2026 — his model, in his order): a squad
// in a formation is { category, name, duties[], customLists[] }.
//   1. DESIGN — the composition (the flick work on the field).
//   2. CATEGORY — the squad stands in a category; the category brings
//      its default duties. RESERVE is the ruled category of v1 (hold
//      back; cover the worst-hit squad). Other candidate categories
//      (anvil, siege, screen…) are pencils awaiting Hans's strike —
//      they are NOT in this record's vocabulary until he rules them.
//   3. NAME — the player names the squad; a designed squad never
//      stands nameless (a distinct auto-name files when he doesn't).
//   4. DUTIES — actions the player picks for the squad, standing
//      alongside the category's defaults.
//   5. CUSTOM LISTS — action lists the player creates and names.
// The field executes only what the player built here — the system
// never auto-designates a category or a duty and never covers on its
// own (the strategy boundary, Hans Nov 24 2026).
// ===========================================================================

/** The pickable action vocabulary: the battle scene's own squad
 *  orders (war/command-book PersonalOrderKind — the parser's real
 *  order set, every one dispatchable onto a live squad). A listed
 *  action the engine cannot execute would be a liar; these execute. */
export const DUTY_ACTIONS = [
  { id: "move", label: "Move" },
  { id: "fallback", label: "Fall back" },
  { id: "hold", label: "Hold" },
  { id: "cover", label: "Cover a squad" },
  { id: "fireFree", label: "Fire free" },
  { id: "returnFire", label: "Return fire only" },
  { id: "follow", label: "Follow the enemy" },
  { id: "advanceFire", label: "Advance and fire" },
  { id: "charge", label: "Charge" },
  // TARGET / PRESSURE / PUSH (Hans, Nov 25 2026): the kind-object
  // commands — "Target Wardens" (shoot that kind first), "Pressure
  // the Bulwarks" (advance on that kind and keep them engaged), and
  // Push (drive forward). Their objects ride dutyKinds on the group;
  // their execution lives in war/squad-commands.ts + the battle
  // scene's combat and standing-advance blocks.
  { id: "target", label: "Target a troop kind" },
  { id: "pressure", label: "Pressure a troop kind" },
  { id: "push", label: "Push" },
] as const;
export type DutyActionId = (typeof DUTY_ACTIONS)[number]["id"];

/** The troop-kind objects of the object duties, keyed by duty id. */
export type DutyKinds = Partial<Record<"target" | "pressure", TroopType>>;

/** The display line for one picked duty — an object duty names its
 *  kind ("Target Wardens"), so a duty never reads as a bare verb
 *  whose object is hidden. Plain duties read by their label. */
export function dutyActionLabel(id: DutyActionId, dutyKinds?: DutyKinds): string {
  if (id === "target" || id === "pressure") {
    const kind = dutyKinds?.[id];
    if (kind) return `${id === "target" ? "Target" : "Pressure"} ${kind.charAt(0).toUpperCase()}${kind.slice(1)}s`;
    return DUTY_ACTIONS.find((x) => x.id === id)?.label ?? id;
  }
  return DUTY_ACTIONS.find((x) => x.id === id)?.label ?? id;
}

export type SquadCategoryId = "reserve";

export interface DutyDefault {
  id: string;
  label: string;
}

/** The ruled category catalogue. Defaults are the category's OWN
 *  standing duties — derived from here, never copied onto squads, so
 *  the catalogue stays the one source. The reserve's cover default
 *  names its designed target: the worst-hit squad (the player ordered
 *  the cover in advance; the field only executes it). */
export const SQUAD_CATEGORIES: Record<SquadCategoryId, { name: string; defaults: DutyDefault[] }> = {
  reserve: {
    name: "Reserve",
    defaults: [
      { id: "hold-back", label: "Hold back" },
      { id: "cover-worst-hit", label: "Cover the worst-hit squad" },
    ],
  },
};

/** A player-created action list for a squad (step 5 of the flow). */
export interface SquadCustomList {
  name: string;
  actions: DutyActionId[];
}

/** The auto-name for a designed squad the player didn't name: the
 *  kind's label with the next free number among the formation's
 *  squads — the waypoint book's discipline (never nameless, never a
 *  twin). Pure read over the plan's groups. */
export function autoSquadName(groups: readonly FormationPlanGroup[], kindLabel: string, selfId?: string): string {
  const taken = new Set(groups.filter((g) => g.id !== selfId).map((g) => g.name).filter(Boolean));
  if (!taken.has(kindLabel)) return kindLabel;
  let n = 2;
  while (taken.has(`${kindLabel} ${n}`)) n += 1;
  return `${kindLabel} ${n}`;
}

export const PLAN_ROLES: ManeuverVector[] = ["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"];
export const PLAN_MAX_GROUPS = 24;
export const PLAN_MAX_ENTER_S = 3600;

const PLAN_TYPES: TroopType[] = ["bulwark", "reaver", "longeye", "thunder", "warden"];

/** Clamp a raw plan (client-supplied) into a storable one: known types and
 *  roles only, counts/timers/positions bounded, group count capped. Pure. */
export function sanitizeFormationPlan(raw: unknown, now: number): FormationPlan {
  const groups: FormationPlanGroup[] = [];
  const rawGroups = (raw as { groups?: unknown })?.groups;
  let reserveTaken = false;
  if (Array.isArray(rawGroups)) {
    for (const g of rawGroups.slice(0, PLAN_MAX_GROUPS)) {
      const r = g as Partial<FormationPlanGroup> | null;
      if (!r || typeof r !== "object") continue;
      if (!PLAN_TYPES.includes(r.type as TroopType)) continue;
      if (!PLAN_ROLES.includes(r.role as ManeuverVector)) continue;
      const count = Math.max(1, Math.trunc(Number(r.count) || 0));
      const enterAtS = Math.max(0, Math.min(PLAN_MAX_ENTER_S, Math.trunc(Number(r.enterAtS) || 0)));
      const x = Math.max(0.03, Math.min(1.47, Number(r.x) || 0.75));
      const y = Math.max(0.03, Math.min(1.47, Number(r.y) || 0.75));
      const id = typeof r.id === "string" && r.id ? r.id.slice(0, 40) : `g${groups.length + 1}`;
      // The squad's built detail, healed like everything else on the
      // group (Hans's squad record: category, name, duties, custom
      // lists): an unknown category is struck; ONE reserve stands per
      // formation (first carrier keeps it); the name is trimmed and
      // numbered if a twin already stands in this plan; duties are
      // cut to the real vocabulary, deduped, capped; custom lists
      // need a name and at least one real action, capped at four.
      let category: SquadCategoryId | undefined;
      if (r.category === "reserve" && !reserveTaken) {
        category = "reserve";
        reserveTaken = true;
      }
      let name: string | undefined;
      if (typeof r.name === "string" && r.name.trim()) {
        name = r.name.trim().slice(0, 32);
        if (groups.some((g) => g.name === name)) {
          let n = 2;
          while (groups.some((g) => g.name === `${name} ${n}`)) n += 1;
          name = `${name} ${n}`;
        }
      }
      const duties: DutyActionId[] = [];
      if (Array.isArray(r.duties)) {
        for (const a of r.duties) {
          if (DUTY_ACTIONS.some((x) => x.id === a) && !duties.includes(a as DutyActionId)) duties.push(a as DutyActionId);
          if (duties.length >= 8) break;
        }
      }
      // The object duties' kinds, healed like everything else on the
      // group: a kind stands only if it names a real troop type, and
      // a target/pressure duty whose kind does not stand is STRUCK —
      // "Target" with nobody named is not an order the field can
      // execute, and the record must not pretend otherwise.
      const dutyKinds: DutyKinds = {};
      if (r.dutyKinds && typeof r.dutyKinds === "object") {
        for (const verb of ["target", "pressure"] as const) {
          const k = (r.dutyKinds as Record<string, unknown>)[verb];
          if (typeof k === "string" && PLAN_TYPES.includes(k as TroopType)) dutyKinds[verb] = k as TroopType;
        }
      }
      for (const verb of ["target", "pressure"] as const) {
        if (duties.includes(verb) && !dutyKinds[verb]) {
          duties.splice(duties.indexOf(verb), 1);
        }
        if (!duties.includes(verb)) delete dutyKinds[verb];
      }
      const customLists: SquadCustomList[] = [];
      if (Array.isArray(r.customLists)) {
        for (const l of r.customLists) {
          const lr = l as Partial<SquadCustomList> | null;
          if (!lr || typeof lr !== "object" || typeof lr.name !== "string" || !lr.name.trim()) continue;
          const actions: DutyActionId[] = [];
          if (Array.isArray(lr.actions)) {
            for (const a of lr.actions) {
              if (DUTY_ACTIONS.some((x) => x.id === a) && !actions.includes(a as DutyActionId)) actions.push(a as DutyActionId);
              if (actions.length >= 8) break;
            }
          }
          if (actions.length) customLists.push({ name: lr.name.trim().slice(0, 24), actions });
          if (customLists.length >= 4) break;
        }
      }
      groups.push({
        id, type: r.type as TroopType, count, x, y, role: r.role as ManeuverVector, enterAtS,
        ...(category ? { category } : {}),
        ...(name ? { name } : {}),
        ...(duties.length ? { duties } : {}),
        ...(duties.length && (dutyKinds.target || dutyKinds.pressure) ? { dutyKinds } : {}),
        ...(customLists.length ? { customLists } : {}),
      });
    }
  }
  return { groups, updatedAt: now };
}

export function emptyFormationsState(): FormationsState {
  return { formations: [], seq: 1 };
}

/** Create a formation. A formation is a DESIGN (Hans's correction,
 *  Nov 24 2026): it saves with NO leader and NO troops — leaderless
 *  and short formations stand saved and say what they're short on.
 *  The leader gate stands at the FIELD door (formationDeployBlocker),
 *  never at creation. heroId "" = no leader yet. */
export function createFormation(
  name: string,
  type: FormationType,
  heroId: string,
  heroName: string,
  seq: number,
  now: number,
): { ok: boolean; error?: string; formation?: Formation } {
  const cleanName = (name || "").trim().slice(0, 48);
  if (!cleanName) return { ok: false, error: "Name your formation — \"Dawn Hammer\", \"Gate Watch\", whatever fits." };
  if (!FORMATION_TYPES.includes(type)) return { ok: false, error: "Pick a formation type: raid, exploration, or response." };
  return {
    ok: true,
    formation: {
      id: `formation-${seq}`,
      name: cleanName,
      type,
      heroId,
      heroName,
      ships: [],
      supplies: 0,
      status: "standby",
      createdAt: now,
      seq,
    },
  };
}

/** Total troops committed to a formation (heads). */
export function formationTroopCount(f: Formation): number {
  let n = 0;
  for (const s of f.ships) {
    for (const c of Object.values(s.troops)) n += c ?? 0;
  }
  return n;
}

/** Total troop capacity of the formation's ships. */
export function formationTroopCapacity(f: Formation): number {
  return f.ships.reduce((n, s) => n + (SHIP_TROOP_CAP[s.class] ?? 0), 0);
}

/** Total loot cargo of the formation's ships. */
export function formationLootCapacity(f: Formation): number {
  return f.ships.reduce((n, s) => n + (SHIP_LOOT_CAP[s.class] ?? 0), 0);
}

/** Troops on one ship. */
export function formationShipTroopCount(s: FormationShip): number {
  let n = 0;
  for (const c of Object.values(s.troops)) n += c ?? 0;
  return n;
}

/** The first blocker stopping this formation from deploying. Null = ready.
 *  THE LEADER GATE STANDS HERE (Hans's correction, Nov 24 2026): a
 *  formation may be created and saved leaderless and short — but she
 *  doesn't go out into the field without a leader. */
export function formationDeployBlocker(f: Formation): string | null {
  if (f.status !== "standby") return "That formation already deployed — it's with its raid.";
  if (!f.heroId) return "No leader — she doesn't go out. Give her a leader first.";
  // TROOPS NEVER BLOCK THE CALL (Hans, Nov 24 2026): a formation
  // short on troops deploys short — the troops she has take their
  // stands, the shortage is reported, the player decides. The one
  // physical truth left standing: with no ship reserved she has no
  // ride at all — there is nothing to send her out in.
  if (f.ships.length === 0) return "No ship reserved — she has no ride out. Reserve a jump ship first.";
  return null;
}

/** The fill ledger (Hans, Nov 24 2026): the design declares what it
 *  wants (the plan's squads, by kind); the ships carry what they
 *  carry. NEED / HAVE / SHORT per kind, computed from the two
 *  records — a short formation says what it's short on, wherever
 *  she's shown, and is never refused for being short. */
export function formationShortages(f: Formation): { type: TroopType; need: number; have: number; short: number }[] {
  const need = new Map<TroopType, number>();
  for (const g of f.plan?.groups ?? []) need.set(g.type, (need.get(g.type) ?? 0) + g.count);
  const have = formationTroopsByType(f);
  const out: { type: TroopType; need: number; have: number; short: number }[] = [];
  for (const [type, n] of need) {
    const h = have[type] ?? 0;
    out.push({ type, need: n, have: h, short: Math.max(0, n - h) });
  }
  return out;
}

/** Assign a ship to a standby formation (pure — the caller flips ship status). */
export function assignFormationShip(
  f: Formation,
  shipId: string,
  shipClass: ShipClass,
): { ok: boolean; error?: string } {
  if (f.status !== "standby") return { ok: false, error: "That formation already deployed — no changes." };
  if (f.ships.some((s) => s.shipId === shipId)) return { ok: false, error: "That ship is already in this formation." };
  f.ships.push({ shipId, class: shipClass, troops: {} });
  return { ok: true };
}

/** Remove a ship from a standby formation (pure — the caller returns troops). */
export function removeFormationShip(
  f: Formation,
  shipId: string,
): { ok: boolean; error?: string; removed?: FormationShip } {
  if (f.status !== "standby") return { ok: false, error: "That formation already deployed — no changes." };
  const i = f.ships.findIndex((s) => s.shipId === shipId);
  if (i < 0) return { ok: false, error: "That ship isn't in this formation." };
  const [removed] = f.ships.splice(i, 1);
  return { ok: true, removed };
}

/** Load troops onto one of the formation's ships (pure capacity check). */
export function loadFormationShipTroops(
  f: Formation,
  shipId: string,
  type: TroopType,
  count: number,
): { ok: boolean; error?: string } {
  if (f.status !== "standby") return { ok: false, error: "That formation already deployed — no changes." };
  const ship = f.ships.find((s) => s.shipId === shipId);
  if (!ship) return { ok: false, error: "That ship isn't in this formation." };
  const n = Math.trunc(count);
  if (!(n > 0)) return { ok: false, error: "Load at least one troop." };
  const cap = SHIP_TROOP_CAP[ship.class] ?? 0;
  const used = formationShipTroopCount(ship);
  if (used + n > cap) {
    return {
      ok: false,
      error: `That ${ship.class} carries ${cap} troops — ${cap - used} seats free.`,
    };
  }
  ship.troops[type] = (ship.troops[type] ?? 0) + n;
  return { ok: true };
}

/** Unload troops from one of the formation's ships (pure). */
export function unloadFormationShipTroops(
  f: Formation,
  shipId: string,
  type: TroopType,
  count: number,
): { ok: boolean; error?: string; unloaded?: number } {
  if (f.status !== "standby") return { ok: false, error: "That formation already deployed — no changes." };
  const ship = f.ships.find((s) => s.shipId === shipId);
  if (!ship) return { ok: false, error: "That ship isn't in this formation." };
  const n = Math.trunc(count);
  if (!(n > 0)) return { ok: false, error: "Unload at least one troop." };
  const have = ship.troops[type] ?? 0;
  const take = Math.min(have, n);
  if (take <= 0) return { ok: false, error: `No ${type} on that ship to unload.` };
  ship.troops[type] = have - take;
  if (ship.troops[type] === 0) delete ship.troops[type];
  return { ok: true, unloaded: take };
}

/** Flatten all ship troops into one by-type map (for raid handoff). */
export function formationTroopsByType(f: Formation): Partial<Record<TroopType, number>> {
  const out: Partial<Record<TroopType, number>> = {};
  for (const s of f.ships) {
    for (const [t, c] of Object.entries(s.troops) as [TroopType, number][]) {
      out[t] = (out[t] ?? 0) + (c ?? 0);
    }
  }
  return out;
}

// ============================================================================
// REVERB — the loadout's force-power rating (owner 2026-10-04).
//
// Every troop, ship, and piece of equipment contributes reverb, and the
// loadout shows a running total as the player adds items. The scale is the
// battle engine's own force-power scale (chorus-intel.ts: a loadout's reverb
// is directly comparable to a Chorus site's recommended reverb), so a
// player can judge before launch whether the force survives or gets stomped.
//
//   • troops: count × supply weight × troopPowerPerTroop (the engine's term;
//     v1 troop power differs ONLY by supply weight, so thunder counts double)
//   • ships: firepower + hull (raids.ts: same scale as troop power)
//   • equipment: the forge piece's own `power` (forge.ts: the same weighted
//     sum the battle engine uses for a kit — no conversion needed)
//
// Deterministic: same loadout → same number, forever.
// ============================================================================

/** Reverb contributed by `count` troops of one type. */
export function troopReverb(type: TroopType, count: number): number {
  const n = Math.max(0, Math.trunc(count) || 0);
  return n * supplyWeight(type) * BATTLES_CONFIG.troopPowerPerTroop;
}

/** Reverb contributed by one ship of a class (firepower + hull). */
export function shipReverb(shipClass: ShipClass): number {
  return (SHIP_FIREPOWER[shipClass] ?? 0) + (SHIP_HULL[shipClass] ?? 0);
}

/** Reverb contributed by equipped forge pieces (their own battle power). */
export function equipmentReverb(powers: (number | undefined)[]): number {
  return powers.reduce<number>((n, p) => n + Math.max(0, p ?? 0), 0);
}

/** The formation's total reverb: ships + troops + the hero's equipped gear.
 *  Pass the summed `power` of forge items equipped by the formation's hero
 *  leader as `equipmentPower` (state access lives with the caller). */
export function formationReverb(f: Formation, equipmentPower = 0): number {
  let r = equipmentReverb([equipmentPower]);
  for (const s of f.ships) {
    r += shipReverb(s.class);
    for (const [t, c] of Object.entries(s.troops) as [TroopType, number][]) {
      r += troopReverb(t, c ?? 0);
    }
  }
  return Math.round(r);
}

/** The strongest Chorus site grade a reverb rating can handle: the highest
 *  grade whose recommended reverb the rating meets or beats. Null = not
 *  even a Grade I site — bulk up before picking that fight. */
export function formationSiteReadiness(reverb: number): { grade: number; gradeLabel: string; siteName: string } | null {
  let best: { grade: number; gradeLabel: string; siteName: string } | null = null;
  for (const s of chorusSiteIntel()) {
    if (reverb >= s.recommendedReverb) {
      best = { grade: s.grade, gradeLabel: s.gradeLabel, siteName: s.siteName };
    }
  }
  return best;
}
