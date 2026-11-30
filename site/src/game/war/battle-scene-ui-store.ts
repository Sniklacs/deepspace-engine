// battle-scene-ui-store.ts — shared UI state for the 2D battle scene
// (owner 2026-10-05).
//
// The scene canvas (BattleScene) and the floating glass control window
// (BattleControlsBody, an EVE-style window) both read and write this store,
// so the player can drive the toggles, the doctrine clock, and the gunner
// cam from the floating window while the canvas runs full screen underneath.
// Follows the window-store pattern: plain subscribe/getSnapshot, no provider.

import type { ManeuverVector } from "./war-types";
import type { EscortHelmView } from "../escort";
import type { SceneUnitKind } from "./battle-scene-model";
import type { SquadFireMode, EnemySquadIntel, EnemyUnitIntel } from "./squad-command";
export type { EnemyUnitIntel } from "./squad-command";
import {
  loadCockpitThemeId,
  saveCockpitThemeId,
  cockpitThemeById,
  type CockpitTheme,
} from "./cockpit-theme";

export type DayNightMode = "auto" | "day" | "night";

/**
 * Battle scene camera: the overhead tactical map, down in the dirt, or the
 * command-ship POV (owner 2026-10-12): first-person from the hovering
 * command ship, 140ft up, looking forward over the field. The cockpit
 * redesign makes "command" the battle's home view; "tactical" is the
 * holomap the commander flips to, "ground" is down with the troops.
 */
export type CameraMode = "tactical" | "ground" | "command";

/** One bridge crew member for the cockpit (owner 2026-10-12): the player's
 *  heroes ride the command ship — the appointed one as ADJUTANT at the
 *  commander's side, the rest as officers at their stations. */
export interface CrewMember {
  id: string;
  name: string;
  /** hero role (Herald, Warden, …) when known — shown on the nameplate */
  role?: string;
}

/**
 * Battle-sim speed (owner 2026-10-06): SLOW ↔ REALTIME, capped at 1x.
 * The battle can never run faster than real time — two players can't run
 * different timers, and command happens in real time at most. SLOW (0.5x)
 * is the default: the fight breathes, the commander gets time to think.
 * The sim clock, movement, tracers, and casualty ticks all scale with it;
 * at REALTIME sim-time equals wall-clock. (Future PvP: effective pace =
 * the slowest player's setting.)
 */
export type BattleSpeed = "slow" | "realtime";

/** Per-turret control (owner 2026-10-06: the turret gets its OWN toggle on
 *  the battle HUD — open/close without ever opening the Controls glass):
 *    "held"   — the turret holds fire (hands off).
 *    "auto"   — the turret free-fires at the nearest enemy in range.
 *    "gunner" — the commander IS this turret: gunner cam, click-to-target.
 *  In AUTO command mode every turret free-fires regardless of this map;
 *  the modes govern what a turret does while driving manually. */
export type TurretMode = "held" | "auto" | "gunner";

/** The held/auto half of a turret's mode (gunner derives from gunnerId). */
export type TurretFireMode = "held" | "auto";

export const BATTLE_SPEED_MUL: Record<BattleSpeed, number> = {
  slow: 0.5,
  realtime: 1,
};

export const BATTLE_SPEEDS: BattleSpeed[] = ["slow", "realtime"];

/** One row of the FIELD FORCE roster — what's actually on the field. */
export interface RosterEntry {
  side: "attacker" | "defender";
  kind: SceneUnitKind;
  count: number;
  /** Tier breakdown: index 0 = T1 count … index 3 = T4 count. */
  tiers: [number, number, number, number];
}

/** One drivable bus for the SQUADS panel — name + living strength. */
export interface SquadSummary {
  id: string;
  name: string;
  alive: number;
  total: number;
  /** living Longeyes in this squad — it watches its own sector */
  eyes?: boolean;
  /** on-call reserve still in staging — tap the squad, tap the map: hot drop */
  onCallReserve?: boolean;
  /** living thunders in this squad — it has siege controls (aim, hold-fire) */
  hasThunders?: boolean;
  /** The squad's longest living weapon reach, meters — read from the
   *  one living range table (troops.ts TROOP_RANGE_M, Consistent
   *  Range doctrine, owner 2026-11-02) at registration, where the
   *  real unit kinds are in hand. The hold-position label reads this;
   *  it never computes a range of its own. */
  rangeM?: number;
}

/** What one log entry IS (QA 2026-10-06: a hot-drop must not read like a
 *  plain move — the receipt drives its own wording per kind):
 *    "move"    — a judged move order (accepted/rejected by the doctrine).
 *    "hotdrop" — an on-call reserve was COMMITTED: it fell on the tap.
 *    "jumpdrop" — a combat drop behind enemy lines (jump-ship only, Warden
 *                 escort required) — the only legal rear entry.
 *    "comms"   — a field report (the ORDERS log's other half: the report feed).
 *    "order"   — a genuine player ORDER that is not a move or a drop: a
 *                charge, a cover assignment, a fire-discipline order
 *                (weapons free / hold fire / advance-and-fire). It must
 *                never be filed as "comms" — field reports also land in
 *                this log as accepted "comms" entries, and the guided
 *                wake (below) tells the two apart by kind alone.
 *    "demo"    — the TUTORIAL INSTRUCTOR's demonstration move (owner,
 *                Nov 11 2026: inside the tutorial Vaskar shows first,
 *                then the player does it). Filed honestly as its own
 *                kind — never disguised as "comms", never counted as
 *                the player's order: the guided wake excludes it and
 *                the tutorial observer ignores it, so the drill still
 *                wakes only on the PLAYER's first accepted order and a
 *                demonstration can never satisfy a lesson step. */
