// Folding panels — the Window Law's small change (owner, Nov 2 2026,
// stranger run #2: "Make the adjutant['s] folding window, please. I
// can't move him, and I can't size them down, I can't minimize them.
// I need him to be able to be removed.").
//
// The EVE windows (game/windows/window-store.ts) already obey the law:
// drag, resize, minimize, close, remembered geometry. Two battle
// surfaces never joined that system and shipped as FIXED cards:
//
//   • the lesson card (tutorial/TutorialCard) — in the battle act it
//     carries the Adjutant's face and name; it sat pinned to the
//     lower-left corner, and its only ✕ ENDED the lessons.
//   • the comms bubble stack (BattleScene/CommsBubbles) — the
//     Adjutant's voice mid-battle; pinned against the side rail, each
//     bubble tap-dismissable, but the stack itself could not move,
//     fold, or be put away.
//
// This store is their window state — deliberately the same house
// pattern as window-store (plain subscribe/getSnapshot module, no
// provider; in-memory truth, localStorage mirrors POSITION only):
//
//   mode  "open"   — the full panel.
//         "min"    — folded to its chip, where the panel lives.
//         "closed" — put away entirely; the chip docks at the panel's
//                    home edge and carries the badge. A new arrival
//                    badges the chip — it NEVER forces the panel back
//                    over the player's field (the player removed it
//                    on purpose; that is respected absolutely).
//   pos   the panel's left/top in its positioning parent's space
//         (viewport for fixed panels), or null for its docked home.
//         Persisted — a moved panel is where you left it, like a
//         window. Mode and badge are session state: a fresh load
//         starts open, never folded away from a player who forgot.
//   badge the chip's "something new waits" mark, set by the panel's
//         owner when content advances while folded.

export type FoldMode = "open" | "min" | "closed";

export interface FoldPos {
  x: number;
  y: number;
}

export interface FoldPanelState {
  mode: FoldMode;
  pos: FoldPos | null;
  badge: boolean;
}

export type FoldPanelKey = "lesson" | "comms";

const DEFAULT_PANEL: FoldPanelState = { mode: "open", pos: null, badge: false };

export interface FoldState {
  panels: Partial<Record<string, FoldPanelState>>;
}

function posStorageKey(key: string): string {
  return `unbound-fold-pos-${key}`;
}

function loadPos(key: string): FoldPos | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(posStorageKey(key));
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<FoldPos>;
    if (typeof p.x === "number" && typeof p.y === "number") return { x: p.x, y: p.y };
    return null;
  } catch {
    return null;
  }
}

function savePos(key: string, pos: FoldPos | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (pos) localStorage.setItem(posStorageKey(key), JSON.stringify(pos));
    else localStorage.removeItem(posStorageKey(key));
  } catch {
    /* storage is a mirror, never the truth */
  }
}

let state: FoldState = { panels: {} };
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribeFolds(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function foldSnapshot(): FoldState {
  return state;
}

export function foldServerSnapshot(): FoldState {
  return state;
}

/** One panel's state — its remembered position loads on first touch. */
export function foldPanel(key: FoldPanelKey | string): FoldPanelState {
  const existing = state.panels[key];
  if (existing) return existing;
  const fresh: FoldPanelState = { ...DEFAULT_PANEL, pos: loadPos(key) };
  state = { panels: { ...state.panels, [key]: fresh } };
  return fresh;
}

function setPanel(key: string, next: FoldPanelState): void {
  const cur = foldPanel(key);
  if (cur.mode === next.mode && cur.badge === next.badge && cur.pos?.x === next.pos?.x && cur.pos?.y === next.pos?.y) {
    return;
  }
  state = { panels: { ...state.panels, [key]: next } };
  emit();
}

export function setFoldMode(key: FoldPanelKey | string, mode: FoldMode): void {
  const cur = foldPanel(key);
  // Opening a panel answers its badge — what waited is now on screen.
  setPanel(key, { ...cur, mode, badge: mode === "open" ? false : cur.badge });
}

export function setFoldBadge(key: FoldPanelKey | string, badge: boolean): void {
  const cur = foldPanel(key);
  setPanel(key, { ...cur, badge });
}

/** Move a panel. persist=false mid-drag (memory only, like
 *  window-store's moveWindow); the drop persists the position. */
export function moveFoldPanel(key: FoldPanelKey | string, x: number, y: number, persist: boolean): void {
  const cur = foldPanel(key);
  setPanel(key, { ...cur, pos: { x, y } });
  if (persist) savePos(key, { x, y });
}

/** Test/reset helper — forget a panel entirely (position mirror too). */
export function resetFoldPanel(key: FoldPanelKey | string): void {
  savePos(key, null);
  if (!(key in state.panels)) return;
  const panels = { ...state.panels };
  delete panels[key];
  state = { panels };
  emit();
}

/** The drag clamp — a panel is NEVER lost off-screen, and its
 *  CONTROLS are never lost either (the drive caught the first cut
 *  here: the lesson card is 356 wide in a 390 field, so a +64 drag
 *  parked its ✕ — right-aligned in the header — past the right edge):
 *
 *    · the panel's RIGHT edge never passes the parent's right edge
 *      (the header's − / ✕ live at that end — always reachable);
 *    · sliding LEFT, a grip's width (64px) always stays in view;
 *    · an over-wide panel (wider than its parent) slides between
 *      right-edge-flush and left-edge-flush, so both ends can be
 *      reached, neither lost;
 *    · the header band (40px) always stays reachable vertically.
 *  Pure — unit-tested. */
export function clampFoldDrag(
  wantLeft: number,
  wantTop: number,
  panelW: number,
  parentW: number,
  parentH: number,
): FoldPos {
  const w = panelW > 0 ? panelW : 320;
  const lo = w <= parentW ? -(w - 64) : parentW - w;
  const hi = w <= parentW ? parentW - w : 0;
  return {
    x: Math.max(lo, Math.min(hi, wantLeft)),
    y: Math.max(0, Math.min(parentH - 40, wantTop)),
  };
}
