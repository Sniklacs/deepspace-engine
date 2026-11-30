// command-book.ts — THE PERSONAL COMMAND BOOK (owner, Nov 11 2026:
// the Dialect Law). "Voice commands only work if players can make them
// CUSTOM — otherwise nobody practices them and they don't work."
//
// WHY THIS EXISTS, in the owner's words: different dialects break a
// fixed ear. The old phones had it right — you recorded your voice
// FIRST, so the phone knew what it was listening for. Enrollment is
// that recording: the player speaks a phrase of HIS choosing for a real
// order; the game stores the phrase AS THE RECOGNIZER HEARD HIM SAY IT
// (the ASR transcript), on HIS side, like the translations — a personal
// memory, per device. Matching then compares the player to himself:
// his dialect is his key, not his error.
//
// SHAPE OF THE LAW
//   · Personal phrases are checked BEFORE the standard parser; a
//     personal hit wins. The standard commands are the seed/floor.
//   · An entry maps one spoken phrase to one REAL order template from
//     the parser's own order set (voice-command.ts VoiceOrder kinds) —
//     the book invents no orders; dispatch rides the same doors.
//   · A phrase that already stands in the book (normalized-equal) is
//     REFUSED at enrollment with a plain reason — one phrase, one
//     meaning, never a silent shadow.
//   · Squad NAMES live in ONE truth — the standing SquadBook
//     (game/war/squads.ts, server save), edited through the rename
//     door. This book keeps only the player's SPOKEN ALIAS per squad
//     vector: the phrase his recognizer hears when he says the name,
//     enrolled the same way, offered to the parser as an extra alias
//     for that squad so "Dream Squad, return fire" lands in his voice.
//
// STORAGE: one guarded localStorage record, `dse.commandbook.v1` —
// device-shaped like the tutorial progress blob and the graphics
// record, NOT the account: a player's phone and tablet carry their own
// ears. SSR-safe: every read on the server returns the empty book.

import {
  normalizeVoiceText,
  parseVoiceCommand,
  type VoiceOrder,
  type VoiceParse,
  type VoiceSquadRef,
} from "./voice-command";
import { squadIdForVector, SQUAD_VECTORS } from "./squads";
import type { ManeuverVector } from "./war-types";
import { translate } from "../i18n/translate";

export const COMMAND_BOOK_KEY = "dse.commandbook.v1";

/** The real order families a personal phrase can stand for — the
 *  parser's own order set, minus the helm (the helm answers to its own
 *  canonical phrases) and minus siegeUnavailable (not an order). */
export type PersonalOrderKind =
  | "move"
  | "fallback"
  | "hold"
  | "cover"
  | "fireFree"
  | "returnFire"
  | "follow"
  | "advanceFire"
  | "charge";

/** One enrolled command: his phrase, one real order template. */
export interface PersonalCommand {
  id: string;
  /** The phrase as the recognizer heard him say it (or as he typed it
   *  at the fallback door) — shown back to him verbatim. */
  phrase: string;
  kind: PersonalOrderKind;
  /** MOVE templates: direction + distance (defaults ride the parser's). */
  dir?: "north" | "south" | "east" | "west";
  paces?: number;
  /** COVER templates: the covered squad's vector. */
  coverVector?: ManeuverVector;
  /** Who the order addresses: one squad (by vector), every squad, or
   *  whichever squad is selected when the phrase is spoken. */
  addressee: "all" | "selected" | ManeuverVector;
}

export interface CommandBook {
  v: 1;
  commands: PersonalCommand[];
  /** Spoken alias per squad vector — the phrase his recognizer hears
   *  when he says that squad's name. Ear data only; the NAME itself
   *  lives in the SquadBook (single truth). */
  squadAliases: Partial<Record<ManeuverVector, string>>;
}

export function emptyCommandBook(): CommandBook {
  return { v: 1, commands: [], squadAliases: {} };
}

export function normalizePhrase(raw: string): string {
  return normalizeVoiceText(raw ?? "");
}

function isVector(x: unknown): x is ManeuverVector {
  return typeof x === "string" && (SQUAD_VECTORS as readonly string[]).includes(x);
}

const PERSONAL_KINDS: readonly string[] = [
  "move", "fallback", "hold", "cover", "fireFree", "returnFire", "follow", "advanceFire", "charge",
];

