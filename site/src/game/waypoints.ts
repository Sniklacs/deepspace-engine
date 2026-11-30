// ============================================================================
// WAYPOINTS — the player's own marks on the world (owner rulings,
// Nov 9 2026 ~20:51–20:54 EST: "We need waypoints. I wanna be able
// to set waypoints" — and a waypoint works "just like an aerial
// navigation" aid: a marked point you fly and drive TO).
//
// THE SHAPE this module keeps:
//   · A waypoint is a named point in ONE ground's own scene frame
//     (ground-scene meters, the frame every ground judge speaks).
//     Books are keyed by ground id on the colony record — a mark
//     set on the home ground means nothing on a rock, and the book
//     never pretends otherwise.
//   · The book is a RECORD, not an action (the presence / machines
//     pattern): the client proposes, ONE sanitizing server verb
//     stores (api.ts waypointsSyncFn), and every read resolves
//     through the sanitizers here so a corrupt or hand-edited book
//     degrades to clean marks and NEVER fails a load.
//   · ONE waypoint is ACTIVE — the one he is navigating to. The
//     list's order is a ROUTE: reaching the active mark (inside
//     WAYPOINT_ARRIVAL_M of it, scene meters — the ground's own
//     measure, the door-step family) advances the route to the
//     next mark; reaching the last standing mark clears the
//     active seat. Arrival is judged here, once, from the pose.
//   · The cap is a Button-Law refusal, never a silent drop: at
//     WAYPOINT_CAP standing marks the add answers "cap" and the
//     panel names the delete path.
//
// PENCILS (owner grades; each one named constant):
//   · WAYPOINT_CAP = 12 standing marks per ground.
//   · WAYPOINT_ARRIVAL_M = 25 scene meters.
//   · WAYPOINT_NAME_MAX = 24 characters on a renamed mark.
// ============================================================================

import { FIELD_D, FIELD_W, compassDeg } from "./ground/ground-model";
import { SECTION_M, normToTrueM, sceneToNorm } from "./ground/ground-radar-disc";
import { DEFAULT_WORLD_SIZE, worldPeriodM, wrappedDeltaM } from "./world-grid";

/** THE WRAP (Nov 10 2026): marks and heroes stand in the same wrapped
 *  scene frame — the delta between them is the SHORT way around the
 *  world, so a mark just across the wrap line reads metres away, not
 *  a world away. */
const SCENE_PERIOD_M = worldPeriodM(DEFAULT_WORLD_SIZE);
function sceneDelta(a: number, b: number): number {
  return wrappedDeltaM(a, b, SCENE_PERIOD_M);
}

/** Standing marks per ground, at most (PENCIL). */
export const WAYPOINT_CAP = 12;
/** Arrival radius, ground-scene meters (PENCIL). */
export const WAYPOINT_ARRIVAL_M = 25;
/** A renamed mark's name, at most this many characters (PENCIL). */
export const WAYPOINT_NAME_MAX = 24;

/** How far a ground's marks may range, in scene meters. A beachhead
 *  or site book spans its FIELD; the HOME ground's book spans the
 *  WORLD — the home ground IS the planet surface (the stitch,
 *  Nov 20 2026): a mark set by typed planet coords at a neighbour's
 *  section must survive sanitize, persist and judge exactly where
 *  it was set, or the autopilot's planet has a hole at ±260 m. The
 *  bound stays a bound either way — corrupt records still clamp. */
export interface WaypointSpan { x: number; z: number }
export const FIELD_WAYPOINT_SPAN: WaypointSpan = { x: FIELD_W, z: FIELD_D };
export const WORLD_WAYPOINT_SPAN: WaypointSpan = { x: SCENE_PERIOD_M, z: SCENE_PERIOD_M };

export interface Waypoint {
  id: string;
  name: string;
  /** Ground-scene meters (the ground frame every judge speaks). */
  x: number;
  z: number;
}

export interface WaypointBook {
  list: Waypoint[];
  /** The mark he is navigating to, or null. Always a standing id. */
  activeId: string | null;
  /** The next auto-name number — never reused inside a book's
   *  life, so a deleted WP-3 never resurrects as a different WP-3. */
  next: number;
}

/** The whole standing record: ground id → that ground's book. */
export type WaypointState = Record<string, WaypointBook>;

export function emptyWaypointBook(): WaypointBook {
  return { list: [], activeId: null, next: 1 };
}

function cleanName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const name = raw.trim().slice(0, WAYPOINT_NAME_MAX).trim();
  return name.length > 0 ? name : fallback;
}

function cleanCoord(raw: unknown, halfSpan: number): number | null {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  // The field's own span, with a margin for marks at its rim —
  // anything wilder is a corrupt record, not a place.
  return Math.max(-halfSpan * 2, Math.min(halfSpan * 2, n));
}

/** Resolve ANY stored value into a clean book. Corrupt entries are
 *  dropped, names and coords are clamped, the active seat must
 *  name a standing mark, and the cap is enforced — a record can
 *  never load back fatter than the law allows. */
