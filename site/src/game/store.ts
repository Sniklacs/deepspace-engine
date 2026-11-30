// Server-only persistence layer.
//
// Two backends behind ONE async interface (every exported function returns a
// Promise; arguments and return shapes are unchanged from the v1 sync API):
//
//   • Neon Postgres (@neondatabase/serverless) — used when
//     process.env.DATABASE_URL is set (the serverless/live runtime). The
//     serverless filesystem is EPHEMERAL and is wiped on every deploy, so a
//     deploy must never be the thing that stores a colony. Tables are
//     auto-created on first connection and reused across warm starts.
//
//   • Local filesystem (data/accounts.json, data/sessions.json,
//     data/saves/<id>.json, data/feedback.json) — the dev-sandbox / headless
//     battery fallback, used when DATABASE_URL is absent. Unchanged behavior.
//
// ── Postgres schema (CREATE TABLE IF NOT EXISTS on first use) ──────────────
//   accounts(account_id      TEXT PRIMARY KEY,
//            password_hash   TEXT NOT NULL,
//            salt            TEXT NOT NULL,
//            created_at      BIGINT NOT NULL,      -- epoch ms (int8 → Number on read)
//            notice_dismissed BOOLEAN)             -- one row per account record
//   saves(account_id TEXT PRIMARY KEY, data JSONB NOT NULL)
//     one row per account; `data` holds the ENTIRE v2 AccountSaves wrapper
//     {version:2, activeGameId, games:{...}} so the legacy-migration path in
//     loadAccountSaves is byte-identical on both backends (a bare GameState
//     blob is wrapped as the single game "0" and written back).
//   sessions(token TEXT PRIMARY KEY, account_id TEXT NOT NULL,
//            created_at BIGINT NOT NULL)           -- one row per session token
//   push_subscriptions(endpoint TEXT PRIMARY KEY, account_id TEXT NOT NULL,
//            p256dh TEXT NOT NULL, auth TEXT NOT NULL,
//            created_at BIGINT NOT NULL, last_seen_at BIGINT)
//     one row per device endpoint (the endpoint IS the key); mirrors
//     data/push-subscriptions.json on the fallback backend.
//   feedback(id INTEGER PRIMARY KEY CHECK (id = 1), data JSONB NOT NULL)
//     a single row holding the whole FeedbackFile {version:1, submissions:[...]}
//     — mirrors the one-file shape of data/feedback.json.
//   account_ops(id INTEGER PRIMARY KEY CHECK (id = 1), data JSONB NOT NULL)
//     the deletion watch (owner Oct 24 2026): one row holding the whole
//     DeletionWatchFile {version:1, days:{...}} — mirrors data/account-ops.json.
//     The accounts table also carries deletion_requested_at /
//     deletion_execute_at (BIGINT, nullable) for the 24h deletion cooldown.
//
// EVERY SQL statement is parameterized ($1, $2, …); user data is NEVER
// interpolated into a query string. Table/column names are module constants
// only. There is intentionally NO data migration from files → DB: the live
// environment has no durable data to migrate, and the dev sandbox stays on
// the filesystem path.
//
// Multi-account invariants (both backends): every account has its OWN save row
// / file; a token resolves to an account and every read or write targets that
// account, so one account can never touch another's.
import path from "node:path";
import fs from "node:fs";
import { Pool } from "@neondatabase/serverless";
import type { GameState, FeedbackRecord } from "./types";
import type {
  ChatMessage,
  ChatRead,
  ChatRoom,
  ChatThread,
  MailLetter,
  RoomMember,
} from "./chat/chat-types";
import { CHAT_RETENTION } from "./chat/chat-types";

// ── backend selection ───────────────────────────────────────────────────────
// Vercel Postgres (Neon) injects POSTGRES_URL rather than DATABASE_URL, so
// accept either — explicit DATABASE_URL wins when both are set.
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const USE_DB = !!DB_URL;

const DATA_DIR = path.join(process.cwd(), "data");
const SAVES_DIR = path.join(DATA_DIR, "saves");
const ACCOUNTS_PATH = path.join(DATA_DIR, "accounts.json");
const SESSIONS_PATH = path.join(DATA_DIR, "sessions.json");
const FEEDBACK_PATH = path.join(DATA_DIR, "feedback.json");
const ACCOUNT_OPS_PATH = path.join(DATA_DIR, "account-ops.json");
const PASSWORD_RESETS_PATH = path.join(DATA_DIR, "password-resets.json");
const WORLD_SITES_PATH = path.join(DATA_DIR, "world-sites.json");
const WORLD_BELTS_PATH = path.join(DATA_DIR, "world-belts.json");
const WORLD_SHIPS_PATH = path.join(DATA_DIR, "world-ships.json");
const WORLD_WORMHOLE_PATH = path.join(DATA_DIR, "world-wormhole.json");
const WORLD_WRECKS_PATH = path.join(DATA_DIR, "world-wrecks.json");
const MARKET_PATH = path.join(DATA_DIR, "market.json");
const BETA_SIGNUPS_PATH = path.join(DATA_DIR, "beta-signups.json");
const PUSH_SUBSCRIPTIONS_PATH = path.join(DATA_DIR, "push-subscriptions.json");
const HITS_PATH = path.join(DATA_DIR, "hits.json");
// Chat + mail, slice A1: ONE file on the fallback backend holding all six tables
// (the same one-file shape as feedback.json), and six real tables on Postgres.
const CHAT_PATH = path.join(DATA_DIR, "chat.json");
// Shared comms pool fallback: one file holding the share ledger rows,
// the feedback.json one-file shape (data/command-pool.json).
const COMMAND_POOL_PATH = path.join(DATA_DIR, "command-pool.json");

// Lazy singleton pool — created on first DB use, reused across serverless warm
// starts (never .end()'d per request; that would kill pooled connections).
let pool: Pool | null = null;
function db(): Pool {
  if (!pool) pool = new Pool({ connectionString: DB_URL! });
  return pool;
}

// Auto-create the schema once per process; reset on failure so the next call
// retries instead of caching a broken promise.
let tablesReady: Promise<void> | null = null;
function ensureTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      await db().query(`CREATE TABLE IF NOT EXISTS accounts (
        account_id TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        notice_dismissed BOOLEAN
      )`);
      // Account-deletion cooldown (owner Oct 24 2026): a confirmed deletion
      // request is timestamped and only executes 24h later; the columns are
      // added in place so existing rows read NULL = no deletion pending.
      await db().query(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deletion_requested_at BIGINT`);
      await db().query(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deletion_execute_at BIGINT`);
      // Account email (account recovery, Nov 6 2026): the address a reset
      // link is mailed to. Nullable — accounts predate the field, and
      // signup's email is optional; NULL = no recovery address on file.
      await db().query(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email TEXT`);
      // Password resets (account recovery, Nov 6 2026): one singleton row,
      // the account_ops pattern, holding outstanding reset tokens (keyed by
      // the token's SHA-256 hash — the raw token only ever exists in the
      // mailed link) and per-account request timestamps for rate limiting.
      // Mirrors data/password-resets.json on the fallback backend.
      await db().query(`CREATE TABLE IF NOT EXISTS password_resets (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      // The deletion watch (owner Oct 24 2026: mass deletion "has to be
      // flagged and watched"): one singleton row, the feedback pattern,
      // holding per-day deletion-request counts and the review flag.
      await db().query(`CREATE TABLE IF NOT EXISTS account_ops (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS world_sites (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS world_belts (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS world_ships (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS world_wormhole (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS world_wrecks (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS world_market (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS saves (
        account_id TEXT PRIMARY KEY,
        data JSONB NOT NULL
      )`);
      // Colony lookup index (Nov 3 2026): findSaveByGameId resolves a
      // colony id (a key of data.games) to its account WITHOUT loading
      // every save on the world — the raid endpoints' hot path.
      await db().query(`CREATE INDEX IF NOT EXISTS saves_games_key_idx ON saves USING GIN ((data -> 'games'))`);
      await db().query(`CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        created_at BIGINT NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data JSONB NOT NULL
      )`);
      // Early Access beta signups (owner 2026-10-25): one row per email —
      // the address IS the key, so a repeat signup conflicts and changes
      // nothing (dedupe is the constraint, not a read-modify-write race).
      await db().query(`CREATE TABLE IF NOT EXISTS beta_signups (
        email TEXT PRIMARY KEY,
        created_at BIGINT NOT NULL
      )`);
      // Phone push subscriptions (STRIKE-NOTIFICATIONS-AUDIT §4): one
      // row per DEVICE endpoint — the endpoint IS the key (the
      // beta_signups pattern), so a re-subscribe from the same browser
      // conflicts and refreshes instead of duplicating. A subscription
      // belongs to an account but outlives any one session; dead
      // endpoints are pruned by the sender on a 404/410, and account
      // deletion takes the rows with it (api.ts purgeAccount).
      await db().query(`CREATE TABLE IF NOT EXISTS push_subscriptions (
        endpoint TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        last_seen_at BIGINT
      )`);
      // Traffic counter (owner 2026-10-26 — "any hit that comes through I
      // got to have it"): one row per landing-page hit. Deliberately thin —
      // when, which path, and the referrer HOST only. No IP, no user agent,
      // no fingerprint: the owner wants to see the traffic, not track people.
      await db().query(`CREATE TABLE IF NOT EXISTS hits (
        id BIGSERIAL PRIMARY KEY,
        created_at BIGINT NOT NULL,
        path TEXT NOT NULL,
        referrer_host TEXT
      )`);
      // ── chat + mail, slice A1 (chat-mail-spec §1 · D7) ────────────────────
      // SIX tables, one per row shape — never one JSONB blob, so retention,
      // deletion and the per-account guards are real SQL, not read-modify-write
      // of a single document. The fallback backend mirrors the same six sets in
      // `data/chat.json` so the headless battery (no DATABASE_URL) exercises the
      // identical rules.
      await db().query(`CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        channel TEXT NOT NULL,
        account_id TEXT NOT NULL,
        colony_name TEXT NOT NULL,
        lang TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at BIGINT NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS chat_threads (
        id TEXT PRIMARY KEY,
        a TEXT NOT NULL,
        b TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        closed_at BIGINT
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS chat_rooms (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at BIGINT NOT NULL
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS chat_room_members (
        room_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        joined_at BIGINT NOT NULL,
        PRIMARY KEY (room_id, account_id)
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS chat_reads (
        account_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        last_read_at BIGINT NOT NULL,
        PRIMARY KEY (account_id, channel)
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS mail_letters (
        id TEXT PRIMARY KEY,
        from_account TEXT NOT NULL,
        from_name TEXT NOT NULL,
        to_account TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        lang TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        read_at BIGINT
      )`);
      // ── voice comms (wave 2, 2026-11-09) ────────────────────────────────
      // TWO ephemeral tables: a presence row is a HEARTBEAT, not a record —
      // it carries a beat timestamp and is swept on read once stale; nothing
      // anywhere renders it as history or "last seen". A signal row is an
      // SDP/ICE envelope addressed to one member, deleted on delivery.
      await db().query(`CREATE TABLE IF NOT EXISTS voice_presence (
        room_key TEXT NOT NULL,
        account_id TEXT NOT NULL,
        colony_name TEXT NOT NULL,
        open INTEGER NOT NULL,
        track_live INTEGER NOT NULL,
        beat_at BIGINT NOT NULL,
        PRIMARY KEY (room_key, account_id)
      )`);
      await db().query(`CREATE TABLE IF NOT EXISTS voice_signals (
        id TEXT PRIMARY KEY,
        room_key TEXT NOT NULL,
        from_account TEXT NOT NULL,
        to_account TEXT NOT NULL,
        kind TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at BIGINT NOT NULL
      )`);
      // ── shared comms pool (owner Nov 12 2026) ─────────────────────
      // The per-account SHARE LEDGER for the community command floor:
      // one row per (account, normalized phrase) holding the order
      // template those words stand for. Aggregates and promotion are
      // COMPUTED from these rows (game/war/command-pool.ts), never
      // stored — so turning sharing off deletes the account's rows
      // and the crowd's math forgets him truly. Words only: phrase
      // text + template. No audio, no voice data, ever.
      await db().query(`CREATE TABLE IF NOT EXISTS command_pool_shares (
        account_id TEXT NOT NULL,
        phrase TEXT NOT NULL,
        phrase_display TEXT NOT NULL,
        template_id TEXT NOT NULL,
        addressee_kind TEXT NOT NULL,
        dir TEXT,
        paces INTEGER,
        cover_vector TEXT,
        created_at BIGINT NOT NULL,
        PRIMARY KEY (account_id, phrase)
      )`);
    })().catch((e) => {
      tablesReady = null; // allow a retry on the next call
      throw e;
    });
  }
  return tablesReady;
}