export type OrderKind = "move" | "hotdrop" | "jumpdrop" | "comms" | "order" | "demo";

/**
 * THE GUIDED WAKE predicate (owner 2026-11-05; the Nov 10 2026 fix): in a
 * guided scene, combat wakes on the commander's first ACCEPTED order.
 * Field reports (postComms) are written into this same log as ACCEPTED
 * "comms" entries — they are the battle talking, not the commander
 * ordering, so they never wake it. Everything else accepted is a real
 * order door: a judged move, a drop, or an "order"-kind receipt (charge,
 * cover, fire discipline). The Nov 10 break: the charge door logged its
 * accepted charge as "comms" and the fire-discipline doors logged
 * nothing at all, so a commander who opened with weapons-free + charge
 * — exactly the drill's own scripted first orders — never woke the
 * battle and nobody on either side ever fired.
 */
export function isWakeOrder(entry: Pick<OrderLogEntry, "verdict" | "kind">): boolean {
  // "demo" is excluded beside "comms": the instructor's demonstration
  // move is not the commander's order, and the drill's first shot must
  // still belong to the player (tutorial-rebuild, Nov 11 2026).
  return entry.verdict === "accepted" && entry.kind !== "comms" && entry.kind !== "demo";
}

/** One judged order for the ORDERS log — the command log seed. */
export interface OrderLogEntry {
  id: number;
  squadName: string;
  dest: string;
  verdict: "accepted" | "rejected";
  reason?: string;
  /** Receipt kind; missing = a plain move (older writers). */
  kind?: OrderKind;
}

/**
 * Render-ready receipt for one log entry (pure, unit-tested): the banner and
 * both HUD variants read from here so a hot-drop can never fall back to the
 * generic "→ MAIN — accepted" wording, and comms entries keep the em-dash
 * report form. Returns the display text plus a tone the HUD maps to color.
 */
export function orderReceipt(entry: OrderLogEntry): { text: string; tone: "ok" | "bad" | "note" } {
  if (entry.kind === "hotdrop") {
    return { text: `${entry.squadName} hot-dropped → ${entry.dest}`, tone: "ok" };
  }
  if (entry.kind === "jumpdrop") {
    return entry.verdict === "accepted"
      ? { text: `✈ ${entry.squadName} combat-dropped → ${entry.dest}`, tone: "ok" }
      : { text: `${entry.squadName} — ${entry.reason ?? "jump drop refused"}`, tone: "bad" };
  }
  if (entry.kind === "comms") {
    return { text: entry.reason ? `${entry.squadName} — ${entry.reason}` : entry.squadName, tone: "note" };
  }
  if (entry.kind === "demo") {
    return entry.verdict === "accepted"
      ? { text: `👆 Demonstration — ${entry.squadName} → ${entry.dest}`, tone: "note" }
      : { text: `👆 Demonstration — ${entry.squadName} — ${entry.reason ?? "refused"}`, tone: "note" };
  }
  const ok = entry.verdict === "accepted";
  return {
    text: `${entry.squadName} → ${entry.dest} — ${ok ? "accepted" : "rejected"}${entry.reason ? ` · ${entry.reason}` : ""}`,
    tone: ok ? "ok" : "bad",
  };
}

/** The chip label (pure, unit-tested): the on-call state leads the chip —
 *  the 🪂 must be the first thing the commander sees, ahead of the name and
 *  strength. The eye glyph (positional Longeye coverage) follows it. */
export function squadChipLabel(sq: SquadSummary): string {
  return `${sq.onCallReserve ? "🪂 " : ""}${sq.eyes ? "👁 " : ""}${sq.name} ${sq.alive}/${sq.total}`;
}

/** The selection-banner copy (pure, unit-tested): an on-call reserve is not
 *  "ordered" — the map tap commits a hot drop and the banner says so. */
export function selectionBannerText(sq: SquadSummary): string {
  return sq.onCallReserve
    ? `${sq.name} selected — tap the map to hot-drop it 🪂`
    : `${sq.name} selected — tap the map to order it`;
}

const MAX_ORDER_LOG = 8;

const ADJUTANT_STORAGE_KEY = "unbound-adjutant-id";

