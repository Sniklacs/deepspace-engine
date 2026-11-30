// ground-panel-store.ts — THE WINDOW LAW'S MEMORY FOR GROUND PANELS
// (owner, Nov 6 2026: "Where are the floating movable windows? I
// can't move anything, I can't put it where I need it, I can't size
// it. This is a law, remember.").
//
// GroundView's panels (comms / command / radar / build) live in this
// store's geometry: where the player dragged the panel and how big
// he made it, per panel kind, persisted on the device — a panel
// reopens where he left it, at his size, across close/reopen AND
// reload. (The EVE window-store's kinds don't ride inside the ground
// overlay, so the ground keeps the same law in its own house; the
// frames read identical rules: drag by the bar, resize by the grip,
// the frame never resizes itself.)
//
// Geometry is viewport px, top-left based. Reads clamp into the
// CURRENT viewport, so a panel left on a bigger screen is never
// lost off a smaller one: at least a grab's width of bar and a
// usable body always stay on screen.

export interface GroundPanelGeom {
  x: number;
  y: number;
  w: number;
  h: number;
}

const STORAGE_KEY = "dse.ground-panels.v1";

/** Smallest honest panel: narrower and the orders inside it stop
 *  being a panel and become a puzzle; shorter and the bar crowds
 *  the body out. The player may still go smaller than the OLD
 *  fixed panel — that's the point of the grip. */
export const GROUND_PANEL_MIN_W = 224;
export const GROUND_PANEL_MIN_H = 120;
/** The bar's lifeline: this much of it always stays on screen. */
export const GROUND_PANEL_KEEP_X = 96;
export const GROUND_PANEL_KEEP_TOP = 44;

let geoms: Record<string, GroundPanelGeom> | null = null;
const listeners = new Set<() => void>();

function readStored(): Record<string, GroundPanelGeom> {
  if (geoms) return geoms;
  geoms = {};
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, Partial<GroundPanelGeom>>;
        for (const [k, v] of Object.entries(parsed ?? {})) {
          if (
            v && typeof v.x === "number" && typeof v.y === "number" &&
            typeof v.w === "number" && typeof v.h === "number" &&
            Number.isFinite(v.x + v.y + v.w + v.h)
          ) {
            geoms[k] = { x: v.x, y: v.y, w: v.w, h: v.h };
          }
        }
      }
    }
  } catch {
    /* a corrupt record is a device that never placed a panel */
  }
  return geoms;
}

function persist(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(readStored()));
    }
  } catch {
    /* private mode — the placement holds for the session */
  }
}

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a subscriber that throws must not stop the others */
    }
  }
}

export function subscribeGroundPanels(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Clamp a geometry into a vw×vh viewport: size inside the honest
 *  bounds, position so the bar's lifeline never leaves the screen. */
export function clampGroundPanelGeom(
  g: GroundPanelGeom,
  vw: number,
  vh: number,
): GroundPanelGeom {
  const w = Math.min(Math.max(g.w, GROUND_PANEL_MIN_W), Math.max(GROUND_PANEL_MIN_W, vw - 16));
  const h = Math.min(Math.max(g.h, GROUND_PANEL_MIN_H), Math.max(GROUND_PANEL_MIN_H, vh - 16));
  const x = Math.min(Math.max(g.x, -w + GROUND_PANEL_KEEP_X), vw - GROUND_PANEL_KEEP_X);
  const y = Math.min(Math.max(g.y, 0), vh - GROUND_PANEL_KEEP_TOP);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** The player's geometry for a panel kind, clamped to this viewport.
 *  Null = he has never placed it (the panel's default home rules). */
export function groundPanelGeom(
  key: string,
  vw: number,
  vh: number,
): GroundPanelGeom | null {
  const g = readStored()[key];
  if (!g) return null;
  return clampGroundPanelGeom(g, vw, vh);
}

/** Record a placement (drag/resize end). Mid-gesture moves stay in
 *  the component; only the settled geometry is written. */
export function setGroundPanelGeom(key: string, g: GroundPanelGeom): void {
  readStored()[key] = { ...g };
  persist();
  emit();
}

/** Forget a placement (back to the panel's default home). */
export function clearGroundPanelGeom(key: string): void {
  const all = readStored();
  if (!(key in all)) return;
  delete all[key];
  persist();
  emit();
}

/** Test/utility: drop the in-memory cache so the next read re-reads
 *  storage (the persisted record itself is untouched). */
export function resetGroundPanelCache(): void {
  geoms = null;
}
