// ============================================================================
// WRECK LEDGER — the world's salvage truth (owner, Nov 21 2026).
//
// Wrecks and battlefield gear are WORLD objects: a scuttled ship
// stands where she fell for ANY salvager to work, and a field's
// dead keep their gear for any ship flying it low. This module is
// their world file — persisted by store.ts (loadWorldWrecks /
// transactWorldWrecks: Postgres singleton + fs fallback, the
// wormhole-ledger pattern line for line).
//
// THE CLOCK (the owner's persistence law): a wreck and a field
// live 48 HOURS from the fall (server UTC), then clear — lazy
// settle on read/transact, like the wormhole's clock. A cleared
// record is GONE: no ghost salvage, ever. The settle lives here
// (settleWorldWrecks) so every door reads the same truth.
// ============================================================================

import {
  saneSalvageItem,
  salvageExpired,
  type FieldGearRecord,
  type WreckRecord,
} from "./salvage";

/** The world's whole salvage file — one versioned document per
 *  world (a deployment IS one world, world-config.ts). */
export interface WorldWrecksFile {
  version: 1;
  wrecks: WreckRecord[];
  fields: FieldGearRecord[];
}

export function emptyWorldWrecks(): WorldWrecksFile {
  return { version: 1, wrecks: [], fields: [] };
}

// ---- sanitize (tolerant: anything untrue reads as absent) ---------------------

function saneNum(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function saneItems(raw: unknown): WreckRecord["items"] {
  if (!Array.isArray(raw)) return [];
  const out: WreckRecord["items"] = [];
  for (const r of raw) {
    const item = saneSalvageItem(r);
    if (item) out.push(item);
  }
  return out;
}

function sanitizeWreck(raw: unknown): WreckRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id) return null;
  if (!Number.isFinite(o.x as number) || !Number.isFinite(o.z as number)) return null;
  if (o.frame !== "planet" && o.frame !== "belt" && o.frame !== "pocket") return null;
  return {
    id: o.id,
    shipName: typeof o.shipName === "string" && o.shipName ? o.shipName : "A lost ship",
    cls: typeof o.cls === "string" && o.cls ? o.cls : "scout",
    chorus: o.chorus === true,
    ownerId: typeof o.ownerId === "string" ? o.ownerId : null,
    frame: o.frame,
    beltIndex:
      o.frame === "belt"
        ? Math.max(0, Math.min(2, Math.floor(saneNum(o.beltIndex))))
        : null,
    x: o.x as number,
    z: o.z as number,
    bornAt: saneNum(o.bornAt),
    items: saneItems(o.items),
    destroyedCount: Math.max(0, Math.floor(saneNum(o.destroyedCount))),
  };
}

function sanitizeField(raw: unknown): FieldGearRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id) return null;
  if (typeof o.groundId !== "string" || !o.groundId) return null;
  if (!Number.isFinite(o.x as number) || !Number.isFinite(o.z as number)) return null;
  return {
    id: o.id,
    groundId: o.groundId,
    label: typeof o.label === "string" && o.label ? o.label : "Fallen gear",
    x: o.x as number,
    z: o.z as number,
    bornAt: saneNum(o.bornAt),
    items: saneItems(o.items),
    destroyedCount: Math.max(0, Math.floor(saneNum(o.destroyedCount))),
  };
}

export function normalizeWorldWrecks(
  raw: Partial<WorldWrecksFile> | null | undefined,
): WorldWrecksFile {
  const file = emptyWorldWrecks();
  if (!raw || typeof raw !== "object") return file;
  if (Array.isArray(raw.wrecks)) {
    for (const r of raw.wrecks) {
      const w = sanitizeWreck(r);
      if (w) file.wrecks.push(w);
    }
  }
  if (Array.isArray(raw.fields)) {
    for (const r of raw.fields) {
      const f = sanitizeField(r);
      if (f) file.fields.push(f);
    }
  }
  return file;
}

/** THE LAZY SETTLE (the 48-hour law): records past their life are
 *  dropped, and a wreck/field worked to nothing is dropped too —
 *  what remains is exactly what can still be salvaged. Runs on
 *  every load and inside every transact, so no door can ever read
 *  a ghost. Returns how many records cleared (for the caller's
 *  honesty lines, never shown as a timer). */
export function settleWorldWrecks(file: WorldWrecksFile, now: number): number {
  const before = file.wrecks.length + file.fields.length;
  file.wrecks = file.wrecks.filter(
    (w) => !salvageExpired(w.bornAt, now) && w.items.length > 0,
  );
  file.fields = file.fields.filter(
    (f) => !salvageExpired(f.bornAt, now) && f.items.length > 0,
  );
  return before - (file.wrecks.length + file.fields.length);
}
