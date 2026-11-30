// SegmentedControl — rung-1 §B primitive (44px tablist).
//
// Extracted from CircuitTab's Map|World tablist with zero behavior change,
// then hardened per §B: role=tablist / role=tab / aria-selected, roving
// tabindex (active tab = 0, others = −1), arrow-key + Home/End navigation,
// 44px hit target, ember active fill, reduced-motion-safe (transition-colors
// is zeroed by the global A.5 media query). A third segment (Battles) can be
// added later by passing a longer `options` array — nothing else changes.
//
// The raised hit target is a SIZE, not the default: the compact default
// segments measure 28px, so a surface under the Button Law passes
// size="tap" and each segment carries the compact standard's height
// (.btn-std; the Settings sheet does — Oct 22 2026 driven-pass defect:
// its segments measured 28px; the standard replaced the fixed 44px
// min-h-tap on Nov 12 2026).
import { useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

export interface SegmentedOption {
  id: string;
  label: string;
}

export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  size = "default",
}: {
  options: SegmentedOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
  /** "tap" raises every segment to the COMPACT STANDARD's height
   *  (.btn-std — 36px at dial 1, dial-priced; it was the fixed 44px
   *  min-h-tap until the owner's small-buttons order, Nov 12 2026). */
  size?: "default" | "tap";
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const moveFocus = (from: number, delta: number) => {
    const next = options[(from + delta + options.length) % options.length];
    refs.current[next.id]?.focus();
    // ARIA tabs pattern: moving focus selects the segment (same behavior as
    // the previous click-only version, plus keyboard parity).
    onChange(next.id);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      moveFocus(i, -1);
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      moveFocus(i, 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      refs.current[options[0].id]?.focus();
      onChange(options[0].id);
    } else if (e.key === "End") {
      e.preventDefault();
      refs.current[options[options.length - 1].id]?.focus();
      onChange(options[options.length - 1].id);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex w-fit rounded-lg border border-white/15 bg-black/30 p-0.5 text-xs font-semibold ${className}`}
    >
      {options.map((o, i) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[o.id] = el;
            }}
            role="tab"
            id={`seg-tab-${o.id}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              size === "tap" ? "btn-std inline-flex items-center justify-center" : ""
            } ${
              active ? "bg-ember text-black" : "text-text-2 hover:text-white"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}