/**
 * SUPPLY LINE PROMPT — the "don't remind me again in this login"
 * flag (owner, Nov 26 2026 — THE COMPLETION LAW). When a turret
 * is built, the game prompts RIGHT THERE to set its supply line;
 * the toggle beside the prompt silences it for THIS LOGIN ONLY —
 * the next login asks again, never a permanent blindness. The
 * exact shape of game/commit-reminder.ts (Nov 25): sessionStorage,
 * keyed by the colony's own game id; it dies with the browser
 * session and never follows another colony on the same device.
 */

const KEY = "unbound.supplyLine.noRemind";

function colonyKey(state: { gameId?: string; playerName?: string }): string {
  return state.gameId || state.playerName || "colony";
}

export function supplyLineReminderSuppressed(state: { gameId?: string; playerName?: string }): boolean {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return false;
    const v = JSON.parse(raw) as { colony?: string; on?: boolean };
    return v.on === true && v.colony === colonyKey(state);
  } catch {
    return false;
  }
}

export function suppressSupplyLineReminder(state: { gameId?: string; playerName?: string }): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ colony: colonyKey(state), on: true }));
  } catch {
    // Storage denied (private mode, SSR) — the prompt simply keeps
    // asking, which is the safe failure.
  }
}
