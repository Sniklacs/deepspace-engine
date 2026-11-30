// command-pool.ts — THE SHARED COMMS POOL (owner, Nov 12 2026:
// "Make it so, put it in"). The game learns from everybody, for
// everybody: a player may SHARE the custom commands he enrolled — the
// WORDS and the order they stand for — so phrases that many players
// independently say for the same order are promoted into a COMMUNITY
// FLOOR under the standard list. A new player's ear arrives pre-taught
// by thousands of voices like his; enrollment then makes it his.
//
// THE LAW, as ruled:
//   · Sharing is ON out of the box, under a plain visible notice in
//     Your Commands (words only — a player's VOICE never leaves his
//     phone; only phrase text + the order template travel). The switch
//     sits right there; turning it OFF stops uploads immediately and
//     retracts his shares from the pool.
//   · A phrase is promoted only when MANY players independently
//     enrolled the SAME words for the SAME order with lopsided
//     agreement — the same words can mean different orders to
//     different men, and the crowd's split phrases stay out.
//   · PRECEDENCE is a hard law: personal book > standard list >
//     community floor. A shared phrase NEVER overrides a player's own
//     words, nor a standard command, on his own side — the crowd is
//     pure addition where nothing deliberate stands.
//
// SHAPE: this module is the pool's pure core — the share shape, the
// normalizing sanitizer (the ear's own normalizer), the template
// signature, the aggregate + promotion math, and the device-side
// floor cache. Persistence lives in game/store.ts (a per-account
// share LEDGER — aggregates are computed from it, so an un-share
// retracts truly); the verbs live in game/api.ts; the client calls
// live in command-pool-client.ts (this module never imports api.ts).

import {
  normalizePhrase,
  type PersonalCommand,
  type PersonalOrderKind,
} from "./command-book";
import { SQUAD_VECTORS } from "./squads";
import type { ManeuverVector } from "./war-types";

/** Promotion pencils (owner-named constants, his to tune): a phrase
 *  joins the community floor when at least this many DISTINCT players
 *  independently enrolled it for the winning template… */
export const POOL_PROMOTE_PLAYERS = 5;
/** …and those players are at least this share of everyone who
 *  enrolled the phrase at all (lopsided agreement — split phrases
 *  stay out). */
export const POOL_PROMOTE_AGREEMENT = 0.8;
/** The floor read stays cheap: at most this many phrases ride it. */
export const POOL_FLOOR_MAX = 500;
/** One account's book is book-scale; the pool refuses hoards. */
export const POOL_MAX_SHARES_PER_ACCOUNT = 500;
/** Raw phrase ceiling at the share door (the book's own phrases are
 *  spoken lines, never essays). */
export const POOL_PHRASE_MAX_CHARS = 120;

/** The real order families a share can stand for — the parser's own
 *  set, the same list the book enrolls from (command-book.ts). */
export const POOL_TEMPLATE_KINDS: readonly PersonalOrderKind[] = [
  "move", "fallback", "hold", "cover", "fireFree", "returnFire", "follow", "advanceFire", "charge",
];

/** One shared command, wire/storage shape: the phrase (normalized at
 *  the door), the display form the player enrolled, and the full
 *  order template it stands for. No audio, no voice data — words. */
export interface PoolShare {
  /** The phrase as enrolled (display); `phrase` below is its
   *  normalized form, the key the ear matches on. */
  phraseDisplay: string;
  /** normalizePhrase(phraseDisplay) — the aggregate key. */
  phrase: string;
  templateId: PersonalOrderKind;
  /** Who the order addresses: every squad, the selected squad, or one
   *  squad by maneuver vector (vectors are universal across rosters). */
  addresseeKind: "all" | "selected" | ManeuverVector;
  dir?: "north" | "south" | "east" | "west";
  paces?: number;
  coverVector?: ManeuverVector;
}

/** A promoted phrase, as the floor read serves it and the device
 *  caches it: a PersonalCommand minus the id — the dispatch door
 *  spends it through the same machinery as a personal entry. */
export type FloorEntry = Omit<PersonalCommand, "id">;

function isVector(x: unknown): x is ManeuverVector {
  return typeof x === "string" && (SQUAD_VECTORS as readonly string[]).includes(x);
}

/** Judge one untrusted share payload (client → verb). Returns the
 *  normalized share, or null when it names no real order or carries
 *  no phrase. The SAME normalizer the ear uses keys the aggregate, so
 *  what a player says and what the pool counts are one string. */
