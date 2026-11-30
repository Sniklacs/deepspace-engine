// ============================================================================
// PRESENCE — the avatar stands in the field (owner, Nov 8 2026; built
// Nov 9 2026 on his "build and pour it all").
//
// THE DOCTRINE, as this module keeps it:
//   · EXIT ANYWHERE: leaving the game needs no door. The in-world door
//     still moves the BODY home — a completed step through it clears
//     the stand here; nothing else does.
//   · THE 1-MINUTE GHOST: on exit — clean logout, yank, or crash
//     alike — the avatar STAYS in the field, standing where he stood,
//     VULNERABLE, for 60 seconds of server clock, then disappears.
//     The avatar does not fight back. The window is judged HERE, on
//     the server's clock, from server-stamped times: a client can
//     report a stand, but it can never extend its own ghost.
//   · RETURN TO THE SPOT: the stand is server-held and persists
//     across sessions, so a player who logs back in goes right back
//     to his avatar on the ground. The ghost expiring removes the
//     avatar from the FIELD (other eyes, the world's record) — it
//     does not move his return spot.
//   · LEAVE THE AVATAR, RUN THE GAME: body and attention are separate
//     records. His session can be live (heartbeat fresh) while his
//     attention is anywhere in the game; the stand simply stands.
//     Attention is judged from the stand reports' freshness: the
//     ground view reports while he stands on it; when the reports
//     stop but the heartbeat continues, his attention is elsewhere.
//   · THE POKE: an unattended avatar (attention away, or its player
//     gone) can be poked. The poke is written into the TARGET's own
//     record by the server — named (who) and placed (the ground the
//     avatar stands on) — and surfaces wherever his attention is.
//
// THE SAVE IT RIDES: GameState itself (types.ts `presence`), exactly
// the vehicleMachines pattern — one sanitizing server verb writes the
// stand (api.ts presenceStandFn), the heartbeat verb stamps liveness,
// logout stamps the leave, and every read resolves through
// resolvePresence so a corrupt or stale block degrades to "no stand"
// and NEVER fails a load.
//
// PENCILS (owner grades; each is one named constant below):
//   · GHOST_MS — the ghost window itself: 60 s, his words verbatim.
//   · The window runs on SAFE ground too (his words read blanket).
//   · Squad behaviour toward a ghost: squads hold position and do
//     not engage for the ghost (no code reads a ghost yet — the
//     ground fight is the owner's own client scene in v1; the rule
//     is recorded here so the first judge that meets a ghost
//     inherits it).
//   · POKE_COOLDOWN_MS — one poke per poker per target per minute.
//   · PRESENCE_OFFLINE_JUDGE_MS — heartbeat silence after which a
//     session is judged gone (the yank/crash path: no logout stamp
//     ever arrives, so the ghost is judged from the last stamp the
//     server actually holds — he stood vulnerable from the moment
//     he vanished, not from when the judge noticed).
//
// THE GHOST-FALL HOOK (named seam, NOT faked): `fellAt` is the field
// the first judge that can fell a ghost writes. In v1 NO writer
// exists: ground combat is per-player and client-run, and raids
// resolve on the war layer, not against a standing avatar — so
// nothing in the world can reach a ghost yet. The field, the
// resolver's `fell` read, and the return path's answer (the existing
// down-report flow) are built and pinned; the writer lands with the
// first shared-ground or raid-vs-avatar judge.
// ============================================================================

import type { T } from "./i18n/types";

/** THE GHOST WINDOW (owner's words: one minute). Server clock. */
export const GHOST_MS = 60_000;
/** Heartbeat silence after which a session is judged GONE — the
 *  yank/crash judge. The client heartbeat rides ~15 s; three missed
 *  beats judge the session dead. Pencil. */
export const PRESENCE_OFFLINE_JUDGE_MS = 45_000;
/** A stand report fresher than this means his attention is ON the
 *  ground (the ground view reports every few seconds while it
 *  stands). Older, with a live session, = attention elsewhere.
 *  Pencil. */
export const PRESENCE_STAND_FRESH_MS = 15_000;
/** One poke per poker per target per this window. Pencil. */
export const POKE_COOLDOWN_MS = 60_000;
/** The poke inbox keeps at most this many (oldest drop first). */
export const POKE_INBOX_MAX = 20;
/** Stand labels/ids are short names, never prose. */
const STAND_TEXT_MAX = 80;
/** A stand coordinate's sanity bound (metres) — grounds vary (a
 *  section is ~1.6 km, a world is not); the ground view clamps to
 *  its own field on entry regardless. This only refuses nonsense. */
const STAND_COORD_MAX = 1_000_000;

// ---- the record ---------------------------------------------------------------

