// FLOAT YIELD — floats never cover controls (owner law, Nov 2 2026:
// three crews caught the Adjutant's appointment card sitting on the
// player's buttons — the ground stick's home, the big-bunker card's
// REPLACE / TAKE OFF / INFO row, the wide view's Defenses stack).
//
// The rule: a control the player can't reach IS a freeze (the Exit
// Law's family). So a standing float must YIELD while a surface that
// owns control homes is on screen — shrink to its chip, or keep its
// door shut — and stand full-size only in the shell, where its anchor
// corner holds no controls.
//
// This module is the registry control surfaces announce themselves
// on: a surface registers on mount and releases on unmount (refcounted
// by id — nested surfaces, wide view + ground view, both count). Any
// float asks one question — useControlSurfaceActive() — and yields
// while the answer is yes. Placement only: what a float SAYS and WHEN
// it is offered never change here; the float moves, controls never do.
//
// House store pattern (window-store.ts, folding-panel-store.ts): a
// plain subscribe/getSnapshot module, no provider. The snapshot is a
// bare boolean, stable by construction.
import { useEffect, useSyncExternalStore } from "react";

const counts = new Map<string, number>();
let active = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken subscriber must not break the yield */
    }
  }
}

function recompute(): void {
  let any = false;
  for (const n of counts.values()) {
    if (n > 0) {
      any = true;
      break;
    }
  }
  if (any !== active) {
    active = any;
    emit();
  }
}

export function subscribeControlSurfaces(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function controlSurfaceActiveSnapshot(): boolean {
  return active;
}

/** Announce a control-owning surface. Returns the release — call it
 *  on unmount. Idempotent per registration: a double release is a
 *  no-op, never a negative count. */
export function registerControlSurface(id: string): () => void {
  counts.set(id, (counts.get(id) ?? 0) + 1);
  recompute();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const n = (counts.get(id) ?? 0) - 1;
    if (n <= 0) counts.delete(id);
    else counts.set(id, n);
    recompute();
  };
}

/** Hook form: register for the component's whole mounted life.
 *  Pass null to sit this mount out (a variant that owns no control
 *  homes — e.g. BeachheadView's legacy "card" embed). */
export function useRegisterControlSurface(id: string | null): void {
  useEffect(() => {
    if (!id) return;
    return registerControlSurface(id);
  }, [id]);
}

/** The float's one question: is a control-owning surface up right
 *  now? While true, standing floats yield (chip / closed door). */
export function useControlSurfaceActive(): boolean {
  return useSyncExternalStore(
    subscribeControlSurfaces,
    controlSurfaceActiveSnapshot,
    controlSurfaceActiveSnapshot,
  );
}

/** Test/reset helper — forget every registration. */
export function resetControlSurfaces(): void {
  counts.clear();
  recompute();
}
