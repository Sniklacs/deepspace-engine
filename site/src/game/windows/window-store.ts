// window-store.ts — THE EVE-STYLE WINDOW MANAGER (owner 2026-10-01).
//
// "EVE's framework was all about windows that you could open up and they would
// stay open until you close them." This is that: a module-level registry of
// open windows with stacking, minimize, and focus. It follows the chat-store
// pattern (plain subscribe/getSnapshot, `useSyncExternalStore`, no provider).
//
// THE CONTRACTS:
//   • One instance per kind+key. Opening an already-open window focuses it
//     (un-minimizes, brings to front) instead of duplicating it.
//   • Windows NEVER auto-close. No backdrop-tap close, no swipe-down close, no
//     Esc close. Only an explicit close dismisses a window. The store survives
//     route changes — a window closed by unmount is not closed at all; it
//     re-renders when its host remounts.
//   • Windows DO fold on surface changes (owner 2026-11-13 — "the open
//     windows are actually taking primary; you have to close them to do
//     anything; they are not working right"): the SCENE is always primary,
//     so when the player crosses to a different surface (another tab, onto
//     a ground, off it), every standing window folds to its tray button
//     via noteShellSurface — parked, never closed, one tap to restore.
//     On the SAME surface a window stands exactly as the player left it.
//   • Minimized windows are NOT closed: they park in the tray and restore
//     exactly where they were.
//   • Chat is a first-class window ("chat"). Its minimize collapses to the
//     ChatDock bar (the dock IS chat's minimized state); other kinds minimize
//     to the window tray.
//   • Windows are resizable (owner 2026-10-01): the player drags the corner
//     grip to scale a window bigger or smaller, EVE-style. Sizes are
//     remembered per kind (in memory + localStorage) and restored on reopen;
//     double-clicking the grip resets to the default size.
//
// This store owns chrome state ONLY (open/minimized/z-order/size). Window
// CONTENT data (chat messages, research state) stays in its own store.

export type WindowKind = "chat" | "satellite-research" | "battle-controls" | "battle-squads" | "battle-enemy-forces" | "battle-report" | "comms" | "commands" | "vehicle-fit" | "vehicle-panel" | "belt-stand" | "sector-scan" | "battles" | "rally" | "rallies" | "ship-loadout" | "seat-recovery" | "help-guide" | "officer-course";

export interface WindowProps {
  /** satellite-research: the covered node id, e.g. "rim-3" */
  nodeId?: string;
  /** vehicle-fit: which machine the fitting window dresses
   *  ("buggy" | "ship"), and the section it opens on. */
  vehicleId?: string;
  vehicleSection?: string;
  /** vehicle-fit: the tapped machine's REAL motion at the moment the
   *  radial wheel opened it (scene joinery, Nov 6 2026) — the fitting
   *  window hands it to the fit verb's field gates, so a machine
   *  caught rolling refuses refits exactly as the verb rules. Absent
   *  (the desk, the harness) reads as standing still. */
  vehicleMoving?: boolean;
  /** ship-loadout: the door's fitting context (ship-loadout build,
   *  Nov 21 2026) — the Loadout-page desk is a BASE door (stores pay,
   *  presets allowed); the ground and helm doors are FIELD doors.
   *  The window hands it to the fit body as its `atBase` prop, so the
   *  gates judge by where the player actually opened her. Absent
   *  reads as field, matching the veh-fit doors. */
  atBase?: boolean;
  /**
   * BATTLE PINNING (owner doctrine 2026-10-14): a battle-scoped window
   * belongs to ONE battle, keyed by its SceneBattle id. Opening battle B
   * shows B's set; leaving B — exit or conclusion — dumps B's set only,
   * so a commander can jump battle to battle and never see a dead
   * battle's glass. Windows opened before keying carry no id and count
   * as the current battle's (they cannot belong to any other).
   */
  battleId?: string;
  /** rally: the muster rally this window watches (game/war/rally-muster.ts). */
  rallyId?: string;
  /** seat-recovery: the seat the door was tapped from ("ship" | "buggy")
   *  — the recovery window serves the machine the pilot is SITTING in:
   *  her tanks are the ledger, her refuel is the verb's target. */
  seatVehicle?: string;
}

