// keyboard.ts — THE KEYBOARD MAP (Hans, Nov 21 2026: laptop and desktop
// players are arriving — "put it in the build, definitely").
//
// One home for the map's shared pieces, so every surface's key handler
// reads the same law:
//
//   • THE FOCUS GUARD — while the player types in ANY text field, letter
//     keys are letters: they never move the hero, fire, or close a thing.
//   • THE SAME ROOM — a key never grows its own logic. It presses the
//     standing button (pressTestId below clicks the very element a tap
//     would hit) or calls the very setter its button calls.
//   • THE READ — KEYMAP_READ is the single source for the Settings Keys
//     section: one line per key, plain words. Key NAMES (W, Esc, Space)
//     are key names in every language; only the words beside them
//     translate.
//
// The map itself (approved as presented, Nov 21 2026):
//   W A S D move / steer / pitch · Shift run & boost · Space fire
//   (double-tap = auto) · E use · T lock · Tab cycle targets ·
//   1–9 squads (double-tap = camera jumps) · Q turn the battle camera ·
//   R/F ship power up/down (the jet model's climb/descend) · arrows pan ·
//   Esc close / back · V hold = comms talk · B battles · H rallies ·
//   M star map · Enter comms text.

/** The fire pad's own double-tap window (GroundView's padTapRef rule):
 *  two presses inside it are one double-tap. Space and the squad numbers
 *  mirror the pad exactly — the same window, measured the same way. */
export const DOUBLE_TAP_MS = 500;

/** Input types that take no typed text — levers, toggles, clickers.
 *  A control of one of these types holding focus must NOT stand the
 *  game keys down: the ship's throttle slider keeps focus after a
 *  mouse drag, and a pilot who then reaches for R / F / S was met
 *  with silence (ship rework, Dec 1 2026 — the lever's own keyboard
 *  twins died on its focus). A lever is not a letter. */
const NON_TEXT_INPUT_TYPES = new Set([
  "range", "checkbox", "radio", "file", "button", "submit", "reset", "image", "hidden", "color",
]);

/** Is this event aimed at a text field? The focus guard: input, textarea,
 *  select, anything contentEditable, and ARIA textboxes. While it holds,
 *  game keys stand down and the keys type. Accepts anything shaped like
 *  an event target so tests can drive it without a DOM. */
export function isTypingTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as {
    closest?: (sel: string) => unknown;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === "function" && el.getAttribute("role") === "textbox") return true;
  if (typeof el.closest === "function") {
    const host = el.closest("input, textarea, select, [contenteditable]");
    if (host === null) return false;
    const h = host as { type?: unknown };
    if (typeof h.type === "string" && NON_TEXT_INPUT_TYPES.has(h.type.toLowerCase())) return false;
    return true;
  }
  return false;
}

/** A modifier chord (Ctrl/Alt/Cmd + key) belongs to the browser or the
 *  OS, never to the game — with one exception the map itself owns:
 *  Shift+Tab cycles targets backwards, so Shift alone never disqualifies
 *  a key. Callers check the specific key; this answers "is a chord held
 *  that the game must not read as its own key?" */
export function isBrowserChord(e: { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }): boolean {
  return !!(e.ctrlKey || e.altKey || e.metaKey);
}

/** Does the element stand on screen? (A display:none ancestor, or the
 *  element itself hidden, leaves it with no layout boxes.) */
export function elementStands(el: Element | null): boolean {
  if (!el) return false;
  const anyEl = el as HTMLElement;
  if (typeof anyEl.getClientRects === "function") return anyEl.getClientRects().length > 0;
  return true;
}

/** Does a modal sheet/dialog stand over the game? Sheets render
 *  role="dialog" and own their keys while they stand (their Esc closes
 *  them, their Tab is trapped inside) — game key handlers defer to a
 *  standing dialog, always. */
export function overlayDialogStands(): boolean {
  if (typeof document === "undefined") return false;
  // A window-store frame is also role="dialog" — but it is a floating
  // WINDOW (the Window Law), not a modal: keys must keep answering
  // while one stands, and Esc is precisely the key that closes it.
  // Only a true modal dialog (a Sheet — no data-window-id) defers.
  for (const el of document.querySelectorAll('[role="dialog"]:not([data-window-id])')) {
    if (elementStands(el as HTMLElement)) return true;
  }
  return false;
}

/** Find a standing element by its data-testid. */
export function standingByTestId(testId: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  return elementStands(el) ? el : null;
}