export function sanitizeWaypointBook(raw: unknown, span: WaypointSpan = FIELD_WAYPOINT_SPAN): WaypointBook {
  if (!raw || typeof raw !== "object") return emptyWaypointBook();
  const rec = raw as { list?: unknown; activeId?: unknown; next?: unknown };
  const list: Waypoint[] = [];
  const seen = new Set<string>();
  if (Array.isArray(rec.list)) {
    for (const item of rec.list) {
      if (list.length >= WAYPOINT_CAP) break;
      if (!item || typeof item !== "object") continue;
      const w = item as { id?: unknown; name?: unknown; x?: unknown; z?: unknown };
      if (typeof w.id !== "string" || w.id.length === 0 || seen.has(w.id)) continue;
      const x = cleanCoord(w.x, span.x / 2);
      const z = cleanCoord(w.z, span.z / 2);
      if (x === null || z === null) continue;
      seen.add(w.id);
      list.push({ id: w.id, name: cleanName(w.name, w.id.toUpperCase()), x, z });
    }
  }
  const activeId =
    typeof rec.activeId === "string" && list.some((w) => w.id === rec.activeId)
      ? rec.activeId
      : null;
  let next = typeof rec.next === "number" && Number.isFinite(rec.next) ? Math.floor(rec.next) : 1;
  // The counter must stay ahead of every standing auto-name, or a
  // later add could mint a name a standing mark already wears.
  for (const w of list) {
    const m = /^wp-(\d+)$/.exec(w.id);
    if (m) next = Math.max(next, Number(m[1]) + 1);
  }
  return { list, activeId, next: Math.max(1, next) };
}

/** Resolve the whole per-ground record (absent = no marks yet). */
export function sanitizeWaypointState(
  raw: unknown,
  spanForGround?: (groundId: string) => WaypointSpan,
): WaypointState {
  if (!raw || typeof raw !== "object") return {};
  const out: WaypointState = {};
  for (const [groundId, book] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizeWaypointBook(book, spanForGround?.(groundId) ?? FIELD_WAYPOINT_SPAN);
    if (clean.list.length > 0 || clean.activeId) out[groundId] = clean;
  }
  return out;
}

/** The book for one ground, resolved clean (never null). */
export function waypointBookFor(
  state: WaypointState | undefined,
  groundId: string,
  span: WaypointSpan = FIELD_WAYPOINT_SPAN,
): WaypointBook {
  return sanitizeWaypointBook(state?.[groundId], span);
}

export type AddWaypointResult =
  | { ok: true; book: WaypointBook; added: Waypoint }
  | { ok: false; reason: "cap"; book: WaypointBook };

/** Set a mark. Auto-named WP-<n> from the book's own counter
 *  unless a name is handed in. The cap refuses in the open. */
export function addWaypoint(
  book: WaypointBook,
  at: { x: number; z: number },
  name?: string,
  span: WaypointSpan = FIELD_WAYPOINT_SPAN,
): AddWaypointResult {
  const clean = sanitizeWaypointBook(book, span);
  if (clean.list.length >= WAYPOINT_CAP) return { ok: false, reason: "cap", book: clean };
  const n = clean.next;
  const wp: Waypoint = {
    id: `wp-${n}`,
    name: cleanName(name, `WP-${n}`),
    x: Math.max(-span.x, Math.min(span.x, at.x)),
    z: Math.max(-span.z, Math.min(span.z, at.z)),
  };
  return {
    ok: true,
    added: wp,
    book: { list: [...clean.list, wp], activeId: clean.activeId ?? wp.id, next: n + 1 },
  };
}

export function removeWaypoint(book: WaypointBook, id: string, span: WaypointSpan = FIELD_WAYPOINT_SPAN): WaypointBook {
  const clean = sanitizeWaypointBook(book, span);
  const list = clean.list.filter((w) => w.id !== id);
  return {
    list,
    activeId: clean.activeId === id ? null : clean.activeId,
    next: clean.next,
  };
}

export function clearWaypoints(book: WaypointBook, span: WaypointSpan = FIELD_WAYPOINT_SPAN): WaypointBook {
  const clean = sanitizeWaypointBook(book, span);
  return { list: [], activeId: null, next: clean.next };
}

export function renameWaypoint(book: WaypointBook, id: string, name: string, span: WaypointSpan = FIELD_WAYPOINT_SPAN): WaypointBook {
  const clean = sanitizeWaypointBook(book, span);
  return {
    ...clean,
    list: clean.list.map((w) => (w.id === id ? { ...w, name: cleanName(name, w.name) } : w)),
  };
}

/** Seat (or unseat, with null) the active mark. An id that does
 *  not stand is refused silently to null — the seat never names a
 *  ghost. */
export function setActiveWaypoint(book: WaypointBook, id: string | null, span: WaypointSpan = FIELD_WAYPOINT_SPAN): WaypointBook {
  const clean = sanitizeWaypointBook(book, span);
  return { ...clean, activeId: id && clean.list.some((w) => w.id === id) ? id : null };
}