export interface WindowInstance {
  /** stable identity: `${kind}::${key}` */
  id: string;
  kind: WindowKind;
  /** dedupe key within kind: "chat" for chat, the nodeId for satellites */
  key: string;
  /** i18n key for the title bar */
  titleKey: string;
  /** English fallback when the catalogue lacks the key */
  titleFallback: string;
  props: WindowProps;
  minimized: boolean;
  /** stacking order — higher renders above */
  z: number;
  /** player-chosen size (EVE-style resize); null = default CSS sizing */
  size: { w: number; h: number } | null;
  /** player-dragged position (EVE-style float); null = default CSS placement */
  pos: { x: number; y: number } | null;
  /** player-chosen translucency (Hans 2026-10-11); null = fully opaque */
  opacity: number | null;
}

/** Minimum window size — below this the content is unusable. The
 *  floor dropped Nov 6 2026 (owner device grade): at 300×240 a
 *  "small" window on a 412px phone was still three quarters of the
 *  screen — the grip must be able to make a window genuinely small.
 *  Content scrolls inside the frame (Window Law), so small is safe. */
export const WIN_MIN_W = 240;
export const WIN_MIN_H = 176;

interface WindowState {
  windows: WindowInstance[];
  /** monotonic counter backing z-order */
  seq: number;
}

const initialState: WindowState = { windows: [], seq: 0 };

let state: WindowState = initialState;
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

export function subscribeWindows(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The live snapshot. Stable between changes (useSyncExternalStore requires it). */
export function windowSnapshot(): WindowState {
  return state;
}

/** What the server render sees: no windows. */
const SERVER_STATE: WindowState = initialState;
export function windowServerSnapshot(): WindowState {
  return SERVER_STATE;
}

/** Per-kind remembered sizes — EVE remembers your window sizes. In-memory is
 *  the source of truth (testable); localStorage mirrors it when available so
 *  sizes survive a reload. */
const rememberedSizes = new Map<WindowKind, { w: number; h: number }>();

function sizeStorageKey(kind: WindowKind): string {
  return `unbound:win-size:${kind}`;
}

function posStorageKey(kind: WindowKind): string {
  return `unbound:win-pos:${kind}`;
}

function loadRememberedPos(kind: WindowKind): { x: number; y: number } | null {
  const mem = rememberedPositions.get(kind);
  if (mem) return { ...mem };
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(posStorageKey(kind));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<{ x: number; y: number }>;
    if (typeof parsed.x !== "number" || typeof parsed.y !== "number") return null;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const pos = {
      x: Math.round(Math.min(Math.max(parsed.x, -vw + 96), vw - 96)),
      y: Math.round(Math.min(Math.max(parsed.y, 0), vh - 96)),
    };
    rememberedPositions.set(kind, pos);
    return { ...pos };
  } catch {
    return null;
  }
}

function rememberPos(kind: WindowKind, pos: { x: number; y: number }, persist: boolean): void {
  rememberedPositions.set(kind, { ...pos });
  if (!persist) return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(posStorageKey(kind), JSON.stringify(pos));
    }
  } catch {
    /* private mode etc. — the in-memory position still works for the session */
  }
}

/** Per-kind remembered drag positions — EVE remembers where you left them. */
const rememberedPositions = new Map<WindowKind, { x: number; y: number }>();

function loadRememberedSize(kind: WindowKind): { w: number; h: number } | null {
  const mem = rememberedSizes.get(kind);
  if (mem) return { ...mem };
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(sizeStorageKey(kind));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<{ w: number; h: number }>;
    if (typeof parsed.w !== "number" || typeof parsed.h !== "number") return null;
    const size = {
      w: Math.max(WIN_MIN_W, Math.round(parsed.w)),
      h: Math.max(WIN_MIN_H, Math.round(parsed.h)),
    };
    rememberedSizes.set(kind, size);
    return { ...size };
  } catch {
    return null;
  }
}

function rememberSize(kind: WindowKind, size: { w: number; h: number }, persist: boolean): void {
  rememberedSizes.set(kind, { ...size });
  if (!persist) return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(sizeStorageKey(kind), JSON.stringify(size));
    }
  } catch {
    /* private mode etc. — the in-memory size still works for the session */
  }
}

/** Per-window opacity (Hans 2026-10-11): 0.3–1, remembered per kind like
 *  size/position. In-memory is the source of truth; localStorage mirrors. */
export const WIN_MIN_OPACITY = 0.3;
const rememberedOpacities = new Map<WindowKind, number>();

