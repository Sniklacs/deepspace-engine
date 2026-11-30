// ActionButton — the one button in the app (game-ui-shell-spec §3.3).
//
// Two-line by design: label + a second line that ALWAYS carries the cost or the
// effect, never buried in a tooltip. An action that can become unavailable is
// rendered with `aria-disabled` and a VISIBLE reason line — never the HTML
// `disabled` attribute (battles-panel-and-narration-spec §A.3, generalised).
// Sizes ride THE COMPACT STANDARD (owner, Nov 12 2026 — "big buttons
// everywhere" on his small screen): sm = the standard height (36px
// at dial 1), md/lg = the primary height (40px at dial 1) — the old
// 44/48/56 ladder is retired; lg no longer buys height, only the
// primary treatment — and every size is priced by the player's
// HUD dial thereafter (styles/app.css § "THE COMPACT STANDARD"). Nothing here is purchasable: the
// gold variant exists for the storefront's single gold CTA and is unused by the
// shell's own screens (G4).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../icons";
import type { IconName } from "../icons";
import { playAction, type ActionSoundId } from "../../game/audio/action-sounds";

export type ActionVariant = "primary" | "gold" | "secondary" | "ghost" | "destructive";
export type ActionSize = "sm" | "md" | "lg";

const VARIANT: Record<ActionVariant, string> = {
  primary: "bg-ember text-black hover:brightness-110",
  gold: "bg-purity text-surf-2 hover:brightness-110",
  secondary: "border border-line-strong bg-surf-3 text-text-1 hover:bg-surf-4",
  ghost: "border border-line bg-transparent text-text-2 hover:bg-surf-4",
  destructive: "border border-danger/60 bg-danger/10 text-danger-soft hover:bg-danger/20",
};

const SIZE: Record<ActionSize, string> = {
  // The compact standard's heights, priced by the same --hud-s calc
  // (styles/app.css § "THE COMPACT STANDARD"). Not the .btn-* classes
  // themselves: this button's face is TWO lines by design, so it
  // carries no block padding of its own — the height floor is the
  // standard's, the content stands inside it.
  sm: "min-h-[calc(2.25rem*var(--hud-s,1))] rounded-xl px-3 text-[13px]",
  md: "min-h-[calc(2.5rem*var(--hud-s,1))] rounded-xl px-4 text-sm",
  lg: "min-h-[calc(2.5rem*var(--hud-s,1))] rounded-xl px-4 text-sm",
};

export function ActionButton({
  label,
  sub,
  icon,
  variant = "primary",
  size = "md",
  full = false,
  onClick,
  reason,
  locked = false,
  busy = false,
  testid,
  dataAction,
  ariaLabel,
  sound: soundId,
  className = "",
}: {
  // A NODE, NOT A STRING (2026-09-28): a label or a reason can be a translated
  // VALUE — and a value's numerals must be their own isolated run, which means
  // the caller has to be able to hand in segments (`<SplitValue …/>`: a `<bdi>`
  // per numeral), not a finished string. Both already render inside a `<span>`
  // below, so nothing about the button's layout changes. `ariaLabel` stays a
  // `string`: an attribute cannot hold a node.
  label: ReactNode;
  /** the always-visible second line: cost, effect, or state */
  sub?: ReactNode;
  icon?: IconName;
  variant?: ActionVariant;
  size?: ActionSize;
  full?: boolean;
  onClick?: () => void;
  /** why the action is not available (rendered, never hidden) */
  reason?: ReactNode;
  /** aria-disabled — the action stays focusable and stays explained */
  locked?: boolean;
  busy?: boolean;
  testid?: string;
  dataAction?: string;
  ariaLabel?: string;
  /** the press's sound (Click Law, audible half — owner 2026-10-14). Defaults:
   *  "press", or "pressHeavy" for the destructive variant; a LOCKED button
   *  always answers a tap with the refusal knock — a silent "no" is the bug
   *  the law exists to kill. Pass null only for a press that truly must be
   *  silent (e.g. the mute toggle itself, whose state IS the sound). */
  sound?: ActionSoundId | null;
  className?: string;
}) {
  const line = locked ? reason ?? sub : sub;
  // The refusal's VISUAL half (flow-reds audit, 2026-10-19): a locked press
  // used to answer in sound only — the error knock — so a muted player saw
  // nothing at all, which the Click Law's dual-channel rule forbids (each
  // channel complete alone). Now the press also knocks the button sideways
  // (.btn-knock) and stands the reason line bold for a beat. The state
  // outlives the 0.4s animation so the answer is catchable, and a repeat
  // press restarts it — still without ever executing (the gate below).
  const [knocked, setKnocked] = useState(false);
  const knockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (knockTimer.current) clearTimeout(knockTimer.current);
  }, []);
  const knock = () => {
    if (knockTimer.current) clearTimeout(knockTimer.current);
    setKnocked(false);
    // Next frame, so a re-press while knocked restarts the animation
    // instead of extending a class that never left.
    knockTimer.current = setTimeout(() => {
      setKnocked(true);
      knockTimer.current = setTimeout(() => setKnocked(false), 900);
    }, 30);
  };
  const handleClick = () => {
    if (locked && !busy) knock();
    if (soundId !== null) {
      // A tap on a BUSY button is a press in flight, not a refusal — it stays
      // silent (the Click Law's press gate swallows it) rather than knocking.
      if (locked && !busy) playAction("error");
      else if (!locked) playAction(soundId ?? (variant === "destructive" ? "pressHeavy" : "press"));
    }
    if (!locked) onClick?.();
  };
  return (
    <button
      type="button"
      data-testid={testid}
      data-action={dataAction}
      data-refused={knocked || undefined}
      aria-label={ariaLabel}
      aria-disabled={locked || undefined}
      aria-busy={busy || undefined}
      onClick={handleClick}
      className={`${SIZE[size]} ${VARIANT[variant]} ${
        full ? "w-full" : ""
      } flex items-center justify-center gap-2 font-semibold transition-all ${
        // THE CLICK LAW (owner 2026-10-14): a press must VISIBLY register in
        // the same instant — the button dips and darkens under the finger,
        // and while busy it pulses gently so an in-flight action reads as
        // working, never as broken.
        locked ? "opacity-60" : "active:scale-[0.98] active:brightness-90"
      } ${busy ? "cursor-wait animate-pulse" : ""} ${knocked ? "btn-knock" : ""} ${className}`}
    >
      {icon ? <Icon name={icon} size={18} className="shrink-0" aria-hidden="true" /> : null}
      <span className="flex min-w-0 flex-col items-start">
        <span className="truncate">{label}</span>
        {line ? (
          <span
            className={`block text-[11px] leading-tight ${
              knocked ? "font-bold opacity-100" : "font-normal opacity-90"
            }`}
          >
            {line}
          </span>
        ) : null}
      </span>
    </button>
  );
}
