/**
 * GLOBE WAYPOINT STORE — the helm's waypoint, set on the Command Center's
 * floating world (the Globe) and carried back through the ONE wire
 * (Hans, Nov 29 2026). Same one-shared-door pattern as the globe focus
 * store; play.tsx is the host that performs the opening and the return.
 *
 * THE WIRE, in three calls:
 * - Any surface (Buggy Cockpit, Ship Cockpit, the field — no surface gets
 *   its own door) calls `requestGlobeWaypointOpen()`. play.tsx subscribes,
 *   switchTab("world") — the Origin Law files the seat the player left —
 *   and hands a nonce down to the Globe, which stands in waypoint mode.
 * - On the Globe the player picks a destination and a MODE (below); the
 *   Globe calls `setGlobeWaypoint(...)`. play.tsx hears the set, and
 *   goBack() returns the player to EXACTLY the seat he left — boom, back
 *   in the cockpit, with the waypoint in effect.
 * - The vehicle/crossing build consumes the standing waypoint from here:
 *   `readGlobeWaypoint` / `subscribeGlobeWaypoint` /
 *   `takeGlobeWaypoint`. The auto-travel itself is theirs; this store is
 *   only the hand-off state.
 *
 * THE MODES (comms orders to the helm — Hans, Nov 29 2026):
 * - "come-to-me" — MY WAYPOINT: the player marks where HE stands; the
 *   vehicle comes TO HIM.
 * - "go-now" — SET WAYPOINT [site]: the vehicle travels immediately.
 * - "on-command" — SET WAYPOINT, GO ON MY COMMAND: staged; the vehicle
 *   HOLDS until the go. Its `executed` flag stands false (pending) until
 *   `markGlobeWaypointExecuted()` flips it — that flip is the seam the
 *   comms/crossing build calls when the go is given. go-now and
 *   come-to-me are born executed: their travel starts on the set.
 */

import { coordsOf, type GlobeCoords } from "./globe-coords";

export type GlobeWaypointMode = "come-to-me" | "go-now" | "on-command";

export interface GlobeWaypoint {
  lat: number;
  lon: number;
  /** The same destination in the game's X/Y coordinate pair. */
  coords: GlobeCoords;
  /** The named site the waypoint stands on — null for open ground. */
  siteId: string | null;
  mode: GlobeWaypointMode;
  /** on-command only: false while the vehicle holds, true once the go
   *  is given. Always true for go-now / come-to-me. */
  executed: boolean;
  /** Monotonic per set — a fresh nonce marks a new order. */
  nonce: number;
}

// ---- the open request (surface → play.tsx → the Globe) ----

let openPending = false;
const openListeners = new Set<() => void>();

/** Ask for the Globe to open in waypoint mode. Safe to call from
 *  anywhere — this call IS the wire; every surface uses the same one. */
export function requestGlobeWaypointOpen(): void {
  openPending = true;
  for (const fn of openListeners) fn();
}

export function subscribeGlobeWaypointOpen(fn: () => void): () => void {
  openListeners.add(fn);
  return () => {
    openListeners.delete(fn);
  };
}

/** Read and clear a pending open request (play.tsx consumes it). */
export function takeGlobeWaypointOpen(): boolean {
  const p = openPending;
  openPending = false;
  return p;
}

// ---- the standing waypoint (the Globe → the vehicle build) ----

let current: GlobeWaypoint | null = null;
const listeners = new Set<() => void>();
const setListeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

/**
 * Set the helm's waypoint — the Globe calls this on the player's click.
 * Computes the X/Y pair from lat/lon (the ONE mapping, globe-coords) and
 * the executed flag from the mode. Fires both the standing listeners and
 * the set listeners (play.tsx's close-the-Globe wire listens to the set).
 */
export function setGlobeWaypoint(input: {
  lat: number;
  lon: number;
  siteId?: string | null;
  mode: GlobeWaypointMode;
}): GlobeWaypoint {
  const wp: GlobeWaypoint = {
    lat: input.lat,
    lon: input.lon,
    coords: coordsOf(input.lat, input.lon),
    siteId: input.siteId ?? null,
    mode: input.mode,
    executed: input.mode !== "on-command",
    nonce: Date.now() + Math.random(),
  };
  current = wp;
  emit();
  for (const fn of setListeners) fn();
  return wp;
}

/** The standing waypoint, if one stands. */
export function readGlobeWaypoint(): GlobeWaypoint | null {
  return current;
}

export function subscribeGlobeWaypoint(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Fires only when a NEW waypoint is set (not on execute/clear) — the
 *  close-the-Globe half of the wire listens here. */
export function subscribeGlobeWaypointSet(fn: () => void): () => void {
  setListeners.add(fn);
  return () => {
    setListeners.delete(fn);
  };
}

/** Read and clear the standing waypoint (a consumer taking the order). */
export function takeGlobeWaypoint(): GlobeWaypoint | null {
  const c = current;
  if (c !== null) {
    current = null;
    emit();
  }
  return c;
}

/** Clear the standing waypoint without taking it (order cancelled). */
export function clearGlobeWaypoint(): void {
  if (current !== null) {
    current = null;
    emit();
  }
}

/**
 * THE GO — the seam the comms/crossing build calls when the player gives
 * the order on a staged (on-command) waypoint: flips its executed flag
 * and notifies. A no-op for any other mode or when nothing stands.
 * Returns the waypoint as flipped, or null when nothing flipped.
 */
export function markGlobeWaypointExecuted(): GlobeWaypoint | null {
  if (current === null || current.mode !== "on-command" || current.executed) return null;
  current = { ...current, executed: true };
  emit();
  return current;
}
