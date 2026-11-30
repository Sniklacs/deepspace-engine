// push-outbox.ts — PENDING PUSHES: the outbox slice the strike hooks
// write and the persisting handlers drain (STRIKE-NOTIFICATIONS-AUDIT
// §5 step 6 — the queueAllianceFx shape, applied to phone push).
//
// WHY AN OUTBOX: engine.advance() is pure game logic and never learns
// the accountId — it cannot send anything. So the hooks inside advance
// QUEUE a fully-composed push on the state, and the api.ts handlers
// that own the account (getState, withColony, saveActiveState) drain
// the queue, persist the cleared state, and hand the entries to the
// sender (game/push-send.ts). A queued push is composed SERVER-SIDE at
// queue time from disclosure-gated fields only — the sender invents
// no words, and the client never sees the queue (publicState strips
// it, like allianceFx).
//
// EXACTLY-ONCE rides the game's own stamps, never this module's
// bookkeeping: the warning queues only on the tick the klaxon fires
// (alarmFired is stamped by the same sweep), the landing only on
// the tick the strike flips inbound → landed (the flip itself is
// the stamp — a landed strike never re-enters the landing path),
// the settlement only inside settleChorusStrike's once-only region
// (the settled stamp lands before any stake moves). The tag dedupe
// here is a second belt, not the mechanism.
//
// DISCLOSURE (audit §3): the warning composes from the fired
// RaidAlarm and NOTHING else — the alarm object is itself the
// stage-gated truth. Stage 1 (presence): signature + node + ETA.
// Stage 2 (identity): + "The Chorus". Stage 3 (full): + troop count.
// The strike's GRADE is never klaxon intel at any stage (the
// RaidAlarm carries no grade field) and its ORIGIN SITE is never
// named in a warning. The overlay's hardcoded headline string is NOT
// mirrored — the alarm's DATA is.
// THE LANDING is not under this law at all: it is an EVENT on the
// colony's own ground, not intel — the klaxon gate governs what the
// satellites can see coming, and a landing needs no seeing. Hans's
// strike (Nov 24 2026): two warnings — when the klaxon goes off AND
// when they hit — going out to EVERYBODY, playing or not, blind or
// not, "that way it doesn't get missed, nobody complains." NO
// active-session suppression exists anywhere in this pipe, for any
// kind — he struck that down by name.
import type { GameState } from "./types";
import type { RaidAlarm } from "./raid-protocol";

export type PendingPushKind = "strike-warning" | "strike-landed" | "strike-settled";

export interface PendingPush {
  kind: PendingPushKind;
  /** Web Push tag (one live notification per event) AND the outbox
   *  dedupe key: `strike-warning:<raidId>` / `strike-settled:<id>`. */
  tag: string;
  title: string;
  body: string;
  /** Where a tap lands the player: the play surface — the klaxon
   *  overlay and the mailbox both stand there. */
  url: string;
  /** Warning only: the strike's touchdown (epoch ms). The flusher
   *  drops a warning whose moment has passed — the lazy clock (§6)
   *  can drain an outbox late, and a past-due warning is no warning. */
  landsAt?: number;
  queuedAt: number;
}

/** The outbox never grows teeth: pushes are ephemeral, and a queue
 *  deeper than this means the drain has been failing for a while —
 *  the oldest fall off rather than piling into a save forever. */
export const PENDING_PUSHES_MAX = 8;

function cleanPush(raw: unknown): PendingPush | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<PendingPush>;
  if (r.kind !== "strike-warning" && r.kind !== "strike-landed" && r.kind !== "strike-settled") return null;
  if (typeof r.tag !== "string" || !r.tag) return null;
  if (typeof r.title !== "string" || !r.title) return null;
  if (typeof r.body !== "string") return null;
  if (typeof r.url !== "string" || !r.url) return null;
  const out: PendingPush = {
    kind: r.kind,
    tag: r.tag,
    title: r.title,
    body: r.body,
    url: r.url,
    queuedAt: typeof r.queuedAt === "number" && Number.isFinite(r.queuedAt) ? r.queuedAt : 0,
  };
  if (typeof r.landsAt === "number" && Number.isFinite(r.landsAt) && r.landsAt > 0) {
    out.landsAt = r.landsAt;
  }
  return out;
}

/** Read the outbox, repairing it in place (timer scar discipline:
 *  non-records drop, never throw on the read path). */
export function ensurePendingPushes(state: GameState): PendingPush[] {
  const raw = (state as { pendingPushes?: unknown }).pendingPushes;
  const list: PendingPush[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const clean = cleanPush(entry);
      if (clean) list.push(clean);
    }
  }
  state.pendingPushes = list.slice(-PENDING_PUSHES_MAX);
  return state.pendingPushes;
}

/** Queue one composed push. Same tag = same event: a replayed tick
 *  that somehow reaches the hook twice still queues exactly one. */