// ── filesystem helpers (fallback backend) ───────────────────────────────────
function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJson<T>(file: string, fallback: T): T {
  try {
    ensureDir(path.dirname(file));
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (e) {
    console.error("Failed to read", file, e);
    return fallback;
  }
}

function writeJson(file: string, data: unknown) {
  try {
    ensureDir(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  } catch (e) {
    console.error("Failed to write", file, e);
  }
}

// Account ids are normalized usernames — already safe (letters/digits), but
// belt-and-braces sanitize so a path can never escape the saves dir.
function sanitize(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function savePathFor(accountId: string): string {
  return path.join(SAVES_DIR, sanitize(accountId) + ".json");
}

// ------- per-account game saves (multi-game, version 2) -------
//
// data/saves/<accountId>.json (or the saves row's `data` column) holds ALL of
// the account's games in one object:
//   { version: 2, activeGameId: string|null, games: { [gameId]: GameState } }
// Each game is one race + one colony. Migration: a legacy file that is a bare
// GameState (no `.games` wrapper) is wrapped as the single game "0".

/** Maximum number of colonies (games) one account can hold. */
export const MAX_GAMES = 5;

export interface AccountSaves {
  version: 2;
  activeGameId: string | null;
  games: Record<string, GameState>;
  /** THE FOUNDING-KEY BOOK (Nov 22 2026): founding key → the gameId that
   *  key founded. createGameFn records each founding's key so a replayed
   *  founding (the client re-sending after a lost answer) is answered
   *  with the colony it already made instead of a second one. Optional:
   *  every save written before this field existed simply has no book.
   *  The helpers live in game/founding-wait.ts. */
  foundingKeys?: Record<string, string>;
}

export function emptySaves(): AccountSaves {
  return { version: 2, activeGameId: null, games: {} };
}

/**
 * Shared legacy migration (both backends): a bare GameState (no `games` key)
 * → wrap as the single game "0". Returns null for unusable (non-object)
 * payloads so both backends treat corrupt rows/files the same way.
 */
function migrateLegacy(raw: unknown): AccountSaves | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!("games" in (raw as object))) {
    const legacy = raw as GameState;
    if (!legacy.gameId) legacy.gameId = "0";
    const migrated: AccountSaves = { version: 2, activeGameId: "0", games: { "0": legacy } };
    return migrated;
  }
  return raw as AccountSaves;
}

export async function loadAccountSaves(accountId: string): Promise<AccountSaves | null> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM saves WHERE account_id = $1", [accountId]);
      if (!res.rows.length) return null;
      const row = res.rows[0].data as unknown;
      const saves = migrateLegacy(row);
      if (saves === null) return null;
      // Migrated a legacy row in memory → persist the wrapper (same as fs path).
      if (!("games" in (row as object))) await saveAccountSaves(accountId, saves);
      return saves;
    } catch (e) {
      console.error("Failed to load account saves (db):", e);
      return null;
    }
  }
  const p = savePathFor(accountId);
  try {
    ensureDir(SAVES_DIR);
    if (!fs.existsSync(p)) return null;
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as unknown;
    const saves = migrateLegacy(raw);
    if (saves === null) return null;
    // Migration: bare GameState → wrap as the single game "0" (written back).
    if (!("games" in (raw as object))) await saveAccountSaves(accountId, saves);
    return saves;
  } catch (e) {
    console.error("Failed to load account saves:", e);
    return null;
  }
}

export async function saveAccountSaves(accountId: string, saves: AccountSaves): Promise<boolean> {
  // LIVING SITES: GameState.siteEcology is a server-attached READ MODEL
  // (the world's ecology snapshot) — it must never be persisted into a
  // player's save, where it would go stale and lie. Strip it here, at
  // the one funnel every save write passes through.
  for (const [id, g] of Object.entries(saves.games ?? {})) {
    if (g && (g as GameState).siteEcology) {
      const clean = { ...(g as GameState) };
      delete clean.siteEcology;
      saves.games[id] = clean;
    }
  }
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO saves (account_id, data) VALUES ($1, $2) ON CONFLICT (account_id) DO UPDATE SET data = EXCLUDED.data",
        [accountId, saves as unknown as object]
      );
      return true;
    } catch (e) {
      console.error("Failed to save account saves (db):", e);
      return false;
    }
  }
  try {
    ensureDir(SAVES_DIR);
    fs.writeFileSync(savePathFor(accountId), JSON.stringify(saves, null, 2), "utf8");
    recordGameIndex(accountId, saves);
    return true;
  } catch (e) {
    console.error("Failed to save account saves:", e);
    return false;
  }
}

/**
 * Every account save on this server (the world). Read-only enumeration used by
 * the contribution leaderboard to score ALL colonies on the world. Legacy
 * rows/files may be migrated back on load (the same path any read takes);
 * unreadable/missing rows are skipped, never fatal.
 */
export async function loadAllSaves(): Promise<Array<{ accountId: string; saves: AccountSaves }>> {
  const out: Array<{ accountId: string; saves: AccountSaves }> = [];
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT account_id, data FROM saves");
      for (const row of res.rows) {
        const saves = migrateLegacy(row.data as unknown);
        if (saves === null) continue;
        out.push({ accountId: row.account_id as string, saves });
      }
    } catch (e) {
      console.error("Failed to list saves (db):", e);
    }
    return out;
  }
  let files: string[] = [];
  try {
    ensureDir(SAVES_DIR);
    files = fs.existsSync(SAVES_DIR)
      ? fs.readdirSync(SAVES_DIR).filter((f) => f.endsWith(".json"))
      : [];
  } catch (e) {
    console.error("Failed to list saves:", e);
    return out;
  }
  for (const f of files) {
    const accountId = f.replace(/\.json$/, "");
    const saves = await loadAccountSaves(accountId);
    if (saves) out.push({ accountId, saves });
  }
  return out;
}

// ------- colony lookup by gameId (indexed; Nov 3 2026) -------
//
// The cross-server raid endpoints receive a target colonyId and must find
// the ONE save that holds it. The old path was loadAllSaves() + a scan of
// every account's every game — O(all saves) per POST, on the hot path of
// /api/raid-incoming, /api/raid-result and /api/raid-grounding.
//
//   • Postgres: a GIN index over data->'games' (created in ensureTables)
//     plus a `?` key-existence query — one row comes back.
//   • Filesystem: data/game-index.json maps gameId → accountId, maintained
//     on every saveAccountSaves / removeAccountSave. A lookup loads ONE
//     account file, not the directory.
//
// Both backends verify the hit and fall back to the legacy full scan on a
// miss or a stale entry, rebuilding the index from what the scan finds —
// the index is a fast path, never a correctness dependency.

const GAME_INDEX_PATH = path.join(DATA_DIR, "game-index.json");

function readGameIndex(): Record<string, string> {
  try {
    if (!fs.existsSync(GAME_INDEX_PATH)) return {};
    const raw = JSON.parse(fs.readFileSync(GAME_INDEX_PATH, "utf8")) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return raw as Record<string, string>;
  } catch {
    return {};
  }
}

function writeGameIndex(index: Record<string, string>): void {
  try {
    ensureDir(DATA_DIR);
    fs.writeFileSync(GAME_INDEX_PATH, JSON.stringify(index), "utf8");
  } catch {
    // The index is a fast path only — a failed write must never fail a save.
  }
}

function recordGameIndex(accountId: string, saves: AccountSaves): void {
  try {
    const index = readGameIndex();
    // Drop this account's stale entries, then record its current games.
    for (const [gid, aid] of Object.entries(index)) {
      if (aid === accountId && !(gid in (saves.games ?? {}))) delete index[gid];
    }
    for (const gid of Object.keys(saves.games ?? {})) index[gid] = accountId;
    writeGameIndex(index);
  } catch {
    // Fast path only — see writeGameIndex.
  }
}

function dropGameIndexFor(accountId: string): void {
  try {
    const index = readGameIndex();
    let changed = false;
    for (const [gid, aid] of Object.entries(index)) {
      if (aid === accountId) {
        delete index[gid];
        changed = true;
      }
    }
    if (changed) writeGameIndex(index);
  } catch {
    // Fast path only — see writeGameIndex.
  }
}

/** A game matches a colony id by its saves-map key OR its inner gameId —
 *  the same rule the raid endpoints have always applied. Returns the
 *  saves-map key of the match. */
function matchGameKey(saves: AccountSaves, gameId: string): string | null {
  for (const [key, st] of Object.entries(saves.games ?? {})) {
    if (key === gameId || (st as GameState | undefined)?.gameId === gameId) return key;
  }
  return null;
}

/**
 * Find the save holding colony `gameId` WITHOUT loading every save on the
 * world. Returns the owning account, its full saves wrapper, and the
 * saves-map key of the matched game — or null when no colony answers to
 * that id on this world.
 */