export function sanitizeCommandBook(raw: unknown): CommandBook {
  const book = emptyCommandBook();
  if (!raw || typeof raw !== "object") return book;
  const r = raw as { commands?: unknown; squadAliases?: unknown };
  if (Array.isArray(r.commands)) {
    const seenIds = new Set<string>();
    for (const entry of r.commands) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Partial<PersonalCommand>;
      if (typeof e.id !== "string" || !e.id || seenIds.has(e.id)) continue;
      if (typeof e.phrase !== "string" || normalizePhrase(e.phrase).length === 0) continue;
      if (typeof e.kind !== "string" || !PERSONAL_KINDS.includes(e.kind)) continue;
      const addressee: PersonalCommand["addressee"] =
        e.addressee === "all" || e.addressee === "selected"
          ? e.addressee
          : isVector(e.addressee)
            ? e.addressee
            : "selected";
      seenIds.add(e.id);
      book.commands.push({
        id: e.id,
        phrase: e.phrase,
        kind: e.kind as PersonalOrderKind,
        ...(e.dir === "north" || e.dir === "south" || e.dir === "east" || e.dir === "west" ? { dir: e.dir } : {}),
        ...(typeof e.paces === "number" && Number.isFinite(e.paces) && e.paces > 0 ? { paces: Math.trunc(e.paces) } : {}),
        ...(isVector(e.coverVector) ? { coverVector: e.coverVector } : {}),
        addressee,
      });
    }
  }
  if (r.squadAliases && typeof r.squadAliases === "object") {
    for (const [k, v] of Object.entries(r.squadAliases as Record<string, unknown>)) {
      if (isVector(k) && typeof v === "string" && normalizePhrase(v).length > 0) {
        book.squadAliases[k] = v;
      }
    }
  }
  return book;
}

export function encodeCommandBook(book: CommandBook): string {
  return JSON.stringify(book);
}

export function decodeCommandBook(raw: string | null | undefined): CommandBook {
  if (!raw) return emptyCommandBook();
  try {
    return sanitizeCommandBook(JSON.parse(raw));
  } catch {
    return emptyCommandBook();
  }
}

export function loadCommandBook(): CommandBook {
  try {
    return decodeCommandBook(window.localStorage.getItem(COMMAND_BOOK_KEY));
  } catch {
    return emptyCommandBook();
  }
}

export function saveCommandBook(book: CommandBook): void {
  try {
    window.localStorage.setItem(COMMAND_BOOK_KEY, encodeCommandBook(book));
    // Readers (the Commands window) refresh on the write.
    window.dispatchEvent(new Event(COMMAND_BOOK_EVENT));
  } catch {
    /* storage is a courtesy, never a gate */
  }
}

/** Fired on window whenever the book is saved on this device. */
export const COMMAND_BOOK_EVENT = "dse:commandbook";

// ---------------------------------------------------------------------------
// ENROLLMENT — the recording. One phrase, one meaning: a normalized
// phrase that already stands in the book is refused, with the standing
// entry named, so the player can delete it first if he means to move it.
// ---------------------------------------------------------------------------

export type EnrollResult =
  | { ok: true; book: CommandBook; entry: PersonalCommand | null }
  | { ok: false; reason: string };

let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `pc-${Date.now().toString(36)}-${idCounter}`;
}

export function enrollCommand(
  book: CommandBook,
  draft: Omit<PersonalCommand, "id">,
): EnrollResult {
  const norm = normalizePhrase(draft.phrase);
  if (norm.length === 0) return { ok: false, reason: "I didn't catch a phrase — say it again, or type it." };
  const clash = book.commands.find((c) => normalizePhrase(c.phrase) === norm);
  if (clash) {
    return {
      ok: false,
      reason: `That phrase already stands for another order (“${clash.phrase}”). Delete that one first, or pick different words.`,
    };
  }
  if (draft.kind === "cover" && !draft.coverVector) {
    return { ok: false, reason: "A cover order needs its second squad — pick who is covered." };
  }
  const entry: PersonalCommand = { ...draft, id: nextId(), phrase: draft.phrase.trim() };
  return { ok: true, book: { ...book, commands: [...book.commands, entry] }, entry };
}

export function deleteCommand(book: CommandBook, id: string): CommandBook {
  return { ...book, commands: book.commands.filter((c) => c.id !== id) };
}

/** Enroll (or clear, with an empty phrase) the spoken alias for one
 *  squad vector. An alias that another squad already answers to is
 *  refused — the ear must never guess between two squads. */
export function enrollSquadAlias(
  book: CommandBook,
  vector: ManeuverVector,
  spoken: string,
): EnrollResult {
  const norm = normalizePhrase(spoken);
  if (norm.length === 0) {
    const squadAliases = { ...book.squadAliases };
    delete squadAliases[vector];
    return { ok: true, book: { ...book, squadAliases }, entry: null };
  }
  for (const [v, alias] of Object.entries(book.squadAliases)) {
    if (v !== vector && alias && normalizePhrase(alias) === norm) {
      return { ok: false, reason: "Another squad already answers to that name when you say it. Pick a different spoken name for this one." };
    }
  }
  return {
    ok: true,
    book: { ...book, squadAliases: { ...book.squadAliases, [vector]: spoken.trim() } },
    entry: null,
  };
}