export function sanitizePoolShare(raw: unknown): PoolShare | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.phrase !== "string" || r.phrase.length === 0 || r.phrase.length > POOL_PHRASE_MAX_CHARS) return null;
  const phrase = normalizePhrase(r.phrase);
  if (phrase.length === 0) return null;
  if (typeof r.templateId !== "string" || !(POOL_TEMPLATE_KINDS as readonly string[]).includes(r.templateId)) {
    return null;
  }
  const kind = r.templateId as PersonalOrderKind;
  const addresseeKind: PoolShare["addresseeKind"] =
    r.addresseeKind === "all" || r.addresseeKind === "selected"
      ? r.addresseeKind
      : isVector(r.addresseeKind)
        ? r.addresseeKind
        : "selected";
  // A collective COVER has no single target — the book refuses it at
  // enrollment; the pool refuses it at the door for the same reason.
  if (kind === "cover" && addresseeKind === "all") return null;
  if (kind === "cover" && !isVector(r.coverVector)) return null;
  return {
    phraseDisplay: r.phrase.trim(),
    phrase,
    templateId: kind,
    addresseeKind,
    ...(r.dir === "north" || r.dir === "south" || r.dir === "east" || r.dir === "west" ? { dir: r.dir } : {}),
    ...(typeof r.paces === "number" && Number.isFinite(r.paces) && r.paces > 0
      ? { paces: Math.max(1, Math.min(200, Math.trunc(r.paces))) }
      : {}),
    ...(isVector(r.coverVector) ? { coverVector: r.coverVector } : {}),
  };
}

/** The share payload for one enrolled book entry — exactly the entry,
 *  minus its device id. */
export function shareOfCommand(c: PersonalCommand): PoolShare {
  const share: PoolShare = {
    phraseDisplay: c.phrase,
    phrase: normalizePhrase(c.phrase),
    templateId: c.kind,
    addresseeKind: c.addressee,
    ...(c.dir ? { dir: c.dir } : {}),
    ...(typeof c.paces === "number" ? { paces: c.paces } : {}),
    ...(c.coverVector ? { coverVector: c.coverVector } : {}),
  };
  return share;
}

/** "The same order": the full template signature. Two players saying
 *  the same words for move-north-20 and move-north-40 meant DIFFERENT
 *  orders — the crowd promotes the exact order, or nothing. */
export function templateSignature(s: {
  templateId: string;
  addresseeKind: string;
  dir?: string;
  paces?: number;
  coverVector?: string;
}): string {
  return [
    s.templateId,
    s.addresseeKind,
    s.dir ?? "",
    typeof s.paces === "number" ? String(s.paces) : "",
    s.coverVector ?? "",
  ].join("|");
}

// ---------------------------------------------------------------------------
// AGGREGATE + PROMOTION — pure math over the share ledger's rows.
// A ledger row is one account's standing share of one phrase; the
// aggregate counts DISTINCT PLAYERS per (phrase, template signature)
// and per phrase overall, so one player re-sending counts once.
// ---------------------------------------------------------------------------

export interface PoolLedgerRow {
  accountId: string;
  share: PoolShare;
}

export interface PoolPhraseAggregate {
  phrase: string;
  /** Distinct players who enrolled this phrase for ANY template. */
  totalPlayers: number;
  /** Per template signature: the template + its distinct players. */
  byTemplate: { signature: string; share: PoolShare; players: number }[];
}

export function aggregatePool(rows: readonly PoolLedgerRow[]): PoolPhraseAggregate[] {
  const phrases = new Map<string, {
    players: Set<string>;
    templates: Map<string, { share: PoolShare; players: Set<string> }>;
  }>();
  for (const row of rows) {
    const p = row.share.phrase;
    if (!p) continue;
    let agg = phrases.get(p);
    if (!agg) {
      agg = { players: new Set(), templates: new Map() };
      phrases.set(p, agg);
    }
    agg.players.add(row.accountId);
    const sig = templateSignature(row.share);
    let t = agg.templates.get(sig);
    if (!t) {
      t = { share: row.share, players: new Set() };
      agg.templates.set(sig, t);
    }
    t.players.add(row.accountId);
  }
  return [...phrases.entries()].map(([phrase, agg]) => ({
    phrase,
    totalPlayers: agg.players.size,
    byTemplate: [...agg.templates.entries()].map(([signature, t]) => ({
      signature,
      share: t.share,
      players: t.players.size,
    })),
  }));
}

/** The community floor: every phrase whose winning template clears
 *  BOTH pencils. The losing templates of a promoted phrase do NOT
 *  enter — the floor carries one meaning per phrase, the crowd's. */
export function computeFloor(
  aggregates: readonly PoolPhraseAggregate[],
  opts?: { promotePlayers?: number; promoteAgreement?: number; floorMax?: number },
): FloorEntry[] {
  const need = opts?.promotePlayers ?? POOL_PROMOTE_PLAYERS;
  const agreement = opts?.promoteAgreement ?? POOL_PROMOTE_AGREEMENT;
  const max = opts?.floorMax ?? POOL_FLOOR_MAX;
  const winners: { entry: FloorEntry; players: number }[] = [];
  for (const agg of aggregates) {
    if (agg.totalPlayers < need) continue;
    let best: PoolPhraseAggregate["byTemplate"][number] | null = null;
    for (const t of agg.byTemplate) {
      if (!best || t.players > best.players) best = t;
    }
    if (!best) continue;
    if (best.players < need) continue;
    if (best.players / agg.totalPlayers < agreement) continue;
    const s = best.share;
    winners.push({
      players: best.players,
      entry: {
        phrase: s.phraseDisplay,
        kind: s.templateId,
        addressee: s.addresseeKind,
        ...(s.dir ? { dir: s.dir } : {}),
        ...(typeof s.paces === "number" ? { paces: s.paces } : {}),
        ...(s.coverVector ? { coverVector: s.coverVector } : {}),
      },
    });
  }
  winners.sort((a, b) => b.players - a.players || a.entry.phrase.localeCompare(b.entry.phrase));
  return winners.slice(0, max).map((w) => w.entry);
}

