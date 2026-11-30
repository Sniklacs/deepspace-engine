// ============================================================================
// SQUAD PRESETS — squads WITH their modules, saved (owner, Nov 26
// 2026: the preset family extends to squads — a standing squad saves
// WITH the module fitted to it, as one pickable preset).
//
// THE SHAPE (the preset family's law, written once in
// vehicle-loadouts.ts and mirrored here — the checkpoint's
// convergence note): a named entry in an account book; a PAPER
// payload (kinds, counts, lines — never unique instances); an apply
// pre-flighted WHOLE against what the player holds, refusing with
// NEED / HAVE / SHORT and nothing moved; one discipline
// (PRESET_NAME_MAX / PRESET_CAP imported from vehicle-loadouts.ts,
// rename, sanitizer).
//
// THE PAYLOAD: one standing squad's composition (its picks) plus its
// module's LINES and remnant flag. The module is a unique INSTANCE
// (modifiers.ts ModifierPart) — a preset cannot hold the piece, so
// it records what the piece CARRIES. Apply finds a LOOSE part in
// cargo carrying exactly those lines (remnant matching remnant — a
// remnant bends at half strength; it is not the same paper) and
// fits it through fitModifierPart, whose own swap returns the
// host's standing part to cargo. A preset recorded with no module
// stamps the squad bare: apply unfit whatever stands there.
//
// THE BOOK'S HOME: a new account record beside state.squads
// (state.squadPresets) on the ensure/sanitize pattern — never
// inside the SquadBook itself, whose five entries are the standing
// squads, not a library.
//
// APPLY'S JUDGES, in order, all before anything moves:
//   1. the composition, validated JOINTLY against the real roster
//      with the preset stamped onto the target vector (validateBook
//      — the standing squads' own judge: no soldier rides two
//      buses, the field cap holds);
//   2. the module: a loose part carrying the recorded lines must
//      exist, and every line must accept a squad host.
// Only then: the composition lands through setSquadPicksInBook and
// the part through fitModifierPart — both deterministic over the
// pre-flighted inputs, so a passed pre-flight cannot half-land.
// ============================================================================

import type { GameState } from "../types";
import type { ManeuverVector } from "./war-types";
import type { DeploymentPick } from "./deploy-loadout";
import type { TroopRoster } from "./troops";
import {
  setSquadPicksInBook,
  squadOf,
  validateBook,
  type SquadBook,
} from "./squads";
import {
  fitModifierPart,
  looseParts,
  modifierDef,
  partFittedOn,
  unfitModifierPart,
  type ModifierHostRef,
} from "../modifiers";
import { PRESET_CAP, PRESET_NAME_MAX, type LedgerLine } from "../vehicle-loadouts";

/** The module half of a preset — paper only: the lines a part
 *  carries, and whether it was a remnant. Never a part id. */
export interface SquadPresetModule {
  lines: string[];
  remnant: boolean;
}

/** One saved squad: a composition plus its module's paper. */
export interface SquadPreset {
  picks: DeploymentPick[];
  module: SquadPresetModule | null;
}

export interface SquadPresetBook {
  presets: Record<string, SquadPreset>;
}

export type SquadPresetResult =
  | { ok: true; note?: string }
  | { ok: false; error: string; ledger?: LedgerLine[] };

const hostOf = (vector: ManeuverVector): ModifierHostRef => ({ kind: "squad", ref: vector });

// ---- the book: get-or-create, sanitized --------------------------------------

function cleanPicks(raw: unknown): DeploymentPick[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (p): p is DeploymentPick =>
        !!p && typeof p === "object" &&
        typeof (p as DeploymentPick).type === "string" &&
        typeof (p as DeploymentPick).count === "number",
    )
    .map((p) => ({
      type: p.type,
      tier: (p.tier ?? 1) as DeploymentPick["tier"],
      count: Math.max(0, Math.trunc(p.count)),
      ...(typeof p.rank === "number" ? { rank: p.rank } : {}),
    }))
    .filter((p) => p.count > 0);
}

function cleanModule(raw: unknown): SquadPresetModule | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as { lines?: unknown; remnant?: unknown };
  if (!Array.isArray(m.lines)) return null;
  const lines = m.lines.filter((id): id is string => typeof id === "string" && modifierDef(id) !== null);
  if (lines.length === 0 || lines.length > 2) return null;
  if (new Set(lines).size !== lines.length) return null;
  return { lines, remnant: m.remnant === true };
}