export async function findSaveByGameId(
  gameId: string,
): Promise<{ accountId: string; saves: AccountSaves; gameId: string } | null> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query(
        "SELECT account_id, data FROM saves WHERE data->'games' ? $1 LIMIT 1",
        [gameId],
      );
      if (res.rows.length) {
        const saves = migrateLegacy(res.rows[0].data as unknown);
        if (saves) {
          const key = matchGameKey(saves, gameId);
          if (key) return { accountId: res.rows[0].account_id as string, saves, gameId: key };
        }
      }
    } catch (e) {
      console.error("findSaveByGameId (db index) failed — falling back to scan:", e);
    }
  } else {
    const accountId = readGameIndex()[gameId];
    if (accountId) {
      const saves = await loadAccountSaves(accountId);
      if (saves) {
        const key = matchGameKey(saves, gameId);
        if (key) return { accountId, saves, gameId: key };
      }
    }
  }
  // Fallback: the legacy full scan (also covers colonies whose inner
  // gameId differs from their saves-map key, and stale/missing indexes).
  // On the filesystem backend the scan's result rebuilds the index.
  const all = await loadAllSaves();
  if (!USE_DB) {
    const index = readGameIndex();
    for (const { accountId, saves } of all) {
      for (const gid of Object.keys(saves.games ?? {})) index[gid] = accountId;
    }
    writeGameIndex(index);
  }
  for (const { accountId, saves } of all) {
    const key = matchGameKey(saves, gameId);
    if (key) return { accountId, saves, gameId: key };
  }
  return null;
}

/**
 * Find the save that OWNS sub colony `colonyId` — the save whose own
 * worldmap holds that colony as ITS claimed sub colony (sub-colony
 * assault, Nov 4 2026). A sub colony's id is the husk's colony id,
 * not the owner's gameId, so findSaveByGameId can never answer it.
 * There is no index for worldmap contents, so this is a scan — the
 * raid warning/grounding/result path is once-per-raid, and
 * correctness never depends on an index (the findSaveByGameId
 * legacy-scan precedent). Returns the same shape as
 * findSaveByGameId, or null when no save on this world holds the
 * place as its own.
 */
export async function findSaveBySubColonyId(
  colonyId: string,
): Promise<{ accountId: string; saves: AccountSaves; gameId: string } | null> {
  const all = await loadAllSaves();
  for (const { accountId, saves } of all) {
    for (const [gk, g] of Object.entries(saves.games ?? {})) {
      const st = g as unknown as {
        gameId?: string;
        worldMap?: { known?: Record<string, { id?: string; status?: string; subClaim?: { claimedBy?: string } }> };
      };
      const known = st.worldMap?.known ?? {};
      for (const colony of Object.values(known)) {
        if (
          colony?.id === colonyId &&
          colony?.status === "sub_colony" &&
          colony?.subClaim?.claimedBy === st.gameId
        ) {
          return { accountId, saves, gameId: gk };
        }
      }
    }
  }
  return null;
}

export async function removeAccountSave(accountId: string): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM saves WHERE account_id = $1", [accountId]);
    } catch (e) {
      console.error("Failed to remove account save (db):", e);
    }
    return;
  }
  try {
    const p = savePathFor(accountId);
    if (fs.existsSync(p)) fs.rmSync(p);
    dropGameIndexFor(accountId);
  } catch (e) {
    console.error("Failed to remove account save:", e);
  }
}

// ------- accounts -------

export interface AccountRecord {
  passwordHash: string; // hex of scrypt(password, salt)
  salt: string; // hex
  createdAt: number;
  // First-Run feedback nudge: true once the player has dismissed it. Absent
  // (or false) means the nudge is still owed on their next successful login.
  noticeDismissed?: boolean;
  // Account-deletion cooldown (owner Oct 24 2026): set together when the
  // player confirms a deletion; the account is destroyed only once
  // `deletionExecuteAt` passes (24h after the request), and the player can
  // cancel any time before that, which clears both. Absent = no deletion
  // pending.
  deletionRequestedAt?: number;
  deletionExecuteAt?: number;
  // Account recovery (Nov 6 2026): the email a password-reset link is
  // mailed to. Stored trimmed + lowercased (auth.ts normalizes). Absent =
  // no recovery address on file — the account predates the field or the
  // player never attached one.
  email?: string;
}
export type AccountMap = Record<string, AccountRecord>;

export async function loadAccounts(): Promise<AccountMap> {
  if (USE_DB) {
    const map: AccountMap = {};
    try {
      await ensureTables();
      const res = await db().query(
        "SELECT account_id, password_hash, salt, created_at, notice_dismissed, deletion_requested_at, deletion_execute_at, email FROM accounts"
      );
      for (const row of res.rows) {
        map[row.account_id as string] = {
          passwordHash: row.password_hash as string,
          salt: row.salt as string,
          // BIGINT arrives as a string from node-postgres; ms timestamps fit
          // safely in a JS number (well under 2^53).
          createdAt: Number(row.created_at),
          ...(row.notice_dismissed == null
            ? {}
            : { noticeDismissed: Boolean(row.notice_dismissed) }),
          ...(row.deletion_requested_at == null
            ? {}
            : { deletionRequestedAt: Number(row.deletion_requested_at) }),
          ...(row.deletion_execute_at == null
            ? {}
            : { deletionExecuteAt: Number(row.deletion_execute_at) }),
          ...(row.email == null ? {} : { email: row.email as string }),
        };
      }
    } catch (e) {
      console.error("Failed to load accounts (db):", e);
    }
    return map;
  }
  return readJson<AccountMap>(ACCOUNTS_PATH, {});
}

export async function saveAccounts(a: AccountMap): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      // Full replace inside one transaction — mirrors the fs semantics of
      // writing the whole file (the map IS the table).
      const client = await db().connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM accounts");
        for (const [accountId, rec] of Object.entries(a)) {
          await client.query(
            "INSERT INTO accounts (account_id, password_hash, salt, created_at, notice_dismissed, deletion_requested_at, deletion_execute_at, email) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
            [accountId, rec.passwordHash, rec.salt, rec.createdAt, rec.noticeDismissed ?? null, rec.deletionRequestedAt ?? null, rec.deletionExecuteAt ?? null, rec.email ?? null]
          );
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    } catch (e) {
      console.error("Failed to save accounts (db):", e);
    }
    return;
  }
  writeJson(ACCOUNTS_PATH, a);
}

export async function deleteAccountRecord(accountId: string): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM accounts WHERE account_id = $1", [accountId]);
    } catch (e) {
      console.error("Failed to delete account record (db):", e);
    }
    return;
  }
  const accounts = await loadAccounts();
  if (accounts[accountId]) {
    delete accounts[accountId];
    await saveAccounts(accounts);
  }
}

// ------- sessions -------

export interface SessionRecord {
  accountId: string;
  createdAt: number;
}
export type SessionMap = Record<string, SessionRecord>;

export async function loadSessions(): Promise<SessionMap> {
  if (USE_DB) {
    const map: SessionMap = {};
    try {
      await ensureTables();
      const res = await db().query("SELECT token, account_id, created_at FROM sessions");
      for (const row of res.rows) {
        map[row.token as string] = { accountId: row.account_id as string, createdAt: Number(row.created_at) };
      }
    } catch (e) {
      console.error("Failed to load sessions (db):", e);
    }
    return map;
  }
  return readJson<SessionMap>(SESSIONS_PATH, {});
}

export async function saveSessions(s: SessionMap): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      const client = await db().connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM sessions");
        for (const [token, rec] of Object.entries(s)) {
          await client.query(
            "INSERT INTO sessions (token, account_id, created_at) VALUES ($1, $2, $3)",
            [token, rec.accountId, rec.createdAt]
          );
        }
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    } catch (e) {
      console.error("Failed to save sessions (db):", e);
    }
    return;
  }
  writeJson(SESSIONS_PATH, s);
}

// ------- beta feedback channel (First Run) -------
// data/feedback.json (or the single feedback row, id = 1) holds every player's
// beta submissions in ONE file so the team can read the whole list directly. A
// player only ever receives their own records back through the API
// (listMyFeedbackFn filters by accountId).
export interface FeedbackFile {
  version: 1;
  submissions: FeedbackRecord[];
}
const FEEDBACK_VERSION = 1 as const;
export async function loadFeedback(): Promise<FeedbackFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM feedback WHERE id = 1");
      if (!res.rows.length) return { version: FEEDBACK_VERSION, submissions: [] };
      const f = res.rows[0].data as Partial<FeedbackFile> | null;
      const submissions = Array.isArray(f?.submissions) ? f.submissions : [];
      return { version: FEEDBACK_VERSION, submissions };
    } catch (e) {
      console.error("Failed to load feedback (db):", e);
      return { version: FEEDBACK_VERSION, submissions: [] };
    }
  }
  const f = readJson<Partial<FeedbackFile>>(FEEDBACK_PATH, { version: FEEDBACK_VERSION, submissions: [] });
  const submissions = Array.isArray(f?.submissions) ? f.submissions : [];
  return { version: FEEDBACK_VERSION, submissions };
}
export async function saveFeedback(file: FeedbackFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO feedback (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object]
      );
    } catch (e) {
      console.error("Failed to save feedback (db):", e);
    }
    return;
  }
  writeJson(FEEDBACK_PATH, file);
}
// ------- early access beta signups (owner 2026-10-25) -------
// The landing page's Early Access list. Capture first — the team reads
// it here (or in data/beta-signups.json on the filesystem fallback).
// Since Nov 29 2026 the list also receives mail: the welcome letter and
// one update per pour, sent by beta-mailer.ts through the mail adapter
// when (and only when) a sender key is configured; removeBetaSignup is
// the unsubscribe door's delete. Emails arrive already normalized
// (trimmed + lowercased) from beta-signup-route.ts; the store's job is
// dedupe + persistence. A repeat signup reports { added: false } and the
// route answers the same success, so the player can never tell — or be
// punished for — signing up twice.
export interface BetaSignupRecord {
  email: string;
  createdAt: number;
}
export interface BetaSignupsFile {
  version: 1;
  signups: BetaSignupRecord[];
}
const BETA_SIGNUPS_VERSION = 1 as const;
export async function addBetaSignup(email: string, createdAt: number): Promise<{ added: boolean }> {
  if (USE_DB) {
    await ensureTables();
    const res = await db().query(
      "INSERT INTO beta_signups (email, created_at) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING email",
      [email, createdAt]
    );
    return { added: res.rows.length > 0 };
  }
  const f = readJson<Partial<BetaSignupsFile>>(BETA_SIGNUPS_PATH, {
    version: BETA_SIGNUPS_VERSION,
    signups: [],
  });
  const signups = Array.isArray(f?.signups) ? f.signups : [];
  if (signups.some((s) => s.email === email)) return { added: false };
  signups.push({ email, createdAt });
  writeJson(BETA_SIGNUPS_PATH, { version: BETA_SIGNUPS_VERSION, signups });
  return { added: true };
}
export async function listBetaSignups(): Promise<BetaSignupRecord[]> {
  if (USE_DB) {
    await ensureTables();
    const res = await db().query("SELECT email, created_at FROM beta_signups ORDER BY created_at ASC");
    return res.rows.map((r: { email: string; created_at: unknown }) => ({
      email: r.email,
      createdAt: Number(r.created_at),
    }));
  }
  const f = readJson<Partial<BetaSignupsFile>>(BETA_SIGNUPS_PATH, {
    version: BETA_SIGNUPS_VERSION,
    signups: [],
  });
  return Array.isArray(f?.signups) ? f.signups : [];
}
/** The unsubscribe door (beta-unsubscribe-route.ts): take one address
 *  off the list. Reports whether anything was actually removed, so a
 *  repeat click reads the same honest "you're off the list" either way. */
