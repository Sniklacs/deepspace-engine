/**
 * GLOBE DESCENT STORE — the exposed state of the camera's staged fall
 * (Hans, Nov 29 2026). Same one-shared-door pattern as the globe focus
 * store: WorldGlobe PUBLISHES its live descent here as it flies; any
 * surface — above all the JOIN-crossing build that rides this next —
 * can read or subscribe without prop threading.
 *
 * The contract the crossing consumes:
 * - `destination` — where the fall ends: id (site/raid/battle, null for
 *   bare coords), kind, lat/lon, and the descent MODE (on foot, or in a
 *   ship and which ship — game/world/descent.ts owns the shapes).
 * - `stage` — cruise / descent / low-orbit / cloud-pass / door. When the
 *   stage stands at "door", the camera rests over the destination at the
 *   ground's opening framing: that standing state IS the door.
 *
 * The mode a fall will use is read at the moment the fall starts:
 * `setGlobeDescentMode` is the seam a ship/embark surface calls to say
 * "the commander is aboard" — until something sets it, falls are on foot.
 */

import {
  FOOT_MODE,
  type DescentDestination,
  type DescentMode,
  type DescentStage,
} from "./world/descent";

export interface GlobeDescentState {
  destination: DescentDestination;
  stage: DescentStage;
  /** Monotonic per fall — lets consumers tell a new fall from a stage tick. */
  nonce: number;
}

let current: GlobeDescentState | null = null;
let requestedMode: DescentMode = FOOT_MODE;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

/** WorldGlobe publishes its descent here (null when no fall stands). */
export function publishGlobeDescent(state: GlobeDescentState | null): void {
  current = state;
  emit();
}

/** The standing descent, if any — the door state the crossing reads. */
export function readGlobeDescent(): GlobeDescentState | null {
  return current;
}

export function subscribeGlobeDescent(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Read and clear the standing descent (a consumer taking the door). */
export function takeGlobeDescent(): GlobeDescentState | null {
  const c = current;
  if (c !== null) {
    current = null;
    emit();
  }
  return c;
}

/** The mode the NEXT fall will carry. Seamed for the ship build: an
 *  embark surface sets { kind: "ship", shipId } while the commander is
 *  aboard; the ground sets it back to FOOT_MODE. */
export function setGlobeDescentMode(mode: DescentMode): void {
  requestedMode = mode;
}

export function readGlobeDescentMode(): DescentMode {
  return requestedMode;
}