function loadAdjutantId(): string | null {
  try {
    return window.localStorage.getItem(ADJUTANT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveAdjutantId(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(ADJUTANT_STORAGE_KEY, id);
    else window.localStorage.removeItem(ADJUTANT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Adapt game-state heroes (prologue roster) into cockpit crew members. */
export function crewFromHeroes(
  heroes: readonly { id: string; name: string; role?: string }[] | null | undefined,
): CrewMember[] {
  if (!heroes) return [];
  return heroes
    .filter((h) => h && typeof h.id === "string" && typeof h.name === "string")
    .map((h) => ({ id: h.id, name: h.name, ...(h.role ? { role: h.role } : {}) }));
}

/**
 * The adjutant on duty (pure): the appointed hero when they're aboard,
 * otherwise the first crew member — someone always stands at the
 * commander's side. Null only when the ship carries no heroes at all.
 */
export function adjutantOf(s: { crew: CrewMember[]; adjutantId: string | null }): CrewMember | null {
  if (s.crew.length === 0) return null;
  return s.crew.find((c) => c.id === s.adjutantId) ?? s.crew[0];
}

export interface SceneUIState {
  vectorsOn: Record<ManeuverVector, boolean>;
  turretsOn: boolean;
  logisticsFx: boolean;
  manual: boolean;
  dayNight: DayNightMode;
  /** "ground" drops the camera low with the friendly advance (owner 2026-10-05). */
  cameraMode: CameraMode;
  /** Sim speed — the player's pacing preference, persists across scenes. */
  battleSpeed: BattleSpeed;
  /** On-canvas unit type tags (BULWARK, REAVER, …), default on. */
  labelsOn: boolean;
  gunnerId: string | null;
  gunTarget: string | null;
  /** per-turret held/auto fire modes — gunner derives from gunnerId */
  turretModes: Record<string, TurretFireMode>;
  /** battle-clock seconds — the scene loop writes this ~4x/sec */
  tS: number;
  kills: { attacker: number; defender: number };
  /**
   * WIDE PICTURE strength read (owner 2026-10-24, battle crew): living /
   * committed troop headcount per side, published by the scene loop so
   * the HUD can show both sides' strength at ANY zoom — unit dots and
   * labels stop reading long before the whole field fits the screen.
   * `defender` stays null until the scout reveals the enemy (the same
   * gate as the roster/intel): the aggregate never leaks the field.
   */
  forceStrength: {
    attacker: { alive: number; total: number };
    defender: { alive: number; total: number } | null;
  };
  /** attacker turrets, for the gunner-cam picker in the control window */
  turrets: { id: string; idx: number }[];
  /** force roster for the FIELD FORCE panel — what's on the field by type */
  roster: RosterEntry[];
  /** command squads for the SQUADS panel — the five buses, living strength */
  squads: SquadSummary[];
  /** currently selected squad (click-to-command), null when none */
  selectedSquadId: string | null;
  /** judged orders, newest first — the ORDERS log */
  orderLog: OrderLogEntry[];
  /** player zoom level (× mode zoom); 1 = the full-field default framing */
  zoomLevel: number;
  /**
   * EXPANDED RADAR (Window Law): the radar is a window on the scene and
   * its expanded state lives HERE, not in HUD-local state, so every
   * command door drives the same window — the ⤢ button, the move-armed
   * auto-open, and the voice helm ("expand radar" / "minimize radar").
   */
  radarBig: boolean;
  /**
   * COMMS ON THE SIDE RAIL (owner 2026-10-24): the battle voice console
   * parks as a tab down the side edge; this is its stash state. Stashed
   * = only the 📻 tab shows and the field is clean; open = the console
   * slides in from the side as a floating, draggable, minimizable
   * window. The state lives HERE (not in the console) so the rail tab,
   * the console's own minimize button, and any future helm phrase all
   * drive the same panel.
   */
  commsStashed: boolean;
  /** recenter token — bump to reset pan + zoom */
  mapNonce: number;
  /**
   * Siege aim point, world coords (owner 2026-10-11): the draggable
   * targeter. Thunder guns walk their fire to it. Null = not placed —
   * thunders fall back to nearest-enemy fire.
   */
  siegeAim: { x: number; y: number } | null;
  /** Aim mode armed — the next map tap with a thunder squad selected places the targeter. */
  siegeAimArmed: boolean;
  /**
   * Per-squad stance (owner 2026-10-11):
   *   weaponsHold — the squad's direct-fire weapons stay silent, even in range.
   *   holdPosition — the squad stays put; ground move orders are refused.
   * Defaults: weapons live; thunder squads hold position (deployed siege),
   * everyone else moves. Missing entry = defaults.
   */
  squadStance: Record<string, { weaponsHold?: boolean; holdPosition?: boolean }>;
  /**
   * Siege master hold-fire (owner 2026-10-11): the panic button — every
   * thunder holds its shells while this is on. Per-unit siegeHold also exists
   * for future per-gun control; either one silences the gun.
   */
  siegeHoldAll: boolean;
  // --- squad command: the commander's quick-pick (owner 2026-10-12) -------
  /** Fire discipline per squad id. Missing = "free" (weapons live). */
  squadFireMode: Record<string, SquadFireMode>;
  /** Cover assignments: squad id → the squad id it is covering. */
  squadCover: Record<string, string | null>;
  /** FOLLOW THE ENEMY (owner 2026-11-11): squadId → pursuit standing.
   *  The scene's follow block reads it every tick, like squadCover. */
  squadFollow: Record<string, boolean>;
  /** Target links: squad id → enemy intel ids it is pressuring/targeting. */
  squadTargets: Record<string, string[]>;
  /** Enemy composition per squad, revealed by the scout flyby. */
  enemyIntel: EnemySquadIntel[];
  /**
   * ITEMIZED enemy troops (owner 2026-10-13): one entry per living enemy
   * UNIT — "an itemized list, a Warden and everything else, so I can pick
   * them apart." Published by the scene on its registration tick once the
   * scout has revealed the enemy; dead units leave the list as they fall.
   */
  enemyUnitIntel: EnemyUnitIntel[];
  /**
   * The focused enemy unit's id — the commander's current target. His
   * engaged squads concentrate their fire on it (within their normal
   * engagement radius) and the field draws its marker. Null = no focus.
   */
  focusTargetId: string | null;
  /** True once the scout has returned (or the demo intel was loaded). */
  scoutIntelReady: boolean;
  /** "setup" = pre-battle target assignment; "live" = the battle is running. */
  battlePhase: "setup" | "live";
  /** Squad id with map-tap MOVE armed — the next map/radar tap is its destination. */
  moveArmedFor: string | null;
  /** Enemy intel id with the squad picker open (target assignment flow). */
  pendingTargetId: string | null;
  /**
   * Radar/map tap destination (owner 2026-10-12): set by the HUD radar when
   * a squad's MOVE is armed. BattleScene's loop consumes it via
   * takePendingMoveDest() and routes it through the normal order judge.
   */
  pendingMoveDest: { squadId: string; x: number; y: number } | null;
  /**
   * Cockpit theme id (owner 2026-10-12): Halo green default, player-
   * changeable, race presets. Drives accent/glow colors across the
   * command UI now and the cockpit visuals later. Persisted.
   */
  cockpitThemeId: string;
  // --- command-ship cockpit (owner 2026-10-12) ---------------------------
  /** The cockpit frame is up (canopy, instrument deck, crew stations). */
  cockpitOn: boolean;
  /** The player's heroes riding the command ship this battle. */
  crew: CrewMember[];
  /**
   * The appointed adjutant's hero id — the commander picks any hero;
   * the hero stands at the commander's side in the cockpit. Persisted.
   * Null (or an id not in the crew) = the first hero stands as adjutant.
   */
  adjutantId: string | null;
  /**
   * The helm ESCORT (owner 2026-10-22): the hero assigned to the helm
   * field (game/escort.ts — field assignment IS the Escort), registered
   * by BattleScene from the colony state. While AUTO drives, this hero
   * holds the helm: their folded bends ride in the sim, the mode pill
   * names them, and the voice handover answers to their name. Rides
   * along with the crew (the player's, not the scene's) — resetSceneUI
   * does not clear it. Null = nobody holds the post.
   */
  escort: EscortHelmView | null;
  // --- battle voice command (owner 2026-10-22) ----------------------------
  /** Visible voice receipts, newest first — the Click-Law safety rail of
   *  the voice lane: every parsed order (and every "not heard") lands here
   *  in the player's language so a misheard order never moves troops
   *  silently. Spoken responses are phase 2 and do not live here. */
  voiceReceipts: VoiceReceipt[];
  /** The nearest canonical orders for the latest unheard line (Nov 10
   *  2026) — the console renders them as tappable chips under the
   *  not-heard receipt; a tap re-enters the canonical line through the
   *  same dispatch. Cleared by the next heard order or new attempt. */
  voiceSuggestions: string[];
}

/** One visible voice-command receipt line in the battle view. */
export interface VoiceReceipt {
  id: number;
  /** receipt text, already rendered in the player's language */
  text: string;
  /** false = the "not heard" state — visually distinct, no order was given */
  heard: boolean;
}

const INITIAL: SceneUIState = {
  vectorsOn: { MAIN: true, FLANK_LEFT: true, FLANK_RIGHT: true, REAR: true, RESERVE: true },
  turretsOn: true,
  logisticsFx: true,
  manual: false,
  dayNight: "auto",
  cameraMode: "tactical",
  battleSpeed: "slow",
  labelsOn: true,
  gunnerId: null,
  gunTarget: null,
  turretModes: {},
  tS: 0,
  kills: { attacker: 0, defender: 0 },
  forceStrength: { attacker: { alive: 0, total: 0 }, defender: null },
  turrets: [],
  roster: [],
  squads: [],
  selectedSquadId: null,
  orderLog: [],
  zoomLevel: 1,
  radarBig: false,
  commsStashed: true,
  mapNonce: 0,
  siegeAim: null,
  siegeAimArmed: false,
  squadStance: {},
  siegeHoldAll: false,
  squadFireMode: {},
  squadCover: {},
  squadFollow: {},
  squadTargets: {},
  enemyIntel: [],
  enemyUnitIntel: [],
  focusTargetId: null,
  scoutIntelReady: false,
  battlePhase: "setup",
  moveArmedFor: null,
  pendingTargetId: null,
  pendingMoveDest: null,
  cockpitThemeId: loadCockpitThemeId(),
  cockpitOn: true,
  crew: [],
  adjutantId: loadAdjutantId(),
  escort: null,
  voiceReceipts: [],
  voiceSuggestions: [],
};

let state: SceneUIState = INITIAL;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribeSceneUI(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The live snapshot. Stable between changes (useSyncExternalStore requires it). */
export function sceneUISnapshot(): SceneUIState {
  return state;
}

/** What the server render sees: the untouched initial UI. */
export function sceneUIServerSnapshot(): SceneUIState {
  return INITIAL;
}

function set(patch: Partial<SceneUIState>): void {
  state = { ...state, ...patch };
  emit();
}

export function setVectorOn(v: ManeuverVector, on: boolean): void {
  if (state.vectorsOn[v] === on) return;
  set({ vectorsOn: { ...state.vectorsOn, [v]: on } });
}

export function setTurretsOn(on: boolean): void {
  if (state.turretsOn === on) return;
  set({ turretsOn: on });
}

export function setLogisticsFx(on: boolean): void {
  if (state.logisticsFx === on) return;
  set({ logisticsFx: on });
}

export function setManual(on: boolean): void {
  if (state.manual === on) return;
  set({ manual: on });
}

export function setDayNight(mode: DayNightMode): void {
  if (state.dayNight === mode) return;
  set({ dayNight: mode });
}

/** Flip between the overhead tactical map and the ground-level camera. */
export function setCameraMode(mode: CameraMode): void {
  if (state.cameraMode === mode) return;
  set({ cameraMode: mode });
}

/** Expand / minimize the radar window (Window Law) — one state for the
 *  HUD button, the move-arm auto-open, and the voice helm alike. */
export function setRadarBig(on: boolean): void {
  if (state.radarBig === on) return;
  set({ radarBig: on });
}

/** Stash / slide-open the battle comms console on the side rail
 *  (owner 2026-10-24 — the rail tab and the console's minimize button
 *  are the two faces of this one state). */
export function setCommsStashed(stashed: boolean): void {
  if (state.commsStashed === stashed) return;
  set({ commsStashed: stashed });
}

/** Battle-sim speed: slow / normal / fast. The sim clock, unit movement,
 *  tracers, and casualty ticks all scale with it (owner 2026-10-05). */
export function setBattleSpeed(speed: BattleSpeed): void {
  if (state.battleSpeed === speed) return;
  set({ battleSpeed: speed });
}

/** Player zoom level (pinch / wheel), multiplied by the camera-mode
 *  zoom. Clamped [0.25, 4] — ground mode clamps its top end tighter.
 *  The floor dropped 0.6 → 0.25 for the TELESCOPE (owner 2026-11-10):
 *  one shared travel serves every battle camera — tactical frames the
 *  whole beachhead at 0.25×fit, and the command ship's telescope spans
 *  the 1,000 ft-equivalent wide to the 50 ft-equivalent close-in
 *  across it as pure magnification (owner 2026-11-12: the ship hovers
 *  at the Ground Standard and never rides an altitude;
 *  pov-projection's povVfovForZoom owns that span). */
export function setZoomLevel(z: number): void {
  const clamped = Math.max(0.25, Math.min(4, z));
  if (state.zoomLevel === clamped) return;
  set({ zoomLevel: clamped });
}

/** Recenter token — the canvas watches this and resets pan + zoom. */
export function recenterMap(): void {
  set({ mapNonce: state.mapNonce + 1 });
}

/** Cycle slow → realtime → slow. */
export function cycleBattleSpeed(): void {
  const i = BATTLE_SPEEDS.indexOf(state.battleSpeed);
  setBattleSpeed(BATTLE_SPEEDS[(i + 1) % BATTLE_SPEEDS.length]);
}

/** On-canvas unit type tags. */
export function setLabelsOn(on: boolean): void {
  if (state.labelsOn === on) return;
  set({ labelsOn: on });
}

/** Cycle the day/night skin: auto → night → day → auto. */
export function cycleDayNight(): void {
  setDayNight(state.dayNight === "auto" ? "night" : state.dayNight === "night" ? "day" : "auto");
}

export function setGunner(id: string | null): void {
  if (state.gunnerId === id) return;
  // Leaving the gunner view clears the lock.
  set({ gunnerId: id, gunTarget: id === null ? null : state.gunTarget });
}

export function setGunTarget(id: string | null): void {
  if (state.gunTarget === id) return;
  set({ gunTarget: id });
}

/** Effective mode of one turret (pure — the battle HUD and the firing loop
 *  both read this, so what the toggle shows is what the gun does). A turret
 *  the commander is sitting in is "gunner"; otherwise the held/auto map,
 *  defaulting to "auto" (guns free unless told to hold). */
export function turretModeOf(s: SceneUIState, turretId: string): TurretMode {
  if (s.gunnerId === turretId) return "gunner";
  return s.turretModes[turretId] === "held" ? "held" : "auto";
}

/** Does this turret shoot this tick? (pure) AUTO command: all guns free.
 *  Manual: held turrets stay silent; auto + the gunner turret fire. */
export function turretFires(s: SceneUIState, turretId: string): boolean {
  if (!s.manual) return true;
  return turretModeOf(s, turretId) !== "held";
}

/** One tap on the HUD turret toggle (owner 2026-10-06): open the turret
 *  (take the gun — gunner cam, and hands on the weapon means manual mode),
 *  or close it (back to auto fire, lock cleared). Never touches Controls. */
export function setTurretMode(id: string, mode: TurretMode): void {
  if (mode === "gunner") {
    if (state.gunnerId === id && state.manual) return;
    set({ gunnerId: id, manual: true, turretModes: { ...state.turretModes, [id]: "auto" } });
    return;
  }
  const clearGunner = state.gunnerId === id;
  if (state.turretModes[id] === mode && !clearGunner) return;
  set({
    turretModes: { ...state.turretModes, [id]: mode },
    ...(clearGunner ? { gunnerId: null, gunTarget: null } : {}),
  });
}

export function setClock(tS: number): void {
  if (state.tS === tS) return;
  set({ tS });
}

export function bumpKill(side: "attacker" | "defender"): void {
  set({ kills: { ...state.kills, [side]: state.kills[side] + 1 } });
}

/** Wide Picture strength read — written by the scene loop ~4x/sec,
 *  only when a number actually moved. */
export function registerForceStrength(fs: {
  attacker: { alive: number; total: number };
  defender: { alive: number; total: number } | null;
}): void {
  const cur = state.forceStrength;
  const sameDef = (cur.defender === null && fs.defender === null) ||
    (cur.defender !== null && fs.defender !== null &&
      cur.defender.alive === fs.defender.alive && cur.defender.total === fs.defender.total);
  if (
    cur.attacker.alive === fs.attacker.alive &&
    cur.attacker.total === fs.attacker.total &&
    sameDef
  ) return;
  set({ forceStrength: fs });
}

export function registerTurrets(turrets: { id: string; idx: number }[]): void {
  set({ turrets });
}

/** Force roster for the FIELD FORCE panel — counts by side + unit kind. */
export function registerRoster(roster: RosterEntry[]): void {
  set({ roster });
}

/** Command squads for the SQUADS panel — the five buses, living strength. */
export function registerSquads(squads: SquadSummary[]): void {
  set({ squads });
}

/** Select a squad for click-to-command (null = deselect). */
export function setSelectedSquad(id: string | null): void {
  if (state.selectedSquadId === id) return;
  set({ selectedSquadId: id });
}

/**
 * The squad-chip toggle (owner 2026-10-13): tap a squad → its panel opens;
 * tap the SAME squad again → the panel minimizes back to the compact squad
 * strip so the others are visible; tap a DIFFERENT squad → switch to it.
 * One state machine behind every squad chip/row surface so they can never
 * disagree about what a tap means.
 */
export function toggleSquadSelection(id: string): void {
  setSelectedSquad(state.selectedSquadId === id ? null : id);
}

let orderSeq = 0;

/** Log a judged order — newest first, capped. The command log seed. Entries
 *  without a kind are plain moves; the kind is normalized on write so the
 *  receipt renderer never has to guess. */
export function logOrder(entry: Omit<OrderLogEntry, "id">): void {
  orderSeq += 1;
  set({
    orderLog: [{ ...entry, kind: entry.kind ?? "move", id: orderSeq }, ...state.orderLog].slice(0, MAX_ORDER_LOG),
  });
}

let voiceReceiptSeq = 0;
const MAX_VOICE_RECEIPTS = 3;

/** Push a visible voice receipt (newest first, capped) — see VoiceReceipt.
 *  A HEARD receipt clears any standing suggestion chips: the commander
 *  got an order through, the "did you mean" offers are spent. */
export function pushVoiceReceipt(text: string, heard: boolean): void {
  voiceReceiptSeq += 1;
  set({
    voiceReceipts: [{ id: voiceReceiptSeq, text, heard }, ...state.voiceReceipts].slice(
      0,
      MAX_VOICE_RECEIPTS,
    ),
    ...(heard ? { voiceSuggestions: [] } : {}),
  });
}

/** Set the nearest-order chips for the latest unheard line (Nov 10 2026). */
export function setVoiceSuggestions(lines: string[]): void {
  set({ voiceSuggestions: lines.slice(0, 3) });
}

/** Fresh scene identity: drop per-scene UI (clock, kills, gunner, turrets,
 *  roster, squads, selection, orders). The player's preferences (camera,
 *  speed, labels, layers, command) survive. */
export function resetSceneUI(): void {
  set({
    tS: 0,
    kills: { attacker: 0, defender: 0 },
    forceStrength: { attacker: { alive: 0, total: 0 }, defender: null },
    gunnerId: null,
    gunTarget: null,
    turretModes: {},
    turrets: [],
    roster: [],
    squads: [],
    selectedSquadId: null,
    orderLog: [],
    voiceReceipts: [],
    voiceSuggestions: [],
    radarBig: false,
    siegeAim: null,
    siegeAimArmed: false,
    squadStance: {},
    siegeHoldAll: false,
    enemyUnitIntel: [],
    focusTargetId: null,
  });
}

/** Stance accessors with defaults (pure): weapons live; thunder squads hold. */
export function squadStanceOf(
  ui: { squadStance: Record<string, { weaponsHold?: boolean; holdPosition?: boolean }> },
  id: string,
  hasThunders: boolean,
): { weaponsHold: boolean; holdPosition: boolean } {
  const s = ui.squadStance[id];
  return {
    weaponsHold: s?.weaponsHold ?? false,
    holdPosition: s?.holdPosition ?? hasThunders,
  };
}

/** Toggle a squad's weapons hold. */
export function setSquadWeaponsHold(id: string, hold: boolean): void {
  const cur = state.squadStance[id] ?? {};
  if ((cur.weaponsHold ?? false) === hold) return;
  set({ squadStance: { ...state.squadStance, [id]: { ...cur, weaponsHold: hold } } });
}


/** Toggle a squad's hold-position. */
export function setSquadHoldPosition(id: string, hold: boolean): void {
  const cur = state.squadStance[id] ?? {};
  // The no-op guard compares the field this setter OWNS — never a defaulted
  // read. The effective stance defaults a thunder squad to held
  // (squadStanceOf), so the old `(cur.holdPosition ?? false) === hold` guard
  // silently DROPPED a commander's release whenever the record carried no
  // explicit holdPosition yet: the tap landed, nothing was written, and the
  // squad went on reading as Holding (owner ruling 2026-11-01: stance
  // setters merge field-owned writes, never rebuild from defaults).
  if (cur.holdPosition === hold) return;
  set({ squadStance: { ...state.squadStance, [id]: { ...cur, holdPosition: hold } } });
}

/**
 * The arrival dig-in (owner 2026-10-11: thunders limber down once the whole
 * squad has arrived) — a DEFAULT, and a default only ever fills a stance
 * the commander has never commanded. Once the record carries an explicit
 * holdPosition — set OR released — arrival must not speak over the
 * commander: the scene loop calling the plain setter here is what silently
 * resurrected a released Hold after a reposition, and the battery then
 * refused its next move order for a reason nobody stated (field log
 * 2026-11-01, wreck drive; owner ruling 2026-11-01).
 */
export function stampSquadHoldOnArrival(id: string): void {
  const cur = state.squadStance[id] ?? {};
  if (cur.holdPosition !== undefined) return;
  set({ squadStance: { ...state.squadStance, [id]: { ...cur, holdPosition: true } } });
}

/** Siege master hold-fire — the panic button. */
export function setSiegeHoldAll(hold: boolean): void {
  if (state.siegeHoldAll === hold) return;
  set({ siegeHoldAll: hold });
}

/** Siege: place/move the aim targeter (world coords). */
export function setSiegeAim(p: { x: number; y: number } | null): void {
  set({ siegeAim: p });
}

/** Siege: arm/disarm aim mode — the next map tap places the targeter. */
export function setSiegeAimArmed(armed: boolean): void {
  if (state.siegeAimArmed === armed) return;
  set({ siegeAimArmed: armed });
}

// --- squad command: the commander's quick-pick (owner 2026-10-12) --------

/** Fire discipline of a squad. Missing = "free" (weapons live). */
export function squadFireModeOf(id: string): SquadFireMode {
  return state.squadFireMode[id] ?? "free";
}

/** Set a squad's fire discipline. */
export function setSquadFireMode(id: string, mode: SquadFireMode): void {
  if ((state.squadFireMode[id] ?? "free") === mode) return;
  set({ squadFireMode: { ...state.squadFireMode, [id]: mode } });
}

/** Which squad this squad is covering, or null. */
export function squadCoverOf(id: string): string | null {
  return state.squadCover[id] ?? null;
}

/** Assign (or clear) a cover order: squad `id` covers `coveredId`. */
export function setSquadCover(id: string, coveredId: string | null): void {
  if ((state.squadCover[id] ?? null) === coveredId) return;
  set({ squadCover: { ...state.squadCover, [id]: coveredId } });
}

/** Whether a squad stands under a follow-the-enemy pursuit order. */
export function squadFollowOf(id: string): boolean {
  return state.squadFollow[id] === true;
}

/** Set (or clear) a squad's follow-the-enemy pursuit. Any fresh judged
 *  order to the squad clears it at the dispatch seam — the commander's
 *  newest word outranks the standing pursuit. */
export function setSquadFollow(id: string, on: boolean): void {
  if ((state.squadFollow[id] === true) === on) return;
  set({ squadFollow: { ...state.squadFollow, [id]: on } });
}

/** Enemy intel ids this squad is pressuring/targeting. */
export function squadTargetIdsOf(id: string): string[] {
  return state.squadTargets[id] ?? [];
}

/** True when the squad has at least one target link (bullseye marker). */
export function isSquadLinked(id: string): boolean {
  return (state.squadTargets[id] ?? []).length > 0;
}

/** Link a squad to an enemy target. Idempotent. */
export function linkSquadTarget(squadId: string, enemyId: string): void {
  const cur = state.squadTargets[squadId] ?? [];
  if (cur.includes(enemyId)) return;
  const intel = state.enemyIntel.map((e) =>
    e.id === enemyId && !e.targetedBy.includes(squadId)
      ? { ...e, targetedBy: [...e.targetedBy, squadId] }
      : e,
  );
  set({
    squadTargets: { ...state.squadTargets, [squadId]: [...cur, enemyId] },
    enemyIntel: intel,
  });
}

/** Unlink a squad from an enemy target. */
export function unlinkSquadTarget(squadId: string, enemyId: string): void {
  const cur = state.squadTargets[squadId] ?? [];
  if (!cur.includes(enemyId)) return;
  const intel = state.enemyIntel.map((e) =>
    e.id === enemyId
      ? { ...e, targetedBy: e.targetedBy.filter((s) => s !== squadId) }
      : e,
  );
  set({
    squadTargets: { ...state.squadTargets, [squadId]: cur.filter((e) => e !== enemyId) },
    enemyIntel: intel,
  });
}

/**
 * Load scout intel — called when the scout flyby reveals the enemy
 * disposition. Opens the door to the Enemy Forces window.
 */
export function setScoutIntel(intel: EnemySquadIntel[]): void {
  set({ enemyIntel: intel, scoutIntelReady: true });
}

/**
 * Publish the itemized enemy troop list (owner 2026-10-13). Called by the
 * scene on its registration tick; cheap change-guard so the 4 Hz tick
 * doesn't churn subscribers when nothing moved. If the focused unit has
 * left the list (it died), the focus clears with it — a commander never
 * aims at a ghost.
 */
export function registerEnemyUnitIntel(units: EnemyUnitIntel[]): void {
  const prev = state.enemyUnitIntel;
  const same =
    prev.length === units.length &&
    prev.every((p, i) => {
      const n = units[i];
      return (
        p.id === n.id &&
        p.hp01 === n.hp01 &&
        p.distM === n.distM &&
        p.kind === n.kind &&
        p.leader === n.leader &&
        p.name === n.name
      );
    });
  const focusGone =
    state.focusTargetId !== null && !units.some((u) => u.id === state.focusTargetId);
  if (same && !focusGone) return;
  set({
    enemyUnitIntel: units,
    ...(focusGone ? { focusTargetId: null } : {}),
  });
}

/** Set (or clear, with null) the focus target. */
export function setFocusTarget(id: string | null): void {
  if (state.focusTargetId === id) return;
  set({ focusTargetId: id });
}

/** Tap a target row: tap selects it, tap again clears it. */
export function toggleFocusTarget(id: string): void {
  setFocusTarget(state.focusTargetId === id ? null : id);
}

/** Setup (target assignment) vs live battle. */
export function setBattlePhase(phase: "setup" | "live"): void {
  if (state.battlePhase === phase) return;
  set({ battlePhase: phase });
}

/** Arm map-tap MOVE for a squad — the next map/radar tap is its destination. */
export function setMoveArmedFor(id: string | null): void {
  if (state.moveArmedFor === id) return;
  set({ moveArmedFor: id, siegeAimArmed: false });
}

/** Open/close the squad picker for an enemy target (target assignment flow). */
export function setPendingTargetId(id: string | null): void {
  if (state.pendingTargetId === id) return;
  set({ pendingTargetId: id });
}

/**
 * Queue a radar-tap destination for an armed squad. BattleScene consumes it
 * through takePendingMoveDest() and routes it through the normal order
 * judge (hold-position, jump-drop rules, etc. all still apply).
 */
export function queueRadarMove(squadId: string, x: number, y: number): void {
  set({ pendingMoveDest: { squadId, x, y }, moveArmedFor: null });
}

/** Consume the queued radar destination, if any. Single-shot. */
export function takePendingMoveDest(): { squadId: string; x: number; y: number } | null {
  const d = state.pendingMoveDest;
  if (!d) return null;
  set({ pendingMoveDest: null });
  return d;
}

// --- cockpit theme (owner 2026-10-12) ------------------------------------

/** The active cockpit theme object (accent/glow colors). */
export function cockpitThemeOf(): CockpitTheme {
  return cockpitThemeById(state.cockpitThemeId);
}

/** Set the cockpit theme — player-changeable, persisted. */
export function setCockpitThemeId(id: string): void {
  if (state.cockpitThemeId === id) return;
  saveCockpitThemeId(id);
  set({ cockpitThemeId: id });
}

// --- command-ship cockpit (owner 2026-10-12) ------------------------------

/** Cockpit frame up/down. A player preference — survives scene resets. */
export function setCockpitOn(on: boolean): void {
  if (state.cockpitOn === on) return;
  set({ cockpitOn: on });
}

/**
 * Register the player's heroes as bridge crew for this battle. Called by
 * the scene's parent (which owns the game state) on mount / roster change.
 * The crew survives scene resets — it's the player's roster, not the
 * battle's. No-op when the roster is unchanged (id list identical).
 */
export function registerCrew(crew: CrewMember[]): void {
  const cur = state.crew;
  if (
    cur.length === crew.length &&
    cur.every((c, i) => c.id === crew[i].id && c.name === crew[i].name)
  ) {
    return;
  }
  set({ crew });
}

/**
 * Register the helm Escort for this battle (owner 2026-10-22). Called
 * by BattleScene from the colony state, like registerCrew — the post
 * is the player's standing assignment, not scene state, so it
 * survives scene resets. Also brings the cockpit's adjutant station
 * into line: the Escort stands at the commander's side (the in-battle
 * picker can still restation someone for the battle's display, but
 * the helm — bonus, pill, voice — follows the assignment).
 */
export function registerEscort(escort: EscortHelmView | null): void {
  const cur = state.escort;
  const same =
    (cur === null && escort === null) ||
    (cur !== null &&
      escort !== null &&
      cur.id === escort.id &&
      cur.name === escort.name &&
      cur.scale === escort.scale &&
      JSON.stringify(cur.bends) === JSON.stringify(escort.bends));
  if (same) return;
  set({ escort });
  if (escort && state.adjutantId !== escort.id) setAdjutantId(escort.id);
}

/** Appoint the adjutant — any hero aboard. Persisted across battles. */
export function setAdjutantId(id: string | null): void {
  if (state.adjutantId === id) return;
  saveAdjutantId(id);
  set({ adjutantId: id });
}

/** Test/utility: reset the whole store. */
export function resetSceneUIStore(): void {
  state = INITIAL;
  emit();
}
