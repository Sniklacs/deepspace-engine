// command-pool-client.ts — the pool's CLIENT calls (the pure core is
// command-pool.ts; this module is the one that imports game/api.ts).
//
// Posture, by doctrine: the pool is a courtesy, never a gate. Every
// call here is fire-and-forget with quiet failure — a failed upload
// is not retried in a loop (at most the next enroll / panel mount
// re-sends the standing book), and no game surface blocks on the
// pool, the floor, or this module. Sharing state is judged fresh at
// every call from the device pref (default ON, owner Nov 12 2026).

import {
  getCommandFloorFn,
  retractCommandPhraseFn,
  shareCommandPhraseFn,
  unshareCommandPoolFn,
} from "../api";
import type { CommandBook, PersonalCommand } from "./command-book";
import {
  floorCacheStale,
  loadCommandFloorCache,
  loadSharePref,
  saveCommandFloor,
  shareOfCommand,
} from "./command-pool";

/** The session token's standing seat (the BattlesTab pattern). */
function sessionToken(): string {
  try {
    return localStorage.getItem("deepspace_session_token") ?? "";
  } catch {
    return "";
  }
}

function sharePayload(c: PersonalCommand) {
  const s = shareOfCommand(c);
  return {
    phrase: s.phraseDisplay,
    templateId: s.templateId,
    addresseeKind: s.addresseeKind,
    ...(s.dir ? { dir: s.dir } : {}),
    ...(typeof s.paces === "number" ? { paces: s.paces } : {}),
    ...(s.coverVector ? { coverVector: s.coverVector } : {}),
  };
}

/** Upload one enrolled command — only while sharing stands ON. */
export function shareCommand(c: PersonalCommand): void {
  if (!loadSharePref()) return;
  const token = sessionToken();
  if (!token) return;
  try {
    void shareCommandPhraseFn({ data: { token, ...sharePayload(c) } }).catch(() => undefined);
  } catch {
    /* quiet by law */
  }
}

/** Retract one phrase (its command was deleted). Only meaningful
 *  while sharing is ON — when OFF, the whole ledger was retracted. */
export function retractCommand(c: PersonalCommand): void {
  if (!loadSharePref()) return;
  const token = sessionToken();
  if (!token) return;
  try {
    void retractCommandPhraseFn({ data: { token, phrase: c.phrase } }).catch(() => undefined);
  } catch {
    /* quiet by law */
  }
}

/** Share the book as it stands — the sync the panel runs on mount
 *  and on switch-ON, under the standing notice (never silent: the
 *  notice + switch stand in the same panel, over the book). */
export function syncCommandBook(book: CommandBook): void {
  if (!loadSharePref()) return;
  for (const c of book.commands) shareCommand(c);
}

/** The switch went OFF: stop everything, retract the account's whole
 *  ledger server-side so the crowd's math forgets him. */
export function unshareEverything(): void {
  const token = sessionToken();
  if (!token) return;
  try {
    void unshareCommandPoolFn({ data: { token } }).catch(() => undefined);
  } catch {
    /* quiet by law */
  }
}

let floorRefreshInFlight: Promise<void> | null = null;

/** Fetch the community floor when the device cache is stale (or
 *  absent) and cache it. Session-start + at-most-daily by the TTL
 *  stamp; concurrent callers share one flight. Never throws. */
export function refreshCommandFloor(): Promise<void> {
  if (floorRefreshInFlight) return floorRefreshInFlight;
  const cache = loadCommandFloorCache();
  if (cache.fetchedAt > 0 && !floorCacheStale(cache, Date.now())) return Promise.resolve();
  const token = sessionToken();
  if (!token) return Promise.resolve();
  floorRefreshInFlight = (async () => {
    try {
      const res = await getCommandFloorFn({ data: { token } });
      if (res.ok && res.floor) {
        saveCommandFloor({
          v: 1,
          version: res.version ?? "",
          fetchedAt: Date.now(),
          floor: res.floor,
        });
      }
    } catch {
      /* the game plays exactly as today without the floor */
    } finally {
      floorRefreshInFlight = null;
    }
  })();
  return floorRefreshInFlight;
}