/** Normalize any stored value into a well-formed book (migration-
 *  safe: over-long names dropped, the book trimmed to its cap,
 *  unknown lines shed — the vehicle sanitizer's discipline). Pure. */
export function sanitizeSquadPresetBook(raw: unknown): SquadPresetBook {
  const book: SquadPresetBook = { presets: {} };
  if (!raw || typeof raw !== "object") return book;
  const rec = (raw as { presets?: unknown }).presets;
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return book;
  for (const [name, payload] of Object.entries(rec as Record<string, unknown>)) {
    if (Object.keys(book.presets).length >= PRESET_CAP) break;
    const clean = name.trim();
    if (!clean || clean.length > PRESET_NAME_MAX) continue;
    if (!payload || typeof payload !== "object") continue;
    const p = payload as { picks?: unknown; module?: unknown };
    book.presets[clean] = { picks: cleanPicks(p.picks), module: cleanModule(p.module) };
  }
  return book;
}

type PresetHolder = { squadPresets?: SquadPresetBook };

/** The colony's squad preset book — get-or-create, sanitized (the
 *  ensureSquads posture, on the sibling record). */
export function ensureSquadPresets(state: GameState): SquadPresetBook {
  const holder = state as unknown as PresetHolder;
  holder.squadPresets = sanitizeSquadPresetBook(holder.squadPresets);
  return holder.squadPresets;
}

// ---- save / delete / rename ----------------------------------------------------

/** SAVE A SQUAD PRESET: snapshot one standing squad — its picks and
 *  its fitted part's lines — under a name. The part itself never
 *  enters the book (the instance law). */
