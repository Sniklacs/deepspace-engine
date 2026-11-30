// spoke-store.ts — THE SPOKE WHEEL'S SIGNAL (owner law, Nov 8 2026:
// the Spoke Law — "clickable in the radar, clickable in the field, and
// the spoke opens"). The wheel has exactly ONE host today: GroundView
// renders the universal wheel when a payload stands here. But the
// DOORS to it stand on surfaces that cannot share props — a DOM
// marker over the field, a radar mark (the radar crew's seam), a
// machine in the world — so those surfaces RAISE a request here, the
// same shape as the settings-door registry: a surface requests, the
// host is subscribed for its mounted life and paints the one wheel.
//
// The payload is built by the requesting surface from spokes.ts's
// tables (labels translated, verbs resolved to actions or honest
// hints), so this module stays free of game logic: it carries a
// title, the rings, and — for the radar seam — the subject the wheel
// was raised on (kind + id), which the coordinator's integration
// tests read back. Plain subscribe/getSnapshot module, house pattern.
import type { SpokeItem } from "./spokes";

export interface SpokeSubject {
  /** The class table the wheel was built from ("squad", "target", …). */
  cls: string;
  /** The clicked thing's own id in its model (squad n, member id, …). */
  id: string;
}

export interface SpokeWheelPayload {
  subject: SpokeSubject;
  /** The wheel's heart line — the clicked thing's name, as the
   *  player knows it ("Dream Squad", the target's kind). */
  title: string;
  /** A second heart line (kind, state) when the surface has one. */
  sub?: string;
  /** The heart's glyph when the class has one (a squad's kind mark). */
  glyph?: string;
  /** Resolved spokes, ring by ring (spokes.ts resolveSpokes). */
  rings: SpokeItem[][];
}

let payload: SpokeWheelPayload | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken subscriber must not break the wheel */
    }
  }
}

export function subscribeSpokes(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function spokeSnapshot(): SpokeWheelPayload | null {
  return payload;
}

export function spokeServerSnapshot(): SpokeWheelPayload | null {
  return null;
}

/** Raise the wheel on a clicked thing. A second raise replaces the
 *  first — one wheel stands at a time, always the latest click. */
export function openSpokeWheel(next: SpokeWheelPayload): void {
  payload = next;
  emit();
}

/** Lower the wheel (its own ✕, its backdrop, Escape, or a verb that
 *  closes it). Safe to call with nothing standing. */
export function closeSpokeWheel(): void {
  if (payload === null) return;
  payload = null;
  emit();
}