function opacityStorageKey(kind: WindowKind): string {
  return `unbound:win-opacity:${kind}`;
}

export function clampWindowOpacity(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(WIN_MIN_OPACITY, v));
}

function loadRememberedOpacity(kind: WindowKind): number | null {
  const mem = rememberedOpacities.get(kind);
  if (mem !== undefined) return mem;
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(opacityStorageKey(kind));
    if (!raw) return null;
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed)) return null;
    const o = clampWindowOpacity(parsed);
    rememberedOpacities.set(kind, o);
    return o;
  } catch {
    return null;
  }
}

function rememberOpacity(kind: WindowKind, opacity: number): void {
  rememberedOpacities.set(kind, opacity);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(opacityStorageKey(kind), String(opacity));
    }
  } catch {
    /* private mode — the in-memory opacity still works for the session */
  }
}

/** Set a window's translucency (Hans 2026-10-11). Clamped 0.3–1, remembered
 *  per kind and restored when the window reopens. */
export function setWindowOpacity(id: string, opacity: number): void {
  const win = state.windows.find((x) => x.id === id);
  if (!win) return;
  const o = clampWindowOpacity(opacity);
  rememberOpacity(win.kind, o);
  if (win.opacity === o) return;
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === id ? { ...x, opacity: o } : x)),
  };
  emit();
}

/** Forget a window kind's custom opacity (resets to fully opaque). */
export function resetWindowOpacity(id: string): void {
  const win = state.windows.find((x) => x.id === id);
  if (!win || win.opacity == null) return;
  rememberedOpacities.delete(win.kind);
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(opacityStorageKey(win.kind));
  } catch {
    /* ignore */
  }
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === id ? { ...x, opacity: null } : x)),
  };
  emit();
}

function windowId(kind: WindowKind, key: string): string {
  return `${kind}::${key}`;
}

