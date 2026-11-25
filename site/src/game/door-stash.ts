// THE DOOR STASH — the landing claim's memory (door spec D1/D2, Nov 1 2026).
//
// When a visitor claims a world on the landing StarMap, the claim is the
// journey's first real decision — the game remembers it instead of asking
// twice. The stash lives in sessionStorage (one tab session, never longer):
//
//   unbound-door-world  → { world: <KnownServer id>, door: "battle" }
//   unbound-door-spent  → "1" once the pre-account battle has been offered
//                         and left, so a bail-out lands on the auth screen
//                         instead of being thrown back into the fight on
//                         every /play load. A fresh claim re-arms it.
//
// Consumers: routes/play.tsx (doSignup skips the second world pick — D2;
// the signed-out branch offers the guided battle before the account — D1).
// Logout clears the stash: a signed-out device is a clean slate.

export interface DoorStash {
  world: string;
  door?: string;
}

const STASH_KEY = "unbound-door-world";
const SPENT_KEY = "unbound-door-spent";

/** The landing claim was made: remember the world + the door intent. */
export function writeDoorStash(world: string): void {
  try {
    window.sessionStorage.setItem(STASH_KEY, JSON.stringify({ world, door: "battle" }));
    window.sessionStorage.removeItem(SPENT_KEY);
  } catch {
    /* storage is a courtesy, never a gate */
  }
}

export function readDoorStash(): DoorStash | null {
  try {
    const raw = window.sessionStorage.getItem(STASH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DoorStash>;
    if (!parsed || typeof parsed.world !== "string") return null;
    return { world: parsed.world, door: typeof parsed.door === "string" ? parsed.door : undefined };
  } catch {
    return null;
  }
}

export function clearDoorStash(): void {
  try {
    window.sessionStorage.removeItem(STASH_KEY);
    window.sessionStorage.removeItem(SPENT_KEY);
  } catch {
    /* ignore */
  }
}

/** The pre-account battle was offered and left (or finished) this session. */
export function doorSpent(): boolean {
  try {
    return window.sessionStorage.getItem(SPENT_KEY) === "1";
  } catch {
    return false;
  }
}

export function markDoorSpent(): void {
  try {
    window.sessionStorage.setItem(SPENT_KEY, "1");
  } catch {
    /* ignore */
  }
}