export async function removeBetaSignup(email: string): Promise<{ removed: boolean }> {
  if (USE_DB) {
    await ensureTables();
    const res = await db().query("DELETE FROM beta_signups WHERE email = $1 RETURNING email", [email]);
    return { removed: res.rows.length > 0 };
  }
  const f = readJson<Partial<BetaSignupsFile>>(BETA_SIGNUPS_PATH, {
    version: BETA_SIGNUPS_VERSION,
    signups: [],
  });
  const signups = Array.isArray(f?.signups) ? f.signups : [];
  const kept = signups.filter((s) => s.email !== email);
  if (kept.length === signups.length) return { removed: false };
  writeJson(BETA_SIGNUPS_PATH, { version: BETA_SIGNUPS_VERSION, signups: kept });
  return { removed: true };
}
// ------- traffic counter (owner 2026-10-26) -------
// One row per landing-page hit, read back by the owner readout (/owner).
// The route (hit-route.ts) has already reduced the referrer to its HOST —
// nothing more identifying ever reaches the store. Rows are append-only;
// the owner page aggregates, so listHits returns them oldest-first exactly
// like listBetaSignups.
export interface HitRecord {
  createdAt: number;
  path: string;
  referrerHost: string | null;
}
export interface HitsFile {
  version: 1;
  hits: HitRecord[];
}
const HITS_VERSION = 1 as const;
export async function recordHit(hit: HitRecord): Promise<void> {
  if (USE_DB) {
    await ensureTables();
    await db().query("INSERT INTO hits (created_at, path, referrer_host) VALUES ($1, $2, $3)", [
      hit.createdAt,
      hit.path,
      hit.referrerHost,
    ]);
    return;
  }
  const f = readJson<Partial<HitsFile>>(HITS_PATH, { version: HITS_VERSION, hits: [] });
  const hits = Array.isArray(f?.hits) ? f.hits : [];
  hits.push(hit);
  writeJson(HITS_PATH, { version: HITS_VERSION, hits });
}
export async function listHits(): Promise<HitRecord[]> {
  if (USE_DB) {
    await ensureTables();
    const res = await db().query(
      "SELECT created_at, path, referrer_host FROM hits ORDER BY created_at ASC, id ASC"
    );
    return res.rows.map(
      (r: { created_at: unknown; path: string; referrer_host: string | null }) => ({
        createdAt: Number(r.created_at),
        path: r.path,
        referrerHost: r.referrer_host ?? null,
      })
    );
  }
  const f = readJson<Partial<HitsFile>>(HITS_PATH, { version: HITS_VERSION, hits: [] });
  return Array.isArray(f?.hits) ? f.hits : [];
}
// ------- account ops: the deletion watch (owner Oct 24 2026) -------
//
// "If more than 10 accounts are deleted in a day it has to be flagged and
// watched — could be something nefarious." The watch counts deletion
// REQUESTS per UTC day (a request is what starts an account toward
// destruction) and raises a persistent flag on the day the count passes
// the threshold. It persists exactly like feedback: one singleton row /
// one file, inspectable by whoever runs the server. There is no admin
// panel in the game today, so this record + the server log line in
// api.ts are the flag's surface (see game/account-deletion.ts).
export interface DeletionWatchDay {
  count: number;
  flagged: boolean;
  flaggedAt?: number;
  /** account ids that requested deletion that day, for the review. */
  accounts: string[];
}
export interface DeletionWatchFile {
  version: 1;
  days: Record<string, DeletionWatchDay>;
}
const DELETION_WATCH_VERSION = 1 as const;

export async function loadDeletionWatch(): Promise<DeletionWatchFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM account_ops WHERE id = 1");
      if (!res.rows.length) return { version: DELETION_WATCH_VERSION, days: {} };
      const f = res.rows[0].data as Partial<DeletionWatchFile> | null;
      const days = f?.days && typeof f.days === "object" ? (f.days as DeletionWatchFile["days"]) : {};
      return { version: DELETION_WATCH_VERSION, days };
    } catch (e) {
      console.error("Failed to load deletion watch (db):", e);
      return { version: DELETION_WATCH_VERSION, days: {} };
    }
  }
  const f = readJson<Partial<DeletionWatchFile>>(ACCOUNT_OPS_PATH, { version: DELETION_WATCH_VERSION, days: {} });
  const days = f?.days && typeof f.days === "object" ? (f.days as DeletionWatchFile["days"]) : {};
  return { version: DELETION_WATCH_VERSION, days };
}

export async function saveDeletionWatch(file: DeletionWatchFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO account_ops (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object]
      );
    } catch (e) {
      console.error("Failed to save deletion watch (db):", e);
    }
    return;
  }
  writeJson(ACCOUNT_OPS_PATH, file);
}

// ------- password resets (account recovery, Nov 6 2026) -------
//
// The recovery ledger, persisted exactly like the deletion watch: one
// singleton row / one file. Two maps inside:
//   tokens   — sha256(reset token) hex → { accountId, createdAt, expiresAt }.
//              The RAW token is never stored anywhere: it exists only in
//              the link mailed to the player. A leaked ledger yields
//              nothing usable.
//   requests — accountId → recent request timestamps (ms), the rate
//              limit's memory. Pruned to the live window on every write
//              by game/password-reset.ts, the module that owns the rules.
export interface PasswordResetTokenRecord {
  accountId: string;
  createdAt: number;
  expiresAt: number;
}
export interface PasswordResetsFile {
  version: 1;
  tokens: Record<string, PasswordResetTokenRecord>;
  requests: Record<string, number[]>;
}
const PASSWORD_RESETS_VERSION = 1 as const;

function normalizePasswordResets(raw: Partial<PasswordResetsFile> | null | undefined): PasswordResetsFile {
  return {
    version: PASSWORD_RESETS_VERSION,
    tokens:
      raw?.tokens && typeof raw.tokens === "object" ? (raw.tokens as PasswordResetsFile["tokens"]) : {},
    requests:
      raw?.requests && typeof raw.requests === "object"
        ? (raw.requests as PasswordResetsFile["requests"])
        : {},
  };
}

export async function loadPasswordResets(): Promise<PasswordResetsFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM password_resets WHERE id = 1");
      if (!res.rows.length) return normalizePasswordResets(null);
      return normalizePasswordResets(res.rows[0].data as Partial<PasswordResetsFile>);
    } catch (e) {
      console.error("Failed to load password resets (db):", e);
      return normalizePasswordResets(null);
    }
  }
  return normalizePasswordResets(
    readJson<Partial<PasswordResetsFile>>(PASSWORD_RESETS_PATH, { version: PASSWORD_RESETS_VERSION, tokens: {}, requests: {} })
  );
}

export async function savePasswordResets(file: PasswordResetsFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO password_resets (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object]
      );
    } catch (e) {
      console.error("Failed to save password resets (db):", e);
    }
    return;
  }
  writeJson(PASSWORD_RESETS_PATH, file);
}

// ------- living sites: the world's shared site ecology -------
//
// design/living-sites.md (owner, BUILD CALLED Oct 24 2026): sites are
// shared world ground — every player's runs spend the same site's
// capacity, spent sites retire, new ground rises. That state is NOT any
// player's save: it is one versioned document for the whole world,
// persisted exactly like feedback (one singleton row / one file). A
// deployment IS one world (world-config.ts), so one document is
// per-world by construction.
//
// Spends go through transactWorldSites: on Postgres a real transaction
// with SELECT ... FOR UPDATE on the singleton row; on the filesystem
// backend a synchronous read-modify-write (no awaits inside the
// critical section, so the process cannot interleave). Either way,
// concurrent spends serialize and the finisher is exactly one run —
// see game/living-sites.ts applySpend.
import type { WorldSitesFile } from "./living-sites";

function normalizeWorldSites(raw: Partial<WorldSitesFile> | null | undefined): WorldSitesFile {
  return {
    version: 1,
    lives: raw?.lives && typeof raw.lives === "object" ? raw.lives : {},
    risen: raw?.risen && typeof raw.risen === "object" ? raw.risen : {},
    spends: raw?.spends && typeof raw.spends === "object" ? raw.spends : {},
  };
}

export async function loadWorldSites(): Promise<WorldSitesFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM world_sites WHERE id = 1");
      if (!res.rows.length) return normalizeWorldSites(null);
      return normalizeWorldSites(res.rows[0].data as Partial<WorldSitesFile>);
    } catch (e) {
      console.error("Failed to load world sites (db):", e);
      return normalizeWorldSites(null);
    }
  }
  return normalizeWorldSites(readJson<Partial<WorldSitesFile>>(WORLD_SITES_PATH, {}));
}

export async function saveWorldSites(file: WorldSitesFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO world_sites (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
    } catch (e) {
      console.error("Failed to save world sites (db):", e);
    }
    return;
  }
  writeJson(WORLD_SITES_PATH, file);
}

/** Run `fn` against the world's site ecology and persist the result,
 *  atomically. `fn` mutates the file in place and returns a value. */
export async function transactWorldSites<T>(fn: (file: WorldSitesFile) => T): Promise<T> {
  if (USE_DB) {
    await ensureTables();
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      // Make sure the singleton row exists, then lock it: a concurrent
      // transaction's insert waits on the conflict, its SELECT ... FOR
      // UPDATE waits on the row lock — spends serialize.
      const empty = normalizeWorldSites(null) as unknown as object;
      await client.query(
        "INSERT INTO world_sites (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [empty],
      );
      const res = await client.query("SELECT data FROM world_sites WHERE id = 1 FOR UPDATE");
      const file = normalizeWorldSites(res.rows[0]?.data as Partial<WorldSitesFile>);
      const out = fn(file);
      await client.query(
        "INSERT INTO world_sites (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  // Filesystem fallback: readJson/writeJson are synchronous, so the
  // whole read-modify-write completes without yielding the process.
  const file = normalizeWorldSites(readJson<Partial<WorldSitesFile>>(WORLD_SITES_PATH, {}));
  const out = fn(file);
  writeJson(WORLD_SITES_PATH, file);
  return out;
}

// ------- the belt ledger: the world's Victor claims + rock lives -------
//
// Space follow-ons (Nov 9 2026, game/belt-ledger.ts): a Victor rock's
// claim is shared world truth — one holder per rock, read the same by
// every player over the world — and a worked rock's wear is the same
// truth. One versioned document for the whole world, persisted exactly
// like the world sites above (singleton row / one file), with claim
// settles going through transactWorldBelts so two landing fights in
// the same tick still produce exactly one verdict per rock.

import { normalizeWorldBelts, type WorldBeltsFile } from "./belt-ledger";

export async function loadWorldBelts(): Promise<WorldBeltsFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM world_belts WHERE id = 1");
      if (!res.rows.length) return normalizeWorldBelts(null);
      return normalizeWorldBelts(res.rows[0].data as Partial<WorldBeltsFile>);
    } catch (e) {
      console.error("Failed to load world belts (db):", e);
      return normalizeWorldBelts(null);
    }
  }
  return normalizeWorldBelts(readJson<Partial<WorldBeltsFile>>(WORLD_BELTS_PATH, {}));
}

