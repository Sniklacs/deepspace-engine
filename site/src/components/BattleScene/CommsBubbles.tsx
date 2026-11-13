// CommsBubbles — the field-report stack (owner 2026-10-06):
// conversation bubbles — source tag + message. Critical alerts pulse.
// Shared by both scene variants: the embedded panel rides its canvas
// wrap, the fullscreen scene rides under the header overlay — the
// comms themselves are identical.
//
// AUTO-CLOSE LAW (owner, Nov 8 2026 — his charge drowned in ~32
// tap-to-confirm bubbles standing over the fight): a bubble now
// lives about a second and closes ITSELF into the full log; at most
// BUBBLE_MAX_STANDING stand at once (a burst collapses, newest
// replace older); and the bubbles render pointer-events-none, so a
// tap aimed at one lands on the game beneath. Nobody taps a
// confirmation away ever again. The arithmetic lives in
// game/war/bubble-lifetime.ts; nothing is lost — every bubble was
// written to the full log at post time.
//
// TEXT, NOT BOXES (owner, Nov 9 2026 — the bubble cards "take up and
// block things too much"): a standing report is WORDS ONLY — source
// tag + message as bare text standing on the scene, no panel, no
// background card, no border, no backdrop. Legibility is carried by a
// strong text shadow (a shadow is not a box), the source tag keeps its
// colour, and a critical report still pulses — on the text itself.
// The stack's header bar stays: it is a WINDOW CONTROL (drag handle,
// fold, close — the Window Law), not a report; the dock chip that
// stands when the stack is away is likewise a control, not a card.
//
// RAIL HOME (owner 2026-10-24): the stack docks in the side rail's
// column — right edge, just left of the tabs — instead of sprawling
// across the top-center of the field. The window-law audit convicted
// the old stack: pinned center-field, it could not float, fold, or be
// stashed. On the rail it has a home; the comms tab beside it carries
// the same unread count and opens the channel that answers the report.
//
// FOLDING WINDOW (Window Law, owner Nov 2 2026 — stranger run #2, of
// the Adjutant whose face rides these bubbles: "I can't move him, I
// can't minimize them, I need him to be able to be removed"): the
// stack is a window now. Its header bar is a drag handle — grab it and
// the stack follows your hand, clamped so it is never lost off the
// field, and it stays where you drop it. − folds it to the bar alone.
// ✕ puts it away: the stack leaves NO mark on the field but its chip
// at the dock, and a report that lands while it is away only BADGES
// that chip — it never forces the stack back over the fight. Tapping
// the chip brings the stack back, where it was.

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { commsView, type CommsBubble } from "../../game/war/battle-comms";
import { BUBBLE_MAX_STANDING, planBubbleDismissals } from "../../game/war/bubble-lifetime";
import { adjutantPortrait, isAdjutantCommsSource } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import {
  foldPanel,
  foldServerSnapshot,
  foldSnapshot,
  setFoldMode,
  subscribeFolds,
} from "../../game/windows/folding-panel-store";
import { useFoldDrag } from "../windows/useFoldDrag";

const PANEL_KEY = "comms";

const CHROME_BTN =
  "pointer-events-auto flex min-h-[32px] min-w-[40px] flex-none items-center justify-center rounded-full border border-white/15 bg-black/60 text-[13px] font-bold text-zinc-200 transition active:scale-[0.95]";

