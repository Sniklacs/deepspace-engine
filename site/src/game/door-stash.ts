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
//
// THE CROSSING (funnel fix, Nov 25 2026): sessionStorage and the device
// language record are both scoped to ONE origin, so a claim made on the
// portal (or any sibling world) evaporates the moment the visitor crosses
// to the claimed world's own subdomain — the world's landing asked the
// whole funnel again (enter, intro, pick, claim a second time) and the
// language fell back to the browser's guess. The claim therefore RIDES
// THE URL across the hop: buildDoorArrivalUrl sends a claimed visitor
// straight to the world's /play with ?door=<world>&lang=<code>, and the
// arrival side restores both — readDoorStash falls back to the ?door=
// param (so the stash is readable before any effect runs), and
// consumeDoorArrival (root mount) lands the claim and strips the
// one-time ?door= param; the ?lang= pin stays and does its own job.
// A visitor who arrives at a world directly carries no params
// and gets the normal entry path, untouched.

import { LANG_QUERY } from "./i18n/device";
import type { KnownServer } from "./servers";

export interface DoorStash {
  world: string;
  door?: string;
}

const STASH_KEY = "unbound-door-world";
const SPENT_KEY = "unbound-door-spent";

/** URL parameter that carries the claimed world across the origin hop. */
export const DOOR_QUERY = "door";

/**
 * Where a claim on ANOTHER origin actually goes: not the world's front
 * door (its landing — the loop), but its /play, carrying the claim and
 * the language the visitor picked at the gate.
 */
export function buildDoorArrivalUrl(server: KnownServer, lang: string): string {
  const base = server.url.replace(/\/+$/, "");
  const params = new URLSearchParams({ [DOOR_QUERY]: server.id, [LANG_QUERY]: lang });
  return `${base}/play?${params.toString()}`;
}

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
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DoorStash>;
      if (parsed && typeof parsed.world === "string") {
        return { world: parsed.world, door: typeof parsed.door === "string" ? parsed.door : undefined };
      }
    }
    // THE CROSSING: no stash on THIS origin yet — the claim may have
    // ridden in on the URL from the world where it was made. Adopt it
    // (write-through, so later reads and the spent flag behave exactly
    // like a local claim) and hand it back.
    const arrived = new URLSearchParams(window.location.search).get(DOOR_QUERY);
    if (arrived) {
      writeDoorStash(arrived);
      return { world: arrived, door: "battle" };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Land the crossing: write the claimed world that rode in on the arrival
 * URL into this origin's stash, then strip the ?door= param from the
 * address bar so the arrival link is never re-read as a fresh claim.
 * The ?lang= param is deliberately LEFT in place: it is the device
 * store's own pin ("pins a language for one arrival — shareable,
 * testable"), and it keeps the gate-picked language in force for the
 * whole arrival session, reloads included, without rewriting the pin's
 * one-arrival contract. Runs once at the root's mount; readDoorStash
 * already covers any read that happens earlier.
 */
export function consumeDoorArrival(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const door = params.get(DOOR_QUERY);
    if (!door) return;
    writeDoorStash(door);
    params.delete(DOOR_QUERY);
    const qs = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash,
    );
  } catch {
    /* arrival params are a courtesy, never a gate */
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