/** Where the avatar stands: a ground (its record id — the home
 *  ground, a beachhead, a site ground, a sub-colony section), the
 *  pose on it, and the ground's own name for the state lines. */
export interface PresenceStand {
  groundId: string;
  groundLabel: string;
  x: number;
  z: number;
  /** Ground-model yaw convention (Pose.yaw). */
  yaw: number;
}

/** One poke, delivered into the target's record: who poked, and the
 *  ground his avatar stands on (placed — HIS place, from HIS stand,
 *  never the poker's guess). */
export interface PresencePoke {
  fromGameId: string;
  fromName: string;
  groundLabel: string;
  at: number;
  seen: boolean;
}

export interface PresenceState {
  stand: PresenceStand | null;
  /** Server time of the last stand report. */
  standAt: number;
  /** Server time of the last liveness stamp (heartbeat / any
   *  presence verb / login). 0 = never stamped. */
  lastSeenAt: number;
  /** Server time of an explicit logout, or null. The ghost is
   *  judged from the LATER of this and lastSeenAt, so a yank after
   *  a re-login still starts from the true last stamp. */
  leftAt: number | null;
  /** THE GHOST-FALL HOOK: server time a judge felled the ghost, or
   *  null. NO WRITER EXISTS IN v1 — see the header seam. */
  fellAt: number | null;
  pokes: PresencePoke[];
  /** Last poke time per target gameId, on the POKER's record —
   *  the cooldown ledger. */
  pokeSentAt: Record<string, number>;
}

/** The colony shape this module works on — structural, the
 *  vehicle-persistence holder pattern: never imports GameState. */
export interface PresenceHolder {
  presence?: PresenceState | null;
}

export function emptyPresence(): PresenceState {
  return {
    stand: null,
    standAt: 0,
    lastSeenAt: 0,
    leftAt: null,
    fellAt: null,
    pokes: [],
    pokeSentAt: {},
  };
}

// ---- sanitize (tolerant: anything untrue reads as absent) ----------------------

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function clampCoord(v: number): number {
  return Math.max(-STAND_COORD_MAX, Math.min(STAND_COORD_MAX, v));
}

function shortText(v: unknown): string {
  return typeof v === "string" ? v.slice(0, STAND_TEXT_MAX) : "";
}

function normYaw(v: number): number {
  const twoPi = Math.PI * 2;
  const r = v % twoPi;
  return r < 0 ? r + twoPi : r;
}

/** A stand worth keeping: a named ground and finite pose numbers.
 *  Anything else reads as no stand at all. */
export function sanitizePresenceStand(raw: unknown): PresenceStand | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const groundId = shortText(r.groundId);
  if (!groundId) return null;
  if (typeof r.x !== "number" || !Number.isFinite(r.x)) return null;
  if (typeof r.z !== "number" || !Number.isFinite(r.z)) return null;
  return {
    groundId,
    groundLabel: shortText(r.groundLabel) || groundId,
    x: clampCoord(r.x),
    z: clampCoord(r.z),
    yaw: normYaw(finiteOr(r.yaw, 0)),
  };
}

function sanitizePoke(raw: unknown): PresencePoke | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const fromGameId = shortText(r.fromGameId);
  const fromName = shortText(r.fromName);
  if (!fromGameId || !fromName) return null;
  return {
    fromGameId,
    fromName,
    groundLabel: shortText(r.groundLabel),
    at: Math.max(0, Math.trunc(finiteOr(r.at, 0))),
    seen: r.seen === true,
  };
}

/** Read a holder's presence, backfilling a clean record when absent
 *  or corrupt. Mutates the holder (the ensure pattern) and returns
 *  the record — safe to call on every load. */
export function ensurePresence(holder: PresenceHolder): PresenceState {
  const raw = holder.presence;
  if (!raw || typeof raw !== "object") {
    holder.presence = emptyPresence();
    return holder.presence;
  }
  const pokeSentAt: Record<string, number> = {};
  if (raw.pokeSentAt && typeof raw.pokeSentAt === "object") {
    for (const [k, v] of Object.entries(raw.pokeSentAt)) {
      const t = finiteOr(v, 0);
      if (k && t > 0) pokeSentAt[k.slice(0, STAND_TEXT_MAX)] = Math.trunc(t);
    }
  }
  const clean: PresenceState = {
    stand: sanitizePresenceStand(raw.stand),
    standAt: Math.max(0, Math.trunc(finiteOr(raw.standAt, 0))),
    lastSeenAt: Math.max(0, Math.trunc(finiteOr(raw.lastSeenAt, 0))),
    leftAt:
      typeof raw.leftAt === "number" && Number.isFinite(raw.leftAt) && raw.leftAt > 0
        ? Math.trunc(raw.leftAt)
        : null,
    fellAt:
      typeof raw.fellAt === "number" && Number.isFinite(raw.fellAt) && raw.fellAt > 0
        ? Math.trunc(raw.fellAt)
        : null,
    pokes: Array.isArray(raw.pokes)
      ? raw.pokes.map(sanitizePoke).filter((p): p is PresencePoke => p !== null).slice(-POKE_INBOX_MAX)
      : [],
    pokeSentAt,
  };
  holder.presence = clean;
  return clean;
}

