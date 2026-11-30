/**
 * COMMIT SUPPLIES — the "don't remind me again in this login" flag
 * (owner, Nov 25 2026). When a site-box commit is short, a small
 * pop-up offers BUILD SUPPLIES AND THEN COMMIT; the toggle beside the
 * action silences that pop-up for THIS LOGIN ONLY — the next login
 * asks again, never a permanent blindness (the same shape as the
 * Nov 24 short-send suppress). The flag lives in sessionStorage,
 * keyed by the colony's own game id: it dies with the browser
 * session and never follows another colony on the same device.
 */

const KEY = "unbound.commitSupplies.noRemind";

function colonyKey(state: { gameId?: string; playerName?: string }): string {
  return state.gameId || state.playerName || "colony";
}

export function commitReminderSuppressed(state: { gameId?: string; playerName?: string }): boolean {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return false;
    const v = JSON.parse(raw) as { colony?: string; on?: boolean };
    return v.on === true && v.colony === colonyKey(state);
  } catch {
    return false;
  }
}

export function suppressCommitReminder(state: { gameId?: string; playerName?: string }): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ colony: colonyKey(state), on: true }));
  } catch {
    // Storage denied (private mode, SSR) — the pop-up simply keeps
    // asking, which is the safe failure.
  }
}
