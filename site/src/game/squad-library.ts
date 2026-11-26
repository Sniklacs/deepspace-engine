// ============================================================================
// THE SQUAD LIBRARY (Hans, Nov 24 2026): a squad is its own saved thing
// in the player's keeping — built once in the Formation Room, saved,
// duplicated (with its rename at the duplication), tweaked, and placed
// into formations. Saved work stays done: no re-deriving, no
// re-entering. The library is a BOOK in the waypoint book's posture —
// pure verbs over a plain record, sanitized on every write, synced
// whole through one server verb (api.ts squadLibrarySyncFn).
//
// A saved squad carries the full built detail of Hans's squad record:
// composition (kind + count + stand role) and the flow's yield —
// category, name, picked duties, custom lists (formations.ts).
// ============================================================================

import type { TroopType } from "./war/troops";
import type { ManeuverVector } from "./war/war-types";
import {
  DUTY_ACTIONS,
  type DutyActionId,
  type DutyKinds,
  type SquadCategoryId,
  type SquadCustomList,
} from "./formations";

export interface SavedSquad {
  id: string;
  /** The squad's name — always stands (a save with no name takes the
   *  distinct auto-name; duplicates are numbered, never twins). */
  name: string;
  type: TroopType;
  count: number;
  role: ManeuverVector;
  category?: SquadCategoryId;
  duties: DutyActionId[];
  /** The troop-kind objects of the target/pressure duties — a saved
   *  squad carries its designed commands whole ("Target Wardens"
   *  rides into the library with the squad, formations.ts dutyKinds). */
  dutyKinds?: DutyKinds;
  customLists: SquadCustomList[];
  savedAt: number;
}

export const SQUAD_LIBRARY_CAP = 24;

const LIBRARY_TYPES: TroopType[] = ["bulwark", "reaver", "longeye", "thunder", "warden"];
const LIBRARY_ROLES: ManeuverVector[] = ["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"];

function cleanActions(raw: unknown): DutyActionId[] {
  const out: DutyActionId[] = [];
  if (Array.isArray(raw)) {
    for (const a of raw) {
      if (DUTY_ACTIONS.some((x) => x.id === a) && !out.includes(a as DutyActionId)) out.push(a as DutyActionId);
      if (out.length >= 8) break;
    }
  }
  return out;
}

/** Heal a saved squad's duty kinds the way the plan sanitizer heals
 *  a group's (formations.ts): real troop types only, kinds pruned to
 *  the duties that stand, and an object duty whose kind does not
 *  stand is struck from the duties it rode in with. Mutates the
 *  duties array it is handed (the caller's fresh copy). */
function cleanDutyKinds(raw: unknown, duties: DutyActionId[]): DutyKinds | undefined {
  const kinds: DutyKinds = {};
  if (raw && typeof raw === "object") {
    for (const verb of ["target", "pressure"] as const) {
      const k = (raw as Record<string, unknown>)[verb];
      if (typeof k === "string" && LIBRARY_TYPES.includes(k as TroopType)) kinds[verb] = k as TroopType;
    }
  }
  for (const verb of ["target", "pressure"] as const) {
    const i = duties.indexOf(verb);
    if (i >= 0 && !kinds[verb]) duties.splice(i, 1);
    if (!duties.includes(verb)) delete kinds[verb];
  }
  return kinds.target || kinds.pressure ? kinds : undefined;
}

function cleanLists(raw: unknown): SquadCustomList[] {
  const out: SquadCustomList[] = [];
  if (Array.isArray(raw)) {
    for (const l of raw) {
      const lr = l as Partial<SquadCustomList> | null;
      if (!lr || typeof lr !== "object" || typeof lr.name !== "string" || !lr.name.trim()) continue;
      const actions = cleanActions(lr.actions);
      if (actions.length) out.push({ name: lr.name.trim().slice(0, 24), actions });
      if (out.length >= 4) break;
    }
  }
  return out;
}