export function CommsBubbles({
  comms,
  onDismiss,
  className = "",
  style,
  ttlMs,
  maxStanding,
}: {
  comms: CommsBubble[];
  /** bubble id → confirmed read (dismiss into the log) */
  onDismiss: (id: number) => void;
  className?: string;
  style?: CSSProperties;
  /** Bubble lifetime override — the GUIDED battle passes
   *  TUTORIAL_DWELL_MS (owner, Nov 13 2026): in the school these
   *  bubbles carry the adjutant's teaching lines, and a teaching line
   *  never dies at the live-fire second. Live battles pass nothing
   *  and keep the Nov 8 2026 auto-close law exactly. */
  ttlMs?: number;
  /** Standing-cap override, companion to ttlMs (guided: the cap must
   *  not displace a fresh teaching line at birth). */
  maxStanding?: number;
}) {
  useSyncExternalStore(subscribeFolds, foldSnapshot, foldServerSnapshot);
  const panel = foldPanel(PANEL_KEY);
  // The face beside an adjutant bubble is the PLAYER's adjutant
  // (per-race postings, Nov 12 2026) — the same man who speaks.
  const adjutant = usePlayerAdjutant();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const drag = useFoldDrag(PANEL_KEY, rootRef);

  // AUTO-CLOSE (the Nov 8 2026 law): each bubble's birth is recorded
  // the first time it stands here; the pump below dismisses it into
  // the log when its second is up — or at once when a burst pushes
  // past the standing cap. Dismissal rides the same onDismiss path
  // the old tap used, so the log keeps everything it ever kept.
  const birthsRef = useRef<Map<number, number>>(new Map());
  useEffect(() => {
    const now = Date.now();
    const births = birthsRef.current;
    for (const b of comms) if (!births.has(b.id)) births.set(b.id, now);
    const live = new Set(comms.map((b) => b.id));
    for (const id of [...births.keys()]) if (!live.has(id)) births.delete(id);
  }, [comms]);
  useEffect(() => {
    if (comms.length === 0) return;
    const pump = () => {
      const ids = planBubbleDismissals(
        comms.map((b) => b.id),
        birthsRef.current,
        Date.now(),
        ttlMs,
        maxStanding,
      );
      for (const id of ids) onDismiss(id);
    };
    pump();
    const iv = setInterval(pump, 100);
    return () => clearInterval(iv);
  }, [comms, onDismiss, ttlMs, maxStanding]);

  const v = commsView(comms);
  if (v.unread === 0) return null;
  // The standing cap made visible: of the view's shown bubbles only
  // the newest BUBBLE_MAX_STANDING render; the rest already read as
  // overflow and are on their way into the log via the pump.
  const shownBubbles = v.shown.slice(-(maxStanding ?? BUBBLE_MAX_STANDING));
  const hiddenCount = v.unread - shownBubbles.length;

  const countBadge = (
    <span
      className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold tabular-nums text-black"
      data-testid="comms-unread-badge"
    >
      {v.unread}
    </span>
  );

  // CLOSED — away. Only the chip stands at the dock, badged by the
  // unread count itself; new reports grow the count and never reopen.
  if (panel.mode === "closed") {
    return (
      <div
        ref={rootRef}
        className={`pointer-events-none absolute right-14 z-20 flex w-[min(430px,calc(100%-4.25rem))] flex-col items-end gap-1.5 ${className}`}
        style={style}
        aria-live="polite"
        aria-label="Battle comms"
        data-testid="comms-bubble-stack"
        data-fold="closed"
      >
        <button
          type="button"
          onClick={() => setFoldMode(PANEL_KEY, "open")}
          data-testid="comms-bubbles-chip"
          aria-label={`Comms put away — ${v.unread} unread report${v.unread === 1 ? "" : "s"}. Tap to bring the comms stack back.`}
          className="pointer-events-auto flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-2.5 py-1 shadow-lg backdrop-blur transition active:scale-[0.97]"
        >
          <span aria-hidden="true" className="text-[12px] leading-none">📻</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-300">Comms</span>
          {countBadge}
        </button>
      </div>
    );
  }

  const posStyle: CSSProperties =
    panel.pos != null
      ? { left: panel.pos.x, top: panel.pos.y, right: "auto" }
      : {};

  return (
    <div
      ref={rootRef}
      className={`pointer-events-none absolute right-14 z-20 flex w-[min(430px,calc(100%-4.25rem))] flex-col items-end gap-1.5 ${className}`}
      style={{ ...style, ...posStyle }}
      aria-live="polite"
      aria-label="Battle comms"
      data-testid="comms-bubble-stack"
      data-fold={panel.mode}
    >
      {/* the header bar — drag handle + fold/close chrome */}
      <div
        className="pointer-events-auto flex touch-none select-none items-center gap-1.5 rounded-full border border-white/15 bg-black/70 py-1 pl-2.5 pr-1"
        style={{ cursor: "grab" }}
        data-testid="comms-bubbles-bar"
        {...drag}
      >
        <span aria-hidden="true" className="text-[11px] leading-none tracking-tighter text-zinc-500">
          ⠿
        </span>
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">Comms</span>
        {countBadge}
        {panel.mode === "min" ? (
          <button
            type="button"
            onClick={() => setFoldMode(PANEL_KEY, "open")}
            data-testid="comms-bubbles-expand"
            aria-label="Open the comms stack"
            className={CHROME_BTN}
          >
            ▸
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setFoldMode(PANEL_KEY, "min")}
            data-testid="comms-bubbles-min"
            aria-label="Fold the comms stack to its bar"
            className={CHROME_BTN}
          >
            −
          </button>
        )}
        <button
          type="button"
          onClick={() => setFoldMode(PANEL_KEY, "closed")}
          data-testid="comms-bubbles-close"
          aria-label="Put the comms stack away (new reports badge its chip)"
          className={CHROME_BTN}
        >
          ✕
        </button>
      </div>
      {panel.mode === "open" && (
        <>
          {shownBubbles.map((b) => (
            <div
              key={b.id}
              data-testid={`comms-bubble-${b.id}`}
              aria-label={`${b.source}: ${b.message}`}
              // TEXT, NOT BOXES (owner Nov 9 2026): no panel, no card,
              // no border, no backdrop — the words stand on the scene.
              // The shadow stack is the legibility: it reads against
              // bright sky and dark ground alike. A critical report
              // pulses on the text itself.
              className={`pointer-events-none w-full max-w-[420px] px-1 py-0.5 text-left [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.6)] ${
                b.critical ? "animate-pulse" : ""
              }`}
            >
              {isAdjutantCommsSource(b.source) ? (
                // THE ADJUTANT speaks with his face — a person on the
                // channel, not a call-sign (owner, Nov 1 2026). The
                // portrait keeps its round crop (a face, not a card);
                // its border ring is gone with the rest of the chrome.
                <span className="mb-0.5 flex items-center gap-2">
                  <img
                    src={adjutantPortrait(adjutant)}
                    alt=""
                    data-testid="comms-adjutant-face"
                    className="h-7 w-7 rounded-full object-cover object-top"
                  />
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200">
                    {b.source}
                  </span>
                </span>
              ) : (
                <span
                  className={`block text-[10px] font-bold uppercase tracking-[0.18em] ${
                    b.critical ? "text-amber-300" : "text-cyan-300"
                  }`}
                >
                  {b.source}
                </span>
              )}
              <span className={`block text-[13px] font-medium leading-snug ${b.critical ? "text-amber-100" : "text-zinc-100"}`}>{b.message}</span>
            </div>
          ))}
          {hiddenCount > 0 && (
            <div className="pointer-events-none px-1 text-[11px] font-bold text-zinc-200 [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.6)]">
              +{hiddenCount} more
            </div>
          )}
        </>
      )}
    </div>
  );
}