export async function saveWorldBelts(file: WorldBeltsFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO world_belts (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
    } catch (e) {
      console.error("Failed to save world belts (db):", e);
    }
    return;
  }
  writeJson(WORLD_BELTS_PATH, file);
}

/** Run `fn` against the world's belt ledger and persist the result,
 *  atomically (the transactWorldSites discipline, mirrored). */
export async function transactWorldBelts<T>(fn: (file: WorldBeltsFile) => T): Promise<T> {
  if (USE_DB) {
    await ensureTables();
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      const empty = normalizeWorldBelts(null) as unknown as object;
      await client.query(
        "INSERT INTO world_belts (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [empty],
      );
      const res = await client.query("SELECT data FROM world_belts WHERE id = 1 FOR UPDATE");
      const file = normalizeWorldBelts(res.rows[0]?.data as Partial<WorldBeltsFile>);
      const out = fn(file);
      await client.query(
        "INSERT INTO world_belts (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  const file = normalizeWorldBelts(readJson<Partial<WorldBeltsFile>>(WORLD_BELTS_PATH, {}));
  const out = fn(file);
  writeJson(WORLD_BELTS_PATH, file);
  return out;
}

// ------- the ship positions: the scan intel law's record -------
//
// Space stitch (Nov 21 2026, game/ship-positions.ts): one live
// entry per colony — the hull she is flying now — posted by her
// own session and read by foreign scanners ONLY as presence-grade
// (bearing point + distance band; the law lives in the read).
// Persisted exactly like the belt ledger (singleton row / one
// file); posts go through transactWorldShips so two pilots'
// heartbeats never tear the document.

import { normalizeWorldShips, type WorldShipsFile } from "./ship-positions";

export async function loadWorldShips(): Promise<WorldShipsFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM world_ships WHERE id = 1");
      if (!res.rows.length) return normalizeWorldShips(null);
      return normalizeWorldShips(res.rows[0].data as Partial<WorldShipsFile>);
    } catch (e) {
      console.error("Failed to load world ships (db):", e);
      return normalizeWorldShips(null);
    }
  }
  return normalizeWorldShips(readJson<Partial<WorldShipsFile>>(WORLD_SHIPS_PATH, {}));
}

export async function saveWorldShips(file: WorldShipsFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO world_ships (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
    } catch (e) {
      console.error("Failed to save world ships (db):", e);
    }
    return;
  }
  writeJson(WORLD_SHIPS_PATH, file);
}

/** Run `fn` against the world's ship-position record and persist
 *  the result, atomically (the transactWorldBelts discipline). */
export async function transactWorldShips<T>(fn: (file: WorldShipsFile) => T): Promise<T> {
  if (USE_DB) {
    await ensureTables();
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      const empty = normalizeWorldShips(null) as unknown as object;
      await client.query(
        "INSERT INTO world_ships (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [empty],
      );
      const res = await client.query("SELECT data FROM world_ships WHERE id = 1 FOR UPDATE");
      const file = normalizeWorldShips(res.rows[0]?.data as Partial<WorldShipsFile>);
      const out = fn(file);
      await client.query(
        "INSERT INTO world_ships (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  const file = normalizeWorldShips(readJson<Partial<WorldShipsFile>>(WORLD_SHIPS_PATH, {}));
  const out = fn(file);
  writeJson(WORLD_SHIPS_PATH, file);
  return out;
}

// ------- the wormhole: the world's cycle + the pocket's wear -------
//
// The wormhole (Nov 21 2026, game/wormhole-ledger.ts): one cycle
// per world — her remaining budget and her clock are shared world
// truth, spent by ANY player's pass — and the pocket field's wear
// rides the same file. One versioned document, persisted exactly
// like the world belts above, with passes going through
// transactWorldWormhole so two ships racing her last pounds still
// produce exactly one verdict each, in order.

import { normalizeWorldWormhole, type WorldWormholeFile } from "./wormhole-ledger";

export async function loadWorldWormhole(): Promise<WorldWormholeFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM world_wormhole WHERE id = 1");
      if (!res.rows.length) return normalizeWorldWormhole(null);
      return normalizeWorldWormhole(res.rows[0].data as Partial<WorldWormholeFile>);
    } catch (e) {
      console.error("Failed to load world wormhole (db):", e);
      return normalizeWorldWormhole(null);
    }
  }
  return normalizeWorldWormhole(readJson<Partial<WorldWormholeFile>>(WORLD_WORMHOLE_PATH, {}));
}

export async function saveWorldWormhole(file: WorldWormholeFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO world_wormhole (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
    } catch (e) {
      console.error("Failed to save world wormhole (db):", e);
    }
    return;
  }
  writeJson(WORLD_WORMHOLE_PATH, file);
}

/** Run `fn` against the world's wormhole file and persist the
 *  result, atomically (the transactWorldBelts discipline,
 *  mirrored). */
export async function transactWorldWormhole<T>(fn: (file: WorldWormholeFile) => T): Promise<T> {
  if (USE_DB) {
    await ensureTables();
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      const empty = normalizeWorldWormhole(null) as unknown as object;
      await client.query(
        "INSERT INTO world_wormhole (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [empty],
      );
      const res = await client.query("SELECT data FROM world_wormhole WHERE id = 1 FOR UPDATE");
      const file = normalizeWorldWormhole(res.rows[0]?.data as Partial<WorldWormholeFile>);
      const out = fn(file);
      await client.query(
        "INSERT INTO world_wormhole (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  const file = normalizeWorldWormhole(readJson<Partial<WorldWormholeFile>>(WORLD_WORMHOLE_PATH, {}));
  const out = fn(file);
  writeJson(WORLD_WORMHOLE_PATH, file);
  return out;
}

// ------- the wrecks: the world's salvage file -------
//
// Wrecks + battlefield gear (Nov 21 2026, game/wreck-ledger.ts):
// world objects any salvager may work — one versioned document,
// persisted exactly like the wormhole above, with work going
// through transactWorldWrecks so two ships working the same wreck
// still produce exactly one verdict each, in order. The 48-hour
// settle runs inside load and transact alike (lazy, server UTC).

import { normalizeWorldWrecks, settleWorldWrecks, type WorldWrecksFile } from "./wreck-ledger";

export async function loadWorldWrecks(): Promise<WorldWrecksFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM world_wrecks WHERE id = 1");
      if (!res.rows.length) return normalizeWorldWrecks(null);
      const file = normalizeWorldWrecks(res.rows[0].data as Partial<WorldWrecksFile>);
      settleWorldWrecks(file, Date.now());
      return file;
    } catch (e) {
      console.error("Failed to load world wrecks (db):", e);
      return normalizeWorldWrecks(null);
    }
  }
  const file = normalizeWorldWrecks(readJson<Partial<WorldWrecksFile>>(WORLD_WRECKS_PATH, {}));
  settleWorldWrecks(file, Date.now());
  return file;
}

export async function saveWorldWrecks(file: WorldWrecksFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO world_wrecks (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
    } catch (e) {
      console.error("Failed to save world wrecks (db):", e);
    }
    return;
  }
  writeJson(WORLD_WRECKS_PATH, file);
}

/** Run `fn` against the world's wrecks file and persist the
 *  result, atomically (the transactWorldWormhole discipline,
 *  mirrored). The 48-hour settle runs first, inside the lock. */
export async function transactWorldWrecks<T>(fn: (file: WorldWrecksFile) => T): Promise<T> {
  if (USE_DB) {
    await ensureTables();
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      const empty = normalizeWorldWrecks(null) as unknown as object;
      await client.query(
        "INSERT INTO world_wrecks (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [empty],
      );
      const res = await client.query("SELECT data FROM world_wrecks WHERE id = 1 FOR UPDATE");
      const file = normalizeWorldWrecks(res.rows[0]?.data as Partial<WorldWrecksFile>);
      settleWorldWrecks(file, Date.now());
      const out = fn(file);
      await client.query(
        "INSERT INTO world_wrecks (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  const file = normalizeWorldWrecks(readJson<Partial<WorldWrecksFile>>(WORLD_WRECKS_PATH, {}));
  settleWorldWrecks(file, Date.now());
  const out = fn(file);
  writeJson(WORLD_WRECKS_PATH, file);
  return out;
}

// ------- the Trading Post (game/market.ts) -------
//
// ONE shared document per server, the same singleton discipline as the
// world sites: listings, proceeds owed, deliveries and returns. The
// Postgres path transacts with a row lock so two buyers can never take
// the same listing; the fs fallback's read-modify-write is synchronous.

import { normalizeMarket, type MarketFile } from "./market";

export async function loadMarket(): Promise<MarketFile> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT data FROM world_market WHERE id = 1");
      if (!res.rows.length) return normalizeMarket(null);
      return normalizeMarket(res.rows[0].data as Partial<MarketFile>);
    } catch (e) {
      console.error("Failed to load market (db):", e);
      return normalizeMarket(null);
    }
  }
  return normalizeMarket(readJson<Partial<MarketFile>>(MARKET_PATH, {}));
}

export async function saveMarket(file: MarketFile): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO world_market (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
    } catch (e) {
      console.error("Failed to save market (db):", e);
    }
    return;
  }
  writeJson(MARKET_PATH, file);
}

/** Run `fn` against the server's market document and persist the result,
 *  atomically. `fn` mutates the file in place and returns a value. */