// ---------------------------------------------------------------------------
// THE EAR — personal first. parseCommandLine is the ONE door the battle
// surfaces speak through: (1) the Commands/Help meta-phrase, (2) an
// exact personal-phrase hit, (3) enrolled squad aliases rewritten onto
// the roster's real names, then the standard parser judges the line
// with every fail-closed guard it has always had.
// ---------------------------------------------------------------------------

/** Build the VoiceOrder(s) one personal template stands for, against
 *  the live roster. Null when the addressed squad isn't on the field —
 *  an order with nobody to give it to is not heard, never guessed. */
export function personalOrders(
  entry: PersonalCommand,
  squads: VoiceSquadRef[],
): VoiceOrder[] | null {
  const byId = new Map(squads.map((s) => [s.id, s]));
  const targets: VoiceSquadRef[] = [];
  if (entry.addressee === "all") {
    // A collective COVER has no single target — refused like the
    // standard parser refuses it.
    if (entry.kind === "cover") return null;
    targets.push(...squads);
  } else if (entry.addressee === "selected") {
    return null; // selected is resolved by the caller, who knows the helm
  } else {
    const s = byId.get(squadIdForVector(entry.addressee));
    if (!s) return null;
    targets.push(s);
  }
  if (targets.length === 0) return null;
  const orders: VoiceOrder[] = [];
  for (const s of targets) {
    const base = { squadId: s.id, squadName: s.name };
    switch (entry.kind) {
      case "move":
        orders.push({ kind: "move", ...base, dir: entry.dir ?? "north", paces: entry.paces ?? 20 });
        break;
      case "fallback":
        orders.push({ kind: "fallback", ...base, paces: entry.paces ?? 20 });
        break;
      case "hold":
        orders.push({ kind: "hold", ...base });
        break;
      case "fireFree":
        orders.push({ kind: "fireFree", ...base });
        break;
      case "returnFire":
        orders.push({ kind: "returnFire", ...base });
        break;
      case "follow":
        orders.push({ kind: "follow", ...base });
        break;
      case "advanceFire":
        orders.push({ kind: "advanceFire", ...base });
        break;
      case "charge":
        orders.push({ kind: "charge", ...base });
        break;
      case "cover": {
        if (!entry.coverVector) return null;
        const t = byId.get(squadIdForVector(entry.coverVector));
        if (!t || t.id === s.id) return null;
        orders.push({ kind: "cover", ...base, targetId: t.id, targetName: t.name });
        break;
      }
    }
  }
  return orders;
}

/** The match the Test-it door shows: which entry a spoken line hits,
 *  before the player trusts it with troops. */
export function matchPersonalCommand(
  book: CommandBook,
  rawText: string,
): PersonalCommand | null {
  const norm = normalizePhrase(rawText);
  if (!norm) return null;
  return book.commands.find((c) => normalizePhrase(c.phrase) === norm) ?? null;
}

/** Rewrite enrolled squad aliases in a line onto the roster's real
 *  names, longest alias first, so the standard parser's own alias
 *  machinery resolves the squad. Returns the line unchanged when no
 *  alias stands in it. */
export function rewriteSquadAliases(
  book: CommandBook,
  rawText: string,
  squads: VoiceSquadRef[],
): string {
  const entries = Object.entries(book.squadAliases)
    .filter(([, a]) => a && normalizePhrase(a).length > 0)
    .map(([vector, alias]) => ({
      aliasNorm: normalizePhrase(alias as string),
      squad: squads.find((s) => s.id === squadIdForVector(vector as ManeuverVector)),
    }))
    .filter((e) => e.squad)
    .sort((a, b) => b.aliasNorm.length - a.aliasNorm.length);
  if (entries.length === 0) return rawText;
  let norm = ` ${normalizePhrase(rawText)} `;
  for (const e of entries) {
    const needle = ` ${e.aliasNorm} `;
    if (norm.includes(needle)) {
      norm = norm.replace(needle, ` ${normalizePhrase(e.squad!.name)} `);
    }
  }
  return norm.trim();
}

/** The meta-phrase: "commands" / "help" (and its catalogue spellings)
 *  opens the Commands window — it is not an order and never reaches the
 *  order judge. Judged on the normalized line, whole-line only. */
export function isCommandsPhrase(rawText: string, lang: string): boolean {
  const norm = normalizePhrase(rawText);
  if (!norm) return false;
  // The catalogue list is the one truth for spellings (voice.kw.commands).
  return commandsPhraseForms(lang).includes(norm);
}

export function commandsPhraseForms(lang: string): string[] {
  const raw = translate(lang, "voice.kw.commands");
  const fromCat = raw && raw !== "voice.kw.commands"
    ? raw.split("|").map((p) => normalizePhrase(p)).filter(Boolean)
    : [];
  const en = ["commands", "help", "command list", "show commands", "open commands"];
  return [...new Set([...fromCat, ...en])];
}

