// BRIEFING ACKS (Hans, Nov 24 2026): "the last time you want to see
// it in this login." A briefing the player has acknowledged with the
// DON'T STOP ME AGAIN box checked does not stop him again for the
// rest of THIS LOGIN. The scope is the session — sessionStorage, the
// tab-session's own store: a fresh login (a fresh session) stands
// the briefing again. NEVER localStorage: a permanent off-switch
// would be a liar about the scope he ruled. Suppression stops the
// STOP, never the record — the briefing's numbers still land in the
// game's log/mail exactly as before.
const KEY = "sendbriefing.ack.v1";

function read(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function briefingAcked(kind: string): boolean {
  return read().includes(kind);
}

export function ackBriefing(kind: string): void {
  try {
    const cur = read();
    if (!cur.includes(kind)) sessionStorage.setItem(KEY, JSON.stringify([...cur, kind]));
  } catch {
    /* a private-mode refusal leaves the briefing standing — honest */
  }
}