export function activeWaypoint(book: WaypointBook): Waypoint | null {
  return book.list.find((w) => w.id === book.activeId) ?? null;
}

// ---- the navigation read ------------------------------------------------------

/** Where a mark stands from the hero: ground-scene distance, the
 *  compass bearing of the mark, and the bearing relative to his
 *  facing (0 = dead ahead, + = right) — the ground-radar read's own
 *  shape, so every nav surface speaks one dialect. */
export function waypointNav(
  hero: { x: number; z: number; yaw: number },
  wp: Waypoint,
): { distM: number; bearingDeg: number; relDeg: number } {
  const dx = sceneDelta(hero.x, wp.x);
  const dz = sceneDelta(hero.z, wp.z);
  const bearingDeg = compassDeg(Math.atan2(dx, dz));
  let relDeg = bearingDeg - compassDeg(hero.yaw);
  relDeg = ((relDeg + 540) % 360) - 180;
  return { distM: Math.hypot(dx, dz), bearingDeg, relDeg };
}

/** Judge arrival at the active mark from this pose. When he
 *  stands inside the arrival radius the route ADVANCES: the next
 *  mark in list order takes the seat; the last mark's arrival
 *  clears it. Returns the arrived mark so the view can speak it —
 *  and fires exactly once, because the seat has already moved. */
export function judgeWaypointArrival(
  book: WaypointBook,
  hero: { x: number; z: number },
  span: WaypointSpan = FIELD_WAYPOINT_SPAN,
): { book: WaypointBook; arrived: Waypoint | null; next: Waypoint | null } {
  const clean = sanitizeWaypointBook(book, span);
  const active = activeWaypoint(clean);
  if (!active) return { book: clean, arrived: null, next: null };
  if (Math.hypot(sceneDelta(hero.x, active.x), sceneDelta(hero.z, active.z)) > WAYPOINT_ARRIVAL_M) {
    return { book: clean, arrived: null, next: null };
  }
  const idx = clean.list.findIndex((w) => w.id === active.id);
  const next = clean.list[idx + 1] ?? null;
  return {
    book: { ...clean, activeId: next ? next.id : null },
    arrived: active,
    next,
  };
}

// ---- the disc tap inversion ---------------------------------------------------

/** A tap on the radar glass, inverted: disc coords (rim = 1, +x
 *  east, +y DOWN the glass) back to a ground-scene point, running
 *  buildRadarDisc's own projection backwards (sqrt radius over the
 *  rim's true meters, then true → norm → scene). Null when the tap
 *  falls outside the glass — a mark is never set off the world the
 *  glass honestly shows. */
export function discTapToScene(
  tap: { x: number; y: number },
  rimM: number,
  hero: { x: number; z: number },
  sectorCount: number,
): { x: number; z: number } | null {
  const rho = Math.hypot(tap.x, tap.y);
  if (!(rimM > 0) || rho < 1e-6 || rho > 1) return null;
  const heroNorm = sceneToNorm(hero.x, hero.z);
  const heroTrue = normToTrueM(heroNorm.nx, heroNorm.ny, sectorCount);
  const d = rho * rho * rimM;
  const tx = heroTrue.x + (tap.x / rho) * d;
  const tz = heroTrue.z + (-tap.y / rho) * d;
  const spanX = Math.max(1, sectorCount) * SECTION_M;
  const nx = Math.max(0, Math.min(1, tx / spanX));
  const ny = Math.max(0, Math.min(1, tz / SECTION_M));
  return { x: (nx - 0.5) * FIELD_W, z: (ny - 0.5) * FIELD_D };
}

// ---- typed coordinates --------------------------------------------------------

/** The game's own coordinate read for a scene point: TRUE
 *  beachhead meters east / north of the front's south-west corner
 *  (normToTrueM's grid — the disc's rim and the course read speak
 *  the same numbers). The nav panel shows these beside every mark
 *  and takes them typed at the coords door. */
export function sceneToTrueCoords(
  at: { x: number; z: number },
  sectorCount: number,
): { east: number; north: number } {
  const n = sceneToNorm(at.x, at.z);
  const t = normToTrueM(n.nx, n.ny, sectorCount);
  return { east: Math.round(t.x), north: Math.round(t.z) };
}

/** Typed true-meter coords back to a scene point, clamped to the
 *  ground the beachhead honestly spans. Null on junk input. */
export function trueCoordsToScene(
  east: unknown,
  north: unknown,
  sectorCount: number,
): { x: number; z: number } | null {
  const e = typeof east === "number" ? east : Number(east);
  const n = typeof north === "number" ? north : Number(north);
  if (!Number.isFinite(e) || !Number.isFinite(n)) return null;
  const spanX = Math.max(1, sectorCount) * SECTION_M;
  const nx = Math.max(0, Math.min(1, e / spanX));
  const ny = Math.max(0, Math.min(1, n / SECTION_M));
  return { x: (nx - 0.5) * FIELD_W, z: (ny - 0.5) * FIELD_D };
}