/** One promoted phrase of the COMMUNITY FLOOR (the shared comms
 *  pool, owner Nov 12 2026): structurally a personal entry the crowd
 *  enrolled. The pool module owns the shape's lifecycle; the door
 *  only needs it spendable through personalOrders. */
export type CommunityFloorEntry = Omit<PersonalCommand, "id">;

/** An exact floor hit, judged like a personal hit: the phrase alone. */
export function matchFloorCommand(
  floor: readonly CommunityFloorEntry[],
  rawText: string,
): CommunityFloorEntry | null {
  const norm = normalizePhrase(rawText);
  if (!norm) return null;
  return floor.find((c) => normalizePhrase(c.phrase) === norm) ?? null;
}

/**
 * THE ONE DOOR. Precedence is the pool law (owner, Nov 12 2026):
 * personal book > standard list > community floor.
 * (1) the Commands/Help meta-phrase, (2) an exact personal-phrase
 * hit, (3) enrolled squad aliases rewritten onto the roster's real
 * names, then the standard parser judges the line — and only when
 * the standard parser did NOT hear does (4) the community floor get
 * its chance: the crowd is pure addition where nothing deliberate
 * stands, and a shared phrase never overrides either deliberate
 * layer. `personal` / `community` in the result say which layer
 * heard, so the receipt can say so.
 */
export function parseCommandLine(
  rawText: string,
  lang: string,
  squads: VoiceSquadRef[],
  selectedSquadId: string | null,
  book: CommandBook,
  escortName?: string | null,
  floor?: readonly CommunityFloorEntry[],
): VoiceParse & { personal?: boolean; community?: boolean } {
  if (isCommandsPhrase(rawText, lang)) {
    return { heard: true, orders: [{ kind: "commands" }], heardText: normalizePhrase(rawText) };
  }
  const hit = matchPersonalCommand(book, rawText);
  if (hit) {
    if (hit.addressee === "selected") {
      const sel = selectedSquadId ? squads.find((s) => s.id === selectedSquadId) : null;
      if (sel) {
        const single: PersonalCommand = { ...hit, addressee: vectorOfSquadId(sel.id) ?? "selected" };
        const orders = personalOrders(single, squads);
        if (orders) return { heard: true, orders, personal: true, heardText: normalizePhrase(rawText) };
      }
      return { heard: false, orders: [], personal: true, heardText: normalizePhrase(rawText) };
    }
    const orders = personalOrders(hit, squads);
    if (orders) {
      return {
        heard: true,
        orders,
        personal: true,
        collective: hit.addressee === "all" ? true : undefined,
        heardText: normalizePhrase(rawText),
      };
    }
    return { heard: false, orders: [], personal: true, heardText: normalizePhrase(rawText) };
  }
  const rewritten = rewriteSquadAliases(book, rawText, squads);
  let standard = parseVoiceCommand(rewritten, lang, squads, selectedSquadId, escortName);
  if (!standard.heard && lang !== "en") {
    // CANONICAL-ENGLISH FALLBACK (owner, Nov 29 2026 — the one
    // translation engine): the matcher reads the active locale first,
    // canonical English as fallback, because the command core is one
    // language and every locale plugs in at the ear. A canonical
    // English order spoken under another locale's UI is retried in
    // English before the line is refused — the translation goes
    // through to the squads instead of dying at the seam.
    const canonical = parseVoiceCommand(rewritten, "en", squads, selectedSquadId, escortName);
    if (canonical.heard) standard = canonical;
  }
  if (standard.heard || !floor || floor.length === 0) return standard;
  // THE COMMUNITY FLOOR — last, by law. Same spending machinery as a
  // personal entry; `community` marks the layer on the receipt.
  const crowd = matchFloorCommand(floor, rawText);
  if (!crowd) return standard;
  const asEntry: PersonalCommand = { ...crowd, id: "community-floor" };
  if (asEntry.addressee === "selected") {
    const sel = selectedSquadId ? squads.find((s) => s.id === selectedSquadId) : null;
    if (sel) {
      const single: PersonalCommand = { ...asEntry, addressee: vectorOfSquadId(sel.id) ?? "selected" };
      const orders = personalOrders(single, squads);
      if (orders) return { heard: true, orders, community: true, heardText: normalizePhrase(rawText) };
    }
    return standard;
  }
  const orders = personalOrders(asEntry, squads);
  if (orders) {
    return {
      heard: true,
      orders,
      community: true,
      collective: asEntry.addressee === "all" ? true : undefined,
      heardText: normalizePhrase(rawText),
    };
  }
  return standard;
}

function vectorOfSquadId(id: string): ManeuverVector | null {
  return SQUAD_VECTORS.find((v) => squadIdForVector(v) === id) ?? null;
}