function defaultTitle(kind: WindowKind): { titleKey: string; titleFallback: string } {
  switch (kind) {
    case "chat":
      return { titleKey: "windows.chatTitle", titleFallback: "Chat" };
    case "satellite-research":
      return { titleKey: "windows.satResearchTitle", titleFallback: "Satellite research" };
    case "battle-controls":
      return { titleKey: "windows.battleControlsTitle", titleFallback: "Battle controls" };
    case "battle-squads":
      return { titleKey: "windows.battleSquadsTitle", titleFallback: "Squads" };
    case "battle-enemy-forces":
      return { titleKey: "windows.battleEnemyForcesTitle", titleFallback: "Enemy Forces" };
    case "battle-report":
      return { titleKey: "windows.battleReportTitle", titleFallback: "After-action report" };
    case "comms":
      return { titleKey: "comms.title", titleFallback: "Comms" };
    case "commands":
      // THE COMMANDS WINDOW (owner 2026-11-11): "commands"/"help" opens
      // the full list — standard + the player's own — readable anytime,
      // mid-battle included. Its body reads device-local data only.
      return { titleKey: "cmd.windowTitle", titleFallback: "Commands" };
    case "vehicle-fit":
      return { titleKey: "vehicle.windowTitle", titleFallback: "Vehicle loadout" };
    case "ship-loadout":
      // THE SHIP'S OWN LOADOUT (ship-loadout build, Nov 21 2026): the
      // command ship's fitting home — the as-fitted read (mass, speed,
      // power, hold) over the standing fitting body. The buggy keeps
      // "vehicle-fit"; the ship stands here alone (the modular law).
      return { titleKey: "windows.shipLoadoutTitle", titleFallback: "Ship loadout" };
    case "seat-recovery":
      // THE SEAT'S RECOVERY (pilot-recovery fix, Nov 21 2026): the
      // stranded pilot's own window — Refuel / Call carrier / Tow,
      // opened by the Recovery door standing in the seat stack. The
      // verbs always lived in the fitting body, two windows deep
      // behind labels that never said rescue; a man in a dead ship
      // could not find them (Hans, twice in one day). This window is
      // the seat's own door to the same judges.
      return { titleKey: "windows.seatRecoveryTitle", titleFallback: "Recovery" };
    case "help-guide":
      // THE HELP GUIDE (owner, Nov 22 2026): the helm officer's own
      // window — search the destination index, get directed to the
      // spot. Opened only by the player's tap on his standing figure;
      // it never opens itself.
      return { titleKey: "help.guideTitle", titleFallback: "Helm Officer — Help" };
    case "officer-course":
      // THE OFFICER'S COURSE (owner, Nov 22 2026): the queue he keeps
      // — goal at the top, steps DONE / RUNNING / NEXT / WAITING.
      return { titleKey: "help.courseTitle", titleFallback: "My Course" };
    case "vehicle-panel":
      // THE MACHINES WINDOW (Nov 10 2026): the ground's standing
      // vehicle panel, demoted to a window the player opens by hand.
      // Its FRAME is hosted by GroundView (the content is ground-local
      // truth); this store still owns its chrome state.
      return { titleKey: "veh.title", titleFallback: "Machines" };
    case "battles":
      // THE BATTLES WINDOW (owner 2026-11-11/12): the floating Battles
      // button's window — every battle the player has going, joinable
      // from its rows. It is NOT a battle-scoped window (no battleId
      // pinning, no exclusivity parking, never dumped by a battle's
      // exit): it is the hub the commander jumps BETWEEN battles from,
      // so it outlives any one of them.
      return { titleKey: "windows.battlesTitle", titleFallback: "Battles" };
    case "belt-stand":
      // THE BELT STAND (Nov 11 2026): the orbit belt surface, demoted
      // from a fixed centre-column frame to a window the player can
      // drag, fold and close. It DEFAULTS OPEN in orbit (belt work is
      // the point of being up there) — GroundView owns that open and
      // the per-stay close sweep; this store owns its chrome state.
      // The frame bar names the surface; the stand's own header
      // inside keeps naming the CURRENT belt.
      return { titleKey: "belt.title", titleFallback: "Asteroid belts" };
    case "sector-scan":
      // THE SECTOR SCAN (Nov 21 2026): the mass/gravity read of the
      // sector the ship stands in — space warfare's foundation
      // layer. A ship instrument: GroundView owns its opens (the
      // Scan rail tab while seated; auto-open on a belt transit and
      // on arrival, the belt stand's stay pattern); this store owns
      // its chrome state like every window's.
      return { titleKey: "scan.title", titleFallback: "Sector scan" };
    case "rally":
      // THE RALLY WINDOW (Nov 11 2026): the live muster — roster, every
      // member's forces, the clock while it runs, and NO timer at all
      // once the rally stands in the field.
      return { titleKey: "rally.title", titleFallback: "Rally" };
    case "rallies":
      // THE RALLIES WINDOW (owner 2026-11-20): the hub over EVERY
      // rally standing — being called, crossing, or in the field,
      // muster and war rallies on one list — the floating Rallies
      // button's window, the Battles hub's sibling. Like "battles" it
      // is a hub, not a scoped window: it outlives any one rally and
      // is never dumped by a rally's end; its rows open the per-rally
      // detail window (kind "rally") or the rally board.
      return { titleKey: "ralliesWin.title", titleFallback: "Rallies" };
  }
}

export interface OpenWindowOpts {
  /** dedupe key within kind — defaults to the kind itself */
  key?: string;
  titleKey?: string;
  titleFallback?: string;
  props?: WindowProps;
  /**
   * Open WITHOUT stealing the screen (owner 2026-10-13): the window is
   * created (or left) minimized in the tray instead of raised to the front.
   * For system-triggered opens (e.g. scout intel arriving mid-battle) that
   * must never bury the surface the player is commanding from.
   */
  background?: boolean;
}

/** The battle command surfaces (owner 2026-10-13). On phone geometry every
 *  battle window spawns at the same near-full-screen rect, so two visible
 *  battle windows STACK — the buried one is invisible, unreachable, and its
 *  controls read as dead (the quick-pick / cover / reserve outage). Rule:
 *  at most ONE battle window is foregrounded at a time; foregrounding one
 *  parks the others in the tray, one tap away. Non-battle windows (chat,
 *  satellite research) are never touched. */
export const BATTLE_WINDOW_KINDS: readonly WindowKind[] = [
  "battle-controls",
  "battle-squads",
  "battle-enemy-forces",
];

export function isBattleWindowKind(kind: WindowKind): boolean {
  return BATTLE_WINDOW_KINDS.includes(kind);
}