// ---- writers -------------------------------------------------------------------

/** The ground view's word: the avatar stands HERE (or, with null,
 *  he stepped through the door / fell — the body is off the field
 *  and the stand is done). Stamps liveness with the same stroke:
 *  a stand report is proof of a live session. */
export function recordStand(holder: PresenceHolder, stand: PresenceStand | null, now: number): PresenceState {
  const p = ensurePresence(holder);
  p.stand = stand ? sanitizePresenceStand(stand) : null;
  p.standAt = stand ? now : p.standAt;
  if (!stand) {
    // The body came home (or fell): no ghost, no return spot — the
    // door and the down flow own what happens next.
    p.leftAt = null;
    p.fellAt = null;
  }
  p.lastSeenAt = now;
  return p;
}

/** The heartbeat's word: this session is alive right now. */
export function stampSeen(holder: PresenceHolder, now: number): PresenceState {
  const p = ensurePresence(holder);
  p.lastSeenAt = now;
  return p;
}

/** The logout verb's word: he left on purpose. If a stand exists
 *  the ghost starts NOW (server time); the resolver judges the
 *  window from here. A logout with no stand is just a logout. */
export function markLeft(holder: PresenceHolder, now: number): PresenceState {
  const p = ensurePresence(holder);
  p.lastSeenAt = now;
  if (p.stand) p.leftAt = now;
  return p;
}

// ---- the resolver ---------------------------------------------------------------

/**
 *  home  — no stand: the avatar is not in the field.
 *  field — session live, attention on the ground (fresh stand reports).
 *  away  — session live, attention elsewhere in the game; the avatar
 *          stands unattended (the leave-the-avatar state).
 *  ghost — session gone, inside the 60 s window: the avatar stands
 *          in the field, vulnerable, its player gone.
 *  gone  — session gone, window spent: the avatar has disappeared
 *          from the field. The stand persists as his RETURN SPOT
 *          (presence persists across sessions) — "gone" is the
 *          field's truth, not the record's erasure.
 */
export type PresenceMode = "home" | "field" | "away" | "ghost" | "gone";

export interface PresenceView {
  mode: PresenceMode;
  /** The stand, when one stands (any mode but "home"). */
  stand: PresenceStand | null;
  /** Ghost time left, ms (mode "ghost" only; else 0). */
  ghostMsLeft: number;
  /** How long the avatar has stood unattended, ms (away/ghost/gone;
   *  measured from the later of the last stand report and the
   *  leave). 0 when attended or home. */
  unattendedMs: number;
  /** The ghost fell while he was gone (the fellAt hook — always
   *  false in v1: no writer exists; see the header seam). */
  fell: boolean;
  /** Unseen pokes waiting for him. */
  pokesUnseen: number;
  pokes: PresencePoke[];
}

export function resolvePresence(holder: PresenceHolder, now: number): PresenceView {
  const p = ensurePresence(holder);
  const unseen = p.pokes.filter((k) => !k.seen).length;
  if (!p.stand) {
    return { mode: "home", stand: null, ghostMsLeft: 0, unattendedMs: 0, fell: false, pokesUnseen: unseen, pokes: p.pokes };
  }
  // A session is alive on fresh stamps — but an explicit leave ends
  // it at once: the ghost must read GHOST from the leave, not "away"
  // until the judge window lapses. A stamp AFTER the leave (a new
  // login's heartbeat) is a new session's life and revives it.
  const sessionAlive =
    p.lastSeenAt > 0 &&
    (p.leftAt === null || p.lastSeenAt > p.leftAt) &&
    now - p.lastSeenAt <= PRESENCE_OFFLINE_JUDGE_MS;
  if (sessionAlive) {
    const attended = now - p.standAt <= PRESENCE_STAND_FRESH_MS;
    return {
      mode: attended ? "field" : "away",
      stand: p.stand,
      ghostMsLeft: 0,
      unattendedMs: attended ? 0 : Math.max(0, now - p.standAt),
      fell: p.fellAt !== null,
      pokesUnseen: unseen,
      pokes: p.pokes,
    };
  }
  // Session gone: the ghost runs from the last true stamp — the
  // explicit leave when there is one, else the last sign of life.
  const ghostStart = Math.max(p.leftAt ?? 0, p.lastSeenAt);
  const ghostEnd = ghostStart + GHOST_MS;
  if (ghostStart > 0 && now < ghostEnd) {
    return {
      mode: "ghost",
      stand: p.stand,
      ghostMsLeft: ghostEnd - now,
      unattendedMs: Math.max(0, now - ghostStart),
      fell: p.fellAt !== null,
      pokesUnseen: unseen,
      pokes: p.pokes,
    };
  }
  return {
    mode: "gone",
    stand: p.stand,
    ghostMsLeft: 0,
    unattendedMs: ghostStart > 0 ? Math.max(0, now - ghostStart) : 0,
    fell: p.fellAt !== null,
    pokesUnseen: unseen,
    pokes: p.pokes,
  };
}