export function queuePush(state: GameState, push: PendingPush): void {
  const list = ensurePendingPushes(state);
  if (list.some((p) => p.tag === push.tag)) return;
  list.push(push);
  state.pendingPushes = list.slice(-PENDING_PUSHES_MAX);
}

/** Drain the queue (returns and clears). The draining handler owns
 *  persistence of the cleared state and the send itself. */
export function drainPendingPushes(state: GameState): PendingPush[] {
  const out = ensurePendingPushes(state);
  state.pendingPushes = [];
  return out;
}

// ---------------------------------------------------------------------------
// Copy — composed from gated fields only (audit §3).
// ---------------------------------------------------------------------------

/** "in ~30 min" / "in ~2 h 5 min" — the klaxon's countdown, rounded
 *  the way a phone buzz should say it. Never more precise than the
 *  moment deserves: delivery itself is not instant. */
export function etaText(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60_000));
  if (mins < 60) return `in ~${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `in ~${h} h ${m} min` : `in ~${h} h`;
}

/** THE WARNING — built from the fired RaidAlarm and nothing else.
 *  Mirrors the klaxon's disclosure stage for stage (audit §3 table):
 *  the push may never outrun the row for the stage that fired it. */
export function strikeWarningPush(alarm: RaidAlarm): PendingPush {
  const eta = etaText(alarm.landsAt - alarm.triggeredAt);
  let title: string;
  let body: string;
  if (alarm.intel === "presence") {
    // Stage 1: signature + node + ETA. No attacker name, no counts.
    title = "Unidentified signature";
    body = `Inbound to ${alarm.nodeName} — lands ${eta}.`;
  } else if (alarm.intel === "identity") {
    // Stage 2: + identity. For a strike the ship list is empty by
    // construction, so identity is all there is to add.
    title = "The Chorus";
    body = `Inbound to ${alarm.nodeName} — lands ${eta}.`;
  } else {
    // Stage 3 (full): + the troop count. Still no grade, no origin.
    title = "The Chorus";
    body =
      typeof alarm.troopCount === "number" && alarm.troopCount > 0
        ? `Inbound to ${alarm.nodeName} with ~${alarm.troopCount} troops — lands ${eta}.`
        : `Inbound to ${alarm.nodeName} — lands ${eta}.`;
  }
  return {
    kind: "strike-warning",
    tag: `strike-warning:${alarm.raidId}`,
    title,
    body,
    url: "/play",
    landsAt: alarm.landsAt,
    queuedAt: alarm.triggeredAt,
  };
}

/** THE LANDING — an EVENT on the colony's own ground, not intel
 *  (Hans's strike, Nov 24 2026: two warnings — one when the klaxon
 *  goes off, one when they hit — to EVERYBODY, "that way it doesn't
 *  get missed, nobody complains"). The satellite gate governs what
 *  the satellites can see COMING; the landing needs no seeing — the
 *  fight is at your own gates, and the colony log already speaks it
 *  to everyone, blind or not. So this composer takes no alarm and
 *  no stage: the landing fact + the node's name ONLY. No grade, no
 *  origin, no count, no ETA — an event adds nothing the event
 *  itself doesn't say. It carries no landsAt, so the flusher's
 *  past-due rule can never kill it: drained late it still sends,
 *  like the settlement — a fact that happened, reported when the
 *  phone wakes. */
export function strikeLandedPush(strikeId: string, zoneName: string, now: number): PendingPush {
  return {
    kind: "strike-landed",
    tag: `strike-landed-${strikeId}`,
    title: "The Chorus has come",
    body: `${zoneName} — the strike has landed. The garrison stands.`,
    url: "/play",
    queuedAt: now,
  };
}

export type StrikeOutcome = "defender_victory" | "attacker_victory" | "standoff";

/** THE SETTLEMENT — the colony's OWN battle result (no intel gate
 *  applies to your own reckoning; the report already reaches a blind
 *  colony's mail). ONE push per settlement (pencil P3's
 *  recommendation): a pointer to the report, never a second report. */
export function strikeSettledPush(strikeId: string, outcome: StrikeOutcome, zoneName: string, now: number): PendingPush {
  let title: string;
  let body: string;
  if (outcome === "defender_victory") {
    title = "The defense held";
    body = `The Chorus was turned back from ${zoneName}. The full report stands in your mail.`;
  } else if (outcome === "attacker_victory") {
    title = "The Chorus broke through";
    body = `The defense of ${zoneName} fell. The full report stands in your mail.`;
  } else {
    title = "Standoff at the gates";
    body = `The strike at ${zoneName} ended in a standoff. The full report stands in your mail.`;
  }
  return {
    kind: "strike-settled",
    tag: `strike-settled:${strikeId}`,
    title,
    body,
    url: "/play",
    queuedAt: now,
  };
}