/** Park every OTHER visible battle window when `id` takes the foreground. */
function parkOtherBattleWindows(windows: WindowInstance[], id: string): WindowInstance[] {
  const target = windows.find((w) => w.id === id);
  if (!target || !isBattleWindowKind(target.kind)) return windows;
  return windows.map((w) =>
    w.id !== id && isBattleWindowKind(w.kind) && !w.minimized
      ? { ...w, minimized: true }
      : w,
  );
}

/** Minimize the (single, default-keyed) window of a kind, if it is visible. */
export function minimizeWindowByKind(kind: WindowKind): void {
  const w = state.windows.find((x) => x.kind === kind && !x.minimized);
  if (!w) return;
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === w.id ? { ...x, minimized: true } : x)),
  };
  emit();
}

/** Park every visible battle window in the tray (the field takes the
 *  screen — e.g. a move was armed and the next tap belongs to the map). */
export function minimizeBattleWindows(): void {
  if (!state.windows.some((w) => isBattleWindowKind(w.kind) && !w.minimized)) return;
  state = {
    ...state,
    windows: state.windows.map((w) =>
      isBattleWindowKind(w.kind) && !w.minimized ? { ...w, minimized: true } : w,
    ),
  };
  emit();
}

/**
 * Open a window, or focus it if it is already open (un-minimize + front).
 * Returns the window id.
 */
export function openWindow(kind: WindowKind, opts: OpenWindowOpts = {}): string {
  const key = opts.key ?? kind;
  const id = windowId(kind, key);
  const existing = state.windows.find((w) => w.id === id);
  const seq = state.seq + 1;
  if (existing) {
    if (opts.background) {
      // Already open: a background open never raises, parks, or disturbs it.
      return id;
    }
    state = {
      seq,
      windows: parkOtherBattleWindows(
        state.windows.map((w) =>
          w.id === id ? { ...w, minimized: false, z: seq } : w,
        ),
        id,
      ),
    };
  } else {
    const title = defaultTitle(kind);
    const created: WindowInstance = {
      id,
      kind,
      key,
      titleKey: opts.titleKey ?? title.titleKey,
      titleFallback: opts.titleFallback ?? title.titleFallback,
      props: opts.props ?? {},
      minimized: opts.background === true,
      z: seq,
      // EVE remembers: reopen at the player's last size for this kind.
      size: loadRememberedSize(kind),
      // EVE remembers: reopen where the player left it.
      pos: loadRememberedPos(kind),
      // EVE remembers: reopen at the player's last translucency.
      opacity: loadRememberedOpacity(kind),
    };
    state = {
      seq,
      windows: opts.background
        ? [...state.windows, created]
        : parkOtherBattleWindows([...state.windows, created], id),
    };
  }
  emit();
  return id;
}

/** Close a window by id. No-op when it is not open. */
export function closeWindow(id: string): void {
  if (!state.windows.some((w) => w.id === id)) return;
  state = { ...state, windows: state.windows.filter((w) => w.id !== id) };
  emit();
}

/** Close every window of a kind. No-op when none are open. */
export function closeWindowsOfKind(kind: WindowKind): void {
  if (!state.windows.some((w) => w.kind === kind)) return;
  state = { ...state, windows: state.windows.filter((w) => w.kind !== kind) };
  emit();
}

/**
 * DUMP a battle's windows (owner doctrine 2026-10-14 — "when a battle
 * ends, its windows are dumped"): close every battle-scoped window
 * pinned to `battleId`, plus any unkeyed battle window (unkeyed windows
 * predate pinning and can only belong to the battle being retired).
 * Other battles' pinned sets and all non-battle windows are untouched.
 * Called on commander exit, on battle conclusion (the result sheet is
 * then the only battle surface standing), and on scene unmount. The
 * battle ENTITY is never touched — it keeps running on AUTO.
 */
export function closeBattleWindows(battleId: string): void {
  const keep = state.windows.filter(
    (w) => !isBattleWindowKind(w.kind) || (w.props.battleId !== undefined && w.props.battleId !== battleId),
  );
  if (keep.length === state.windows.length) return;
  state = { ...state, windows: keep };
  emit();
}

/**
 * The mount sweep for battle-to-battle jumps: opening battle B retires
 * every battle window that is NOT pinned to B (another battle's set, or
 * an unkeyed leftover), so B's screen starts as B's alone. B's own opens
 * happen after this sweep.
 */