/** THE STAND LINE (owner, Nov 12 2026): the one sentence that says
 *  where the avatar stands and how long unattended — worded ONCE,
 *  here, because two surfaces carry it: the shell's floating Return
 *  (components/ReturnToAvatar.tsx) and a scene whose own door has
 *  claimed the return (game/surface-door.ts — the Cradle's door
 *  slot). Same view in, same line out; a wording fix lands in both
 *  places or neither. Null when no stand stands. */
export function presenceStandLine(view: PresenceView, t: T): string | null {
  const stand = view.stand;
  if (!stand) return null;
  const mins = Math.floor(view.unattendedMs / 60_000);
  return view.mode === "ghost"
    ? t("presence.lineGhost", "Your avatar stands on {ground} — gone in {sec}s", {
        ground: stand.groundLabel,
        sec: Math.max(0, Math.ceil(view.ghostMsLeft / 1000)),
      })
    : view.mode === "gone"
      ? t("presence.lineGone", "Your avatar has left {ground} — the spot is kept", { ground: stand.groundLabel })
      : view.mode === "away"
        ? mins >= 1
          ? t("presence.lineAway", "Your avatar stands on {ground} — away {mins} min", {
              ground: stand.groundLabel,
              mins,
            })
          : t("presence.lineAwayNow", "Your avatar stands on {ground} — you just stepped away", {
              ground: stand.groundLabel,
            })
        : t("presence.lineStands", "Your avatar stands on {ground}", { ground: stand.groundLabel });
}

/** The Hall's whitelist read of another colony's presence — the
 *  transparency discipline: presence-grade only. Whether an avatar
 *  stands unattended, and the NAME of the ground it stands on.
 *  Never coordinates, never times, never the stand itself. */
export function presencePublicSummary(
  holder: PresenceHolder,
  now: number,
): { unattended: boolean; groundLabel: string | null } {
  const view = resolvePresence(holder, now);
  const unattended = view.mode === "away" || view.mode === "ghost" || view.mode === "gone";
  return { unattended, groundLabel: unattended ? (view.stand?.groundLabel ?? null) : null };
}

// ---- the poke --------------------------------------------------------------------

export type PokeResult = { ok: true } | { ok: false; error: string };

/** Judge and deliver a poke. The target must stand UNATTENDED
 *  (away / ghost / gone) — you cannot poke a man who is standing at
 *  his own avatar. The poker pays the cooldown on his own record.
 *  On success the poke lands in the TARGET's inbox, placed by the
 *  target's own stand label. Both records are the caller's to save. */
export function tryPoke(
  target: PresenceHolder,
  poker: PresenceHolder,
  poke: { fromGameId: string; fromName: string; targetGameId: string },
  now: number,
): PokeResult {
  const view = resolvePresence(target, now);
  const t = ensurePresence(target);
  if (!t.stand || view.mode === "home") {
    return { ok: false, error: "His avatar isn't standing in the field." };
  }
  if (view.mode === "field") {
    return { ok: false, error: "He's at his avatar right now — no poke needed." };
  }
  const p = ensurePresence(poker);
  const last = p.pokeSentAt[poke.targetGameId] ?? 0;
  if (now - last < POKE_COOLDOWN_MS) {
    return { ok: false, error: "You poked him a moment ago — give it a minute." };
  }
  p.pokeSentAt[poke.targetGameId] = now;
  t.pokes.push({
    fromGameId: shortText(poke.fromGameId),
    fromName: shortText(poke.fromName) || "A commander",
    groundLabel: t.stand.groundLabel,
    at: now,
    seen: false,
  });
  if (t.pokes.length > POKE_INBOX_MAX) t.pokes = t.pokes.slice(-POKE_INBOX_MAX);
  return { ok: true };
}

/** His word that the waiting pokes have reached his eyes. */
export function markPokesSeen(holder: PresenceHolder): PresenceState {
  const p = ensurePresence(holder);
  for (const k of p.pokes) k.seen = true;
  return p;
}