/** The next distinct name for `base` among the library: the base
 *  itself if free, else base + the next free number — the waypoint
 *  book's auto-name discipline (never nameless, never a twin). */
export function distinctLibraryName(library: readonly SavedSquad[], base: string, exceptId?: string): string {
  const clean = (base || "").trim().slice(0, 32) || "Squad";
  const taken = new Set(library.filter((s) => s.id !== exceptId).map((s) => s.name));
  if (!taken.has(clean)) return clean;
  let n = 2;
  while (taken.has(`${clean} ${n}`)) n += 1;
  return `${clean} ${n}`;
}

/** Clamp a raw library (client-supplied) into a storable one. Pure. */
export function sanitizeSquadLibrary(raw: unknown): SavedSquad[] {
  const out: SavedSquad[] = [];
  if (!Array.isArray(raw)) return out;
  for (const s of raw.slice(0, SQUAD_LIBRARY_CAP)) {
    const r = s as Partial<SavedSquad> | null;
    if (!r || typeof r !== "object") continue;
    if (!LIBRARY_TYPES.includes(r.type as TroopType)) continue;
    if (!LIBRARY_ROLES.includes(r.role as ManeuverVector)) continue;
    const name = typeof r.name === "string" ? r.name.trim().slice(0, 32) : "";
    if (!name) continue;
    const duties = cleanActions(r.duties);
    const dutyKinds = cleanDutyKinds(r.dutyKinds, duties);
    out.push({
      id: typeof r.id === "string" && r.id ? r.id.slice(0, 40) : `squad-${out.length + 1}`,
      name: distinctLibraryName(out, name),
      type: r.type as TroopType,
      count: Math.max(1, Math.min(99, Math.trunc(Number(r.count) || 1))),
      role: r.role as ManeuverVector,
      ...(r.category === "reserve" ? { category: "reserve" as SquadCategoryId } : {}),
      duties,
      ...(dutyKinds ? { dutyKinds } : {}),
      customLists: cleanLists(r.customLists),
      savedAt: Math.max(0, Math.trunc(Number(r.savedAt) || 0)),
    });
  }
  return out;
}

/** Save (or re-save) a squad into the library. A re-save under the
 *  same id replaces in place; a new squad appends. The name is made
 *  distinct against the rest of the library. Pure. */
export function saveSquadToLibrary(library: readonly SavedSquad[], squad: SavedSquad): SavedSquad[] {
  const clean = sanitizeSquadLibrary([squad])[0];
  if (!clean) return [...library];
  const rest = library.filter((s) => s.id !== clean.id);
  const named = { ...clean, name: distinctLibraryName(rest, clean.name, clean.id) };
  const idx = library.findIndex((s) => s.id === clean.id);
  if (idx >= 0) {
    const next = [...library];
    next[idx] = named;
    return next;
  }
  return [...rest, named].slice(0, SQUAD_LIBRARY_CAP);
}

/** Duplicate a saved squad under a NEW name (the rename happens at
 *  the duplication — Hans's flow). The copy is a new record with a
 *  new id; the original is untouched. Pure. */
export function duplicateSavedSquad(
  library: readonly SavedSquad[],
  id: string,
  newName: string,
  newId: string,
  now: number,
): SavedSquad[] {
  const src = library.find((s) => s.id === id);
  if (!src) return [...library];
  const copy: SavedSquad = {
    ...src,
    id: newId,
    name: distinctLibraryName(library, newName || `${src.name} copy`),
    duties: [...src.duties],
    customLists: src.customLists.map((l) => ({ ...l, actions: [...l.actions] })),
    savedAt: now,
  };
  return [...library, copy].slice(0, SQUAD_LIBRARY_CAP);
}

/** Strike a squad from the library (the Undo pairing for saving). Pure. */
export function removeSavedSquad(library: readonly SavedSquad[], id: string): SavedSquad[] {
  return library.filter((s) => s.id !== id);
}