export function closeOtherBattleWindows(battleId: string): void {
  const keep = state.windows.filter(
    (w) => !isBattleWindowKind(w.kind) || w.props.battleId === battleId,
  );
  if (keep.length === state.windows.length) return;
  state = { ...state, windows: keep };
  emit();
}

/**
 * THE SURFACE LEDGER (owner 2026-11-13, the window-priority ruling):
 * the shell notes the surface the player stands on (play.tsx derives
 * it from the tab + whether a ground stands). The FIRST note only
 * records — a fresh mount folds nothing. When the noted surface
 * CHANGES, every standing window folds to its tray button: a window
 * stands where the player left it only on the surface he left it on;
 * crossing to a new surface starts clean, with the tray holding
 * what's parked. Folding is not closing — every window restores
 * exactly, size/position/opacity untouched. Chat follows its standing
 * fold rule (WindowHost): its minimized face is the ChatDock bar, so
 * a surface change puts it back on the dock (its window closes; the
 * dock stands, as always). GroundView-hosted kinds (vehicle-panel,
 * belt-stand) are governed by their hosts' own entry/stay sweeps and
 * are NOT folded here — the ground IS their surface.
 */
let shellSurface: string | null = null;

export function noteShellSurface(surface: string): void {
  if (shellSurface === surface) return;
  const first = shellSurface === null;
  shellSurface = surface;
  if (first) return;
  let changed = false;
  const next: WindowInstance[] = [];
  for (const w of state.windows) {
    if (w.minimized || w.kind === "vehicle-panel" || w.kind === "belt-stand") {
      next.push(w);
      continue;
    }
    changed = true;
    if (w.kind === "chat") continue; // folds to the dock: the window goes, the dock stands
    next.push({ ...w, minimized: true });
  }
  if (!changed) return;
  state = { ...state, windows: next };
  emit();
}

/** Test/utility: forget the noted shell surface (test isolation). */
export function resetShellSurface(): void {
  shellSurface = null;
}

/** Park a window in the tray. The window is NOT closed. */
export function minimizeWindow(id: string): void {
  const w = state.windows.find((x) => x.id === id);
  if (!w || w.minimized) return;
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === id ? { ...x, minimized: true } : x)),
  };
  emit();
}

/** Restore a minimized window: un-minimize and bring to front. Restoring a
 *  battle window parks the other battle windows (one command surface). */
export function restoreWindow(id: string): void {
  const w = state.windows.find((x) => x.id === id);
  if (!w || !w.minimized) return;
  const seq = state.seq + 1;
  state = {
    seq,
    windows: parkOtherBattleWindows(
      state.windows.map((x) => (x.id === id ? { ...x, minimized: false, z: seq } : x)),
      id,
    ),
  };
  emit();
}

/** Bring a window to the front without changing anything else. */
export function focusWindow(id: string): void {
  const w = state.windows.find((x) => x.id === id);
  if (!w) return;
  const seq = state.seq + 1;
  state = {
    seq,
    windows: state.windows.map((x) => (x.id === id ? { ...x, z: seq } : x)),
  };
  emit();
}

/**
 * Resize a window (EVE-style: the player scales it). The size is remembered
 * per kind and restored when the window reopens. Pass persist=false while a
 * drag is in flight — the frame re-calls with persist=true on pointer-up so
 * localStorage isn't hammered mid-drag.
 */
export function resizeWindow(id: string, w: number, h: number, persist = true): void {
  const win = state.windows.find((x) => x.id === id);
  if (!win) return;
  const size = {
    w: Math.max(WIN_MIN_W, Math.round(w)),
    h: Math.max(WIN_MIN_H, Math.round(h)),
  };
  const changed = !win.size || win.size.w !== size.w || win.size.h !== size.h;
  rememberSize(win.kind, size, persist);
  if (!changed) return;
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === id ? { ...x, size } : x)),
  };
  emit();
}

/** Forget a window's custom size (double-click the resize grip). */
export function resetWindowSize(id: string): void {  const win = state.windows.find((x) => x.id === id);
  if (!win || !win.size) return;
  rememberedSizes.delete(win.kind);
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(sizeStorageKey(win.kind));
  } catch {
    /* ignore */
  }
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === id ? { ...x, size: null } : x)),
  };
  emit();
}