/** Press the standing button with this testid — literally the tap's own
 *  onClick, sound and all. Returns false when the button does not stand
 *  (not offered right now), so the caller can try the next door. */
export function pressTestId(testId: string): boolean {
  const el = standingByTestId(testId);
  if (!el) return false;
  el.click();
  return true;
}

/** Is this element the one a tap would actually hit — nothing paints
 *  over its center? A key presses what a TAP would press, and a tap
 *  lands on top. */
export function elementUncovered(el: HTMLElement): boolean {
  if (typeof document === "undefined") return true;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!top && (top === el || el.contains(top));
}

/** Press the first standing prompt in the stack THAT A TAP WOULD
 *  HIT — several prompts can stand at once (an exit door in reach
 *  behind a board prompt), and the tap's answer is the uncovered
 *  one. Falls back to the first standing prompt when every one is
 *  covered. Returns the test id pressed, or null when none stand. */
export function pressStandingPrompt(testIds: readonly string[]): string | null {
  let firstStanding: { id: string; el: HTMLElement } | null = null;
  for (const id of testIds) {
    const el = standingByTestId(id);
    if (!el) continue;
    if (!firstStanding) firstStanding = { id, el };
    if (elementUncovered(el)) {
      el.click();
      return id;
    }
  }
  if (firstStanding) {
    firstStanding.el.click();
    return firstStanding.id;
  }
  return null;
}

/** Focus the standing field with this testid. Returns false when it does
 *  not stand. */
export function focusByTestId(testId: string): boolean {
  const el = standingByTestId(testId);
  if (!el) return false;
  el.focus();
  return true;
}

/** A double-tap tracker for one key at a time per id: feed it presses
 *  (with their own timestamps — the pad's rule measures between the
 *  taps' own stamps, never a frame clock) and it answers true exactly
 *  when a press completes a double-tap inside DOUBLE_TAP_MS. A completed
 *  double-tap consumes the pair: the next press starts a fresh count. */
export function createDoubleTapTracker(windowMs: number = DOUBLE_TAP_MS) {
  const last = new Map<string, number>();
  return {
    /** Returns true when this press is the second of a double-tap. */
    press(id: string, nowMs: number): boolean {
      const prev = last.get(id);
      if (prev !== undefined && nowMs - prev <= windowMs) {
        last.delete(id);
        return true;
      }
      last.set(id, nowMs);
      return false;
    },
    reset(id?: string): void {
      if (id === undefined) last.clear();
      else last.delete(id);
    },
  };
}

/** One row of the Settings Keys read: the key names (never translated)
 *  and the catalogue key for the plain words beside them. */
export interface KeymapRow {
  keys: string;
  labelKey: string;
  fallback: string;
}

/** THE READ — the approved map, one line per key, in the order a player
 *  learns it: move, act, fight, command, windows. */
export const KEYMAP_READ: readonly KeymapRow[] = [
  { keys: "W A S D", labelKey: "keys.move", fallback: "Move — and steer the buggy, pitch and bank the ship" },
  { keys: "Shift", labelKey: "keys.run", fallback: "Run on foot — boost in a vehicle (tap to toggle)" },
  { keys: "Space", labelKey: "keys.fire", fallback: "Fire (hold) — double-tap toggles auto fire" },
  { keys: "E", labelKey: "keys.use", fallback: "Use — doors, board a machine, work where you stand" },
  { keys: "T", labelKey: "keys.lock", fallback: "Lock the target under the crosshair" },
  { keys: "Tab", labelKey: "keys.cycle", fallback: "Cycle targets (Shift+Tab goes back)" },
  { keys: "1 – 9", labelKey: "keys.squads", fallback: "Pick a squad — tap the number twice and the camera jumps to it" },
  { keys: "Q", labelKey: "keys.turn", fallback: "Turn the battle camera (Shift+Q turns back)" },
  { keys: "R / F", labelKey: "keys.power", fallback: "Ship power up / down — she climbs, she settles" },
  { keys: "← ↑ ↓ →", labelKey: "keys.pan", fallback: "Pan the battle camera" },
  { keys: "Esc", labelKey: "keys.esc", fallback: "Close the top window — or go back" },
  { keys: "V", labelKey: "keys.talk", fallback: "Hold to talk on comms" },
  { keys: "B", labelKey: "keys.battles", fallback: "Battles window" },
  { keys: "H", labelKey: "keys.rallies", fallback: "Rallies window" },
  { keys: "M", labelKey: "keys.map", fallback: "Star map" },
  { keys: "Enter", labelKey: "keys.enter", fallback: "Write on comms" },
];