export function saveSquadPreset(
  state: GameState,
  book: SquadBook,
  vector: ManeuverVector,
  name: string,
): SquadPresetResult {
  const clean = name.trim();
  if (!clean) return { ok: false, error: "Name the preset first." };
  if (clean.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  const presets = ensureSquadPresets(state);
  if (!presets.presets[clean] && Object.keys(presets.presets).length >= PRESET_CAP) {
    return { ok: false, error: `The book holds ${PRESET_CAP} presets — strike one to save another.` };
  }
  const squad = squadOf(book, vector);
  const part = partFittedOn(state, hostOf(vector));
  presets.presets[clean] = {
    picks: squad.picks.map((p) => ({ ...p })),
    module: part ? { lines: [...part.lines], remnant: part.remnant === true } : null,
  };
  return { ok: true, note: `Preset “${clean}” saved.` };
}

export function deleteSquadPreset(state: GameState, name: string): SquadPresetResult {
  const presets = ensureSquadPresets(state);
  const clean = name.trim();
  if (!presets.presets[clean]) return { ok: false, error: `No preset named “${clean}”.` };
  delete presets.presets[clean];
  return { ok: true, note: `Preset “${clean}” struck.` };
}

export function renameSquadPreset(state: GameState, name: string, to: string): SquadPresetResult {
  const presets = ensureSquadPresets(state);
  const from = name.trim();
  const dest = to.trim();
  if (!presets.presets[from]) return { ok: false, error: `No preset named “${from}”.` };
  if (!dest) return { ok: false, error: "Name the preset first." };
  if (dest.length > PRESET_NAME_MAX) {
    return { ok: false, error: `Preset names run to ${PRESET_NAME_MAX} characters.` };
  }
  if (dest === from) return { ok: true, note: "Standing name kept." };
  if (presets.presets[dest]) return { ok: false, error: `A preset named “${dest}” already stands.` };
  // Rebuild in place so the book's order stands (the vehicle law).
  const next: Record<string, SquadPreset> = {};
  for (const [k, v] of Object.entries(presets.presets)) next[k === from ? dest : k] = v;
  presets.presets = next;
  return { ok: true, note: `Preset “${from}” is “${dest}” now.` };
}

// ---- apply ----------------------------------------------------------------------

function ledgerLine(label: string, need: number, have: number): LedgerLine {
  return { label, need, have, short: Math.max(0, need - have) };
}

/** The plain name of a module's paper, for ledgers and refusals:
 *  its lines' own names, "remnant" marked (it bends at half). */
export function squadPresetModuleLabel(module: SquadPresetModule): string {
  const names = module.lines.map((id) => modifierDef(id)?.name ?? id).join(" + ");
  return module.remnant ? `${names} (remnant)` : names;
}

function sameLines(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((id, i) => id === sb[i]);
}

/** APPLY A SQUAD PRESET onto a vector, whole or not at all. Returns
 *  the new SquadBook on success (the caller persists it, the
 *  renameSquad posture); on refusal nothing has moved — neither
 *  the book nor any part. */
export function applySquadPreset(
  state: GameState,
  book: SquadBook,
  vector: ManeuverVector,
  name: string,
  roster: TroopRoster,
): SquadPresetResult & { book?: SquadBook } {
  const presets = ensureSquadPresets(state);
  const clean = name.trim();
  const preset = presets.presets[clean];
  if (!preset) return { ok: false, error: `No preset named “${clean}”.` };

  // Pre-flight 1 — the composition, judged jointly with the preset
  // stamped onto the target (the other squads' standing picks
  // count: no soldier rides two buses).
  const candidate: SquadBook = {
    squads: book.squads.map((s) => (s.vector === vector ? { ...s, picks: preset.picks.map((p) => ({ ...p })) } : s)),
  };
  const errors = validateBook(candidate, roster);
  if (errors.length > 0) return { ok: false, error: errors[0] };

  // Pre-flight 2 — the module: a loose part carrying the recorded
  // lines (remnant for remnant), every line squad-fitting.
  let partId: string | null = null;
  if (preset.module) {
    for (const id of preset.module.lines) {
      const def = modifierDef(id);
      if (!def) return { ok: false, error: `That preset carries a line nobody knows (“${id}”).` };
      if (!def.hosts.includes("squad")) {
        return { ok: false, error: `${def.name} does not fit a squad — the preset's module can't ride this host.` };
      }
    }
    const match = looseParts(state).find(
      (p) => sameLines(p.lines, preset.module!.lines) && (p.remnant === true) === preset.module!.remnant,
    );
    if (!match) {
      const label = `A loose part carrying ${squadPresetModuleLabel(preset.module)}`;
      return { ok: false, error: `No loose part in cargo carries that module — nothing moved.`, ledger: [ledgerLine(label, 1, 0)] };
    }
    partId = match.id;
  }

  // Land it: composition through the standing door (it re-validates
  // the same inputs — a passed pre-flight lands), then the module.
  const landed = setSquadPicksInBook(book, vector, preset.picks.map((p) => ({ ...p })), roster);
  if (!landed.ok) return { ok: false, error: landed.error };
  if (partId) {
    const fit = fitModifierPart(state, partId, hostOf(vector));
    if (!fit.ok) return { ok: false, error: fit.error };
  } else if (partFittedOn(state, hostOf(vector))) {
    // A bare preset stamps the squad bare: the standing part
    // returns to cargo (the whole-swap law).
    const un = unfitModifierPart(state, hostOf(vector));
    if (!un.ok) return { ok: false, error: un.error };
  }
  return { ok: true, book: landed.book, note: `Preset “${clean}” stamped.` };
}

// ---- the one change door ---------------------------------------------------------

export type SquadPresetChange =
  | { type: "save-preset"; vector: ManeuverVector; name: string }
  | { type: "apply-preset"; vector: ManeuverVector; name: string }
  | { type: "delete-preset"; name: string }
  | { type: "rename-preset"; name: string; to: string };

/** The family's one door for the squad book (applyVehicleFit's
 *  posture): the caller persists `book` when one comes back — only
 *  an apply moves the standing squads. */
export function applySquadPresetChange(
  state: GameState,
  book: SquadBook,
  change: SquadPresetChange,
  roster: TroopRoster,
): SquadPresetResult & { book?: SquadBook } {
  switch (change.type) {
    case "save-preset": return saveSquadPreset(state, book, change.vector, change.name);
    case "apply-preset": return applySquadPreset(state, book, change.vector, change.name, roster);
    case "delete-preset": return deleteSquadPreset(state, change.name);
    case "rename-preset": return renameSquadPreset(state, change.name, change.to);
  }
}