/**
 * Drag a window (EVE-style float: the player moves it by the title bar).
 * The position is remembered per kind and restored when the window reopens.
 * Pass persist=false while a drag is in flight — the frame re-calls with
 * persist=true on pointer-up so localStorage isn't hammered mid-drag.
 */
/** Drag snap grid (Hans 2026-10-11): windows settle magnetically onto a 20px
 *  grid — once snapped, a window sits at clean coordinates. */
export const WIN_SNAP_GRID = 20;

export function moveWindow(id: string, x: number, y: number, persist = true): void {
  const win = state.windows.find((w) => w.id === id);
  if (!win) return;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  // Snap to the grid first (magnetic), then keep a grab-handle's worth of
  // the window on screen.
  const sx = Math.round(x / WIN_SNAP_GRID) * WIN_SNAP_GRID;
  const sy = Math.round(y / WIN_SNAP_GRID) * WIN_SNAP_GRID;
  let clampedX = Math.min(Math.max(sx, -vw + 96), vw - 96);
  // THE PHONE-WIDE FRAME (machines-window build, Nov 10 2026): a
  // frame that nearly fills the viewport's width — the phone default
  // IS vw − 16 — cannot travel sideways without pushing its own
  // title-bar chrome off the glass: dragged +52 px on a 390 px phone,
  // the Machines window's ✕ sat past the screen's edge and the window
  // could not be closed until dragged back (proof drive, run 1). The
  // Window Law's handle is that chrome; when the frame is nearly
  // viewport-wide its whole title bar stays on the glass — it can
  // still sink and rise freely, and narrower frames keep the EVE
  // overhang above untouched. The frame pins its on-screen size at
  // drag start, so size is known on every title drag.
  const frameW = win.size?.w ?? 0;
  if (frameW > vw - 64) {
    clampedX = Math.min(Math.max(clampedX, 160 - frameW), vw - frameW);
  }
  const pos = {
    x: Math.round(clampedX),
    y: Math.round(Math.min(Math.max(sy, 0), vh - 96)),
  };
  rememberPos(win.kind, pos, persist);
  state = {
    ...state,
    windows: state.windows.map((w) => (w.id === id ? { ...w, pos } : w)),
  };
  emit();
}

/** Forget a window's dragged position (double-click the title bar). */
export function resetWindowPos(id: string): void {
  const win = state.windows.find((w) => w.id === id);
  if (!win || !win.pos) return;
  rememberedPositions.delete(win.kind);
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem(posStorageKey(win.kind));
  } catch {
    /* ignore */
  }
  state = {
    ...state,
    windows: state.windows.map((w) => (w.id === id ? { ...w, pos: null } : w)),
  };
  emit();
}

/**
 * Patch a window's chrome fields (title, props). Used when content wants the
 * title bar to follow live state (e.g. chat naming its surface).
 */
export function patchWindow(
  id: string,
  patch: Partial<Pick<WindowInstance, "titleKey" | "titleFallback" | "props">>,
): void {
  const w = state.windows.find((x) => x.id === id);
  if (!w) return;
  if (
    (patch.titleKey === undefined || patch.titleKey === w.titleKey) &&
    (patch.titleFallback === undefined || patch.titleFallback === w.titleFallback) &&
    (patch.props === undefined || patch.props === w.props)
  ) {
    return;
  }
  state = {
    ...state,
    windows: state.windows.map((x) => (x.id === id ? { ...x, ...patch } : x)),
  };
  emit();
}

/** Is there a visible (open, not minimized) window of this kind/key? */
export function isWindowOpen(kind: WindowKind, key?: string): boolean {
  const id = windowId(kind, key ?? kind);
  const w = state.windows.find((x) => x.id === id);
  return !!w && !w.minimized;
}

/** Visible windows, back-to-front. */
export function visibleWindows(): WindowInstance[] {
  return state.windows.filter((w) => !w.minimized).sort((a, b) => a.z - b.z);
}

/** Minimized windows, most-recently-touched first. */
export function minimizedWindows(): WindowInstance[] {
  return state.windows.filter((w) => w.minimized).sort((a, b) => b.z - a.z);
}

/** Test/utility: reset the registry (used by tests and sign-out). */
export function resetWindows(): void {
  state = initialState;
  shellSurface = null;
  rememberedSizes.clear();
  rememberedPositions.clear();
  rememberedOpacities.clear();
  emit();
}