export async function transactMarket<T>(fn: (file: MarketFile) => T): Promise<T> {
  if (USE_DB) {
    await ensureTables();
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      const empty = normalizeMarket(null) as unknown as object;
      await client.query(
        "INSERT INTO world_market (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [empty],
      );
      const res = await client.query("SELECT data FROM world_market WHERE id = 1 FOR UPDATE");
      const file = normalizeMarket(res.rows[0]?.data as Partial<MarketFile>);
      const out = fn(file);
      await client.query(
        "INSERT INTO world_market (id, data) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
        [file as unknown as object],
      );
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  const file = normalizeMarket(readJson<Partial<MarketFile>>(MARKET_PATH, {}));
  const out = fn(file);
  writeJson(MARKET_PATH, file);
  return out;
}

// ------- chat + mail (chat-mail-spec §1 · D7) -------
//
// Six tables, TWO backends, ONE set of rules. Every function below is the single
// place its operation is implemented, so the fs fallback and Postgres cannot
// drift: the same retention, the same eviction, the same hard delete.
//
//   Postgres  — chat_messages · chat_threads · chat_rooms · chat_room_members ·
//               chat_reads · mail_letters (created in ensureTables above).
//   fallback  — data/chat.json, the same six arrays inside one versioned file
//               (mirrors feedback.json). The headless battery runs with no
//               DATABASE_URL, so a Postgres-only table would be untestable.
//
// Rows carry NO presence, NO last-seen and NO receipt: the record is the message
// (D4). `mail_letters.read_at` is the player's OWN read mark on their own letter,
// which is not a receipt back to the sender — the sender can never see it.

/** One voice-presence heartbeat row (wave 2). Ephemeral by design: it is
 *  swept on read once stale and never rendered as history. */
export interface VoicePresenceRow {
  roomKey: string;
  accountId: string;
  colonyName: string;
  /** The member's own client last PROVED its mic open (proof, not a flag). */
  open: boolean;
  /** The member's capture track was live at the last beat. */
  trackLive: boolean;
  beatAt: number;
}

/** One voice signaling envelope (SDP/ICE), addressed to one member and
 *  deleted on delivery. `payload` is the opaque JSON the peers exchanged. */
export interface VoiceSignalRow {
  id: string;
  roomKey: string;
  fromAccount: string;
  toAccount: string;
  kind: "offer" | "answer" | "ice";
  payload: string;
  createdAt: number;
}

/** The fallback backend's whole store: the six tables as arrays, one versioned file. */
export interface ChatFile {
  version: 1;
  messages: ChatMessage[];
  threads: ChatThread[];
  rooms: ChatRoom[];
  members: RoomMember[];
  reads: ChatRead[];
  letters: MailLetter[];
  /** Voice comms heartbeats + undelivered signaling envelopes (wave 2).
   *  Optional so pre-voice chat.json files load untouched. */
  voicePresence?: VoicePresenceRow[];
  voiceSignals?: VoiceSignalRow[];
}
const CHAT_VERSION = 1 as const;

function emptyChat(): ChatFile {
  return { version: CHAT_VERSION, messages: [], threads: [], rooms: [], members: [], reads: [], letters: [] };
}

function readChatFile(): ChatFile {
  const raw = readJson<Partial<ChatFile>>(CHAT_PATH, emptyChat());
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    version: CHAT_VERSION,
    messages: arr<ChatMessage>(raw.messages),
    threads: arr<ChatThread>(raw.threads),
    rooms: arr<ChatRoom>(raw.rooms),
    members: arr<RoomMember>(raw.members),
    reads: arr<ChatRead>(raw.reads),
    letters: arr<MailLetter>(raw.letters),
    voicePresence: arr<VoicePresenceRow>(raw.voicePresence),
    voiceSignals: arr<VoiceSignalRow>(raw.voiceSignals),
  };
}

function writeChatFile(f: ChatFile): void {
  writeJson(CHAT_PATH, f);
}

/** The whole store, read-only — the harness's window into the fallback tables. */
export async function loadChatFile(): Promise<ChatFile> {
  if (USE_DB) {
    return {
      version: CHAT_VERSION,
      messages: await loadChatMessages(undefined, 100_000),
      threads: await loadChatThreadsFor(null),
      rooms: await loadChatRooms(),
      members: await loadMyRoomMemberships(null),
      reads: await loadChatReads(null),
      letters: await loadMailFor(null),
    };
  }
  return readChatFile();
}

// ---- chat_messages --------------------------------------------------------

/** Newest messages of a channel, OLDEST FIRST (the render order). `channel` null = all. */
export async function loadChatMessages(channel?: string, limit = CHAT_RETENTION): Promise<ChatMessage[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = channel
        ? await db().query(
            "SELECT id, channel, account_id, colony_name, lang, body, created_at FROM chat_messages WHERE channel = $1 ORDER BY created_at DESC, id DESC LIMIT $2",
            [channel, limit]
          )
        : await db().query(
            "SELECT id, channel, account_id, colony_name, lang, body, created_at FROM chat_messages ORDER BY created_at DESC, id DESC LIMIT $1",
            [limit]
          );
      const rows = res.rows.map((r) => ({
        id: r.id as string,
        channel: r.channel as string,
        accountId: r.account_id as string,
        colonyName: r.colony_name as string,
        lang: r.lang as string,
        body: r.body as string,
        createdAt: Number(r.created_at),
      }));
      return rows.reverse();
    } catch (e) {
      console.error("Failed to load chat messages (db):", e);
      return [];
    }
  }
  const all = readChatFile().messages
    .filter((m) => (channel === undefined ? true : m.channel === channel))
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  return all.slice(Math.max(0, all.length - limit));
}

export async function appendChatMessage(m: ChatMessage): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO chat_messages (id, channel, account_id, colony_name, lang, body, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING",
        [m.id, m.channel, m.accountId, m.colonyName, m.lang, m.body, m.createdAt]
      );
    } catch (e) {
      console.error("Failed to append chat message (db):", e);
    }
    return;
  }
  const f = readChatFile();
  if (!f.messages.some((x) => x.id === m.id)) f.messages.push(m);
  writeChatFile(f);
}

/**
 * RETENTION (D7): keep the newest `keep` messages of a channel, delete the rest —
 * oldest first. Returns how many rows went, so the caller can log it honestly
 * instead of claiming an eviction that did not happen.
 */
export async function evictChatMessages(channel: string, keep = CHAT_RETENTION): Promise<number> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query(
        `DELETE FROM chat_messages WHERE channel = $1 AND id NOT IN (
           SELECT id FROM chat_messages WHERE channel = $1 ORDER BY created_at DESC, id DESC LIMIT $2
         )`,
        [channel, keep]
      );
      return res.rowCount ?? 0;
    } catch (e) {
      console.error("Failed to evict chat messages (db):", e);
      return 0;
    }
  }
  const f = readChatFile();
  const mine = f.messages
    .filter((m) => m.channel === channel)
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  if (mine.length <= keep) return 0;
  const doomed = new Set(mine.slice(0, mine.length - keep).map((m) => m.id));
  f.messages = f.messages.filter((m) => !doomed.has(m.id));
  writeChatFile(f);
  return doomed.size;
}

/** How many messages this account sent at or after `since` — the per-minute guard. */
export async function countChatMessagesSince(accountId: string, since: number): Promise<number> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query(
        "SELECT COUNT(*)::int AS n FROM chat_messages WHERE account_id = $1 AND created_at >= $2",
        [accountId, since]
      );
      return Number(res.rows[0]?.n ?? 0);
    } catch (e) {
      console.error("Failed to count chat messages (db):", e);
      return 0;
    }
  }
  return readChatFile().messages.filter((m) => m.accountId === accountId && m.createdAt >= since).length;
}

/** The account's most recent message time, or null — the 2-second guard. */
export async function lastChatMessageAt(accountId: string): Promise<number | null> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query(
        "SELECT MAX(created_at) AS t FROM chat_messages WHERE account_id = $1",
        [accountId]
      );
      const t = res.rows[0]?.t;
      return t == null ? null : Number(t);
    } catch (e) {
      console.error("Failed to read last chat message (db):", e);
      return null;
    }
  }
  const mine = readChatFile().messages.filter((m) => m.accountId === accountId);
  if (!mine.length) return null;
  return Math.max(...mine.map((m) => m.createdAt));
}

/**
 * D13 — ACCOUNT DELETION. The account's messages are HARD-DELETED (not blanked:
 * a tombstone with the body still inside would not be a deletion), and every
 * thread it is part of is CLOSED so the other participant keeps their own lines
 * and the thread itself. Nothing else in the store is touched here — the account
 * row and the saves are the caller's business.
 */
export async function deleteChatByAccount(accountId: string): Promise<{ messages: number; threadsClosed: number }> {
  if (USE_DB) {
    try {
      await ensureTables();
      const del = await db().query("DELETE FROM chat_messages WHERE account_id = $1", [accountId]);
      const closed = await db().query(
        "UPDATE chat_threads SET closed_at = $2 WHERE closed_at IS NULL AND (a = $1 OR b = $1)",
        [accountId, Date.now()]
      );
      await db().query("DELETE FROM chat_room_members WHERE account_id = $1", [accountId]);
      await db().query("DELETE FROM chat_reads WHERE account_id = $1", [accountId]);
      await db().query("DELETE FROM mail_letters WHERE to_account = $1 OR from_account = $1", [accountId]);
      return { messages: del.rowCount ?? 0, threadsClosed: closed.rowCount ?? 0 };
    } catch (e) {
      console.error("Failed to delete chat for account (db):", e);
      return { messages: 0, threadsClosed: 0 };
    }
  }
  const f = readChatFile();
  const before = f.messages.length;
  f.messages = f.messages.filter((m) => m.accountId !== accountId);
  let threadsClosed = 0;
  const now = Date.now();
  for (const th of f.threads) {
    if (th.closedAt === null && (th.a === accountId || th.b === accountId)) {
      th.closedAt = now;
      threadsClosed++;
    }
  }
  f.members = f.members.filter((m) => m.accountId !== accountId);
  f.reads = f.reads.filter((r) => r.accountId !== accountId);
  f.letters = f.letters.filter((l) => l.toAccount !== accountId && l.fromAccount !== accountId);
  writeChatFile(f);
  return { messages: before - f.messages.length, threadsClosed };
}

// ---- chat_threads --------------------------------------------------------

/** Threads an account takes part in. `accountId` null = every thread (the harness). */
export async function loadChatThreadsFor(accountId: string | null): Promise<ChatThread[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = accountId
        ? await db().query("SELECT id, a, b, created_at, closed_at FROM chat_threads WHERE a = $1 OR b = $1 ORDER BY created_at ASC", [accountId])
        : await db().query("SELECT id, a, b, created_at, closed_at FROM chat_threads ORDER BY created_at ASC");
      return res.rows.map((r) => ({
        id: r.id as string,
        a: r.a as string,
        b: r.b as string,
        createdAt: Number(r.created_at),
        closedAt: r.closed_at == null ? null : Number(r.closed_at),
      }));
    } catch (e) {
      console.error("Failed to load chat threads (db):", e);
      return [];
    }
  }
  const all = readChatFile().threads.sort((x, y) => x.createdAt - y.createdAt);
  return accountId ? all.filter((t) => t.a === accountId || t.b === accountId) : all;
}

export async function appendChatThread(t: ChatThread): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO chat_threads (id, a, b, created_at, closed_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING",
        [t.id, t.a, t.b, t.createdAt, t.closedAt]
      );
    } catch (e) {
      console.error("Failed to append chat thread (db):", e);
    }
    return;
  }
  const f = readChatFile();
  if (!f.threads.some((x) => x.id === t.id)) f.threads.push(t);
  writeChatFile(f);
}

// ---- chat_rooms + chat_room_members --------------------------------------

export async function loadChatRooms(): Promise<ChatRoom[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT id, name, created_by, created_at FROM chat_rooms ORDER BY created_at ASC");
      return res.rows.map((r) => ({
        id: r.id as string,
        name: r.name as string,
        createdBy: r.created_by as string,
        createdAt: Number(r.created_at),
      }));
    } catch (e) {
      console.error("Failed to load chat rooms (db):", e);
      return [];
    }
  }
  return readChatFile().rooms.sort((x, y) => x.createdAt - y.createdAt);
}

