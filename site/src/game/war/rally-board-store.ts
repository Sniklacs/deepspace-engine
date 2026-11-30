// rally-board-store.ts — THE OPEN-RALLY DIRECTORY (rally finish,
// Nov 12 2026). The reinforcement JOIN card's second door ("Join the
// rally") needs to know which muster rallies stand open RIGHT NOW,
// but the card renders inside chat with no GameState in reach. The
// shell owns the freshest state, so it publishes this directory every
// render (the comms-router directory discipline: never staler than
// the frame); the card reads it through useSyncExternalStore.
//
// Only mustering rallies are listed: a rally in transit or in the
// field takes no new pledges at the muster door (rejoining a field
// rally is the board's own door, on the rally itself). The refs are
// plain display data — every join is judged again by the server verb
// behind the rally window this directory opens.

import type { GameState } from "../types";

export interface OpenRallyRef {
  id: string;
  name: string;
  callerName: string;
  launchAt: number;
  seats: number;
  taken: number;
  musterLabel: string;
  targetLabel: string;
  /** The far world, for a cross-planet rally; null on this world. */
  worldName: string | null;
}

/** The joinable muster rallies standing in this state, soonest first. */
export function buildOpenRallies(state: GameState): OpenRallyRef[] {
  const out: OpenRallyRef[] = [];
  for (const r of Object.values(state.rallies ?? {})) {
    if (!r.muster) continue;
    if (r.state !== "open" || r.muster.phase !== "mustering") continue;
    out.push({
      id: r.id,
      name: r.name,
      callerName: r.callerName,
      launchAt: r.launchAt,
      seats: r.muster.capacity,
      taken: r.pledges.length,
      musterLabel: r.muster.muster.label,
      targetLabel: r.muster.targetPoint.label,
      worldName: r.muster.crossWorld?.worldName ?? null,
    });
  }
  return out.sort((a, b) => a.launchAt - b.launchAt);
}

const EMPTY: OpenRallyRef[] = [];
let current: OpenRallyRef[] = EMPTY;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken listener must never stop the door */
    }
  }
}

function sameRefs(a: OpenRallyRef[], b: OpenRallyRef[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id || x.name !== y.name || x.callerName !== y.callerName ||
      x.launchAt !== y.launchAt || x.seats !== y.seats || x.taken !== y.taken ||
      x.musterLabel !== y.musterLabel || x.targetLabel !== y.targetLabel ||
      x.worldName !== y.worldName
    ) return false;
  }
  return true;
}

/** Publish the freshest directory (the shell calls this every render). */
export function publishOpenRallies(refs: OpenRallyRef[]): void {
  if (sameRefs(current, refs)) return;
  current = refs;
  emit();
}

export function subscribeRallyBoard(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The live snapshot. Stable between changes (useSyncExternalStore). */
export function rallyBoardSnapshot(): OpenRallyRef[] {
  return current;
}

/** What the server render sees: no rallies. */
export function rallyBoardServerSnapshot(): OpenRallyRef[] {
  return EMPTY;
}
