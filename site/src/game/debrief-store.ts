// debrief-store.ts — THE DAILY DEBRIEF's client clock (owner 2026-10-22).
//
// The owner's snooze rule: a debrief answered with "Later" (or closed
// mid-review) returns ONLY after 30 minutes of INACTIVITY. This module
// owns the honest client-side measure of that word:
//
//   INACTIVITY = no meaningful interaction with the app — a pointer
//   press, a key press, a touch — for the full window. The stamp is
//   kept in localStorage, so time with the app CLOSED counts too:
//   leaving is the deepest inactivity there is, and a commander who
//   taps "Later", closes the game, and returns an hour later has
//   been inactive for an hour by any honest reading. Automatic state
//   polls do NOT count as activity (the app refreshes itself; the
//   man did nothing), and neither does the debrief window's own
//   appearance. Every deliberate press — including the window's own
//   buttons — re-stamps the clock via noteDebriefActivity.
//
// The decision itself (offer or stay hidden) is the pure
// debriefShouldOffer in game/debrief.ts; this module only measures.

export const DEBRIEF_UI_CONFIG = {
  /** The snooze's inactivity threshold — OWNER-SET at 30 minutes
   *  (2026-10-22), not tuning. */
  idleMs: 30 * 60_000,
  /** How often the window re-judges the offer. */
  tickMs: 10_000,
  activityStorageKey: "deepspace_last_activity",
} as const;

let idleOverrideMs: number | null = null;

/** Test seam (driven probes run a short threshold, like the comms
 *  window's winMs seam); production callers never touch it. */
export function setDebriefIdleOverrideForTest(ms: number | null): void {
  idleOverrideMs = ms;
}

// ============================================================================
// THE BOOT READ (prologue serve fix, Nov 8 2026): how long the commander
// had been ABSENT when this page loaded. The gap between the previous
// visit's last press and this arrival exists only at module load — once
// this page's own tracking starts, every press re-stamps the clock and
// the gap is gone. So the stamp is read HERE, before any handler in
// this page can touch it, and the gap is frozen: this visit's activity
// does not shrink it, and an idle-open tab does not grow it. A
// first-ever visit has no stamp at all — absence 0: there is no
// previous visit to have been absent from.
// ============================================================================
const activityStampAtBoot: number | null = readStamp();
const bootObservedAtMs = Date.now();
let bootAbsenceOverrideMs: number | null = null;

/** Test seam — production callers never touch it. */
export function setDebriefBootAbsenceForTest(ms: number | null): void {
  bootAbsenceOverrideMs = ms;
}

/** Milliseconds of absence already on the clock when this page
 *  loaded (see THE BOOT READ above). */
export function debriefAbsenceMsAtBoot(): number {
  if (bootAbsenceOverrideMs !== null) return bootAbsenceOverrideMs;
  if (activityStampAtBoot === null) return 0;
  return Math.max(0, bootObservedAtMs - activityStampAtBoot);
}

export function debriefIdleThresholdMs(): number {
  return idleOverrideMs ?? DEBRIEF_UI_CONFIG.idleMs;
}

function readStamp(): number | null {
  try {
    const raw = window.localStorage.getItem(DEBRIEF_UI_CONFIG.activityStorageKey);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeStamp(now: number): void {
  try {
    window.localStorage.setItem(DEBRIEF_UI_CONFIG.activityStorageKey, String(now));
  } catch {
    /* private mode etc. — the in-memory fallback below still works */
  }
}

let memoryStamp: number | null = null;

/** The last meaningful interaction, epoch ms. A first-ever read
 *  stamps "now": arrival itself is the commander's presence, and
 *  the snooze clock runs from there. */
export function lastDebriefActivityAt(now = Date.now()): number {
  const stored = readStamp();
  if (stored !== null) {
    memoryStamp = stored;
    return stored;
  }
  if (memoryStamp !== null) return memoryStamp;
  memoryStamp = now;
  writeStamp(now);
  return now;
}

/** Milliseconds since the last meaningful interaction. */
export function debriefIdleMs(now = Date.now()): number {
  return Math.max(0, now - lastDebriefActivityAt(now));
}

/** A deliberate press happened — re-stamp the clock. */
export function noteDebriefActivity(now = Date.now()): void {
  memoryStamp = now;
  writeStamp(now);
}

/**
 * Track interaction on the document: pointer, touch and key presses
 * are the commander's hand on the app. Writes are throttled (a drag
 * is one act, not five hundred stamps). Returns the stop function.
 */
export function startDebriefActivityTracking(): () => void {
  if (typeof window === "undefined") return () => {};
  let lastWrite = 0;
  const onActivity = () => {
    const now = Date.now();
    if (now - lastWrite < 5_000) return;
    lastWrite = now;
    noteDebriefActivity(now);
  };
  const opts: AddEventListenerOptions = { passive: true, capture: true };
  window.addEventListener("pointerdown", onActivity, opts);
  window.addEventListener("keydown", onActivity, opts);
  window.addEventListener("touchstart", onActivity, opts);
  return () => {
    window.removeEventListener("pointerdown", onActivity, opts);
    window.removeEventListener("keydown", onActivity, opts);
    window.removeEventListener("touchstart", onActivity, opts);
  };
}