/** Memberships. `accountId` null = every membership (the harness). */
export async function loadMyRoomMemberships(accountId: string | null): Promise<RoomMember[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = accountId
        ? await db().query("SELECT room_id, account_id, joined_at FROM chat_room_members WHERE account_id = $1", [accountId])
        : await db().query("SELECT room_id, account_id, joined_at FROM chat_room_members");
      return res.rows.map((r) => ({
        roomId: r.room_id as string,
        accountId: r.account_id as string,
        joinedAt: Number(r.joined_at),
      }));
    } catch (e) {
      console.error("Failed to load room memberships (db):", e);
      return [];
    }
  }
  const all = readChatFile().members;
  return accountId ? all.filter((m) => m.accountId === accountId) : all;
}

// ---- chat_reads ----------------------------------------------------------

/** An account's read marks. `accountId` null = every mark (the harness). */
export async function loadChatReads(accountId: string | null): Promise<ChatRead[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = accountId
        ? await db().query("SELECT account_id, channel, last_read_at FROM chat_reads WHERE account_id = $1", [accountId])
        : await db().query("SELECT account_id, channel, last_read_at FROM chat_reads");
      return res.rows.map((r) => ({
        accountId: r.account_id as string,
        channel: r.channel as string,
        lastReadAt: Number(r.last_read_at),
      }));
    } catch (e) {
      console.error("Failed to load chat reads (db):", e);
      return [];
    }
  }
  const all = readChatFile().reads;
  return accountId ? all.filter((r) => r.accountId === accountId) : all;
}

/** One read mark, upserted. Never moves backwards — a mark only ever advances. */
export async function saveChatRead(accountId: string, channel: string, lastReadAt: number): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        `INSERT INTO chat_reads (account_id, channel, last_read_at) VALUES ($1, $2, $3)
         ON CONFLICT (account_id, channel) DO UPDATE SET last_read_at = GREATEST(chat_reads.last_read_at, EXCLUDED.last_read_at)`,
        [accountId, channel, lastReadAt]
      );
    } catch (e) {
      console.error("Failed to save chat read (db):", e);
    }
    return;
  }
  const f = readChatFile();
  const existing = f.reads.find((r) => r.accountId === accountId && r.channel === channel);
  if (existing) existing.lastReadAt = Math.max(existing.lastReadAt, lastReadAt);
  else f.reads.push({ accountId, channel, lastReadAt });
  writeChatFile(f);
}

// ---- mail_letters --------------------------------------------------------

/** Letters. `accountId` null = every letter (the harness); otherwise RECEIVED only. */
export async function loadMailFor(accountId: string | null): Promise<MailLetter[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = accountId
        ? await db().query(
            "SELECT id, from_account, from_name, to_account, subject, body, lang, created_at, read_at FROM mail_letters WHERE to_account = $1 ORDER BY created_at ASC",
            [accountId]
          )
        : await db().query(
            "SELECT id, from_account, from_name, to_account, subject, body, lang, created_at, read_at FROM mail_letters ORDER BY created_at ASC"
          );
      return res.rows.map((r) => ({
        id: r.id as string,
        fromAccount: r.from_account as string,
        fromName: r.from_name as string,
        toAccount: r.to_account as string,
        subject: r.subject as string,
        body: r.body as string,
        lang: r.lang as string,
        createdAt: Number(r.created_at),
        readAt: r.read_at == null ? null : Number(r.read_at),
      }));
    } catch (e) {
      console.error("Failed to load mail (db):", e);
      return [];
    }
  }
  const all = readChatFile().letters.sort((x, y) => x.createdAt - y.createdAt);
  return accountId ? all.filter((l) => l.toAccount === accountId) : all;
}

export async function appendMailLetter(l: MailLetter): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO mail_letters (id, from_account, from_name, to_account, subject, body, lang, created_at, read_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (id) DO NOTHING",
        [l.id, l.fromAccount, l.fromName, l.toAccount, l.subject, l.body, l.lang, l.createdAt, l.readAt]
      );
    } catch (e) {
      console.error("Failed to append mail (db):", e);
    }
    return;
  }
  const f = readChatFile();
  if (!f.letters.some((x) => x.id === l.id)) f.letters.push(l);
  writeChatFile(f);
}

/** Stamp a letter read. Only the first read lands — a later stamp never moves it. */
export async function markMailLetterRead(letterId: string, readAt: number): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("UPDATE mail_letters SET read_at = $2 WHERE id = $1 AND read_at IS NULL", [letterId, readAt]);
    } catch (e) {
      console.error("Failed to mark mail read (db):", e);
    }
    return;
  }
  const f = readChatFile();
  const letter = f.letters.find((x) => x.id === letterId);
  if (letter && letter.readAt === null) {
    letter.readAt = readAt;
    writeChatFile(f);
  }
}

// ---- chat_rooms writes (slice A2) -----------------------------------------

export async function appendChatRoom(r: ChatRoom): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO chat_rooms (id, name, created_by, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING",
        [r.id, r.name, r.createdBy, r.createdAt]
      );
    } catch (e) {
      console.error("Failed to append chat room (db):", e);
    }
    return;
  }
  const f = readChatFile();
  if (!f.rooms.some((x) => x.id === r.id)) f.rooms.push(r);
  writeChatFile(f);
}

export async function appendRoomMember(m: RoomMember): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO chat_room_members (room_id, account_id, joined_at) VALUES ($1, $2, $3) ON CONFLICT (room_id, account_id) DO NOTHING",
        [m.roomId, m.accountId, m.joinedAt]
      );
    } catch (e) {
      console.error("Failed to append room member (db):", e);
    }
    return;
  }
  const f = readChatFile();
  if (!f.members.some((x) => x.roomId === m.roomId && x.accountId === m.accountId)) f.members.push(m);
  writeChatFile(f);
}

export async function removeRoomMember(roomId: string, accountId: string): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM chat_room_members WHERE room_id = $1 AND account_id = $2", [roomId, accountId]);
    } catch (e) {
      console.error("Failed to remove room member (db):", e);
    }
    return;
  }
  const f = readChatFile();
  f.members = f.members.filter((x) => !(x.roomId === roomId && x.accountId === accountId));
  writeChatFile(f);
}

// ---- voice comms: presence heartbeats + signaling envelopes -------------

/** Presence older than this is not presence: swept on read, never shown. */
export const VOICE_PRESENCE_TTL_MS = 9_000;

function mapPresenceRow(r: Record<string, unknown>): VoicePresenceRow {
  return {
    roomKey: r.room_key as string,
    accountId: r.account_id as string,
    colonyName: r.colony_name as string,
    open: Number(r.open) === 1,
    trackLive: Number(r.track_live) === 1,
    beatAt: Number(r.beat_at),
  };
}

/** Upsert one member's heartbeat for one room. */
export async function beatVoicePresence(row: VoicePresenceRow): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        `INSERT INTO voice_presence (room_key, account_id, colony_name, open, track_live, beat_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (room_key, account_id) DO UPDATE SET colony_name = $3, open = $4, track_live = $5, beat_at = $6`,
        [row.roomKey, row.accountId, row.colonyName, row.open ? 1 : 0, row.trackLive ? 1 : 0, row.beatAt]
      );
    } catch (e) {
      console.error("Failed to beat voice presence (db):", e);
    }
    return;
  }
  const f = readChatFile();
  const vp = (f.voicePresence ??= []);
  const i = vp.findIndex((x) => x.roomKey === row.roomKey && x.accountId === row.accountId);
  if (i >= 0) vp[i] = row;
  else vp.push(row);
  writeChatFile(f);
}

/**
 * The room's live roster: rows beaten within the TTL. Stale rows are SWEPT
 * here (deleted, not filtered-and-kept) — an expired heartbeat leaves no
 * trace anywhere, by design.
 */
export async function loadVoicePresence(roomKey: string, now: number): Promise<VoicePresenceRow[]> {
  const cutoff = now - VOICE_PRESENCE_TTL_MS;
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM voice_presence WHERE beat_at < $1", [cutoff]);
      const res = await db().query(
        "SELECT room_key, account_id, colony_name, open, track_live, beat_at FROM voice_presence WHERE room_key = $1 ORDER BY beat_at ASC",
        [roomKey]
      );
      return res.rows.map((r) => mapPresenceRow(r as Record<string, unknown>));
    } catch (e) {
      console.error("Failed to load voice presence (db):", e);
      return [];
    }
  }
  const f = readChatFile();
  const before = (f.voicePresence ?? []).length;
  f.voicePresence = (f.voicePresence ?? []).filter((x) => x.beatAt >= cutoff);
  if (f.voicePresence.length !== before) writeChatFile(f);
  return f.voicePresence.filter((x) => x.roomKey === roomKey).sort((a, b) => a.beatAt - b.beatAt);
}

/** Leaving a room removes the heartbeat at once — no lingering ghost row. */
export async function clearVoicePresence(roomKey: string, accountId: string): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM voice_presence WHERE room_key = $1 AND account_id = $2", [roomKey, accountId]);
    } catch (e) {
      console.error("Failed to clear voice presence (db):", e);
    }
    return;
  }
  const f = readChatFile();
  f.voicePresence = (f.voicePresence ?? []).filter((x) => !(x.roomKey === roomKey && x.accountId === accountId));
  writeChatFile(f);
}

/** Append one signaling envelope for one addressee. */
export async function appendVoiceSignal(row: VoiceSignalRow): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        "INSERT INTO voice_signals (id, room_key, from_account, to_account, kind, payload, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING",
        [row.id, row.roomKey, row.fromAccount, row.toAccount, row.kind, row.payload, row.createdAt]
      );
    } catch (e) {
      console.error("Failed to append voice signal (db):", e);
    }
    return;
  }
  const f = readChatFile();
  const vs = (f.voiceSignals ??= []);
  if (!vs.some((x) => x.id === row.id)) vs.push(row);
  writeChatFile(f);
}

/**
 * Take (and delete) the envelopes addressed to one member of one room —
 * delivery consumes them, so a reconnecting peer is never replayed a
 * stale offer. `excludeIds` lets the caller leave envelopes it has
 * already applied but not yet acked; v1 callers take everything.
 */
export async function takeVoiceSignals(roomKey: string, toAccount: string): Promise<VoiceSignalRow[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query(
        "DELETE FROM voice_signals WHERE room_key = $1 AND to_account = $2 RETURNING id, room_key, from_account, to_account, kind, payload, created_at",
        [roomKey, toAccount]
      );
      return res.rows.map((r) => ({
        id: r.id as string,
        roomKey: r.room_key as string,
        fromAccount: r.from_account as string,
        toAccount: r.to_account as string,
        kind: r.kind as VoiceSignalRow["kind"],
        payload: r.payload as string,
        createdAt: Number(r.created_at),
      }));
    } catch (e) {
      console.error("Failed to take voice signals (db):", e);
      return [];
    }
  }
  const f = readChatFile();
  const mine = (f.voiceSignals ?? []).filter((x) => x.roomKey === roomKey && x.toAccount === toAccount);
  if (mine.length > 0) {
    f.voiceSignals = (f.voiceSignals ?? []).filter((x) => !(x.roomKey === roomKey && x.toAccount === toAccount));
    writeChatFile(f);
  }
  return mine.sort((a, b) => a.createdAt - b.createdAt);
}