/** The floor read's version: a cheap content hash — same floor, same
 *  version; any promotion change moves it. */
export function floorVersion(floor: readonly FloorEntry[]): string {
  let h = 5381;
  const s = floor.map((f) => `${normalizePhrase(f.phrase)}=${templateSignature({
    templateId: f.kind,
    addresseeKind: f.addressee,
    dir: f.dir,
    paces: f.paces,
    coverVector: f.coverVector,
  })}`).join(";");
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `v${h.toString(36)}-${floor.length}`;
}

// ---------------------------------------------------------------------------
// DEVICE FLOOR CACHE — dse.commandfloor.v1. The floor is a courtesy
// layer: no cache, stale cache, or a failed fetch all leave the game
// playing exactly as it does without the pool.
// ---------------------------------------------------------------------------

export const COMMAND_FLOOR_KEY = "dse.commandfloor.v1";
/** The floor is re-read at most this often (and at session start
 *  when the stamp is older). */
export const COMMAND_FLOOR_TTL_MS = 24 * 60 * 60 * 1000;

export interface CommandFloorCache {
  v: 1;
  version: string;
  fetchedAt: number;
  floor: FloorEntry[];
}

export function sanitizeFloor(raw: unknown): FloorEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: FloorEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    // A floor entry is a share in command shape — judge it by the
    // same door, then re-key it on the normalized phrase.
    if (!item || typeof item !== "object") continue;
    const e = item as Partial<PersonalCommand>;
    const share = sanitizePoolShare({
      phrase: e.phrase,
      templateId: e.kind,
      addresseeKind: e.addressee,
      dir: e.dir,
      paces: e.paces,
      coverVector: e.coverVector,
    });
    if (!share || seen.has(share.phrase)) continue;
    seen.add(share.phrase);
    out.push({
      phrase: share.phrase,
      kind: share.templateId,
      addressee: share.addresseeKind,
      ...(share.dir ? { dir: share.dir } : {}),
      ...(typeof share.paces === "number" ? { paces: share.paces } : {}),
      ...(share.coverVector ? { coverVector: share.coverVector } : {}),
    });
    if (out.length >= POOL_FLOOR_MAX) break;
  }
  return out;
}

export function decodeCommandFloor(raw: string | null | undefined): CommandFloorCache {
  const empty: CommandFloorCache = { v: 1, version: "", fetchedAt: 0, floor: [] };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<CommandFloorCache>;
    if (!parsed || typeof parsed !== "object") return empty;
    return {
      v: 1,
      version: typeof parsed.version === "string" ? parsed.version : "",
      fetchedAt: typeof parsed.fetchedAt === "number" && Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0,
      floor: sanitizeFloor(parsed.floor),
    };
  } catch {
    return empty;
  }
}

export function loadCommandFloorCache(): CommandFloorCache {
  try {
    return decodeCommandFloor(window.localStorage.getItem(COMMAND_FLOOR_KEY));
  } catch {
    return { v: 1, version: "", fetchedAt: 0, floor: [] };
  }
}

/** The dispatch door's read: the cached floor's entries (empty when
 *  none stand). Sync + SSR-safe, like the book's load. */
export function loadCommandFloor(): FloorEntry[] {
  return loadCommandFloorCache().floor;
}

export function saveCommandFloor(cache: CommandFloorCache): void {
  try {
    window.localStorage.setItem(COMMAND_FLOOR_KEY, JSON.stringify(cache));
  } catch {
    /* the floor is a courtesy, never a gate */
  }
}

export function floorCacheStale(cache: CommandFloorCache, now: number): boolean {
  return now - cache.fetchedAt >= COMMAND_FLOOR_TTL_MS;
}

// ---------------------------------------------------------------------------
// THE SHARE SWITCH — device record dse.commandpool.v1. DEFAULT ON
// (owner, Nov 12 2026: "I would rather people do share — it helps the
// game tremendously"), under the panel's standing notice. OFF is a
// stored, deliberate act; absence of the record means ON.
// ---------------------------------------------------------------------------

export const COMMAND_POOL_KEY = "dse.commandpool.v1";

export function loadSharePref(): boolean {
  try {
    const raw = window.localStorage.getItem(COMMAND_POOL_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { shareOn?: unknown };
    return parsed?.shareOn !== false;
  } catch {
    return true;
  }
}

export function saveSharePref(on: boolean): void {
  try {
    window.localStorage.setItem(COMMAND_POOL_KEY, JSON.stringify({ v: 1, shareOn: on }));
  } catch {
    /* the pref is a courtesy; the verbs still gate on the panel */
  }
}