/** Close a thread (D13's shape): the first close wins; a closed thread keeps its lines. */
export async function closeChatThread(threadId: string, closedAt: number): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("UPDATE chat_threads SET closed_at = $2 WHERE id = $1 AND closed_at IS NULL", [threadId, closedAt]);
    } catch (e) {
      console.error("Failed to close chat thread (db):", e);
    }
    return;
  }
  const f = readChatFile();
  const thread = f.threads.find((x) => x.id === threadId);
  if (thread && thread.closedAt === null) {
    thread.closedAt = closedAt;
    writeChatFile(f);
  }
}

// ---- shared comms pool (owner Nov 12 2026) --------------------------------
//
// The share LEDGER: flat rows, one per (account, normalized phrase).
// The pool's aggregate/promotion math (game/war/command-pool.ts) reads
// these rows whole — the pool is beta-scale and the floor read is
// client-cached for a day, so a full read is the honest cheap shape.
// Retraction is real: un-sharing deletes rows, and the computed floor
// forgets the account on the next read.

export interface PoolShareRow {
  accountId: string;
  /** Normalized phrase — the aggregate key. */
  phrase: string;
  phraseDisplay: string;
  templateId: string;
  addresseeKind: string;
  dir: string | null;
  paces: number | null;
  coverVector: string | null;
  createdAt: number;
}

interface CommandPoolFile {
  version: 1;
  shares: PoolShareRow[];
}

function readCommandPoolFile(): CommandPoolFile {
  return readJson<CommandPoolFile>(COMMAND_POOL_PATH, { version: 1, shares: [] });
}

function writeCommandPoolFile(f: CommandPoolFile): void {
  writeJson(COMMAND_POOL_PATH, f);
}

/** Insert or replace one account's share of one phrase (idempotent —
 *  a re-send changes nothing but the standing template). */
export async function upsertPoolShare(row: PoolShareRow): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query(
        `INSERT INTO command_pool_shares (account_id, phrase, phrase_display, template_id, addressee_kind, dir, paces, cover_vector, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (account_id, phrase) DO UPDATE SET
           phrase_display = EXCLUDED.phrase_display,
           template_id = EXCLUDED.template_id,
           addressee_kind = EXCLUDED.addressee_kind,
           dir = EXCLUDED.dir,
           paces = EXCLUDED.paces,
           cover_vector = EXCLUDED.cover_vector,
           created_at = EXCLUDED.created_at`,
        [row.accountId, row.phrase, row.phraseDisplay, row.templateId, row.addresseeKind, row.dir, row.paces, row.coverVector, row.createdAt]
      );
    } catch (e) {
      console.error("Failed to upsert pool share (db):", e);
    }
    return;
  }
  const f = readCommandPoolFile();
  const i = f.shares.findIndex((x) => x.accountId === row.accountId && x.phrase === row.phrase);
  if (i >= 0) f.shares[i] = row;
  else f.shares.push(row);
  writeCommandPoolFile(f);
}

/** Retract one account's share of one phrase (a deleted command). */
export async function deletePoolShare(accountId: string, phrase: string): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM command_pool_shares WHERE account_id = $1 AND phrase = $2", [accountId, phrase]);
    } catch (e) {
      console.error("Failed to delete pool share (db):", e);
    }
    return;
  }
  const f = readCommandPoolFile();
  const next = f.shares.filter((x) => !(x.accountId === accountId && x.phrase === phrase));
  if (next.length !== f.shares.length) writeCommandPoolFile({ version: 1, shares: next });
}

/** Retract EVERYTHING an account shares (the switch turned off). */
export async function deleteAllPoolShares(accountId: string): Promise<void> {
  if (USE_DB) {
    try {
      await ensureTables();
      await db().query("DELETE FROM command_pool_shares WHERE account_id = $1", [accountId]);
    } catch (e) {
      console.error("Failed to delete all pool shares (db):", e);
    }
    return;
  }
  const f = readCommandPoolFile();
  const next = f.shares.filter((x) => x.accountId !== accountId);
  if (next.length !== f.shares.length) writeCommandPoolFile({ version: 1, shares: next });
}

/** How many phrases one account currently shares (the verb's cap). */
export async function countPoolShares(accountId: string): Promise<number> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT COUNT(*)::int AS n FROM command_pool_shares WHERE account_id = $1", [accountId]);
      return Number(res.rows[0]?.n ?? 0);
    } catch (e) {
      console.error("Failed to count pool shares (db):", e);
      return 0;
    }
  }
  return readCommandPoolFile().shares.filter((x) => x.accountId === accountId).length;
}

/** Does this account already share this (normalized) phrase? */
export async function hasPoolShare(accountId: string, phrase: string): Promise<boolean> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query("SELECT 1 FROM command_pool_shares WHERE account_id = $1 AND phrase = $2 LIMIT 1", [accountId, phrase]);
      return res.rows.length > 0;
    } catch (e) {
      console.error("Failed to check pool share (db):", e);
      return false;
    }
  }
  return readCommandPoolFile().shares.some((x) => x.accountId === accountId && x.phrase === phrase);
}

// ------- phone push subscriptions (STRIKE-NOTIFICATIONS-AUDIT §4) -------
// One row per device endpoint, owned by an account. The fallback
// backend mirrors the table in data/push-subscriptions.json (the
// beta-signups one-file shape), so the headless battery exercises the
// identical rules. Keys (p256dh/auth) are the subscription's own
// encryption material — they are how the push service expects to be
// addressed, stored nowhere else, and never logged.
export interface PushSubscriptionRecord {
  endpoint: string;
  accountId: string;
  p256dh: string;
  auth: string;
  createdAt: number;
  lastSeenAt: number | null;
}
export interface PushSubscriptionsFile {
  version: 1;
  subscriptions: PushSubscriptionRecord[];
}
const PUSH_SUBSCRIPTIONS_VERSION = 1 as const;

function readPushSubscriptionsFile(): PushSubscriptionRecord[] {
  const f = readJson<Partial<PushSubscriptionsFile>>(PUSH_SUBSCRIPTIONS_PATH, {
    version: PUSH_SUBSCRIPTIONS_VERSION,
    subscriptions: [],
  });
  return Array.isArray(f?.subscriptions) ? f.subscriptions : [];
}

/** Insert or refresh one device subscription for an account. The
 *  endpoint is the key: a browser re-subscribing (key rotation, a
 *  second colony on the same account) replaces the row wholesale. */
export async function savePushSubscription(
  accountId: string,
  sub: { endpoint: string; p256dh: string; auth: string },
  now: number,
): Promise<void> {
  if (USE_DB) {
    await ensureTables();
    await db().query(
      `INSERT INTO push_subscriptions (endpoint, account_id, p256dh, auth, created_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, $5)
       ON CONFLICT (endpoint) DO UPDATE SET
         account_id = EXCLUDED.account_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth,
         last_seen_at = EXCLUDED.last_seen_at`,
      [sub.endpoint, accountId, sub.p256dh, sub.auth, now],
    );
    return;
  }
  const subs = readPushSubscriptionsFile().filter((s) => s.endpoint !== sub.endpoint);
  subs.push({
    endpoint: sub.endpoint,
    accountId,
    p256dh: sub.p256dh,
    auth: sub.auth,
    createdAt: now,
    lastSeenAt: now,
  });
  writeJson(PUSH_SUBSCRIPTIONS_PATH, { version: PUSH_SUBSCRIPTIONS_VERSION, subscriptions: subs });
}

/** Every device subscription an account holds (phone, desktop, …). */
export async function listPushSubscriptions(accountId: string): Promise<PushSubscriptionRecord[]> {
  if (USE_DB) {
    await ensureTables();
    const res = await db().query(
      "SELECT endpoint, account_id, p256dh, auth, created_at, last_seen_at FROM push_subscriptions WHERE account_id = $1 ORDER BY created_at ASC",
      [accountId],
    );
    return res.rows.map((r: { endpoint: string; account_id: string; p256dh: string; auth: string; created_at: unknown; last_seen_at: unknown }) => ({
      endpoint: r.endpoint,
      accountId: r.account_id,
      p256dh: r.p256dh,
      auth: r.auth,
      createdAt: Number(r.created_at),
      lastSeenAt: r.last_seen_at === null || r.last_seen_at === undefined ? null : Number(r.last_seen_at),
    }));
  }
  return readPushSubscriptionsFile().filter((s) => s.accountId === accountId);
}

/** Remove one subscription by endpoint — the unsubscribe door and the
 *  sender's dead-endpoint prune both land here. */
export async function removePushSubscription(endpoint: string): Promise<void> {
  if (USE_DB) {
    await ensureTables();
    await db().query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]);
    return;
  }
  const subs = readPushSubscriptionsFile().filter((s) => s.endpoint !== endpoint);
  writeJson(PUSH_SUBSCRIPTIONS_PATH, { version: PUSH_SUBSCRIPTIONS_VERSION, subscriptions: subs });
}

/** Account deletion takes the subscriptions with it (the
 *  revokeAllSessions sweep's sibling — api.ts purgeAccount). */
export async function deletePushSubscriptionsForAccount(accountId: string): Promise<void> {
  if (USE_DB) {
    await ensureTables();
    await db().query("DELETE FROM push_subscriptions WHERE account_id = $1", [accountId]);
    return;
  }
  const subs = readPushSubscriptionsFile().filter((s) => s.accountId !== accountId);
  writeJson(PUSH_SUBSCRIPTIONS_PATH, { version: PUSH_SUBSCRIPTIONS_VERSION, subscriptions: subs });
}

/** The whole ledger — the aggregate's input. */
export async function loadPoolShares(): Promise<PoolShareRow[]> {
  if (USE_DB) {
    try {
      await ensureTables();
      const res = await db().query(
        "SELECT account_id, phrase, phrase_display, template_id, addressee_kind, dir, paces, cover_vector, created_at FROM command_pool_shares"
      );
      return res.rows.map((r) => ({
        accountId: r.account_id as string,
        phrase: r.phrase as string,
        phraseDisplay: r.phrase_display as string,
        templateId: r.template_id as string,
        addresseeKind: r.addressee_kind as string,
        dir: (r.dir as string | null) ?? null,
        paces: r.paces === null || r.paces === undefined ? null : Number(r.paces),
        coverVector: (r.cover_vector as string | null) ?? null,
        createdAt: Number(r.created_at),
      }));
    } catch (e) {
      console.error("Failed to load pool shares (db):", e);
      return [];
    }
  }
  return readCommandPoolFile().shares;
}
